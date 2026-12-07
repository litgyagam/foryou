// Procedural pixel-art neon tulip garden & luminous midnight meadow renderer
(function () {
  // 6 distinct yet color-matched neon-pastel tulip palettes
  const TULIP_PALETTES = [
    {
      id: 'rose',
      outline: '#360c2d',
      pDark: '#c92672',
      pMid: '#ff4f9f',
      pLight: '#ffa3d0',
      pSpec: '#fff0f8',
      core: '#ffe88a',
      glow: 'rgba(255, 72, 160, 0.42)',
      spark: '#ff8cc8',
    },
    {
      id: 'lavender',
      outline: '#220e45',
      pDark: '#7b3ee6',
      pMid: '#b570ff',
      pLight: '#dfc2ff',
      pSpec: '#f8efff',
      core: '#ffeb99',
      glow: 'rgba(176, 108, 255, 0.42)',
      spark: '#d4a6ff',
    },
    {
      id: 'coral',
      outline: '#3d1022',
      pDark: '#d63e55',
      pMid: '#ff6e7a',
      pLight: '#ffb5b0',
      pSpec: '#fff0ea',
      core: '#fff09e',
      glow: 'rgba(255, 105, 120, 0.42)',
      spark: '#ff9ea6',
    },
    {
      id: 'cyan',
      outline: '#0d2347',
      pDark: '#1c82cc',
      pMid: '#4ac8ff',
      pLight: '#a8ecff',
      pSpec: '#edfaff',
      core: '#fff2a6',
      glow: 'rgba(74, 200, 255, 0.40)',
      spark: '#8ce3ff',
    },
    {
      id: 'orchid',
      outline: '#330d40',
      pDark: '#b328cc',
      pMid: '#e85eff',
      pLight: '#f6b8ff',
      pSpec: '#fff0ff',
      core: '#ffea8f',
      glow: 'rgba(232, 94, 255, 0.42)',
      spark: '#f29eff',
    },
    {
      id: 'gold',
      outline: '#3b1e12',
      pDark: '#d97a1a',
      pMid: '#ffbe3d',
      pLight: '#ffe68c',
      pSpec: '#fffbe3',
      core: '#ffffff',
      glow: 'rgba(255, 190, 61, 0.40)',
      spark: '#ffdf78',
    },
  ];

  // Luminous emerald-teal stem & tulip leaf colors per depth layer
  const STEM_LAYERS = [
    // Layer 0 (Back: deeper atmospheric teal-emerald)
    { outline: '#0b1e2e', dark: '#114d54', mid: '#1b7a73', light: '#3cc7a8' },
    // Layer 1 (Mid: vibrant neon jade)
    { outline: '#0a222b', dark: '#145e59', mid: '#22a382', light: '#57ebb8' },
    // Layer 2 (Front: bright glowing mint-emerald)
    { outline: '#0b262a', dark: '#186e5e', mid: '#2ab88a', light: '#73ffca' },
  ];

  // Reusable local pixel scratch buffer for crisp tulip head rasterization (zero per-frame GC)
  const BUF_SIZE = 44;
  const HALF_BUF = BUF_SIZE >> 1;
  const pixelBuf = new Uint8Array(BUF_SIZE * BUF_SIZE);

  // Pixel butterfly (2 wing-flap frames, 9x7)
  const BUTTERFLY_FRAMES = [
    [
      '.o.....o.',
      'oAo...oAo',
      'oABo.oBAo',
      '.oAoboAo.',
      '..oAoAo..',
      '..oo.oo..',
    ],
    [
      '.........',
      '..o...o..',
      '.oAo.oAo.',
      '.oABoBAo.',
      '..ooboo..',
      '...oAo...',
    ],
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Deterministic pseudo-random helper for balanced natural meadow composition
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Generate 28 harmoniously arranged layered tulips that fill ~88-90% of the mobile screen
  function generateTulipGarden(vw, vh, seed = 2026) {
    const rand = mulberry32(seed);
    const tulips = [];
    const groundY = vh - 6;

    // 3 depth layers: back (tallest up to ~86% height), mid (~56-75%), front (~28-50%)
    const layerConfigs = [
      { layer: 0, count: 10, minH: 0.68, maxH: 0.85, headScale: 0.94, baseStart: 0.14, spanStart: 0.40 },
      { layer: 1, count: 10, minH: 0.44, maxH: 0.67, headScale: 1.06, baseStart: 0.03, spanStart: 0.44 },
      { layer: 2, count: 8,  minH: 0.22, maxH: 0.43, headScale: 1.15, baseStart: 0.18, spanStart: 0.42 },
    ];

    let globalId = 0;

    for (const cfg of layerConfigs) {
      let lastColorIdx = -1;
      for (let i = 0; i < cfg.count; i++) {
        // Evenly spread across width with organic jitter so edge-to-edge feels lush
        const margin = cfg.layer === 1 ? 0.05 : 0.07;
        const frac = cfg.count === 1 ? 0.5 : i / (cfg.count - 1);
        const jitter = (rand() - 0.5) * (0.65 / cfg.count);
        const normX = clamp(margin + frac * (1 - margin * 2) + jitter, 0.05, 0.95);
        const baseX = Math.round(normX * vw);

        // Pick a color-matched palette distinct from immediate neighbor
        let colorIdx = Math.floor(rand() * TULIP_PALETTES.length);
        if (colorIdx === lastColorIdx) {
          colorIdx = (colorIdx + 1 + Math.floor(rand() * (TULIP_PALETTES.length - 1))) % TULIP_PALETTES.length;
        }
        lastColorIdx = colorIdx;

        // Natural arch-bell height profile (slightly taller toward center, lush on sides too)
        const centerDist = Math.abs(normX - 0.5) * 2; // 0 at center, 1 at edges
        const edgeDip = centerDist * 0.07;
        const hRatio = clamp(
          cfg.minH + rand() * (cfg.maxH - cfg.minH) - edgeDip,
          0.18,
          0.86
        );
        const maxStemH = Math.round(vh * hRatio);

        // Make central mid-layer hero tulips start right away at 0.0 for instant hold delight!
        const isHero = cfg.layer === 1 && (i === 4 || i === 5);
        const distFromCenterDelay = centerDist * 0.20;
        const growDur = isHero ? 0.36 : 0.34 + rand() * 0.12;
        const rawStart = isHero
          ? (i === 4 ? 0.0 : 0.04)
          : cfg.baseStart + distFromCenterDelay * 0.6 + rand() * cfg.spanStart;
        const startAt = clamp(rawStart, 0.0, 0.98 - growDur);

        tulips.push({
          id: globalId++,
          layer: cfg.layer,
          palette: TULIP_PALETTES[colorIdx],
          paletteIdx: colorIdx,
          baseX,
          baseY: groundY + (cfg.layer === 2 ? 4 : cfg.layer === 1 ? 1 : -1),
          maxStemH,
          lean: (rand() - 0.5) * 16 + (normX - 0.5) * 7, // gentle natural outward bouquet lean
          headScale: cfg.headScale * (0.9 + rand() * 0.2),
          startAt,
          growDur,
          swayPhase: rand() * Math.PI * 2,
          swayFreq: 1.2 + rand() * 0.65,
          swayAmp: 1.6 + (maxStemH / vh) * 3.8,
          leafDir: rand() > 0.5 ? 1 : -1,
          leafHeightL: 0.30 + rand() * 0.20,
          leafHeightR: 0.26 + rand() * 0.22,
          // Interactive spring sway when touched/brushed
          pushOffset: 0,
          pushVel: 0,
          glowBoost: 0,
          // Click-to-shed state (luruh)
          shedding: false,
          shedProgress: 0,
          // Audio bloom chime trigger flag
          chimePlayed: false,
          // Computed each frame for glow canvas & touch interaction
          tipX: baseX,
          tipY: groundY,
          openAmt: 0,
          growth: 0,
        });
      }
    }

    // Sort back-to-front by layer, then slightly taller behind shorter within each layer
    tulips.sort((a, b) => a.layer - b.layer || b.maxStemH - a.maxStemH);
    return tulips;
  }

  // Draw crisp glowing pixel ground mist & distant luminous hills
  function drawBackgroundPixels(ctx, vw, vh, time, stars, shootingStar, progress) {
    // Twinkling pixel stars in upper/mid sky
    for (const s of stars) {
      const tw = Math.sin(time * s.speed + s.phase);
      if (tw < -0.5) continue;
      ctx.fillStyle = tw > 0.55 ? s.brightColor : s.dimColor;
      ctx.fillRect(s.x, s.y, 1, 1);
      if (s.big && tw > 0.35) {
        ctx.fillStyle = 'rgba(255, 240, 255, 0.45)';
        ctx.fillRect(s.x - 1, s.y, 3, 1);
        ctx.fillRect(s.x, s.y - 1, 1, 3);
      }
    }

    // Occasional pixel shooting star across top sky
    if (shootingStar.active) {
      const sx = Math.round(shootingStar.x);
      const sy = Math.round(shootingStar.y);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 2, 1);
      ctx.fillStyle = '#a8ecff';
      ctx.fillRect(sx - 2, sy - 1, 2, 1);
      ctx.fillStyle = 'rgba(168, 236, 255, 0.5)';
      ctx.fillRect(sx - 5, sy - 2, 3, 1);
      ctx.fillStyle = 'rgba(182, 120, 255, 0.25)';
      ctx.fillRect(sx - 8, sy - 3, 3, 1);
    }

    // Soft glowing dark-indigo silhouette meadow horizon at very bottom
    const horizonY = vh - 14;
    for (let x = 0; x < vw; x++) {
      const hill = Math.round(Math.sin(x * 0.045 + 0.8) * 3 + Math.cos(x * 0.09) * 1.5);
      const hy = horizonY - hill;
      // Subtle luminous teal-violet rim pixel on hill crest
      ctx.fillStyle = progress > 0.05 ? 'rgba(94, 245, 197, 0.28)' : 'rgba(182, 120, 255, 0.22)';
      ctx.fillRect(x, hy, 1, 1);
      ctx.fillStyle = '#130e2b';
      ctx.fillRect(x, hy + 1, 1, vh - hy);
    }

    // Tiny swaying neon grass blades along the bottom ground
    const bladeSway = Math.round(Math.sin(time * 2.1));
    for (let x = 3; x < vw - 2; x += 6) {
      const gy = vh - 4 - ((x * 5) % 4);
      ctx.fillStyle = '#185e5a';
      ctx.fillRect(x, gy - 2, 1, 3);
      ctx.fillStyle = '#38d9a9';
      ctx.fillRect(x + bladeSway, gy - 3, 1, 1);
    }
  }

  // Draw a crisp curved pixel tulip leaf growing smoothly from the lower stem
  function drawPixelLeaf(ctx, startX, startY, length, side, curveH, stemColors) {
    if (length < 2) return;
    const steps = Math.max(6, Math.ceil(length * 1.6));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      // Graceful outward-and-upward sword-leaf arc
      const lx = startX + side * (Math.pow(t, 1.15) * length * 0.56);
      const ly = startY - Math.sin(t * Math.PI * 0.62) * curveH;
      // Sword-leaf thickness: widest near lower-middle, tapering to sharp 1px tip
      const halfThick = Math.max(0, Math.round(Math.sin(Math.pow(t, 0.65) * Math.PI) * 2.1));
      const px = Math.round(lx);
      const py = Math.round(ly);

      // Fill leaf cross-section with crisp dark edge + emerald mid + glowing mint upper edge
      for (let w = -halfThick; w <= halfThick; w++) {
        const cx = px + w;
        if (w === halfThick * side) {
          ctx.fillStyle = t > 0.25 ? stemColors.light : stemColors.mid;
        } else if (w === -halfThick * side) {
          ctx.fillStyle = stemColors.dark;
        } else {
          ctx.fillStyle = stemColors.mid;
        }
        ctx.fillRect(cx, py, 1, 1);
      }
      // Subtle lower dark edge pixel
      if (halfThick >= 1 && i < steps - 1) {
        ctx.fillStyle = stemColors.outline;
        ctx.fillRect(px - side * (halfThick + 1), py, 1, 1);
      }
    }
  }

  // Stamp a single pointed tulip petal into the local pixel buffer
  function stampTulipPetal(cx, baseY, rw, rh, angle, darkCode, midCode, lightCode, specCode, greenBlend, rimShade = false) {
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Tight bounding scan in buffer space
    const maxR = Math.ceil(Math.max(rw, rh) + 3);
    const minX = Math.max(1, Math.floor(cx - maxR));
    const maxX = Math.min(BUF_SIZE - 2, Math.ceil(cx + maxR));
    const minY = Math.max(1, Math.floor(baseY - maxR));
    const maxY = Math.min(BUF_SIZE - 2, Math.ceil(baseY + 4));

    for (let y = minY; y <= maxY; y++) {
      const dy = baseY - y; // upward from petal base
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        // Rotate point into petal's local (u, v) frame
        const u = dx * cosA - dy * sinA;
        const vDist = dx * sinA + dy * cosA;
        const v = vDist / rh;
        if (v < 0 || v > 1) continue;

        // Classic pointed-oval tulip petal contour
        const halfW = rw * Math.sin(Math.pow(v, 0.72) * Math.PI);
        if (Math.abs(u) <= halfW) {
          let code = midCode;
          // Green calyx base blend when still a young bud
          if (greenBlend > 0.05 && v < greenBlend * 0.45) {
            code = 11; // bud calyx green
          } else if (rimShade && v > 0.18 && v < 0.82 && Math.abs(u) > halfW - 1.1) {
            code = darkCode; // crisp petal-overlap crease for authentic pixel depth!
          } else if (v < 0.24) {
            code = darkCode; // deeper shaded tulip cup base
          } else if (v > 0.84 && Math.abs(u) < halfW * 0.7 && specCode) {
            code = specCode; // luminous neon tip specular!
          } else if (v > 0.64 || (v > 0.35 && u < -halfW * 0.35)) {
            code = lightCode; // soft upper-left neon highlight
          } else if (u > halfW * 0.55) {
            code = darkCode; // right-side shadow contour
          }
          pixelBuf[y * BUF_SIZE + x] = code;
        }
      }
    }
  }

  // Render a crisp, smoothly opening procedural pixel-art tulip head at (tipX, tipY)
  function drawPixelTulipHead(ctx, tipX, tipY, tiltAngle, budScale, openAmt, palette, stemColors, shedProgress = 0) {
    if (budScale <= 0.04 || shedProgress >= 0.99) return;

    pixelBuf.fill(0);

    const cx = HALF_BUF;
    const baseY = BUF_SIZE - 8;

    // When shedding, petals open wider and shrink/dissolve cleanly into falling petals
    const shedShrink = 1 - shedProgress * 0.65;
    const shedSpread = shedProgress * 0.48;

    // Dimensions scale smoothly with budScale & openAmt
    const petalH = (5.5 + budScale * 11.2) * (1 + openAmt * 0.06) * shedShrink;
    const petalW = (2.2 + budScale * 4.1) * (1 + openAmt * 0.14) * shedShrink;
    const greenBlend = clamp(1 - budScale * 1.45, 0, 1);

    // 1. Back inner crown petals (form soft tulip goblet crown peeking from behind)
    const backSpread = 0.06 + openAmt * 0.17 + shedSpread * 0.6;
    stampTulipPetal(cx, baseY - 1.5, petalW * 0.76, petalH * 1.03, tiltAngle - backSpread, 1, 2, 2, 0, greenBlend);
    stampTulipPetal(cx, baseY - 1.5, petalW * 0.76, petalH * 1.03, tiltAngle + backSpread, 1, 2, 2, 0, greenBlend);

    // 2. Warm luminous glowing neon heart peeking inside the open tulip goblet!
    if (openAmt > 0.24 && shedProgress < 0.7) {
      const coreScale = smoothstep(0.24, 0.95, openAmt) * (1 - shedProgress);
      stampTulipPetal(
        cx,
        baseY - 2.5,
        petalW * 0.58 * coreScale,
        petalH * (0.94 * coreScale),
        tiltAngle,
        3,
        3,
        3,
        3,
        0
      );
    }

    // 3. Left & right outer sweeping tulip petals (smoothly unfurl outward!)
    const sideSpread = 0.10 + openAmt * 0.36 + shedSpread;
    const sideShiftX = openAmt * 1.45 + shedProgress * 4.5;
    stampTulipPetal(
      cx - sideShiftX,
      baseY + shedProgress * 2.5,
      petalW * 0.92,
      petalH * 0.98,
      tiltAngle - sideSpread,
      4,
      5,
      6,
      10,
      greenBlend
    );
    stampTulipPetal(
      cx + sideShiftX,
      baseY + shedProgress * 2.5,
      petalW * 0.92,
      petalH * 0.98,
      tiltAngle + sideSpread,
      4,
      5,
      6,
      10,
      greenBlend
    );

    // 4. Front center tulip cup petal (with crisp edge-crease separation!)
    stampTulipPetal(
      cx,
      baseY + 0.5 + shedProgress * 3.0,
      petalW * (0.94 + openAmt * 0.10),
      petalH * (0.92 - openAmt * 0.09),
      tiltAngle,
      7,
      8,
      9,
      10,
      greenBlend,
      openAmt > 0.2
    );

    // Ordered pixel-dither dissolve when shedding!
    if (shedProgress > 0.08) {
      for (let y = 1; y < BUF_SIZE - 1; y++) {
        const rowOff = y * BUF_SIZE;
        for (let x = 1; x < BUF_SIZE - 1; x++) {
          if (!pixelBuf[rowOff + x]) continue;
          const bayer = (((x & 1) << 1) | (y & 1)) * 0.22 + (((x + y) & 3) * 0.04);
          if (shedProgress > bayer + 0.12) {
            pixelBuf[rowOff + x] = 0;
          }
        }
      }
    }

    // Palette lookup table for buffer codes
    const colorLUT = [
      null,
      palette.pDark,   // 1: back shadow
      palette.pMid,    // 2: back mid
      palette.core,    // 3: warm luminous cup heart
      palette.pDark,   // 4: side shadow
      palette.pMid,    // 5: side mid
      palette.pLight,  // 6: side highlight
      palette.pDark,   // 7: front shadow
      palette.pMid,    // 8: front mid
      palette.pLight,  // 9: front highlight
      palette.pSpec,   // 10: neon specular tip
      stemColors.mid,  // 11: bud calyx green
    ];

    const drawX = Math.round(tipX - cx);
    const drawY = Math.round(tipY - baseY);

    // Pass 1: Crisp 1px deep jewel-indigo outline around the tulip silhouette
    ctx.fillStyle = palette.outline;
    for (let y = 1; y < BUF_SIZE - 1; y++) {
      const rowOff = y * BUF_SIZE;
      for (let x = 1; x < BUF_SIZE - 1; x++) {
        if (pixelBuf[rowOff + x] !== 0) continue;
        if (
          pixelBuf[rowOff + x - 1] ||
          pixelBuf[rowOff + x + 1] ||
          pixelBuf[rowOff - BUF_SIZE + x] ||
          pixelBuf[rowOff + BUF_SIZE + x]
        ) {
          ctx.fillRect(drawX + x, drawY + y, 1, 1);
        }
      }
    }

    // Pass 2: Shaded neon tulip pixels
    for (let y = 1; y < BUF_SIZE - 1; y++) {
      const rowOff = y * BUF_SIZE;
      for (let x = 1; x < BUF_SIZE - 1; x++) {
        const code = pixelBuf[rowOff + x];
        if (!code) continue;
        ctx.fillStyle = colorLUT[code];
        ctx.fillRect(drawX + x, drawY + y, 1, 1);
      }
    }
  }

  // Draw one complete living pixel tulip (curved stem + 2 sword leaves + smoothly blooming head)
  function drawTulip(ctx, tulip, gardenProgress, time, windWave) {
    // Continuous local growth 0.0 -> 1.0
    const rawG = (gardenProgress - tulip.startAt) / tulip.growDur;
    const g = clamp(rawG, 0, 1);
    tulip.growth = g;
    if (g <= 0.002) {
      tulip.openAmt = 0;
      tulip.tipX = tulip.baseX;
      tulip.tipY = tulip.baseY;
      return;
    }

    const stemColors = STEM_LAYERS[tulip.layer];

    // Smooth organic growth sub-curves:
    // 1) Stem smoothly elongates from 0.0 -> 0.68
    const stemT = smoothstep(0.0, 0.68, g);
    // 2) Sword leaves smoothly unfurl from 0.14 -> 0.72
    const leafT = smoothstep(0.14, 0.72, g);
    // 3) Bud swells smoothly from 0.34 -> 0.76
    const budScale = smoothstep(0.34, 0.76, g) * tulip.headScale;
    // 4) Tulip petals unfurl smoothly from 0.54 -> 1.0
    const openAmt = smoothstep(0.54, 1.0, g);
    tulip.openAmt = openAmt;

    // Gentle layered wind sway + interactive finger brush sway!
    const sway =
      (Math.sin(time * tulip.swayFreq + tulip.swayPhase) * tulip.swayAmp +
        windWave * tulip.swayAmp * 0.45 +
        tulip.pushOffset) *
      stemT;

    const curH = tulip.maxStemH * stemT;
    const p0x = tulip.baseX;
    const p0y = tulip.baseY;
    const p2x = tulip.baseX + tulip.lean * stemT + sway;
    const p2y = tulip.baseY - curH;
    // Smooth quadratic bezier control point gives natural stem curve
    const p1x = tulip.baseX + tulip.lean * 0.32 * stemT + sway * 0.35;
    const p1y = tulip.baseY - curH * 0.52;

    tulip.tipX = p2x;
    tulip.tipY = p2y;

    // Draw sword-like tulip leaves first (hugging the lower stem, gracefully capped)
    if (leafT > 0.05) {
      const leafBase1Y = p0y - Math.min(curH * 0.20, 10);
      const leafBase1X = p0x + (p1x - p0x) * 0.16;
      const leafLen1 = Math.min(54, tulip.maxStemH * tulip.leafHeightL) * leafT;
      drawPixelLeaf(ctx, leafBase1X, leafBase1Y, leafLen1, -tulip.leafDir, leafLen1 * 0.92, stemColors);

      const leafBase2Y = p0y - Math.min(curH * 0.28, 14);
      const leafBase2X = p0x + (p1x - p0x) * 0.22;
      const leafLen2 = Math.min(48, tulip.maxStemH * tulip.leafHeightR) * leafT;
      drawPixelLeaf(ctx, leafBase2X, leafBase2Y, leafLen2, tulip.leafDir, leafLen2 * 0.85, stemColors);
    }

    // Draw smooth pixel bezier stem (2-3px shaded pixel stem)
    const steps = Math.max(4, Math.ceil(curH * 1.4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const sx = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
      const sy = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;
      const px = Math.round(sx);
      const py = Math.round(sy);

      // Subtle dark outline + emerald core + luminous mint highlight on left edge
      ctx.fillStyle = stemColors.dark;
      ctx.fillRect(px + 1, py, 1, 1);
      ctx.fillStyle = stemColors.mid;
      ctx.fillRect(px, py, 1, 1);
      if (t > 0.15) {
        ctx.fillStyle = stemColors.light;
        ctx.fillRect(px - 1, py, 1, 1);
      }
    }

    // Tiny green sprout tip before bud forms
    if (budScale <= 0.12 && curH >= 2) {
      ctx.fillStyle = stemColors.light;
      ctx.fillRect(Math.round(p2x) - 1, Math.round(p2y) - 1, 2, 2);
    }

    // Compute natural stem tangent angle at the tip so tulip head tilts organically with the breeze!
    const dxTip = p2x - p1x;
    const dyTip = p1y - p2y;
    const rawTilt = Math.atan2(dxTip, Math.max(8, dyTip));
    const tiltAngle = clamp(rawTilt * 0.55, -0.32, 0.32);

    // Draw the smoothly blooming (or gracefully shedding) pixel tulip head!
    if (tulip.shedProgress >= 0.99) {
      // Soft glowing calyx tip left behind after shedding
      ctx.fillStyle = stemColors.light;
      ctx.fillRect(Math.round(p2x) - 1, Math.round(p2y) - 1, 2, 2);
      ctx.fillStyle = tulip.palette.core;
      ctx.fillRect(Math.round(p2x), Math.round(p2y) - 1, 1, 1);
    } else if (budScale > 0.04) {
      drawPixelTulipHead(
        ctx,
        p2x,
        p2y + 1,
        tiltAngle,
        budScale,
        openAmt,
        tulip.palette,
        stemColors,
        tulip.shedProgress
      );
    }
  }

  // Draw a crisp tumbling falling pixel petal shed from a clicked tulip
  function drawFallingPetal(ctx, petal) {
    const x = Math.round(petal.x);
    const y = Math.round(petal.y);
    const flip = Math.sin(petal.spin) > 0;
    const alpha = clamp(petal.life / 0.8, 0, 1);

    ctx.save();
    ctx.globalAlpha = alpha;
    if (flip) {
      // Horizontal tulip petal tumble frame
      ctx.fillStyle = petal.palette.pDark;
      ctx.fillRect(x - 1, y, 3, 2);
      ctx.fillStyle = petal.palette.pMid;
      ctx.fillRect(x - 1, y, 2, 2);
      ctx.fillStyle = petal.palette.pLight;
      ctx.fillRect(x, y, 1, 1);
    } else {
      // Vertical / angled tulip petal tumble frame
      ctx.fillStyle = petal.palette.pDark;
      ctx.fillRect(x, y - 1, 2, 3);
      ctx.fillStyle = petal.palette.pMid;
      ctx.fillRect(x, y - 1, 2, 2);
      ctx.fillStyle = petal.palette.pSpec;
      ctx.fillRect(x, y - 1, 1, 1);
    }
    ctx.restore();
  }

  // Draw glowing pixel butterfly
  function drawButterfly(ctx, x, y, frameIdx, c1, c2) {
    const sprite = BUTTERFLY_FRAMES[frameIdx % BUTTERFLY_FRAMES.length];
    const startX = Math.round(x - sprite[0].length / 2);
    const startY = Math.round(y - sprite.length / 2);
    for (let r = 0; r < sprite.length; r++) {
      const row = sprite[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        if (ch === 'o') ctx.fillStyle = '#220e3d';
        else if (ch === 'b') ctx.fillStyle = '#fff5d6';
        else if (ch === 'A') ctx.fillStyle = c1;
        else if (ch === 'B') ctx.fillStyle = c2;
        ctx.fillRect(startX + c, startY + r, 1, 1);
      }
    }
  }

  window.NeonGarden = {
    TULIP_PALETTES,
    generateTulipGarden,
    drawBackgroundPixels,
    drawTulip,
    drawFallingPetal,
    drawButterfly,
  };
})();
