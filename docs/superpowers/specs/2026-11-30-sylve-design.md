# Sylve — le 3e monde : une colonie de travailleurs

## Intention
Chaque planète change les mécaniques de fond : la Terre a convoyeurs et électricité par poteaux,
Kéora a son réseau de tubes et ses faisceaux d'énergie. Sylve doit être un monde où **tout se fait par des
habitants** : ils construisent, extraient, font tourner les bâtiments et portent les objets. L'électricité
y est remplacée par **l'eau et la nourriture** qu'il faut leur fournir. On doit sentir une colonie qui
grandit, et la stratégie se joue sur l'emplacement des maisons, des bâtiments, des routes et des entrepôts.

## Objectifs
- Une population qui grandit dans des maisons tant qu'il y a de quoi boire et manger.
- Des métiers : constructeurs, transporteurs, producteurs (et des métiers ajoutables ensuite).
- Un tableau des métiers avec répartition automatique par défaut et réglage manuel.
- Une logistique entièrement à pied, sans tracé : les transporteurs choisissent eux-mêmes quoi porter.
- Routes (marche plus rapide) et entrepôts (relais, stock).
- Un monde vert et sauvage, ses propres ressources, chaînes, recherches et objectif (l'Arche).
- Visible : les habitants marchent avec leur charge, dans les deux vues.

## Non-objectifs
- Pas de recherche de chemin : on marche en ligne droite, à travers tout (les routes accélèrent seulement).
- Pas de besoins individuels détaillés (bonheur, maladies, âge, saisons).
- Pas de combat ni de prédateurs.
- Pas de tracé de trajets par le joueur.

## Anti-objectifs (échec même si ça marche)
- Une colonie qui meurt sans que le joueur comprenne pourquoi : toute pénurie doit se lire tout de suite
  (compteurs en haut, voyants, aide).
- Un jeu qui rame : 300 transporteurs et constructeurs doivent rester fluides.
- Un monde où il suffit de cliquer « auto » sans jamais rien décider : la distance et la nourriture doivent compter.
- Casser la Terre ou Kéora, ou les sauvegardes existantes.

## Contraintes
- Même architecture que Kéora : `CO.PLANETS[2]` (id `sylve`), éléments marqués `planet: 2`, préfixe `s_`
  pour les bâtiments et recherches propres à Sylve, un seul monde joué à la fois (`packPlanet`).
- Vanilla JS, Canvas, fichiers statiques, textes visibles en français, code en anglais.
- Sauvegarde : rev 9 ; les parties existantes restent valides.
- Kéora reçoit une fin (`maxExt: 8`, comme la Terre) qui ouvre Sylve ; une partie déjà au-delà de 8 extensions
  sur Kéora voit Sylve s'ouvrir au chargement.

## Approches envisagées
- **A. Chaque habitant simulé** (position, tâche, faim et soif par personne) : le plus vivant, mais coûteux
  au-delà de 500 habitants.
- **B. Tout calculé en gros, personnages décoratifs** : léger, mais ce qu'on voit ne correspond pas à ce qui se passe.
- **C. Mélange — choisi par Macalamar** : constructeurs et transporteurs simulés un par un (ce qu'on
  regarde), producteurs seulement comptés dans leur bâtiment, faim et soif gérées au niveau de chaque maison
  et ramenées à un taux global.

Décisions de Macalamar : plusieurs métiers ; habitants nés dans des maisons et répartis par un tableau (A) ;
transporteurs autonomes avec routes et entrepôts (A) ; monde vert et sauvage, Sylve (A) ; approche C.

## Conception

### Planète
`CO.PLANETS[2]` : `id: 'sylve'`, `name: 'Sylve'`, `the: 'Sylve'`, `goal: 'Arche'`, `goalOf: 'de l’arche'`,
`done: 'Arche partie'`, `maxExt: Infinity`, `grid: 'crew'` (pas d'électricité), `transport: 'walkers'`,
`day: 0`, `port: 's_port'`, `landBase: 4000`, sol vert (deux palettes herbe / mousse), rochers gris-vert.
Kéora passe à `maxExt: 8`.

### Carte
Générée avec sa propre graine (comme `generateKeora`) :
- **Forêts** (minerai `wood`, grandes plaques), **pierre** (`stone_s`), **argile** (`clay`),
  **cuivre natif** (`copper_s`), **fer des marais** (`bog_iron`, plus loin), **or** (`gold`, très loin) ;
- **lacs et rivières** (fluide `fresh_water`, rivières = traînées de lacs allongés), avec du **poisson** ;
- un lac et une forêt garantis près du Port.
Les ids s'ajoutent à la fin de `CO.ORE_IDS`.

### Population
- **Maisons** : Hutte (2×2, 4 lits, dès le départ), Maison (2×2, 8 lits, recherche), Longère (3×3, 16 lits).
  Chaque maison a un stock de nourriture et d'eau (12 portions de chaque au plus), rempli par les transporteurs.
- **Repas** : toutes les 60 s, chaque habitant prend 1 eau et 1 nourriture dans le stock de sa maison.
  Les nourritures sont interchangeables (baies, poisson fumé, pain, ragoût), mais une **nourriture variée**
  (au moins 2 sortes dans la maison) donne +10 % de vitesse à ses habitants.
- **Satisfaction** de la maison : 1 si le dernier repas a été complet (et pendant la première minute d'une maison neuve), 0,5 s'il manquait l'eau ou la nourriture,
  0,2 s'il manquait les deux. **Taux global** = moyenne pondérée par les habitants : il multiplie la vitesse
  de tout le travail (marche, construction, production), comme la satisfaction électrique ailleurs.
- **Naissances / arrivées** : toutes les 30 s, s'il y a un lit libre et que le taux global ≥ 0,9, un habitant
  arrive dans la maison la plus proche du Port qui a de la place.
- **Départs** : si le taux global reste < 0,4 pendant 90 s, un habitant part toutes les 30 s (message d'alerte avant).
- **Départ de partie** : 6 habitants, 2 huttes posées et construites à côté du Port, et dans le Port
  40 baies, 40 eau et 30 planches.

### Métiers
- **Constructeurs**, **transporteurs**, **producteurs**. (Les ouvriers volants partagés n'existent pas sur Sylve.)
- **Onglet « Colonie »** (un onglet de plus, visible seulement sur Sylve) : population, lits, satisfaction, stocks de nourriture et d'eau dans les maisons, et pour chaque métier
  « voulu / présent » avec + et −. Interrupteur **« Répartition automatique »** (activé par défaut).
- **Répartition automatique** : producteurs = somme des équipes des bâtiments construits (au plus la moitié
  de la population au départ, puis tout ce qui reste), constructeurs = min(chantiers ouverts, 25 % de la
  population, au moins 1), transporteurs = le reste (au moins 1). Recalculé toutes les 2 s.
- **Répartition manuelle** : le joueur fixe constructeurs et transporteurs, les producteurs prennent le reste.
- **Producteurs** : chaque bâtiment de production a une **équipe** (`crew`, 1 à 4). Les producteurs
  disponibles sont donnés aux bâtiments dans l'ordre de priorité (eau et nourriture d'abord, puis le reste,
  du plus ancien au plus récent ; le joueur peut mettre un bâtiment « en pause » pour libérer son équipe).
  Vitesse d'un bâtiment = (équipe présente / équipe voulue) × taux global × bonus de niveau.

### Logistique à pied (transporteurs)
- Chaque bâtiment a un **stock d'entrée** (ce que sa recette attend, 2 cycles) et un **stock de sortie**
  (jusqu'à 8). Maisons : stock nourriture / eau. Chantiers : matériaux de construction manquants.
  Entrepôt : 200 objets, toutes sortes. **Port de Sylve** : prend d'abord ce que l'étape et les contrats
  demandent, garde le reste comme un entrepôt (300 objets), et vend au prix fixe ce qui dépasse. Le **Marché**
  (2×2) vend tout ce qu'on lui apporte.
- **Tâches** (même principe de réservation que les drones de la Terre) : une demande (bâtiment à qui il manque
  quelque chose) + une source (sortie d'un bâtiment, entrepôt, Port) qui l'a. Priorité :
  1. eau et nourriture des maisons, 2. matériaux des chantiers, 3. entrées des machines et du laboratoire,
  4. livraisons au Port (étape, contrats), 5. vider les sorties pleines vers l'entrepôt le plus proche
  (ou le marché / le Port si aucun entrepôt).
  À priorité égale : la source la plus proche du transporteur, puis la demande la plus proche de la source.
- Un transporteur libre prend une tâche, marche jusqu'à la source, prend **jusqu'à 4 objets** (6 avec une
  recherche), marche jusqu'à la demande, dépose, et reprend une tâche depuis là. Sans tâche, il revient vers
  l'entrepôt le plus proche (ou le Port) et attend.
- **Marche** : 2 cases/s, ×2 sur une case de **route** (`s_road`, 1×1, se pose en glissant comme les
  convoyeurs, ne bloque pas la marche des autres bâtiments). Ligne droite, à travers tout.
- **Coût** : l'attribution des tâches se fait au plus pour 20 transporteurs par pas de simulation, avec une
  recherche des demandes et sources par grille spatiale (comme les réseaux électriques).

### Construction
- Un bâtiment posé est un chantier. Il coûte des **crédits** (comme partout) **et des matériaux** (`build:` dans
  sa définition, ex. Hutte : 6 planches ; Four à briques : 10 pierres, 6 planches). Les transporteurs apportent
  les matériaux, puis un **constructeur** vient travailler `BUILD_TIME` secondes (à la vitesse du taux global).
- Fantômes, plans, copier-coller : inchangés (les matériaux sont dus en plus, à la livraison).
- Supprimer un chantier rend les matériaux déjà livrés au Port ; supprimer un bâtiment fini rend la moitié
  de ses matériaux au Port.

### Ressources, objets, chaînes
Matières : bois, pierre, argile, cuivre natif, fer des marais, or, eau, poisson, blé, lin, baies.
- **Bûcheron** (2×2, sur forêt, équipe 2) → bois · **Carrière** (2×2, sur pierre, 2) → pierre ·
  **Argilière** (2×2, argile, 2) → argile · **Mine** (3×3, cuivre / fer / or, 3) → minerai.
- **Cueilleur** (2×2, n'importe où, 1) → baies (lent, nourriture de départ).
- **Puits** (1×1, n'importe où, 1) → eau, lent ; **Pompe à bras** (2×2, couvre au moins une case de lac, 2) → eau,
  rapide (débit selon les cases de lac couvertes, comme les pompes de la Terre).
- **Pêcheur** (2×2, couvre au moins une case de lac, 1) → poisson. **Champ** (3×3, sur herbe, 2) → blé ou lin (recette).
- **Scierie** (bois → planches), **Four à briques** (argile + bois → briques), **Moulin** (blé → farine),
  **Boulangerie** (farine + eau → pain), **Fumoir** (poisson + bois → poisson fumé), **Cuisine** (poisson fumé
  + pain + eau → ragoût), **Tisserand** (lin → toile), **Forge** (cuivre / fer + bois → lingots ; lingots +
  planches → outils), **Orfèvre** (or + lingots → instruments), **Chantier naval** (4×4 : planches + toile +
  outils → pièces de l'arche).
- **Outils** : chaque bâtiment de production garde 2 outils en stock (une demande de plus pour les
  transporteurs) et en use 1 toutes les 10 min de travail ; sans outil, vitesse ×0,5. Les bâtiments démarrent
  avec 1 outil offert, et le Port en contient 10 au départ. Ça donne une raison à la chaîne du métal dès le début.
- Prix de vente en cohérence avec Kéora ; nourriture et eau peu chères (on les produit pour vivre, pas pour vendre).

### Recherche, améliorations, objectif
- **Bibliothèque** (laboratoire de Sylve, équipe 2) : reçoit les objets de la recherche en cours.
- Environ 16 recherches propres à Sylve (Maison, Longère, routes pavées, chariots — charge 6 —, entrepôt
  agrandi, champs de lin, fumoir, cuisine, forge, orfèvre, pompe à bras, chantier naval, améliorations I et II).
- **Améliorations** : niveaux II et III comme ailleurs ; à la place du courant, l'équipe voulue augmente (×1,5
  puis ×2, arrondi au-dessus).
- **Objectif : l'Arche**, 12 étapes livrées au Port de Sylve (coque, mâts, voiles, vivres, instruments…), puis
  des extensions sans fin. Image propre dans l'onglet Station (un grand navire qui se construit).

### Interface
- Barre du haut sur Sylve : population (lits), **taux global** (au lieu de ⚡), nourriture et eau totales
  dans les maisons.
- Voyants des bâtiments : vert (travaille), orange (attend des matières), rouge (sortie pleine), violet
  (**pas d'équipe**), gris (en pause).
- Infos d'un bâtiment : équipe (présente / voulue), outils, stocks d'entrée et de sortie, porteurs en route.
- Infos d'une maison : habitants, stocks, satisfaction, nourriture variée ou non.
- Aide, README, changelog (v suivant), bulle « Pas d'équipe » expliquant quoi faire.
- À la première arrivée sur Sylve : une fenêtre explique la colonie (maisons, eau et nourriture, métiers, routes).
- Les contrats du Port, les plans, la minicarte et les courbes marchent comme ailleurs ; le programme orbital
  reste propre à la Terre.

### Dessins
- Sol herbeux, forêts (arbres en voxels), lacs, routes de terre puis pavées.
- Habitants : petit personnage en voxels, chemise de couleur selon le métier (constructeur orange,
  transporteur bleu, producteur vert — visible à l'entrée des bâtiments), avec sa charge sur le dos.
- Bâtiments en bois et pierre, toits colorés, dessinés pour Sylve dans les deux vues.

### Sauvegarde
- rev 9. Sur Sylve : habitants par maison, stocks des maisons, réglage des métiers, stocks des bâtiments,
  matériaux livrés aux chantiers. Les transporteurs et constructeurs ne sont pas sauvegardés : au chargement
  ils repartent de leur maison ; ce qu'ils portaient est rendu à leur source.

## Laissé au constructeur
Chiffres fins d'équilibrage (temps de recettes, prix, coûts en matériaux) dans l'esprit ci-dessus,
apparence exacte des dessins, disposition de l'onglet Colonie, nom exact des recherches.
