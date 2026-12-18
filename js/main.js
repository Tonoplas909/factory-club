/*
 * main.js — boot sequence and the main loop.
 * The simulation runs on a fixed 60 Hz step (independent of the screen refresh rate);
 * rendering happens once per animation frame. There is no catch-up after the tab was
 * hidden: the game simply pauses (no time pressure).
 */
(function (CO) {
  'use strict';
  const STEP = 1 / 60;
  const canvas = document.getElementById('game');

  CO.render.init(canvas);
  CO.input.init(canvas);
  CO.ui.init();
  CO.minimap.init();

  const restored = CO.save.load();
  CO.save.claim();                          // the last tab opened has the game: any other tab of it stops
  if (restored) CO.save.autoCopy();         // the game as the last session left it, before anything saves over it
  if (!restored) {
    CO.save.newGame(1 + Math.floor(Math.random() * 99999));
    CO.ui.showHelp();                       // first launch: show the controls once
    CO.markVersionSeen();                   // a new player does not need the update history
  } else {
    // First reload after an update: show what changed since the version the player last saw (only the
    // latest update for players who had the game before the changelog existed).
    const seen = CO.seenVersion();
    if (seen == null || seen < CO.GAME_VERSION) {
      CO.ui.showChangelog(seen == null ? CO.GAME_VERSION - 1 : seen);
      CO.markVersionSeen();
    }
  }

  // An error in one part of a frame must never stop the game (before, the picture froze for good): it is
  // written to the console, kept in the browser for the player to send (key ERR_KEY, last 12) and shown once.
  const ERR_KEY = 'chantier-orbital-errors', shown = {};
  function report(part, e) {
    const msg = (e && e.message) || String(e), key = part + ':' + msg;
    try { console.error('[' + part + ']', e); } catch (x) { /* no console */ }
    if (shown[key]) return;
    shown[key] = true;
    try {
      const list = JSON.parse(localStorage.getItem(ERR_KEY) || '[]');
      list.push({ at: new Date().toISOString(), part: part, planet: CO.state && CO.state.planet, msg: msg, stack: String(e && e.stack || '').split(String.fromCharCode(10)).slice(0, 6).join(' | ') });
      while (list.length > 12) list.shift();
      localStorage.setItem(ERR_KEY, JSON.stringify(list));
    } catch (x) { /* storage unavailable */ }
    try { CO.emit('toast', 'Un problème est survenu (' + part + ' : ' + msg + '). Le jeu continue ; si ça revient, envoie ce message.', 'warn'); } catch (x) { /* ignore */ }
  }
  CO.reportError = report;
  window.addEventListener('error', function (ev) { report('page', ev.error || ev.message); });
  const g2d = canvas.getContext('2d');

  let last = performance.now(), acc = 0, time = 0;
  function frame(now) {
    requestAnimationFrame(frame);           // scheduled first: nothing below can stop the loop
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now; acc += dt;
    let n = 0;
    if (CO.save.stale) acc = 0;             // another tab has the game: this one stands still
    try {
      while (acc >= STEP && n < 8) { CO.sim.step(STEP); acc -= STEP; n++; }
      if (n === 8) acc = 0;                 // too slow: drop the backlog instead of spiralling
    } catch (e) { acc = 0; report('simulation', e); }
    time += dt;
    try { CO.input.update(dt); } catch (e) { report('commandes', e); }
    try { CO.render.draw(time, dt); } catch (e) {
      report('affichage', e);
      try { for (let k = 0; k < 16; k++) g2d.restore(); g2d.setTransform(1, 0, 0, 1, 0, 0); g2d.globalAlpha = 1; g2d.setLineDash([]); } catch (x) { /* ignore */ }
    }
    try { CO.minimap.draw(dt); } catch (e) { report('minicarte', e); }
    try { CO.ui.update(dt); } catch (e) { report('panneaux', e); }
  }
  requestAnimationFrame(frame);

  // Autosave: periodically, when the tab is hidden and when it closes.
  function autosave() { try { if (CO.save.save()) CO.save.autoCopy(); } catch (e) { report('sauvegarde', e); } }
  setInterval(autosave, 15000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) autosave(); });
  window.addEventListener('beforeunload', autosave);
})(window.CO = window.CO || {});
