# Chantier Orbital

Jeu d'automatisation 2D en vue du dessus, jouable dans le navigateur. Tu extrais des ressources, tu les transformes dans une usine que tu construis case par case, puis tu livres les pièces au **Port** pour assembler une **station spatiale**. Pas de chronomètre, pas d'échec : on optimise, on regarde la station grandir.

- Une seule partie continue, sans remise à zéro entre les étapes : 16 étapes de station et 8 extensions sur la **Terre**, puis un second monde, **Kéora**, avec ses propres mécaniques (réseau quantique au lieu des convoyeurs) et son portail stellaire (12 étapes, puis des extensions sans fin).
- Pixel art généré par code dans l'esprit de Mindustry (métal biseauté, contour sombre, accent jaune), aucune image à télécharger, sauvegarde automatique, fonctionne à la souris, au clavier et au tactile (tablette).

## Technologie choisie

**JavaScript pur + Canvas 2D, sans dépendance ni compilation.**
Le jeu est une grille de quelques milliers de cases avec quelques centaines de bâtiments : un `canvas` 2D suffit largement (rendu limité à la zone visible, sprites pré-dessinés). Phaser ou PixiJS apporteraient du poids et une étape de build pour un besoin que le navigateur couvre déjà. Les scripts sont chargés en classique (pas de modules ES), donc `index.html` marche même en double-clic.

## Lancer le jeu en local

Le plus simple : **double-clique sur `index.html`**.

Si ton navigateur bloque le stockage local en `file://`, lance un petit serveur statique depuis ce dossier, par exemple :

```powershell
python -m http.server 8000
```

puis ouvre <http://localhost:8000>.

## Publier sur GitHub Pages

1. Crée un dépôt GitHub et pousse le contenu de ce dossier à la racine (la branche `main`).
   ```powershell
   git init
   git add .
   git commit -m "Chantier Orbital"
   git branch -M main
   git remote add origin https://github.com/Tonoplas909/factory-club.git
   git push -u origin main
   ```
2. Sur GitHub : **Settings → Pages**.
3. Dans **Build and deployment**, choisis **Source : Deploy from a branch**, branche **main**, dossier **/ (root)**, puis **Save**.
4. Après une minute environ, le jeu est en ligne sur `https://<ton-compte>.github.io/<ton-depot>/`.

Aucune étape de build : le site est statique. Les chemins sont relatifs, donc il fonctionne aussi dans un sous-dossier.

À chaque mise en ligne, ajoute une entrée en tête de `js/changelog.js` (numéro `v` suivant) : au premier rechargement, les joueurs voient la popup « Nouveautés » avec ce qui a changé depuis leur dernière visite (menu ☰ → « Nouveautés et historique » pour tout relire). Augmente aussi le numéro `?v=` des scripts et de la feuille de style dans `index.html` : un navigateur ne mélange alors jamais des fichiers de deux versions (ce qui pourrait abîmer une sauvegarde pendant une migration). Avant de migrer une ancienne sauvegarde, le jeu en garde aussi une copie intacte dans le navigateur (`chantier-orbital-save-v1-backup-rev<N>`).

## Comment jouer

