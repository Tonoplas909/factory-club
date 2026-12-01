/*
 * porters.js — Sylve's walking colonists: porters carry everything, builders build the sites, and the
 * Port's own dockers (DOCKERS of them, always there, on top of the population) are handymen who do both.
 * The numbers of porters and builders come from the colony's jobs (colony.js). Each colonist is simulated:
 * position, task, load.
 *
 * Porters: a task = a demand (something a building lacks) + a source holding the item (the output of an
 * extractor or a machine, a warehouse, the Port). Demand levels, the most urgent first:
 *   URGENT    houses about to run out of water or food (less than two meals),
 *   PRIORITY  everything a building or site marked as a priority by the player lacks,
 *   SITE      materials of the sites, priority ones first and then in the order they were placed, so that
 *             they are completed one after the other instead of all getting a little,
 *   PRIO_OUT  outputs of the priority buildings, taken away as soon as there is one,
 *   INPUT     inputs (and tools) of the crewed buildings and of the library, houses topped up,
 *   PORT      what the goal and the contracts want at the Port,
 *   SURPLUS   nearly full outputs carried to the nearest warehouse (or the Port, or a market).
 * A porter books what it will take (src._res) and what it brings (dst._inc), walks to the source, takes
 * up to CARRY items, walks to the destination and delivers. Walking: WALK cells/s × colony rate, ×def.walk
 * on roads, in straight lines over everything. If the destination disappears on the way, the load goes
 * to the Port.
 * Builders: a site can be worked on as far as its materials allow (half of them delivered = half of the
 * work), so a builder starts as soon as enough has arrived. It takes the nearest site with work to do
 * (priority sites first, paying a ghost when credits allow), works BUILD_TIME seconds in all (× colony rate,
 * several builders add up) and, when it has caught up with the deliveries, fetches what its site still
 * lacks itself. With no site to work on it brings what the sites lack, or else helps the porters.
 * Dockers: handymen. They build first (any site worth working on that nobody builds, like a builder), then
 * work for the Port like porters attached to it (they hand out its stock and bring it what the goal and the
 * contracts want), then help carrying anywhere; with nothing at all to do they keep busy around the quay.
 * They do not live in the houses.
 * Orders, set by the player on a building or a site (b.prio, b.assign, saved with it):
 *   priority — see PRIORITY above; builders take the site first; colony.js fills its crew first.
 *   assign   — colonists attached to it: builders on a site (they work only there and fetch its missing
 *              materials themselves; freed once it is built), porters on a finished building (they only
 *              carry for it: what it needs, and its outputs to where they are wanted).
 * Agents are not saved: on load they start again from the houses (carried loads are counted in the Port,
 * see colony.pack); the orders, saved on the buildings, are given out again.
 */
