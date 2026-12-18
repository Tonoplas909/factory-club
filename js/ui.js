/*
 * ui.js — all the HTML interface around the canvas: palette, toolbar, side panel
 * (station / research / production / inspector), hints, toasts, menu and dialogs.
 * Player-facing text is French.
 */
(function (CO) {
  'use strict';
  const h = CO.h, ITEMS = CO.ITEMS, BUILDINGS = CO.BUILDINGS, TECHS = CO.TECHS, RECIPES = CO.RECIPES;
  const UI = CO.ui = {};
  const $ = function (id) { return document.getElementById(id); };

  let tab = 'station', pressing = false, lastSig = '', modalEl, stationCv = null, simTime = 0;
  let palButtons = {};

  // ------------------------------------------------------------ small widgets
  function itemIcon(id, scale) {
    const c = h('canvas', { width: 8, height: 8, class: 'icon' });
    c.getContext('2d').drawImage(CO.sprites.item(id), 0, 0);
    c.style.width = c.style.height = (8 * (scale || 2)) + 'px';
    c.setAttribute('data-item', id);          // hover tooltip (see initItemTip)
    return c;
  }
  function thumb(type, size) {
    size = size || 36;
    const spr = CO.sprites.building(type, 0, 0), s = size / Math.max(spr.width, spr.height);
    const c = h('canvas', { width: size, height: size, class: 'thumb' });
    c.style.width = c.style.height = size + 'px';
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(spr, 0, 0, spr.width, spr.height, Math.round((size - spr.width * s) / 2), Math.round((size - spr.height * s) / 2), Math.round(spr.width * s), Math.round(spr.height * s));
    return c;
  }
  function costRow(cost, prog) {
    const row = h('div', { class: 'costs' });
    for (const id in cost) {
      const have = prog ? Math.min(prog[id] || 0, cost[id]) : null;
      row.appendChild(h('span', { class: 'cost' + (have !== null && have >= cost[id] ? ' ok' : '') }, itemIcon(id, 2),
        h('span', { text: have === null ? String(cost[id]) : have + '/' + cost[id] })));
    }
    return row;
  }
  function itemName(id) { return ITEMS[id].name; }

  // ------------------------------------------------------------------ toasts
  CO.on('toast', function (msg, kind) {
    const t = h('div', { class: 'toast ' + (kind || 'info'), text: msg });
    $('toasts').appendChild(t);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 400); }, 3800);
  });

  // ------------------------------------------------------------------- modal
  UI.modalOpen = function () { return !modalEl.hidden; };
  // Dialogs that must not hide one another (changelog, then a notice...) wait their turn.
  const modalQueue = [];
  UI.closeModal = function () {
    modalEl.hidden = true; modalEl.innerHTML = '';
    if (modalQueue.length) setTimeout(function () { if (modalQueue.length) UI.whenFree(modalQueue.shift()); }, 0);
  };
  /** Run `fn` (which opens a dialog) now, or once the dialog on screen is closed. */
  UI.whenFree = function (fn) { if (UI.modalOpen()) modalQueue.push(fn); else fn(); };

  /** Update history: only the entries newer than `since`, or all of them when `since` is null. */
  UI.showChangelog = function (since) {
    const list = CO.CHANGELOG.filter(function (e) { return since == null || e.v > since; });
    const body = h('div', { class: 'changelog' }, list.map(function (e) {
      return h('div', { class: 'cl-entry' },
        h('div', { class: 'cl-head' }, h('b', { text: e.title }), h('span', { class: 'small', text: 'v' + e.v + ' · ' + e.date })),
        h('ul', null, e.items.map(function (t) { return h('li', { text: t }); })));
    }));
    const buttons = [{ label: 'Compris', primary: true }];
    if (since != null && list.length < CO.CHANGELOG.length) buttons.unshift({ label: 'Tout l’historique', run: function () { UI.showChangelog(null); } });
    UI.whenFree(function () { openModal(since == null ? 'Historique des mises à jour' : 'Nouveautés de la mise à jour', body, buttons, 'wide'); });
  };
  function openModal(title, body, buttons, cls) {
    modalEl.innerHTML = '';
    const box = h('div', { class: 'dialog' + (cls ? ' ' + cls : '') }, h('h2', { text: title }), body);
    const row = h('div', { class: 'dialog-buttons' });
    (buttons || [{ label: 'Fermer' }]).forEach(function (b) {
      row.appendChild(h('button', { class: 'btn' + (b.primary ? ' primary' : ''), text: b.label, onclick: function () { UI.closeModal(); if (b.run) b.run(); } }));
    });
    box.appendChild(row); modalEl.appendChild(box); modalEl.hidden = false;
  }
  UI.closeMenus = function () { $('menu').hidden = true; };

  // -------------------------------------------------------------------- menu
  function buildMenu() {
    const m = $('menu');
    const item = function (label, fn) { return h('button', { class: 'menu-item', text: label, onclick: function () { m.hidden = true; fn(); } }); };
    m.appendChild(item('Ressources et recettes', function () { showGuide(); }));
    m.appendChild(item('Aide et commandes', showHelp));
    m.appendChild(item('Nouveautés et historique', function () { UI.showChangelog(null); }));
    m.appendChild(item('Exporter la partie (fichier)', function () { CO.save.save(); CO.save.exportFile(); CO.emit('toast', 'Partie exportée.', 'good'); }));
    m.appendChild(item('Importer une partie…', function () { $('file-import').click(); }));
    m.appendChild(item('Sauvegardes de secours…', showBackups));
    m.appendChild(item('Nouvelle partie', function () {
      openModal('Nouvelle partie ?', h('div', null,
        h('p', { text: 'Toute ta partie sera remplacée : toutes les planètes, l’argent, les recherches. On repart de zéro sur la Terre.' }),
        h('p', { class: 'small', text: 'Une copie de la partie actuelle est gardée : menu ☰ → Sauvegardes de secours pour la récupérer. Pour plus de sûreté, exporte-la dans un fichier.' })),
        [{ label: 'Annuler' }, { label: 'Recommencer de zéro', primary: true, run: function () { CO.save.save(); CO.save.keepCopy('new'); CO.save.newGame(); CO.save.save(); CO.emit('toast', 'Nouvelle partie : bonne construction ! (l’ancienne est dans Sauvegardes de secours)', 'good'); } }]);
    }));
    $('btn-menu').addEventListener('click', function (e) { e.stopPropagation(); m.hidden = !m.hidden; });
    document.addEventListener('click', function (e) { if (!m.contains(e.target)) m.hidden = true; });
    $('file-import').addEventListener('change', function (e) {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      const rd = new FileReader();
      rd.onload = function () {
        if (CO.save.importText(String(rd.result))) CO.emit('toast', 'Partie importée.', 'good');
        else CO.emit('toast', 'Fichier de sauvegarde invalide.', 'warn');
      };
      rd.readAsText(f);
    });
  }

  // The game was opened in another tab: this one stops (see CO.save.stale) and can only be reloaded.
  CO.on('stale', function () {
    if ($('stale')) return;
    UI.closeMenus();
    document.body.appendChild(h('div', { id: 'stale' }, h('div', { class: 'dialog' },
      h('h2', { text: 'Partie ouverte dans un autre onglet' }),
      h('p', { text: 'Ta partie vient d’être ouverte dans un autre onglet ou une autre fenêtre. Pour ne jamais enregistrer une partie plus ancienne par-dessus, cet onglet s’est arrêté : il ne joue plus et n’enregistre plus rien.' }),
      h('p', { class: 'small', text: 'Pour jouer ici, recharge cet onglet : il reprend la partie telle que l’autre l’a enregistrée, et c’est l’autre qui s’arrête. Le mieux est de fermer les autres onglets du jeu.' }),
      h('div', { class: 'dialog-buttons' }, h('button', { class: 'btn primary', text: 'Jouer dans cet onglet', onclick: function () { location.reload(); } })))));
  });

  /** Backups kept in the browser, each with a button to put it back. */
  function showBackups() {
    const list = CO.save.backups(), WHY = { new: 'avant une nouvelle partie', import: 'avant un import', restore: 'avant une restauration', update: 'avant une mise à jour du jeu', copy: 'copie', auto: 'copie automatique' };
    const box = h('div', null, h('p', { class: 'small', text: 'Le jeu garde une copie automatique de ta partie au plus toutes les 30 minutes, et à l’ouverture du jeu : les 3 dernières, et la dernière de chacun des 2 jours précédents. Il en garde aussi une avant une nouvelle partie, un import, une restauration (les 4 dernières), et avant chaque mise à jour qui change le format des sauvegardes. Restaurer remplace la partie actuelle (elle est gardée en copie à son tour).' }));
    if (!list.length) box.appendChild(h('p', { text: 'Aucune sauvegarde de secours dans ce navigateur.' }));
    list.forEach(function (bk) {
      const P = CO.PLANETS[bk.planet] || CO.PLANETS[0], R = CO.PLANETS[bk.reached] || P;
      const date = bk.savedAt ? new Date(bk.savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'date inconnue';
      box.appendChild(h('div', { class: 'icard flat' },
        h('div', { class: 'need-top' }, h('b', { text: date }), h('span', { class: 'small', text: WHY[bk.why] || bk.why })),
        h('div', { class: 'small', text: 'Monde : ' + P.name + ' (étape ' + (bk.phase + 1) + ')' + (bk.reached > bk.planet ? ' · atteint : ' + R.name : '') + ' · ' + CO.fmt(bk.money) + ' ¢ · ' + bk.buildings + ' bâtiments' }),
        h('div', { class: 'actions' }, h('button', { class: 'btn small primary', text: 'Restaurer cette partie', onclick: function () {
          if (!window.confirm('Remplacer la partie actuelle par celle du ' + date + ' ? (la partie actuelle sera gardée en copie)')) return;
          if (CO.save.restore(bk.key)) { UI.closeModal(); CO.emit('toast', 'Partie du ' + date + ' restaurée.', 'good'); }
          else CO.emit('toast', 'Cette sauvegarde est illisible.', 'warn');
        } }))));
    });
    openModal('Sauvegardes de secours', box, [{ label: 'Fermer' }]);
  }

  function showHelp() {
    const row = function (k, t) { return h('tr', null, h('td', null, h('kbd', { text: k })), h('td', { text: t })); };
    const tbl = h('table', { class: 'keys' },
      row('Clic gauche', 'Utiliser l’outil actif (poser, inspecter…)'),
      row('Glisser', 'Poser plusieurs éléments d’un coup, en ligne droite (convoyeurs : sur un seul axe)'),
      row('Logistique', 'Porte de débordement (devant d’abord), de sous-débit (côtés d’abord), croisement, trieur inversé et extracteur : Infos pour leur filtre'),
      row('Ctrl + glisser', 'Convoyeurs en L jusqu’au curseur, sans toucher aux bâtiments sur le chemin'),
      row('Alt + glisser', 'Convoyeurs à main levée : ils suivent ton tracé'),
      row('Poser sur des convoyeurs', 'Un bâtiment posé sur des convoyeurs, séparateurs ou souterrains les remplace (remboursés)'),
      row('Clic droit', 'Désélectionner le bâtiment en cours de pose'),
      row('Clic droit (glisser)', 'Rectangle rouge : supprime tout ce qu’il touche — remboursement intégral'),
      row('R / Maj+R', 'Tourner / tourner à l’envers (la pièce à poser, le collage ou le bâtiment inspecté)'),
      row('Suppr', 'Supprimer la sélection ou le bâtiment sous le curseur'),
      row('V · E · X', 'Outils : Inspecter, Sélection (rectangle), Supprimer'),
      row('I', 'Ressources et recettes (cycles de transformation)'),
      row('1 … 9, 0', 'Choisir un bâtiment de la palette'),
      row('Ctrl+C / X / V', 'Copier, couper, coller une disposition (R tourne le collage)'),
      row('Ctrl+Z / Ctrl+Y', 'Annuler / rétablir'),
      row('Molette', 'Zoom'),
      row('Flèches, WASD, ZQSD', 'Déplacer la caméra (ou Espace + glisser)'),
      row('Clic molette + glisser', 'Déplacer la caméra (avec n’importe quel outil)'),
      row('Ctrl + clic gauche', 'Sélectionner : glisser = rectangle, clic = ajouter / retirer un bâtiment. Un clic simple ailleurs désélectionne tout'),
      row('Sélection → Infos', 'Une recette (ou un filtre) par type de bâtiment sélectionné, appliquée à tous d’un coup (une seule annulation)'),
      row('Catapulte magnétique', 'Inspecte la catapulte de départ, « Choisir la cible », puis clique sur celle d’arrivée (48 cases max)'),
      row('Recherche', '« + File d’attente » enchaîne les recherches ; les laboratoires mettent en réserve ce qui servira plus tard'),
      row('Sylve', 'Le 3e monde : pas d’électricité ni de convoyeurs. Les habitants construisent, produisent et portent tout ; nourris-les (eau et nourriture dans leurs maisons). 4 dockers du Port, hommes à tout faire, construisent et portent. Ordres : ⚑ Prioritaire (P) et habitants attitrés, dans Infos. Onglet Colonie pour les métiers, Chemins pour marcher plus vite, Entrepôts pour les surplus'),
      row('Programme orbital', 'Recherche Astronautique : le Pas de tir reçoit 10 Modules de fusée et un Satellite ou une Sonde profonde, assemble la fusée et la lance. Les missions (onglet Station) donnent des bonus permanents : machines, foreuses, terrains moins chers, générateurs'),
      row('Drones', 'Recherche Drones logistiques : un Port de drones (portée 24 cases) envoie ses 4 drones chercher les objets des Coffres d’envoi (remplis par convoyeur) pour les porter aux Coffres de demande (objet choisi dans Infos, jusqu’à 40), qui les sortent par leur flèche'),
      row('Planètes', 'Les 8 extensions de la station terminées, la flèche ▶ au-dessus de l’image (onglet Station) emmène sur Kéora, où rien de la Terre n’existe : autre carte, autres minerais, liquides en cartouches, autres machines et recherches, et un portail stellaire à construire. La flèche ◀ ramène sur la Terre ; la planète quittée est en pause. Argent et ouvriers suivent'),
      row('Réseau quantique (Kéora)', 'Les tubes qui se touchent forment un réseau ; tout bâtiment qui touche un tube y est relié et reçoit ce dont il a besoin. Une flèche de sortie pointée sur un tube dépose la production dans le réseau. 6 transferts/s, plus avec les accélérateurs ; silos pour le surplus, relais pour relier deux réseaux au loin'),
      row('Faisceaux d’énergie (Kéora)', 'Pas de poteaux : générateurs, accumulateurs et Spatioport (4 côtés) envoient un faisceau en ligne droite, dans le sens de leur flèche (R pour tourner), sur 24 cases. Tout bâtiment traversé est alimenté, et il alimente à son tour les bâtiments collés à lui. Un Prisme renvoie le faisceau dans le sens de sa flèche, un Diffracteur le divise en trois. Faisceau cyan : assez d’énergie ; orange : pas assez ; rouge : aucune'),
      row('Contrats', 'Après ta première livraison, le Port propose des contrats (onglet Station) : livre une quantité d’un objet avant la fin du temps pour une grosse récompense. Deux à la fois ; les livraisons au Port les remplissent avant la station'),
      row('Améliorations', 'Recherches Améliorations I et II : dans Infos, un bouton fait passer foreuses, machines, pompes et générateurs au niveau II (×1,5, coûte 2× le bâtiment) puis III (×2, 4× le bâtiment). Ils consomment plus de courant. Marche aussi sur toute une sélection'),
      row('Fluides', 'Recherche Hydraulique : une Pompe à eau posée sur un lac remplit les tuyaux qui partent d’elle. Les tuyaux se tracent en glissant et ne se branchent que par leurs bouts ; les tuyaux reliés partagent leur contenu, plusieurs fluides à la fois sans se gêner. La Centrale à vapeur (eau + charbon) donne 400 kW ; la Raffinerie transforme le pétrole en plastique et carburant'),
      row('Énergie', 'Foreuses, machines et laboratoires ont besoin de courant. Le Port fournit 150 kW autour de lui ; les Poteaux électriques alimentent ce qui touche leur zone et se relient tout seuls ; un bâtiment alimenté passe le courant aux bâtiments collés à lui (une rangée de machines n’a besoin que d’un branchement) ; les Générateurs thermiques brûlent du charbon. Un réseau trop chargé ralentit toutes ses machines'),
      row('F', 'Pendant un collage ou la pose d’un plan : retourner la disposition (miroir gauche ↔ droite)'),
      row('Plans', 'Onglet Plans : garde une sélection comme plan nommé (commun à toutes tes parties) et repose-la quand tu veux'),
      row('Fantômes', 'Sans assez de crédits, ce que tu poses devient un fantôme bleu : un ouvrier le paie et le construit dès que les crédits arrivent. Le supprimer ne rembourse rien (il n’a rien coûté)'),
      row('M', 'Afficher / masquer la minicarte (en haut à droite) : un clic ou un glissé dessus déplace la caméra'),
      row('P (Sylve)', 'Rendre prioritaire le bâtiment inspecté ou la sélection (ou retirer la priorité) : ses matériaux, ses matières et son équipe passent avant le reste'),
      row('Maisons à métier (Sylve)', 'Inspecte une maison (ou sélectionne-en plusieurs) : ses habitants peuvent tous être constructeurs, transporteurs ou producteurs, ou rester en « Automatique »'),
      row('Ordres (Sylve)', 'Dans Infos : ⚑ Prioritaire, et des habitants attitrés : constructeurs sur un chantier (ils n’en bougent pas et vont chercher eux-mêmes ce qui manque), transporteurs sur un bâtiment (ils ne portent que pour lui). Liste des ordres dans l’onglet Colonie'),
      row('Tab', 'Changer de vue : isométrique (voxels) ou vue de dessus — un bâtiment haut devient transparent quand la souris passe derrière'),
      row('Ouvriers', 'Un bâtiment posé est un chantier : un ouvrier part du Port le construire. Recrute-en d’autres dans l’onglet Station'),
      row('Terrain', 'Clic sur une parcelle assombrie qui touche ton terrain pour l’acheter (chaque achat coûte 25 % de plus que le précédent)'),
      row('Tablette', 'Un doigt : outil actif · deux doigts : déplacer et zoomer'));
    openModal('Commandes', h('div', null,
      h('p', { text: 'Objectif : extraire, transformer, puis livrer les pièces au Port pour assembler la station. Pas de chronomètre : prends ton temps.' }), tbl,
      h('p', { class: 'small', text: 'Astuces : la flèche jaune d’une machine indique sa sortie. Les voyants : vert = en production, orange = attend des matières, rouge = sortie bloquée. Le Port revend automatiquement le surplus. L’onglet Production montre ce qui manque à chaque groupe de machines.' })));
  }

  // ------------------------------------------------ guide: all resources and recipes
  function showGuide() {
    const used = {}, forStation = {};
    for (const id in RECIPES) for (const k in Object.assign({}, RECIPES[id].in, RECIPES[id].fin)) { const o = CO.recOut(RECIPES[id]), u = used[k] = used[k] || []; if (u.indexOf(o) < 0) u.push(o); }
    CO.PHASES.forEach(function (p) { for (const k in p.need) forStation[k] = true; });

    const chip = function (id, n) {
      return h('span', { class: 'gchip', 'data-item': id }, itemIcon(id, 3), n ? h('b', { text: '×' + n }) : null, h('small', { text: itemName(id) }));
    };
    /** Recipes `id` comes out of without being their main product (slag, mud, borax…). */
    const byOf = function (id) { const out = []; for (const k in RECIPES) { const r = RECIPES[k]; if (k !== id && r.out[id] && CO.onPlanet(BUILDINGS[r.machine])) out.push(r); } return out; };
    const plus = function () { return h('span', { class: 'gop', text: '+' }); };

    function card(id) {
      const rec = RECIPES[id], it = ITEMS[id];
      const recOk = !rec || CO.isRecipeUnlocked(id);
      const mach = rec ? BUILDINGS[rec.machine] : null;
      const machOk = !mach || CO.isBuildingUnlocked(rec.machine);
      const left = h('div', { class: 'gleft' }, itemIcon(id, 4),
        h('div', null, h('b', { text: it.name }), h('div', { class: 'small', text: CO.fmt(it.price) + ' ¢ l’unité' + (forStation[id] ? ' · ★ station' : '') })));
      const right = h('div', { class: 'gright' });
      const recipeLine = function (rec) {
        const line = h('div', { class: 'gline' }), mach = BUILDINGS[rec.machine];
        Object.keys(rec.in).forEach(function (k, i) { if (i) line.appendChild(plus()); line.appendChild(chip(k, rec.in[k])); });
        if (rec.fin) Object.keys(rec.fin).forEach(function (k) { if (line.children.length) line.appendChild(plus()); line.appendChild(chip(k, rec.fin[k])); });
        line.appendChild(h('span', { class: 'garrow', 'data-bld': rec.machine }, thumb(rec.machine, 30), h('small', { text: mach.name })));
        Object.keys(rec.out).forEach(function (k, i) { if (i) line.appendChild(plus()); line.appendChild(chip(k, rec.out[k])); });
        if (rec.fout) Object.keys(rec.fout).forEach(function (k) { if (Object.keys(rec.out).length || k !== Object.keys(rec.fout)[0]) line.appendChild(plus()); line.appendChild(chip(k, rec.fout[k])); });
        right.appendChild(line);
        const t = CO.craftTime(rec), per = CO.machineRate(rec, id), note = CO.machineNote(rec), recOk = CO.isRecipeUnlocked(rec.id);
        right.appendChild(h('div', { class: 'small', text: 'Cycle ' + fmtTime(t) + ' · ' + fmtRate(per) + ' par machine' + (note ? ' (' + note + ')' : '') }));
        if (!recOk) right.appendChild(h('div', { class: 'lock', text: '🔒 Recherche requise : ' + TECHS[rec.tech].name }));
        else if (!CO.isBuildingUnlocked(rec.machine)) right.appendChild(h('div', { class: 'lock', text: '🔒 Machine à débloquer : ' + TECHS[mach.tech].name }));
      };
      if (rec) {                                        // its own recipe, then the other ways to make it
        recipeLine(rec);
        CO.makersOf(id).forEach(function (r) { if (r !== rec) recipeLine(r); });
      } else if (byOf(id).length) {                     // a by-product: it comes out with another item
        const line = h('div', { class: 'gline' }, h('span', { class: 'small', text: 'Sort avec :' }));
        byOf(id).forEach(function (r) { line.appendChild(h('span', { class: 'garrow', 'data-bld': r.machine }, thumb(r.machine, 30), h('small', { text: BUILDINGS[r.machine].name }))); line.appendChild(chip(CO.recOut(r), 0)); });
        right.appendChild(line);
        right.appendChild(h('div', { class: 'small', text: 'Un sous-produit : il faut l’évacuer (vers ce qui l’utilise, un comptoir ou une décharge), sinon la machine s’arrête.' }));
      } else {
        const dr = CO.BUILD_ORDER.filter(function (t) { return BUILDINGS[t].yields === id || (BUILDINGS[t].ores || []).indexOf(id) >= 0; })[0] || CO.planet().drill, rate = BUILDINGS[dr].rate * CO.mods.drill;
        right.appendChild(h('div', { class: 'gline' }, h('span', { class: 'garrow', 'data-bld': dr }, thumb(dr, 30), h('small', { text: BUILDINGS[dr].name })), h('span', { class: 'gop', text: '➜' }), chip(id, 1)));
        right.appendChild(h('div', { class: 'small', text: BUILDINGS[dr].anywhere ? 'Se récolte n’importe où : ' + fmtRate(rate) + ' par ' + BUILDINGS[dr].name + '.'
          : 'Se récolte sur un gisement de ce minerai : ' + fmtRate(rate / (BUILDINGS[dr].w * BUILDINGS[dr].h)) + ' par case couverte (' + fmtRate(rate) + ' pour ' + BUILDINGS[dr].name + ' entièrement posé dessus).' }));
      }
      if (used[id]) {
        const u = h('div', { class: 'guse' }, h('span', { class: 'small', text: 'Sert à :' }));
        used[id].forEach(function (r) { u.appendChild(h('span', { class: 'gchip mini', 'data-item': r }, itemIcon(r, 2), h('small', { text: itemName(r) }))); });
        right.appendChild(u);
      }
      return h('div', { class: 'gcard' + (recOk && machOk ? '' : ' locked') }, left, right);
    }

    const body = h('div', { class: 'guide' },
      h('p', { class: 'small', text: 'Les ressources de ' + CO.planet().name + ' et leur cycle de transformation. Les cadences tiennent compte de tes recherches. ★ = demandé ' + CO.planet().goalOf + '. Les éléments grisés sont à débloquer.' }));
    const sec = function (title, ids) {
      if (!ids.length) return;                          // its product is shown with another machine's
      body.appendChild(h('div', { class: 'tier', text: title }));
      ids.forEach(function (id) { body.appendChild(card(id)); });
    };
    sec('Matières premières (gisements)', CO.ITEM_ORDER.filter(function (id) { return !RECIPES[id] && !byOf(id).length; }));
    const all = CO.ITEM_ORDER.concat(CO.FLUIDS);
    CO.planet().machines.forEach(function (m) {
      sec(BUILDINGS[m].name, all.filter(function (id) { return RECIPES[id] && RECIPES[id].machine === m; }));
    });
    const by = CO.ITEM_ORDER.filter(function (id) { return !RECIPES[id] && byOf(id).length; });
    if (by.length) sec('Sous-produits', by);
    openModal('Ressources et recettes · ' + CO.planet().name, body, [{ label: 'Fermer', primary: true }], 'wide');
  }
  UI.showGuide = function () { showGuide(); };

  // ----------------------------------------------------------------- palette
  function buildPalette() {
    const pal = $('palette'); pal.innerHTML = ''; palButtons = {};
    const hot = CO.input.hotbar();
    let lastCat = '';
    CO.BUILD_ORDER.forEach(function (type) {
      const def = BUILDINGS[type];
      if (def.cat !== lastCat) { lastCat = def.cat; pal.appendChild(h('div', { class: 'pal-cat', text: def.cat })); }
      const unlocked = CO.isBuildingUnlocked(type), idx = hot.indexOf(type);
      const btn = h('button', {
        class: 'pal-item' + (unlocked ? '' : ' locked'), 'data-type': type,
        'data-bld': type,
        onclick: function () { CO.input.selectBuild(type); }
      }, thumb(type),
      h('span', { class: 'pal-name', text: def.name }),
      h('span', { class: 'pal-cost', text: unlocked ? def.cost + ' ¢' : '🔒 ' + TECHS[def.tech].name }),
      idx >= 0 && idx < 10 ? h('span', { class: 'pal-key', text: String((idx + 1) % 10) }) : null);
      palButtons[type] = btn; pal.appendChild(btn);
    });
  }
  function updatePalette() {
    const st = CO.input.get();
    for (const type in palButtons) {
      const b = palButtons[type], def = BUILDINGS[type];
      b.classList.toggle('active', st.tool === 'build' && st.buildType === type);
      b.classList.toggle('poor', CO.isBuildingUnlocked(type) && CO.state.money < def.cost);
    }
  }

  // ----------------------------------------------------------------- toolbar
  const toolBtns = {};
  function buildToolbar() {
    const tb = $('toolbar');
    const mk = function (id, label, title, fn) {
      const b = h('button', { class: 'tbtn', 'data-tip': label[1] + '|' + title, onclick: fn }, h('span', { class: 'tico', text: label[0] }), h('span', { class: 'tlab', text: label[1] }));
      toolBtns[id] = b; tb.appendChild(b); return b;
    };
    mk('inspect', ['✋', 'Inspecter'], 'Inspecter / déplacer la carte (V)', function () { CO.input.setTool('inspect'); });
    mk('select', ['▭', 'Sélection'], 'Sélectionner un rectangle (E)', function () { CO.input.setTool('select'); });
    mk('delete', ['✖', 'Supprimer'], 'Supprimer (X) : tire un rectangle. Le clic droit marche aussi.', function () { CO.input.setTool('delete'); });
    tb.appendChild(h('span', { class: 'sep' }));
    mk('rotate', ['↻', 'Tourner'], 'Tourner (R)', function () { CO.input.rotate(); });
    mk('undo', ['↶', 'Annuler'], 'Annuler (Ctrl+Z)', function () { CO.input.undo(); });
    mk('redo', ['↷', 'Rétablir'], 'Rétablir (Ctrl+Y)', function () { CO.input.redo(); });
    tb.appendChild(h('span', { class: 'sep' }));
    mk('copy', ['⧉', 'Copier'], 'Copier la sélection (Ctrl+C)', function () { CO.input.copy(); });
    mk('paste', ['▣', 'Coller'], 'Coller la disposition (Ctrl+V)', function () { CO.input.paste(); });
    mk('cut', ['✂', 'Couper'], 'Couper la sélection (Ctrl+X)', function () { CO.input.cut(); });
    tb.appendChild(h('span', { class: 'sep' }));
    mk('zoomin', ['＋', 'Zoom'], 'Zoom avant (+)', function () { CO.input.zoomBy(1.25); });
    mk('zoomout', ['－', 'Zoom'], 'Zoom arrière (-)', function () { CO.input.zoomBy(0.8); });
    mk('home', ['⌖', 'Port'], 'Recentrer sur le Port', function () { CO.input.centerOnPort(); });
    mk('view', ['◇', 'Vue'], 'Changer de vue (Tab) : isométrique en voxels ou vue de dessus', function () { CO.render.toggleMode(); });
    mk('guide', ['📖', 'Recettes'], 'Ressources et recettes (I)', function () { showGuide(); });
  }
  function updateToolbar() {
    const st = CO.input.get();
    ['inspect', 'select', 'delete'].forEach(function (t) { toolBtns[t].classList.toggle('active', st.tool === t); });
    toolBtns.paste.classList.toggle('active', st.tool === 'paste');
    toolBtns.undo.disabled = !CO.history.canUndo(); toolBtns.redo.disabled = !CO.history.canRedo();
    toolBtns.paste.disabled = !st.clipboard;
    toolBtns.copy.disabled = !st.selection.length && !st.inspected;
    toolBtns.cut.disabled = toolBtns.copy.disabled;
    $('btn-map').classList.toggle('active', CO.minimap.shown());
    toolBtns.view.querySelector('.tico').textContent = CO.render.mode === 'iso' ? '◇' : '□';
  }

  // ------------------------------------------------------------------ topbar
  UI.phaseProgress = function () {
    const st = CO.state, p = CO.getPhase(st.phase);
    let have = 0, need = 0;
    for (const k in p.need) { need += p.need[k]; have += Math.min(st.phaseHave[k] || 0, p.need[k]); }
    return need ? have / need : 0;
  };
  function updateTopbar() {
    const st = CO.state, p = CO.getPhase(st.phase), pr = UI.phaseProgress();
    $('money-val').textContent = CO.fmt(st.money) + ' ¢';
    const r = CO.sim.moneyPerMin();
    $('money-rate').textContent = r >= 1 ? '+' + CO.fmt(r) + '/min' : '';
    const colony = CO.colony.active();
    const busy = colony ? CO.porters.busy('builder') : CO.sim.busyWorkers(), wait = CO.world.sites.length - busy;
    $('workers-val').textContent = busy + '/' + (colony ? CO.colony.jobs().builder : st.workers);
    const PWR = CO.power, pc = $('power');
    const weakNets = function (nets) { return nets.filter(function (n) { return n.supply > 0 && n.sat < 0.98; }).length; };
    const weak = weakNets(PWR.nets), cool = CO.planet().relief ? weakNets(CO.boree.heatNets) : 0;
    const tips = colony ? ['Constructeurs|Au travail / présents|Les habitants constructeurs, et les 4 dockers du Port, bâtissent les chantiers|Plus de constructeurs : onglet Colonie, ou une maison sur Constructeurs',
      'Habitants|Habitants / lits, et bien-être|Le bien-être règle la vitesse de tout le travail ; sous 90 %, plus personne n’arrive|Nourris-les : de l’eau et deux sortes de nourriture dans chaque maison']
      : CO.planet().grid === 'beams' ? [null, 'Énergie|Demande / production des faisceaux|Un bâtiment qu’aucun faisceau ne traverse s’arrête|Générateurs, accumulateurs, prismes et diffracteurs (catégorie Énergie)']
      : CO.planet().relief ? [null, 'Électricité|Demande / production de tous les réseaux électriques réunis (la chaleur se voit sur chaque machine)|Turbines à vapeur et relais de ligne (catégorie Énergie)|Toutes les 5 minutes, une tempête de 40 s arrête téléphériques, dirigeables et chenillettes'] : [null, null];
    if (!tips[0]) tips[0] = 'Ouvriers|Au travail / dans l’équipe|Chaque bâtiment posé attend qu’un ouvrier vienne le construire|Recrute-en d’autres dans l’onglet Station';
    if (!tips[1]) tips[1] = 'Énergie|Demande / production de tous les réseaux électriques réunis|Une machine sans courant s’arrête ; un réseau trop chargé ralentit toutes ses machines|Pose des poteaux et des générateurs (catégorie Énergie)';
    if ($('workers').getAttribute('data-tip') !== tips[0]) $('workers').setAttribute('data-tip', tips[0]);
    if (pc.getAttribute('data-tip') !== tips[1]) pc.setAttribute('data-tip', tips[1]);
    if (colony) {                                    // Sylve: population and well-being instead of power
      const rt = CO.colony.rate();
      $('power').querySelector('.pw-ico').textContent = '👥';
      $('power-val').textContent = CO.colony.pop() + '/' + CO.colony.beds();
      pc.classList.toggle('short', rt < 0.9 && rt >= 0.4);
      pc.classList.toggle('dead', rt < 0.4);
      $('power-warn').textContent = 'bien-être ' + Math.round(rt * 100) + ' %';
    } else {
      $('power').querySelector('.pw-ico').textContent = '⚡';
      $('power-val').textContent = CO.fmt(Math.round(PWR.demand)) + '/' + CO.fmt(Math.round(PWR.supply)) + ' kW';
      pc.classList.toggle('short', weak > 0 && PWR.supply > 0);
      pc.classList.toggle('dead', PWR.unpowered > 0);
    }
    const light = CO.daylight(), day = CO.planet().day;
    let storm = '';
    if (CO.planet().relief) { const S = CO.boree.stormInfo(); storm = S.on ? '❄ tempête ' + Math.ceil(S.left) + ' s' : S.left < 60 ? '❄ tempête dans ' + Math.ceil(S.left) + ' s' : ''; }
    if (!colony) $('power-warn').textContent = [PWR.unpowered ? PWR.unpowered + ' sans courant' : '', weak ? weak + (weak > 1 ? ' réseaux faibles' : ' réseau faible') : '', cool ? 'chaleur faible' : '', day ? (light > 0 ? '☀ ' + Math.round(light * 100) + ' %' : '☾ nuit') : '', storm].filter(Boolean).join(' · ');
    const filter = day ? 'brightness(' + (0.55 + 0.45 * light).toFixed(2) + ')' : '';
    if ($('game').style.filter !== filter) $('game').style.filter = filter;
    const gs = CO.ghostStats(), paidWait = wait - gs.n;
    $('workers-wait').textContent = [paidWait > 0 ? paidWait + ' en attente' : '', gs.n ? gs.n + ' fantôme(s)' : ''].filter(Boolean).join(' · ');
    const P = CO.planet(), total = CO.PHASES.length;
    const label = P.name + ' · ' + (p.done ? p.name : st.phase < total ? P.goal + ' · étape ' + (st.phase + 1) + '/' + total + ' · ' + p.name
      : P.goal + ' · ' + p.name + (isFinite(P.maxExt) ? ' / ' + P.maxExt : ''));
    $('phase-label').textContent = p.done ? label : label + ' · ' + Math.floor(pr * 100) + ' %';
    $('phase-bar').style.width = (p.done ? 100 : pr * 100) + '%';
  }

  // -------------------------------------------------------- hint + status line
  function currentHint() {
    const st = CO.state;
    // The tutorial ends with the first delivery to the Port (or on any save already past step 1):
    // deleting every drill later on must not bring the beginner hints back.
    if (st.planet === 1) return keoraHint();
    if (st.planet === 2) return sylveHint();
    if (st.planet === 3) return boreeHint();
    if (st.planet > 0 || st.phase > 0 || st.stats.delivered > 0) return '';
    let drills = 0, belts = 0, smelters = 0, labs = 0;
    for (let i = 0; i < CO.world.list.length; i++) {
      const k = CO.world.list[i].kind;
      if (k === 'drill') drills++; else if (k === 'belt') belts++; else if (k === 'lab') labs++;
      else if (CO.world.list[i].type === 'smelter') smelters++;
    }
    if (!drills) return '① Pose une Foreuse (palette à gauche) sur un gisement coloré de la carte.';
    if (CO.power.unpowered > 0) return '⚡ Un bâtiment n’a pas de courant : rapproche-le du Port, ou relie-le avec des Poteaux électriques (catégorie Énergie de la palette).';
    if (!belts) return '② Relie la foreuse avec des convoyeurs : maintiens le clic et glisse. La touche R tourne la sortie.';
    if (!st.stats.sold) return '③ Termine la ligne par un Comptoir de vente (ou le Port, au centre) : les crédits montent !';
    if (!smelters) return '④ Un lingot vaut plus qu’un minerai : intercale une Fonderie (la flèche jaune = sa sortie).';
    if (!labs) return '⑤ Construis un Laboratoire, puis ouvre l’onglet Recherche pour débloquer de nouvelles machines.';
    if (!st.stats.delivered) return '⑥ Livre des plaques de fer et des engrenages au Port : c’est la première pièce de la station.';
    return '';
  }
  /** Sylve: sites waiting for a material that is nowhere in stock, and who should make it. */
  function makerOf(item) {
    for (const t in BUILDINGS) if (BUILDINGS[t].planet === 2 && CO.porters.makes(t).indexOf(item) >= 0) return t;
    return null;
  }
  function lackHint() {
    const lack = CO.porters.lacking;
    if (!lack || !lack.length) return '';
    const list = CO.world.list, lname = function (k) { return itemName(k).toLowerCase(); }, names = lack.map(lname).join(', ');
    // a deadlock: the building that would make a missing material is itself a site waiting for a missing
    // material, whose own maker is stuck the same way… back to the first one
    const stuckSite = function (item, seen) {
      const mt = makerOf(item);
      if (!mt || list.some(function (b) { return b.type === mt && !b.site; })) return null;
      const site = list.find(function (b) { return b.type === mt && b.site; });
      if (!site || !site.site.need) return null;
      const miss = Object.keys(site.site.need).filter(function (k) { return (site.site.got[k] || 0) + ((site._inc && site._inc[k]) || 0) < site.site.need[k] && lack.indexOf(k) >= 0; });
      if (!miss.length) return null;
      seen = seen.concat([item]);
      return miss.every(function (k) { return seen.indexOf(k) >= 0 || stuckSite(k, seen); }) ? { site: site, mt: mt, miss: miss } : null;
    };
    for (let i = 0; i < lack.length; i++) {
      const dl = stuckSite(lack[i], []);
      if (!dl) continue;
      const mt = dl.mt, miss = dl.miss;
      return '⛔ Blocage : plus de ' + lname(lack[i]) + ' en stock, et le chantier « ' + BUILDINGS[mt].name + ' », qui en ferait, attend lui-même : ' + miss.map(lname).join(', ') + '. Supprime un autre chantier (ses matériaux reviennent au Port) : ils iront d’abord à lui.';
    }
    const item = lack[0], maker = makerOf(item);
    let tip = '';
    if (maker) {
      const mk = BUILDINGS[maker], built = list.filter(function (b) { return b.type === maker && !b.site; });
      const working = built.filter(function (b) { return !b.paused && b.status === 'work'; });
      if (!built.length) tip = list.some(function (b) { return b.type === maker && b.site; }) ? ' « ' + mk.name + ' » est en chantier : il passe avant les autres.' : ' Bâtiment qui en produit : ' + mk.name + '.';
      else if (working.length) tip = ' « ' + mk.name + ' » en produit : les chantiers seront servis dès qu’il y en aura.';
      else if (built.every(function (b) { return b.paused; })) tip = ' « ' + mk.name + ' » est en pause.';
      else if (built.some(function (b) { return !b.paused && b.status === 'nopower'; })) tip = ' « ' + mk.name + ' » n’a aucun producteur : construis des Huttes, baisse les transporteurs (onglet Colonie) ou rends-le prioritaire (P).';
      else {
        const b0 = built.find(function (b) { return !b.paused && b.recipe; }), rec = b0 ? RECIPES[b0.recipe] : null;
        tip = rec && Object.keys(rec.in).length ? ' « ' + mk.name + ' » attend ses matières : ' + Object.keys(rec.in).map(lname).join(', ') + '.' : ' « ' + mk.name + ' » ne produit pas : vérifie sa recette.';
      }
    }
    return '⏳ Des chantiers attendent : ' + names + ' (plus rien en stock).' + tip;
  }
  /** First steps on Sylve, until the first delivery to its Port. */
  function sylveHint() {
    const st = CO.state;
    if (CO.colony.rate() < 0.6 && CO.colony.pop() > 0) return '🍞 La colonie a faim ou soif : des Cueilleurs (baies) et des Puits, près des maisons, et assez de transporteurs (onglet Colonie).';
    const lack = lackHint();
    if (lack) return lack;
    if (st.phase > 0 || Object.keys(st.phaseHave).length) return '';
    const list = CO.world.list, has = function (t) { return list.some(function (b) { return b.type === t; }); };
    if (!has('s_gatherer')) return '① Pose un Cueilleur et un Puits près des huttes : la colonie doit manger et boire. Les transporteurs apportent tout, à pied.';
    if (!has('s_well')) return '② Un Puits pour l’eau (n’importe où). Chaque habitant boit et mange une fois par minute.';
    if (!has('s_lumber')) return '③ Une Cabane de bûcheron sur une forêt : le bois sert à tout. Les transporteurs vont chercher sa production eux-mêmes.';
    if (!has('s_sawmill')) return '④ Une Scierie : 1 bois → 2 planches, la base de toute construction (les chantiers attendent leurs matériaux).';
    if (!has('s_road')) return '⑤ Trace des Chemins entre tes bâtiments : on y marche deux fois plus vite.';
    return '⑥ Livre des planches et de la pierre au Port : c’est le quai de l’arche. Plus de maisons = plus d’habitants.';
  }
  /** First steps on Borée, until the first delivery to its Port. */
  function boreeHint() {
    const st = CO.state;
    const S = CO.boree.stormInfo();
    if (S.on) return '❄ Tempête de neige : téléphériques, dirigeables et chenillettes à l’arrêt, glissières à découvert deux fois moins vite (encore ' + Math.ceil(S.left) + ' s).';
    if (st.phase > 0 || Object.keys(st.phaseHave).length) return '';
    const list = CO.world.list, has = function (t) { return list.some(function (b) { return b.type === t && !b.site; }); };
    if (!has('b_vent') && !has('b_burner')) return '① La chaleur fait tout marcher ici : pose un Captage de fumerolle (catégorie Chaleur) sur une fumerolle orange, près du Port.';
    if (!has('b_brinepump')) return '② Un Puits de saumure sur un lac de saumure (vert-bleu), puis des Tuyaux jusqu’à un Évaporateur : il fait du sel, du chlorure de magnésium et du borax.';
    if (!has('b_evap')) return '③ Un Évaporateur collé au captage (ou relié par des Caloducs), un tuyau de saumure sur un côté. Sa flèche doit mener à des glissières : ses trois produits doivent sortir.';
    if (!has('b_drill_heavy')) return '④ Une Foreuse à percussion sur la magnésite, en haut de la terrasse : les glissières descendent seules, mais ne montent jamais.';
    if (!has('b_calciner')) return '⑤ Un Four de calcination chauffé : magnésite → magnésie. Les glissières qui entrent dans un four ou qui partent de sa sortie ne fondent pas ; celles qui passent à côté fondent (zones rouges).';
    if (!has('b_mixer')) return '⑥ Un Malaxeur froid (glace + sel → cryogel), à plus de 2 cases de toute chaleur. Sur la ligne de l’évaporateur, un Trieur (filtre : sel, dans Infos) envoie le sel sur le côté vers le malaxeur, le reste continue. Le cryogel fond en 90 s sur une glissière : livre-le vite au Port.';
    if (!has('b_lab')) return '⑦ Un Observatoire, puis l’onglet Recherche. Livre sel, magnésie et cryogel au Port : c’est le camp de base de la sonde.';
    return '⑧ Livre sel, magnésie et cryogel au Port de Borée : le camp de base de la sonde.';
  }
  /** First steps on Kéora, until the first delivery to its Spatioport. */
  function keoraHint() {
    const st = CO.state;
    if (st.phase > 0 || Object.keys(st.phaseHave).length) return '';
    const list = CO.world.list, has = function (t) { return list.some(function (b) { return b.type === t; }); };
    if (!has('k_tube')) return '① Pose des Tubes quantiques (catégorie Réseau) depuis le Spatioport : glisse pour tracer une ligne. Tout bâtiment qui touche un tube y est relié.';
    if (!has('k_drill')) return '② Pose une Foreuse à plasma sur un gisement contre le réseau, sa flèche jaune pointée sur un tube.';
    if (CO.power.unpowered > 0) return '⚡ Un bâtiment n’a pas de courant : un faisceau d’énergie doit le traverser. Aligne-le avec un côté du Spatioport, ou envoie-lui un faisceau avec un Prisme ou un générateur (sa flèche donne le sens).';
    if (!has('k_forge')) return '③ Un Creuset à fournée qui touche le réseau reçoit seul le minerai, le chauffe et le cuit par fournées de 8. Pointe sa flèche sur un tube pour y renvoyer les lingots.';
    if (!has('k_workshop')) return '④ Un Atelier de précision relié au réseau (recette : tôle de cobalt ou rotor). Le Spatioport prend lui-même ce que l’étape demande.';
    return '';
  }
  function updateHint() {
    const t = currentHint(), el = $('hint');
    el.textContent = t; el.hidden = !t;
  }
  function costText() {
    const g = CO.input.getGhostCost();
    return 'coût ' + CO.fmt(CO.input.getCost()) + ' ¢' + (g ? ' (dont ' + CO.fmt(g) + ' ¢ en fantômes)' : '');
  }
  function ghostLine() {
    const gs = CO.ghostStats();
    if (!gs.n) return null;
    return h('div', { class: 'need-top ghost-line' }, h('span', { text: gs.n + ' fantôme(s) en attente' }), h('b', { text: 'Reste à payer : ' + CO.fmt(gs.cost) + ' ¢' }));
  }
  function updateStatus() {
    const st = CO.input.get(), hv = CO.input.hoverInfo();
    let txt = '';
    if (st.tool === 'build') {
      const def = BUILDINGS[st.buildType];
      txt = def.name + ' · ' + CO.DIR_ARROWS[st.rot] + ' · ' + costText() + ' · R pour tourner · ' + (def.under ? 'glisser d’un côté à l’autre pour poser les deux bouts (8 cases entre eux au plus)'
        : def.kind === 'pipe' ? 'glisser pour tracer la ligne (il ne se branche que par ses bouts)' : 'glisser pour en poser plusieurs') + (def.kind === 'belt' || def.kind === 'pipe' && !def.under ? ' (Ctrl : en L, Alt : à main levée)' : '');
    } else if (st.tool === 'paste') txt = 'Coller : clique pour poser la disposition · R pour tourner · F pour retourner (miroir) · Échap pour annuler · ' + costText();
    else if (st.tool === 'select') txt = 'Sélection : tire un rectangle, puis Ctrl+C (copier), Suppr (supprimer)' + (st.selection.length ? ' · ' + st.selection.length + ' sélectionné(s)' : '');
    else if (st.tool === 'delete') txt = 'Suppression : tire un rectangle sur les bâtiments à détruire (remboursement intégral)';
    else if (st.tool === 'link') txt = 'Catapulte : clique sur la catapulte qui recevra les objets (cercle = portée de ' + BUILDINGS.driver.range + ' cases) · Échap ou clic droit pour annuler';
    else if (hv) {
      txt = hv.x + ', ' + hv.y;
      if (hv.b) txt += ' · ' + hv.b.def.name; else if (hv.ore) txt += ' · ' + oreLabel(hv.ore);
    }
    $('status').textContent = txt;
  }

  // -------------------------------------------------------------- side panel
  const TABS = [['station', 'Station'], ['research', 'Recherche'], ['stats', 'Production'], ['plans', 'Plans'], ['info', 'Infos']];
  function tabsNow() { return CO.colony.active() ? [TABS[0], ['colony', 'Colonie']].concat(TABS.slice(1)) : TABS; }
  function buildTabs() {
    const t = $('tabs'); t.innerHTML = '';
    if (tab === 'colony' && !CO.colony.active()) tab = 'station';
    tabsNow().forEach(function (x) {
      t.appendChild(h('button', { class: 'tab' + (tab === x[0] ? ' active' : ''), 'data-tab': x[0], text: x[1], onclick: function () { setTab(x[0]); } }));
    });
  }
  function setTab(t) {
    tab = t; lastSig = ''; stationCv = null;
    Array.prototype.forEach.call($('tabs').children, function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === t); });
    renderSide(true);
  }

  function craftHint(id) {
    const r = RECIPES[id];
    if (r && !CO.isRecipeUnlocked(id)) return 'Recherche requise : ' + TECHS[r.tech].name;
    return '';
  }

  /** "Programme orbital" section: current mission, payloads sent, bonuses earned. */
  function orbitSection(body) {
    const o = CO.state.orbit;
    if (!CO.state.tech.rocketry && !o.mission && !o.launches) return;
    const m = CO.getMission(o.mission), box = h('div', { class: 'icard flat' });
    box.appendChild(h('div', { class: 'ititle', text: (o.mission < CO.MISSIONS.length ? 'Mission ' + (o.mission + 1) + ' sur ' + CO.MISSIONS.length + ' — ' : '') + m.name }));
    box.appendChild(h('p', { class: 'small', text: m.desc + ' Récompense : ' + m.text + '.' }));
    box.appendChild(costRow(m.need, o.have));
    const done = [];
    for (let i = 0; i < Math.min(o.mission, CO.MISSIONS.length); i++) done.push(CO.MISSIONS[i].text);
    box.appendChild(h('div', { class: 'small', text: o.launches + ' lancement(s)' + (done.length ? ' · Bonus acquis : ' + done.join(', ') : '') }));
    box.appendChild(h('div', { class: 'small', text: 'Pas de tir : 10 Modules de fusée + 1 charge utile (Satellite ou Sonde profonde) par lancement.' }));
    body.appendChild(section('Programme orbital', box));
  }
  function contractSig() {
    const c = CO.state.contracts;
    if (!c || !CO.contracts.open()) return '';
    return c.offers.map(function (o) { return o.id; }).join() + '|' + c.active.map(function (a) { return a.id + ':' + a.have + ':' + Math.ceil((a.deadline - CO.state.time) / 5); }).join() + '|' + c.done;
  }
  function fmtClock(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  /** "Contrats du Port" section of the Station tab: accepted contracts with their clock, then the offers. */
  function contractsSection(body) {
    if (!CO.contracts.open()) return;
    const C = CO.contracts, c = CO.state.contracts || C.fresh(), st = CO.state;
    const box = h('div', { class: 'contracts' });
    c.active.forEach(function (a) {
      const left = a.deadline - st.time, f = a.have / a.qty;
      box.appendChild(h('div', { class: 'ctr active' + (left < 60 ? ' late' : '') },
        h('div', { class: 'ctr-head' }, itemIcon(a.item, 3), h('b', { text: a.have + ' / ' + a.qty + ' ' + itemName(a.item) }),
          h('span', { class: 'ctr-time', text: '⏱ ' + fmtClock(left) })),
        h('div', { class: 'bar' }, h('i', { style: 'width:' + (f * 100) + '%' })),
        h('div', { class: 'ctr-foot' }, h('span', { class: 'gold', text: '+' + CO.fmt(a.reward) + ' ¢' }),
          h('button', { class: 'btn small', text: 'Abandonner', onclick: function () { C.abandon(a.id); renderSide(true); } }))));
    });
    c.offers.forEach(function (o) {
      const full = c.active.length >= C.MAX_ACTIVE, normal = CO.ITEMS[o.item].price * o.qty;
      box.appendChild(h('div', { class: 'ctr' },
        h('div', { class: 'ctr-head' }, itemIcon(o.item, 3), h('b', { text: o.qty + ' ' + itemName(o.item) }), h('span', { class: 'ctr-time', text: '⏱ ' + Math.round(o.time / 60) + ' min' })),
        h('div', { class: 'ctr-foot' }, h('span', { class: 'gold', text: '+' + CO.fmt(o.reward) + ' ¢', 'data-tip': 'Récompense|Vendus au comptoir, ces objets rapporteraient ' + CO.fmt(normal) + ' ¢' }),
          h('span', null,
            h('button', { class: 'btn small', text: 'Refuser', onclick: function () { C.decline(o.id); renderSide(true); } }),
            h('button', { class: 'btn small primary', text: 'Accepter', disabled: full, 'data-tip': full ? 'Déjà ' + C.MAX_ACTIVE + ' contrats en cours' : null,
              onclick: function () { if (C.accept(o.id)) CO.emit('toast', 'Contrat accepté : livre ' + o.qty + ' × ' + itemName(o.item) + ' au Port.', 'info'); renderSide(true); } })))));
    });
    if (!c.offers.length && !c.active.length) box.appendChild(h('p', { class: 'note', text: 'Pas de contrat pour l’instant : le Port en proposera dès que ton usine produira.' }));
    box.appendChild(h('div', { class: 'small', text: 'Livre au Port : les contrats acceptés passent avant la station. Nouvelles offres dans ' + fmtClock(c.next - st.time) + ' · ' + c.done + ' rempli(s), ' + CO.fmt(c.earned) + ' ¢ gagnés.' }));
    body.appendChild(section('Contrats du Port (' + c.active.length + ' / ' + C.MAX_ACTIVE + ')', box));
  }
  /** Arrow next to the station picture towards planet `k` (`dir` −1 / +1), or nothing past the last planet. */
  function planetArrow(k, dir) {
    const Q = CO.PLANETS[k];
    if (!Q) return null;
    const open = CO.planetOpen(k), cur = CO.planet();
    const tip = open ? Q.name + '|' + Q.desc + '|' + (CO.planetVisited(k) ? 'Clique pour y retourner : ton usine t’y attend telle que tu l’as laissée.' : 'Clique pour t’y poser : une nouvelle carte, de nouveaux minerais et de nouvelles recherches.')
      : Q.name + ' 🔒|Termine les ' + cur.maxExt + ' extensions ' + cur.goalOf + ' pour y voyager.';
    return h('button', { class: 'planet-arrow ' + (dir < 0 ? 'left' : 'right') + (open ? '' : ' locked') + (open && !CO.planetVisited(k) ? ' new' : ''),
      'data-tip': tip, disabled: !open, onclick: function () { UI.travel(k); } }, h('span', { text: dir < 0 ? '◀' : '▶' }), h('small', { text: open ? Q.name : '🔒' }));
  }
  function renderStation(body) {
    const st = CO.state, p = CO.getPhase(st.phase), total = CO.PHASES.length, P = CO.planet();
    stationCv = h('canvas', { class: 'station-cv', width: 192, height: 128 });
    body.appendChild(h('div', { class: 'station-wrap' }, stationCv,
      h('div', { class: 'planet-name', text: P.name + (CO.PLANETS.length > 1 ? ' · ' + (st.planet + 1) + '/' + CO.PLANETS.length : '') }),
      planetArrow(st.planet - 1, -1), planetArrow(st.planet + 1, 1)));
    if (p.done) {
      const next = CO.PLANETS[st.planet + 1];
      body.appendChild(h('div', { class: 'phase-title', text: p.name }));
      body.appendChild(h('p', { class: 'small', text: 'Toutes les étapes et les ' + P.maxExt + ' extensions sont livrées. Le Port continue d’acheter ce que tu lui apportes.' }));
      if (next && CO.planetOpen(st.planet + 1)) body.appendChild(h('button', { class: 'btn primary travel-btn', text: (CO.planetVisited(st.planet + 1) ? 'Retourner sur ' : 'Voyager vers ') + next.name + ' ▶', onclick: function () { UI.travel(st.planet + 1); } }));
    } else {
      body.appendChild(h('div', { class: 'phase-title', text: (st.phase < total ? 'Étape ' + (st.phase + 1) + ' sur ' + total + ' — ' : 'Agrandissement — ') + p.name + (p.extension && isFinite(P.maxExt) ? ' / ' + P.maxExt : '') }));
      body.appendChild(h('p', { class: 'small', text: p.desc }));
    }
    for (const id in p.need) {
      const have = Math.min(st.phaseHave[id] || 0, p.need[id]), pct = have / p.need[id] * 100, hint = craftHint(id);
      body.appendChild(h('div', { class: 'need' + (have >= p.need[id] ? ' done' : '') },
        itemIcon(id, 3),
        h('div', { class: 'need-main' },
          h('div', { class: 'need-top' }, h('span', { text: itemName(id) }), h('b', { text: have + ' / ' + p.need[id] })),
          h('div', { class: 'bar small' }, h('i', { style: 'width:' + pct + '%' })),
          hint ? h('div', { class: 'lock', text: '🔒 ' + hint }) : null)));
    }
    if (!p.done) body.appendChild(h('p', { class: 'small', text: 'Récompense : ' + CO.fmt(p.reward) + ' ¢. Livre les objets au Port (4×4 au centre de la carte) ; le surplus est revendu.' }));
    if (st.planet === 0) orbitSection(body);
    contractsSection(body);
    const owned = st.land.reduce(function (a, v) { return a + v; }, 0);
    body.appendChild(section('Terrain · ' + P.name, h('div', null,
      h('div', { class: 'need-top' }, h('span', { text: owned + ' parcelles sur ' + st.land.length }), h('b', { text: 'Prochaine : ' + CO.fmt(CO.landPrice()) + ' ¢' })),
      h('p', { class: 'small', text: 'Clique sur une parcelle assombrie qui touche ton terrain pour l’acheter. Chaque achat coûte 25 % de plus que le précédent. ' + P.far }))));
    const wp = CO.workerPrice();
    if (CO.colony.active()) body.appendChild(section('Habitants', h('div', null,
      h('p', { class: 'small', text: 'Sur Sylve, pas d’ouvriers volants : ce sont les habitants qui construisent, portent et produisent, plus les 4 dockers du Port, des hommes à tout faire qui construisent et portent. Métiers et ordres : onglet Colonie.' }),
      ghostLine())));
    else body.appendChild(section('Ouvriers', h('div', null,
      h('div', { class: 'need-top' }, h('span', { text: st.workers + ' ouvrier(s) sur ' + CO.WORKERS.max }), h('b', { text: wp == null ? 'Équipe au complet' : 'Recrue : ' + CO.fmt(wp) + ' ¢' })),
      h('p', { class: 'small', text: (function () {
        const ts = CO.BUILD_ORDER.filter(function (t) { return CO.BUILD_TIME[t]; }).sort(function (a, b) { return CO.BUILD_TIME[a] - CO.BUILD_TIME[b]; });
        const lo = ts[0], hi = ts[ts.length - 1];
        return 'Chaque bâtiment posé est un chantier : un ouvrier part du Port, vole jusqu’à lui et le construit' + (lo && hi ? ' (de ' + fmtTime(CO.BUILD_TIME[lo]) + ' pour « ' + BUILDINGS[lo].name + ' » à ' + fmtTime(CO.BUILD_TIME[hi]) + ' pour « ' + BUILDINGS[hi].name + ' »)' : '') + '. Plus d’ouvriers = plus de chantiers en même temps.';
      })() }),
      h('p', { class: 'small', text: 'Sans assez de crédits, ce que tu poses devient un fantôme (bleu) : un ouvrier le paie et le construit dès que les crédits arrivent.' }),
      ghostLine(),
      wp == null ? null : h('button', { class: 'btn primary', text: 'Recruter un ouvrier · ' + CO.fmt(wp) + ' ¢', onclick: function () {
        const err = CO.hireWorker();
        if (err) CO.emit('toast', err + ' (il faut ' + CO.fmt(wp) + ' ¢).', 'warn');
        else { CO.emit('toast', 'Nouvel ouvrier recruté : ' + CO.state.workers + ' en tout.', 'good'); CO.save.save(); }
      } }))));
    const list = h('div', { class: 'phase-list' });
    for (let i = 0; i < total; i++) {
      list.appendChild(h('div', { class: 'phase-row' + (i < st.phase ? ' done' : i === st.phase ? ' cur' : '') }, h('span', { text: i < st.phase ? '✔' : String(i + 1) }), h('span', { text: CO.PHASES[i].name })));
    }
    if (st.phase >= total) {
      const n = Math.min(st.phase - total, P.maxExt);
      list.appendChild(h('div', { class: 'phase-row done' }, h('span', { text: isFinite(P.maxExt) ? '✚' : '∞' }),
        h('span', { text: isFinite(P.maxExt) ? n + ' extension(s) sur ' + P.maxExt : n + ' extension(s) terminée(s)' })));
    }
    body.appendChild(list);
  }

  // ------------------------------------------------------------ planets
  /**
   * Travel to planet `k` with a short warp: the screen fills with streaking stars, the planet changes
   * under cover, then the new planet fades in with its name.
   */
  let warping = false;
  UI.travel = function (k) {
    if (warping || !CO.planetOpen(k) || k === CO.state.planet) return;
    warping = true;
    UI.closeModal();
    const Q = CO.PLANETS[k], el = h('div', { id: 'warp' }), cv = h('canvas'), title = h('div', { class: 'warp-title' }, h('small', { text: 'Cap sur' }), h('b', { text: Q.name }));
    el.appendChild(cv); el.appendChild(title); $('app').appendChild(el);
    const g = cv.getContext('2d'), rnd = CO.rng(k * 97 + 5), stars = [];
    for (let i = 0; i < 180; i++) stars.push({ a: rnd() * Math.PI * 2, d: rnd() * 0.2 + 0.02, v: 0.4 + rnd() * 1.4, c: rnd() });
    const T = 2.2, SWITCH = 0.9, t0 = performance.now();
    let switched = false;
    function frame(now) {
      const t = (now - t0) / 1000;
      if (!switched && t >= SWITCH) {
        switched = true;
        CO.travel(k);
        CO.save.save();
      }
      const w = cv.width = el.clientWidth, hh = cv.height = el.clientHeight, cx = w / 2, cy = hh / 2, R0 = Math.hypot(cx, cy);
      const fadeIn = Math.min(1, t / 0.45), fadeOut = t > T - 0.6 ? Math.max(0, (T - t) / 0.6) : 1;
      el.style.opacity = String(Math.min(fadeIn, fadeOut));
      g.fillStyle = '#05040a'; g.fillRect(0, 0, w, hh);
      const speed = t < SWITCH ? 0.4 + t * 2.4 : Math.max(0.3, 2.6 - (t - SWITCH) * 2.2);
      stars.forEach(function (s) {
        s.d += s.v * speed * 0.012 * (0.2 + s.d);
        if (s.d > 1.2) s.d = 0.02 + rnd() * 0.05;
        const r0 = s.d * R0, r1 = Math.max(r0 - speed * 18 * (0.3 + s.d), 0);
        g.strokeStyle = s.c > 0.7 ? '#9fe8ff' : s.c > 0.4 ? '#d8c8ff' : '#ffffff';
        g.globalAlpha = Math.min(1, s.d * 2.5);
        g.lineWidth = 1 + s.d * 2;
        g.beginPath(); g.moveTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1); g.lineTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0); g.stroke();
      });
      g.globalAlpha = 1;
      title.style.opacity = String(t < SWITCH ? Math.min(1, t / 0.5) : 1);
      if (t < T) requestAnimationFrame(frame);
      else { el.remove(); warping = false; }
    }
    requestAnimationFrame(frame);
  };
  CO.on('travel', function (k, first) {
    CO.input.setTool('inspect');
    buildTabs();
    if (tab !== 'station') setTab('station');
    const Q = CO.PLANETS[k];
    CO.emit('toast', 'Bienvenue sur ' + Q.the + '.', 'good');
    if (!first) return;
    setTimeout(function () { UI.whenFree(function () {
      const cv = h('canvas', { class: 'station-cv big', width: 192, height: 128 });
      CO.drawStation(cv, 0, 0, 0, k);
      if (Q.relief) {
        openModal('Bienvenue sur ' + Q.name, h('div', null, cv,
          h('p', { text: Q.desc }),
          h('p', { class: 'small', text: 'Rien des autres mondes n’existe ici. La glace est en terrasses : vallée, versants et plateaux. Les objets glissent seuls vers le bas sur les Glissières de glace, mais ne montent jamais tout seuls : il faut un Monte-charge ou une Noria, qui brûlent de la vapeur pour monter (un tuyau suffit pour tous ceux qui se touchent). La saumure ne monte pas non plus dans les tuyaux sans Vis d’Archimède. Les crevasses sont infranchissables : la grande crevasse, à 75 cases du Port, garde le platine et la glace lourde.' }),
          h('p', { class: 'small', text: 'La chaleur fait tout marcher : un Captage de fumerolle ou un Brûleur à clathrate chauffe, par des Caloducs, les fours, les chaudières et les évaporateurs. Mais toute machine chaude fait fondre les glissières qui la longent (collées à elle, 2 cases pour le four à arc) ; celles qui entrent dans la machine ou partent de sa sortie ne fondent pas, et empêche les machines froides (malaxeur, liquéfacteur, bobineuse, cascade) de marcher à 2 cases. Sépare ton usine en quartiers chauds et froids ; les Glissières isolées traversent la chaleur.' }),
          h('p', { class: 'small', text: 'La Chaudière fond la glace en vapeur : elle fait tourner les turbines (électricité), accélère les monte-charges et les norias, et sert aux digesteurs. Les gaz (chlore, hydrogène, hélium) voyagent en tuyaux ; un même tuyau peut en porter plusieurs, chacun a sa place. Le cryogel et l’hélium liquide fondent sur les glissières ordinaires ; les objets lourds ne prennent pas la noria et cassent la glace des lacs gelés.' }),
          h('p', { class: 'small', text: 'Toutes les 5 minutes, une tempête de 40 s arrête téléphériques, dirigeables et chenillettes, et ralentit les glissières à découvert. Pour aller loin : wagonnets sur rails, téléphérique (même au-dessus des crevasses), dirigeables, pneumatique sous la glace.' }),
          h('p', { class: 'small', text: 'Pour commencer : un Captage sur la fumerolle près du Port, un Puits de saumure, un Évaporateur chauffé, une Foreuse à percussion sur la magnésite de la terrasse, un Four de calcination. Objectif : ' + Q.phases.length + ' étapes ' + Q.goalOf + ', puis des agrandissements.' })),
          [{ label: 'C’est parti !', primary: true }]);
        UI.modalAnim = { cv: cv, phase: 0, planet: k };
        return;
      }
      if (Q.transport === 'walkers') {
        openModal('Bienvenue sur ' + Q.name, h('div', null, cv,
          h('p', { text: Q.desc }),
          h('p', { class: 'small', text: 'Ni convoyeurs, ni électricité, ni ouvriers volants : six colons arrivent avec toi, dans deux huttes près du Port. Ce sont eux qui construisent, qui produisent et qui portent tout, à pied.' }),
          h('p', { class: 'small', text: 'Chaque habitant boit et mange une fois par minute, dans le stock de sa maison. Le bien-être (en haut) accélère ou ralentit tout le travail ; trop bas trop longtemps, des habitants s’en vont. Avec des lits libres et la colonie nourrie, il en arrive de nouveaux.' }),
          h('p', { class: 'small', text: 'Onglet Colonie : constructeurs, transporteurs et producteurs, répartis automatiquement (ou à la main). Chaque bâtiment a besoin de son équipe et d’outils. Les transporteurs choisissent seuls quoi porter : les maisons d’abord, puis les chantiers (dans l’ordre où tu les poses : ils sont finis l’un après l’autre), les machines, le Port. 4 dockers, des hommes à tout faire, restent toujours au Port : ils construisent et portent. Les Chemins les font marcher deux fois plus vite, les Entrepôts gardent les surplus.' }),
          h('p', { class: 'small', text: 'Tu peux donner des ordres (panneau Infos) : ⚑ Prioritaire (touche P) fait passer un chantier ou un bâtiment avant tout le reste, et tu peux lui attitrer des constructeurs ou des transporteurs qui ne travaillent que pour lui.' }),
          h('p', { class: 'small', text: 'Pour commencer : un Cueilleur et un Puits près des huttes, une Cabane de bûcheron sur une forêt, une Scierie, puis des Huttes. Objectif : ' + Q.phases.length + ' étapes ' + Q.goalOf + '.' })),
          [{ label: 'C’est parti !', primary: true }]);
        UI.modalAnim = { cv: cv, phase: 0, planet: k };
        return;
      }
      openModal('Bienvenue sur ' + Q.name, h('div', null, cv,
        h('p', { text: Q.desc }),
        h('p', { class: 'small', text: 'Rien de ' + CO.PLANETS[k - 1].the + ' n’existe ici : ni convoyeurs, ni poteaux, ni tuyaux, ni machines, ni recherches. Ton argent et tes ouvriers t’ont suivi ; l’usine de ' + CO.PLANETS[k - 1].the + ' est en pause et reprend à ton retour (flèche ◀ au-dessus de l’image).' }),
        h('p', { class: 'small', text: 'Le réseau quantique : les Tubes quantiques qui se touchent forment un réseau, et tout bâtiment qui touche un tube y est relié. Pointe la flèche d’une foreuse ou d’une machine sur un tube : sa production entre dans le réseau, qui l’apporte seul aux machines qui en ont besoin, au laboratoire et au Spatioport. Un réseau fait ' + CO.tubes.BASE + ' transferts/s ; les Accélérateurs de flux en ajoutent, les Silos gardent le surplus, les Relais quantiques relient deux réseaux au loin.' }),
        h('p', { class: 'small', text: 'L’énergie voyage en faisceaux de lumière : le Spatioport en envoie un par côté, les générateurs et les accumulateurs dans le sens de leur flèche, sur 24 cases. Tout ce qu’un faisceau traverse est alimenté ; un Prisme le fait tourner, un Diffracteur le divise. Aligne tes machines sur les faisceaux.' }),
        h('p', { class: 'small', text: 'Les liquides se mettent en cartouches (extracteurs posés sur les lacs). Les jours sont courts : la nuit, les collecteurs photoniques s’éteignent, les accumulateurs prennent le relais.' }),
        h('p', { class: 'small', text: 'Pour commencer : des tubes depuis le Spatioport, ' + BUILDINGS[Q.drill].name + ' sur un gisement (flèche vers un tube), ' + BUILDINGS[Q.smelter].name + ' contre le réseau, le tout dans un faisceau du Spatioport (ou d’un prisme) ; puis ' + BUILDINGS[Q.gen].name + ' quand le courant manque. Objectif : ' + Q.phases.length + ' étapes ' + Q.goalOf + '.' })),
        [{ label: 'C’est parti !', primary: true }]);
      UI.modalAnim = { cv: cv, phase: 0, planet: k };
    }); }, 200);
  });

  // ------------------------------------------------------------ land purchase
  /** Confirmation dialog to buy plot `p` (or a toast explaining why it cannot be bought). */
  UI.askBuyPlot = function (p) {
    if (UI.modalOpen()) return;
    const st = CO.state, price = CO.landPrice();
    if (!CO.plotBuyable(p)) { CO.emit('toast', 'Ce terrain est hors d’atteinte : achète d’abord une parcelle qui touche le tien.', 'warn'); return; }
    const raw = CO.plotOre(p), ore = {}, r = CO.plotRect(p), w = r.x1 - r.x0 + 1, hh = r.y1 - r.y0 + 1;
    Object.keys(raw).sort(function (a, b) { return raw[b] - raw[a]; }).forEach(function (k) { ore[k] = raw[k]; });
    const body = h('div', null,
      h('p', { text: 'Parcelle de ' + w + '×' + hh + ' cases. Une fois achetée, tu peux y construire.' }),
      section('Gisements (cases)', stockChips(ore)),
      h('p', { class: 'small', text: 'Prix : ' + CO.fmt(price) + ' ¢ · tu as ' + CO.fmt(Math.floor(st.money)) + ' ¢. La parcelle suivante coûtera ' + CO.fmt(CO.landPrice(st.landBought + 1)) + ' ¢.' }));
    const can = st.money >= price;
    if (!can) body.appendChild(h('p', { class: 'small', style: 'color:var(--bad)', text: 'Il te manque ' + CO.fmt(Math.ceil(price - st.money)) + ' ¢.' }));
    openModal('Acheter ce terrain ?', body, can ? [{ label: 'Annuler' }, { label: 'Acheter · ' + CO.fmt(price) + ' ¢', primary: true, run: function () {
      const err = CO.buyPlot(p);
      if (err) { CO.emit('toast', err + '.', 'warn'); return; }
      CO.emit('toast', 'Terrain acheté pour ' + CO.fmt(price) + ' ¢. Prochain : ' + CO.fmt(CO.landPrice()) + ' ¢.', 'good');
      CO.save.save();
    } }] : [{ label: 'Fermer' }]);
  };

  function depthOf(id, memo) {
    if (memo[id] != null) return memo[id];
    let d = 0; TECHS[id].req.forEach(function (r) { d = Math.max(d, depthOf(r, memo) + 1); });
    return (memo[id] = d);
  }
  function unlocksText(id) {
    const out = [];
    CO.BUILD_ORDER.forEach(function (b) { if (BUILDINGS[b].tech === id) out.push(BUILDINGS[b].name); });
    for (const r in RECIPES) if (RECIPES[r].tech === id && itemName(CO.recOut(RECIPES[r]))) out.push('recette : ' + itemName(CO.recOut(RECIPES[r])));
    return out.join(', ');
  }
  /** Lab reserve chips (items delivered ahead for research not started yet). */
  function bankBlock() {
    const bank = CO.state.researchBank;
    if (!Object.keys(bank).length) return null;
    return h('div', { class: 'icard flat bank' },
      h('div', { class: 'small', text: 'Réserve des laboratoires : objets livrés d’avance, utilisés dès qu’une recherche qui les demande démarre.' }),
      stockChips(bank));
  }
  function queueBlock() {
    const st = CO.state;
    if (!st.researchQueue.length) return null;
    const box = h('div', { class: 'icard flat queue' }, h('div', { class: 'small', text: 'File d’attente : la suivante démarre seule quand la recherche en cours se termine.' }));
    if (st.research) {
      const cost = TECHS[st.research].cost;
      let have = 0, need = 0;
      for (const k in cost) { need += cost[k]; have += Math.min(cost[k], st.researchProg[k] || 0); }
      box.appendChild(h('div', { class: 'qrow cur' }, h('span', { class: 'qn', text: '▶' }), h('span', { class: 'qname', text: TECHS[st.research].name }),
        h('b', { text: Math.floor(have / need * 100) + ' %' })));
    }
    st.researchQueue.forEach(function (id, i) {
      box.appendChild(h('div', { class: 'qrow' }, h('span', { class: 'qn', text: String(i + 1) }), h('span', { class: 'qname', text: TECHS[id].name }),
        h('button', { class: 'btn small', 'data-tip': 'Retirer de la file', text: '✖', onclick: function () { CO.unqueueResearch(id); } })));
    });
    return box;
  }
  function renderResearch(body) {
    const st = CO.state, memo = {};
    let labs = 0; CO.world.list.forEach(function (b) { if (b.kind === 'lab') labs++; });
    const labType = CO.BUILD_ORDER.filter(function (t) { return BUILDINGS[t].kind === 'lab'; })[0], labName = labType ? BUILDINGS[labType].name : 'Laboratoire';
    const tr = CO.planet().transport;
    if (!labs) body.appendChild(h('p', { class: 'note', text: tr === 'walkers' ? 'Construis une ' + labName + ' (palette, « Autres ») : les transporteurs lui apporteront les objets demandés par la recherche active.'
      : tr === 'tubes' ? 'Construis un ' + labName + ' (palette, « Autres ») contre le réseau quantique : il recevra les objets demandés par la recherche active.'
      : tr === 'slides' ? 'Construis un ' + labName + ' (palette, « Autres ») et amène-lui, par glissière, les objets demandés par la recherche active.'
      : 'Construis un Laboratoire (palette, « Autres ») et amène-lui, par convoyeur, les objets demandés par la recherche active.' }));
    else if (!st.research) body.appendChild(h('p', { class: 'note', text: 'Choisis une recherche : ' + (tr === 'walkers' ? 'les transporteurs apporteront à ta ' + labName + ' les objets demandés.' : 'tes laboratoires consommeront les objets demandés.') + ' Ce qui servira plus tard est mis en réserve.' }));
    if (st.planet > 0) body.appendChild(h('p', { class: 'small', text: 'Recherches de ' + CO.planet().name + ', avec ses propres objets. Ce que tu as appris sur ' + CO.PLANETS[0].the + ' reste acquis.' }));
    const qb = queueBlock(), bb = bankBlock();
    if (qb) body.appendChild(qb);
    if (bb) body.appendChild(bb);
    const ids = Object.keys(TECHS).filter(function (id) { return CO.onPlanet(TECHS[id]); }).sort(function (a, b) { return depthOf(a, memo) - depthOf(b, memo); });
    let lastDepth = -1;
    ids.forEach(function (id) {
      const t = TECHS[id], d = memo[id];
      if (d !== lastDepth) { lastDepth = d; body.appendChild(h('div', { class: 'tier', text: 'Niveau ' + (d + 1) })); }
      const done = !!st.tech[id], active = st.research === id, avail = CO.isTechAvailable(id);
      const qi = st.researchQueue.indexOf(id), queued = qi >= 0;
      const card = h('div', { class: 'tech' + (done ? ' done' : active ? ' active' : queued ? ' queued' : !avail ? ' locked' : '') });
      card.appendChild(h('div', { class: 'tech-top' }, h('b', { text: t.name }),
        done ? h('span', { class: 'badge', text: '✔ Terminée' }) : active ? h('span', { class: 'badge gold', text: 'En cours' }) : queued ? h('span', { class: 'badge gold', text: 'File n° ' + (qi + 1) }) : null));
      card.appendChild(h('div', { class: 'small', text: t.desc }));
      const u = unlocksText(id);
      if (u) card.appendChild(h('div', { class: 'small unl', text: 'Débloque : ' + u }));
      if (!done) card.appendChild(costRow(t.cost, active ? st.researchProg : st.researchBank));
      if (!done && !avail) card.appendChild(h('div', { class: 'lock', text: 'Requiert : ' + t.req.filter(function (r) { return !st.tech[r]; }).map(function (r) { return TECHS[r].name; }).join(', ') }));
      if (!done) {
        let btn = null;
        if (active) btn = h('button', { class: 'btn small', text: 'Annuler la recherche', 'data-tip': 'Annuler la recherche|Les objets déjà livrés retournent dans la réserve.', onclick: function () { CO.setResearch(null); CO.startNextResearch(); } });
        else if (queued) btn = h('button', { class: 'btn small', text: 'Retirer de la file', onclick: function () { CO.unqueueResearch(id); } });
        else if (avail && !st.research) btn = h('button', { class: 'btn small primary', text: 'Rechercher', onclick: function () { CO.setResearch(id); } });
        else if (CO.canQueue(id)) btn = h('button', { class: 'btn small primary', text: '+ File d’attente', 'data-tip': 'File d’attente|Démarrera automatiquement après les recherches qui la précèdent.', onclick: function () { CO.queueResearch(id); } });
        if (btn) card.appendChild(btn);
        if (avail && st.research && !queued && !active) card.appendChild(h('button', { class: 'btn small', text: 'Commencer maintenant', 'data-tip': 'Commencer maintenant|Met en pause la recherche en cours (ses objets vont dans la réserve).', onclick: function () { CO.setResearch(id); } }));
      }
      body.appendChild(card);
    });
  }

  function fmtRpm(x) { return x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace('.', ','); }
  // ---- production curves
  let histRes = 1;                                  // curve window: index in CO.sim.HIST (10 min by default)
  const openCurves = {};                            // items whose curve is unfolded (kept across re-renders)
  const CHART_W = 300, CHART_H = 70, CHART_S = 2;   // CSS size of a chart; drawn at 2× to stay sharp
  /** Line chart of per-minute series (oldest first, the last sample is "now") over the chosen window. */
  function chart(series, colors, unit) {
    const cv = h('canvas', { class: 'chart', width: CHART_W * CHART_S, height: CHART_H * CHART_S });
    const g = cv.getContext('2d'), W = CHART_W, Hh = CHART_H, top = 12, bot = Hh - 13, slots = 59;
    g.scale(CHART_S, CHART_S);
    g.fillStyle = '#101014'; g.fillRect(0, 0, W, Hh);
    g.fillStyle = '#26262d';
    for (let i = 0; i <= 3; i++) g.fillRect(0, Math.round(top + i * (bot - top) / 3), W, 1);
    g.font = '10px Consolas, "Courier New", monospace'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#9a9aa8';
    g.textAlign = 'left'; g.fillText('−' + CO.sim.HIST[histRes].label, 3, Hh - 2);
    g.textAlign = 'right'; g.fillText('maintenant', W - 3, Hh - 2);
    const n = series[0].length;
    if (n < 2) { g.textAlign = 'center'; g.fillText('Pas encore de données', W / 2, (top + bot) / 2 + 4); return cv; }
    let max = 0;
    series.forEach(function (sr) { sr.forEach(function (v) { if (v > max) max = v; }); });
    const scale = max > 0 ? max * 1.1 : 1;
    const X = function (i) { return W - 1 - (n - 1 - i) * (W - 2) / slots; };
    const Y = function (v) { return bot - v / scale * (bot - top); };
    series.forEach(function (sr, k) {
      if (k === 0) {                                // soft area under the first series
        g.globalAlpha = 0.18; g.fillStyle = colors[0];
        g.beginPath(); g.moveTo(X(0), bot);
        for (let i = 0; i < n; i++) g.lineTo(X(i), Y(sr[i]));
        g.lineTo(X(n - 1), bot); g.closePath(); g.fill(); g.globalAlpha = 1;
      }
      g.strokeStyle = colors[k]; g.lineWidth = 1.5; g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i < n; i++) { if (i) g.lineTo(X(i), Y(sr[i])); else g.moveTo(X(i), Y(sr[i])); }
      g.stroke();
    });
    g.fillStyle = '#ececf0'; g.textAlign = 'left';
    g.fillText(fmtRpm(max) + (unit || ' /min'), 3, 10);
    return cv;
  }
  /** Machines grouped by recipe (drills by ore): how many work, wait or are blocked, and what they lack. */
  function machineGroups() {
    const groups = {}, order = [];
    CO.world.list.forEach(function (b) {
      let key, item;
      if (b.kind === 'drill') { if (!b.ore) return; key = 'd:' + b.ore; item = b.ore; }
      else if (b.kind === 'machine') { if (!b.recipe) { key = 'none'; item = null; } else { key = 'm:' + b.recipe; item = CO.recOut(RECIPES[b.recipe]); } }
      else return;
      let g = groups[key];
      if (!g) { g = groups[key] = { item: item, drill: b.kind === 'drill', n: 0, work: 0, idle: 0, blocked: 0, off: 0, miss: {} }; order.push(key); }
      g.n++;
      if (key === 'none') return;
      if (b.status === 'work' || b.status === 'heat') g.work++; else if (b.status === 'blocked') g.blocked++; else if (b.status === 'nopower') g.off++;
      else {
        g.idle++;
        if (b.status === 'day' || b.kind === 'drill') return;   // a crystalliser waiting for the night, an extractor: they lack nothing
        const rec = RECIPES[b.recipe];
        for (const k in rec.in) if ((b.inBuf[k] || 0) < rec.in[k]) g.miss[k] = (g.miss[k] || 0) + 1;
        if (rec.cat && !(b.wear > 0) && !((b.inBuf[rec.cat] || 0) >= 1)) g.miss[rec.cat] = (g.miss[rec.cat] || 0) + 1;
        if (rec.fin) for (const k in rec.fin) if (CO.fluid.amount(b, k) < rec.fin[k]) g.miss[k] = (g.miss[k] || 0) + 1;
      }
    });
    return order.map(function (k) { return groups[k]; });
  }
  function renderStats(body) {
    const st = CO.state;
    body.appendChild(h('p', { class: 'small', text: 'Cadences mesurées sur la dernière minute. Si un objet est plus utilisé que produit (en rouge), ses machines clientes vont manquer : ajoute des producteurs. Clique sur un objet pour voir sa courbe.' }));
    const seg = h('div', { class: 'seg', 'data-tip': 'Durée des courbes|L’historique repart de zéro quand la page est rechargée' }, h('span', { text: 'Courbes sur' }));
    CO.sim.HIST.forEach(function (w, i) {
      seg.appendChild(h('button', { class: 'btn small' + (i === histRes ? ' primary' : ''), text: w.label, onclick: function () { histRes = i; renderSide(true); } }));
    });
    body.appendChild(seg);
    body.appendChild(h('div', { class: 'stat-money' }, h('span', { text: 'Revenus' }), h('b', { text: '+' + CO.fmt(CO.sim.moneyPerMin()) + ' ¢/min' })));
    body.appendChild(chart([CO.sim.history(histRes, 'm')], ['#ffd37f']));
    if (!CO.colony.active()) {
      body.appendChild(h('div', { class: 'stat-money' }, h('span', { text: 'Énergie' }),
        h('b', { style: CO.power.demand > CO.power.supply ? 'color:#ffb347' : '', text: CO.fmt(Math.round(CO.power.demand)) + ' / ' + CO.fmt(Math.round(CO.power.supply)) + ' kW' })));
      body.appendChild(chart([CO.sim.history(histRes, 'ps'), CO.sim.history(histRes, 'pd')], ['#84f491', '#ffb347'], ' kW'));
      body.appendChild(h('div', { class: 'legend' }, h('span', { class: 'lg-p', text: '— production' }), h('span', { class: 'lg-u', text: '— demande' })));
    }
    let any = false;
    const tbl = h('table', { class: 'stats' }, h('tr', null, h('th', { text: '' }), h('th', { text: 'Objet /min' }),
      h('th', { text: 'Produit', 'data-tip': 'Produit|Sorti des foreuses et des machines, par minute' }), h('th', { text: 'Utilisé', 'data-tip': 'Utilisé|Consommé par les machines, les laboratoires et la station, par minute' }), h('th', { text: 'Vendu', 'data-tip': 'Vendu|Comptoirs de vente et surplus revendu par le Port, par minute' })));
    CO.ITEM_ORDER.forEach(function (id) {
      const tot = st.stats.produced[id] || 0, p = CO.sim.ratePerMin(id), u = CO.sim.usePerMin(id), s = CO.sim.soldPerMin(id);
      if (!tot && !u && !s) return;
      any = true;
      const short = u > p * 1.05 + 0.5;                  // used faster than made: buffers are draining
      const open = !!openCurves[id];
      tbl.appendChild(h('tr', { class: 'srow' + (open ? ' open' : ''), 'data-tip': itemName(id) + '|' + CO.fmt(tot) + ' produits au total|Clique pour ' + (open ? 'replier' : 'voir') + ' la courbe',
        onclick: function () { if (openCurves[id]) delete openCurves[id]; else openCurves[id] = true; renderSide(true); } },
        h('td', null, itemIcon(id, 2)), h('td', { class: 'sname', text: (open ? '▾ ' : '▸ ') + itemName(id) }),
        h('td', { text: fmtRpm(p) }), h('td', { class: short ? 'neg' : u > 0 ? 'pos' : '', text: fmtRpm(u) }), h('td', { class: 'muted', text: fmtRpm(s) })));
      if (open) {
        tbl.appendChild(h('tr', { class: 'scurve' }, h('td', { colspan: 5 },
          chart([CO.sim.history(histRes, 'p', id), CO.sim.history(histRes, 'u', id)], ['#84f491', '#ffb347']),
          h('div', { class: 'legend' }, h('span', { class: 'lg-p', text: '— produit' }), h('span', { class: 'lg-u', text: '— utilisé' }), h('span', { class: 'muted', text: 'par minute' })))));
      }
    });
    body.appendChild(any ? tbl : h('p', { class: 'note', text: 'Rien produit pour l’instant. Pose une ' + BUILDINGS[CO.planet().drill].name + ' sur un gisement !' }));

    const groups = machineGroups();
    if (!groups.length) return;
    body.appendChild(h('div', { class: 'tier', text: 'Machines par recette' }));
    const list = h('div', { class: 'mgroups' });
    groups.forEach(function (g) {
      const head = g.item ? h('span', { class: 'mg-name' }, itemIcon(g.item, 2), h('span', { text: (g.drill ? (CO.colony.active() ? 'Récolte · ' : 'Foreuses · ') : '') + itemName(g.item) }))
        : h('span', { class: 'mg-name' }, h('span', { class: 'qmark', text: '?' }), h('span', { text: 'Sans recette' }));
      const counts = h('span', { class: 'mg-counts', 'data-tip': 'État des machines|En production · en attente de matières · sortie bloquée' },
        h('b', { text: '×' + g.n }),
        g.item ? h('span', { class: 'c good' }, h('i', { class: 'dot good' }), String(g.work)) : null,
        g.item ? h('span', { class: 'c warn' }, h('i', { class: 'dot warn' }), String(g.idle)) : null,
        g.item ? h('span', { class: 'c bad' }, h('i', { class: 'dot bad' }), String(g.blocked)) : null,
        g.off ? h('span', { class: 'c off', 'data-tip': CO.colony.active() ? 'Sans équipe|Ces bâtiments attendent leurs producteurs' : CO.planet().grid === 'beams' ? 'Sans énergie|Aucun faisceau d’énergie ne les traverse' : 'Sans courant|Ces machines attendent de l’électricité' }, h('i', { class: 'dot off' }), String(g.off)) : null);
      const row = h('div', { class: 'mgroup' }, head, counts);
      const miss = Object.keys(g.miss);
      if (miss.length) {
        const m = h('div', { class: 'mg-miss' }, h('span', { text: 'Manque :' }));
        miss.forEach(function (k) { m.appendChild(h('span', { class: 'chip2', 'data-item': k }, itemIcon(k, 2), h('b', { text: '×' + g.miss[k] }))); });
        row.appendChild(m);
      }
      if (g.blocked) row.appendChild(h('div', { class: 'mg-miss bad', text: g.blocked + ' bloquée(s) : leur production ne sort pas (sortie non reliée ou ligne saturée).' }));
      list.appendChild(row);
    });
    body.appendChild(list);
  }

  // ------------------------------------------------------------ info panel
  let live = null;   // {b, bar, pct}: progress bar updated every frame without re-rendering the panel

  // Exact-looking numbers: research bonuses give values like 0,3125/s or 4,57 s, so keep a few decimals.
  function fmtNum(x, digits) { return x.toLocaleString('fr-FR', { maximumFractionDigits: digits }); }
  // rates are binary fractions (n/128 at worst): 7 decimals are exact. Production rates also show the
  // time one item takes ("0,75/s (1 en 1,33 s)"); `plain` leaves it out for throughputs (catapults).
  // Non-breaking spaces inside the brackets: a narrow box wraps the time as a whole onto the next line.
  function fmtRate(x, plain) { return fmtNum(x, 7) + '/s' + (plain || !(x > 0) ? '' : ' (1 en ' + fmtNum(1 / x, 2) + ' s)'); }
  function fmtTime(t) { return fmtNum(t, 2) + ' s'; }
  function oreLabel(ore) {
    const id = CO.ORE_IDS[ore];
    return ITEMS[id].place || 'Gisement : ' + itemName(id);
  }
  function pill(cls, text) { return h('span', { class: 'pill ' + cls }, h('i'), text); }
  /**
   * What `rate` items/s of an extracted `item` are worth: water and food feed residents on Sylve; otherwise how
   * many of the first workshop of that planet using it they keep busy. Null when nothing uses it.
   */
  function feeds(item, rate, planet) {
    if (planet === 2 && (item === 'water_pail' || (ITEMS[item] && ITEMS[item].food)))
      return [item === 'water_pail' ? 'Abreuve' : 'Nourrit', fmtNum(rate * 60, 1) + ' habitant(s) (un repas par minute)'];
    for (const id in RECIPES) {
      const r = RECIPES[id], m = BUILDINGS[r.machine];
      if (!m || (m.planet || 0) !== planet || !r.in[item]) continue;
      const out = CO.recOut(r), use = CO.machineRate(r, out) * r.in[item] / (r.out[out] || (r.fout || {})[out] || 1);
      if (use > 0) return ['Alimente', fmtNum(rate / use, 2) + ' × ' + m.name + ' (' + itemName(out).toLowerCase() + ')'];
    }
    return null;
  }

  function statusPill(b) {
    if (b.site && CO.colony.active()) {
      if (!b.site.paid) return pill('info', 'Fantôme : attend des crédits');
      const on = CO.porters.buildersOn(b), pct = Math.round(CO.porters.delivered(b) * 100), mat = pct < 100 ? ' · matériaux ' + pct + ' %' : '';
      if (on) return pill('good', 'En construction' + (on > 1 ? ' (' + on + ')' : '') + mat);
      if (CO.porters.ready(b) || CO.porters.workLeft(b) > 1e-3) return pill('warn', 'Attend un constructeur' + mat);
      return pill('warn', 'Attend ses matériaux · ' + pct + ' %');
    }
    if (b.paused) return pill('info', 'En pause');
    if (!b.site && b.def.crew && b.status === 'nopower') return pill('off', 'Pas d’équipe');
    if (b.kind === 's_house') return b.sat >= 0.9 ? pill('good', b.res + ' / ' + b.def.beds + ' habitants') : pill('warn', b.res + ' / ' + b.def.beds + ' · faim ou soif');
    if (b.kind === 's_store') return pill('info', b.q.length + ' / ' + b.def.capacity);
    if (b.kind === 's_road') return pill('info', 'Marche ×' + b.def.walk);
    if (b.site && !b.site.paid) return pill('info', 'Fantôme : attend des crédits');
    if (b.site) return b.site.w ? pill('info', 'En construction') : pill('warn', 'Attend un ouvrier');
    if (!b.paused && b.toowarm) return pill('bad', 'Trop chaud pour une machine froide');
    if (!b.paused && b.noheat && b.wants !== false) return pill('off', b.hnet ? 'Chaleur insuffisante' : 'Pas de chaleur');
    if (CO.render.noPower(b)) return pill('off', b.net ? 'Réseau sans puissance' : 'Pas de courant');
    if (b.kind === 'belt' && b.melted) return pill('bad', 'Fondue : trop près d’une machine chaude');
    if (b.kind === 'belt' && b.def.lift && b.nosteam) return pill('warn', 'Sans vapeur : ne monte pas');
    if (b.kind === 'belt' && b.def.planet === 3 && !b.site && b.items.length && b.items[0].p >= 1 && beltStuck(b)) return pill('warn', 'Arrêtée : ' + itemName(b.items[0].t).toLowerCase() + ' attend au bout');
    if (b.kind === 'machine' && b.gasFull && b.status === 'blocked') return CO.fluid.hasNet(b, b.gasFull) ? pill('bad', 'Plein : ' + itemName(b.gasFull).toLowerCase()) : pill('bad', ((b.fnets || []).some(function (n) { return !n.only; }) ? 'Sans débouché : ' : 'Pas de tuyau : ') + itemName(b.gasFull).toLowerCase());
    switch (b.kind) {
      case 'heat_src':
        if (b.def.vent && !b.n) return pill('bad', 'Hors fumerolle');
        if (b.def.gas && b.status === 'spare') return pill('info', 'Laisse l’hydrogène aux machines');
        if (b.def.gas) return b.status === 'work' ? pill('good', 'Brûle l’hydrogène · ' + b.def.heatGen + ' unités') : pill('warn', (b.fnets || []).length ? 'Attend de l’hydrogène' : 'Pas d’hydrogène');
        if (b.status === 'nofuel') return pill('bad', 'Plus de ' + itemName(b.def.fuel).toLowerCase());
        return b.status === 'work' ? pill('good', 'Chauffe · ' + Math.round(CO.boree.heatOf(b)) + ' unités') : pill('info', 'Prêt (aucune demande)');
      case 'heatpipe': {
        const n = b.hnet;
        if (b.def.under && !world().mate(b)) return pill('bad', 'Sans autre bout');
        return !n ? pill('info', 'Isolé') : pill(n.sat >= 1 ? 'good' : n.sat > 0 ? 'warn' : 'bad', 'Chaleur ' + Math.round(n.demand) + ' / ' + Math.round(n.supply));
      }
      case 'rail': return pill('info', 'Voie');
      case 'tunnel_in': case 'tunnel_out':
        if (!b.def.jump) break;
        if (b.kind === 'tunnel_out') return CO.boree.rampInto(b) ? pill('good', 'Reliée à un tremplin') : pill('bad', 'Aucun tremplin');
        if (!CO.sim.findExit(b)) return pill('bad', 'Aucune réception');
        return CO.sim.findExit(b).site ? pill('warn', 'Réception en construction')
          : b.items.length && b.items[0].p >= 1 && CO.sim.findExit(b).items.length && CO.sim.findExit(b).items[0].p >= 1 ? pill('bad', 'Réception pleine') : pill('good', 'Relié');
      case 'generator':
        if (b.def.light && CO.daylight() <= 0) return pill('info', 'Nuit : à l’arrêt');
        if (b.def.steam && b.status === 'nosteam') return pill('bad', 'Plus de vapeur');
        if (!b.def.fuel) return b.status === 'work' ? pill('good', 'Produit') : pill('info', 'Prête (aucune demande)');
        return b.status === 'work' ? pill('good', 'Brûle : ' + itemName(b.def.fuel).toLowerCase()) : b.status === 'nofuel' ? pill('bad', 'Plus de ' + itemName(b.def.fuel).toLowerCase())
          : b.status === 'nowater' ? pill('bad', 'Manque : ' + itemName(b.def.cool || 'water').toLowerCase()) : pill('info', 'En veille (aucune demande)');
      case 'launch_pad':
        if (b.phase === 'flight') return pill('good', 'Décollage');
        if (b.phase === 'build') return pill('good', 'Assemblage de la fusée');
        return pill(b.parts >= b.def.parts && b.payload ? 'warn' : 'info', 'Modules ' + b.parts + ' / ' + b.def.parts + (b.payload ? ' · ' + itemName(b.payload) : ' · sans charge'));
      case 'drone_hub': {
        if (b.status === 'storm') return pill('warn', 'Tempête : à l’arrêt');
        const fly = (b.drones || []).filter(function (d) { return d.state !== 'idle'; }).length;
        return fly ? pill('good', fly + ' drone(s) en vol') : pill('info', 'Drones au repos');
      }
      case 'drone_provider': return pill('info', b.q.length + ' / ' + b.def.capacity);
      case 'drone_requester':
        return b.filter ? pill('info', 'Demande : ' + itemName(b.filter) + ' (' + b.q.length + ' / ' + b.def.want + ')') : pill('warn', 'Objet à choisir');
      case 'pump':
        if (!b.n) return pill('bad', 'Hors ' + ITEMS[b.def.fluid].place.toLowerCase());
        return b.status === 'nopipe' ? pill('warn', b.fnets && b.fnets.length ? 'Sans débouché' : 'Aucun tuyau') : b.status === 'blocked' ? pill('bad', 'Tuyaux pleins') : pill('good', 'Pompe');
      case 'pipe': case 'fluid_tank': {
        const n = b.fnet;
        if (b.def.under && !world().mate(b)) return pill('bad', 'Sans autre bout');
        const fl = n ? CO.fluid.contents(n) : [];
        return fl.length ? pill('info', fl.slice(0, 2).map(function (e) { return itemName(e[0]) + ' ' + Math.round(e[1] / n.cap * 100) + ' %'; }).join(' · ') + (fl.length > 2 ? ' · +' + (fl.length - 2) : '')) : pill('info', 'Vide');
      }
      case 'ktube': {
        const n = b.knet;
        return !n ? pill('info', 'Isolé') : n.full ? pill('bad', 'Réseau saturé') : pill(n.flow > 0.05 ? 'good' : 'info', fmtNum(n.flow, 1) + ' / ' + fmtNum(n.rate, 1) + ' transferts/s');
      }
      case 'ksilo': return pill('info', b.q.length + ' / ' + b.def.capacity);
      case 'kbooster': return pill('good', '+' + fmtNum(b.def.rate * (b.pw || 0), 1) + ' transferts/s');
      case 'krelay': return CO.tubes.relayTarget(b) ? pill('good', 'Relié') : pill('warn', b.target ? 'Cible introuvable' : 'Aucune liaison');
      case 'kaccu': {
        const pct = Math.round(b.charge / b.def.capacity * 100) + ' %';
        return b.mode === 'charge' ? pill('good', 'Se charge · ' + pct) : b.mode === 'discharge' ? pill('warn', 'Se décharge · ' + pct) : pill('info', pct);
      }
      case 'pole': return b.net ? pill(b.net.sat >= 1 ? 'good' : b.net.sat > 0 ? 'warn' : 'bad', 'Réseau ' + Math.round(b.net.sat * 100) + ' %') : pill('info', 'Isolé');
      case 'machine': {
        if (!b.recipe) return pill('warn', b.def.mode === 'kiln' ? 'Attend du minerai' : 'Recette à choisir');
        const rec = RECIPES[b.recipe];
        if (b.def.mode === 'kiln') {
          const ore = Object.keys(rec.in)[0], n = b.inBuf[ore] || 0;
          return b.status === 'heat' ? pill('warn', 'Chauffe · ' + Math.round(b.heat) + '° / ' + CO.fmt(rec.temp) + '°')
            : b.status === 'work' ? pill('good', 'Cuisson · fournée de ' + b.batchN) : b.status === 'blocked' ? pill('bad', 'Sortie bloquée')
            : b.status === 'fill' ? pill('warn', 'Remplissage · ' + n + ' / ' + b.def.batch) : pill('warn', 'Attend du minerai');
        }
        if (b.def.mode === 'grower') {
          const n = (b.slots || []).length;
          return b.status === 'work' ? pill('good', n + ' cristal(aux) poussent') : b.status === 'day' ? pill('info', 'Jour : ' + n + ' cristal(aux) en sommeil')
            : b.status === 'blocked' ? pill('bad', 'Sortie bloquée') : pill('warn', 'Attend des matières');
        }
        if (rec.cat && !(b.wear > 0) && !((b.inBuf[rec.cat] || 0) >= 1) && b.status !== 'work') return pill('bad', 'Plus de catalyseur');
      }
        return b.status === 'work' ? pill('good', 'En production') : b.status === 'blocked' ? pill('bad', CO.colony.active() ? 'Réserve pleine' : 'Sortie bloquée') : pill('warn', 'Attend des matières');
      case 'drill':
        if (!b.ore) return pill('bad', 'Hors gisement');
        return b.status === 'blocked' ? pill('bad', CO.colony.active() ? 'Réserve pleine' : 'Sortie bloquée') : pill('good', 'Extraction');
      case 'lab': return CO.state.research ? pill('good', 'Recherche en cours') : pill('warn', 'Aucune recherche (mise en réserve)');
      case 'driver': {
        const tg = CO.sim.driverTarget(b);
        if (b.target && !tg) return pill('bad', b.def.rail ? 'Pas de voie jusqu’à la cible' : 'Cible introuvable');
        if (tg && b.status === 'storm') return pill('warn', 'Tempête : à l’arrêt');
        if (tg && b.status === 'nogas') return pill('bad', 'Manque : ' + Object.keys(b.def.gas).map(function (k) { return itemName(k).toLowerCase(); }).join(', '));
        if (tg && b.status === 'hotpath') return pill('bad', 'Trajet au-dessus d’une zone chaude');
        if (tg) return b.status === 'blocked' ? pill('bad', 'Cible pleine') : b.status === 'work' ? pill('good', 'Envoi') : pill('warn', 'Attend des objets');
        return b.q.length ? (b.status === 'blocked' ? pill('bad', 'Sortie bloquée') : pill('good', 'Réception')) : pill('info', 'Réceptrice');
      }
      case 'seller': case 'port': return pill('good', 'Actif');
      case 'chest': return b.def.batch ? pill(b.release ? 'good' : 'info', (b.release ? 'Lâche le lot · ' : 'Remplit le lot · ') + b.q.length + ' / ' + b.def.batch) : pill('info', b.q.length + ' / ' + CO.chestCap(b.def));
      case 'router':
        if (b.def.planet === 3 && b.slot !== null && b.timer > 2) return pill('bad', 'Bloqué : ' + itemName(b.slot).toLowerCase() + ' ne sort pas');
        if (b.def.route === 'weight') return pill('info', 'Lourds devant, légers sur les côtés');
        switch (b.def.route || (b.type === 'b_split' ? 'splitter' : b.type)) {
          case 'splitter': return pill('info', b.filter ? 'Filtré' : 'Équitable');
          case 'overflow': return pill('info', 'Devant d’abord');
          case 'underflow': return pill('info', 'Côtés d’abord');
          case 'sorter_inv': return b.filter ? pill('info', 'Trie : ' + itemName(b.filter)) : pill('warn', 'Aucun filtre : tout va tout droit');
          default: return pill('info', 'Fusion');
        }
      case 'junction': return pill('info', 'Croisement');
      case 'unloader':
        return b.status === 'work' ? pill('good', 'Extrait' + (b.filter ? ' : ' + itemName(b.filter) : ''))
          : b.status === 'blocked' ? pill('bad', 'Sortie bloquée') : pill('warn', 'Rien à extraire');
      case 'kprism': case 'ksplit':
        return !b.net ? pill('warn', 'Aucun faisceau') : pill(b.net.sat >= 0.999 ? 'good' : b.net.sat > 0 ? 'warn' : 'bad', 'Faisceau · ' + Math.round(b.net.sat * 100) + ' %');
      default: return b.items ? pill('info', b.items.length + ' objet(s)') : pill('info', b.def.name);
    }
  }
  /** Help for what is special about Borée (heat, cold, ice, steam, storms, lines), or ''. */
  /** How a router type behaves: its def.route, or its own type for the Terre's (Borée's répartiteur = a splitter). */
  function routeOf(type) { const d = BUILDINGS[type]; return d.kind !== 'router' ? null : d.route || (type === 'b_split' ? 'splitter' : type); }
  function boreeHelp(b) {
    const d = b.def;
    if (b.toowarm) return 'Machine froide trop près d’une source de chaleur : aucune machine chaude (fours, chaudières, captages, brûleurs) à moins de 2 cases (3 pour le four à arc). Les zones chaudes s’affichent en rouge et orange autour du bâtiment sélectionné.';
    if (b.noheat && !b.paused) return b.hnet ? 'Le réseau de chaleur n’en donne pas assez (' + Math.round(b.hnet.supply) + ' pour ' + Math.round(b.hnet.demand) + ' demandées) : ajoute un captage de fumerolle ou un brûleur à clathrate sur ses caloducs.'
      : 'Aucune chaleur : relie-le par des caloducs à un captage de fumerolle ou à un brûleur à clathrate, ou colle-le à une machine déjà chauffée.';
    if (b.kind === 'belt' && b.melted) return 'Cette glissière fond : elle longe une machine chaude (collée à elle, ou à 2 cases du four à arc) sans y entrer ni partir de sa sortie. Éloigne-la, fais-la entrer dans la machine, ou pose une glissière isolée.';
    if (b.kind === 'belt' && d.lift && b.nosteam) return 'Il lui faut de la vapeur pour monter (' + fmtNum(d.steam, 1) + '/s, rien à plat) : mène le bout d’un tuyau rempli par une chaudière contre lui, ou contre n’importe quel monte-charge ou noria collé à lui (la vapeur passe de l’un à l’autre).';
    if (b.kind === 'router' && b.slot !== null && b.timer > 2) return routerStuck(b);
    if (b.kind === 'belt' && (d.slide || d.lift) && b.items.length && b.items[0].p >= 0.95) {
      const t = world().at(b.x + CO.DX[b.dir], b.y + CO.DY[b.dir]);
      if (t && CO.boree.level(t.x, t.y) > CO.boree.level(b.x, b.y)) return 'Les objets ne montent pas tout seuls : pour passer au niveau du dessus, il faut un monte-charge ou une noria.';
      if (t && t.kind === 'belt' && ITEMS[b.items[0].t].heavy && !CO.boree.beltTakes(t, b.items[0].t)) return 'Un objet lourd ne passe pas ici : ' + (t.def.lightOnly ? 'la noria ne prend que les objets légers (prends un monte-charge).' : 'sur un lac gelé, il casserait la glace : pose une glissière renforcée.');
    }
    if (b.kind === 'tunnel_in' && d.jump) {
      const ex = CO.sim.findExit(b), why = ex ? '' : CO.boree.rampWhy(b);
      if (ex && !ex.site && b.items.length && b.items[0].p >= 1 && ex.items.length && ex.items[0].p >= 1) return 'La réception est pleine : relie sa flèche à une glissière, au même niveau ou plus bas.';
      if (why === 'high') return 'Sa réception est plus haute que lui : un tremplin saute à plat ou en descendant, jamais en montant (pour monter : monte-charge ou noria).';
      if (why === 'dir') return 'La réception devant lui n’est pas tournée dans le même sens : donne-lui la même flèche que le tremplin (touche R).';
      if (why === 'far') return 'Sa réception est trop loin : 4 cases au plus entre les deux.';
      if (why === 'mid') return 'Un autre tremplin est sur son chemin : la réception doit être le premier tremplin ou la première réception devant lui.';
      if (why) return 'Pose une Réception de tremplin devant lui, dans l’axe et tournée dans le même sens, avec 4 cases au plus entre les deux.';
    }
    if (b.kind === 'tunnel_out' && d.jump && !CO.boree.rampInto(b)) return 'Pose un Tremplin derrière elle, dans l’axe et tourné dans le même sens, avec 4 cases au plus entre les deux, au même niveau ou plus haut.';
    if ((b.kind === 'belt' || b.kind === 'tunnel_out') && b.items.length && b.items[0].p >= 1) { const why = beltStuck(b); if (why) return why; }
    if (b.kind === 'heat_src' && d.vent && !b.n) return 'Il doit couvrir une fumerolle (taches orange sur la glace).';
    if (b.kind === 'heat_src' && d.gas && b.status !== 'work' && (b.fnets || []).some(function (n) { return n.only; })) return 'Reliée à une machine qui rejette de l’hydrogène : elle brûle celui de chaque fournée dès qu’elle sort.';
    if (b.kind === 'heat_src' && b.status === 'spare') return 'Elle ne brûle que le trop-plein : d’autres machines de son tuyau se servent d’hydrogène, elle leur laisse ' + CO.fluid.FLARE_KEEP + ' unités (ou la moitié du tuyau s’il est court). Elle se rallume au-dessus.';
    if (b.kind === 'heat_src' && d.gas && b.status !== 'work') return 'Colle-la contre un électrolyseur (sans tuyau), ou mène le bout d’un tuyau qui vient de lui contre elle (le même tuyau peut porter le chlore) : elle brûle l’hydrogène (6/s) pour qu’il ne s’accumule pas.';
    if (b.kind === 'heat_src' && b.status === 'nofuel') return 'Amène du clathrate par glissière, sur n’importe quel côté (Foreuse à glace sur un gisement de clathrate).';
    if (b.kind === 'heat_src' && b.hnet && !b.hnet.cons.length) return 'Personne ne prend sa chaleur : colle-lui une machine chaude, ou mène des caloducs jusqu’à elles.';
    if (b.kind === 'heatpipe' && !b.hnet) return 'Relie ce caloduc à un captage de fumerolle ou à un brûleur.';
    if (b.kind === 'generator' && b.status === 'nosteam') return 'Il lui faut de la vapeur par tuyau : une chaudière (chauffée) fond la glace en vapeur. Attention, la vapeur se perd dans les longs tuyaux ordinaires.';
    if (b.kind === 'machine' && b.gasFull && b.status === 'blocked') {
      const gaz = b.gasFull === 'hydrogen' ? 'l’hydrogène' : b.gasFull === 'chlorine' ? 'le chlore' : 'la vapeur';
      const how = b.gasFull === 'hydrogen' ? 'colle une Torchère à hydrogène contre lui (sans tuyau), ou mène un tuyau à ce qui s’en sert' : b.gasFull === 'chlorine' ? 'mène le tuyau à une Citerne (2 000 unités), un Neutraliseur ou un Purificateur' : 'mène le tuyau à ce qui s’en sert, ou à une Citerne';
      if (CO.fluid.hasNet(b, b.gasFull)) return 'Il n’y a plus de place pour ' + gaz + ' dans ses tuyaux : ' + how + '. Les autres fluides du tuyau ne le gênent pas, chacun a sa place.';
      if ((b.fnets || []).some(function (n) { return !n.only; })) return 'Ses tuyaux ne mènent ' + gaz + ' à rien qui s’en serve, alors il n’y entre pas (il encombrerait les autres machines) : ' + how + '. Un même tuyau peut porter tous ses gaz.';
      return 'Aucun tuyau pour ' + gaz + ' : trace un tuyau qui part de la machine (un seul tuyau peut porter tous ses gaz). Ou bien ' + how + '.';
    }
    if (b.kind === 'machine' && b.recipe && b.status === 'idle' && RECIPES[b.recipe].fin && RECIPES[b.recipe].fin.brine && CO.fluid.amount(b, 'brine') <= 0 && (b.fnets || []).some(function (n) { return CO.fluid.has(n, 'brine') > 0; }))
      return 'La saumure ne monte pas toute seule : ce bâtiment est plus haut que les puits de son réseau. Pose une vis d’Archimède (un niveau de plus par vis).';
    if (b.kind === 'driver' && CO.sim.lineKind(b)) {
      if (b.status === 'storm') return 'Tempête : rien ne part avant qu’elle soit passée' + (d.cable ? ' (les Piliers anti-tempête gardent le téléphérique en marche).' : '.');
      if (b.status === 'nogas') return 'Chaque départ consomme ' + Object.keys(d.gas).map(function (k) { return d.gas[k] + ' ' + itemName(k).toLowerCase(); }).join(', ') + ', par un tuyau dont un bout le touche.';
      if (b.status === 'hotpath') return 'Le trajet survole une zone chaude : l’hydrogène pourrait s’enflammer. Éloigne les machines chaudes du trajet, change de cible, ou prends un mât à hélium.';
      if (d.rail && b.target && !CO.sim.driverTarget(b)) return 'Il faut une voie de rails continue qui touche les deux gares.';
      if (!b.target) return '« Choisir la cible » ci-dessous, puis clique sur ' + (d.rail ? 'une autre gare reliée par des rails' : d.cable ? 'une autre gare de téléphérique (64 cases au plus)' : d.air ? 'un autre mât (160 cases au plus)' : 'un autre pneumatique (120 cases au plus)') + '. Sans cible, il reçoit et sort les objets par sa flèche.';
    }
    if (b.kind === 'drone_hub' && b.status === 'storm') return 'Les chenillettes attendent la fin de la tempête.';
    if (b.kind === 'seller' && d.dump) return 'Tout ce qui arrive ici tombe dans la crevasse, sans rien rapporter.';
    return '';
  }
  /** Borée: why the item held by a router does not leave. */
  function routerStuck(b) {
    const it = itemName(b.slot), g = CO.sim.routes(b, b.slot), dirs = [].concat.apply([], g), sides = dirs.indexOf(b.dir) < 0, front = dirs.length === 1 && !sides;
    const open = dirs.some(function (k) { return !!world().at(b.x + CO.DX[k], b.y + CO.DY[k]); });
    const where = front ? 'tout droit (sa flèche)' : sides ? 'à gauche ou à droite' : 'devant, à gauche ou à droite';
    return 'Il tient : ' + it + ', qui doit sortir ' + where + ', mais ' + (open ? 'c’est plein, ou ce qui s’y trouve ne le prend pas' : 'il n’y a rien pour le recevoir') + '. Tant qu’il attend, la ligne derrière est arrêtée. '
      + (sides && b.filter ? 'Relie les deux côtés : l’un à la machine, l’autre au Port ou à un Poste de troc pour le surplus.' : front ? 'Vérifie la ligne devant lui.' : 'Vérifie ses sorties.');
  }
  /** Borée: why the first item of a slide that has reached the end does not go on. */
  function beltStuck(b) {
    const it = b.items[0].t, t = world().at(b.x + CO.DX[b.dir], b.y + CO.DY[b.dir]), back = ((t ? t.dir : 0) + 2) & 3;
    if (!t) return 'Il n’y a rien au bout : prolonge la ligne, ou relie-la à un bâtiment.';
    if (t.site) return 'Ce qui est au bout (' + t.def.name + ') n’est pas encore construit.';
    if (CO.boree.level(t.x, t.y) > CO.boree.level(b.x, b.y) && !b.def.lift) return 'Les objets ne montent pas tout seuls : ' + t.def.name.toLowerCase() + ' est plus haut. Il faut un monte-charge ou une noria.';
    if (t.kind === 'belt') return b.dir === back ? 'La case d’après lui fait face : tourne-la.' : null;
    if (t.kind === 'router') return b.dir !== t.dir ? t.def.name + ' : il n’accepte que par l’arrière (le côté opposé à sa flèche). Tourne-le pour que sa flèche aille dans le sens de la ligne.' : null;
    if (t.kind === 'tunnel_out') return b.dir === back ? 'Elle arrive face à la flèche de la réception : entre par l’arrière ou par un côté.' : null;
    if (t.kind === 'machine') {
      if (b.dir === back) return 'Elle arrive par la sortie de ' + t.def.name + ' (sa flèche) : entre par un autre côté.';
      if (!t.recipe) return t.def.name + ' n’a pas de recette : choisis-la dans ses Infos.';
      const rec = RECIPES[t.recipe];
      if (!rec.in[it]) return t.def.name + ' ne prend pas : ' + itemName(it) + '. Sa recette demande ' + Object.keys(rec.in).map(itemName).join(' et ') + '. Retire-le de cette ligne avec un Trieur.';
      return t.def.name + ' a déjà son stock de ' + itemName(it).toLowerCase() + ' : ' + (Object.keys(rec.in).length > 1 ? 'il attend peut-être son autre ingrédient, ou sa sortie est pleine.' : 'sa sortie est pleine, ou il ne tourne pas.');
    }
    if (t.kind === 'driver') return !CO.sim.driverTarget(t) ? t.def.name + ' n’a pas de cible : elle ne charge rien. Choisis sa cible dans Infos.' : t.def.lightOnly && ITEMS[it].heavy ? t.def.name + ' ne prend que les objets légers.' : t.def.name + ' est plein.';
    if (t.kind === 'chest') return b.dir === back ? 'Elle arrive par la sortie de ' + t.def.name + ' (sa flèche) : entre par un autre côté.' : t.def.name + ' est plein.';
    if (t.kind === 'heat_src') return t.def.fuel === it ? t.def.name + ' a déjà sa réserve.' : t.def.name + ' ne prend pas : ' + itemName(it) + '.';
    if (t.kind === 'lab') return 'L’Observatoire n’a pas besoin de : ' + itemName(it) + ' (recherche en cours et réserve pleines, ou pas de courant).';
    if (t.kind === 'seller' || t.kind === 'port' || t.kind === 'tunnel_in' || t.kind === 'junction' || t.kind === 'drone_provider') return null;
    return t.def.name + ' ne prend rien des glissières.';
  }
  function world() { return CO.world; }
  function statusHelp(b) {
    const t = statusHelpRaw(b);
    return CO.planet().relief ? boreeWords(t) : t;
  }
  /** The Terre's help texts speak of conveyors and poles: on Borée they are slides and line relays. */
  function boreeWords(t) {
    return t.replace(/convoyeurs/g, 'glissières').replace(/convoyeur/g, 'glissière').replace(/un glissière/g, 'une glissière').replace(/Un glissière/g, 'Une glissière')
      .replace(/un coffre/g, 'un caveau')
      .replace(/Poteau électrique/g, 'Relais de ligne').replace(/poteaux/g, 'relais de ligne').replace(/Poteaux/g, 'Relais de ligne');
  }
  /** Why a building runs below its full speed: not enough current, or (Borée) not enough heat, and what to add. */
  function shortage(b) {
    if (!(b.pw > 0 && b.pw < 1) || b.wants === false) return '';
    const net = b.def.power && b.net && b.net.sat < 1 ? b.net : null, heat = b.def.heat && b.hnet && b.hnet.sat < 1 ? b.hnet : null, out = [];
    const times = function (missing, each, type) { return Math.max(1, Math.ceil(missing / each)) + ' × ' + BUILDINGS[type].name + ' (' + Math.round(each); };
    if (net) {
      const P = CO.planet(), beams = P.grid === 'beams', miss = net.demand - net.supply, add = times(miss, BUILDINGS[P.gen].gen * (CO.mods.power || 1), P.gen) + ' kW)';
      out.push('Il manque du courant : son réseau produit ' + CO.fmt(Math.round(net.supply)) + ' kW pour ' + CO.fmt(Math.round(net.demand)) + ' demandés.');
      const dry = net.gens.filter(function (g) { return g.status === 'nosteam' || g.status === 'nofuel' || g.status === 'nowater'; }).length;
      if (dry) out.push(dry + ' de ses générateurs ' + (dry > 1 ? 'sont' : 'est') + ' à l’arrêt, faute de ' + (P.relief ? 'vapeur' : 'combustible ou d’eau') + '.');
      let rich = null;
      CO.power.nets.forEach(function (n) { if (n !== net && n.supply - n.demand > (rich ? rich.supply - rich.demand : 0)) rich = n; });
      if (rich && !beams) {
        let d = Infinity;
        rich.nodes.forEach(function (n) { d = Math.min(d, Math.hypot(n.x + n.w / 2 - b.x - b.w / 2, n.y + n.h / 2 - b.y - b.h / 2)); });
        out.push('Un autre réseau a ' + CO.fmt(Math.round(rich.supply - rich.demand)) + ' kW en trop, à ' + Math.round(d) + ' cases d’ici : relie les deux par des poteaux' + (rich.supply - rich.demand < miss ? '.' : ', ou ajoute ' + add + ' ici.'));
      }
      if (!rich || beams || rich.supply - rich.demand < miss) out.push('Ajoute ' + add + ' sur ce réseau.');
    }
    if (heat) {
      const miss = heat.demand - heat.supply, dry = heat.srcs.filter(function (s) { return s.status === 'nofuel'; }).length;
      out.push('Il manque de la chaleur' + (b.def.power && !net ? ' (le courant, lui, suffit)' : '') + ' : elle en reçoit ' + CO.fmt(Math.round(heat.supply)) + ' unités pour ' + CO.fmt(Math.round(heat.demand)) + ' demandées par les machines de ses caloducs.');
      if (dry) out.push(dry + ' de ses sources ' + (dry > 1 ? 'sont' : 'est') + ' à l’arrêt, faute de combustible.');
      out.push('Ajoute ' + times(miss, BUILDINGS.b_vent.heatGen, 'b_vent') + ' unités) ou ' + times(miss, BUILDINGS.b_burner.heatGen, 'b_burner') + ' unités), collé à ses caloducs ou à elle.');
    }
    return out.length ? 'Vitesse : ' + Math.round(b.pw * 100) + ' %. ' + out.join(' ') : '';
  }
  function statusHelpRaw(b) {
    if (CO.colony.active() && b.site) {
      if (!b.site.paid) return 'Posé sans assez de crédits : un constructeur le paiera (' + CO.fmt(CO.fullCost(b.type, b.lvl)) + ' ¢) en s’y mettant, dès que tu les auras.';
      if (!CO.porters.ready(b)) return 'Les transporteurs apportent ses matériaux (ci-dessous) : les chantiers prioritaires d’abord, puis dans l’ordre où tu les as posés. Un constructeur avance au fil des livraisons (la moitié des matériaux = la moitié du travail). ⚑ Prioritaire (ou touche P) pour le faire passer avant les autres.';
      return CO.porters.buildersOn(b) ? 'Tous ses matériaux sont là : encore ' + fmtTime(Math.max(0, b.site.t - b.site.p)) + ' de travail (plus vite à plusieurs).' : 'Tous ses matériaux sont là : il attend un constructeur libre. Attitre-lui des constructeurs (ci-dessous) pour qu’il passe en premier.';
    }
    if (!b.site && b.def.crew && b.status === 'nopower' && !b.paused) return 'Pas assez de producteurs pour son équipe : construis des maisons et nourris la colonie, donne le métier Producteurs à une maison, rends-le prioritaire (P), ou mets d’autres bâtiments en pause.';
    if (CO.colony.active() && !b.site && b.def.crew && !b.paused && b.status === 'idle' && b.kind === 'machine' && b.recipe) return 'Il attend ses matières : sans travail, il ne garde pas d’équipe (les producteurs vont là où il y a du travail). Attitre-lui un transporteur pour qu’on le serve en premier.';
    if (!b.site && b.def.crew && b.tools === 0) return 'Plus d’outils : il travaille deux fois moins vite. Une Forge en fabrique (fer + planche), les transporteurs les apportent.';
    if (b.kind === 's_house' && b.sat < 0.9) return 'Il manque de l’eau ou de la nourriture : plus de Puits, de Cueilleurs ou de Pêcheurs près d’ici, et des transporteurs.';
    if (b.site && !b.site.paid) return 'Posé sans assez de crédits : un ouvrier viendra le payer (' + CO.fmt(b.def.cost) + ' ¢) et le construire dès que tu les auras.';
    if (b.site) return b.site.w ? 'Un ouvrier s’en occupe : ' + fmtTime(b.site.t) + ' de travail une fois sur place.' : 'Tous les ouvriers sont occupés : il sera construit dès qu’un se libère (recrute-en d’autres dans l’onglet Station).';
    if (CO.planet().transport === 'walkers') {        // Sylve: everything is carried by the colonists
      if ((b.kind === 'machine' || b.kind === 'drill') && b.status === 'blocked') return 'Sa réserve de production est pleine : il s’arrête jusqu’à ce que les transporteurs viennent la vider (vers ce qui en a besoin, un Entrepôt, le Port ou un Marché). Un Entrepôt tout près, ou un transporteur attitré, l’aide à suivre.';
      if (b.kind === 'machine' && !b.recipe) return 'Choisis sa recette ci-dessous : les transporteurs lui apporteront ensuite ses matières.';
      if (b.kind === 'machine' && b.status === 'idle') return 'Les transporteurs lui apportent ses matières dès qu’il y en a quelque part (sortie d’un bâtiment, Entrepôt, Port).';
      if (b.kind === 'drill' && !b.ore) return 'Rien à extraire ici : ' + (b.def.ores ? 'il doit couvrir ' + b.def.ores.map(function (k) { return itemName(k).toLowerCase(); }).join(' ou ') + '.' : 'déplace-le sur son gisement.');
      if (b.kind === 'lab' && !CO.state.research) return 'Choisis une recherche dans l’onglet Recherche. En attendant, ce qui servira à une recherche future est mis en réserve.';
      return '';
    }
    if (!b.site && b.def.under && !world().mate(b)) return 'Il lui manque son autre bout : pose-le dans l’axe de sa bouche, tourné vers lui, à 8 cases au plus' + (CO.planet().relief ? ' (jamais au-delà d’une crevasse)' : '') + '. Le plus simple : avec l’outil, glisse d’un côté à l’autre, les deux bouts se posent d’un coup.';
    if (!b.site && b.kind === 'pipe' && b.pm == null) return 'Ancien tuyau : il se branche encore de tous les côtés, sur tout ce qui le touche. Repasse dessus avec l’outil Tuyau, en glissant le long de la ligne, pour qu’il ne se branche plus que par ses bouts.';
    if (CO.planet().relief) {                         // Borée
      const why = boreeHelp(b);
      if (why) return why;
    }
    if (CO.planet().transport === 'tubes') {
      const linked = !!b.knet;
      if (CO.render.noPower(b)) return b.net ? 'Les faisceaux qui le traversent n’apportent aucune énergie : leurs générateurs n’ont plus de combustible, ou c’est la nuit pour les collecteurs (pense aux accumulateurs).'
        : 'Aucun faisceau d’énergie ne le traverse : aligne-le avec un côté du Spatioport, tourne vers lui un générateur, un accumulateur ou un Prisme placé sur un faisceau, ou colle-le à un bâtiment déjà alimenté.';
      if (b.kind === 'generator' && b.status === 'nofuel') return linked ? 'Le réseau de tubes lui apporte du ' + itemName(b.def.fuel).toLowerCase() + ' dès qu’il en circule : pointe la flèche d’une foreuse (ou d’un extracteur) sur un tube du même réseau.'
        : 'Il ne touche aucun tube : pose un tube contre lui pour qu’il reçoive son combustible.';
      if ((b.kind === 'machine' || b.kind === 'drill') && b.status === 'blocked') return 'Sa production ne sort pas : pointe sa flèche jaune sur un tube (ou sur un bâtiment qui la prend). Si le réseau est saturé, relie un silo ou un comptoir d’échange.';
      if (b.kind === 'machine' && b.recipe) {
        const rec = RECIPES[b.recipe];
        if (b.def.mode === 'kiln' && b.status === 'heat') return 'Le creuset chauffe (' + Math.round(b.heat) + '°) jusqu’à ' + CO.fmt(rec.temp) + '° avant de cuire sa fournée. Garde-le plein : vide, il refroidit.';
        if (b.def.mode === 'kiln' && b.status === 'fill') return 'Il charge sa fournée : il cuira dès qu’il aura ' + b.def.batch + ' minerais, ou ' + b.def.wait + ' s après le premier. Plus la fournée est pleine, plus il produit.';
        if (b.def.mode === 'grower' && b.status === 'day') return 'Les cristaux ne poussent que dans le noir : ils reprendront à la tombée de la nuit. Garde des cristaux en silo pour la journée.';
        if (rec.cat && !(b.wear > 0) && !((b.inBuf[rec.cat] || 0) >= 1)) return 'Il lui faut un ' + itemName(rec.cat) + ' (atelier de précision : verre de quartz + puce photonique) : le réseau le lui apporte.';
      }
      if (b.kind === 'machine' && b.recipe && b.status === 'idle') return linked ? 'Il attend ses matières : le réseau les lui apporte dès qu’elles y circulent (ou qu’un silo en a).' : 'Il ne touche aucun tube : pose un tube contre lui pour qu’il reçoive ses matières.';
      if (b.kind === 'krelay' && !CO.tubes.relayTarget(b)) return '« Choisir la cible » ci-dessous, puis clique sur un autre relais (64 cases au plus) : les deux réseaux n’en feront qu’un.';
      if (b.kind === 'ktube' && b.knet && b.knet.full) return 'Le réseau est plein : personne ne prend ce qu’il contient. Relie un silo, un comptoir d’échange ou le Spatioport.';
      if (b.kind === 'lab' && !linked) return 'Il ne touche aucun tube : le réseau ne peut pas lui apporter les objets de la recherche.';
      if ((b.kind === 'kprism' || b.kind === 'ksplit') && !b.net) return 'Aucun faisceau ne l’atteint : place-le sur la trajectoire d’un faisceau (Spatioport, générateur, accumulateur ou autre prisme).';
    }
    if (CO.render.noPower(b)) return b.net ? 'Son réseau ne produit rien : ajoute un générateur (et son combustible), ou relie le réseau au Port avec des poteaux.'
      : 'Aucun réseau électrique ne l’atteint : pose un Poteau électrique à moins de 2 cases de lui, relié au Port ou à un générateur, ou colle-le à un bâtiment déjà alimenté.';
    if (b.kind === 'generator' && b.status === 'nofuel') return 'Amène du ' + itemName(b.def.fuel).toLowerCase() + ' par convoyeur, sur n’importe quel côté.';
    if (b.kind === 'generator' && b.status === 'nowater') return 'Relie la centrale à une pompe à eau par des tuyaux (le bout d’un tuyau doit toucher la centrale).';
    if (b.kind === 'launch_pad' && b.phase === 'load') {
      const m = CO.getMission(CO.state.orbit.mission), need = Object.keys(m.need).filter(function (k) { return CO.orbit.missing(k) > 0; });
      return 'Amène ' + (b.def.parts - b.parts) + ' Module(s) de fusée' + (b.payload ? '' : ' et une charge utile (' + (need.length ? need.map(itemName).join(' ou ') : 'aucune n’est demandée') + ')') + ' par convoyeur, sur n’importe quel côté.';
    }
    if (b.kind === 'drone_requester' && !b.filter) return 'Choisis ci-dessous l’objet que les drones doivent apporter. Le coffre doit être à portée d’un Port de drones.';
    if (b.kind === 'drone_requester' && !(CO.drones.hubs || []).some(function (hb) { return hb.req && hb.req.indexOf(b) >= 0; })) return 'Aucun Port de drones ne l’atteint (24 cases autour du port).';
    if (b.kind === 'drone_provider' && !(CO.drones.hubs || []).some(function (hb) { return hb.prov && hb.prov.indexOf(b) >= 0; })) return 'Aucun Port de drones ne l’atteint (24 cases autour du port).';
    if (b.kind === 'pump' && b.status === 'nopipe' && b.fnets && b.fnets.length) return 'Ses tuyaux ne mènent qu’à des machines qui n’en veulent pas : mène-les jusqu’à ce qui consomme ce fluide, ou ajoute une cuve.';
    if (b.kind === 'pump' && b.status === 'nopipe') return 'Trace un tuyau qui part de la pompe (glisse depuis la case collée à elle) et mène-le jusqu’aux machines qui consomment.';
    if (b.kind === 'pump' && b.status === 'blocked') return 'Les tuyaux sont pleins : relie-les à ce qui consomme (centrale à vapeur, raffinerie) ou ajoute une cuve.';
    if (b.kind === 'machine' && b.recipe && b.status === 'idle' && RECIPES[b.recipe].fin) {
      const fin = RECIPES[b.recipe].fin, rs = RECIPES[b.recipe];
      if (rs.spare) for (const k in fin) if (CO.fluid.amount(b, k) > 0 && !CO.fluid.leavesEnough(b, k, fin[k])) return 'Il attend qu’il y ait assez de ' + itemName(k).toLowerCase() + ' en trop (' + fin[k] + ' par fournée, en plus de ce que les autres machines du tuyau vont prendre).';
      for (const k in fin) if (CO.fluid.amount(b, k) < fin[k]) return 'Il manque ' + itemName(k).toLowerCase() + ' : mène le bout d’un tuyau qui en contient contre n’importe quel côté.' + sourcesText(k);
    }
    const short = shortage(b);
    if (short) return short;
    if ((b.kind === 'machine' || b.kind === 'drill') && b.status === 'blocked') return 'Relie la flèche jaune à un convoyeur (ou à un bâtiment qui accepte la production).';
    if (b.kind === 'machine' && b.recipe && b.status === 'idle') return 'Amène les matières par convoyeur sur n’importe quel côté, sauf la sortie.';
    if (b.kind === 'drill' && !b.ore) return 'Déplace la foreuse sur un gisement coloré.';
    if (b.kind === 'unloader' && b.status === 'idle') return 'Colle son dos ou ses côtés à un coffre, une machine ou une foreuse' + (b.filter ? ' qui contient ' + itemName(b.filter) : '') + ' ; sa flèche doit mener à un convoyeur.';
    if (b.kind === 'unloader' && b.status === 'blocked') return 'Relie sa flèche jaune à un convoyeur.';
    if (b.kind === 'lab' && !CO.state.research) return 'Choisis une recherche dans l’onglet Recherche. En attendant, ce qui servira à une recherche future est mis en réserve.';
    if (b.kind === 'driver') {
      const tg = CO.sim.driverTarget(b);
      if (b.target && !tg) return 'La catapulte visée a disparu ou est hors de portée : choisis une nouvelle cible.';
      if (tg && b.status === 'blocked') return 'La catapulte d’arrivée est pleine : relie sa flèche jaune à un convoyeur.';
      if (!tg && b.status === 'blocked') return 'Relie la flèche jaune à un convoyeur pour vider la catapulte.';
    }
    return '';
  }

  function section(title, node) { return h('div', { class: 'isec' }, h('div', { class: 'isec-t', text: title }), node); }
  function kv(label, value) { return h('div', { class: 'kv' }, h('span', { text: label }), h('b', { text: value })); }

  /** Inputs → outputs with the throughput of ONE machine, so ratios between stages are easy to plan. */
  function flowCard(rec) {
    const t = CO.craftTime(rec);
    const side = function (map) {
      const col = h('div', { class: 'flow-col' });
      for (const k in map) {
        const r = map[k] * CO.machineMult(rec) / t;   // the rate, and under it the time per item (the column is narrow)
        col.appendChild(h('div', { class: 'flow-item', 'data-item': k }, itemIcon(k, 3), h('b', { text: '×' + map[k] }),
          h('small', null, h('span', { text: fmtRate(r, true) }), h('span', { class: 'per', text: '1 en ' + fmtTime(1 / r) }))));
      }
      return col;
    };
    const note = CO.machineNote(rec);
    return h('div', { class: 'flow' }, side(Object.assign({}, rec.in, rec.fin || {})), h('div', { class: 'flow-arrow', text: '➜' }), side(Object.assign({}, rec.out, rec.fout || {})),
      h('div', { class: 'flow-foot', text: 'Cycle : ' + fmtTime(t) + ' · cadence d’une machine' + (note ? ' · ' + note : '') }));
  }

  function stockChips(map) {
    const row = h('div', { class: 'chips' });
    let n = 0;
    for (const k in map) if (map[k] > 0) { n++; row.appendChild(h('span', { class: 'chip2', 'data-item': k }, itemIcon(k, 2), h('b', { text: String(map[k]) }))); }
    return n ? row : h('div', { class: 'small', text: 'vide' });
  }
  function countBy(arr) { const m = {}; arr.forEach(function (k) { m[k] = (m[k] || 0) + 1; }); return m; }

  function progressBar(b, pct) {
    const bar = h('i'); live = { b: b, bar: bar, pct: pct };
    return h('div', { class: 'bar live' }, bar);
  }

  /**
   * Selection panel: one recipe (or filter) picker per type of machine (or sorter) selected, applied to
   * all the buildings of that type at once.
   */
  function batchSettings(body, selection) {
    const up = selection.filter(function (b) { return !b.dead && CO.nextLevel(b); });
    if (up.length) {
      const price = up.reduce(function (s, b) { return s + CO.upgradePrice(b); }, 0);
      body.appendChild(section('Amélioration', h('div', null,
        h('button', { class: 'btn primary', text: '⬆ Améliorer ' + up.length + ' bâtiment(s) d’un niveau · ' + CO.fmt(price) + ' ¢', onclick: function () {
          const n = CO.history.upgrade(up);
          if (n) CO.emit('toast', n + ' bâtiment(s) amélioré(s) d’un coup.', 'good');
          renderSide(true);
        } }),
        h('div', { class: 'small', text: 'Ceux qui manquent de crédits restent à leur niveau. Ctrl+Z annule tout (remboursé).' }))));
    }
    // belts: turn the slower ones into a faster type, in place (direction and items kept)
    const swaps = h('div', { class: 'actions' });
    ['belt_fast', 'belt_armored'].forEach(function (to) {
      const s = CO.history.beltsToSwap(selection, to);
      if (!s.list.length) return;
      swaps.appendChild(h('button', { class: 'btn primary', text: '⏩ ' + s.list.length + ' en ' + BUILDINGS[to].name.toLowerCase() + ' · ' + CO.fmt(s.price) + ' ¢',
        onclick: function () {
          const n = CO.history.swapBelts(selection, to);
          if (n) CO.emit('toast', n + ' convoyeur(s) passé(s) en ' + BUILDINGS[to].name.toLowerCase() + '.', 'good');
          renderSide(true);
        } }));
    });
    if (swaps.children.length) body.appendChild(section('Convoyeurs', h('div', null, swaps,
      h('div', { class: 'small', text: 'Remplacés sur place, sans attendre les ouvriers : ils gardent leur sens et les objets qu’ils portent. Ctrl+Z annule (remboursé).' }))));
    if (CO.colony.active()) {                          // Sylve: priority for the whole selection, jobs of the houses
      const hs = selection.filter(function (b) { return b.kind === 's_house' && !b.dead; });
      if (hs.length) body.appendChild(section('Métier des habitants (' + hs.length + ' maison' + (hs.length > 1 ? 's' : '') + ')', houseJobPicker(hs)));
      const pr = selection.filter(CO.porters.canPrio);
      if (pr.length) {
        const all = pr.every(function (b) { return b.prio; });
        body.appendChild(section('Ordres', h('div', null,
          h('button', { class: 'btn' + (all ? '' : ' primary'), text: all ? 'Retirer la priorité (' + pr.length + ')' : '⚑ Rendre prioritaires (' + pr.length + ')', onclick: function () {
            CO.porters.setPrio(pr, !all); renderSide(true);
          } }),
          h('div', { class: 'small', text: 'Les prioritaires sont servis avant le reste : matériaux des chantiers, matières des bâtiments, équipes. Touche P.' }))));
      }
    }
    const byType = {};
    selection.forEach(function (b) { if (!b.dead) (byType[b.type] = byType[b.type] || []).push(b); });
    Object.keys(byType).forEach(function (t) {
      const list = byType[t], def = BUILDINGS[t], n = list.length;
      const same = function (key) { const v = list[0][key] || null; return list.every(function (b) { return (b[key] || null) === v; }) ? v : undefined; };
      const set = function (v) {
        const k = CO.history.configureMany(list, v);
        if (k) CO.emit('toast', def.name + ' : ' + k + ' réglé(s) d’un coup.', 'good');
        renderSide(true);
      };
      if (def.kind === 'machine') {
        const cur = same('recipe'), grid = h('div', { class: 'grid' });
        CO.recipesFor(t).forEach(function (r) {
          const ok = CO.isRecipeUnlocked(r.id), out = CO.recOut(r);
          grid.appendChild(h('button', { class: 'rec' + (cur === r.id ? ' active' : '') + (ok ? '' : ' locked'), disabled: !ok, 'data-item': out,
            onclick: function () { set(r.id); } }, itemIcon(out, 3), h('span', { text: itemName(out) }), ok ? null : h('em', { text: '🔒' })));
        });
        body.appendChild(section('Recette des ' + n + ' « ' + def.name + ' »' + (cur === undefined ? ' (mélangées)' : ''), grid));
      } else if (routeOf(t) === 'splitter' || routeOf(t) === 'sorter_inv' || def.kind === 'unloader' || def.kind === 'drone_requester') {
        const cur = same('filter'), grid = h('div', { class: 'grid' });
        grid.appendChild(h('button', { class: 'rec' + (cur === null ? ' active' : ''), onclick: function () { set(null); } }, h('span', { class: 'none', text: '∅' }), h('span', { text: 'Aucun' })));
        CO.ITEM_ORDER.forEach(function (id) {
          grid.appendChild(h('button', { class: 'rec' + (cur === id ? ' active' : ''), 'data-item': id, onclick: function () { set(id); } }, itemIcon(id, 3)));
        });
        body.appendChild(section('Filtre des ' + n + ' « ' + def.name + ' »' + (cur === undefined ? ' (mélangés)' : ''), grid));
      }
    });
  }

  function renderInfo(body) {
    live = null;
    const sel = CO.input.get(), b = sel.inspected;
    if (!b || b.dead) {
      if (sel.selection.length) {
        const counts = {};
        sel.selection.forEach(function (x) { counts[x.type] = (counts[x.type] || 0) + 1; });
        const grid = h('div', { class: 'sel-grid' });
        const several = Object.keys(counts).length > 1;   // a click on a type keeps only that type selected
        for (const t in counts) grid.appendChild(h(several ? 'button' : 'div', { class: 'sel-item' + (several ? ' pick' : ''), 'data-bld': t,
          onclick: several ? function () { CO.input.keepType(t); } : null }, thumb(t), h('b', { text: '×' + counts[t] })));
        if (several) grid.appendChild(h('div', { class: 'sel-help small', text: 'Clique sur un type pour ne garder que lui.' }));
        body.appendChild(h('div', { class: 'icard' },
          h('div', { class: 'ititle', text: sel.selection.length + ' élément(s) sélectionné(s)' }), grid,
          h('div', { class: 'actions' },
            h('button', { class: 'btn', text: '⧉ Copier', onclick: function () { CO.input.copy(); } }),
            h('button', { class: 'btn', text: '★ Garder comme plan', onclick: UI.savePlan }),
            h('button', { class: 'btn danger', text: '✖ Supprimer', onclick: function () { CO.input.deleteSelected(); } }))));
        batchSettings(body, sel.selection);
      } else {
        body.appendChild(h('div', { class: 'empty' },
          h('div', { class: 'empty-ico', text: '✋' }),
          h('div', { class: 'ititle', text: 'Aucun bâtiment sélectionné' }),
          h('p', { class: 'small', text: 'Avec l’outil Inspecter, clique sur un bâtiment pour voir son état, ses cadences et régler sa recette.' }),
          h('div', { class: 'tips' },
            h('div', { class: 'tip' }, h('i', { class: 'dot good' }), h('span', { text: 'Vert : en production' })),
            h('div', { class: 'tip' }, h('i', { class: 'dot warn' }), h('span', { text: 'Orange : attend des matières' })),
            h('div', { class: 'tip' }, h('i', { class: 'dot bad' }), h('span', { text: 'Rouge : sortie bloquée' })),
            h('div', { class: 'tip' }, h('i', { class: 'dot gold' }), h('span', { text: 'Flèche jaune : sortie' }))),
          h('button', { class: 'btn', text: 'Aide et commandes', onclick: showHelp })));
      }
      return;
    }

    // ---- hero
    body.appendChild(h('div', { class: 'hero' }, h('span', { 'data-bld': b.type }, thumb(b.type, 60)),
      h('div', { class: 'hero-txt' },
        h('div', { class: 'ititle', text: b.def.name }),
        h('div', { class: 'hero-meta' },
          h('span', { class: 'tag', text: b.w + '×' + b.h }),
          b.def.fixed || b.def.nodir || b.kind === 'lab' || b.kind === 'seller' || (b.kind === 'pipe' && !b.def.under) ? null : h('span', { class: 'tag', text: b.kind === 'driver' && b.target ? 'Lanceur' : b.def.under ? 'Bouche ' + CO.DIR_ARROWS[b.dir] : 'Sortie ' + CO.DIR_ARROWS[b.dir] }),
          b.def.fixed ? null : h('span', { class: 'tag gold', text: b.def.cost + ' ¢' })))));
    const help = statusHelp(b);
    body.appendChild(h('div', { class: 'icard' }, statusPill(b), help ? h('div', { class: 'help', text: help }) : null,
      h('p', { class: 'small', text: b.def.desc })));

    if (b.site && b.site.need && Object.keys(b.site.need).length) body.appendChild(section('Matériaux', costRow(b.site.need, b.site.got)));
    colonyInfo(body, b);
    ordersInfo(body, b);
    if (b.site) {                                  // a site: only its progress (and, for machines, the recipe to preset)
      body.appendChild(section('Construction', progressBar(b, function () { return b.site ? b.site.p / b.site.t : 1; })));
      if (b.kind !== 'machine') return;
    }

    // ---- per kind
    if (b.kind === 'machine') {
      const grid = h('div', { class: 'grid' });
      CO.recipesFor(b.type).forEach(function (r) {
        const ok = CO.isRecipeUnlocked(r.id), out = CO.recOut(r);
        grid.appendChild(h('button', {
          class: 'rec' + (b.recipe === r.id ? ' active' : '') + (ok ? '' : ' locked'), disabled: !ok,
          'data-item': out,
          onclick: function () { CO.history.configure(b, r.id); renderSide(true); }
        }, itemIcon(out, 3), h('span', { text: itemName(out) }), ok ? null : h('em', { text: '🔒' })));
      });
      body.appendChild(section('Recette', grid));
      if (b.recipe && !b.site) {
        const rec = RECIPES[b.recipe];
        body.appendChild(section('Production', flowCard(rec)));
        if (b.def.mode === 'kiln') {
          const ore = Object.keys(rec.in)[0], heatBar = h('div', { class: 'bar heat' }, h('i', { style: 'width:' + Math.min(100, b.heat / b.def.maxHeat * 100) + '%' }),
            h('span', { class: 'mark', style: 'left:' + (rec.temp / b.def.maxHeat * 100) + '%' }));
          body.appendChild(section('Creuset', h('div', { class: 'icard flat' },
            kv('Température', Math.round(b.heat) + '° · il faut ' + CO.fmt(rec.temp) + '°'), heatBar,
            kv('Fournée', b.crafting ? b.batchN + ' en cuisson' : (b.inBuf[ore] || 0) + ' / ' + b.def.batch + ' chargés'),
            h('div', { class: 'small', text: 'Il cuit dès qu’il est plein, ou ' + b.def.wait + ' s après le premier minerai. Vide, il refroidit de ' + b.def.cool + '°/s ; il chauffe de ' + b.def.heatRate + '°/s.' }))));
        }
        if (b.def.mode === 'grower') {
          const box = h('div', { class: 'icard flat' }, kv('Obscurité', Math.round((1 - CO.daylight()) * 100) + ' %'));
          (b.slots || []).forEach(function (sl, i) {
            const r = RECIPES[sl.r];
            box.appendChild(h('div', { class: 'need-top' }, h('span', { text: 'Pousse ' + (i + 1) + ' · ' + itemName(Object.keys(r.out)[0]) }), h('b', { text: Math.floor(sl.p / r.time * 100) + ' %' })));
          });
          if (!(b.slots || []).length) box.appendChild(h('div', { class: 'small', text: 'Aucun cristal en pousse.' }));
          body.appendChild(section('Cristaux (' + (b.slots || []).length + ' / ' + b.def.slots + ')', box));
        }
        if (rec.cat) body.appendChild(section('Catalyseur', h('div', { class: 'icard flat' },
          kv('Usure', (b.wear > 0 ? b.wear : 0) + ' pièce(s) restante(s) sur ' + b.def.catUses), kv('En réserve', String(b.inBuf[rec.cat] || 0)))));
        if (!b.def.mode) body.appendChild(section('Cycle en cours', progressBar(b, function () { return b.crafting ? b.prog / CO.craftTime(rec) : 0; })));
        body.appendChild(h('div', { class: 'two' }, section('Stock entrant', stockChips(b.inBuf)), section('Prêt à sortir', stockChips(countBy(b.outBuf)))));
      }
    } else if (b.kind === 'drill') {
      const total = b.w * b.h;
      body.appendChild(section('Extraction', h('div', { class: 'icard flat' },
        b.ore ? h('div', { class: 'ore-row' }, itemIcon(b.ore, 4), h('div', null, h('b', { text: itemName(b.ore) }), h('div', { class: 'small', text: fmtRate(CO.drillRate(b)) + ' · ' + b.n + '/' + total + ' cases' }))) : h('div', { class: 'small', text: 'Aucun gisement dessous.' }),
        kv('Couverture', Math.round(b.n / total * 100) + ' %'),
        (function () { const f = b.ore ? feeds(b.ore, CO.drillRate(b), CO.planetIndex()) : null; return f ? kv(f[0], f[1]) : null; })(),
        progressBar(b, function () { return Math.min(1, b.acc); }))));
    } else if (b.kind === 'chest') {
      const f = b.q.length / CO.chestCap(b.def);
      body.appendChild(section('Contenu', h('div', null,
        h('div', { class: 'bar' }, h('i', { style: 'width:' + (f * 100) + '%' })), stockChips(countBy(b.q)))));
    } else if (b.kind === 'lab') {
      const st = CO.state;
      if (st.research) {
        const t = TECHS[st.research];
        body.appendChild(section('Recherche : ' + t.name, costRow(t.cost, st.researchProg)));
      }
      const qb = queueBlock(), bb = bankBlock();
      if (qb) body.appendChild(section('File d’attente', qb));
      if (bb) body.appendChild(section('Réserve', bb));
    } else if (b.kind === 'driver') {
      const tg = CO.sim.driverTarget(b), def = b.def, line = CO.sim.lineKind(b);
      const path = line === 'rail' && tg ? CO.boree.railPath(b, tg) : null, tech = CO.state.tech;
      const linkTxt = tg ? 'Envoie vers ' + (line ? tg.def.name.toLowerCase() : 'la catapulte') + ' en ' + tg.x + ', ' + tg.y + ' (' + Math.round(path ? path.len : CO.sim.driverDist(b, tg)) + ' cases' + (path ? ' de voie' : '') + ').'
        : b.target ? 'Cible en ' + b.tx + ', ' + b.ty + (line === 'rail' ? ' : aucune voie continue.' : ' introuvable ou hors de portée.')
        : 'Aucune cible : ' + (line ? 'il' : 'cette catapulte') + ' reçoit et sort les objets par sa flèche jaune.';
      const volley = def.volley * (def.rail && tech.b_rails3 ? 2 : 1) * (def.cable && tech.b_cable2 ? 2 : 1);
      const per = path ? path.len / (def.speed * (tech.b_rails2 ? 1.5 : 1)) * 2 : def.reload;
      body.appendChild(section('Liaison', h('div', { class: 'icard flat' },
        h('div', { class: 'small', text: linkTxt }),
        kv('Cadence max', fmtRate(volley / per, true) + ' (' + (def.cable ? volley + ' places, un objet lourd en prend 4' : 'par ' + volley) + ')'),
        def.gas ? kv('Par départ', Object.keys(def.gas).map(function (k) { return def.gas[k] + ' ' + itemName(k).toLowerCase(); }).join(', ')) : null,
        kv('Portée', def.range + ' cases'),
        h('div', { class: 'actions' },
          h('button', { class: 'btn primary', text: '⌖ Choisir la cible', onclick: function () { CO.input.startLink(b); } }),
          b.target ? h('button', { class: 'btn', text: 'Couper la liaison', onclick: function () { CO.history.configure(b, null); renderSide(true); } }) : null))));
      const f = b.q.length / def.capacity;
      body.appendChild(section('Stock (' + b.q.length + ' / ' + def.capacity + ')', h('div', null,
        h('div', { class: 'bar' }, h('i', { style: 'width:' + (f * 100) + '%' })), stockChips(countBy(b.q)))));
    } else if (b.kind === 'ksilo') {
      const f = b.q.length / b.def.capacity;
      body.appendChild(section('Contenu (' + b.q.length + ' / ' + b.def.capacity + ')', h('div', null,
        h('div', { class: 'bar' }, h('i', { style: 'width:' + (f * 100) + '%' })), stockChips(countBy(b.q)))));
    } else if (b.kind === 'krelay') {
      const tg = CO.tubes.relayTarget(b);
      body.appendChild(section('Liaison', h('div', { class: 'icard flat' },
        h('div', { class: 'small', text: tg ? 'Relié au relais en ' + tg.x + ', ' + tg.y + ' (' + Math.round(CO.sim.driverDist(b, tg)) + ' cases) : les deux réseaux de tubes n’en font qu’un.'
          : b.target ? 'Le relais visé a disparu ou est hors de portée.' : 'Aucune liaison (il peut aussi être la cible d’un autre relais).' }),
        kv('Portée', b.def.range + ' cases'),
        h('div', { class: 'actions' },
          h('button', { class: 'btn primary', text: '⌖ Choisir la cible', onclick: function () { CO.input.startLink(b); } }),
          b.target ? h('button', { class: 'btn', text: 'Couper la liaison', onclick: function () { CO.history.configure(b, null); renderSide(true); } }) : null))));
    } else if (b.kind === 'kaccu') {
      const f = b.charge / b.def.capacity;
      body.appendChild(section('Réserve d’énergie', h('div', { class: 'icard flat' },
        h('div', { class: 'bar' }, h('i', { style: 'width:' + (f * 100) + '%;background:#5fe0a8' })),
        kv('Stock', CO.fmt(Math.round(b.charge)) + ' / ' + CO.fmt(b.def.capacity) + ' kJ'), kv('Débit', b.def.rate + ' kW au plus'),
        kv('État', b.mode === 'charge' ? 'se charge' : b.mode === 'discharge' ? 'se décharge' : 'au repos'))));
    } else if (b.kind === 'port') {
      const p = CO.getPhase(CO.state.phase);
      body.appendChild(section('Étape en cours', h('div', { class: 'icard flat' }, h('b', { text: p.name }), costRow(p.need, CO.state.phaseHave))));
    } else if (b.kind === 'launch_pad') {
      const m = CO.getMission(CO.state.orbit.mission);
      body.appendChild(section('Fusée', h('div', { class: 'icard flat' },
        kv('Modules', b.parts + ' / ' + b.def.parts), kv('Charge utile', b.payload ? itemName(b.payload) : '—'),
        b.phase === 'build' ? progressBar(b, function () { return b.phase === 'build' ? b.t / CO.orbit.ASSEMBLE : 1; }) : null)));
      body.appendChild(section('Mission : ' + m.name, costRow(m.need, CO.state.orbit.have)));
    } else if (b.kind === 'drone_provider' || b.kind === 'drone_requester' || b.kind === 'drone_hub') {
      if (b.kind === 'drone_hub') {
        const ds = b.drones || [];
        body.appendChild(section('Drones', h('div', { class: 'icard flat' }, kv('Drones', ds.length + ' · ' + ds.filter(function (d) { return d.state !== 'idle'; }).length + ' en vol'),
          kv('Portée', b.def.range + ' cases autour'), kv('Coffres reliés', (b.prov || []).length + ' d’envoi · ' + (b.req || []).length + ' de demande'),
          kv('Charge', CO.drones.CARRY + ' objets par vol'))));
      } else {
        body.appendChild(section('Contenu', stockChips(countBy(b.q))));
        if (b.kind === 'drone_requester') {
          const grid = h('div', { class: 'grid' });
          CO.ITEM_ORDER.forEach(function (id) {
            grid.appendChild(h('button', { class: 'rec' + (b.filter === id ? ' active' : ''), 'data-item': id, onclick: function () { CO.history.configure(b, id); renderSide(true); } }, itemIcon(id, 3)));
          });
          body.appendChild(section('Objet demandé (jusqu’à ' + b.def.want + ')', grid));
        }
      }
    } else if (routeOf(b.type) === 'splitter' || routeOf(b.type) === 'sorter_inv' || b.kind === 'unloader') {
      const grid = h('div', { class: 'grid' });
      grid.appendChild(h('button', { class: 'rec' + (!b.filter ? ' active' : ''), onclick: function () { CO.history.configure(b, null); renderSide(true); } }, h('span', { class: 'none', text: '∅' }), h('span', { text: 'Aucun' })));
      CO.ITEM_ORDER.forEach(function (id) {
        grid.appendChild(h('button', { class: 'rec' + (b.filter === id ? ' active' : ''), 'data-item': id, onclick: function () { CO.history.configure(b, id); renderSide(true); } }, itemIcon(id, 3)));
      });
      const rt = routeOf(b.type);
      body.appendChild(section(rt === 'splitter' ? 'Filtre (l’objet choisi sort tout droit)' : rt === 'sorter_inv' ? 'Filtre (l’objet choisi sort sur les côtés)' : 'Filtre (n’extraire que cet objet)', grid));
    } else if (b.items && b.items.length) {
      body.appendChild(section('Sur la case', stockChips(countBy(b.items.map(function (i) { return i.t; })))));
    }

    upgradeInfo(body, b);
    powerInfo(body, b);
    if (CO.planet().relief) boreeInfo(body, b);
    networkInfo(body, b);
    fluidInfo(body, b);
    if (b.def.fixed) return;
    body.appendChild(h('div', { class: 'actions' },
      b.def.nodir ? null : h('button', { class: 'btn', text: '↻ Tourner (R)', onclick: function () { CO.history.rotate(b); renderSide(true); } }),
      h('button', { class: 'btn', text: '★ Plan', 'data-tip': 'Garder comme plan|Ajoute ce bâtiment (avec sa recette) à tes plans', onclick: UI.savePlan }),
      h('button', { class: 'btn danger', text: '✖ Supprimer', onclick: function () { CO.input.deleteSelected(); } })));
  }

  // ------------------------------------------------------------------- plans
  /** Dialog asking for a plan name; `done(name)` runs on validation (empty name → default). */
  function askName(title, initial, okLabel, done) {
    const input = h('input', { class: 'name-input', type: 'text', maxlength: 40, value: initial });
    const finish = function () { const v = input.value.trim() || initial; UI.closeModal(); done(v); };
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); finish(); }
      else if (e.key === 'Escape') { e.preventDefault(); UI.closeModal(); }
      e.stopPropagation();
    });
    openModal(title, h('div', null, input), [{ label: 'Annuler' }, { label: okLabel, primary: true, run: function () { done(input.value.trim() || initial); } }]);
    setTimeout(function () { input.focus(); input.select(); }, 0);
  }
  /** Save the current selection (or inspected building) as a new plan of the library. */
  UI.savePlan = function () {
    const bp = CO.input.blueprintOfSelection();
    if (!bp) { CO.emit('toast', 'Sélectionne d’abord des bâtiments (Ctrl + clic gauche glissé).', 'warn'); return; }
    askName('Garder comme plan', CO.plans.nextName(), 'Garder', function (name) {
      const p = CO.plans.add(name, bp);
      if (p) { CO.emit('toast', 'Plan « ' + name + ' » gardé : ' + bp.items.length + ' pièce(s). Retrouve-le dans l’onglet Plans.', 'good'); lastSig = ''; }
    });
  };
  function renderPlans(body) {
    const can = !!CO.input.blueprintOfSelection();
    body.appendChild(h('p', { class: 'small', text: 'Garde une disposition pour la reposer quand tu veux, dans toutes tes parties. Sélectionne des bâtiments (Ctrl + clic gauche glissé), puis garde-les comme plan. Pendant la pose : R tourne, F retourne (miroir). Sans assez de crédits, les pièces en trop deviennent des fantômes.' }));
    body.appendChild(h('button', { class: 'btn primary wide', text: '★ Garder la sélection comme plan', disabled: !can,
      'data-tip': can ? null : 'Rien de sélectionné|Ctrl + clic gauche glissé pour sélectionner des bâtiments', onclick: UI.savePlan }));
    const list = CO.plans.list();
    if (!list.length) { body.appendChild(h('p', { class: 'note', text: 'Aucun plan pour l’instant.' })); return; }
    const wrap = h('div', { class: 'plans' });
    list.forEach(function (p) {
      const bp = p.bp, locked = CO.plans.locked(bp), cost = CO.plans.cost(bp);
      wrap.appendChild(h('div', { class: 'plan-card' },
        h('div', { class: 'plan-pic' }, CO.plans.thumb(bp, 96, 72)),
        h('div', { class: 'plan-txt' },
          h('b', { class: 'plan-name', text: p.name }),
          h('div', { class: 'small', text: bp.items.length + ' pièce(s) · ' + bp.w + '×' + bp.h + ' cases' }),
          h('div', { class: 'small gold', text: CO.fmt(cost) + ' ¢' }),
          locked.length ? h('div', { class: 'small bad', text: '🔒 Pas encore débloqué : ' + locked.join(', ') + ' (ces pièces ne seront pas posées)' }) : null,
          h('div', { class: 'actions' },
            h('button', { class: 'btn small primary', text: 'Poser', onclick: function () { CO.input.loadBlueprint(bp); } }),
            h('button', { class: 'btn small', text: 'Renommer', onclick: function () {
              askName('Renommer le plan', p.name, 'Renommer', function (name) { CO.plans.rename(p.id, name); lastSig = ''; });
            } }),
            h('button', { class: 'btn small danger', text: 'Supprimer', onclick: function () {
              openModal('Supprimer ce plan ?', h('p', { text: '« ' + p.name + ' » sera retiré de tes plans. Ce qui est déjà construit ne bouge pas.' }),
                [{ label: 'Annuler' }, { label: 'Supprimer', primary: true, run: function () { CO.plans.remove(p.id); lastSig = ''; CO.emit('toast', 'Plan supprimé.', 'info'); } }]);
            } })))));
    });
    body.appendChild(wrap);
  }

  /** Power of a building: what it uses, or the network it belongs to (poles, generators, Port; tubes on Kéora). */
  /** Borée: heat network, heat source, slide, lift, line. */
  function boreeInfo(body, b) {
    if (b.site) return;
    const d = b.def, net = b.hnet;
    const netRows = function (n) {
      return [kv('Chaleur fournie', Math.round(n.supply) + ' unités'), kv('Chaleur demandée', Math.round(n.demand) + ' unités'), kv('Couverture', Math.round(n.sat * 100) + ' %'),
        h('div', { class: 'small', text: 'Réseau : ' + n.srcs.length + ' source(s) · ' + n.pipes.length + ' caloduc(s) · ' + n.cons.length + ' machine(s) chauffée(s)' })];
    };
    if (d.heat || d.hot || d.cold) {
      const rows = [];
      if (d.heat) rows.push(kv('Chaleur', d.heat + ' unités en marche'));
      if (d.hot) rows.push(kv('Fait fondre', 'les glissières qui passent à ' + d.hot + ' case(s) (pas ses entrées ni sa sortie) · trop chaud pour une machine froide à ' + (d.hot + 1)));
      if (d.cold) rows.push(kv('Machine froide', b.toowarm ? 'trop près d’une source de chaleur' : 'au froid, tout va bien'));
      if (d.heat && !net) rows.push(h('div', { class: 'small', style: 'color:#ffb07a', text: 'Non chauffé : aucun caloduc, captage ou brûleur ne le touche, ni aucune machine chauffée.' }));
      body.appendChild(section('Chaleur', h('div', { class: 'icard flat' }, rows.concat(d.heat && net ? netRows(net) : []))));
    }
    if (b.kind === 'heat_src' || b.kind === 'heatpipe') {
      const rows = [];
      if (b.kind === 'heat_src') rows.push(kv('Puissance', Math.round(CO.boree.heatOf(b)) + ' / ' + d.heatGen + ' unités' + (d.vent ? ' (' + b.n + '/' + (b.w * b.h) + ' cases de fumerolle)' : '')));
      if (d.fuel) rows.push(kv(itemName(d.fuel), b.fuel + ' / ' + CO.boree.FUEL_CAP + (b.burn > 0 ? ' · en cours : ' + fmtNum(b.burn, 1) + ' s' : '')));
      body.appendChild(section('Chaleur', h('div', { class: 'icard flat' }, rows.concat(net ? netRows(net) : []))));
    }
    if (b.kind === 'belt' && (d.slide || d.lift)) {
      const lv = CO.boree.level(b.x, b.y), rows = [kv('Niveau', ['vallée', 'versant', 'plateau'][lv])];
      if (d.slide) rows.push(kv('Débit', b.melted ? 'fondue : à l’arrêt' : fmtNum(d.speed * CO.lvlSpeed(b) / CO.sim.K.gap * (b.down ? 2.5 : 1) * (CO.boree.storm && !d.covered ? 0.5 : 1), 1) + ' objets/s' + (b.down ? ' (en descente)' : ' (à plat)') + (CO.boree.storm && !d.covered ? ' · tempête' : '')));
      if (d.lift) { const lg = CO.boree.liftGroup(b), have = lg.fnets.reduce(function (a, n) { return a + CO.fluid.has(n, 'steam'); }, 0);
        rows.push(kv('Débit', fmtNum(d.speed * CO.lvlSpeed(b) / CO.sim.K.gap, 1) + ' objets/s'));
        rows.push(kv('Vapeur', fmtNum(d.steam * CO.lvlSpeed(b), 1) + '/s quand il monte (rien à plat)' + (b.nosteam ? ' · il en manque' : '')));
        rows.push(kv('Groupe', lg.n + ' monte-charge(s) collé(s) · ' + (lg.fnets.length ? Math.round(have) + ' vapeur dans ' + lg.fnets.length + ' réseau(x)' : 'aucun tuyau'))); }
      const tags = [d.covered ? 'couverte (tempêtes sans effet)' : null, d.insulated ? 'isolée (ne fond pas, garde les périssables)' : null, d.reinforced ? 'renforcée (objets lourds sur la glace)' : null, d.lightOnly ? 'objets légers seulement' : null].filter(Boolean);
      if (tags.length) rows.push(h('div', { class: 'small', text: tags.join(' · ') }));
      if (CO.boree.lake(b.x, b.y) && !d.reinforced && d.slide) rows.push(h('div', { class: 'small', style: 'color:#ffb07a', text: 'Sur un lac gelé : les objets lourds n’y passent pas.' }));
      if (b.lost) rows.push(kv('Fondus en route', String(b.lost)));
      body.appendChild(section('Glisse', h('div', { class: 'icard flat' }, rows)));
    }
  }
  function powerInfo(body, b) {
    if (b.site) return;
    const net = b.net, tubes = CO.planet().grid === 'beams';
    const netRows = function (n) {
      return [kv('Production', CO.fmt(Math.round(n.supply)) + ' kW'), kv('Demande', CO.fmt(Math.round(n.demand)) + ' kW'),
        kv('Alimentation', Math.round(n.sat * 100) + ' %'),
        n.cap ? kv('Accumulateurs', CO.fmt(Math.round(n.stored)) + ' / ' + CO.fmt(n.cap) + ' kJ') : null,
        h('div', { class: 'small', text: tubes ? 'Faisceaux : ' + n.gens.length + ' source(s) · ' + n.cons.length + ' machine(s) · ' + n.accus.length + ' accumulateur(s) · ' + (n.nodes.length - n.gens.length - n.accus.length) + ' prisme(s)'
          : 'Réseau : ' + n.gens.length + ' source(s) · ' + n.cons.length + ' machine(s) · ' + (n.nodes.length - n.gens.length) + ' poteau(x)' })];
    };
    if (b.def.power) {
      const rows = [kv('Consommation', b.def.power + ' kW en marche')];
      if (net) rows.push(kv('Vitesse', Math.round((b.pw || 0) * 100) + ' %'));
      else rows.push(h('div', { class: 'small', style: 'color:#b9a8ff', text: tubes ? 'Aucun faisceau d’énergie ne le traverse, et il ne touche aucun bâtiment alimenté.' : 'Non raccordé : aucun poteau, générateur ou Port ne le touche, ni aucun bâtiment alimenté.' }));
      body.appendChild(section('Énergie', h('div', { class: 'icard flat' }, rows.concat(net ? netRows(net) : []))));
    } else if (!CO.colony.active() && (b.kind === 'generator' || b.kind === 'pole' || b.kind === 'port' || b.kind === 'kaccu' || b.kind === 'kprism' || b.kind === 'ksplit')) {
      const rows = [];
      if (b.def.gen) rows.push(kv('Puissance', CO.fmt(Math.round(b.def.gen * (b.kind === 'port' ? 1 : CO.lvlSpeed(b)))) + ' kW' + (b.def.light ? ' en plein jour' : '')));
      if (b.def.light) rows.push(kv('Lumière', Math.round(CO.daylight() * 100) + ' %'));
      if (tubes) rows.push(kv('Faisceau', (b.kind === 'port' ? '4 côtés' : b.kind === 'ksplit' ? 'devant, gauche, droite' : 'vers ' + CO.DIR_ARROWS[b.dir]) + ' · ' + CO.power.RANGE + ' cases'));
      if (b.def.fuel) rows.push(kv(itemName(b.def.fuel), b.fuel + ' / ' + CO.power.FUEL_CAP + (b.burn > 0 ? ' · en cours : ' + fmtNum(b.burn, 1) + ' s' : '')));
      if (b.kind === 'pole') rows.push(kv('Portée', 'zone ' + (b.def.cover * 2 + 1) + '×' + (b.def.cover * 2 + 1) + ' · liaisons ' + b.def.reach + ' cases'));
      body.appendChild(section(tubes ? 'Faisceaux d’énergie' : 'Réseau électrique', h('div', { class: 'icard flat' }, rows.concat(net ? netRows(net) : []))));
    }
  }

  /** Level of an upgradable building and the button to raise it. */
  function upgradeInfo(body, b) {
    if (!CO.canUpgradeKind(b) || b.site) return;
    const U = CO.UPGRADE, l = b.lvl || 1, max = U.speed.length;
    const box = h('div', { class: 'icard flat' },
      kv('Niveau', U.names[l - 1] + ' / ' + U.names[max - 1]),
      kv(b.kind === 'generator' ? 'Production' : 'Vitesse', '×' + fmtNum(U.speed[l - 1], 1)),
      b.def.power ? kv('Consommation', '×' + fmtNum(U.power[l - 1], 1)) : b.def.lift ? kv('Vapeur pour monter', '×' + fmtNum(U.speed[l - 1], 1)) : null);
    if (l < max) {
      const next = CO.nextLevel(b), price = CO.upgradePrice(b), tech = TECHS[CO.upgradeTech(l + 1)];
      if (!next) box.appendChild(h('div', { class: 'small lock', text: '🔒 Niveau ' + U.names[l] + ' : recherche ' + tech.name }));
      else box.appendChild(h('button', { class: 'btn primary', disabled: CO.state.money < price,
        text: '⬆ Niveau ' + U.names[l] + ' (×' + fmtNum(U.speed[l], 1) + ') · ' + CO.fmt(price) + ' ¢',
        onclick: function () { if (CO.history.upgrade([b])) CO.emit('toast', b.def.name + ' : niveau ' + U.names[b.lvl - 1] + '.', 'good'); renderSide(true); } }));
    }
    body.appendChild(section('Amélioration', box));
  }

  /** Kéora: the quantum network a building is part of (tubes, silos...) or touches (users). */
  function networkInfo(body, b) {
    if (b.site || CO.planet().transport !== 'tubes') return;
    const n = b.knet, mem = CO.tubes.member(b);
    if (!n) { body.appendChild(section('Réseau quantique', h('div', { class: 'small', style: 'color:#b9a8ff', text: 'Ne touche aucun tube : le réseau ne lui apporte rien.' }))); return; }
    const box = h('div', { class: 'icard flat' },
      kv('Transferts', fmtNum(n.flow, 1) + ' / ' + fmtNum(n.rate, 1) + ' par seconde'),
      kv('En circulation', n.pool.length + ' / ' + CO.tubes.capOf(n) + ' objets'),
      h('div', { class: 'small', text: n.tubes + ' tube(s) · ' + n.users.length + ' bâtiment(s) relié(s) · ' + n.silos.length + ' silo(s) · ' + n.boosters.length + ' accélérateur(s)' + (n.relays.length ? ' · ' + n.relays.length + ' relais' : '') }));
    if (mem) { const c = CO.tubes.contents(n); if (Object.keys(c).length) box.appendChild(stockChips(c)); }
    else {
      const w = CO.tubes.wantedBy(b);
      if (w.length) box.appendChild(h('div', { class: 'small', text: 'Demande au réseau : ' + w.map(itemName).join(', ') }));
    }
    body.appendChild(section('Réseau quantique', box));
  }

  /** Pipe networks a building belongs to (pipes, tanks) or uses (pumps, steam plants, refineries). */
  function fluidInfo(body, b) {
    if (b.site) return;
    const nets = b.fnet ? [b.fnet] : b.fnets;
    if (!nets || (!b.fnet && !b.def.fluidIO)) return;
    if (!nets.length) { body.appendChild(section('Fluides', h('div', { class: 'small', text: 'Aucun bout de tuyau ne le touche.' }))); return; }
    const box = h('div', { class: 'icard flat' });
    const fout = b.kind === 'machine' && b.recipe && RECIPES[b.recipe].fout;
    if (fout) Object.keys(fout).forEach(function (k) {           // Borée: where each gas of the machine goes
      const ok = nets.filter(function (n) { return !n.only || n.only === k; });
      const room = CO.fluid.room(b, k);
      box.appendChild(kv('Rejette : ' + itemName(k), !ok.length ? 'aucun tuyau' : ok.every(function (n) { return n.only; }) ? 'torchère collée' : !CO.fluid.hasNet(b, k) ? 'rien ne s’en sert au bout' : room < fout[k] ? 'tuyaux pleins' : 'tuyau relié'));
    });
    nets.forEach(function (n) {
      if (n.only) { if (b === n.flare) box.appendChild(kv('Collée à', n.users[1].def.name + ' : pas besoin de tuyau')); return; }
      const fl = CO.fluid.contents(n);
      if (!fl.length) box.appendChild(kv('Réseau vide', '0 / ' + CO.fmt(n.cap)));
      fl.forEach(function (e) {
        box.appendChild(kv(itemName(e[0]), CO.fmt(Math.round(e[1])) + ' / ' + CO.fmt(n.cap)));
        box.appendChild(h('div', { class: 'bar' }, h('i', { style: 'width:' + (e[1] / n.cap * 100) + '%;background:' + ITEMS[e[0]].color })));
      });
      box.appendChild(h('div', { class: 'small', text: n.parts.length + ' tuyau(x) / cuve(s) · ' + n.users.length + ' bâtiment(s) relié(s)' + (fl.length > 1 ? ' · chaque fluide a sa place, aucun ne gêne l’autre' : '') }));
    });
    if (b.fnet) CO.fluid.contents(b.fnet).forEach(function (e) {
      box.appendChild(h('button', { class: 'btn', text: 'Vider : ' + itemName(e[0]).toLowerCase() + ' (perd ' + CO.fmt(Math.round(e[1])) + ')',
        onclick: function () { CO.fluid.purge(b, e[0]); CO.emit('inspect'); } }));
    });
    const pipes = nets.filter(function (n) { return !n.only; }).length;
    body.appendChild(section(pipes > 1 ? 'Fluides (' + pipes + ' réseaux)' : 'Fluides', box));
  }

  /** Sylve: crew, tools and pause of a building; residents and stocks of a house; contents of a warehouse. */
  function colonyInfo(body, b) {
    if (!CO.colony.active() || b.site) return;
    if (b.kind === 's_house') {
      body.appendChild(section('Habitants', h('div', { class: 'icard flat' },
        kv('Habitants', b.res + ' / ' + b.def.beds), kv('Bien-être', Math.round(b.sat * 100) + ' %'),
        kv('Eau', b.water + ' / ' + CO.colony.STOCK), kv('Nourriture', CO.colony.foodTotal(b) + ' / ' + CO.colony.STOCK),
        stockChips(b.food))));
      body.appendChild(section('Métier des habitants', houseJobPicker([b])));
      return;
    }
    if ((b.kind === 's_store' || b.kind === 'port') && b.q) { body.appendChild(section('Contenu', stockChips(countBy(b.q)))); }
    if (!b.def.crew) return;
    const need = CO.colony.crewNeed(b);
    body.appendChild(section('Équipe', h('div', { class: 'icard flat' },
      kv('Producteurs', (b.crew || 0) + ' / ' + need + (b.postCrew ? ' (dont ' + b.postCrew + ' du poste « ' + CO.colony.POSTS[CO.colony.postOf(b.type)].name + ' »)' : '')), kv('Outils', (b.tools == null ? 1 : b.tools) + ' / ' + CO.colony.TOOLS_MAX),
      kv('Vitesse', Math.round((b.pw || 0) * 100) + ' %'),
      h('button', { class: 'btn small', text: b.paused ? '▶ Reprendre' : '⏸ Mettre en pause', onclick: function () { b.paused = !b.paused; renderSide(true); } }))));
  }
  const JOB_LABEL = { builder: 'Constructeurs', porter: 'Transporteurs', producer: 'Producteurs' };
  /** Sylve: buttons giving the residents of these houses a job (or leaving it automatic). */
  function houseJobPicker(list) {
    const cur = list.every(function (x) { return (x.job || null) === (list[0].job || null); }) ? list[0].job || null : undefined;
    const row = h('div', { class: 'job-pick' });
    [null, 'builder', 'porter', 'producer'].forEach(function (j) {
      row.appendChild(h('button', { class: 'btn small' + (cur === j ? ' primary' : ''), text: j ? JOB_LABEL[j] : 'Automatique', onclick: function () {
        CO.colony.setHouseJob(list, j); renderSide(true);
      } }));
    });
    const posts = h('div', { class: 'job-pick posts' });
    Object.keys(CO.colony.POSTS).forEach(function (k) {
      const P = CO.colony.POSTS[k], j = 'post:' + k;
      posts.appendChild(h('button', { class: 'btn small' + (cur === j ? ' primary' : ''), 'data-tip': P.name + '|' + P.types.map(function (t) { return BUILDINGS[t].name; }).join(', '),
        onclick: function () { CO.colony.setHouseJob(list, j); renderSide(true); } }, itemIcon(P.icon, 2), h('span', { text: ' ' + P.name })));
    });
    return h('div', null, row,
      h('div', { class: 'small', style: 'margin-top:8px', text: 'Ou un poste précis :' }), posts,
      h('p', { class: 'small', text: 'Les habitants d’une maison à métier font tous ce métier (et partent de chez eux) ; ceux des maisons « Automatique » sont répartis selon les besoins (onglet Colonie). Sur un poste, ils font d’abord tourner les bâtiments de ce poste ; ceux qui n’y ont pas de place portent pour lui : ils emportent sa production et lui apportent ses matières. Pastille sur la maison : orange constructeurs, bleu transporteurs, vert producteurs (avec le produit du poste).' }));
  }
  /** Sylve: the player's orders on a building or a site (priority, colonists attached to it). */
  function ordersInfo(body, b) {
    if (!CO.colony.active()) return;
    const Pt = CO.porters, canP = Pt.canPrio(b), canA = Pt.canAssign(b);
    if (!canP && !canA) return;
    const box = h('div', { class: 'icard flat' });
    if (b.kind === 'port') box.appendChild(kv('Dockers du Port', Pt.count('docker') + ' · toujours là'));
    if (canP) box.appendChild(h('div', { class: 'actions' }, h('button', { class: 'btn small' + (b.prio ? ' primary' : ''),
      text: b.prio ? '⚑ Prioritaire · retirer' : '⚑ Rendre prioritaire', onclick: function () { Pt.setPrio([b], !b.prio); renderSide(true); } })));
    if (canA) {
      const n = b.assign || 0, here = Pt.pinnedTo(b).length;
      box.appendChild(h('div', { class: 'job-row' }, h('span', { class: 'job-name', text: b.site ? 'Constructeurs attitrés' : 'Transporteurs attitrés' }),
        h('button', { class: 'btn small', text: '−', disabled: n <= 0, onclick: function () { Pt.setAssign(b, n - 1); renderSide(true); } }),
        h('b', { text: n ? here + ' / ' + n : '0' }),
        h('button', { class: 'btn small', text: '+', disabled: n >= Pt.MAX_ASSIGN, onclick: function () { Pt.setAssign(b, n + 1); renderSide(true); } })));
    }
    box.appendChild(h('p', { class: 'small', text: b.site
      ? 'Prioritaire : ses matériaux arrivent avant ceux des autres chantiers et un constructeur le prend en premier. Constructeurs attitrés : ils ne travaillent que là, vont chercher eux-mêmes ce qui manque, et sont libérés une fois le bâtiment fini.'
      : b.kind === 'port' ? 'Les 4 dockers sont des hommes à tout faire, en plus des habitants (ils ne vivent pas dans les maisons) : ils bâtissent d’abord les chantiers, puis distribuent le stock du Port et lui apportent ce que l’étape et les contrats demandent, puis aident à porter ailleurs. Tu peux lui attitrer des transporteurs en plus.'
      : 'Prioritaire : on lui apporte en premier ce qu’il demande, on emporte tout de suite ce qu’il produit, et son équipe passe avant les autres. Transporteurs attitrés : ils ne portent que pour lui (ses matières, ses produits, ' + (b.kind === 's_house' ? 'son eau et sa nourriture' : 'ses outils') + ').' }));
    if (n0(b) > here0(b)) box.appendChild(h('div', { class: 'small warn-text', text: 'Pas assez de ' + (b.site ? 'constructeurs' : 'transporteurs') + ' libres pour tous : les autres viendront quand il y en aura (onglet Colonie).' }));
    body.appendChild(section('Ordres', box));
  }
  function n0(b) { return b.assign || 0; }
  function here0(b) { return CO.porters.pinnedTo(b).length; }
  /** Sylve: what slows the colony down right now, the most important first; each may name a building to look at. */
  function slowReasons() {
    const C = CO.colony, Pt = CO.porters, list = CO.world.list, out = [];
    const hs = list.filter(function (b) { return b.kind === 's_house' && !b.site; });
    const rate = C.rate(), pop = C.pop(), beds = C.beds(), j = C.jobs(), pc = Math.round(rate * 100);
    const kinds = function (h) { let n = 0; for (const k in h.food) if (h.food[k] > 0) n++; return n; };
    if (pop && rate < 0.995) {
      const hungry = hs.filter(function (h) { return h.res && h.sat < 0.99; });
      out.push({ t: 'Bien-être ' + pc + ' % : tout le travail (marche, construction, production) va à ' + pc + ' % de sa vitesse.' + (hungry.length ? ' ' + hungry.length + ' maison(s) ont manqué d’eau ou de nourriture au dernier repas : plus de Puits et de Cueilleurs près d’elles, et des transporteurs.' : ''), b: hungry[0] });
    }
    const mono = hs.filter(function (h) { return h.res && kinds(h) < 2; });
    if (pop && mono.length) out.push({ t: mono.length + ' maison(s) n’ont qu’une sorte de nourriture : avec deux (baies, poisson fumé, pain…), +10 % de bien-être.', b: mono[0] });
    if (pop < beds && rate < 0.9) out.push({ t: (beds - pop) + ' lit(s) libre(s), mais aucun habitant n’arrive sous 90 % de bien-être.' });
    const crewed = list.filter(function (b) { return !b.site && b.def.crew && !b.paused && C.canWork(b); });
    const noTools = crewed.filter(function (b) { return b.tools === 0; });
    if (noTools.length) out.push({ t: noTools.length + ' bâtiment(s) sans outils : deux fois moins vite. ' + (CO.state.tech.s_mining ? 'La Forge en fabrique (lingot de fer + planche).' : 'Les outils se font à la Forge (recherche Mines).'), b: noTools[0] });
    const partial = crewed.filter(function (b) { return (b.crew || 0) < C.crewNeed(b); });
    if (partial.length) {
      const miss = partial.reduce(function (s, b) { return s + C.crewNeed(b) - (b.crew || 0); }, 0);
      out.push({ t: partial.length + ' bâtiment(s) avec une équipe incomplète (' + miss + ' producteur(s) manquent) : ils tournent au ralenti. Il faut plus d’habitants, une maison sur Producteurs, ou moins de transporteurs.', b: partial[0] });
    }
    if (j.idle) out.push({ t: j.idle + ' habitant(s) sans travail : leurs maisons ont le métier Producteurs, mais aucun bâtiment n’a de place pour eux. Remets-en en Automatique, ou donne-leur un poste.', b: hs.find(function (h) { return h.job === 'producer'; }) });
    const fxp = C.fixedJobs().posts;
    for (const k in fxp) {
      const PO = C.POSTS[k];
      if (!list.some(function (b) { return !b.site && PO.types.indexOf(b.type) >= 0; })) out.push({ t: fxp[k] + ' habitant(s) au poste « ' + PO.name + ' », mais aucun de ses bâtiments n’est construit : ils n’ont rien à faire.', b: hs.find(function (h) { return h.job === 'post:' + k; }) });
    }
    const sites = CO.world.sites;
    if (sites.length && !j.builder) out.push({ t: 'Aucun constructeur parmi les habitants' + (pop && hs.every(function (h) { return h.job || !h.res; }) && !C.fixedJobs().builder ? ' (toutes les maisons ont un métier, aucune sur Constructeurs)' : '') + ' : seuls les 4 dockers bâtissent les ' + sites.length + ' chantier(s).', b: sites[0] });
    const np = Pt.count('porter');
    if (np && Pt.busy('porter') >= np && Pt.backlog > np * 4) out.push({ t: 'Transporteurs débordés : tous occupés, environ ' + Math.round(Pt.backlog / 10) * 10 + ' objets attendus. Plus de transporteurs (maisons sur Transporteurs), des Entrepôts près des ateliers, des Chemins.' });
    if (Pt.lacking.length) out.push({ t: 'Introuvable pour les chantiers : ' + Pt.lacking.map(function (k) { return itemName(k).toLowerCase(); }).join(', ') + ' (voir le message en bas de l’écran).' });
    if (list.length > 12 && !list.some(function (b) { return b.kind === 's_road' && !b.site; })) out.push({ t: 'Aucun chemin : sur un Chemin on marche deux fois plus vite (trois sur une Route pavée).' });
    return out;
  }
  UI.slowReasons = slowReasons;

  /** Sylve: the family a crewed building belongs to, for the colony's needs. */
  const NEED_GROUP = { s_well: 'Eau', s_pump: 'Eau', s_gatherer: 'Nourriture', s_fisher: 'Nourriture', s_smokehouse: 'Nourriture', s_mill: 'Nourriture',
    s_bakery: 'Nourriture', s_kitchen: 'Nourriture', s_lumber: 'Bois et matériaux', s_quarry: 'Bois et matériaux', s_claypit: 'Bois et matériaux',
    s_sawmill: 'Bois et matériaux', s_kiln: 'Bois et matériaux', s_mine: 'Mines et métaux', s_forge: 'Mines et métaux', s_goldsmith: 'Mines et métaux',
    s_weaver: 'Tissage et navire', s_shipyard: 'Tissage et navire', s_lab: 'Recherche' };
  /**
   * Sylve: how many residents the colony needs to run every building with a full crew, counting the porters
   * (30 % kept by the automatic split), the builders, and the wells and gatherers to add so that all of them
   * drink and eat (1 water + 1 food per minute each). Production capacities are at full crew and well-being.
   */
  function colonyNeeds() {
    const C = CO.colony, list = CO.world.list, pop = C.pop(), beds = C.beds(), j = C.jobs();
    const groups = {}, order = ['Eau', 'Nourriture', 'Bois et matériaux', 'Mines et métaux', 'Tissage et navire', 'Recherche', 'Autres'];
    let producers = 0, waterCap = 0, foodCap = 0, waterUse = 0;
    list.forEach(function (b) {
      if (b.site || !b.def.crew) return;
      const n = C.crewNeed(b);
      let g = NEED_GROUP[b.type] || 'Autres';
      if (b.type === 's_field') g = b.recipe === 'flax' ? 'Tissage et navire' : 'Nourriture';
      (groups[g] = groups[g] || { n: 0, c: 0 }); groups[g].n += n; groups[g].c++;
      if (!b.paused) producers += n;
      if (b.paused) return;
      if (b.kind === 'drill' && b.ore) {
        const r = b.n / (b.w * b.h) * b.def.rate * CO.mods.drill * CO.lvlSpeed(b);
        if (b.ore === 'water_pail') waterCap += r; else if (ITEMS[b.ore] && ITEMS[b.ore].food) foodCap += r;
      } else if (b.kind === 'machine' && b.recipe) {
        const rec = RECIPES[b.recipe], k = CO.lvlSpeed(b);
        for (const o in rec.out) if (ITEMS[o].food) foodCap += CO.machineRate(rec, o) * k;
        if (rec.in.water_pail) { const o = Object.keys(rec.out)[0]; waterUse += CO.machineRate(rec, o) * k * rec.in.water_pail / rec.out[o]; }
      }
    });
    const builders = j.builder, wellRate = BUILDINGS.s_well.rate * CO.mods.drill, gathRate = BUILDINGS.s_gatherer.rate * CO.mods.drill;
    let N = Math.max(1, pop), addW = 0, addF = 0;
    for (let i = 0; i < 12; i++) {                     // residents need water and food, which need producers, who are residents…
      const people = Math.max(N, pop);
      addW = Math.max(0, Math.ceil((people / 60 + waterUse - waterCap) / wellRate));
      addF = Math.max(0, Math.ceil((people / 60 - foodCap) / gathRate));
      const prod = producers + addW * BUILDINGS.s_well.crew + addF * BUILDINGS.s_gatherer.crew;
      N = Math.ceil((prod + builders) / 0.7);
    }
    const prod = producers + addW * BUILDINGS.s_well.crew + addF * BUILDINGS.s_gatherer.crew;
    return { groups: order.filter(function (g) { return groups[g]; }).map(function (g) { return { name: g, n: groups[g].n, c: groups[g].c }; }),
      producers: producers, builders: builders, porters: Math.max(0, N - prod - builders), N: N, pop: pop, beds: beds,
      waterCap: waterCap * 60, foodCap: foodCap * 60, waterUse: waterUse * 60, addW: addW, addF: addF };
  }
  UI.colonyNeeds = colonyNeeds;
  function needsSection(body) {
    const d = colonyNeeds(), box = h('div', { class: 'icard flat' });
    box.appendChild(h('p', { class: 'small', text: 'Pour faire tourner tous tes bâtiments avec leur équipe complète :' }));
    d.groups.forEach(function (g) { box.appendChild(kv(g.name, g.n + ' producteur' + (g.n > 1 ? 's' : '') + ' · ' + g.c + ' bâtiment' + (g.c > 1 ? 's' : ''))); });
    if (d.addW) box.appendChild(kv('Puits à ajouter', d.addW + ' (' + d.addW * BUILDINGS.s_well.crew + ' producteurs)'));
    if (d.addF) box.appendChild(kv('Cueilleurs à ajouter', d.addF + ' (' + d.addF * BUILDINGS.s_gatherer.crew + ' producteurs)'));
    box.appendChild(kv('Constructeurs', String(d.builders)));
    box.appendChild(kv('Transporteurs (30 % au moins)', String(d.porters)));
    box.appendChild(h('div', { class: 'need-top' }, h('b', { text: 'Habitants nécessaires' }), h('b', { text: String(d.N) })));
    const extra = d.N - d.beds;
    box.appendChild(h('p', { class: 'small', text: extra > 0
      ? 'Il manque ' + extra + ' lit(s) : environ ' + Math.ceil(extra / 4) + ' hutte(s), ou ' + Math.ceil(extra / 8) + ' maison(s), ou ' + Math.ceil(extra / 16) + ' longère(s) de plus. Tu as ' + d.pop + ' habitant(s) pour ' + d.beds + ' lits.'
      : d.N > d.pop ? 'Assez de lits (' + d.beds + ') : il faut que la colonie grandisse jusqu’à ' + d.N + ' habitants (bien-être d’au moins 90 % pour que de nouveaux arrivent).'
      : 'Tes ' + d.pop + ' habitants suffisent' + (d.pop > d.N ? ' (' + (d.pop - d.N) + ' de plus que nécessaire : ils deviennent transporteurs)' : '') + '.' }));
    const people = Math.max(d.N, d.pop), wNeed = people + d.waterUse;
    box.appendChild(kv('Eau nécessaire', CO.fmt(wNeed) + ' seaux/min'));
    box.appendChild(kv('Eau produite (au mieux)', CO.fmt(d.waterCap) + ' seaux/min'));
    box.appendChild(kv('Nourriture nécessaire', CO.fmt(people) + '/min'));
    box.appendChild(kv('Nourriture produite (au mieux)', CO.fmt(d.foodCap) + '/min'));
    box.appendChild(h('p', { class: 'small', text: 'Chaque habitant boit 1 seau et mange 1 portion par minute' + (d.waterUse ? ' (et les boulangeries et cuisines utilisent de l’eau)' : '') + '. Capacités à équipe complète et 100 % de bien-être : à ' + Math.round(CO.colony.rate() * 100) + ' %, tout va ' + (CO.colony.rate() < 0.995 ? 'moins vite.' : 'à pleine vitesse.') + ' Un Puits fait ' + CO.fmt(BUILDINGS.s_well.rate * 60) + ' seaux/min, un Cueilleur ' + CO.fmt(BUILDINGS.s_gatherer.rate * 60) + ' baies/min.' }));
    body.appendChild(section('Besoins de la colonie', box));
  }
  /** Colonie tab (Sylve): population, well-being, jobs. */
  function renderColony(body) {
    const C = CO.colony, j = C.jobs(), hs = CO.world.list.filter(function (b) { return b.kind === 's_house' && !b.site; });
    let water = 0, food = 0;
    hs.forEach(function (x) { water += x.water; food += C.foodTotal(x); });
    body.appendChild(h('div', { class: 'icard flat' },
      kv('Habitants', C.pop() + ' / ' + C.beds() + ' lits'), kv('Bien-être', Math.round(C.rate() * 100) + ' %'),
      kv('Eau dans les maisons', String(water)), kv('Nourriture dans les maisons', String(food)),
      h('p', { class: 'small', text: 'Le bien-être règle la vitesse de tout le travail. Avec des lits libres et un bien-être d’au moins 90 %, jusqu’à 10 habitants arrivent toutes les 30 s ; sous 40 % pendant 90 s, ils commencent à partir. Deux sortes de nourriture dans une maison : +10 %.' })));
    const why = slowReasons(), wbox = h('div', { class: 'icard flat' });
    if (!why.length) wbox.appendChild(h('div', { class: 'small', text: 'Rien ne ralentit la colonie en ce moment.' }));
    why.forEach(function (r) {
      wbox.appendChild(h('div', { class: 'why-row' }, h('span', { class: 'small', text: '• ' + r.t }),
        r.b ? h('button', { class: 'btn small', text: 'Voir', onclick: function () { CO.input.focus(r.b); } }) : null));
    });
    body.appendChild(section('Pourquoi c’est lent ?', wbox));
    needsSection(body);
    const row = function (role, label, help) {
      const editable = role !== 'producer';
      return h('div', { class: 'job-row' }, h('span', { class: 'job-name', text: label, 'data-tip': label + '|' + help }),
        editable ? h('button', { class: 'btn small', text: '−', onclick: function () { C.setJob(role, j[role] - 1); renderSide(true); } }) : null,
        h('b', { text: String(j[role]) + (role === 'producer' ? ' / ' + j.need : '') }),
        editable ? h('button', { class: 'btn small', text: '+', onclick: function () { C.setJob(role, j[role] + 1); renderSide(true); } }) : null);
    };
    body.appendChild(section('Métiers', h('div', null,
      h('label', { class: 'auto-row' }, h('input', { type: 'checkbox', checked: C.auto() ? true : null, onchange: function (e) { C.setAuto(e.target.checked); renderSide(true); } }), h('span', { text: ' Répartition automatique' })),
      row('builder', 'Constructeurs', 'Vont bâtir les chantiers dont les matériaux sont arrivés. En attendant, ils vont chercher eux-mêmes ce qui manque aux chantiers, ou aident les transporteurs.'),
      row('porter', 'Transporteurs', 'Portent tout : eau et nourriture des maisons, matériaux des chantiers, entrées des machines, livraisons au Port.'),
      row('producer', 'Producteurs', 'Travaillent dans les bâtiments qui ont du travail (équipe présente / voulue). Un bâtiment sans matières ou plein ne garde personne. Ils prennent ceux qui restent.'),
      h('div', { class: 'job-row' }, h('span', { class: 'job-name', text: 'Dockers du Port', 'data-tip': 'Dockers du Port|Toujours 4, en plus des habitants (ils ne mangent pas dans les maisons). Hommes à tout faire : ils bâtissent les chantiers, distribuent le stock du Port et lui apportent ce que l’étape demande, puis aident à porter.' }),
        h('b', { text: String(CO.porters.count('docker')) })),
      j.idleBuildings ? h('div', { class: 'small', text: j.idleBuildings + ' bâtiment(s) sans travail en ce moment (sans matières ou pleins) : ils ne retiennent aucun producteur.' }) : null,
      (function () {
        const fx = C.fixedJobs(), parts = C.JOBS.filter(function (k) { return fx[k]; }).map(function (k) { return fx[k] + ' ' + JOB_LABEL[k].toLowerCase(); });
        return h('div', { class: 'small', text: parts.length ? 'Fixés par les maisons à métier : ' + parts.join(', ') + '.' : 'Astuce : inspecte une maison pour donner un métier ou un poste à ses habitants.' });
      })(),
      (function () {
        const fx = C.fixedJobs(), carry = C.postCarriers(), keys = Object.keys(fx.posts);
        if (!keys.length) return null;
        const box = h('div', null, h('div', { class: 'small', style: 'margin-top:6px', text: 'Postes (maisons attribuées) :' }));
        keys.forEach(function (k) {
          const P = C.POSTS[k], n = fx.posts[k], c = carry[k] || 0, built = CO.world.list.filter(function (b) { return !b.site && P.types.indexOf(b.type) >= 0; }).length;
          box.appendChild(h('div', { class: 'job-row' }, itemIcon(P.icon, 2), h('span', { class: 'job-name', text: P.name }),
            h('b', { text: n + ' hab.' }), h('span', { class: 'small', text: built ? (n - c) + ' au travail · ' + c + ' portent' : 'aucun bâtiment : ils portent' })));
        });
        return box;
      })(),
      j.idle ? h('div', { class: 'small', text: j.idle + ' habitant(s) sans travail.' }) : null,
      h('p', { class: 'small', text: '+ ou − passe en répartition manuelle : tu fixes constructeurs et transporteurs, les producteurs prennent le reste.' }))));
    const orders = CO.world.list.filter(function (b) { return b.prio || b.assign > 0; });
    const box = h('div', null);
    orders.slice(0, 30).forEach(function (b) {
      const here = CO.porters.pinnedTo(b).length, tags = [];
      if (b.prio) tags.push('⚑');
      if (b.assign > 0) tags.push(here + '/' + b.assign + (b.site ? ' constr.' : ' transp.'));
      box.appendChild(h('div', { class: 'job-row' }, h('span', { class: 'job-name', text: b.def.name + (b.site ? ' (chantier)' : '') }),
        h('b', { text: tags.join(' · ') }),
        h('button', { class: 'btn small', text: 'Voir', onclick: function () { CO.input.focus(b); } })));
    });
    if (orders.length) box.appendChild(h('div', { class: 'actions' }, h('button', { class: 'btn small', text: 'Tout effacer', onclick: function () {
      CO.porters.setPrio(orders, false); orders.forEach(function (b) { if (b.assign) CO.porters.setAssign(b, 0); }); renderSide(true);
    } })));
    else box.appendChild(h('p', { class: 'small', text: 'Aucun ordre. Inspecte un bâtiment ou un chantier : ⚑ Prioritaire (touche P) le fait servir avant le reste, et tu peux lui attitrer des habitants.' }));
    body.appendChild(section('Ordres' + (orders.length ? ' (' + orders.length + ')' : ''), box));
  }

  /** Cheap signature of what the current tab displays: re-render only when it changes. */
  function signature() {
    const st = CO.state;
    switch (tab) {
      case 'station': return st.planet + ':' + st.reached + ':' + JSON.stringify(st.orbit) + st.phase + ':' + JSON.stringify(st.phaseHave) + ':' + JSON.stringify(st.tech) + ':' + CO.ghostStats().cost + ':' + contractSig();
      case 'research': return st.research + JSON.stringify(st.researchProg) + JSON.stringify(st.tech) + JSON.stringify(st.researchBank) + st.researchQueue.join() + CO.world.list.length;
      case 'stats': return Math.floor(simTime) + ':' + st.phase;
      case 'colony': return slowReasons().map(function (r) { return r.t; }).join('|') + ':' + JSON.stringify(colonyNeeds()) + ':' + CO.colony.pop() + ':' + CO.colony.beds() + ':' + Math.round(CO.colony.rate() * 100) + ':' + JSON.stringify(CO.colony.jobs()) + CO.colony.auto() + ':' + ordersSig() + JSON.stringify(CO.colony.fixedJobs());
      case 'plans': return CO.plans.rev + ':' + !!CO.input.blueprintOfSelection() + ':' + JSON.stringify(st.tech);
      case 'info': {
        const b = CO.input.get().inspected;
        const sel = CO.input.get().selection.length;
        if (!b || b.dead) return 'none' + sel + ':' + CO.input.get().selection.reduce(function (s, x) { return s + (x.lvl || 1) + (x.prio ? 100 : 0) + (x.job ? 1000 * (1 + CO.colony.JOBS.indexOf(x.job)) : 0); }, 0) + ':' + Math.floor(st.money / 100);
        const coSig = CO.colony.active() ? ':' + (b.job || '') + ':' + (b.prio ? 1 : 0) + ':' + (b.assign || 0) + ':' + CO.porters.pinnedTo(b).length + ':' + CO.porters.count('docker') + (b.site ? ':' + CO.porters.buildersOn(b) + ':' + Math.round(CO.porters.workLeft(b) * 4) + ':' + Math.round(b.site.p * 2) : '') + ':' + (b.crew || 0) + ':' + b.tools + ':' + !!b.paused + ':' + (b.res || 0) + ':' + (b.water || 0) + ':' + JSON.stringify(b.food || 0) + ':' + Math.round((b.sat || 0) * 100) + ':' + (b.q ? b.q.length : '') + ':' + (b.site && b.site.got ? JSON.stringify(b.site.got) : '') : '';
        const labSig = coSig + (b.kind === 'lab' ? JSON.stringify(st.researchProg) + JSON.stringify(st.researchBank) + st.researchQueue.join() : '');
        const rtSig = b.kind === 'router' ? ':' + (b.slot !== null && b.timer > 2 ? b.slot : '') : b.items && b.items.length && b.items[0].p >= 1 ? ':' + b.items[0].t : '';
        const drvSig = rtSig + (b.kind === 'driver' ? (b.target || '') + ':' + !!CO.sim.driverTarget(b) : '');
        const fns = b.fnet ? [b.fnet] : b.fnets || [];
        const flSig = fns.map(function (n) { return CO.fluid.contents(n).map(function (e) { return e[0] + Math.round(e[1]); }).join('+'); }).join(',');
        const lpSig = b.kind === 'launch_pad' ? b.parts + b.phase + b.payload + JSON.stringify(st.orbit) : '';
        const drSig = lpSig + (b.drones ? b.drones.map(function (d) { return d.state[0]; }).join('') : '');
        const pwSig = drSig + flSig + ':' + Math.round((b.pw || 0) * 100) + (b.net ? ':' + Math.round(b.net.supply) + '/' + Math.round(b.net.demand) + '/' + b.net.cons.length + '/' + b.net.nodes.length : '') + (b.fuel != null ? ':' + b.fuel : '');
        const kSig = (b.knet ? ':' + b.knet.pool.length + ':' + Math.round(b.knet.flow * 10) + ':' + Math.round(b.knet.rate) : '') + (b.charge != null ? ':' + Math.round(b.charge / 300) + b.mode : '')
          + (b.kind === 'krelay' ? ':' + !!CO.tubes.relayTarget(b) : '') + (b.def.light ? ':' + Math.round(CO.daylight() * 20) : '');
        return pwSig + kSig + ':L' + b.lvl + (CO.nextLevel(b) ? 'u' + (CO.state.money >= CO.upgradePrice(b)) : '') + b.id + ':' + (b.site ? 'S' + !!b.site.w + b.site.paid : '') + ':' + b.dir + ':' + b.recipe + ':' + b.filter + ':' + b.status + ':' + (b.items ? b.items.length : b.q ? b.q.length : '') + ':' + JSON.stringify(b.inBuf || 0) + ':' + (b.outBuf ? b.outBuf.length : b.out ? b.out.length : '') + ':' + (st.research || '') + ':' + CO.mods.machine + ':' + CO.mods.drill + ':' + CO.mods.chest + labSig + drvSig;
      }
    }
    return '';
  }
  function ordersSig() {
    if (!CO.colony.active()) return '';
    let s = '';
    CO.world.list.forEach(function (b) { if (b.prio || b.assign > 0) s += b.id + (b.prio ? 'p' : '') + (b.assign || 0) + '/' + CO.porters.pinnedTo(b).length + ','; });
    return s;
  }
  function renderSide(force) {
    const body = $('tabbody');
    if (!force && (pressing || signature() === lastSig)) return;
    lastSig = signature();
    const sc = body.scrollTop;
    body.innerHTML = ''; stationCv = null; live = null;
    ({ station: renderStation, colony: renderColony, research: renderResearch, stats: renderStats, plans: renderPlans, info: renderInfo })[tab](body);
    body.scrollTop = sc;
  }

  // ----------------------------------------------------------- phase dialogs
  CO.on('phase', function (index, p) {
    const st = CO.state, P = CO.planet(), total = CO.PHASES.length, last = index === total - 1, k = st.planet;
    const cv = h('canvas', { class: 'station-cv big', width: 192, height: 128 });
    CO.drawStation(cv, index + 1, 0, 0);
    const next = CO.getPhase(index + 1), Q = CO.PLANETS[k + 1];
    const ext = isFinite(P.maxExt) ? ' (' + P.maxExt + ' en tout)' : '';
    let title, lines, buttons = [{ label: 'Continuer', primary: true }];
    if (next.done) {                                  // the last extension: the goal is complete
      title = P.done + ' !';
      lines = [k === 0 ? 'La station est complète : tous ses modules brillent en orbite. Elle est prête pour le grand voyage.' : 'Le portail est complet.'];
      if (Q) {
        lines.push('Un nouveau monde t’attend : ' + Q.name + '. ' + Q.desc + ' Flèche ▶ au-dessus de l’image ' + P.goalOf + ' (onglet Station) pour y aller, et ◀ pour revenir.');
        buttons = [{ label: 'Plus tard' }, { label: 'Voyager vers ' + Q.name + ' ▶', primary: true, run: function () { UI.travel(k + 1); } }];
      }
    } else if (last) {
      title = k === 0 ? 'La station est en orbite !' : 'Le portail est ouvert !';
      lines = [k === 0 ? 'La station est lancée et en orbite. Ce que tu as bâti de tes mains brille là-haut. Merci d’avoir pris ton temps !' : 'Le portail stellaire s’allume : un passage vers les étoiles. Merci d’avoir pris ton temps !',
        'Tu peux continuer : de nouvelles extensions seront demandées, de plus en plus grandes' + ext + '. Prochaine étape : ' + next.name + '.'];
    } else {
      title = 'Étape terminée : ' + p.name;
      lines = [p.name + (k === 0 ? ' est installée sur la station.' : ' : c’est fait.'), 'Prochaine étape : ' + next.name + (next.extension ? ext : '') + '.'];
    }
    const body = h('div', null, cv, h('p', { text: lines[0] }), h('p', { class: 'small', text: 'Récompense : +' + CO.fmt(p.reward) + ' ¢' }),
      lines.slice(1).map(function (t) { return h('p', { class: 'small', text: t }); }));
    openModal(title, body, buttons);
    UI.modalAnim = { cv: cv, phase: index + 1, planet: k };
    CO.save.save();
  });
  CO.on('unlock', function () { buildPalette(); });
  CO.on('loaded', function () {
    buildTabs();
    buildPalette(); lastSig = ''; renderSide(true);
    if (CO.save.powerNotice) {
      CO.save.powerNotice = false;
      setTimeout(function () { UI.whenFree(function () {
        openModal('Nouveau : l’électricité', h('div', null,
          h('p', { text: 'Les foreuses, machines et laboratoires ont maintenant besoin de courant pour fonctionner.' }),
          h('p', { text: 'Le Port fournit 150 kW autour de lui. Plus loin, pose des Poteaux électriques (4 ¢, catégorie Énergie de la palette) : chacun alimente les bâtiments qui touchent sa zone et se relie tout seul aux poteaux voisins. Un bâtiment alimenté passe le courant aux bâtiments collés à lui.' }),
          h('p', { text: 'Pour produire plus, construis des Générateurs thermiques et nourris-les de charbon par convoyeur. Le compteur ⚡ en haut indique la production et la demande.' })),
          [{ label: 'Compris', primary: true }]);
      }); }, 300);
    }
  });
  CO.on('research', function () { lastSig = ''; });
  CO.on('land', function () { lastSig = ''; });
  CO.on('workers', function () { lastSig = ''; });
  CO.on('contracts', function () { lastSig = ''; });
  CO.on('orbit', function () { lastSig = ''; });
  CO.on('mission', function (m) {
    const last = m.id === 'mars';
    openModal(last ? 'Cap sur Mars !' : 'Mission accomplie', h('div', null,
      h('p', { text: last ? 'L’expédition est partie : ta station est devenue un port interplanétaire. Bravo, Macalamar ! Les missions profondes continuent pour qui veut aller plus loin.' : m.name + ' : réussi.' }),
      h('p', { class: 'small', text: 'Récompense : ' + m.text + '.' })), [{ label: 'Continuer', primary: true }]);
    CO.save.save();
  });
  CO.on('inspect', function () { if (CO.input.get().inspected) { if (tab !== 'info') setTab('info'); else renderSide(true); } else if (tab === 'info') renderSide(true); });
  CO.on('selection', function () {
    if (CO.input.get().selection.length && tab !== 'info') setTab('info');   // show the batch settings
    else if (tab === 'info') renderSide(true);
  });

  // ----------------------------------------------------------------- per frame
  UI.update = function (dt) {
    simTime = CO.state.time;
    if (itemTipSrc && (!itemTipSrc.isConnected || !itemTipSrc.getClientRects().length)) { itemTip.hidden = true; itemTipKey = null; itemTipSrc = null; }   // hovered element was re-rendered or its dialog closed
    updateTopbar(); updatePalette(); updateToolbar(); updateHint(); updateStatus(); updateOreTip();
    renderSide(false);
    if (live && tab === 'info' && !live.b.dead) live.bar.style.width = (CO.clamp(live.pct(), 0, 1) * 100) + '%';
    if (stationCv && tab === 'station') CO.drawStation(stationCv, CO.state.phase, UI.phaseProgress(), performance.now() / 1000);
    if (UI.modalAnim && !modalEl.hidden) CO.drawStation(UI.modalAnim.cv, UI.modalAnim.phase, 0, performance.now() / 1000, UI.modalAnim.planet);
  };

  // ------------------------------------------------- ore tooltip next to the mouse
  let tipEl = null, tipOre = -1;
  /** ' · recherche X' for a building that needs one (the brine well of Borée is there from the start). */
  function techNote(def) { return def.tech && TECHS[def.tech] ? ' · recherche ' + TECHS[def.tech].name : ' · dès le début'; }
  function updateOreTip() {
    const hv = CO.input.hoverInfo();
    if (hv && hv.mouse && !hv.b && !UI.modalOpen() && CO.world.inBounds(hv.x, hv.y) && !CO.ownsCell(hv.x, hv.y)) { landTip(hv); return; }
    const show = hv && hv.mouse && hv.ore && !hv.b && !UI.modalOpen();
    if (!show) { tipEl.hidden = true; tipOre = -1; return; }
    if (tipOre !== hv.ore) {                               // rebuild only when the hovered ore changes
      tipOre = hv.ore;
      const id = CO.ORE_IDS[hv.ore];
      tipEl.innerHTML = '';
      tipEl.appendChild(itemIcon(id, 3));
      const P = CO.planet(), pump = CO.BUILD_ORDER.filter(function (t) { return BUILDINGS[t].fluid === id || BUILDINGS[t].fluidOre === id; })[0], pd = pump && BUILDINGS[pump];
      tipEl.appendChild(CO.isFluidOre(hv.ore)
        ? h('span', null, h('b', { text: oreLabel(hv.ore) }), h('small', { text: !pd ? 'Liquide'
          : pd.yields ? pd.name + ' : ' + fmtRate(pd.rate * CO.mods.drill) + ' ' + itemName(pd.yields).toLowerCase() + ' (pleine couverture)' + techNote(pd)
          : pd.name + ' : ' + fmtNum(pd.rate, 0) + ' ' + itemName(id).toLowerCase() + '/s (pleine couverture), à relier par des tuyaux' + techNote(pd) }))
        : h('span', null, h('b', { text: itemName(id) }), h('small', { text: 'Gisement · ' + BUILDINGS[P.drill].name + ' : ' + fmtRate(BUILDINGS[P.drill].rate * CO.mods.drill) + ', ' + BUILDINGS[P.drillHeavy].name + ' : ' + fmtRate(BUILDINGS[P.drillHeavy].rate * CO.mods.drill) + ' (pleine couverture)' })));
    }
    tipEl.hidden = false;
    const w = tipEl.offsetWidth, hh = tipEl.offsetHeight;
    tipEl.style.left = Math.min(hv.sx + 16, window.innerWidth - w - 8) + 'px';
    tipEl.style.top = Math.min(hv.sy + 18, window.innerHeight - hh - 8) + 'px';
  }

  /** Tooltip over land not bought yet: price, reachability and the ore it holds. */
  function landTip(hv) {
    const p = CO.plotOf(hv.x, hv.y), ok = CO.plotBuyable(p), price = CO.landPrice(), rich = CO.state.money >= price;
    const key = 'L' + p + ':' + ok + ':' + price + ':' + rich;
    if (tipOre !== key) {
      tipOre = key;
      tipEl.innerHTML = '';
      const ore = CO.plotOre(p), ids = Object.keys(ore).sort(function (a, b) { return ore[b] - ore[a]; });
      tipEl.appendChild(h('span', null,
        h('b', { text: ok ? 'Terrain à vendre · ' + CO.fmt(price) + ' ¢' : 'Terrain hors d’atteinte' }),
        h('small', { text: (ids.length ? 'Gisements : ' + ids.map(function (id) { return itemName(id) + ' (' + ore[id] + ')'; }).join(', ') : 'Aucun gisement') }),
        h('small', { text: !ok ? 'Achète d’abord une parcelle qui touche ton terrain.' : rich ? 'Clic : acheter cette parcelle.' : 'Il te manque ' + CO.fmt(Math.ceil(price - CO.state.money)) + ' ¢.' })));
    }
    tipEl.hidden = false;
    const w = tipEl.offsetWidth, hh = tipEl.offsetHeight;
    tipEl.style.left = Math.min(hv.sx + 16, window.innerWidth - w - 8) + 'px';
    tipEl.style.top = Math.min(hv.sy + 18, window.innerHeight - hh - 8) + 'px';
  }

  // --------------------------------------------- custom tooltips (no native `title` anywhere)
  // Any element can carry one of:
  //   data-item="id"     an item: name, price, where it comes from and at what rate
  //   data-bld="type"    a building: cost, size, every throughput / cadence, description
  //   data-tip="Title|line|line"   a plain tooltip (first part in bold)
  let itemTip = null, itemTipKey = null, itemTipSrc = null;
  const TIP_SEL = '[data-item], [data-bld], [data-tip]';

  function approx(x, unit) {                                          // "4,85 objets/s", prefixed by ≈ when rounded
    const exact = Math.abs(x * 100 - Math.round(x * 100)) < 1e-9;
    return (exact ? '' : '≈ ') + fmtNum(x, 2) + ' ' + unit;
  }
  function tipBody(head, title, lines) {
    const span = h('span', null, h('b', { text: title }));
    lines.forEach(function (l) { if (l) span.appendChild(typeof l === 'string' ? h('small', { text: l }) : l); });
    return [head, span];
  }
  /** One way to get `id`: « Reformeur (clathrate + vapeur) : 10/s ». */
  function makerText(r, id) {
    const main = CO.recOut(r);
    return BUILDINGS[r.machine].name + ' (' + Object.keys(r.in).concat(Object.keys(r.fin || {})).map(itemName).join(' + ').toLowerCase() + ') : ' + fmtNum(CO.machineRate(r, id), 2) + '/s' + (main === id ? '' : ', avec : ' + itemName(main).toLowerCase())
      + (CO.isRecipeUnlocked(r.id) ? '' : ' 🔒 ' + TECHS[r.tech].name);
  }
  /** Where to find a gas a machine lacks, when several buildings make it. */
  function sourcesText(id) {
    const l = CO.makersOf(id);
    return l.length ? ' Ce qui en fait : ' + l.map(function (r) { return makerText(r, id); }).join(' ; ') + '.' : '';
  }
  function itemTipContent(id) {
    const rec = RECIPES[id], it = ITEMS[id], lines = [CO.fmt(it.price) + ' ¢ l’unité'], ways = it.fluid ? CO.makersOf(id) : [];
    if (ways.length > 1) ways.forEach(function (r) { lines.push(makerText(r, id)); });
    else if (rec) {
      const t = CO.craftTime(rec);
      const note = CO.machineNote(rec);
      lines.push('Fabriqué : ' + BUILDINGS[rec.machine].name + ' · ' + fmtRate(CO.machineRate(rec, id)) + ' par machine (cycle ' + fmtTime(t) + (note ? ', ' + note : '') + ')');
      if (!CO.isRecipeUnlocked(id)) lines.push(h('small', { class: 'tip-lock', text: '🔒 Recherche requise : ' + TECHS[rec.tech].name }));
    } else if (ways.length) lines.push(makerText(ways[0], id));
    else if (it.fluid) {
      const pump = CO.BUILD_ORDER.filter(function (t) { return BUILDINGS[t].fluid === id; })[0];
      lines.push(pump ? 'Pompé par : ' + BUILDINGS[pump].name + ' · ' + fmtRate(BUILDINGS[pump].rate) + ' à pleine couverture' : 'Fluide');
    } else {
      const P = CO.planet(it.planet || 0), r = BUILDINGS[P.drill].rate * CO.mods.drill;
      const ex = Object.keys(BUILDINGS).filter(function (t) { return BUILDINGS[t].yields === id; })[0];
      if (ex) lines.push('Rempli par : ' + BUILDINGS[ex].name + ' · ' + fmtRate(BUILDINGS[ex].rate * CO.mods.drill) + ' à pleine couverture');
      else lines.push('Matière première · ' + BUILDINGS[P.drill].name + ' : ' + fmtRate(r) + ' (' + BUILDINGS[P.drillHeavy].name + ' : ' + fmtRate(BUILDINGS[P.drillHeavy].rate * CO.mods.drill) + ')');
    }
    return tipBody(itemIcon(id, 3), it.name, lines);
  }
  /** Every throughput a building type offers, with the current research bonuses. */
  function rateLines(type) {
    const def = BUILDINGS[type], K = CO.sim.K, out = [];
    switch (def.kind) {
      case 'belt':
        out.push('Débit : ' + approx(def.speed / K.gap, 'objets/s') + ' · vitesse ' + fmtNum(def.speed, 2) + ' cases/s'); break;
      case 'tunnel_in': case 'tunnel_out':
        out.push('Débit : ' + approx(K.tunnelSpeed / K.gap, 'objets/s') + ' · jusqu’à ' + K.tunnelRange + (def.jump ? ' cases sautées, à plat ou en descendant' : ' cases sous terre')); break;
      case 'router': {
        const how = { splitter: ' répartis sur 3 sorties', merger: ' fusionnés vers la sortie', overflow: ' : devant, le surplus sur les côtés',
          underflow: ' : sur les côtés, devant quand ils sont pleins', sorter_inv: ' : l’objet filtré sur les côtés, le reste tout droit',
          weight: ' : les lourds tout droit, les légers sur les côtés' };
        out.push('Débit : ' + approx(1 / K.routerDelay, 'objets/s') + (how[routeOf(type)] || '')); break;
      }
      case 'junction': out.push('Débit : ' + approx(1 / K.routerDelay, 'objets/s') + ' dans chaque sens, sans mélange'); break;
      case 'unloader': out.push('Extraction : ' + approx(1 / K.unloadDelay, 'objets/s') + ' depuis un coffre, une machine ou une foreuse voisins'); break;
      case 'chest':
        out.push('Capacité : ' + CO.chestCap(def) + ' objets · sortie ' + approx(1 / K.chestDelay, 'objets/s')); break;
      case 'driver':
        out.push('Débit : ' + fmtRate(def.volley / def.reload, true) +' (salves de ' + def.volley + ' toutes les ' + fmtTime(def.reload) + ')');
        out.push('Portée : ' + def.range + ' cases · réserve ' + def.capacity + ' objets'); break;
      case 'drill': {
        const r = def.rate * CO.mods.drill;
        out.push('Extraction : ' + fmtRate(r) + ' à pleine couverture (' + fmtRate(r / (def.w * def.h)) + ' par case)');
        const P = CO.planet(def.planet || 0);
        const ref = RECIPES[P.refRecipe];
        const item = def.yields || (def.ores && def.ores[0]);
        const f = item ? feeds(item, r, def.planet || 0) : null;
        if (f) out.push(f[0] + ' ' + f[1] + ' à pleine couverture');
        else if (!def.yields && !def.ores && ref) out.push('Alimente ' + fmtNum(r / (CO.machineRate(ref, P.refRecipe) * ref.in[Object.keys(ref.in)[0]] / ref.out[P.refRecipe]), 2) + ' × ' + BUILDINGS[P.smelter].name + ' à pleine couverture');
        break;
      }
      case 'machine':
        CO.recipesFor(type).forEach(function (rec) {
          const t = CO.craftTime(rec), ok = CO.isRecipeUnlocked(rec.id);
          const ins = Object.keys(rec.in).map(function (k) { return rec.in[k] + ' ' + itemName(k); }).concat(Object.keys(rec.fin || {}).map(function (k) { return rec.fin[k] + ' ' + itemName(k); })).join(' + ');
          const note = CO.machineNote(rec);
          out.push(h('small', { class: 'tip-rec' + (ok ? '' : ' locked') }, itemIcon(CO.recOut(rec), 2),
            h('span', { text: (ok ? '' : '🔒 ') + itemName(CO.recOut(rec)) + ' : ' + fmtRate(CO.machineRate(rec, CO.recOut(rec))) + ' · cycle ' + fmtTime(t) + ' · ' + ins + (note ? ' · ' + note : '') })));
        });
        break;
      case 'lab': out.push('Consomme sans limite les objets de la recherche active (le surplus utile part en réserve)'); break;
      case 'seller': out.push(def.planet ? 'Relié au réseau, achète ce qui y reste sans preneur' : 'Achète tout ce qui arrive, sans limite de débit'); break;
      case 'ktube': out.push('Réseau : ' + CO.tubes.BASE + ' transferts/s, + ' + BUILDINGS.k_booster.rate + ' par accélérateur'); break;
      case 'kprism': out.push('Renvoie les faisceaux d’énergie dans le sens de sa flèche · ' + CO.power.RANGE + ' cases'); break;
      case 'ksplit': out.push('Divise les faisceaux d’énergie en trois (devant, gauche, droite) · ' + CO.power.RANGE + ' cases'); break;
      case 'ksilo': out.push('Capacité : ' + def.capacity + ' objets, pris et rendus par le réseau'); break;
      case 'kbooster': out.push('+' + def.rate + ' transferts/s pour son réseau · ' + def.power + ' kW'); break;
      case 'krelay': out.push('Portée : ' + def.range + ' cases · relie deux réseaux de tubes'); break;
      case 'kaccu': out.push('Réserve ' + CO.fmt(def.capacity) + ' kJ · ' + def.rate + ' kW au plus, en charge comme en décharge'); break;
      case 'generator': out.push((def.light ? 'Jusqu’à ' : '') + def.gen + ' kW' + (def.fuel ? ' · ' + itemName(def.fuel) + ' : 1 toutes les ' + def.burn + ' s à pleine charge' : def.light ? ' le jour, rien la nuit' : ' en continu')); break;
      case 'port': out.push('Accepte tout, sans limite de débit (le surplus est revendu)'); break;
    }
    return out;
  }
  function buildingTipContent(type) {
    const def = BUILDINGS[type], lines = [def.cost + ' ¢ · ' + def.w + '×' + def.h];
    rateLines(type).forEach(function (l) { lines.push(l); });
    lines.push(h('small', { class: 'tip-desc', text: def.desc }));
    if (!CO.isBuildingUnlocked(type)) lines.push(h('small', { class: 'tip-lock', text: '🔒 Recherche requise : ' + TECHS[def.tech].name }));
    return tipBody(thumb(type, 36), def.name, lines);
  }
  function textTipContent(txt) {
    const parts = txt.split('|');
    return tipBody(null, parts[0], parts.slice(1));
  }

  function initItemTip() {
    itemTip = h('div', { id: 'itemtip', hidden: true }); $('app').appendChild(itemTip);
    function place(e) {
      const w = itemTip.offsetWidth, hh = itemTip.offsetHeight;
      itemTip.style.left = Math.max(4, Math.min(e.clientX + 16, window.innerWidth - w - 8)) + 'px';
      itemTip.style.top = Math.max(4, Math.min(e.clientY + 18, window.innerHeight - hh - 8)) + 'px';
    }
    function hide() { itemTip.hidden = true; itemTipKey = null; itemTipSrc = null; }
    document.addEventListener('mouseover', function (e) {
      const el = e.target.closest ? e.target.closest(TIP_SEL) : null;
      if (!el) { hide(); return; }
      const id = el.getAttribute('data-item'), bt = el.getAttribute('data-bld'), tx = el.getAttribute('data-tip');
      let key = null, build = null;
      if (id && ITEMS[id]) { key = 'i' + id; build = function () { return itemTipContent(id); }; }
      else if (bt && BUILDINGS[bt]) { key = 'b' + bt; build = function () { return buildingTipContent(bt); }; }
      else if (tx) { key = 't' + tx; build = function () { return textTipContent(tx); }; }
      if (!key) { hide(); return; }
      itemTipSrc = el;
      if (key !== itemTipKey) {
        itemTipKey = key; itemTip.innerHTML = '';
        build().forEach(function (n) { if (n) itemTip.appendChild(n); });
      }
      itemTip.hidden = false; place(e);
    });
    document.addEventListener('mousemove', function (e) { if (!itemTip.hidden) place(e); });
    document.addEventListener('mouseout', function (e) { if (!e.relatedTarget) hide(); });
  }

  UI.showHelp = function () { showHelp(); };

  UI.init = function () {
    modalEl = $('modal');
    tipEl = h('div', { id: 'oretip', hidden: true }); $('app').appendChild(tipEl);
    initItemTip();
    modalEl.addEventListener('click', function (e) { if (e.target === modalEl) UI.closeModal(); });
    buildMenu(); buildPalette(); buildToolbar(); buildTabs();
    if (window.innerWidth < 1100) document.body.classList.add('side-collapsed');   // tablets: panel opens on demand
    $('btn-panel').addEventListener('click', function () { document.body.classList.toggle('side-collapsed'); });
    $('btn-map').addEventListener('click', function () { CO.minimap.toggle(); });
    const side = $('side');
    side.addEventListener('pointerdown', function () { pressing = true; });
    window.addEventListener('pointerup', function () { setTimeout(function () { pressing = false; }, 60); });
    window.addEventListener('pointercancel', function () { pressing = false; });
    renderSide(true);
  };
})(window.CO = window.CO || {});
