// Dreamy luminous romantic piano BGM + soft music-box Web Audio engine
(function () {
  // Optional: isi path file mp3 lokal (misal 'music.mp3') jika suatu saat ingin pakai rekaman mp3 sendiri.
  // Jika kosong '', otomatis memutar melodi piano romantis bawaan yang halus & bebas lag.
  const CUSTOM_BGM_SRC = '';

  let ctx = null;
  let muted = false;

  // Master BGM bus with warm lowpass + dreamy reverb-style feedback delay
  let bgmMasterGain = null;
  let bgmDelayIn = null;
  let bgmRunning = false;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmNextBarTime = 0;
  let customAudioEl = null;

  // Continuous gentle shimmer pad while holding
  let holdOsc1 = null;
  let holdOsc2 = null;
  let holdGain = null;
  let holdFilter = null;
  let lastBrushAt = 0;

  // C Major / A Minor luminous pentatonic chimes (100% harmonic with BGM!)
  const CHIME_SCALE = [
    329.63, // E4
    392.00, // G4
    440.00, // A4
    493.88, // B4
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.00, // A5
    987.77, // B5
    1174.66, // D6
  ];

  // Short ~13s romantic viral-TikTok aesthetic progression (Fmaj7 -> G6 -> Em7 -> Am9 @ ~74 BPM)
  const BEAT = 0.81; // seconds per quarter-note beat (~74 BPM)
  const BAR_DUR = BEAT * 4; // 3.24s per bar, 4 bars = 12.96s seamless loop

  const ROMANTIC_BARS = [
    {
      // Bar 1: Fmaj7
      bass: 174.61, // F3
      pad: [261.63, 329.63], // C4, E4
      arp: [174.61, 261.63, 329.63, 440.0, 329.63, 261.63, 329.63, 440.0],
      melody: [
        { b: 0.0, f: 880.0, d: 1.5 },   // A5
        { b: 0.75, f: 783.99, d: 1.3 }, // G5
        { b: 1.5, f: 659.25, d: 1.8 },  // E5
        { b: 2.5, f: 523.25, d: 1.3 },  // C5
        { b: 3.25, f: 659.25, d: 1.4 }, // E5
      ],
    },
    {
      // Bar 2: G6
      bass: 196.0, // G3
      pad: [293.66, 392.0], // D4, G4
      arp: [196.0, 293.66, 329.63, 493.88, 392.0, 293.66, 329.63, 493.88],
      melody: [
        { b: 0.0, f: 587.33, d: 1.6 },  // D5
        { b: 1.0, f: 659.25, d: 1.3 },  // E5
        { b: 1.75, f: 783.99, d: 1.4 }, // G5
        { b: 2.5, f: 880.0, d: 1.4 },   // A5
        { b: 3.25, f: 783.99, d: 1.5 }, // G5
      ],
    },
    {
      // Bar 3: Em7
      bass: 164.81, // E3
      pad: [246.94, 392.0], // B3, G4
      arp: [164.81, 246.94, 293.66, 392.0, 493.88, 392.0, 293.66, 392.0],
      melody: [
        { b: 0.0, f: 987.77, d: 1.5 },  // B5
        { b: 0.75, f: 880.0, d: 1.3 },  // A5
        { b: 1.5, f: 783.99, d: 1.8 },  // G5
        { b: 2.5, f: 659.25, d: 1.4 },  // E5
        { b: 3.25, f: 587.33, d: 1.5 }, // D5
      ],
    },
    {
      // Bar 4: Am9
      bass: 220.0, // A3
      pad: [261.63, 392.0], // C4, G4
      arp: [220.0, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63],
      melody: [
        { b: 0.0, f: 659.25, d: 1.7 },  // E5
        { b: 1.0, f: 783.99, d: 1.4 },  // G5
        { b: 1.75, f: 880.0, d: 1.9 },  // A5
        { b: 2.75, f: 659.25, d: 2.1 }, // E5 (soft resolve)
      ],
    },
  ];

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx && !bgmMasterGain) {
      // Warm master chain: lowpass + gentle echoing delay tail for dreamy felt-piano atmosphere
      bgmMasterGain = ctx.createGain();
      bgmMasterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

      const masterFilter = ctx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.frequency.setValueAtTime(2400, ctx.currentTime);

      const delay = ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.39, ctx.currentTime);

      const delayFb = ctx.createGain();
      delayFb.gain.setValueAtTime(0.32, ctx.currentTime);

      const delayWet = ctx.createGain();
      delayWet.gain.setValueAtTime(0.30, ctx.currentTime);

      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(1600, ctx.currentTime);

      bgmDelayIn = ctx.createGain();
      bgmDelayIn.gain.setValueAtTime(1.0, ctx.currentTime);

      // Dry path
      bgmDelayIn.connect(masterFilter);
      // Wet echo/reverb path
      bgmDelayIn.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(delayFb);
      delayFb.connect(delay);
      delayFilter.connect(delayWet);
      delayWet.connect(masterFilter);

      masterFilter.connect(bgmMasterGain);
      bgmMasterGain.connect(ctx.destination);
    }
    return ctx;
  }

  // Soft warm felt-piano / music-box note routed into dreamy reverb bus
  function playFeltNote(freq, startTime, duration, volume, brightness = 0.14) {
    if (!ctx || !bgmDelayIn) return;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const gain = ctx.createGain();
    const harmGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    harmGain.gain.setValueAtTime(0.0001, startTime);
    harmGain.gain.linearRampToValueAtTime(volume * brightness, startTime + 0.018);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.55);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(bgmDelayIn);

    osc.start(startTime);
    harm.start(startTime);
    osc.stop(startTime + duration + 0.05);
    harm.stop(startTime + duration + 0.05);
  }

  // Soft velvety pad swell under each chord bar
  function playSoftPad(freq, startTime, duration, volume) {
    if (!ctx || !bgmDelayIn) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + duration * 0.35);
    gain.gain.linearRampToValueAtTime(volume * 0.7, startTime + duration * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.3);

    osc.connect(gain);
    gain.connect(bgmDelayIn);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.35);
  }

  function scheduleRomanticBar(barIndex, startTime) {
    const bar = ROMANTIC_BARS[barIndex % ROMANTIC_BARS.length];

    // 1. Warm sub-bass note on beat 1
    playFeltNote(bar.bass * 0.5, startTime, BAR_DUR * 0.95, 0.095, 0.05);

    // 2. Silky ambient chord pad
    for (const pf of bar.pad) {
      playSoftPad(pf, startTime, BAR_DUR, 0.032);
    }

    // 3. Flowing gentle eighth-note piano arpeggio
    const eighth = BEAT * 0.5;
    bar.arp.forEach((f, idx) => {
      const t = startTime + idx * eighth;
      const accent = idx === 0 ? 0.062 : idx % 2 === 0 ? 0.048 : 0.038;
      playFeltNote(f, t, 1.45, accent, 0.12);
    });

    // 4. Delicate romantic right-hand melody
    for (const note of bar.melody) {
      playFeltNote(note.f, startTime + note.b * BEAT, note.d, 0.072, 0.22);
    }
  }

  function bgmTick() {
    if (!bgmRunning || muted || !ctx || document.hidden) return;
    const lookahead = 0.9;
    while (bgmNextBarTime < ctx.currentTime + lookahead) {
      scheduleRomanticBar(bgmStep, bgmNextBarTime);
      bgmNextBarTime += BAR_DUR;
      bgmStep = (bgmStep + 1) % ROMANTIC_BARS.length;
    }
  }

  function startBgm() {
    if (muted) return;

    // Optional custom mp3 support if user configures CUSTOM_BGM_SRC later
    if (CUSTOM_BGM_SRC) {
      if (!customAudioEl) {
        customAudioEl = new Audio(CUSTOM_BGM_SRC);
        customAudioEl.loop = true;
        customAudioEl.volume = 0.45;
      }
      customAudioEl.play().catch(() => {});
      return;
    }

    const ac = ensureContext();
    if (!ac || !bgmMasterGain) return;

    if (!bgmRunning) {
      bgmRunning = true;
      bgmStep = 0;
      bgmNextBarTime = ac.currentTime + 0.08;
      bgmTick();
      bgmTimer = setInterval(bgmTick, 350);
    }

    // Smooth silky fade-in!
    const now = ac.currentTime;
    bgmMasterGain.gain.cancelScheduledValues(now);
    bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, bgmMasterGain.gain.value), now);
    bgmMasterGain.gain.linearRampToValueAtTime(0.75, now + 1.4);
  }

  function pauseBgm(immediate = false) {
    if (customAudioEl) {
      customAudioEl.pause();
    }
    if (!ctx || !bgmMasterGain) return;
    const now = ctx.currentTime;
    bgmMasterGain.gain.cancelScheduledValues(now);
    bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, bgmMasterGain.gain.value), now);
    bgmMasterGain.gain.exponentialRampToValueAtTime(0.0001, now + (immediate ? 0.05 : 0.45));
  }

  // Pause cleanly when phone screen locks or tab goes to background
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        pauseBgm(true);
      } else if (bgmRunning && !muted && ctx) {
        ctx.resume().catch(() => {});
        bgmNextBarTime = ctx.currentTime + 0.12;
        startBgm();
      }
    });
  }

  function playChime(freq, duration = 0.55, volume = 0.055, delay = 0) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const overtone = ac.createOscillator();
    const gain = ac.createGain();
    const overGain = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.linearRampToValueAtTime(volume * 0.2, now + 0.012);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.65);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(ac.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.03);
    overtone.stop(now + duration + 0.03);
  }

  function startHold(progress = 0) {
    if (muted) return;
    startBgm();
    const ac = ensureContext();
    if (!ac) return;

    stopHold(true);

    const now = ac.currentTime;
    holdOsc1 = ac.createOscillator();
    holdOsc2 = ac.createOscillator();
    holdFilter = ac.createBiquadFilter();
    holdGain = ac.createGain();

    // Subtle C-major harmonic shimmer layered gently underneath the romantic BGM
    const baseFreq = 261.63; // C4
    holdOsc1.type = 'sine';
    holdOsc1.frequency.setValueAtTime(baseFreq, now);

    holdOsc2.type = 'sine';
    holdOsc2.frequency.setValueAtTime(392.0, now); // G4

    holdFilter.type = 'lowpass';
    holdFilter.frequency.setValueAtTime(460 + progress * 700, now);

    holdGain.gain.setValueAtTime(0.0001, now);
    holdGain.gain.linearRampToValueAtTime(0.018, now + 0.3);

    holdOsc1.connect(holdFilter);
    holdOsc2.connect(holdFilter);
    holdFilter.connect(holdGain);
    holdGain.connect(ac.destination);

    holdOsc1.start(now);
    holdOsc2.start(now);
  }

  function updateHold(progress = 0) {
    if (muted || !ctx || !holdFilter) return;
    const now = ctx.currentTime;
    holdFilter.frequency.setTargetAtTime(460 + progress * 850, now, 0.12);
  }

  function stopHold(immediate = false) {
    if (!ctx || !holdGain) return;
    const now = ctx.currentTime;
    const g = holdGain;
    const o1 = holdOsc1;
    const o2 = holdOsc2;
    holdGain = null;
    holdOsc1 = null;
    holdOsc2 = null;
    holdFilter = null;

    try {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      const fade = immediate ? 0.04 : 0.28;
      g.gain.exponentialRampToValueAtTime(0.0001, now + fade);
      if (o1) o1.stop(now + fade + 0.03);
      if (o2) o2.stop(now + fade + 0.03);
    } catch (_) {}
  }

  function playTulipBloom(seedIdx = 0) {
    const freq = CHIME_SCALE[seedIdx % CHIME_SCALE.length];
    playChime(freq, 0.65, 0.038, 0);
  }

  function playBrushChime(normalizedX = 0.5) {
    const now = performance.now();
    if (now - lastBrushAt < 130) return;
    lastBrushAt = now;
    const idx = Math.max(0, Math.min(CHIME_SCALE.length - 1, Math.floor(normalizedX * CHIME_SCALE.length)));
    playChime(CHIME_SCALE[idx], 0.45, 0.038, 0);
  }

  function playFullGardenChord() {
    const chord = [523.25, 659.25, 783.99, 987.77, 1046.5];
    chord.forEach((f, i) => {
      playChime(f, 1.35, 0.048, i * 0.09);
    });
  }

  function playShedPhoto() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      playChime(f, 0.85, 0.045, i * 0.048);
    });
  }

  function playPhotoOpen() {
    playChime(783.99, 0.45, 0.042, 0);
    playChime(1174.66, 0.55, 0.035, 0.05);
  }

  function playReset() {
    playChime(587.33, 0.25, 0.036, 0);
    playChime(440.0, 0.35, 0.036, 0.08);
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      stopHold(true);
      pauseBgm(false);
    } else {
      startBgm();
      playChime(659.25, 0.3, 0.042, 0);
    }
    return muted;
  }

  window.NeonAudio = {
    startBgm,
    pauseBgm,
    startHold,
    updateHold,
    stopHold,
    playTulipBloom,
    playBrushChime,
    playFullGardenChord,
    playShedPhoto,
    playPhotoOpen,
    playReset,
    toggleMute,
  };
})();
