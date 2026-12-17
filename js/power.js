/*
 * power.js — electricity. Machines, drills and labs only work when a power
 * network reaches them, and they slow down when the network is short.
 *
 * Nodes are the Port (a built-in plant), generators and poles. Each node has a coverage zone (its
 * footprint grown by `def.cover`); a consumer touching the zone of a node belongs to its network.
 * Two nodes are in the same network when:
 *   - one is a pole and the other is within its reach (`def.reach`, centre to the nearest cell),
 *   - or the zone of one touches the other (a generator right next to the Port, for example).
 * Wires are only drawn along a spanning tree of each network (shortest links first), so dense grids of
 * poles stay readable.
 * Consumers pass the current on to the consumers they touch (side by side, not diagonally): a row of
 * machines is powered by powering one of them. A consumer, or a row of them, that touches two networks
 * joins them into one: bringing a pole to a machine of a starving network is enough to relieve it.
 *
 * Each tick: supply = what the generators can give (a thermal generator needs coal), demand = the
 * nominal power of every consumer that wants to work (`b.wants`, set by the simulation), and every
 * consumer runs at `b.pw` = min(1, supply / demand) of its speed. Thermal generators burn fuel in
 * proportion to the load.
 */
(function (CO) {
  'use strict';
  const world = CO.world;
  const FUEL_CAP = 10;
  const PW = CO.power = { nets: [], links: [], beams: [], ver: -1, supply: 0, demand: 0, unpowered: 0, FUEL_CAP: FUEL_CAP, RANGE: 24 };

  function isNode(b) {
    if (b.site || !(b.kind === 'pole' || b.kind === 'generator' || b.kind === 'port')) return false;
    return !(b.def.coldOnly && CO.boree.warmOver(b));      // Borée: a superconducting line stops conducting near heat
  }
  PW.isConsumer = function (b) { return !!b.def.power; };
  /** Calls fn(o) for every building sharing a side with `b` (each cell of its border; a building may come twice). */
  function sides(b, fn) {
    for (let i = 0; i < b.w; i++) {
      const t = world.at(b.x + i, b.y - 1), d = world.at(b.x + i, b.y + b.h);
      if (t && t !== b) fn(t); if (d && d !== b) fn(d);
    }
    for (let j = 0; j < b.h; j++) {
      const l = world.at(b.x - 1, b.y + j), r = world.at(b.x + b.w, b.y + j);
      if (l && l !== b) fn(l); if (r && r !== b) fn(r);
    }
  }
  /**
   * Spread the current from consumer to consumer: starting from `seeds` (consumers already powered),
   * every built consumer touching one gets in too. `free(o)` tells whether `o` is not powered yet and
   * `join(o, from)` puts it in the network of `from`.
   */
  function spread(seeds, free, join) {
    const queue = seeds.slice();
    while (queue.length) {
      const c = queue.pop();
      sides(c, function (o) {
        if (o.site || !PW.isConsumer(o) || !free(o)) return;
        join(o, c); queue.push(o);
      });
    }
  }
  /** Coverage zone of a node: [x0, x1) × [y0, y1) in cells. */
  PW.zone = function (b) { const r = b.def.cover || 0; return { x0: b.x - r, y0: b.y - r, x1: b.x + b.w + r, y1: b.y + b.h + r }; };
  function touches(z, b) { return b.x < z.x1 && b.x + b.w > z.x0 && b.y < z.y1 && b.y + b.h > z.y0; }
  /** Distance from the centre of pole `p` to the nearest point of building `b`. */
  function reachDist(p, b) {
    const px = p.x + 0.5, py = p.y + 0.5;
    if (b.kind === 'pole') return Math.hypot(b.x + 0.5 - px, b.y + 0.5 - py);
    const dx = Math.max(b.x - px, 0, px - (b.x + b.w)), dy = Math.max(b.y - py, 0, py - (b.y + b.h));
    return Math.hypot(dx, dy);
  }
  /** Link length between two nodes if they connect, else -1. `wire` tells whether a wire is drawn. */
  function linkOf(a, b) {
    if (a.kind === 'pole' && b.kind === 'pole') {          // fast path: two poles link by reach only
      const dx = a.x - b.x, dy = a.y - b.y, r = Math.min(a.def.reach, b.def.reach);
      if (dx > r || dx < -r || dy > r || dy < -r) return -1;
      const d = Math.sqrt(dx * dx + dy * dy);
      return d <= r + 1e-9 ? d : -1;
    }
    if (a.kind === 'pole' || b.kind === 'pole') {
      const p = a.kind === 'pole' ? a : b, o = p === a ? b : a;
      const reach = o.kind === 'pole' ? Math.min(p.def.reach, o.def.reach) : p.def.reach;
      const d = reachDist(p, o);
      if (d <= reach + 1e-9) return d;
    }
    if (touches(PW.zone(a), b) || touches(PW.zone(b), a)) return 0;
    return -1;
  }
  /** Can a pole of type `type` at (x, y) reach node `n`? (used for the placement preview) */
  PW.reaches = function (type, x, y, n) {
    const def = CO.BUILDINGS[type], p = { kind: 'pole', x: x, y: y, w: 1, h: 1, def: def };
    return n !== p && linkOf(p, n) >= 0;
  };

  // ---------------------------------------------------------------- Kéora: beams
  // No poles nor wires on Kéora. Generators, accumulators and the Spatioport shoot a beam of light out of
  // their output side (the Spatioport out of its four sides), in a straight line, PW.RANGE cells long; it
  // goes over everything and powers every building it crosses. A prism sends the beams that reach it on in
  // its own direction (a diffractor also to its left and right), with a fresh range. Everything a beam
  // links (sources, prisms, consumers) is one network.
  /** Does `b` shoot beams of its own (generators, accumulators, the Spatioport)? Prisms only pass them on. */
  function emits(b) { return !!b.def.gen || b.kind === 'kaccu'; }
  /** Directions a beam leaves `b` in. */
  function outDirs(b) {
    if (b.kind === 'port') return [0, 1, 2, 3];
    if (b.kind === 'ksplit') return [b.dir, (b.dir + 1) & 3, (b.dir + 3) & 3];
    return [b.dir];
  }
  /**
   * Follow the beam leaving `src` towards `d`: calls hit(building) for each building crossed (a prism ends
   * it) and returns the segment drawn: centre of the side it leaves from → centre of the last cell.
   * Even-sized sources shoot a beam two cells wide, centred on the building.
   */
  function trace(src, d, hit) {
    const hor = d === 0 || d === 2, s = d === 0 || d === 1 ? 1 : -1;
    const mid = hor ? src.y + src.h / 2 : src.x + src.w / 2;
    const lanes = Number.isInteger(mid) ? [mid - 1, mid] : [Math.floor(mid)];
    let p = hor ? (s > 0 ? src.x + src.w : src.x - 1) : (s > 0 ? src.y + src.h : src.y - 1), last = null;
    for (let k = 0; k < PW.RANGE; k++, p += s) {
      let inside = false, stop = false;
      for (let l = 0; l < lanes.length; l++) {
        const x = hor ? p : lanes[l], y = hor ? lanes[l] : p;
        if (!world.inBounds(x, y)) continue;
        inside = true;
        const o = world.at(x, y);
        if (!o || o === src || o.site) continue;
        if (hit(o) === false) stop = true;
      }
      if (!inside) break;
      last = p;
      if (stop) break;
    }
    if (last === null) return null;
    const a = hor ? [s > 0 ? src.x + src.w : src.x, mid] : [mid, s > 0 ? src.y + src.h : src.y];
    const e = hor ? [last + 0.5, mid] : [mid, last + 0.5];
    return { a: a, b: e, src: src };
  }
  PW.trace = trace;
  function rebuildBeams() {
    PW.ver = world.version;
    const list = world.list, parent = new Map();
    const find = function (b) { let r = b; while (parent.get(r) !== r) r = parent.get(r); let c = b; while (c !== r) { const n = parent.get(c); parent.set(c, r); c = n; } return r; };
    const add = function (b) { if (!parent.has(b)) parent.set(b, b); };
    const union = function (a, b) { add(a); add(b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
    const segs = [], lit = new Set(), queue = [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      b.net = null;
      if (b.site) continue;
      if (PW.isConsumer(b)) b.pw = 0;
      if (emits(b)) { add(b); queue.push(b); lit.add(b); }
    }
    while (queue.length) {
      const src = queue.shift(), dirs = outDirs(src);
      for (let k = 0; k < dirs.length; k++) {
        const seg = trace(src, dirs[k], function (o) {
          union(src, o);
          if (o.kind === 'kprism' || o.kind === 'ksplit') {
            if (!lit.has(o)) { lit.add(o); queue.push(o); }
            return false;
          }
          return true;
        });
        if (seg) segs.push(seg);
      }
    }
    // a building lit by a beam powers the consumers it touches, and so on along the row
    const litCons = [];
    parent.forEach(function (_, b) { if (PW.isConsumer(b)) litCons.push(b); });
    spread(litCons, function (o) { return !parent.has(o); }, function (o, from) { union(from, o); });
    const byRoot = new Map(), nets = [];
    parent.forEach(function (_, b) {
      const r = find(b);
      let net = byRoot.get(r);
      if (!net) { net = { id: nets.length, nodes: [], gens: [], cons: [], accus: [], supply: 0, demand: 0, sat: 0, load: 0 }; byRoot.set(r, net); nets.push(net); }
      b.net = net;
      if (b.def.gen) { net.gens.push(b); net.nodes.push(b); }
      else if (b.kind === 'kaccu') { net.accus.push(b); net.nodes.push(b); }
      else if (PW.isConsumer(b)) net.cons.push(b);
      else net.nodes.push(b);
    });
    for (let i = 0; i < segs.length; i++) segs[i].net = segs[i].src.net;
    PW.nets = nets; PW.links = []; PW.beams = segs;
  }

  function rebuild() {
    if (CO.planet(world.planet).grid === 'beams') { rebuildBeams(); return; }
    PW.beams = [];
    PW.ver = world.version;
    const list = world.list, nodes = [], cons = [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      b.net = null;
      if (isNode(b)) nodes.push(b);
      else if (!b.site && PW.isConsumer(b)) { cons.push(b); b.pw = 0; }
    }
    // Kruskal: candidate links sorted by length, union-find for the networks.
    const parent = nodes.map(function (_, i) { return i; });
    const find = function (i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    // Spatial buckets of GRID cells: every possible link (reach ≤ 18, zones ≤ 6) joins neighbouring buckets.
    const GRID = 24, buckets = new Map();
    const bkey = function (bx, by) { return bx * 4096 + by; };
    const bucketOf = function (b) { return [Math.floor((b.x + b.w / 2) / GRID), Math.floor((b.y + b.h / 2) / GRID)]; };
    for (let i = 0; i < nodes.length; i++) {
      const k = bucketOf(nodes[i]), key = bkey(k[0], k[1]);
      let arr = buckets.get(key); if (!arr) buckets.set(key, arr = []);
      arr.push(i);
    }
    const near = function (b, fn) {
      const k = bucketOf(b);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const arr = buckets.get(bkey(k[0] + dx, k[1] + dy));
        if (arr) for (let q = 0; q < arr.length; q++) fn(arr[q]);
      }
    };
    const cand = [];
    for (let i = 0; i < nodes.length; i++) near(nodes[i], function (j) {
      if (j <= i) return;
      const d = linkOf(nodes[i], nodes[j]);
      if (d >= 0) cand.push([d, i, j]);
    });
    cand.sort(function (a, b) { return a[0] - b[0]; });
    const links = [];
    for (let k = 0; k < cand.length; k++) {
      const a = find(cand[k][1]), b = find(cand[k][2]);
      if (a === b) continue;
      parent[a] = b;
      const na = nodes[cand[k][1]], nb = nodes[cand[k][2]];
      if (na.kind === 'pole' || nb.kind === 'pole') links.push([na, nb]);
    }
    // a row of touching consumers joins the networks it touches
    const inRow = new Set(), rows = [];
    for (let i = 0; i < cons.length; i++) {
      if (inRow.has(cons[i])) continue;
      const row = [cons[i]];
      let first = -1;
      inRow.add(cons[i]);
      for (let q = 0; q < row.length; q++) {
        const c = row[q];
        near(c, function (j) {
          if (!touches(PW.zone(nodes[j]), c)) return;
          if (first < 0) first = j; else parent[find(j)] = find(first);
        });
        sides(c, function (o) { if (!o.site && PW.isConsumer(o) && !inRow.has(o)) { inRow.add(o); row.push(o); } });
      }
      if (first >= 0) rows.push([row, first]);
    }
    const byRoot = {}, nets = [];
    for (let i = 0; i < nodes.length; i++) {
      const r = find(i);
      let net = byRoot[r];
      if (!net) { net = byRoot[r] = { id: nets.length, nodes: [], gens: [], cons: [], supply: 0, demand: 0, sat: 0, load: 0 }; nets.push(net); }
      net.nodes.push(nodes[i]); nodes[i].net = net;
      if (nodes[i].def.gen) net.gens.push(nodes[i]);
    }
    rows.forEach(function (r) {
      const net = nodes[r[1]].net;
      r[0].forEach(function (c) { c.net = net; net.cons.push(c); });
    });
    PW.nets = nets; PW.links = links;
  }

  /** What generator `g` can give right now (kW). */
  function available(g) {
    const gen = g.def.gen * (g.kind === 'port' ? 1 : CO.lvlSpeed(g) * (CO.mods.power || 1)) * (g.def.light ? CO.daylight() : 1);
    if (g.def.steam) return CO.fluid.amount(g, 'steam') > 0 ? gen : 0;   // Borée: a steam turbine
    if (!g.def.fuel) return gen;
    if (g.def.water && !(CO.fluid.amount(g, g.def.cool || 'water') > 0)) return 0;   // a steam plant also needs water
    return g.burn > 0 || g.fuel > 0 ? gen : 0;
  }

  PW.update = function (dt) {
    if (CO.planet(world.planet).grid === 'crew') {      // Sylve: no electricity, the colony sets b.pw (colony.js)
      PW.nets = []; PW.links = []; PW.beams = []; PW.supply = 0; PW.demand = 0; PW.unpowered = 0; PW.ver = -1;
      return;
    }
    if (world.version !== PW.ver) rebuild();
    const research = !!CO.state.research;
    let ts = 0, td = 0, off = 0;
    for (let n = 0; n < PW.nets.length; n++) {
      const net = PW.nets[n];
      let supply = 0, demand = 0;
      for (let i = 0; i < net.gens.length; i++) supply += available(net.gens[i]);
      for (let i = 0; i < net.cons.length; i++) {
        const c = net.cons[i];
        if (c.kind === 'lab') c.wants = research;
        if (c.wants) demand += c.def.power * CO.lvlPower(c);
      }
      // Accumulators (Kéora) store the surplus of the generators and give it back when they fall short.
      let charge = 0, discharge = 0;
      const A = net.accus;
      if (A && A.length) {
        let stored = 0, cap = 0, rate = 0;
        for (let i = 0; i < A.length; i++) { stored += A[i].charge; cap += A[i].def.capacity; rate += A[i].def.rate; }
        if (supply >= demand) charge = Math.min(supply - demand, rate, dt > 0 ? (cap - stored) / dt : 0);
        else discharge = Math.min(demand - supply, rate, dt > 0 ? stored / dt : 0);
        const delta = (charge - discharge) * dt;
        for (let i = 0; i < A.length; i++) {
          const a = A[i];
          a.charge = Math.max(0, Math.min(a.def.capacity, a.charge + delta * a.def.capacity / cap));
          a.mode = charge > 1e-6 ? 'charge' : discharge > 1e-6 ? 'discharge' : 'idle';
          a.status = a.mode === 'idle' ? 'idle' : 'work';
        }
        net.stored = stored; net.cap = cap;
      }
      net.charge = charge; net.discharge = discharge;
      net.supply = supply + discharge; net.demand = demand;
      net.sat = supply + discharge <= 0 ? 0 : demand <= 0 ? 1 : Math.min(1, (supply + discharge) / demand);
      net.load = supply > 0 ? Math.min(1, Math.max(0, demand - discharge + charge) / supply) : 0;
      for (let i = 0; i < net.gens.length; i++) {
        const g = net.gens[i];
        if (g.def.steam) {                               // Borée: burns steam in proportion to the load
          if (!(CO.fluid.amount(g, 'steam') > 0)) { g.status = 'nosteam'; continue; }
          CO.fluid.take(g, 'steam', g.def.steam * net.load * CO.lvlSpeed(g) * dt);
          g.status = net.load > 0 ? 'work' : 'idle'; continue;
        }
        if (!g.def.fuel) { g.status = net.load > 0 ? 'work' : 'idle'; continue; }
        if (g.burn <= 0 && g.fuel <= 0) { g.status = 'nofuel'; continue; }
        if (g.def.water && !(CO.fluid.amount(g, g.def.cool || 'water') > 0)) { g.status = 'nowater'; continue; }
        if (net.load <= 0) { g.status = 'idle'; continue; }
        const sp = CO.lvlSpeed(g);                     // an upgraded generator gives more and burns faster
        if (g.def.water) CO.fluid.take(g, g.def.cool || 'water', g.def.water * net.load * sp * dt);
        if (g.burn <= 0) { g.fuel--; g.burn += g.def.burn; CO.sim.countUsed(g.def.fuel, 1); }
        g.burn = Math.max(0, g.burn - dt * net.load * sp);
        g.status = 'work';
      }
      for (let i = 0; i < net.cons.length; i++) {
        const c = net.cons[i];
        c.pw = net.sat;
        if (c.wants && net.sat <= 0) off++;
      }
      ts += supply; td += demand;
    }
    // consumers outside every network
    const list = world.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b.net && !b.site && b.def.power) { b.pw = 0; if (b.kind === 'lab') b.wants = research; if (b.wants) off++; }
    }
    PW.supply = ts; PW.demand = td; PW.unpowered = off;
  };

  /** A thermal generator takes its fuel from belts, on any side. */
  PW.fuelIn = function (g, item) {
    if (!g.def.fuel || item !== g.def.fuel || g.fuel >= FUEL_CAP) return false;
    g.fuel++;
    return true;
  };
  CO.on('loaded', function () { PW.ver = -1; });
})(window.CO = window.CO || {});
