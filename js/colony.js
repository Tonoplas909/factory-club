/*
 * colony.js — Sylve's population. No electricity there: the residents of the houses do all the work.
 *
 * - Houses hold residents (def.beds) and a small stock of food and water, filled by the porters. Every
 *   MEAL seconds each resident takes 1 water and 1 food; a house's satisfaction is the average of its
 *   residents (1 fed and watered, 0.5 one of the two, 0.2 neither). The global RATE, weighted by
 *   residents (+10 % for those whose house has two kinds of food), speeds up or slows down every job.
 * - Residents come while there are free beds and the rate is high; they leave if the rate stays too low.
 * - Jobs: builders and porters walk (porters.js); producers are only counted, given to the buildings
 *   that need a crew (def.crew, more with the upgrade levels) and have work to do right now (an idle
 *   workshop without inputs, or one whose outputs are full, keeps nobody), priority buildings first,
 *   then food and water. The player's orders (colonists attached to a building, porters.js) are always
 *   covered by the automatic split. The Port's dockers (porters.js), handymen who also build, are on top of
 *   the population.
 * - The work factor of each building goes into b.pw, which the machines and extractors already use
 *   (speed × pw, status 'nopower' when it is 0): crew present / crew needed × rate × tools.
 * - Tools: each crewed building keeps up to TOOLS_MAX tools and wears one every TOOL_WEAR seconds of
 *   work; without a tool it works at half speed.
 */
