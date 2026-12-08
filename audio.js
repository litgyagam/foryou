// "in the pool" (Chainsaw Man: Reze Arc OST - Kensuke Ushio) inspired dreamy felt-piano BGM + Web Audio engine
(function () {
  // File MP3 utama ("in the pool" Chainsaw Man: Reze Arc OST)
  const CUSTOM_BGM_SRC = 'In The Pool Best Part (Edit Version) Chainsawman OST.mp3';
  const BGM_BASE_VOL = 0.55;
  const BGM_CLIMAX_VOL = 0.72;
  const CLIMAX_SEEK_SEC = 60.0; // langsung loncat ke menit 1:00
  const CLIMAX_TRIGGER_PROGRESS = 0.40; // mulai transisi saat mekar 80%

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
  let customFadeRaf = null;
  let customTargetVol = BGM_BASE_VOL;
  let climaxTriggered = false;

  // Continuous gentle shimmer pad while holding
  let holdOsc1 = null;
  let holdOsc2 = null;
  let holdGain = null;
  let holdFilter = null;
  let lastBrushAt = 0;

  // E Major / C# Minor luminous pentatonic chimes (100% harmonic with "in the pool" BGM!)
  const CHIME_SCALE = [
    329.63, // E4
    369.99, // F#4
    415.30, // G#4
    493.88, // B4
    554.37, // C#5
    659.25, // E5
    739.99, // F#5
    830.61, // G#5
    987.77, // B5
    1108.73, // C#6
  ];

  // "in the pool" (Chainsaw Man: Reze Arc) inspired spacious felt-piano progression
  // Key: E Major / C# Minor (Amaj7 -> Emaj7 -> C#m9 -> Badd11 / G#m7), ~70 BPM, 8-bar seamless loop
  const BEAT = 0.86; // seconds per quarter-note beat (~70 BPM)
  const BAR_DUR = BEAT * 4; // 3.44s per bar, 8 bars = 27.52s seamless loop

  const ROMANTIC_BARS = [
    {
      // Bar 1: Amaj7 — gentle rising opening motif (E - F# - G# -> B - G# - F#)
      bass: 220.0, // A3
      pad: [277.18, 415.30], // C#4, G#4
      arp: [220.0, 277.18, 329.63, 415.30, 329.63, 277.18, 329.63, 415.30],
      melody: [
        { b: 0.0, f: 659.25, d: 1.6 },  // E5
        { b: 0.75, f: 739.99, d: 1.4 }, // F#5
        { b: 1.5, f: 830.61, d: 1.8 },  // G#5
        { b: 2.5, f: 987.77, d: 1.4 },  // B5
        { b: 3.25, f: 830.61, d: 1.5 }, // G#5
      ],
    },
    {
      // Bar 2: Emaj7 — floating up to C#6 (E - F# - G# - B - C#6 - B)
      bass: 164.81, // E3
      pad: [246.94, 311.13], // B3, D#4
      arp: [164.81, 246.94, 311.13, 415.30, 329.63, 246.94, 311.13, 415.30],
      melody: [
        { b: 0.0, f: 739.99, d: 1.4 },  // F#5
        { b: 0.75, f: 659.25, d: 1.4 }, // E5
        { b: 1.5, f: 830.61, d: 1.5 },  // G#5
        { b: 2.25, f: 987.77, d: 1.5 }, // B5
        { b: 3.0, f: 1108.73, d: 2.2 }, // C#6 (hold)
      ],
    },
    {
      // Bar 3: C#m9 — melancholic underwater reflection (B - G# - F# - E)
      bass: 138.59, // C#3
      pad: [246.94, 329.63], // B3, E4
      arp: [138.59, 207.65, 246.94, 329.63, 415.30, 329.63, 246.94, 207.65],
      melody: [
        { b: 0.25, f: 987.77, d: 1.5 }, // B5
        { b: 1.0, f: 830.61, d: 1.8 },  // G#5
        { b: 2.0, f: 739.99, d: 1.5 },  // F#5
        { b: 2.75, f: 659.25, d: 1.9 }, // E5
      ],
    },
    {
      // Bar 4: Badd11 -> G#m7 — spacious breath before phrase 2
      bass: 123.47, // B2
      pad: [246.94, 369.99], // B3, F#4
      arp: [123.47, 185.00, 246.94, 329.63, 369.99, 329.63, 246.94, 185.00],
      melody: [
        { b: 0.0, f: 554.37, d: 1.7 },  // C#5
        { b: 1.0, f: 493.88, d: 1.6 },  // B4
        { b: 2.0, f: 659.25, d: 1.8 },  // E5
        { b: 3.0, f: 830.61, d: 1.9 },  // G#5
      ],
    },
    {
      // Bar 5: Amaj7 — delicate upper-register shimmer (E - G# - B - C#6)
      bass: 220.0, // A3
      pad: [329.63, 415.30], // E4, G#4
      arp: [220.0, 277.18, 329.63, 415.30, 493.88, 415.30, 329.63, 277.18],
      melody: [
        { b: 0.0, f: 659.25, d: 1.5 },  // E5
        { b: 0.75, f: 830.61, d: 1.5 }, // G#5
        { b: 1.5, f: 987.77, d: 1.7 },  // B5
        { b: 2.5, f: 1108.73, d: 2.1 }, // C#6
      ],
    },
    {
      // Bar 6: Emaj7 — nostalgic descent (B - G# - F# - E)
      bass: 164.81, // E3
      pad: [246.94, 415.30], // B3, G#4
      arp: [164.81, 246.94, 311.13, 329.63, 415.30, 329.63, 311.13, 246.94],
      melody: [
        { b: 0.0, f: 987.77, d: 1.6 },  // B5
        { b: 1.0, f: 830.61, d: 1.6 },  // G#5
        { b: 2.0, f: 739.99, d: 1.5 },  // F#5
        { b: 2.75, f: 659.25, d: 1.9 }, // E5
      ],
    },
    {
      // Bar 7: Amaj7 -> F#m7 — tender emotional swell
      bass: 185.00, // F#3
      pad: [277.18, 329.63], // C#4, E4
      arp: [185.00, 220.0, 277.18, 329.63, 415.30, 329.63, 277.18, 220.0],
      melody: [
        { b: 0.0, f: 554.37, d: 1.5 },  // C#5
        { b: 0.75, f: 659.25, d: 1.5 }, // E5
        { b: 1.5, f: 739.99, d: 1.6 },  // F#5
        { b: 2.5, f: 830.61, d: 1.9 },  // G#5
      ],
    },
    {
      // Bar 8: G#m7 -> C#m9 — soft suspended pool-water resolve
      bass: 138.59, // C#3
      pad: [207.65, 329.63], // G#3, E4
      arp: [138.59, 207.65, 246.94, 329.63, 369.99, 329.63, 246.94, 207.65],
      melody: [
        { b: 0.0, f: 987.77, d: 1.6 },  // B5
        { b: 1.0, f: 830.61, d: 1.7 },  // G#5
        { b: 2.0, f: 739.99, d: 1.6 },  // F#5
        { b: 2.75, f: 659.25, d: 2.4 }, // E5 (soft resolve)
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
      masterFilter.frequency.setValueAtTime(2100, ctx.currentTime);

      const delay = ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.43, ctx.currentTime);

      const delayFb = ctx.createGain();
      delayFb.gain.setValueAtTime(0.38, ctx.currentTime);

      const delayWet = ctx.createGain();
      delayWet.gain.setValueAtTime(0.36, ctx.currentTime);

      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(1400, ctx.currentTime);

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

  function cancelCustomFade() {
    if (customFadeRaf !== null) {
      cancelAnimationFrame(customFadeRaf);
      customFadeRaf = null;
    }
  }

  function fadeCustomVolume(toVol, durationMs, onDone) {
    if (!customAudioEl) {
      if (onDone) onDone();
      return;
    }
    cancelCustomFade();
    const fromVol = customAudioEl.volume;
    const clampedTo = Math.max(0, Math.min(1, toVol));
    if (durationMs <= 16) {
      customAudioEl.volume = clampedTo;
      if (onDone) onDone();
      return;
    }
    const startAt = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startAt) / durationMs);
      // Smooth sine ease-in-out curve for silky volume transition
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      customAudioEl.volume = Math.max(0, Math.min(1, fromVol + (clampedTo - fromVol) * eased));
      if (t < 1) {
        customFadeRaf = requestAnimationFrame(step);
      } else {
        customFadeRaf = null;
        if (onDone) onDone();
      }
    };
    customFadeRaf = requestAnimationFrame(step);
  }

  function ensureCustomAudio() {
    if (!customAudioEl && CUSTOM_BGM_SRC) {
      const domEl = typeof document !== 'undefined' ? document.getElementById('bgmAudio') : null;
      if (domEl) {
        customAudioEl = domEl;
      } else {
        customAudioEl = new Audio(CUSTOM_BGM_SRC);
      }
      customAudioEl.loop = true;
      customAudioEl.preload = 'auto';
      customAudioEl.playsInline = true;
    }
    return customAudioEl;
  }

  function seekCustomAudio(targetSec) {
    if (!customAudioEl) return;
    const applySeek = () => {
      try {
        const maxSec = Number.isFinite(customAudioEl.duration) && customAudioEl.duration > 0
          ? Math.max(0, customAudioEl.duration - 0.5)
          : targetSec;
        customAudioEl.currentTime = Math.min(targetSec, maxSec);
      } catch (_) {}
    };
    if (customAudioEl.readyState >= 1) {
      applySeek();
    } else {
      customAudioEl.addEventListener('loadedmetadata', applySeek, { once: true });
    }
  }

  // Smoothly dip volume -> jump straight to 1:00 from anywhere -> swell volume back up!
  function transitionToClimax() {
    if (climaxTriggered) return;
    climaxTriggered = true;
    customTargetVol = BGM_CLIMAX_VOL;

    if (!CUSTOM_BGM_SRC) return;
    const el = ensureCustomAudio();
    if (!el) return;

    if (muted || el.paused) {
      seekCustomAudio(CLIMAX_SEEK_SEC);
      return;
    }

    // 1. Turunkan volume secara halus (420ms)
    fadeCustomVolume(0.02, 420, () => {
      if (muted) return;
      // 2. Lompat langsung ke menit 1:00 (60.0s) dari posisi mana pun
      seekCustomAudio(CLIMAX_SEEK_SEC);
      // 3. Naikkan kembali volume secara halus (780ms)
      fadeCustomVolume(BGM_CLIMAX_VOL, 780);
    });
  }

  function resetBgmTransition() {
    climaxTriggered = false;
    customTargetVol = BGM_BASE_VOL;
    if (!customAudioEl) return;

    if (muted || customAudioEl.paused) {
      seekCustomAudio(0);
      return;
    }

    fadeCustomVolume(0.02, 260, () => {
      if (muted) return;
      seekCustomAudio(0);
      fadeCustomVolume(BGM_BASE_VOL, 520);
    });
  }

  let autoplayUnlockBound = false;

  function bindAutoplayUnlock() {
    if (autoplayUnlockBound || typeof window === 'undefined') return;
    autoplayUnlockBound = true;
    const unlock = () => {
      autoplayUnlockBound = false;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('click', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      if (!muted) startBgm();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchstart', unlock, true);
    window.addEventListener('click', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  function startBgm() {
    if (muted) return;

    // Play local MP3 BGM with smooth fade-in
    if (CUSTOM_BGM_SRC) {
      const el = ensureCustomAudio();
      bgmRunning = true;
      if (el.paused) {
        el.volume = Math.min(el.volume, 0.02);
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (!muted) fadeCustomVolume(customTargetVol, 850);
            })
            .catch(() => {
              // Browser autoplay policy blocked initial play -> auto-start on first gesture anywhere
              bindAutoplayUnlock();
            });
        } else {
          fadeCustomVolume(customTargetVol, 850);
        }
      } else if (customFadeRaf === null && Math.abs(el.volume - customTargetVol) > 0.02) {
        fadeCustomVolume(customTargetVol, 500);
      }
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
      if (immediate) {
        cancelCustomFade();
        customAudioEl.pause();
      } else if (!customAudioEl.paused) {
        fadeCustomVolume(0.001, 320, () => {
          if (customAudioEl) customAudioEl.pause();
        });
      }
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
      } else if (bgmRunning && !muted) {
        if (CUSTOM_BGM_SRC) {
          startBgm();
        } else if (ctx) {
          ctx.resume().catch(() => {});
          bgmNextBarTime = ctx.currentTime + 0.12;
          startBgm();
        }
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

    // Subtle E-major / C#-minor harmonic shimmer layered gently underneath the BGM
    const baseFreq = 329.63; // E4
    holdOsc1.type = 'sine';
    holdOsc1.frequency.setValueAtTime(baseFreq, now);

    holdOsc2.type = 'sine';
    holdOsc2.frequency.setValueAtTime(493.88, now); // B4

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
    if (progress >= CLIMAX_TRIGGER_PROGRESS && !climaxTriggered) {
      transitionToClimax();
    }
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
    // Luminous Emaj9 bloom chord (E4, G#4, B4, D#5, F#5)
    const chord = [329.63, 415.30, 493.88, 622.25, 739.99];
    chord.forEach((f, i) => {
      playChime(f, 1.35, 0.048, i * 0.09);
    });
  }

  function playShedPhoto() {
    // E major pentatonic sparkle (C#5, E5, G#5, B5, E6)
    const notes = [554.37, 659.25, 830.61, 987.77, 1318.51];
    notes.forEach((f, i) => {
      playChime(f, 0.85, 0.045, i * 0.048);
    });
  }

  function playPhotoOpen() {
    playChime(659.25, 0.45, 0.042, 0);
    playChime(987.77, 0.55, 0.035, 0.05);
  }

  function playReset() {
    playChime(554.37, 0.25, 0.036, 0);
    playChime(415.30, 0.35, 0.036, 0.08);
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

  // Attempt immediate autoplay as soon as the page opens (and again once audio metadata is ready)
  if (typeof document !== 'undefined') {
    const kickAutoplay = () => {
      if (muted) return;
      startBgm();
      const el = ensureCustomAudio();
      if (el && el.paused) {
        el.addEventListener('canplay', () => {
          if (!muted && el.paused) startBgm();
        }, { once: true });
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', kickAutoplay, { once: true });
    } else {
      kickAutoplay();
    }
  }

  window.NeonAudio = {
    startBgm,
    pauseBgm,
    transitionToClimax,
    resetBgmTransition,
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
