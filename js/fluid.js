/*
 * fluid.js — water and oil in pipes.
 *
 * Pipes and tanks ("conductors") that are joined form a network: one shared tank holding a single fluid,
 * whose capacity is 100 per pipe plus each tank's capacity. There is no pressure or flow speed: what a
 * pump puts in is available at once to every machine on the network.
 * A pipe joins through its open ends only (b.pm, set as the line is drawn: see world.setEnds): what an end
 * touches, and the pipes whose ends touch it. So two lines laid side by side stay apart, while a line
 * ending against the flank of another joins it. Two tanks that touch are joined. An underground pipe opens
 * at its back and is joined to its other end (world.mate), whatever lies between them.
 * Other fluid buildings (pumps, steam plants, refineries) do not conduct: they use every network with a
 * pipe end (or a tank) touching their footprint. So a refinery may take oil on one side and water on
 * another without mixing them.
 *
 * Contents survive changes of the pipe layout: before rebuilding, each network's content is shared out
 * between its conductors in proportion to their capacity (b.fa / b.ff), and the new networks add them
 * back up. When two networks of different fluids are joined, the larger content wins.
 */
(function (CO) {
  'use strict';
  const world = CO.world, DX = CO.DX, DY = CO.DY;
  const PIPE_CAP = 100;
  const F = CO.fluid = { nets: [], ver: -1, PIPE_CAP: PIPE_CAP };

  function conducts(b) { return !!b && !b.site && (b.kind === 'pipe' || b.kind === 'fluid_tank'); }
  function capOf(b) { return b.kind === 'fluid_tank' ? b.def.capacity : PIPE_CAP; }
  /** Is pipe `b` open on side `d`? (a pipe laid before the rule of the ends is open everywhere) */
  function opens(b, d) { return b.pm == null || (b.pm >> d & 1) === 1; }
  F.opens = opens;
  /** Are conductors `a` and `n` joined, `n` lying on side `d` of `a`? */
  function joins(a, n, d) {
    const e = (d + 2) & 3, pa = a.kind === 'pipe', pn = n.kind === 'pipe';
    if (!pa && !pn) return true;                                  // two tanks
    if (!pa) return opens(n, e);                                  // a tank and a pipe: through an end of the pipe
    if (!pn) return opens(a, d);
    if (a.def.under || n.def.under) return (!a.def.under || opens(a, d)) && (!n.def.under || opens(n, e));   // an underground pipe: through its back only
    return opens(a, d) || opens(n, e);                            // two pipes: one end against the other is enough
  }
  F.joins = joins;
  /** Sides pipe `b` is drawn towards: its open ends, and whatever it is joined to (1 E, 2 S, 4 W, 8 N). */
  F.mask = function (b) {
    let m = b.pm == null || b.def.under ? 0 : b.pm;
    for (let d = 0; d < 4; d++) {
      const n = world.at(b.x + DX[d], b.y + DY[d]);
      if (!n || n.site) continue;
      if (conducts(n) ? joins(b, n, d) : n.def.fluidIO && opens(b, d)) m |= 1 << d;
    }
    return m;
  };

  /** Share the content of every network back into its conductors. */
  function writeBack() {
    for (let i = 0; i < F.nets.length; i++) {
      const net = F.nets[i];
      for (let j = 0; j < net.parts.length; j++) {
        const b = net.parts[j];
        b.fa = net.cap > 0 ? net.amount * capOf(b) / net.cap : 0;
        b.ff = b.fa > 0 ? net.fluid : null;
        b.fl = net.fluid || net.last || null;               // what it held last (Borée: a gas goes back to its own pipes)
      }
    }
  }
  /** Fluid and amount held by one conductor (for saves). */
  F.contentOf = function (b) {
    const net = b.fnet;
    if (net && F.ver === world.version) return { f: net.fluid, a: net.cap > 0 ? net.amount * capOf(b) / net.cap : 0 };
    return { f: b.ff, a: b.fa || 0 };
  };

  /** Calls fn(n, d) for every cell around `b`, `d` being the side of `b` it lies on. */
  function neighbours(b, fn) {
    for (let i = 0; i < b.w; i++) { fn(world.at(b.x + i, b.y - 1), 3); fn(world.at(b.x + i, b.y + b.h), 1); }
    for (let j = 0; j < b.h; j++) { fn(world.at(b.x - 1, b.y + j), 2); fn(world.at(b.x + b.w, b.y + j), 0); }
  }

  function rebuild() {
    writeBack();
    F.ver = world.version;
    const list = world.list, nets = [];
    for (let i = 0; i < list.length; i++) { list[i].fnet = null; list[i].fnets = null; }
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!conducts(s) || s.fnet) continue;
      const net = { id: nets.length, parts: [], users: [], cap: 0, amount: 0, fluid: null, last: null };
      const byFluid = {};
      const stack = [s]; s.fnet = net;
      while (stack.length) {
        const b = stack.pop();
        net.parts.push(b); net.cap += capOf(b);
        if (b.fl && !net.last) net.last = b.fl;
        if (b.fa > 0 && b.ff) byFluid[b.ff] = (byFluid[b.ff] || 0) + b.fa;
        neighbours(b, function (n, d) { if (conducts(n) && !n.fnet && joins(b, n, d)) { n.fnet = net; stack.push(n); } });
        if (b.def.under) { const m = world.mate(b); if (conducts(m) && !m.fnet) { m.fnet = net; stack.push(m); } }
      }
      let best = null;
      for (const f in byFluid) if (!best || byFluid[f] > byFluid[best]) best = f;
      net.fluid = best; net.amount = best ? Math.min(net.cap, byFluid[best]) : 0;
      nets.push(net);
    }
    // users: fluid buildings touching the pipes
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.site || conducts(b) || !b.def.fluidIO) continue;
      const mine = [];
      neighbours(b, function (n, d) { if (conducts(n) && (n.kind !== 'pipe' || opens(n, (d + 2) & 3)) && mine.indexOf(n.fnet) < 0) mine.push(n.fnet); });
      b.fnets = mine;
      for (let k = 0; k < mine.length; k++) mine[k].users.push(b);
    }
    // Borée: a flare glued to a machine takes its gas straight from it (a small network of their own)
    if (CO.boree && CO.boree.active()) for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.site || b.kind !== 'heat_src' || !b.def.gas) continue;
      neighbours(b, function (n) {
        if (!n || n.site || n.kind !== 'machine' || !n.fnets || n.fnets.some(function (o) { return o.flare === b; })) return;
        if (!Object.keys(CO.RECIPES).some(function (id) { const r = CO.RECIPES[id]; return r.machine === n.type && r.fout && r.fout[b.def.gas]; })) return;
        const net = { id: -1, parts: [], users: [b, n], cap: PIPE_CAP, amount: 0, fluid: null, last: null, only: b.def.gas, flare: b };
        n.fnets.push(net); b.fnets.push(net);
      });
    }
    // Borée: a liquid reaches no higher than the pumps and tanks of its network, or one level above an Archimedes screw
    if (CO.boree && CO.boree.active()) for (let k = 0; k < nets.length; k++) {
      const net = nets[k];
      let top = -1;
      for (let i = 0; i < net.parts.length; i++) {
        const q = net.parts[i];
        if (q.def.screw) top = Math.max(top, CO.boree.level(q.x, q.y) + 1);
        else if (q.kind === 'fluid_tank') top = Math.max(top, CO.boree.level(q.x, q.y));   // a tank serves its own level and below
      }
      for (let i = 0; i < net.users.length; i++) if (net.users[i].kind === 'pump') top = Math.max(top, CO.boree.level(net.users[i].x, net.users[i].y));
      net.top = top;
    }
    F.nets = nets;
  }
  F.update = function () { if (world.version !== F.ver) rebuild(); };

  /** Amount of `fluid` within reach of building `b`. */
  /** Can `b` draw from network `net`? (a liquid does not climb above its network's top, see boree.js) */
  function reaches(b, net) { return net.top == null || !CO.ITEMS[net.fluid].liquid || CO.boree.level(b.x, b.y) <= net.top; }
  F.reaches = function (b, net) { return !net.fluid || reaches(b, net); };
  F.amount = function (b, fluid) {
    const ns = b.fnets;
    if (!ns) return 0;
    let a = 0;
    for (let i = 0; i < ns.length; i++) if (ns[i].fluid === fluid && reaches(b, ns[i])) a += ns[i].amount;
    return a;
  };
  /** Free room for `fluid` around `b` (networks holding it, or empty ones). */
  F.room = function (b, fluid) {
    const ns = b.fnets;
    if (!ns) return 0;
    let r = 0;
    for (let i = 0; i < ns.length; i++) if (ns[i].fluid === fluid || ns[i].amount <= 0) r += ns[i].cap - ns[i].amount;
    return r;
  };
  /** Take up to `n` of `fluid` from the networks around `b`; returns what was taken. */
  F.take = function (b, fluid, n) {
    const ns = b.fnets;
    if (!ns || n <= 0) return 0;
    let got = 0;
    for (let i = 0; i < ns.length && got < n; i++) {
      const net = ns[i];
      if (net.fluid !== fluid || !reaches(b, net)) continue;
      const t = Math.min(net.amount, n - got);
      net.amount -= t; got += t;
      if (net.amount <= 1e-6) { net.amount = 0; net.fluid = null; }
    }
    return got;
  };
  /**
   * May `b` start its batch of `n` of `fluid`, or must it leave some to the others? A machine whose recipe is marked
   * `spare` (the neutraliser) takes only what is left once each other user of the gas can make one batch.
   */
  F.leavesEnough = function (b, fluid, n) {
    const ns = b.fnets || [];
    let keep = 0, have = 0, cap = 0;
    for (let i = 0; i < ns.length; i++) {
      const net = ns[i];
      if (net.fluid !== fluid) continue;
      have += net.amount; cap += net.cap;
      for (let k = 0; k < net.users.length; k++) {
        const u = net.users[k], r = u !== b && u.kind === 'machine' && u.recipe && CO.RECIPES[u.recipe];
        if (r && !r.spare && r.fin && r.fin[fluid]) keep += r.fin[fluid];
      }
    }
    return have >= n + Math.max(0, Math.min(keep, cap - n - 20)) - 1e-6;   // never more than the pipes can hold
  };
  // ---- Borée: which gas goes into which network
  /** Fluids the buildings on `net` consume, and those its pumps and one-gas machines (other than `self`) bring. */
  function wants(net) {
    const s = new Set();
    for (let i = 0; i < net.users.length; i++) {
      const b = net.users[i], d = b.def;
      if (b.kind === 'machine') {
        const add = function (r) { for (const k in r.fin || {}) s.add(k); };
        if (b.recipe) add(CO.RECIPES[b.recipe]);
        else for (const id in CO.RECIPES) if (CO.RECIPES[id].machine === b.type) add(CO.RECIPES[id]);
      }
      if (d.steam) s.add('steam');
      if (typeof d.gas === 'string') s.add(d.gas); else if (d.gas) for (const k in d.gas) s.add(k);
    }
    return s;
  }
  function brings(net, self) {
    const s = new Set();
    for (let i = 0; i < net.users.length; i++) {
      const b = net.users[i];
      if (b === self) continue;
      if (b.kind === 'pump') s.add(b.def.fluid);
      else if (b.kind === 'machine' && b.recipe) { const o = Object.keys(CO.RECIPES[b.recipe].fout || {}); if (o.length === 1) s.add(o[0]); }
    }
    return s;
  }
  /**
   * How well gas `k` of machine `b`, rejecting `fout`, suits `net` (0: it must not go there). A network that already
   * holds it first, then an empty one whose buildings use it, then a glued flare, then one nobody has claimed yet;
   * 5: an empty one used for something else (a pipe may well run along a lift), only when there is no better.
   */
  function suits(b, net, k, fout) {
    if (net.only) return net.only === k ? 45 : 0;
    const w = wants(net);
    if (!w.has(k)) for (const g in fout) if (w.has(g)) return 0;      // its buildings wait for another gas of this machine
    if (net.amount > 0) return net.fluid === k ? 100 : 0;
    if (w.has(k)) return 60 - w.size;
    const m = brings(net, b);
    if (m.has(k)) return 40;
    for (let i = 0; i < net.users.length; i++) if (net.users[i].kind === 'pump') return 0;
    if (w.size || m.size) return 5;
    return net.last === k ? 30 : net.last ? 10 : 20;
  }
  F.wants = wants;
  /**
   * Where the gases `fout` ({fluid: amount}) of machine `b` go: a network takes only one of them.
   * Returns {put: [[net, fluid, amount]], full: the first gas left without room (or null), none: {gas: true} for
   * the gases that have no network of their own, full or not}.
   */
  F.plan = function (b, fout) {
    const ns = b.fnets || [], pairs = [], left = {}, none = {}, holds = ns.map(function (n) { return n.amount > 0 ? n.fluid : null; }), room = ns.map(function (n) { return n.cap - n.amount; });
    for (const k in fout) {
      const mine = [];
      left[k] = fout[k]; none[k] = true;
      for (let i = 0; i < ns.length; i++) { const v = suits(b, ns[i], k, fout); if (v > 0) mine.push({ k: k, i: i, v: v }); }
      const good = mine.some(function (p) { return p.v > 5; });
      for (let n = 0; n < mine.length; n++) if (!good || mine[n].v > 5) pairs.push(mine[n]);
    }
    pairs.sort(function (p, q) { return q.v - p.v; });
    const put = [];
    for (let n = 0; n < pairs.length; n++) {
      const p = pairs[n];
      if (holds[p.i] !== null && holds[p.i] !== p.k) continue;
      none[p.k] = false;
      const t = Math.min(room[p.i], left[p.k]);
      if (t <= 1e-9) continue;
      holds[p.i] = p.k; room[p.i] -= t; left[p.k] -= t;
      put.push([ns[p.i], p.k, t]);
    }
    let full = null;
    for (const k in fout) if (left[k] > 1e-6 && !full) full = k;
    return { put: put, full: full, none: none };
  };
  F.noRoomFor = function (b, fout) { return F.plan(b, fout).full; };
  /** Push the gases of a batch into the networks. Returns null, or the gas that has no room (nothing goes in then). */
  F.giveAll = function (b, fout) {
    const p = F.plan(b, fout);
    if (p.full) return p.full;
    for (let i = 0; i < p.put.length; i++) { const e = p.put[i]; e[0].fluid = e[1]; e[0].amount += e[2]; }
    return null;
  };
  /** Has gas `k` of machine `b` a network of its own, full or not? */
  F.hasNet = function (b, k) { const fout = b.recipe && CO.RECIPES[b.recipe].fout; return !!fout && F.plan(b, fout).none[k] === false; };
  /**
   * A machine with several gases is stopped: let out what sits in the wrong pipes. A network holding one of its
   * gases that none of the buildings on it uses, though they wait for another, is emptied; and when a gas has no
   * network at all, a store of the other one moves to the network whose buildings use it.
   */
  const LEAK = 30;
  F.sortOut = function (b, fout, dt) {
    const ns = b.fnets || [], gases = Object.keys(fout);
    if (gases.length < 2) return;
    const drop = function (net, n) { net.amount -= n; if (net.amount <= 1e-6) { net.amount = 0; net.fluid = null; } };
    const none = F.plan(b, fout).none, stuck = gases.some(function (k) { return none[k]; });
    for (let i = 0; i < ns.length; i++) {
      const net = ns[i];
      if (net.only || net.amount <= 0 || gases.indexOf(net.fluid) < 0) continue;
      const w = wants(net), f = net.fluid, n = Math.min(net.amount, LEAK * dt);
      if (w.has(f)) continue;
      if (gases.some(function (k) { return w.has(k); })) { drop(net, n); continue; }
      if (!stuck) continue;
      const to = ns.find(function (o) { return o !== net && (o.only === f || ((o.amount <= 0 || o.fluid === f) && wants(o).has(f))); });
      if (!to) continue;
      const t = Math.min(n, to.cap - to.amount);
      if (t > 0) { to.fluid = f; to.amount += t; }
      drop(net, n);
    }
  };
  /** Empty the network of a pipe or a tank (the player asks for it in Infos). */
  F.purge = function (b) { if (b.fnet) { b.fnet.amount = 0; b.fnet.fluid = null; b.fnet.last = null; } };
  /** Put up to `n` of `fluid` into the networks around `b`; returns what went in. */
  F.give = function (b, fluid, n) {
    const ns = b.fnets;
    if (!ns || n <= 0) return 0;
    let put = 0;
    for (let i = 0; i < ns.length && put < n; i++) {
      const net = ns[i];
      if (net.fluid !== fluid && net.amount > 0) continue;
      const t = Math.min(net.cap - net.amount, n - put);
      if (t <= 0) continue;
      net.fluid = fluid; net.amount += t; put += t;
    }
    return put;
  };
  CO.on('loaded', function () { F.nets = []; F.ver = -1; });
})(window.CO = window.CO || {});
