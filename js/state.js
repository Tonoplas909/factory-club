/*
 * state.js — game state (money, research, station progress), progression rules
 * and persistence (localStorage autosave + file export/import).
 */
(function (CO) {
  'use strict';

  CO.mods = { machine: 1, drill: 1, chest: 0, land: 1, power: 1 };   // research bonuses (speed multipliers, extra chest capacity)
  CO.cam = { x: CO.MAP_CX, y: CO.MAP_CY, zoom: 32 };  // camera centre (tiles) and zoom (CSS px per tile)

  // --------------------------------------------------------------- land
  /** Plot index of cell (x, y). */
  CO.plotOf = function (x, y) { return Math.floor((y + CO.PLOT_OY) / CO.PLOT) * CO.PLOTS_W + Math.floor((x + CO.PLOT_OX) / CO.PLOT); };
  /** Cells covered by plot `p` (inclusive bounds, clipped to the map). */
  CO.plotRect = function (p) {
    const px = p % CO.PLOTS_W, py = Math.floor(p / CO.PLOTS_W);
    const x0 = px * CO.PLOT - CO.PLOT_OX, y0 = py * CO.PLOT - CO.PLOT_OY;
    return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(CO.MAP_W - 1, x0 + CO.PLOT - 1), y1: Math.min(CO.MAP_H - 1, y0 + CO.PLOT - 1) };
  };
  /** The 3×3 plots around the Port, owned from the start. */
  CO.startLand = function () {
    const land = new Array(CO.PLOTS_W * CO.PLOTS_H).fill(0), c = CO.plotOf(CO.MAP_CX, CO.MAP_CY);
    const cx = c % CO.PLOTS_W, cy = Math.floor(c / CO.PLOTS_W);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) land[(cy + j) * CO.PLOTS_W + cx + i] = 1;
    return land;
  };
  CO.ownsCell = function (x, y) { return CO.state.land[CO.plotOf(x, y)] === 1; };
  /** Price of the next plot (or of the n-th bought one): LAND_BASE × LAND_GROWTH^n, two significant digits. */
  CO.landPrice = function (n) {
    const p = CO.planet().landBase * Math.pow(CO.LAND_GROWTH, n == null ? CO.state.landBought : n) * (CO.mods && CO.mods.land || 1), m = Math.pow(10, Math.floor(Math.log10(p)) - 1);
    return Math.round(p / m) * m;
  };
  /** A plot can be bought when it is not owned yet and touches owned land (by a side). */
  CO.plotBuyable = function (p) {
    const land = CO.state.land, px = p % CO.PLOTS_W, py = Math.floor(p / CO.PLOTS_W);
    if (land[p]) return false;
    return (px > 0 && land[p - 1] === 1) || (px < CO.PLOTS_W - 1 && land[p + 1] === 1) ||
      (py > 0 && land[p - CO.PLOTS_W] === 1) || (py < CO.PLOTS_H - 1 && land[p + CO.PLOTS_W] === 1);
  };
  /** Buy plot `p`. Returns '' on success, else the reason it failed. */
  CO.buyPlot = function (p) {
    const st = CO.state, price = CO.landPrice();
    if (!CO.plotBuyable(p)) return st.land[p] ? 'Déjà à toi' : 'Ce terrain doit toucher le tien';
    if (st.money < price) return 'Pas assez d’argent';
    st.money -= price; st.land[p] = 1; st.landBought++;
    CO.emit('land');
    return '';
  };
  // ------------------------------------------------------------ workers
  /** Price of the next worker (null when the crew is full). */
  CO.workerPrice = function () {
    const w = CO.WORKERS, n = CO.state.workers;
    return n >= w.max ? null : w.base * Math.pow(2, n - w.start);
  };
  /** Hire one more worker. Returns '' on success, else the reason it failed. */
  CO.hireWorker = function () {
    const price = CO.workerPrice();
    if (price == null) return 'Équipe au complet';
    if (CO.state.money < price) return 'Pas assez d’argent';
    CO.state.money -= price; CO.state.workers++;
    CO.emit('workers');
    return '';
  };

  /** Ore cells of each type inside plot `p`: {itemId: cells}. */
  CO.plotOre = function (p) {
    const r = CO.plotRect(p), out = {};
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      const o = CO.world.oreAt(x, y);
      if (o) { const id = CO.ORE_IDS[o]; out[id] = (out[id] || 0) + 1; }
    }
    return out;
  };

  function freshState(seed) {
    return {
      v: 1,
      seed: seed,
      money: CO.START_MONEY,
      tech: {},              // unlocked research ids
      research: null,        // active research id
      researchProg: {},      // delivered items for the active research
      researchBank: {},      // lab reserve: items delivered ahead for research not started yet
      researchQueue: [],     // research ids to start automatically, in order
      phase: 0,             // current station phase index
      phaseHave: {},         // delivered items for the current phase
      stats: { produced: {}, sold: 0, delivered: 0 },
      time: 0,               // simulated seconds
      lastRecipe: {},        // remembered recipe per machine type
      land: CO.startLand(),  // 1 per owned plot (index = row * PLOTS_W + column)
      landBought: 0,         // plots bought so far (sets the price of the next one)
      workers: CO.WORKERS.start,  // builders flying out of the Port to build the sites
      contracts: null,            // Port contracts (contracts.js), created when first needed
      orbit: { mission: 0, have: {}, launches: 0 },  // orbital program (orbit.js)
      // Planets: the fields above that belong to a place (land, phase, factory, contracts, research under
      // way) describe the planet being played; the others wait in `planets[k]` (see packPlanet).
      planet: 0,             // index in CO.PLANETS
      planets: [],           // packed state of the planets not being played (null: never visited)
      reached: 0             // highest planet index the player may travel to
    };
  }
  CO.state = freshState(1);

  // ------------------------------------------------------------ unlocks
  /** Bonuses of the planet being played: its own research only, and the orbital program on the Terre. */
  CO.recalcMods = function () {
    let m = 0, d = 0, c = 0;
    for (const id in CO.state.tech) {
      const t = CO.TECHS[id];
      if (t && t.effect && CO.onPlanet(t)) { m += t.effect.machineSpeed || 0; d += t.effect.drillSpeed || 0; c += t.effect.chestCap || 0; }
    }
    const ob = CO.orbitBonus && CO.planetIndex() === 0 ? CO.orbitBonus() : {};
    m += ob.machine || 0; d += ob.drill || 0;
    CO.mods.machine = 1 + m; CO.mods.drill = 1 + d; CO.mods.chest = c;
    CO.mods.land = 1 + (ob.land || 0); CO.mods.power = 1 + (ob.power || 0);
  };
  /** Capacity of a buffer chest with current research. */
  CO.chestCap = function (def) { return def.capacity + CO.mods.chest; };
  CO.isBuildingUnlocked = function (type) {
    const def = CO.BUILDINGS[type], t = def.tech;
    return !t || !!CO.state.tech[t] || (!!def.techAlt && !!CO.state.tech[def.techAlt]);
  };
  CO.isRecipeUnlocked = function (id) {
    const t = CO.RECIPES[id].tech;
    return !t || !!CO.state.tech[t];
  };
  CO.isTechAvailable = function (id) {
    const t = CO.TECHS[id];
    for (let i = 0; i < t.req.length; i++) if (!CO.state.tech[t.req[i]]) return false;
    return true;
  };
  /** Recipes (unlocked) a machine type can run. */
  CO.recipesFor = function (machineType) {
    const out = [];
    for (const id in CO.RECIPES) if (CO.RECIPES[id].machine === machineType) out.push(CO.RECIPES[id]);
    return out;
  };
  /** Is some unlocked recipe able to craft `item`? (raw items: always true) */
  CO.isItemCraftable = function (item) {
    const r = CO.RECIPES[item];
    return !r || CO.isRecipeUnlocked(item);
  };

  /** Items per second mined by a drill (covered tiles / footprint × full-coverage rate × research). */
  CO.drillRate = function (b) { return b.ore ? b.n / (b.w * b.h) * b.def.rate * CO.mods.drill * CO.lvlSpeed(b) : 0; };
  // ------------------------------------------------------------ upgrades
  /** Speed (or output) factor of building `b` from its level. */
  CO.lvlSpeed = function (b) { return CO.UPGRADE.speed[(b.lvl || 1) - 1]; };
  /** Power use factor of building `b` from its level. */
  CO.lvlPower = function (b) { return CO.UPGRADE.power[(b.lvl || 1) - 1]; };
  /** Credits spent on the levels above I of a `type` building at level `lvl`. */
  CO.levelSpent = function (type, lvl) {
    let s = 0;
    for (let l = 1; l < (lvl || 1); l++) s += CO.UPGRADE.cost[l] * CO.BUILDINGS[type].cost;
    return s;
  };
  /** Full price of a `type` building at level `lvl` (what placing it costs, what removing it refunds). */
  CO.fullCost = function (type, lvl) { return CO.BUILDINGS[type].cost + CO.levelSpent(type, lvl); };
  CO.canUpgradeKind = function (b) { return (!!CO.UPGRADE.kinds[b.kind] || (b.kind === 'belt' && !!(b.def.slide || b.def.lift))) && !b.def.fixed; };   // Borée: slides and lifts too
  /** Next level of `b` if it can be upgraded now (research done), or 0. */
  CO.nextLevel = function (b) {
    if (!CO.canUpgradeKind(b) || b.site) return 0;
    const l = (b.lvl || 1) + 1;
    if (l > CO.UPGRADE.speed.length) return 0;
    return CO.state.tech[CO.upgradeTech(l)] ? l : 0;
  };
  /** Research that opens upgrade level `l` (2 or 3) on the current planet. */
  CO.upgradeTech = function (l) { return CO.planet().upTech[l - 1]; };
  /** Price of the next level of `b`. */
  CO.upgradePrice = function (b) { return CO.UPGRADE.cost[b.lvl || 1] * b.def.cost; };
  /** Seconds one craft takes with current research. */
  CO.craftTime = function (rec) { return rec.time / CO.mods.machine; };
  /** How many crafts of `rec` one machine runs at once: a crucible's batch, a crystalliser's pods, else 1. */
  CO.machineMult = function (rec) { const d = CO.BUILDINGS[rec.machine]; return d.mode === 'kiln' ? d.batch : d.mode === 'grower' ? d.slots : 1; };
  /** `item` per second made by one machine running `rec` without a break (a crystalliser: at night). */
  CO.machineRate = function (rec, item) { return (rec.out[item] || (rec.fout && rec.fout[item]) || 0) * CO.machineMult(rec) / CO.craftTime(rec); };
  /** Recipes of the current planet that give `item` (an object or a fluid): those made for it first, then those it is a by-product of. */
  CO.makersOf = function (item) {
    const main = [], side = [];
    for (const id in CO.RECIPES) {
      const r = CO.RECIPES[id];
      if (!CO.onPlanet(CO.BUILDINGS[r.machine]) || !(r.out[item] || (r.fout && r.fout[item]))) continue;
      (CO.recOut(r) === item ? main : side).push(r);
    }
    return main.concat(side);
  };
  /** Main product of a recipe: its first item, or its first fluid (Borée's boiler only makes steam). */
  CO.recOut = function (rec) { return Object.keys(rec.out)[0] || Object.keys(rec.fout || {})[0] || rec.id; };
  /** Short French note on how a machine of `rec` works, or ''. */
  CO.machineNote = function (rec) {
    const d = CO.BUILDINGS[rec.machine];
    if (d.mode === 'kiln') return 'fournée de ' + d.batch + ' à ' + CO.fmt(rec.temp) + '°';
    if (d.mode === 'grower') return d.slots + ' cristaux à la fois, la nuit';
    return rec.cat ? 'use un ' + CO.ITEMS[rec.cat].name.toLowerCase() + ' toutes les ' + d.catUses + ' pièces' : '';
  };

  // -------------------------------------------------------------- money
  CO.addMoney = function (n) {
    CO.state.money += n;
    if (n > 0) { CO.state.stats.sold += n; CO.sim.countIncome(n); }
  };

  // ----------------------------------------------------------- research
  /**
   * Start research `id` (null = stop). What the labs already absorbed for the previous research goes
   * back to the lab reserve, and the new research is first paid from that reserve.
   */
  CO.setResearch = function (id) {
    const st = CO.state;
    if (id && (!CO.TECHS[id] || st.tech[id] || !CO.isTechAvailable(id) || !CO.onPlanet(CO.TECHS[id]))) return false;
    if (st.research !== id) {
      for (const k in st.researchProg) st.researchBank[k] = (st.researchBank[k] || 0) + st.researchProg[k];
      st.research = id; st.researchProg = {};
      if (id) {
        const cost = CO.TECHS[id].cost;
        for (const k in cost) {
          const take = Math.min(cost[k], st.researchBank[k] || 0);
          if (take) { st.researchProg[k] = take; st.researchBank[k] -= take; if (!st.researchBank[k]) delete st.researchBank[k]; }
        }
      }
      CO.sanitizeQueue();
      if (id && CO.researchDone()) { CO.completeResearch(); return true; }   // fully paid by the reserve
    }
    CO.emit('research');
    return true;
  };

  /** Free room in the lab reserve for `item`: what research not done (nor active) still needs, minus the stock. */
  CO.bankRoom = function (item) {
    const st = CO.state;
    let n = 0;
    for (const id in CO.TECHS) if (!st.tech[id] && id !== st.research) n += CO.TECHS[id].cost[item] || 0;
    return n - (st.researchBank[item] || 0);
  };

  // ------------------------------------------------------- research queue
  /** Keep only queued research that is not done/active and whose prerequisites come earlier. */
  CO.sanitizeQueue = function () {
    const st = CO.state, ok = {}, out = [];
    for (const id in st.tech) ok[id] = true;
    if (st.research) ok[st.research] = true;
    st.researchQueue.forEach(function (id) {
      const t = CO.TECHS[id];
      if (!t || ok[id]) return;
      for (let i = 0; i < t.req.length; i++) if (!ok[t.req[i]]) return;
      ok[id] = true; out.push(id);
    });
    st.researchQueue = out;
  };
  /** Can `id` be appended to the queue (prerequisites done, active or queued)? */
  CO.canQueue = function (id) {
    const st = CO.state, t = CO.TECHS[id];
    if (!t || !CO.onPlanet(t) || st.tech[id] || st.research === id || st.researchQueue.indexOf(id) >= 0) return false;
    for (let i = 0; i < t.req.length; i++) {
      const r = t.req[i];
      if (!st.tech[r] && st.research !== r && st.researchQueue.indexOf(r) < 0) return false;
    }
    return true;
  };
  /** Add to the queue, or start it at once when nothing is being researched. */
  CO.queueResearch = function (id) {
    const st = CO.state;
    if (!st.research && CO.isTechAvailable(id) && !st.tech[id]) return CO.setResearch(id);
    if (!CO.canQueue(id)) return false;
    st.researchQueue.push(id);
    CO.emit('research');
    return true;
  };
  /** Remove from the queue (research that depended on it goes too). */
  CO.unqueueResearch = function (id) {
    const st = CO.state, i = st.researchQueue.indexOf(id);
    if (i < 0) return;
    st.researchQueue.splice(i, 1);
    CO.sanitizeQueue();
    CO.emit('research');
  };
  /** Start the first queued research that can start. Returns its id or null. */
  CO.startNextResearch = function () {
    const st = CO.state;
    CO.sanitizeQueue();
    for (let i = 0; i < st.researchQueue.length; i++) {
      const id = st.researchQueue[i];
      if (CO.isTechAvailable(id)) { CO.setResearch(id); return id; }
    }
    return null;
  };
  CO.researchDone = function () {
    const st = CO.state, t = CO.TECHS[st.research];
    if (!t) return false;
    for (const k in t.cost) if ((st.researchProg[k] || 0) < t.cost[k]) return false;
    return true;
  };
  CO.completeResearch = function () {
    const st = CO.state, id = st.research, cost = CO.TECHS[id].cost;
    for (const k in st.researchProg) {                // delivered beyond the cost (a cost changed since): back to the reserve
      const extra = st.researchProg[k] - (cost[k] || 0);
      if (extra > 0) st.researchBank[k] = (st.researchBank[k] || 0) + extra;
    }
    st.tech[id] = true; st.research = null; st.researchProg = {};
    CO.recalcMods();
    CO.emit('toast', 'Recherche terminée : ' + CO.TECHS[id].name, 'good');
    CO.emit('research'); CO.emit('unlock');
    const next = CO.startNextResearch();                // the queue keeps the labs busy
    if (next && CO.state.research === next) CO.emit('toast', 'Recherche suivante (file d’attente) : ' + CO.TECHS[next].name, 'info');
  };

  // ------------------------------------------------------ station phases
  CO.phaseDone = function () {
    const st = CO.state, p = CO.getPhase(st.phase);
    for (const k in p.need) if ((st.phaseHave[k] || 0) < p.need[k]) return false;
    return true;
  };
  CO.completePhase = function () {
    const st = CO.state, p = CO.getPhase(st.phase);
    st.money += p.reward;            // bonus is not counted as sales income (keeps the income/min gauge honest)
    st.phase++; st.phaseHave = {};
    if (st.phase >= CO.goalEnd() && st.planet + 1 < CO.PLANETS.length) st.reached = Math.max(st.reached, st.planet + 1);
    CO.emit('phase', st.phase - 1, p);
  };

  /** Light of the planet's star, 0 (night) to 1 (full day): Kéora's days are short. */
  CO.daylight = function () {
    const day = CO.planet().day;
    if (!day) return 1;
    return CO.clamp(0.35 + 0.9 * Math.sin((CO.state.time % day) / day * Math.PI * 2), 0, 1);
  };

  // ------------------------------------------------------------ planets
  /** May the player go to planet `k`? */
  CO.planetOpen = function (k) { return k >= 0 && k < CO.PLANETS.length && k <= CO.state.reached; };
  /** Has planet `k` been played at least once? */
  CO.planetVisited = function (k) { const st = CO.state; return k === st.planet || !!st.planets[k]; };
  /** Station phase reached on planet `k`. */
  CO.planetPhase = function (k) { const st = CO.state; return k === st.planet ? st.phase : st.planets[k] ? st.planets[k].phase || 0 : 0; };

  /** What stays behind on the planet being left (all plain data, saved as is). */
  function packPlanet() {
    const st = CO.state;
    return {
      buildings: CO.world.serialize(), cam: { x: CO.cam.x, y: CO.cam.y, zoom: CO.cam.zoom },
      land: st.land.reduce(function (a, v, i) { if (v) a.push(i); return a; }, []), landBought: st.landBought,
      phase: st.phase, phaseHave: st.phaseHave, research: st.research, researchQueue: st.researchQueue,
      contracts: st.contracts || null, leftAt: st.time,
      colony: st.planet === 2 ? CO.colony.pack() : undefined
    };
  }
  /**
   * Make planet `k` the one being played, from its packed state `pk` (null: first landing, an empty map
   * with only its Port). The map is regenerated from the game seed, then the factory is rebuilt.
   */
  function unpackPlanet(k, pk) {
    const st = CO.state;
    pk = pk && typeof pk === 'object' ? pk : {};
    st.planet = k;
    st.land = CO.startLand();
    if (Array.isArray(pk.land)) pk.land.forEach(function (p) { p = p | 0; if (p >= 0 && p < st.land.length) st.land[p] = 1; });
    st.landBought = Math.max(0, Math.floor(pk.landBought) || 0);
    st.phase = Math.max(0, Math.floor(pk.phase) || 0);
    st.phaseHave = counts(pk.phaseHave);
    st.research = null; st.researchProg = {};
    st.researchQueue = Array.isArray(pk.researchQueue) ? pk.researchQueue.filter(function (id) { return CO.TECHS[id] && CO.onPlanet(CO.TECHS[id], k); }) : [];
    st.contracts = CO.contracts.restore(pk.contracts);
    const away = isFinite(pk.leftAt) ? Math.max(0, st.time - pk.leftAt) : 0;      // contract clocks stop while away
    if (away) { st.contracts.next += away; st.contracts.active.forEach(function (a) { a.deadline += away; }); }
    CO.recalcMods();
    CO.world.reset(st.seed, k);
    if (k === 0 && !st.startTitanium) CO.world.clearStartTitanium();
    CO.world.restore(Array.isArray(pk.buildings) ? pk.buildings : []);
    if (CO.planet(k).grid === 'crew') {            // Sylve: its colony (first landing: two huts, six residents)
      if (pk.colony) CO.colony.unpack(pk.colony); else { CO.state.colony = null; CO.colony.landing(); }
    }
    const port = CO.world.port, cam = pk.cam;
    if (cam && isFinite(cam.x) && isFinite(cam.y)) { CO.cam.x = cam.x; CO.cam.y = cam.y; CO.cam.zoom = CO.clamp(cam.zoom || 32, 4, 72); }
    else { CO.cam.x = port.x + port.w / 2; CO.cam.y = port.y + port.h / 2; CO.cam.zoom = 32; }
    CO.sanitizeQueue();
    if (pk.research && CO.TECHS[pk.research] && !st.tech[pk.research] && CO.onPlanet(CO.TECHS[pk.research], k)) CO.setResearch(pk.research);
  }
  /**
   * Travel to planet `k`. The planet being left is frozen as it is (machines, belts, stocks, sites); the
   * research under way goes back to the lab reserve and starts again on return. Returns true on success.
   */
  CO.travel = function (k) {
    const st = CO.state;
    if (k === st.planet || !CO.planetOpen(k)) return false;
    const paused = st.research;
    CO.setResearch(null);
    const pk = packPlanet();
    pk.research = paused;
    st.planets[st.planet] = pk;
    const arriving = st.planets[k] || null, first = !arriving;
    st.planets[k] = null;
    unpackPlanet(k, arriving);
    CO.history.clear();
    CO.emit('loaded');
    CO.emit('travel', k, first);
    return true;
  };

  // --------------------------------------------------------- persistence
  const SAVE_REV = 9;          // 6: 480×320 map (older saves are moved to its centre); 7: electricity; 8: planets; 9: Sylve
  let warned = false, oldTabWarned = false;
  // Two tabs of the game each kept their own game and saved it in turn: a tab left in the background, its game
  // frozen, wrote an old game over the one being played. Only one tab writes now: the last one opened (key
  // OWNER_KEY: "<tab id>|<time of this claim>|<time this tab first took the game>"). Any other tab stops and
  // offers to reload.
  const OWNER_KEY = 'chantier-orbital-owner';
  const TAB = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const COPY = CO.SAVE_KEY + '-copy-';
  let since = 0;
  function ownerNow() { try { return String(localStorage.getItem(OWNER_KEY) || '').split('|')[0]; } catch (e) { return ''; } }
  function claim() { if (!since) since = Date.now(); put(OWNER_KEY, TAB + '|' + Date.now() + '|' + since, spareAny); }
  function lose() { if (CO.save.stale) return; CO.save.stale = true; CO.emit('stale'); }
  window.addEventListener('storage', function (e) {
    if (CO.save.stale) return;
    if (e.key === OWNER_KEY) {
      const v = String(e.newValue || '').split('|');
      if (!v[0] || v[0] === TAB) return;
      // a tab that opened by itself in the background (the browser restoring its tabs) while this one is played:
      // this one keeps the game. Only a fresh claim from a tab opened after this one counts: a tab frozen for a
      // while must not take the game back, and two tabs never take it from each other in turn.
      const fresh = Date.now() - (Number(v[1]) || 0) < 5000, later = (Number(v[2]) || 0) > since;
      if (!document.hidden && document.hasFocus() && fresh && later) {
        try { claim(); } catch (x) { /* ignore */ }
        CO.save.save();
        CO.emit('toast', 'Le jeu s’est aussi ouvert dans un autre onglet, en arrière-plan : cet onglet-ci garde la partie, l’autre s’arrête.', 'warn');
      } else lose();
    } else if (e.key === CO.SAVE_KEY && e.newValue && ownerNow() === TAB) {
      // a page of the game from before this protection, open somewhere else, writes its own game over this one
      if (!document.hidden) CO.save.save();
      if (!oldTabWarned) { oldTabWarned = true; CO.emit('toast', 'Une ancienne page du jeu, ouverte dans un autre onglet, enregistre par-dessus ta partie : ferme-la pour ne rien perdre.', 'warn'); }
    }
  });
  function copyTime(k) { const m = /-copy-(\d+)-/.exec(k); return m ? Number(m[1]) : 0; }
  function isAuto(k) { return /-copy-\d+-auto$/.test(k); }
  function saveKeys() { return Object.keys(localStorage).filter(function (k) { return k.indexOf(CO.SAVE_KEY + '-') === 0; }); }
  function oldest(keys, test) { return keys.filter(test).sort(function (a, b) { return copyTime(a) - copyTime(b); })[0]; }
  /** Write `value` under `key`. When the browser storage is full, remove the copy that `spare` picks and try again. */
  function put(key, value, spare) {
    for (;;) {
      try { localStorage.setItem(key, value); return; }
      catch (e) {
        const victim = spare(saveKeys().filter(function (k) { return k !== key; }));
        if (!victim) throw e;
        localStorage.removeItem(victim);
      }
    }
  }
  // the game itself comes first: the oldest automatic copies go, then the other copies, then those kept before a format update
  function spareAny(keys) {
    return oldest(keys, isAuto) || oldest(keys, function (k) { return k.indexOf(COPY) === 0; }) || keys.filter(function (k) { return /-backup-rev\d+$/.test(k); }).sort()[0];
  }
  function spareAuto(keys) { return oldest(keys, isAuto); }
  function spareCopy(keys) { return oldest(keys, isAuto) || oldest(keys, function (k) { return k.indexOf(COPY) === 0; }); }
  /** Automatic copies kept: the AUTO_KEEP newest, then the newest of each earlier day not kept yet (AUTO_DAYS days). */
  function pruneAuto() {
    const list = saveKeys().filter(isAuto).sort(function (a, b) { return copyTime(b) - copyTime(a); });
    const keep = {}, days = {};
    let extra = 0;
    list.forEach(function (k, i) {
      const day = new Date(copyTime(k)).toDateString();
      if (i < CO.save.AUTO_KEEP) { keep[k] = true; days[day] = true; }
      else if (!days[day] && extra < CO.save.AUTO_DAYS) { keep[k] = true; days[day] = true; extra++; }
    });
    list.forEach(function (k) { if (!keep[k]) localStorage.removeItem(k); });
  }
  function snapshot() {
    const st = CO.state;
    return {
      v: 1, savedAt: Date.now(),
      state: {
        seed: st.seed, money: st.money, tech: st.tech, research: st.research, researchProg: st.researchProg,
        researchBank: st.researchBank, researchQueue: st.researchQueue,
        phase: st.phase, phaseHave: st.phaseHave, stats: st.stats, time: st.time, lastRecipe: st.lastRecipe,
        land: st.land.reduce(function (a, v, i) { if (v) a.push(i); return a; }, []), landBought: st.landBought,
        startTitanium: st.startTitanium || undefined, workers: st.workers, contracts: st.contracts || undefined, orbit: st.orbit,
        planet: st.planet, planets: st.planets, reached: st.reached, colony: st.planet === 2 ? CO.colony.pack() : undefined, rev: SAVE_REV
      },
      cam: { x: CO.cam.x, y: CO.cam.y, zoom: CO.cam.zoom },
      buildings: CO.world.serialize()
    };
  }
  /** {item: count} read from a save: unknown items and non-positive counts are dropped. */
  function counts(o) {
    const out = {};
    if (o && typeof o === 'object') for (const k in o) if (CO.ITEMS[k] && o[k] > 0) out[k] = Math.floor(o[k]);
    return out;
  }
  /** Apply a snapshot to the live game. Throws on invalid data. */
  function applySnapshot(data) {
    if (!data || data.v !== 1 || !data.state || !Array.isArray(data.buildings)) throw new Error('format');
    const s = data.state, st = freshState(Number(s.seed) || 1);
    st.money = isFinite(s.money) ? Math.max(0, s.money) : CO.START_MONEY;
    st.tech = {}; for (const k in (s.tech || {})) if (CO.TECHS[k]) st.tech[k] = true;
    st.research = (s.research && CO.TECHS[s.research] && !st.tech[s.research]) ? s.research : null;
    st.researchProg = st.research ? counts(s.researchProg) : {};
    // rev 4: lab reserve and research queue (older saves simply start with both empty).
    st.researchBank = counts(s.researchBank);
    st.researchQueue = Array.isArray(s.researchQueue) ? s.researchQueue.filter(function (id) { return CO.TECHS[id]; }) : [];
    st.phase = Math.max(0, Math.floor(s.phase) || 0);
    st.phaseHave = s.phaseHave || {};
    if (!s.rev) {                            // saves made before the 16-step station had 8 steps: map them across
      st.phase = st.phase < 8 ? st.phase * 2 : st.phase + 8; st.phaseHave = {};
    }
    const legacyMap = !(s.rev >= 3);         // before the big map: the old 96×64 world is now centred in the new one
    st.stats = { produced: (s.stats && s.stats.produced) || {}, sold: (s.stats && s.stats.sold) || 0, delivered: (s.stats && s.stats.delivered) || 0 };
    st.time = Number(s.time) || 0;
    st.lastRecipe = s.lastRecipe || {};
    // rev 8: planets. The top-level land, phase, research, contracts, camera and buildings are those of the
    // planet being played; the other planets are kept packed as they were saved.
    const pl = Math.floor(s.planet) || 0;
    st.planet = pl > 0 && pl < CO.PLANETS.length ? pl : 0;
    st.planets = [];
    for (let k = 0; k < CO.PLANETS.length; k++) {
      const pk = Array.isArray(s.planets) ? s.planets[k] : null;
      st.planets[k] = k !== st.planet && pk && typeof pk === 'object' ? pk : null;
    }
    st.reached = CO.clamp(Math.floor(s.reached) || 0, st.planet, CO.PLANETS.length - 1);
    if (st.research && !CO.onPlanet(CO.TECHS[st.research], st.planet)) {
      for (const k in st.researchProg) st.researchBank[k] = (st.researchBank[k] || 0) + st.researchProg[k];
      st.research = null; st.researchProg = {};
    }
    st.researchQueue = st.researchQueue.filter(function (id) { return CO.onPlanet(CO.TECHS[id], st.planet); });
    CO.state = st;
    // A goal complete from before the planets (endless extensions) opens the next planet.
    for (let k = 0; k + 1 < CO.PLANETS.length; k++) if (CO.planetPhase(k) >= CO.goalEnd(k)) st.reached = Math.max(st.reached, k + 1);
    CO.recalcMods();
    CO.sanitizeQueue();
    CO.world.reset(st.seed, st.planet);
    // Older maps are centred in this one: the 96×64 map (rev < 3), then the 240×160 map (rev 3 to 5).
    const prevMap = !legacyMap && !(s.rev >= 6);
    const ox = legacyMap ? CO.LEGACY_OX : prevMap ? CO.PREV_OX : 0, oy = legacyMap ? CO.LEGACY_OY : prevMap ? CO.PREV_OY : 0;
    if (ox || oy) data.buildings.forEach(function (o) { o.x += ox; o.y += oy; });
    // rev 5: land plots (set before the buildings come back: placement checks ownership). Older saves keep
    // the start plots plus, for free, every plot that already holds a building, and the titanium that the
    // start area used to have (new games have none there: titanium is a reason to buy land).
    if (Array.isArray(s.land)) {
      // a rev 5 save numbered its plots on the 240×160 map (15 columns, grid shifted 8 rows): same plots,
      // moved with the map
      const PW = prevMap ? 15 : CO.PLOTS_W, n = prevMap ? 15 * 11 : st.land.length;
      s.land.forEach(function (p) {
        p = p | 0;
        if (p < 0 || p >= n) return;
        if (prevMap) p = CO.plotOf((p % PW) * 16 + 8 + ox, Math.floor(p / PW) * 16 - 8 + 8 + oy);
        if (p >= 0 && p < st.land.length) st.land[p] = 1;
      });
      st.landBought = Math.max(0, Math.floor(s.landBought) || 0);
      st.startTitanium = !!s.startTitanium;
    } else {
      st.startTitanium = true;
      data.buildings.forEach(function (o) {
        const def = CO.BUILDINGS[o.t];
        if (!def) return;
        for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) {
          const x = o.x + i, y = o.y + j;
          if (x >= 0 && y >= 0 && x < CO.MAP_W && y < CO.MAP_H) st.land[CO.plotOf(x, y)] = 1;
        }
      });
    }
    if (!st.startTitanium && st.planet === 0) CO.world.clearStartTitanium();
    st.workers = CO.clamp(Math.floor(s.workers) || CO.WORKERS.start, CO.WORKERS.start, CO.WORKERS.max);
    st.contracts = CO.contracts ? CO.contracts.restore(s.contracts) : null;
    const ob = s.orbit || {};
    st.orbit = { mission: Math.max(0, ob.mission | 0), have: counts(ob.have), launches: Math.max(0, ob.launches | 0) };
    CO.recalcMods();                         // mission bonuses
    CO.world.restore(data.buildings);
    if (CO.planet(st.planet).grid === 'crew') {
      if (s.colony) CO.colony.unpack(s.colony); else { st.colony = null; CO.colony.landing(); }
    }
    // Saves from before electricity: their machines now need power, tell the player once.
    CO.save.powerNotice = !(s.rev >= 7) && CO.world.list.some(function (b) { return !!b.def.power; });
    if (data.cam) { CO.cam.x = data.cam.x + ox; CO.cam.y = data.cam.y + oy; CO.cam.zoom = CO.clamp(data.cam.zoom, 4, 72); }
    CO.history.clear();
    CO.emit('loaded');
  }

  CO.save = {
    /** True once another tab has the game: this one no longer plays nor saves. */
    stale: false,
    save: function () {
      if (CO.save.stale) return false;
      try {
        const who = ownerNow();
        if (who && who !== TAB) { lose(); return false; }
        if (!who) claim();
        put(CO.SAVE_KEY, JSON.stringify(snapshot()), spareAny);
        warned = false;
        return true;
      } catch (e) {
        if (!warned) { warned = true; CO.emit('toast', 'Sauvegarde automatique impossible (stockage du navigateur indisponible ou plein). Pense à exporter ta partie.', 'warn'); }
        return false;
      }
    },
    /** This tab takes the game (at start-up, after loading it): any other tab of the game stops. */
    claim: function () { try { claim(); return true; } catch (e) { return false; } },
    /** Try to load the autosave. Returns true when a game was restored. */
    load: function () {
      try {
        const raw = localStorage.getItem(CO.SAVE_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        // before migrating an older save, keep an untouched copy of it (one per format revision)
        const rev = data && data.state && data.state.rev || 0;
        if (rev < SAVE_REV) { try { localStorage.setItem(CO.SAVE_KEY + '-backup-rev' + rev, raw); } catch (e) { /* storage full: go on */ } }
        applySnapshot(data);
        return true;
      } catch (e) { console.warn('Autosave unreadable', e); return false; }
    },
    newGame: function (seed) {
      CO.state = freshState(seed || (1 + Math.floor(Math.random() * 99999)));
      CO.recalcMods();
      CO.world.reset(CO.state.seed, 0);
      CO.world.clearStartTitanium();
      CO.cam.x = CO.MAP_CX; CO.cam.y = CO.MAP_CY; CO.cam.zoom = 32;
      CO.history.clear();
      CO.emit('loaded');
    },
    exportFile: function () {
      const blob = new Blob([JSON.stringify(snapshot())], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'chantier-orbital-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    },
    importText: function (text) {
      try { const data = JSON.parse(text); CO.save.save(); CO.save.keepCopy('import'); applySnapshot(data); CO.save.save(); return true; }
      catch (e) { return false; }
    },
    /**
     * Keep a copy of the saved game before it is replaced (new game, import, restore): key
     * SAVE_KEY-copy-<time>-<why>. Only the COPIES most recent copies are kept (browser storage is small).
     */
    COPIES: 4,
    keepCopy: function (why) {
      try {
        const raw = localStorage.getItem(CO.SAVE_KEY);
        if (!raw) return false;
        why = why || 'copy';
        put(COPY + Date.now() + '-' + why, raw, why === 'auto' ? spareAuto : spareCopy);
        if (why === 'auto') { pruneAuto(); return true; }
        const copies = saveKeys().filter(function (k) { return k.indexOf(COPY) === 0 && !isAuto(k); }).sort(function (a, b) { return copyTime(a) - copyTime(b); });
        while (copies.length > CO.save.COPIES) localStorage.removeItem(copies.shift());
        return true;
      } catch (e) { return false; }
    },
    /**
     * Automatic copy of the saved game, at most every AUTO_EVERY ms (at start-up, it keeps the game as the last
     * session left it). Kept: the AUTO_KEEP newest, and the newest of each of the AUTO_DAYS days before.
     */
    AUTO_EVERY: 30 * 60 * 1000, AUTO_KEEP: 3, AUTO_DAYS: 2,
    autoCopy: function () {
      if (CO.save.stale) return false;
      try {
        const now = Date.now(), last = saveKeys().filter(isAuto).reduce(function (m, k) { return Math.max(m, copyTime(k)); }, 0);
        if (last <= now && now - last < CO.save.AUTO_EVERY) return false;
        return CO.save.keepCopy('auto');
      } catch (e) { return false; }
    },
    /** Every backup in the browser: copies kept before a replacement, and the untouched saves kept before a format update. */
    backups: function () {
      const out = [];
      try {
        Object.keys(localStorage).forEach(function (k) {
          if (k.indexOf(CO.SAVE_KEY + '-') !== 0) return;
          try {
            const d = JSON.parse(localStorage.getItem(k)), s = d && d.state;
            if (!s) return;
            const m = /-copy-\d+-(\w+)$/.exec(k);
            out.push({ key: k, savedAt: d.savedAt || 0, why: m ? m[1] : 'update', planet: s.planet || 0, reached: s.reached || s.planet || 0,
              phase: s.phase || 0, money: s.money || 0, buildings: (d.buildings || []).length });
          } catch (e) { /* unreadable: skipped */ }
        });
      } catch (e) { /* no storage */ }
      return out.sort(function (a, b) { return b.savedAt - a.savedAt; });
    },
    /** Put a backup back as the current game (the current one is kept as a copy first). */
    restore: function (key) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return false;
        const data = JSON.parse(raw);
        CO.save.save(); CO.save.keepCopy('restore');
        applySnapshot(data); CO.save.save();
        return true;
      } catch (e) { console.warn('Backup unreadable', e); return false; }
    }
  };
})(window.CO = window.CO || {});
