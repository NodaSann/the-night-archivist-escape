/* ==========================================================================
   scene.js — Hand-Drawn Canvas 2D Workshop Renderer & Idle Animations
   Logical coordinate space: 1280 x 632.
   Draws the entire single-frame room with brass, ink-teal, amber & burgundy
   lighting, animated rain, trembling clock hand, lamp flicker, and dust motes.
   ========================================================================== */

import { BOOK_SPINES, CLOCK_HOUR, CLOCK_MINUTE } from './puzzles.js';

export const SCENE_WIDTH = 1280;
export const SCENE_HEIGHT = 632;

// Deterministic PRNG so dust motes, wood grain, and decorative books look
// consistently hand-crafted across runs and screenshots.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Stateful Canvas 2D renderer holding deterministic particle fields
 * (rain streaks, glass droplets, dust motes, click ripples).
 */
export class WorkshopScene {
  constructor() {
    const rand = mulberry32(20260915);

    this.rainDrops = Array.from({ length: 64 }, () => ({
      x: 44 + rand() * 184,
      y: 48 + rand() * 286,
      len: 12 + rand() * 18,
      speed: 240 + rand() * 170,
      alpha: 0.25 + rand() * 0.45,
    }));

    this.glassBeads = Array.from({ length: 22 }, () => ({
      x: 50 + rand() * 170,
      y: 58 + rand() * 260,
      r: 1.2 + rand() * 1.9,
      speed: 6 + rand() * 14,
      wobble: rand() * Math.PI * 2,
    }));

    this.dustMotes = Array.from({ length: 34 }, () => ({
      x: 340 + rand() * 780,
      y: 120 + rand() * 440,
      r: 0.9 + rand() * 1.8,
      phase: rand() * Math.PI * 2,
      driftX: (rand() - 0.5) * 9,
      driftY: -4 - rand() * 7,
      alpha: 0.2 + rand() * 0.45,
    }));

    this.ripples = [];
    this.booksLayout = this.buildDecorativeBooks(rand);
  }

  /** Pre-build varied decorative book rows around the 4 numbered focal folios. */
  buildDecorativeBooks(rand) {
    const palettes = [
      ['#3b2a26', '#61463e'],
      ['#243b42', '#395a63'],
      ['#4b3420', '#735334'],
      ['#30263b', '#4d3e5e'],
      ['#283d33', '#426152'],
      ['#522d2b', '#7a4542'],
      ['#3d3826', '#635b3f'],
    ];

    const shelves = [
      { y: 192, minH: 52, maxH: 68 },
      { y: 278, minH: 54, maxH: 70 },
      { y: 366, minH: 54, maxH: 70 },
      { y: 410, minH: 28, maxH: 34, scrollsOnly: true },
    ];

    const rows = [];
    for (let s = 0; s < 3; s++) {
      const shelf = shelves[s];
      const focal = BOOK_SPINES.filter((b) => b.shelf === s);
      const list = [];
      let cursor = 272;
      while (cursor < 492) {
        const blocking = focal.find((f) => cursor + 18 > f.x && cursor < f.x + f.w + 2);
        if (blocking) {
          cursor = blocking.x + blocking.w + 3;
          continue;
        }
        const bw = 13 + Math.floor(rand() * 12);
        if (cursor + bw > 498) break;
        const hitsFocal = focal.find((f) => cursor + bw > f.x - 1 && cursor < f.x + f.w);
        if (hitsFocal) {
          cursor = hitsFocal.x + hitsFocal.w + 3;
          continue;
        }
        const bh = shelf.minH + Math.floor(rand() * (shelf.maxH - shelf.minH));
        const pal = palettes[Math.floor(rand() * palettes.length)];
        list.push({
          x: cursor,
          y: shelf.y - bh,
          w: bw,
          h: bh,
          dark: pal[0],
          light: pal[1],
          hasBand: rand() > 0.32,
          hasGoldTop: rand() > 0.45,
          tilt: rand() > 0.88 ? (rand() > 0.5 ? 0.045 : -0.045) : 0,
        });
        cursor += bw + 1.5;
      }
      rows.push(list);
    }
    return rows;
  }

  /** Trigger a visual click feedback ripple at canvas coordinates (x, y). */
  spawnRipple(x, y, colour = '#ffd884') {
    this.ripples.push({ x, y, t: 0, colour });
  }

