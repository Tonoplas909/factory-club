/*
 * voxel.js — "3D pixel" art for the isometric view.
 *
 * Every model is a handful of boxes on a grid of 8 voxels per tile. A model is rasterised once (per
 * direction and animation frame) into a small canvas where each voxel is a 4×4-pixel cube: light top,
 * medium left side, dark right side, a faint per-voxel jitter for texture and a dark outline around the
 * whole silhouette. The renderer then scales those canvases crisply (32 px per tile at zoom 1).
 *
 * Voxel point (x, y, z) lands on canvas pixel (2(x − y) + ox, (x + y) − 2z + oy): x goes down-right,
 * y down-left, z up. Models are written facing East (output on the x = n − 1 side) and rotated.
 *
 *   CO.voxel.building(type, dir, frame)   {c, ox, oy, buf, w, h, top}   (top = height in tiles)
 *   CO.voxel.belt(tier, dir, shape, frame)
 *   CO.voxel.item(id)                     small cube of an item colour
 *   CO.voxel.worker(dir, flame)           tiny astronaut
 *   CO.voxel.chunk(cx, cy, n)             ground + ore of an n×n-tile chunk
 */
(function (CO) {
  'use strict';
  const VT = 8, ITEMS = CO.ITEMS, BUILDINGS = CO.BUILDINGS;
  const V = CO.voxel = { VT: VT };

  // --------------------------------------------------------------- palette
  const OUT = '#1f1f25';
  const M0 = '#45464f', M1 = '#5f616c', M2 = '#868895', M3 = '#b4b6c0', WHITE = '#dcdde4';
  const DARK = '#2b2c33';
  const ACC = '#ffd37f', ACC_D = '#d9a24a';
  const HOT = ['#ff7a3a', '#ff9d5c', '#ffbd7a', '#ff9d5c'];
  const GLASS = '#8fdcec';

  const rgbCache = new Map();
  function rgb(hex) {
    let v = rgbCache.get(hex);
    if (!v) { const n = parseInt(hex.slice(1), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; rgbCache.set(hex, v); }
    return v;
  }
  function px(c, f) {                                   // packed ABGR (little-endian ImageData)
    const r = Math.min(255, Math.max(0, Math.round(c[0] * f))), g = Math.min(255, Math.max(0, Math.round(c[1] * f))),
      b = Math.min(255, Math.max(0, Math.round(c[2] * f)));
    return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
  }
  const OUTPX = px(rgb(OUT), 1);
  function jit(x, y, z) {                               // small deterministic brightness jitter per voxel
    let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return 0.95 + ((h >>> 0) % 1000) / 1000 * 0.1;
  }

  // ------------------------------------------------------------- model
  /** A voxel model on an nx × ny footprint (voxels). */
  function Model(nx, ny) { this.nx = nx; this.ny = ny || nx; this.m = new Map(); }
  function key(x, y, z) { return ((z + 8) * 1024 + (y + 8)) * 1024 + (x + 8); }
  Model.prototype.set = function (x, y, z, c) {
    if (x < 0 || y < 0 || z < 0 || x >= this.nx || y >= this.ny) return;
    if (c) this.m.set(key(x, y, z), c); else this.m.delete(key(x, y, z));
  };
  Model.prototype.box = function (x, y, z, w, d, h, c) {
    for (let k = z; k < z + h; k++) for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) this.set(i, j, k, c);
    return this;
  };
  /** Vertical cylinder centred on (cx, cy) (voxel coordinates, may be fractional). */
  Model.prototype.cyl = function (cx, cy, z, r, h, c) {
    for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
      const dx = i + 0.5 - cx, dy = j + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) for (let k = z; k < z + h; k++) this.set(i, j, k, c);
    }
    return this;
  };
  /** Rotate the model by `dir` quarter turns (0 = facing East). Only for square footprints. */
  function rotated(m, dir) {
    if (!dir) return m;
    const n = m.nx, r = new Model(n, n);
    m.m.forEach(function (c, k) {
      const x = k % 1024 - 8, y = Math.floor(k / 1024) % 1024 - 8, z = Math.floor(k / 1048576) - 8;
      let nx = x, ny = y;
      if (dir === 1) { nx = n - 1 - y; ny = x; }
      else if (dir === 2) { nx = n - 1 - x; ny = n - 1 - y; }
      else if (dir === 3) { nx = y; ny = n - 1 - x; }
      r.set(nx, ny, z, c);
    });
    return r;
  }

  // ---------------------------------------------------------- rasterise
  /**
   * Paint the voxels of `m` into a new canvas. Faces hidden by a neighbour are skipped; voxels are
   * painted back to front (x + y + z), which is exact for this projection.
   */
  function raster(m, opts) {
    opts = opts || {};
    const list = [];
    let zmax = 1, zmin = 0;
    m.m.forEach(function (c, k) {
      const x = k % 1024 - 8, y = Math.floor(k / 1024) % 1024 - 8, z = Math.floor(k / 1048576) - 8;
      const top = !m.m.has(key(x, y, z + 1)), right = !m.m.has(key(x + 1, y, z)), left = !m.m.has(key(x, y + 1, z));
      if (!top && !right && !left) return;
      list.push([x + y + z, x, y, z, c]);
      if (z + 1 > zmax) zmax = z + 1;
      if (z < zmin) zmin = z;
    });
    list.sort(function (a, b) { return a[0] - b[0] || a[3] - b[3]; });
    const nx = m.nx, ny = m.ny;
    const ox = 2 * ny + 1, oy = 2 * zmax + 1;
    const w = 2 * nx + 2 * ny + 2, h = nx + ny - 2 * zmin + oy + 2;
    const buf = new Uint32Array(w * h);
    for (let i = 0; i < list.length; i++) paintVoxel(buf, w, list[i][1], list[i][2], list[i][3], list[i][4], ox, oy, opts.light);
    if (opts.outline !== false) outline(buf, w, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), id = g.createImageData(w, h);
    new Uint32Array(id.data.buffer).set(buf);
    g.putImageData(id, 0, 0);
    return { c: c, ox: ox, oy: oy, buf: buf, w: w, h: h, top: zmax / VT };
  }
  /** One 4×4 cube: rows ".TT." "TTTT" "LLRR" ".LR." (T top, L the +y side, R the +x side). */
  function paintVoxel(buf, w, x, y, z, col, ox, oy, light) {
    const c = rgb(col), j = jit(x, y, z) * (light || 1);
    const ao = z === 0 ? 0.88 : 1;                      // a touch darker where it meets the ground
    const T = px(c, 1.04 * j), L = px(c, 0.8 * j * ao), R = px(c, 0.62 * j * ao);
    const X = 2 * (x - y) - 2 + ox, Y = (x + y) - 2 * z - 2 + oy;
    let o = Y * w + X;
    buf[o + 1] = T; buf[o + 2] = T;
    o += w; buf[o] = T; buf[o + 1] = T; buf[o + 2] = T; buf[o + 3] = T;
    o += w; buf[o] = L; buf[o + 1] = L; buf[o + 2] = R; buf[o + 3] = R;
    o += w; buf[o + 1] = L; buf[o + 2] = R;
  }
  function outline(buf, w, h) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = y * w + x;
      if (buf[o]) continue;
      if ((x > 0 && buf[o - 1] && buf[o - 1] !== OUTPX) || (x < w - 1 && buf[o + 1] && buf[o + 1] !== OUTPX) ||
        (y > 0 && buf[o - w] && buf[o - w] !== OUTPX) || (y < h - 1 && buf[o + w] && buf[o + w] !== OUTPX)) add.push(o);
    }
    for (let i = 0; i < add.length; i++) buf[add[i]] = OUTPX;
  }

  // -------------------------------------------------------- building kit
  /** Plinth common to every machine: dark base with a lighter rim. */
  function plinth(m, n, h) {
    m.box(0, 0, 0, n, n, 1, M0);
    m.box(1, 1, 1, n - 2, n - 2, (h || 2) - 1, M1);
    return m;
  }
  function hazard(m, x, y, z, w, d) {                     // yellow/dark stripes on a top surface
    for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) m.set(i, j, z, ((i + j) >> 1) % 2 ? ACC : DARK);
  }
  /** Output marker: a yellow lip on the East face. */
  function lip(m, n, z) { m.box(n - 1, (n >> 1) - 2, z, 1, 4, 1, ACC); }

  // Kéora's quantum network: violet metal, cyan light.
  const KB = '#3a3550', KB2 = '#4a4466', KL = '#8a84b0', KC = '#5ef0ff', KV = '#c060f0';
  const KP = '#ff6ad8', KM = '#5fe0a8', KY = '#e6d040', KA = '#c8903a', KD = '#1a1528';
  const shade = CO.shade;
  /** Round base of Kéora's machines (the Terre's stand on square plinths). */
  function kRound(m, n) { m.cyl(n / 2, n / 2, 0, n / 2 - 0.4, 1, KB).cyl(n / 2, n / 2, 1, n / 2 - 1.2, 1, KB2); return m; }
  function kDrill(f, n) {                              // a spinning crystal bit in a ring frame
    const m = kRound(new Model(n), n), c = n / 2, big = n > 16;
    m.cyl(c, c, 2, c - 3, 2, KD).cyl(c, c, 4, c - 3, 1, KL).cyl(c, c, 4, c - 4.5, 1, null);
    for (let k = 0; k < 4; k++) {
      const a = (f % 4) * Math.PI / 8 + k * Math.PI / 2;
      for (let r = 1; r < c - 3; r++) m.set(Math.round(c - 0.5 + Math.cos(a) * r), Math.round(c - 0.5 + Math.sin(a) * r), 3, KV);
    }
    const s = big ? 3 : 2, x0 = Math.floor(c - s / 2);
    m.box(x0, x0, 3, s, s, big ? 8 : 6, KC).box(x0, x0, big ? 11 : 9, s, s, 1, '#e0ffff');
    return m;
  }

  const MODELS = {
    // ---- Kéora's machines: round violet bases, crystals, cold lights
    k_drill: function (f) { return kDrill(f, 16); },
    k_drill_heavy: function (f) { return kDrill(f, 24); },
    k_extractor: function (f) {                        // a basin on the lake and three cartridges
      const m = kRound(new Model(16), 16);
      m.cyl(6, 7, 2, 4.5, 1, '#1f5a52').set(5 + f, 6, 2, '#5fc8b0');
      for (let i = 0; i < 3; i++) m.box(11, 3 + i * 4, 2, 3, 3, 4, KM).box(11, 3 + i * 4, 6, 3, 3, 1, '#e0fff8');
      return m;
    },
    k_well: function (f) {                             // a sealed shaft with an amber cap moving up and down
      const m = kRound(new Model(16), 16);
      m.box(5, 5, 2, 6, 6, 6, KB2).box(6, 6, 8 + f, 4, 4, 2, KA).box(7, 7, 10 + f, 2, 2, 1, '#ffe0a0');
      m.box(2, 7, 2, 3, 2, 3, KL).box(11, 7, 2, 3, 2, 3, KL);
      return m;
    },
    k_forge: function (f) {                            // coil rings around a white-hot core
      const m = kRound(new Model(16), 16);
      m.cyl(8, 8, 2, 3, 8, [KP, '#ff9ad8', '#ffd0f0'][f % 3]);
      for (let z = 2; z < 10; z += 2) m.cyl(8, 8, z, 5.5, 1, (z / 2 + f) % 3 ? KC : '#2f8a9a').cyl(8, 8, z, 4.4, 1, null);
      return m;
    },
    k_grower: function (f) {                           // six glass pods with crystals growing inside
      const m = kRound(new Model(16), 16);
      for (let k = 0; k < 6; k++) {
        const x = 3 + (k % 3) * 4, y = 4 + Math.floor(k / 3) * 6;
        m.box(x, y, 2, 2, 2, 5, '#3a6a78').box(x, y, 3, 2, 2, 2 + ((k + f) % 3), (k + f) % 4 ? KV : '#ffe0ff');
      }
      return m;
    },
    k_crusher: function (f) {                          // a hopper over two rollers, a slag heap beside
      const m = kRound(new Model(16), 16);
      m.box(3, 3, 2, 8, 8, 3, KB2).box(4, 4, 5, 6, 6, 1, KL).box(4, 5, 6, 6, 1, 1, f % 2 ? KL : KB).box(4, 8, 6, 6, 1, 1, f % 2 ? KB : KL);
      m.box(11, 9, 2, 3, 3, 2, '#6a5a6a').set(12, 10, 4, '#c45a3c');
      return m;
    },
    k_workshop: function (f) {                         // a table and two laser arms over the part
      const m = kRound(new Model(16), 16);
      m.box(3, 3, 2, 10, 10, 2, '#2a2540').box(6 + (f % 4), 7, 4, 3, 2, 1, '#7f9cf0');
      m.box(2, 2, 2, 2, 2, 7, KL).box(2, 2, 9, 4, 2, 1, KC).box(12, 12, 2, 2, 2, 7, KL).box(10, 12, 9, 4, 2, 1, KP);
      return m;
    },
    k_plasma_oven: function (f) {                      // a dome with plasma glowing through its top
      const m = kRound(new Model(24), 24);
      m.cyl(12, 12, 2, 9, 5, KB2).cyl(12, 12, 7, 8, 2, KL).cyl(12, 12, 9, 6, 1, KB2).cyl(12, 12, 10, 4, 1, f % 2 ? KP : KV);
      for (let k = 0; k < 4; k++) m.box(k % 2 ? 1 : 21, 10 + (k >> 1) * 3, 3, 2, 2, 2, KP);
      return m;
    },
    k_synth: function (f) {                            // a cluster of crystal towers, one lit at a time
      const m = kRound(new Model(24), 24);
      const hs = [6, 9, 5, 8, 11, 7, 5, 8, 6];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const k = i + j * 3, x = 4 + i * 6, y = 4 + j * 6;
        m.box(x, y, 2, 4, 4, hs[k], KB2).box(x + 1, y + 1, 2 + hs[k], 2, 2, 2, k % 4 === f % 4 ? KC : KV);
      }
      return m;
    },
    k_stellar: function (f) {                          // a standing ring around a captive star
      const m = kRound(new Model(32), 32);
      for (let a = 0; a < 360; a += 6) {
        const r = a * Math.PI / 180, x = Math.round(16 + Math.cos(r) * 11), z = Math.round(14 + Math.sin(r) * 11);
        m.box(x - 1, 15, z, 2, 2, 2, a % 36 ? KL : KC);
      }
      m.cyl(16, 16, 12, 3 + (f % 2) * 0.6, 4, KY).box(15, 15, 13, 2, 2, 2, '#ffffff');
      m.box(14, 14, 2, 4, 4, 2, KB2).box(4, 4, 2, 3, 3, 6, KV).box(25, 25, 2, 3, 3, 6, KV);
      return m;
    },
    k_chem: function (f) {                             // three vats (ammonia, methane, product)
      const m = kRound(new Model(24), 24);
      [[7, 8, KM, 7], [17, 8, KA, 9], [12, 17, KC, 6]].forEach(function (v, i) {
        m.cyl(v[0], v[1], 2, 4, v[3], v[2]).cyl(v[0], v[1], 2 + v[3], 3, 1, shade(v[2], 0.3));
        if ((f + i) % 3 === 0) m.set(v[0], v[1], 3 + v[3], '#ffffff');
      });
      return m;
    },
    k_gen: function (f) {                              // a sulfur burner between two radiators
      const m = kRound(new Model(16), 16);
      m.cyl(8, 8, 2, 4, 5, KB2).cyl(8, 8, 7, 2.5, 1 + (f % 2), [KY, '#fff7a8', '#ffb347'][f % 3]);
      for (let k = 0; k < 4; k++) m.box(1, 3 + k * 3, 2, 2, 1, 6, KL).box(13, 3 + k * 3, 2, 2, 1, 6, KL);
      return m;
    },
    k_turbine: function (f) {                          // a big turbine housing with turning blades on top
      const m = kRound(new Model(24), 24);
      m.cyl(11, 12, 2, 9, 8, KB2).cyl(11, 12, 10, 8, 1, KD);
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI * 2 / 3 + f * Math.PI / 6;
        for (let r = 2; r < 8; r++) m.set(Math.round(11 + Math.cos(a) * r), Math.round(12 + Math.sin(a) * r), 11, KL);
      }
      m.box(10, 11, 11, 2, 2, 1, KA).box(20, 9, 2, 3, 6, 10, '#5a3a10').box(20, 10, 12, 3, 4, 1, KA);
      return m;
    },
    k_collector: function () {                         // four tilted crystal facets around a lens
      const m = kRound(new Model(16), 16);
      [[2, 2], [9, 2], [2, 9], [9, 9]].forEach(function (p, i) {
        for (let k = 0; k < 5; k++) m.box(p[0], p[1] + k, 2 + (i < 2 ? k >> 1 : 2 - (k >> 1)), 5, 1, 1, i % 3 ? '#8a5ad8' : KV);
      });
      m.box(7, 7, 2, 2, 2, 6, KC);
      return m;
    },
    k_lab: function (f) {                              // a glass dome with a floating crystal
      const m = kRound(new Model(16), 16);
      m.cyl(8, 8, 2, 6, 3, '#5a9aa8').cyl(8, 8, 5, 5, 2, '#7fc0cc').cyl(8, 8, 7, 3.5, 1, '#9fe8f0').box(7, 7, 8, 2, 2, 1, '#e0ffff');
      m.box(7, 7, 10 + (f % 2), 2, 2, 3, KV);
      return m;
    },
    k_seller: function () {                            // an exchange kiosk and a gold coin
      const m = kRound(new Model(16), 16);
      m.box(3, 3, 2, 10, 7, 6, KB2).box(3, 3, 8, 10, 7, 1, KL).box(4, 9, 4, 8, 1, 3, KM);
      m.cyl(8, 13, 2, 2, 3, KY);
      return m;
    },
    k_port: function (f) {                             // the Spatioport: a round pad, a light ring and a beacon mast
      const m = new Model(32);
      m.cyl(16, 16, 0, 15.6, 2, KB).cyl(16, 16, 2, 14.5, 1, '#2a2540');
      for (let a = 0; a < 360; a += 30) { const r = a * Math.PI / 180; m.box(Math.round(16 + Math.cos(r) * 12), Math.round(16 + Math.sin(r) * 12), 3, 1, 1, 1, (a / 30 + f) % 2 ? KC : '#ffffff'); }
      m.box(14, 14, 3, 4, 4, 9, KL).box(13, 13, 12, 6, 6, 1, KV).box(15, 15, 13, 2, 2, 2, f % 2 ? KC : '#ffffff');
      return m;
    },
    k_prism: function () {                             // a crystal pointing East, on a small base
      const m = new Model(8);
      m.box(1, 1, 0, 6, 6, 1, KB2).box(2, 2, 1, 2, 4, 4, KV).box(4, 3, 1, 2, 2, 3, KV).box(6, 3, 1, 1, 2, 2, KC);
      return m;
    },
    k_split: function () {                             // a crystal with three points: East, North, South
      const m = new Model(8);
      m.box(1, 1, 0, 6, 6, 1, KB2).box(3, 3, 1, 2, 2, 5, KV).box(5, 3, 1, 2, 2, 2, KC).box(3, 0, 1, 2, 2, 2, KC).box(3, 6, 1, 2, 2, 2, KC);
      return m;
    },
    k_silo: function () {                              // tall capsule silo with light rings
      const m = kRound(new Model(16), 16);
      m.cyl(8, 8, 2, 6.5, 12, KB2).cyl(8, 8, 14, 5, 1, KL).cyl(8, 8, 15, 2, 1, KB);
      m.cyl(8, 8, 5, 6.55, 1, KC).cyl(8, 8, 10, 6.55, 1, KV);
      return m;
    },
    k_booster: function (f) {                          // magnetic coil around a glowing core
      const m = kRound(new Model(16), 16);
      for (let z = 2; z < 9; z += 2) m.cyl(8, 8, z, 6, 1, z === 4 + 2 * (f % 2) ? KC : KL);
      m.cyl(8, 8, 2, 3, 8, KB).cyl(8, 8, 10, 2, 2, f % 2 ? KC : '#2f8a9a');
      return m;
    },
    k_relay: function (f) {                            // crystal emitter on a tripod
      const m = kRound(new Model(16), 16);
      m.box(3, 3, 2, 2, 2, 6, KL).box(11, 3, 2, 2, 2, 6, KL).box(7, 12, 2, 2, 2, 6, KL);
      m.box(5, 5, 8, 6, 6, 2, KB2).box(6, 6, 10, 4, 4, 6, KV).box(7, 7, 16, 2, 2, 2, f % 2 ? KC : '#ffffff');
      return m;
    },
    k_accu: function (f) {                             // four battery cells with charge lights
      const m = kRound(new Model(16), 16);
      for (let k = 0; k < 4; k++) {
        const x = 2 + (k % 2) * 7, y = 2 + Math.floor(k / 2) * 7;
        m.box(x, y, 2, 5, 5, 7, KB2).box(x + 1, y + 1, 9, 3, 3, 1, KL);
        m.box(x, y, 3 + ((f + k) % 3) * 2, 5, 5, 1, '#5fe0a8');
      }
      return m;
    },
    drill: function (f, heavy) {
      const n = heavy ? 24 : 16, m = new Model(n), c = n / 2;
      plinth(m, n, 2);
      m.box(2, 2, 2, n - 4, n - 4, heavy ? 6 : 5, M2);
      for (const p of [[1, 1], [n - 4, 1], [1, n - 4], [n - 4, n - 4]]) m.box(p[0], p[1], 2, 3, 3, heavy ? 10 : 8, M1).box(p[0], p[1], heavy ? 12 : 10, 3, 3, 1, ACC);
      const zt = heavy ? 8 : 7;
      m.cyl(c, c, zt, heavy ? 6 : 4, 1, DARK);
      // rotating rotor: a cross that turns 45° every other frame
      const r = heavy ? 6 : 4, diag = f % 2;
      for (let k = -r; k < r; k++) {
        if (!diag) { m.set(c + k, c - 1, zt + 1, ACC); m.set(c + k, c, zt + 1, ACC); m.set(c - 1, c + k, zt + 1, ACC_D); m.set(c, c + k, zt + 1, ACC_D); }
        else { m.set(c + k, c + k, zt + 1, ACC); m.set(c + k, c - 1 - k, zt + 1, ACC_D); }
      }
      m.box(c - 1, c - 1, zt + 1, 2, 2, heavy ? 4 : 3, M3);
      lip(m, n, 2);
      return m;
    },
    smelter: function (f) {
      const n = 16, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 12, 12, 7, '#6b5a52').box(2, 2, 9, 12, 12, 1, M1);
      for (let j = 2; j < 14; j += 3) m.box(2, j, 5, 12, 1, 1, '#5a4a44');      // brick courses
      m.box(13, 5, 2, 2, 6, 5, DARK).box(14, 6, 3, 1, 4, 3, HOT[f % 4]);       // glowing mouth on the output side
      m.box(3, 3, 10, 3, 3, 6, M0).box(3, 3, 16, 3, 3, 1, DARK);                // chimney
      m.box(8, 8, 10, 4, 4, 1, HOT[(f + 1) % 4]);
      return m;
    },
    assembler: function (f) {
      const n = 16, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 12, 12, 5, M2).box(3, 3, 7, 10, 10, 1, M1);
      hazard(m, 2, 2, 6, 12, 1);
      const ax = 4 + (f % 4) * 2;                                               // crane head sliding back and forth
      m.box(3, 7, 8, 10, 2, 1, M3).box(ax, 6, 8, 3, 4, 3, ACC).box(ax + 1, 7, 6, 1, 2, 2, DARK);
      m.box(3, 3, 8, 2, 2, 4, M0).box(11, 3, 8, 2, 2, 4, M0);
      lip(m, n, 2);
      return m;
    },
    steelmill: function (f) {
      const n = 24, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 20, 20, 9, '#5d4f49').box(2, 2, 11, 20, 20, 1, M1);
      for (let j = 3; j < 22; j += 4) m.box(2, j, 6, 20, 1, 1, '#4c403b');
      m.box(21, 8, 2, 2, 8, 6, DARK).box(22, 9, 3, 1, 6, 4, HOT[f % 4]);
      m.box(4, 4, 12, 4, 4, 9, M0).box(4, 4, 21, 4, 4, 1, DARK);
      m.box(4, 15, 12, 4, 4, 7, M0).box(4, 15, 19, 4, 4, 1, DARK);
      m.box(12, 9, 12, 6, 6, 2, HOT[(f + 2) % 4]);
      return m;
    },
    fabricator: function (f) {
      const n = 24, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 20, 20, 6, M2).box(3, 3, 8, 18, 18, 2, M1);
      m.cyl(12, 12, 10, 7, 2, M3).cyl(12, 12, 12, 5, 2, M2).cyl(12, 12, 14, 3, 2, GLASS);
      for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2; m.set(Math.round(12 + Math.cos(t) * 6.5 - 0.5), Math.round(12 + Math.sin(t) * 6.5 - 0.5), 12, a % 4 === f % 4 ? ACC : ACC_D); }
      hazard(m, 2, 2, 7, 20, 1);
      lip(m, n, 2);
      return m;
    },
    spaceyard: function (f) {
      const n = 32, m = new Model(n);
      m.box(0, 0, 0, n, n, 1, M0).box(1, 1, 1, n - 2, n - 2, 2, M1);
      hazard(m, 1, 1, 2, n - 2, 1); hazard(m, 1, n - 2, 2, n - 2, 1);
      for (const p of [[2, 2], [n - 5, 2], [2, n - 5], [n - 5, n - 5]]) m.box(p[0], p[1], 3, 3, 3, 20, M2).box(p[0], p[1], 23, 3, 3, 1, f % 2 ? ACC : '#e55454');
      m.box(2, 2, 22, n - 4, 2, 1, M0).box(2, n - 4, 22, n - 4, 2, 1, M0);
      // the rocket being assembled
      m.cyl(16, 16, 3, 5, 3, M1).cyl(16, 16, 6, 4, 12, WHITE).cyl(16, 16, 18, 3, 3, WHITE).cyl(16, 16, 21, 2, 2, ACC);
      m.cyl(16, 16, 11, 4.2, 1, ACC_D);
      for (const p of [[10, 15], [21, 15], [15, 10], [15, 21]]) m.box(p[0], p[1], 3, 2, 2, 5, '#e55454');
      lip(m, n, 3);
      return m;
    },
    pole: function () {                                // wooden post, crossbar and two glass insulators (wires hook at z 12)
      const m = new Model(8);
      m.box(2, 2, 0, 4, 4, 1, M0).box(3, 3, 1, 2, 2, 11, '#7a5a3a').box(3, 3, 12, 2, 2, 1, '#5e4630');
      m.box(0, 3, 10, 8, 2, 1, '#5e4630');
      m.box(0, 3, 11, 1, 2, 1, GLASS).box(7, 3, 11, 1, 2, 1, GLASS).box(3, 3, 13, 2, 2, 1, ACC);
      return m;
    },
    pylon: function () {                               // steel lattice tower, taller than a pole
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0);
      for (const p of [[1, 1], [6, 1], [1, 6], [6, 6]]) m.box(p[0], p[1], 1, 1, 1, 10, M2);
      for (let z = 2; z < 18; z += 3) { m.box(1, 1, z, 6, 1, 1, M1).box(1, 6, z, 6, 1, 1, M1).box(1, 1, z, 1, 6, 1, M1).box(6, 1, z, 1, 6, 1, M1); }
      m.box(2, 2, 11, 4, 4, 7, M2).box(3, 3, 18, 2, 2, 2, M3);
      m.box(0, 3, 16, 8, 2, 1, M1).box(0, 3, 17, 1, 2, 1, GLASS).box(7, 3, 17, 1, 2, 1, GLASS).box(3, 3, 20, 2, 2, 1, ACC);
      return m;
    },
    generator: function (f) {                          // coal boiler with a glowing firebox and a tall chimney
      const n = 16, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 9, 12, 7, '#6b5a52').box(2, 2, 9, 9, 12, 1, M1);
      m.box(10, 4, 2, 3, 8, 5, DARK).box(12, 5, 3, 1, 6, 3, HOT[f % 4]);
      m.box(11, 11, 2, 3, 3, 4, '#2a2a30').box(11, 11, 6, 3, 3, 1, '#464656');      // coal hopper
      m.box(3, 3, 10, 3, 3, 9, M0).box(3, 3, 19, 3, 3, 1, DARK);                     // chimney
      m.box(7, 7, 10, 3, 3, 1, HOT[(f + 2) % 4]);
      hazard(m, 2, 14, 2, 9, 1);
      return m;
    },
    solar_plant: function () {                         // four flat panels on short legs
      const n = 16, m = plinth(new Model(n), n, 1);
      for (const p of [[1, 1], [8, 1], [1, 8], [8, 8]]) {
        m.box(p[0] + 3, p[1] + 3, 1, 1, 1, 2, M1);
        m.box(p[0], p[1], 3, 7, 7, 1, '#2f6fe0');
        m.box(p[0] + 3, p[1], 3, 1, 7, 1, '#9fd0ff').box(p[0], p[1] + 3, 3, 7, 1, 1, '#9fd0ff');
      }
      return m;
    },
    launch_pad: function (f) {                         // concrete pad, flame trench, service tower with a beacon
      const n = 32, m = new Model(n);
      m.box(0, 0, 0, n, n, 1, M0).box(1, 1, 1, n - 2, n - 2, 1, M1);
      hazard(m, 2, 2, 2, n - 4, 2); hazard(m, 2, n - 4, 2, n - 4, 2);
      m.cyl(16, 16, 2, 7, 1, DARK).cyl(16, 16, 2, 4, 1, '#1a1a1e');
      m.box(25, 10, 2, 4, 4, 26, M1);
      for (let z = 4; z < 28; z += 4) m.box(25, 10, z, 4, 4, 1, M3);
      m.box(21, 11, 20, 4, 2, 1, M2).box(21, 11, 12, 4, 2, 1, M2);
      m.box(26, 11, 28, 2, 2, 1, f % 2 ? '#e55454' : '#7a2a2a');
      return m;
    },
    drone_hub: function (f) {                          // landing pad, cross marking, mast with a beacon
      const n = 16, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 12, 12, 1, DARK);
      m.box(4, 7, 3, 8, 2, 1, ACC).box(7, 4, 3, 2, 8, 1, ACC);
      m.box(13, 13, 2, 2, 2, 9, M1).box(13, 13, 11, 2, 2, 1, f % 2 ? '#84f491' : '#2f6a3a');
      for (const p of [[2, 2], [13, 2], [2, 13]]) m.box(p[0], p[1], 3, 1, 1, 1, f % 2 ? ACC : ACC_D);
      return m;
    },
    drone_provider: function () {                      // blue crate
      const m = new Model(8);
      m.box(1, 1, 0, 6, 6, 5, '#3f6fb8').box(1, 1, 5, 6, 6, 1, '#5f8fd8').box(3, 3, 6, 2, 2, 1, '#bfe6ff');
      return m;
    },
    drone_requester: function () {                     // orange crate with an output lip
      const m = new Model(8);
      m.box(1, 1, 0, 6, 6, 5, '#c8783a').box(1, 1, 5, 6, 6, 1, '#e8985a').box(3, 3, 6, 2, 2, 1, '#ffe0c0');
      m.box(7, 3, 1, 1, 2, 2, ACC);
      return m;
    },
    pump: function (f) {                               // pump on a lake: housing, motor, a piston going up and down
      const n = 16, m = new Model(n);
      m.box(0, 0, 0, n, n, 1, M0).box(2, 2, 1, 12, 12, 1, '#2c5fa8');
      m.cyl(8, 8, 1, 4.5, 6, M2).cyl(8, 8, 7, 3, 1, M3).box(7, 7, 8, 2, 2, 2 + (f % 2) * 2, ACC);
      for (const p of [[0, 7], [14, 7], [7, 0], [7, 14]]) m.box(p[0], p[1], 1, 2, 2, 2, M3);
      return m;
    },
    oil_well: function (f) {                           // pumpjack: A-frame and a nodding beam
      const n = 16, m = plinth(new Model(n), n, 2);
      m.cyl(4, 11, 2, 2.5, 3, '#1d1824');
      m.box(9, 6, 2, 2, 4, 9, M1);
      const up = f % 2;
      m.box(2, 7, 10 + up, 7, 2, 1, M2).box(9, 7, 11, 1, 2, 1, M2).box(10, 7, 11 - up, 5, 2, 1, M2);
      m.box(2, 7, 7 + up, 2, 2, 3, ACC).box(13, 7, 8 - up, 2, 2, 3, M0);
      hazard(m, 1, 14, 2, 14, 1);
      return m;
    },
    fluid_tank: function () {                          // big round tank with a ladder
      const n = 16, m = plinth(new Model(n), n, 1);
      m.cyl(8, 8, 1, 7, 9, '#9aa6c0').cyl(8, 8, 10, 6, 1, '#7f8aa4').cyl(8, 8, 5, 7.05, 1, ACC_D);
      m.box(14, 7, 1, 1, 2, 10, M0);
      return m;
    },
    steam_plant: function (f) {                        // brick boiler and a cooling tower
      const n = 24, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 9, 20, 8, '#6b5a52').box(2, 2, 10, 9, 20, 1, M1);
      m.box(10, 8, 2, 2, 8, 5, DARK).box(11, 9, 3, 1, 6, 3, HOT[f % 4]);
      m.cyl(17, 12, 2, 6, 5, '#c8ccd8').cyl(17, 12, 7, 5, 5, '#d4d8e2').cyl(17, 12, 12, 5.5, 4, '#e2e6ee').cyl(17, 12, 15, 4, 1, '#3a3b42');
      m.box(4, 4, 11, 2, 2, 6, M0);
      return m;
    },
    refinery: function (f) {                           // distillation columns, a round tank and a flare
      const n = 24, m = plinth(new Model(n), n, 2);
      m.cyl(7, 7, 2, 3.5, 16, M3).cyl(7, 7, 18, 2, 1, M2);
      for (let z = 5; z < 18; z += 4) m.cyl(7, 7, z, 3.6, 1, ACC_D);
      m.cyl(15, 6, 2, 2.5, 12, M3).cyl(15, 6, 14, 1.5, 1, M2);
      m.cyl(15, 16, 2, 5, 6, '#d8d2ea').cyl(15, 16, 8, 4, 1, '#b8b0cc');
      m.box(3, 13, 2, 6, 2, 2, M2).box(3, 17, 2, 6, 2, 2, M2);
      m.box(4, 20, 2, 1, 1, 9, M0).box(4, 20, 11, 1, 1, 1, HOT[f % 4]);
      return m;
    },
    lab: function (f) {
      const n = 16, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 12, 12, 6, WHITE).box(2, 2, 8, 12, 12, 1, M2);
      m.cyl(8, 8, 9, 4.5, 2, GLASS).cyl(8, 8, 11, 3, 2, GLASS).cyl(8, 8, 13, 1.5, 1, '#c8f4ff');
      const lights = ['#84f491', ACC, GLASS, '#84f491'];
      m.box(3, 13, 4, 2, 1, 2, lights[f % 4]).box(11, 13, 4, 2, 1, 2, lights[(f + 2) % 4]);
      m.box(13, 3, 4, 1, 2, 2, lights[(f + 1) % 4]).box(13, 11, 4, 1, 2, 2, lights[(f + 3) % 4]);
      return m;
    },
    seller: function () {
      const n = 16, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 12, 12, 3, M2).box(3, 3, 5, 10, 10, 1, DARK);
      m.cyl(8, 8, 6, 4, 2, ACC).cyl(8, 8, 8, 3, 1, '#ffe2a6');
      m.box(7, 6, 8, 2, 4, 1, ACC_D);
      return m;
    },
    port: function (f) {
      const n = 32, m = new Model(n);
      m.box(0, 0, 0, n, n, 2, M0).box(2, 2, 2, n - 4, n - 4, 1, M1);
      hazard(m, 2, 2, 3, n - 4, 2); hazard(m, 2, n - 4, 3, n - 4, 2); hazard(m, 2, 2, 3, 2, n - 4); hazard(m, n - 4, 2, 3, 2, n - 4);
      m.cyl(16, 16, 3, 10, 1, DARK).cyl(16, 16, 3, 8.5, 1, M1);
      // a big yellow "H" (seen from the camera the letter reads diagonally, like a helipad)
      m.box(11, 10, 3, 3, 12, 1, ACC).box(18, 10, 3, 3, 12, 1, ACC).box(14, 15, 3, 4, 2, 1, ACC);
      for (const p of [[1, 1], [n - 3, 1], [1, n - 3], [n - 3, n - 3]]) m.box(p[0], p[1], 2, 2, 2, 3, f % 2 ? ACC : '#e55454');
      return m;
    },
    splitter: function () {
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0).box(1, 1, 1, 6, 6, 3, M1).box(2, 2, 4, 4, 4, 1, M2);
      m.box(5, 3, 4, 2, 2, 1, ACC).box(3, 1, 4, 2, 1, 1, ACC_D).box(3, 6, 4, 2, 1, 1, ACC_D);
      return m;
    },
    merger: function () {
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0).box(1, 1, 1, 6, 6, 3, M1).box(2, 2, 4, 4, 4, 1, M2);
      m.box(5, 3, 4, 2, 2, 1, ACC).box(1, 3, 4, 1, 2, 1, ACC_D);
      return m;
    },
    underground_in: function () {                         // a ramp diving down towards its output side
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0);
      for (let i = 0; i < 8; i++) m.box(i, 1, 1, 1, 6, Math.max(1, 5 - (i >> 1)), M1);
      m.box(6, 2, 1, 2, 4, 2, DARK).box(0, 1, 1, 1, 6, 1, ACC_D);
      return m;
    },
    underground_out: function () {                        // the same ramp, rising
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0);
      for (let i = 0; i < 8; i++) m.box(i, 1, 1, 1, 6, Math.max(1, 2 + (i >> 1)), M1);
      m.box(0, 2, 1, 2, 4, 2, DARK).box(7, 1, 1, 1, 6, 1, ACC);
      return m;
    },
    overflow: function () {                               // front first: big yellow nose, grey side vents
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0).box(1, 1, 1, 6, 6, 3, M1).box(2, 2, 4, 4, 4, 1, M2);
      m.box(5, 2, 4, 2, 4, 1, ACC).box(3, 1, 4, 2, 1, 1, M3).box(3, 6, 4, 2, 1, 1, M3);
      return m;
    },
    underflow: function () {                              // the sides first: yellow side vents, grey nose
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0).box(1, 1, 1, 6, 6, 3, M1).box(2, 2, 4, 4, 4, 1, M2);
      m.box(5, 3, 4, 2, 2, 1, M3).box(2, 1, 4, 4, 1, 1, ACC).box(2, 6, 4, 4, 1, 1, ACC);
      return m;
    },
    junction: function () {                               // a low cross of two tracks
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0);
      m.box(0, 2, 1, 8, 4, 1, DARK).box(2, 0, 1, 4, 8, 1, DARK);
      m.box(0, 1, 1, 2, 1, 2, M2).box(6, 1, 1, 2, 1, 2, M2).box(0, 6, 1, 2, 1, 2, M2).box(6, 6, 1, 2, 1, 2, M2);
      m.box(3, 3, 1, 2, 2, 1, ACC);
      return m;
    },
    sorter_inv: function () {
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0).box(1, 1, 1, 6, 6, 3, '#5a5c68').box(2, 2, 4, 4, 4, 1, M3);
      m.box(3, 1, 4, 2, 1, 1, ACC).box(3, 6, 4, 2, 1, 1, ACC).box(5, 3, 4, 2, 2, 1, M2).set(3, 3, 5, '#e55454');
      return m;
    },
    unloader: function () {                               // squat pump with claws on three sides and a front spout
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0).box(1, 1, 1, 6, 6, 4, '#6a6d78').box(2, 2, 5, 4, 4, 1, ACC_D);
      m.box(0, 1, 1, 1, 2, 2, M3).box(0, 5, 1, 1, 2, 2, M3).box(3, 0, 1, 2, 1, 2, M3).box(3, 7, 1, 2, 1, 2, M3);
      m.box(7, 3, 1, 1, 2, 3, ACC);
      return m;
    },
    chest: function () {
      const m = new Model(8);
      m.box(0, 0, 0, 8, 8, 1, M0).box(1, 1, 1, 6, 6, 5, '#7a6a52').box(1, 1, 6, 6, 6, 1, '#8c7b60');
      m.box(1, 3, 1, 6, 2, 6, ACC_D).box(7, 3, 2, 1, 2, 2, ACC);
      return m;
    },
    driver: function () {                                 // the base and turret ring (the barrel is drawn aimed)
      const n = 16, m = plinth(new Model(n), n, 2);
      m.box(2, 2, 2, 12, 12, 2, M2);
      hazard(m, 2, 2, 3, 12, 1); hazard(m, 2, 13, 3, 12, 1);
      m.cyl(8, 8, 4, 5, 1, M1).cyl(8, 8, 5, 3.5, 1, DARK);
      return m;
    }
  };
  // ---- Sylve: wood and stone buildings with pitched roofs (S_ROOF shared with the top view's palette)
  const S_V = {
    s_hut: ['#d8b860', '#8a5a30'], s_house: ['#a84a3a', '#c8b090'], s_longhouse: ['#4a5a6a', '#c8b090'], s_store: ['#6a4a2a', '#8a5a30'],
    s_sawmill: ['#b88050', '#8a5a30'], s_kiln: ['#9a9a8a', '#8a8a7a'], s_smokehouse: ['#5a4a3a', '#8a5a30'], s_mill: ['#b88050', '#c8b090'],
    s_bakery: ['#a84a3a', '#c8b090'], s_kitchen: ['#c86a3a', '#c8b090'], s_weaver: ['#8aa8d8', '#8a5a30'], s_forge: ['#4a5a6a', '#8a8a7a'],
    s_goldsmith: ['#c8a040', '#c8b090'], s_lab: ['#4a6aa8', '#c8b090'], s_market: ['#d84a4a', '#8a5a30'], s_lumber: ['#b88050', '#8a5a30'],
    s_gatherer: ['#d8b860', '#8a5a30'], s_fisher: ['#b88050', '#8a5a30'], s_pump: ['#b88050', '#8a5a30']
  };
  const S_CHIMNEY = { s_house: 1, s_longhouse: 1, s_kiln: 1, s_smokehouse: 1, s_bakery: 1, s_kitchen: 1, s_forge: 1, s_goldsmith: 1 };
  /** House-like Sylve building: dirt base, walls with a door, a pitched roof (ridge along y), a chimney. */
  function sylveModel(type, f) {
    const def = BUILDINGS[type], n = def.w * VT, m = new Model(n), dirt = '#5a4a32';
    m.box(0, 0, 0, n, n, 1, dirt);
    const greenL = '#5aa04a', water = '#2c5fa8', wood = '#8a5a30', woodL = '#b88050';
    if (type === 's_field') {
      for (let y = 1; y < n - 1; y += 3) for (let x = 1; x < n - 1; x++) { m.set(x, y, 1, greenL); if ((x + f) % 3 === 0) m.set(x, y, 2, '#e0c060'); }
      return m;
    }
    if (type === 's_quarry' || type === 's_claypit') {
      const c = type === 's_quarry' ? ['#b0b0a0', '#8a8a7a'] : ['#d08a5a', '#b86a40'];
      m.box(1, 1, 1, n - 2, n - 2, 2, c[0]); m.box(4, 4, 2, n - 8, n - 8, 1, c[1]); m.box(6, 6, 1, n - 12, n - 12, 2, null);
      m.box(1, 1, 3, 3, 3, 4, wood).box(1, 1, 7, 3, 3, 1, '#d8b860');
      return m;
    }
    if (type === 's_mine') {
      for (let z = 1; z < 9; z++) { const r = (n / 2 - 1) * (1 - z / 11); m.cyl(n / 2, n / 2, z, r, 1, z % 3 ? '#6a6a5a' : '#8a8a78'); }
      m.box(n - 4, n / 2 - 3, 1, 4, 6, 5, '#1a1610').box(n - 2, n / 2 - 4, 1, 1, 1, 6, wood).box(n - 2, n / 2 + 3, 1, 1, 1, 6, wood).box(n - 2, n / 2 - 4, 6, 1, 8, 1, wood);
      return m;
    }
    if (type === 's_well') { m.cyl(4, 4, 1, 3.2, 3, '#8a8a7a').cyl(4, 4, 1, 2, 3, null).cyl(4, 4, 1, 2, 1, water); m.box(1, 3, 4, 1, 1, 4, wood).box(6, 3, 4, 1, 1, 4, wood).box(1, 3, 8, 6, 1, 1, woodL); return m; }
    if (type === 's_shipyard') {
      m.box(1, n - 10, 1, n - 2, 9, 1, water);
      for (let x = 4; x < n - 4; x++) { const hh = 2 + Math.round(3 * Math.sin((x - 4) / (n - 8) * Math.PI)); m.box(x, 6, 1, 1, n - 20, hh, x % 2 ? woodL : wood); }
      m.box(n / 2, n / 2 - 4, 1, 1, 1, 18, wood).box(n / 2 - 5, n / 2 - 4, 14, 11, 1, 1, wood);
      return m;
    }
    if (type === 's_port') {
      m.box(0, 0, 0, n, n, 1, water);
      m.box(3, 3, 1, n - 6, n - 6, 1, woodL);
      for (let x = 3; x < n - 3; x += 4) m.box(x, 3, 1, 1, n - 6, 1, wood);
      for (const p of [[3, 3], [n - 4, 3], [3, n - 4], [n - 4, n - 4]]) m.box(p[0], p[1], 0, 1, 1, 3, wood);
      m.box(n / 2, n / 2, 2, 1, 1, 14, wood).box(n / 2, n / 2 + 1, 12, 1, 5, 3, f % 2 ? '#e55454' : '#c83a3a');
      return m;
    }
    const col = S_V[type] || ['#b88050', '#8a5a30'], roof = col[0], wall = col[1];
    let x0 = 2, y0 = 2, x1 = n - 2, y1 = n - 2;
    if (type === 's_lumber' || type === 's_gatherer' || type === 's_fisher' || type === 's_pump') y1 = n - 6;
    const wh = Math.max(4, Math.round(n / 4));
    m.box(x0, y0, 1, x1 - x0, y1 - y0, wh, wall);
    m.box(x1 - 1, Math.floor((y0 + y1) / 2) - 1, 1, 1, 3, 4, '#3a2a1a');                          // door
    m.box(x0 + 2, y0, 3, 2, 1, 2, '#e8d890');                                                    // window
    const depth = y1 - y0 + 2;
    for (let i = 0; 2 * i < depth; i++) m.box(x0 - 1, y0 - 1 + i, 1 + wh + i, x1 - x0 + 2, depth - 2 * i, 1, i % 2 ? roof : shadeHex(roof, -0.08));
    if (S_CHIMNEY[type]) m.box(x0 + 1, y0 + 1, 1 + wh, 2, 2, Math.ceil(depth / 2) + 2, '#5a5050');
    if (type === 's_mill') {
      const c = Math.floor(n / 2), L = n / 2 - 1, z = wh + 4;
      for (let k = -L; k <= L; k++) { if (f % 2) { m.set(n - 1, c + k, z, '#e8e0c8'); m.set(n - 1, c, z + k, '#e8e0c8'); } else { m.set(n - 1, c + k, z + k, '#e8e0c8'); m.set(n - 1, c + k, z - k, '#e8e0c8'); } }
    }
    if (type === 's_lumber') for (let k = 0; k < 3; k++) m.box(2 + k * 4, n - 4, 1, 3, 2, 2, '#c89060');
    if (type === 's_gatherer') for (let k = 0; k < 3; k++) m.box(2 + k * 4, n - 4, 1, 3, 3, 3, '#3a7a3a').set(3 + k * 4, n - 4, 3, '#c03a5a');
    if (type === 's_fisher' || type === 's_pump') m.box(1, n - 5, 1, n - 2, 4, 1, water).box(3, n - 4, 2, n - 6, 2, 1, woodL);
    if (type === 's_market') for (let k = 0; k < 3; k++) m.box(x0 + k * 4, y1, 1, 3, 3, 1, k % 2 ? '#f0e0c0' : '#d84a4a');
    return m;
  }

  // ---- Borée: icy plinths, furnaces glowing orange, cold machines with frost fins, tall stations and masts.
  // Small logistics pieces borrow the Terre's models (def.art) repainted in the colours of the ice (ICE_MAP).
  const IB0 = '#3a4a5c', IB1 = '#5a6e84', IB2 = '#8aa0b8', IB3 = '#c0d4e6', ICY = '#7fe8ff', IWH = '#e8f4fc';
  const ICE_MAP = { [M0]: IB0, [M1]: IB1, [M2]: IB2, [M3]: IB3, [ACC]: ICY, [ACC_D]: '#4ab8d8', [DARK]: '#22303e', [WHITE]: IWH };
  function iced(m) { const r = new Model(m.nx, m.ny); m.m.forEach(function (c, k) { r.m.set(k, ICE_MAP[c] || c); }); return r; }
  const B_SPEC = {
    b_boiler: ['furnace', '#8a6a5a'], b_evap: ['basin', '#6a8aa0'], b_mixer: ['cold', '#c8e8f8'], b_calciner: ['furnace', '#a88a6a'],
    b_electro: ['tanks', '#5a7aa8'], b_reformer: ['furnace', '#4f8f8c'], b_cell: ['tanks', '#4a6a90'], b_neutral: ['tanks', '#8aa060'], b_crusher: ['shop', '#7a7a88'], b_digester: ['furnace', '#9a6a5a'],
    b_rolling: ['shop', '#8a96aa'], b_purifier: ['tanks', '#4a4e58'], b_h2oven: ['furnace', '#a07080'], b_press: ['furnace', '#7a8090'], b_arc: ['arc', '#4a5060'],
    b_leach: ['tanks', '#a0a060'], b_wire: ['shop', '#c0c8d8'], b_liquefier: ['cold', '#b8a8e0'], b_gasmix: ['tanks', '#7a6aa0'], b_reducer: ['furnace', '#6a5a4a'],
    b_autoclave: ['furnace', '#b0c0d0'], b_cascade: ['cold', '#6aa8e0'], b_bench: ['shop', '#a0a8b8'], b_hammer: ['shop', '#6a6a70'], b_winder: ['cold', '#4a7ae8'],
    b_assembler: ['shop', '#5a6a8a'], b_drill: ['drill', '#7aa0c0'], b_drill_heavy: ['hammer', '#8a7a6a'], b_corer: ['tower', '#4a80c0'],
    b_vent: ['vent', '#5a4a44'], b_burner: ['burner', '#6a5a50'], b_flare: ['burner', '#8a6a7a'], b_lab: ['dome', IWH], b_port: ['port', IB2], b_rail_st: ['platform', '#8a6a4a'],
    b_cable: ['pylon', IB2], b_airship: ['mast', '#c8b8a0'], b_airship2: ['mast', '#b8a8e0'], b_pneu: ['hatch', IB1], b_dump: ['pit', '#22303e']
  };
  function iceBase(m, n) { m.box(0, 0, 0, n, n, 1, IB0).box(1, 1, 1, n - 2, n - 2, 1, IB1); return m; }
  function boreeModel(type, f) {
    const def = BUILDINGS[type], sp = B_SPEC[type] || ['shop', IB2], col = sp[1], n = def.w * VT, m = new Model(n), c = n / 2;
    switch (sp[0]) {
      case 'furnace': {
        iceBase(m, n); const h = Math.max(5, Math.round(n * 0.45));
        m.box(2, 2, 2, n - 4, n - 4, h, col).box(2, 2, 2 + h, n - 4, n - 4, 1, shade(col, -0.25));
        m.box(n - 3, c - 2, 3, 1, 4, 3, HOT[f % 4]).box(n - 3, c - 3, 2, 1, 1, 5, shade(col, -0.4)).box(n - 3, c + 2, 2, 1, 1, 5, shade(col, -0.4));
        m.cyl(4.5, 4.5, 3 + h, 1.6, Math.round(n * 0.4), '#5a5050');
        if (f % 2) m.box(4, 4, 3 + h + Math.round(n * 0.4), 2, 2, 1, IWH);
        return m;
      }
      case 'basin': {
        iceBase(m, n);
        m.box(2, 2, 2, n - 4, n - 4, 2, col).box(4, 4, 3, n - 8, n - 8, 1, '#4aa0b0');
        for (let k = 0; k < 6; k++) m.set(5 + (k * 5) % (n - 10), 5 + (k * 3) % (n - 10), 4, IWH);
        m.box(n - 4, 3, 2, 2, n - 6, 3, '#a0603a').box(n - 4, 3, 5, 2, n - 6, 1, HOT[f % 4]);
        return m;
      }
      case 'cold': {
        iceBase(m, n); const h = Math.max(6, Math.round(n * 0.5));
        m.box(2, 2, 2, n - 4, n - 4, h, col).box(3, 3, 2 + h, n - 6, n - 6, 1, IWH);
        for (let k = 3; k < n - 3; k += 2) { m.box(k, 1, 3, 1, 1, h - 2, IB3); m.box(1, k, 3, 1, 1, h - 2, IB3); }
        m.box(c - 1, c - 1, 3 + h, 2, 2, 1, f % 2 ? ICY : '#3ab8d8');
        return m;
      }
      case 'tanks': {
        iceBase(m, n); const k = n >= 24 ? 3 : 2, r = n / (k * 2) - 1;
        for (let i = 0; i < k; i++) {
          const x = (i + 0.5) * n / k, hh = Math.round(n * 0.45) + (i % 2) * 2;
          m.cyl(x, c, 2, r, hh, i % 2 ? col : shade(col, 0.15)).cyl(x, c, 2 + hh, r - 1, 1, IB3);
        }
        m.box(2, c - 1, 4, n - 4, 2, 1, IB2);
        return m;
      }
      case 'arc': {
        iceBase(m, n); const h = Math.round(n * 0.35);
        m.box(2, 2, 2, n - 4, n - 4, h, col).box(3, 3, 2 + h, n - 6, n - 6, 1, '#2a2e38');
        for (let i = 0; i < 3; i++) { const x = 5 + i * (n - 10) / 2; m.cyl(x, c, 3 + h, 1.2, 6, '#8a90a0').box(Math.floor(x) - 1, c - 1, 9 + h, 2, 2, 1, f % 2 ? '#e8f8ff' : ICY); }
        m.box(n - 3, c - 2, 3, 1, 4, 3, HOT[(f + 1) % 4]);
        return m;
      }
      case 'shop': {
        iceBase(m, n); const h = Math.max(5, Math.round(n * 0.38)), depth = n - 4;
        m.box(2, 2, 2, n - 4, n - 4, h, col);
        for (let i = 0; 2 * i < depth; i++) m.box(1, 1 + i, 2 + h + i, n - 2, depth + 2 - 2 * i, 1, i % 2 ? IB2 : IB3);
        m.box(n - 3, c - 2, 2, 1, 4, 4, '#22303e').box(2, 2, 3, n - 4, 1, 1, ICY);
        return m;
      }
      case 'drill': case 'hammer': case 'tower': {
        iceBase(m, n);
        const tall = sp[0] === 'tower' ? 18 : 12;
        for (const q of [[2, 2], [n - 3, 2], [2, n - 3], [n - 3, n - 3]]) m.box(q[0], q[1], 2, 1, 1, tall - 2, col);
        m.box(2, 2, tall, n - 4, n - 4, 1, shade(col, -0.2));
        if (sp[0] === 'hammer') { const z = 4 + (f % 4 < 2 ? 0 : 3); m.box(c - 2, c - 2, z, 4, 4, tall - z, '#6a6a70').box(c - 2, c - 2, z, 4, 4, 1, '#3a3a40'); }
        else {
          m.cyl(c, c, 2, 2.2, tall - 2, '#4a5060');
          for (let k = 0; k < 4; k++) { const a = (f % 4) * Math.PI / 8 + k * Math.PI / 2; m.set(Math.round(c - 0.5 + Math.cos(a) * 2.5), Math.round(c - 0.5 + Math.sin(a) * 2.5), 3, ICY); }
        }
        return m;
      }
      case 'vent': {
        m.cyl(c, c, 0, c - 0.5, 2, col).cyl(c, c, 2, c - 2, 1, '#3a2a28').cyl(c, c, 1, c - 3, 2, f % 2 ? '#ff9d5c' : '#ff7a3a');
        for (let z = 3; z < 7; z++) m.cyl(c, c, z, c - 2.5 - (z - 3) * 0.8, 1, z === 6 ? IB3 : null);
        m.cyl(c, c, 3, c - 2.5, 3, null);
        for (const q of [[1, 1], [n - 2, 1], [1, n - 2], [n - 2, n - 2]]) m.box(q[0], q[1], 2, 1, 1, 5, IB2);
        m.box(1, 1, 7, n - 2, 1, 1, IB2).box(1, n - 2, 7, n - 2, 1, 1, IB2);
        return m;
      }
      case 'burner': {
        iceBase(m, n);
        m.box(2, 2, 2, n - 4, n - 4, 6, col).box(3, 3, 8, n - 6, n - 6, 1, '#3a3030');
        for (let x = 3; x < n - 3; x += 2) m.box(x, n - 3, 3, 1, 1, 3, f % 2 ? '#ff9d5c' : '#ff7a3a');
        m.cyl(n - 5, 4.5, 9, 1.4, 6, '#5a5050');
        return m;
      }
      case 'dome': {
        iceBase(m, n);
        m.box(2, 2, 2, n - 4, n - 4, 3, IB2);
        for (let z = 0; z < 6; z++) m.cyl(c, c, 5 + z, Math.sqrt(Math.max(0, (c - 2) * (c - 2) - z * z * 1.1)), 1, col);
        m.box(c - 1, 2, 7, 2, c - 2, 4, '#22303e');
        return m;
      }
      case 'port': {
        m.box(0, 0, 0, n, n, 1, IB0).box(1, 1, 1, n - 2, n - 2, 1, IB1);
        m.box(3, 3, 2, n - 6, n - 6, 4, IB2);
        for (let z = 0; z < 7; z++) m.cyl(c, c, 6 + z, Math.sqrt(Math.max(0, 64 - z * z * 1.3)), 1, z % 3 ? IWH : IB3);
        m.box(4, 4, 6, 1, 1, 14, IB3).box(3, 4, 18, 3, 1, 2, f % 2 ? ICY : '#e55454');
        return m;
      }
      case 'platform': {
        iceBase(m, n);
        m.box(1, 2, 2, n - 2, n - 4, 2, col);
        for (const q of [[2, 3], [n - 3, 3], [2, n - 4], [n - 3, n - 4]]) m.box(q[0], q[1], 4, 1, 1, 6, IB2);
        m.box(1, 2, 10, n - 2, n - 4, 1, IB3);
        m.box(n - 2, c - 2, 2, 1, 4, 3, '#e55454');
        return m;
      }
      case 'pylon': {
        iceBase(m, n);
        m.box(c - 2, c - 2, 2, 4, 4, 3, IB1);
        for (let z = 5; z < 20; z++) { m.set(c - 2, c - 2, z, col); m.set(c + 1, c - 2, z, col); m.set(c - 2, c + 1, z, col); m.set(c + 1, c + 1, z, col); if (z % 4 === 0) m.box(c - 2, c - 2, z, 4, 4, 1, IB3); }
        for (let a = 0; a < 16; a++) { const t = a / 16 * Math.PI * 2 + (f % 2) * 0.2; m.set(Math.round(c - 0.5 + Math.cos(t) * 3.5), c, Math.round(21 + Math.sin(t) * 3.5), '#4a5060'); }
        return m;
      }
      case 'mast': {
        iceBase(m, n);
        m.box(2, 2, 2, n - 4, n - 4, 2, IB2);
        m.cyl(c, c, 4, 1.5, 22, col).cyl(c, c, 26, 3, 1, IB3).cyl(c, c, 26, 2, 1, null);
        for (let k = 0; k < 4; k++) m.box(c - 0.5 + (k % 2 ? 4 : -5), c - 0.5 + (k < 2 ? -5 : 4), 4, 1, 1, 6, IB1);
        m.set(c, c, 27, f % 2 ? '#e55454' : '#ffd37f');
        return m;
      }
      case 'hatch': {
        iceBase(m, n);
        m.cyl(c, c, 2, c - 2, 3, col).cyl(c, c, 5, c - 3, 1, IB3).cyl(c, c, 5, c - 5, 1, ICY);
        m.box(1, c - 1, 2, n - 2, 2, 2, IB2);
        return m;
      }
      case 'pit': {
        m.box(0, 0, 0, n, n, 1, '#4a5a6c').box(1, 1, 0, n - 2, n - 2, 1, col).box(0, 0, 1, n, 1, 2, IB2).box(0, 0, 1, 1, n, 2, IB2);
        return m;
      }
    }
    return iceBase(m, n);
  }
  /** Rail piece: sleepers and two steel rails towards the connected sides (mask: 1 E, 2 S, 4 W, 8 N). */
  V.rail = function (mask) {
    const k = 'r' + mask;
    let s = cache.get(k);
    if (!s) {
      const m = new Model(8), wood = '#6a4a2a', steel = '#a8b0c0';
      if (!(mask & 5) && !(mask & 10)) mask = 5;
      const arm = function (d) {
        for (let t = 0; t < 4; t++) {
          const a = d === 0 ? 4 + t : d === 2 ? 3 - t : null, b = d === 1 ? 4 + t : d === 3 ? 3 - t : null;
          if (a !== null) { if (t % 2 === 0) m.box(a, 1, 0, 1, 6, 1, wood); m.set(a, 2, 1, steel); m.set(a, 5, 1, steel); }
          else { if (t % 2 === 0) m.box(1, b, 0, 6, 1, 1, wood); m.set(2, b, 1, steel); m.set(5, b, 1, steel); }
        }
      };
      for (let d = 0; d < 4; d++) if (mask & (1 << d)) arm(d);
      m.box(2, 2, 0, 4, 4, 1, wood);
      s = raster(m, { outline: false });
      cache.set(k, s);
    }
    return s;
  };
  /** Heat pipe piece: copper arms towards the connected sides, a glowing hub. */
  V.heatpipe = function (mask, hot) {
    const k = 'h' + mask + (hot ? 1 : 0);
    let s = cache.get(k);
    if (!s) {
      const m = new Model(8), cu = '#a0603a', cuL = '#d08050';
      if (mask & 1) m.box(5, 3, 1, 3, 2, 2, cu).box(7, 3, 1, 1, 2, 2, cuL);
      if (mask & 2) m.box(3, 5, 1, 2, 3, 2, cu).box(3, 7, 1, 2, 1, 2, cuL);
      if (mask & 4) m.box(0, 3, 1, 3, 2, 2, cu).box(0, 3, 1, 1, 2, 2, cuL);
      if (mask & 8) m.box(3, 0, 1, 2, 3, 2, cu).box(3, 0, 1, 2, 1, 2, cuL);
      m.box(2, 2, 0, 4, 4, 1, '#5a3a2a').box(2, 2, 1, 4, 4, 2, cu).box(3, 3, 3, 2, 2, 1, hot ? '#ff9d5c' : '#6a4a3a');
      s = raster(m);
      cache.set(k, s);
    }
    return s;
  };
  /**
   * End of an underground pipe (or heat pipe, `heat`): an arm at its back, a hatch sinking into the ground, its
   * mouth turned towards the other end (`dir`). `tint`: the fluid inside, or the glow of a hot heat pipe.
   */
  V.under = function (dir, tint, heat) {
    const k = 'U' + dir + (tint || '') + (heat ? 'h' : '');
    let s = cache.get(k);
    if (!s) {
      const m = new Model(8), cu = '#a0603a', cuL = '#d08050';
      if (heat) m.box(0, 3, 1, 3, 2, 2, cu).box(0, 3, 1, 1, 2, 2, cuL);
      else m.box(0, 2, 1, 3, 4, 3, M2).box(0, 2, 1, 1, 4, 3, M3);
      m.box(2, 1, 0, 5, 6, 3, heat ? '#7a4a30' : M1).box(2, 1, 2, 5, 6, 1, heat ? cuL : '#6f9fc8').box(2, 1, 3, 5, 6, 1, heat ? cu : M2).box(6, 2, 0, 1, 4, 2, DARK)
        .box(3, 3, 4, 2, 2, 1, tint ? (ITEMS[tint] ? ITEMS[tint].color : tint) : heat ? '#6a4a3a' : DARK);
      s = raster(rotated(m, dir));
      cache.set(k, s);
    }
    return s;
  };
  function shadeHex(c, f) { return CO.shade(c, f); }
  V.frames = { s_mill: 2, s_kiln: 2, s_forge: 2, s_bakery: 2, s_field: 3, s_port: 2, k_grower: 3, k_crusher: 2, k_booster: 2, k_relay: 2, k_accu: 3, k_drill: 4, k_drill_heavy: 4, k_extractor: 2, k_well: 2, k_forge: 3, k_workshop: 4, k_plasma_oven: 2,
    k_synth: 4, k_stellar: 2, k_chem: 3, k_gen: 3, k_turbine: 3, k_lab: 2, k_port: 2, launch_pad: 2, drone_hub: 2, pump: 2, oil_well: 2, steam_plant: 4, refinery: 4, generator: 4, drill: 2, drill_heavy: 2, smelter: 4, assembler: 4, steelmill: 4, fabricator: 4, spaceyard: 2, lab: 4, port: 2,
    b_boiler: 4, b_evap: 4, b_mixer: 2, b_calciner: 4, b_digester: 4, b_h2oven: 4, b_reformer: 4, b_press: 4, b_arc: 2, b_liquefier: 2, b_reducer: 4, b_autoclave: 4, b_cascade: 2, b_winder: 2,
    b_drill: 4, b_drill_heavy: 4, b_corer: 4, b_vent: 2, b_burner: 2, b_flare: 2, b_port: 2, b_cable: 2, b_airship: 2, b_airship2: 2, b_turbine: 4, b_brinepump: 2, b_geyser: 2, b_crawler_hub: 2 };

  const cache = new Map();
  V.building = function (type, dir, frame) {
    if (BUILDINGS[type].under) return V.under(dir || 0, null, BUILDINGS[type].kind === 'heatpipe');
    if (type === 'pipe' || BUILDINGS[type].kind === 'pipe') return V.pipe(dir & 1 ? 10 : 5, null);
    if (BUILDINGS[type].kind === 'ktube') return V.tube(5, 0);
    if (BUILDINGS[type].kind === 's_road') return V.road(type, 5);
    if (BUILDINGS[type].kind === 'rail') return V.rail(5);
    if (BUILDINGS[type].kind === 'heatpipe') return V.heatpipe(5, false);
    const def = BUILDINGS[type], nf = V.frames[def.art || type] || V.frames[type] || 1, f = (frame || 0) % nf, d = def.fixed ? 0 : dir || 0;
    const k = 'b' + type + d + ':' + f;
    let s = cache.get(k);
    if (!s) {
      const fn = type === 'drill_heavy' ? function (fr) { return MODELS.drill(fr, true); }
        : def.art ? function (fr) { return iced(MODELS[def.art](fr)); }
        : !MODELS[type] && def.planet === 2 ? function (fr) { return sylveModel(type, fr); }
        : !MODELS[type] && def.planet === 3 ? function (fr) { return boreeModel(type, fr); } : MODELS[type];
      s = raster(rotated(fn(f), d));
      cache.set(k, s);
    }
    return s;
  };
  /** Rocket standing on a pad: `stage` parts of `total` built (it grows from the bottom), with fins and a nose. */
  V.rocket = function (stage, total) {
    const k = 'R' + stage + ':' + total;
    let s = cache.get(k);
    if (!s) {
      const m = new Model(8), hmax = 22, hh = Math.max(1, Math.round(hmax * stage / total));
      m.cyl(4, 4, 0, 2.6, Math.min(hh, 3), M2);
      for (const p of [[0, 3], [7, 3], [3, 0], [3, 7]]) if (hh >= 2) m.box(p[0], p[1], 0, 1, 2, 3, '#e55454');
      if (hh > 3) m.cyl(4, 4, 3, 2.2, hh - 3, WHITE);
      if (hh > 10) m.cyl(4, 4, 9, 2.25, 1, '#e55454');
      if (stage >= total) m.cyl(4, 4, hmax, 1.5, 2, WHITE).cyl(4, 4, hmax + 2, 0.8, 1, '#e55454');
      s = raster(m);
      cache.set(k, s);
    }
    return s;
  };
  /** Pipe piece: hub and arms towards the connected sides (mask: 1 E, 2 S, 4 W, 8 N); the hub top shows the fluid. */
  V.pipe = function (mask, fluid) {
    const k = 'P' + mask + (fluid || '');
    let s = cache.get(k);
    if (!s) {
      const m = new Model(8);
      if (mask & 1) m.box(5, 2, 1, 3, 4, 3, M2).box(7, 2, 1, 1, 4, 3, M3);
      if (mask & 2) m.box(2, 5, 1, 4, 3, 3, M2).box(2, 7, 1, 4, 1, 3, M3);
      if (mask & 4) m.box(0, 2, 1, 3, 4, 3, M2).box(0, 2, 1, 1, 4, 3, M3);
      if (mask & 8) m.box(2, 0, 1, 4, 3, 3, M2).box(2, 0, 1, 4, 1, 3, M3);
      m.box(2, 2, 0, 4, 4, 1, M0).box(2, 2, 1, 4, 4, 3, M1).box(3, 3, 4, 2, 2, 1, fluid ? ITEMS[fluid].color : DARK);
      s = raster(m);
      cache.set(k, s);
    }
    return s;
  };
  /** Tube of Kéora's network: hub and arms towards the connected sides; `glow` 1 when the network is busy. */
  V.tube = function (mask, glow) {
    const k = 'K' + mask + ':' + glow;
    let s = cache.get(k);
    if (!s) {
      const m = new Model(8), core = glow ? KC : '#3a6a78';
      if (mask & 1) m.box(5, 2, 1, 3, 4, 3, KB2).box(5, 3, 4, 3, 2, 1, core);
      if (mask & 2) m.box(2, 5, 1, 4, 3, 3, KB2).box(3, 5, 4, 2, 3, 1, core);
      if (mask & 4) m.box(0, 2, 1, 3, 4, 3, KB2).box(0, 3, 4, 3, 2, 1, core);
      if (mask & 8) m.box(2, 0, 1, 4, 3, 3, KB2).box(3, 0, 4, 2, 3, 1, core);
      m.box(2, 2, 0, 4, 4, 1, KB).box(2, 2, 1, 4, 4, 3, '#5a5480').box(3, 3, 4, 2, 2, 1, glow ? '#e0ffff' : core);
      s = raster(m);
      cache.set(k, s);
    }
    return s;
  };
  /**
   * Sylve's paths, lying flat on the ground: a band through the middle of the cell that reaches out to the
   * neighbouring paths (mask: 1 E, 2 S, 4 W, 8 N), the grass showing in the corners. A dirt path (trodden earth,
   * a few pebbles) or a paved road (cobbles, a low kerb along its edges).
   */
  V.road = function (type, mask) {
    const k = 'S' + type + ':' + mask;
    let s = cache.get(k);
    if (!s) {
      const paved = type === 's_paved', m = new Model(8);
      const lo = 1, hi = 6;                                                       // the band: cells lo..hi across
      const on = function (x, y) {
        const mid = x >= lo && x <= hi && y >= lo && y <= hi;
        return mid || ((mask & 1) && x > hi && y >= lo && y <= hi) || ((mask & 4) && x < lo && y >= lo && y <= hi)
          || ((mask & 2) && y > hi && x >= lo && x <= hi) || ((mask & 8) && y < lo && x >= lo && x <= hi);
      };
      const edge = function (x, y) { return on(x, y) && (!on(x + 1, y) && x < 7 || !on(x - 1, y) && x > 0 || !on(x, y + 1) && y < 7 || !on(x, y - 1) && y > 0); };
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        if (!on(x, y)) continue;
        const hsh = ((x * 7 + y * 13 + mask * 3) % 11);
        if (paved) {
          if (edge(x, y)) { m.set(x, y, 0, '#6a6a60'); m.set(x, y, 1, '#9a9a8e'); continue; }        // kerb
          const cob = (x + (y % 2) * 1) % 2 === 0;
          m.set(x, y, 0, cob ? (hsh < 4 ? '#a8a89c' : '#9a9a8e') : '#7a7a70');
        } else {
          m.set(x, y, 0, edge(x, y) ? '#5e4c30' : hsh < 2 ? '#8a7454' : hsh < 4 ? '#6e5a3a' : '#7a6444');
          if (hsh === 7 && !edge(x, y)) m.set(x, y, 0, '#a09078');                                  // a pebble
        }
      }
      if (!paved) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++)                       // tufts of grass along the edges
        if (!on(x, y) && ((x * 5 + y * 3 + mask) % 9 === 0) && (on(x + 1, y) || on(x - 1, y) || on(x, y + 1) || on(x, y - 1))) m.set(x, y, 0, '#4a7a3a');
      s = raster(m, { outline: false });                                            // no outline: the pieces join seamlessly
      cache.set(k, s);
    }
    return s;
  };
  // tiers 0-2: the Terre's belts; 3-7: Borée's slides (ice, polished, covered, insulated, reinforced); 8-9: lifts
  const BELT_BED = [DARK, DARK, DARK, '#9ccbe4', '#b8e2f8', '#9ccbe4', '#9ccbe4', '#8ab8d4', '#3a3e48', '#3a3e48'];
  const BELT_RAIL = ['#868895', '#7d8fb3', '#c9a24a', '#5a7a98', '#7a98b8', '#3a4a5c', '#efe6d2', '#3a3e4a', '#c8a040', '#8a90a0'];
  const BELT_CHEV = ['#7a7c88', '#9fb2ee', '#e8c070', '#e0f4ff', '#ffffff', '#e0f4ff', '#e0f4ff', '#d0ecff', '#c8a040', '#ffd37f'];
  /** Belt piece: bed, side rails on the closed sides and chevrons sliding towards the output. */
  V.belt = function (tier, dir, shape, frame) {
    const k = 'L' + tier + dir + shape + ':' + frame;
    let s = cache.get(k);
    if (!s) {
      const m = new Model(8), rail = BELT_RAIL[tier], chev = BELT_CHEV[tier];
      m.box(0, 0, 0, 8, 8, 1, BELT_BED[tier]);
      for (let y = 1; y < 7; y++) for (let x = 0; x < 8; x++) {          // chevrons ">" sliding one voxel per frame
        if (((x + Math.floor(Math.abs(y - 3.5)) - frame) % 4 + 4) % 4 === 0) m.set(x, y, 0, chev);
      }
      // closed sides get a rail: straight → y = 0 and y = 7; corner fed from y = 0 (shape 1) or y = 7 (shape 2)
      if (shape !== 1) m.box(0, 0, 1, 8, 1, 1, rail);
      if (shape !== 2) m.box(0, 7, 1, 8, 1, 1, rail);
      if (shape) m.box(0, 0, 1, 1, 8, 1, rail);
      s = raster(rotated(m, dir));
      cache.set(k, s);
    }
    return s;
  };
  V.item = function (id) {
    const k = 'i' + id;
    let s = cache.get(k);
    if (!s) {
      const it = ITEMS[id], m = new Model(3);
      m.box(0, 0, 0, 3, 3, 2, it.color).set(1, 1, 2, it.accent || it.color);
      m.set(0, 0, 2, it.color); m.set(2, 2, 2, it.color);
      s = raster(m);
      cache.set(k, s);
    }
    return s;
  };
  /** Tiny astronaut (3×3 voxels, 9 tall) facing `dir`; flame 0 = none, 1/2 = jetpack flicker. */
  /** Sylve colonist: shirt colour by job, a load on the back when carrying, legs apart on walking frames. */
  V.villager = function (dir, role, load, frame) {
    const k = 'v' + dir + role + (load ? 1 : 0) + frame;
    let s = cache.get(k);
    if (!s) {
      const m = new Model(4), shirt = CO.render.shirt(role);
      if (frame) { m.set(1, 1, 0, '#4a3a2a'); m.set(2, 2, 0, '#4a3a2a'); } else { m.set(1, 2, 0, '#4a3a2a'); m.set(2, 1, 0, '#4a3a2a'); }
      m.box(1, 1, 1, 2, 2, 2, shirt).box(1, 1, 3, 2, 2, 1, '#e8c098');
      if (role === 'docker') m.box(1, 1, 4, 2, 2, 1, '#2a3a6a');               // the Port's dockers: a sailor's cap
      else { m.set(1, 1, 4, '#6a4a2a'); m.set(2, 1, 4, '#6a4a2a'); }        // hair
      if (load) m.box(0, 1, 2, 1, 2, 2, '#b88050');
      s = raster(rotated(m, dir));
      cache.set(k, s);
    }
    return s;
  };
  V.worker = function (dir, flame) {
    const k = 'w' + dir + ':' + flame;
    let s = cache.get(k);
    if (!s) {
      const m = new Model(4);
      m.set(1, 1, 0, M2); m.set(1, 2, 0, M2);                                 // legs
      m.box(1, 1, 1, 2, 2, 2, M3);                                            // suit
      m.box(0, 1, 1, 1, 2, 2, M1);                                            // jetpack (behind)
      m.box(1, 1, 3, 2, 2, 2, WHITE).box(2, 1, 4, 1, 2, 1, ACC);               // helmet + visor
      if (flame) m.box(0, 1, 0, 1, 2, 1, flame === 1 ? '#ffb347' : '#fff0c8');
      s = raster(rotated(m, dir));
      cache.set(k, s);
    }
    return s;
  };

  // --------------------------------------------------------------- ground
  /**
   * Ground of an n×n-tile chunk whose back corner is tile (tx, ty): one flat layer of floor voxels
   * (tile edges a shade darker, so the grid reads) with ore rocks and the odd boulder lying on it.
   */
  V.chunk = function (tx, ty, n) {
    if (CO.planet(CO.world.planet).relief) return reliefChunk(tx, ty, n);
    const world = CO.world, seed = world.seed, W = CO.MAP_W, H = CO.MAP_H, P = CO.planet(world.planet);
    const N = n * VT, zmax = 3;
    const ox = 2 * N + 1, oy = 2 * zmax + 1, w = 4 * N + 2, h = 2 * N + oy + 4;
    const buf = new Uint32Array(w * h);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = tx + (x >> 3), gy = ty + (y >> 3);
      if (gx >= W || gy >= H) continue;
      const fo = world.ore[gy * W + gx];
      if (fo && CO.isFluidOre(fo)) {                          // lake / oil pool: flat liquid with a few ripples
        const pool = ITEMS[CO.ORE_IDS[fo]].pool, rip = CO.hash2(gx * 8 + x, gy * 8 + y, seed + 77) > 0.93;
        paintVoxel(buf, w, x, y, -1, rip ? pool[1] : pool[0], ox, oy);
        continue;
      }
      const pal = CO.vnoise(gx * 0.06, gy * 0.06, seed + 5) > 0.55 ? P.ground[1] : P.ground[0];
      const base = pal[Math.floor(CO.hash2(gx, gy, seed) * 3)];
      const edge = (x & 7) === 0 || (y & 7) === 0;
      paintVoxel(buf, w, x, y, -1, edge ? CO.shade(base, -0.1) : base, ox, oy);
    }
    const m = new Model(N);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gx = tx + i, gy = ty + j;
      if (gx >= W || gy >= H) continue;
      const ore = world.ore[gy * W + gx];
      if (ore && CO.isFluidOre(ore)) continue;
      if (ore && CO.ORE_IDS[ore] === 'wood') {               // Sylve's forests: a little tree per tile
        const rx = i * 8 + 2 + Math.floor(CO.hash2(gx, gy, seed + 5) * 3), ry = j * 8 + 2 + Math.floor(CO.hash2(gx, gy, seed + 6) * 3);
        const th = 2 + Math.floor(CO.hash2(gx, gy, seed + 7) * 2);
        m.box(rx + 1, ry + 1, 0, 1, 1, th, '#6a4a2a');
        m.box(rx, ry, th, 3, 3, 2, '#2a5a2a').box(rx, ry, th + 2, 3, 3, 1, '#3a7a3a').set(rx + 1, ry + 1, th + 3, '#5aa04a');
        continue;
      }
      if (ore) {
        const it = ITEMS[CO.ORE_IDS[ore]], k = 2 + Math.floor(CO.hash2(gx, gy, seed + 31) * 3);
        for (let r = 0; r < k; r++) {
          const rx = i * 8 + 1 + Math.floor(CO.hash2(gx, gy, seed + r * 3) * 5), ry = j * 8 + 1 + Math.floor(CO.hash2(gx, gy, seed + r * 3 + 1) * 5);
          const tall = CO.hash2(gx, gy, seed + r * 7 + 2) > 0.6 ? 2 : 1;
          m.box(rx, ry, 0, 2, 2, tall, it.color);
          m.set(rx, ry, tall, CO.hash2(gx, gy, seed + r * 11) > 0.5 ? it.accent || it.color : null);
        }
      } else if (CO.hash2(gx, gy, seed + 99) > 0.93) {
        const rx = i * 8 + 2 + Math.floor(CO.hash2(gx, gy, seed + 7) * 3), ry = j * 8 + 2 + Math.floor(CO.hash2(gx, gy, seed + 8) * 3);
        m.box(rx, ry, 0, 2 + (CO.hash2(gx, gy, seed + 9) > 0.5 ? 1 : 0), 2, 1, P.boulder);
      }
    }
    const list = [];
    m.m.forEach(function (c, k) {
      const x = k % 1024 - 8, y = Math.floor(k / 1024) % 1024 - 8, z = Math.floor(k / 1048576) - 8;
      list.push([x + y + z, x, y, z, c]);
    });
    list.sort(function (a, b) { return a[0] - b[0] || a[3] - b[3]; });
    for (let i = 0; i < list.length; i++) paintVoxel(buf, w, list[i][1], list[i][2], list[i][3], list[i][4], ox, oy);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), id = g.createImageData(w, h);
    new Uint32Array(id.data.buffer).set(buf);
    g.putImageData(id, 0, 0);
    return { c: c, ox: ox, oy: oy, w: w, h: h };
  };
  /**
   * Borée's ground: every cell at the height of its level (4 voxels a level), cliff faces where the ground
   * steps down towards the viewer, crevasses as deep dark cuts, frozen lakes as smooth ice with cracks.
   */
  function reliefChunk(tx, ty, n) {
    const world = CO.world, seed = world.seed, W = CO.MAP_W, H = CO.MAP_H, P = CO.planet(world.planet), Bo = CO.boree;
    const N = n * VT, zmax = 13, zmin = -6;
    const ox = 2 * N + 1, oy = 2 * zmax + 1, w = 4 * N + 2, h = 2 * N + oy + 4 - 2 * zmin;
    const buf = new Uint32Array(w * h), list = [];
    const floorZ = function (gx, gy) {
      if (gx < 0 || gy < 0 || gx >= W || gy >= H) return -1;
      return Bo.crevasse(gx, gy) ? -6 : Bo.level(gx, gy) * 4 - 1;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = tx + (x >> 3), gy = ty + (y >> 3);
      if (gx >= W || gy >= H) continue;
      const z = floorZ(gx, gy), crev = z === -6;
      let col;
      if (crev) col = CO.hash2(gx * 8 + x, gy * 8 + y, seed + 3) > 0.85 ? '#16263a' : '#0c1624';
      else {
        const fo = world.ore[gy * W + gx];
        if (fo && CO.isFluidOre(fo)) { const pool = ITEMS[CO.ORE_IDS[fo]].pool; col = CO.hash2(gx * 8 + x, gy * 8 + y, seed + 77) > 0.93 ? pool[1] : pool[0]; }
        else if (Bo.lake(gx, gy)) col = CO.hash2(gx * 8 + x, gy * 8 + y, seed + 41) > 0.96 ? '#9cc8e4' : '#d4ecfa';
        else {
          const pal = CO.vnoise(gx * 0.06, gy * 0.06, seed + 5) > 0.55 ? P.ground[1] : P.ground[0];
          const base = CO.shade(pal[Math.floor(CO.hash2(gx, gy, seed) * 3)], Bo.level(gx, gy) * 0.22);
          col = (x & 7) === 0 || (y & 7) === 0 ? CO.shade(base, -0.08) : base;
        }
      }
      list.push([x + y + z, x, y, z, col]);
      // cliff faces towards the viewer (+x and +y): down to the lower neighbour
      const ex = (x & 7) === 7 ? floorZ(gx + 1, gy) : z, ey = (y & 7) === 7 ? floorZ(gx, gy + 1) : z;
      const low = Math.min(ex, ey);
      for (let k = z - 1; k > low; k--) {
        const face = crev || k < -1 ? ((k + gx + gy) % 3 === 0 ? '#16263a' : '#1e3048') : (k + gx + gy) % 3 === 0 ? '#4a6078' : '#5a7088';
        list.push([x + y + k, x, y, k, face]);
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gx = tx + i, gy = ty + j;
      if (gx >= W || gy >= H || Bo.crevasse(gx, gy)) continue;
      const ore = world.ore[gy * W + gx], z0 = Bo.level(gx, gy) * 4;
      if (ore && CO.isFluidOre(ore)) continue;
      if (ore) {
        const it = ITEMS[CO.ORE_IDS[ore]], k = 2 + Math.floor(CO.hash2(gx, gy, seed + 31) * 3);
        for (let r = 0; r < k; r++) {
          const rx = i * 8 + 1 + Math.floor(CO.hash2(gx, gy, seed + r * 3) * 5), ry = j * 8 + 1 + Math.floor(CO.hash2(gx, gy, seed + r * 3 + 1) * 5);
          const tall = CO.hash2(gx, gy, seed + r * 7 + 2) > 0.6 ? 2 : 1;
          for (let dz = 0; dz < tall; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) list.push([rx + dx + ry + dy + z0 + dz, rx + dx, ry + dy, z0 + dz, it.color]);
          if (CO.hash2(gx, gy, seed + r * 11) > 0.5) list.push([rx + ry + z0 + tall, rx, ry, z0 + tall, it.accent || it.color]);
        }
      } else if (!Bo.lake(gx, gy) && CO.hash2(gx, gy, seed + 99) > 0.94) {          // snow drifts and ice blocks
        const rx = i * 8 + 2 + Math.floor(CO.hash2(gx, gy, seed + 7) * 3), ry = j * 8 + 2 + Math.floor(CO.hash2(gx, gy, seed + 8) * 3);
        const c = CO.hash2(gx, gy, seed + 9) > 0.5 ? '#eef6fc' : P.boulder;
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) list.push([rx + dx + ry + dy + z0, rx + dx, ry + dy, z0, c]);
      }
    }
    list.sort(function (a, b) { return a[0] - b[0] || a[3] - b[3]; });
    for (let i = 0; i < list.length; i++) paintVoxel(buf, w, list[i][1], list[i][2], list[i][3], list[i][4], ox, oy);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), id = g.createImageData(w, h);
    new Uint32Array(id.data.buffer).set(buf);
    g.putImageData(id, 0, 0);
    return { c: c, ox: ox, oy: oy, w: w, h: h };
  }
  V.clear = function () { cache.clear(); };
})(window.CO = window.CO || {});
