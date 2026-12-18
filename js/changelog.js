/*
 * changelog.js — the history of the game's updates, newest first. After an update, the first reload
 * shows the entries the player has not seen yet (see main.js); the menu shows the whole history.
 * To publish an update: add an entry at the top with the next `v`.
 */
(function (CO) {
  'use strict';
  CO.CHANGELOG = [
    { v: 42, date: '18 décembre 2026', title: 'Moins de lag dans les grandes usines', items: [
      'Vue de loin (dézoomée) : l’usine est dessinée une fois dans une image, mise à jour petit à petit derrière, au lieu de redessiner chaque bâtiment à chaque image. Sur une grande usine de Borée, le jeu passe d’environ 6 à plus de 30 images par seconde, et la simulation ne prend plus de retard.',
      'De loin, les objets sur les tapis, les badges de recette, les jauges et les chevrons de niveau ne sont plus dessinés (ils faisaient un ou deux pixels). Chaque machine garde son voyant d’état (vert, orange, rouge, violet), et les alertes de courant et de chaleur restent affichées. Tout revient en zoomant.',
      'Tuyaux : la répartition des fluides entre les réseaux est calculée une fois au lieu de plusieurs fois par seconde et par machine. La simulation va plus vite, avec exactement le même résultat.',
      'Rien ne change de près ni dans la partie : mêmes machines, mêmes débits.'
    ] },
    { v: 41, date: '18 décembre 2026', title: 'Sauvegarde : un seul onglet à la fois, copies automatiques', items: [
      'Corrigé : avec le jeu ouvert dans deux onglets, celui resté en arrière-plan gardait une partie ancienne et l’enregistrait par-dessus celle que tu jouais, surtout à la fermeture du navigateur. Maintenant, seul le dernier onglet ouvert enregistre : un autre onglet du jeu s’arrête et affiche « Partie ouverte dans un autre onglet », avec un bouton pour reprendre la partie ici.',
      'Si le navigateur rouvre tout seul un deuxième onglet du jeu en arrière-plan (au démarrage), c’est l’onglet où tu joues qui garde la partie.',
      'Sauvegardes de secours (menu ☰) : une copie automatique au plus toutes les 30 minutes et à l’ouverture du jeu. Sont gardées les 3 dernières, et la dernière de chacun des 2 jours précédents.',
      'Si le stockage du navigateur est plein, le jeu efface d’abord ses plus vieilles copies au lieu d’arrêter d’enregistrer ta partie.',
      'Corrigé : survoler la saumure sur Borée affichait « Un problème est survenu (panneaux…) ».'
    ] },
    { v: 40, date: '17 décembre 2026', title: 'Borée : du chlore directement', items: [
      'Électrolyseur : une troisième recette, saumure → chlore seul (5/s, deux fois plus qu’avec le sel), sans soude ni hydrogène à évacuer. Choisis « Chlore » dans Infos, puis amène la saumure par un tuyau. Les électrolyseurs déjà posés ne changent pas.',
      'Un seul Électrolyseur nourrit 2 purificateurs ou 2 lixiviateurs. Un Puits de saumure bien placé donne de quoi faire 20 chlore/s.',
      'Guide (I) et infobulles : toutes les façons d’obtenir du chlore, avec leur débit. Une machine qui en manque dit ce qui en fait.'
    ] },
    { v: 39, date: '17 décembre 2026', title: 'Courant et chaleur : tout ce qui se touche est relié', items: [
      'Corrigé : une machine qui touchait deux réseaux électriques n’en utilisait qu’un, parfois le plus faible. Près du Port, des machines restaient à 15 % alors qu’un relais relié à de grosses turbines les touchait. Maintenant, les deux réseaux n’en font plus qu’un.',
      'Même correction pour la chaleur de Borée : un deuxième captage ou brûleur amené contre une machine (ou contre une machine collée à elle) s’ajoute au premier.',
      'Une machine ralentie dit ce qui lui manque, courant ou chaleur, combien, et quoi ajouter. Si un autre réseau a du courant en trop, elle te dit de le relier, et à quelle distance il est.',
      'Compteur ⚡ : il se lit demande / production (l’infobulle disait l’inverse), tous réseaux réunis. Il signale maintenant les réseaux trop faibles et le manque de chaleur.'
    ] },
    { v: 38, date: '16 décembre 2026', title: 'Plus le monde est loin, plus ses objets valent cher', items: [
      'Les prix de vente montent à chaque monde : 2 fois plus cher qu’avant sur Kéora, 20 fois sur Sylve, au moins 40 fois sur Borée. La Terre ne change pas.',
      'Borée : l’aluminium, la soude, le bore, les dalles réfractaires et le câble supraconducteur se vendaient au prix de leurs ingrédients, ou moins. Maintenant, chaque étape de fabrication rapporte plus que ce qu’elle consomme, jusqu’aux modules de la sonde.',
      'Les contrats du Port suivent les nouveaux prix, y compris ceux déjà proposés ou acceptés.'
    ] },
    { v: 37, date: '14 décembre 2026', title: 'Borée : plus d’hydrogène', items: [
      'Électrolyseur : une deuxième recette, glace → hydrogène seul (5/s, deux fois plus qu’avec le sel), sans soude ni chlore à évacuer. Un électrolyseur neuf prend la recette de ce qu’on lui apporte en premier (sel ou glace) ; ceux déjà posés ne changent pas.',
      'Nouvelle machine, le Reformeur (recherche Reformage) : clathrate + vapeur → 10 hydrogène/s, à la chaleur.',
      'La Torchère ne prend plus l’hydrogène des autres : si des machines de son tuyau s’en servent, elle leur en laisse toujours 300 (ou la moitié du tuyau) et ne brûle que le reste.',
      'Guide (I) et infobulles : toutes les façons d’obtenir de l’hydrogène, avec leur débit. Une machine qui en manque dit ce qui en fait.'
    ] },
    { v: 36, date: '4 décembre 2026', title: 'Tremplins : entrées par les côtés', items: [
      'La Réception de tremplin prend maintenant aussi les objets d’une glissière, d’une machine collée ou d’une autre ligne, par l’arrière ou par ses côtés. Quand le tremplin et une ligne attendent en même temps, ils passent chacun leur tour.',
      'Rappel : le Tremplin lui-même prend déjà les objets par l’arrière et par ses deux côtés, y compris tout droit sortis d’une machine. Seul le côté de sa flèche est refusé.',
      'Attention en traçant une glissière : si tu la fais finir sur la case du tremplin, elle le remplace. Arrête-la sur la case juste avant.'
    ] },
    { v: 35, date: '4 décembre 2026', title: 'Un tuyau porte plusieurs fluides', items: [
      'Un même tuyau peut maintenant porter plusieurs fluides à la fois (par exemple chlore et hydrogène, ou saumure et vapeur). Chaque fluide a toute la place du tuyau pour lui : un fluide ne bloque plus jamais l’autre, et rien n’est perdu quand deux réseaux se rejoignent.',
      'Chaque machine prend dans le tuyau ce dont elle a besoin. L’électrolyseur peut tout envoyer dans un seul tuyau : chaque gaz va d’abord vers ce qui s’en sert, puis vers une citerne. Un fluide n’entre pas dans un tuyau qui ne mène qu’à des machines d’un autre fluide (la vapeur d’une chaudière ne va plus se perdre dans le tuyau de chlore d’un neutraliseur) : la machine l’indique alors par « Sans débouché ».',
      'Infos d’un tuyau : la quantité de chaque fluide, et un bouton « Vider » par fluide. Le tuyau prend la couleur du fluide le plus abondant.'
    ] },
    { v: 34, date: '4 décembre 2026', title: 'Tuyaux par les bouts, tuyaux et caloducs enterrés', items: [
      'Les tuyaux se tracent en glissant, comme les glissières (coudes compris, Ctrl : en L). Un tuyau ne se branche plus que par ses deux bouts : deux lignes posées côte à côte ne se mélangent plus, même dans un virage.',
      'Pour brancher une ligne sur une autre, fais-la finir contre son flanc, ou commence à glisser depuis l’autre ligne. Une machine, une pompe ou une citerne n’est reliée qu’à un bout de tuyau : un tuyau qui la longe passe sans s’y brancher. Repasser sur un tuyau ajoute des bouts, et croiser une ligne la rejoint.',
      'Nouveau : le Tuyau enterré (Fluides) et le Caloduc enterré (Chaleur), disponibles dès le début. Glisse d’un côté à l’autre pour poser les deux bouts d’un coup : ils passent sous les glissières, les tuyaux, les caloducs et les machines, jusqu’à 8 cases (pas sous une crevasse). Chaque bout se branche par son dos ; la vapeur n’y perd rien.',
      'Tes tuyaux déjà posés marchent comme avant et se branchent encore de tous les côtés (Infos le dit). Repasse dessus avec l’outil Tuyau, en glissant le long de la ligne, pour qu’ils suivent la nouvelle règle.'
    ] },
    { v: 33, date: '3 décembre 2026', title: 'Borée : le chlore se détruit sans y passer toute la soude', items: [
      'Neutraliseur : une soude détruit maintenant 60 chlores (au lieu de 20). Un seul suffit pour 6 électrolyseurs et avale le quart de leur soude, au lieu des trois quarts.',
      'Sur un même tuyau, le Purificateur et le Lixiviateur se servent vraiment avant le Neutraliseur.',
      'Chaudière : 1 glace donne 20 vapeur au lieu de 40 (10/s). Une chaudière tient une turbine à pleine charge, ou 6 monte-charges : ajoute des chaudières si l’électricité baisse.',
      'Mélangeur sous gaz : 10 hélium par fournée au lieu de 5.'
    ] },
    { v: 32, date: '3 décembre 2026', title: 'Borée : trieur strict et lignes qui ne se figent plus', items: [
      'Trieur : l’objet choisi ne sort plus que sur les côtés, jamais tout droit (avant, il passait tout droit quand les côtés étaient pleins). Côtés pleins : la ligne attend. Mène un côté à la machine et l’autre au Port, ou mets un Débordement (disponible dès le début).',
      'Corrigé : une glissière pouvait se figer pour toujours à côté d’un trieur, d’un répartiteur, d’un croisement, d’une glissière fondue ou d’une noria qui tenait un objet destiné ailleurs.',
      'Corrigé : quand trois lignes se rejoignaient, la troisième n’avançait jamais. Elles passent maintenant chacune leur tour.',
      'Corrigé : les glissières partant d’un trieur collé à la sortie d’une machine chaude ne fondent plus.',
      'Corrigé : recharger la partie perdait les fournées en cours, l’objet tenu par un trieur, un croisement ou un grappin, l’âge des périssables, et les glissières tournées vers le haut.',
      'Corrigé : les chenillettes ne traversent plus les crevasses entre deux bornes.',
      'Infos d’une glissière, d’un trieur ou d’un répartiteur arrêtés : pourquoi ça n’avance plus.'
    ] },
    { v: 31, date: '3 décembre 2026', title: 'Borée : l’électrolyseur ne se bloque plus', items: [
      'Corrigé : selon le côté où étaient posés les tuyaux, l’électrolyseur envoyait le chlore vers la torchère et l’hydrogène vers le neutraliseur, et tout restait bloqué. Chaque gaz va maintenant dans le tuyau qui mène à ce qui s’en sert. Les usines déjà bloquées se débloquent toutes seules en quelques secondes.',
      'La Torchère à hydrogène marche collée contre l’électrolyseur, sans tuyau.',
      'Infos de l’électrolyseur : où va chaque gaz, et quoi faire s’il n’a pas de tuyau. Infos d’un tuyau ou d’une citerne : « Vider ce réseau ».'
    ] },
    { v: 30, date: '3 décembre 2026', title: 'Borée : les tremplins marchent', items: [
      'Le Tremplin saute maintenant aussi à plat : sa Réception peut être au même niveau ou plus bas (avant, il fallait un niveau de moins, et sur du plat il se bloquait sans rien dire). Il ne monte toujours pas.',
      'Infos d’un tremplin et d’une réception : reliés ou non, et pourquoi (trop loin, tournée dans un autre sens, plus haute, pleine).',
      'Les objets lancés volent à l’écran jusqu’à la réception.'
    ] },
    { v: 29, date: '2 décembre 2026', title: 'Borée : un tuyau de vapeur pour tous les monte-charges, et des glissières améliorables', items: [
      'Pour monter, les monte-charges et les norias ont de nouveau besoin de vapeur (plus de manivelle), mais un seul tuyau suffit : ceux qui se touchent se passent la vapeur de l’un à l’autre. À plat, ils ne consomment toujours rien.',
      'Infos d’un monte-charge : la taille de son groupe et la vapeur disponible.',
      'Les glissières, les monte-charges et les norias s’améliorent comme les machines (recherches Optimisation polaire I et II) : niveau II ×1,5, niveau III ×2. Sélectionne toute une ligne pour l’améliorer d’un coup (Infos). Un monte-charge amélioré brûle plus de vapeur.'
    ] },
    { v: 28, date: '2 décembre 2026', title: 'Borée : un début de partie jouable', items: [
      'Les machines chaudes (fours, évaporateurs, chaudières) et les captages ne font plus fondre que les glissières qui les longent, collées à elles (2 cases pour le four à arc, au lieu de 2 et 4). Les glissières qui y entrent ou partent de leur sortie ne fondent toujours pas.',
      'Les machines froides doivent être à plus de 2 cases d’une machine chaude (au lieu de 3).',
      'Les monte-charges et les norias ne consomment plus rien à plat. Pour monter, la vapeur les fait aller quatre fois plus vite, mais sans vapeur ils montent quand même, à la manivelle.'
    ] },
    { v: 27, date: '2 décembre 2026', title: 'Borée : plus de gel, tout testé de bout en bout, et les pièges du début corrigés', items: [
      'Le jeu ne gèle plus : avant, une seule erreur arrêtait l’image pour de bon. Maintenant le jeu continue, et un message montre l’erreur (à m’envoyer si elle revient). Dézoomer ne fait plus ramer non plus : le sol se dessine petit à petit, au plus 10 ms par image.',
      'Les glissières qui entrent dans une machine chaude, ou qui partent de sa sortie, ne fondent plus : seules celles qui passent à côté fondent. Avant, on ne pouvait ni alimenter ni vider un four sans glissière isolée.',
      'Le Trieur est disponible dès le début, avec son filtre dans Infos (il manquait aussi sur le Répartiteur et le Grappin) ; sur Borée, l’objet trié continue tout droit quand les deux côtés sont pleins : le sel va au malaxeur, et le reste au Port quand il est servi.',
      'L’évaporateur fait 2 sels par fournée (au lieu d’un) : assez pour le malaxeur et pour le Port.',
      'Nouvelle Torchère à hydrogène (recherche Électrolyse) : elle brûle l’hydrogène pour qu’il ne bloque plus l’électrolyseur, et chauffe les machines qui la touchent.',
      'Les premiers gisements (glace, graphite, clathrate, saumure, fumerolle, bauxite) sont toujours sur le terrain du départ, sur toutes les cartes (la bauxite manquait parfois).',
      'Une citerne de saumure sert son propre niveau ; un message explique pourquoi une glissière n’a pas été posée (elle ne monte pas) ; les tempêtes ne préviennent plus que si un téléphérique, un dirigeable ou des chenillettes s’arrêtent.',
      'Tests : un robot a joué la première étape sur 15 cartes avec les vraies règles (8 à 15 minutes à chaque fois), les 37 recettes tournent dans leurs machines, l’électrolyseur tourne 15 min sans se bloquer, le téléphérique passe la grande crevasse, les 70 bâtiments s’inspectent sans erreur.'
    ] },
    { v: 26, date: '2 décembre 2026', title: 'Borée, le quatrième monde : une lune de glace', items: [
      'Sylve se termine maintenant après 8 extensions, comme les autres mondes : la flèche ▶ mène ensuite à Borée (une partie qui a déjà fait 8 extensions de l’arche l’ouvre tout de suite).',
      'Le relief : vallée, versants et plateaux. Les Glissières de glace descendent seules (2,5 fois plus vite en pente) mais ne montent jamais : il faut un Monte-charge ou une Noria, qui brûlent de la vapeur. La saumure ne monte pas non plus sans Vis d’Archimède. Les crevasses sont infranchissables ; la grande crevasse, à 75 cases du Port, garde le platine et la glace lourde.',
      'La chaleur : captages de fumerolle et brûleurs à clathrate chauffent par des caloducs les fours, chaudières et évaporateurs. Toute machine chaude fait fondre les glissières qui passent à 2 cases (4 pour le four à arc) — pas celles qui y entrent ou partent de sa sortie — et empêche les machines froides de marcher à 3 cases : sépare quartiers chauds et froids (les zones s’affichent en rouge et orange).',
      'Trois énergies qui s’enchaînent : chaleur, vapeur (chaudière, elle se perd dans les longs tuyaux) et électricité (turbines à vapeur, relais de ligne, lignes supraconductrices au froid seulement). Les gaz (chlore, hydrogène, hélium) voyagent en tuyaux, chacun dans son réseau.',
      'Objets périssables (cryogel, hélium liquide : ils fondent sur les glissières ordinaires), objets lourds (pas de noria, 4 places dans une cabine, ils cassent la glace des lacs gelés), sous-produits à évacuer (boues, chlore en trop), et une tempête de 40 s toutes les 5 minutes.',
      'Transports : glissières polies, couvertes, isolées et renforcées, répartiteur, trieur, débordement, trieur par poids, croisement, tremplins, clapets à lots, caveaux, grappins, wagonnets sur rails, téléphérique, dirigeables (hydrogène ou hélium), pneumatique sous la glace, chenillettes.',
      '52 objets, 37 recettes, environ 70 bâtiments, 49 recherches, et la Sonde abyssale en 7 étapes, puis des extensions.'
    ] },
    { v: 25, date: '1er décembre 2026', title: 'Sylve : la colonie grandit dix fois plus vite', items: [
      'Avec des lits libres et un bien-être d’au moins 90 %, jusqu’à 10 habitants arrivent toutes les 30 s (au lieu d’un seul), chacun dans la maison la plus proche du Port qui a un lit libre.'
    ] },
    { v: 24, date: '1er décembre 2026', title: 'Sylve : des maisons attribuées à un poste, et plus de production oubliée', items: [
      'Une maison peut être attribuée à un poste : Eau, Cueillette, Pêche et fumoir, Bois et scierie, Pierre-argile-briques, Champs-moulin-pain, Cuisine, Mines et forge, Tissage et navire, Bibliothèque. Ses habitants font d’abord tourner les bâtiments de ce poste ; ceux qui n’y ont pas de place portent pour lui (ils emportent sa production et lui apportent ses matières). La pastille de la maison montre le produit du poste.',
      'Onglet Colonie : pour chaque poste, combien d’habitants y sont, au travail et en train de porter ; « Pourquoi c’est lent ? » signale un poste dont aucun bâtiment n’est construit. Le panneau d’un bâtiment indique combien de ses producteurs viennent de son poste.',
      'La production n’est plus laissée de côté : un transporteur sans tâche plus urgente vient vider une cabane ou un atelier dès 2 objets, et une cabane peut garder 8 objets (au lieu de 4) avant de s’arrêter.',
      'Correction : un chantier avec des constructeurs attitrés, terminé tout juste avant une sauvegarde, gardait l’ordre une fois construit.'
    ] },
    { v: 23, date: '1er décembre 2026', title: 'Sylve : les routes d’abord, et les besoins de la colonie', items: [
      'Les habitants, et surtout les transporteurs chargés, gardent beaucoup plus les chemins et les routes pavées : ils vont chercher une route jusqu’à 12 cases, acceptent un vrai détour pour rester dessus (jamais plus de 1,6 fois le temps de la ligne droite), traversent les grandes places pavées en diagonale et ne coupent plus à travers champs dès que la route est un peu plus longue. Mesuré sur une grille de chemins : 44 % de leur marche sur les chemins au lieu de 17 %, pour autant de livraisons.',
      'Onglet Colonie, « Besoins de la colonie » : le nombre de producteurs qu’il faut pour faire tourner tous tes bâtiments (eau, nourriture, bois et matériaux, mines, tissage, recherche), les puits et cueilleurs à ajouter pour que tout le monde boive et mange, les constructeurs et transporteurs, le total d’habitants nécessaires, les lits qui manquent (en huttes, maisons ou longères), et l’eau et la nourriture nécessaires et produites par minute.'
    ] },
    { v: 22, date: '1er décembre 2026', title: 'Sylve : les habitants prennent les chemins', items: [
      'Pour chaque trajet, un habitant compare la ligne droite et un itinéraire par les chemins : rejoindre un chemin proche, le suivre (deux fois plus vite, trois sur une route pavée), le quitter près de sa destination. Il préfère les chemins dès que le détour reste raisonnable.',
      'Un réseau de chemins bien placé entre le Port, les entrepôts, les ateliers et les maisons accélère donc vraiment tout le transport.'
    ] },
    { v: 21, date: '1er décembre 2026', title: 'Sylve : « Pourquoi c’est lent ? », des chantiers qui ne restent plus bloqués, des textes de chaque monde', items: [
      'Onglet Colonie : un encart « Pourquoi c’est lent ? » liste ce qui freine la colonie en ce moment (bien-être et maisons qui ont manqué d’eau ou de nourriture, une seule sorte de nourriture, lits vides sans arrivées, bâtiments sans outils ou avec une équipe incomplète, habitants sans travail, aucun constructeur, transporteurs débordés, matériaux introuvables, pas de chemins), avec un bouton Voir vers le bâtiment concerné.',
      'Un chantier sauvegardé tout près de la fin (fréquent avec les chemins, si courts à bâtir) restait bloqué sur « Attend ses matériaux · 100 % » après un rechargement : il se termine maintenant tout seul, et un chantier qui a tous ses matériaux indique « Attend un constructeur ».',
      'Plus de textes d’un autre monde : sur Sylve, un atelier plein dit « Réserve pleine » (les transporteurs viennent la vider) au lieu de « relie la flèche jaune à un convoyeur », un bâtiment sans recette ou sans matières explique ce que font les transporteurs, l’onglet Production parle de « Récolte » et de bâtiments « Sans équipe », la Recherche de la Bibliothèque, et les infobulles du haut (constructeurs, habitants) sont celles de Sylve. Sur Kéora, les sources d’énergie ont une section « Faisceaux d’énergie » et l’onglet Station cite des bâtiments de Kéora.',
      'Une cabane ou un puits indique ce que sa production nourrit vraiment : « Abreuve / Nourrit N habitants » pour l’eau et la nourriture, ou l’atelier qui utilise ce qu’il récolte (et plus « Alimente 0,8 × Scierie » pour un puits).',
      'L’onglet Production ne plante plus quand une cabane ou une foreuse vient d’être posée.'
    ] },
    { v: 20, date: '1er décembre 2026', title: 'Sylve : la recherche Mines débloquée, et de vrais chemins', items: [
      'En vue 3D, les Chemins et les Routes pavées ne ressemblent plus à de petites maisons : ce sont des chemins de terre (cailloux, touffes d’herbe) et des routes de pavés avec leur bordure, posés à plat et raccordés à leurs voisins (lignes, virages, croisements).',
      'La recherche Mines demandait des outils, alors que les outils ne se fabriquent qu’à la Forge, débloquée par… Mines. Elle demande maintenant 40 planches, 30 pierres et 10 briques (Four à briques).',
      'Si elle était déjà en cours, elle attend ses briques ; les outils déjà livrés pour elle retournent dans la réserve de recherche.',
      'Routes pavées, qui coûte des outils, se recherche après Mines.',
      'Une recherche dont tout est livré se termine d’elle-même, même sans nouvelle livraison au laboratoire.'
    ] },
    { v: 19, date: '30 novembre 2026', title: 'Sylve : la scierie n’est plus oubliée, et des maisons à métier', items: [
      'Les producteurs vont d’abord aux bâtiments qui fabriquent ce qui manque : avec trois cabanes de bûcheron, la scierie n’est plus laissée sans équipe pendant que le bois s’entasse au Port (et que plus rien ne se construit faute de planches).',
      'Chaque bâtiment qui a du travail reçoit au moins un producteur avant que les équipes des autres soient complétées.',
      'Maisons à métier : inspecte une hutte (ou sélectionne-en plusieurs) et donne un métier à ses habitants : constructeurs, transporteurs ou producteurs. Une pastille de couleur sur la maison le rappelle ; les maisons « Automatique » sont réparties selon les besoins.',
      'Il y a toujours au moins un constructeur dès qu’un chantier attend (les dockers aident en plus).'
    ] },
    { v: 18, date: '30 novembre 2026', title: 'Sauvegardes de secours, et les dockers construisent', items: [
      'Menu ☰ → Sauvegardes de secours : le jeu garde une copie de ta partie avant une nouvelle partie, un import ou une restauration (et, comme avant, avant chaque mise à jour du format des sauvegardes). Un clic la remet en place.',
      'Nouvelle partie dit maintenant clairement qu’elle repart de zéro sur toutes les planètes.',
      'Les 4 dockers du Port sont des hommes à tout faire : ils bâtissent d’abord les chantiers libres, puis font le travail du Port (distribuer son stock, lui apporter ce que l’étape demande), puis aident à porter ailleurs.',
      'Comme ils construisent, la colonie garde moins d’habitants comme constructeurs (les deux premiers chantiers leur reviennent) : plus de monde pour produire et porter.'
    ] },
    { v: 17, date: '30 novembre 2026', title: 'Sylve : des habitants plus malins, et des ordres', items: [
      'Les chantiers sont servis dans l’ordre où tu les poses : au lieu de donner quelques planches à chacun, les transporteurs finissent les matériaux du premier, puis du suivant.',
      'Un constructeur avance au fil des livraisons (la moitié des matériaux = la moitié du travail) et part dès que les matériaux sont en route ; quand il a rattrapé les livraisons, il va chercher lui-même ce qui manque à son chantier. À plusieurs sur un chantier, ils vont plus vite. Une barre pâle montre les matériaux livrés.',
      'Ordres (panneau Infos) : ⚑ Prioritaire (touche P, aussi pour une sélection) fait passer un chantier ou un bâtiment avant tout le reste. Habitants attitrés : des constructeurs qui ne quittent pas un chantier, ou des transporteurs qui ne portent que pour un bâtiment. Liste des ordres dans l’onglet Colonie.',
      '4 dockers restent toujours au Port, en plus des habitants : ils distribuent son stock, lui apportent ce que l’étape demande et s’activent autour du quai. S’il n’y a plus aucun constructeur, ce sont eux qui bâtissent.',
      'Les producteurs vont là où il y a du travail : une scierie sans bois ne garde plus d’équipe, et aucun constructeur n’est retenu quand il n’y a rien à bâtir.',
      'Corrections : la Cabane de bûcheron ne se pose plus que sur une forêt (et la Carrière, l’Argilière, la Mine sur leur minerai) ; la pause et les outils des bâtiments sont sauvegardés ; supprimer une maison relogue ses habitants ; les maisons pleines ne monopolisent plus les transporteurs ; les faisceaux d’énergie de Kéora ne s’affichent plus sur Sylve.'
    ] },
    { v: 16, date: '30 novembre 2026', title: 'Sylve : les constructeurs ne restent plus plantés', items: [
      'Tant qu’aucun chantier n’a reçu tous ses matériaux, les constructeurs (chemise orange) vont chercher eux-mêmes ce qui manque aux chantiers, ou aident les transporteurs, au lieu d’attendre immobiles près des huttes.',
      'Quand des chantiers attendent un matériau qui n’est plus en stock nulle part (souvent les planches), un message en bas de l’écran le dit, avec le bâtiment qui le produit, et prévient s’il n’a pas de producteurs.'
    ] },
    { v: 15, date: '30 novembre 2026', title: 'Le courant passe d’un bâtiment à l’autre', items: [
      'Un bâtiment alimenté passe le courant aux bâtiments collés à lui (côte à côte, pas en diagonale) : une rangée de machines ou de foreuses n’a besoin que d’un seul branchement. Sur la Terre comme sur Kéora, avec les faisceaux.'
    ] },
    { v: 14, date: '30 novembre 2026', title: 'Convoyeurs plus rapides d’un clic', items: [
      'Sélectionne des convoyeurs : un bouton les passe tous en convoyeurs rapides (ou blindés, une fois la recherche faite). Ils sont remplacés sur place, gardent leur sens et ce qu’ils portent ; seule la différence de prix est payée, et Ctrl+Z annule.'
    ] },
    { v: 13, date: '30 novembre 2026', title: 'Sélection plus pratique', items: [
      'Dans la liste des éléments sélectionnés, un clic sur un type de bâtiment ne garde que ce type dans la sélection.',
      'Les cadences du cadre Production ne débordent plus du panneau : le temps par objet passe sous la cadence. Sur Sylve, les six onglets tiennent dans le panneau.'
    ] },
    { v: 12, date: '30 novembre 2026', title: 'Le temps par objet', items: [
      'À côté de chaque cadence de production, l’interface indique aussi le temps pour un objet : « 0,5/s (1 en 2 s) ». Foreuses, machines, infobulles et liste des recettes.'
    ] },
    { v: 11, date: '30 novembre 2026', title: 'Un troisième monde : Sylve', items: [
      'Le portail de Kéora terminé (8 extensions), la flèche ▶ emmène sur Sylve, un monde vert et sauvage : forêts, lacs, pierre, argile, cuivre, fer des marais et or.',
      'Ici, tout se fait par les habitants : pas de convoyeurs, pas d’électricité, pas d’ouvriers volants. Ils vivent dans des huttes, des maisons et des longères, et doivent boire et manger chaque minute.',
      'Le bien-être de la colonie (en haut) règle la vitesse de tout le travail. Bien nourrie, la colonie grandit ; affamée, elle se vide.',
      'Onglet Colonie : constructeurs, transporteurs et producteurs, répartis automatiquement ou à la main. Les transporteurs choisissent seuls quoi porter ; chemins et routes pavées les font marcher plus vite, les entrepôts gardent les surplus.',
      'Chaque bâtiment demande des matériaux, une équipe et des outils. Objectif : l’Arche, un grand voilier en 12 étapes.'
    ] },
    { v: 10, date: '27 novembre 2026', title: 'Kéora : on y fabrique autrement', items: [
      'Creuset à fournée : il charge 8 minerais identiques et les cuit tous ensemble, quand il est plein ou 6 s après le premier. Il doit d’abord chauffer à la température du minerai (lithium 300°, roche 700°, quartz 900°, cobalt 1 100°, iridium 1 500°) et refroidit s’il reste vide.',
      'Cristallisoir : 6 cristaux résonants poussent à la fois, mais seulement la nuit.',
      'Four à plasma : chaque alliage rejette des scories ; le Broyeur à scories en fait de la laine minérale, l’isolant des panneaux de dôme.',
      'Synthétiseur : chaque pièce use son catalyseur (15 pièces par catalyseur, fabriqué à l’atelier) ; le réseau en apporte un neuf.',
      'Nouvelles icônes pour tous les objets de Kéora : pépites, éclats de cristal, lingots hexagonaux, cartouches, capsules…'
    ] },
    { v: 9, date: '27 novembre 2026', title: 'Kéora : faisceaux d’énergie et nouveaux dessins', items: [
      'L’énergie de Kéora voyage en faisceaux de lumière : le Spatioport en envoie un par côté, les générateurs et les accumulateurs dans le sens de leur flèche, sur 24 cases. Tout ce qu’un faisceau traverse est alimenté.',
      'Prisme (renvoie le faisceau dans le sens de sa flèche) et Diffracteur (le divise en trois). Un faisceau cyan a assez d’énergie, orange pas assez, rouge aucune ; son tracé s’affiche quand on pose un générateur ou un prisme.',
      'Les tubes ne transportent plus que les objets.',
      'Toutes les machines de Kéora ont leurs propres dessins (coques octogonales, cristaux, plasma), en vue de dessus comme en vue isométrique.'
    ] },
    { v: 8, date: '27 novembre 2026', title: 'Kéora : un monde à part', items: [
      'Plus rien de la Terre sur Kéora : ni convoyeurs, ni aiguillages, ni coffres, ni poteaux, ni tuyaux. Chaque bâtiment appartient à une seule planète.',
      'Le réseau quantique : les tubes qui se touchent forment un réseau, et tout bâtiment qui touche un tube y est relié. Une flèche de sortie pointée sur un tube y dépose la production ; le réseau l’apporte seul aux machines qui en ont besoin, au laboratoire et au Spatioport.',
      'Le réseau fait 6 transferts/s (plus avec les Accélérateurs de flux) ; les Silos gardent le surplus et le rendent ; les Relais quantiques relient deux réseaux jusqu’à 64 cases.',
      'L’énergie passe par les mêmes tubes. Les journées sont courtes : le Collecteur photonique s’éteint la nuit, les Accumulateurs prennent le relais. Turbine au méthane (500 kW).',
      'Les liquides voyagent en cartouches : Extracteur d’ammoniac et Puits de méthane les remplissent.',
      'Laboratoire, comptoir, Spatioport, recherches (dont les niveaux d’amélioration) et bonus de vitesse propres à Kéora.'
    ] },
    { v: 7, date: '27 novembre 2026', title: 'Un nouveau monde : Kéora', items: [
      'Les 8 extensions de la station terminées, la station est complète : une flèche ▶ au-dessus de son image (onglet Station) emmène sur Kéora, avec une petite transition. La flèche ◀ ramène sur la Terre.',
      'Kéora a sa propre carte : cobalt, lithium, quartz, soufre, roche volcanique et iridium, lacs d’ammoniac et poches de méthane liquide.',
      'De nouveaux objets et de nouvelles machines : foreuse à plasma, forge à induction, atelier de précision, four à plasma, synthétiseur, forge stellaire, réacteur chimique, générateur au soufre, turbine à ammoniac…',
      'Un arbre de recherche propre à Kéora et un portail stellaire en 12 étapes à construire.',
      'Chaque planète garde son usine, ses terrains et son avancement ; celle que tu quittes est en pause. Ton argent, tes ouvriers et tes recherches te suivent.'
    ] },
    { v: 6, date: '25 novembre 2026', title: 'La grande mise à jour', items: [
      'Énergie : foreuses et machines ont besoin de courant. Le Port fournit 150 kW autour de lui ; poteaux, pylônes, générateur thermique (charbon) et centrale solaire pour le reste.',
      'Fluides : lacs et nappes de pétrole, tuyaux, pompe à eau, cuve, centrale à vapeur (400 kW), puits de pétrole et raffinerie (plastique, carburant).',
      'Améliorations : niveaux II et III pour foreuses, machines, pompes et générateurs.',
      'Contrats du Port : des commandes à durée limitée, bien payées (onglet Station).',
      'Drones logistiques : port de drones, coffres d’envoi et de demande.',
      'Programme orbital : pas de tir, fusées, satellites et missions à bonus permanents, jusqu’à Mars.',
      'Plans de construction (onglet Plans, miroir F) et fantômes : sans assez de crédits, ce que tu poses est construit quand l’argent arrive.',
      'Minicarte (touche M) et courbes de production sur 1 min, 10 min et 1 h.'
    ] },
    { v: 5, date: '25 novembre 2026', title: 'Logistique avancée', items: [
      'Portes de débordement et de sous-débit, croisement, trieur inversé, extracteur, convoyeur blindé.',
      'Carte doublée : 480×320 cases, avec un anneau extérieur riche en titane.',
      'Aperçu de la liaison des convoyeurs souterrains avant de les poser.',
      'Recettes et filtres réglables d’un coup sur toute une sélection.',
      'Contrôles : clic molette pour la caméra, Ctrl + clic gauche pour sélectionner.'
    ] },
    { v: 4, date: '25 novembre 2026', title: 'Terrains, ouvriers et vue isométrique', items: [
      'Terrains à acheter, de plus en plus chers : la carte commence petite.',
      'Ouvriers bâtisseurs : chaque bâtiment est un chantier qu’un ouvrier vient construire.',
      'Vue isométrique en voxels (Tab pour revenir à la vue de dessus).',
      'Nouveaux tracés de convoyeurs : ligne droite, en L avec Ctrl, à main levée avec Alt.'
    ] },
    { v: 3, date: '24 novembre 2026', title: 'Nouveau style et file de recherche', items: [
      'Interface façon Mindustry, compacte en 1024×768.',
      'File d’attente de recherche et réserve des laboratoires.',
      'Catapulte magnétique, panneau Production, bulles d’infos détaillées.',
      'Changer de recette ne perd plus le stock ; coffres à 10 objets/s.'
    ] },
    { v: 2, date: '18 novembre 2026', title: 'Progression étendue', items: [
      'Station en 16 étapes, chaîne du titane, Chantier spatial.',
      'Carte 240×160, popup Ressources et recettes (touche I).',
      'Rééquilibrage des cadences et panneau Infos refait.'
    ] },
    { v: 1, date: '18 novembre 2026', title: 'Première version', items: [
      'Foreuses, convoyeurs, fonderies, ateliers, laboratoires et la station à livrer au Port.'
    ] }
  ];
  CO.GAME_VERSION = CO.CHANGELOG[0].v;

  const KEY = 'chantier-orbital-seen-version';
  /** Last game version whose changelog the player has seen (null if never recorded). */
  CO.seenVersion = function () {
    try { const v = parseInt(localStorage.getItem(KEY), 10); return isFinite(v) ? v : null; } catch (e) { return null; }
  };
  CO.markVersionSeen = function () { try { localStorage.setItem(KEY, String(CO.GAME_VERSION)); } catch (e) { /* ignore */ } };
})(window.CO = window.CO || {});
