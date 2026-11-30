/*
 * porters.js — Sylve's walking colonists: porters carry everything, builders build the sites.
 * Their numbers come from the colony's jobs (colony.js). Each one is simulated: position, task, load.
 *
 * Porters: a task = a demand (something a building lacks) + a source holding the item (the output of an
 * extractor or a machine, a warehouse, the Port). Demands, by priority:
 *   1. water and food of the houses, 2. materials of the sites, 3. inputs (and tools) of the crewed
 *   buildings and of the library, 4. what the goal and the contracts want at the Port,
 *   5. surplus: full outputs carried to the nearest warehouse (or the Port, or a market).
 * A porter books what it will take (src._res) and what it brings (dst._inc), walks to the source, takes
 * up to CARRY items, walks to the destination and delivers. Walking: WALK cells/s × colony rate, ×def.walk
 * on roads, in straight lines over everything. If the destination disappears on the way, the load goes
 * to the Port.
 * Builders: take the nearest site whose materials are all delivered (paying a ghost when credits allow),
 * walk there and work BUILD_TIME seconds (× colony rate). While no site is ready they do not stand still:
 * they fetch what the sites lack, like a porter, or else help the porters with any task.
 * Agents are not saved: on load they start again from the houses (carried loads are counted in the Port,
 * see colony.pack).
 */