| Action | Commande |
| --- | --- |
| Utiliser l'outil actif | Clic gauche |
| Poser plusieurs éléments | Glisser : ligne droite depuis le point de départ (les convoyeurs sur un seul axe) |
| Réglages en lot | Sélectionne plusieurs bâtiments : l'onglet Infos propose une recette (ou un filtre) par type de bâtiment, appliquée à tous ceux de la sélection d'un coup |
| Souterrains | Pendant la pose, une ligne pointillée montre la sortie (ou l'entrée) à laquelle la pièce va se relier ; sans partenaire à portée, ses 5 cases de portée sont marquées en rouge |
| Convoyeurs en L | Ctrl + glisser : jusqu'au curseur sur les deux axes, en sautant les bâtiments déjà posés sur le chemin |
| Convoyeurs à main levée | Alt + glisser : les convoyeurs suivent le tracé de la souris |
| Construire par-dessus des convoyeurs | Poser le bâtiment dessus : convoyeurs, séparateurs et souterrains sont remplacés et remboursés (annulable) |
| Désélectionner le bâtiment en cours de pose | Clic droit |
| Supprimer (remboursement intégral) | Clic droit (glisser) ou outil Supprimer (`X`) : un rectangle rouge supprime tout ce qu'il touche |
| Tourner / tourner à l'envers | `R` / `Maj+R` (la pièce à poser, le collage ou le bâtiment inspecté) |
| Supprimer la sélection ou le bâtiment visé | `Suppr` |
| Ressources et recettes (popup) | `I`, bouton « Recettes » de la barre d'outils, ou menu ☰ |
| Outils | `V` Inspecter · `E` Sélection · `X` Supprimer · `1`…`9`, `0` bâtiments |
| Copier / couper / coller une disposition | `Ctrl+C` / `Ctrl+X` / `Ctrl+V` (`R` tourne le collage) |
| Annuler / rétablir | `Ctrl+Z` / `Ctrl+Y` |
| Bulles d'infos | Survoler une ressource, un bâtiment de la palette, un bouton ou un gisement : nom, prix, et toutes les cadences (objets/s des convoyeurs, recettes des machines, extraction des foreuses) avec les recherches en cours |
| Sélection | Ctrl + clic gauche : glisser = rectangle (il disparaît au relâchement, les bâtiments restent sélectionnés), clic = ajouter / retirer un bâtiment. Un clic simple sur un bâtiment non sélectionné ou dans le vide désélectionne tout |
| Déplacer la caméra | Clic molette + glisser (avec n'importe quel outil), Espace + glisser, glisser en mode Inspecter, flèches, WASD / ZQSD |
| Relier deux catapultes magnétiques | Inspecter la catapulte de départ → **Choisir la cible** → clic sur la catapulte d'arrivée (`Échap` ou clic droit pour annuler) |
| Enchaîner les recherches | Onglet Recherche : **+ File d'attente** ; la suivante démarre seule à la fin de la recherche en cours |
| Zoom | Molette, `+` / `-` |
| Tablette | Un doigt = outil actif · deux doigts = déplacer et pincer pour zoomer |

Boucle de jeu :

1. **Foreuse** sur un gisement → **convoyeurs** → **Fonderie** (lingots, briques, verre) → **Atelier** (plaques, engrenages, fils, circuits…).
2. Vends le surplus au **Comptoir de vente** (prix fixes) pour acheter des machines. Plus le monde est loin, plus ses objets valent cher : ×2 sur Kéora, ×20 sur Sylve, ×40 sur Borée. Le Port revend aussi tout ce dont la station n'a pas besoin.
3. Amène des objets à un **Laboratoire** pour terminer des recherches (nouvelles machines, recettes, bonus de vitesse). Les recherches se mettent en **file d'attente**, et les laboratoires gardent en **réserve** tout ce qui servira à une recherche future : un convoyeur mélangé ne bloque plus un laboratoire, et annuler une recherche ne perd rien (ses objets retournent dans la réserve).
4. Livre les pièces demandées au **Port** : chaque étape termine une partie visible de la station.

Voyants des machines : vert = en production, orange = attend des matières, rouge = sortie bloquée. La flèche jaune indique la sortie.

Le panneau **Production** sert à trouver les goulots :

- pour chaque objet, ce qui a été **produit**, **utilisé** (machines, laboratoires, station) et **vendu** pendant la dernière minute ; un objet plus utilisé que produit s'affiche en rouge (ses stocks fondent) ;
- **Machines par recette** : combien de machines de chaque recette produisent, attendent ou sont bloquées, et quelles matières **manquent** à celles qui attendent.
- **Courbes** : un clic sur un objet déplie sa courbe produit / utilisé (par minute), et une courbe des revenus est affichée en haut ; les boutons *1 min*, *10 min* et *1 h* choisissent la durée montrée. L'historique repart de zéro quand la page est rechargée.

La **Catapulte magnétique** (recherche *Catapultes magnétiques*) relie deux points éloignés de la carte : une catapulte reliée charge depuis n'importe quel côté et tire des salves par-dessus tout le reste vers une autre catapulte (48 cases au plus) ; une catapulte sans cible reçoit et sort les objets par sa flèche. On peut les chaîner pour traverser la carte (les boucles sont refusées). Copier-coller une paire garde la liaison.

## Cadences (équilibrage)

Toutes les cadences de base sont **deux fois plus lentes** qu'à la première version, mais les ratios restent des petits nombres entiers : chaque étape se cale sur la suivante.

- **Foreuse** : 0,5 minerai/s à pleine couverture (0,125 par case), soit 2 fonderies. **Foreuse lourde** : 2/s, soit 8 fonderies.
- **Fonderie** : 0,25 objet/s (fer, cuivre, titane, pierre, sable). **Atelier** : plaque 0,25/s (1 fonderie), engrenage 0,125/s (1 fonderie), fil 0,5/s (1 fonderie), circuit 0,25/s (1 atelier de fil + 1 de plaques), batterie 0,125/s (1 fonderie de cuivre + 1 atelier de plaques).
- **Haut-fourneau** : acier, silicium ou alliage 0,125/s (1 fonderie + 0,125 charbon/s).
- **Fabrique orbitale** : coque et processeur 0,125/s ; panneau, kit, propulseur et réservoir 0,0625/s. **Chantier spatial** (4×4) : cœur 0,0625/s, sonde 0,031/s.
- **Convoyeur de base** : environ 4,8 objets/s, **rapide** : environ 9,7/s, **blindé** : environ 14,5/s (ils ne sont jamais le goulot).
- **Catapulte magnétique** : 4 objets/s (salves de 8 toutes les 2 s, quelle que soit la recherche), soit 8 foreuses ou 2 foreuses lourdes ; portée 48 cases, stock 32 objets.
- Les améliorations *Automatisation I à IV* (+25 % chacune sur les machines) et *Forage I à IV* (+25 % chacune sur les foreuses) rendent progressivement les cadences d'origine. Elles vont par paires, donc le ratio foreuse / machines ne change pas. *Entrepôts* porte les coffres à 900 objets.

## Logistique avancée

- **Porte de débordement** (*Aiguillages II*) : entrée par l'arrière, tout sort devant ; quand devant est bloqué, le surplus part à gauche et à droite. Idéal pour remplir une ligne en priorité et envoyer le reste au Comptoir.
- **Porte de sous-débit** (*Aiguillages II*) : l'inverse, les côtés d'abord, devant seulement quand ils sont pleins.
- **Croisement** (*Aiguillages II*) : deux lignes se croisent sans se mélanger, chaque objet ressort en face de son entrée.
- **Trieur inversé** (*Tri avancé*) : l'objet choisi dans Infos sort sur les côtés, tout le reste continue tout droit.
- **Extracteur** (*Tri avancé*) : collé (dos ou côtés) à un coffre, une machine, une foreuse ou une catapulte réceptrice, il en tire 10 objets/s (filtre possible dans Infos) et les sort par sa flèche.
- **Convoyeur blindé** (*Convoyeurs blindés*, après le titane) : rails en titane, 14,5 objets/s, trois fois le convoyeur de base.
- Séparateurs, fusions, portes, croisements et coffres passent 15 objets/s : ils ne freinent jamais un convoyeur blindé.

## Progression

- 16 étapes de station (armature, cabine, réseau, coque, quai, ailes, module scientifique, anneau, antenne, radiateurs, propulseurs, soute, réacteur, bouclier, serre, mise en orbite), puis 8 extensions : la station est alors terminée et ouvre la route de Kéora (voir plus bas). Les anciennes parties qui avaient dépassé 8 extensions ont Kéora ouverte d'office.
- Une carte de 480×320 cases : le Port est au centre, les gisements proches suffisent pour démarrer, les autres sont éparpillés sur toute la carte (le titane le plus loin), avec un grand anneau extérieur plus riche (gisements plus gros, beaucoup de titane). Les anciennes parties sont recentrées automatiquement, leurs gisements gardent exactement la même forme, et une copie de la sauvegarde d'avant est gardée dans le navigateur. Dézoom jusqu'à voir toute la carte.
- **Énergie** : foreuses, machines et laboratoires ont besoin de courant. Le **Port** fournit 150 kW à ce qui touche sa zone (6 cases autour). Les **Poteaux électriques** (4 ¢) alimentent ce qui touche leur zone de 5×5 cases et se relient tout seuls aux poteaux et générateurs à 7 cases ou moins ; le **Pylône** (recherche *Haute tension*) porte le courant jusqu'à 18 cases. Le **Générateur thermique** (60 ¢) brûle le charbon amené par convoyeur : 120 kW, un charbon toutes les 6 s à pleine charge (moins quand le réseau demande moins). La **Centrale solaire** (*Photovoltaïque*, 500 ¢) donne 80 kW sans carburant. Consommation en marche : foreuse 10 kW, foreuse lourde 35, fonderie 15, atelier 20, haut-fourneau 60, fabrique 90, chantier spatial 250, laboratoire 25. Une machine, ou une rangée de machines collées, qui touche deux réseaux les réunit en un seul. Si un réseau demande plus qu'il ne produit, toutes ses machines ralentissent d'autant ; sans courant, elles s'arrêtent (voyant violet et éclair clignotant). Le compteur ⚡ en haut montre demande / production, l'onglet Production trace leur courbe, et placer un poteau ou une machine affiche les zones des réseaux. Les anciennes parties affichent un message au premier chargement.
- **Fluides** : la carte a maintenant des **lacs** (un petit près du Port, d'autres partout) et des **nappes de pétrole** (taches sombres, loin du Port) ; les gisements existants n'ont pas bougé. Recherche *Hydraulique* : la **Pompe à eau** (sur un lac, 20 eau/s, 15 kW) remplit les **Tuyaux** qui partent d'elle. Les tuyaux se tracent en glissant (comme les convoyeurs) et ne se branchent que par leurs bouts : ce que touche un bout, et les tuyaux dont un bout les touche ; deux lignes côte à côte restent donc séparées. Les tuyaux reliés forment un réseau qui partage son contenu : il porte plusieurs fluides à la fois, chacun avec toute sa place (100 unités par tuyau pour chaque fluide), si bien qu'aucun ne bloque l'autre ; le contenu est gardé quand on modifie les tuyaux ; la **Cuve** ajoute 2 000 unités. Le **Tuyau enterré** se pose par paire (on glisse d'un côté à l'autre) et passe sous tout, jusqu'à 8 cases ; chaque bout se branche par son dos. Les pompes, centrales et raffineries ne conduisent pas : elles utilisent chaque réseau dont un bout de tuyau (ou une cuve) les touche. Les tuyaux d'avant cette règle se branchent encore de tous les côtés, jusqu'à ce qu'on repasse dessus. *Vapeur* : la **Centrale à vapeur** (3×3) brûle du charbon et boit 10 eau/s pour 400 kW. *Pétrochimie* : le **Puits de pétrole** (5 pétrole/s, 40 kW) et la **Raffinerie** (80 kW) : **plastique** (10 pétrole + 1 charbon → 2) et **carburant** (20 pétrole → 1). Le contenu d'un réseau se lit dans Infos (un bouton Vider par fluide), et le moyeu des tuyaux prend la couleur du fluide le plus abondant.
- **Améliorations** : recherches *Améliorations I* et *II*. Dans Infos, un bouton fait passer une foreuse, une machine, une pompe ou un générateur au **niveau II** (×1,5 en vitesse ou en production, pour 2× le prix du bâtiment) puis **III** (×2, pour 4× le prix). Un bâtiment amélioré consomme plus de courant (×1,6 puis ×2,4) ; un générateur amélioré brûle son charbon d'autant plus vite. Des chevrons dorés marquent le niveau. Une sélection s'améliore d'un coup (une seule annulation) ; supprimer rembourse aussi les niveaux ; copier-coller, plans et fantômes gardent le niveau.
- **Contrats du Port** : après la première livraison, le Port propose 3 contrats (onglet Station) : livrer une quantité d'un objet que ton usine sait faire, avant la fin d'un délai de 4 à 10 minutes, pour 1,6 à 2,4 fois son prix de vente. On en accepte 2 à la fois ; les objets livrés au Port remplissent les contrats acceptés avant la station, le reste est vendu. Un contrat expiré est simplement perdu. Les offres se renouvellent toutes les 3 minutes (Refuser en retire une).
- **Drones logistiques** (fin de partie : processeurs, batteries, plastique) : un **Port de drones** (2×2, 30 kW quand ils volent) abrite 4 drones et couvre 24 cases autour de lui. Les convoyeurs remplissent les **Coffres d'envoi** ; un **Coffre de demande** réclame l'objet choisi dans Infos (jusqu'à 40) et le sort par sa flèche. Chaque drone porte 10 objets, va au coffre d'envoi le plus proche qui en a et revient au port. Une sauvegarde pendant un vol remet la cargaison dans le coffre de demande.
- **Programme orbital** (recherche *Astronautique* : propulseurs, processeurs, carburant) : le **Pas de tir** (4×4, 200 kW) reçoit par convoyeur 10 **Modules de fusée** (chantier spatial : coques, carburant, processeur, plastique) et une charge utile, **Satellite** (chantier spatial) ou **Sonde profonde**, seulement si la mission en cours en demande encore. Il assemble la fusée (10 s) puis la lance (fumée, flamme) ; la charge compte pour la mission (onglet Station). Cinq missions donnent des bonus permanents : *Satellite de communication* (machines +10 %), *Constellation* (foreuses +20 %), *Sondes lunaires* (terrains −20 %), *Base lunaire* (générateurs +20 %) et *Expédition vers Mars* (machines et foreuses +15 %) ; viennent ensuite des missions profondes sans fin payées en crédits.
- **Plans de construction** : une sélection (ou un bâtiment) se garde comme **plan nommé** (bouton « ★ Garder comme plan » dans Infos, ou onglet **Plans**). Les plans sont gardés dans le navigateur et **communs à toutes les parties** ; chaque carte montre un aperçu, le nombre de pièces, le coût et les bâtiments pas encore débloqués (ignorés à la pose). « Poser » le prend comme un collage : `R` tourne, `F` retourne (miroir).
- **Fantômes** : sans assez de crédits, ce que tu poses (convoyeurs, collage, plan) n'est plus refusé : les pièces sont payées dans l'ordre tant que l'argent suffit, les autres deviennent des **fantômes** bleus. Un ouvrier ne prend un fantôme que quand tu peux le payer, et le paie à ce moment-là (les chantiers déjà payés passent avant). Une pièce qui en remplace d'autres (amélioration de convoyeur, machine posée sur des convoyeurs) doit être payée tout de suite, pour ne jamais couper une ligne. Supprimer ou annuler un fantôme ne rembourse rien, puisqu'il n'a rien coûté ; le compteur d'ouvriers et l'onglet Station indiquent les fantômes et ce qu'il reste à payer.
- **Minicarte** en haut à droite : toute la carte en petit (terrain acheté bordé d'or, gisements, bâtiments, Port en cyan) et la zone vue par la caméra. Un clic ou un glissé dessus déplace la caméra ; `M` ou le bouton ▦ de la barre du haut la masque.
- **Vue isométrique en voxels** (par défaut) : la carte est vue en diagonale, en losanges, et tout est fait de petits cubes en relief (« pixels 3D ») — bâtiments animés, gisements, objets sur les convoyeurs, ouvriers. Un bâtiment haut devient transparent quand la souris passe derrière lui, et on peut cliquer sur sa silhouette pour l'inspecter. `Tab` (ou le bouton « Vue ») revient à la vue de dessus, pratique pour les grands plans de convoyeurs ; le choix est retenu.
- **Ouvriers** : un bâtiment posé n'apparaît plus tout de suite, c'est un chantier (payé à la pose, remboursé si on l'annule ou le supprime). Un petit ouvrier à jetpack part du Port, vole en ligne droite jusqu'au chantier le plus proche (8 cases/s), le construit puis enchaîne sur le suivant : 0,2 s pour un convoyeur, 0,75 s pour une foreuse, 1 s pour une fonderie… jusqu'à 6 s pour un Chantier spatial. On démarre avec 3 ouvriers ; l'onglet Station en recrute d'autres (2 500 ¢, puis le double à chaque recrue, 12 au plus). Le compteur en haut indique combien travaillent et combien de chantiers attendent.
- **Terrain à acheter** : la carte est découpée en parcelles de 16×16 cases. On démarre avec les 3×3 parcelles autour du Port (les 5 minerais de base, pas de titane). Un clic sur une parcelle assombrie qui touche ton terrain l'achète, après confirmation : 400 ¢ la première, puis 25 % de plus à chaque achat (≈ 3 700 ¢ la 10e, 35 000 ¢ la 20e, 320 000 ¢ la 30e). La bulle de survol donne le prix et les gisements de la parcelle ; on ne construit que sur son terrain. Les anciennes parties gardent gratuitement toutes les parcelles où elles avaient déjà construit.
- 39 recherches (dont les *Catapultes magnétiques* pour les gisements lointains), avec une chaîne **titane** (minerai bleu clair, loin du Port) : lingot de titane, alliage, batterie, processeur, réservoir, puis le **Chantier spatial** pour les cœurs de réacteur et les sondes profondes.
- Les parties enregistrées avec l'ancienne station à 8 étapes sont converties automatiquement au chargement.

## Kéora, le second monde

Les 8 extensions de la station terminées, une flèche **▶** apparaît au-dessus de l'image de la station (onglet Station) et la fenêtre de fin propose le voyage : une courte transition (étoiles filantes) et l'on se pose sur **Kéora**. La flèche **◀** ramène sur la Terre, et ainsi de suite.

- **Une planète à la fois** : chaque planète garde sa carte, ses terrains, son usine, ses contrats et son avancement. Celle que l'on quitte est **en pause** et reprend telle quelle au retour. L'argent et les ouvriers suivent ; **rien d'autre** : chaque bâtiment, chaque objet et chaque recherche appartient à une seule planète (les bonus de vitesse et les niveaux d'amélioration aussi).
- **Carte** : sol violet et cristallin, gisements de **cobalt**, **lithium**, **quartz**, **soufre** et **roche volcanique** autour du Spatioport, **iridium** loin ; **lacs d'ammoniac** et **poches de méthane liquide**. Les terrains y démarrent à 2 000 ¢.
- **Le réseau quantique** (à la place des convoyeurs) : les **Tubes quantiques** qui se touchent forment un réseau (on les trace en glissant, comme des convoyeurs, mais sans sens). Tout bâtiment qui **touche** un tube y est relié. Une flèche de sortie (foreuse, machine) pointée sur un tube dépose la production dans le réseau ; le réseau l'apporte **tout seul** à ce qui en a besoin (il ne transporte pas l'énergie) : ingrédients de la recette d'une machine, combustible d'un générateur, objets de la recherche en cours pour le laboratoire, pièces de l'étape et des contrats pour le Spatioport. Ce dont personne ne veut va en réserve des laboratoires, dans un **Silo à capsules** (400 objets, rendus dès qu'on les demande), puis au **Comptoir d'échange** ou au Spatioport, qui le revendent. Chaque remise compte pour un **transfert** : un réseau en fait 6 par seconde, chaque **Accélérateur de flux** (40 kW) en ajoute 10. Un réseau garde 12 objets en circulation plus 2 par tube ; plein, les flèches qui y donnent se bloquent. Le **Relais quantique** relie deux réseaux jusqu'à 64 cases (Infos → « Choisir la cible »).
- **Énergie : les faisceaux** (à la place des poteaux). Le Spatioport envoie un faisceau de lumière par côté, chaque générateur et chaque accumulateur un faisceau dans le sens de sa flèche (`R` pour tourner), en ligne droite sur 24 cases, par-dessus tout le reste : **tout bâtiment traversé est alimenté**. Le **Prisme** renvoie les faisceaux qui l'atteignent dans le sens de sa flèche (portée neuve), le **Diffracteur** (*Photonique*) les divise en trois (devant, gauche, droite). Tout ce qu'un faisceau relie forme un seul réseau électrique. Couleur : cyan = assez d'énergie, orange = pas assez, rouge = aucune ; poser un générateur ou un prisme montre le tracé de son faisceau. Sources : *Générateur au soufre* (150 kW), *Turbine au méthane* (500 kW, cartouches de méthane), *Collecteur photonique* (120 kW en plein jour, rien la nuit : un jour dure 5 minutes et la carte s'assombrit la nuit) et **Accumulateurs** (30 000 kJ, 200 kW), qui se chargent du surplus de leur faisceau et le rendent quand les générateurs ne suffisent plus.
- **Liquides** : pas de tuyaux. L'*Extracteur d'ammoniac* et le *Puits de méthane*, posés sur un lac ou une poche, remplissent des **cartouches**, des objets comme les autres.
- **Fabriquer autrement** : chaque machine de Kéora a sa propre logique.
  - **Creuset à fournée** (lingot de cobalt, lithium raffiné, verre de quartz, céramique, lingot d'iridium) : il charge jusqu'à **8 minerais identiques** et cuit **toute la fournée d'un coup** (10 s), dès qu'il est plein ou 6 s après le premier minerai. Il doit d'abord **chauffer** jusqu'à la température du minerai (lithium 300°, roche volcanique 700°, quartz 900°, cobalt 1 100°, iridium 1 500° ; +150°/s alimenté) et **refroidit** de 60°/s quand il est vide : un creuset nourri sans arrêt reste chaud et produit bien plus. Jauge de chaleur avec un repère à la température voulue.
  - **Cristallisoir** (*Cristallogenèse*) : jusqu'à **6 cristaux résonants** (quartz + lithium) poussent en même temps, mais **seulement dans le noir** (vitesse = obscurité) : à plein régime la nuit, en sommeil le jour. Un silo garde les cristaux pour la journée.
  - **Four à plasma** : superalliage (cobalt + soufre) et iridium trempé (iridium + lithium) ; chaque alliage rejette des **scories**, qui sortent avec lui. Le **Broyeur à scories** en fait de la **laine minérale**, l'isolant des panneaux de dôme.
  - **Synthétiseur** (panneau de dôme, lentille photonique, module de colonie, processeur quantique, condensateur à plasma, moteur ionique) : chaque pièce **use un catalyseur** ; un catalyseur (atelier : verre de quartz + puce photonique) fait 15 pièces, le réseau en apporte un neuf (une réserve d'un).
  - *Atelier de précision* (tôle de cobalt, rotor magnétique, fibre optique, puce photonique, cellule au lithium, catalyseur), *Forge stellaire* 4×4 (noyau de fusion, segment de portail) et *Réacteur chimique* (hydrazine, polymère) fabriquent pièce par pièce. *Foreuse à plasma*, *Foreuse sismique*, *Laboratoire cristallin* et *Comptoir d'échange* complètent l'usine.
- **Objets** : tous ceux de Kéora ont leurs propres icônes (pépites, éclats de cristal, lingots hexagonaux, plaques de verre, cartouches, capsules, puces photoniques…).
- **26 recherches** propres à Kéora (photonique, fusion au plasma, flux quantique, intrication, cryogénie, calcul quantique, optimisations I et II pour les niveaux d'amélioration, forge stellaire, portail stellaire…).
- **Objectif** : un **portail stellaire** en 12 étapes (plateforme d'ancrage, dortoirs, réseau photonique, charpente, miroirs, dômes, quartier d'habitation, anneau d'iridium, moteurs ioniques, cerveau quantique, cœur de fusion, ouverture du portail), puis des extensions sans fin.
- Tous les bâtiments de Kéora ont leurs propres dessins : coques octogonales violettes, cristaux, plasma et lumières froides (les machines de la Terre sont des blocs carrés à liseré jaune), en vue de dessus comme en vue isométrique.

Changer la recette d'une machine ne perd rien : ce que la nouvelle recette utilise reste en stock, le reste (et les ingrédients d'une fabrication en cours) ressort par la sortie. Un coffre tampon débite 15 objets/s, plus qu'un convoyeur blindé (14,5/s), donc il ne freine jamais une ligne.

Pour ne jamais déborder : un coffre tampon lisse les pics, un Comptoir de vente absorbe tout, et le Port revend le surplus. Le panneau **Infos** d'une machine affiche sa cadence exacte et le ratio « alimente N fonderies » pour les foreuses.

## Sylve, le troisième monde

Le portail de Kéora terminé (12 étapes et 8 extensions), une flèche **▶** emmène sur **Sylve**, un monde vert et sauvage. Ici, **tout se fait par les habitants** : pas de convoyeurs, pas d'électricité, pas d'ouvriers volants.

- **Carte** : herbe et mousse, grandes **forêts**, **lacs** et rivières, **pierre**, **argile** et **cuivre natif** près du Port, **fer des marais** plus loin, **or** très loin. Une forêt, de la pierre, de l'argile et un lac sont toujours à portée du Port. Les terrains y démarrent à 4 000 ¢.
- **La colonie** : on arrive avec **6 habitants** dans **2 huttes** à côté du Port, qui contient 40 baies, 40 seaux d'eau, 30 planches et 10 outils. **Huttes** (4 lits), **Maisons** (8, recherche *Maisons*) et **Longères** (16). Chaque maison garde 12 portions d'eau et 12 de nourriture, apportées par les transporteurs ; **chaque habitant boit et mange une fois par minute** (baies, pain, poisson fumé, ragoût : toutes nourrissent). Une maison affamée mange dès que le nécessaire arrive.
- **Bien-être** (en haut, à la place de l'électricité) : moyenne des maisons (1 nourris et abreuvés, 0,5 s'il manque l'un, 0,2 s'il manque les deux), +10 % pour les maisons qui ont **deux sortes de nourriture**. Il multiplie la vitesse de **tout le travail** : marche, construction, production. Lits libres et bien-être ≥ 90 % : jusqu'à 10 habitants arrivent toutes les 30 s, chacun dans la maison la plus proche du Port qui a un lit libre. Sous 40 % pendant 90 s : un avertissement, puis un habitant part toutes les 30 s.
- **Métiers** (onglet **Colonie**) : **constructeurs**, **transporteurs** et **producteurs**, répartis **automatiquement** (par défaut) ou à la main (+ / −). Les constructeurs et les transporteurs marchent vraiment sur la carte (chemise orange / bleue, la charge sur le dos) ; les producteurs travaillent dans les bâtiments. Répartition automatique : un constructeur par chantier qui peut avancer (pas bloqué sur un matériau introuvable), moins un que les dockers prennent (mais toujours un au moins s'il y a un chantier), 30 % des habitants au plus, les producteurs seulement pour les bâtiments qui ont du travail (un atelier sans matières ou plein ne garde personne), le reste en transporteurs (30 % au moins).
- **Dockers du Port** : **4**, toujours là, en plus des habitants (chemise blanche, casquette). Ce sont des **hommes à tout faire** : ils bâtissent d'abord les chantiers (comme des constructeurs), puis distribuent le stock du Port et lui apportent ce que l'étape et les contrats demandent, puis aident à porter ailleurs, et s'activent autour du Port quand il n'y a rien à faire. Même sans aucun habitant (plus de maison), la colonie peut donc repartir.
- **Maisons à métier ou à un poste** : inspecte une maison (ou sélectionne-en plusieurs) pour donner un métier à **tous** ses habitants — constructeurs, transporteurs ou producteurs — ou la laisser en **Automatique**, ou l'attribuer à un **poste** (Eau, Cueillette, Pêche et fumoir, Bois et scierie, Pierre-argile-briques, Champs-moulin-pain, Cuisine, Mines et forge, Tissage et navire, Bibliothèque) : ses habitants font d'abord tourner les bâtiments du poste, et ceux qui n'y ont pas de place portent pour lui (sa production vers ceux qui la demandent, ses matières vers lui). Les transporteurs sans tâche plus urgente vident les cabanes et ateliers dès 2 objets ; une cabane garde jusqu'à 8 objets avant de s'arrêter. Les colons partent de leur maison ; une pastille de couleur sur la maison montre son métier (orange, bleu, vert). Les habitants des maisons automatiques complètent selon les besoins.
- **Équipes** : les producteurs vont d'abord aux bâtiments prioritaires, puis à l'eau et la nourriture, puis à ce qui fabrique ce qui manque (des planches quand les chantiers en attendent, plutôt qu'un bois qui s'entasse), et chaque bâtiment qui a du travail reçoit un producteur avant que les autres équipes soient complétées.
- **Besoins de la colonie** (onglet **Colonie**) : producteurs nécessaires pour faire tourner tous les bâtiments (par famille), puits et cueilleurs à ajouter pour nourrir et abreuver tout le monde, constructeurs et transporteurs (30 %), habitants nécessaires et lits manquants (en huttes, maisons ou longères), eau et nourriture nécessaires et produites par minute.
- **Pourquoi c'est lent ?** (onglet **Colonie**) : ce qui freine la colonie en ce moment (bien-être, nourriture, outils, équipes, habitants sans travail, constructeurs, transporteurs débordés, matériaux introuvables, chemins), avec un bouton pour aller voir le bâtiment concerné.
- **Ordres** (panneau **Infos**, liste dans l'onglet **Colonie**) : **⚑ Prioritaire** (touche **P**, aussi pour une sélection) fait passer un chantier ou un bâtiment avant tout le reste (ses matériaux et ses matières sont portés en premier, ses produits emportés tout de suite, un constructeur le prend d'abord, son équipe passe avant les autres) ; un fanion rouge le signale. **Habitants attitrés** (0 à 8) : sur un chantier, des **constructeurs** qui n'en bougent pas, vont chercher eux-mêmes ce qui manque et sont libérés une fois le bâtiment fini ; sur un bâtiment, des **transporteurs** qui ne portent que pour lui (ses matières, ses produits, ses outils). La répartition automatique garde toujours assez de monde pour les ordres. Un repère blanc au-dessus de la tête montre les habitants attitrés, et des traits les relient au bâtiment inspecté. Ordres, pause et outils sont sauvegardés.
- **Équipes et outils** : chaque bâtiment de production a besoin d'une **équipe** (1 à 4 producteurs, plus aux niveaux II et III) ; sans équipe il s'arrête (voyant violet, « Pas d'équipe »), avec une équipe incomplète il ralentit. Chaque bâtiment garde 2 **outils** et en use un toutes les 10 min de travail : sans outil, il va deux fois moins vite. Un bouton **Pause** libère son équipe (voyant gris). L'eau et la nourriture reçoivent leurs équipes en premier.
- **Transporteurs** : ils choisissent **seuls** quoi porter, par priorité : eau et nourriture des maisons qui vont en manquer (moins de deux repas), tout ce qui est **prioritaire**, **matériaux des chantiers** (chantiers prioritaires d'abord, puis **dans l'ordre où ils ont été posés**, pour qu'ils soient finis l'un après l'autre au lieu de recevoir tous un peu), entrées et outils des bâtiments et de la bibliothèque, le reste du stock des maisons, ce que l'étape et les contrats veulent au Port, puis les surplus (sorties pleines) vers l'**Entrepôt** le plus proche (200 objets), le Port (qui garde 300 objets) ou un **Marché**. 4 objets par trajet (6 avec *Brouettes*), 2 cases/s ×bien-être ; ×2 sur un **Chemin**, ×3 sur une **Route pavée**. Pour chaque trajet, ils comparent la ligne droite à un itinéraire par les chemins (rejoindre un chemin à moins de 8 cases, le suivre, le quitter près de la destination) et gardent les chemins le plus possible : route cherchée jusqu'à 12 cases, temps sur les chemins compté pour 40 % (mais jamais un itinéraire plus de 1,6 fois plus long que la ligne droite), diagonales à travers les grandes places pavées. Si la destination disparaît en route, la charge va au Port.
- **Construction** : chaque bâtiment coûte des crédits **et des matériaux** (planches, pierre, briques, outils…), apportés au chantier par les transporteurs. Un constructeur **avance au fil des livraisons** (la moitié des matériaux = la moitié du travail ; une barre pâle sous le chantier montre ce qui est livré) et part vers un chantier dès que ses matériaux sont en route ; à plusieurs, ils vont plus vite. Quand il a rattrapé les livraisons, il va chercher lui-même ce qui manque à son chantier ; sans chantier, il apporte ce qui manque aux autres, ou aide les transporteurs. Un message signale un matériau qui n’est plus en stock nulle part, et pourquoi (bâtiment absent, sans producteurs, sans matières). Supprimer une maison relogue ses habitants dans les autres (ceux qui ne trouvent pas de lit partent), son eau et sa nourriture vont au Port. Supprimer un chantier rend ses matériaux au Port, supprimer un bâtiment fini en rend la moitié.
- **Production** : Cabane de bûcheron (forêt seulement), Carrière (pierre), Argilière (argile), Mine (cuivre, fer, or) : chacun ne se pose que sur son minerai ; Cueilleur et Puits (n'importe où), Pompe à bras et Cabane de pêcheur (sur un lac), Champ (blé ou lin, sur l'herbe), Scierie, Four à briques, Moulin, Boulangerie, Fumoir, Cuisine (ragoût, vivres), Tisserand, Forge (lingots, outils), Orfèvre (lingots d'or, instruments de navigation) et Chantier naval 4×4 (bordages, mâts, voiles). La **Bibliothèque** fait la recherche.
- **14 recherches** propres à Sylve (Mines, la porte des outils et des lingots, ne demande que planches, pierre et briques) (agriculture, maisons, mines, routes pavées, pompe à bras, brouettes, tissage, cuisine, longères, orfèvrerie, construction navale, outils trempés, compagnonnage I et II).
- **Objectif** : l'**Arche**, un grand voilier en 12 étapes (quai, cale sèche, quille, coque, réserves, mâts, voilure, cabines, salle des cartes, grandes réserves, équipage, départ), puis 8 extensions, qui ouvrent Borée.

## Borée, le quatrième monde

L'arche de Sylve terminée (12 étapes et 8 extensions), une flèche **▶** emmène sur **Borée**, une lune de glace en terrasses. Rien des autres mondes n'y existe : ni convoyeurs, ni poteaux, ni machines, ni objets, ni recherches. Logique proche de la Terre (des objets qui circulent tout seuls), avec plusieurs contraintes qui se combinent.

- **Relief** : trois niveaux (vallée autour du Port, versants, plateaux), des **crevasses** où rien ne se construit, des **lacs gelés**. Un bâtiment de plusieurs cases doit être posé à plat. La **grande crevasse**, un anneau à 75 cases environ du Port, garde le **platine** et la **glace lourde** : seuls le téléphérique, le dirigeable et le pneumatique passent au-dessus (ou dessous). Terrains à partir de 6 000 ¢.
- **Gravité** : rien ne passe à un bâtiment plus haut, sauf depuis un **Monte-charge** (lourds acceptés) ou une **Noria** (légers seulement, plus rapide), qui montent d'un niveau en brûlant de la vapeur (1,5 et 2,5 vapeur/s, seulement en montant ; à plat, ils portent sans rien consommer). Un seul tuyau suffit : les monte-charges et norias collés les uns aux autres se passent la vapeur. Glissières, monte-charges et norias s'améliorent comme les machines (niveaux II et III, recherches *Optimisation polaire*). Les **Glissières** descendent 2,5 fois plus vite qu'à plat. La **saumure** (liquide) n'atteint rien de plus haut que les puits de son réseau, ou qu'un niveau au-dessus d'une **Vis d'Archimède** ; les gaz circulent partout.
- **Chaleur** : **Captage de fumerolle** (150 unités, sur une fumerolle) et **Brûleur à clathrate** (80, consomme du clathrate) chauffent les machines qui les touchent, par des **Caloducs**, et de machine en machine ; le **Caloduc enterré** (par paire, jusqu'à 8 cases, pas sous une crevasse) passe sous les glissières et les machines. Une machine chaude (`hot`) fait **fondre les glissières** qui la longent (collées à elle ; 2 cases pour le four à arc) — celles qui entrent dans la machine ou partent de sa sortie ne fondent pas — et empêche les **machines froides** (malaxeur, liquéfacteur, bobineuse, cascade) de marcher à une case de plus (2 cases, 3 pour le four à arc) ; les **Glissières isolées** ne fondent pas. Les zones s'affichent quand on pose ou inspecte une glissière ou une machine chaude ou froide.
- **Énergies** : chaleur → **vapeur** (Chaudière : 1 glace = 20 vapeur, 10/s ; 0,05 vapeur/s perdue par tuyau ordinaire, rien dans un **Tuyau isolé** ni sous terre) → **électricité** (Turbine à vapeur 300 kW pour 10 vapeur/s, Relais de ligne, **Lignes supraconductrices** à 32 cases mais coupées près d'une machine chaude). Le Port fournit 120 kW autour de lui.
- **Gaz et sous-produits** : l'électrolyseur rejette **chlore** et **hydrogène** dans ses tuyaux, au besoin le même (chaque gaz va d'abord dans le réseau dont les bâtiments s'en servent, puis dans celui qui a une citerne, puis dans celui qui en contient déjà, puis dans un tuyau libre ; jamais dans un réseau qui ne mène qu'à des machines d'autres fluides ; chaque fluide a toute la place du réseau, il s'arrête seulement si l'un des deux n'a plus de place nulle part ; la **Torchère à hydrogène**, collée à lui ou par un tuyau, brûle l'hydrogène en trop et chauffe ce qu'elle touche, en laissant 300 unités (ou la moitié du tuyau) aux machines de son tuyau qui s'en servent, le **Neutraliseur** transforme le chlore en trop : 1 soude pour 60 chlore, en laissant d'abord leur part aux autres machines du tuyau) ; l'évaporateur sort 2 sels, un chlorure de magnésium et un borax par fournée, le concasseur de la boue de forage, le digesteur de la boue rouge : tout doit sortir, sinon la machine s'arrête (**Décharge en crevasse**, **Neutraliseur** pour le chlore en trop). Trois sources d'hydrogène : l'électrolyseur au sel (2,5/s, avec soude et chlore), l'électrolyseur à la glace (5/s, hydrogène seul) et le **Reformeur** (clathrate + vapeur, 10/s, recherche *Reformage*). Trois sources de chlore : l'électrolyseur à la saumure (5/s, chlore seul, par tuyau), l'électrolyseur au sel (2,5/s, avec soude et hydrogène) et la cuve à magnésium (1,7/s).
- **Objets périssables et lourds** : le **cryogel** (90 s) et l'**hélium liquide** (60 s) fondent sur une glissière ordinaire (leur âge les suit de glissière en glissière ; un caveau ou une machine les garde) ; les objets **lourds** (minerais lourds, dalles, carbure, trépans, modules) ne prennent pas la noria, comptent pour 4 dans une cabine et cassent la glace des lacs gelés (sauf **Glissière renforcée**).
- **Tempêtes** : toutes les 5 minutes, 40 s de blizzard (prévenu 20 s avant, compte à rebours en haut) : téléphériques (sauf avec *Piliers anti-tempête*), dirigeables et chenillettes s'arrêtent, les glissières à découvert vont deux fois moins vite (pas les **couvertes**).
- **Transports** : glissières (de glace, polie, couverte, isolée, renforcée), répartiteur, **trieur** (dès le début : l'objet filtré sort sur les côtés et nulle part ailleurs, le reste tout droit ; côtés pleins = la ligne attend), débordement, **trieur par poids**, croisement, **tremplin** (saute par-dessus 4 cases, à plat ou en descendant ; le tremplin et sa réception prennent aussi les objets par l'arrière et par les côtés : glissière, machine collée, autre ligne), **clapet à lots** (lâche par 16), caveau de glace, grappin ; **wagonnets** (gares reliées par une voie de rails continue, 24 objets, montées plus lentes) ; **téléphérique** (64 cases, 8 places) ; **dirigeables** (160 cases, 40 objets, hydrogène ou hélium par vol ; l'hydrogène ne survole pas les zones chaudes) ; **pneumatique** (120 cases, légers seulement, vapeur par envoi) ; **chenillettes** (comme les drones, mais au sol : pas de crevasse sur le chemin).
- **Production** : 52 objets, 40 recettes, 26 machines (chaudière, évaporateur, malaxeur, four de calcination, électrolyseur, reformeur, cuve d'électrolyse, neutraliseur, concasseur, digesteur, laminoir, purificateur, four à hydrogène, presse de frittage, four à arc, lixiviateur, tréfilerie, liquéfacteur, mélangeur sous gaz, réacteur de réduction, autoclave, cascade isotopique, établi d'instruments, martinet, bobineuse cryogénique, assembleur de modules), 50 recherches.
- **Objectif** : la **Sonde abyssale** en 7 étapes (camp de base, centrale, fonderie légère, forge des carbures, au-delà des crevasses, cryogénie, sonde), puis des extensions sans fin.

## Sauvegarde

- **Automatique** dans le navigateur (`localStorage`) toutes les 15 secondes, au changement d'onglet et à la fermeture.
- **Un seul onglet à la fois** : le dernier onglet ouvert prend la partie (clé `chantier-orbital-owner`) ; un autre onglet du jeu s'arrête (plus de simulation ni de sauvegarde) et propose de se recharger pour reprendre la partie. Un onglet rouvert tout seul en arrière-plan par le navigateur laisse la partie à l'onglet où l'on joue. Sans cela, un onglet oublié en arrière-plan enregistrait sa partie figée par-dessus la bonne.
- **Sauvegardes de secours** (menu ☰) : une **copie automatique** au plus toutes les 30 minutes et à l'ouverture du jeu (les 3 dernières, plus la dernière de chacun des 2 jours précédents) ; une copie avant une **nouvelle partie**, un **import** ou une **restauration** (les 4 dernières) ; la sauvegarde d'origine avant chaque mise à jour du format. Un clic en remet une en place (la partie actuelle est gardée en copie à son tour). Stockage plein : les plus vieilles copies sont effacées d'abord, la partie passe avant.
- **Exporter / importer** une partie sous forme de fichier `.json` depuis le menu ☰.
- Format versionné (`rev`, actuellement 4 : réserve des laboratoires et file de recherche) : les parties plus anciennes se chargent toujours, avec une réserve et une file vides.

## Structure du projet

```
index.html          page unique et ordre de chargement des scripts
css/style.css       interface (thème sombre, adaptée tablette)
js/util.js          utilitaires : aléatoire à graine, bruit, couleurs, DOM, événements
js/config.js        données : objets, recettes, bâtiments, arbre de recherche, étapes de la station
js/world.js         grille stricte, gisements, règles de placement, sérialisation
js/state.js         état de jeu, argent, recherche, étapes, sauvegarde/export/import
js/sim.js           simulation : convoyeurs, séparateurs, fusions, souterrains, coffres, machines
js/history.js       annuler / rétablir (toute modification passe par ici)
js/sprites.js       pixel art procédural : objets, bâtiments, convoyeurs animés, terrain
js/station.js       dessin de la station à partir de l'avancement
js/render.js        rendu canvas de la vue de dessus (zone visible seulement, tuiles entières pour garder les pixels nets)
js/voxel.js         modèles en voxels (pixels 3D) : bâtiments, convoyeurs, objets, ouvriers, sol
js/iso.js           rendu isométrique (sol en morceaux mis en cache, ordre de dessin, sélection par silhouette)
js/power.js         réseaux électriques (zones, liaisons, production / demande, charbon)
js/fluid.js         réseaux de tuyaux (reliés par leurs bouts, tuyaux enterrés), pompes, partage du contenu
js/contracts.js     contrats du Port (offres, délais, récompenses)
js/colony.js        Sylve : habitants, repas, bien-être, métiers, équipes et outils
js/porters.js       Sylve : transporteurs et constructeurs qui marchent (tâches, réservations, routes)
js/boree.js         Borée : relief, crevasses, chaleur, zones chaudes, tempêtes, gravité, rails
js/drones.js        drones logistiques (ports, coffres d'envoi et de demande, vols)
js/orbit.js         programme orbital (pas de tir, fusées, missions et bonus)
js/plans.js         bibliothèque de plans (stockage dans le navigateur, aperçus)
js/minimap.js       minicarte (couche de base mise en cache, cadre de la caméra, clic pour s'y rendre)
js/input.js         souris, tactile, clavier, glisser-poser, sélection, copier-coller
js/ui.js            palette, barre d'outils, panneaux (station, recherche, production, infos), dialogues
js/main.js          démarrage et boucle principale (simulation à pas fixe de 60 Hz)
```

## Notes pour modifier l'équilibrage

Tout est dans `js/config.js` : prix de vente de base (`ITEMS`, multipliés par le `sell` du monde dans `PLANETS`), recettes et durées (`RECIPES`), coûts et cadences (`BUILDINGS`), coûts de recherche (`TECHS`), et quantités demandées pour la station (`PHASES`, plus la génération des extensions dans `getPhase`).

Convention des directions dans tout le code : `0` Est, `1` Sud, `2` Ouest, `3` Nord.