(function (CO) {
  'use strict';
  const world = CO.world;
  const C = CO.colony = {
    MEAL: 60, STOCK: 12, ARRIVE: 30, ARRIVALS: 10, LEAVE_AFTER: 90, LEAVE_EVERY: 30, TOOLS_MAX: 2, TOOL_WEAR: 600,
    CREW_LVL: [1, 1.5, 2]
  };
  let hadSites = false, rate = 1, jobs = { builder: 0, porter: 0, producer: 0, idle: 0, need: 0 }, jobT = 0, cache = { pop: 0, beds: 0 };

  C.active = function () { return CO.planet(world.planet).grid === 'crew'; };
  C.fresh = function () { return { auto: true, want: { builder: 1, porter: 2 }, arrT: 0, lowT: 0, leaveT: 0, warned: false, arrived: 0, left: 0 }; };
  function S() { return CO.state.colony || (CO.state.colony = C.fresh()); }

  function houses() { return world.list.filter(function (b) { return b.kind === 's_house' && !b.site; }); }
  /** Crew a building needs at its level (0: no crew needed). */
  C.crewNeed = function (b) { return b.def.crew ? Math.ceil(b.def.crew * C.CREW_LVL[(b.lvl || 1) - 1]) : 0; };
  C.pop = function () { return cache.pop; };
  C.beds = function () { return cache.beds; };
  C.rate = function () { return rate; };
  C.jobs = function () { return jobs; };
  C.auto = function () { return S().auto; };
  C.setAuto = function (on) { S().auto = !!on; jobT = 99; };
  /** Manual job count (builders or porters); producers take the rest. */
  C.setJob = function (role, n) { const s = S(); s.auto = false; s.want[role] = Math.max(0, Math.floor(n)); jobT = 99; };
  /** Split the jobs again at the next step (after an order of the player). */
  C.reallocate = function () { jobT = 99; };
  /** Has building `b` work for a crew right now? (paused, idle for lack of inputs or blocked: no) */
  function canWork(b) {
    if (b.paused) return false;
    if (b.kind === 'lab') return !!CO.state.research;
    return b.status !== 'idle' && b.status !== 'blocked';
  }
  C.canWork = canWork;

  /** Food items in a house (kinds with stock > 0). */
  function foodKinds(h) { let n = 0; for (const k in h.food) if (h.food[k] > 0) n++; return n; }
  C.foodTotal = function (h) { let n = 0; for (const k in h.food) n += h.food[k]; return n; };
  /** What a house still wants: {food: n, water: n} up to STOCK each (porters.js). */
  C.houseNeed = function (h) { return { food: Math.max(0, C.STOCK - C.foodTotal(h)), water: Math.max(0, C.STOCK - h.water) }; };

  function meal(h) {
    let s = 0;
    for (let r = 0; r < h.res; r++) {
      let ok = 0;
      if (h.water > 0) { h.water--; ok++; CO.sim.countUsed('water_pail', 1); }
      let best = null;                               // eat what the house has most of
      for (const k in h.food) if (h.food[k] > 0 && (!best || h.food[k] > h.food[best])) best = k;
      if (best) { h.food[best]--; ok++; CO.sim.countUsed(best, 1); }
      s += ok === 2 ? 1 : ok === 1 ? 0.5 : 0.2;
    }
    h.sat = h.res ? s / h.res : 1;
  }

  /** Is building `b` part of the food and water supply? (its crew comes first) */
  function vital(b) {
    if (b.kind === 'drill') return b.def.yields === 'water_pail' || (b.def.yields && CO.ITEMS[b.def.yields].food) || b.def.yields === 'fish';
    if (b.kind === 'machine' && b.recipe) { const out = Object.keys(CO.RECIPES[b.recipe].out)[0]; return !!CO.ITEMS[out].food || out === 'flour' || out === 'wheat'; }
    return false;
  }

  /** What a crewed building makes right now: its ore for an extractor, its recipe's outputs for a workshop. */
  function outputs(b) { return b.kind === 'drill' ? (b.ore ? [b.ore] : []) : b.kind === 'machine' && b.recipe ? Object.keys(CO.RECIPES[b.recipe].out) : []; }
  /** How much the colony needs what `b` makes: 2 wanted and short (more asked than in stock), 1 wanted, 0 piling up. */
  function usefulness(b) {
    if (!CO.porters || !CO.porters.wanted) return 1;
    let best = 0;
    outputs(b).forEach(function (k) {
      const d = CO.porters.wanted[k] || 0, st = CO.porters.stock[k] || 0;
      best = Math.max(best, d > st ? 2 : d > 0 ? 1 : 0);
    });
    return best;
  }
  C.JOBS = ['builder', 'porter', 'producer'];
  /**
   * Posts a house can be given (job 'post:<key>'): its residents crew the buildings of that post first, and the
   * ones these buildings do not need carry for the post (its outputs to where they are wanted, its inputs in).
   * `icon`: the item shown on the house's badge.
   */
  C.POSTS = {
    water:   { name: 'Eau', types: ['s_well', 's_pump'], icon: 'water_pail' },
    gather:  { name: 'Cueillette', types: ['s_gatherer'], icon: 'berries' },
    fish:    { name: 'Pêche et fumoir', types: ['s_fisher', 's_smokehouse'], icon: 'fish' },
    wood:    { name: 'Bois et scierie', types: ['s_lumber', 's_sawmill'], icon: 'wood' },
    stone:   { name: 'Pierre, argile, briques', types: ['s_quarry', 's_claypit', 's_kiln'], icon: 'bricks_s' },
    farm:    { name: 'Champs, moulin, pain', types: ['s_field', 's_mill', 's_bakery'], icon: 'wheat' },
    kitchen: { name: 'Cuisine', types: ['s_kitchen'], icon: 'stew' },
    mine:    { name: 'Mines et forge', types: ['s_mine', 's_forge', 's_goldsmith'], icon: 'bog_iron' },
    craft:   { name: 'Tissage et navire', types: ['s_weaver', 's_shipyard'], icon: 'cloth' },
    lab:     { name: 'Bibliothèque', types: ['s_lab'], icon: 'tools' }
  };
  const POST_OF = {};
  for (const k in C.POSTS) C.POSTS[k].types.forEach(function (t) { POST_OF[t] = k; });
  /** Post of a building type (null: none). */
  C.postOf = function (type) { return POST_OF[type] || null; };
  /** Post key of a house's job ('post:wood' → 'wood'), or null. */
  C.housePost = function (h) { return h.job && h.job.indexOf('post:') === 0 && C.POSTS[h.job.slice(5)] ? h.job.slice(5) : null; };
  C.validJob = function (job) { return job === 'builder' || job === 'porter' || job === 'producer' || (typeof job === 'string' && job.indexOf('post:') === 0 && !!C.POSTS[job.slice(5)]); };
  /** Residents of the houses given a job by the player (b.job), by job; `posts`: by post. */
  function fixedJobs() {
    const out = { builder: 0, porter: 0, producer: 0, post: 0, posts: {} };
    houses().forEach(function (h) {
      const p = C.housePost(h);
      if (p) { out.post += h.res; out.posts[p] = (out.posts[p] || 0) + h.res; }
      else if (h.job && out[h.job] != null) out[h.job] += h.res;
    });
    return out;
  }
  C.fixedJobs = fixedJobs;
  /** Give the residents of houses a job (null: automatic; 'post:<key>': a post). */
  C.setHouseJob = function (list, job) {
    let n = 0;
    if (job && !C.validJob(job)) return 0;
    list.forEach(function (h) { if (h.kind === 's_house' && (h.job || null) !== (job || null)) { h.job = job || undefined; n++; } });
    if (n) { jobT = 99; CO.emit('orders'); }
    return n;
  };
  /** Carriers of each post (residents of post houses its buildings do not need), from the last split. */
  C.postCarriers = function () { return jobs.carry || {}; };

  /** Fill the crews of `list` (in order) with up to `n` producers: one each first, then complete crews. Returns what is left. */
  function fillCrews(list, n) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < list.length && n > 0; i++) {
        const b = list[i], need = canWork(b) ? C.crewNeed(b) : 0;
        const k = Math.min(pass === 0 ? Math.min(1, need - b.crew) : need - b.crew, n);
        if (k > 0) { b.crew += k; n -= k; }
      }
    }
    return n;
  }

  function allocate() {
    const s = S(), pop = cache.pop;
    const crewed = world.list.filter(function (b) { return !b.site && b.def.crew; });
    // crews: the player's priorities, then food and water, then what the colony lacks most (a sawmill when the
    // sites wait for planks goes before a third lumber camp whose wood piles up at the Port), then the oldest
    const use = {};
    crewed.forEach(function (b) { use[b.id] = usefulness(b); b.crew = 0; b.postCrew = 0; });
    crewed.sort(function (a, b) { return (b.prio ? 1 : 0) - (a.prio ? 1 : 0) || (vital(b) ? 1 : 0) - (vital(a) ? 1 : 0) || use[b.id] - use[a.id] || a.id - b.id; });
    let need = 0, idleB = 0;
    for (let i = 0; i < crewed.length; i++) {
      const b = crewed[i];
      if (b.paused) continue;
      need += C.crewNeed(b);
      if (!canWork(b)) idleB++;
    }
    const fx = fixedJobs();
    // 1. the residents of post houses crew their post's buildings; the rest of them carry for the post
    const carry = {};
    let postCrew = 0;
    for (const k in fx.posts) {
      const mine = crewed.filter(function (b) { return POST_OF[b.type] === k; });
      const left = fillCrews(mine, fx.posts[k]);
      mine.forEach(function (b) { b.postCrew = b.crew; });
      postCrew += fx.posts[k] - left;
      if (left > 0) carry[k] = left;
    }
    let active = 0;
    for (let i = 0; i < crewed.length; i++) { const b = crewed[i]; if (canWork(b)) active += C.crewNeed(b) - b.crew; }
    // 2. the others: residents of houses with a job keep it, the "automatic" ones are split as below
    const ord = CO.porters ? CO.porters.ordered() : { builder: 0, porter: 0, sites: 0 };
    const own = pop - fx.post, A = Math.max(0, own - fx.builder - fx.porter - fx.producer);
    let B, T, P, a = A;
    if (s.auto) {
      // builders: one per site that can move forward (not stuck on a material nowhere in stock), at most 30 %;
      // the Port's dockers build too, so one site in all needs no resident (but there is always one builder, who
      // walks to a site as soon as its materials are on their way); and always enough for the orders
      const sites = world.sites.length, live = CO.porters ? CO.porters.activeSites() : sites;
      let bw = sites && pop > 0 ? Math.max(1, Math.min(live - 1, Math.ceil(pop * 0.3))) : 0;
      bw = Math.max(bw, ord.builder);
      B = fx.builder + Math.min(a, Math.max(0, bw - fx.builder)); a -= B - fx.builder;
      const R = Math.max(0, own - B);
      const reserve = Math.min(R, Math.max(1, ord.porter + (ord.porter ? 1 : 0), Math.ceil(R * 0.3)));
      const pw = Math.min(active, R - reserve), pa = Math.min(a, Math.max(0, pw - fx.producer));
      a -= pa;
      P = Math.min(active, fx.producer + pa);
      T = fx.porter + a;
    } else {
      B = fx.builder + Math.min(a, Math.max(0, s.want.builder - fx.builder)); a -= B - fx.builder;
      const ta = Math.min(a, Math.max(0, s.want.porter - fx.porter)); a -= ta;
      T = fx.porter + ta;
      P = Math.min(active, fx.producer + a);
    }
    let carried = 0;
    for (const k in carry) carried += carry[k];
    jobs = { builder: B, porter: T, producer: P + postCrew, idle: Math.max(0, own - B - T - P), need: active + postCrew, needAll: need, idleBuildings: idleB,
      carry: carry, postCarry: carried, postCrew: postCrew };
    // 3. the general producers fill what the posts left
    fillCrews(crewed, P);
  }

  C.update = function (dt) {
    if (!C.active()) return;
    const s = S(), hs = houses();
    let pop = 0, beds = 0, w = 0;
    for (let i = 0; i < hs.length; i++) {
      const h = hs[i];
      h.age += dt; h.mealT += dt;
      if (h.mealT >= C.MEAL) { h.mealT -= C.MEAL; meal(h); }
      // a hungry house eats as soon as enough arrives, instead of waiting for the next meal time
      else if (h.sat < 1 && h.res && h.water >= h.res && C.foodTotal(h) >= h.res) { h.mealT = 0; meal(h); }
      if (h.age < C.MEAL) h.sat = 1;                 // a new house starts fed
      pop += h.res; beds += h.def.beds;
      w += h.res * (h.sat + (foodKinds(h) >= 2 ? 0.1 : 0));
    }
    cache.pop = pop; cache.beds = beds;
    rate = pop ? w / pop : 1;

    // arrivals and departures
    s.arrT += dt;
    if (s.arrT >= C.ARRIVE) {
      s.arrT = 0;
      if (pop < beds && rate >= 0.9) {                // up to ARRIVALS newcomers, each in the house nearest the Port with a free bed
        const port = world.port, px = port.x + port.w / 2, py = port.y + port.h / 2;
        let came = 0;
        for (let n = 0; n < C.ARRIVALS && cache.pop < beds; n++) {
          let best = null, bd = Infinity;
          for (let i = 0; i < hs.length; i++) {
            const h = hs[i];
            if (h.res >= h.def.beds) continue;
            const d = Math.hypot(h.x - px, h.y - py);
            if (d < bd) { bd = d; best = h; }
          }
          if (!best) break;
          best.res++; s.arrived++; cache.pop++; came++;
        }
        if (came) { jobT = 99; CO.emit('colony'); }
      }
    }
    if (rate < 0.4 && pop > 0) {
      s.lowT += dt;
      if (s.lowT > C.LEAVE_AFTER - 30 && !s.warned) {
        s.warned = true;
        CO.emit('toast', 'La colonie a faim et soif : si rien ne change, des habitants vont partir.', 'warn');
      }
      if (s.lowT >= C.LEAVE_AFTER) {
        s.leaveT += dt;
        if (s.leaveT >= C.LEAVE_EVERY) {
          s.leaveT = 0;
          const h = hs.filter(function (x) { return x.res > 0; }).sort(function (a, b) { return a.sat - b.sat; })[0];
          if (h) { h.res--; s.left++; cache.pop--; jobT = 99; CO.emit('toast', 'Un habitant a quitté la colonie (faim ou soif).', 'warn'); CO.emit('colony'); }
        }
      }
    } else { s.lowT = 0; s.leaveT = 0; s.warned = false; }

    // jobs, every 2 s (or at once after a change of settings, or when the first site appears / the last one goes)
    const anySite = world.sites.length > 0;
    if (anySite !== hadSites) { hadSites = anySite; jobT = 99; }
    jobT += dt;
    if (jobT >= 2) { jobT = 0; allocate(); }

    // work factor of each crewed building, and tool wear
    const list = world.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.site || !b.def.crew) continue;
      const n = C.crewNeed(b);
      if (b.tools == null) b.tools = 1;                // a new building comes with one tool
      if (b.paused) { b.pw = 0; continue; }
      const tf = b.tools > 0 ? 1 : 0.5;
      b.pw = n ? ((b.crew || 0) / n) * rate * tf : rate;
      if (b.status === 'work' && b.pw > 0) {
        b.toolT = (b.toolT || 0) + dt * b.pw;
        if (b.toolT >= C.TOOL_WEAR && b.tools > 0) { b.toolT = 0; b.tools--; CO.sim.countUsed('tools', 1); }
      }
    }
  };

  /**
   * A house is being removed: its residents move to the nearest houses with free beds (those who find none
   * leave the colony), and its food and water go to the Port. Returns how many had to leave.
   */
  C.rehouse = function (h) {
    if (!C.active() || h.kind !== 's_house' || h.site) return 0;
    let n = h.res || 0;
    const others = houses().filter(function (o) { return o !== h && o.res < o.def.beds; });
    others.sort(function (a, b) { return Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y); });
    for (let i = 0; i < others.length && n > 0; i++) { const o = others[i], k = Math.min(n, o.def.beds - o.res); o.res += k; n -= k; }
    h.res = 0;
    for (let i = 0; i < (h.water || 0); i++) CO.sim.insert(world.port, 'water_pail');
    for (const k in (h.food || {})) for (let i = 0; i < h.food[k]; i++) CO.sim.insert(world.port, k);
    h.water = 0; h.food = {};
    if (n > 0) { S().left += n; CO.emit('toast', n + ' habitant(s) sans lit ont quitté la colonie.', 'warn'); }
    jobT = 99;
    return n;
  };

  /** First landing: residents in the two huts placed next to the Port, and the Port's starting stock. */
  C.landing = function () {
    const p = world.port, spots = [[p.x - 3, p.y], [p.x - 3, p.y + 2], [p.x + p.w + 1, p.y], [p.x, p.y + p.h + 1], [p.x, p.y - 3]];
    let placed = 0;
    for (let i = 0; i < spots.length && placed < 2; i++) {
      const s = spots[i];
      if (!world.check('s_hut', s[0], s[1], 0).ok) continue;
      const h = world.create('s_hut', s[0], s[1], 0, null);
      h.res = placed ? 2 : 4; h.water = 6; h.food = { berries: 6 }; placed++;
    }
    const q = p.q;
    const add = function (item, n) { for (let i = 0; i < n; i++) q.push(item); };
    add('berries', 40); add('water_pail', 40); add('planks', 30); add('tools', 10);
    S().auto = true;
  };

  /** Plain data to save: settings, and the Port's stock plus what the porters are carrying. */
  C.pack = function () {
    const s = S(), port = world.port && world.port.q ? world.port.q.slice() : [];
    return { s: s, port: CO.porters ? port.concat(CO.porters.carried()) : port };
  };
  C.unpack = function (o) {
    const s = C.fresh();
    if (o && o.s && typeof o.s === 'object') {
      s.auto = o.s.auto !== false;
      if (o.s.want) { s.want.builder = Math.max(0, o.s.want.builder | 0); s.want.porter = Math.max(0, o.s.want.porter | 0); }
      s.arrived = o.s.arrived | 0; s.left = o.s.left | 0;
    }
    CO.state.colony = s;
    if (world.port && world.port.q && o && Array.isArray(o.port)) {
      world.port.q = o.port.filter(function (t) { return CO.ITEMS[t] && !CO.ITEMS[t].fluid; }).slice(0, world.port.def.capacity);
    }
    jobT = 99;
  };
  CO.on('loaded', function () { jobT = 99; });
})(window.CO = window.CO || {});