(function (CO) {
  'use strict';
  const world = CO.world, ITEMS = CO.ITEMS, RECIPES = CO.RECIPES;
  const P = CO.porters = { WALK: 2, CARRY: 4, CARRY_CARTS: 6, ASSIGN_PER_STEP: 20, SCAN: 0.5, lacking: [] };
  const agents = [];
  let ver = -1, scanT = 0, demands = [], sources = {}, houses = [];

  function centre(b) { return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function isFood(item) { return !!(ITEMS[item] && ITEMS[item].food); }
  function count(arr, item) { let n = 0; for (let i = 0; i < arr.length; i++) if (arr[i] === item) n++; return n; }
  /** The array a building gives its goods from (null: not a source). */
  function stockOf(b) {
    if (b.site) return null;
    if (b.kind === 'drill') return b.out;
    if (b.kind === 'machine') return b.outBuf;
    if (b.kind === 's_store' || (b.kind === 'port' && b.q)) return b.q;
    return null;
  }
  function booked(b, item) { return (b._res && b._res[item]) || 0; }
  function coming(b, item) { return (b._inc && b._inc[item]) || 0; }
  function book(map, b, item, n) { b[map] = b[map] || {}; b[map][item] = (b[map][item] || 0) + n; if (b[map][item] <= 0) delete b[map][item]; }
  P.carry = function () { return CO.state.tech.s_carts ? P.CARRY_CARTS : P.CARRY; };

  // ------------------------------------------------------------- demands
  /** Everything that lacks something, with its priority (lower first). `item: 'food'` = any food. */
  function scan() {
    const list = world.list, out = [], src = {};
    houses = [];
    const st = CO.state;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const s = stockOf(b);
      if (s && s.length) {
        for (let k = 0; k < s.length; k++) { const it = s[k]; (src[it] = src[it] || []); if (src[it].indexOf(b) < 0) src[it].push(b); }
      }
      if (b.site) {
        if (!b.site.need) continue;
        for (const k in b.site.need) {
          const n = b.site.need[k] - (b.site.got[k] || 0) - coming(b, k);
          if (n > 0) out.push({ b: b, item: k, n: n, prio: 2 });
        }
        continue;
      }
      if (b.kind === 's_house') {
        houses.push(b);
        if (!b.res) continue;
        const need = CO.colony.houseNeed(b);
        let nf = need.food, nw = need.water;
        for (const k in (b._inc || {})) { if (k === 'water_pail') nw -= b._inc[k]; else if (isFood(k)) nf -= b._inc[k]; }
        if (nw > 0) out.push({ b: b, item: 'water_pail', n: nw, prio: 1 });
        if (nf > 0) out.push({ b: b, item: 'food', n: nf, prio: 1 });
      } else if (b.kind === 'machine' || b.kind === 'drill' || b.kind === 'lab') {
        if (b.def.crew && !b.paused) {
          const nt = CO.colony.TOOLS_MAX - (b.tools == null ? 1 : b.tools) - coming(b, 'tools');
          if (nt > 0) out.push({ b: b, item: 'tools', n: nt, prio: 3, tool: true });
        }
        if (b.kind === 'machine' && b.recipe) {
          const rec = RECIPES[b.recipe];
          for (const k in rec.in) {
            const n = rec.in[k] * 2 - (b.inBuf[k] || 0) - coming(b, k);
            if (n > 0) out.push({ b: b, item: k, n: n, prio: 3 });
          }
        } else if (b.kind === 'lab' && st.research && b.pw > 0) {
          const cost = CO.TECHS[st.research].cost;
          for (const k in cost) {
            const n = cost[k] - (st.researchProg[k] || 0) - coming(b, k);
            if (n > 0) out.push({ b: b, item: k, n: n, prio: 3 });
          }
        }
      } else if (b.kind === 'port') {
        const ph = CO.getPhase(st.phase);
        for (const k in ph.need) {
          const n = ph.need[k] - (st.phaseHave[k] || 0) - coming(b, k);
          if (n > 0) out.push({ b: b, item: k, n: n, prio: 4, noPort: true });
        }
        const c = st.contracts;
        if (c && c.active) c.active.forEach(function (a) {
          const n = a.qty - a.have - coming(b, a.item);
          if (n > 0) out.push({ b: b, item: a.item, n: n, prio: 4, noPort: true });
        });
      }
    }
    // surplus: nearly full outputs of extractors and machines go to storage
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.site || (b.kind !== 'drill' && b.kind !== 'machine')) continue;
      const s = stockOf(b), full = b.kind === 'drill' ? 3 : 6;
      if (!s || s.length < full) continue;
      let free = s.length; for (const k in (b._res || {})) free -= b._res[k];
      if (free >= full) out.push({ b: null, from: b, item: s[0], n: free, prio: 5 });
    }
    out.sort(function (a, b) { return a.prio - b.prio; });
    demands = out; sources = src;
    const lack = {};
    for (let i = 0; i < out.length; i++) if (out[i].prio === 2 && !(src[out[i].item] && src[out[i].item].length)) lack[out[i].item] = true;
    P.lacking = Object.keys(lack);
  }

  /** Nearest place to drop a surplus `item` from `b`: a warehouse with room, the Port, or a market. */
  function sinkFor(b, item) {
    const c = centre(b), list = world.list;
    let best = null, bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.site) continue;
      let ok = false;
      if (s.kind === 's_store') { let inc = 0; for (const k in (s._inc || {})) inc += s._inc[k]; ok = s.q.length + inc < s.def.capacity; }
      else if (s.kind === 'port' || (s.kind === 'seller' && s.def.planet === 2)) ok = true;
      if (!ok) continue;
      const d = dist(c, centre(s)) + (s.kind === 'seller' ? 1000 : s.kind === 'port' ? 30 : 0);   // markets last
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  /** Best task for a porter standing at `pos` (only demands of priority `only`, when given), or null. */
  function findTask(pos, only) {
    const cap = P.carry();
    let level = -1, best = null, bs = Infinity;
    for (let i = 0; i < demands.length; i++) {
      const d = demands[i];
      if (only && d.prio !== only) continue;
      if (level >= 0 && d.prio > level) break;     // only the most urgent level that can be served
      if (d.n <= 0 || (d.b && d.b.dead) || (d.from && d.from.dead)) continue;
      if (d.prio === 5) {
        const s = d.from, avail = count(stockOf(s) || [], d.item) - booked(s, d.item);
        if (avail <= 0) continue;
        const dst = sinkFor(s, d.item);
        if (!dst || dst === s) continue;
        const score = dist(pos, centre(s)) + dist(centre(s), centre(dst));
        if (score < bs) { bs = score; best = { src: s, dst: dst, item: d.item, n: Math.min(cap, avail), d: d }; level = d.prio; }
        continue;
      }
      const items = d.item === 'food' ? Object.keys(sources).filter(isFood) : [d.item];
      const dc = centre(d.b);
      for (let q = 0; q < items.length; q++) {
        const list = sources[items[q]];
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const s = list[k];
          if (s === d.b || s.dead || (d.noPort && s.kind === 'port')) continue;
          const avail = count(stockOf(s) || [], items[q]) - booked(s, items[q]);
          if (avail <= 0) continue;
          const score = dist(pos, centre(s)) + dist(centre(s), dc);
          if (score < bs) { bs = score; best = { src: s, dst: d.b, item: items[q], n: Math.min(cap, d.n, avail), d: d }; level = d.prio; }
        }
      }
    }
    if (!best) return null;
    best.d.n -= best.n;                            // the rest of this demand stays open for others
    book('_res', best.src, best.item, best.n);
    book('_inc', best.dst, best.item, best.n);
    return best;
  }

  // ------------------------------------------------------------- deliveries
  function take(src, item, n) {
    const s = stockOf(src);
    let got = 0;
    if (s) for (let i = s.length - 1; i >= 0 && got < n; i--) if (s[i] === item) { s.splice(i, 1); got++; }
    return got;
  }
  /** Give `n` of `item` to `b`; returns how many it took. */
  function give(b, item, n) {
    let k = 0;
    for (; k < n; k++) {
      if (b.site) {
        const need = b.site.need && b.site.need[item] || 0, got = b.site.got[item] || 0;
        if (got >= need) break;
        b.site.got[item] = got + 1;
      } else if (b.kind === 's_house') {
        if (item === 'water_pail') b.water++; else b.food[item] = (b.food[item] || 0) + 1;
      } else if (b.kind === 's_store') {
        if (b.q.length >= b.def.capacity) break;
        b.q.push(item);
      } else if (item === 'tools' && b.def.crew && (b.tools || 0) < CO.colony.TOOLS_MAX && (b.kind !== 'machine' || !RECIPES[b.recipe] || !RECIPES[b.recipe].in.tools)) {
        b.tools = (b.tools || 0) + 1;
      } else if (!CO.sim.insert(b, item)) break;
    }
    return k;
  }
  /** What a porter could not deliver goes to the Port (stored or sold there). */
  function toPort(item, n) { for (let i = 0; i < n; i++) CO.sim.insert(world.port, item); }

  /** Undo the bookings of a porter's task. */
  function release(a) {
    const t = a.task;
    if (!t) return;
    if (a.state === 'fetch') book('_res', t.src, t.item, -t.n);
    if (a.state === 'fetch' || a.state === 'deliver') book('_inc', t.dst, t.item, -t.n);
    a.task = null;
  }

  // ------------------------------------------------------------- agents
  function home() {
    if (houses.length) { const h = houses[Math.floor(Math.random() * houses.length)]; return centre(h); }
    return centre(world.port);
  }
  function syncAgents() {
    const j = CO.colony.jobs();
    const want = { builder: j.builder, porter: j.porter };
    for (const role in want) {
      const mine = agents.filter(function (a) { return a.role === role; });
      for (let i = mine.length; i < want[role]; i++) { const h = home(); agents.push({ role: role, x: h.x, y: h.y, state: 'idle', task: null, load: 0, face: 1, moving: false, working: false }); }
      for (let i = mine.length - 1; i >= want[role]; i--) {          // too many: idle ones leave first
        const a = mine.slice().sort(function (p, q) { return (p.task ? 1 : 0) - (q.task ? 1 : 0); })[0];
        if (a.state === 'deliver' && a.task) toPort(a.task.item, a.load);
        if (a.state === 'build' && a.task && a.task.site && a.task.site.w === a) a.task.site.w = null;
        release(a);
        agents.splice(agents.indexOf(a), 1); mine.splice(mine.indexOf(a), 1);
      }
    }
  }
  function speedAt(x, y) {
    const b = world.at(Math.floor(x), Math.floor(y));
    return P.WALK * Math.max(0.2, CO.colony.rate()) * (b && b.kind === 's_road' && !b.site ? b.def.walk : 1);
  }
  function walk(a, t, dt) {
    const dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy), step = speedAt(a.x, a.y) * dt;
    if (Math.abs(dx) > 0.01) a.face = dx > 0 ? 1 : -1;
    if (d <= step) { a.x = t.x; a.y = t.y; a.moving = false; return true; }
    a.x += dx / d * step; a.y += dy / d * step; a.moving = true;
    return false;
  }

  function stepPorter(a, dt, canAssign) {
    a.working = false;
    if (a.state === 'idle' || a.state === 'wander') {
      if (canAssign.n > 0) {
        canAssign.n--;
        const t = findTask(a);
        if (t) { a.task = t; a.state = 'fetch'; return; }
      }
      // nothing to do: wait near the nearest warehouse (or the Port)
      const w = world.list.filter(function (b) { return b.kind === 's_store' && !b.site; }).concat([world.port]);
      let best = null, bd = Infinity;
      for (let i = 0; i < w.length; i++) { const d = dist(a, centre(w[i])); if (d < bd) { bd = d; best = w[i]; } }
      if (best && bd > 2) walk(a, centre(best), dt); else a.moving = false;
      return;
    }
    carry(a, dt);
  }

  /** Walk to the source of the task, take the load, walk to the destination and deliver it. */
  function carry(a, dt) {
    const t = a.task;
    if (a.state === 'fetch') {
      if (!t || t.src.dead || t.dst.dead) { release(a); a.state = 'idle'; return; }
      if (!walk(a, centre(t.src), dt)) return;
      book('_res', t.src, t.item, -t.n);
      const got = take(t.src, t.item, t.n);
      if (got < t.n) book('_inc', t.dst, t.item, got - t.n);
      t.n = got; a.load = got;
      if (!got) { a.task = null; a.state = 'idle'; return; }
      a.state = 'deliver';
    } else if (a.state === 'deliver') {
      if (!t) { a.state = 'idle'; return; }
      if (t.dst.dead) {                              // destination gone: bring the load to the Port
        book('_inc', t.dst, t.item, -t.n);
        t.dst = world.port; book('_inc', t.dst, t.item, t.n);
      }
      if (!walk(a, centre(t.dst), dt)) return;
      book('_inc', t.dst, t.item, -t.n);
      const done = give(t.dst, t.item, a.load);
      if (done < a.load) toPort(t.item, a.load - done);
      a.load = 0; a.task = null; a.state = 'idle';
    }
  }

  /** Nearest ready site nobody builds (a ghost is paid here when credits allow), claimed by `a`; or null. */
  function claimSite(a) {
    const sites = world.sites;
    let best = null, bd = Infinity;
    for (let i = 0; i < sites.length; i++) {
      const b = sites[i];
      if (b.site.w && !b.site.w.gone && agents.indexOf(b.site.w) >= 0) continue;
      if (!ready(b)) continue;
      if (!b.site.paid && CO.state.money < CO.fullCost(b.type, b.lvl)) continue;
      const d = dist(a, centre(b)) + (b.site.paid ? 0 : 0.5);
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return null;
    if (!best.site.paid) { CO.state.money -= CO.fullCost(best.type, best.lvl); best.site.paid = true; }
    best.site.w = a;
    return best;
  }

  function stepBuilder(a, dt, canAssign) {
    a.working = false;
    if (a.state === 'fetch' || a.state === 'deliver') { carry(a, dt); return; }
    let s = a.state === 'build' ? a.task : null;
    if (s && (s.dead || !s.site || s.site.w !== a)) s = null;
    if (!s) { a.task = null; a.state = 'idle'; s = claimSite(a); }
    if (!s) {
      // nothing ready to build: bring what a site lacks, or else lend the porters a hand
      if (canAssign.n > 0) {
        canAssign.n--;
        const t = findTask(a, 2) || findTask(a);
        if (t) { a.task = t; a.state = 'fetch'; return; }
      }
      const h = a.homeAt || (a.homeAt = home());
      if (dist(a, h) > 1.5) walk(a, h, dt); else a.moving = false;
      return;
    }
    a.task = s; a.state = 'build';
    if (!walk(a, centre(s), dt)) return;
    a.working = true;
    const site = s.site;
    site.p += dt * Math.max(0.2, CO.colony.rate());
    if (site.p >= site.t) { world.finishSite(s); a.task = null; a.state = 'idle'; }
  }
  /** Are all the materials of a site delivered? */
  function ready(b) {
    const s = b.site;
    if (!s.need) return true;
    for (const k in s.need) if ((s.got[k] || 0) < s.need[k]) return false;
    return true;
  }
  P.ready = ready;

  /** Rebuild the bookings from the agents still on a task (a removed building must not keep any). */
  function rebook() {
    ver = world.version;
    const list = world.list;
    for (let i = 0; i < list.length; i++) { list[i]._res = null; list[i]._inc = null; }
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i], t = a.task;
      if (!t || (a.state !== 'fetch' && a.state !== 'deliver')) continue;
      if (a.state === 'fetch') { if (t.src.dead || t.dst.dead) { a.task = null; a.state = 'idle'; continue; } book('_res', t.src, t.item, t.n); }
      if (!t.dst.dead) book('_inc', t.dst, t.item, t.n);
    }
  }

  P.update = function (dt) {
    if (!CO.colony.active()) { if (agents.length) agents.length = 0; return; }
    if (world.version !== ver) rebook();
    scanT += dt;
    if (scanT >= P.SCAN) { scanT = 0; scan(); syncAgents(); }
    const canAssign = { n: P.ASSIGN_PER_STEP };
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.role === 'porter') stepPorter(a, dt, canAssign); else stepBuilder(a, dt, canAssign);
    }
  };

  /** Loads being carried, as a list of items (counted in the Port when saving, see colony.pack). */
  P.carried = function () {
    const out = [];
    for (let i = 0; i < agents.length; i++) { const a = agents[i]; if (a.load && a.task) for (let k = 0; k < a.load; k++) out.push(a.task.item); }
    return out;
  };
  /** Every agent, for the renderers. */
  P.all = function () { return agents; };
  /** Busy porters / builders (a builder only counts while it is on a site). */
  P.busy = function (role) {
    let n = 0;
    for (let i = 0; i < agents.length; i++) { const a = agents[i]; if (a.role === role && a.task && (role !== 'builder' || a.state === 'build')) n++; }
    return n;
  };
  /** A building removed: what its site had received (or half of its materials, once built) goes to the Port. */
  P.refund = function (b) {
    if (!b.def.build || CO.planet(world.planet).transport !== 'walkers') return;
    if (b.site) { for (const k in (b.site.got || {})) toPort(k, b.site.got[k]); }
    else for (const k in b.def.build) toPort(k, Math.floor(b.def.build[k] / 2));
  };
  CO.on('loaded', function () { agents.length = 0; ver = -1; scanT = P.SCAN; P.lacking = []; });
})(window.CO = window.CO || {});