  /** Advance particle animations and decay ripples. */
  update(dt, state) {
    const safeDt = Math.min(Math.max(dt, 0), 0.08);

    for (const d of this.rainDrops) {
      d.y += d.speed * safeDt;
      d.x -= d.speed * 0.24 * safeDt;
      if (d.y > 334) {
        d.y = 48 - d.len;
        d.x = 46 + Math.random() * 210;
      }
      if (d.x < 36) d.x += 200;
    }

    for (const b of this.glassBeads) {
      b.y += b.speed * safeDt;
      if (b.y > 326) b.y = 56;
    }

    for (const m of this.dustMotes) {
      m.phase += safeDt * 1.1;
      m.x += (m.driftX + Math.sin(m.phase) * 5) * safeDt;
      m.y += m.driftY * safeDt;
      if (m.y < 90) m.y = 540;
      if (m.x < 260) m.x = 1140;
      if (m.x > 1160) m.x = 280;
    }

    if (state.lampPulse > 0) {
      state.lampPulse = Math.max(0, state.lampPulse - safeDt * 1.8);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].t += safeDt * 2.4;
      if (this.ripples[i].t >= 1) {
        this.ripples.splice(i, 1);
      }
    }
  }

  /** Master render pass for one frame of The Night Archivist workshop. */
  render(ctx, state, hoveredHotspot, timeSec) {
    ctx.save();

    // Subtle warm lamp breathing/flicker
    const flicker = 0.96 + Math.sin(timeSec * 3.1) * 0.025 + Math.sin(timeSec * 7.7) * 0.015 + state.lampPulse * 0.16;

    // 1. Architecture: walls, wainscoting, crown moulding, perspective floorboards
    this.drawRoomArchitecture(ctx, flicker);

    // 2. Left window with moonlit street, animated rain, and potted fern
    this.drawWindowAndFern(ctx, timeSec);

    // 3. Tall archive bookshelf with decorative volumes and 4 numbered coloured spines
    this.drawBookshelf(ctx, hoveredHotspot);

    // 4. Regulator wall clock (jammed at 09:15 with trembling second hand)
    this.drawWallClock(ctx, timeSec);

    // 5. Framed horology blueprint & shadowed wainscot panel (with optional UV reveal)
    this.drawWallBlueprint(ctx);
    this.drawUvWallPanel(ctx, state, timeSec);

    // 6. Right-side heavy oak exit door, transom, glowing keypad, and open-door light
    this.drawExitDoor(ctx, state, timeSec);

    // 7. Burgundy patterned rug in perspective + revealed brass key
    this.drawRugAndKey(ctx, state, timeSec);

    // 8. Archivist's writing desk, blotter, clutter, desk lamp, and locked/open drawer
    this.drawWritingDesk(ctx, state, flicker, timeSec);

    // 9. Cast-iron floor safe with brass combination dial (closed or swung open)
    this.drawFloorSafe(ctx, state);

    // 10. Volumetric lighting overlays, floating dust motes, and vignette
    this.drawAtmosphericLighting(ctx, state, flicker, timeSec);

    // 11. Interactive hover outline & click feedback ripples
    if (hoveredHotspot && !state.activePanel) {
      this.drawHotspotHighlight(ctx, hoveredHotspot, timeSec);
    }
    this.drawClickRipples(ctx);

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     1. Room Architecture (Ink-Teal Walls, Wainscoting & Perspective Floor)
     ------------------------------------------------------------------------ */
  drawRoomArchitecture(ctx, flicker) {
    const W = SCENE_WIDTH;
    const H = SCENE_HEIGHT;

    // Upper ink-teal wallpaper backdrop with radial warmth from desk lamp
    const wallGrad = ctx.createRadialGradient(612, 330, 30, 640, 290, 740);
    wallGrad.addColorStop(0, `rgba(38, 72, 74, ${0.95 * Math.min(1.1, flicker)})`);
    wallGrad.addColorStop(0.45, '#15323c');
    wallGrad.addColorStop(0.82, '#0d2129');
    wallGrad.addColorStop(1, '#071318');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, W, 480);

    // Subtle vertical Georgian wallpaper stripes
    ctx.fillStyle = 'rgba(255, 236, 195, 0.022)';
    for (let x = 0; x < W; x += 32) {
      ctx.fillRect(x, 24, 10, 306);
    }

    // Crown moulding at top
    const crownGrad = ctx.createLinearGradient(0, 0, 0, 26);
    crownGrad.addColorStop(0, '#1e140d');
    crownGrad.addColorStop(0.55, '#3b2517');
    crownGrad.addColorStop(1, '#180f09');
    ctx.fillStyle = crownGrad;
    ctx.fillRect(0, 0, W, 24);
    ctx.fillStyle = 'rgba(228, 186, 103, 0.25)';
    ctx.fillRect(0, 22, W, 2);

    // Chair rail separating upper wall from lower wainscot
    const railGrad = ctx.createLinearGradient(0, 326, 0, 340);
    railGrad.addColorStop(0, '#5a3a22');
    railGrad.addColorStop(0.5, '#3a2415');
    railGrad.addColorStop(1, '#1a0f08');
    ctx.fillStyle = railGrad;
    ctx.fillRect(0, 326, W, 14);

    // Lower dark wood-panelled wainscot
    const wainscotGrad = ctx.createLinearGradient(0, 340, 0, 476);
    wainscotGrad.addColorStop(0, '#17272c');
    wainscotGrad.addColorStop(1, '#0c171b');
    ctx.fillStyle = wainscotGrad;
    ctx.fillRect(0, 340, W, 136);

    // Recessed wainscot boxes across the back wall
    for (let x = 18; x < W - 20; x += 116) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 354, 96, 102);
      ctx.strokeStyle = 'rgba(184, 137, 60, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 3, 357, 90, 96);
    }

    // Heavy baseboard skirting
    const baseGrad = ctx.createLinearGradient(0, 466, 0, 484);
    baseGrad.addColorStop(0, '#442b19');
    baseGrad.addColorStop(0.5, '#2b1a0f');
    baseGrad.addColorStop(1, '#140b06');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 466, W, 18);

    // Perspective hardwood floor (y: 484 -> 632)
    const floorGrad = ctx.createLinearGradient(0, 484, 0, H);
    floorGrad.addColorStop(0, '#2a1a11');
    floorGrad.addColorStop(0.45, '#3b2416');
    floorGrad.addColorStop(1, '#22140c');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 484, W, H - 484);

    // Perspective plank lines converging toward (640, -140)
    const vpX = 640;
    const vpY = -140;
    const plankCount = 16;
    for (let i = -2; i <= plankCount + 2; i++) {
      const bottomX = (i / plankCount) * (W + 320) - 160;
      const t = (484 - vpY) / (H - vpY);
      const topX = vpX + (bottomX - vpX) * t;

      // Subtle alternating plank tint
      if (i % 2 === 0) {
        const nextBottomX = ((i + 1) / plankCount) * (W + 320) - 160;
        const nextTopX = vpX + (nextBottomX - vpX) * t;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
        ctx.beginPath();
        ctx.moveTo(topX, 484);
        ctx.lineTo(nextTopX, 484);
        ctx.lineTo(nextBottomX, H);
        ctx.lineTo(bottomX, H);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(10, 5, 2, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(topX, 484);
      ctx.lineTo(bottomX, H);
      ctx.stroke();
    }

    // Horizontal cross-joints in perspective
    const crossYs = [502, 530, 568, 610];
    ctx.strokeStyle = 'rgba(12, 6, 3, 0.35)';
    ctx.lineWidth = 1;
    for (const cy of crossYs) {
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(W, cy);
      ctx.stroke();
    }

    // Ambient wall-to-floor shadow
    const wallFloorShadow = ctx.createLinearGradient(0, 484, 0, 520);
    wallFloorShadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    wallFloorShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = wallFloorShadow;
    ctx.fillRect(0, 484, W, 36);
  }

  /* ------------------------------------------------------------------------
     2. Rain-Streaked Workshop Window, Moonlit Street & Potted Fern
     ------------------------------------------------------------------------ */
  drawWindowAndFern(ctx, timeSec) {
    const wx = 48;
    const wy = 56;
    const ww = 172;
    const wh = 266;

    // Outer recessed casing shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(wx - 10, wy - 8, ww + 24, wh + 28);

    // Clip to glass panes for night sky, buildings, moon, and rain
    ctx.save();
    ctx.beginPath();
    ctx.rect(wx, wy, ww, wh);
    ctx.clip();

    // Moonlit midnight sky gradient
    const sky = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    sky.addColorStop(0, '#071421');
    sky.addColorStop(0.45, '#132e44');
    sky.addColorStop(0.8, '#1e4259');
    sky.addColorStop(1, '#26444f');
    ctx.fillStyle = sky;
    ctx.fillRect(wx, wy, ww, wh);

    // Pale silver moon with halo
    const moonX = wx + 54;
    const moonY = wy + 54;
    const moonHalo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 56);
    moonHalo.addColorStop(0, 'rgba(224, 244, 255, 0.92)');
    moonHalo.addColorStop(0.28, 'rgba(164, 212, 236, 0.4)');
    moonHalo.addColorStop(1, 'rgba(120, 180, 215, 0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e7f5fc';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 15, 0, Math.PI * 2);
    ctx.fill();

    // Drifting mist clouds
    const cloudDrift = Math.sin(timeSec * 0.25) * 10;
    ctx.fillStyle = 'rgba(175, 210, 228, 0.14)';
    ctx.beginPath();
    ctx.ellipse(wx + 95 + cloudDrift, wy + 72, 54, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(wx + 135 - cloudDrift * 0.7, wy + 106, 46, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Distant city roofline & clocktower silhouette
    ctx.fillStyle = '#091822';
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx, wy + 184);
    ctx.lineTo(wx + 36, wy + 170);
    ctx.lineTo(wx + 66, wy + 186);
    ctx.lineTo(wx + 66, wy + 150);
    ctx.lineTo(wx + 104, wy + 150);
    ctx.lineTo(wx + 104, wy + 188);
    // Distant clocktower spire
    ctx.lineTo(wx + 124, wy + 188);
    ctx.lineTo(wx + 124, wy + 120);
    ctx.lineTo(wx + 140, wy + 84);
    ctx.lineTo(wx + 156, wy + 120);
    ctx.lineTo(wx + 156, wy + 176);
    ctx.lineTo(wx + ww, wy + 168);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    ctx.fill();

    // Tiny glowing clockface on distant spire + warm streetlamp halos
    ctx.fillStyle = 'rgba(255, 214, 128, 0.85)';
    ctx.beginPath();
    ctx.arc(wx + 140, wy + 132, 6, 0, Math.PI * 2);
    ctx.fill();

    const lamps = [
      [wx + 30, wy + 236],
      [wx + 114, wy + 242],
      [wx + 160, wy + 232],
    ];
    for (const [lx, ly] of lamps) {
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
      glow.addColorStop(0, 'rgba(255, 206, 118, 0.72)');
      glow.addColorStop(0.45, 'rgba(255, 168, 72, 0.2)');
      glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated exterior rain streaks (layered depth & wet glare)
    ctx.lineCap = 'round';
    for (const d of this.rainDrops) {
      ctx.strokeStyle = `rgba(210, 240, 255, ${Math.min(0.85, d.alpha * 1.25)})`;
      ctx.lineWidth = d.len > 22 ? 1.5 : 1.05;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.26, d.y + d.len);
      ctx.stroke();
    }

    // Condensation & vertical rain trickles clinging to the glass pane
    for (const b of this.glassBeads) {
      const bx = b.x + Math.sin(timeSec + b.wobble) * 0.6;
      ctx.strokeStyle = 'rgba(200, 236, 252, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, b.y - 12);
      ctx.lineTo(bx, b.y);
      ctx.stroke();

      ctx.fillStyle = 'rgba(232, 248, 255, 0.62)';
      ctx.beginPath();
      ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diagonal glass specular reflection
    const sheen = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    sheen.addColorStop(0.35, 'rgba(255, 255, 255, 0.01)');
    sheen.addColorStop(0.55, 'rgba(180, 230, 255, 0.09)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
    ctx.fillStyle = sheen;
    ctx.fillRect(wx, wy, ww, wh);

    ctx.restore();

    // Heavy dark mahogany window frame & mullion bars
    ctx.strokeStyle = '#332014';
    ctx.lineWidth = 11;
    ctx.strokeRect(wx - 4, wy - 4, ww + 8, wh + 8);
    ctx.strokeStyle = '#5c3b24';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx - 9, wy - 9, ww + 18, wh + 18);

    // Muntins (2 columns x 3 rows of panes)
    ctx.fillStyle = '#2d1c11';
    ctx.fillRect(wx + ww / 2 - 4, wy, 8, wh);
    ctx.fillRect(wx, wy + wh * 0.33 - 4, ww, 8);
    ctx.fillRect(wx, wy + wh * 0.67 - 4, ww, 8);

    // Brass sash latch at center
    ctx.fillStyle = '#d4a34a';
    ctx.fillRect(wx + ww / 2 - 6, wy + wh * 0.33 - 5, 12, 10);
    ctx.strokeStyle = '#4a310a';
    ctx.lineWidth = 1;
    ctx.strokeRect(wx + ww / 2 - 6, wy + wh * 0.33 - 5, 12, 10);

    // Deep wooden windowsill
    const sillGrad = ctx.createLinearGradient(wx - 16, wy + wh + 2, wx - 16, wy + wh + 22);
    sillGrad.addColorStop(0, '#6a452a');
    sillGrad.addColorStop(0.45, '#462c1a');
    sillGrad.addColorStop(1, '#20130b');
    ctx.fillStyle = sillGrad;
    ctx.beginPath();
    ctx.roundRect(wx - 16, wy + wh + 2, ww + 32, 18, 3);
    ctx.fill();
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Potted Boston Fern on right side of windowsill
    this.drawPottedFern(ctx, 192, wy + wh + 4, timeSec);
  }

  drawPottedFern(ctx, cx, sillY, timeSec) {
    ctx.save();
    const sway = Math.sin(timeSec * 1.4) * 1.6;

    // Layered botanical fronds
    const fronds = [
      { ang: -1.15, len: 42, col: '#225941' },
      { ang: -0.72, len: 50, col: '#2e7555' },
      { ang: -0.22, len: 54, col: '#3a8c66' },
      { ang: 0.25, len: 50, col: '#2b7050' },
      { ang: 0.72, len: 44, col: '#21543d' },
      { ang: 1.1, len: 36, col: '#1c4734' },
    ];

    for (const f of fronds) {
      ctx.save();
      ctx.translate(cx, sillY - 30);
      ctx.rotate(f.ang + sway * 0.015);
      ctx.strokeStyle = f.col;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(4, -f.len * 0.5, sway, -f.len);
      ctx.stroke();

      // Leaflets along frond
      ctx.fillStyle = f.col;
      for (let t = 0.22; t <= 0.92; t += 0.16) {
        const ly = -f.len * t;
        const size = (1 - t * 0.55) * 6.5;
        ctx.beginPath();
        ctx.ellipse(-size * 0.7, ly, size, 2.3, -0.3, 0, Math.PI * 2);
        ctx.ellipse(size * 0.7, ly, size, 2.3, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Glazed terracotta & brass-rimmed pot
    const potGrad = ctx.createLinearGradient(cx - 20, sillY - 32, cx + 20, sillY);
    potGrad.addColorStop(0, '#96452d');
    potGrad.addColorStop(0.5, '#72301e');
    potGrad.addColorStop(1, '#441a0f');
    ctx.fillStyle = potGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 19, sillY - 30);
    ctx.lineTo(cx + 19, sillY - 30);
    ctx.lineTo(cx + 14, sillY);
    ctx.lineTo(cx - 14, sillY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#291009';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Pot rim with brass stripe
    ctx.fillStyle = '#a85338';
    ctx.fillRect(cx - 21, sillY - 35, 42, 7);
    ctx.fillStyle = '#d4a24c';
    ctx.fillRect(cx - 17, sillY - 19, 34, 3);

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     3. Tall Archive Bookshelf & Four Numbered Coloured Folios
     ------------------------------------------------------------------------ */
  drawBookshelf(ctx, hoveredHotspot) {
    const bx = 258;
    const by = 52;
    const bw = 252;
    const bh = 370;

    // Cast wall shadow behind bookcase
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(bx + 8, by + 10, bw, bh);

    // Outer mahogany cabinet
    const wood = ctx.createLinearGradient(bx, by, bx + bw, by);
    wood.addColorStop(0, '#4f301c');
    wood.addColorStop(0.15, '#3b2214');
    wood.addColorStop(0.85, '#341e11');
    wood.addColorStop(1, '#23130a');
    ctx.fillStyle = wood;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    // Ornate stepped top cornice
    const cornice = ctx.createLinearGradient(bx - 8, by - 10, bx - 8, by + 26);
    cornice.addColorStop(0, '#6a4328');
    cornice.addColorStop(0.5, '#462a18');
    cornice.addColorStop(1, '#26150b');
    ctx.fillStyle = cornice;
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 10, bw + 20, 34, 3);
    ctx.fill();
    ctx.strokeStyle = '#190e07';
    ctx.stroke();

    // Diegetic brass plaque on bookcase header: ARCHIVES
    this.drawBrassPlaque(ctx, bx + bw / 2, by + 7, 108, 20, 'ARCHIVES', 11);

    // Deep dark recessed shelf bays
    const shelfYs = [108, 194, 280, 368];
    const shelfHeights = [84, 84, 86, 42];
    for (let i = 0; i < shelfYs.length; i++) {
      const sy = shelfYs[i];
      const sh = shelfHeights[i];

      const bayGrad = ctx.createLinearGradient(bx + 12, sy, bx + 12, sy + sh);
      bayGrad.addColorStop(0, '#0c0806');
      bayGrad.addColorStop(0.35, '#19100b');
      bayGrad.addColorStop(1, '#22150e');
      ctx.fillStyle = bayGrad;
      ctx.fillRect(bx + 12, sy, bw - 24, sh);

      // Wooden shelf plank beneath bay
      const plank = ctx.createLinearGradient(0, sy + sh, 0, sy + sh + 10);
      plank.addColorStop(0, '#684127');
      plank.addColorStop(0.5, '#412615');
      plank.addColorStop(1, '#221309');
      ctx.fillStyle = plank;
      ctx.fillRect(bx + 8, sy + sh, bw - 16, 10);
    }

    // Draw background decorative books on shelves 0, 1, 2
    for (let s = 0; s < 3; s++) {
      for (const bk of this.booksLayout[s]) {
        ctx.save();
        if (bk.tilt) {
          ctx.translate(bk.x + bk.w / 2, bk.y + bk.h);
          ctx.rotate(bk.tilt);
          ctx.translate(-(bk.x + bk.w / 2), -(bk.y + bk.h));
        }
        const g = ctx.createLinearGradient(bk.x, bk.y, bk.x + bk.w, bk.y);
        g.addColorStop(0, bk.light);
        g.addColorStop(0.3, bk.dark);
        g.addColorStop(1, '#120b08');
        ctx.fillStyle = g;
        ctx.fillRect(bk.x, bk.y, bk.w, bk.h);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bk.x, bk.y, bk.w, bk.h);

        if (bk.hasBand) {
          ctx.fillStyle = 'rgba(220, 178, 96, 0.45)';
          ctx.fillRect(bk.x + 1, bk.y + 10, bk.w - 2, 2.5);
          ctx.fillRect(bk.x + 1, bk.y + bk.h - 13, bk.w - 2, 2.5);
        }
        if (bk.hasGoldTop) {
          ctx.fillStyle = 'rgba(240, 210, 138, 0.35)';
          ctx.fillRect(bk.x + 2, bk.y + 22, bk.w - 4, 8);
        }
        ctx.restore();
      }
    }

    // Draw the 4 highlighted leather folios with gilt English titles (no digits on spines!)
    for (const sp of BOOK_SPINES) {
      const isHovered = hoveredHotspot && hoveredHotspot.id === sp.id;
      ctx.save();

      const sg = ctx.createLinearGradient(sp.x, sp.y, sp.x + sp.w, sp.y);
      sg.addColorStop(0, sp.accent);
      sg.addColorStop(0.16, sp.hex);
      sg.addColorStop(0.84, sp.hex);
      sg.addColorStop(1, '#120a08');

      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.roundRect(sp.x, sp.y, sp.w, sp.h, [3, 3, 1, 1]);
      ctx.fill();

      ctx.strokeStyle = isHovered ? '#fff2b8' : '#140c08';
      ctx.lineWidth = isHovered ? 2.4 : 1.5;
      ctx.stroke();

      // Raised gilt leather-tooling bands at top and bottom of spine
      ctx.fillStyle = '#f2cc74';
      ctx.fillRect(sp.x + 2, sp.y + 5, sp.w - 4, 2.5);
      ctx.fillRect(sp.x + 2, sp.y + sp.h - 8, sp.w - 4, 2.5);

      // Dark embossed vertical title plate for razor-sharp gilt lettering
      const cx = sp.x + sp.w / 2;
      const cy = sp.y + sp.h / 2;
      ctx.fillStyle = 'rgba(10, 12, 16, 0.58)';
      ctx.beginPath();
      ctx.roundRect(sp.x + 5, sp.y + 11, sp.w - 10, sp.h - 22, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 204, 116, 0.78)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Crisp rotated English title stamped vertically in gold leaf
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-Math.PI / 2);
      const fontSize = sp.title.length <= 4 ? 11.5 : sp.title.length <= 6 ? 10 : 9.2;
      ctx.font = `800 ${fontSize}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillText(sp.title, 0.8, 0.8);
      ctx.fillStyle = '#fff3cf';
      ctx.fillText(sp.title, 0, 0);
      ctx.restore();

      ctx.restore();
    }

    // Bottom shelf (shelf 3): rolled parchment scrolls & brass specimen jar
    for (let i = 0; i < 4; i++) {
      const sx = bx + 26 + i * 32;
      const sy = 398;
      ctx.fillStyle = '#dec999';
      ctx.strokeStyle = '#63441b';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8b2635';
      ctx.fillRect(sx - 3, sy - 8, 6, 16);
    }

    // Small brass bell jar with miniature gear on bottom right shelf
    const jx = 456;
    const jy = 408;
    ctx.fillStyle = '#4a3118';
    ctx.fillRect(jx - 20, jy - 5, 40, 7);
    ctx.fillStyle = 'rgba(175, 225, 235, 0.18)';
    ctx.strokeStyle = 'rgba(215, 240, 248, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(jx, jy - 18, 15, Math.PI, 0);
    ctx.lineTo(jx + 15, jy - 5);
    ctx.lineTo(jx - 15, jy - 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    this.drawMiniGear(ctx, jx, jy - 16, 7, '#e2b65e');
  }

  /* ------------------------------------------------------------------------
     4. Ornate Regulator Wall Clock (Stopped at 09:15)
     ------------------------------------------------------------------------ */
  drawWallClock(ctx, timeSec) {
    const cx = 621;
    const cy = 118;
    const outerR = 66;
    const faceR = 54;

    ctx.save();

    // Soft cast shadow on teal wall
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.arc(cx + 5, cy + 7, outerR + 3, 0, Math.PI * 2);
    ctx.fill();

    // Carved wooden pendulum drop ornament beneath clock
    ctx.fillStyle = '#3a2213';
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 22, cy + outerR - 14, 44, 34, [0, 0, 12, 12]);
    ctx.fill();
    ctx.stroke();

    // Tiny brass pendulum bob peeking through lower glass slot
    ctx.fillStyle = '#0e171b';
    ctx.fillRect(cx - 10, cy + outerR - 6, 20, 18);
    ctx.fillStyle = '#e2b85f';
    ctx.beginPath();
    ctx.arc(cx, cy + outerR + 4, 6, 0, Math.PI * 2);
    ctx.fill();

    // Top decorative brass finial crown
    ctx.fillStyle = '#d8aa50';
    ctx.beginPath();
    ctx.arc(cx, cy - outerR - 4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5c3d11';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Mahogany outer bezel
    const woodRing = ctx.createRadialGradient(cx - 16, cy - 18, 12, cx, cy, outerR);
    woodRing.addColorStop(0, '#6e4529');
    woodRing.addColorStop(0.65, '#3c2313');
    woodRing.addColorStop(1, '#1b0f08');
    ctx.fillStyle = woodRing;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#120905';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Polished brass inner bezel
    const brassRing = ctx.createLinearGradient(cx - faceR, cy - faceR, cx + faceR, cy + faceR);
    brassRing.addColorStop(0, '#fae09e');
    brassRing.addColorStop(0.5, '#b88532');
    brassRing.addColorStop(1, '#5f3f10');
    ctx.strokeStyle = brassRing;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR + 2, 0, Math.PI * 2);
    ctx.stroke();

    // Aged ivory clock dial
    const faceGrad = ctx.createRadialGradient(cx - 12, cy - 12, 8, cx, cy, faceR);
    faceGrad.addColorStop(0, '#fff9e8');
    faceGrad.addColorStop(0.75, '#eedcb6');
    faceGrad.addColorStop(1, '#c9ae7d');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fill();

    // Minute track ticks
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const isMajor = i % 5 === 0;
      const r1 = faceR - (isMajor ? 8 : 5);
      const r2 = faceR - 2;
      ctx.strokeStyle = isMajor ? '#1f150c' : '#6b5539';
      ctx.lineWidth = isMajor ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
      ctx.stroke();
    }

    // Crisp Arabic numerals 1..12
    ctx.fillStyle = '#1b1209';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) {
      const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
      const nr = faceR - 16;
      const isCardinal = h % 3 === 0;
      ctx.font = isCardinal ? '800 13px Georgia, serif' : '700 10.5px Georgia, serif';
      ctx.fillText(String(h), cx + Math.cos(ang) * nr, cy + Math.sin(ang) * nr + 0.5);
    }

    // Delicate inner gilt filigree chapter ring
    ctx.strokeStyle = 'rgba(164, 118, 42, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR - 25, 0, Math.PI * 2);
    ctx.stroke();

    // Tiny engraved maker mark
    ctx.fillStyle = '#6f5331';
    ctx.font = '700 7px Georgia, serif';
    ctx.fillText('H. VANCE', cx, cy - 18);

    // Hour hand (Breguet moon-tip stopped at 09:15 -> 9.25 hours)
    const hourAngle = ((CLOCK_HOUR + CLOCK_MINUTE / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(hourAngle);
    ctx.fillStyle = '#1b1209';
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.lineTo(22, -2.4);
    ctx.lineTo(31, 0);
    ctx.lineTo(22, 2.4);
    ctx.lineTo(-8, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1b1209';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(17, 0, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#f5e8c8';
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Minute hand (Breguet lance stopped squarely at 15 -> 3 o'clock)
    const minAngle = (CLOCK_MINUTE / 60) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(minAngle);
    ctx.fillStyle = '#1b1209';
    ctx.beginPath();
    ctx.moveTo(-10, -2.2);
    ctx.lineTo(39, -1.4);
    ctx.lineTo(45, 0);
    ctx.lineTo(39, 1.4);
    ctx.lineTo(-10, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1b1209';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(28, 0, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#f5e8c8';
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Trembling jammed crimson-brass second hand near 12 o'clock
    const tremble = Math.sin(timeSec * 22) * 0.032 + Math.sin(timeSec * 37) * 0.015;
    const secAngle = -Math.PI / 2 + 0.04 + tremble;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(secAngle);
    ctx.strokeStyle = '#b42b38';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(42, 0);
    ctx.stroke();
    ctx.restore();

    // Center brass cap nut
    ctx.fillStyle = '#e6ba62';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b2608';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Subtle glass dome reflection arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR - 4, -Math.PI * 0.82, -Math.PI * 0.35);
    ctx.stroke();

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     5. Framed Horology Blueprint & Shadowed UV Wall Panel
     ------------------------------------------------------------------------ */
  drawWallBlueprint(ctx) {
    const x = 744;
    const y = 56;
    const w = 150;
    const h = 102;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fillRect(x + 4, y + 5, w, h);

    // Dark brass-edged wooden frame
    ctx.fillStyle = '#332013';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#b8883c';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

    // Deep Prussian blueprint paper inside
    ctx.fillStyle = '#123147';
    ctx.fillRect(x + 9, y + 9, w - 18, h - 18);

    // Technical lock schematic circles & crosshairs
    ctx.strokeStyle = 'rgba(170, 224, 248, 0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x + 54, y + 50, 24, 0, Math.PI * 2);
    ctx.arc(x + 54, y + 50, 14, 0, Math.PI * 2);
    ctx.moveTo(x + 24, y + 50);
    ctx.lineTo(x + 84, y + 50);
    ctx.moveTo(x + 54, y + 20);
    ctx.lineTo(x + 54, y + 80);
    ctx.stroke();

    // Small tumbler wheel rectangles on right of blueprint
    for (let i = 0; i < 4; i++) {
      ctx.strokeRect(x + 94 + i * 9, y + 32, 7, 34);
    }
    ctx.fillStyle = 'rgba(202, 236, 255, 0.6)';
    ctx.font = '700 7.5px monospace';
    ctx.fillText('FIG. IV — VAULT', x + 16, y + 86);
    ctx.restore();
  }

  drawUvWallPanel(ctx, state, timeSec) {
    const x = 702;
    const y = 170;
    const w = 236;
    const h = 144;

    ctx.save();

    // Wall drop shadow behind antique slate board
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.fillRect(x + 5, y + 6, w, h + 6);

    // Dark mineral slate chalkboard surface
    const slateGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    slateGrad.addColorStop(0, '#142227');
    slateGrad.addColorStop(0.5, '#0f1a1e');
    slateGrad.addColorStop(1, '#0b1417');
    ctx.fillStyle = slateGrad;
    ctx.fillRect(x, y, w, h);

    // Ghostly erased chalk smudges & sweeping felt-eraser wipe arcs
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 5, y + 5, w - 10, h - 10);
    ctx.clip();

    const dustPatches = [
      [x + 62, y + 56, 62, 0.12],
      [x + 154, y + 54, 70, 0.11],
      [x + 130, y + 102, 68, 0.10],
      [x + 56, y + 110, 48, 0.09],
    ];
    for (const [dx, dy, dr, da] of dustPatches) {
      const g = ctx.createRadialGradient(dx, dy, 4, dx, dy, dr);
      g.addColorStop(0, `rgba(214, 232, 236, ${da})`);
      g.addColorStop(0.6, `rgba(190, 214, 222, ${da * 0.45})`);
      g.addColorStop(1, 'rgba(180, 206, 214, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(dx - dr, dy - dr, dr * 2, dr * 2);
    }

    // Diagonal sweeping eraser streaks across the slate
    ctx.strokeStyle = 'rgba(218, 234, 238, 0.065)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(x + 24, y + 84);
    ctx.quadraticCurveTo(x + 112, y + 40, x + 214, y + 66);
    ctx.stroke();
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(x + 38, y + 122);
    ctx.quadraticCurveTo(x + 132, y + 96, x + 212, y + 114);
    ctx.stroke();

    // Half-erased circular diagram outline on left (ghostly broken arcs & faint crosshairs)
    const gcx = x + 46;
    const gcy = y + 56;
    ctx.strokeStyle = 'rgba(214, 230, 234, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(gcx, gcy, 21, -2.5, -0.35);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214, 230, 234, 0.14)';
    ctx.beginPath();
    ctx.arc(gcx, gcy, 21, 0.45, 2.35);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214, 230, 234, 0.13)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(gcx, gcy, 12, 0, Math.PI * 1.6);
    ctx.moveTo(gcx - 16, gcy);
    ctx.lineTo(gcx + 9, gcy);
    ctx.moveTo(gcx, gcy - 15);
    ctx.lineTo(gcx, gcy + 12);
    ctx.stroke();
    ctx.setLineDash([]);

    // Faintest half-wiped chalk scratch lines & fragments on right (not readable as the clue)
    ctx.strokeStyle = 'rgba(216, 232, 236, 0.17)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x + 86, y + 48);
    ctx.bezierCurveTo(x + 112, y + 45, x + 138, y + 51, x + 168, y + 47);
    ctx.moveTo(x + 180, y + 48);
    ctx.lineTo(x + 204, y + 46);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(216, 232, 236, 0.13)';
    ctx.beginPath();
    ctx.moveTo(x + 84, y + 58);
    ctx.quadraticCurveTo(x + 144, y + 61, x + 198, y + 56);
    ctx.moveTo(x + 98, y + 104);
    ctx.bezierCurveTo(x + 124, y + 101, x + 150, y + 106, x + 174, y + 102);
    ctx.moveTo(x + 106, y + 118);
    ctx.lineTo(x + 156, y + 117);
    ctx.stroke();

    // Barely-visible chalk fragment glyphs & tiny half-erased book outline
    ctx.fillStyle = 'rgba(220, 236, 240, 0.18)';
    ctx.font = 'italic 700 11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('V—', x + 84, y + 32);
    ctx.fillStyle = 'rgba(220, 236, 240, 0.14)';
    ctx.font = 'italic 700 10px Georgia, serif';
    ctx.fillText('I · II · · ·', x + 152, y + 32);
    ctx.fillText('+ ?', x + 36, y + 90);

    // Partial erased rectangle trace near bottom-left
    ctx.strokeStyle = 'rgba(216, 232, 236, 0.15)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 20, y + 102);
    ctx.lineTo(x + 34, y + 102);
    ctx.lineTo(x + 34, y + 122);
    ctx.moveTo(x + 20, y + 110);
    ctx.lineTo(x + 20, y + 124);
    ctx.lineTo(x + 29, y + 124);
    ctx.stroke();

    // Fine chalk powder settled right along the bottom ledge
    const ledgeDust = ctx.createLinearGradient(x, y + h - 16, x, y + h);
    ledgeDust.addColorStop(0, 'rgba(220, 235, 240, 0)');
    ledgeDust.addColorStop(1, 'rgba(220, 235, 240, 0.11)');
    ctx.fillStyle = ledgeDust;
    ctx.fillRect(x + 6, y + h - 16, w - 12, 14);
    ctx.restore();

    // Carved mahogany frame with brass inner bead
    ctx.strokeStyle = '#3c2414';
    ctx.lineWidth = 7;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - 3.5, y - 3.5, w + 7, h + 7);
    ctx.strokeStyle = 'rgba(218, 174, 92, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

    // Brass corner rivets on slate frame
    for (const [rx, ry] of [[x + 1, y + 1], [x + w - 1, y + 1], [x + 1, y + h - 1], [x + w - 1, y + h - 1]]) {
      ctx.fillStyle = '#d4a34a';
      ctx.beginPath();
      ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom wooden chalk tray with white chalk stick & wooden felt eraser
    ctx.fillStyle = '#4e301c';
    ctx.fillRect(x - 6, y + h + 2, w + 12, 9);
    ctx.strokeStyle = '#1a0e07';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 6, y + h + 2, w + 12, 9);
    // White chalk stick
    ctx.fillStyle = '#e7eef0';
    ctx.fillRect(x + 28, y + h - 2, 24, 4);
    // Felt blackboard eraser
    ctx.fillStyle = '#734729';
    ctx.fillRect(x + w - 62, y + h - 5, 30, 6);
    ctx.fillStyle = '#2d373b';
    ctx.fillRect(x + w - 62, y + h + 1, 30, 3);

    // If previously revealed (but UV torch currently switched off), show a whisper-faint phosphor trace
    if (state.uvRevealed && !state.uvActive) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      this.drawUvSlateWriting(ctx, x, y, w, h, timeSec, 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  /** Render the glowing handwritten phosphor clues and horological sketch on the slate board. */
  drawUvSlateWriting(ctx, x, y, w, h, timeSec, intensity = 1) {
    const pulse = 0.92 + Math.sin(timeSec * 3.0) * 0.08;
    const alpha = Math.min(1, intensity * pulse);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Luminous violet-cyan surface wash across the slate
    const wash = ctx.createRadialGradient(x + w * 0.52, y + h * 0.52, 8, x + w * 0.52, y + h * 0.52, 134);
    wash.addColorStop(0, 'rgba(138, 92, 255, 0.36)');
    wash.addColorStop(0.55, 'rgba(66, 224, 255, 0.18)');
    wash.addColorStop(1, 'rgba(60, 40, 140, 0)');
    ctx.fillStyle = wash;
    ctx.fillRect(x + 4, y + 4, w - 8, h - 8);

    // --- Left Diagram: Sketched Clock (09:15) + Curved Arrow (+10m) ---
    const cx = x + 44;
    const cy = y + 54;
    ctx.strokeStyle = '#7bf5ff';
    ctx.shadowColor = '#8f64ff';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.stroke();

    // Sketched cardinal ticks & 09:15 hands
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
      ctx.lineTo(cx + Math.cos(a) * 21, cy + Math.sin(a) * 21);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 12, cy - 2); // ~9 hour hand
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 15, cy);     // 15 minute hand
    ctx.stroke();

    // Curved +10m adjustment arc underneath sketched clock
    ctx.strokeStyle = '#d3a8ff';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, -0.35, 0.82);
    ctx.stroke();
    ctx.fillStyle = '#ffd97d';
    ctx.font = 'italic 800 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('+10 min', cx, cy + 40);

    // --- Right Handwritten Clue 1: Safe Formula ---
    ctx.textAlign = 'left';
    ctx.fillStyle = '#92f8ff';
    ctx.shadowColor = '#7d52ff';
    ctx.shadowBlur = 11;
    ctx.font = 'italic 700 11px Georgia, serif';
    ctx.fillText('Vance’s Vault Formula:', x + 82, y + 30);

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#6befff';
    ctx.shadowBlur = 13;
    ctx.font = 'italic 800 15px Georgia, serif';
    ctx.fillText('SAFE = CLOCK + 10m', x + 80, y + 52);

    // Hand-drawn wavy phosphor underline
    ctx.strokeStyle = '#6ef7c0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 80, y + 59);
    ctx.quadraticCurveTo(x + 148, y + 63, x + 220, y + 58);
    ctx.stroke();

    // --- Bottom Handwritten Clue 2: Titled Folios Letter-Count Rule ---
    // Tiny sketched book icon on bottom left with clean separation
    const bx = x + 16;
    const by = y + 104;
    ctx.strokeStyle = '#6ef7c0';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(bx, by, 16, 22);
    ctx.beginPath();
    ctx.moveTo(bx + 4.5, by);
    ctx.lineTo(bx + 4.5, by + 22);
    ctx.stroke();
    ctx.fillStyle = '#ffd97d';
    ctx.font = '700 9.5px monospace';
    ctx.fillText('A·B·C→#', bx + 22, by + 15);

    ctx.fillStyle = '#d8c2ff';
    ctx.shadowColor = '#9b6bff';
    ctx.shadowBlur = 10;
    ctx.font = 'italic 800 12px Georgia, serif';
    ctx.fillText('EXIT: Count letters', x + 108, y + 106);
    ctx.fillStyle = '#7bf5ff';
    ctx.fillText('of each titled folio', x + 108, y + 123);

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  /** Draw the live dimmed-room UV overlay, brass pocket UV torch, and glowing beam cone. */
  drawUvRevealOverlay(ctx, state, timeSec) {
    const bx = 702;
    const by = 170;
    const bw = 236;
    const bh = 144;
    const boardCx = bx + bw * 0.52;
    const boardCy = by + bh * 0.5;

    ctx.save();

    // 1. Dim the surrounding workshop into deep midnight indigo while keeping the room legible
    const dimGrad = ctx.createRadialGradient(boardCx, boardCy, 78, boardCx, boardCy, 660);
    dimGrad.addColorStop(0, 'rgba(10, 8, 30, 0.05)');
    dimGrad.addColorStop(0.28, 'rgba(6, 10, 26, 0.44)');
    dimGrad.addColorStop(0.7, 'rgba(4, 8, 20, 0.62)');
    dimGrad.addColorStop(1, 'rgba(2, 5, 14, 0.72)');
    ctx.fillStyle = dimGrad;
    ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);

    // 2. Re-draw glowing phosphor writing & sketches cleanly ABOVE the dimmed ambient layer
    this.drawUvSlateWriting(ctx, bx, by, bw, bh, timeSec, 1.0);

    // 3. Volumetric violet-cyan UV glow cone fanning from the torch lens onto the slate board
    const torchTipX = 674;
    const torchTipY = 310;
    const pulse = 0.92 + Math.sin(timeSec * 3.4) * 0.08;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Outer wide ultraviolet scatter cone
    const outerCone = ctx.createLinearGradient(torchTipX, torchTipY, bx + bw + 18, by - 12);
    outerCone.addColorStop(0, `rgba(175, 118, 255, ${0.72 * pulse})`);
    outerCone.addColorStop(0.32, `rgba(136, 88, 255, ${0.38 * pulse})`);
    outerCone.addColorStop(0.75, `rgba(74, 215, 255, ${0.18 * pulse})`);
    outerCone.addColorStop(1, 'rgba(74, 215, 255, 0)');
    ctx.fillStyle = outerCone;
    ctx.beginPath();
    ctx.moveTo(torchTipX - 6, torchTipY - 8);
    ctx.lineTo(bx + 26, by - 14);
    ctx.lineTo(bx + bw + 28, by + 22);
    ctx.lineTo(bx + bw + 16, by + bh + 18);
    ctx.lineTo(torchTipX + 8, torchTipY + 7);
    ctx.closePath();
    ctx.fill();

    // Inner concentrated violet-cyan core beam
    const innerCone = ctx.createLinearGradient(torchTipX, torchTipY, bx + bw - 12, by + 34);
    innerCone.addColorStop(0, `rgba(225, 198, 255, ${0.75 * pulse})`);
    innerCone.addColorStop(0.45, `rgba(138, 116, 255, ${0.26 * pulse})`);
    innerCone.addColorStop(1, 'rgba(92, 232, 255, 0)');
    ctx.fillStyle = innerCone;
    ctx.beginPath();
    ctx.moveTo(torchTipX - 3, torchTipY - 5);
    ctx.lineTo(bx + 76, by + 8);
    ctx.lineTo(bx + bw - 4, by + bh - 8);
    ctx.lineTo(torchTipX + 5, torchTipY + 4);
    ctx.closePath();
    ctx.fill();

    // Radial halo around the UV bulb emitter
    const emitterGlow = ctx.createRadialGradient(torchTipX, torchTipY, 2, torchTipX, torchTipY, 44);
    emitterGlow.addColorStop(0, 'rgba(240, 224, 255, 0.95)');
    emitterGlow.addColorStop(0.4, 'rgba(164, 108, 255, 0.52)');
    emitterGlow.addColorStop(1, 'rgba(130, 80, 255, 0)');
    ctx.fillStyle = emitterGlow;
    ctx.beginPath();
    ctx.arc(torchTipX, torchTipY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Hand-drawn Brass Pocket UV Torch resting angled on the upper desk edge
    ctx.save();
    ctx.translate(652, 326);
    ctx.rotate(-0.56);

    // Torch shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 34, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gunmetal ribbed barrel
    const barrelGrad = ctx.createLinearGradient(-34, -8, -34, 8);
    barrelGrad.addColorStop(0, '#4f6470');
    barrelGrad.addColorStop(0.42, '#9cb5c4');
    barrelGrad.addColorStop(1, '#1d2930');
    ctx.fillStyle = barrelGrad;
    ctx.strokeStyle = '#0d151a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-34, -8, 46, 16, 4);
    ctx.fill();
    ctx.stroke();

    // Knurled brass grip rings
    ctx.fillStyle = '#d4a34a';
    ctx.fillRect(-22, -8, 4, 16);
    ctx.fillRect(-13, -8, 4, 16);

    // Flared brass emitter head
    const headGrad = ctx.createLinearGradient(12, -11, 12, 11);
    headGrad.addColorStop(0, '#fae09e');
    headGrad.addColorStop(0.55, '#c49138');
    headGrad.addColorStop(1, '#5e3f10');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.roundRect(12, -11, 15, 22, 3);
    ctx.fill();
    ctx.stroke();

    // Glowing violet crystal lens
    ctx.fillStyle = '#d8b8ff';
    ctx.shadowColor = '#a86eff';
    ctx.shadowBlur = 12;
    ctx.fillRect(25, -8.5, 4, 17);
    ctx.shadowBlur = 0;

    // Tiny brass thumb switch
    ctx.fillStyle = '#ffe08f';
    ctx.beginPath();
    ctx.arc(-2, -9, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     6. Heavy Oak Exit Door, Transom, Keypad & Open-Door Light Spill
     ------------------------------------------------------------------------ */
  drawExitDoor(ctx, state, timeSec) {
    const fx = 1024;
    const fy = 82;
    const fw = 198;
    const fh = 486;

    ctx.save();

    // Heavy oak architectural doorframe
    const frameGrad = ctx.createLinearGradient(fx - 14, fy, fx + fw + 14, fy);
    frameGrad.addColorStop(0, '#4f301c');
    frameGrad.addColorStop(0.5, '#331d10');
    frameGrad.addColorStop(1, '#24140a');
    ctx.fillStyle = frameGrad;
    ctx.fillRect(fx - 14, fy - 24, fw + 28, fh + 24);
    ctx.strokeStyle = '#140b06';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx - 14, fy - 24, fw + 28, fh + 24);

    // Diegetic brass plaque mounted cleanly on top header: DOOR
    this.drawBrassPlaque(ctx, fx + fw / 2, fy - 12, 108, 22, 'EXIT DOOR', 11.5);

    // Transom window glass above door leaf
    const transY = fy + 6;
    const transH = 52;
    const transGrad = ctx.createLinearGradient(fx, transY, fx, transY + transH);
    if (state.doorUnlocked) {
      transGrad.addColorStop(0, '#ffe8a8');
      transGrad.addColorStop(1, '#d99a3c');
    } else {
      transGrad.addColorStop(0, '#1c3e52');
      transGrad.addColorStop(1, '#102736');
    }
    ctx.fillStyle = transGrad;
    ctx.fillRect(fx + 8, transY, fw - 16, transH);
    ctx.strokeStyle = '#25150c';
    ctx.lineWidth = 3;
    ctx.strokeRect(fx + 8, transY, fw - 16, transH);
    // Decorative transom ribs
    ctx.beginPath();
    ctx.moveTo(fx + fw * 0.36, transY);
    ctx.lineTo(fx + fw * 0.36, transY + transH);
    ctx.moveTo(fx + fw * 0.64, transY);
    ctx.lineTo(fx + fw * 0.64, transY + transH);
    ctx.stroke();

    const leafY = fy + 68;
    const leafH = fh - 68;

    if (state.doorUnlocked) {
      // Bright warm lantern-lit courtyard outside the open doorway!
      const outGrad = ctx.createLinearGradient(fx, leafY, fx + fw, leafY + leafH);
      outGrad.addColorStop(0, '#fff3ca');
      outGrad.addColorStop(0.35, '#ffcf72');
      outGrad.addColorStop(0.75, '#d68934');
      outGrad.addColorStop(1, '#5e3819');
      ctx.fillStyle = outGrad;
      ctx.fillRect(fx, leafY, fw, leafH);

      // Courtyard silhouette arch & warm streetlamp post
      ctx.fillStyle = 'rgba(72, 42, 18, 0.35)';
      ctx.fillRect(fx + 54, leafY + 120, 6, 260);
      ctx.beginPath();
      ctx.arc(fx + 57, leafY + 114, 16, 0, Math.PI * 2);
      ctx.fill();

      const lampHalo = ctx.createRadialGradient(fx + 57, leafY + 114, 4, fx + 57, leafY + 114, 65);
      lampHalo.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
      lampHalo.addColorStop(0.4, 'rgba(255, 212, 118, 0.45)');
      lampHalo.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = lampHalo;
      ctx.fillRect(fx, leafY, fw, leafH);

      // Swung-open oak door leaf folded back on the right hinges in perspective
      ctx.fillStyle = '#3b2214';
      ctx.strokeStyle = '#180d07';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx + fw, leafY);
      ctx.lineTo(fx + fw - 44, leafY + 18);
      ctx.lineTo(fx + fw - 44, leafY + leafH - 12);
      ctx.lineTo(fx + fw, leafY + leafH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Brass edge latch on swung door
      ctx.fillStyle = '#e4ba67';
      ctx.fillRect(fx + fw - 47, leafY + leafH * 0.5, 5, 24);
    } else {
      // Closed six-panel solid oak exit door
      const doorGrad = ctx.createLinearGradient(fx, leafY, fx + fw, leafY);
      doorGrad.addColorStop(0, '#5a3620');
      doorGrad.addColorStop(0.5, '#472a18');
      doorGrad.addColorStop(1, '#311c10');
      ctx.fillStyle = doorGrad;
      ctx.fillRect(fx, leafY, fw, leafH);
      ctx.strokeStyle = '#190e07';
      ctx.lineWidth = 2;
      ctx.strokeRect(fx, leafY, fw, leafH);

      // Recessed carved oak panels (2 columns x 3 rows)
      const panelRows = [
        [leafY + 20, 96],
        [leafY + 134, 122],
        [leafY + 276, 118],
      ];
      for (const [py, ph] of panelRows) {
        for (const px of [fx + 18, fx + 106]) {
          ctx.fillStyle = '#361f12';
          ctx.fillRect(px, py, 74, ph);
          ctx.strokeStyle = '#22120a';
          ctx.lineWidth = 2;
          ctx.strokeRect(px, py, 74, ph);
          ctx.strokeStyle = 'rgba(218, 174, 102, 0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 4, py + 4, 66, ph - 8);
        }
      }

      // Heavy brass strap hinges on right edge
      ctx.fillStyle = '#c89742';
      for (const hy of [leafY + 56, leafY + 210, leafY + 356]) {
        ctx.fillRect(fx + fw - 16, hy, 18, 12);
        ctx.strokeStyle = '#4a310c';
        ctx.lineWidth = 1;
        ctx.strokeRect(fx + fw - 16, hy, 18, 12);
      }

      // Brass deadbolt escutcheon & lever handle on left side of door
      const hx = fx + 24;
      const hy = leafY + 212;
      ctx.fillStyle = '#c89742';
      ctx.beginPath();
      ctx.roundRect(hx - 10, hy - 34, 22, 74, 4);
      ctx.fill();
      ctx.strokeStyle = '#4f340c';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Lever handle
      const handleGrad = ctx.createLinearGradient(hx, hy - 5, hx + 34, hy + 7);
      handleGrad.addColorStop(0, '#fae09e');
      handleGrad.addColorStop(1, '#9c6e22');
      ctx.fillStyle = handleGrad;
      ctx.beginPath();
      ctx.roundRect(hx - 2, hy - 4, 34, 9, 4);
      ctx.fill();
      ctx.stroke();

      // Deadbolt keyhole
      ctx.fillStyle = '#181008';
      ctx.beginPath();
      ctx.arc(hx + 1, hy - 18, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wall-mounted glowing brass numeric keypad beside the door (x: 974..1020, y: 304..388)
    this.drawDoorKeypadProp(ctx, 976, 304, state, timeSec);

    ctx.restore();
  }

  drawDoorKeypadProp(ctx, kx, ky, state, timeSec) {
    const kw = 44;
    const kh = 84;

    // Subtle ambient backlit glow behind the keypad unit so it reads cleanly at thumbnail scale
    const kpHalo = ctx.createRadialGradient(kx + kw / 2, ky + kh * 0.48, 6, kx + kw / 2, ky + kh * 0.48, 48);
    kpHalo.addColorStop(0, state.doorUnlocked ? 'rgba(72, 238, 174, 0.24)' : 'rgba(255, 206, 112, 0.2)');
    kpHalo.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = kpHalo;
    ctx.beginPath();
    ctx.arc(kx + kw / 2, ky + kh * 0.48, 48, 0, Math.PI * 2);
    ctx.fill();

    // Shadow & brass housing
    this.drawBrassPlaque(ctx, kx + kw / 2, ky - 11, 50, 14, 'KEYPAD', 8.5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(kx + 3, ky + 4, kw, kh);

    const kGrad = ctx.createLinearGradient(kx, ky, kx + kw, ky + kh);
    kGrad.addColorStop(0, '#fae09e');
    kGrad.addColorStop(0.45, '#bd8b36');
    kGrad.addColorStop(1, '#583b10');
    ctx.fillStyle = kGrad;
    ctx.beginPath();
    ctx.roundRect(kx, ky, kw, kh, 4);
    ctx.fill();
    ctx.strokeStyle = '#241706';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Bright upper-left brass rim specular edge
    ctx.strokeStyle = 'rgba(255, 246, 204, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(kx + 2, ky + kh - 4);
    ctx.lineTo(kx + 2, ky + 3);
    ctx.lineTo(kx + kw - 3, ky + 3);
    ctx.stroke();

    // Inner dark faceplate
    ctx.fillStyle = '#111a1e';
    ctx.fillRect(kx + 4, ky + 4, kw - 8, kh - 8);

    // Glowing backlit LCD strip
    ctx.fillStyle = '#06191d';
    ctx.fillRect(kx + 6.5, ky + 8.5, kw - 13, 15);
    ctx.strokeStyle = 'rgba(110, 242, 196, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(kx + 6.5, ky + 8.5, kw - 13, 15);

    ctx.fillStyle = state.doorUnlocked ? '#6bffc8' : '#7ef5cc';
    ctx.shadowColor = '#4ef2b3';
    ctx.shadowBlur = 7;
    ctx.font = '800 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(state.doorUnlocked ? 'OPEN' : '----', kx + kw / 2, ky + 19);
    ctx.shadowBlur = 0;

    // Status LED pulse (vivid ruby red when locked, bright emerald when unlocked)
    const ledPulse = 0.8 + Math.sin(timeSec * 3.5) * 0.2;
    const ledCol = state.doorUnlocked ? `rgba(74, 248, 178, ${ledPulse})` : `rgba(255, 86, 86, ${ledPulse})`;
    ctx.fillStyle = ledCol;
    ctx.shadowColor = state.doorUnlocked ? '#4af8b2' : '#ff4d4d';
    ctx.shadowBlur = 11;
    ctx.beginPath();
    ctx.arc(kx + kw / 2, ky + 29.5, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff0f0';
    ctx.beginPath();
    ctx.arc(kx + kw / 2 - 0.8, ky + 28.7, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // 3x4 illuminated miniature brass button grid with crisp rim highlights
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const bx = kx + 7.5 + c * 10;
        const by = ky + 36.5 + r * 10;
        const isClear = r === 3 && c === 0;
        const isEnter = r === 3 && c === 2;

        ctx.fillStyle = isClear ? '#b84b58' : isEnter ? '#3ca37c' : '#f2ca70';
        ctx.fillRect(bx, by, 7.6, 7.6);

        // Top specular rim on every keycap so the keypad pops cleanly
        ctx.fillStyle = isClear ? '#ff9ea8' : isEnter ? '#9effda' : '#fff6d1';
        ctx.fillRect(bx, by, 7.6, 1.4);

        // Dark bottom bevel for crisp key separation
        ctx.fillStyle = 'rgba(12, 8, 4, 0.55)';
        ctx.fillRect(bx, by + 6.4, 7.6, 1.2);
      }
    }
  }

  /* ------------------------------------------------------------------------
     7. Burgundy Patterned Persian Rug & Revealed Brass Key
     ------------------------------------------------------------------------ */
  drawRugAndKey(ctx, state, timeSec) {
    ctx.save();

    // Perspective trapezoid corners: top-left, top-right, bottom-right, bottom-left
    const tl = { x: 562, y: 526 };
    const tr = { x: 892, y: 526 };
    const br = { x: 924, y: 608 };
    const bl = { x: 530, y: 608 };

    // Drop shadow under rug
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.moveTo(tl.x - 4, tl.y + 4);
    ctx.lineTo(tr.x + 6, tr.y + 4);
    ctx.lineTo(br.x + 6, br.y + 6);
    ctx.lineTo(bl.x - 4, bl.y + 6);
    ctx.closePath();
    ctx.fill();

    // Gold fringe along left and right edges
    ctx.strokeStyle = '#c89d54';
    ctx.lineWidth = 1.4;
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const lx = tl.x + (bl.x - tl.x) * t;
      const ly = tl.y + (bl.y - tl.y) * t;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - 8, ly + 1);
      ctx.stroke();

      // Skip fringe on folded-back right lower edge if lifted
      if (!state.rugLifted || t < 0.42) {
        const rx = tr.x + (br.x - tr.x) * t;
        const ry = tr.y + (br.y - tr.y) * t;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + 8, ry + 1);
        ctx.stroke();
      }
    }

    // Main burgundy rug polygon (with front-right corner cut back when lifted!)
    const foldTop = { x: 904, y: 554 };
    const foldBot = { x: 834, y: 608 };

    const rugGrad = ctx.createLinearGradient(530, 526, 924, 608);
    rugGrad.addColorStop(0, '#6a1925');
    rugGrad.addColorStop(0.5, '#862231');
    rugGrad.addColorStop(1, '#581520');

    ctx.fillStyle = rugGrad;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    if (state.rugLifted) {
      ctx.lineTo(foldTop.x, foldTop.y);
      ctx.lineTo(foldBot.x, foldBot.y);
    } else {
      ctx.lineTo(br.x, br.y);
    }
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#2d090f';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Clip decorative Persian weave patterns to the rug polygon
    ctx.save();
    ctx.clip();

    // Inner teal & gold border frame
    ctx.strokeStyle = '#c89b49';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tl.x + 18, tl.y + 10);
    ctx.lineTo(tr.x - 18, tr.y + 10);
    ctx.lineTo(br.x - 22, br.y - 10);
    ctx.lineTo(bl.x + 22, bl.y - 10);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#183c47';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tl.x + 28, tl.y + 17);
    ctx.lineTo(tr.x - 28, tr.y + 17);
    ctx.lineTo(br.x - 32, br.y - 17);
    ctx.lineTo(bl.x + 32, bl.y - 17);
    ctx.closePath();
    ctx.stroke();

    // Central woven diamond medallions
    const medallions = [635, 728, 818];
    for (const mx of medallions) {
      const my = 567;
      ctx.fillStyle = '#163742';
      ctx.strokeStyle = '#dfb15c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx, my - 19);
      ctx.lineTo(mx + 34, my);
      ctx.lineTo(mx, my + 19);
      ctx.lineTo(mx - 34, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#c6923f';
      ctx.beginPath();
      ctx.moveTo(mx, my - 8);
      ctx.lineTo(mx + 14, my);
      ctx.lineTo(mx, my + 8);
      ctx.lineTo(mx - 14, my);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore(); // end rug pattern clip

    if (state.rugLifted) {
      // Exposed dark floorboards shadow beneath lifted flap
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.moveTo(foldTop.x, foldTop.y);
      ctx.lineTo(836, 540);
      ctx.lineTo(foldBot.x + 12, foldBot.y + 4);
      ctx.closePath();
      ctx.fill();

      // Cream/ochre woven rug underside folded neatly over with canvas weave texture
      const backGrad = ctx.createLinearGradient(824, 544, 904, 562);
      backGrad.addColorStop(0, '#d8c29d');
      backGrad.addColorStop(0.55, '#b69c74');
      backGrad.addColorStop(1, '#786242');
      ctx.fillStyle = backGrad;
      ctx.beginPath();
      ctx.moveTo(foldTop.x, foldTop.y);
      ctx.lineTo(824, 546);
      ctx.lineTo(foldBot.x, foldBot.y);
      ctx.closePath();
      ctx.fill();

      // Subtle woven backing lines clipped to triangle
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(92, 68, 38, 0.25)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.moveTo(816 + i * 7, 538);
        ctx.lineTo(836 + i * 7, 616);
        ctx.stroke();
      }
      ctx.restore();

      // Crisp fold-crease highlight & dark edge
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(foldTop.x, foldTop.y);
      ctx.lineTo(824, 546);
      ctx.lineTo(foldBot.x, foldBot.y);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 240, 205, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(foldTop.x - 2, foldTop.y + 2);
      ctx.lineTo(foldBot.x + 2, foldBot.y - 2);
      ctx.stroke();

      // Draw gleaming Brass Key on the exposed floorboards until collected!
      if (!state.keyTaken) {
        this.drawFloorBrassKey(ctx, 874, 566, timeSec);
      }
    } else {
      // Subtle dog-eared corner curl cue inviting the player to click the rug
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.moveTo(br.x - 16, br.y);
      ctx.lineTo(br.x + 2, br.y + 3);
      ctx.lineTo(br.x - 2, br.y - 14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#bfa680';
      ctx.beginPath();
      ctx.moveTo(br.x - 15, br.y - 1);
      ctx.lineTo(br.x - 5, br.y - 13);
      ctx.lineTo(br.x - 18, br.y - 10);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawFloorBrassKey(ctx, kx, ky, timeSec) {
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(-0.32);

    // Shadow on floorboards
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Key ring (bow)
    ctx.strokeStyle = '#f2cc74';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-13, 0, 7, 0, Math.PI * 2);
    ctx.stroke();

    // Key shaft & teeth
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(18, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffe08f';
    ctx.fillRect(8, 1, 3.5, 6);
    ctx.fillRect(14, 1, 3.5, 7);

    // Animated glint star
    const glint = 0.55 + Math.sin(timeSec * 5.2) * 0.45;
    ctx.fillStyle = `rgba(255, 252, 220, ${glint})`;
    ctx.beginPath();
    ctx.arc(-14, -3, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     8. Archivist's Writing Desk, Banker's Lamp, Clutter & Locked/Open Drawer
     ------------------------------------------------------------------------ */
  drawWritingDesk(ctx, state, flicker, timeSec) {
    const dx = 532;
    const dy = 362;
    const dw = 384;
    const dh = 152;

    ctx.save();

    // Floor cast shadow beneath desk
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.fillRect(dx - 8, dy + dh - 8, dw + 16, 18);

    // Dark recessed kneehole back
    ctx.fillStyle = '#130b07';
    ctx.fillRect(dx + 16, dy + 22, dw - 32, dh - 26);

    // Left pedestal cabinet
    const pedGrad = ctx.createLinearGradient(dx, dy, dx + 120, dy + dh);
    pedGrad.addColorStop(0, '#5a3620');
    pedGrad.addColorStop(1, '#2b180d');
    ctx.fillStyle = pedGrad;
    ctx.fillRect(dx + 14, dy + 20, 128, dh - 20);
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx + 14, dy + 20, 128, dh - 20);

    // Decorative carved door panel & brass knob on left cabinet
    ctx.strokeStyle = 'rgba(228, 186, 103, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(dx + 28, dy + 36, 100, 96);
    ctx.fillStyle = '#d4a34a';
    ctx.beginPath();
    ctx.arc(dx + 114, dy + 84, 5, 0, Math.PI * 2);
    ctx.fill();

    // Right pedestal housing the locked DRAWER
    ctx.fillStyle = pedGrad;
    ctx.fillRect(dx + 186, dy + 20, 182, dh - 20);
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx + 186, dy + 20, 182, dh - 20);

    // Lower decorative false drawer beneath the main lockable drawer
    ctx.fillStyle = '#3b2314';
    ctx.fillRect(dx + 198, dy + 110, 158, 34);
    ctx.strokeStyle = '#1d1008';
    ctx.strokeRect(dx + 198, dy + 110, 158, 34);
    ctx.fillStyle = '#b98b3c';
    ctx.fillRect(dx + 260, dy + 125, 34, 5);

    // Top desk surface (3D beveled mahogany)
    const topGrad = ctx.createLinearGradient(dx, dy - 16, dx, dy + 22);
    topGrad.addColorStop(0, '#6e4529');
    topGrad.addColorStop(0.55, '#4b2d1a');
    topGrad.addColorStop(1, '#29170c');
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.moveTo(dx + 12, dy - 18);
    ctx.lineTo(dx + dw - 12, dy - 18);
    ctx.lineTo(dx + dw + 6, dy + 12);
    ctx.lineTo(dx - 6, dy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Desk front apron lip
    ctx.fillStyle = '#3d2414';
    ctx.fillRect(dx - 6, dy + 12, dw + 12, 12);
    ctx.strokeRect(dx - 6, dy + 12, dw + 12, 12);

    // Inlaid emerald leather desk blotter on tabletop
    ctx.fillStyle = '#143c32';
    ctx.beginPath();
    ctx.moveTo(dx + 128, dy - 12);
    ctx.lineTo(dx + 314, dy - 12);
    ctx.lineTo(dx + 324, dy + 6);
    ctx.lineTo(dx + 118, dy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c89b49';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Desk Clutter: fanned papers, brass gears, magnifying loupe, inkwell & quill
    this.drawDeskClutter(ctx, dx, dy);

    // Brass Banker's Desk Lamp (left-center of tabletop)
    this.drawDeskLamp(ctx, 608, dy - 2, flicker, timeSec);

    // Interactive Center-Right Desk Drawer (Locked vs Open)
    this.drawDeskDrawer(ctx, dx + 198, dy + 36, 158, 66, state);

    ctx.restore();
  }

  drawDeskClutter(ctx, dx, dy) {
    // Parchment sheets fanned across blotter
    ctx.save();

    // Small antique brass pocket watch & chain resting left of blotter
    ctx.strokeStyle = '#d4a34a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(dx + 32, dy + 2);
    ctx.quadraticCurveTo(dx + 52, dy + 9, dx + 74, dy + 2);
    ctx.stroke();
    ctx.fillStyle = '#e6ba62';
    ctx.strokeStyle = '#4f350b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(dx + 30, dy, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath();
    ctx.ellipse(dx + 30, dy - 0.5, 6.5, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e7d7b2';
    ctx.strokeStyle = '#735733';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dx + 150, dy - 10);
    ctx.lineTo(dx + 210, dy - 11);
    ctx.lineTo(dx + 216, dy + 3);
    ctx.lineTo(dx + 144, dy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny crimson wax seal on corner of parchment letter
    ctx.fillStyle = '#9e2636';
    ctx.beginPath();
    ctx.arc(dx + 204, dy - 1, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Tiny inked chart lines on paper
    ctx.strokeStyle = 'rgba(40, 30, 18, 0.55)';
    ctx.beginPath();
    ctx.moveTo(dx + 156, dy - 6);
    ctx.lineTo(dx + 202, dy - 6);
    ctx.moveTo(dx + 154, dy - 2);
    ctx.lineTo(dx + 194, dy - 2);
    ctx.stroke();

    // Scattered brass watch gears
    this.drawMiniGear(ctx, dx + 236, dy - 4, 8, '#e2b65e');
    this.drawMiniGear(ctx, dx + 252, dy - 1, 5.5, '#c6933a');

    // Brass Magnifying Glass resting at an angle
    ctx.strokeStyle = '#d4a34a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(dx + 286, dy - 3);
    ctx.lineTo(dx + 306, dy + 3);
    ctx.stroke();
    ctx.fillStyle = 'rgba(182, 232, 240, 0.35)';
    ctx.strokeStyle = '#f0ca72';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(dx + 276, dy - 5, 11, 6, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glass Inkwell & White Feather Quill on right side of desk
    const ix = dx + 340;
    const iy = dy - 10;
    ctx.fillStyle = '#18242b';
    ctx.strokeStyle = '#9db7c4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(ix - 8, iy - 6, 16, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4a34a';
    ctx.fillRect(ix - 5, iy - 10, 10, 4);

    // Feather quill rising gracefully out of inkwell
    ctx.strokeStyle = '#f5ebd4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ix + 1, iy - 8);
    ctx.quadraticCurveTo(ix + 14, iy - 28, ix + 24, iy - 38);
    ctx.stroke();
    ctx.fillStyle = 'rgba(248, 240, 220, 0.9)';
    ctx.beginPath();
    ctx.moveTo(ix + 6, iy - 16);
    ctx.quadraticCurveTo(ix + 10, iy - 34, ix + 25, iy - 39);
    ctx.quadraticCurveTo(ix + 22, iy - 24, ix + 8, iy - 14);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  drawDeskLamp(ctx, lx, ly, flicker, timeSec) {
    ctx.save();

    // Stepped brass base on desk
    const baseGrad = ctx.createLinearGradient(lx - 24, ly - 10, lx + 24, ly);
    baseGrad.addColorStop(0, '#fae09e');
    baseGrad.addColorStop(0.5, '#c18e38');
    baseGrad.addColorStop(1, '#5e4011');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#332108';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Curved brass neck stem
    ctx.strokeStyle = '#d6a449';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lx - 2, ly - 4);
    ctx.quadraticCurveTo(lx - 14, ly - 42, lx + 4, ly - 64);
    ctx.stroke();
    ctx.strokeStyle = '#fff0b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx - 3, ly - 6);
    ctx.quadraticCurveTo(lx - 13, ly - 40, lx + 3, ly - 62);
    ctx.stroke();

    // Warm filament bulb glow underneath the shade
    const bulbGlow = ctx.createRadialGradient(lx + 10, ly - 50, 3, lx + 10, ly - 46, 48);
    bulbGlow.addColorStop(0, `rgba(255, 248, 210, ${0.95 * Math.min(1, flicker)})`);
    bulbGlow.addColorStop(0.35, `rgba(255, 192, 84, ${0.58 * Math.min(1, flicker)})`);
    bulbGlow.addColorStop(1, 'rgba(255, 150, 40, 0)');
    ctx.fillStyle = bulbGlow;
    ctx.beginPath();
    ctx.arc(lx + 10, ly - 46, 48, 0, Math.PI * 2);
    ctx.fill();

    // Classic green-emerald banker's shade with brass endcaps
    const shadeGrad = ctx.createLinearGradient(lx - 20, ly - 74, lx + 36, ly - 52);
    shadeGrad.addColorStop(0, '#44b888');
    shadeGrad.addColorStop(0.45, '#1d7552');
    shadeGrad.addColorStop(1, '#0e422e');
    ctx.fillStyle = shadeGrad;
    ctx.strokeStyle = '#0a291d';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lx - 18, ly - 52);
    ctx.quadraticCurveTo(lx + 8, ly - 84, lx + 36, ly - 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass rim along shade bottom
    ctx.strokeStyle = '#f2cc74';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(lx - 18, ly - 52);
    ctx.lineTo(lx + 36, ly - 52);
    ctx.stroke();

    // Tiny brass pull-chain
    const chainSway = Math.sin(timeSec * 2.2) * 1.4;
    ctx.strokeStyle = '#e4ba67';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lx - 2, ly - 50);
    ctx.lineTo(lx - 2 + chainSway, ly - 32);
    ctx.stroke();
    ctx.fillStyle = '#fae09e';
    ctx.beginPath();
    ctx.arc(lx - 2 + chainSway, ly - 30, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawDeskDrawer(ctx, x, y, w, h, state) {
    ctx.save();

    if (state.drawerUnlocked) {
      // Dark interior recess behind open drawer
      ctx.fillStyle = '#0d0704';
      ctx.fillRect(x, y, w, h);

      // Drawer visibly pulled forward (offset down + slightly left in perspective)
      const ox = -12;
      const oy = 18;

      // Left & right wooden drawer side rails
      ctx.fillStyle = '#5c3820';
      ctx.strokeStyle = '#1b0f08';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ox, y + oy);
      ctx.lineTo(x + ox, y + oy + h - 10);
      ctx.lineTo(x, y + h - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Velvet-lined open interior tray with warm sheen
      const trayGrad = ctx.createLinearGradient(x, y + 2, x, y + oy + 2);
      trayGrad.addColorStop(0, '#2a0b12');
      trayGrad.addColorStop(0.55, '#681c2b');
      trayGrad.addColorStop(1, '#3e111a');
      ctx.fillStyle = trayGrad;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 3);
      ctx.lineTo(x + w - 4, y + 3);
      ctx.lineTo(x + w + ox - 4, y + oy + 2);
      ctx.lineTo(x + ox + 4, y + oy + 2);
      ctx.closePath();
      ctx.fill();

      // Brass lock plate lip along top edge of open drawer
      ctx.fillStyle = '#e4ba67';
      ctx.fillRect(x + ox + w / 2 - 14, y + oy - 1, 28, 4);

      // Front face of the open drawer
      const faceGrad = ctx.createLinearGradient(x + ox, y + oy, x + ox, y + oy + h - 10);
      faceGrad.addColorStop(0, '#73472a');
      faceGrad.addColorStop(1, '#3d2414');
      ctx.fillStyle = faceGrad;
      ctx.fillRect(x + ox, y + oy, w, h - 10);
      ctx.strokeStyle = '#180d07';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + ox, y + oy, w, h - 10);

      // Brass plaque + brass keyhole rim + pull handle on open drawer
      this.drawBrassPlaque(ctx, x + ox + w / 2, y + oy + 14, 78, 17, 'DRAWER', 10);
      ctx.fillStyle = '#d4a34a';
      ctx.beginPath();
      ctx.ellipse(x + ox + 28, y + oy + 36, 5.5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#160d07';
      ctx.beginPath();
      ctx.arc(x + ox + 28, y + oy + 34.5, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e8c16c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + ox + w / 2 + 8, y + oy + 36, 12, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      // Closed & locked drawer front face
      const faceGrad = ctx.createLinearGradient(x, y, x, y + h);
      faceGrad.addColorStop(0, '#623c23');
      faceGrad.addColorStop(0.5, '#4b2d1a');
      faceGrad.addColorStop(1, '#2f1b0f');
      ctx.fillStyle = faceGrad;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#180d07';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      // Inner bevel groove
      ctx.strokeStyle = 'rgba(228, 186, 103, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

      // Diegetic brass plaque: DRAWER
      this.drawBrassPlaque(ctx, x + w / 2, y + 17, 78, 17, 'DRAWER', 10);

      // Gleaming brass keyhole escutcheon
      const kx = x + 32;
      const ky = y + 44;
      ctx.fillStyle = '#e2b65e';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 7, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#472f09';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#140c06';
      ctx.beginPath();
      ctx.arc(kx, ky - 2.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(kx - 1.3, ky - 1, 2.6, 6.5);

      // Curved brass drawer handle
      ctx.strokeStyle = '#e8c16c';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(x + w / 2 + 12, y + 40, 14, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     9. Cast-Iron Floor Safe with Detailed Combination Dial
     ------------------------------------------------------------------------ */
  drawFloorSafe(ctx, state) {
    const sx = 278;
    const sy = 448;
    const sw = 156;
    const sh = 144;

    ctx.save();

    // Heavy floor cast shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.beginPath();
    ctx.ellipse(sx + sw / 2 + 4, sy + sh + 4, sw * 0.6, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D top bevel of cast-iron safe
    const topGrad = ctx.createLinearGradient(sx, sy - 14, sx, sy);
    topGrad.addColorStop(0, '#46545c');
    topGrad.addColorStop(1, '#263036');
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.moveTo(sx + 12, sy - 14);
    ctx.lineTo(sx + sw - 10, sy - 14);
    ctx.lineTo(sx + sw, sy);
    ctx.lineTo(sx, sy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#111619';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main riveted dark-steel body
    const bodyGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
    bodyGrad.addColorStop(0, '#333f46');
    bodyGrad.addColorStop(0.5, '#222b30');
    bodyGrad.addColorStop(1, '#141a1d');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, 4);
    ctx.fill();
    ctx.strokeStyle = '#0c1012';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Brass corner rivets around the outer frame
    const rivets = [
      [sx + 8, sy + 8], [sx + sw - 8, sy + 8],
      [sx + 8, sy + sh - 8], [sx + sw - 8, sy + sh - 8],
      [sx + sw / 2, sy + sh - 8],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = '#c89842';
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diegetic brass plaque mounted cleanly on safe top border: SAFE
    this.drawBrassPlaque(ctx, sx + sw / 2, sy + 14, 72, 18, 'SAFE', 11);

    // Safe inner door frame
    const dx = sx + 15;
    const dy = sy + 28;
    const dw = sw - 30;
    const dh = sh - 42;

    if (state.safeUnlocked) {
      // Open steel vault chamber illuminated with warm amber interior vault light
      const insideGrad = ctx.createRadialGradient(dx + dw * 0.5, dy + dh * 0.45, 6, dx + dw * 0.5, dy + dh * 0.5, dw * 0.72);
      insideGrad.addColorStop(0, '#3d301d');
      insideGrad.addColorStop(0.55, '#192226');
      insideGrad.addColorStop(1, '#090e11');
      ctx.fillStyle = insideGrad;
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = '#e4ba67';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(dx, dy, dw, dh);

      // Upper wooden vault shelf with rolled crimson-sealed Ledger Scroll & brass escapement gear
      ctx.fillStyle = '#472c18';
      ctx.fillRect(dx + 4, dy + dh * 0.5, dw - 8, 6);

      // Rolled parchment ledger scroll with burgundy wax seal on upper shelf
      ctx.fillStyle = '#f0dfba';
      ctx.strokeStyle = '#735325';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(dx + 14, dy + 28, 48, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9e2636';
      ctx.fillRect(dx + 34, dy + 27, 7, 18);
      ctx.beginPath();
      ctx.arc(dx + 37.5, dy + 36, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Gleaming brass escapement gear resting beside ledger
      this.drawMiniGear(ctx, dx + 88, dy + 36, 11, '#f0c66c');

      // Lower compartment: riveted brass lockbox + stacked archive tags
      ctx.fillStyle = '#876022';
      ctx.fillRect(dx + 14, dy + dh * 0.62, 52, 27);
      ctx.strokeStyle = '#f2cc74';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(dx + 14, dy + dh * 0.62, 52, 27);
      ctx.fillStyle = '#ffe59c';
      ctx.beginPath();
      ctx.arc(dx + 40, dy + dh * 0.62 + 13, 3, 0, Math.PI * 2);
      ctx.fill();

      // Stacked parchment cards beside lockbox
      ctx.fillStyle = '#d9c293';
      ctx.fillRect(dx + 76, dy + dh * 0.72, 32, 16);
      ctx.strokeStyle = '#5e411a';
      ctx.strokeRect(dx + 76, dy + dh * 0.72, 32, 16);

      // Emerald OPEN status tag at top lip of open chamber
      ctx.fillStyle = '#38d39f';
      ctx.font = '800 9.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('VAULT OPEN', dx + dw / 2, dy + 15);

      // Heavy cast-iron door swung wide open to the left
      const openDoorGrad = ctx.createLinearGradient(dx - 44, dy, dx, dy);
      openDoorGrad.addColorStop(0, '#3e4d56');
      openDoorGrad.addColorStop(1, '#1c2429');
      ctx.fillStyle = openDoorGrad;
      ctx.strokeStyle = '#0d1215';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 44, dy + 12);
      ctx.lineTo(dx - 44, dy + dh + 12);
      ctx.lineTo(dx, dy + dh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Three gleaming brass locking bolts along the swung door edge
      ctx.fillStyle = '#f2cc74';
      ctx.fillRect(dx - 50, dy + 24, 7, 10);
      ctx.fillRect(dx - 50, dy + dh * 0.52, 7, 10);
      ctx.fillRect(dx - 50, dy + dh - 20, 7, 10);
    } else {
      // Closed thick steel door face
      const doorGrad = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
      doorGrad.addColorStop(0, '#3a4850');
      doorGrad.addColorStop(1, '#1c2428');
      ctx.fillStyle = doorGrad;
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = '#0d1215';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);

      // Gold pinstripe border on safe door
      ctx.strokeStyle = 'rgba(228, 186, 103, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(dx + 5, dy + 5, dw - 10, dh - 10);

      // Left barrel hinges
      ctx.fillStyle = '#b98939';
      ctx.fillRect(dx - 5, dy + 16, 7, 18);
      ctx.fillRect(dx - 5, dy + dh - 34, 7, 18);

      // Detailed circular combination dial with stronger warm brass rim light
      const dialX = dx + 48;
      const dialY = dy + dh / 2 + 2;
      const dialR = 26.5;

      // Subtle ambient brass rim glow around the combination dial
      const dialGlow = ctx.createRadialGradient(dialX, dialY, dialR - 6, dialX, dialY, dialR + 13);
      dialGlow.addColorStop(0, 'rgba(255, 218, 128, 0.34)');
      dialGlow.addColorStop(0.6, 'rgba(240, 188, 86, 0.14)');
      dialGlow.addColorStop(1, 'rgba(240, 188, 86, 0)');
      ctx.fillStyle = dialGlow;
      ctx.beginPath();
      ctx.arc(dialX, dialY, dialR + 13, 0, Math.PI * 2);
      ctx.fill();

      // Outer knurled brass ring
      const dRing = ctx.createRadialGradient(dialX - 7, dialY - 7, 4, dialX, dialY, dialR);
      dRing.addColorStop(0, '#fff2bf');
      dRing.addColorStop(0.58, '#d4a042');
      dRing.addColorStop(1, '#684511');
      ctx.fillStyle = dRing;
      ctx.beginPath();
      ctx.arc(dialX, dialY, dialR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#140d04';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Crisp upper-left rim specular highlight arc on outer brass bezel
      ctx.strokeStyle = 'rgba(255, 248, 212, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(dialX, dialY, dialR - 1, -Math.PI * 0.9, -Math.PI * 0.15);
      ctx.stroke();

      // Inner dark enamel tick track
      ctx.fillStyle = '#0d1317';
      ctx.beginPath();
      ctx.arc(dialX, dialY, dialR - 4.5, 0, Math.PI * 2);
      ctx.fill();

      // 20 high-contrast illuminated brass dial tick marks
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 - Math.PI / 2;
        const isMajor = i % 5 === 0;
        ctx.strokeStyle = isMajor ? '#fff3c4' : 'rgba(245, 218, 148, 0.78)';
        ctx.lineWidth = isMajor ? 1.9 : 1.05;
        ctx.beginPath();
        ctx.moveTo(dialX + Math.cos(a) * (dialR - (isMajor ? 10.5 : 8.5)), dialY + Math.sin(a) * (dialR - (isMajor ? 10.5 : 8.5)));
        ctx.lineTo(dialX + Math.cos(a) * (dialR - 5), dialY + Math.sin(a) * (dialR - 5));
        ctx.stroke();
      }

      // Crisp miniature cardinal dial numbers (0, 25, 50, 75) on dark enamel track
      ctx.fillStyle = '#fff1be';
      ctx.font = '800 5.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('0',  dialX,      dialY - 12.8);
      ctx.fillText('25', dialX + 12.5, dialY + 0.5);
      ctx.fillText('50', dialX,      dialY + 13.2);
      ctx.fillText('75', dialX - 12.5, dialY + 0.5);

      // Vivid red alignment index pip at top of dial
      ctx.fillStyle = '#ff5c5c';
      ctx.shadowColor = '#ff4d4d';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.moveTo(dialX, dialY - dialR + 2.5);
      ctx.lineTo(dialX - 4, dialY - dialR - 5.5);
      ctx.lineTo(dialX + 4, dialY - dialR - 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      // Center brass knob with bright specular highlight
      const knobGrad = ctx.createRadialGradient(dialX - 2.5, dialY - 2.5, 1, dialX, dialY, 8.5);
      knobGrad.addColorStop(0, '#fff5cc');
      knobGrad.addColorStop(0.6, '#dfa848');
      knobGrad.addColorStop(1, '#6b4712');
      ctx.fillStyle = knobGrad;
      ctx.beginPath();
      ctx.arc(dialX, dialY, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3d2807';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Three-spoke brass bolt handle on right side of safe door
      const hx = dx + dw - 24;
      const hy = dy + dh / 2 + 2;
      ctx.strokeStyle = '#e0b35a';
      ctx.lineWidth = 3.5;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3 - Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + Math.cos(a) * 16, hy + Math.sin(a) * 16);
        ctx.stroke();
        ctx.fillStyle = '#fae09e';
        ctx.beginPath();
        ctx.arc(hx + Math.cos(a) * 16, hy + Math.sin(a) * 16, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#c49238';
      ctx.beginPath();
      ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     10. Atmospheric Lighting, Moonlight, Open-Door Spill, Dust & Vignette
     ------------------------------------------------------------------------ */
  drawAtmosphericLighting(ctx, state, flicker, timeSec) {
    ctx.save();

    // Cool moonlight shaft spilling diagonally from the rainy window + pane shadow grid
    ctx.globalCompositeOperation = 'screen';
    const moonBeam = ctx.createLinearGradient(56, 110, 390, 590);
    moonBeam.addColorStop(0, 'rgba(142, 206, 238, 0.19)');
    moonBeam.addColorStop(0.5, 'rgba(102, 168, 206, 0.08)');
    moonBeam.addColorStop(1, 'rgba(60, 110, 145, 0)');
    ctx.fillStyle = moonBeam;
    ctx.beginPath();
    ctx.moveTo(48, 80);
    ctx.lineTo(220, 80);
    ctx.lineTo(410, 624);
    ctx.lineTo(68, 624);
    ctx.closePath();
    ctx.fill();

    // Projected moonlight window-pane reflection patch on the left floorboards
    const floorMoon = ctx.createLinearGradient(74, 512, 250, 610);
    floorMoon.addColorStop(0, 'rgba(148, 214, 245, 0.14)');
    floorMoon.addColorStop(1, 'rgba(95, 160, 198, 0.02)');
    ctx.fillStyle = floorMoon;
    ctx.beginPath();
    ctx.moveTo(86, 516);
    ctx.lineTo(214, 516);
    ctx.lineTo(260, 608);
    ctx.lineTo(118, 608);
    ctx.closePath();
    ctx.fill();

    // Directional warm downward amber cone from the banker's lamp onto desk & rug
    const lx = 618;
    const ly = 318;
    const lampCone = ctx.createLinearGradient(lx, ly - 8, lx + 28, ly + 260);
    lampCone.addColorStop(0, `rgba(255, 224, 134, ${0.28 * Math.min(1.15, flicker)})`);
    lampCone.addColorStop(0.45, `rgba(255, 182, 76, ${0.15 * Math.min(1.15, flicker)})`);
    lampCone.addColorStop(1, 'rgba(255, 145, 42, 0)');
    ctx.fillStyle = lampCone;
    ctx.beginPath();
    ctx.moveTo(lx - 26, ly - 10);
    ctx.lineTo(lx + 34, ly - 10);
    ctx.lineTo(lx + 210, 588);
    ctx.lineTo(lx - 135, 588);
    ctx.closePath();
    ctx.fill();

    // Soft radial ambient amber halo around the desk lamp
    const lampRadius = 330 + state.lampPulse * 48;
    const lampGlow = ctx.createRadialGradient(lx, ly, 16, lx, ly, lampRadius);
    lampGlow.addColorStop(0, `rgba(255, 214, 118, ${0.36 * Math.min(1.15, flicker)})`);
    lampGlow.addColorStop(0.4, `rgba(255, 166, 64, ${0.16 * Math.min(1.15, flicker)})`);
    lampGlow.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(lx, ly, lampRadius, 0, Math.PI * 2);
    ctx.fill();

    // Soft feathered multi-layered golden courtyard light spilling in when Exit Door is open
    if (state.doorUnlocked) {
      const doorHalo = ctx.createRadialGradient(1100, 390, 30, 1020, 440, 470);
      doorHalo.addColorStop(0, 'rgba(255, 236, 170, 0.52)');
      doorHalo.addColorStop(0.38, 'rgba(255, 198, 96, 0.25)');
      doorHalo.addColorStop(0.72, 'rgba(255, 168, 58, 0.08)');
      doorHalo.addColorStop(1, 'rgba(255, 150, 40, 0)');
      ctx.fillStyle = doorHalo;
      ctx.fillRect(520, 80, 760, 552);

      // Soft warm floor bounce beneath open doorway threshold
      const floorSpill = ctx.createRadialGradient(1080, 585, 20, 940, 590, 360);
      floorSpill.addColorStop(0, 'rgba(255, 232, 152, 0.45)');
      floorSpill.addColorStop(0.55, 'rgba(255, 190, 82, 0.16)');
      floorSpill.addColorStop(1, 'rgba(255, 160, 48, 0)');
      ctx.fillStyle = floorSpill;
      ctx.fillRect(560, 484, 720, 148);
    }

    // Floating dust motes illuminated in the lamp / doorway light
    ctx.globalCompositeOperation = 'source-over';
    for (const m of this.dustMotes) {
      const distLamp = Math.hypot(m.x - lx, m.y - ly);
      const nearDoor = state.doorUnlocked && m.x > 760 && m.y > 200;
      if (distLamp > 340 && !nearDoor) continue;

      const fade = nearDoor ? 0.65 : Math.max(0, 1 - distLamp / 340);
      const twinkle = 0.55 + Math.sin(timeSec * 2 + m.phase) * 0.45;
      ctx.fillStyle = `rgba(255, 226, 152, ${m.alpha * fade * twinkle})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gentle cinematic vignette around room corners
    const vig = ctx.createRadialGradient(
      SCENE_WIDTH * 0.52, SCENE_HEIGHT * 0.48, SCENE_WIDTH * 0.34,
      SCENE_WIDTH * 0.5, SCENE_HEIGHT * 0.5, SCENE_WIDTH * 0.68
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(3, 9, 13, 0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);

    // Live in-scene UV torch reveal (dims room + projects glowing violet cone onto slate board)
    if (state.uvActive) {
      this.drawUvRevealOverlay(ctx, state, timeSec);
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     11. Hover Highlight, Click Ripples & Shared Craft Helpers
     ------------------------------------------------------------------------ */
  drawHotspotHighlight(ctx, spot, timeSec) {
    ctx.save();
    const pulse = 0.65 + Math.sin(timeSec * 6) * 0.3;
    const strokeCol = spot.highlightKind === 'item'
      ? `rgba(255, 240, 150, ${0.95})`
      : spot.highlightKind === 'solved'
        ? `rgba(74, 228, 168, ${0.75 * pulse})`
        : `rgba(255, 212, 114, ${0.88 * pulse})`;

    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -timeSec * 18;
    ctx.shadowColor = strokeCol;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(spot.x - 3, spot.y - 3, spot.w + 6, spot.h + 6, 6);
    ctx.stroke();
    ctx.restore();
  }

  drawClickRipples(ctx) {
    for (const r of this.ripples) {
      ctx.save();
      const radius = 8 + r.t * 34;
      const alpha = (1 - r.t) * 0.75;
      ctx.strokeStyle = r.colour;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.2 * (1 - r.t * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Draw a diegetic riveted brass nameplate plaque with crisp dark engraved text. */
  drawBrassPlaque(ctx, cx, cy, w, h, label, fontSize = 11) {
    ctx.save();
    const x = cx - w / 2;
    const y = cy - h / 2;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#f4d482');
    g.addColorStop(0.5, '#c6933a');
    g.addColorStop(1, '#7a5417');

    ctx.fillStyle = g;
    ctx.strokeStyle = '#2d1c06';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();
    ctx.stroke();

    // Two tiny corner pins
    ctx.fillStyle = '#472f09';
    ctx.beginPath();
    ctx.arc(x + 5, cy, 1.5, 0, Math.PI * 2);
    ctx.arc(x + w - 5, cy, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Engraved text
    ctx.fillStyle = '#1b1104';
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 0.5);
    ctx.restore();
  }

  /** Draw a small toothed brass clockmaker's gear. */
  drawMiniGear(ctx, cx, cy, r, colour) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#4a310a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const teeth = 8;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.74;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1d140c';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
