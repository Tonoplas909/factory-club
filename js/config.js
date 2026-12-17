/*
 * config.js — all static game data: items, recipes, buildings, research tree
 * and station construction phases. Gameplay balance lives here.
 * Identifiers are English; player-facing strings are French.
 */
(function (CO) {
  'use strict';

  CO.TILE = 16;            // sprite size of one tile (pixels)
  CO.MAP_W = 480;
  CO.MAP_H = 320;
  // Older maps sit in the middle of this one, so old saves are shifted by these offsets:
  // the very first 96×64 map (saves before rev 3) and the 240×160 one (saves before rev 6).
  CO.LEGACY_OX = (CO.MAP_W - 96) / 2;
  CO.LEGACY_OY = (CO.MAP_H - 64) / 2;
  CO.PREV_W = 240; CO.PREV_H = 160;
  CO.PREV_OX = (CO.MAP_W - CO.PREV_W) / 2;
  CO.PREV_OY = (CO.MAP_H - CO.PREV_H) / 2;
  CO.MAP_CX = CO.MAP_W / 2;          // map centre = where the Port stands
  CO.MAP_CY = CO.MAP_H / 2;
  // Land: the map is cut into 16×16 plots. The game starts with the 3×3 plots around the Port; every
  // other plot is bought (it must touch owned land), each purchase LAND_GROWTH times dearer than the last.
  CO.PLOT = 16;
  // the grid is shifted so the Port (map centre) sits in the middle of a plot
  CO.PLOT_OX = ((CO.PLOT / 2 - CO.MAP_CX % CO.PLOT) % CO.PLOT + CO.PLOT) % CO.PLOT;   // 8
  CO.PLOT_OY = ((CO.PLOT / 2 - CO.MAP_CY % CO.PLOT) % CO.PLOT + CO.PLOT) % CO.PLOT;   // 8
  CO.PLOTS_W = Math.ceil((CO.MAP_W + CO.PLOT_OX) / CO.PLOT);        // 31 columns (first and last are half plots)
  CO.PLOTS_H = Math.ceil((CO.MAP_H + CO.PLOT_OY) / CO.PLOT);        // 21 rows
  CO.LAND_BASE = 400;
  CO.LAND_GROWTH = 1.25;
  CO.SAVE_KEY = 'chantier-orbital-save-v1';

  // ---------------------------------------------------------------- items
  // shape: icon pattern (see sprites.js); color/accent: icon palette; price: sell price before the
  // `sell` factor of its planet (see PLANETS): the further the world, the dearer its goods.
  CO.ITEMS = {
    iron_ore:     { name: 'Minerai de fer',    price: 1,   shape: 'rock',    color: '#7d8fb3', accent: '#c4d4f2' },
    copper_ore:   { name: 'Minerai de cuivre', price: 1,   shape: 'rock',    color: '#d9824a', accent: '#ffc79a' },
    stone:        { name: 'Pierre',            price: 1,   shape: 'rock',    color: '#b9b0a0', accent: '#e8e0d0' },
    coal:         { name: 'Charbon',           price: 1,   shape: 'rock',    color: '#464656', accent: '#8a8aa0' },
    sand:         { name: 'Sable',             price: 1,   shape: 'rock',    color: '#e6cf82', accent: '#fff2b8' },
    ingot_iron:   { name: 'Lingot de fer',     price: 3,   shape: 'bar',     color: '#aeb9d0', accent: '#ffffff' },
    ingot_copper: { name: 'Lingot de cuivre',  price: 3,   shape: 'bar',     color: '#e8995c', accent: '#ffe0c0' },
    brick:        { name: 'Brique',            price: 3,   shape: 'brick',   color: '#c4614a', accent: '#e8b09a' },
    glass:        { name: 'Verre',             price: 3,   shape: 'glass',   color: '#8fdcec', accent: '#ffffff' },
    plate:        { name: 'Plaque de fer',     price: 5,   shape: 'plate',   color: '#c6cfe0', accent: '#ffffff' },
    gear:         { name: 'Engrenage',         price: 8,   shape: 'gear',    color: '#9aa6c0', accent: '#ffffff' },
    wire:         { name: 'Fil de cuivre',     price: 2,   shape: 'coil',    color: '#e8995c', accent: '#ffd9b0' },
    circuit:      { name: 'Circuit',           price: 18,  shape: 'board',   color: '#3fbf6a', accent: '#ffe27a' },
    steel:        { name: 'Acier',             price: 15,  shape: 'bar',     color: '#6e82ad', accent: '#b8caf0' },
    silicon:      { name: 'Silicium',          price: 14,  shape: 'crystal', color: '#8a78e8', accent: '#d8ccff' },
    hull:         { name: 'Plaque de coque',   price: 40,  shape: 'hull',    color: '#8fa2c9', accent: '#e8f0ff' },
    solar:        { name: 'Panneau solaire',   price: 70,  shape: 'panel',   color: '#2f6fe0', accent: '#9fd0ff' },
    kit:          { name: 'Kit modulaire',     price: 120, shape: 'cube',    color: '#e8c14a', accent: '#fff0a0' },
    thruster:     { name: 'Propulseur',        price: 150, shape: 'nozzle',  color: '#d95a5a', accent: '#ffd24a' },
    // ---- late game (titanium chain)
    titanium_ore: { name: 'Minerai de titane', price: 2,   shape: 'rock',    color: '#8da1e3', accent: '#d8e2ff' },
    ingot_titanium: { name: 'Lingot de titane', price: 6,  shape: 'bar',     color: '#9fb2ee', accent: '#f0f4ff' },
    alloy:        { name: 'Alliage de titane', price: 30,  shape: 'plate',   color: '#38a3a5', accent: '#c8fff4' },
    battery:      { name: 'Batterie',          price: 30,  shape: 'battery', color: '#6fcf5a', accent: '#f0ff9a' },
    processor:    { name: 'Processeur',        price: 90,  shape: 'chip',    color: '#3a5fc8', accent: '#ffd24a' },
    tank:         { name: 'Réservoir',         price: 80,  shape: 'tank',    color: '#d0d6e8', accent: '#5de0e6' },
    core:         { name: 'Cœur de réacteur',  price: 180, shape: 'orb',     color: '#ff8a3a', accent: '#fff0a0' },
    probe:        { name: 'Sonde profonde',    price: 400, shape: 'probe',   color: '#c36bff', accent: '#ffffff' },
    // ---- orbital program
    rocket_part:  { name: 'Module de fusée',   price: 900, shape: 'nozzle',  color: '#e8e8ee', accent: '#e55454' },
    satellite:    { name: 'Satellite',         price: 1500, shape: 'panel',  color: '#c8a04a', accent: '#9fd0ff' },
    // ---- oil chain
    plastic:      { name: 'Plastique',         price: 25,  shape: 'plate',   color: '#d8d2ea', accent: '#ffffff' },
    fuel:         { name: 'Carburant',         price: 70,  shape: 'tank',    color: '#e0663a', accent: '#ffd37f' },
    // ---- fluids: never on belts, they flow in pipes (see fluid.js). place / where: how the map names the
    // pool; pool: its colours on the ground (liquid, ripples).
    water:        { name: 'Eau',               price: 0,   shape: 'drop',    color: '#3f8fe0', accent: '#bfe6ff', fluid: true, place: 'Lac', where: 'un lac', pool: ['#2c5fa8', '#5f9fe8'] },
    oil:          { name: 'Pétrole',           price: 0,   shape: 'drop',    color: '#3a3045', accent: '#a08ac0', fluid: true, place: 'Nappe de pétrole', where: 'une nappe de pétrole', pool: ['#1d1824', '#4a3d5e'] },

    // ================= Kéora (planet 1): a crystal world, none of the items above exist there
    quartz:        { name: 'Quartz',                price: 2,   shape: 'k_shard', color: '#e8c6f2', accent: '#ffffff', planet: 1 },
    cobalt_ore:    { name: 'Minerai de cobalt',     price: 2,   shape: 'k_nugget',    color: '#4a6ad8', accent: '#aebfff', planet: 1 },
    lithium_ore:   { name: 'Minerai de lithium',    price: 2,   shape: 'k_nugget',    color: '#8fe0b8', accent: '#e8fff2', planet: 1 },
    sulfur:        { name: 'Soufre',                price: 2,   shape: 'k_powder',    color: '#e6d040', accent: '#fff7a8', planet: 1 },
    lava_rock:     { name: 'Roche volcanique',      price: 2,   shape: 'k_nugget',    color: '#c45a3c', accent: '#ffb08a', planet: 1 },
    iridium_ore:   { name: 'Minerai d’iridium',     price: 4,   shape: 'k_nugget',    color: '#d0c8f0', accent: '#ffffff', planet: 1 },
    ingot_cobalt:  { name: 'Lingot de cobalt',      price: 6,   shape: 'k_hexbar',     color: '#5f7fe8', accent: '#d0dcff', planet: 1 },
    lithium:       { name: 'Lithium raffiné',       price: 6,   shape: 'k_flask',     color: '#a8f0cc', accent: '#ffffff', planet: 1 },
    quartz_glass:  { name: 'Verre de quartz',       price: 6,   shape: 'k_pane',   color: '#f0d0ff', accent: '#ffffff', planet: 1 },
    ceramic:       { name: 'Céramique',             price: 6,   shape: 'k_tile',   color: '#e08a5a', accent: '#ffd8b8', planet: 1 },
    cobalt_sheet:  { name: 'Tôle de cobalt',        price: 10,  shape: 'k_sheet',   color: '#7f9cf0', accent: '#e8eeff', planet: 1 },
    rotor:         { name: 'Rotor magnétique',      price: 16,  shape: 'k_rotor',    color: '#6a7fd0', accent: '#ff8ae0', planet: 1 },
    fiber:         { name: 'Fibre optique',         price: 4,   shape: 'k_spool',    color: '#e0b8ff', accent: '#ffffff', planet: 1 },
    photonic:      { name: 'Puce photonique',       price: 36,  shape: 'k_pchip',   color: '#7a3fd0', accent: '#5ef0ff', planet: 1 },
    cell:          { name: 'Cellule au lithium',    price: 60,  shape: 'k_capsule', color: '#5fe0a8', accent: '#e0fff0', planet: 1 },
    superalloy:    { name: 'Superalliage',          price: 30,  shape: 'k_layers',     color: '#5a6a9a', accent: '#ff9ae8', planet: 1 },
    resonator:     { name: 'Cristal résonant',      price: 28,  shape: 'k_shard', color: '#e070ff', accent: '#ffe0ff', planet: 1 },
    ingot_iridium: { name: 'Lingot d’iridium',      price: 12,  shape: 'k_hexbar',     color: '#e0dcff', accent: '#ffffff', planet: 1 },
    iridium_alloy: { name: 'Iridium trempé',        price: 60,  shape: 'k_layers',   color: '#b0a8e8', accent: '#ffffff', planet: 1 },
    polymer:       { name: 'Polymère',              price: 50,  shape: 'k_blob',   color: '#f0e070', accent: '#ffffff', planet: 1 },
    hydrazine:     { name: 'Hydrazine',             price: 140, shape: 'k_vial',    color: '#5ad0e0', accent: '#e8ffff', planet: 1 },
    dome:          { name: 'Panneau de dôme',       price: 80,  shape: 'k_dome',    color: '#9aa8e0', accent: '#f0e8ff', planet: 1 },
    lens:          { name: 'Lentille photonique',   price: 140, shape: 'k_lens',   color: '#c060f0', accent: '#a0f8ff', planet: 1 },
    habitat:       { name: 'Module de colonie',     price: 240, shape: 'k_module',    color: '#5fd0c0', accent: '#e0fff8', planet: 1 },
    qprocessor:    { name: 'Processeur quantique',  price: 180, shape: 'k_qchip',    color: '#4a2fa0', accent: '#5ef0ff', planet: 1 },
    capacitor:     { name: 'Condensateur à plasma', price: 160, shape: 'k_capa',    color: '#d0c8f0', accent: '#ff6ad8', planet: 1 },
    ion_engine:    { name: 'Moteur ionique',        price: 300, shape: 'k_engine',  color: '#5a6ad0', accent: '#5ef0ff', planet: 1 },
    fusion_core:   { name: 'Noyau de fusion',       price: 360, shape: 'k_star',     color: '#5ef0ff', accent: '#ffffff', planet: 1 },
    gate_ring:     { name: 'Segment de portail',    price: 800, shape: 'k_gate',   color: '#ff6ad8', accent: '#ffffff', planet: 1 },
    ammonia_cell:  { name: 'Cartouche d’ammoniac',  price: 4,   shape: 'k_cart',    color: '#7fe0c8', accent: '#ffffff', planet: 1 },
    methane_cell:  { name: 'Cartouche de méthane',  price: 8,   shape: 'k_cart',    color: '#c8903a', accent: '#ffe0a0', planet: 1 },
    slag:          { name: 'Scories',               price: 1,   shape: 'k_slag',    color: '#6a5a6a', accent: '#c45a3c', planet: 1 },
    mineral_wool:  { name: 'Laine minérale',        price: 8,   shape: 'k_wool',    color: '#d8c8a8', accent: '#ffffff', planet: 1 },
    catalyst:      { name: 'Catalyseur',            price: 60,  shape: 'k_catalyst', color: '#ff6ad8', accent: '#5ef0ff', planet: 1 },
    ammonia:       { name: 'Ammoniac',              price: 0,   shape: 'drop',    color: '#7fe0c8', accent: '#e0fff8', fluid: true, planet: 1, place: 'Lac d’ammoniac', where: 'un lac d’ammoniac', pool: ['#1f5a52', '#5fc8b0'] },
    methane:       { name: 'Méthane liquide',       price: 0,   shape: 'drop',    color: '#c8903a', accent: '#ffe0a0', fluid: true, planet: 1, place: 'Poche de méthane', where: 'une poche de méthane', pool: ['#2e2210', '#8a6a30'] },
    // ================= Sylve (planet 2): a green, wild world run by its colonists. Nothing of the other two exists there.
    wood:          { name: 'Bois',                  price: 1,   shape: 'bar',       color: '#8a5a30', accent: '#c89060', planet: 2 },
    stone_s:       { name: 'Pierre',                price: 1,   shape: 'rock',      color: '#9a9a88', accent: '#d8d8c4', planet: 2 },
    clay:          { name: 'Argile',                price: 1,   shape: 'rock',      color: '#b86a40', accent: '#e8a87c', planet: 2 },
    copper_s:      { name: 'Cuivre natif',          price: 2,   shape: 'k_nugget',  color: '#d9824a', accent: '#ffc79a', planet: 2 },
    bog_iron:      { name: 'Fer des marais',        price: 2,   shape: 'rock',      color: '#7a5a48', accent: '#b89078', planet: 2 },
    gold:          { name: 'Pépite d’or',           price: 6,   shape: 'k_nugget',  color: '#e8c040', accent: '#fff3a0', planet: 2 },
    berries:       { name: 'Baies',                 price: 1,   shape: 'orb',       color: '#c03a5a', accent: '#ff9ab0', planet: 2, food: true },
    fish:          { name: 'Poisson',               price: 2,   shape: 'k_capsule', color: '#7fa8c8', accent: '#e0f0ff', planet: 2 },
    wheat:         { name: 'Blé',                   price: 1,   shape: 'coil',      color: '#e0c060', accent: '#fff0a8', planet: 2 },
    flax:          { name: 'Lin',                   price: 1,   shape: 'coil',      color: '#8aa8d8', accent: '#d8e8ff', planet: 2 },
    water_pail:    { name: 'Seau d’eau',            price: 1,   shape: 'tank',      color: '#3f8fe0', accent: '#bfe6ff', planet: 2 },
    planks:        { name: 'Planches',              price: 2,   shape: 'plate',     color: '#b88050', accent: '#e8c090', planet: 2 },
    bricks_s:      { name: 'Briques',               price: 4,   shape: 'brick',     color: '#c4614a', accent: '#e8b09a', planet: 2 },
    flour:         { name: 'Farine',                price: 3,   shape: 'k_powder',  color: '#f0e8d8', accent: '#ffffff', planet: 2 },
    bread:         { name: 'Pain',                  price: 4,   shape: 'k_blob',    color: '#c8904a', accent: '#f0c88a', planet: 2, food: true },
    smoked_fish:   { name: 'Poisson fumé',          price: 5,   shape: 'k_capsule', color: '#a86a3a', accent: '#e0b080', planet: 2, food: true },
    stew:          { name: 'Ragoût',                price: 10,  shape: 'k_vial',    color: '#8a4a2a', accent: '#e8a060', planet: 2, food: true },
    cloth:         { name: 'Toile de lin',          price: 6,   shape: 'k_wool',    color: '#d8d0b8', accent: '#ffffff', planet: 2 },
    ingot_cu:      { name: 'Lingot de cuivre',      price: 5,   shape: 'bar',       color: '#e8995c', accent: '#ffe0c0', planet: 2 },
    ingot_fe:      { name: 'Lingot de fer',         price: 5,   shape: 'bar',       color: '#8a8a9a', accent: '#d0d0dc', planet: 2 },
    tools:         { name: 'Outils',                price: 14,  shape: 'gear',      color: '#9aa6c0', accent: '#e8c090', planet: 2 },
    gold_bar:      { name: 'Lingot d’or',           price: 20,  shape: 'k_hexbar',  color: '#f0c840', accent: '#fff6c0', planet: 2 },
    instruments:   { name: 'Instruments de navigation', price: 120, shape: 'k_lens', color: '#c8a040', accent: '#a0e8ff', planet: 2 },
    provisions:    { name: 'Vivres',                price: 40,  shape: 'cube',      color: '#a87a4a', accent: '#f0d090', planet: 2 },
    bordage:       { name: 'Bordage',               price: 30,  shape: 'hull',      color: '#9a6a3a', accent: '#e0b070', planet: 2 },
    mast:          { name: 'Mât',                   price: 50,  shape: 'nozzle',    color: '#a87848', accent: '#e8c898', planet: 2 },
    sail:          { name: 'Voile',                 price: 60,  shape: 'panel',     color: '#f0ece0', accent: '#c8b890', planet: 2 },
    fresh_water:   { name: 'Eau douce',             price: 0,   shape: 'drop',      color: '#3f8fe0', accent: '#bfe6ff', fluid: true, planet: 2, place: 'Lac', where: 'un lac', pool: ['#2c5fa8', '#5f9fe8'] },
    // ================= Borée (planet 3): an ice moon in terraces. Nothing of the other worlds exists there.
    // heavy: a heavy item (no noria, 4 places in a cable car, breaks the ice of frozen lakes); perish: seconds it
    // lasts on an open slide before it melts or boils away; liquid: a fluid that does not climb by itself.
    ice:           { name: 'Glace bleue',           price: 1,   shape: 'k_shard',   color: '#8fd0f0', accent: '#e8f8ff', planet: 3 },
    clathrate:     { name: 'Clathrate',             price: 2,   shape: 'k_nugget',  color: '#c8e0e8', accent: '#ff9a5a', planet: 3 },
    graphite:      { name: 'Graphite',              price: 1,   shape: 'rock',      color: '#4a4e58', accent: '#9aa0b0', planet: 3 },
    magnesite:     { name: 'Magnésite',             price: 2,   shape: 'rock',      color: '#d8d0c0', accent: '#ffffff', planet: 3, heavy: true },
    bauxite:       { name: 'Bauxite',               price: 2,   shape: 'rock',      color: '#b8603a', accent: '#e8a07a', planet: 3, heavy: true },
    w_ore:         { name: 'Minerai de tungstène',  price: 3,   shape: 'k_nugget',  color: '#5a6070', accent: '#b0b8d0', planet: 3, heavy: true },
    pt_ore:        { name: 'Minerai de platine',    price: 5,   shape: 'k_nugget',  color: '#c8ccd8', accent: '#ffffff', planet: 3, heavy: true },
    heavy_ice:     { name: 'Glace lourde',          price: 6,   shape: 'k_shard',   color: '#4a80c0', accent: '#c8e8ff', planet: 3, heavy: true },
    salt:          { name: 'Sel',                   price: 2,   shape: 'k_powder',  color: '#eef2f6', accent: '#ffffff', planet: 3 },
    mgcl:          { name: 'Chlorure de magnésium', price: 3,   shape: 'k_powder',  color: '#c8e0b8', accent: '#f0fff0', planet: 3 },
    borax:         { name: 'Borax',                 price: 3,   shape: 'k_tile',    color: '#f0e4c8', accent: '#ffffff', planet: 3 },
    cryogel:       { name: 'Cryogel',               price: 6,   shape: 'k_blob',    color: '#7fe8ff', accent: '#e8ffff', planet: 3, perish: 90 },
    magnesia:      { name: 'Magnésie',              price: 4,   shape: 'k_powder',  color: '#f4ecdc', accent: '#ffffff', planet: 3 },
    refractory:    { name: 'Dalle réfractaire',     price: 16,  shape: 'k_tile',    color: '#d8b890', accent: '#fff0d8', planet: 3, heavy: true },
    soda:          { name: 'Soude',                 price: 8,   shape: 'k_flask',   color: '#e8f4ff', accent: '#ffffff', planet: 3 },
    magnesium:     { name: 'Magnésium',             price: 8,   shape: 'k_hexbar',  color: '#c8d0dc', accent: '#ffffff', planet: 3 },
    bleach:        { name: 'Hypochlorite',          price: 6,   shape: 'k_vial',    color: '#e0ec90', accent: '#ffffff', planet: 3 },
    boron:         { name: 'Bore',                  price: 20,  shape: 'k_powder',  color: '#5a4a3a', accent: '#a08a70', planet: 3 },
    bauxite_c:     { name: 'Bauxite broyée',        price: 3,   shape: 'k_powder',  color: '#c87050', accent: '#f0b090', planet: 3 },
    alumina:       { name: 'Alumine',               price: 9,   shape: 'k_powder',  color: '#f8f8ff', accent: '#c8d8f0', planet: 3 },
    red_mud:       { name: 'Boue rouge',            price: 1,   shape: 'k_slag',    color: '#a03a2a', accent: '#e07050', planet: 3 },
    aluminium:     { name: 'Aluminium',             price: 34,  shape: 'bar',       color: '#d0d6e2', accent: '#ffffff', planet: 3 },
    al_sheet:      { name: 'Tôle d’aluminium',      price: 22,  shape: 'plate',     color: '#dce4ee', accent: '#ffffff', planet: 3 },
    graphite_p:    { name: 'Graphite purifié',      price: 6,   shape: 'k_hexbar',  color: '#2e323c', accent: '#8090b0', planet: 3 },
    w_conc:        { name: 'Concentré de tungstène', price: 8,  shape: 'k_powder',  color: '#6a7080', accent: '#c0c8d8', planet: 3 },
    drill_mud:     { name: 'Boue de forage',        price: 1,   shape: 'k_slag',    color: '#6a6050', accent: '#a09070', planet: 3 },
    w_powder:      { name: 'Poudre de tungstène',   price: 12,  shape: 'k_powder',  color: '#8a90a0', accent: '#d8dce8', planet: 3 },
    filament:      { name: 'Filament de tungstène', price: 10,  shape: 'k_spool',   color: '#c8ccd8', accent: '#ffd37f', planet: 3 },
    carbide:       { name: 'Carbure de tungstène',  price: 30,  shape: 'k_layers',  color: '#3a3e4a', accent: '#9aa4c0', planet: 3, heavy: true },
    pt_salt:       { name: 'Sel de platine',        price: 12,  shape: 'k_powder',  color: '#e8d070', accent: '#fff4c0', planet: 3 },
    pt_sponge:     { name: 'Éponge de platine',     price: 18,  shape: 'k_blob',    color: '#c0c4d0', accent: '#ffffff', planet: 3 },
    pt_wire:       { name: 'Fil de platine',        price: 12,  shape: 'coil',      color: '#e0e4ec', accent: '#ffffff', planet: 3 },
    pt_grid:       { name: 'Grille de platine',     price: 60,  shape: 'board',     color: '#d0d4e0', accent: '#ffffff', planet: 3 },
    he_liquid:     { name: 'Hélium liquide',        price: 40,  shape: 'k_vial',    color: '#c8a8f0', accent: '#ffffff', planet: 3, perish: 60 },
    mgb2:          { name: 'Poudre de diborure',    price: 62,  shape: 'k_powder',  color: '#3a3448', accent: '#8a80a8', planet: 3 },
    supra:         { name: 'Câble supraconducteur', price: 190, shape: 'k_spool',   color: '#4a7ae8', accent: '#c8e0ff', planet: 3 },
    aerogel:       { name: 'Aérogel',               price: 30,  shape: 'k_wool',    color: '#d8f0ff', accent: '#ffffff', planet: 3 },
    deuterium:     { name: 'Deutérium',             price: 60,  shape: 'k_capsule', color: '#5ac8f0', accent: '#e0f8ff', planet: 3 },
    t_sensor:      { name: 'Capteur thermique',     price: 48,  shape: 'chip',      color: '#a8b0c0', accent: '#ff8a4a', planet: 3 },
    sonar_mem:     { name: 'Membrane de sonar',     price: 72,  shape: 'k_dome',    color: '#a8b8d0', accent: '#e8f0ff', planet: 3 },
    drill_bit:     { name: 'Trépan au carbure',     price: 110, shape: 'gear',      color: '#4a4e5a', accent: '#ffd37f', planet: 3, heavy: true },
    sc_coil:       { name: 'Bobine supraconductrice', price: 540, shape: 'k_rotor', color: '#3a6ae0', accent: '#c8e0ff', planet: 3 },
    cryo_cpu:      { name: 'Calculateur cryogénique', price: 800, shape: 'k_qchip', color: '#2a3a8a', accent: '#7fe8ff', planet: 3 },
    m_head:        { name: 'Tête de forage thermique', price: 700, shape: 'k_engine', color: '#5a6070', accent: '#ff8a4a', planet: 3, heavy: true },
    m_hull:        { name: 'Coque pressurisée',     price: 600, shape: 'hull',      color: '#c8d4e4', accent: '#7fe8ff', planet: 3, heavy: true },
    m_umbilical:   { name: 'Câble ombilical',       price: 1700, shape: 'k_spool',   color: '#3a5ab8', accent: '#ffd37f', planet: 3, heavy: true },
    m_reactor:     { name: 'Réacteur abyssal',      price: 3200, shape: 'k_star',   color: '#5ac8f0', accent: '#ffffff', planet: 3, heavy: true },
    m_sonar:       { name: 'Sonar abyssal',         price: 1700, shape: 'k_lens',    color: '#4a6ab0', accent: '#a0f8ff', planet: 3, heavy: true },
    brine:         { name: 'Saumure',               price: 0,   shape: 'drop',      color: '#4aa0b0', accent: '#c8f0f8', fluid: true, liquid: true, planet: 3, place: 'Lac de saumure', where: 'un lac de saumure', pool: ['#2a5a6a', '#6ab0c0'] },
    helium:        { name: 'Hélium',                price: 0,   shape: 'drop',      color: '#c8a8f0', accent: '#f0e8ff', fluid: true, planet: 3, place: 'Geyser d’hélium', where: 'un geyser d’hélium', pool: ['#3a3050', '#b898e0'] },
    vent:          { name: 'Fumerolle',             price: 0,   shape: 'drop',      color: '#ff8a4a', accent: '#ffd0a0', fluid: true, vent: true, planet: 3, place: 'Fumerolle', where: 'une fumerolle', pool: ['#3a2622', '#e0703a'] },
    steam:         { name: 'Vapeur',                price: 0,   shape: 'drop',      color: '#e8eef4', accent: '#ffffff', fluid: true, planet: 3, place: 'Vapeur', where: 'de la vapeur', pool: ['#c8d0d8', '#ffffff'] },
    hydrogen:      { name: 'Hydrogène',             price: 0,   shape: 'drop',      color: '#f0b0c0', accent: '#ffffff', fluid: true, planet: 3, place: 'Hydrogène', where: 'de l’hydrogène', pool: ['#a06070', '#f0b0c0'] },
    chlorine:      { name: 'Chlore',                price: 0,   shape: 'drop',      color: '#c8e060', accent: '#f0ffb0', fluid: true, planet: 3, place: 'Chlore', where: 'du chlore', pool: ['#6a7a20', '#c8e060'] }
  };

  // Ore tile ids used in the ore layer (0 = none). Kéora's ores come after the ones of the Terre.
  CO.ORE_IDS = ['', 'iron_ore', 'copper_ore', 'stone', 'coal', 'sand', 'titanium_ore', 'water', 'oil',
    'quartz', 'cobalt_ore', 'lithium_ore', 'sulfur', 'lava_rock', 'iridium_ore', 'ammonia', 'methane',
    'wood', 'stone_s', 'clay', 'copper_s', 'bog_iron', 'gold', 'fresh_water',
    'ice', 'clathrate', 'graphite', 'magnesite', 'bauxite', 'w_ore', 'pt_ore', 'heavy_ice', 'brine', 'helium', 'vent'];
  /** Ore ids that are fluids (lakes, oil pools): pumped, never drilled. */
  CO.isFluidOre = function (id) { return id > 0 && !!CO.ITEMS[CO.ORE_IDS[id]].fluid; };

  // ------------------------------------------------------------- recipes
  // `machine`: building type that can run it. `tech`: research needed (null = from the start).
  // Output item id == recipe id.
  CO.RECIPES = {
    // Balance rule: every base time is DOUBLE the old one and drills are twice slower, so all
    // integer machine ratios (1 drill = 2 smelters, 1 wire + 1 plate workshop = 1 circuit workshop...) still hold.
    ingot_iron:   { machine: 'smelter',    in: { iron_ore: 1 },   out: { ingot_iron: 1 },   time: 4, tech: null },
    ingot_copper: { machine: 'smelter',    in: { copper_ore: 1 }, out: { ingot_copper: 1 }, time: 4, tech: null },
    brick:        { machine: 'smelter',    in: { stone: 1 },      out: { brick: 1 },        time: 4, tech: null },
    glass:        { machine: 'smelter',    in: { sand: 1 },       out: { glass: 1 },        time: 4, tech: null },
    ingot_titanium: { machine: 'smelter',  in: { titanium_ore: 1 }, out: { ingot_titanium: 1 }, time: 4, tech: 'titanium' },
    plate:        { machine: 'assembler',  in: { ingot_iron: 1 }, out: { plate: 1 },        time: 4, tech: null },
    gear:         { machine: 'assembler',  in: { ingot_iron: 2 }, out: { gear: 1 },         time: 8, tech: null },
    wire:         { machine: 'assembler',  in: { ingot_copper: 1 }, out: { wire: 2 },       time: 4, tech: null },
    circuit:      { machine: 'assembler',  in: { wire: 2, plate: 1 }, out: { circuit: 1 },   time: 4, tech: 'electronics' },
    battery:      { machine: 'assembler',  in: { ingot_copper: 2, plate: 2 }, out: { battery: 1 }, time: 8, tech: 'batteries' },
    steel:        { machine: 'steelmill',  in: { ingot_iron: 2, coal: 1 }, out: { steel: 1 }, time: 8, tech: 'metallurgy' },
    silicon:      { machine: 'steelmill',  in: { sand: 2, coal: 1 },       out: { silicon: 1 }, time: 8, tech: 'metallurgy' },
    alloy:        { machine: 'steelmill',  in: { ingot_titanium: 2, coal: 1 }, out: { alloy: 1 }, time: 8, tech: 'alloys' },
    hull:         { machine: 'fabricator', in: { steel: 2, brick: 1 },     out: { hull: 1 },  time: 8, tech: 'advanced' },
    solar:        { machine: 'fabricator', in: { silicon: 2, glass: 1, circuit: 1 }, out: { solar: 1 }, time: 16, tech: 'photovoltaics' },
    kit:          { machine: 'fabricator', in: { hull: 2, circuit: 1, gear: 1 },     out: { kit: 1 },   time: 16, tech: 'modules' },
    thruster:     { machine: 'fabricator', in: { steel: 4, circuit: 2, gear: 1 },    out: { thruster: 1 }, time: 16, tech: 'propulsion' },
    processor:    { machine: 'fabricator', in: { circuit: 2, silicon: 2 },            out: { processor: 1 }, time: 8, tech: 'processors' },
    tank:         { machine: 'fabricator', in: { alloy: 2, glass: 2 },               out: { tank: 1 },  time: 16, tech: 'tanks' },
    core:         { machine: 'spaceyard',  in: { alloy: 2, processor: 1, battery: 2 }, out: { core: 1 }, time: 16, tech: 'spaceyard' },
    probe:        { machine: 'spaceyard',  in: { thruster: 1, processor: 2, tank: 1 }, out: { probe: 1 }, time: 32, tech: 'probes' },
    rocket_part:  { machine: 'spaceyard',  in: { hull: 2, fuel: 4, processor: 1, plastic: 4 }, out: { rocket_part: 1 }, time: 24, tech: 'rocketry' },
    satellite:    { machine: 'spaceyard',  in: { solar: 4, processor: 4, battery: 4, alloy: 4 }, out: { satellite: 1 }, time: 32, tech: 'rocketry' },
    // `fin`: fluids taken from the pipes touching the machine, per cycle
    plastic:      { machine: 'refinery',   in: { coal: 1 }, fin: { oil: 10 }, out: { plastic: 2 }, time: 4, tech: 'oil' },
    fuel:         { machine: 'refinery',   in: {},          fin: { oil: 20 }, out: { fuel: 1 },    time: 4, tech: 'oil' },

    // ================= Kéora: each machine has its own way of making things (see the machines below and sim.js).
    // Crucible ('kiln'): `time` bakes a whole batch, once the crucible is at `temp` degrees. Crystalliser
    // ('grower'): `time` seconds of darkness per crystal, several growing at once. `cat`: a catalyst the
    // machine wears down (def.catUses crafts each). Plasma oven: slag comes out with every alloy.
    ingot_cobalt:  { machine: 'k_forge',       in: { cobalt_ore: 1 },  out: { ingot_cobalt: 1 },  time: 10, temp: 1100, tech: null },
    lithium:       { machine: 'k_forge',       in: { lithium_ore: 1 }, out: { lithium: 1 },       time: 10, temp: 300,  tech: null },
    quartz_glass:  { machine: 'k_forge',       in: { quartz: 1 },      out: { quartz_glass: 1 },  time: 10, temp: 900,  tech: null },
    ceramic:       { machine: 'k_forge',       in: { lava_rock: 1 },   out: { ceramic: 1 },       time: 10, temp: 700,  tech: null },
    ingot_iridium: { machine: 'k_forge',       in: { iridium_ore: 1 }, out: { ingot_iridium: 1 }, time: 10, temp: 1500, tech: 'k_iridium' },
    resonator:     { machine: 'k_grower',      in: { quartz: 2, lithium: 1 }, out: { resonator: 1 }, time: 24, tech: 'k_growth' },
    cobalt_sheet:  { machine: 'k_workshop',    in: { ingot_cobalt: 1 }, out: { cobalt_sheet: 1 }, time: 4, tech: null },
    rotor:         { machine: 'k_workshop',    in: { ingot_cobalt: 2 }, out: { rotor: 1 },        time: 8, tech: null },
    fiber:         { machine: 'k_workshop',    in: { quartz_glass: 1 }, out: { fiber: 2 },        time: 4, tech: null },
    photonic:      { machine: 'k_workshop',    in: { fiber: 2, cobalt_sheet: 1 }, out: { photonic: 1 }, time: 4, tech: 'k_photonics' },
    cell:          { machine: 'k_workshop',    in: { lithium: 2, cobalt_sheet: 2 }, out: { cell: 1 }, time: 8, tech: 'k_cells' },
    catalyst:      { machine: 'k_workshop',    in: { quartz_glass: 2, photonic: 1 }, out: { catalyst: 1 }, time: 8, tech: 'k_synth' },
    superalloy:    { machine: 'k_plasma_oven', in: { ingot_cobalt: 2, sulfur: 1 }, out: { superalloy: 1, slag: 1 }, time: 8, tech: 'k_plasma' },
    iridium_alloy: { machine: 'k_plasma_oven', in: { ingot_iridium: 2, lithium: 1 }, out: { iridium_alloy: 1, slag: 1 }, time: 8, tech: 'k_iridium_alloy' },
    mineral_wool:  { machine: 'k_crusher',     in: { slag: 2 }, out: { mineral_wool: 1 }, time: 4, tech: 'k_plasma' },
    dome:          { machine: 'k_synth',       in: { superalloy: 2, mineral_wool: 1 }, out: { dome: 1 }, time: 8, cat: 'catalyst', tech: 'k_synth' },
    lens:          { machine: 'k_synth',       in: { resonator: 2, quartz_glass: 1, photonic: 1 }, out: { lens: 1 }, time: 16, cat: 'catalyst', tech: 'k_lens' },
    habitat:       { machine: 'k_synth',       in: { dome: 2, photonic: 1, rotor: 1 }, out: { habitat: 1 }, time: 16, cat: 'catalyst', tech: 'k_habitat' },
    qprocessor:    { machine: 'k_synth',       in: { photonic: 2, resonator: 2 }, out: { qprocessor: 1 }, time: 8, cat: 'catalyst', tech: 'k_quantum' },
    capacitor:     { machine: 'k_synth',       in: { iridium_alloy: 2, polymer: 2 }, out: { capacitor: 1 }, time: 16, cat: 'catalyst', tech: 'k_capacitor' },
    ion_engine:    { machine: 'k_synth',       in: { superalloy: 3, photonic: 2, hydrazine: 2 }, out: { ion_engine: 1 }, time: 16, cat: 'catalyst', tech: 'k_ion' },
    fusion_core:   { machine: 'k_stellar',     in: { iridium_alloy: 2, qprocessor: 1, cell: 2 }, out: { fusion_core: 1 }, time: 16, tech: 'k_stellar' },
    gate_ring:     { machine: 'k_stellar',     in: { ion_engine: 1, qprocessor: 2, capacitor: 1 }, out: { gate_ring: 1 }, time: 32, tech: 'k_gate' },
    polymer:       { machine: 'k_chem',        in: { sulfur: 1, methane_cell: 1 }, out: { polymer: 2 }, time: 4, tech: 'k_methane' },
    hydrazine:     { machine: 'k_chem',        in: { ammonia_cell: 2 },            out: { hydrazine: 1 }, time: 4, tech: 'k_cryo' },
    // ================= Sylve: run by crews (see colony.js); fields and extractors need no input
    planks:       { machine: 's_sawmill',    in: { wood: 1 },                 out: { planks: 2 },      time: 4,  tech: null },
    bricks_s:     { machine: 's_kiln',       in: { clay: 2, wood: 1 },        out: { bricks_s: 2 },    time: 8,  tech: null },
    wheat:        { machine: 's_field',      in: {},                          out: { wheat: 2 },       time: 10, tech: 's_farming' },
    flax:         { machine: 's_field',      in: {},                          out: { flax: 2 },        time: 10, tech: 's_weaving' },
    flour:        { machine: 's_mill',       in: { wheat: 1 },                out: { flour: 1 },       time: 4,  tech: 's_farming' },
    bread:        { machine: 's_bakery',     in: { flour: 1, water_pail: 1 }, out: { bread: 2 },       time: 8,  tech: 's_farming' },
    smoked_fish:  { machine: 's_smokehouse', in: { fish: 2, wood: 1 },        out: { smoked_fish: 2 }, time: 8,  tech: null },
    stew:         { machine: 's_kitchen',    in: { smoked_fish: 1, bread: 1, water_pail: 1 }, out: { stew: 2 }, time: 8, tech: 's_kitchen' },
    provisions:   { machine: 's_kitchen',    in: { stew: 2, bread: 2 },       out: { provisions: 1 },  time: 12, tech: 's_kitchen' },
    cloth:        { machine: 's_weaver',     in: { flax: 2 },                 out: { cloth: 1 },       time: 8,  tech: 's_weaving' },
    ingot_cu:     { machine: 's_forge',      in: { copper_s: 1, wood: 1 },    out: { ingot_cu: 1 },    time: 6,  tech: null },
    ingot_fe:     { machine: 's_forge',      in: { bog_iron: 1, wood: 1 },    out: { ingot_fe: 1 },    time: 6,  tech: null },
    tools:        { machine: 's_forge',      in: { ingot_fe: 1, planks: 1 },  out: { tools: 1 },       time: 8,  tech: null },
    gold_bar:     { machine: 's_goldsmith',  in: { gold: 2, wood: 1 },        out: { gold_bar: 1 },    time: 8,  tech: 's_gold' },
    instruments:  { machine: 's_goldsmith',  in: { gold_bar: 1, ingot_cu: 2 }, out: { instruments: 1 }, time: 16, tech: 's_gold' },
    bordage:      { machine: 's_shipyard',   in: { planks: 4, ingot_fe: 1 },  out: { bordage: 1 },     time: 12, tech: 's_shipyard' },
    mast:         { machine: 's_shipyard',   in: { planks: 6, ingot_fe: 2 },  out: { mast: 1 },        time: 16, tech: 's_shipyard' },
    sail:         { machine: 's_shipyard',   in: { cloth: 4, planks: 1 },     out: { sail: 1 },        time: 12, tech: 's_shipyard' },
    // ================= Borée: `fout` = gases or steam pushed into the pipes touching the machine at the end of
    // each cycle (it waits while they are full). Several outputs: every one of them must be taken away.
    steam:        { machine: 'b_boiler',     in: { ice: 1 }, out: {}, fout: { steam: 20 },                       time: 2,  tech: null },
    salt:         { machine: 'b_evap',       in: {}, fin: { brine: 30 }, out: { salt: 2, mgcl: 1, borax: 1 },     time: 6,  tech: null },
    cryogel:      { machine: 'b_mixer',      in: { ice: 2, salt: 1 }, out: { cryogel: 2 },                       time: 4,  tech: null },
    magnesia:     { machine: 'b_calciner',   in: { magnesite: 1 }, out: { magnesia: 1 },                         time: 4,  tech: null },
    refractory:   { machine: 'b_calciner',   in: { magnesia: 2, borax: 1 }, out: { refractory: 1 },              time: 8,  tech: 'b_refractory' },
    soda:         { machine: 'b_electro',    in: { salt: 2 }, out: { soda: 1 }, fout: { chlorine: 15, hydrogen: 15 }, time: 6, tech: 'b_electro' },
    hydrogen:     { machine: 'b_electro',    in: { ice: 2 }, out: {}, fout: { hydrogen: 30 },                    time: 6,  tech: 'b_electro' },
    chlorine:     { machine: 'b_electro',    in: {}, fin: { brine: 30 }, out: {}, fout: { chlorine: 30 },         time: 6,  tech: 'b_electro' },
    reform:       { machine: 'b_reformer',   in: { clathrate: 2 }, fin: { steam: 20 }, out: {}, fout: { hydrogen: 60 }, time: 6, tech: 'b_reform' },
    magnesium:    { machine: 'b_cell',       in: { mgcl: 2 }, out: { magnesium: 1 }, fout: { chlorine: 10 },     time: 6,  tech: 'b_electro' },
    aluminium:    { machine: 'b_cell',       in: { alumina: 2, graphite_p: 1 }, out: { aluminium: 1 },           time: 8,  tech: 'b_alu' },
    bleach:       { machine: 'b_neutral',    in: { soda: 1 }, fin: { chlorine: 60 }, out: { bleach: 2 },         time: 4,  spare: true,  tech: 'b_neutral' },
    bauxite_c:    { machine: 'b_crusher',    in: { bauxite: 1 }, out: { bauxite_c: 1 },                          time: 3,  tech: 'b_alu' },
    w_conc:       { machine: 'b_crusher',    in: { w_ore: 2 }, out: { w_conc: 1, drill_mud: 1 },                 time: 4,  tech: 'b_tungsten' },
    alumina:      { machine: 'b_digester',   in: { bauxite_c: 2, soda: 1 }, fin: { steam: 20 }, out: { alumina: 2, red_mud: 1 }, time: 6, tech: 'b_alu' },
    al_sheet:     { machine: 'b_rolling',    in: { aluminium: 1 }, out: { al_sheet: 2 },                         time: 4,  tech: 'b_alu' },
    graphite_p:   { machine: 'b_purifier',   in: { graphite: 2 }, fin: { chlorine: 10 }, out: { graphite_p: 1 }, time: 4,  tech: 'b_purify' },
    w_powder:     { machine: 'b_h2oven',     in: { w_conc: 1 }, fin: { hydrogen: 10 }, out: { w_powder: 1 },     time: 6,  tech: 'b_tungsten' },
    pt_sponge:    { machine: 'b_h2oven',     in: { pt_salt: 1 }, fin: { hydrogen: 10 }, out: { pt_sponge: 1 },   time: 6,  tech: 'b_platinum' },
    filament:     { machine: 'b_press',      in: { w_powder: 1 }, out: { filament: 2 },                          time: 6,  tech: 'b_tungsten' },
    carbide:      { machine: 'b_arc',        in: { w_powder: 1, graphite_p: 1 }, out: { carbide: 1 },            time: 8,  tech: 'b_arc' },
    pt_salt:      { machine: 'b_leach',      in: { pt_ore: 1 }, fin: { chlorine: 15 }, out: { pt_salt: 1 },      time: 6,  tech: 'b_platinum' },
    pt_wire:      { machine: 'b_wire',       in: { pt_sponge: 1 }, out: { pt_wire: 2 },                          time: 4,  tech: 'b_platinum' },
    pt_grid:      { machine: 'b_wire',       in: { pt_wire: 4 }, out: { pt_grid: 1 },                            time: 8,  tech: 'b_platinum' },
    supra:        { machine: 'b_wire',       in: { mgb2: 2, al_sheet: 1 }, out: { supra: 1 },                    time: 8,  tech: 'b_supra' },
    he_liquid:    { machine: 'b_liquefier',  in: { cryogel: 1 }, fin: { helium: 20 }, out: { he_liquid: 1 },     time: 6,  tech: 'b_cryo' },
    mgb2:         { machine: 'b_gasmix',     in: { magnesium: 1, boron: 2 }, fin: { helium: 10 }, out: { mgb2: 1 }, time: 6, tech: 'b_supra' },
    boron:        { machine: 'b_reducer',    in: { borax: 2, magnesium: 1 }, out: { boron: 1 },                  time: 6,  tech: 'b_boron' },
    aerogel:      { machine: 'b_autoclave',  in: { alumina: 1, soda: 1 }, fin: { steam: 15 }, out: { aerogel: 1 }, time: 8, tech: 'b_aerogel' },
    deuterium:    { machine: 'b_cascade',    in: { heavy_ice: 4 }, out: { deuterium: 1 },                        time: 20, tech: 'b_isotopes' },
    t_sensor:     { machine: 'b_bench',      in: { pt_wire: 1, al_sheet: 1 }, out: { t_sensor: 1 },              time: 6,  tech: 'b_instruments' },
    sonar_mem:    { machine: 'b_bench',      in: { al_sheet: 2, filament: 1 }, out: { sonar_mem: 1 },            time: 6,  tech: 'b_instruments' },
    drill_bit:    { machine: 'b_hammer',     in: { carbide: 2, al_sheet: 1 }, out: { drill_bit: 1 },             time: 8,  tech: 'b_arc' },
    sc_coil:      { machine: 'b_winder',     in: { supra: 2, he_liquid: 1 }, out: { sc_coil: 1 },                time: 8,  tech: 'b_coils' },
    cryo_cpu:     { machine: 'b_winder',     in: { sc_coil: 1, t_sensor: 1, he_liquid: 1 }, out: { cryo_cpu: 1 }, time: 12, tech: 'b_coils' },
    m_head:       { machine: 'b_assembler',  in: { drill_bit: 2, pt_grid: 2, filament: 4, t_sensor: 2 }, out: { m_head: 1 }, time: 24, tech: 'b_modules' },
    m_hull:       { machine: 'b_assembler',  in: { al_sheet: 8, aerogel: 4, carbide: 2 }, out: { m_hull: 1 },     time: 20, tech: 'b_modules' },
    m_umbilical:  { machine: 'b_assembler',  in: { supra: 6, aerogel: 2, al_sheet: 2 }, out: { m_umbilical: 1 }, time: 20, tech: 'b_modules' },
    m_reactor:    { machine: 'b_assembler',  in: { deuterium: 6, sc_coil: 2, refractory: 6, cryo_cpu: 1 }, out: { m_reactor: 1 }, time: 32, tech: 'b_modules' },
    m_sonar:      { machine: 'b_assembler',  in: { sonar_mem: 4, cryo_cpu: 1, t_sensor: 2 }, out: { m_sonar: 1 }, time: 24, tech: 'b_modules' }
  };
  for (const id in CO.RECIPES) CO.RECIPES[id].id = id;

  // ----------------------------------------------------------- buildings
  // kind: behaviour (see sim.js). cat: palette category. tech: research needed (null = from the start).
  CO.BUILDINGS = {
    belt:            { name: 'Convoyeur',            cat: 'Transport',  kind: 'belt',        w: 1, h: 1, cost: 1,   speed: 1.6, tier: 0, tech: null,
                       desc: 'Transporte les objets dans le sens de la flèche. Glisse pour en poser plusieurs.' },
    belt_fast:       { name: 'Convoyeur rapide',     cat: 'Transport',  kind: 'belt',        w: 1, h: 1, cost: 3,   speed: 3.2, tier: 1, tech: 'fast_belt',
                       desc: 'Deux fois plus rapide qu’un convoyeur de base.' },
    belt_armored:    { name: 'Convoyeur blindé',     cat: 'Transport',  kind: 'belt',        w: 1, h: 1, cost: 4,   speed: 4.8, tier: 2, tech: 'armored_belt',
                       desc: 'Rails en titane : trois fois plus rapide qu’un convoyeur de base.' },
    splitter:        { name: 'Séparateur',           cat: 'Transport',  kind: 'router',      w: 1, h: 1, cost: 12,  tech: 'logistics1',
                       desc: 'Entrée par l’arrière, sortie répartie devant, à gauche et à droite. Peut recevoir un filtre : l’objet filtré sort tout droit.' },
    merger:          { name: 'Fusion',               cat: 'Transport',  kind: 'router',      w: 1, h: 1, cost: 10,  tech: 'logistics1',
                       desc: 'Fusionne jusqu’à trois flux (arrière, gauche, droite) vers une seule sortie devant.' },
    overflow:        { name: 'Porte de débordement', cat: 'Transport',  kind: 'router',      w: 1, h: 1, cost: 14,  tech: 'logistics2',
                       desc: 'Entrée par l’arrière. Tout sort devant ; quand devant est bloqué, le surplus part à gauche et à droite.' },
    underflow:       { name: 'Porte de sous-débit',  cat: 'Transport',  kind: 'router',      w: 1, h: 1, cost: 14,  tech: 'logistics2',
                       desc: 'Entrée par l’arrière. Alimente d’abord la gauche et la droite ; devant seulement quand les deux côtés sont bloqués.' },
    junction:        { name: 'Croisement',           cat: 'Transport',  kind: 'junction',    w: 1, h: 1, cost: 8,   tech: 'logistics2',
                       desc: 'Deux lignes se croisent sans se mélanger : chaque objet ressort en face de son entrée.' },
    sorter_inv:      { name: 'Trieur inversé',       cat: 'Transport',  kind: 'router',      w: 1, h: 1, cost: 16,  tech: 'sorting',
                       desc: 'Entrée par l’arrière. L’objet choisi (Infos → filtre) sort à gauche et à droite, tout le reste continue tout droit.' },
    underground_in:  { name: 'Entrée souterraine',   cat: 'Transport',  kind: 'tunnel_in',   w: 1, h: 1, cost: 15,  tech: 'tunnels',
                       desc: 'Plonge sous les autres lignes. Portée : 4 cases jusqu’à une sortie de même direction.' },
    underground_out: { name: 'Sortie souterraine',   cat: 'Transport',  kind: 'tunnel_out',  w: 1, h: 1, cost: 15,  tech: 'tunnels',
                       desc: 'Fait ressortir les objets d’une entrée souterraine alignée.' },
    chest:           { name: 'Coffre tampon',        cat: 'Transport',  kind: 'chest',       w: 1, h: 1, cost: 30,  tech: 'storage', capacity: 300,
                       desc: 'Stocke jusqu’à 300 objets pour lisser la production. Sort par la flèche.' },
    unloader:        { name: 'Extracteur',           cat: 'Transport',  kind: 'unloader',    w: 1, h: 1, cost: 40,  tech: 'sorting',
                       desc: 'Collé à un coffre, une machine ou une foreuse, il en tire les objets (filtre possible dans Infos) et les sort par sa flèche.' },
    // ---- drones (late game): air delivery between send and request chests within a drone port's range
    drone_hub:       { name: 'Port de drones',       cat: 'Transport',  kind: 'drone_hub',   w: 2, h: 2, cost: 1500, tech: 'drones', drones: 4, range: 24, power: 30,
                       desc: 'Abrite 4 drones qui portent jusqu’à 10 objets des Coffres d’envoi vers les Coffres de demande, à 24 cases de lui au plus (zone carrée). 30 kW quand ils volent.' },
    drone_provider:  { name: 'Coffre d’envoi',       cat: 'Transport',  kind: 'drone_provider', w: 1, h: 1, cost: 60, tech: 'drones', capacity: 100,
                       desc: 'Reçoit les objets des convoyeurs (n’importe quel côté) : les drones viennent les chercher.' },
    drone_requester: { name: 'Coffre de demande',    cat: 'Transport',  kind: 'drone_requester', w: 1, h: 1, cost: 60, tech: 'drones', capacity: 100, want: 40,
                       desc: 'Choisis l’objet voulu dans Infos : les drones en apportent jusqu’à en avoir 40, et le coffre les sort par sa flèche.' },
    // Mass driver: point-to-point long range link. range in tiles (centre to centre), volleys of `volley`
    // items every `reload` s = 4 items/s (= 8 drills = 2 heavy drills), whatever the research.
    driver:          { name: 'Catapulte magnétique', cat: 'Transport',  kind: 'driver',      w: 2, h: 2, cost: 300, tech: 'mass_driver',
                       range: 48, volley: 8, reload: 2, capacity: 32,
                       desc: 'Lance les objets reçus vers une autre catapulte, jusqu’à 48 cases (4 objets/s, en salves de 8). Sans cible, elle reçoit et sort par la flèche. Infos → « Choisir la cible ».' },
    drill:           { name: 'Foreuse',              cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 40,  tech: null, rate: 0.5, power: 10,
                       desc: 'À poser sur un gisement : 0,5 minerai/s à pleine couverture (0,125 par case). Équivaut à 2 fonderies. Sort par la flèche.' },
    drill_heavy:     { name: 'Foreuse lourde',       cat: 'Production', kind: 'drill',       w: 3, h: 3, cost: 180, tech: 'heavy_drill', rate: 2, power: 35,
                       desc: 'Grande foreuse 3×3 : 2 minerais/s à pleine couverture (9 cases). Équivaut à 8 fonderies.' },
    smelter:         { name: 'Fonderie',             cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 60,  tech: null, power: 15,
                       desc: 'Fond minerais, pierre et sable en lingots, briques et verre. La recette se choisit seule.' },
    assembler:       { name: 'Atelier',              cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 90,  tech: null, power: 20,
                       desc: 'Fabrique plaques, engrenages, fils et circuits. Clique dessus pour choisir la recette.' },
    steelmill:       { name: 'Haut-fourneau',        cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 220, tech: 'metallurgy', power: 60,
                       desc: 'Produit acier et silicium.' },
    fabricator:      { name: 'Fabrique orbitale',    cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 380, tech: 'advanced', power: 90,
                       desc: 'Assemble les pièces avancées de la station.' },
    spaceyard:       { name: 'Chantier spatial',     cat: 'Production', kind: 'machine',     w: 4, h: 4, cost: 900, tech: 'spaceyard', power: 250,
                       desc: 'Géant 4×4 : cœurs de réacteur et sondes profondes, les pièces les plus complexes.' },
    launch_pad:      { name: 'Pas de tir',           cat: 'Production', kind: 'launch_pad',  w: 4, h: 4, cost: 5000, tech: 'rocketry', power: 200, parts: 10,
                       desc: 'Reçoit des Modules de fusée et une charge utile (Satellite ou Sonde profonde) par convoyeur, de n’importe quel côté. Avec 10 modules et une charge, il assemble la fusée et la lance : chaque lancement fait avancer le programme orbital (onglet Station).' },
    refinery:        { name: 'Raffinerie',           cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 600, tech: 'oil', power: 80, fluidIO: true,
                       desc: 'Transforme le pétrole amené par tuyau en plastique (avec du charbon) ou en carburant. Mène le bout d’un tuyau de pétrole contre n’importe quel côté.' },
    // ---- energy: machines, drills, labs and launchers only work when a power network reaches them
    pole:            { name: 'Poteau électrique',    cat: 'Énergie',    kind: 'pole',        w: 1, h: 1, cost: 4,   tech: null, cover: 2, reach: 7,
                       desc: 'Alimente tout bâtiment qui touche sa zone (5×5 cases autour de lui) et se relie tout seul aux poteaux et générateurs à 7 cases ou moins.' },
    pylon:           { name: 'Pylône',               cat: 'Énergie',    kind: 'pole',        w: 1, h: 1, cost: 25,  tech: 'power_grid', cover: 1, reach: 18,
                       desc: 'Transporte le courant loin : se relie aux poteaux et pylônes jusqu’à 18 cases. Petite zone (3×3).' },
    generator:       { name: 'Générateur thermique', cat: 'Énergie',    kind: 'generator',   w: 2, h: 2, cost: 60,  tech: null, gen: 120, fuel: 'coal', burn: 6, cover: 1,
                       desc: 'Brûle du charbon amené par convoyeur (n’importe quel côté) : 120 kW. À pleine charge, un charbon dure 6 s ; il brûle moins vite quand le réseau demande moins.' },
    solar_plant:     { name: 'Centrale solaire',     cat: 'Énergie',    kind: 'generator',   w: 2, h: 2, cost: 500, tech: 'photovoltaics', gen: 80, cover: 1,
                       desc: 'Produit 80 kW en continu, sans carburant.' },
    steam_plant:     { name: 'Centrale à vapeur',    cat: 'Énergie',    kind: 'generator',   w: 3, h: 3, cost: 900, tech: 'steam_power', gen: 400, fuel: 'coal', burn: 4, water: 10, cover: 1, fluidIO: true,
                       desc: 'Chaudière et turbine : 400 kW. Brûle du charbon (convoyeur, n’importe quel côté) et consomme 10 eau/s à pleine charge, amenée par un tuyau.' },
    // ---- fluids
    pipe:            { name: 'Tuyau',                cat: 'Fluides',    kind: 'pipe',        w: 1, h: 1, cost: 2,   tech: 'fluids', path: true,
                       desc: 'Glisse pour tracer la ligne, coudes compris : un tuyau ne se branche que par ses bouts, si bien que deux lignes côte à côte restent séparées. Ses bouts se branchent sur une pompe, une cuve, une machine ou le flanc d’un autre tuyau. Un tuyau porte plusieurs fluides à la fois, chacun avec sa place (100 unités par tuyau pour chaque fluide) : aucun ne bloque l’autre.' },
    pipe_under:      { name: 'Tuyau enterré',        cat: 'Fluides',    kind: 'pipe',        w: 1, h: 1, cost: 10,  tech: 'fluids', under: true, insulated: true,
                       desc: 'Passe sous tout ce qui le sépare de l’autre bout : glisse d’un côté à l’autre pour poser les deux bouts d’un coup (jusqu’à 8 cases entre eux). Chaque bout se branche par son dos.' },
    pump:            { name: 'Pompe à eau',          cat: 'Fluides',    kind: 'pump',        w: 2, h: 2, cost: 80,  tech: 'fluids', fluid: 'water', rate: 20, power: 15, fluidIO: true,
                       desc: 'À poser sur un lac : 20 eau/s à pleine couverture, envoyée dans les tuyaux qui partent d’elle.' },
    oil_well:        { name: 'Puits de pétrole',     cat: 'Fluides',    kind: 'pump',        w: 2, h: 2, cost: 400, tech: 'oil', fluid: 'oil', rate: 5, power: 40, fluidIO: true,
                       desc: 'À poser sur une nappe de pétrole (taches sombres, loin du Port) : 5 pétrole/s à pleine couverture.' },
    fluid_tank:      { name: 'Cuve',                 cat: 'Fluides',    kind: 'fluid_tank',  w: 2, h: 2, cost: 120, tech: 'fluids', capacity: 2000, fluidIO: true,
                       desc: 'Réserve de 2 000 unités, reliée comme un tuyau : elle amortit les à-coups entre pompes et machines.' },
    lab:             { name: 'Laboratoire',          cat: 'Autres',     kind: 'lab',         w: 2, h: 2, cost: 80,  tech: null, power: 25,
                       desc: 'Consomme les objets de la recherche en cours (onglet Recherche) et met en réserve ceux qui serviront à une recherche future.' },
    seller:          { name: 'Comptoir de vente',    cat: 'Autres',     kind: 'seller',      w: 2, h: 2, cost: 25,  tech: null,
                       desc: 'Achète tout ce qu’on lui apporte, à prix fixe.' },
    port:            { name: 'Port de la station',   cat: 'Autres',     kind: 'port',        w: 4, h: 4, cost: 0,   tech: null, fixed: true, hidden: true, gen: 150, cover: 6,
                       desc: 'Reçoit les pièces de la station. Le surplus est revendu.' },

    // ================= Kéora (planet 1): nothing of the Terre exists there. No belts: the quantum network
    // (tubes.js) carries the items. No poles: energy travels in beams of light (power.js). No pipes: liquids
    // travel in cartridges.
    k_tube:          { name: 'Tube quantique',       cat: 'Réseau',     kind: 'ktube',       w: 1, h: 1, cost: 3,   tech: null, planet: 1, path: true, nodir: true,
                       desc: 'Les tubes qui se touchent forment un réseau. Tout bâtiment qui touche un tube y est relié : le réseau lui apporte ce dont il a besoin. Pointe la flèche d’une machine sur un tube pour y déposer sa production. Glisse pour en poser plusieurs.' },
    k_silo:          { name: 'Silo à capsules',      cat: 'Réseau',     kind: 'ksilo',       w: 2, h: 2, cost: 150, tech: null, capacity: 400, planet: 1, nodir: true,
                       desc: 'Fait partie du réseau : garde jusqu’à 400 objets dont personne n’a besoin sur le moment, et les rend dès qu’un bâtiment du réseau les demande.' },
    k_booster:       { name: 'Accélérateur de flux', cat: 'Réseau',     kind: 'kbooster',    w: 2, h: 2, cost: 300, tech: 'k_flux', rate: 10, power: 40, planet: 1, nodir: true,
                       desc: 'Fait partie du réseau et lui ajoute 10 transferts/s (un réseau seul en fait 6). Consomme 40 kW.' },
    k_relay:         { name: 'Relais quantique',     cat: 'Réseau',     kind: 'krelay',      w: 2, h: 2, cost: 800, tech: 'k_relay', range: 64, planet: 1, nodir: true,
                       desc: 'Relie son réseau de tubes à celui d’un autre relais, jusqu’à 64 cases, par-dessus tout le reste. Infos → « Choisir la cible ».' },
    k_prism:         { name: 'Prisme',               cat: 'Énergie',    kind: 'kprism',      w: 1, h: 1, cost: 20,  tech: null, planet: 1,
                       desc: 'Un faisceau d’énergie qui l’atteint repart dans le sens de sa flèche, avec une portée neuve de 24 cases. Sert à contourner, à tourner au coin d’une rangée de machines.' },
    k_split:         { name: 'Diffracteur',          cat: 'Énergie',    kind: 'ksplit',      w: 1, h: 1, cost: 60,  tech: 'k_photonics', planet: 1,
                       desc: 'Divise le faisceau qui l’atteint en trois : devant (sa flèche), à gauche et à droite, chacun avec une portée de 24 cases.' },
    k_drill:         { name: 'Foreuse à plasma',     cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 120, tech: null, rate: 0.5, power: 15, planet: 1,
                       desc: 'À poser sur un gisement : 0,5 minerai/s à pleine couverture (0,125 par case). Équivaut à 2 forges. Sort par la flèche (sur un tube : dans le réseau).' },
    k_drill_heavy:   { name: 'Foreuse sismique',     cat: 'Production', kind: 'drill',       w: 3, h: 3, cost: 500, tech: 'k_seismic', rate: 2, power: 45, planet: 1,
                       desc: 'Grande foreuse 3×3 : 2 minerais/s à pleine couverture (9 cases). Équivaut à 8 forges.' },
    k_extractor:     { name: 'Extracteur d’ammoniac', cat: 'Production', kind: 'drill',      w: 2, h: 2, cost: 200, tech: 'k_cryo', rate: 0.5, power: 20, fluidOre: 'ammonia', yields: 'ammonia_cell', planet: 1,
                       desc: 'À poser sur un lac d’ammoniac : remplit 0,5 cartouche/s à pleine couverture. Pas de tuyaux sur Kéora : les liquides voyagent en cartouches, comme les autres objets.' },
    k_well:          { name: 'Puits de méthane',     cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 1000, tech: 'k_methane', rate: 0.25, power: 50, fluidOre: 'methane', yields: 'methane_cell', planet: 1,
                       desc: 'À poser sur une poche de méthane (taches brunes, loin du Port) : 0,25 cartouche/s à pleine couverture.' },
    k_forge:         { name: 'Creuset à fournée',    cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 150, tech: null, power: 30, planet: 1,
                       mode: 'kiln', batch: 8, wait: 6, heatRate: 150, cool: 60, maxHeat: 1600,
                       desc: 'Cuit par fournées : il charge jusqu’à 8 minerais identiques, puis les cuit tous ensemble (10 s), quand il est plein ou 6 s après le premier. Il doit d’abord chauffer jusqu’à la température du minerai (lithium 300°, roche 700°, quartz 900°, cobalt 1 100°, iridium 1 500°) et refroidit s’il reste vide : nourris-le sans arrêt.' },
    k_grower:        { name: 'Cristallisoir',        cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 400, tech: 'k_growth', power: 25, planet: 1,
                       mode: 'grower', slots: 6,
                       desc: 'Fait pousser jusqu’à 6 cristaux résonants à la fois (quartz + lithium). Les cristaux ne poussent que dans le noir : la nuit à plein régime, presque pas en plein jour. Stocke-les dans un silo pour les journées.' },
    k_crusher:       { name: 'Broyeur à scories',    cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 250, tech: 'k_plasma', power: 25, planet: 1,
                       desc: 'Broie les scories du four à plasma en laine minérale, l’isolant des panneaux de dôme.' },
    k_workshop:      { name: 'Atelier de précision', cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 220, tech: null, power: 30, planet: 1,
                       desc: 'Tôles, rotors, fibre optique, puces photoniques et cellules. Clique dessus pour choisir la recette.' },
    k_plasma_oven:   { name: 'Four à plasma',        cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 600, tech: 'k_plasma', power: 80, planet: 1,
                       desc: 'Allie les métaux dans le plasma : superalliage (au soufre), iridium trempé (au lithium). Chaque fournée rejette des scories, qui sortent avec l’alliage : envoie-les au broyeur.' },
    k_synth:         { name: 'Synthétiseur',         cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 1000, tech: 'k_synth', power: 120, planet: 1, catUses: 15,
                       desc: 'Assemble les pièces avancées du portail. Chaque assemblage use son catalyseur : un catalyseur fait 15 pièces, puis il en faut un neuf (le réseau l’apporte).' },
    k_stellar:       { name: 'Forge stellaire',      cat: 'Production', kind: 'machine',     w: 4, h: 4, cost: 2500, tech: 'k_stellar', power: 300, planet: 1,
                       desc: 'Géant 4×4 : noyaux de fusion et segments de portail, les pièces les plus complexes.' },
    k_chem:          { name: 'Réacteur chimique',    cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 1500, tech: 'k_cryo', power: 100, planet: 1,
                       desc: 'Hydrazine (cartouches d’ammoniac) et polymère (cartouches de méthane + soufre).' },
    k_gen:           { name: 'Générateur au soufre', cat: 'Énergie',    kind: 'generator',   w: 2, h: 2, cost: 150, tech: null, gen: 150, fuel: 'sulfur', burn: 6, planet: 1,
                       desc: 'Brûle du soufre (apporté par les tubes) et envoie 150 kW dans un faisceau d’énergie, dans le sens de sa flèche : tout ce que le faisceau traverse sur 24 cases est alimenté. À pleine charge, un soufre dure 6 s.' },
    k_turbine:       { name: 'Turbine au méthane',   cat: 'Énergie',    kind: 'generator',   w: 3, h: 3, cost: 2000, tech: 'k_methane', gen: 500, fuel: 'methane_cell', burn: 4, planet: 1,
                       desc: 'Brûle des cartouches de méthane : 500 kW, envoyés dans un faisceau dans le sens de sa flèche. À pleine charge, une cartouche dure 4 s.' },
    k_collector:     { name: 'Collecteur photonique', cat: 'Énergie',   kind: 'generator',   w: 2, h: 2, cost: 1200, tech: 'k_lens', gen: 120, light: true, planet: 1,
                       desc: 'Jusqu’à 120 kW sans carburant, en plein jour, dans un faisceau dans le sens de sa flèche. Kéora tourne vite : la nuit tombe toutes les 5 minutes et le collecteur s’éteint. Garde des accumulateurs pour la nuit.' },
    k_accu:          { name: 'Accumulateur',         cat: 'Énergie',    kind: 'kaccu',       w: 2, h: 2, cost: 600, tech: 'k_cells', capacity: 30000, rate: 200, planet: 1, nodir: true,
                       desc: 'Placé sur un faisceau, il se charge du surplus de son réseau (200 kW au plus) et le rend quand les générateurs ne suffisent plus, la nuit par exemple. Il émet aussi un faisceau dans le sens de sa flèche. Réserve : 30 000 kJ.' },
    k_lab:           { name: 'Laboratoire cristallin', cat: 'Autres',   kind: 'lab',         w: 2, h: 2, cost: 200, tech: null, power: 30, planet: 1,
                       desc: 'Relié au réseau, il reçoit les objets de la recherche en cours (onglet Recherche) et met en réserve ceux qui serviront plus tard.' },
    k_seller:        { name: 'Comptoir d’échange',   cat: 'Autres',     kind: 'seller',      w: 2, h: 2, cost: 100, tech: null, planet: 1,
                       desc: 'Relié au réseau, il achète au prix fixe tout ce qui y traîne sans preneur depuis quelques secondes.' },
    // ================= Sylve (planet 2): no belts, no power. Colonists carry everything (porters.js) and
    // crews run the buildings (colony.js): `crew` = workers needed, `build` = materials brought to the site.
    s_road:          { name: 'Chemin',               cat: 'Transport',  kind: 's_road',      w: 1, h: 1, cost: 1,   tech: null, planet: 2, path: true, nodir: true, walk: 2, build: {},
                       desc: 'Les habitants y marchent deux fois plus vite. Glisse pour en tracer plusieurs.' },
    s_paved:         { name: 'Route pavée',          cat: 'Transport',  kind: 's_road',      w: 1, h: 1, cost: 3,   tech: 's_paving', planet: 2, path: true, nodir: true, walk: 3, build: { stone_s: 1 },
                       desc: 'Les habitants y marchent trois fois plus vite.' },
    s_store:         { name: 'Entrepôt',             cat: 'Transport',  kind: 's_store',     w: 2, h: 2, cost: 60,  tech: null, planet: 2, nodir: true, capacity: 200, build: { planks: 10 },
                       desc: 'Garde jusqu’à 200 objets de toutes sortes. Les transporteurs y rangent les surplus et viennent s’y servir : place-le entre tes producteurs et tes clients.' },
    s_hut:           { name: 'Hutte',                cat: 'Colonie',    kind: 's_house',     w: 2, h: 2, cost: 30,  tech: null, planet: 2, nodir: true, beds: 4, build: { planks: 6 },
                       desc: 'Loge 4 habitants. Les transporteurs y apportent eau et nourriture : chaque habitant boit et mange une fois par minute.' },
    s_house:         { name: 'Maison',               cat: 'Colonie',    kind: 's_house',     w: 2, h: 2, cost: 120, tech: 's_houses', planet: 2, nodir: true, beds: 8, build: { planks: 6, bricks_s: 6 },
                       desc: 'Loge 8 habitants.' },
    s_longhouse:     { name: 'Longère',              cat: 'Colonie',    kind: 's_house',     w: 3, h: 3, cost: 400, tech: 's_longhouse', planet: 2, nodir: true, beds: 16, build: { planks: 12, bricks_s: 12, tools: 2 },
                       desc: 'Loge 16 habitants.' },
    s_lumber:        { name: 'Cabane de bûcheron',   cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 30,  tech: null, planet: 2, rate: 0.5, crew: 2, build: { planks: 4 }, nodir: true, ores: ['wood'],
                       desc: 'À poser sur une forêt : 0,5 bois/s à pleine couverture, avec ses 2 bûcherons.' },
    s_quarry:        { name: 'Carrière',             cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 40,  tech: null, planet: 2, rate: 0.5, crew: 2, build: { planks: 4 }, nodir: true, ores: ['stone_s'],
                       desc: 'À poser sur de la pierre : 0,5 pierre/s à pleine couverture, avec 2 carriers.' },
    s_claypit:       { name: 'Argilière',            cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 40,  tech: null, planet: 2, rate: 0.5, crew: 2, build: { planks: 4 }, nodir: true, ores: ['clay'],
                       desc: 'À poser sur de l’argile : 0,5 argile/s à pleine couverture.' },
    s_mine:          { name: 'Mine',                 cat: 'Production', kind: 'drill',       w: 3, h: 3, cost: 200, tech: 's_mining', planet: 2, rate: 1, crew: 3, build: { planks: 10, stone_s: 10 }, nodir: true, ores: ['copper_s', 'bog_iron', 'gold'],
                       desc: 'À poser sur du cuivre, du fer des marais ou de l’or : 1 minerai/s à pleine couverture, avec 3 mineurs.' },
    s_gatherer:      { name: 'Cueilleur',            cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 20,  tech: null, planet: 2, rate: 0.25, crew: 1, anywhere: true, yields: 'berries', build: { planks: 2 }, nodir: true,
                       desc: 'Cueille des baies n’importe où : 0,25/s. La première nourriture de la colonie.' },
    s_well:          { name: 'Puits',                cat: 'Production', kind: 'drill',       w: 1, h: 1, cost: 20,  tech: null, planet: 2, rate: 0.2, crew: 1, anywhere: true, yields: 'water_pail', build: { planks: 3 }, nodir: true,
                       desc: 'Remplit 0,2 seau d’eau/s n’importe où. Lent : la Pompe à bras, au bord d’un lac, fait bien mieux.' },
    s_pump:          { name: 'Pompe à bras',         cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 80,  tech: 's_pump', planet: 2, rate: 1, crew: 2, fluidOre: 'fresh_water', yields: 'water_pail', build: { planks: 6, ingot_cu: 2 }, nodir: true,
                       desc: 'À poser sur un lac : jusqu’à 1 seau d’eau/s à pleine couverture.' },
    s_fisher:        { name: 'Cabane de pêcheur',    cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 40,  tech: null, planet: 2, rate: 0.4, crew: 1, fluidOre: 'fresh_water', yields: 'fish', build: { planks: 4 }, nodir: true,
                       desc: 'À poser sur un lac : jusqu’à 0,4 poisson/s à pleine couverture.' },
    s_field:         { name: 'Champ',                cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 40,  tech: 's_farming', planet: 2, crew: 2, grass: true, build: { planks: 2 }, nodir: true,
                       desc: 'Sur de l’herbe (pas de gisement) : blé ou lin, sans rien apporter. Clique dessus pour choisir.' },
    s_sawmill:       { name: 'Scierie',              cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 60,  tech: null, planet: 2, crew: 2, build: { wood: 6 }, nodir: true,
                       desc: 'Scie le bois en planches (1 bois → 2 planches).' },
    s_kiln:          { name: 'Four à briques',       cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 80,  tech: null, planet: 2, crew: 2, build: { stone_s: 10, planks: 6 }, nodir: true,
                       desc: 'Cuit l’argile au bois : des briques pour les maisons.' },
    s_smokehouse:    { name: 'Fumoir',               cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 60,  tech: null, planet: 2, crew: 1, build: { planks: 6, stone_s: 4 }, nodir: true,
                       desc: 'Fume le poisson au bois : une nourriture qui nourrit bien plus que les baies.' },
    s_mill:          { name: 'Moulin',               cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 100, tech: 's_farming', planet: 2, crew: 1, build: { planks: 10, stone_s: 6 }, nodir: true,
                       desc: 'Moud le blé en farine.' },
    s_bakery:        { name: 'Boulangerie',          cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 120, tech: 's_farming', planet: 2, crew: 2, build: { bricks_s: 8, planks: 4 }, nodir: true,
                       desc: 'Farine + eau → pain.' },
    s_kitchen:       { name: 'Cuisine',              cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 200, tech: 's_kitchen', planet: 2, crew: 2, build: { bricks_s: 10, planks: 6, tools: 1 }, nodir: true,
                       desc: 'Ragoût (le meilleur repas) et vivres pour le voyage de l’arche.' },
    s_weaver:        { name: 'Tisserand',            cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 120, tech: 's_weaving', planet: 2, crew: 2, build: { planks: 10 }, nodir: true,
                       desc: 'Tisse le lin en toile, pour les voiles.' },
    s_forge:         { name: 'Forge',                cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 150, tech: 's_mining', planet: 2, crew: 2, build: { stone_s: 12, planks: 6 }, nodir: true,
                       desc: 'Fond le cuivre et le fer des marais au bois, et fabrique les outils (fer + planche).' },
    s_goldsmith:     { name: 'Orfèvre',              cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 400, tech: 's_gold', planet: 2, crew: 2, build: { bricks_s: 10, tools: 2 }, nodir: true,
                       desc: 'Lingots d’or et instruments de navigation.' },
    s_shipyard:      { name: 'Chantier naval',       cat: 'Production', kind: 'machine',     w: 4, h: 4, cost: 1500, tech: 's_shipyard', planet: 2, crew: 4, build: { planks: 40, bricks_s: 20, tools: 4 }, nodir: true,
                       desc: 'Géant 4×4 : bordages, mâts et voiles de l’arche.' },
    s_lab:           { name: 'Bibliothèque',         cat: 'Autres',     kind: 'lab',         w: 2, h: 2, cost: 100, tech: null, planet: 2, crew: 2, build: { planks: 10 }, nodir: true,
                       desc: 'Les transporteurs y apportent les objets de la recherche en cours ; ses 2 savants les étudient.' },
    s_market:        { name: 'Marché',               cat: 'Autres',     kind: 'seller',      w: 2, h: 2, cost: 40,  tech: null, planet: 2, build: { planks: 6 }, nodir: true,
                       desc: 'Achète au prix fixe ce que les transporteurs lui apportent : ils y vident les surplus quand aucun entrepôt n’a de place.' },
    s_port:          { name: 'Port de Sylve',        cat: 'Autres',     kind: 'port',        w: 4, h: 4, cost: 0,   tech: null, fixed: true, hidden: true, planet: 2, capacity: 300,
                       desc: 'Reçoit les pièces de l’arche (et les contrats). Garde le reste comme un entrepôt (300 objets) et vend ce qui dépasse.' },
    k_port:          { name: 'Spatioport de Kéora',  cat: 'Autres',     kind: 'port',        w: 4, h: 4, cost: 0,   tech: null, fixed: true, hidden: true, gen: 150, planet: 1,
                       desc: 'Reçoit les pièces du portail. Relié aux tubes, il prend ce que l’étape demande (et les contrats) et revend le surplus. Il envoie 150 kW dans quatre faisceaux d’énergie, un par côté.' },
    // ================= Borée (planet 3): terraces of ice (boree.js). Items slide down for free and must be lifted
    // up; heat (vents, burners, heat pipes) runs the furnaces but melts the slides; storms stop what is outside.
    // slide: an ice slide (fast downhill, never uphill, melts near heat); lift: may climb one level, burns steam;
    // heat: heat units a machine needs; hot: radius it melts around itself; cold: needs no heat within hot + 1.
    b_slide:         { name: 'Glissière de glace',   cat: 'Glisse',     kind: 'belt',        w: 1, h: 1, cost: 1,   speed: 1.2, tier: 3, tech: null, planet: 3, slide: true,
                       desc: 'Les objets y glissent sans énergie : lentement à plat, 2,5 fois plus vite en descente. Ne monte jamais. Fond si elle longe une machine chaude (collée à elle) ; celles qui y entrent ou partent de sa sortie ne fondent pas. Glisse pour en poser plusieurs.' },
    b_slide_fast:    { name: 'Glissière polie',      cat: 'Glisse',     kind: 'belt',        w: 1, h: 1, cost: 3,   speed: 2.4, tier: 4, tech: 'b_polish', planet: 3, slide: true,
                       desc: 'Deux fois plus rapide qu’une glissière de glace.' },
    b_slide_cov:     { name: 'Glissière couverte',   cat: 'Glisse',     kind: 'belt',        w: 1, h: 1, cost: 4,   speed: 2.4, tier: 5, tech: 'b_cover', planet: 3, slide: true, covered: true,
                       desc: 'Comme une glissière polie, sous un toit : les tempêtes ne la ralentissent pas.' },
    b_slide_ins:     { name: 'Glissière isolée',     cat: 'Glisse',     kind: 'belt',        w: 1, h: 1, cost: 8,   speed: 2.4, tier: 6, tech: 'b_insul', planet: 3, slide: true, covered: true, insulated: true,
                       desc: 'Gainée d’aérogel : elle ne fond pas près des machines chaudes, et le cryogel ou l’hélium liquide n’y fondent pas.' },
    b_slide_rf:      { name: 'Glissière renforcée',  cat: 'Glisse',     kind: 'belt',        w: 1, h: 1, cost: 6,   speed: 2.4, tier: 7, tech: 'b_reinf', planet: 3, slide: true, reinforced: true,
                       desc: 'La seule qui porte les objets lourds sur un lac gelé (les autres cassent la glace).' },
    b_lift:          { name: 'Monte-charge',         cat: 'Glisse',     kind: 'belt',        w: 1, h: 1, cost: 20,  speed: 0.9, tier: 8, tech: null, planet: 3, lift: true, steam: 1.5, fluidIO: true,
                       desc: 'Monte les objets d’un niveau, lourds compris, ou les porte à plat (sans rien consommer). Pour monter il brûle 1,5 vapeur/s : un seul tuyau de vapeur suffit pour tous les monte-charges et norias collés les uns aux autres, la vapeur passe de l’un à l’autre.' },
    b_noria:         { name: 'Noria',                cat: 'Glisse',     kind: 'belt',        w: 1, h: 1, cost: 40,  speed: 2.2, tier: 9, tech: 'b_noria', planet: 3, lift: true, lightOnly: true, steam: 2.5, fluidIO: true,
                       desc: 'Chaîne à godets : monte d’un niveau, vite et sans arrêt, mais seulement les objets légers. Pour monter : 2,5 vapeur/s, partagée comme pour les monte-charges collés.' },
    b_split:         { name: 'Répartiteur',          cat: 'Glisse',     kind: 'router', art: 'splitter',      w: 1, h: 1, cost: 12,  tech: null, planet: 3,
                       desc: 'Entrée par l’arrière, sortie répartie devant, à gauche et à droite. Avec un filtre, l’objet filtré sort tout droit.' },
    b_sort:          { name: 'Trieur',               cat: 'Glisse',     kind: 'router', art: 'sorter_inv',      w: 1, h: 1, cost: 16,  tech: null, planet: 3, route: 'sorter_inv',
                       desc: 'L’objet choisi (Infos → filtre) sort à gauche ou à droite, et nulle part ailleurs ; tout le reste continue tout droit. Si ses deux côtés sont pleins, il attend et la ligne s’arrête : mène un côté à la machine et l’autre au Port (ou mets un Débordement) pour évacuer le surplus.' },
    b_over:          { name: 'Débordement',          cat: 'Glisse',     kind: 'router', art: 'overflow',      w: 1, h: 1, cost: 14,  tech: null, planet: 3, route: 'overflow',
                       desc: 'Tout sort devant ; quand devant est plein, le surplus part à gauche et à droite.' },
    b_wsort:         { name: 'Trieur par poids',     cat: 'Glisse',     kind: 'router', art: 'underflow',      w: 1, h: 1, cost: 20,  tech: 'b_wsort', planet: 3, route: 'weight',
                       desc: 'Les objets lourds sortent tout droit, les légers à gauche et à droite.' },
    b_cross:         { name: 'Croisement de glace',  cat: 'Glisse',     kind: 'junction', art: 'junction',    w: 1, h: 1, cost: 8,   tech: 'b_switches', planet: 3,
                       desc: 'Deux glissières se croisent sans se mélanger.' },
    b_ramp_in:       { name: 'Tremplin',             cat: 'Glisse',     kind: 'tunnel_in', art: 'underground_in',   w: 1, h: 1, cost: 15,  tech: 'b_ramps', planet: 3, jump: true,
                       desc: 'Prend les objets par l’arrière et par ses deux côtés (glissière, machine collée, répartiteur…). Lance les objets par-dessus tout (4 cases au plus) jusqu’à une Réception de tremplin alignée, tournée dans le même sens, au même niveau ou plus bas.' },
    b_ramp_out:      { name: 'Réception de tremplin', cat: 'Glisse',    kind: 'tunnel_out', art: 'underground_out',  w: 1, h: 1, cost: 15,  tech: 'b_ramps', planet: 3, jump: true,
                       desc: 'Reçoit les objets lancés par un tremplin aligné, tourné dans le même sens, au même niveau ou plus haut. Prend aussi ceux d’une glissière, d’une machine collée ou d’une autre ligne, par l’arrière ou par ses côtés, chacun son tour avec le tremplin.' },
    b_batch:         { name: 'Clapet à lots',        cat: 'Glisse',     kind: 'chest', art: 'chest',       w: 1, h: 1, cost: 30,  tech: 'b_batch', planet: 3, capacity: 32, batch: 16,
                       desc: 'Retient les objets et les lâche par paquets de 16 : parfait pour remplir d’un coup un wagon ou une cabine.' },
    b_vault:         { name: 'Caveau de glace',      cat: 'Glisse',     kind: 'chest', art: 'chest',       w: 1, h: 1, cost: 30,  tech: 'b_storage', planet: 3, capacity: 300,
                       desc: 'Stocke jusqu’à 300 objets, au froid (le cryogel et l’hélium liquide s’y gardent). Sort par la flèche.' },
    b_grab:          { name: 'Grappin',              cat: 'Glisse',     kind: 'unloader', art: 'unloader',    w: 1, h: 1, cost: 40,  tech: 'b_storage', planet: 3,
                       desc: 'Collé à un caveau, une machine ou une foreuse, il en tire les objets (filtre possible dans Infos) et les sort par sa flèche.' },
    b_rail:          { name: 'Rail',                 cat: 'Lignes',     kind: 'rail',        w: 1, h: 1, cost: 2,   tech: 'b_rails', planet: 3, path: true, nodir: true,
                       desc: 'Les rails qui se touchent forment une voie, qui peut monter et descendre les niveaux. Glisse pour en poser plusieurs.' },
    b_rail_st:       { name: 'Gare de wagonnets',    cat: 'Lignes',     kind: 'driver',      w: 2, h: 2, cost: 250, tech: 'b_rails', planet: 3, rail: true, range: 400, volley: 24, reload: 1, speed: 6, capacity: 48,
                       desc: 'Envoie un wagonnet de 24 objets par la voie jusqu’à la gare choisie (Infos → « Choisir la cible »). Il faut une voie de rails continue entre les deux gares. Chaque montée de niveau ralentit le trajet.' },
    b_cable:         { name: 'Gare de téléphérique', cat: 'Lignes',     kind: 'driver',      w: 2, h: 2, cost: 400, tech: 'b_cable', planet: 3, cable: true, range: 64, volley: 8, reload: 3, speed: 5, capacity: 32, storm: true,
                       desc: 'Une cabine toutes les 3 s vers une autre gare, jusqu’à 64 cases, par-dessus tout, même les crevasses. 8 objets légers par cabine (un objet lourd compte pour 4). S’arrête pendant les tempêtes.' },
    b_airship:       { name: 'Mât à dirigeable',     cat: 'Lignes',     kind: 'driver',      w: 3, h: 3, cost: 1500, tech: 'b_air', planet: 3, air: true, range: 160, volley: 40, reload: 8, speed: 3, capacity: 80, storm: true, gas: { hydrogen: 30 }, hotBan: true, fluidIO: true,
                       desc: 'Un dirigeable de 40 objets vers un autre mât, jusqu’à 160 cases. Gonflé à l’hydrogène (30 par vol, par tuyau), il ne survole aucune zone chaude. Cloué au sol par les tempêtes.' },
    b_airship2:      { name: 'Mât à hélium',         cat: 'Lignes',     kind: 'driver',      w: 3, h: 3, cost: 2500, tech: 'b_air2', planet: 3, air: true, range: 160, volley: 40, reload: 8, speed: 3, capacity: 80, storm: true, gas: { helium: 20 }, fluidIO: true,
                       desc: 'Comme le mât à dirigeable, mais à l’hélium (20 par vol) : il survole les zones chaudes sans danger.' },
    b_pneu:          { name: 'Pneumatique',          cat: 'Lignes',     kind: 'driver',      w: 2, h: 2, cost: 2000, tech: 'b_pneu', planet: 3, pneu: true, range: 120, volley: 4, reload: 0.5, speed: 30, capacity: 24, lightOnly: true, gas: { steam: 6 }, fluidIO: true,
                       desc: 'Un tube sous la glace : 4 objets légers toutes les demi-secondes, jusqu’à 120 cases, sans craindre ni crevasses ni tempêtes. Chaque envoi brûle 6 vapeur.' },
    b_crawler_hub:   { name: 'Dépôt de chenillettes', cat: 'Lignes',    kind: 'drone_hub', art: 'drone_hub',   w: 2, h: 2, cost: 1200, tech: 'b_crawlers', planet: 3, ground: true, drones: 4, range: 20, power: 30,
                       desc: '4 chenillettes portent jusqu’à 10 objets des Bornes d’envoi aux Bornes de demande, à 20 cases au plus. Elles roulent au sol : pas de crevasse sur le chemin, et rien ne bouge pendant les tempêtes.' },
    b_crawler_send:  { name: 'Borne d’envoi',        cat: 'Lignes',     kind: 'drone_provider', art: 'drone_provider', w: 1, h: 1, cost: 60, tech: 'b_crawlers', planet: 3, capacity: 100,
                       desc: 'Reçoit les objets des glissières (n’importe quel côté) : les chenillettes viennent les chercher.' },
    b_crawler_req:   { name: 'Borne de demande',     cat: 'Lignes',     kind: 'drone_requester', art: 'drone_requester', w: 1, h: 1, cost: 60, tech: 'b_crawlers', planet: 3, capacity: 100, want: 40,
                       desc: 'Choisis l’objet voulu dans Infos : les chenillettes en apportent jusqu’à 40, la borne les sort par sa flèche.' },
    b_vent:          { name: 'Captage de fumerolle', cat: 'Chaleur',    kind: 'heat_src',    w: 2, h: 2, cost: 80,  tech: null, planet: 3, heatGen: 150, hot: 1, vent: true, nodir: true,
                       desc: 'À poser sur une fumerolle : 150 unités de chaleur sans combustible, transmises par les caloducs et les machines qui le touchent. Fait fondre les glissières qui le longent (collées à lui).' },
    b_burner:        { name: 'Brûleur à clathrate',  cat: 'Chaleur',    kind: 'heat_src',    w: 2, h: 2, cost: 60,  tech: null, planet: 3, heatGen: 80, fuel: 'clathrate', burn: 8, hot: 1, nodir: true,
                       desc: 'Brûle du clathrate (par glissière, n’importe quel côté) : 80 unités de chaleur, où tu veux. Un clathrate dure 8 s à pleine charge.' },
    b_flare:         { name: 'Torchère à hydrogène', cat: 'Chaleur',    kind: 'heat_src',    w: 2, h: 2, cost: 120, tech: 'b_electro', planet: 3, heatGen: 60, gas: 'hydrogen', gasUse: 6, hot: 1, nodir: true, fluidIO: true,
                       desc: 'Brûle l’hydrogène en trop de l’électrolyseur : colle-la contre lui (sans tuyau), ou relie-la par un tuyau (6/s tant qu’il y en a). Si d’autres machines du tuyau se servent d’hydrogène, elle leur en laisse toujours 300 (ou la moitié du tuyau s’il est court). L’hydrogène ne s’accumule plus et ne bloque plus rien. En prime, 60 unités de chaleur pour les machines qui la touchent ou ses caloducs.' },
    b_heatpipe:      { name: 'Caloduc',              cat: 'Chaleur',    kind: 'heatpipe',    w: 1, h: 1, cost: 3,   tech: null, planet: 3, path: true, nodir: true,
                       desc: 'Les caloducs qui se touchent portent la chaleur d’un captage ou d’un brûleur jusqu’aux machines qui les touchent. Ils sont isolés : ils ne font rien fondre. Pour passer sous une glissière ou une machine, prends le Caloduc enterré.' },
    b_heatpipe_under: { name: 'Caloduc enterré',     cat: 'Chaleur',    kind: 'heatpipe',    w: 1, h: 1, cost: 12,  tech: null, planet: 3, under: true,
                       desc: 'Porte la chaleur sous les glissières, les tuyaux et les machines : glisse d’un côté à l’autre pour poser les deux bouts d’un coup (jusqu’à 8 cases entre eux, jamais sous une crevasse). Chaque bout se branche par son dos.' },
    b_boiler:        { name: 'Chaudière',            cat: 'Chaleur',    kind: 'machine',     w: 2, h: 2, cost: 80,  tech: null, planet: 3, heat: 20, hot: 1, fluidIO: true,
                       desc: 'Fond la glace en vapeur (1 glace → 20 vapeur, 10/s), poussée dans les tuyaux qui partent d’elle. Une chaudière tient une turbine à pleine charge, ou 6 monte-charges qui montent. Chauffée par un caloduc ou un captage.' },
    b_turbine:       { name: 'Turbine à vapeur',     cat: 'Énergie',    kind: 'generator', art: 'steam_plant',   w: 3, h: 3, cost: 400, tech: 'b_turbines', planet: 3, gen: 300, steam: 10, cover: 1, fluidIO: true,
                       desc: '300 kW à pleine charge, pour 10 vapeur/s amenée par tuyau.' },
    b_pole:          { name: 'Relais de ligne',      cat: 'Énergie',    kind: 'pole', art: 'pole',        w: 1, h: 1, cost: 4,   tech: null, planet: 3, cover: 2, reach: 7,
                       desc: 'Alimente ce qui touche sa zone (5×5) et se relie aux relais à 7 cases ou moins.' },
    b_supra_line:    { name: 'Ligne supraconductrice', cat: 'Énergie',  kind: 'pole', art: 'pylon',        w: 1, h: 1, cost: 60,  tech: 'b_supra_line', planet: 3, cover: 1, reach: 32, coldOnly: true,
                       desc: 'Porte le courant jusqu’à 32 cases, mais seulement au froid : près d’une machine chaude, elle ne conduit plus.' },
    b_pipe:          { name: 'Tuyau',                cat: 'Fluides',    kind: 'pipe',        w: 1, h: 1, cost: 2,   tech: null, planet: 3, path: true,
                       desc: 'Saumure, vapeur, hydrogène, chlore ou hélium : un tuyau porte plusieurs fluides à la fois, chacun avec sa place (100 par tuyau pour chaque fluide), et chaque machine prend ce dont elle a besoin. Glisse pour tracer la ligne, coudes compris : un tuyau ne se branche que par ses bouts, si bien que deux lignes côte à côte restent séparées. Ses bouts se branchent sur une machine, une citerne ou le flanc d’un autre tuyau. La vapeur s’y refroidit et se perd un peu à chaque tuyau ; la saumure ne monte pas sans vis d’Archimède.' },
    b_pipe_ins:      { name: 'Tuyau isolé',          cat: 'Fluides',    kind: 'pipe',        w: 1, h: 1, cost: 6,   tech: 'b_pipe_ins', planet: 3, insulated: true, path: true,
                       desc: 'La vapeur n’y perd rien : pour la porter loin. Se trace et se branche comme un tuyau.' },
    b_pipe_under:    { name: 'Tuyau enterré',        cat: 'Fluides',    kind: 'pipe',        w: 1, h: 1, cost: 10,  tech: null, planet: 3, under: true, insulated: true,
                       desc: 'Passe sous les glissières, les autres tuyaux, les caloducs et les machines : glisse d’un côté à l’autre pour poser les deux bouts d’un coup (jusqu’à 8 cases entre eux, jamais sous une crevasse). Chaque bout se branche par son dos ; la vapeur n’y perd rien.' },
    b_screw:         { name: 'Vis d’Archimède',      cat: 'Fluides',    kind: 'pipe',        w: 1, h: 1, cost: 30,  tech: 'b_screw', planet: 3, screw: true, path: true,
                       desc: 'Fait partie du réseau et fait monter la saumure d’un niveau au-dessus d’elle.' },
    b_tank:          { name: 'Citerne',              cat: 'Fluides',    kind: 'fluid_tank', art: 'fluid_tank',  w: 2, h: 2, cost: 120, tech: null, planet: 3, capacity: 2000, fluidIO: true,
                       desc: 'Réserve de 2 000 unités, reliée comme un tuyau.' },
    b_brinepump:     { name: 'Puits de saumure',     cat: 'Fluides',    kind: 'pump', art: 'pump',        w: 2, h: 2, cost: 80,  tech: null, planet: 3, fluid: 'brine', rate: 20, power: 15, fluidIO: true,
                       desc: 'À poser sur un lac de saumure : 20 saumure/s à pleine couverture.' },
    b_geyser:        { name: 'Capteur de geyser',    cat: 'Fluides',    kind: 'pump', art: 'oil_well',        w: 2, h: 2, cost: 300, tech: 'b_cryo', planet: 3, fluid: 'helium', rate: 10, power: 20, fluidIO: true,
                       desc: 'À poser sur un geyser d’hélium (taches violettes, sur les plateaux) : 10 hélium/s à pleine couverture.' },
    b_drill:         { name: 'Foreuse à glace',      cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 40,  tech: null, planet: 3, rate: 0.5, power: 10, ores: ['ice', 'clathrate', 'graphite'],
                       desc: 'Glace bleue, clathrate ou graphite : 0,5/s à pleine couverture. Sort par la flèche.' },
    b_drill_heavy:   { name: 'Foreuse à percussion', cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 90,  tech: null, planet: 3, rate: 0.5, power: 25, ores: ['magnesite', 'bauxite', 'w_ore', 'pt_ore'],
                       desc: 'Les minerais lourds (magnésite, bauxite, tungstène, platine) : 0,5/s à pleine couverture.' },
    b_corer:         { name: 'Carottier',            cat: 'Production', kind: 'drill',       w: 2, h: 2, cost: 600, tech: 'b_isotopes', planet: 3, rate: 0.2, power: 40, ores: ['heavy_ice'],
                       desc: 'Remonte la glace lourde, au-delà de la grande crevasse : 0,2/s à pleine couverture.' },
    b_evap:          { name: 'Évaporateur',          cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 150, tech: null, planet: 3, heat: 30, hot: 1, fluidIO: true,
                       desc: 'Sèche la saumure (tuyau) : sel, chlorure de magnésium et borax à chaque fournée. Les trois sortent par la flèche : s’il en reste un coincé, il s’arrête.' },
    b_mixer:         { name: 'Malaxeur froid',       cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 100, tech: null, planet: 3, power: 10, cold: true,
                       desc: 'Glace + sel → cryogel. Machine froide : aucune machine chaude à 2 cases.' },
    b_calciner:      { name: 'Four de calcination',  cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 120, tech: null, planet: 3, heat: 25, hot: 1,
                       desc: 'Magnésite → magnésie ; magnésie + borax → dalle réfractaire. Chauffé par un caloduc ou un captage.' },
    b_electro:       { name: 'Électrolyseur',        cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 500, tech: 'b_electro', planet: 3, power: 60, fluidIO: true,
                       desc: 'Trois recettes, à choisir dans Infos. Sel → soude, en rejetant du chlore et de l’hydrogène. Glace → hydrogène seul (5/s, de quoi nourrir 3 fours à hydrogène). Saumure → chlore seul (5/s, de quoi nourrir 2 purificateurs ou 2 lixiviateurs) : la saumure arrive par tuyau, rien à évacuer. Un seul tuyau peut porter les deux gaz : chaque gaz va vers ce qui s’en sert ou vers une citerne, jamais dans un tuyau qui ne mène qu’à d’autres machines. Le plus simple pour l’hydrogène : une Torchère collée contre lui. S’il n’y a plus de place pour l’un des deux, il s’arrête.' },
    b_reformer:      { name: 'Reformeur',            cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 900, tech: 'b_reform', planet: 3, heat: 30, hot: 1, fluidIO: true,
                       desc: 'Clathrate + vapeur → beaucoup d’hydrogène (10/s), sans chlore ni courant. La vapeur arrive et l’hydrogène repart par tuyau, au besoin le même. Chauffé par un caloduc ou un captage.' },
    b_cell:          { name: 'Cuve d’électrolyse',   cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 600, tech: 'b_electro', planet: 3, power: 80, fluidIO: true,
                       desc: 'Chlorure de magnésium → magnésium (rejette du chlore) ; alumine + graphite purifié → aluminium.' },
    b_neutral:       { name: 'Neutraliseur',         cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 200, tech: 'b_neutral', planet: 3, power: 10, fluidIO: true,
                       desc: 'Chlore en trop + soude → hypochlorite, qui se vend. Une soude détruit 60 chlores : un seul suffit pour 6 électrolyseurs, et avale le quart de leur soude. Sur le même tuyau, les autres machines à chlore se servent avant lui.' },
    b_crusher:       { name: 'Concasseur',           cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 200, tech: 'b_alu', techAlt: 'b_tungsten', planet: 3, power: 20,
                       desc: 'Broie la bauxite, et concentre le minerai de tungstène (avec de la boue de forage à évacuer).' },
    b_digester:      { name: 'Digesteur',            cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 600, tech: 'b_alu', planet: 3, power: 20, heat: 20, hot: 1, fluidIO: true,
                       desc: 'Bauxite broyée + soude + vapeur → alumine, et de la boue rouge à évacuer.' },
    b_rolling:       { name: 'Laminoir',             cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 300, tech: 'b_alu', planet: 3, power: 30,
                       desc: 'Lamine l’aluminium en tôles.' },
    b_purifier:      { name: 'Purificateur',         cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 250, tech: 'b_purify', planet: 3, power: 15, fluidIO: true,
                       desc: 'Graphite + chlore → graphite purifié.' },
    b_h2oven:        { name: 'Four à hydrogène',     cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 700, tech: 'b_tungsten', techAlt: 'b_platinum', planet: 3, heat: 30, hot: 1, fluidIO: true,
                       desc: 'Réduit à l’hydrogène le concentré de tungstène (en poudre) et le sel de platine (en éponge).' },
    b_press:         { name: 'Presse de frittage',   cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 400, tech: 'b_tungsten', planet: 3, power: 20, heat: 15, hot: 1,
                       desc: 'Poudre de tungstène → filaments.' },
    b_arc:           { name: 'Four à arc',           cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 1200, tech: 'b_arc', planet: 3, power: 120, hot: 2,
                       desc: 'Poudre de tungstène + graphite purifié → carbure. Très chaud : il fait fondre les glissières qui passent à 2 cases (pas celles qui y entrent ou en sortent).' },
    b_leach:         { name: 'Lixiviateur',          cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 800, tech: 'b_platinum', planet: 3, power: 20, fluidIO: true,
                       desc: 'Minerai de platine + chlore → sel de platine.' },
    b_wire:          { name: 'Tréfilerie',           cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 400, tech: 'b_platinum', techAlt: 'b_supra', planet: 3, power: 25,
                       desc: 'Fil et grille de platine, câble supraconducteur.' },
    b_liquefier:     { name: 'Liquéfacteur',         cat: 'Production', kind: 'machine',     w: 3, h: 3, cost: 1500, tech: 'b_cryo', planet: 3, power: 100, cold: true, fluidIO: true,
                       desc: 'Hélium (tuyau) + cryogel → hélium liquide, qui s’évapore en 60 s sur une glissière ordinaire. Machine froide.' },
    b_gasmix:        { name: 'Mélangeur sous gaz',   cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 500, tech: 'b_supra', planet: 3, power: 20, fluidIO: true,
                       desc: 'Magnésium + bore, sous hélium → poudre de diborure.' },
    b_reducer:       { name: 'Réacteur de réduction', cat: 'Production', kind: 'machine',    w: 2, h: 2, cost: 400, tech: 'b_boron', planet: 3, heat: 30, hot: 1,
                       desc: 'Borax + magnésium → bore.' },
    b_autoclave:     { name: 'Autoclave',            cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 500, tech: 'b_aerogel', planet: 3, heat: 20, hot: 1, fluidIO: true,
                       desc: 'Alumine + soude + vapeur → aérogel, l’isolant de Borée.' },
    b_cascade:       { name: 'Cascade isotopique',   cat: 'Production', kind: 'machine',     w: 4, h: 4, cost: 3000, tech: 'b_isotopes', planet: 3, power: 150, cold: true,
                       desc: 'Géant 4×4 : sépare le deutérium de la glace lourde, très lentement. Machine froide.' },
    b_bench:         { name: 'Établi d’instruments', cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 400, tech: 'b_instruments', planet: 3, power: 20,
                       desc: 'Capteurs thermiques et membranes de sonar.' },
    b_hammer:        { name: 'Martinet',             cat: 'Production', kind: 'machine',     w: 2, h: 2, cost: 600, tech: 'b_arc', planet: 3, power: 30,
                       desc: 'Forge les trépans au carbure.' },
    b_winder:        { name: 'Bobineuse cryogénique', cat: 'Production', kind: 'machine',    w: 3, h: 3, cost: 1500, tech: 'b_coils', planet: 3, power: 60, cold: true,
                       desc: 'Bobines supraconductrices et calculateurs cryogéniques, à l’hélium liquide. Machine froide.' },
    b_assembler:     { name: 'Assembleur de modules', cat: 'Production', kind: 'machine',    w: 4, h: 4, cost: 4000, tech: 'b_modules', planet: 3, power: 150,
                       desc: 'Géant 4×4 : les cinq modules de la sonde abyssale.' },
    b_lab:           { name: 'Observatoire',         cat: 'Autres',     kind: 'lab',         w: 2, h: 2, cost: 150, tech: null, planet: 3, power: 20,
                       desc: 'Consomme les objets de la recherche en cours (onglet Recherche) et met en réserve ceux qui serviront plus tard.' },
    b_seller:        { name: 'Poste de troc',        cat: 'Autres',     kind: 'seller', art: 'seller',      w: 2, h: 2, cost: 60,  tech: null, planet: 3,
                       desc: 'Achète tout ce qu’on lui apporte, à prix fixe.' },
    b_dump:          { name: 'Décharge en crevasse', cat: 'Autres',     kind: 'seller',      w: 1, h: 1, cost: 20,  tech: null, planet: 3, dump: true, nodir: true,
                       desc: 'Au bord d’une crevasse : y jette tout ce qui arrive (boues, déchets), sans rien rapporter.' },
    b_port:          { name: 'Port de Borée',        cat: 'Autres',     kind: 'port',        w: 4, h: 4, cost: 0,   tech: null, fixed: true, hidden: true, planet: 3, gen: 120, cover: 6,
                       desc: 'Reçoit les modules de la sonde (et les contrats). Le surplus est revendu. Il fournit 120 kW aux bâtiments proches.' }
  };
  for (const id in CO.BUILDINGS) CO.BUILDINGS[id].id = id;
  // Every building belongs to one planet: what has no `planet` is the Terre's.
  for (const id in CO.BUILDINGS) if (CO.BUILDINGS[id].planet == null) CO.BUILDINGS[id].planet = 0;

  // ------------------------------------------------------------ research
  // effect.machineSpeed / drillSpeed are additive bonuses (+0.25 = +25 % of the base speed);
  // effect.chestCap adds capacity to every buffer chest.
  CO.TECHS = {
    logistics1:    { name: 'Aiguillages',           desc: 'Séparateurs et fusions de flux.',            cost: { ingot_iron: 20 }, req: [] },
    storage:       { name: 'Stockage tampon',       desc: 'Coffres pour lisser la production.',         cost: { brick: 15, plate: 10 }, req: ['logistics1'] },
    tunnels:       { name: 'Convoyeurs souterrains', desc: 'Passer sous les autres lignes.',            cost: { gear: 10, ingot_copper: 20 }, req: ['logistics1'] },
    fast_belt:     { name: 'Convoyeurs rapides',    desc: 'Des lignes deux fois plus rapides.',         cost: { gear: 25, wire: 20 }, req: ['logistics1'] },
    logistics2:    { name: 'Aiguillages II',        desc: 'Portes de débordement et de sous-débit, croisements.', cost: { gear: 20, plate: 20 }, req: ['logistics1'] },
    sorting:       { name: 'Tri avancé',            desc: 'Trieur inversé et extracteur.',              cost: { circuit: 15, gear: 20 }, req: ['storage', 'electronics'] },
    mass_driver:   { name: 'Catapultes magnétiques', desc: 'Envoyer les objets par salves jusqu’à 48 cases, par-dessus tout le reste.', cost: { circuit: 30, steel: 20, gear: 20 }, req: ['tunnels', 'metallurgy', 'electronics'] },
    automation1:   { name: 'Automatisation I',      desc: 'Machines 25 % plus rapides.',                cost: { gear: 20, plate: 20 }, req: [], effect: { machineSpeed: 0.25 } },
    drilling1:     { name: 'Forage renforcé',       desc: 'Foreuses 25 % plus rapides (même gain que l’Automatisation I).', cost: { plate: 20, gear: 10, ingot_iron: 20 }, req: [], effect: { drillSpeed: 0.25 } },
    electronics:   { name: 'Électronique',          desc: 'Recette du circuit.',                        cost: { wire: 30, plate: 15 }, req: [] },
    fluids:        { name: 'Hydraulique',           desc: 'Tuyaux, pompe à eau et cuve.',               cost: { plate: 40, gear: 20 }, req: ['logistics1'] },
    steam_power:   { name: 'Vapeur',                desc: 'Centrale à vapeur : eau + charbon → 400 kW.', cost: { steel: 30, circuit: 20 }, req: ['fluids', 'metallurgy'] },
    oil:           { name: 'Pétrochimie',           desc: 'Puits de pétrole et raffinerie : plastique et carburant.', cost: { steel: 40, circuit: 30, glass: 30 }, req: ['steam_power'] },
    rocketry:      { name: 'Astronautique',         desc: 'Pas de tir, modules de fusée et satellites : le programme orbital.', cost: { thruster: 20, processor: 30, fuel: 40 }, req: ['probes', 'oil'] },
    drones:        { name: 'Drones logistiques',    desc: 'Port de drones, Coffres d’envoi et de demande : livraisons par les airs.', cost: { processor: 20, battery: 30, plastic: 30 }, req: ['processors', 'oil'] },
    upgrades1:     { name: 'Améliorations I',       desc: 'Niveau II des foreuses, machines, pompes et générateurs (×1,5).', cost: { gear: 40, circuit: 20 }, req: ['electronics'] },
    upgrades2:     { name: 'Améliorations II',      desc: 'Niveau III (×2 par rapport au niveau I).',   cost: { steel: 40, circuit: 40 }, req: ['upgrades1', 'metallurgy'] },
    power_grid:    { name: 'Haute tension',         desc: 'Pylône : relie le courant jusqu’à 18 cases.', cost: { wire: 40, circuit: 15 }, req: ['electronics'] },
    heavy_drill:   { name: 'Foreuse lourde',        desc: 'Foreuse 3×3 pour les grands gisements.',     cost: { circuit: 15, plate: 40 }, req: ['electronics', 'drilling1'] },
    metallurgy:    { name: 'Métallurgie',           desc: 'Haut-fourneau : acier et silicium.',         cost: { plate: 30, brick: 30, gear: 15, ingot_copper: 20 }, req: ['automation1'] },
    advanced:      { name: 'Assemblage avancé',     desc: 'Fabrique orbitale et plaques de coque.',     cost: { steel: 20, circuit: 20 }, req: ['metallurgy', 'electronics'] },
    photovoltaics: { name: 'Photovoltaïque',        desc: 'Panneau solaire et Centrale solaire (80 kW).',                cost: { silicon: 30, glass: 30 }, req: ['advanced'] },
    modules:       { name: 'Modules habitables',    desc: 'Recette du kit modulaire.',                  cost: { hull: 20, circuit: 30 }, req: ['advanced'] },
    propulsion:    { name: 'Propulsion',            desc: 'Recette du propulseur.',                     cost: { steel: 40, circuit: 40, gear: 30 }, req: ['advanced'] },
    automation2:   { name: 'Automatisation II',     desc: 'Machines 25 % plus rapides de plus.',        cost: { steel: 40, circuit: 40, gear: 20 }, req: ['advanced', 'automation1'], effect: { machineSpeed: 0.25 } },
    drilling2:     { name: 'Forage profond',        desc: 'Foreuses 25 % plus rapides de plus.',        cost: { steel: 30, circuit: 30 }, req: ['drilling1', 'metallurgy', 'electronics'], effect: { drillSpeed: 0.25 } },
    // ---- titanium chain
    titanium:      { name: 'Prospection du titane', desc: 'Fondre le minerai de titane (gisements bleu clair aux confins de la carte).', cost: { plate: 60, circuit: 30, steel: 20 }, req: ['advanced'] },
    alloys:        { name: 'Alliages de titane',    desc: 'Recette de l’alliage (haut-fourneau : titane + charbon).', cost: { ingot_titanium: 40, steel: 30 }, req: ['titanium'] },
    batteries:     { name: 'Batteries',             desc: 'Recette de la batterie (atelier).',          cost: { ingot_copper: 60, plate: 40, circuit: 20 }, req: ['electronics', 'metallurgy'] },
    processors:    { name: 'Microprocesseurs',      desc: 'Recette du processeur (fabrique orbitale).', cost: { circuit: 60, silicon: 40, battery: 20 }, req: ['advanced', 'batteries'] },
    tanks:         { name: 'Réservoirs sous pression', desc: 'Recette du réservoir (fabrique orbitale).', cost: { alloy: 30, glass: 40, hull: 10 }, req: ['alloys'] },
    spaceyard:     { name: 'Chantier spatial',      desc: 'Bâtiment 4×4 : cœurs de réacteur.',          cost: { alloy: 40, processor: 15, hull: 20 }, req: ['processors', 'alloys'] },
    probes:        { name: 'Sondes profondes',      desc: 'Recette de la sonde (chantier spatial).',    cost: { thruster: 10, processor: 20, tank: 10 }, req: ['spaceyard', 'propulsion', 'tanks'] },
    // ---- upgrades
    storage2:      { name: 'Entrepôts',             desc: 'Coffres tampons : 900 objets au lieu de 300.', cost: { alloy: 20, plate: 60, brick: 40 }, req: ['storage', 'alloys'], effect: { chestCap: 600 } },
    armored_belt:  { name: 'Convoyeurs blindés',    desc: 'Rails en titane : des lignes trois fois plus rapides (14,5 objets/s).', cost: { ingot_titanium: 30, steel: 20 }, req: ['fast_belt', 'titanium'] },
    automation3:   { name: 'Automatisation III',    desc: 'Machines 25 % plus rapides de plus.',        cost: { alloy: 30, battery: 30 }, req: ['automation2', 'alloys', 'batteries'], effect: { machineSpeed: 0.25 } },
    automation4:   { name: 'Automatisation IV',     desc: 'Machines 25 % plus rapides de plus (retour aux cadences d’origine).', cost: { processor: 20, alloy: 40 }, req: ['automation3', 'processors'], effect: { machineSpeed: 0.25 } },
    drilling3:     { name: 'Forage au titane',      desc: 'Foreuses 25 % plus rapides de plus.',        cost: { alloy: 25, circuit: 40 }, req: ['drilling2', 'alloys'], effect: { drillSpeed: 0.25 } },
    drilling4:     { name: 'Forage laser',          desc: 'Foreuses 25 % plus rapides de plus (retour aux cadences d’origine).', cost: { processor: 15, alloy: 30 }, req: ['drilling3', 'processors'], effect: { drillSpeed: 0.25 } },

    // ================= Kéora: researched there, with its own items. Nothing learnt on the Terre counts there
    // (speed bonuses and upgrade levels included).
    k_photonics:     { planet: 1, name: 'Photonique',            desc: 'Recette de la puce photonique (atelier de précision) et Diffracteur (divise un faisceau d’énergie en trois).', cost: { fiber: 30, cobalt_sheet: 15 }, req: [] },
    k_plasma:        { planet: 1, name: 'Fusion au plasma',      desc: 'Four à plasma (superalliage, avec des scories) et Broyeur à scories (laine minérale).', cost: { cobalt_sheet: 30, ceramic: 30, rotor: 15, lithium: 20 }, req: [] },
    k_growth:        { planet: 1, name: 'Cristallogenèse',       desc: 'Cristallisoir : faire pousser des cristaux résonants, la nuit.', cost: { quartz_glass: 25, lithium: 25, cobalt_sheet: 15 }, req: [] },
    k_flux:          { planet: 1, name: 'Flux quantique',        desc: 'Accélérateur de flux : +10 transferts/s pour le réseau qu’il touche.', cost: { cobalt_sheet: 20, rotor: 10, quartz_glass: 10 }, req: [] },
    k_overclock:     { planet: 1, name: 'Surcadençage',          desc: 'Machines 25 % plus rapides.', cost: { rotor: 30, photonic: 20 }, req: ['k_photonics'], effect: { machineSpeed: 0.25 } },
    k_seismic:       { planet: 1, name: 'Forage sismique',       desc: 'Foreuse sismique 3×3 pour les grands gisements.', cost: { photonic: 15, cobalt_sheet: 40 }, req: ['k_photonics'] },
    k_up1:           { planet: 1, name: 'Optimisation I',        desc: 'Niveau II des foreuses, machines et générateurs de Kéora (×1,5).', cost: { rotor: 40, photonic: 20 }, req: ['k_photonics'] },
    k_cells:         { planet: 1, name: 'Cellules au lithium',   desc: 'Recette de la cellule au lithium et Accumulateur (garder l’énergie pour la nuit).', cost: { lithium: 60, cobalt_sheet: 40, photonic: 20 }, req: ['k_photonics', 'k_plasma'] },
    k_relay:         { planet: 1, name: 'Intrication quantique', desc: 'Relais quantique : relier deux réseaux jusqu’à 64 cases.', cost: { photonic: 30, superalloy: 20 }, req: ['k_photonics', 'k_plasma'] },
    k_cryo:          { planet: 1, name: 'Cryogénie',             desc: 'Extracteur d’ammoniac (cartouches), réacteur chimique et hydrazine.', cost: { superalloy: 30, photonic: 20 }, req: ['k_plasma', 'k_photonics'] },
    k_synth:         { planet: 1, name: 'Synthèse avancée',      desc: 'Synthétiseur, catalyseur (atelier) et panneaux de dôme.', cost: { superalloy: 20, photonic: 20 }, req: ['k_plasma', 'k_photonics'] },
    k_deepcore:      { planet: 1, name: 'Forage du manteau',     desc: 'Foreuses 25 % plus rapides.', cost: { superalloy: 30, photonic: 30 }, req: ['k_seismic', 'k_plasma'], effect: { drillSpeed: 0.25 } },
    k_up2:           { planet: 1, name: 'Optimisation II',       desc: 'Niveau III (×2 par rapport au niveau I).', cost: { superalloy: 40, photonic: 40 }, req: ['k_up1', 'k_plasma'] },
    k_lens:          { planet: 1, name: 'Optique stellaire',     desc: 'Lentille photonique et Collecteur photonique (jusqu’à 120 kW le jour).', cost: { resonator: 30, quartz_glass: 30 }, req: ['k_synth', 'k_growth'] },
    k_habitat:       { planet: 1, name: 'Habitats de colonie',   desc: 'Recette du module de colonie (synthétiseur).', cost: { dome: 20, photonic: 30 }, req: ['k_synth'] },
    k_methane:       { planet: 1, name: 'Chimie du méthane',     desc: 'Puits de méthane, polymère et Turbine au méthane (500 kW).', cost: { superalloy: 40, photonic: 30, quartz_glass: 30 }, req: ['k_cryo'] },
    k_quantum:       { planet: 1, name: 'Calcul quantique',      desc: 'Recette du processeur quantique (synthétiseur).', cost: { photonic: 60, resonator: 40, cell: 20 }, req: ['k_synth', 'k_cells', 'k_growth'] },
    k_iridium:       { planet: 1, name: 'Prospection de l’iridium', desc: 'Fondre le minerai d’iridium (gisements argentés, loin du Port).', cost: { cobalt_sheet: 60, photonic: 30, superalloy: 20 }, req: ['k_synth'] },
    k_ion:           { planet: 1, name: 'Propulsion ionique',    desc: 'Recette du moteur ionique (synthétiseur, à l’hydrazine).', cost: { superalloy: 40, photonic: 40, rotor: 30 }, req: ['k_synth', 'k_cryo'] },
    k_iridium_alloy: { planet: 1, name: 'Trempe de l’iridium',   desc: 'Recette de l’iridium trempé (four à plasma).', cost: { ingot_iridium: 40, superalloy: 30 }, req: ['k_iridium'] },
    k_capacitor:     { planet: 1, name: 'Condensateurs à plasma', desc: 'Recette du condensateur (synthétiseur).', cost: { iridium_alloy: 30, polymer: 30, dome: 10 }, req: ['k_iridium_alloy', 'k_methane'] },
    k_overclock2:    { planet: 1, name: 'Surcadençage II',       desc: 'Machines 25 % plus rapides de plus.', cost: { qprocessor: 15, superalloy: 40 }, req: ['k_overclock', 'k_quantum'], effect: { machineSpeed: 0.25 } },
    k_deepcore2:     { planet: 1, name: 'Forage du noyau',       desc: 'Foreuses 25 % plus rapides de plus.', cost: { qprocessor: 10, iridium_alloy: 20 }, req: ['k_deepcore', 'k_quantum', 'k_iridium_alloy'], effect: { drillSpeed: 0.25 } },
    k_stellar:       { planet: 1, name: 'Forge stellaire',       desc: 'Bâtiment 4×4 : noyaux de fusion.', cost: { iridium_alloy: 40, qprocessor: 15, dome: 20 }, req: ['k_quantum', 'k_iridium_alloy'] },
    k_gate:          { planet: 1, name: 'Portail stellaire',     desc: 'Recette du segment de portail (forge stellaire).', cost: { ion_engine: 10, qprocessor: 20, capacitor: 10 }, req: ['k_stellar', 'k_ion', 'k_capacitor'] },
    // ================= Sylve
    s_farming:       { planet: 2, name: 'Agriculture',           desc: 'Champ (blé), Moulin et Boulangerie : du pain.', cost: { planks: 30, berries: 30 }, req: [] },
    s_houses:        { planet: 2, name: 'Maisons',               desc: 'Maison : 8 habitants.', cost: { planks: 30, bricks_s: 20 }, req: [] },
    s_mining:        { planet: 2, name: 'Mines',                 desc: 'Mine (cuivre, fer des marais, or) et Forge : lingots et outils.', cost: { planks: 40, stone_s: 30, bricks_s: 10 }, req: [] },
    s_paving:        { planet: 2, name: 'Routes pavées',         desc: 'Route pavée : on y marche trois fois plus vite.', cost: { stone_s: 40, tools: 6 }, req: ['s_mining'] },
    s_pump:          { planet: 2, name: 'Pompe à bras',          desc: 'Pompe à bras : beaucoup d’eau au bord d’un lac.', cost: { planks: 20, ingot_cu: 10 }, req: ['s_mining'] },
    s_carts:         { planet: 2, name: 'Brouettes',             desc: 'Les transporteurs portent 6 objets au lieu de 4.', cost: { planks: 40, ingot_fe: 20 }, req: ['s_mining'] },
    s_weaving:       { planet: 2, name: 'Tissage',               desc: 'Lin (champ) et Tisserand : de la toile.', cost: { planks: 20, wheat: 20 }, req: ['s_farming'] },
    s_kitchen:       { planet: 2, name: 'Cuisine',               desc: 'Cuisine : ragoût et vivres.', cost: { bread: 20, smoked_fish: 20 }, req: ['s_farming'] },
    s_longhouse:     { planet: 2, name: 'Longères',              desc: 'Longère : 16 habitants.', cost: { bricks_s: 40, tools: 10 }, req: ['s_houses'] },
    s_up1:           { planet: 2, name: 'Compagnonnage I',       desc: 'Niveau II des bâtiments de production (×1,5, mais une équipe plus grande).', cost: { tools: 20, bricks_s: 30 }, req: ['s_mining'] },
    s_gold:          { planet: 2, name: 'Orfèvrerie',            desc: 'Orfèvre : lingots d’or et instruments de navigation.', cost: { ingot_cu: 30, tools: 10 }, req: ['s_mining'] },
    s_shipyard:      { planet: 2, name: 'Construction navale',   desc: 'Chantier naval : bordages, mâts et voiles.', cost: { planks: 60, ingot_fe: 30, cloth: 20 }, req: ['s_weaving', 's_mining'] },
    s_tools2:        { planet: 2, name: 'Outils trempés',        desc: 'Bâtiments de production 25 % plus rapides.', cost: { tools: 30, ingot_fe: 30 }, req: ['s_mining'], effect: { machineSpeed: 0.25, drillSpeed: 0.25 } },
    s_up2:           { planet: 2, name: 'Compagnonnage II',      desc: 'Niveau III (×2 par rapport au niveau I).', cost: { tools: 40, gold_bar: 10 }, req: ['s_up1', 's_gold'] },
    // ================= Borée
    b_polish:        { planet: 3, name: 'Glisse polie',           desc: 'Glissière polie : deux fois plus rapide.', cost: { ice: 40, salt: 20 }, req: [] },
    b_switches:      { planet: 3, name: 'Aiguillages',            desc: 'Croisement de glace ; ouvre les tremplins, les caveaux et le tri par poids.', cost: { magnesia: 20, salt: 20 }, req: [] },
    b_refractory:    { planet: 3, name: 'Réfractaires',           desc: 'Recette de la dalle réfractaire (four de calcination).', cost: { magnesia: 30, borax: 20 }, req: [] },
    b_turbines:      { planet: 3, name: 'Turbines',               desc: 'Turbine à vapeur : 300 kW pour 10 vapeur/s.', cost: { magnesia: 20, salt: 30, ice: 40 }, req: [] },
    b_drill1:        { planet: 3, name: 'Forage à percussion',    desc: 'Foreuses 25 % plus rapides.', cost: { magnesia: 40, salt: 40 }, req: [], effect: { drillSpeed: 0.25 } },
    b_electro:       { planet: 3, name: 'Électrolyse',            desc: 'Électrolyseur (soude, chlore et hydrogène ; hydrogène seul, avec de la glace ; ou chlore seul, avec de la saumure), Cuve d’électrolyse (magnésium) et Torchère à hydrogène.', cost: { salt: 40, refractory: 10 }, req: ['b_refractory'] },
    b_noria:         { planet: 3, name: 'Norias',                 desc: 'Noria : monte les objets légers, vite et sans arrêt.', cost: { magnesia: 30, refractory: 10 }, req: ['b_refractory'] },
    b_auto1:         { planet: 3, name: 'Mécanisation I',         desc: 'Machines 25 % plus rapides.', cost: { magnesia: 40, refractory: 20 }, req: ['b_refractory'], effect: { machineSpeed: 0.25 } },
    b_screw:         { planet: 3, name: 'Vis d’Archimède',        desc: 'Faire monter la saumure dans les tuyaux.', cost: { magnesium: 10, salt: 30 }, req: ['b_electro'] },
    b_cover:         { planet: 3, name: 'Glissières couvertes',   desc: 'Des glissières que les tempêtes ne ralentissent pas.', cost: { magnesia: 30, mgcl: 20 }, req: ['b_polish'] },
    b_reinf:         { planet: 3, name: 'Glissières renforcées',  desc: 'Porter les objets lourds sur les lacs gelés.', cost: { refractory: 15, magnesium: 10 }, req: ['b_polish', 'b_electro'] },
    b_ramps:         { planet: 3, name: 'Tremplins',              desc: 'Sauter par-dessus 4 cases, à plat ou en descendant.', cost: { magnesia: 30, ice: 60 }, req: ['b_switches'] },
    b_batch:         { planet: 3, name: 'Clapets à lots',         desc: 'Lâcher les objets par paquets de 16.', cost: { magnesium: 10, magnesia: 20 }, req: ['b_switches', 'b_electro'] },
    b_storage:       { planet: 3, name: 'Caveaux',                desc: 'Caveau de glace (300 objets) et Grappin.', cost: { refractory: 10, salt: 30 }, req: ['b_switches'] },
    b_wsort:         { planet: 3, name: 'Tri par poids',          desc: 'Trieur par poids : les lourds d’un côté, les légers de l’autre.', cost: { magnesium: 15, refractory: 10 }, req: ['b_switches', 'b_electro'] },
    b_up1:           { planet: 3, name: 'Optimisation polaire I', desc: 'Niveau II des foreuses, machines, pompes, turbines, glissières, monte-charges et norias (×1,5).', cost: { refractory: 30, magnesium: 20 }, req: ['b_electro'] },
    b_neutral:       { planet: 3, name: 'Neutralisation',         desc: 'Neutraliseur : le chlore en trop devient de l’hypochlorite.', cost: { soda: 20, magnesium: 10 }, req: ['b_electro'] },
    b_reform:        { planet: 3, name: 'Reformage',              desc: 'Reformeur : clathrate et vapeur donnent beaucoup d’hydrogène, sans chlore.', cost: { refractory: 20, magnesium: 20, clathrate: 40 }, req: ['b_electro', 'b_turbines'] },
    b_purify:        { planet: 3, name: 'Purification',           desc: 'Purificateur : graphite purifié, au chlore.', cost: { soda: 20, graphite: 40 }, req: ['b_electro'] },
    b_boron:         { planet: 3, name: 'Bore',                   desc: 'Réacteur de réduction : du bore (borax + magnésium).', cost: { borax: 40, magnesium: 20 }, req: ['b_electro'] },
    b_alu:           { planet: 3, name: 'Aluminium',              desc: 'Concasseur, digesteur, aluminium (cuve d’électrolyse) et laminoir.', cost: { soda: 30, magnesium: 20, refractory: 10 }, req: ['b_electro', 'b_purify'] },
    b_pipe_ins:      { planet: 3, name: 'Tuyaux isolés',          desc: 'Porter la vapeur loin sans la perdre.', cost: { magnesium: 20, al_sheet: 10 }, req: ['b_alu'] },
    b_rails:         { planet: 3, name: 'Wagonnets',              desc: 'Rails et Gares de wagonnets.', cost: { al_sheet: 20, magnesium: 20 }, req: ['b_alu'] },
    b_rails2:        { planet: 3, name: 'Locomotives rapides',    desc: 'Wagonnets 50 % plus rapides.', cost: { al_sheet: 40, refractory: 20 }, req: ['b_rails'] },
    b_rails3:        { planet: 3, name: 'Grands wagons',          desc: 'Des wagonnets de 48 objets au lieu de 24.', cost: { aluminium: 30, graphite_p: 20 }, req: ['b_rails2'] },
    b_aerogel:       { planet: 3, name: 'Aérogel',                desc: 'Autoclave : l’aérogel, l’isolant de Borée.', cost: { alumina: 30, soda: 30 }, req: ['b_alu'] },
    b_cryo:          { planet: 3, name: 'Cryogénie',              desc: 'Capteur de geyser (hélium) et Liquéfacteur (hélium liquide).', cost: { cryogel: 40, al_sheet: 30, refractory: 20 }, req: ['b_alu'] },
    b_tungsten:      { planet: 3, name: 'Tungstène',              desc: 'Concentré (concasseur), four à hydrogène et presse de frittage : poudre et filaments.', cost: { al_sheet: 20, graphite_p: 20, magnesium: 20 }, req: ['b_alu'] },
    b_auto2:         { planet: 3, name: 'Mécanisation II',        desc: 'Machines 25 % plus rapides de plus.', cost: { al_sheet: 40, filament: 20 }, req: ['b_auto1', 'b_tungsten'], effect: { machineSpeed: 0.25 } },
    b_arc:           { planet: 3, name: 'Four à arc',             desc: 'Four à arc (carbure) et Martinet (trépans).', cost: { filament: 20, graphite_p: 20, refractory: 20 }, req: ['b_tungsten'] },
    b_up2:           { planet: 3, name: 'Optimisation polaire II', desc: 'Niveau III (×2 par rapport au niveau I).', cost: { carbide: 20, al_sheet: 40 }, req: ['b_up1', 'b_arc'] },
    b_drill2:        { planet: 3, name: 'Forage profond',         desc: 'Foreuses 25 % plus rapides de plus.', cost: { carbide: 20, al_sheet: 30 }, req: ['b_drill1', 'b_arc'], effect: { drillSpeed: 0.25 } },
    b_crawlers:      { planet: 3, name: 'Chenillettes',           desc: 'Dépôt de chenillettes, Bornes d’envoi et de demande.', cost: { al_sheet: 30, filament: 10 }, req: ['b_tungsten'] },
    b_crawlers2:     { planet: 3, name: 'Convois de chenillettes', desc: 'Chaque dépôt fait rouler 8 chenillettes au lieu de 4.', cost: { carbide: 10, al_sheet: 30 }, req: ['b_crawlers', 'b_arc'] },
    b_cable:         { planet: 3, name: 'Téléphérique',           desc: 'Gare de téléphérique : par-dessus tout, même les crevasses.', cost: { al_sheet: 40, filament: 20, refractory: 20 }, req: ['b_tungsten'] },
    b_cable2:        { planet: 3, name: 'Cabines lourdes',        desc: 'Des cabines deux fois plus grandes (16 objets légers).', cost: { carbide: 15, al_sheet: 30 }, req: ['b_cable', 'b_arc'] },
    b_cable3:        { planet: 3, name: 'Piliers anti-tempête',   desc: 'Le téléphérique roule même pendant les tempêtes.', cost: { carbide: 20, aerogel: 10 }, req: ['b_cable2', 'b_aerogel'] },
    b_insul:         { planet: 3, name: 'Glissières isolées',     desc: 'Glissière isolée : traverse les zones chaudes, garde les objets périssables.', cost: { aerogel: 20, al_sheet: 10 }, req: ['b_aerogel', 'b_cover'] },
    b_platinum:      { planet: 3, name: 'Platine',                desc: 'Lixiviateur et tréfilerie : sel, éponge, fil et grille de platine.', cost: { al_sheet: 30, filament: 20 }, req: ['b_cable'] },
    b_instruments:   { planet: 3, name: 'Instruments',            desc: 'Établi d’instruments : capteurs thermiques et membranes de sonar.', cost: { pt_wire: 20, al_sheet: 20 }, req: ['b_platinum'] },
    b_isotopes:      { planet: 3, name: 'Isotopes',               desc: 'Carottier (glace lourde) et Cascade isotopique (deutérium).', cost: { pt_grid: 5, refractory: 30, al_sheet: 30 }, req: ['b_platinum'] },
    b_supra:         { planet: 3, name: 'Supraconducteurs',       desc: 'Mélangeur sous gaz (diborure) et câble supraconducteur.', cost: { boron: 20, al_sheet: 20 }, req: ['b_boron', 'b_cryo'] },
    b_supra_line:    { planet: 3, name: 'Lignes supraconductrices', desc: 'Porter le courant à 32 cases, au froid.', cost: { supra: 10, aerogel: 10 }, req: ['b_supra', 'b_aerogel'] },
    b_coils:         { planet: 3, name: 'Bobinage cryogénique',   desc: 'Bobineuse : bobines supraconductrices et calculateurs cryogéniques.', cost: { supra: 10, he_liquid: 10, t_sensor: 5 }, req: ['b_supra', 'b_instruments'] },
    b_air:           { planet: 3, name: 'Dirigeables',            desc: 'Mât à dirigeable : 40 objets jusqu’à 160 cases, à l’hydrogène.', cost: { al_sheet: 40, aerogel: 10, filament: 20 }, req: ['b_aerogel', 'b_tungsten'] },
    b_air2:          { planet: 3, name: 'Dirigeables à hélium',   desc: 'Mât à hélium : survole les zones chaudes.', cost: { he_liquid: 10, al_sheet: 40 }, req: ['b_air', 'b_cryo'] },
    b_pneu:          { planet: 3, name: 'Pneumatique',            desc: 'Un tube sous la glace : rapide, loin, sans tempête ni crevasse.', cost: { carbide: 20, aerogel: 20, al_sheet: 40 }, req: ['b_arc', 'b_aerogel'] },
    b_modules:       { planet: 3, name: 'Assemblage des modules', desc: 'Assembleur de modules : les cinq pièces de la sonde.', cost: { sc_coil: 5, drill_bit: 5, aerogel: 20 }, req: ['b_coils', 'b_arc', 'b_isotopes'] },
    b_auto3:         { planet: 3, name: 'Mécanisation III',       desc: 'Machines 25 % plus rapides de plus.', cost: { sc_coil: 5, carbide: 20 }, req: ['b_auto2', 'b_coils'], effect: { machineSpeed: 0.25 } },
    b_drill3:        { planet: 3, name: 'Forage cryogénique',     desc: 'Foreuses 25 % plus rapides de plus.', cost: { cryo_cpu: 2, carbide: 30 }, req: ['b_drill2', 'b_coils'], effect: { drillSpeed: 0.25 } }
  };
  for (const id in CO.TECHS) { CO.TECHS[id].id = id; if (CO.TECHS[id].planet == null) CO.TECHS[id].planet = 0; }   // research belongs to one planet

  // ------------------------------------------------------- station phases
  // Phase i draws station part i (see station.js): keep the two lists in the same order.
  const TERRE_PHASES = [
    { id: 'frame',    name: 'Armature centrale',      desc: 'La poutre et le moyeu de la station.',               need: { plate: 40, gear: 25 },                       reward: 200 },
    { id: 'habitat',  name: 'Cabine de vie',          desc: 'Un premier module pressurisé pour l’équipage.',       need: { brick: 40, glass: 40, plate: 30 },           reward: 250 },
    { id: 'power',    name: 'Réseau électrique',      desc: 'Câblage et nœuds de distribution.',                  need: { circuit: 30, wire: 60 },                     reward: 350 },
    { id: 'hull',     name: 'Coque renforcée',        desc: 'Blindage contre les micrométéorites.',               need: { steel: 50, brick: 30 },                      reward: 500 },
    { id: 'dock',     name: 'Quai d’amarrage',        desc: 'Un bras d’accueil pour les navettes de ravitaillement.', need: { steel: 40, gear: 40, circuit: 20 },      reward: 600 },
    { id: 'solar',    name: 'Ailes solaires',         desc: 'Deux grandes ailes pour capter la lumière.',         need: { solar: 20, circuit: 20 },                    reward: 700 },
    { id: 'lab',      name: 'Module scientifique',    desc: 'Des laboratoires en apesanteur.',                    need: { hull: 20, glass: 40, circuit: 30 },          reward: 800 },
    { id: 'ring',     name: 'Anneau d’habitation',    desc: 'Un anneau tournant pour vivre confortablement.',      need: { kit: 12, hull: 25 },                         reward: 1000 },
    { id: 'antenna',  name: 'Antenne de communication', desc: 'Une grande parabole pour parler à la Terre.',      need: { ingot_titanium: 40, circuit: 50, steel: 30 }, reward: 1200 },
    { id: 'radiator', name: 'Radiateurs thermiques',  desc: 'Évacuer la chaleur dans le vide.',                   need: { alloy: 30, glass: 40, steel: 40 },           reward: 1400 },
    { id: 'engines',  name: 'Propulseurs',            desc: 'Pour quitter la surface et rejoindre l’orbite.',      need: { thruster: 12, alloy: 20 },                   reward: 1600 },
    { id: 'cargo',    name: 'Soute de fret',          desc: 'Des conteneurs pressurisés pour tout emporter.',     need: { tank: 15, hull: 20, battery: 20 },           reward: 1900 },
    { id: 'reactor',  name: 'Réacteur de bord',       desc: 'Le cœur énergétique de la station.',                 need: { core: 8, battery: 30, processor: 10 },       reward: 2200 },
    { id: 'shield',   name: 'Bouclier magnétique',    desc: 'Protège l’équipage des tempêtes solaires.',           need: { processor: 20, alloy: 40, kit: 10 },         reward: 2600 },
    { id: 'garden',   name: 'Serre orbitale',         desc: 'Des plantes, de l’air frais et un peu de vert.',      need: { tank: 20, solar: 20, processor: 10 },        reward: 3000 },
    { id: 'launch',   name: 'Mise en orbite',         desc: 'Dernière étape : allumer la station !',              need: { probe: 6, core: 8, kit: 15, thruster: 10, solar: 15 }, reward: 5000 }
  ];

  // The portal of Kéora, drawn by station.js (same order).
  const KEORA_PHASES = [
    { id: 'anchor',  name: 'Plateforme d’ancrage',     desc: 'Le socle du portail, arrimé en orbite basse.',         need: { cobalt_sheet: 40, rotor: 25 },                  reward: 1500 },
    { id: 'dorms',   name: 'Dortoirs pressurisés',     desc: 'De quoi loger les premiers colons.',                   need: { ceramic: 40, quartz_glass: 40, cobalt_sheet: 30 }, reward: 2000 },
    { id: 'grid',    name: 'Réseau photonique',        desc: 'La lumière remplace les câbles.',                      need: { photonic: 30, fiber: 60 },                      reward: 2500 },
    { id: 'frame',   name: 'Charpente en superalliage', desc: 'L’anneau extérieur du portail.',                     need: { superalloy: 50, ceramic: 30 },                  reward: 3500 },
    { id: 'mirrors', name: 'Miroirs stellaires',       desc: 'Des lentilles géantes pour concentrer la lumière de l’étoile.', need: { lens: 20, photonic: 20 },       reward: 4500 },
    { id: 'domes',   name: 'Dômes de colonie',         desc: 'Sous les dômes, l’air est respirable.',                need: { dome: 20, quartz_glass: 40, photonic: 30 },     reward: 5000 },
    { id: 'quarter', name: 'Quartier d’habitation',    desc: 'Des modules pour toute une ville.',                    need: { habitat: 12, dome: 25 },                        reward: 6000 },
    { id: 'iring',   name: 'Anneau d’iridium',         desc: 'Un second anneau, plus dense, pour tenir le champ.',   need: { ingot_iridium: 40, photonic: 50, superalloy: 30 }, reward: 7000 },
    { id: 'engines', name: 'Moteurs ioniques',         desc: 'Pour orienter le portail vers sa destination.',        need: { ion_engine: 12, iridium_alloy: 20 },            reward: 8000 },
    { id: 'brain',   name: 'Cerveau quantique',        desc: 'Il calcule le chemin à travers le portail.',           need: { qprocessor: 20, cell: 30, capacitor: 10 },      reward: 9500 },
    { id: 'core',    name: 'Cœur de fusion',           desc: 'L’énergie qu’il faut pour ouvrir le passage.',         need: { fusion_core: 8, capacitor: 15, polymer: 30 },   reward: 11000 },
    { id: 'open',    name: 'Ouverture du portail',     desc: 'Dernière étape : allumer le portail !',                need: { gate_ring: 6, fusion_core: 8, habitat: 15, ion_engine: 10, lens: 15 }, reward: 20000 }
  ];

  // The Ark of Sylve, drawn by station.js (same order).
  const SYLVE_PHASES = [
    { id: 'quay',    name: 'Quai de construction',  desc: 'Un quai de bois et de pierre au bord de l’eau.',      need: { planks: 60, stone_s: 40 },                  reward: 1500 },
    { id: 'dock',    name: 'Cale sèche',            desc: 'Le berceau où l’arche va naître.',                    need: { bricks_s: 60, planks: 60 },                 reward: 2000 },
    { id: 'keel',    name: 'Quille',                desc: 'L’épine dorsale du navire.',                          need: { bordage: 10, tools: 10 },                   reward: 2500 },
    { id: 'hull',    name: 'Coque',                 desc: 'Des milliers de planches ajustées à la main.',        need: { bordage: 30, ingot_fe: 20 },                reward: 3500 },
    { id: 'hold',    name: 'Cale et réserves',      desc: 'De quoi nourrir l’équipage pendant le voyage.',       need: { provisions: 10, water_pail: 40 },           reward: 4000 },
    { id: 'masts',   name: 'Mâts',                  desc: 'Trois grands mâts de chêne.',                         need: { mast: 6, cloth: 20 },                       reward: 5000 },
    { id: 'sails',   name: 'Voilure',               desc: 'Des voiles de lin, cousues par toute la colonie.',    need: { sail: 10, mast: 4 },                        reward: 6000 },
    { id: 'cabins',  name: 'Cabines',               desc: 'Des cabines pour chaque famille.',                    need: { planks: 120, bricks_s: 60, cloth: 30 },     reward: 7000 },
    { id: 'charts',  name: 'Salle des cartes',      desc: 'Pour trouver la route des étoiles.',                  need: { instruments: 6, gold_bar: 10 },             reward: 8500 },
    { id: 'pantry',  name: 'Grandes réserves',      desc: 'Un voyage long, des réserves immenses.',              need: { provisions: 30, stew: 40 },                 reward: 10000 },
    { id: 'crew',    name: 'Équipage',              desc: 'Outils et instruments pour tout l’équipage.',         need: { provisions: 20, tools: 30, instruments: 6 }, reward: 12000 },
    { id: 'launch',  name: 'Départ de l’arche',     desc: 'Dernière étape : l’arche prend le large !',           need: { sail: 10, provisions: 20, instruments: 10, bordage: 20 }, reward: 20000 }
  ];

  // The abyssal probe of Borée, drawn by station.js (same order).
  const BOREE_PHASES = [
    { id: 'camp',    name: 'Camp de base',           desc: 'Un abri, une foreuse et des réserves au bord de la banquise.', need: { salt: 60, magnesia: 40, cryogel: 30 },       reward: 3000 },
    { id: 'plant',   name: 'Centrale',               desc: 'L’énergie qu’il faudra pour percer la glace.',            need: { refractory: 40, magnesium: 30, soda: 30 },        reward: 4000 },
    { id: 'foundry', name: 'Fonderie légère',        desc: 'Le derrick et ses passerelles d’aluminium.',              need: { aluminium: 40, al_sheet: 60, graphite_p: 40 },    reward: 5500 },
    { id: 'carbide', name: 'Forge des carbures',     desc: 'Des outils assez durs pour la glace profonde.',           need: { carbide: 30, filament: 60, drill_bit: 10 },        reward: 7000 },
    { id: 'beyond',  name: 'Au-delà des crevasses',  desc: 'Le platine et la glace lourde, de l’autre côté du gouffre.', need: { pt_grid: 15, t_sensor: 20, deuterium: 10 },     reward: 9000 },
    { id: 'cryo',    name: 'Cryogénie',              desc: 'Le cerveau froid de la sonde.',                           need: { supra: 30, sc_coil: 10, cryo_cpu: 6 },             reward: 12000 },
    { id: 'probe',   name: 'Sonde abyssale',         desc: 'Dernière étape : la sonde fond la glace et plonge vers l’océan !', need: { m_head: 4, m_hull: 6, m_umbilical: 6, m_reactor: 3, m_sonar: 3 }, reward: 30000 }
  ];

  /**
   * Planets, played one at a time (the others wait, frozen, until the player comes back). Each has its
   * own map, land, factory, goal (phases then extensions) and Port; money, workers and research are shared.
   * maxExt: extensions before the goal is complete and the next planet opens (Infinity on the last one).
   * drill / drillHeavy / smelter / gen / refRecipe: the buildings and recipe the help texts compare against.
   * the: the name inside a sentence; ground: the two floor palettes.
   * port: its Port; grid: how power travels ('poles' and wires, or 'beams' of light); transport: how items travel ('belts', or
   * the 'tubes' of the quantum network); upTech: research for
   * the upgrade levels II and III; day: length of a day in seconds (0: always day).
   * sell: what the prices of its items (ITEMS) are multiplied by; it must grow from one planet to the next.
   */
  CO.PLANETS = [
    { id: 'terre', name: 'Terre', the: 'la Terre', goal: 'Station', goalOf: 'de la station', done: 'Station terminée', phases: TERRE_PHASES, maxExt: 8,
      desc: 'Le monde industriel : fer, cuivre, charbon, sable, titane, eau et pétrole.',
      extDesc: 'La station grandit : de nouveaux modules sont commandés.', extBase: 4000, extStep: 500,
      extMenus: [
        { kit: 8, solar: 8, steel: 30 },
        { thruster: 6, hull: 16, processor: 8 },
        { tank: 8, core: 3, battery: 20 },
        { probe: 2, alloy: 30, solar: 10 },
        { processor: 14, kit: 8, glass: 40 },
        { core: 5, thruster: 6, tank: 8 }
      ],
      drill: 'drill', drillHeavy: 'drill_heavy', smelter: 'smelter', gen: 'generator', refRecipe: 'ingot_iron',
      machines: ['smelter', 'assembler', 'steelmill', 'fabricator', 'spaceyard', 'refinery'],
      ground: [['#34343b', '#313138', '#37373e'], ['#433f3b', '#403c38', '#46423d']], boulder: '#4a4a52', landBase: 400, sell: 1, far: 'Le titane se trouve loin du Port.',
      port: 'port', grid: 'poles', transport: 'belts', upTech: [null, 'upgrades1', 'upgrades2'], day: 0 },
    { id: 'keora', name: 'Kéora', the: 'Kéora', goal: 'Portail', goalOf: 'du portail', done: 'Portail ouvert', phases: KEORA_PHASES, maxExt: 8,
      desc: 'Un monde cristallin aux lacs d’ammoniac : cobalt, lithium, quartz, soufre, roche volcanique et iridium.',
      extDesc: 'Le portail s’agrandit : de nouveaux modules sont commandés.', extBase: 12000, extStep: 1500,
      extMenus: [
        { habitat: 8, lens: 8, superalloy: 30 },
        { ion_engine: 6, dome: 16, qprocessor: 8 },
        { capacitor: 8, fusion_core: 3, cell: 20 },
        { gate_ring: 2, iridium_alloy: 30, lens: 10 },
        { qprocessor: 14, habitat: 8, quartz_glass: 40 },
        { fusion_core: 5, ion_engine: 6, capacitor: 8 }
      ],
      drill: 'k_drill', drillHeavy: 'k_drill_heavy', smelter: 'k_forge', gen: 'k_gen', refRecipe: 'ingot_cobalt',
      machines: ['k_forge', 'k_grower', 'k_workshop', 'k_plasma_oven', 'k_crusher', 'k_synth', 'k_stellar', 'k_chem'],
      ground: [['#363048', '#332d44', '#39334c'], ['#323d4c', '#2f3a49', '#354150']], boulder: '#544a6e', landBase: 2000, sell: 2,
      far: 'L’iridium se trouve loin du Port.',
      port: 'k_port', grid: 'beams', transport: 'tubes', upTech: [null, 'k_up1', 'k_up2'], day: 300 },
    { id: 'sylve', name: 'Sylve', the: 'Sylve', goal: 'Arche', goalOf: 'de l’arche', done: 'Arche partie', phases: SYLVE_PHASES, maxExt: 8,
      desc: 'Un monde vert et sauvage : forêts, lacs, argile, pierre, cuivre, fer des marais et or. Tout s’y fait à la main, par les habitants.',
      extDesc: 'L’arche s’agrandit : de nouveaux ponts sont commandés.', extBase: 20000, extStep: 2500,
      extMenus: [
        { bordage: 10, sail: 6, provisions: 10 },
        { mast: 4, cloth: 30, tools: 20 },
        { instruments: 4, gold_bar: 10, stew: 30 },
        { provisions: 20, bricks_s: 60, bordage: 10 }
      ],
      drill: 's_lumber', drillHeavy: 's_mine', smelter: 's_sawmill', gen: 's_well', refRecipe: 'planks',
      machines: ['s_sawmill', 's_kiln', 's_field', 's_mill', 's_bakery', 's_smokehouse', 's_kitchen', 's_weaver', 's_forge', 's_goldsmith', 's_shipyard'],
      ground: [['#2f4a30', '#2c462d', '#324e33'], ['#3a4a2c', '#374629', '#3d4e2f']], boulder: '#5a6a50', landBase: 4000, sell: 20,
      far: 'L’or se trouve loin du Port.',
      port: 's_port', grid: 'crew', transport: 'walkers', upTech: [null, 's_up1', 's_up2'], day: 0 },
    { id: 'boree', name: 'Borée', the: 'Borée', goal: 'Sonde', goalOf: 'de la sonde', done: 'La sonde a atteint l’océan', phases: BOREE_PHASES, maxExt: Infinity,
      desc: 'Une lune de glace en terrasses : glace bleue, saumure, magnésite, bauxite, graphite, tungstène, et au-delà de la grande crevasse le platine et la glace lourde. Sous la banquise, un océan.',
      extDesc: 'La sonde descend plus profond : de nouveaux modules sont commandés.', extBase: 40000, extStep: 5000,
      extMenus: [
        { m_hull: 4, m_umbilical: 4, aerogel: 30 },
        { m_head: 3, cryo_cpu: 4, deuterium: 20 },
        { m_reactor: 2, sc_coil: 10, pt_grid: 20 },
        { m_sonar: 3, supra: 30, carbide: 30 }
      ],
      drill: 'b_drill', drillHeavy: 'b_drill_heavy', smelter: 'b_calciner', gen: 'b_turbine', refRecipe: 'magnesia',
      machines: ['b_boiler', 'b_evap', 'b_mixer', 'b_calciner', 'b_electro', 'b_reformer', 'b_cell', 'b_neutral', 'b_crusher', 'b_digester', 'b_rolling', 'b_purifier', 'b_h2oven',
        'b_press', 'b_arc', 'b_leach', 'b_wire', 'b_liquefier', 'b_gasmix', 'b_reducer', 'b_autoclave', 'b_cascade', 'b_bench', 'b_hammer', 'b_winder', 'b_assembler'],
      ground: [['#a8bccf', '#a2b6c9', '#aec2d5'], ['#b8c8d8', '#b2c2d2', '#bec8d8']], boulder: '#7a90a8', landBase: 6000, sell: 40,
      far: 'Le platine et la glace lourde se trouvent au-delà de la grande crevasse.',
      port: 'b_port', grid: 'poles', transport: 'slides', upTech: [null, 'b_up1', 'b_up2'], day: 0, relief: true }
  ];
  for (const id in CO.ITEMS) CO.ITEMS[id].price *= CO.PLANETS[CO.ITEMS[id].planet || 0].sell;
  /** Index of the planet being played (0 = Terre). */
  CO.planetIndex = function () { return (CO.state && CO.state.planet) || 0; };
  /** Planet `k` (default: the one being played). */
  CO.planet = function (k) { return CO.PLANETS[k == null ? CO.planetIndex() : k]; };
  /** Does item / building / research `def` belong on planet `k` (default: the current one)? No `planet` = shared. */
  CO.onPlanet = function (def, k) { return def.planet == null || def.planet === (k == null ? CO.planetIndex() : k); };

  // Lists of what exists on each planet, read through CO.ITEM_ORDER, CO.FLUIDS, CO.BUILD_ORDER and CO.PHASES:
  // they always describe the planet being played.
  const CAT_ORDER = ['Transport', 'Glisse', 'Lignes', 'Réseau', 'Colonie', 'Production', 'Chaleur', 'Énergie', 'Fluides', 'Autres'];
  const lists = [];
  function listsOf(k) {
    if (lists[k]) return lists[k];
    const items = Object.keys(CO.ITEMS).filter(function (id) { return (CO.ITEMS[id].planet || 0) === k; });
    const builds = Object.keys(CO.BUILDINGS).filter(function (t) { return !CO.BUILDINGS[t].hidden && CO.onPlanet(CO.BUILDINGS[t], k); });
    builds.sort(function (a, b) { return CAT_ORDER.indexOf(CO.BUILDINGS[a].cat) - CAT_ORDER.indexOf(CO.BUILDINGS[b].cat); });
    return (lists[k] = {
      items: items.filter(function (id) { return !CO.ITEMS[id].fluid; }),
      fluids: items.filter(function (id) { return CO.ITEMS[id].fluid; }),
      builds: builds
    });
  }
  /** Items that travel on belts (fluids excluded), on the current planet. */
  Object.defineProperty(CO, 'ITEM_ORDER', { get: function () { return listsOf(CO.planetIndex()).items; } });
  Object.defineProperty(CO, 'FLUIDS', { get: function () { return listsOf(CO.planetIndex()).fluids; } });
  Object.defineProperty(CO, 'BUILD_ORDER', { get: function () { return listsOf(CO.planetIndex()).builds; } });
  Object.defineProperty(CO, 'PHASES', { get: function () { return CO.planet().phases; } });

  /**
   * Phase `i` of planet `k` (default: current). Beyond the planned phases come growing "extensions"; past
   * the planet's last extension the goal is complete: a phase that asks for nothing (`done`).
   */
  CO.getPhase = function (i, k) {
    const P = CO.planet(k), n0 = P.phases.length;
    if (i < n0) return P.phases[i];
    const n = i - n0 + 1;
    if (n > P.maxExt) return { id: 'done', name: P.done, desc: '', need: {}, reward: 0, done: true };
    const menus = P.extMenus;
    const base = menus[(n - 1) % menus.length], need = {};
    const scale = 1 + Math.floor((n - 1) / menus.length) * 0.6 + (n - 1) * 0.15;
    for (const key in base) need[key] = Math.round(base[key] * scale);
    return { id: 'ext' + n, name: 'Extension n° ' + n, desc: P.extDesc, need: need, reward: P.extBase + n * P.extStep, extension: n };
  };
  /** Phase index at which planet `k`'s goal is complete (Infinity when it never is). */
  CO.goalEnd = function (k) { const P = CO.planet(k); return P.phases.length + P.maxExt; };

  // Building upgrades: level 1 (as built), II and III. Speed (or output) and power use grow with the level;
  // each level costs `cost[l]` times the building's price. Only these kinds can be upgraded.
  CO.UPGRADE = {
    speed: [1, 1.5, 2], power: [1, 1.6, 2.4], cost: [0, 2, 4], tech: [null, 'upgrades1', 'upgrades2'],
    kinds: { drill: true, machine: true, pump: true, generator: true }, names: ['I', 'II', 'III']
  };

  // Orbital program: missions done one after another with rockets launched from a launch pad. `need`: payloads
  // to send; `bonus`: permanent effect once done (machine / drill speed, land price, generator output).
  CO.MISSIONS = [
    { id: 'comsat',  name: 'Satellite de communication', desc: 'Un premier relais en orbite basse.',            need: { satellite: 1 },             bonus: { machine: 0.10 }, text: 'Machines +10 %' },
    { id: 'network', name: 'Constellation',              desc: 'Trois satellites pour couvrir toute la planète.', need: { satellite: 3 },           bonus: { drill: 0.20 },   text: 'Foreuses +20 %' },
    { id: 'moon',    name: 'Sondes lunaires',            desc: 'Cartographier la Lune avant de s’y poser.',       need: { probe: 2 },               bonus: { land: -0.20 },   text: 'Terrains −20 %' },
    { id: 'base',    name: 'Base lunaire',               desc: 'Panneaux, relais et sondes : un avant-poste.',     need: { satellite: 4, probe: 2 }, bonus: { power: 0.20 },   text: 'Générateurs +20 %' },
    { id: 'mars',    name: 'Expédition vers Mars',       desc: 'Le grand voyage : la station devient un port interplanétaire.', need: { satellite: 6, probe: 6 }, bonus: { machine: 0.15, drill: 0.15 }, text: 'Machines et foreuses +15 %' }
  ];
  /** Mission `i`; after the planned ones, endless deep-space missions paid in credits. */
  CO.getMission = function (i) {
    if (i < CO.MISSIONS.length) return CO.MISSIONS[i];
    const n = i - CO.MISSIONS.length + 1;
    return { id: 'deep' + n, name: 'Mission profonde n° ' + n, desc: 'Toujours plus loin dans le système solaire.', deep: n,
      need: { satellite: 2 + Math.floor(n / 2), probe: 2 + Math.floor((n + 1) / 2) }, reward: 50000 * n, text: '+' + (50000 * n).toLocaleString('fr-FR') + ' ¢' };
  };

  CO.START_MONEY = 300;

  // Builders: a placed building is only a site until a worker has flown there from the Port and spent
  // BUILD_TIME seconds on it. The game starts with WORKERS.start of them; more can be hired, each one
  // twice the price of the previous.
  CO.BUILD_TIME = {
    belt: 0.2, belt_fast: 0.3, belt_armored: 0.4, splitter: 0.4, merger: 0.4, overflow: 0.4, underflow: 0.4, junction: 0.3,
    sorter_inv: 0.5, underground_in: 0.4, underground_out: 0.4, chest: 0.4, unloader: 0.6,
    s_road: 0.4, s_paved: 0.6, s_store: 3, s_hut: 4, s_house: 6, s_longhouse: 10, s_lumber: 3, s_quarry: 3, s_claypit: 3, s_mine: 8,
    s_gatherer: 2, s_well: 2, s_pump: 4, s_fisher: 3, s_field: 3, s_sawmill: 4, s_kiln: 5, s_smokehouse: 4, s_mill: 5, s_bakery: 5,
    s_kitchen: 6, s_weaver: 5, s_forge: 6, s_goldsmith: 8, s_shipyard: 20, s_lab: 5, s_market: 3,
    launch_pad: 8, drone_hub: 3, drone_provider: 0.5, drone_requester: 0.5, pole: 0.3, pylon: 0.6, generator: 1.2, solar_plant: 2, steam_plant: 4, refinery: 4, pipe: 0.2, pipe_under: 0.5, pump: 1, oil_well: 2, fluid_tank: 1,
    drill: 0.75, smelter: 1, seller: 1, assembler: 1.5, lab: 1.5, drill_heavy: 2.5, driver: 2.5,
    steelmill: 3, fabricator: 4, spaceyard: 6,
    k_drill: 0.75, k_drill_heavy: 2.5, k_forge: 1, k_grower: 1.5, k_crusher: 1, k_workshop: 1.5, k_plasma_oven: 3, k_synth: 4, k_stellar: 6, k_chem: 4,
    k_gen: 1.2, k_collector: 2, k_turbine: 4, k_extractor: 1, k_well: 2, k_tube: 0.2, k_silo: 1, k_booster: 1.5, k_relay: 2.5, k_accu: 1.5,
    k_lab: 1.5, k_seller: 1, k_prism: 0.3, k_split: 0.5,
    b_slide: 0.2, b_slide_fast: 0.3, b_slide_cov: 0.4, b_slide_ins: 0.5, b_slide_rf: 0.4, b_lift: 0.8, b_noria: 1, b_split: 0.4, b_sort: 0.5, b_over: 0.4,
    b_wsort: 0.5, b_cross: 0.3, b_ramp_in: 0.4, b_ramp_out: 0.4, b_batch: 0.5, b_vault: 0.4, b_grab: 0.6, b_rail: 0.2, b_rail_st: 2.5, b_cable: 3,
    b_airship: 5, b_airship2: 5, b_pneu: 4, b_crawler_hub: 3, b_crawler_send: 0.5, b_crawler_req: 0.5, b_vent: 1.5, b_burner: 1.2, b_flare: 1.5, b_heatpipe: 0.2, b_heatpipe_under: 0.5,
    b_boiler: 1.2, b_turbine: 3, b_pole: 0.3, b_supra_line: 0.8, b_pipe: 0.2, b_pipe_ins: 0.3, b_pipe_under: 0.5, b_screw: 0.8, b_tank: 1, b_brinepump: 1, b_geyser: 2,
    b_drill: 0.75, b_drill_heavy: 1, b_corer: 2, b_evap: 2, b_mixer: 1, b_calciner: 1, b_electro: 3, b_reformer: 3, b_cell: 3, b_neutral: 1.5, b_crusher: 1.5,
    b_digester: 3, b_rolling: 1.5, b_purifier: 1.5, b_h2oven: 3, b_press: 1.5, b_arc: 4, b_leach: 3, b_wire: 1.5, b_liquefier: 4, b_gasmix: 2,
    b_reducer: 2, b_autoclave: 2, b_cascade: 6, b_bench: 2, b_hammer: 2, b_winder: 4, b_assembler: 6, b_lab: 1.5, b_seller: 1, b_dump: 0.5
  };
  CO.WORKERS = { start: 3, max: 12, base: 2500, speed: 8 };   // speed in tiles per second
})(window.CO = window.CO || {});