(function (CO) {
  'use strict';
  const world = CO.world, ITEMS = CO.ITEMS, RECIPES = CO.RECIPES;
  const P = CO.porters = { WALK: 2, CARRY: 4, CARRY_CARTS: 6, ASSIGN_PER_STEP: 20, SCAN: 0.5, RANK_W: 10, MAX_ASSIGN: 8, DOCKERS: 4, lacking: [], wanted: {}, stock: {} };
  const URGENT = 1, PRIORITY = 1.5, SITE = 2, PRIO_OUT = 2.5, INPUT = 3, PORT = 4, SURPLUS = 5, TIDY = 5.5;
  let postSets = {};                                  // post key → Set of its finished buildings (colony.js POSTS)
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
  function comingAll(b) { let n = 0; for (const k in (b._inc || {})) n += b._inc[k]; return n; }
  function book(map, b, item, n) { b[map] = b[map] || {}; b[map][item] = (b[map][item] || 0) + n; if (b[map][item] <= 0) delete b[map][item]; }
  P.carry = function () { return CO.state.tech.s_carts ? P.CARRY_CARTS : P.CARRY; };

  // ------------------------------------------------------------- sites
  /** Are all the materials of a site delivered? */
  function ready(b) {
    const s = b.site;
    if (!s.need) return true;
    for (const k in s.need) if ((s.got[k] || 0) < s.need[k]) return false;
    return true;
  }
  P.ready = ready;
  /** Share of a site's materials delivered (with `onWay`: counting what porters are bringing) (1 without materials). */
  function delivered(b, onWay) {
    const s = b.site;
    if (!s || !s.need) return 1;
    let n = 0, g = 0;
    for (const k in s.need) { n += s.need[k]; g += Math.min(s.need[k], (s.got[k] || 0) + (onWay ? coming(b, k) : 0)); }
    return n ? g / n : 1;
  }
  P.delivered = function (b) { return delivered(b); };
  /** Seconds of work the materials delivered so far allow on a site (all of them once everything is there). */
  function allowed(b) { return ready(b) ? b.site.t : b.site.t * delivered(b); }
  /** Work that can be done on a site right now, in seconds. */
  function workLeft(b) { return Math.max(0, allowed(b) - b.site.p); }
  /** Open demands (not counting the surplus) and porters, for the Colony tab's "why is it slow". */
  P.backlog = 0;
  P.workLeft = function (b) { return b.site ? workLeft(b) : 0; };
  /** Worth walking to: with what is there and on its way, at least a quarter of its work (or all that is left). */
  function worthIt(b, now) {
    const s = b.site;
    if (ready(b)) return s.p < s.t;                  // everything is there: always worth finishing, however little is left
    const f = delivered(b, !now), w = (f >= 1 ? s.t : s.t * f) - s.p;
    return w > 1e-3 && (f >= 1 || w >= Math.min(s.t - s.p, s.t * 0.25));
  }
  function affordable(b) { return b.site.paid || CO.state.money >= CO.fullCost(b.type, b.lvl); }
  function pay(b) { if (!b.site.paid) { CO.state.money -= CO.fullCost(b.type, b.lvl); b.site.paid = true; } }

  // ------------------------------------------------------------- demands
  /** A house: urgent up to two meals for everyone (and a little more), then topped up to its stock. */
  function houseDemand(out, h, item, have) {
    const stock = CO.colony.STOCK, urgent = Math.min(stock, h.res * 2 + 2);
    if (urgent - have > 0) out.push({ b: h, item: item, n: urgent - have, prio: URGENT });
    const top = stock - Math.max(have, urgent);
    if (top > 0) out.push({ b: h, item: item, n: top, prio: h.prio ? PRIORITY : INPUT });
  }

  /** Everything that lacks something, with its level (lower first). `item: 'food'` = any food. */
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
      if (b.site) continue;                          // sites: below, in their order
      const lvl = b.prio ? PRIORITY : INPUT;
      if (b.kind === 's_house') {
        houses.push(b);
        if (!b.res) continue;
        let incW = 0, incF = 0;
        for (const k in (b._inc || {})) { if (k === 'water_pail') incW += b._inc[k]; else if (isFood(k)) incF += b._inc[k]; }
        houseDemand(out, b, 'water_pail', b.water + incW);
        houseDemand(out, b, 'food', CO.colony.foodTotal(b) + incF);
      } else if (b.kind === 'machine' || b.kind === 'drill' || b.kind === 'lab') {
        if (b.def.crew && !b.paused) {
          const nt = CO.colony.TOOLS_MAX - (b.tools == null ? 1 : b.tools) - coming(b, 'tools');
          if (nt > 0) out.push({ b: b, item: 'tools', n: nt, prio: lvl, tool: true });
        }
        if (b.kind === 'machine' && b.recipe && !b.paused) {
          const rec = RECIPES[b.recipe];
          for (const k in rec.in) {
            const n = rec.in[k] * 2 - (b.inBuf[k] || 0) - coming(b, k);
            if (n > 0) out.push({ b: b, item: k, n: n, prio: lvl });
          }
        } else if (b.kind === 'lab' && st.research && b.pw > 0) {
          const cost = CO.TECHS[st.research].cost;
          for (const k in cost) {
            const n = cost[k] - (st.researchProg[k] || 0) - coming(b, k);
            if (n > 0) out.push({ b: b, item: k, n: n, prio: lvl });
          }
        }
      } else if (b.kind === 'port') {
        const ph = CO.getPhase(st.phase);
        for (const k in ph.need) {
          const n = ph.need[k] - (st.phaseHave[k] || 0) - coming(b, k);
          if (n > 0) out.push({ b: b, item: k, n: n, prio: PORT, noPort: true });
        }
        const c = st.contracts;
        if (c && c.active) c.active.forEach(function (a) {
          const n = a.qty - a.have - coming(b, a.item);
          if (n > 0) out.push({ b: b, item: a.item, n: n, prio: PORT, noPort: true });
        });
      }
    }
    // sites: priority ones (or with builders attached) first, then in the order they were placed; `rank` = how
    // many sites before this one still lack the same material (each one costs RANK_W cells of walking)
    // Then the sites of the buildings that make a material the sites still lack (a lumber camp, a sawmill…):
    // they go before the houses, so that the colony never spends its last planks without a way to make more.
    const urgentSite = function (b) { return b.prio || b.assign > 0 ? 1 : 0; };
    const wanted = {};
    for (let i = 0; i < world.sites.length; i++) { const sb = world.sites[i]; for (const k in (sb.site.need || {})) if ((sb.site.got[k] || 0) < sb.site.need[k]) wanted[k] = true; }
    const maker = function (b) { return makes(b.def, b.type).some(function (k) { return wanted[k]; }) ? 1 : 0; };
    const sites = world.sites.slice().sort(function (a, b) { return urgentSite(b) - urgentSite(a) || maker(b) - maker(a) || a.id - b.id; });
    const rank = {};
    for (let i = 0; i < sites.length; i++) {
      const b = sites[i];
      // a site with all its materials and only a few hundredths of a second of work left (a save rounds the work
      // done up): it is finished
      if (b.site.paid && ready(b) && b.site.p >= b.site.t - 0.02) { world.finishSite(b); continue; }
      if (!b.site.need) continue;
      for (const k in b.site.need) {
        const n = b.site.need[k] - (b.site.got[k] || 0) - coming(b, k);
        if (n <= 0) continue;
        const r = rank[k] || 0; rank[k] = r + 1;
        out.push({ b: b, item: k, n: n, prio: urgentSite(b) ? PRIORITY : SITE, rank: r });
      }
    }
    // outputs: the priority buildings' as soon as there is one, the others' once nearly full; and, for porters
    // with nothing better to do (TIDY), anything from 2 items: no production is left lying around
    postSets = {};
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b.site && CO.colony.postOf(b.type)) { const k = CO.colony.postOf(b.type); (postSets[k] = postSets[k] || new Set()).add(b); }
      if (b.site || (b.kind !== 'drill' && b.kind !== 'machine')) continue;
      const s = stockOf(b), full = b.prio ? 1 : b.kind === 'drill' ? 3 : 6;
      if (!s || s.length < Math.min(full, 2)) continue;
      let free = s.length; for (const k in (b._res || {})) free -= b._res[k];
      if (free >= full) out.push({ b: null, from: b, item: s[0], n: free, prio: b.prio ? PRIO_OUT : SURPLUS });
      else if (free >= 2) out.push({ b: null, from: b, item: s[0], n: free, prio: TIDY });
    }
    out.sort(function (a, b) { return a.prio - b.prio; });
    demands = out; sources = src;
    // what is asked and could be carried right now (a source holds it): the porters' backlog
    const anyFood = Object.keys(src).some(isFood);
    let open = 0;
    for (let i = 0; i < out.length; i++) { const d = out[i]; if (d.b && d.prio <= INPUT && (d.item === 'food' ? anyFood : src[d.item] && src[d.item].length)) open += d.n; }
    P.backlog = open;
    // for colony.js: what is asked (outside surplus) and what is in stock, by item
    const asked = {}, stock = {};
    for (let i = 0; i < out.length; i++) { const d = out[i]; if (d.b && d.item !== 'food') asked[d.item] = (asked[d.item] || 0) + d.n; }
    for (const k in src) { let n = 0; src[k].forEach(function (sb) { n += count(stockOf(sb) || [], k) - booked(sb, k); }); stock[k] = Math.max(0, n); }
    P.wanted = asked; P.stock = stock;
    const lack = {};
    for (let i = 0; i < out.length; i++) if (out[i].b && out[i].b.site && !(src[out[i].item] && src[out[i].item].length)) lack[out[i].item] = true;
    P.lacking = Object.keys(lack);
  }

  /** Items a building of this type produces (its ores or yield for an extractor, its recipes' outputs). */
  const makesCache = {};
  function makes(def, type) {
    if (makesCache[type]) return makesCache[type];
    let out = [];
    if (def.kind === 'drill') out = def.yields ? [def.yields] : (def.ores || []).slice();
    else if (def.kind === 'machine') for (const id in RECIPES) if (RECIPES[id].machine === type) out = out.concat(Object.keys(RECIPES[id].out));
    return (makesCache[type] = out);
  }
  P.makes = function (type) { return makes(CO.BUILDINGS[type], type); };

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

  /**
   * Best task for a colonist standing at `pos`, or null. Options: `pin` (attached to a building: only what
   * it needs, or what it holds), `set` (a post's carrier: only what its buildings need or hold), `dst` (only
   * what this building needs), `sites` (only materials of sites).
   */
  function findTask(pos, o) {
    o = o || {};
    const cap = P.carry(), pin = o.pin || null, set = o.set || null;
    let level = -1, best = null, bs = Infinity;
    for (let i = 0; i < demands.length; i++) {
      const d = demands[i];
      if (level >= 0 && d.prio > level) break;     // only the most urgent level that can be served
      if (d.n <= 0 || (d.b && d.b.dead) || (d.from && d.from.dead)) continue;
      if (o.dst && d.b !== o.dst) continue;
      if (o.sites && !(d.b && d.b.site)) continue;
      if (d.from) {                                  // outputs to take away
        if (pin && d.from !== pin) continue;
        if (set && !set.has(d.from)) continue;
        const s = d.from, avail = count(stockOf(s) || [], d.item) - booked(s, d.item);
        if (avail <= 0) continue;
        const dst = sinkFor(s, d.item);
        if (!dst || dst === s) continue;
        const score = dist(pos, centre(s)) + dist(centre(s), centre(dst));
        if (score < bs) { bs = score; best = { src: s, dst: dst, item: d.item, n: Math.min(cap, avail), d: d }; level = d.prio; }
        continue;
      }
      if (pin && d.b !== pin && !stockOf(pin)) continue;
      const items = d.item === 'food' ? Object.keys(sources).filter(isFood) : [d.item];
      const dc = centre(d.b), extra = (d.rank || 0) * P.RANK_W;
      for (let q = 0; q < items.length; q++) {
        const list = sources[items[q]];
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const s = list[k];
          if (s === d.b || s.dead || (d.noPort && s.kind === 'port')) continue;
          if (pin && d.b !== pin && s !== pin) continue;
          if (set && !set.has(d.b) && !set.has(s)) continue;
          const avail = count(stockOf(s) || [], items[q]) - booked(s, items[q]);
          if (avail <= 0) continue;
          const score = dist(pos, centre(s)) + dist(centre(s), dc) + extra;
          if (score < bs) { bs = score; best = { src: s, dst: d.b, item: items[q], n: Math.min(cap, d.n, avail), d: d }; level = d.prio; }
        }
      }
    }
    // a porter attached to a workshop or an extractor keeps its outputs flowing, even when nobody asks for them
    const flowing = pin ? [pin] : set ? Array.from(set) : [];
    for (let f = 0; f < flowing.length && !best; f++) {
      const fb = flowing[f];
      if (fb.kind !== 'machine' && fb.kind !== 'drill') continue;
      const s = stockOf(fb) || [];
      for (let i = 0; i < s.length && !best; i++) {
        const avail = count(s, s[i]) - booked(fb, s[i]), dst = avail > 0 ? sinkFor(fb, s[i]) : null;
        if (dst && dst !== fb) best = { src: fb, dst: dst, item: s[i], n: Math.min(cap, avail), d: null };
      }
    }
    if (!best) return null;
    if (best.d) best.d.n -= best.n;                // the rest of this demand stays open for others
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

  /** Undo the bookings of a carrying task. */
  function release(a) {
    const t = a.task;
    if (!t) return;
    if (a.state === 'fetch') book('_res', t.src, t.item, -t.n);
    if (a.state === 'fetch' || a.state === 'deliver') book('_inc', t.dst, t.item, -t.n);
    a.task = null;
  }
  /** A builder stops working on site `s`. */
  function leave(a, s) { if (s && s.site && s.site.w === a) s.site.w = null; }

  // ------------------------------------------------------------- agents
  /** Where a new colonist starts: a house given its job if there is one, else any house (or the Port). */
  function home(role, post) {
    const job = post ? 'post:' + post : role;
    const mine = houses.filter(function (h) { return h.job === job && h.res > 0; }), pool = mine.length ? mine : houses;
    if (pool.length) { const h = pool[Math.floor(Math.random() * pool.length)]; return centre(h); }
    return centre(world.port);
  }
  function newAgent(role, at) { return { role: role, x: at.x, y: at.y, state: 'idle', task: null, load: 0, face: 1, moving: false, working: false, pin: null }; }
  /** Role of the colonists attached to `b`: builders on a site, porters on a building. */
  function pinRole(b) { return b.site ? 'builder' : 'porter'; }
  function pin(a, b) {
    if (a.state === 'build' && a.task !== b) { leave(a, a.task); a.task = null; a.state = 'idle'; }
    if (a.state === 'fetch' && a.task && a.task.dst !== b && a.task.src !== b) { release(a); a.state = 'idle'; }   // not loaded yet: drops it
    a.pin = b;
  }
  function syncAgents() {
    const j = CO.colony.jobs();
    // slots: builders, porters, dockers, and the carriers of each post (porters working for one post only)
    const slots = [{ role: 'builder', post: null, n: j.builder }, { role: 'porter', post: null, n: j.porter }, { role: 'docker', post: null, n: world.port ? P.DOCKERS : 0 }];
    const carry = j.carry || {};
    for (const k in carry) slots.push({ role: 'porter', post: k, n: carry[k] });
    agents.forEach(function (a) { if (a.post && !carry[a.post]) slots.push({ role: 'porter', post: a.post, n: 0 }); });
    const done = {};
    for (let si = 0; si < slots.length; si++) {
      const sl = slots[si], role = sl.role, key = role + ':' + (sl.post || '');
      if (done[key]) continue;
      done[key] = true;
      const mine = agents.filter(function (a) { return a.role === role && (a.post || null) === sl.post; });
      for (let i = mine.length; i < sl.n; i++) {
        const p = role === 'docker' ? centre(world.port) : home(role, sl.post);
        if (role === 'docker') { const ang = i / P.DOCKERS * Math.PI * 2; p.x += Math.cos(ang) * 1.2; p.y += Math.sin(ang) * 1.2; }
        const ag = newAgent(role, p);
        if (sl.post) ag.post = sl.post;
        agents.push(ag);
      }
      for (let i = mine.length - 1; i >= sl.n; i--) {          // too many: free and idle ones leave first
        const a = mine.slice().sort(function (p, q) { return (p.pin ? 2 : 0) + (p.task ? 1 : 0) - (q.pin ? 2 : 0) - (q.task ? 1 : 0); })[0];
        if (a.state === 'deliver' && a.task) toPort(a.task.item, a.load);
        if (a.state === 'build') leave(a, a.task);
        release(a);
        agents.splice(agents.indexOf(a), 1); mine.splice(mine.indexOf(a), 1);
      }
    }
    // orders: release the colonists whose building no longer wants them, then attach the nearest free ones
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i], b = a.pin;
      if (b && a.role !== 'docker' && (b.dead || !(b.assign > 0) || pinRole(b) !== a.role)) a.pin = null;
    }
    const list = world.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!(b.assign > 0)) continue;
      const role = pinRole(b), mine = agents.filter(function (a) { return a.pin === b && a.role === role; });
      while (mine.length > b.assign) mine.pop().pin = null;
      const k = b.assign - mine.length;
      if (k <= 0) continue;
      const c = centre(b), free = agents.filter(function (a) { return a.role === role && !a.pin && !a.post; });
      free.sort(function (p, q) { return dist(p, c) - dist(q, c); });
      for (let n = 0; n < k && n < free.length; n++) pin(free[n], b);
    }
  }
  function speedAt(x, y) {
    const b = world.at(Math.floor(x), Math.floor(y));
    return P.WALK * Math.max(0.2, CO.colony.rate()) * (b && b.kind === 's_road' && !b.site ? b.def.walk : 1);
  }
  /** Straight towards `t` (a planned route is forgotten: the colonist is going somewhere else). */
  function walk(a, t, dt) { a.goal = null; return stepTo(a, t, dt); }
  function stepTo(a, t, dt) {
    const dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy), step = speedAt(a.x, a.y) * dt;
    if (Math.abs(dx) > 0.01) a.face = dx > 0 ? 1 : -1;
    if (d <= step) { a.x = t.x; a.y = t.y; a.moving = false; return true; }
    a.x += dx / d * step; a.y += dy / d * step; a.moving = true;
    return false;
  }
  // ------------------------------------------------------------- paths
  // Colonists can walk anywhere, but they keep to the paths whenever they can: for each trip (to a building)
  // they compare the straight line with "walk to a path within ROAD_REACH cells, follow the path network
  // (diagonally across wide paved areas), leave it near the target", the time on paths counted at ROAD_BIAS
  // of its real value: they take a path even for a fair detour, but never one that would take more than
  // ROAD_DETOUR times as long as the straight line. A* over the path cells only; the route is kept as a list
  // of corners.
  P.ROAD_REACH = 12; P.ROAD_BIAS = 0.4; P.ROAD_DETOUR = 1.6; P.ROAD_MAX_NODES = 30000;
  let roadVer = -1, roads = null, roadFast = 2;
  /** Finished path cells: cell index → walking factor. */
  function roadMap() {
    if (roads && roadVer === world.version) return roads;
    roadVer = world.version; roads = new Map(); roadFast = 1;
    const list = world.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.kind === 's_road' && !b.site) { const wk = b.def.walk || 2; roads.set(b.y * world.W + b.x, wk); if (wk > roadFast) roadFast = wk; }
    }
    return roads;
  }
  const NB = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  /** Tiny binary heap of [priority, value]. */
  function Heap() { this.a = []; }
  Heap.prototype.push = function (p, v) {
    const a = this.a; a.push([p, v]); let i = a.length - 1;
    while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; const t = a[i]; a[i] = a[j]; a[j] = t; i = j; }
  };
  Heap.prototype.pop = function () {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; const t = a[i]; a[i] = a[m]; a[m] = t; i = m; }
    }
    return top;
  };
  /** Corners of the best route from (a.x, a.y) to (tx, ty) through the paths, or null when the straight line is as good. */
  function plan(a, tx, ty) {
    const rm = roadMap();
    if (!rm.size) return null;
    const straight = Math.hypot(tx - a.x, ty - a.y);
    if (straight < 2) return null;
    const Wd = world.W, R = P.ROAD_REACH, B = P.ROAD_BIAS, ax = Math.floor(a.x), ay = Math.floor(a.y);
    const g = new Map(), rt = new Map(), prev = new Map(), heap = new Heap(), hmin = B / roadFast, maxT = straight * P.ROAD_DETOUR;
    const h = function (k) { const x = k % Wd + 0.5, y = Math.floor(k / Wd) + 0.5; return Math.hypot(tx - x, ty - y) * hmin; };
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {              // ways onto the network near the start
      const k = (ay + dy) * Wd + ax + dx;
      if (!rm.has(k)) continue;
      const c = Math.hypot(ax + dx + 0.5 - a.x, ay + dy + 0.5 - a.y);
      if (c > R) continue;
      g.set(k, c); rt.set(k, c); prev.set(k, -1); heap.push(c + h(k), k);
    }
    if (!heap.a.length) return null;
    let best = straight, bestK = -1, n = 0;
    while (heap.a.length && n++ < P.ROAD_MAX_NODES) {
      const top = heap.pop(), k = top[1], gk = g.get(k);
      if (top[0] >= best) break;
      if (top[0] - h(k) > gk + 1e-9) continue;                                       // stale entry
      const x = k % Wd, y = Math.floor(k / Wd), off = Math.hypot(tx - x - 0.5, ty - y - 0.5);
      if (off <= R * 1.5 && gk + off < best && rt.get(k) + off <= maxT) { best = gk + off; bestK = k; }   // leave the network here
      if (rt.get(k) > maxT) continue;                                                // already slower than allowed
      const wk = rm.get(k);
      for (let d = 0; d < 8; d++) {
        const nx = x + NB[d][0], ny = y + NB[d][1], nk = ny * Wd + nx;
        if (nx < 0 || ny < 0 || nx >= Wd || ny >= world.H || !rm.has(nk)) continue;
        if (d >= 4 && !(rm.has(y * Wd + nx) && rm.has(ny * Wd + x))) continue;      // diagonals only inside a paved area
        const real = (d >= 4 ? Math.SQRT2 : 1) * (0.5 / wk + 0.5 / rm.get(nk)), ng = gk + B * real;
        if (!g.has(nk) || ng < g.get(nk) - 1e-9) { g.set(nk, ng); rt.set(nk, rt.get(k) + real); prev.set(nk, k); heap.push(ng + h(nk), nk); }
      }
    }
    if (bestK < 0) return null;
    const cells = [];
    for (let k = bestK; k >= 0; k = prev.get(k)) cells.push(k);
    cells.reverse();
    const pts = [];                                                                // keep the corners only
    for (let i = 0; i < cells.length; i++) {
      const k = cells[i], x = k % Wd + 0.5, y = Math.floor(k / Wd) + 0.5;
      if (i > 0 && i < cells.length - 1) {
        const p0 = cells[i - 1], p1 = cells[i + 1];
        if ((k - p0) === (p1 - k)) continue;                                       // straight on
      }
      pts.push({ x: x, y: y });
    }
    return pts;
  }
  /** Walk to building `b` along the best route (planned once per trip); true once there. */
  function goTo(a, b, dt) {
    const c = centre(b), key = b.id + ':' + a.state;
    if (a.goal !== key) { a.goal = key; a.route = plan(a, c.x, c.y) || []; }
    if (a.route.length) {
      if (stepTo(a, a.route[0], dt)) a.route.shift();
      return false;
    }
    return stepTo(a, c, dt);
  }
  P.plan = function (from, to) { return plan(from, to.x, to.y); };

  /** Stand next to building `b` (an attached colonist with nothing to do waits by its building). */
  function waitBy(a, b, dt) {
    const c = centre(b), d = dist(a, c), r = Math.max(b.w, b.h) / 2 + 0.6;
    if (d <= r) { a.moving = false; return; }
    if (d > r + 4) goTo(a, b, dt); else walk(a, c, dt);              // far: along the paths, like any trip
  }

  /** A docker with nothing to carry keeps busy around the Port: walks from crate to crate and handles them. */
  function dockIdle(a, dt) {
    const p = world.port;
    if (a.idleT > 0) { a.idleT -= dt; a.working = true; a.moving = false; return; }
    if (!a.spot) {
      const side = Math.floor(Math.random() * 4), t = Math.random();
      a.spot = side === 0 ? { x: p.x - 0.4 + t * (p.w + 0.8), y: p.y - 0.5 } : side === 1 ? { x: p.x - 0.4 + t * (p.w + 0.8), y: p.y + p.h + 0.5 }
        : side === 2 ? { x: p.x - 0.5, y: p.y - 0.4 + t * (p.h + 0.8) } : { x: p.x + p.w + 0.5, y: p.y - 0.4 + t * (p.h + 0.8) };
    }
    if (walk(a, a.spot, dt)) { a.spot = null; a.idleT = 1 + Math.random() * 1.5; }
  }

  function stepPorter(a, dt, ctx) {
    a.working = false;
    if (a.role === 'docker') a.pin = world.port;
    else if (a.pin && (a.pin.dead || a.pin.site)) a.pin = null;
    if (a.state === 'idle') {
      // a docker is a handyman: a site to build first (stepBuilder takes over), then the Port's work, then any carrying
      if (a.role === 'docker' && world.sites.length) {
        const s = claimSite(a, ctx);
        if (s) { a.task = s; a.state = 'build'; a.spot = null; a.idleT = 0; return; }
      }
      const set = a.post ? postSets[a.post] : null;
      if (ctx.n > 0) {
        ctx.n--;
        const t = a.post ? (set ? findTask(a, { set: set }) : null)
          : findTask(a, a.pin ? { pin: a.pin } : null) || (a.role === 'docker' ? findTask(a) : null);
        if (t) { a.task = t; a.state = 'fetch'; a.spot = null; a.idleT = 0; return; }
      }
      if (a.role === 'docker') { dockIdle(a, dt); return; }
      if (a.pin) { waitBy(a, a.pin, dt); return; }
      if (set && set.size) {                             // a post's carrier waits by the nearest building of its post
        let nb = null, nd = Infinity;
        set.forEach(function (b) { const d = dist(a, centre(b)); if (d < nd) { nd = d; nb = b; } });
        waitBy(a, nb, dt);
        return;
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
      if (!goTo(a, t.src, dt)) return;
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
      if (!goTo(a, t.dst, dt)) return;
      book('_inc', t.dst, t.item, -t.n);
      const done = give(t.dst, t.item, a.load);
      if (done < a.load) toPort(t.item, a.load - done);
      a.load = 0; a.task = null; a.state = 'idle';
    }
  }

  /** Nearest site worth working on that nobody else builds (priority sites first), claimed by `a`; or null. */
  function claimSite(a, ctx) {
    const sites = world.sites;
    let best = null, bd = Infinity;
    for (let i = 0; i < sites.length; i++) {
      const b = sites[i];
      // a docker only takes a site it can work on right away: it has the Port to serve meanwhile
      if (ctx.taken.has(b) || ctx.pinned.has(b) || !worthIt(b, a.role === 'docker') || !affordable(b)) continue;
      const d = dist(a, centre(b)) + (b.site.paid ? 0 : 0.5) - (b.prio ? 1e4 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) { pay(best); best.site.w = a; ctx.taken.add(best); }
    return best;
  }

  function stepBuilder(a, dt, ctx) {
    a.working = false;
    if (a.state === 'fetch' || a.state === 'deliver') { carry(a, dt); return; }
    if (a.role === 'docker') a.pin = null;           // a docker on a site: attached to the Port again once it is done
    if (a.pin && (a.pin.dead || !a.pin.site)) a.pin = null;
    let s = a.state === 'build' ? a.task : null;
    if (s && (s.dead || !s.site || (a.pin && s !== a.pin))) { leave(a, s); s = null; }
    if (s && workLeft(s) <= 1e-3) {
      // caught up with the deliveries: fetch what the site still lacks, wait for what is on its way, or go
      const t = ctx.n > 0 ? (ctx.n--, findTask(a, { dst: s })) : null;
      if (t) { leave(a, s); a.task = t; a.state = 'fetch'; return; }
      if (a.pin || (comingAll(s) > 0 && a.role !== 'docker')) { waitBy(a, s, dt); return; }
      leave(a, s); s = null;
    }
    if (!s) {
      a.task = null; a.state = 'idle';
      if (a.pin) {                                   // attached to a site: only that one
        const p = a.pin;
        if (workLeft(p) > 1e-3 && affordable(p)) { pay(p); s = p; }
        else {
          if (ctx.n > 0) { ctx.n--; const t = findTask(a, { dst: p }); if (t) { a.task = t; a.state = 'fetch'; return; } }
          waitBy(a, p, dt);
          return;
        }
      } else s = claimSite(a, ctx);
    }
    if (!s && a.role === 'docker') { a.state = 'idle'; a.task = null; return; }
    if (!s) {
      // nothing to build: bring what the sites lack, or else lend the porters a hand
      if (ctx.n > 0) {
        ctx.n--;
        const t = findTask(a, { sites: true }) || findTask(a);
        if (t) { a.task = t; a.state = 'fetch'; return; }
      }
      const h = a.homeAt || (a.homeAt = home(a.role));
      if (dist(a, h) > 1.5) walk(a, h, dt); else a.moving = false;
      return;
    }
    a.task = s; a.state = 'build';
    if (!goTo(a, s, dt)) return;
    a.working = true;
    const site = s.site;
    site.w = a;
    site.p = Math.min(allowed(s), site.p + dt * Math.max(0.2, CO.colony.rate()));
    if (site.p >= site.t - 1e-9 && ready(s)) {
      s.assign = undefined;                          // the order is done: its builders are free again
      world.finishSite(s); a.task = null; a.state = 'idle'; a.pin = null;
    }
  }

  /** Rebuild the bookings from the agents still carrying (a removed building must not keep any). */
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
    const ctx = { n: P.ASSIGN_PER_STEP, taken: new Set(), pinned: new Set() };
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.state === 'build' && a.task) ctx.taken.add(a.task);
      if (a.role === 'builder' && a.pin) ctx.pinned.add(a.pin);
    }
    // the carriers of a post choose first, so that their post's work is theirs; then everybody else
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (!!a.post !== (pass === 0)) continue;
        if (a.role === 'builder' || (a.role === 'docker' && a.state === 'build')) stepBuilder(a, dt, ctx); else stepPorter(a, dt, ctx);
      }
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
  /** Busy colonists of a role (a builder only counts while it is on a site). */
  P.busy = function (role) {
    let n = 0;
    for (let i = 0; i < agents.length; i++) { const a = agents[i]; if (a.role === role && a.task && (role !== 'builder' || a.state === 'build')) n++; }
    return n;
  };
  /** Carriers of a post walking around right now. */
  P.postCarriers = function (post) { let n = 0; for (let i = 0; i < agents.length; i++) if (agents[i].post === post) n++; return n; };
  /** How many colonists of a role there are right now. */
  P.count = function (role) { let n = 0; for (let i = 0; i < agents.length; i++) if (agents[i].role === role) n++; return n; };
  /** Builders working on site `b` right now. */
  P.buildersOn = function (b) { let n = 0; for (let i = 0; i < agents.length; i++) if (agents[i].state === 'build' && agents[i].task === b) n++; return n; };
  /** Colonists attached to `b` by the player's order (the dockers are the Port's own, not an order). */
  P.pinnedTo = function (b) { return agents.filter(function (a) { return a.pin === b && a.role !== 'docker'; }); };
  /** Can the player give orders to `b`? (priority: any building of Sylve but the Port; colonists: not on roads or markets) */
  P.canPrio = function (b) { return !!b && !b.dead && !b.def.fixed && b.def.planet === 2; };
  P.canAssign = function (b) { return !!b && !b.dead && b.def.planet === 2 && b.kind !== 's_road' && (b.site ? true : b.kind !== 'seller'); };
  /** Set the priority of a list of buildings; returns how many changed. */
  P.setPrio = function (list, on) {
    let n = 0;
    list.forEach(function (b) { if (P.canPrio(b) && !!b.prio !== !!on) { b.prio = on ? true : undefined; n++; } });
    if (n) { scanT = P.SCAN; CO.colony.reallocate(); CO.emit('orders'); }
    return n;
  };
  /** Set how many colonists are attached to `b` (0 … MAX_ASSIGN). */
  P.setAssign = function (b, n) {
    if (!P.canAssign(b)) return;
    b.assign = Math.max(0, Math.min(P.MAX_ASSIGN, Math.floor(n))) || undefined;
    scanT = P.SCAN; CO.colony.reallocate(); CO.emit('orders');
  };
  /** Sites a builder could do something for: not stuck on a material that is nowhere in stock (colony.js). */
  P.activeSites = function () {
    let n = 0;
    const sites = world.sites;
    for (let i = 0; i < sites.length; i++) {
      const b = sites[i];
      if (workLeft(b) > 1e-3 || comingAll(b) > 0 || !b.site.need) { n++; continue; }
      let stuck = true;
      for (const k in b.site.need) if ((b.site.got[k] || 0) < b.site.need[k] && P.lacking.indexOf(k) < 0) { stuck = false; break; }
      if (!stuck) n++;
    }
    return n;
  };
  /** Builders and porters the player's orders ask for (colony.js keeps at least that many). */
  P.ordered = function () {
    const out = { builder: 0, porter: 0, sites: 0 }, list = world.list;
    for (let i = 0; i < list.length; i++) { const b = list[i]; if (b.assign > 0) { out[pinRole(b)] += b.assign; if (b.site) out.sites++; } }
    return out;
  };
  /** A building removed: what its site had received (or half of its materials, once built) goes to the Port. */
  P.refund = function (b) {
    if (CO.planet(world.planet).transport !== 'walkers') return;
    if (b.kind === 's_house') CO.colony.rehouse(b);
    if (!b.def.build) return;
    if (b.site) { for (const k in (b.site.got || {})) toPort(k, b.site.got[k]); }
    else for (const k in b.def.build) toPort(k, Math.floor(b.def.build[k] / 2));
  };
  CO.on('loaded', function () { agents.length = 0; ver = -1; scanT = P.SCAN; P.lacking = []; });
  // a site's order (builders attached to it) ends with the site, however it is finished
  CO.on('built', function (b) { if (b && b.assign) { b.assign = undefined; scanT = P.SCAN; } });
})(window.CO = window.CO || {});
