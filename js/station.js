/*
 * station.js — pixel art of the space station, drawn from the progress of the
 * delivery phases. Built parts are solid; the part being delivered is a blueprint
 * that fills in; later parts are faint blue silhouettes ("the vision").
 *
 *   CO.drawStation(canvas, phaseIndex, progress01, timeSeconds)
 */
(function (CO) {
  'use strict';
  const W = 192, H = 128, CX = 96, CY = 64;

  function R(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function disc(g, c, cx, cy, r) {
    g.fillStyle = c;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) g.fillRect(cx + x, cy + y, 1, 1);
  }
  function line(g, c, x0, y0, x1, y1, t) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    g.fillStyle = c;
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), t || 1, t || 1);
  }

  // ---- parts (each draws itself fully; `solid` enables animations)
  function partFrame(g) {                      // central truss and hub
    R(g, '#6e7080', 40, 61, 112, 6); R(g, '#a3a5b0', 40, 61, 112, 2);
    for (let x = 44; x < 150; x += 8) { line(g, '#4a4b53', x, 62, x + 4, 66); line(g, '#4a4b53', x + 4, 62, x + 8, 66); }
    disc(g, '#4a4b53', CX, CY, 12); disc(g, '#a3a5b0', CX, CY, 10); disc(g, '#6e7080', CX, CY, 6); disc(g, '#26272e', CX, CY, 3);
  }
  function partHabitat(g) {                    // pressurised cabin, left of the hub
    R(g, '#4a4b53', 50, 52, 34, 24); R(g, '#e0e1e6', 52, 53, 30, 8); R(g, '#b8bac3', 52, 61, 30, 8); R(g, '#868895', 52, 69, 30, 6);
    for (let i = 0; i < 5; i++) R(g, '#ffe2a6', 56 + i * 5, 58, 3, 4);
    R(g, '#6e7080', 46, 56, 4, 16); R(g, '#6e7080', 84, 58, 4, 12);
  }
  function partPower(g, solid, t) {            // mast, cables, nodes
    line(g, '#c4c6cf', CX, 52, CX, 30, 1); R(g, '#ffd37f', CX - 2, 28, 5, 3);
    line(g, '#c4c6cf', CX - 6, 34, CX + 6, 34, 1);
    const blink = solid && Math.floor(t * 2) % 2;
    R(g, blink ? '#ff6a6a' : '#7a3a3a', CX - 1, 26, 3, 2);
    for (let i = 0; i < 4; i++) { R(g, '#ffd37f', 112 + i * 9, 59, 3, 2); R(g, '#ffd37f', 24 + 32 + i * 0, 59, 0, 0); }
    R(g, '#8da1e3', 142, 57, 5, 10); R(g, '#8da1e3', 38, 57, 5, 10); R(g, '#5d6fa8', 143, 58, 3, 8); R(g, '#5d6fa8', 39, 58, 3, 8);
  }
  function partHull(g) {                       // armour plating
    for (let i = 0; i < 4; i++) { R(g, '#b4b6c0', 54 + i * 7, 55, 6, 5); R(g, '#868895', 54 + i * 7, 59, 6, 1); }
    disc(g, '#c4c6cf', CX, CY, 8); disc(g, '#868895', CX, CY, 5); disc(g, '#26272e', CX, CY, 2);
    for (let x = 110; x < 136; x += 8) { R(g, '#b4b6c0', x, 59, 6, 3); R(g, '#b4b6c0', x, 66, 6, 3); }
  }
  function partSolar(g) {                      // two big wings
    for (let w = 0; w < 2; w++) {
      const y0 = w ? 82 : 6;
      line(g, '#868895', CX, w ? 76 : 52, CX, w ? 82 : 46, 2);
      R(g, '#1c3f8a', 78, y0, 36, 40); R(g, '#2f6fe0', 79, y0 + 1, 34, 38);
      for (let i = 1; i < 6; i++) R(g, '#9fd0ff', 79 + i * 6 - 1, y0 + 1, 1, 38);
      for (let j = 1; j < 5; j++) R(g, '#9fd0ff', 79, y0 + j * 8, 34, 1);
      R(g, '#6fa8ff', 80, y0 + 2, 10, 2);
    }
  }
  function partRing(g, solid, t) {             // habitat ring (ellipse in perspective)
    for (let a = 0; a < 360; a += 2) {
      const r = a * Math.PI / 180, x = Math.round(CX + Math.cos(r) * 58), y = Math.round(CY + Math.sin(r) * 22);
      R(g, '#7fa0d8', x - 1, y - 1, 3, 3);
      if (a % 24 === 0) R(g, solid && Math.floor(t + a / 24) % 3 ? '#ffe2a6' : '#b8a040', x, y, 1, 1);
    }
    line(g, '#6e7080', CX - 12, CY, CX - 56, CY, 1); line(g, '#6e7080', CX + 12, CY, CX + 56, CY, 1);
  }
  function partEngines(g, solid, t) {          // thrusters with flames
    R(g, '#4a4b53', 150, 52, 6, 24);
    for (let i = 0; i < 3; i++) {
      const y = 53 + i * 8;
      R(g, '#868895', 156, y, 6, 6); R(g, '#3c3d45', 160, y - 1, 3, 8);
      if (solid) {
        const L = 8 + Math.floor((Math.sin(t * 9 + i) + 1) * 4);
        R(g, '#ff8a2a', 163, y + 1, L, 4); R(g, '#ffe2a6', 163, y + 2, L - 4, 2);
      }
    }
  }
  function partLaunch(g, solid, t) {           // orbit trail + glow
    for (let a = 0; a < 360; a += 5) {
      const r = a * Math.PI / 180;
      R(g, '#8da1e3', Math.round(CX + Math.cos(r) * 88), Math.round(CY + Math.sin(r) * 56), 1, 1);
    }
    if (solid) for (let i = 0; i < 6; i++) {
      const x = 20 + ((i * 31 + Math.floor(t * 8)) % 150), y = 10 + (i * 17) % 100;
      R(g, '#ffffff', x, y, 1, 1);
    }
  }
  function partDock(g, solid, t) {             // docking arm on the left end of the truss, with a parked shuttle
    R(g, '#4a4b53', 22, 58, 18, 12); R(g, '#a3a5b0', 22, 58, 18, 2); R(g, '#26272e', 24, 62, 6, 4);
    for (let i = 0; i < 3; i++) R(g, '#ffd37f', 33 + i * 2, 60, 1, 8);
    R(g, '#6e7080', 14, 61, 8, 6); R(g, '#868895', 8, 59, 6, 10);
    R(g, solid && Math.floor(t * 2) % 2 ? '#7bff9a' : '#2f6a40', 9, 60, 2, 2);
    R(g, '#e0e1e6', 2, 62, 8, 4); R(g, '#868895', 4, 66, 4, 2); R(g, '#8da1e3', 8, 63, 2, 2);
  }
  function partLab(g) {                        // science module with a dome, right of the hub
    line(g, '#6e7080', 108, 67, 112, 72, 1);
    R(g, '#4a4b53', 112, 70, 34, 16); R(g, '#e0e1e6', 114, 71, 30, 5); R(g, '#b8bac3', 114, 76, 30, 5); R(g, '#868895', 114, 81, 30, 3);
    disc(g, '#9fd0e0', 128, 70, 7); disc(g, '#d9f6ff', 128, 69, 5); R(g, '#7be0a0', 126, 68, 5, 3);
    for (let i = 0; i < 4; i++) R(g, '#7be0a0', 118 + i * 7, 78, 3, 2);
  }
  function partAntenna(g, solid, t) {          // mast and parabolic dish, upper right
    line(g, '#c4c6cf', 136, 61, 136, 38, 2);
    for (let i = 0; i < 16; i++) {
      const dx = i - 8, dy = Math.round(dx * dx / 10);
      R(g, '#e0e1e6', 136 + dx, 24 + dy, 2, 2); R(g, '#868895', 136 + dx, 26 + dy, 2, 1);
    }
    line(g, '#ffd37f', 136, 26, 136, 12, 1); R(g, solid && Math.floor(t * 3) % 2 ? '#ff6a6a' : '#7a3a3a', 135, 10, 3, 3);
  }
  function partRadiator(g) {                   // heat fins, upper left
    line(g, '#868895', 52, 52, 40, 36, 2);
    for (let i = 0; i < 4; i++) { R(g, '#d9e2f5', 14 + i * 9, 14, 7, 24); R(g, '#e8854a', 14 + i * 9, 14, 7, 3); R(g, '#9aa6c0', 14 + i * 9 + 3, 17, 1, 21); }
    R(g, '#4a4b53', 12, 38, 38, 3);
  }
  function partCargo(g) {                      // stacked containers under the truss, left
    const cols = ['#d9503a', '#e8c14a', '#3f86b0', '#7bb86a'];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
      const x = 28 + i * 11, y = 82 + j * 8;
      R(g, '#2a3050', x, y, 10, 7); R(g, cols[(i + j) % 4], x + 1, y + 1, 8, 5); R(g, '#ffffff', x + 1, y + 1, 8, 1);
    }
    line(g, '#6e7080', 50, 67, 50, 82, 1);
  }
  function partReactor(g, solid, t) {          // glowing core, lower right
    line(g, '#6e7080', 108, 67, 150, 92, 1);
    R(g, '#4a4b53', 138, 90, 32, 24); R(g, '#2c2d34', 140, 92, 28, 20);
    const p = solid ? 1 + Math.floor((Math.sin(t * 4) + 1) * 1.5) : 2;
    disc(g, '#ff8a3a', 154, 102, 8 + (p > 2 ? 1 : 0)); disc(g, '#ffe2a6', 154, 102, 5); disc(g, '#ffffff', 154, 102, 2);
    for (let i = 0; i < 4; i++) R(g, '#868895', 140 + i * 8, 112, 4, 3);
  }
  function partShield(g, solid, t) {           // magnetic arcs around the whole station
    for (let a = -50; a <= 50; a += 3) for (let s = -1; s <= 1; s += 2) {
      const r = a * Math.PI / 180;
      R(g, solid && Math.floor(t * 4 + a / 6) % 4 === 0 ? '#ffffff' : '#8da1e3', Math.round(CX + s * Math.cos(r) * 84), Math.round(CY + Math.sin(r) * 52), 2, 2);
    }
  }
  function partGarden(g) {                     // greenhouse dome above the habitat
    disc(g, '#2f6a40', 66, 44, 11); disc(g, '#7bd68a', 66, 44, 9); disc(g, '#bff0c8', 64, 41, 4);
    for (let i = 0; i < 5; i++) R(g, '#2f8a4a', 59 + i * 3, 46, 2, 4);
    R(g, '#868895', 62, 53, 8, 3);
  }
  const SPOTS = [[58, 30], [134, 30], [58, 96], [134, 96], [30, 46], [162, 46], [30, 82], [162, 82]];
  function partExtension(g, n) {               // extra modules for the endless extensions
    const s = SPOTS[(n - 1) % SPOTS.length];
    const x = s[0], y = s[1];
    line(g, '#6e7080', x + 7, y + 7, CX, CY, 1);
    R(g, '#4a4b53', x, y, 16, 14); R(g, '#e8c14a', x + 1, y + 1, 14, 12); R(g, '#b8922a', x + 1, y + 8, 14, 5);
    R(g, '#8da1e3', x + 3, y + 3, 4, 3); R(g, '#8da1e3', x + 9, y + 3, 4, 3);
  }

  // ---- Kéora: the stellar portal (a double ring over a colony platform)
  const PX = 96, PY = 58;                      // centre of the portal rings
  function ring(g, c, cx, cy, r0, r1) {
    g.fillStyle = c;
    for (let y = -r1; y <= r1; y++) for (let x = -r1; x <= r1; x++) {
      const d = x * x + y * y;
      if (d <= r1 * r1 && d >= r0 * r0) g.fillRect(cx + x, cy + y, 1, 1);
    }
  }
  function kAnchor(g) {                        // platform under the portal
    R(g, '#3a3550', 44, 102, 104, 7); R(g, '#8a84b0', 44, 102, 104, 2);
    for (let x = 48; x < 146; x += 10) { line(g, '#2a2540', x, 104, x + 5, 108); line(g, '#2a2540', x + 5, 104, x + 10, 108); }
    R(g, '#5a5480', PX - 3, 96, 7, 6); R(g, '#8a84b0', PX - 3, 96, 7, 1);
  }
  function kDorms(g) {                         // two pressurised blocks at the ends of the platform
    for (const x of [28, 138]) {
      R(g, '#3a3550', x, 90, 26, 12); R(g, '#d8d0f0', x + 1, 91, 24, 5); R(g, '#a89ed0', x + 1, 96, 24, 5);
      for (let i = 0; i < 4; i++) R(g, '#7ff0e0', x + 3 + i * 6, 93, 3, 2);
    }
  }
  function kGrid(g, solid, t) {                // light conduits running up to the ring
    const pts = [[PX - 40, PY], [PX + 40, PY], [PX - 28, PY + 28], [PX + 28, PY + 28]];
    pts.forEach(function (p, i) {
      line(g, '#4fd8e8', PX, 100, p[0], p[1], 1);
      const k = solid ? ((t * 0.8 + i * 0.25) % 1) : 0.5;
      R(g, '#e0ffff', Math.round(PX + (p[0] - PX) * k), Math.round(100 + (p[1] - 100) * k), 2, 2);
    });
  }
  function kFrame(g) {                         // outer ring, superalloy segments
    ring(g, '#2a2540', PX, PY, 35, 41); ring(g, '#6a6a9a', PX, PY, 36, 40); ring(g, '#9a98c8', PX, PY, 38, 39);
    for (let a = 0; a < 360; a += 30) {
      const r = a * Math.PI / 180;
      R(g, '#2a2540', Math.round(PX + Math.cos(r) * 38) - 1, Math.round(PY + Math.sin(r) * 38) - 1, 3, 3);
    }
  }
  function kMirrors(g, solid, t) {             // four mirrors on the diagonals
    for (let k = 0; k < 4; k++) {
      const a = (45 + k * 90) * Math.PI / 180, x = Math.round(PX + Math.cos(a) * 56), y = Math.round(PY + Math.sin(a) * 46);
      line(g, '#5a5480', x, y, Math.round(PX + Math.cos(a) * 41), Math.round(PY + Math.sin(a) * 41), 1);
      R(g, '#2a2540', x - 7, y - 5, 14, 10); R(g, '#c060f0', x - 6, y - 4, 12, 8); R(g, '#f0c8ff', x - 6, y - 4, 5, 2);
      if (solid && Math.floor(t * 2 + k) % 4 === 0) R(g, '#ffffff', x + 2, y - 2, 2, 2);
    }
  }
  function kDomes(g) {                         // glass domes on the blocks
    for (const x of [41, 151]) {
      disc(g, '#3a3550', x, 90, 10); disc(g, '#9fe8f0', x, 90, 9); disc(g, '#e0ffff', x - 3, 86, 3);
      R(g, '#3a3550', x - 11, 90, 23, 2);
    }
  }
  function kQuarter(g) {                       // small modules along the platform
    const cols = ['#5fd0c0', '#c060f0', '#7f9cf0', '#e6d040'];
    for (let i = 0; i < 8; i++) {
      const x = 58 + i * 10 + (i > 3 ? 8 : 0);
      R(g, '#2a2540', x, 110, 8, 7); R(g, cols[i % 4], x + 1, 111, 6, 5); R(g, '#ffffff', x + 1, 111, 6, 1);
    }
  }
  function kIring(g) {                         // inner iridium ring
    ring(g, '#2a2540', PX, PY, 29, 33); ring(g, '#d0c8f0', PX, PY, 30, 32); ring(g, '#ffffff', PX, PY, 31, 31);
  }
  function kEngines(g, solid, t) {             // ion engines on both sides, blue plumes
    for (const s of [-1, 1]) {
      const x = PX + s * 46;
      R(g, '#3a3550', x - 4, PY - 8, 8, 16); R(g, '#7f9cf0', x - 3, PY - 7, 6, 14);
      if (solid) {
        const L = 6 + Math.floor((Math.sin(t * 8 + s) + 1) * 3);
        R(g, '#5ef0ff', s > 0 ? x + 4 : x - 4 - L, PY - 3, L, 6); R(g, '#e0ffff', s > 0 ? x + 4 : x - 4 - L + 3, PY - 1, L - 3, 2);
      }
    }
  }
  function kBrain(g, solid, t) {               // quantum computer on top of the ring
    R(g, '#2a2540', PX - 7, 8, 14, 12); R(g, '#4a2fa0', PX - 6, 9, 12, 10);
    const p = solid ? Math.floor(t * 4) % 3 : 1;
    R(g, ['#5ef0ff', '#c060f0', '#ff6ad8'][p], PX - 3, 12, 6, 4);
    line(g, '#8a84b0', PX, 20, PX, 24, 1);
  }
  function kCore(g, solid, t) {                // fusion core at the bottom of the rings
    const p = solid ? Math.floor((Math.sin(t * 5) + 1) * 1.5) : 1;
    disc(g, '#2a2540', PX, 90, 7); disc(g, '#5ef0ff', PX, 90, 5 + (p > 1 ? 1 : 0)); disc(g, '#ffffff', PX, 90, 2);
  }
  function kOpen(g, solid, t) {                // the portal itself: a swirl inside the rings
    if (solid) disc(g, '#1a0f30', PX, PY, 29);
    for (let i = 0; i < 70; i++) {
      const a = i * 0.55 + (solid ? t * 1.6 : 0), r = (i * 0.41) % 28;
      R(g, i % 3 === 0 ? '#ff6ad8' : i % 3 === 1 ? '#5ef0ff' : '#c060f0', Math.round(PX + Math.cos(a) * r), Math.round(PY + Math.sin(a) * r), 2, 2);
    }
    disc(g, '#ffffff', PX, PY, 2);
  }
  const K_SPOTS = [[4, 20], [172, 20], [4, 56], [172, 56], [22, 4], [154, 4], [22, 70], [154, 70]];
  function kExtension(g, n) {
    const s = K_SPOTS[(n - 1) % K_SPOTS.length], x = s[0], y = s[1];
    line(g, '#5a5480', x + 8, y + 7, PX, PY, 1);
    R(g, '#2a2540', x, y, 16, 14); R(g, '#5fd0c0', x + 1, y + 1, 14, 12); R(g, '#2f8a80', x + 1, y + 8, 14, 5);
    R(g, '#e0ffff', x + 3, y + 3, 4, 3); R(g, '#e0ffff', x + 9, y + 3, 4, 3);
  }

  function terreBackground(s) {
    R(s, '#09090c', 0, 0, W, H);
    R(s, '#0d0d12', 0, 0, W, 50);
    const rnd = CO.rng(42);
    for (let i = 0; i < 90; i++) {
      const b = rnd(); R(s, b > 0.85 ? '#ffffff' : b > 0.5 ? '#9a9aa6' : '#45454f', Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
    }
    disc(s, '#1d3a66', 12, 128, 54); disc(s, '#2b5d8a', 12, 128, 50); disc(s, '#3f86b0', 14, 130, 44);
    disc(s, '#5aa0c8', 20, 134, 34);
    R(s, '#d8ecf5', 6, 92, 14, 2); R(s, '#d8ecf5', 26, 98, 10, 2); R(s, '#d8ecf5', 14, 104, 18, 2);
    R(s, '#3a8a5a', 34, 112, 10, 4); R(s, '#3a8a5a', 20, 118, 14, 3);
  }
  function keoraBackground(s) {                // violet sky, a crystal planet with a ring, a small moon
    R(s, '#0b0812', 0, 0, W, H);
    R(s, '#100c1a', 0, 0, W, 50);
    const rnd = CO.rng(77);
    for (let i = 0; i < 100; i++) {
      const b = rnd(); R(s, b > 0.85 ? '#ffffff' : b > 0.5 ? '#a89ec0' : '#4a4260', Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
    }
    disc(s, '#2a1f4a', 186, 132, 52); disc(s, '#3d2f6e', 186, 132, 48); disc(s, '#5a4a9a', 184, 134, 40); disc(s, '#7a6ac0', 180, 138, 28);
    R(s, '#c8f0ff', 150, 100, 10, 2); R(s, '#c8f0ff', 160, 108, 14, 2); R(s, '#5fd0c0', 146, 116, 12, 3);
    for (let a = 0; a < 360; a += 2) {
      const r = a * Math.PI / 180, x = Math.round(186 + Math.cos(r) * 70), y = Math.round(132 + Math.sin(r) * 12);
      if (y < 128) R(s, '#8a7ad8', x, y, 1, 1);
    }
    disc(s, '#4a4260', 18, 18, 7); disc(s, '#6a6088', 17, 17, 5);
  }

  // Per planet: FUNCS[i] is drawn for phase i (same order as the planet's phases); ORDER = painting order,
  // back to front; ext = module of the n-th extension; maxExt = how many extensions are drawn at most.
  // ---- Sylve: the Ark, a great sailing ship built on a slipway by the sea (192×128)
  const WD = '#6a4a2a', WM = '#8a5a30', WL = '#b88050', SAIL = '#f0ece0', SAILD = '#c8c0a8';
  function sQuay(g) { R(g, '#5a4a32', 0, 100, W, 28); for (let x = 4; x < W; x += 12) R(g, WD, x, 96, 3, 12); R(g, WL, 0, 98, W, 3); }
  function sDock(g) { R(g, '#8a8a7a', 24, 90, 144, 8); R(g, '#b0b0a0', 24, 90, 144, 2); for (let x = 30; x < 166; x += 16) R(g, '#6a6a5a', x, 92, 8, 6); }
  function sKeel(g) { R(g, WD, 36, 84, 120, 5); R(g, WL, 36, 84, 120, 1); R(g, WD, 150, 70, 5, 16); R(g, WD, 38, 74, 4, 12); }
  function sHull(g) {
    for (let x = 40; x < 152; x++) { const t = (x - 40) / 112, top = 62 + Math.round(6 * Math.sin(t * Math.PI)), bot = 84; R(g, x % 6 < 3 ? WM : WL, x, top, 1, bot - top); }
    R(g, WD, 40, 62, 112, 2); R(g, WD, 40, 74, 112, 1);
  }
  function sHold(g) { for (let k = 0; k < 6; k++) R(g, '#3a2a1a', 52 + k * 16, 70, 5, 4); }
  function sMasts(g) { [70, 100, 130].forEach(function (x, i) { R(g, WD, x, 14 + i * 4, 3, 50 - i * 4); R(g, WM, x - 10, 22 + i * 4, 23, 2); }); }
  function sSails(g, solid, t) {
    const w = solid ? Math.round(Math.sin((t || 0) * 1.5) * 1) : 0;
    [70, 100, 130].forEach(function (x, i) { R(g, SAIL, x - 9 + w, 24 + i * 4, 21, 22 - i * 3); R(g, SAILD, x - 9 + w, 38 + i, 21, 4); R(g, '#d84a4a', x - 9 + w, 30 + i * 4, 21, 2); });
  }
  function sCabins(g) { R(g, WM, 128, 52, 26, 12); R(g, WL, 128, 52, 26, 2); for (let k = 0; k < 4; k++) R(g, '#ffe2a6', 131 + k * 6, 56, 3, 3); }
  function sCharts(g) { R(g, WM, 44, 54, 20, 10); R(g, '#c8a040', 46, 50, 16, 4); R(g, '#a0e8ff', 52, 56, 4, 4); }
  function sPantry(g) { for (let k = 0; k < 5; k++) { R(g, '#a87a4a', 80 + k * 8, 56, 6, 6); R(g, '#f0d090', 80 + k * 8, 56, 6, 1); } }
  function sCrew(g) { for (let k = 0; k < 8; k++) { R(g, '#4a7ad8', 66 + k * 9, 58, 2, 3); R(g, '#e8c098', 66 + k * 9, 56, 2, 2); } }
  function sLaunch(g, solid, t) { R(g, '#e55454', 131, 6, 10, 6); R(g, WD, 130, 6, 1, 14); if (solid) { R(g, '#ffd37f', 150, 66 + Math.round(Math.sin((t || 0) * 3)), 3, 3); } }
  const S_SPOTS = [[4, 60], [168, 60], [4, 30], [168, 30]];
  function sExtension(g, n) {                  // little boats joining the Ark
    const s = S_SPOTS[(n - 1) % S_SPOTS.length], x = s[0], y = s[1];
    R(g, WM, x, y + 8, 20, 4); R(g, WD, x + 9, y, 1, 8); R(g, SAIL, x + 10, y + 1, 7, 6);
  }
  function sylveBackground(s) {                // evening sky over the sea, a far coast, two moons
    for (let y = 0; y < 90; y++) R(s, y < 30 ? '#2a3a6a' : y < 60 ? '#4a5a8a' : '#c88a6a', 0, y, W, 1);
    R(s, '#2c5fa8', 0, 90, W, 38); for (let k = 0; k < 30; k++) R(s, '#5f9fe8', (k * 37) % W, 94 + (k * 11) % 30, 6, 1);
    R(s, '#2a4a2a', 0, 80, 60, 12); R(s, '#3a5a32', 10, 76, 30, 6);
    disc(s, '#f0e8d0', 160, 18, 7); disc(s, '#c8c0e0', 176, 30, 3);
  }
  // ---- Borée: a drilling camp on the ice shelf, seen in cross-section down to the hidden ocean (192×128)
  const IW = '#e8f4fc', IL = '#b8d4e8', IM = '#8aa8c4', ID = '#5a7a98', SHELF = 72, SEA = 112;
  function bCamp(g) {
    [[18, 0], [36, 2]].forEach(function (q) { disc(g, IM, q[0] + 8, SHELF - 2, 9); disc(g, IW, q[0] + 8, SHELF - 2, 8); R(g, '#c8d8e8', q[0], SHELF - 2, 17, 3); R(g, '#3a4a5c', q[0] + 6 + q[1], SHELF - 6, 4, 5); });
    R(g, '#5a6e84', 12, SHELF - 22, 1, 20); R(g, '#e55454', 13, SHELF - 22, 7, 4);
  }
  function bPlant(g) {
    R(g, '#3a4a5c', 56, SHELF - 18, 30, 18); R(g, '#5a6e84', 57, SHELF - 17, 28, 3); R(g, '#ff9d5c', 60, SHELF - 10, 6, 4);
    R(g, '#4a4a50', 76, SHELF - 30, 4, 12); R(g, '#4a4a50', 68, SHELF - 26, 4, 8); disc(g, IW, 78, SHELF - 34, 3); disc(g, IW, 81, SHELF - 38, 2);
  }
  function bFoundry(g) {
    line(g, '#c0c8d8', 92, SHELF, 100, 18, 2); line(g, '#c0c8d8', 108, SHELF, 100, 18, 2);
    for (let y = 26; y < SHELF; y += 9) { const w = (y - 18) * 8 / 54; line(g, '#8a96aa', 100 - w, y, 100 + w, y, 1); }
    R(g, '#8a96aa', 96, 16, 9, 3); R(g, '#7fe8ff', 99, 13, 3, 3);
  }
  function bCarbide(g) {
    R(g, '#22303e', 99, SHELF, 3, 26); R(g, '#3a3e4a', 97, SHELF + 26, 7, 4); R(g, '#ffd37f', 98, SHELF + 30, 5, 2);
  }
  function bBeyond(g, solid, t) {
    R(g, ID, 176, 40, 16, SHELF - 40); R(g, IM, 176, 40, 16, 3);
    line(g, '#4a5060', 100, 20, 184, 40, 1);
    const k = solid ? ((t || 0) * 0.15) % 1 : 0.5, x = Math.round(100 + 84 * k), y = Math.round(20 + 20 * k);
    R(g, '#22303e', x, y, 1, 3); R(g, '#e55454', x - 3, y + 3, 7, 5);
  }
  function bCryo(g, solid, t) {
    const glow = solid ? (Math.floor((t || 0) * 2) % 2 ? '#7fe8ff' : '#5ac8f0') : '#7fe8ff';
    [124, 140].forEach(function (x) { R(g, '#3a5a8a', x, SHELF - 24, 12, 24); R(g, IW, x, SHELF - 24, 12, 3); R(g, glow, x + 3, SHELF - 16, 6, 10); });
    R(g, '#5a6e84', 108, SHELF - 6, 16, 2);
  }
  function bProbe(g, solid, t) {
    R(g, '#22303e', 99, SHELF + 30, 3, SEA - SHELF - 30);
    const y = SEA + 4 + (solid ? Math.round(Math.sin((t || 0) * 2) * 2) : 0);
    R(g, '#c8d4e4', 96, y, 9, 6); R(g, '#ff8a4a', 98, y + 6, 5, 2);
    if (solid) { g.globalAlpha = 0.35; disc(g, '#7fe8ff', 100, y + 3, 8); g.globalAlpha = 1; }
  }
  const B_SPOTS = [[40, 118], [150, 120], [70, 122], [126, 116]];
  function bExtension(g, n) {                  // more probes lighting up the ocean
    const s = B_SPOTS[(n - 1) % B_SPOTS.length];
    R(g, '#c8d4e4', s[0], s[1], 5, 3); R(g, '#7fe8ff', s[0] + 1, s[1] + 3, 3, 1);
  }
  function boreeBackground(s) {                // a polar night with an aurora over the ice shelf, the ocean far below
    for (let y = 0; y < SHELF; y++) R(s, y < 24 ? '#0e1630' : y < 50 ? '#16224a' : '#24345e', 0, y, W, 1);
    for (let k = 0; k < 40; k++) R(s, '#ffffff', (k * 53) % W, (k * 29) % 50, 1, 1);
    for (let x = 0; x < W; x++) { const y = 18 + Math.round(Math.sin(x * 0.05) * 6); s.globalAlpha = 0.35; R(s, '#5affb0', x, y, 1, 7); s.globalAlpha = 0.18; R(s, '#7fe8ff', x, y + 7, 1, 6); }
    s.globalAlpha = 1;
    R(s, IL, 0, SHELF, W, SEA - SHELF); R(s, IW, 0, SHELF, W, 2);
    for (let y = SHELF + 6; y < SEA; y += 7) R(s, '#a8c8e0', 0, y, W, 1);
    R(s, '#123a6a', 0, SEA, W, H - SEA); for (let k = 0; k < 20; k++) R(s, '#2a5a9a', (k * 41) % W, SEA + 3 + (k * 7) % 12, 5, 1);
  }
  const SETS = [
    { funcs: [partFrame, partHabitat, partPower, partHull, partDock, partSolar, partLab, partRing,
      partAntenna, partRadiator, partEngines, partCargo, partReactor, partShield, partGarden, partLaunch],
      order: [15, 13, 7, 5, 10, 0, 1, 2, 3, 4, 6, 8, 9, 11, 12, 14], ext: partExtension, spots: SPOTS.length, bg: terreBackground, bob: true },
    { funcs: [kAnchor, kDorms, kGrid, kFrame, kMirrors, kDomes, kQuarter, kIring, kEngines, kBrain, kCore, kOpen],
      order: [4, 11, 3, 7, 2, 0, 1, 5, 6, 8, 9, 10], ext: kExtension, spots: K_SPOTS.length, bg: keoraBackground, bob: false },
    { funcs: [sQuay, sDock, sKeel, sHull, sHold, sMasts, sSails, sCabins, sCharts, sPantry, sCrew, sLaunch],
      order: [0, 1, 2, 3, 4, 7, 8, 9, 10, 5, 6, 11], ext: sExtension, spots: S_SPOTS.length, bg: sylveBackground, bob: true },
    { funcs: [bCamp, bPlant, bFoundry, bCarbide, bBeyond, bCryo, bProbe],
      order: [3, 6, 0, 1, 2, 5, 4], ext: bExtension, spots: B_SPOTS.length, bg: boreeBackground, bob: false }
  ];
  let tmp = null;
  const backs = [];

  function background(g, k) {
    if (!backs[k]) {
      const c = backs[k] = document.createElement('canvas'); c.width = W; c.height = H;
      SETS[k].bg(c.getContext('2d'));
    }
    g.drawImage(backs[k], 0, 0);
  }

  /**
   * Draw the goal of planet `k` (default: the current one): the station of the Terre, the portal of Kéora.
   * `phase` = current phase index, `prog` = 0..1 completion of that phase.
   */
  CO.drawStation = function (cv, phase, prog, time, k) {
    if (k == null) k = CO.planetIndex();
    const S = SETS[k] || SETS[0], P = CO.planet(k);
    if (cv.width !== W) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    background(g, SETS[k] ? k : 0);
    const last = P.phases.length - 1, launched = phase > last;
    const bob = launched && S.bob ? Math.round(Math.sin(time * 0.9) * 2) : 0;
    if (!tmp) { tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; }
    const t = tmp.getContext('2d');

    function part(i, n) {                                   // i: part index (or -1 for extension n)
      const state = n ? (phase > last + n ? 2 : phase === last + n ? 1 : 0) : (i < phase ? 2 : i === phase ? 1 : 0);
      if (state === 0 && n) return;
      function paint(ctx, solid) { if (n) S.ext(ctx, n); else S.funcs[i](ctx, solid, time); }
      if (state === 2) { g.save(); g.translate(0, bob); paint(g, true); g.restore(); return; }
      // blueprint silhouette
      t.clearRect(0, 0, W, H); paint(t, false);
      t.globalCompositeOperation = 'source-atop'; t.fillStyle = '#ffd37f'; t.fillRect(0, 0, W, H);
      t.globalCompositeOperation = 'source-over';
      g.save(); g.globalAlpha = state === 1 ? 0.3 + 0.3 * prog : 0.18; g.drawImage(tmp, 0, 0);
      if (state === 1 && prog > 0) {                         // the part solidifies as items arrive
        g.globalAlpha = Math.min(0.9, prog); g.translate(0, bob); paint(g, false);
      }
      g.restore();
    }
    for (let j = 0; j < S.order.length; j++) part(S.order[j], 0);
    const exts = Math.min(Math.max(0, phase - last), P.maxExt);
    for (let n = 1; n <= exts; n++) part(-1, n);
  };
})(window.CO = window.CO || {});
