// Dreamy luminous neon synth & music-box Web Audio engine
(function () {
  let ctx = null;
  let muted = false;

  // Continuous gentle shimmer pad while holding
  let holdOsc1 = null;
  let holdOsc2 = null;
  let holdGain = null;
  let holdFilter = null;
  let lastBrushAt = 0;

  // Dreamy Lydian/Pentatonic scale frequencies (C major / G major luminous feel)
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

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playChime(freq, duration = 0.55, volume = 0.065, delay = 0) {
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
    overGain.gain.linearRampToValueAtTime(volume * 0.22, now + 0.012);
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
    const ac = ensureContext();
    if (!ac) return;

    stopHold(true);

    const now = ac.currentTime;
    holdOsc1 = ac.createOscillator();
    holdOsc2 = ac.createOscillator();
    holdFilter = ac.createBiquadFilter();
    holdGain = ac.createGain();

    const baseFreq = 196 + progress * 98; // gently rises from G3 to D4
    holdOsc1.type = 'sine';
    holdOsc1.frequency.setValueAtTime(baseFreq, now);

    holdOsc2.type = 'triangle';
    holdOsc2.frequency.setValueAtTime(baseFreq * 1.5, now); // fifth shimmer

    holdFilter.type = 'lowpass';
    holdFilter.frequency.setValueAtTime(520 + progress * 900, now);

    holdGain.gain.setValueAtTime(0.0001, now);
    holdGain.gain.linearRampToValueAtTime(0.038, now + 0.25);

    holdOsc1.connect(holdFilter);
    holdOsc2.connect(holdFilter);
    holdFilter.connect(holdGain);
    holdGain.connect(ac.destination);

    holdOsc1.start(now);
    holdOsc2.start(now);
  }

  function updateHold(progress = 0) {
    if (muted || !ctx || !holdOsc1 || !holdOsc2 || !holdFilter) return;
    const now = ctx.currentTime;
    const baseFreq = 196 + progress * 110;
    holdOsc1.frequency.setTargetAtTime(baseFreq, now, 0.08);
    holdOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.08);
    holdFilter.frequency.setTargetAtTime(520 + progress * 1150, now, 0.1);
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
    } catch (_) {
      // ignore already stopped nodes
    }
  }

  // Soft crystal note as each tulip blooms open
  function playTulipBloom(seedIdx = 0) {
    const freq = CHIME_SCALE[seedIdx % CHIME_SCALE.length];
    playChime(freq, 0.65, 0.052, 0);
  }

  // Delicate chime when brushing finger across bloomed tulips
  function playBrushChime(normalizedX = 0.5) {
    const now = performance.now();
    if (now - lastBrushAt < 110) return;
    lastBrushAt = now;
    const idx = Math.max(0, Math.min(CHIME_SCALE.length - 1, Math.floor(normalizedX * CHIME_SCALE.length)));
    playChime(CHIME_SCALE[idx], 0.45, 0.045, 0);
  }

  // Warm ethereal arpeggio when the whole tulip meadow blooms
  function playFullGardenChord() {
    const chord = [392.0, 493.88, 587.33, 739.99, 783.99, 987.77, 1174.66];
    chord.forEach((f, i) => {
      playChime(f, 1.3, 0.058, i * 0.09);
    });
  }

  // Magical sparkling harp cascade when a clicked tulip sheds & releases a floating photo
  function playShedPhoto() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      playChime(f, 0.85, 0.055, i * 0.048);
    });
  }

  // Soft crystal pop when zooming into a floating photo
  function playPhotoOpen() {
    playChime(783.99, 0.45, 0.048, 0);
    playChime(1174.66, 0.55, 0.04, 0.05);
  }

  function playReset() {
    playChime(587.33, 0.25, 0.04, 0);
    playChime(440.0, 0.35, 0.04, 0.08);
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      stopHold(true);
    } else {
      playChime(659.25, 0.3, 0.05, 0);
    }
    return muted;
  }

  window.NeonAudio = {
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
