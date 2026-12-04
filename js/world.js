/*
 * world.js — the strict grid: ore layer, building storage, placement rules,
 * map generation and (de)serialisation of the factory.
 *
 * A building occupies w×h cells starting at its top-left (x, y). `cells[]`
 * stores a reference to the building in every cell it covers, so lookups are O(1).
 */
(function (CO) {
  'use strict';
  const W = CO.MAP_W, H = CO.MAP_H, DX = CO.DX, DY = CO.DY, BUILDINGS = CO.BUILDINGS;

  // Logistics pieces that a bigger building may simply be built over.
  const REPLACEABLE = { belt: true, tunnel_in: true, tunnel_out: true, router: true, junction: true, ktube: true, rail: true, heatpipe: true };

  const world = CO.world = {
    W: W, H: H,
    cells: new Array(W * H).fill(null),
    ore: new Uint8Array(W * H),
    terr: new Uint8Array(W * H),   // Borée: level (bits 0-1, 3 = crevasse) and frozen lake (bit 2), see boree.js
    list: [],          // every building, iterated by the simulation
    nextId: 1,
    version: 0,        // bumped on every structural change (invalidates cached links)
    seed: 1,
    port: null,
    planet: 0,         // planet this map belongs to (see reset)

    inBounds: function (x, y) { return x >= 0 && y >= 0 && x < W && y < H; },
    at: function (x, y) { return (x >= 0 && y >= 0 && x < W && y < H) ? this.cells[y * W + x] : null; },
    oreAt: function (x, y) { return this.inBounds(x, y) ? this.ore[y * W + x] : 0; },

    /** Remove everything, regenerate ore patches from `seed` and drop the station port. */
    sites: [],         // buildings waiting for (or under) construction, see makeSite

    /** `planet`: index in CO.PLANETS (the Terre keeps the game seed itself, so its map never changes). */
    reset: function (seed, planet) {
      this.cells.fill(null); this.list.length = 0; this.sites.length = 0; this.nextId = 1; this.version++;
      this.planet = planet || 0;
      this.seed = this.planet ? (seed * 31 + 7919 * this.planet) % 2147483647 : seed;
      this.terr.fill(0);
      if (this.planet === 1) this.generateKeora(this.seed); else if (this.planet === 2) this.generateSylve(this.seed);
      else if (this.planet === 3) CO.boree.generate(this.seed); else this.generateOre(seed);
      this.port = this.create(CO.planet(this.planet).port, CO.MAP_CX - 2, CO.MAP_CY - 2, 0, null);
    },

    /**
     * Kéora: five small patches of the common ores around the Port (inside the land owned at the start),
     * then patches everywhere, bigger and richer far away; iridium and methane only far from the Port.
     */
    generateKeora: function (seed) {
      this.ore.fill(0); this.oreRev = (this.oreRev || 0) + 1;
      const id = function (name) { return CO.ORE_IDS.indexOf(name); };
      const rnd = CO.rng(seed * 7919 + 13), placed = [];
      const start = ['cobalt_ore', 'quartz', 'lithium_ore', 'sulfur', 'lava_rock'], a0 = rnd() * Math.PI * 2;
      for (let i = 0; i < start.length; i++) {
        const a = a0 + i / start.length * Math.PI * 2 + (rnd() - 0.5) * 0.4, d = 12 + rnd() * 5, r = 3.6 + rnd() * 0.8;
        const cx = CO.MAP_CX + Math.cos(a) * d, cy = CO.MAP_CY + Math.sin(a) * d;
        placed.push([cx, cy, r]);
        this.stamp(id(start[i]), cx, cy, r, Math.floor(rnd() * 1000), 0, 0);
      }
      // [ore, how many, min radius, max radius, min distance to the Port, max distance]
      const spread = [['ammonia', 1, 3.2, 4, 18, 26], ['cobalt_ore', 60, 3.4, 7.5, 26, 9999], ['quartz', 50, 3.4, 7, 26, 9999],
        ['lithium_ore', 50, 3.4, 7, 26, 9999], ['sulfur', 48, 3.2, 6.5, 26, 9999], ['lava_rock', 40, 3.2, 6.5, 26, 9999],
        ['iridium_ore', 50, 3.6, 6.5, 60, 9999], ['ammonia', 44, 3.5, 7.5, 32, 9999], ['methane', 34, 2.6, 4.2, 70, 9999]];
      for (let k = 0; k < spread.length; k++) {
        const e = spread[k], ore = id(e[0]);
        for (let n = 0; n < e[1]; n++) {
          for (let tries = 0; tries < 300; tries++) {
            const r = e[2] + rnd() * (e[3] - e[2]);
            const cx = 8 + rnd() * (W - 16), cy = 8 + rnd() * (H - 16), d = Math.hypot(cx - CO.MAP_CX, cy - CO.MAP_CY);
            if (d < e[4] || d > e[5]) continue;
            let ok = true;
            for (let q = 0; q < placed.length && ok; q++) if (Math.hypot(cx - placed[q][0], cy - placed[q][1]) < r + placed[q][2] + 3) ok = false;
            if (!ok) continue;
            placed.push([cx, cy, r]);
            this.stamp(ore, cx, cy, r, Math.floor(rnd() * 1000), 0, 0);
            break;
          }
        }
      }
      for (let y = CO.MAP_CY - 4; y < CO.MAP_CY + 4; y++) for (let x = CO.MAP_CX - 4; x < CO.MAP_CX + 4; x++) this.ore[y * W + x] = 0;
    },

    /**
     * Sylve: a forest, stone, clay and a lake around the Port (inside the land owned at the start), then big
     * forests, rivers and lakes everywhere; copper and bog iron further, gold far away.
     */
    generateSylve: function (seed) {
      this.ore.fill(0); this.oreRev = (this.oreRev || 0) + 1;
      const id = function (name) { return CO.ORE_IDS.indexOf(name); };
      const rnd = CO.rng(seed * 6007 + 29), placed = [];
      const start = [['wood', 4.6], ['stone_s', 3.6], ['clay', 3.4], ['fresh_water', 3.8], ['wood', 3.8]], a0 = rnd() * Math.PI * 2;
      for (let i = 0; i < start.length; i++) {
        const a = a0 + i / start.length * Math.PI * 2 + (rnd() - 0.5) * 0.4, d = 12 + rnd() * 5, r = start[i][1] + rnd() * 0.6;
        const cx = CO.MAP_CX + Math.cos(a) * d, cy = CO.MAP_CY + Math.sin(a) * d;
        placed.push([cx, cy, r]);
        this.stamp(id(start[i][0]), cx, cy, r, Math.floor(rnd() * 1000), 0, 0);
      }
      // rivers: chains of small lakes along a wandering line
      for (let n = 0; n < 7; n++) {
        let x = 8 + rnd() * (W - 16), y = 8 + rnd() * (H - 16), a = rnd() * Math.PI * 2;
        if (Math.hypot(x - CO.MAP_CX, y - CO.MAP_CY) < 40) continue;
        const len = 30 + Math.floor(rnd() * 50);
        for (let k = 0; k < len; k++) {
          a += (rnd() - 0.5) * 0.5; x += Math.cos(a) * 1.5; y += Math.sin(a) * 1.5;
          if (!this.inBounds(Math.floor(x), Math.floor(y)) || Math.hypot(x - CO.MAP_CX, y - CO.MAP_CY) < 30) break;
          this.stamp(id('fresh_water'), x, y, 1.6 + rnd() * 0.8, Math.floor(rnd() * 1000), 0, 0);
        }
      }
      // [ore, how many, min radius, max radius, min distance to the Port, max distance]
      const spread = [['wood', 90, 4, 9, 26, 9999], ['stone_s', 50, 3.2, 6.5, 26, 9999], ['clay', 40, 3.2, 6, 26, 9999],
        ['fresh_water', 40, 3, 7, 28, 9999], ['copper_s', 40, 3.2, 6, 36, 9999], ['bog_iron', 40, 3.2, 6, 40, 9999], ['gold', 30, 3, 5, 80, 9999]];
      for (let k = 0; k < spread.length; k++) {
        const e = spread[k], ore = id(e[0]);
        for (let n = 0; n < e[1]; n++) {
          for (let tries = 0; tries < 300; tries++) {
            const r = e[2] + rnd() * (e[3] - e[2]);
            const cx = 8 + rnd() * (W - 16), cy = 8 + rnd() * (H - 16), d = Math.hypot(cx - CO.MAP_CX, cy - CO.MAP_CY);
            if (d < e[4] || d > e[5]) continue;
            let ok = true;
            for (let q = 0; q < placed.length && ok; q++) if (Math.hypot(cx - placed[q][0], cy - placed[q][1]) < r + placed[q][2] + 3) ok = false;
            if (!ok) continue;
            placed.push([cx, cy, r]);
            this.stamp(ore, cx, cy, r, Math.floor(rnd() * 1000), 0, 0);
            break;
          }
        }
      }
      for (let y = CO.MAP_CY - 4; y < CO.MAP_CY + 4; y++) for (let x = CO.MAP_CX - 4; x < CO.MAP_CX + 4; x++) this.ore[y * W + x] = 0;
    },

    /** Remove titanium from the plots owned at the start (it must be bought; see state.js). */
    clearStartTitanium: function () {
      const land = CO.startLand();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (this.ore[y * W + x] === 6 && land[CO.plotOf(x, y)]) this.ore[y * W + x] = 0;
      }
      this.oreRev = (this.oreRev || 0) + 1;      // the terrain picture must be redrawn
    },

    /** Place ore patches around the map. Positions are jittered by the seed. */
    generateOre: function (seed) {
      this.ore.fill(0); this.oreRev = (this.oreRev || 0) + 1;
      const rnd = CO.rng(seed * 7919 + 13);
      const OX = CO.LEGACY_OX, OY = CO.LEGACY_OY;
      // [ore id, centre x, centre y, radius]
      const patches = [
        [1, 37, 25, 5.2], [2, 60, 40, 5.0], [3, 35, 41, 4.4], [5, 62, 23, 4.6], [4, 47, 12, 4.6],
        [1, 14, 14, 6.5], [2, 82, 50, 6.5], [4, 82, 12, 5.5], [5, 14, 50, 5.5], [3, 48, 54, 5.0],
        [1, 80, 30, 4.2], [2, 15, 32, 4.2],
        // titanium: far from the port (appended last so older patch layouts stay identical)
        [6, 27, 6, 4.4], [6, 90, 22, 4.4], [6, 68, 58, 4.2]
      ];
      const placed = [];                                   // [x, y, r] of every patch, to keep the extra ones apart
      for (let p = 0; p < patches.length; p++) {
        const pt = patches[p];
        const cx = pt[1] + OX + (rnd() - 0.5) * 3, cy = pt[2] + OY + (rnd() - 0.5) * 3, r = pt[3];
        const ns = Math.floor(rnd() * 1000);
        placed.push([cx, cy, r]);
        this.stamp(pt[0], cx, cy, r, ns, OX, OY);
      }
      // The extra, far-away patches that fill the big map: random but seeded, never touching each other
      // nor crowding the Port. [ore id, how many, min radius, max radius, min distance to the Port]
      // The 240×160 map's patches, drawn exactly as they were (same random sequence, same noise) and moved
      // to the centre of this map, so the ore under old saves does not move.
      const PX = CO.PREV_OX, PY = CO.PREV_OY;
      const rnd2 = CO.rng(seed * 104729 + 31);
      const extra = [[1, 16, 3.4, 6.4, 18], [2, 16, 3.4, 6.4, 18], [3, 12, 3.2, 5.6, 18], [4, 14, 3.2, 5.6, 22], [5, 12, 3.2, 5.6, 22], [6, 14, 3.4, 5.2, 50]];
      for (let k = 0; k < extra.length; k++) {
        const e = extra[k];
        for (let n = 0; n < e[1]; n++) {
          for (let tries = 0; tries < 300; tries++) {
            const r = e[2] + rnd2() * (e[3] - e[2]);
            const cx = 8 + rnd2() * (CO.PREV_W - 16) + PX, cy = 8 + rnd2() * (CO.PREV_H - 16) + PY;
            if (Math.hypot(cx - CO.MAP_CX, cy - CO.MAP_CY) < e[4]) continue;
            let ok = true;
            for (let q = 0; q < placed.length && ok; q++) if (Math.hypot(cx - placed[q][0], cy - placed[q][1]) < r + placed[q][2] + 4) ok = false;
            if (!ok) continue;
            placed.push([cx, cy, r]);
            this.stamp(e[0], cx, cy, r, Math.floor(rnd2() * 1000), PX, PY);
            break;
          }
        }
      }
      // The outer ring added with the 480×320 map: three times as many patches, bigger, titanium-rich.
      const rnd3 = CO.rng(seed * 7307 + 11);
      const outer = [[1, 48, 4, 7.5], [2, 48, 4, 7.5], [3, 36, 3.6, 6.5], [4, 40, 3.6, 6.5], [5, 34, 3.6, 6.5], [6, 52, 3.8, 6.5]];
      for (let k = 0; k < outer.length; k++) {
        const e = outer[k];
        for (let n = 0; n < e[1]; n++) {
          for (let tries = 0; tries < 300; tries++) {
            const r = e[2] + rnd3() * (e[3] - e[2]);
            const cx = 8 + rnd3() * (W - 16), cy = 8 + rnd3() * (H - 16);
            if (cx > PX - r - 2 && cx < PX + CO.PREV_W + r + 2 && cy > PY - r - 2 && cy < PY + CO.PREV_H + r + 2) continue;
            let ok = true;
            for (let q = 0; q < placed.length && ok; q++) if (Math.hypot(cx - placed[q][0], cy - placed[q][1]) < r + placed[q][2] + 4) ok = false;
            if (!ok) continue;
            placed.push([cx, cy, r]);
            this.stamp(e[0], cx, cy, r, Math.floor(rnd3() * 1000), 0, 0);
            break;
          }
        }
      }
      // Lakes and oil pools (appended last, only on empty cells: the ore above is unchanged). One small lake
      // near the Port for the first pumps; oil only far away.
      const rnd4 = CO.rng(seed * 48611 + 7);
      const fluids = [[7, 1, 3.2, 4.2, 14, 26], [7, 46, 3.5, 7.5, 30, 9999], [8, 34, 2.6, 4.2, 70, 9999]];
      for (let k = 0; k < fluids.length; k++) {
        const e = fluids[k];
        for (let n = 0; n < e[1]; n++) {
          for (let tries = 0; tries < 300; tries++) {
            const r = e[2] + rnd4() * (e[3] - e[2]);
            const cx = 8 + rnd4() * (W - 16), cy = 8 + rnd4() * (H - 16), d = Math.hypot(cx - CO.MAP_CX, cy - CO.MAP_CY);
            if (d < e[4] || d > e[5]) continue;
            let ok = true;
            for (let q = 0; q < placed.length && ok; q++) if (Math.hypot(cx - placed[q][0], cy - placed[q][1]) < r + placed[q][2] + 3) ok = false;
            if (!ok) continue;
            placed.push([cx, cy, r]);
            this.stamp(e[0], cx, cy, r, Math.floor(rnd4() * 1000), 0, 0);
            break;
          }
        }
      }
      // Keep the port area clean.
      for (let y = CO.MAP_CY - 4; y < CO.MAP_CY + 4; y++) for (let x = CO.MAP_CX - 4; x < CO.MAP_CX + 4; x++) this.ore[y * W + x] = 0;
    },

    /** Paint one noisy round ore patch (ore id, centre, radius). The noise is sampled relative to (ox, oy). */
    stamp: function (id, cx, cy, r, ns, ox, oy) {
      for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) {
        for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
          if (!this.inBounds(x, y)) continue;
          const d = Math.hypot(x - cx, y - cy);
          const n = CO.vnoise((x - ox) * 0.4, (y - oy) * 0.4, ns) * 2.4 - 1.2;
          if (d + n < r && this.ore[y * W + x] === 0) this.ore[y * W + x] = id;
        }
      }
    },

    /**
     * Dominant ore under a w×h footprint: {id, n (covered tiles of that ore)}. Lakes and oil pools are
     * ignored (drills), unless `only` names the one ore id to count (pumps).
     */
    /** Like countOre, but only among the ores of the list `ids` (Sylve's extractors each take their own). */
    countOreIn: function (x, y, w, h, ids) {
      let best = { id: 0, n: 0 };
      for (let i = 0; i < ids.length; i++) { const c = this.countOre(x, y, w, h, CO.ORE_IDS.indexOf(ids[i])); if (c.n > best.n) best = c; }
      return best;
    },
    countOre: function (x, y, w, h, only) {
      const c = new Array(CO.ORE_IDS.length).fill(0);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) c[this.oreAt(x + i, y + j)]++;
      let best = 0, bn = 0;
      for (let k = 1; k < c.length; k++) {
        if (only ? k !== only : CO.isFluidOre(k)) continue;
        if (c[k] > bn) { bn = c[k]; best = k; }
      }
      return { id: best, n: bn };
    },

    /**
     * Can `type` be placed at (x,y)? A 1×1 building may replace another 1×1 building
     * (e.g. re-laying belts), and any building may replace the logistics pieces it covers
     * (belts, tunnels, splitters/mergers): they are removed (and refunded) automatically.
     * Returns {ok, reason, replaces: [buildings], replace: first one, same}.
     */
    check: function (type, x, y, dir) {
      const def = BUILDINGS[type];
      if (!CO.onPlanet(def, this.planet)) return { ok: false, reason: 'N’existe pas sur ' + CO.planet(this.planet).name };
      const replaces = [];
      for (let j = 0; j < def.h; j++) {
        for (let i = 0; i < def.w; i++) {
          const cx = x + i, cy = y + j;
          if (!this.inBounds(cx, cy)) return { ok: false, reason: 'Hors de la carte' };
          if (!CO.ownsCell(cx, cy)) return { ok: false, reason: 'Terrain non acheté' };
          const o = this.cells[cy * W + cx];
          if (o) {
            const swappable = !o.def.fixed && o.w === 1 && o.h === 1 &&
              ((def.w === 1 && def.h === 1) || REPLACEABLE[o.kind]);
            if (!swappable) return { ok: false, reason: 'Emplacement occupé' };
            if (replaces.indexOf(o) < 0) replaces.push(o);
          }
        }
      }
      if (def.grass) {                                  // Sylve's fields: on plain grass only
        for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) if (this.oreAt(x + i, y + j)) return { ok: false, reason: 'Doit être posé sur de l’herbe' };
      } else if (def.kind === 'drill' && def.anywhere) { /* gatherers and wells: anywhere */ }
      else if (def.kind === 'drill' && def.fluidOre) {
        if (this.countOre(x, y, def.w, def.h, CO.ORE_IDS.indexOf(def.fluidOre)).n === 0) return { ok: false, reason: 'Doit couvrir ' + CO.ITEMS[def.fluidOre].where };
      } else if (def.kind === 'drill' && def.ores && !this.restoring) {   // (an old save keeps what it had)
        if (this.countOreIn(x, y, def.w, def.h, def.ores).n === 0) return { ok: false, reason: 'Doit couvrir : ' + def.ores.map(function (k) { return (CO.ITEMS[k].place || CO.ITEMS[k].name).toLowerCase(); }).join(', ') };
      } else if (def.kind === 'drill' && this.countOre(x, y, def.w, def.h).n === 0) return { ok: false, reason: 'Doit couvrir un gisement' };
      if (def.kind === 'pump' && this.countOre(x, y, def.w, def.h, CO.ORE_IDS.indexOf(def.fluid)).n === 0)
        return { ok: false, reason: 'Doit couvrir ' + CO.ITEMS[def.fluid].where };
      if (CO.boree && def.planet === 3 && !this.restoring) { const why = CO.boree.check(def, x, y, dir); if (why) return { ok: false, reason: why }; }
      const replace = replaces[0] || null;
      if (replaces.length === 1 && def.w === 1 && def.h === 1 && replace.type === type && (replace.dir === dir || def.nodir)) return { ok: false, same: true, reason: 'Déjà posé' };
      return { ok: true, replace: replace, replaces: replaces };
    },

    /** Create a building and register it in the grid. `cfg` = {recipe, filter, target} (optional). */
    create: function (type, x, y, dir, cfg) {
      const def = BUILDINGS[type];
      const b = { id: this.nextId++, type: type, def: def, kind: def.kind, x: x, y: y, w: def.w, h: def.h, dir: dir, fc: null,
        lvl: Math.max(1, Math.min(CO.UPGRADE.speed.length, (cfg && cfg.lvl) | 0 || 1)) };
      switch (def.kind) {
        case 'belt': case 'tunnel_in': case 'tunnel_out':
          b.items = []; b.lastIn = -1; b.link = null; b.linkVer = -1; break;
        case 'router':
          b.slot = null; b.timer = 0; b.rr = 0; b.lastIn = -1; b.filter = (cfg && cfg.filter) || null; break;
        case 'junction':                               // one slot per travel direction (E, S, W, N)
          b.slots = [null, null, null, null]; b.timers = [0, 0, 0, 0]; break;
        case 'unloader':
          b.slot = null; b.timer = 0; b.rr = 0; b.filter = (cfg && cfg.filter) || null; b.status = 'idle'; break;
        case 'chest':
          b.q = []; b.outT = 0; break;
        case 'drone_provider':
          b.q = []; b.reserved = {}; break;
        case 'drone_requester':
          b.q = []; b.outT = 0; b.incoming = 0; b.filter = (cfg && cfg.filter) || null; break;
        case 'drone_hub':
          b.drones = []; b.status = 'idle'; break;
        case 'launch_pad':
          b.parts = 0; b.payload = null; b.phase = 'load'; b.t = 0; b.status = 'idle'; break;
        case 'driver':
          b.q = []; b.incoming = 0; b.cd = 0; b.status = 'idle'; b.rr = 0; b.aim = null;
          this.setTarget(b, cfg && cfg.target); break;
        case 'drill': {                                // an extractor fills cartridges from the liquid it covers
          if (def.anywhere) { b.ore = def.yields; b.n = def.w * def.h; b.acc = 0; b.out = []; b.status = 'idle'; b.rr = 0; break; }
          const oc = def.fluidOre ? this.countOre(x, y, def.w, def.h, CO.ORE_IDS.indexOf(def.fluidOre))
            : def.ores && this.countOreIn(x, y, def.w, def.h, def.ores).n ? this.countOreIn(x, y, def.w, def.h, def.ores) : this.countOre(x, y, def.w, def.h);
          b.ore = def.yields ? (oc.n ? def.yields : null) : CO.ORE_IDS[oc.id] || null;
          b.n = oc.n; b.acc = 0; b.out = []; b.status = 'idle'; b.rr = 0; break;
        }
        case 'ktube':                                  // kq: items of the network kept here between two rebuilds (tubes.js)
          b.kq = []; break;
        case 'ksilo':
          b.q = []; break;
        case 'kbooster':
          b.status = 'idle'; break;
        case 'krelay':
          b.status = 'idle'; this.setTarget(b, cfg && cfg.target); break;
        case 'kaccu':
          b.charge = 0; b.status = 'idle'; break;
        case 'machine':
          b.recipe = cfg && cfg.recipe && CO.RECIPES[cfg.recipe] && CO.RECIPES[cfg.recipe].machine === type ? cfg.recipe : null;
          b.inBuf = {}; b.outBuf = []; b.prog = 0; b.crafting = false; b.status = 'idle'; b.rr = 0;
          if (def.mode === 'kiln') { b.heat = 20; b.batchN = 0; b.waitT = 0; }      // Kéora: see sim.js updateKiln / updateGrower
          if (def.mode === 'grower') b.slots = [];
          if (def.catUses) b.wear = 0;
          if (!b.recipe && def.planet === 3) { const rs = CO.recipesFor(type); if (rs.length === 1) b.recipe = rs[0].id; }   // Borée: a one-recipe machine is set at once
          break;
        case 'generator':                              // fuel: items waiting, burn: seconds left on the one burning
          b.fuel = 0; b.burn = 0; b.status = 'idle'; break;
        case 'heat_src':                               // Borée: a vent (n = covered vent cells) or a clathrate burner
          b.fuel = 0; b.burn = 0; b.status = 'idle';
          b.n = def.vent ? this.countOre(x, y, def.w, def.h, CO.ORE_IDS.indexOf('vent')).n : 0; break;
        case 'heatpipe': case 'rail': break;
        case 'pole': break;
        case 's_house':                                // Sylve: residents, their food (by kind) and water, satisfaction
          b.res = 0; b.food = {}; b.water = 0; b.sat = 1; b.mealT = 0; b.age = 0; break;
        case 's_store':
          b.q = []; break;
        case 's_road': break;
        case 'pump':
          b.n = this.countOre(x, y, def.w, def.h, CO.ORE_IDS.indexOf(def.fluid)).n; b.status = 'idle'; break;
        case 'pipe': case 'fluid_tank':                // fm: share of the network content kept by this piece, {fluid: amount}
          b.fm = {};
          if (def.kind === 'pipe') this.setEnds(b, cfg && cfg.pm);
          break;
        default:
          b.pend = 0; b.pendT = 0;
          if (def.kind === 'port' && def.capacity) b.q = [];   // Sylve's Port also stores, like a warehouse
          break;
      }
      for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) this.cells[(y + j) * W + x + i] = b;
      this.list.push(b);
      this.refreshGeometry(b);
      this.version++;
      return b;
    },

    remove: function (b) {
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
        const k = (b.y + j) * W + b.x + i;
        if (this.cells[k] === b) this.cells[k] = null;
      }
      const idx = this.list.indexOf(b);
      if (idx >= 0) this.list.splice(idx, 1);
      if (b.site) { const s = this.sites.indexOf(b); if (s >= 0) this.sites.splice(s, 1); }
      b.dead = true;
      this.version++;
    },

    /** Turn a freshly created building into a construction site (`done` seconds of work already spent).
     *  A site takes up its cells but does nothing until a worker finishes it. */
    /** Turn `b` into a construction site. `paid` false makes it a ghost: paid when a worker claims it. */
    makeSite: function (b, done, paid) {
      const t = CO.BUILD_TIME[b.type] || 1;
      b.site = { t: t, p: Math.min(t * 0.999, Math.max(0, done || 0)), w: null, paid: paid !== false };
      // Sylve: the materials of the building must be carried to the site before a builder can work on it.
      if (CO.planet(this.planet).transport === 'walkers' && b.def.build) { b.site.need = Object.assign({}, b.def.build); b.site.got = {}; }
      this.sites.push(b);
      this.version++;
    },
    finishSite: function (b) {
      if (!b.site) return;
      b.site = null;
      const s = this.sites.indexOf(b); if (s >= 0) this.sites.splice(s, 1);
      this.version++;
      CO.emit('built', b);
    },

    setDir: function (b, dir) {
      if (b.kind === 'pipe' && b.pm != null && !b.def.under) b.pm = CO.turnMask(b.pm, (dir - b.dir + 4) & 3);   // its ends turn with it
      b.dir = dir; this.refreshGeometry(b);
      if (b.kind === 'pipe') this.setEnds(b, b.pm);
      this.version++;
    },
    /**
     * Open ends of a pipe (pm: 1 E, 2 S, 4 W, 8 N): a pipe joins what its ends touch, and the pipes whose ends
     * touch it. An underground pipe opens at its back only. A pipe laid before this rule has none (pm undefined)
     * and joins everything around it, as it used to.
     */
    setEnds: function (b, pm) {
      if (b.def.under) b.pm = 1 << ((b.dir + 2) & 3);
      else if (typeof pm === 'number' && pm >= 0 && pm <= 15) b.pm = pm | 0;
      else delete b.pm;
    },
    /** Cells an underground pipe or heat pipe reaches under (its other end may be up to that far). */
    UNDER_REACH: 9,
    /**
     * The other end of underground piece `b`: the first piece of its kind facing it on its axis. A piece turned
     * the same way stops the search, as does a crevasse (nothing passes under one).
     */
    mate: function (b) {
      if (!b.def.under) return null;
      const d = b.dir, e = (d + 2) & 3, cut = CO.boree && CO.boree.active();
      for (let k = 1; k <= this.UNDER_REACH; k++) {
        const x = b.x + DX[d] * k, y = b.y + DY[d] * k;
        if (cut && CO.boree.crevasse(x, y)) return null;
        const n = this.at(x, y);
        if (!n || n.kind !== b.kind || !n.def.under) continue;
        if (n.dir === e) return n;
        if (n.dir === d) return null;
      }
      return null;
    },

    /** Mass driver target: "x,y" = top-left cell of the receiving driver (positions survive undo/redo). */
    setTarget: function (b, key) {
      const m = typeof key === 'string' ? /^(-?\d+),(-?\d+)$/.exec(key) : null;
      b.target = m ? key : null;
      b.tx = m ? +m[1] : 0; b.ty = m ? +m[2] : 0;
      this.version++;                                  // a relay link changes Kéora's networks
    },

    /** Cache the cells just in front of a building (where it outputs). Flat [x,y,x,y...]. */
    refreshGeometry: function (b) {
      const d = b.dir, out = [];
      if (d === 0 || d === 2) {
        const x = d === 0 ? b.x + b.w : b.x - 1;
        for (let j = 0; j < b.h; j++) out.push(x, b.y + j);
      } else {
        const y = d === 1 ? b.y + b.h : b.y - 1;
        for (let i = 0; i < b.w; i++) out.push(b.x + i, y);
      }
      b.fc = out;
    },

    // ----------------------------------------------------- serialisation
    serializeBuilding: function (b) {
      const o = { t: b.type, x: b.x, y: b.y, d: b.dir };
      if (b.recipe) o.r = b.recipe;
      if (b.filter) o.f = b.filter;
      if (b.target) o.k = b.target;
      if (b.lvl > 1) o.l = b.lvl;
      if (b.site && b.site.got && Object.keys(b.site.got).length) o.sg = b.site.got;
      if (b.kind === 's_house') { o.hr = b.res; o.hf = b.food; o.hw = b.water; }
      if (b.prio) o.pr = 1;                                         // Sylve: the player's orders and settings
      if (b.job) o.jb = b.job;
      if (b.assign > 0) o.as = b.assign;
      if (b.paused) o.pa = 1;
      if (b.def.crew && b.tools != null) { o.to = b.tools; if (b.toolT > 0) o.tt = Math.round(b.toolT); }
      if (b.kind === 'launch_pad' && (b.parts || b.payload)) { o.rp = b.parts; o.pl = b.payload; o.ph = b.phase; o.pt = Math.round(b.t * 100) / 100; }
      if (b.site) o.s = Math.round(b.site.p * 100) / 100;          // seconds of work already spent on the site
      if (b.site && !b.site.paid) o.g = 1;                          // ghost: not paid yet
      if (b.items && b.items.length) o.i = b.items.map(function (it) { return it.a > 0 ? [it.t, Math.round(it.p * 100) / 100, it.f, Math.round(it.a)] : [it.t, Math.round(it.p * 100) / 100, it.f]; });
      if ((b.kind === 'router' || b.kind === 'unloader') && b.slot !== null) o.sl = [b.slot, Math.round(b.slotA || 0)];
      if (b.kind === 'junction' && b.slots.some(function (t) { return t !== null; })) o.sl = b.slots.slice();
      if (b.release) o.rl = 1;
      if (b.q && b.q.length) o.q = b.q.slice();
      if (b.kind === 'drone_requester' && CO.drones) {   // what drones are carrying to it is saved into it
        const fly = CO.drones.inFlightTo(b);
        if (fly.length) o.q = (o.q || []).concat(fly);
      }
      if ((b.kind === 'generator' || b.kind === 'heat_src') && (b.fuel || b.burn > 0)) { o.fu = b.fuel; o.bu = Math.round(b.burn * 100) / 100; }
      if (b.kind === 'pipe' && b.pm != null && !b.def.under) o.pm = b.pm;
      if ((b.kind === 'pipe' || b.kind === 'fluid_tank') && CO.fluid) {
        const c = CO.fluid.contentOf(b), fm = {};
        for (const k in c) if (c[k] >= 0.05) fm[k] = Math.round(c[k] * 10) / 10;
        if (Object.keys(fm).length) o.fm = fm;
      }
      if (b.kind === 'ktube' && CO.tubes) { const q = CO.tubes.share(b); if (q.length) o.q = q; }
      if (b.kind === 'kaccu' && b.charge > 0) o.ch = Math.round(b.charge);
      if (b.kind === 'driver') {                       // items still flying are saved back into their launcher
        const fly = CO.sim ? CO.sim.inFlightFrom(b) : [];
        if (fly.length) o.q = (o.q || []).concat(fly);
      }
      if (b.kind === 'machine') {
        if (Object.keys(b.inBuf).length) o.ib = b.inBuf;
        if (b.outBuf.length) o.ob = b.outBuf.slice();
        if (b.def.mode === 'kiln') { o.ht = Math.round(b.heat); if (b.crafting) { o.kb = b.batchN; o.kp = Math.round(b.prog * 100) / 100; } }
        if (b.slots && b.slots.length) o.gs = b.slots.map(function (sl) { return [sl.r, Math.round(sl.p * 100) / 100]; });
        if (b.wear > 0) o.wr = b.wear;
        if (b.crafting && b.recipe && !b.def.mode) o.cp = Math.round(b.prog * 100) / 100;   // the batch under way
      }
      if (b.kind === 'drill' && b.out.length) o.ob = b.out.slice();
      return o;
    },
    serialize: function () {
      const out = [];
      for (let i = 0; i < this.list.length; i++) if (!this.list[i].def.fixed) out.push(this.serializeBuilding(this.list[i]));
      return out;
    },
    /** Rebuild buildings from serialised data (after reset()). Invalid entries are skipped. */
    restore: function (arr) {
      this.restoring = true;
      try { this.restoreList(arr); } finally { this.restoring = false; }
    },
    restoreList: function (arr) {
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i], def = BUILDINGS[o.t];
        if (!def || def.fixed || !(o.d >= 0 && o.d < 4)) continue;
        if (!this.check(o.t, o.x, o.y, o.d).ok) continue;
        const b = this.create(o.t, o.x, o.y, o.d, { recipe: o.r, filter: o.f, target: o.k, lvl: o.l, pm: o.pm });
        if (o.s != null) this.makeSite(b, Number(o.s) || 0, !o.g);
        if (b.site && b.site.got && o.sg && typeof o.sg === 'object') for (const k in o.sg) if (b.site.need[k]) b.site.got[k] = Math.min(b.site.need[k], o.sg[k] | 0);
        if (o.pr) b.prio = true;
        if (b.kind === 's_house' && CO.colony && CO.colony.validJob(o.jb)) b.job = o.jb;
        if (o.as > 0) b.assign = Math.min(8, o.as | 0);
        if (o.pa) b.paused = true;
        if (b.def.crew && o.to != null) { b.tools = CO.clamp(o.to | 0, 0, 2); b.toolT = Math.max(0, Number(o.tt) || 0); }
        if (b.kind === 's_house') {
          b.res = Math.max(0, Math.min(b.def.beds, o.hr | 0)); b.water = Math.max(0, o.hw | 0); b.food = {};
          if (o.hf && typeof o.hf === 'object') for (const k in o.hf) if (CO.ITEMS[k] && CO.ITEMS[k].food) b.food[k] = Math.max(0, o.hf[k] | 0);
        }
        if (o.i && b.items) b.items = o.i.filter(function (a) { return CO.ITEMS[a[0]]; }).map(function (a) { return a[3] > 0 ? { t: a[0], p: a[1], f: a[2], a: a[3] } : { t: a[0], p: a[1], f: a[2] }; });
        if (Array.isArray(o.sl)) {                                    // what a router, a grappin or a crossing holds
          if ((b.kind === 'router' || b.kind === 'unloader') && CO.ITEMS[o.sl[0]]) { b.slot = o.sl[0]; if (o.sl[1] > 0) b.slotA = o.sl[1]; }
          if (b.kind === 'junction') for (let d = 0; d < 4; d++) b.slots[d] = CO.ITEMS[o.sl[d]] ? o.sl[d] : null;
        }
        if (o.rl && b.def.batch) b.release = true;
        if (o.q && b.q) b.q = o.q.filter(function (t) { return CO.ITEMS[t]; });
        if (o.q && b.kq) b.kq = o.q.filter(function (t) { return CO.ITEMS[t] && !CO.ITEMS[t].fluid; });
        if (b.kind === 'kaccu') b.charge = CO.clamp(Number(o.ch) || 0, 0, b.def.capacity);
        if (o.ib && b.inBuf) b.inBuf = o.ib;
        if (b.kind === 'launch_pad') {
          b.parts = Math.max(0, Math.min(b.def.parts, o.rp | 0));
          b.payload = o.pl === 'satellite' || o.pl === 'probe' ? o.pl : null;
          b.phase = o.ph === 'build' || o.ph === 'flight' ? o.ph : 'load'; b.t = Math.max(0, Number(o.pt) || 0);
        }
        if (b.kind === 'generator' || b.kind === 'heat_src') { b.fuel = Math.max(0, Number(o.fu) || 0); b.burn = Math.max(0, Number(o.bu) || 0); }
        if (b.kind === 'pipe' || b.kind === 'fluid_tank') {                // a save from before several fluids per pipe: o.ff / o.fa
          const fm = o.fm && typeof o.fm === 'object' ? o.fm : o.ff ? { [o.ff]: o.fa } : {};
          for (const k in fm) if (CO.ITEMS[k] && CO.ITEMS[k].fluid && Number(fm[k]) > 0) b.fm[k] = Number(fm[k]);
        }
        if (o.ob) { if (b.outBuf) b.outBuf = o.ob.slice(); else if (b.out) b.out = o.ob.slice(); }
        if (b.def.mode === 'kiln') {
          b.heat = CO.clamp(Number(o.ht) || 20, 20, b.def.maxHeat);
          if (o.kb > 0 && b.recipe) { b.batchN = Math.min(b.def.batch, o.kb | 0); b.prog = Math.max(0, Number(o.kp) || 0); b.crafting = true; }
        }
        if (b.slots && Array.isArray(o.gs)) b.slots = o.gs.filter(function (a) { return Array.isArray(a) && CO.RECIPES[a[0]]; }).slice(0, b.def.slots).map(function (a) { return { r: a[0], p: Math.max(0, Number(a[1]) || 0) }; });
        if (b.kind === 'machine' && b.recipe && !b.def.mode && o.cp >= 0) { b.crafting = true; b.prog = Math.min(CO.RECIPES[b.recipe].time, Number(o.cp) || 0); }
        if (b.def.catUses) b.wear = CO.clamp(o.wr | 0, 0, b.def.catUses);
      }
    }
  };
})(window.CO = window.CO || {});
