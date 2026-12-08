// Neon Tulip Garden - Smooth Hold-to-Bloom + Click-to-Shed Floating Photos
(function () {
  const {
    TULIP_PALETTES,
    generateTulipGarden,
    drawBackgroundPixels,
    drawTulipGarden,
    drawFallingPetal,
    drawButterfly,
  } = window.NeonGarden;

  const Audio = window.NeonAudio;

  // 5 foto kenangan (sudah di-crop 1:1 rapi di folder photos/)
  const SAMPLE_PHOTOS = [
    { src: 'photos/foto1.jpg?v=2', caption: '✦ so cute ♡' },
    { src: 'photos/foto2.jpg?v=2', caption: '✦ my sweety ♡' },
    { src: 'photos/foto3.jpg?v=2', caption: '✦ prettiest ♡' },
    { src: 'photos/foto4.jpg?v=2', caption: '✦ adorable ♡' },
    { src: 'photos/foto5.jpg?v=2', caption: '✦ lovely you ♡' },
  ];

  // DOM Elements
  const stageEl = document.getElementById('gardenStage');
  const glowCanvas = document.getElementById('glowCanvas');
  const glowCtx = glowCanvas.getContext('2d');
  const pixelCanvas = document.getElementById('pixelCanvas');
  const pxCtx = pixelCanvas.getContext('2d');

  const photoLayerEl = document.getElementById('photoLayer');
  const lightboxEl = document.getElementById('photoLightbox');
  const lightboxCardEl = document.getElementById('lightboxCard');
  const lightboxImgEl = document.getElementById('lightboxImg');
  const lightboxCaptionEl = document.getElementById('lightboxCaption');
  const lightboxCloseEl = document.getElementById('lightboxClose');

  const btnSound = document.getElementById('btnSound');
  const soundIconEl = document.getElementById('soundIcon');
  const btnReset = document.getElementById('btnReset');
  const statusWhisperEl = document.getElementById('statusWhisper');
  const whisperPercentEl = document.getElementById('whisperPercent');
  const whisperTextEl = document.getElementById('whisperText');
  const holdPromptEl = document.getElementById('holdPrompt');
  const holdTextEl = document.getElementById('holdText');
  const holdSubtextEl = document.getElementById('holdSubtext');
  const growthHairlineEl = document.getElementById('growthHairline');
  const growthHairlineFillEl = document.getElementById('growthHairlineFill');

  const VIRTUAL_WIDTH = 160;
  const FULL_GROW_SECONDS = 3.6;
  const MAX_FLOATING_PHOTOS = 6;

  // Pre-bake reusable soft radial glow stamps once (eliminates 30+ createRadialGradient/frame!)
  function makeGlowStamp(stops, size = 64) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d');
    const r = size / 2;
    const grad = gctx.createRadialGradient(r, r, 1, r, r, r);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    return c;
  }

  const GLOW_STAMPS = {
    palettes: TULIP_PALETTES.map((p) =>
      makeGlowStamp([
        [0, p.glow],
        [1, 'rgba(0, 0, 0, 0)'],
      ], 48)
    ),
    auroraPink: makeGlowStamp([
      [0, 'rgba(182, 96, 255, 0.95)'],
      [0.55, 'rgba(255, 78, 168, 0.42)'],
      [1, 'rgba(18, 13, 43, 0)'],
    ], 96),
    auroraCyan: makeGlowStamp([
      [0, 'rgba(74, 208, 255, 0.85)'],
      [0.6, 'rgba(130, 108, 255, 0.38)'],
      [1, 'rgba(18, 13, 43, 0)'],
    ], 96),
    auroraMist: makeGlowStamp([
      [0, 'rgba(74, 245, 198, 0.8)'],
      [0.5, 'rgba(255, 92, 168, 0.45)'],
      [1, 'rgba(18, 13, 43, 0)'],
    ], 96),
    finger: makeGlowStamp([
      [0, 'rgba(255, 214, 245, 0.6)'],
      [0.45, 'rgba(255, 92, 168, 0.3)'],
      [0.75, 'rgba(92, 225, 255, 0.14)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ], 64),
  };

  // Preload all 5 photos on startup so spawning cards has zero decode stutter on mobile
  SAMPLE_PHOTOS.forEach((p) => {
    const preload = new Image();
    preload.decoding = 'async';
    preload.src = p.src;
  });

  const state = {
    vw: VIRTUAL_WIDTH,
    vh: 320,
    gw: 88,
    gh: 176,
    stageW: 390,
    stageH: 844,
    frameCount: 0,
    time: 0,
    seed: 2026,
    // Smooth hold-to-grow state
    isHolding: false,
    progress: 0,
    growRate: 0,
    fullBloomPlayed: false,
    hasInteracted: false,
    // Tap vs Hold gesture tracking
    pointerActive: false,
    pointerId: null,
    pointerX: 80,
    pointerY: 180,
    downClientX: 0,
    downClientY: 0,
    downTime: 0,
    maxMoveDist: 0,
    startedGrowing: false,
    hasShedFirst: false,
    holdAura: 0,
    whisperTimer: null,
    // World entities
    tulips: [],
    stars: [],
    fireflies: [],
    butterflies: [],
    sparkles: [],
    fallingPetals: [],
    floatingPhotos: [],
    photoBag: [],
    photoZ: 10,
    shootingStar: { active: false, x: 0, y: 0, vx: 0, vy: 0, cooldown: 3.5 },
  };

  function resize() {
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    state.stageW = rect.width;
    state.stageH = rect.height;

    const aspect = rect.height / rect.width;
    state.vw = VIRTUAL_WIDTH;
    state.vh = Math.max(240, Math.min(380, Math.round(VIRTUAL_WIDTH * aspect)));

    pixelCanvas.width = state.vw;
    pixelCanvas.height = state.vh;
    pxCtx.imageSmoothingEnabled = false;

    // Lightweight soft glow canvas (smooth bilinear upscale = 6x faster on mobile!)
    state.gw = 88;
    state.gh = Math.max(132, Math.min(210, Math.round(88 * aspect)));
    glowCanvas.width = state.gw;
    glowCanvas.height = state.gh;

    initWorld();
  }

  function initWorld() {
    const { vw, vh } = state;

    const prevMap = new Map(
      state.tulips.map((t) => [t.id, { chimePlayed: t.chimePlayed, shedding: t.shedding, shedProgress: t.shedProgress }])
    );
    state.tulips = generateTulipGarden(vw, vh, state.seed);
    for (const t of state.tulips) {
      const prev = prevMap.get(t.id);
      if (prev) {
        t.chimePlayed = prev.chimePlayed;
        t.shedding = prev.shedding;
        t.shedProgress = prev.shedProgress;
      }
    }

    // Starlight field
    state.stars = [];
    const starPalette = [
      ['#fff5ff', '#8e7cc3'],
      ['#d6f5ff', '#6a8ec9'],
      ['#ffe0f2', '#9e6ca8'],
      ['#fff8d6', '#a89268'],
    ];
    for (let i = 0; i < 42; i++) {
      const pair = starPalette[i % starPalette.length];
      state.stars.push({
        x: Math.floor(Math.random() * (vw - 6)) + 3,
        y: Math.floor(Math.random() * (vh * 0.56)) + 4,
        phase: Math.random() * Math.PI * 2,
        speed: 1.4 + Math.random() * 2.6,
        big: Math.random() > 0.78,
        brightColor: pair[0],
        dimColor: pair[1],
      });
    }

    // Glowing neon fireflies
    state.fireflies = [];
    const fireflyColors = ['#7df9ff', '#ff99d6', '#ffe88a', '#c99cff', '#73ffca'];
    for (let i = 0; i < 16; i++) {
      state.fireflies.push({
        baseX: 10 + Math.random() * (vw - 20),
        baseY: vh * 0.16 + Math.random() * (vh * 0.74),
        phase: Math.random() * Math.PI * 2,
        speedX: 0.45 + Math.random() * 0.75,
        speedY: 0.65 + Math.random() * 0.85,
        ampX: 8 + Math.random() * 16,
        ampY: 6 + Math.random() * 14,
        color: fireflyColors[i % fireflyColors.length],
      });
    }

    // Neon pixel butterflies
    state.butterflies = [
      { x: vw * 0.28, y: vh * 0.34, angle: 0.3, rx: 32, ry: 20, speed: 0.75, flap: 8.5, c1: '#ff7ec4', c2: '#fff0f8', minProg: 0.42 },
      { x: vw * 0.72, y: vh * 0.28, angle: 2.5, rx: 28, ry: 18, speed: -0.65, flap: 9.2, c1: '#6be0ff', c2: '#ebfbff', minProg: 0.62 },
      { x: vw * 0.50, y: vh * 0.22, angle: 4.4, rx: 36, ry: 15, speed: 0.55, flap: 8.0, c1: '#d9a6ff', c2: '#fff3b0', minProg: 0.80 },
    ];
  }

  // Shuffled photo deck so every 5 clicked flowers show all 5 distinct sample photos
  function nextSamplePhoto() {
    if (state.photoBag.length === 0) {
      state.photoBag = SAMPLE_PHOTOS.map((_, idx) => idx);
      for (let i = state.photoBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = state.photoBag[i];
        state.photoBag[i] = state.photoBag[j];
        state.photoBag[j] = tmp;
      }
    }
    return SAMPLE_PHOTOS[state.photoBag.pop()];
  }

  function clientToVirtual(clientX, clientY) {
    const rect = pixelCanvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * state.vw,
      y: ((clientY - rect.top) / rect.height) * state.vh,
    };
  }

  function virtualToStagePx(vx, vy) {
    return {
      x: (vx / state.vw) * state.stageW,
      y: (vy / state.vh) * state.stageH,
    };
  }

  function spawnSparkle(x, y, color, vyBase = -14, kind = 'dot') {
    if (state.sparkles.length > 110) return;
    state.sparkles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 20,
      vy: vyBase - Math.random() * 14,
      life: 0.6 + Math.random() * 0.75,
      maxLife: 1.35,
      color,
      kind,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // Hit-test the closest visible, non-shed tulip head under a click/tap
  function findTulipAt(vx, vy) {
    let best = null;
    let bestScore = Infinity;

    // Check from front layer to back layer, preferring the closest tulip head
    for (let i = state.tulips.length - 1; i >= 0; i--) {
      const t = state.tulips[i];
      if (t.shedding || t.growth < 0.36) continue;

      const headCenterX = t.tipX;
      const headCenterY = t.tipY - 6 * t.headScale;
      const dist = Math.hypot(vx - headCenterX, vy - headCenterY);
      const hitRadius = 15 + t.headScale * 6;

      if (dist <= hitRadius) {
        // Slightly favor closer & foreground tulips
        const score = dist - t.layer * 2.2;
        if (score < bestScore) {
          bestScore = score;
          best = t;
        }
      }
    }
    return best;
  }

  function showWhisper(label, { ready = false, autoHideMs = 0 } = {}) {
    const pct = Math.min(100, Math.round(state.progress * 100));
    whisperPercentEl.textContent = ready ? '100% ✨' : `${pct}%`;
    whisperTextEl.textContent = label;
    statusWhisperEl.classList.toggle('bloom-ready', ready);
    statusWhisperEl.classList.remove('hidden');
    if (state.whisperTimer) {
      clearTimeout(state.whisperTimer);
      state.whisperTimer = null;
    }
    if (autoHideMs > 0) {
      state.whisperTimer = setTimeout(() => {
        statusWhisperEl.classList.add('hidden');
      }, autoHideMs);
    }
  }

  function hideWhisper() {
    if (state.whisperTimer) {
      clearTimeout(state.whisperTimer);
      state.whisperTimer = null;
    }
    statusWhisperEl.classList.add('hidden');
  }

  // Shed a clicked tulip into fluttering glowing petals & release a floating photo!
  function shedTulip(tulip) {
    tulip.shedding = true;
    tulip.shedProgress = 0.01;
    tulip.glowBoost = 1.0;
    tulip.pushVel += (Math.random() > 0.5 ? 1 : -1) * 28;

    // Hide prompt & whisper gently once the user starts clicking flowers
    holdPromptEl.classList.add('hidden');
    if (!state.hasShedFirst) {
      state.hasShedFirst = true;
      hideWhisper();
    }

    Audio.playShedPhoto();
    if (navigator.vibrate) navigator.vibrate([10, 22, 14]);

    // Burst 18 fluttering glowing pixel petals from the tulip head
    for (let i = 0; i < 18; i++) {
      const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.4;
      const speed = 10 + Math.random() * 24;
      state.fallingPetals.push({
        x: tulip.tipX + (Math.random() - 0.5) * 8,
        y: tulip.tipY - 5 + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.55 - 8,
        gravity: 16 + Math.random() * 12,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 10 + Math.random() * 14,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: 4 + Math.random() * 5,
        life: 2.2 + Math.random() * 1.8,
        palette: tulip.palette,
      });
    }

    // Burst bright pixel sparkles
    for (let i = 0; i < 12; i++) {
      spawnSparkle(
        tulip.tipX + (Math.random() - 0.5) * 10,
        tulip.tipY - 6 + (Math.random() - 0.5) * 8,
        i % 3 === 0 ? tulip.palette.core : tulip.palette.spark,
        -18,
        i % 2 === 0 ? 'cross' : 'dot'
      );
    }

    // Release a floating photo right from this flower!
    spawnFloatingPhoto(tulip);
  }

  function openLightbox(photoData, palette) {
    Audio.playPhotoOpen();
    lightboxImgEl.src = photoData.src;
    lightboxImgEl.alt = photoData.caption;
    lightboxCaptionEl.textContent = photoData.caption;
    lightboxCardEl.style.setProperty('--card-border', palette.pLight);
    lightboxCardEl.style.setProperty('--card-glow', palette.glow);
    lightboxEl.classList.remove('hidden');
  }

  function closeLightbox() {
    lightboxEl.classList.add('hidden');
  }

  function spawnFloatingPhoto(tulip) {
    const photoData = nextSamplePhoto();
    const origin = virtualToStagePx(tulip.tipX, tulip.tipY - 8);

    const cardW = 112;
    const cardH = 136;
    const padX = 14;
    const padTop = 58;
    const padBottom = 24;

    const el = document.createElement('div');
    el.className = 'floating-photo';
    el.style.setProperty('--card-border', tulip.palette.pLight);
    el.style.setProperty('--card-glow', tulip.palette.glow);
    el.style.zIndex = String(++state.photoZ);

    const img = document.createElement('img');
    img.className = 'floating-photo-img';
    img.decoding = 'async';
    img.src = photoData.src;
    img.alt = photoData.caption;
    img.draggable = false;

    const cap = document.createElement('div');
    cap.className = 'floating-photo-caption';
    cap.textContent = photoData.caption;

    el.appendChild(img);
    el.appendChild(cap);
    photoLayerEl.appendChild(el);

    const startX = Math.max(padX, Math.min(state.stageW - cardW - padX, origin.x - cardW / 2));
    const startY = Math.max(padTop, Math.min(state.stageH - cardH - padBottom, origin.y - cardH / 2));

    // Gentle upward-and-sideways float velocity
    const driftDir = origin.x < state.stageW * 0.5 ? 1 : -1;
    const photoObj = {
      el,
      photoData,
      palette: tulip.palette,
      x: startX,
      y: startY,
      vx: driftDir * (14 + Math.random() * 14) + (Math.random() - 0.5) * 10,
      vy: -(24 + Math.random() * 18),
      scale: 0.14,
      scaleVel: 4.5,
      baseRot: (Math.random() - 0.5) * 14,
      bobPhase: Math.random() * Math.PI * 2,
      bobSpeed: 1.2 + Math.random() * 0.7,
      dragging: false,
      dragPointerId: null,
      dragStartX: 0,
      dragStartY: 0,
      dragOffsetX: 0,
      dragOffsetY: 0,
      dragMoved: 0,
      lastDragX: 0,
      lastDragY: 0,
      removing: false,
    };

    // Interactive drag + tap-to-zoom on each floating photo!
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (el.setPointerCapture) {
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {}
      }
      photoObj.dragging = true;
      photoObj.dragPointerId = e.pointerId;
      photoObj.dragStartX = e.clientX;
      photoObj.dragStartY = e.clientY;
      photoObj.lastDragX = e.clientX;
      photoObj.lastDragY = e.clientY;
      photoObj.dragMoved = 0;
      const r = stageEl.getBoundingClientRect();
      photoObj.dragOffsetX = e.clientX - r.left - photoObj.x;
      photoObj.dragOffsetY = e.clientY - r.top - photoObj.y;
      el.style.zIndex = String(++state.photoZ);
      el.classList.add('dragging');
    });

    el.addEventListener('pointermove', (e) => {
      if (!photoObj.dragging || e.pointerId !== photoObj.dragPointerId) return;
      e.stopPropagation();
      e.preventDefault();
      const r = stageEl.getBoundingClientRect();
      const dx = e.clientX - photoObj.lastDragX;
      const dy = e.clientY - photoObj.lastDragY;
      photoObj.dragMoved += Math.hypot(dx, dy);
      photoObj.lastDragX = e.clientX;
      photoObj.lastDragY = e.clientY;

      photoObj.x = Math.max(6, Math.min(r.width - cardW - 6, e.clientX - r.left - photoObj.dragOffsetX));
      photoObj.y = Math.max(10, Math.min(r.height - cardH - 10, e.clientY - r.top - photoObj.dragOffsetY));
      photoObj.vx = Math.max(-48, Math.min(48, dx * 6));
      photoObj.vy = Math.max(-48, Math.min(48, dy * 6));
    });

    const releaseCard = (e) => {
      if (!photoObj.dragging || e.pointerId !== photoObj.dragPointerId) return;
      e.stopPropagation();
      photoObj.dragging = false;
      photoObj.dragPointerId = null;
      el.classList.remove('dragging');
      // If it was a quick tap (not a drag), open the lightbox preview!
      if (photoObj.dragMoved < 10) {
        openLightbox(photoObj.photoData, photoObj.palette);
      }
    };

    el.addEventListener('pointerup', releaseCard);
    el.addEventListener('pointercancel', releaseCard);

    state.floatingPhotos.push(photoObj);

    // Keep max simultaneous floating cards graceful on mobile
    const activeCards = state.floatingPhotos.filter((p) => !p.removing);
    if (activeCards.length > MAX_FLOATING_PHOTOS) {
      const oldest = activeCards[0];
      oldest.removing = true;
      oldest.el.classList.add('fading-out');
      setTimeout(() => {
        oldest.el.remove();
        const idx = state.floatingPhotos.indexOf(oldest);
        if (idx !== -1) state.floatingPhotos.splice(idx, 1);
      }, 480);
    }
  }

  function clearFloatingPhotos() {
    for (const p of state.floatingPhotos) {
      p.el.remove();
    }
    state.floatingPhotos = [];
    closeLightbox();
  }

  // Push nearby tulips gently when finger brushes across the meadow
  function applyTouchWind(vx, vy, dx, dy) {
    const pushStrength = Math.max(-9, Math.min(9, dx * 0.85));
    let brushedAny = false;

    for (const t of state.tulips) {
      if (t.growth < 0.2) continue;
      const distX = t.tipX - vx;
      const distY = t.tipY - vy;
      const dist = Math.hypot(distX, distY);

      if (dist < 28) {
        const influence = 1 - dist / 28;
        const dir = Math.abs(dx) > 0.3 ? pushStrength : distX >= 0 ? 4.5 : -4.5;
        t.pushVel += dir * influence * 9.5;
        t.glowBoost = Math.min(1, t.glowBoost + influence * 0.55);
        if (!t.shedding && t.openAmt > 0.35 && Math.random() < 0.22) {
          spawnSparkle(t.tipX + (Math.random() - 0.5) * 6, t.tipY - 4, t.palette.spark, -12, 'cross');
          brushedAny = true;
        }
      }
    }

    if (brushedAny && (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4)) {
      Audio.playBrushChime(vx / state.vw);
    }
  }

  function startHoldGrowth() {
    if (!state.pointerActive || state.progress >= 0.999) return;
    state.isHolding = true;
    state.startedGrowing = true;
    holdPromptEl.classList.add('hidden');
    btnReset.classList.remove('hidden');
    showWhisper('tahan sampai 100%', { ready: false });
    Audio.startHold(state.progress);
  }

  function beginPointer(clientX, clientY, pointerId) {
    const pos = clientToVirtual(clientX, clientY);
    state.pointerActive = true;
    state.pointerId = pointerId;
    state.pointerX = pos.x;
    state.pointerY = pos.y;
    state.downClientX = clientX;
    state.downClientY = clientY;
    state.downTime = performance.now();
    state.maxMoveDist = 0;
    state.startedGrowing = false;
    state.hasInteracted = true;

    // Start dreamy romantic BGM smoothly on first touch (mobile browser autoplay-safe!)
    Audio.startBgm();

    // While not yet fully bloomed, holding anywhere immediately grows smoothly!
    if (state.progress < 0.999) {
      startHoldGrowth();
    }

    if (navigator.vibrate) navigator.vibrate(6);

    const c = TULIP_PALETTES[Math.floor(Math.random() * TULIP_PALETTES.length)].spark;
    for (let i = 0; i < 4; i++) {
      spawnSparkle(pos.x + (Math.random() - 0.5) * 8, pos.y + (Math.random() - 0.5) * 8, c, -10, i % 2 === 0 ? 'cross' : 'dot');
    }
    applyTouchWind(pos.x, pos.y, 0, 0);
  }

  function movePointer(clientX, clientY) {
    if (!state.pointerActive) return;
    const pos = clientToVirtual(clientX, clientY);
    const dx = pos.x - state.pointerX;
    const dy = pos.y - state.pointerY;
    state.pointerX = pos.x;
    state.pointerY = pos.y;

    const totalMove = Math.hypot(clientX - state.downClientX, clientY - state.downClientY);
    if (totalMove > state.maxMoveDist) state.maxMoveDist = totalMove;

    applyTouchWind(pos.x, pos.y, dx, dy);

    if (Math.hypot(dx, dy) > 1.2 && Math.random() < 0.55) {
      const palette = TULIP_PALETTES[Math.floor(Math.random() * TULIP_PALETTES.length)];
      spawnSparkle(pos.x, pos.y, palette.spark, -8, 'dot');
    }
  }

  function endPointer(clientX, clientY) {
    if (!state.pointerActive && !state.isHolding) return;

    const elapsed = performance.now() - state.downTime;
    const wasTap = elapsed < 270 && state.maxMoveDist < 15;

    state.isHolding = false;
    state.pointerActive = false;
    state.pointerId = null;
    Audio.stopHold(false);

    // Once ALL flowers have bloomed completely, clicking ANY tulip sheds it & floats a photo!
    if (state.progress >= 0.999) {
      if (wasTap && clientX !== undefined && clientY !== undefined) {
        const pos = clientToVirtual(clientX, clientY);
        const hitTulip = findTulipAt(pos.x, pos.y);
        if (hitTulip) {
          shedTulip(hitTulip);
          return;
        }
      }
      return;
    }

    // Released before full bloom -> clean percentage + subtle reminder
    showWhisper('tahan lagi sampai 100%', { ready: false });
    if (state.progress < 0.35) {
      holdTextEl.textContent = 'TAHAN TERUS';
      holdSubtextEl.textContent = 'tahan sampai 100% mekar';
      holdPromptEl.classList.remove('hidden');
    }
  }

  function resetGarden() {
    hideWhisper();
    Audio.stopHold(true);
    Audio.playReset();
    Audio.resetBgmTransition();

    state.isHolding = false;
    state.pointerActive = false;
    state.progress = 0;
    state.growRate = 0;
    state.fullBloomPlayed = false;
    state.hasShedFirst = false;
    state.sparkles = [];
    state.fallingPetals = [];
    state.photoBag = [];
    clearFloatingPhotos();

    state.seed = (state.seed + 137) % 99991;
    state.tulips = [];
    initWorld();

    whisperPercentEl.textContent = '0%';
    holdTextEl.textContent = 'TAHAN LAYAR';
    holdSubtextEl.textContent = 'tahan sampai 100% mekar';
    holdPromptEl.classList.remove('hidden');
    btnReset.classList.add('hidden');
    growthHairlineEl.classList.remove('complete');
    growthHairlineFillEl.style.width = '0%';
  }

  function updateFloatingPhotos(dt) {
    if (state.floatingPhotos.length === 0) return;
    const cardW = 112;
    const cardH = 136;
    const minX = 10;
    const maxX = Math.max(minX, state.stageW - cardW - 10);
    const minY = 54;
    const maxY = Math.max(minY, state.stageH - cardH - 18);

    for (const p of state.floatingPhotos) {
      // Smooth spring entrance scale (0.14 -> 1.0)
      const scaleForce = (1 - p.scale) * 65;
      p.scaleVel += (scaleForce - p.scaleVel * 8.5) * dt;
      p.scale += p.scaleVel * dt;

      if (!p.dragging) {
        // Gentle weightless drift with subtle friction settling to calm float speed
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Soft ambient buoyancy & gentle breeze oscillation
        p.vx += Math.cos(state.time * 0.55 + p.bobPhase) * 2.2 * dt;
        p.vy += Math.sin(state.time * 0.65 + p.bobPhase) * 2.2 * dt;

        // Keep floating speed dreamy & calm
        const speed = Math.hypot(p.vx, p.vy);
        const maxFloatSpeed = 20;
        if (speed > maxFloatSpeed) {
          const damp = Math.pow(0.18, dt);
          p.vx *= damp;
          p.vy *= damp;
        } else if (speed < 7) {
          p.vx *= 1 + 0.4 * dt;
          p.vy *= 1 + 0.4 * dt;
        }

        // Soft reflection off mobile viewport walls so photos always stay visible
        if (p.x < minX) {
          p.x = minX;
          p.vx = Math.abs(p.vx) * 0.85 + 4;
        } else if (p.x > maxX) {
          p.x = maxX;
          p.vx = -(Math.abs(p.vx) * 0.85 + 4);
        }

        if (p.y < minY) {
          p.y = minY;
          p.vy = Math.abs(p.vy) * 0.85 + 4;
        } else if (p.y > maxY) {
          p.y = maxY;
          p.vy = -(Math.abs(p.vy) * 0.85 + 4);
        }
      }

      const bobY = p.dragging ? 0 : Math.sin(state.time * p.bobSpeed + p.bobPhase) * 5;
      const rot = p.baseRot + Math.sin(state.time * 0.8 + p.bobPhase) * 4.2;
      const drawScale = p.dragging ? Math.max(1.06, p.scale) : p.scale;

      p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${(p.y + bobY).toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${drawScale.toFixed(3)})`;
    }
  }

  function update(dt) {
    state.time += dt;

    // 1. Silky smooth hold-to-bloom acceleration & release-to-stop deceleration
    const targetRate = state.isHolding && state.progress < 1 ? 1 / FULL_GROW_SECONDS : 0;
    const easing = state.isHolding ? 8.5 : 9.5;
    state.growRate += (targetRate - state.growRate) * Math.min(1, dt * easing);

    if (state.growRate > 0.0005 && state.progress < 1) {
      state.progress = Math.min(1, state.progress + state.growRate * dt);
      Audio.updateHold(state.progress);
      growthHairlineFillEl.style.width = `${(state.progress * 100).toFixed(2)}%`;
      if (state.progress < 1) {
        whisperPercentEl.textContent = `${Math.min(99, Math.round(state.progress * 100))}%`;
      }

      if (Math.random() < dt * 16) {
        const p = TULIP_PALETTES[Math.floor(Math.random() * TULIP_PALETTES.length)];
        spawnSparkle(
          state.pointerX + (Math.random() - 0.5) * 18,
          state.pointerY + (Math.random() - 0.5) * 18,
          p.spark,
          -18,
          Math.random() > 0.6 ? 'cross' : 'dot'
        );
      }

      // Full bloom celebration!
      if (state.progress >= 1 && !state.fullBloomPlayed) {
        state.fullBloomPlayed = true;
        state.isHolding = false;
        Audio.stopHold(false);
        Audio.playFullGardenChord();
        growthHairlineEl.classList.add('complete');
        if (navigator.vibrate) navigator.vibrate([15, 45, 25]);

        for (let i = 0; i < 24; i++) {
          const t = state.tulips[i % state.tulips.length];
          if (!t.shedding) {
            spawnSparkle(t.tipX, t.tipY - 4, t.palette.spark, -20, 'cross');
          }
        }

        // Clean 100% neon text with zero box -> invite user to click any flower!
        showWhisper('klik bunganya', { ready: true });
        holdTextEl.textContent = 'KLIK BUNGANYA';
        holdSubtextEl.textContent = 'klik bunga mana saja ✨';
        holdPromptEl.classList.remove('hidden');
      }
    }

    // 2. Touch aura fade
    const auraTarget = state.pointerActive ? 1 : 0;
    state.holdAura += (auraTarget - state.holdAura) * Math.min(1, dt * 8);

    // 3. Per-tulip interactive spring sway, shedding progress & bloom chimes
    for (const t of state.tulips) {
      const springForce = -t.pushOffset * 28;
      t.pushVel += (springForce - t.pushVel * 4.8) * dt;
      t.pushOffset += t.pushVel * dt;
      t.pushOffset = Math.max(-12, Math.min(12, t.pushOffset));

      t.glowBoost = Math.max(0, t.glowBoost - dt * 1.4);

      if (t.shedding && t.shedProgress < 1) {
        t.shedProgress = Math.min(1, t.shedProgress + dt * 1.55);
      }

      if (!t.shedding && !t.chimePlayed && t.openAmt > 0.45) {
        t.chimePlayed = true;
        if (t.id % 2 === 0) Audio.playTulipBloom(t.id);
        t.glowBoost = 0.85;
        for (let k = 0; k < 3; k++) {
          spawnSparkle(
            t.tipX + (Math.random() - 0.5) * 8,
            t.tipY - 4,
            t.palette.spark,
            -15,
            k === 0 ? 'cross' : 'dot'
          );
        }
      }
    }

    // 4. Ambient blooming pollen sparkles (zero array allocation per frame!)
    if (state.progress > 0.25 && state.tulips.length > 0 && Math.random() < dt * (2.5 + state.progress * 4.5)) {
      const pick = state.tulips[Math.floor(Math.random() * state.tulips.length)];
      if (!pick.shedding && pick.openAmt > 0.35) {
        spawnSparkle(
          pick.tipX + (Math.random() - 0.5) * 8,
          pick.tipY - 5,
          pick.palette.spark,
          -9,
          Math.random() > 0.7 ? 'cross' : 'dot'
        );
      }
    }

    // 5. Update shed falling pixel petals
    for (let i = state.fallingPetals.length - 1; i >= 0; i--) {
      const fp = state.fallingPetals[i];
      fp.life -= dt;
      if (fp.life <= 0 || fp.y > state.vh + 8) {
        state.fallingPetals.splice(i, 1);
        continue;
      }
      fp.vy = Math.min(28, fp.vy + fp.gravity * dt);
      fp.vx *= Math.pow(0.42, dt);
      fp.spin += fp.spinSpeed * dt;
      fp.x += (fp.vx + Math.sin(state.time * 2.4 + fp.swayPhase) * fp.swayAmp) * dt;
      fp.y += fp.vy * dt;
    }

    // 6. Update sparkles
    for (let i = state.sparkles.length - 1; i >= 0; i--) {
      const sp = state.sparkles[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        state.sparkles.splice(i, 1);
        continue;
      }
      sp.x += (sp.vx + Math.sin(state.time * 3 + sp.phase) * 5) * dt;
      sp.y += sp.vy * dt;
      sp.vx *= Math.pow(0.35, dt);
    }

    // 7. Shooting star
    const ss = state.shootingStar;
    if (!ss.active) {
      ss.cooldown -= dt;
      if (ss.cooldown <= 0) {
        ss.active = true;
        ss.x = state.vw * (0.15 + Math.random() * 0.45);
        ss.y = 8 + Math.random() * (state.vh * 0.14);
        ss.vx = 58 + Math.random() * 28;
        ss.vy = 18 + Math.random() * 12;
      }
    } else {
      ss.x += ss.vx * dt;
      ss.y += ss.vy * dt;
      if (ss.x > state.vw + 16 || ss.y > state.vh * 0.35) {
        ss.active = false;
        ss.cooldown = 5.5 + Math.random() * 6.5;
      }
    }

    // 8. Butterflies
    for (const b of state.butterflies) {
      b.angle += b.speed * dt;
    }

    // 9. Floating photo cards physics
    updateFloatingPhotos(dt);
  }

  function renderGlowLayer() {
    const { gw, gh, vw, vh, time, progress } = state;
    const sx = gw / vw;
    const sy = gh / vh;

    glowCtx.clearRect(0, 0, gw, gh);

    // 1. Pre-baked neon aurora clouds (zero createRadialGradient per frame!)
    const auroraAlpha = 0.24 + progress * 0.16;

    const r1 = gw * 0.72;
    const ax1 = gw * (0.28 + Math.sin(time * 0.35) * 0.1);
    const ay1 = gh * (0.24 + Math.cos(time * 0.28) * 0.05);
    glowCtx.globalAlpha = auroraAlpha;
    glowCtx.drawImage(GLOW_STAMPS.auroraPink, ax1 - r1, ay1 - r1, r1 * 2, r1 * 2);

    const r2 = gw * 0.65;
    const ax2 = gw * (0.76 + Math.cos(time * 0.31) * 0.09);
    const ay2 = gh * (0.36 + Math.sin(time * 0.26) * 0.06);
    glowCtx.globalAlpha = 0.18 + progress * 0.14;
    glowCtx.drawImage(GLOW_STAMPS.auroraCyan, ax2 - r2, ay2 - r2, r2 * 2, r2 * 2);

    const r3 = gw * 0.85;
    glowCtx.globalAlpha = 0.18 + progress * 0.14;
    glowCtx.drawImage(GLOW_STAMPS.auroraMist, gw * 0.5 - r3, gh * 0.96 - r3, r3 * 2, r3 * 2);

    // 2. Pre-baked neon tulip halos
    glowCtx.save();
    glowCtx.globalCompositeOperation = 'screen';
    for (const t of state.tulips) {
      if (t.growth < 0.35 || t.shedProgress >= 0.95) continue;
      const bloomHalo = Math.min(1, (t.growth - 0.35) / 0.65) * (1 - t.shedProgress);
      const pulse = 0.85 + Math.sin(time * 2.2 + t.swayPhase) * 0.15 + t.glowBoost * 0.55;
      const hx = t.tipX * sx;
      const hy = (t.tipY - 5) * sy;
      const rad = (16 + t.openAmt * 18 + t.glowBoost * 12) * sx;

      glowCtx.globalAlpha = bloomHalo * 0.52 * pulse;
      glowCtx.drawImage(GLOW_STAMPS.palettes[t.paletteIdx], hx - rad, hy - rad, rad * 2, rad * 2);
    }

    if (state.holdAura > 0.02) {
      const fx = state.pointerX * sx;
      const fy = state.pointerY * sy;
      const r = (24 + Math.sin(time * 6) * 4) * sx;
      glowCtx.globalAlpha = state.holdAura;
      glowCtx.drawImage(GLOW_STAMPS.finger, fx - r, fy - r, r * 2, r * 2);
    }
    glowCtx.restore();
    glowCtx.globalAlpha = 1;
  }

  function renderPixelLayer() {
    const { vw, vh, time, progress } = state;

    pxCtx.clearRect(0, 0, vw, vh);

    drawBackgroundPixels(pxCtx, vw, vh, time, state.stars, state.shootingStar, progress);

    const windWave = Math.sin(time * 0.9) * 0.65 + Math.sin(time * 2.1) * 0.25;

    // Ultra-fast batched 3-layer tulip garden renderer
    drawTulipGarden(pxCtx, state.tulips, vw, vh, progress, time, windWave);

    // Fluttering shed petals
    for (const fp of state.fallingPetals) {
      drawFallingPetal(pxCtx, fp);
    }

    // Fireflies
    for (const f of state.fireflies) {
      const fx = Math.round(f.baseX + Math.sin(time * f.speedX + f.phase) * f.ampX);
      const fy = Math.round(f.baseY + Math.cos(time * f.speedY + f.phase) * f.ampY);
      const pulse = (Math.sin(time * 3.6 + f.phase) + 1) * 0.5;
      if (pulse > 0.25) {
        pxCtx.fillStyle = f.color;
        pxCtx.globalAlpha = 0.28 + pulse * 0.32;
        pxCtx.fillRect(fx - 1, fy, 3, 1);
        pxCtx.fillRect(fx, fy - 1, 1, 3);
        pxCtx.globalAlpha = 1;
        pxCtx.fillStyle = '#ffffff';
        pxCtx.fillRect(fx, fy, 1, 1);
      }
    }

    // Butterflies
    for (const b of state.butterflies) {
      if (progress < b.minProg) continue;
      const bx = b.x + Math.cos(b.angle) * b.rx;
      const by = b.y + Math.sin(b.angle * 1.7) * b.ry;
      const frame = Math.floor(time * b.flap) % 2;
      drawButterfly(pxCtx, bx, by, frame, b.c1, b.c2);
    }

    // Sparkles
    for (const sp of state.sparkles) {
      const alpha = Math.min(1, sp.life / 0.45);
      const x = Math.round(sp.x);
      const y = Math.round(sp.y);
      pxCtx.globalAlpha = alpha;
      pxCtx.fillStyle = sp.color;
      if (sp.kind === 'cross') {
        pxCtx.fillRect(x - 1, y, 3, 1);
        pxCtx.fillRect(x, y - 1, 1, 3);
        pxCtx.fillStyle = '#ffffff';
        pxCtx.fillRect(x, y, 1, 1);
      } else {
        pxCtx.fillRect(x, y, 1, 1);
      }
    }
    pxCtx.globalAlpha = 1;

    // Crisp pixel magic ring while holding
    if (state.holdAura > 0.08) {
      const fx = Math.round(state.pointerX);
      const fy = Math.round(state.pointerY);
      const r = 7 + Math.round(Math.sin(time * 6.5) * 1.8);
      pxCtx.globalAlpha = state.holdAura * 0.85;
      for (let i = 0; i < 8; i++) {
        const a = time * 2.4 + (i * Math.PI) / 4;
        const ox = Math.round(fx + Math.cos(a) * r);
        const oy = Math.round(fy + Math.sin(a) * r);
        pxCtx.fillStyle = i % 2 === 0 ? '#ffe0f4' : '#7df9ff';
        pxCtx.fillRect(ox, oy, 1, 1);
      }
      pxCtx.globalAlpha = 1;
    }
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    state.frameCount++;
    update(dt);
    // Soft ambient neon glow updates at 30fps (indistinguishable & halves mobile GPU load!)
    if ((state.frameCount & 1) === 0 || state.holdAura > 0.05) {
      renderGlowLayer();
    }
    renderPixelLayer();
    requestAnimationFrame(loop);
  }

  // Stage pointer listeners
  stageEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || e.target.closest('.floating-photo') || e.target.closest('.photo-lightbox')) {
      return;
    }
    e.preventDefault();
    if (stageEl.setPointerCapture) {
      try {
        stageEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    beginPointer(e.clientX, e.clientY, e.pointerId);
  });

  stageEl.addEventListener('pointermove', (e) => {
    if (!state.pointerActive || e.pointerId !== state.pointerId) return;
    e.preventDefault();
    movePointer(e.clientX, e.clientY);
  });

  stageEl.addEventListener('pointerup', (e) => {
    if (e.pointerId !== state.pointerId) return;
    endPointer(e.clientX, e.clientY);
  });

  stageEl.addEventListener('pointercancel', () => endPointer());
  window.addEventListener('blur', () => endPointer());
  stageEl.addEventListener('contextmenu', (e) => e.preventDefault());

  // Lightbox close handlers
  lightboxEl.addEventListener('click', (e) => {
    if (e.target === lightboxEl) closeLightbox();
  });
  lightboxCloseEl.addEventListener('click', (e) => {
    e.stopPropagation();
    closeLightbox();
  });

  // Keyboard support (Spacebar to hold-grow, Escape to close lightbox)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      closeLightbox();
      return;
    }
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      const rect = pixelCanvas.getBoundingClientRect();
      beginPointer(rect.left + rect.width * 0.5, rect.top + rect.height * 0.65, -1);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') endPointer();
  });

  btnSound.addEventListener('click', (e) => {
    e.stopPropagation();
    const muted = Audio.toggleMute();
    btnSound.classList.toggle('muted', muted);
    soundIconEl.textContent = muted ? '✕' : '♪';
  });

  btnReset.addEventListener('click', (e) => {
    e.stopPropagation();
    resetGarden();
  });

  window.addEventListener('resize', resize);

  resize();
  requestAnimationFrame(loop);
})();
