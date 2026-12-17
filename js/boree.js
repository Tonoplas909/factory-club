/*
 * boree.js — what is special about Borée, the ice moon (planet 3).
 *
 * Terrain: three levels (valley 0, slopes 1, plateau 2), crevasses where nothing can be built, and frozen
 * lakes (world.terr: bits 0-1 the level, 3 = crevasse; bit 2 a frozen lake). A ring-shaped crevasse cuts
 * the far lands off: platinum and heavy ice only lie beyond it.
 *
 * Gravity: items never go up by themselves (slides only slide down or flat, nothing hands an item to a
 * higher cell but a lift); brine (a liquid) only reaches what is not higher than the pumps and Archimedes
 * screws of its network (fluid.js).
 *
 * Heat: vents and clathrate burners give heat units, carried by heat pipes to the machines touching them
 * (and on along rows of heated machines). Every hot building melts the open slides within `def.hot` cells
 * and keeps cold machines from working within `def.hot + 1`.
 *
 * Storms: every STORM_EVERY seconds a blizzard of STORM_LEN seconds stops cable cars, airships and crawlers
 * and slows open slides down. Perishable items melt on open slides. Heavy items: no noria, 4 places in a
 * cable car, they break the ice of frozen lakes.
 */
(function (CO) {
  'use strict';
  const world = CO.world, W = CO.MAP_W, H = CO.MAP_H, DX = CO.DX, DY = CO.DY, ITEMS = CO.ITEMS;
  const B = CO.boree = {
    LEVEL_Z: 0.5,                        // height of one level (tiles, for the isometric view)
    STORM_EVERY: 300, STORM_LEN: 40, STORM_WARN: 20, STEAM_LOSS: 0.05, FUEL_CAP: 10,
    storm: false, heatNets: [], field: new Uint8Array(W * H), melted: new Set()
  };
  let fieldVer = -1, heatVer = -1, warned = false, ringR = function () { return 1e9; };

  B.active = function () { return !!CO.planet(world.planet).relief; };
  /** Level (0..2) of a cell; 0 off the map, on other planets and in crevasses. */
  B.level = function (x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    const t = world.terr[y * W + x] & 3;
    return t === 3 ? 0 : t;
  };
  B.crevasse = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H && (world.terr[y * W + x] & 3) === 3; };
  B.lake = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H && (world.terr[y * W + x] & 4) !== 0; };
  /** Height of a building or a point in the isometric view (tiles). */
  B.z = function (b) { return b && world.terr ? B.level(b.x, b.y) * B.LEVEL_Z : 0; };
  B.zAt = function (x, y) { return B.level(Math.floor(x), Math.floor(y)) * B.LEVEL_Z; };
  B.heavy = function (item) { return !!(ITEMS[item] && ITEMS[item].heavy); };
  /** Is (x, y) beyond the great crevasse? */
  B.beyond = function (x, y) { return Math.hypot(x - CO.MAP_CX, y - CO.MAP_CY) > ringR(x, y); };

  // ---------------------------------------------------------------- terrain
  function setLevel(i, lv) { if ((world.terr[i] & 3) !== 3) world.terr[i] = (world.terr[i] & 4) | lv; }
  B.generate = function (seed) {
    const ore = world.ore, terr = world.terr, cx = CO.MAP_CX, cy = CO.MAP_CY;
    ore.fill(0); terr.fill(0); world.oreRev = (world.oreRev || 0) + 1;
    const id = function (name) { return CO.ORE_IDS.indexOf(name); };
    const rnd = CO.rng(seed * 4241 + 17);
    const r0 = 72 + rnd() * 6, pa = rnd() * 6.28, pb = rnd() * 6.28;
    ringR = function (x, y) { const a = Math.atan2(y - cy, x - cx); return r0 + 7 * Math.sin(3 * a + pa) + 4 * Math.sin(5 * a + pb); };
    // levels: smooth noise, pressed down into a valley around the Port
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - cx, y - cy);
      let n = CO.vnoise(x * 0.018, y * 0.018, seed + 101) * 0.65 + CO.vnoise(x * 0.05, y * 0.05, seed + 202) * 0.35;
      n -= Math.max(0, (34 - d) / 34) * 0.5;
      terr[y * W + x] = n < 0.44 ? 0 : n < 0.6 ? 1 : 2;
    }
    // a terrace inside the land owned at the start, with magnesite on top: the first slide goes down from it
    const ta = rnd() * 6.28, tx = cx + Math.cos(ta) * 15, ty = cy + Math.sin(ta) * 13;
    for (let y = Math.floor(ty - 10); y <= ty + 10; y++) for (let x = Math.floor(tx - 10); x <= tx + 10; x++) {
      if (!world.inBounds(x, y)) continue;
      const d = Math.hypot(x - tx, y - ty) + (CO.vnoise(x * 0.3, y * 0.3, seed + 7) - 0.5) * 2;
      if (d < 7.5) terr[y * W + x] = 1;
    }
    // the great crevasse: a ring around the start, about 75 cells away
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - cx, y - cy), w = 2.6 + CO.vnoise(x * 0.1, y * 0.1, seed + 303) * 0.9;
      if (Math.abs(d - ringR(x, y)) < w) terr[y * W + x] = 3;
    }
    // smaller crevasses, wandering lines away from the start
    for (let n = 0; n < 9; n++) {
      let x = 8 + rnd() * (W - 16), y = 8 + rnd() * (H - 16), a = rnd() * 6.28;
      if (Math.hypot(x - cx, y - cy) < 34) continue;
      const len = 20 + Math.floor(rnd() * 40);
      for (let k = 0; k < len; k++) {
        a += (rnd() - 0.5) * 0.6; x += Math.cos(a); y += Math.sin(a);
        if (!world.inBounds(Math.floor(x), Math.floor(y)) || Math.hypot(x - cx, y - cy) < 30) break;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i * i + j * j <= 1 && world.inBounds(Math.floor(x) + i, Math.floor(y) + j)) terr[(Math.floor(y) + j) * W + Math.floor(x) + i] = 3;
      }
    }
    // frozen lakes, down in the valleys
    for (let n = 0; n < 34; n++) {
      const lx = 8 + rnd() * (W - 16), ly = 8 + rnd() * (H - 16), r = 4 + rnd() * 5;
      if (Math.hypot(lx - cx, ly - cy) < 28) continue;
      for (let y = Math.floor(ly - r - 2); y <= ly + r + 2; y++) for (let x = Math.floor(lx - r - 2); x <= lx + r + 2; x++) {
        if (!world.inBounds(x, y)) continue;
        const i = y * W + x, d = Math.hypot(x - lx, y - ly) + (CO.vnoise(x * 0.4, y * 0.4, seed + n) - 0.5) * 2.2;
        if (d < r && (terr[i] & 3) === 0) terr[i] |= 4;
      }
    }
    // ores. [ore, radius, distance to the Port] around the start, then [ore, count, rmin, rmax, dmin, level wanted, beyond the ring]
    const placed = [];
    const ok = function (px, py, r, beyond) {
      const d = Math.hypot(px - cx, py - cy), R = ringR(px, py);
      if (beyond ? d < R + r + 4 : Math.abs(d - R) < r + 4) return false;
      for (let q = 0; q < placed.length; q++) if (Math.hypot(px - placed[q][0], py - placed[q][1]) < r + placed[q][2] + 3) return false;
      return true;
    };
    placed.push([tx, ty, 6]);
    world.stamp(id('magnesite'), tx, ty, 3.4, Math.floor(rnd() * 1000), 0, 0);
    // the first ores, evenly around the Port (the terrace takes one of the seven places): always within the start land
    const start = [['ice', 4], ['graphite', 3.4], ['clathrate', 3.2], ['brine', 3.6], ['vent', 2.4], ['bauxite', 3.4]];
    for (let i = 0; i < start.length; i++) {
      const a = ta + (i + 1) / 7 * Math.PI * 2 + (rnd() - 0.5) * 0.25, d = 14 + rnd() * 2.5, r = start[i][1] + rnd() * 0.4;
      const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
      for (let y = Math.floor(py - r - 2); y <= py + r + 2; y++) for (let x = Math.floor(px - r - 2); x <= px + r + 2; x++) if (world.inBounds(x, y)) terr[y * W + x] = 0;
      placed.push([px, py, r]);
      world.stamp(id(start[i][0]), px, py, r, Math.floor(rnd() * 1000), 0, 0);
    }
    const spread = [['ice', 70, 4, 8, 26, -1, false], ['graphite', 40, 3.2, 6, 26, -1, false], ['clathrate', 40, 3, 5.5, 26, -1, false],
      ['magnesite', 40, 3.2, 6, 26, -1, false], ['bauxite', 36, 3.2, 6, 30, -1, false], ['brine', 30, 3, 6, 28, 0, false], ['vent', 26, 1.8, 2.8, 26, -1, false],
      ['helium', 22, 2.2, 3.5, 30, 2, false], ['w_ore', 40, 3.2, 6, 40, 2, false], ['pt_ore', 30, 3, 5, 0, -1, true], ['heavy_ice', 26, 3, 5, 0, -1, true],
      ['vent', 10, 1.8, 2.6, 0, -1, true], ['brine', 8, 3, 5, 0, 0, true]];
    for (let k = 0; k < spread.length; k++) {
      const e = spread[k], o = id(e[0]);
      for (let n = 0; n < e[1]; n++) {
        for (let tries = 0; tries < 300; tries++) {
          const r = e[2] + rnd() * (e[3] - e[2]), px = 8 + rnd() * (W - 16), py = 8 + rnd() * (H - 16);
          if (Math.hypot(px - cx, py - cy) < e[4]) continue;
          if (e[5] >= 0 && (terr[Math.floor(py) * W + Math.floor(px)] & 3) !== e[5]) continue;
          if (!ok(px, py, r, e[6])) continue;
          placed.push([px, py, r]);
          world.stamp(o, px, py, r, Math.floor(rnd() * 1000), 0, 0);
          break;
        }
      }
    }
    for (let i = 0; i < W * H; i++) if ((terr[i] & 3) === 3) ore[i] = 0;
    // the Port stands on flat valley ground
    for (let y = cy - 6; y < cy + 6; y++) for (let x = cx - 6; x < cx + 6; x++) { terr[y * W + x] = 0; ore[y * W + x] = 0; }
    fieldVer = -1; heatVer = -1;
  };

  // ------------------------------------------------------------ placement
  /** Why `def` cannot stand at (x, y) facing `dir` on Borée ('' when it can). */
  B.check = function (def, x, y, dir) {
    if (!B.active()) return '';
    let lv = -1, flat = true;
    for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) {
      if (B.crevasse(x + i, y + j)) return 'Une crevasse : rien ne s’y construit';
      const l = B.level(x + i, y + j);
      if (lv < 0) lv = l; else if (l !== lv) flat = false;
    }
    if (!flat) return 'Le terrain doit être plat (un seul niveau)';
    if (def.kind === 'belt') {
      const ox = x + DX[dir], oy = y + DY[dir];
      if (world.inBounds(ox, oy) && !B.crevasse(ox, oy)) {
        const lo = B.level(ox, oy);
        if (def.lift && lo > lv + 1) return 'Un monte-charge ne monte que d’un niveau à la fois';
        if (!def.lift && lo > lv) return 'Une glissière ne monte pas : pose un monte-charge ou une noria';
      }
    }
    if (def.vent) {
      let n = 0;
      for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) if (CO.ORE_IDS[world.oreAt(x + i, y + j)] === 'vent') n++;
      if (!n) return 'Doit couvrir une fumerolle';
    }
    if (def.dump) {
      let near = false;
      for (let d = 0; d < 4; d++) if (B.crevasse(x + DX[d], y + DY[d])) near = true;
      if (!near) return 'Doit toucher une crevasse';
    }
    return '';
  };
  /** May `src` hand an item to `t`? Never to a higher building, except from a lift. */
  B.canPass = function (src, t) {
    return !src || src.def.lift || B.level(t.x, t.y) <= B.level(src.x, src.y);
  };

  // ------------------------------------------------------------------ heat
  function isSlide(o) { return !!o && o.kind === 'belt' && !!o.def.slide && !o.site; }
  /**
   * Cells around the hot buildings: 2 = an open slide melts there, 1 = too warm for a cold machine. A hot
   * building has insulated ports: the slides that lead into it, and those that carry its output away, do
   * not melt (followed along the line up to `hot` pieces); a slide that only passes by melts (B.melted).
   */
  /** Where a slide, a router or a crossing may hand its items on. */
  function nexts(o) {
    const at = function (d) { return world.at(o.x + DX[d], o.y + DY[d]); };
    if (o.kind === 'belt') return [at(o.dir)];
    if (o.kind === 'router') return [at(o.dir), at((o.dir + 3) & 3), at((o.dir + 1) & 3)];
    return [at(0), at(1), at(2), at(3)];
  }
  function splits(o) { return !!o && !o.site && (o.kind === 'router' || o.kind === 'junction'); }
  /** Marks in `out` the first `left` slides of an output line starting at `o` (through routers and crossings). */
  function carry(o, left, out, guard) {
    if (guard <= 0 || (!isSlide(o) && !splits(o))) return;
    if (isSlide(o)) { if (left <= 0) return; out.add(o); left--; }
    const nx = nexts(o);
    for (let i = 0; i < nx.length; i++) if (nx[i] && nx[i] !== o && !out.has(nx[i])) carry(nx[i], left, out, guard - 1);
  }
  /** Does the line from slide `o` lead into `b` within `left` more slides (through routers and crossings)? */
  function feeds(o, b, left, guard) {
    const nx = nexts(o);
    if (nx.indexOf(b) >= 0) return true;
    if (guard <= 0) return false;
    for (let i = 0; i < nx.length; i++) {
      const n = nx[i];
      if (n === o) continue;
      if (isSlide(n) ? left > 0 && feeds(n, b, left - 1, guard - 1) : splits(n) && feeds(n, b, left, guard - 1)) return true;
    }
    return false;
  }
  function rebuildField() {
    fieldVer = world.version;
    const f = B.field, list = world.list, melted = B.melted;
    f.fill(0); melted.clear();
    for (let n = 0; n < list.length; n++) {
      const b = list[n], hot = b.def.hot;
      if (!hot || b.site) continue;
      const r = hot + 1, out = new Set();
      if (!b.def.nodir && b.fc) for (let i = 0; i < b.fc.length; i += 2) carry(world.at(b.fc[i], b.fc[i + 1]), hot, out, 8);   // its output lines
      for (let y = b.y - r; y < b.y + b.h + r; y++) for (let x = b.x - r; x < b.x + b.w + r; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const dx = Math.max(b.x - x, 0, x - (b.x + b.w - 1)), dy = Math.max(b.y - y, 0, y - (b.y + b.h - 1));
        const near = Math.max(dx, dy) <= hot, i = y * W + x;
        if ((near ? 2 : 1) > f[i]) f[i] = near ? 2 : 1;
        if (!near) continue;
        const s = world.at(x, y);
        if (!isSlide(s) || s.def.insulated || out.has(s)) continue;
        if (!feeds(s, b, hot, 8)) melted.add(s);                                  // (a line leading into it does not)
      }
    }
  }
  function field() { if (fieldVer !== world.version) rebuildField(); return B.field; }
  B.melts = function (x, y) { return B.active() && x >= 0 && y >= 0 && x < W && y < H && field()[y * W + x] === 2; };
  B.warm = function (x, y) { return B.active() && x >= 0 && y >= 0 && x < W && y < H && field()[y * W + x] >= 1; };
  /** Is any cell of building (or footprint) `b` too warm for a cold machine? */
  B.warmOver = function (b) {
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) if (B.warm(b.x + i, b.y + j)) return true;
    return false;
  };
  /** Does the straight line between the centres of `a` and `t` cross a warm cell? (hydrogen airships) */
  B.lineWarm = function (a, t) {
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = t.x + t.w / 2, by = t.y + t.h / 2, n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    for (let k = 0; k <= n; k++) { const x = Math.floor(ax + (bx - ax) * k / n), y = Math.floor(ay + (by - ay) * k / n); if (B.warm(x, y)) return true; }
    return false;
  };
  /** Does the straight line between two buildings cross a crevasse? (crawlers drive on the ground) */
  B.lineCrevasse = function (a, t) {
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = t.x + t.w / 2, by = t.y + t.h / 2, n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    for (let k = 0; k <= n; k++) if (B.crevasse(Math.floor(ax + (bx - ax) * k / n), Math.floor(ay + (by - ay) * k / n))) return true;
    return false;
  };

  /** Calls fn(n, d) for every cell around `b`, `d` being the side of `b` it lies on. */
  function sides(b, fn) {
    for (let i = 0; i < b.w; i++) { fn(world.at(b.x + i, b.y - 1), 3); fn(world.at(b.x + i, b.y + b.h), 1); }
    for (let j = 0; j < b.h; j++) { fn(world.at(b.x - 1, b.y + j), 2); fn(world.at(b.x + b.w, b.y + j), 0); }
  }
  function isNode(b) { return !!b && !b.site && (b.kind === 'heat_src' || b.kind === 'heatpipe'); }
  function isCons(b) { return !!b && !b.site && !!b.def.heat; }
  /** Does heat leave node `b` by its side `d`? (an underground heat pipe: by its back only) */
  function hopen(b, d) { return !b.def.under || d === ((b.dir + 2) & 3); }
  /** Heat networks: sources and heat pipes joined by their sides (an underground pair by its two ends), the heated machines
   *  touching them. A row of touching heated machines joins the networks it touches. */
  function rebuildHeat() {
    heatVer = world.version;
    const list = world.list, nets = [];
    for (let i = 0; i < list.length; i++) { list[i].hnet = null; }
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!isNode(s) || s.hnet) continue;
      const net = { id: nets.length, srcs: [], pipes: [], cons: [], supply: 0, demand: 0, sat: 0 };
      const stack = [s]; s.hnet = net;
      while (stack.length) {
        const b = stack.pop();
        (b.kind === 'heat_src' ? net.srcs : net.pipes).push(b);
        sides(b, function (n, d) { if (isNode(n) && !n.hnet && hopen(b, d) && hopen(n, (d + 2) & 3)) { n.hnet = net; stack.push(n); } });
        if (b.def.under) { const m = world.mate(b); if (isNode(m) && !m.hnet) { m.hnet = net; stack.push(m); } }
      }
      nets.push(net);
    }
    const inRow = new Set(), gone = new Set();
    for (let i = 0; i < list.length; i++) {
      if (!isCons(list[i]) || inRow.has(list[i])) continue;
      const row = [list[i]];
      let net = null;
      inRow.add(list[i]);
      for (let q = 0; q < row.length; q++) sides(row[q], function (n, d) {
        if (isCons(n)) { if (!inRow.has(n)) { inRow.add(n); row.push(n); } return; }
        if (!isNode(n) || !hopen(n, (d + 2) & 3) || n.hnet === net) return;
        if (!net) { net = n.hnet; return; }
        const other = n.hnet;
        ['srcs', 'pipes', 'cons'].forEach(function (k) { other[k].forEach(function (b) { b.hnet = net; net[k].push(b); }); });
        gone.add(other);
      });
      if (net) row.forEach(function (c) { c.hnet = net; net.cons.push(c); });
    }
    B.heatNets = nets.filter(function (n) { return !gone.has(n); });
  }
  /** Heat a source can give right now. */
  function heatOf(s) {
    if (s.def.vent) return s.def.heatGen * (s.n || 0) / (s.w * s.h);
    if (s.def.gas) return CO.fluid.spareGas(s) > 0 ? s.def.heatGen : 0;   // the hydrogen flare
    return s.burn > 0 || s.fuel > 0 ? s.def.heatGen : 0;
  }
  B.heatOf = heatOf;
  /** A burner takes clathrate from slides, on any side. */
  B.fuelIn = function (s, item) {
    if (!s.def.fuel || item !== s.def.fuel || s.fuel >= B.FUEL_CAP) return false;
    s.fuel++;
    return true;
  };

  // ------------------------------------------------------------- transport
  /** Does open slide `b` melt? (near a hot building, neither leading into it nor carrying its output away) */
  B.slideMelts = function (b) { field(); return B.melted.has(b); };
  /** Speed factor of a slide or a lift this tick (0: melted or out of steam). */
  B.beltFactor = function (b, dt) {
    const d = b.def;
    if (d.slide) {
      if (!d.insulated && B.slideMelts(b)) { b.melted = true; return 0; }
      b.melted = false;
      if (b.slopeVer !== world.version) {
        b.slopeVer = world.version;
        b.down = B.level(b.x + DX[b.dir], b.y + DY[b.dir]) < B.level(b.x, b.y);
      }
      return (b.down ? 2.5 : 1) * (B.storm && !d.covered ? 0.5 : 1);
    }
    if (d.lift) {                                   // steam only to climb, shared by the lifts that touch each other
      if (b.slopeVer !== world.version) {
        b.slopeVer = world.version;
        b.climb = B.level(b.x + DX[b.dir], b.y + DY[b.dir]) > B.level(b.x, b.y);
      }
      if (!b.items.length || !b.climb) { b.nosteam = false; return 1; }
      const g = B.liftGroup(b), need = d.steam * CO.lvlSpeed(b) * dt, got = CO.fluid.take(g, 'steam', need), f = need > 0 ? got / need : 1;   // a faster level burns more
      b.nosteam = f < 0.999;
      return f;
    }
    return 1;
  };
  /**
   * Lifts (monte-charges and norias) that touch each other pass the steam on: one pipe on any of them feeds the
   * whole group. Returns {fnets, n, x, y}: every pipe network touching a lift of the group (for CO.fluid.take).
   */
  let liftVer = -1;
  B.liftGroup = function (b) {
    if (liftVer !== world.version || !b.lgroup) {
      if (liftVer !== world.version) { liftVer = world.version; for (let i = 0; i < world.list.length; i++) world.list[i].lgroup = null; }
      const isLift = function (o) { return !!o && o.kind === 'belt' && !!o.def.lift && !o.site; };
      const g = { fnets: [], n: 0, x: b.x, y: b.y }, stack = [b];
      b.lgroup = g;
      while (stack.length) {
        const o = stack.pop();
        g.n++;
        (o.fnets || []).forEach(function (net) { if (g.fnets.indexOf(net) < 0) g.fnets.push(net); });
        for (let k = 0; k < 4; k++) { const n = world.at(o.x + DX[k], o.y + DY[k]); if (isLift(n) && !n.lgroup) { n.lgroup = g; stack.push(n); } }
      }
    }
    return b.lgroup;
  };
  /** The ramp that throws into landing `b` (null when none). */
  B.rampInto = function (b) {
    for (let k = 1; k <= 5; k++) {
      const n = world.at(b.x - DX[b.dir] * k, b.y - DY[b.dir] * k);
      if (n && n.kind === 'tunnel_in' && n.dir === b.dir) return CO.sim.findExit(n) === b ? n : null;
    }
    return null;
  };
  /** Why ramp `b` reaches no landing: 'high' (it is higher), 'dir' (turned another way), 'far', 'mid' (another ramp in between) or 'none'. */
  B.rampWhy = function (b) {
    for (let k = 1; k <= 12; k++) {
      const n = world.at(b.x + DX[b.dir] * k, b.y + DY[b.dir] * k);
      if (!n) continue;
      if (n.kind === 'tunnel_in' && n.dir === b.dir) return k <= 5 ? 'mid' : 'none';
      if (n.kind !== 'tunnel_out') continue;
      if (n.dir !== b.dir) { if (k <= 5) return 'dir'; continue; }
      return k > 5 ? 'far' : 'high';
    }
    return 'none';
  };
  /** May `item` enter slide or lift `b`? (no heavy item on a noria, nor on an open frozen lake) */
  B.beltTakes = function (b, item) {
    if (!B.heavy(item)) return true;
    if (b.def.lightOnly) return false;
    return !(b.def.slide && !b.def.reinforced && B.lake(b.x, b.y));
  };
  /** Rail path between two stations: {len (cost, levels climbed count triple), cells} or null. */
  B.railPath = function (a, t) {
    if (a._rp && a._rp.ver === world.version && a._rp.t === t) return a._rp.path;
    const start = [], goal = new Set(), seen = new Map();
    sides(a, function (n) { if (n && n.kind === 'rail' && !n.site && start.indexOf(n) < 0) start.push(n); });
    sides(t, function (n) { if (n && n.kind === 'rail' && !n.site) goal.add(n); });
    let found = null;
    const queue = [];
    for (let i = 0; i < start.length; i++) { seen.set(start[i], null); queue.push(start[i]); }
    for (let qi = 0; qi < queue.length && !found; qi++) {
      const r = queue[qi];
      if (goal.has(r)) { found = r; break; }
      for (let d = 0; d < 4; d++) {
        const n = world.at(r.x + DX[d], r.y + DY[d]);
        if (n && n.kind === 'rail' && !n.site && !seen.has(n)) { seen.set(n, r); queue.push(n); }
      }
    }
    let path = null;
    if (found) {
      const cells = [];
      for (let r = found; r; r = seen.get(r)) cells.push({ x: r.x + 0.5, y: r.y + 0.5 });
      cells.reverse();
      let len = 2;
      for (let i = 1; i < cells.length; i++) len += 1 + 3 * Math.abs(B.level(Math.floor(cells[i].x), Math.floor(cells[i].y)) - B.level(Math.floor(cells[i - 1].x), Math.floor(cells[i - 1].y)));
      cells.unshift({ x: a.x + a.w / 2, y: a.y + a.h / 2 }); cells.push({ x: t.x + t.w / 2, y: t.y + t.h / 2 });
      path = { len: len, cells: cells };
    }
    a._rp = { ver: world.version, t: t, path: path };
    return path;
  };
  /** Point at fraction `k` (0..1) of a rail path, for the renderers. */
  B.pathPoint = function (p, k) {
    const c = p.cells, n = c.length - 1;
    if (n <= 0) return c[0];
    const f = Math.max(0, Math.min(1, k)) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
    return { x: c[i].x + (c[i + 1].x - c[i].x) * u, y: c[i].y + (c[i + 1].y - c[i].y) * u };
  };
  /** Weight of `items` in a cable car (a heavy item takes 4 places). */
  B.weight = function (item) { return B.heavy(item) ? 4 : 1; };

  // --------------------------------------------------------------- storms
  /** {on, left}: storm under way (seconds left) or the next one (seconds to wait). */
  B.stormInfo = function () {
    const t = CO.state.time % B.STORM_EVERY, start = B.STORM_EVERY - B.STORM_LEN;
    return t >= start ? { on: true, left: B.STORM_EVERY - t } : { on: false, left: start - t };
  };

  // ---------------------------------------------------------------- update
  B.update = function (dt) {
    if (!B.active()) { B.storm = false; B.heatNets = []; heatVer = -1; return; }
    const s = B.stormInfo();
    const lines = function () { return world.list.some(function (b) { return !b.site && (b.def.storm || b.def.ground); }); };
    if (!s.on && s.left <= B.STORM_WARN && !warned) { warned = true; if (lines()) CO.emit('toast', 'Tempête dans ' + Math.ceil(s.left) + ' s : téléphériques, dirigeables et chenillettes vont s’arrêter.', 'warn'); }
    if (s.on !== B.storm) {
      B.storm = s.on;
      if (s.on) CO.emit('toast', 'Tempête de neige (40 s) : les glissières à découvert vont deux fois moins vite.', 'warn');
      else { warned = false; if (lines()) CO.emit('toast', 'La tempête est passée.', 'good'); }
    }
    if (heatVer !== world.version) rebuildHeat();
    const nets = B.heatNets;
    for (let n = 0; n < nets.length; n++) {
      const net = nets[n];
      let supply = 0, demand = 0;
      for (let i = 0; i < net.srcs.length; i++) supply += heatOf(net.srcs[i]);
      for (let i = 0; i < net.cons.length; i++) { const c = net.cons[i]; if (c.wants && !c.paused) demand += c.def.heat * CO.lvlPower(c); }
      net.supply = supply; net.demand = demand;
      net.sat = supply <= 0 ? 0 : demand <= 0 ? 1 : Math.min(1, supply / demand);
      const load = supply > 0 ? Math.min(1, demand / supply) : 0;
      for (let i = 0; i < net.srcs.length; i++) {
        const g = net.srcs[i];
        if (g.def.vent) { g.status = !g.n ? 'idle' : load > 0 ? 'work' : 'idle'; continue; }
        if (g.def.gas) continue;                     // the flare burns on its own, see below
        if (g.burn <= 0 && g.fuel <= 0) { g.status = 'nofuel'; continue; }
        if (load <= 0) { g.status = 'idle'; continue; }
        if (g.burn <= 0) { g.fuel--; g.burn += g.def.burn; CO.sim.countUsed(g.def.fuel, 1); }
        g.burn = Math.max(0, g.burn - dt * load);
        g.status = 'work';
      }
    }
    // hydrogen flares burn what reaches them, heat wanted or not, but leave some to the machines on their pipes
    const list0 = world.list;
    for (let i = 0; i < list0.length; i++) {
      const g = list0[i];
      if (g.kind !== 'heat_src' || !g.def.gas || g.site) continue;
      const got = CO.fluid.burnGas(g, g.def.gasUse * dt);
      g.status = got > 0 ? 'work' : CO.fluid.amount(g, g.def.gas) > 0 ? 'spare' : 'nofuel';
      if (got > 0) CO.sim.countUsed(g.def.gas, got);
    }
    // final speed of every heated or cold building: electricity (power.js) × heat × not too warm
    const list = world.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i], d = b.def;
      if (b.site || (!d.heat && !d.cold)) continue;
      let pw = d.power ? (b.pw || 0) : 1;
      b.noheat = false; b.toowarm = false;
      if (d.heat) { const h = b.hnet ? b.hnet.sat : 0; if (h <= 0) b.noheat = true; pw *= h; }
      if (d.cold && B.warmOver(b)) { b.toowarm = true; pw = 0; }
      b.pw = pw;
    }
    // steam cools down in long open pipes
    const F = CO.fluid.nets;
    for (let n = 0; n < F.length; n++) {
      const net = F[n];
      if (!(net.c.steam > 0)) continue;
      let open = 0;
      for (let i = 0; i < net.parts.length; i++) if (net.parts[i].kind === 'pipe' && !net.parts[i].def.insulated) open++;
      net.c.steam -= open * B.STEAM_LOSS * dt;
      if (net.c.steam <= 1e-6) delete net.c.steam;
    }
  };
  CO.on('loaded', function () { fieldVer = -1; heatVer = -1; B.storm = false; warned = false; });
})(window.CO = window.CO || {});
