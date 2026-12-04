/*
 * sim.js — the factory simulation (fixed time step).
 *
 * Items travel on belts as a sorted list of {t: itemId, p: progress 0..1, f: side it came from}.
 * `p` runs along the tile; an item entering from the side first slides to the tile centre
 * (p 0 → 0.5) then moves forward (p 0.5 → 1), which gives natural looking corners and merges.
 * Every building gets `insert(target, item, travelDir, carry, source)` offered by its neighbours;
 * it returns true when it accepted the item. This single rule drives the whole logistics.
 */
(function (CO) {
  'use strict';
  const DX = CO.DX, DY = CO.DY, world = CO.world, ITEMS = CO.ITEMS, RECIPES = CO.RECIPES;
  const GAP = 0.33;            // minimum spacing between two items on a belt
  const TUNNEL_SPEED = 3.2;
  const OUT_CAP = 8;           // output buffer size of machines
  const DRIVER_SPEED = 24;     // mass driver shots, tiles per second
  const sim = CO.sim = {};
  // Splitters, mergers, gates, junctions and chests pass 15 items/s: more than an armored belt (14.5/s).
  const ROUTER_DELAY = 1 / 15, CHEST_DELAY = 1 / 15, UNLOAD_DELAY = 0.1;
  const EPS = 1e-6;            // delays are whole numbers of 1/60 s ticks: do not lose one to rounding
  const TICK = 1 / 60;         // fixed simulation step (see main.js)
  /** Logistics constants, exposed so the UI can show exact throughputs. */
  sim.K = { gap: GAP, tunnelSpeed: TUNNEL_SPEED, routerDelay: ROUTER_DELAY, chestDelay: CHEST_DELAY, unloadDelay: UNLOAD_DELAY, tunnelRange: 4 };
  CO.fx = [];                  // floating "+12" texts, drawn by render.js
  let tick = 0;                // simulation steps, for the turns between a ramp and the side inputs of its landing
  let carryAge = 0;            // Borée: age of the perishable item being handed over (slides, routers, ramps)
  sim.shots = [];              // mass driver volleys in flight: {from, to, items, t, dur}

  // ------------------------------------------------------------- statistics
  // Three flows per item, one bucket per simulated second over the last minute:
  // p = produced, u = used (machines, labs, station deliveries), s = sold (seller, Port surplus).
  let cur = { p: {}, u: {}, s: {} }, curMoney = 0, tAcc = 0;
  const buckets = [], moneyBuckets = [];
  function bump(map, item, n) { map[item] = (map[item] || 0) + n; }
  sim.countProduced = function (item, n) { bump(CO.state.stats.produced, item, n); bump(cur.p, item, n); };
  sim.countUsed = function (item, n) { bump(cur.u, item, n); };
  sim.countSold = function (item, n) { bump(cur.s, item, n); };
  sim.countIncome = function (n) { curMoney += n; };
  function windowSeconds() { return Math.max(15, buckets.length + tAcc); }
  function perMin(kind, item) {
    let s = cur[kind][item] || 0;
    for (let i = 0; i < buckets.length; i++) s += buckets[i][kind][item] || 0;
    return s * 60 / windowSeconds();
  }
  /** Items produced / used / sold per minute (rolling window of the last minute). */
  sim.ratePerMin = function (item) { return perMin('p', item); };
  sim.usePerMin = function (item) { return perMin('u', item); };
  sim.soldPerMin = function (item) { return perMin('s', item); };
  sim.moneyPerMin = function () {
    let s = curMoney;
    for (let i = 0; i < moneyBuckets.length; i++) s += moneyBuckets[i];
    return s * 60 / windowSeconds();
  };
  // Longer history for the curves of the Production tab: three rings of at most 60 samples, one sample
  // per 1 s, 10 s and 60 s (so 1 min, 10 min and 1 h of history). Not saved: it restarts with the page.
  sim.HIST = [{ label: '1 min', step: 1 }, { label: '10 min', step: 10 }, { label: '1 h', step: 60 }];
  const HIST_LEN = 60;
  const rings = [[], [], []], accs = [null, null, null];
  function newAcc() { return { p: {}, u: {}, m: 0, n: 0, ps: 0, pd: 0 }; }
  function addInto(acc, b, money) {
    for (const k in b.p) acc.p[k] = (acc.p[k] || 0) + b.p[k];
    for (const k in b.u) acc.u[k] = (acc.u[k] || 0) + b.u[k];
    acc.m += money; acc.n++;
    acc.ps += CO.power ? CO.power.supply : 0; acc.pd += CO.power ? CO.power.demand : 0;
  }
  function pushHistory(b, money) {
    for (let r = 0; r < 3; r++) {
      const acc = accs[r] || (accs[r] = newAcc());
      addInto(acc, b, money);
      if (acc.n < sim.HIST[r].step) continue;
      rings[r].push(acc); accs[r] = null;
      if (rings[r].length > HIST_LEN) rings[r].shift();
    }
  }
  /**
   * Values (oldest first) at resolution `res` of `kind`: 'p' produced, 'u' used (items per minute),
   * 'm' income (credits per minute), 'ps' / 'pd' power supply / demand (average kW).
   */
  sim.history = function (res, kind, item) {
    const ring = rings[res], f = 60 / sim.HIST[res].step, out = new Array(ring.length);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      out[i] = kind === 'ps' || kind === 'pd' ? a[kind] / a.n : (kind === 'm' ? a.m : a[kind][item] || 0) * f;
    }
    return out;
  };

  sim.resetStats = function () {
    cur = { p: {}, u: {}, s: {} }; curMoney = 0; tAcc = 0; buckets.length = 0; moneyBuckets.length = 0;
    for (let r = 0; r < 3; r++) { rings[r].length = 0; accs[r] = null; }
    CO.fx.length = 0; sim.shots.length = 0;
  };
  // A new or loaded game must not inherit the gauges (nor the volleys in flight) of the previous one.
  CO.on('loaded', sim.resetStats);

  // --------------------------------------------------------------- helpers
  /** Direction in which building `n` pushes items into cell (x,y), or -1. */
  function outputsTo(n, x, y) {
    switch (n.kind) {
      case 'belt': case 'tunnel_out':
        return (n.x + DX[n.dir] === x && n.y + DY[n.dir] === y) ? n.dir : -1;
      case 'unloader':
        return (n.x + DX[n.dir] === x && n.y + DY[n.dir] === y) ? n.dir : -1;
      case 'junction': {                                 // straight through, when something feeds the opposite side
        for (let d = 0; d < 4; d++) {
          if (n.x + DX[d] !== x || n.y + DY[d] !== y) continue;
          const back = world.at(n.x - DX[d], n.y - DY[d]);
          return back && back.kind !== 'junction' && outputsTo(back, n.x, n.y) === d ? d : -1;
        }
        return -1;
      }
      case 'router': {
        if (n.type !== 'merger') {
          for (let k = 0; k < 3; k++) {
            const d = (n.dir + 3 + k) & 3;
            if (n.x + DX[d] === x && n.y + DY[d] === y) return d;
          }
          return -1;
        }
        return (n.x + DX[n.dir] === x && n.y + DY[n.dir] === y) ? n.dir : -1;
      }
      case 'chest': case 'machine': case 'drill': case 'driver': case 'drone_requester': {
        if (n.kind === 'driver' && n.target) return -1;    // a launcher sends through the air, not to its front
        const fc = n.fc;
        for (let i = 0; i < fc.length; i += 2) if (fc[i] === x && fc[i + 1] === y) return n.dir;
        return -1;
      }
    }
    return -1;
  }
  sim.outputsTo = outputsTo;

  /** The item neighbour `n` is ready to push in direction `d`, or null (what it holds may well want to go elsewhere). */
  function waiting(n, d) {
    if (n.site) return null;
    switch (n.kind) {
      case 'belt': case 'tunnel_out': {
        const it = n.items[0];
        return it && (it.p >= 1 || (it.p >= 0.95 && !n.melted && !n.nosteam)) ? it.t : null;
      }
      case 'router': {
        if (n.slot === null) return null;
        const g = routes(n, n.slot);
        for (let i = 0; i < g.length; i++) if (g[i].indexOf(d) >= 0) return n.slot;
        return null;
      }
      case 'unloader': return n.slot;
      case 'junction': return n.slots[d];
      case 'chest': return n.q.length && !(n.def.batch && !n.release) ? n.q[0] : null;
      case 'drone_requester': return n.q.length ? n.q[0] : null;
      case 'machine': return n.outBuf.length ? n.outBuf[0] : null;
      case 'drill': return n.out.length ? n.out[0] : null;
      case 'driver': return !n.target && n.q.length ? n.q[0] : null;
    }
    return null;
  }
  /** Borée: could `b` ever take `item` from `n`? (not uphill, nothing heavy on a noria or an open lake…) */
  function couldTake(b, n, item) {
    if (b.def.planet !== 3) return true;
    return CO.boree.canPass(n, b) && (!(b.def.slide || b.def.lift) || CO.boree.beltTakes(b, item));
  }

  /**
   * Fairness when several inputs compete for the same building: an input yields to any waiting one that was
   * served longer ago (so two or three lines merging take turns instead of starving). It never yields for ever: after a second without the other one coming, it goes on (and tries again 20 items later).
   */
  function contested(b, dir) {
    if (dir < 0 || !rival(b, dir)) { b.yieldN = 0; return false; }
    if ((b.yieldN = (b.yieldN || 0) + 1) <= 60) return true;
    if (b.yieldN > 80) b.yieldN = 0;
    return false;
  }
  let serial = 0;
  function served(b, dir) {
    if (dir < 0) return;                                     // handed over by a porter, not by a neighbour
    if (b.lastIn !== dir) b.yieldN = 0;
    b.lastIn = dir;
    (b.seen || (b.seen = [0, 0, 0, 0]))[dir] = ++serial;
  }
  function rival(b, dir) {
    const head = (b.dir + 2) & 3, seen = b.seen;
    if (!seen) return false;
    for (let d = 0; d < 4; d++) {
      if (d === dir || d === head || seen[d] >= seen[dir]) continue;
      const n = world.at(b.x - DX[d], b.y - DY[d]);
      if (!n || n === b || outputsTo(n, b.x, b.y) !== d) continue;
      const item = waiting(n, d);
      if (item !== null && couldTake(b, n, item)) return true;
    }
    return false;
  }

  sim.findExit = function (b) {
    if (b.linkVer === world.version) return b.link;
    b.link = null; b.linkVer = world.version;
    for (let k = 1; k <= 5; k++) {
      const n = world.at(b.x + DX[b.dir] * k, b.y + DY[b.dir] * k);
      if (!n) continue;
      if (n.kind === 'tunnel_out' && n.dir === b.dir) { if (!b.def.jump || CO.boree.level(n.x, n.y) <= CO.boree.level(b.x, b.y)) b.link = n; break; }   // Borée's ramps: flat or down, never up
      if (n.kind === 'tunnel_in' && n.dir === b.dir) break;
    }
    return b.link;
  };

  // ------------------------------------------------------------ insertion
  function insert(t, item, dir, carry, src) {
    if (t.site) return false;                                // not built yet
    if (src && t.def.planet === 3 && !CO.boree.canPass(src, t)) return false;   // Borée: nothing climbs but on a lift
    switch (t.kind) {
      case 'belt': case 'tunnel_in': return beltIn(t, item, dir, carry);
      case 'tunnel_out': return t.def.jump ? landingIn(t, item, dir, carry) : false;
      case 'router': return routerIn(t, item, dir);
      case 'junction':
        if (t.slots[dir] !== null) return false;
        t.slots[dir] = item; t.timers[dir] = 0; return true;
      case 'chest':
        if (dir === ((t.dir + 2) & 3) || t.q.length >= CO.chestCap(t.def)) return false;
        t.q.push(item); return true;
      case 'drone_provider':                                 // filled by belts on any side, emptied by drones
        if (t.q.length >= t.def.capacity) return false;
        t.q.push(item); return true;
      case 'machine': return machineIn(t, item, dir);
      case 'driver':                                         // only a linked launcher loads from belts (any side)
        if (!driverTarget(t) || t.q.length + t.incoming >= t.def.capacity) return false;
        if (t.def.lightOnly && ITEMS[item].heavy) return false;
        t.q.push(item); return true;
      case 'lab': return labIn(t, item);
      case 'generator': return CO.power.fuelIn(t, item);
      case 'heat_src': return CO.boree.fuelIn(t, item);
      case 'launch_pad': return CO.orbit.padIn(t, item);
      case 'seller': {
        if (t.def.dump) { sim.countUsed(item, 1); return true; }   // Borée: thrown into the crevasse
        const p = ITEMS[item].price; CO.addMoney(p); t.pend += p; sim.countSold(item, 1); return true;
      }
      case 'port': return portIn(t, item);
      case 'ktube': case 'kbooster': case 'krelay': return CO.tubes.put(t, item);   // into Kéora's network
      case 'ksilo':
        if (t.q.length >= t.def.capacity) return false;
        t.q.push(item); return true;
    }
    return false; // drills and tunnel exits (but Borée's landings) accept nothing from belts
  }
  sim.insert = insert;

  function beltIn(b, item, dir, carry) {
    if (dir === ((b.dir + 2) & 3)) return false;            // head-on
    if ((b.def.slide || b.def.lift) && !CO.boree.beltTakes(b, item)) return false;
    const its = b.items, n = its.length;
    // No room at the entrance? An item handed over with no carry (chest, splitter…) may start up to one
    // tick behind the edge, so the spacing stays exactly GAP instead of being rounded up to whole ticks.
    const slack = carry === 0 ? (b.def.speed || TUNNEL_SPEED) * TICK : 0;
    if (n && its[n - 1].p < carry + GAP - slack) return false;
    if (contested(b, dir)) return false;                     // let the other input go first
    const it = { t: item, p: n ? Math.min(carry, its[n - 1].p - GAP) : carry, f: (dir + 2) & 3 };
    if (carryAge > 0 && ITEMS[item].perish) it.a = carryAge;
    its.push(it);
    served(b, dir);
    return true;
  }

  function exitIn(ex, item, age) {
    if (ex.site) return false;
    const its = ex.items;
    if (its.length && its[its.length - 1].p < 0.5 + GAP) { ex.jumpTick = tick; return false; }
    its.push(age > 0 ? { t: item, p: 0.5, f: (ex.dir + 2) & 3, a: age } : { t: item, p: 0.5, f: (ex.dir + 2) & 3 });
    ex.jumpLast = true;
    return true;
  }
  /** Borée: a ramp's landing also takes items from its back and sides, in turn with the ramp when both wait. */
  function landingIn(t, item, dir, carry) {
    if (!t.jumpLast && t.jumpTick >= tick - 2) return false;
    if (!beltIn(t, item, dir, carry)) return false;
    t.jumpLast = false;
    return true;
  }

  function routerIn(b, item, dir) {
    if (b.slot !== null) return false;
    if (b.type !== 'merger') { if (dir !== b.dir) return false; }   // splitter, gates, inverted sorter: from the back
    else {
      if (dir === ((b.dir + 2) & 3)) return false;
      if (contested(b, dir)) return false;
    }
    served(b, dir);
    b.slot = item; b.timer = 0; b.slotA = carryAge;
    return true;
  }

  function machineIn(b, item, dir) {
    if (dir === ((b.dir + 2) & 3)) return false;             // front side is the output
    if (b.def.mode === 'kiln' && b.crafting) return false;   // a crucible takes nothing while its batch bakes
    let rec = b.recipe ? RECIPES[b.recipe] : null;
    if (rec && rec.cat === item) {                           // catalyst: one in use, one spare
      if ((b.inBuf[item] || 0) >= 2) return false;
      b.inBuf[item] = (b.inBuf[item] || 0) + 1;
      return true;
    }
    if (!rec) {
      // No recipe yet: auto-pick only when the item identifies exactly one unlocked recipe.
      let found = null, count = 0;
      for (const id in RECIPES) {
        const r = RECIPES[id];
        if (r.machine === b.type && r.in[item] && CO.isRecipeUnlocked(id)) { found = r; count++; }
      }
      if (count !== 1) return false;
      b.recipe = found.id; rec = found;
    }
    const need = rec.in[item];
    if (!need) return false;
    const have = b.inBuf[item] || 0;
    if (have >= (b.def.mode === 'kiln' ? need * b.def.batch : need * 2)) return false;
    if (b.def.mode === 'kiln' && !have) b.waitT = 0;
    b.inBuf[item] = have + 1;
    return true;
  }
  sim.machineIn = machineIn;

  /**
   * Labs feed the active research first; anything a future research will need goes to the shared
   * lab reserve (spent as soon as that research starts), so a mixed belt never jams a lab.
   */
  function labIn(b, item) {
    const st = CO.state;
    if (!(b.pw > 0)) return false;                           // an unpowered lab takes nothing
    if (st.research) {
      const need = CO.TECHS[st.research].cost[item] || 0, have = st.researchProg[item] || 0;
      if (have < need) {
        st.researchProg[item] = have + 1; sim.countUsed(item, 1);
        if (CO.researchDone()) CO.completeResearch();
        return true;
      }
    }
    if (CO.bankRoom(item) <= 0) return false;
    st.researchBank[item] = (st.researchBank[item] || 0) + 1; sim.countUsed(item, 1);
    return true;
  }

  function portIn(b, item) {
    const st = CO.state, ph = CO.getPhase(st.phase);
    if (CO.contracts.deliver(item)) { sim.countUsed(item, 1); return true; }   // accepted contracts come first
    const need = ph.need[item] || 0, have = st.phaseHave[item] || 0;
    if (have < need) {
      st.phaseHave[item] = have + 1; st.stats.delivered++; sim.countUsed(item, 1);
      if (CO.phaseDone()) CO.completePhase();
    } else if (b.q && b.def.capacity && b.q.length < b.def.capacity) {
      b.q.push(item);                            // Sylve's Port keeps the surplus, like a warehouse
    } else {                                   // surplus is sold at the fixed price
      const p = ITEMS[item].price; CO.addMoney(p); b.pend += p; sim.countSold(item, 1);
    }
    return true;
  }
  /** Hand `item` to building `t` as a neighbour would (Sylve's porters deliver through it). */
  sim.insert = function (t, item) { return insert(t, item, -1, 0, null); };

  // -------------------------------------------------------------- updaters
  function updateBelt(b, dt) {
    const its = b.items;
    if (!its.length) return;
    const d = b.def, ice = d.planet === 3;
    let step = (d.speed || TUNNEL_SPEED) * dt;
    if (ice) step *= CO.boree.beltFactor(b, dt) * CO.lvlSpeed(b);   // Borée: downhill, melted, storm, out of steam, upgrade level
    let prev = Infinity, i = 0;
    while (i < its.length) {
      const it = its[i];
      if (ice && !d.insulated && ITEMS[it.t].perish) {       // perishable: melts on an open slide
        it.a = (it.a || 0) + dt;
        if (it.a >= ITEMS[it.t].perish) { its.splice(i, 1); b.lost = (b.lost || 0) + 1; continue; }
      }
      let np = it.p + step;
      if (np > prev - GAP) np = Math.max(it.p, prev - GAP);
      if (np >= 1) {                                         // front item reached the end
        let ok;
        carryAge = it.a || 0;
        if (b.kind === 'tunnel_in') { const ex = sim.findExit(b); ok = ex ? exitIn(ex, it.t, carryAge) : false; }
        else {
          const t = world.at(b.x + DX[b.dir], b.y + DY[b.dir]);
          ok = t ? insert(t, it.t, b.dir, np - 1, b) : false;
        }
        carryAge = 0;
        if (ok) { its.splice(i, 1); continue; }
        np = 1;
      }
      it.p = np; prev = np; i++;
    }
  }

  /** Where router `b` may send `item`: groups of directions tried in order of priority; inside a group, round robin. */
  function routes(b, item) {
    const F = b.dir, L = (b.dir + 3) & 3, R = (b.dir + 1) & 3;
    switch (b.def.route || b.type) {
      case 'merger': return [[F]];
      case 'weight': return ITEMS[item].heavy ? [[F]] : [[L, R]];   // Borée: heavy straight on, light to the sides
      case 'overflow': return [[F], [L, R]];                   // front first, the overflow to the sides
      case 'underflow': return [[L, R], [F]];                  // sides first, the front only when they are full
      case 'sorter_inv': return b.filter && item === b.filter ? [[L, R]] : [[F]];   // strict: never anywhere else
      default: return b.filter ? (item === b.filter ? [[F]] : [[L, R]]) : [[F, L, R]];   // splitter
    }
  }
  sim.routes = routes;
  function updateRouter(b, dt) {
    if (b.slot === null) return;
    b.timer += dt;
    if (b.timer < ROUTER_DELAY - EPS) return;
    const item = b.slot, groups = routes(b, item);
    for (let g = 0; g < groups.length; g++) {
      const c = groups[g], n = c.length;
      for (let k = 0; k < n; k++) {
        const d = c[(b.rr + k) % n];
        const t = world.at(b.x + DX[d], b.y + DY[d]);
        carryAge = b.slotA || 0;
        const ok = t && insert(t, item, d, 0, b);
        carryAge = 0;
        if (ok) { b.slot = null; b.rr = (b.rr + k + 1) % n; return; }
      }
    }
  }

  /** Junction: every item keeps going in its travel direction. */
  function updateJunction(b, dt) {
    for (let d = 0; d < 4; d++) {
      if (b.slots[d] === null) continue;
      b.timers[d] += dt;
      if (b.timers[d] < ROUTER_DELAY - EPS) continue;
      const t = world.at(b.x + DX[d], b.y + DY[d]);
      if (t && insert(t, b.slots[d], d, 0, b)) b.slots[d] = null;
    }
  }

  /**
   * Unloader: pulls items (the filtered one only, if set) out of the chests, machines, drills and
   * receiving mass drivers touching its three other sides, and pushes them out of its front.
   */
  function takeFrom(n, filter) {
    let arr = null;
    switch (n.kind) {
      case 'chest': case 'drone_provider': case 'drone_requester': arr = n.q; break;
      case 'machine': arr = n.outBuf; break;
      case 'drill': arr = n.out; break;
      case 'driver': if (!n.target) arr = n.q; break;
    }
    if (!arr || !arr.length) return null;
    if (!filter) return arr.shift();
    const i = arr.indexOf(filter);
    return i < 0 ? null : arr.splice(i, 1)[0];
  }
  function updateUnloader(b, dt) {
    b.timer += dt;
    if (b.slot === null && b.timer >= UNLOAD_DELAY - EPS) {
      const sides = [(b.dir + 2) & 3, (b.dir + 3) & 3, (b.dir + 1) & 3];   // back, left, right — in turn
      for (let k = 0; k < 3; k++) {
        const side = sides[(b.rr + k) % 3], n = world.at(b.x + DX[side], b.y + DY[side]);
        if (!n || n === b || n.site) continue;
        const it = takeFrom(n, b.filter);
        if (it) { b.slot = it; b.timer = 0; b.rr = (b.rr + k + 1) % 3; break; }
      }
    }
    if (b.slot !== null) {
      const t = world.at(b.x + DX[b.dir], b.y + DY[b.dir]);
      if (t && insert(t, b.slot, b.dir, 0, b)) b.slot = null;
    }
    b.status = b.slot !== null ? 'blocked' : b.timer < UNLOAD_DELAY * 2 ? 'work' : 'idle';
  }

  function updateChest(b, dt) {
    b.outT += dt;
    if (b.def.batch) {                                       // Borée's batch gate: lets them go 16 at a time
      if (!b.q.length) b.release = false;
      else if (b.q.length >= b.def.batch) b.release = true;
      if (!b.release) return;
    }
    if (b.q.length && b.outT >= CHEST_DELAY - EPS) {
      const t = world.at(b.x + DX[b.dir], b.y + DY[b.dir]);
      if (t && insert(t, b.q[0], b.dir, 0, b)) { b.q.shift(); b.outT = 0; }
    }
  }

  /** Push the first buffered item to one of the cells in front of the building. */
  function flush(b, arr) {
    if (sim.walkers) return false;                   // Sylve: outputs wait for a porter
    const fc = b.fc, n = fc.length >> 1, item = arr[0];
    for (let k = 0; k < n; k++) {
      const j = (b.rr + k) % n;
      const t = world.at(fc[j * 2], fc[j * 2 + 1]);
      if (t && insert(t, item, b.dir, 0, b)) { arr.shift(); b.rr = (j + 1) % n; return true; }
    }
    return false;
  }

  function updateDrill(b, dt) {
    if (b.out.length) flush(b, b.out);
    if (!b.ore) { b.status = 'idle'; b.wants = false; return; }
    if (b.out.length >= (sim.walkers ? 8 : 4)) { b.status = 'blocked'; b.wants = false; b.acc = Math.min(b.acc, 1); return; }   // Sylve: a bigger heap waits for the porters
    b.wants = true;
    const pw = b.pw || 0;
    if (pw <= 0) { b.status = 'nopower'; return; }
    b.acc += dt * CO.drillRate(b) * pw;
    b.status = 'work';
    if (b.acc >= 1) { b.acc -= 1; b.out.push(b.ore); sim.countProduced(b.ore, 1); }
  }

  function outTotal(rec) { let n = 0; for (const k in rec.out) n += rec.out[k]; return n; }
  sim.outTotal = outTotal;

  /**
   * Kéora's crucible: loads up to def.batch identical ores, then bakes them all at once (rec.time) when it
   * is full or def.wait seconds after the first one. It must first heat up to rec.temp; it heats while it
   * has something to bake and cools down when empty.
   */
  function updateKiln(b, dt) {
    if (b.outBuf.length) flush(b, b.outBuf);
    const rec = b.recipe ? RECIPES[b.recipe] : null, def = b.def, pw = b.pw || 0;
    const ore = rec ? Object.keys(rec.in)[0] : null, loaded = ore ? b.inBuf[ore] || 0 : 0;
    b.wants = !!rec && (b.crafting || loaded > 0);
    if (b.wants) b.heat = Math.min(def.maxHeat, (b.heat || 20) + def.heatRate * pw * CO.lvlSpeed(b) * dt);
    else b.heat = Math.max(20, (b.heat || 20) - def.cool * dt);
    if (!rec) { b.status = 'idle'; return; }
    if (b.wants && pw <= 0) { b.status = 'nopower'; return; }
    if (b.crafting) {
      if (b.heat < rec.temp) { b.status = 'heat'; return; }                  // still heating up
      if (b.prog < rec.time) { b.prog += dt * CO.mods.machine * pw * CO.lvlSpeed(b); b.status = 'work'; return; }
      const n = b.batchN || 0;
      if (b.outBuf.length + n * outTotal(rec) > Math.max(OUT_CAP, def.batch * outTotal(rec))) { b.status = 'blocked'; return; }
      for (const k in rec.out) { for (let i = 0; i < rec.out[k] * n; i++) b.outBuf.push(k); sim.countProduced(k, rec.out[k] * n); }
      b.crafting = false; b.prog = 0; b.batchN = 0;
      return;
    }
    if (!loaded) { b.status = 'idle'; return; }
    b.waitT = (b.waitT || 0) + dt;
    const units = Math.floor(loaded / rec.in[ore]);
    if (units >= def.batch || (units > 0 && b.waitT >= def.wait)) {
      b.inBuf[ore] -= units * rec.in[ore]; sim.countUsed(ore, units * rec.in[ore]);
      b.batchN = units; b.crafting = true; b.prog = 0;
      b.status = b.heat >= rec.temp ? 'work' : 'heat';
    } else b.status = 'fill';
  }
  /**
   * Kéora's crystalliser: up to def.slots crystals grow at once, each needing rec.time seconds of darkness
   * (they grow at the speed of 1 − daylight: fully at night, hardly by day).
   */
  function updateGrower(b, dt) {
    if (b.outBuf.length) flush(b, b.outBuf);
    const rec = b.recipe ? RECIPES[b.recipe] : null, def = b.def, pw = b.pw || 0, dark = 1 - CO.daylight();
    const slots = b.slots || (b.slots = []);
    if (rec) while (slots.length < def.slots) {                              // plant a new crystal
      let can = true;
      for (const k in rec.in) if ((b.inBuf[k] || 0) < rec.in[k]) { can = false; break; }
      if (!can) break;
      for (const k in rec.in) { b.inBuf[k] -= rec.in[k]; sim.countUsed(k, rec.in[k]); }
      slots.push({ r: rec.id, p: 0 });
    }
    b.wants = slots.length > 0 && dark > 0.02;
    if (!slots.length) { b.status = 'idle'; return; }
    if (b.wants && pw <= 0) { b.status = 'nopower'; return; }
    for (let i = 0; i < slots.length; i++) slots[i].p += dt * dark * CO.mods.machine * pw * CO.lvlSpeed(b);
    for (let i = slots.length - 1; i >= 0; i--) {
      const r = RECIPES[slots[i].r];
      if (slots[i].p < r.time) continue;
      if (b.outBuf.length + outTotal(r) > OUT_CAP) { b.status = 'blocked'; return; }
      for (const k in r.out) { for (let j = 0; j < r.out[k]; j++) b.outBuf.push(k); sim.countProduced(k, r.out[k]); }
      slots.splice(i, 1);
    }
    b.status = dark > 0.02 ? 'work' : 'day';
  }

  function updateMachine(b, dt) {
    if (b.def.mode === 'kiln') { updateKiln(b, dt); return; }
    if (b.def.mode === 'grower') { updateGrower(b, dt); return; }
    if (b.outBuf.length) flush(b, b.outBuf);
    const rec = b.recipe ? RECIPES[b.recipe] : null;
    if (!rec) { b.status = 'idle'; b.wants = false; return; }
    const room = b.outBuf.length + outTotal(rec) <= OUT_CAP, pw = b.pw || 0;
    if (b.crafting) {
      if (b.prog < rec.time) {                                 // still working: needs power
        b.wants = true;
        if (pw <= 0) { b.status = 'nopower'; return; }
        b.prog += dt * CO.mods.machine * pw * CO.lvlSpeed(b);
      }
      if (b.prog >= rec.time) {
        if (!room) { b.prog = rec.time; b.status = 'blocked'; b.wants = false; return; }
        if (rec.fout) {                                      // Borée: gases and steam go into the pipes, which must have room
          const full = CO.fluid.giveAll(b, rec.fout);
          if (full) { b.prog = rec.time; b.status = 'blocked'; b.gasFull = full; b.wants = false; return; }
          b.gasFull = null;
        }
        b.crafting = false; b.prog = 0;
        for (const k in rec.out) for (let i = 0; i < rec.out[k]; i++) b.outBuf.push(k);
        for (const k in rec.out) sim.countProduced(k, rec.out[k]);
      } else { b.status = 'work'; return; }
    }
    let can = true;
    for (const k in rec.in) if ((b.inBuf[k] || 0) < rec.in[k]) { can = false; break; }
    if (can && rec.fin) for (const k in rec.fin) if (CO.fluid.amount(b, k) < rec.fin[k] - 1e-6) { can = false; break; }
    if (can && rec.spare) for (const k in rec.fin) if (!CO.fluid.leavesEnough(b, k, rec.fin[k])) { can = false; break; }
    if (can && rec.cat && !(b.wear > 0) && !((b.inBuf[rec.cat] || 0) >= 1)) can = false;   // no catalyst left
    if (can && room) {
      b.wants = true;
      if (pw <= 0) { b.status = 'nopower'; return; }
      for (const k in rec.in) { b.inBuf[k] -= rec.in[k]; sim.countUsed(k, rec.in[k]); }
      if (rec.fout) for (const k in rec.fout) sim.countProduced(k, rec.fout[k]);
      if (rec.cat) {                                         // each craft wears the catalyst down
        if (!(b.wear > 0)) { b.inBuf[rec.cat]--; sim.countUsed(rec.cat, 1); b.wear = b.def.catUses; }
        b.wear--;
      }
      if (rec.fin) for (const k in rec.fin) CO.fluid.take(b, k, rec.fin[k]);
      b.crafting = true; b.prog = 0; b.status = 'work';
    } else { b.status = can ? 'blocked' : 'idle'; b.wants = false; }
  }

  /** Water pumps and oil wells: push their fluid into the pipes touching them. */
  function updatePump(b, dt) {
    const fl = b.def.fluid;
    b.wants = false;
    if (!b.n) { b.status = 'idle'; return; }
    if (!CO.fluid.hasNet(b, fl)) { b.status = 'nopipe'; return; }
    if (CO.fluid.room(b, fl) <= 1e-6) { b.status = 'blocked'; return; }
    b.wants = true;
    const pw = b.pw || 0;
    if (pw <= 0) { b.status = 'nopower'; return; }
    CO.fluid.give(b, fl, b.def.rate * b.n / (b.w * b.h) * pw * CO.lvlSpeed(b) * dt);
    b.status = 'work';
  }

  function updateSink(b, dt) {
    if (b.pend > 0) {
      b.pendT += dt;
      if (b.pendT >= 0.8) {
        if (CO.fx.length > 60) CO.fx.shift();
        CO.fx.push({ x: b.x + b.w / 2, y: b.y + 0.3, text: '+' + CO.fmt(b.pend), age: 0 });
        b.pend = 0; b.pendT = 0;
      }
    }
  }

  // ----------------------------------------------------------- mass drivers
  function driverDist(a, t) { return Math.hypot(t.x + t.w / 2 - a.x - a.w / 2, t.y + t.h / 2 - a.y - a.h / 2); }
  sim.driverDist = driverDist;
  /** The driver `b` shoots at, or null (no link, target gone, or out of range). */
  function driverTarget(b) {
    if (!b.target) return null;
    const t = world.at(b.tx, b.ty);
    if (!t || t === b || t.kind !== 'driver' || t.site || t.x !== b.tx || t.y !== b.ty || driverDist(b, t) > b.def.range) return null;
    if (!sim.sameLine(b, t)) return null;
    if (b.def.rail && !CO.boree.railPath(b, t)) return null;   // wagons need a track all the way
    return t;
  }
  /** Can launchers `a` and `b` work together? (a catapult with a catapult, a cable car station with another…) */
  sim.sameLine = function (a, b) {
    const x = a.def, y = b.def;
    return !!x.rail === !!y.rail && !!x.cable === !!y.cable && !!x.air === !!y.air && !!x.pneu === !!y.pneu;
  };
  /** Kind of line a launcher works on: null (catapult), 'rail', 'cable', 'air' or 'pneu'. */
  sim.lineKind = function (b) { const d = b.def; return d.rail ? 'rail' : d.cable ? 'cable' : d.air ? 'air' : d.pneu ? 'pneu' : null; };
  sim.driverTarget = driverTarget;
  /** Items currently flying out of launcher `b` (saved back into it, see world.serializeBuilding). */
  sim.inFlightFrom = function (b) {
    const out = [];
    for (let i = 0; i < sim.shots.length; i++) if (sim.shots[i].from === b) out.push.apply(out, sim.shots[i].items);
    return out;
  };

  function updateDriver(b, dt) {
    const tg = driverTarget(b);
    if (b.cd > 0) b.cd = Math.max(0, b.cd - dt);
    if (!tg) {                                        // receiver: unload through the front, like a chest
      b.aim = null;
      if (b.target) { b.status = 'blocked'; return; } // linked to something that is gone or out of range
      if (!b.q.length) { b.status = 'idle'; return; }
      b.status = flush(b, b.q) || b.q.length < b.def.capacity ? 'work' : 'blocked';
      return;
    }
    b.aim = Math.atan2(tg.y + tg.h / 2 - b.y - b.h / 2, tg.x + tg.w / 2 - b.x - b.w / 2);
    if (b.cd > 0) { b.status = 'work'; return; }
    if (!b.q.length) { b.status = 'idle'; return; }
    const d = b.def, tech = CO.state.tech, line = sim.lineKind(b);
    if (d.storm && CO.boree.storm && !(d.cable && tech.b_cable3)) { b.status = 'storm'; return; }
    if (d.hotBan && CO.boree.lineWarm(b, tg)) { b.status = 'hotpath'; return; }
    if (d.gas) for (const k in d.gas) if (CO.fluid.amount(b, k) < d.gas[k] - 1e-6) { b.status = 'nogas'; return; }
    // Never shoot more than the target can still store: space is reserved until the volley lands.
    let n = Math.min(d.volley * (d.rail && tech.b_rails3 ? 2 : 1), b.q.length, tg.def.capacity - tg.q.length - tg.incoming);
    if (d.cable) {                                           // a cable car holds 8 places (16 with heavy cars), 4 for a heavy item
      const cap = d.volley * (tech.b_cable2 ? 2 : 1);
      let w = 0, k = 0;
      while (k < n && w + CO.boree.weight(b.q[k]) <= cap) { w += CO.boree.weight(b.q[k]); k++; }
      n = k;
    }
    if (n <= 0) { b.status = 'blocked'; return; }
    if (d.gas) for (const k in d.gas) CO.fluid.take(b, k, d.gas[k]);
    tg.incoming += n;
    const path = d.rail ? CO.boree.railPath(b, tg) : null;
    const dur = path ? path.len / (d.speed * (tech.b_rails2 ? 1.5 : 1)) : driverDist(b, tg) / (d.speed || DRIVER_SPEED);
    sim.shots.push({ from: b, to: tg, items: b.q.splice(0, n), t: 0, dur: dur, line: line, path: path });
    b.cd = d.rail ? dur * 2 : d.reload; b.status = 'work';
  }

  function updateShots(dt) {
    const shots = sim.shots;
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.t += dt;
      if (s.t < s.dur) continue;
      shots.splice(i, 1);
      if (!s.to.dead) { s.to.incoming = Math.max(0, s.to.incoming - s.items.length); s.to.q.push.apply(s.to.q, s.items); }
      else if (!s.from.dead) s.from.q.push.apply(s.from.q, s.items);   // target removed mid-flight: back to the launcher
    }
  }

  // ---------------------------------------------------------------- workers
  // Little builders. Each one takes the nearest site nobody has claimed, flies there in a straight line
  // (over everything), builds it, then claims the next nearest site from where it stands; with nothing
  // left to build it flies back to its spot next to the Port.
  const workers = sim.workers = [];        // {x, y (tile coords, centre), job, building, moving, face}
  function homeOf(i) {
    const p = world.port, a = i / Math.max(1, CO.state.workers) * Math.PI * 2;
    return { x: p.x + p.w / 2 + Math.cos(a) * 1.3, y: p.y + p.h / 2 + Math.sin(a) * 1.3 };
  }
  function syncWorkers() {
    const n = sim.walkers ? 0 : CO.state.workers;  // Sylve: the colony's own builders do the job (porters.js)
    while (workers.length < n) { const h = homeOf(workers.length); workers.push({ x: h.x, y: h.y, job: null, building: false, moving: false, face: 1 }); }
    if (workers.length > n) workers.length = n;
  }
  function claimNearest(w) {
    const sites = world.sites;
    const money = CO.state.money;
    let best = null, bd = Infinity;
    for (let i = 0; i < sites.length; i++) {
      const b = sites[i];
      if (b.site.w && !b.site.w.gone) continue;
      if (!b.site.paid && money < CO.fullCost(b.type, b.lvl)) continue;   // a ghost waits until it can be paid
      const dx = b.x + b.w / 2 - w.x, dy = b.y + b.h / 2 - w.y;
      const d = dx * dx + dy * dy + (b.site.paid ? 0 : 0.5);  // paid sites first at equal distance
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return;
    if (!best.site.paid) { CO.state.money -= CO.fullCost(best.type, best.lvl); best.site.paid = true; }
    best.site.w = w; w.job = best;
  }
  function updateWorkers(dt) {
    syncWorkers();
    const step = CO.WORKERS.speed * dt;
    for (let i = 0; i < workers.length; i++) {
      const w = workers[i];
      if (w.job && (w.job.dead || !w.job.site || w.job.site.w !== w)) w.job = null;
      if (!w.job && world.sites.length) claimNearest(w);
      const t = w.job ? { x: w.job.x + w.job.w / 2, y: w.job.y + w.job.h / 2 } : homeOf(i);
      const dx = t.x - w.x, dy = t.y - w.y, d = Math.hypot(dx, dy);
      w.building = false;
      if (d > 0.02) {
        if (step >= d) { w.x = t.x; w.y = t.y; } else { w.x += dx / d * step; w.y += dy / d * step; }
        if (Math.abs(dx) > 0.01) w.face = dx > 0 ? 1 : -1;
        w.moving = true;
        continue;
      }
      w.moving = false;
      if (w.job) {
        const s = w.job.site;
        s.p += dt; w.building = true;
        if (s.p >= s.t) { world.finishSite(w.job); w.job = null; }
      }
    }
  }
  /** How many workers are busy (flying to a site or building it). */
  sim.busyWorkers = function () { let n = 0; for (let i = 0; i < workers.length; i++) if (workers[i].job) n++; return n; };
  // A loaded game starts with its whole crew next to the Port (sites keep their progress).
  CO.on('loaded', function () { for (let i = 0; i < workers.length; i++) workers[i].gone = true; workers.length = 0; });

  const UPDATERS = {
    belt: updateBelt, tunnel_in: updateBelt, tunnel_out: updateBelt,
    router: updateRouter, junction: updateJunction, unloader: updateUnloader, chest: updateChest, drill: updateDrill, machine: updateMachine,
    driver: updateDriver, seller: updateSink, port: updateSink, pump: updatePump, drone_requester: updateChest, launch_pad: function (b, dt) { CO.orbit.updatePad(b, dt); }
  };

  sim.step = function (dt) {
    const st = CO.state;
    st.time += dt;
    tick++;
    CO.fluid.update();                               // pipe networks (rebuilt when the layout changed)
    sim.walkers = CO.planet(world.planet).transport === 'walkers';
    CO.power.update(dt);                             // network supply / demand → b.pw of every consumer
    CO.colony.update(dt);                            // Sylve: meals, jobs, crews → b.pw
    CO.boree.update(dt);                             // Borée: heat, cold, storms, steam → b.pw
    const list = world.list;
    for (let i = 0; i < list.length; i++) {
      if (list[i].site) continue;                    // construction sites do nothing yet
      const f = UPDATERS[list[i].kind];
      if (f) f(list[i], dt);
    }
    if (sim.shots.length) updateShots(dt);
    CO.tubes.update(dt);                             // Kéora's quantum network hands the items over
    CO.drones.update(dt);
    CO.porters.update(dt);                           // Sylve: porters and builders walking around
    updateWorkers(dt);
    tAcc += dt;
    if (tAcc >= 1) {                                   // roll the statistics window
      tAcc -= 1;
      buckets.push(cur); moneyBuckets.push(curMoney);
      pushHistory(cur, curMoney);
      CO.contracts.update();                         // deadlines and new offers
      if (CO.state.research && CO.researchDone()) CO.completeResearch();   // e.g. a cost lowered by an update
      cur ={ p: {}, u: {}, s: {} }; curMoney = 0;
      if (buckets.length > 60) { buckets.shift(); moneyBuckets.shift(); }
    }
  };
})(window.CO = window.CO || {});
