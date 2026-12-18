/*
 * fluid.js — fluids in pipes (water and oil on the Terre; brine, steam and gases on Borée).
 *
 * Pipes and tanks ("conductors") that are joined form a network: a shared store that holds every fluid
 * put into it side by side. Each fluid has the whole capacity of the network to itself (100 per pipe plus
 * each tank's capacity), so one fluid never takes the room of another: a pipe carrying chlorine and
 * hydrogen keeps both, and each machine takes what it uses. There is no pressure or flow speed: what a
 * pump puts in is available at once to every machine on the network.
 * A pipe joins through its open ends only (b.pm, set as the line is drawn: see world.setEnds): what an end
 * touches, and the pipes whose ends touch it. So two lines laid side by side stay apart, while a line
 * ending against the flank of another joins it. Two tanks that touch are joined. An underground pipe opens
 * at its back and is joined to its other end (world.mate), whatever lies between them.
 * Other fluid buildings (pumps, steam plants, refineries) do not conduct: they use every network with a
 * pipe end (or a tank) touching their footprint.
 *
 * Contents survive changes of the pipe layout: before rebuilding, each network's content is shared out
 * between its conductors in proportion to their capacity (b.fm = {fluid: amount}), and the new networks
 * add them back up.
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

  // ---- what a network holds
  /** Amount of `k` in network `net`. */
  function has(net, k) { return net.c[k] || 0; }
  F.has = has;
  /** Fluids held by `net`, the largest first: [[fluid, amount]]. */
  F.contents = function (net) {
    const out = [];
    for (const k in net.c) if (net.c[k] > 1e-6) out.push([k, net.c[k]]);
    return out.sort(function (a, b) { return b[1] - a[1]; });
  };
  /** The fluid a network shows (the largest share of its room), or null when empty. */
  F.main = function (net) {
    if (!net) return null;
    let best = null, bv = 1e-6;
    for (const k in net.c) if (net.c[k] > bv) { bv = net.c[k]; best = k; }
    return best;
  };
  function drop(net, k, n) { net.c[k] = has(net, k) - n; if (net.c[k] <= 1e-6) delete net.c[k]; }
  /** May `net` take fluid `k`? (a flare glued to a machine takes nothing but its gas) */
  function accepts(net, k) { return !net.only || net.only === k; }

  /** Share the content of every network back into its conductors. */
  function writeBack() {
    for (let i = 0; i < F.nets.length; i++) {
      const net = F.nets[i];
      for (let j = 0; j < net.parts.length; j++) {
        const b = net.parts[j], f = net.cap > 0 ? capOf(b) / net.cap : 0;
        b.fm = {};
        for (const k in net.c) if (net.c[k] * f > 1e-6) b.fm[k] = net.c[k] * f;
      }
    }
  }
  /** What one conductor holds, {fluid: amount} (for saves). */
  F.contentOf = function (b) {
    const net = b.fnet;
    if (net && F.ver === world.version) {
      const out = {}, f = net.cap > 0 ? capOf(b) / net.cap : 0;
      for (const k in net.c) if (net.c[k] * f > 1e-6) out[k] = net.c[k] * f;
      return out;
    }
    return b.fm || {};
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
      const net = { id: nets.length, parts: [], users: [], cap: 0, c: {} };
      const stack = [s]; s.fnet = net;
      while (stack.length) {
        const b = stack.pop();
        net.parts.push(b); net.cap += capOf(b);
        for (const k in b.fm || {}) if (b.fm[k] > 0) net.c[k] = has(net, k) + b.fm[k];
        neighbours(b, function (n, d) { if (conducts(n) && !n.fnet && joins(b, n, d)) { n.fnet = net; stack.push(n); } });
        if (b.def.under) { const m = world.mate(b); if (conducts(m) && !m.fnet) { m.fnet = net; stack.push(m); } }
      }
      for (const k in net.c) net.c[k] = Math.min(net.cap, net.c[k]);
      nets.push(net);
    }
    // users: fluid buildings touching an end of a pipe (or a tank)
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
        const net = { id: -1, parts: [], users: [b, n], cap: PIPE_CAP, c: {}, only: b.def.gas, flare: b };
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

  /** Can `b` draw fluid `k` from network `net`? (a liquid does not climb above its network's top, see boree.js) */
  function reaches(b, net, k) { return net.top == null || !CO.ITEMS[k].liquid || CO.boree.level(b.x, b.y) <= net.top; }
  F.reaches = reaches;
  /** Amount of `fluid` within reach of building `b`. */
  F.amount = function (b, fluid) {
    const ns = b.fnets;
    if (!ns) return 0;
    let a = 0;
    for (let i = 0; i < ns.length; i++) if (reaches(b, ns[i], fluid)) a += has(ns[i], fluid);
    return a;
  };
  /** Free room for `fluid` around `b`, in the networks it may go into. */
  F.room = function (b, fluid) {
    const ns = outlets(b, fluid);
    let r = 0;
    for (let i = 0; i < ns.length; i++) r += Math.max(0, ns[i].cap - has(ns[i], fluid));
    return r;
  };
  /** Take up to `n` of `fluid` from the networks around `b`; returns what was taken. */
  F.take = function (b, fluid, n) {
    const ns = b.fnets;
    if (!ns || n <= 0) return 0;
    let got = 0;
    for (let i = 0; i < ns.length && got < n; i++) {
      const net = ns[i];
      if (!reaches(b, net, fluid)) continue;
      const t = Math.min(has(net, fluid), n - got);
      if (t <= 0) continue;
      drop(net, fluid, t); got += t;
    }
    return got;
  };
  /**
   * May `b` start its batch of `n` of `fluid`, or must it leave some to the others? A machine whose recipe is marked
   * `spare` (the neutraliser) takes only what is left once each other user of the fluid can make one batch.
   */
  F.leavesEnough = function (b, fluid, n) {
    const ns = b.fnets || [];
    let keep = 0, have = 0, cap = 0;
    for (let i = 0; i < ns.length; i++) {
      const net = ns[i];
      if (!has(net, fluid)) continue;
      have += has(net, fluid); cap += net.cap;
      for (let k = 0; k < net.users.length; k++) {
        const u = net.users[k], r = u !== b && u.kind === 'machine' && u.recipe && CO.RECIPES[u.recipe];
        if (r && !r.spare && r.fin && r.fin[fluid]) keep += r.fin[fluid];
      }
    }
    return have >= n + Math.max(0, Math.min(keep, cap - n - 20)) - 1e-6;   // never more than the pipes can hold
  };
  /** Gas a flare leaves in its pipes for the machines and lines that need it: never more than this, nor than half the pipes. */
  F.FLARE_KEEP = 300;
  function needsGas(u, gas) {
    if (u.site || u.kind === 'heat_src') return false;
    if (u.kind === 'machine') { const r = u.recipe && CO.RECIPES[u.recipe]; return !!(r && r.fin && r.fin[gas]); }
    return !!(u.def.gas && u.def.gas[gas]);
  }
  function spare(net, gas) {
    const have = has(net, gas);
    if (have <= 0) return 0;
    return Math.max(0, have - (net.users.some(function (u) { return needsGas(u, gas); }) ? Math.min(F.FLARE_KEEP, net.cap / 2) : 0));
  }
  /** What flare `b` may burn now: all the gas of its pipes, less what it leaves to the others on them. */
  F.spareGas = function (b) { return (b.fnets || []).reduce(function (n, net) { return n + spare(net, b.def.gas); }, 0); };
  /** Flare `b` burns up to `n` of its gas; returns what burned. */
  F.burnGas = function (b, n) {
    const ns = b.fnets || [], gas = b.def.gas;
    let got = 0;
    for (let i = 0; i < ns.length && got < n; i++) {
      const t = Math.min(spare(ns[i], gas), n - got);
      if (t <= 0) continue;
      drop(ns[i], gas, t); got += t;
    }
    return got;
  };
  /** Add to set `s` the fluids building `b` consumes. */
  function uses(b, s) {
    const d = b.def;
    if (b.kind === 'machine') {
      const add = function (r) { for (const k in r.fin || {}) s.add(k); };
      if (b.recipe) add(CO.RECIPES[b.recipe]);
      else for (const id in CO.RECIPES) if (CO.RECIPES[id].machine === b.type) add(CO.RECIPES[id]);
    }
    if (d.steam) s.add('steam');
    if (d.water) s.add(d.cool || 'water');
    if (typeof d.gas === 'string') s.add(d.gas); else if (d.gas) for (const k in d.gas) s.add(k);
    return s;
  }
  /**
   * What the buildings on `net` consume, its users that consume any fluid and whether it has a tank. Asked many times
   * a tick, so kept on the network (a new one after every rebuild) until one of its machines changes recipe.
   */
  function usage(net) {
    let u = net.usage;
    if (u) for (let i = 0; i < u.machines.length; i++) if (u.machines[i].recipe !== u.recipes[i]) { u = null; break; }
    if (u) return u;
    u = net.usage = { wants: new Set(), drinkers: [], machines: [], recipes: [], tank: net.parts.some(function (q) { return q.kind === 'fluid_tank'; }) };
    for (let i = 0; i < net.users.length; i++) {
      const b = net.users[i], s = uses(b, new Set());
      if (s.size) u.drinkers.push(b);
      s.forEach(function (k) { u.wants.add(k); });
      if (b.kind === 'machine') { u.machines.push(b); u.recipes.push(b.recipe); }
    }
    return u;
  }
  /** Fluids the buildings on `net` consume. */
  function wants(net) { return new Set(usage(net).wants); }
  F.wants = wants;
  /**
   * The networks around `b` that fluid `k` may go into, best first: those whose buildings use it, then those with a
   * tank to store it, then those already holding some, then free pipes. A pipe leading only to machines that use
   * other fluids takes none: a boiler's steam does not go and cool down in the chlorine pipe of a neutraliser.
   */
  function outlets(b, k) {
    const ns = b.fnets, out = [];
    if (!ns) return out;
    const other = function (u) { return u !== b; };
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i];
      if (!accepts(n, k)) continue;
      const u = usage(n), r = u.wants.has(k) ? 0 : u.tank ? 1 : has(n, k) > 0 ? 2 : u.drinkers.some(other) ? 4 : 3;
      if (r < 4) out.push({ n: n, r: r, i: i });
    }
    if (out.length > 1) out.sort(function (p, q) { return p.r - q.r || p.i - q.i; });
    for (let i = 0; i < out.length; i++) out[i] = out[i].n;
    return out;
  }
  F.outlets = outlets;
  /** The first fluid of `fout` ({fluid: amount}) that machine `b` has no room for, or null. */
  F.noRoomFor = function (b, fout) {
    for (const k in fout) if (F.room(b, k) < fout[k] - 1e-6) return k;
    return null;
  };
  /** Push the fluids of a batch into the networks. Returns null, or the fluid that has no room (nothing goes in then). */
  F.giveAll = function (b, fout) {
    const full = F.noRoomFor(b, fout);
    if (full) return full;
    for (const k in fout) {
      let left = fout[k];
      const ns = outlets(b, k);
      for (let i = 0; i < ns.length && left > 1e-9; i++) {
        const t = Math.min(left, ns[i].cap - has(ns[i], k));
        if (t <= 0) continue;
        ns[i].c[k] = has(ns[i], k) + t; left -= t;
      }
    }
    return null;
  };
  /** Has fluid `k` of machine `b` a pipe to go into, full or not? */
  F.hasNet = function (b, k) { return outlets(b, k).length > 0; };
  /** Empty the network of a pipe or a tank of fluid `k`, or of everything (the player asks for it in Infos). */
  F.purge = function (b, k) { if (b.fnet) { if (k) delete b.fnet.c[k]; else b.fnet.c = {}; } };
  /** Put up to `n` of `fluid` into the networks around `b`; returns what went in. */
  F.give = function (b, fluid, n) {
    if (n <= 0) return 0;
    const ns = outlets(b, fluid);
    let put = 0;
    for (let i = 0; i < ns.length && put < n; i++) {
      const t = Math.min(ns[i].cap - has(ns[i], fluid), n - put);
      if (t <= 0) continue;
      ns[i].c[fluid] = has(ns[i], fluid) + t; put += t;
    }
    return put;
  };
  CO.on('loaded', function () { F.nets = []; F.ver = -1; });
})(window.CO = window.CO || {});
