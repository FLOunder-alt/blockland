/* Blockland - assets.js
   Config, helpers, block / item / recipe data, procedural textures and icons.
   Classic script: shares one global scope with the other game scripts.
   Load order in index.html: assets.js, world.js, entities.js, main.js */
'use strict';


/* =====================================================================
   CONFIG & HELPERS
   ===================================================================== */
// The world is 220 rows deep. Stone above y 90, deepslate from y 90, abyssal stone from y 142 down to the bedrock (the boundaries wobble a little per column).
// The surface is around y 42, so abyssal stone starts at a depth of about 100 and runs to about 175. Lava lakes fill the caves from y 196.
const DEEP_Y = 90, ABYSS_Y = 142, LAVA_Y = 196, MYTHRIL_N = 18, VOIDITE_N = 9;     // MYTHRIL_N / VOIDITE_N: veins per 1152 columns
const WORLD_SCALE = 25, W = 1152 * WORLD_SCALE, H = 220, SEA = 46;   // 28800 wide: 5x the previous world (height is unchanged)
const OLD_W = 5760;            // width of worlds saved before that. They are widened when loaded (see loadGame)
const DAY_LEN = 480;          // seconds for a full day/night cycle
const STEP = 1 / 60;
const REACH = 5.5;
const SAVE_KEY = 'blockland_save_v4';            // v3 saves are a different size and cannot be loaded
const OLD_SAVE_KEY = 'blockland_save_v4';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = () => Math.random();

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise2(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const vnoise1 = (x, s) => vnoise2(x, 0, s);

/* =====================================================================
   BLOCKS & ITEMS
   ===================================================================== */
const B = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, COAL: 5, IRON: 6, DIAMOND: 7, LOG: 8, LEAVES: 9,
  PLANKS: 10, TABLE: 11, FURNACE: 12, TORCH: 13, SAND: 14, WATER: 15, LAVA: 16, BEDROCK: 17, GLASS: 18,
  FARMLAND: 19, WHEAT0: 20, WHEAT1: 21, WHEAT2: 22, WHEAT3: 23, TNT: 24, BRICK: 25, STONEBRICK: 26, GLOWSTONE: 27,
  WOOL: 28, REDWOOL: 29, BLACKWOOL: 30, SANDSTONE: 31, OBSIDIAN: 32, SAPLING: 33 };
const BLOCKS = [];
function defBlock(id, key, name, o) {
  BLOCKS[id] = Object.assign({ key, name, solid: true, opaque: true, hard: 1, tool: null, tier: 0, light: 0, drop: key, col: '#888', fluid: false, noItem: false }, o);
}
defBlock(0, 'air', 'Air', { solid: false, opaque: false, hard: Infinity, drop: null, noItem: true });
defBlock(1, 'grass', 'Grass Block', { hard: .6, tool: 'shovel', drop: 'dirt', col: '#5d9b3a' });
defBlock(2, 'dirt', 'Dirt', { hard: .5, tool: 'shovel', col: '#86603f' });
defBlock(3, 'stone', 'Stone', { hard: 2.2, tool: 'pick', tier: 1, drop: 'cobble', col: '#7d7d7d' });
defBlock(4, 'cobble', 'Cobblestone', { hard: 2.4, tool: 'pick', tier: 1, col: '#6e6e6e' });
defBlock(5, 'coal_ore', 'Coal Ore', { hard: 3, tool: 'pick', tier: 1, drop: 'coal', col: '#4a4a4a' });
defBlock(6, 'iron_ore', 'Iron Ore', { hard: 4, tool: 'pick', tier: 2, col: '#c9a68a' });
defBlock(7, 'diamond_ore', 'Diamond Ore', { hard: 4.5, tool: 'pick', tier: 3, drop: 'diamond', col: '#4fe0da' });
defBlock(8, 'log', 'Oak Log', { hard: 1.6, tool: 'axe', col: '#664e30' });
defBlock(9, 'leaves', 'Leaves', { hard: .2, opaque: false, drop: null, col: '#34782a' });
defBlock(10, 'planks', 'Oak Planks', { hard: 1.2, tool: 'axe', col: '#b28c54' });
defBlock(11, 'table', 'Crafting Table', { hard: 1.6, tool: 'axe', col: '#8a5d2e' });
defBlock(12, 'furnace', 'Furnace', { hard: 3, tool: 'pick', tier: 1, col: '#777' });
defBlock(13, 'torch', 'Torch', { solid: false, opaque: false, hard: .05, light: 14, col: '#ffb43c' });
defBlock(14, 'sand', 'Sand', { hard: .5, tool: 'shovel', col: '#dccd8c' });
defBlock(15, 'water', 'Water', { solid: false, opaque: false, hard: Infinity, drop: null, fluid: true, col: '#3064d2', noItem: true });
defBlock(16, 'lava', 'Lava', { solid: false, opaque: false, hard: Infinity, drop: null, fluid: true, light: 12, col: '#f06414', noItem: true });
defBlock(17, 'bedrock', 'Bedrock', { hard: Infinity, drop: null, col: '#333', noItem: true });
defBlock(18, 'glass', 'Glass', { hard: .35, opaque: false, drop: null, col: '#bfe6ff' });
defBlock(19, 'farmland', 'Farmland', { hard: .6, tool: 'shovel', drop: 'dirt', col: '#5a3a22', noItem: true });
defBlock(20, 'wheat_0', 'Wheat Seedling', { solid: false, opaque: false, hard: .05, drop: 'seeds', col: '#5aa83a', noItem: true });
defBlock(21, 'wheat_1', 'Young Wheat', { solid: false, opaque: false, hard: .05, drop: 'seeds', col: '#7ab83a', noItem: true });
defBlock(22, 'wheat_2', 'Growing Wheat', { solid: false, opaque: false, hard: .05, drop: 'seeds', col: '#a8b83a', noItem: true });
defBlock(23, 'wheat_3', 'Ripe Wheat', { solid: false, opaque: false, hard: .05, drop: 'wheat', col: '#d9b84a', noItem: true });
defBlock(24, 'tnt', 'TNT', { hard: .1, col: '#c83a2a' });
defBlock(25, 'brick', 'Bricks', { hard: 2, tool: 'pick', tier: 1, col: '#a5483a' });
defBlock(26, 'stone_brick', 'Stone Bricks', { hard: 2, tool: 'pick', tier: 1, col: '#8a8a8a' });
defBlock(27, 'glowstone', 'Glowstone', { hard: .6, light: 14, col: '#f0c85a' });
defBlock(28, 'wool', 'White Wool', { hard: .6, col: '#ececec' });
defBlock(29, 'red_wool', 'Red Wool', { hard: .6, col: '#be2a2a' });
defBlock(30, 'black_wool', 'Black Wool', { hard: .6, col: '#262626' });
defBlock(31, 'sandstone', 'Sandstone', { hard: 1, tool: 'pick', tier: 1, col: '#d6c48c' });
defBlock(32, 'obsidian', 'Obsidian', { hard: 11, tool: 'pick', tier: 4, col: '#2a1a44' });
defBlock(33, 'sapling', 'Oak Sapling', { solid: false, opaque: false, hard: .05, col: '#3f8f32' });

// key|name|style|colour|hardness|tool|tier
const EXTRA = `snow_grass|Snowy Grass|t|#eef6ff|.6|shovel
snow|Snow Block|n|#f2f8ff|.4|shovel
ice|Ice|n|#a8d8f8|.5|pick
cactus|Cactus|g|#3f8a35|.6
jungle_grass|Jungle Grass|t|#2f9e2f|.6|shovel
jungle_log|Jungle Log|g|#6a5020|1.8|axe
jungle_leaves|Jungle Leaves|l|#1f7a24|.2
spruce_log|Spruce Log|g|#4a3526|1.7|axe
spruce_leaves|Spruce Leaves|l|#2c5a48|.2
mycelium|Mycelium|t|#8a6f99|.6|shovel
mush_stem|Mushroom Stem|g|#d8cfb8|.8|axe
red_cap|Red Mushroom Block|n|#c4302b|.6|axe
brown_cap|Brown Mushroom Block|n|#8a6140|.6|axe
basalt|Basalt|g|#55525c|2|pick|1
magma|Magma Block|n|#d8501a|1.5|pick|1
deepslate|Deepslate|n|#4b4b55|3|pick|1
marble|Marble|n|#e4e0da|2|pick|1
granite|Granite|n|#a86f5c|2|pick|1
copper_ore|Copper Ore|o|#e0804a|3|pick|1
gold_ore|Gold Ore|o|#ffd83a|4|pick|3
ruby_ore|Ruby Ore|o|#ff2a55|4.5|pick|3
emerald_ore|Emerald Ore|o|#22e070|4.5|pick|3
sunstone_ore|Sunstone Ore|o|#ffae20|4|pick|3
mythril_ore|Mythril Ore|o|#9ad0ff|6|pick|4
voidite_ore|Voidite Ore|o|#c040ff|8|pick|5
coal_block|Coal Block|m|#2a2a2a|3|pick|1
copper_block|Copper Block|m|#d0744a|3|pick|1
iron_block|Iron Block|m|#d8d8d8|4|pick|2
gold_block|Gold Block|m|#f4cc34|3|pick|3
diamond_block|Diamond Block|m|#56dcd6|5|pick|3
ruby_block|Ruby Block|m|#d8224a|5|pick|3
emerald_block|Emerald Block|m|#1cbc60|5|pick|3
mythril_block|Mythril Block|m|#8abcf0|6|pick|4
voidite_block|Voidite Block|m|#7a28b0|8|pick|5
spruce_planks|Spruce Planks|p|#7a5a38|1.2|axe
jungle_planks|Jungle Planks|p|#b87a5a|1.2|axe
mossy_cobble|Mossy Cobblestone|n|#5f7a55|2.4|pick|1
smooth_stone|Smooth Stone|m|#9a9a9a|2|pick|1
marble_brick|Marble Bricks|b|#e4e0da|2|pick|1
granite_brick|Granite Bricks|b|#a86f5c|2|pick|1
basalt_brick|Basalt Bricks|b|#55525c|2|pick|1
deep_brick|Deepslate Bricks|b|#4b4b55|3|pick|1
ice_brick|Ice Bricks|b|#a8d8f8|.8|pick
snow_brick|Snow Bricks|b|#e8f0fa|.8|pick
sun_lamp|Sunstone Lamp|m|#ffd060|.8
slime_block|Slime Block|m|#6ad060|.5
blue_wool|Blue Wool|n|#2f5fc8|.6
green_wool|Green Wool|n|#3c8a34|.6
yellow_wool|Yellow Wool|n|#e8c830|.6
orange_wool|Orange Wool|n|#e07a22|.6
purple_wool|Purple Wool|n|#8a3ab8|.6`.split('\n').map((line, i) => {
  const [key, name, style, col, hard, tool, tier] = line.split('|'), id = 34 + i;
  const o = { hard: +hard, tool: tool || null, tier: +tier || 0, col };
  if (style === 'l') { o.opaque = false; o.drop = null; }
  if (['ruby_ore', 'emerald_ore', 'sunstone_ore', 'voidite_ore'].includes(key)) o.drop = key.slice(0, -4);
  o.light = { sun_lamp: 15, sunstone_ore: 8, magma: 9, voidite_ore: 4 }[key] || 0;
  defBlock(id, key, name, o); B[key.toUpperCase()] = id;
  return [id, style, col];
});

defBlock(BLOCKS.length, 'chest', 'Oak Chest', { hard: 1.6, tool: 'axe', col: '#a8742e' }); B.CHEST = BLOCKS.length - 1;
// ---- appended after the chest so older saves keep their block ids
for (const [k, n, col] of [['spruce_table', 'Spruce Crafting Table', '#7a5a38'], ['jungle_table', 'Jungle Crafting Table', '#b87a5a']]) {
  defBlock(BLOCKS.length, k, n, { hard: 1.6, tool: 'axe', col }); B[k.toUpperCase()] = BLOCKS.length - 1;
}
// key, name, blanket colour, wool needed to craft it
const BEDCOLS = [['white', 'White', '#ececec', 'wool'], ['red', 'Red', '#c0392b', 'red_wool'], ['black', 'Black', '#3a3a46', 'black_wool'], ['blue', 'Blue', '#2f5fc8', 'blue_wool'],
  ['green', 'Green', '#3c8a34', 'green_wool'], ['yellow', 'Yellow', '#e8c830', 'yellow_wool'], ['orange', 'Orange', '#e07a22', 'orange_wool'], ['purple', 'Purple', '#8a3ab8', 'purple_wool']];
for (const [k, n, col] of BEDCOLS) for (const part of ['head', 'foot']) {
  defBlock(BLOCKS.length, 'bed_' + k + '_' + part, n + ' Bed', { solid: false, opaque: false, hard: .4, tool: 'axe', col, noItem: true, drop: 'bed_' + k });
  B['BED_' + k.toUpperCase() + '_' + part.toUpperCase()] = BLOCKS.length - 1;
}
// doors: every wood gets 6 blocks. cb/ct = closed bottom/top (solid). ob/ot = open bottom/top, swung to the left (L) or right (R) edge of the tile.
const DOORWOODS = [['oak', 'Oak', '#b28c54', 'planks'], ['spruce', 'Spruce', '#7a5a38', 'spruce_planks'], ['jungle', 'Jungle', '#b87a5a', 'jungle_planks']];
const DOORIDS = {};
function defDoorBlocks(k, n, col) {
  const o = DOORIDS[k] = { ob: {}, ot: {} };
  const mk = (suffix, solid) => { defBlock(BLOCKS.length, 'door_' + k + suffix, n + ' Door', { solid, opaque: solid, hard: 1.2, tool: 'axe', col, noItem: true, drop: 'door_' + k }); return BLOCKS.length - 1; };
  o.cb = mk('_cb', true); o.ct = mk('_ct', true); o.ob.L = mk('_obl', false); o.ob.R = mk('_obr', false); o.ot.L = mk('_otl', false); o.ot.R = mk('_otr', false);
}
for (const [k, n, col] of DOORWOODS) defDoorBlocks(k, n, col);
defBlock(BLOCKS.length, 'ladder', 'Ladder', { solid: false, opaque: false, hard: .4, tool: 'axe', col: '#a06a34' }); B.LADDER = BLOCKS.length - 1;
// ---- v3.1: everything below is appended after the ladder so older saves keep their block ids
// deepslate versions of the ores (same drops, light and hardness as the stone version; world generation picks them inside deepslate)
const DEEPORE = {};
for (const base of ['COAL', 'IRON', 'DIAMOND', 'COPPER_ORE', 'GOLD_ORE', 'EMERALD_ORE', 'SUNSTONE_ORE', 'RUBY_ORE', 'MYTHRIL_ORE', 'VOIDITE_ORE']) {
  const bb = BLOCKS[B[base]], id = BLOCKS.length;
  defBlock(id, 'deep_' + bb.key, 'Deepslate ' + bb.name, { hard: bb.hard, tool: 'pick', tier: bb.tier, light: bb.light, drop: bb.drop, col: bb.col, noItem: true });
  B['DEEP_' + base] = id; DEEPORE[B[base]] = id;
}
// cave formations. DECO: 1 = hangs from the block above, 2 = stands on the block below. They are walk-through, and break when their support goes.
const DECO = new Uint8Array(256), DRIP = [];       // DRIP[0] = stone set, DRIP[1] = deepslate set, each { tipC, baseC, tipF, baseF } (C = ceiling, F = floor)
for (const [pre, nm, col] of [['', '', '#8a8a8a'], ['deep_', 'Deepslate ', '#55555f']]) {
  const set = {};
  for (const [slot, key, name, kind] of [['tipC', 'stalactite', 'Stalactite', 1], ['baseC', 'stalactite_base', 'Stalactite', 1], ['tipF', 'stalagmite', 'Stalagmite', 2], ['baseF', 'stalagmite_base', 'Stalagmite', 2]]) {
    const id = BLOCKS.length;
    defBlock(id, pre + key, nm + name, { solid: false, opaque: false, hard: .8, tool: 'pick', tier: 1, drop: 'cobble', col, noItem: true });
    set[slot] = id; DECO[id] = kind; B[(pre + key).toUpperCase()] = id;
  }
  DRIP.push(set);
}
// swamp biome
for (const [key, name, o] of [
  ['swamp_grass', 'Swamp Grass', { hard: .6, tool: 'shovel', drop: 'dirt', col: '#566b32' }],
  ['mud', 'Mud', { hard: .5, tool: 'shovel', col: '#4a3a2e' }],
  ['swamp_leaves', 'Mangrove Leaves', { hard: .2, opaque: false, drop: null, col: '#3a5a28' }],
  ['reed', 'Reeds', { solid: false, opaque: false, hard: .05, drop: 'reed', col: '#6a8a3a', noItem: true }],
  ['reed_top', 'Cattails', { solid: false, opaque: false, hard: .05, drop: 'cattail', col: '#6a8a3a', noItem: true }]]) {
  defBlock(BLOCKS.length, key, name, o); B[key.toUpperCase()] = BLOCKS.length - 1;
}
// mushrooms (appended last so older saves keep their block ids): small plants that grow into giant mushrooms at night
for (const [key, name, col] of [['red_mushroom', 'Red Mushroom', '#d8302a'], ['brown_mushroom', 'Brown Mushroom', '#9a6a44']]) {
  defBlock(BLOCKS.length, key, name, { solid: false, opaque: false, hard: .05, col }); B[key.toUpperCase()] = BLOCKS.length - 1;
}
// the abyssal layer under the deepslate: its own stone, an ore variant of every ore, and cave formations
defBlock(BLOCKS.length, 'abyssal_stone', 'Abyssal Stone', { hard: 4, tool: 'pick', tier: 2, col: '#2c2838' }); B.ABYSSAL_STONE = BLOCKS.length - 1;
const ABYSSORE = {};
for (const base of ['COAL', 'IRON', 'DIAMOND', 'COPPER_ORE', 'GOLD_ORE', 'EMERALD_ORE', 'SUNSTONE_ORE', 'RUBY_ORE', 'MYTHRIL_ORE', 'VOIDITE_ORE']) {
  const bb = BLOCKS[B[base]], id = BLOCKS.length;
  defBlock(id, 'abyssal_' + bb.key, 'Abyssal ' + bb.name, { hard: bb.hard, tool: 'pick', tier: bb.tier, light: bb.light, drop: bb.drop, col: bb.col, noItem: true });
  B['ABYSS_' + base] = id; ABYSSORE[B[base]] = id;
}
{
  const set = {};
  for (const [slot, key, name, kind] of [['tipC', 'stalactite', 'Stalactite', 1], ['baseC', 'stalactite_base', 'Stalactite', 1], ['tipF', 'stalagmite', 'Stalagmite', 2], ['baseF', 'stalagmite_base', 'Stalagmite', 2]]) {
    const id = BLOCKS.length;
    defBlock(id, 'abyssal_' + key, 'Abyssal ' + name, { solid: false, opaque: false, hard: .8, tool: 'pick', tier: 1, drop: 'cobble', col: '#3a3446', noItem: true });
    set[slot] = id; DECO[id] = kind; B[('abyssal_' + key).toUpperCase()] = id;
  }
  DRIP.push(set);   // DRIP[2] = abyssal set
}
// mangrove wood (internal keys are still swamp_*): the mangrove trees of the swamp now grow mangrove logs. Appended after everything else so older saves keep their block ids.
for (const [key, name, o] of [
  ['swamp_log', 'Mangrove Log', { hard: 1.7, tool: 'axe', col: '#5a3d33' }],
  ['swamp_planks', 'Mangrove Planks', { hard: 1.2, tool: 'axe', col: '#8a4640' }],
  ['swamp_table', 'Mangrove Crafting Table', { hard: 1.6, tool: 'axe', col: '#8a4640' }]]) {
  defBlock(BLOCKS.length, key, name, o); B[key.toUpperCase()] = BLOCKS.length - 1;
}
DOORWOODS.push(['swamp', 'Mangrove', '#8a4640', 'swamp_planks']); defDoorBlocks('swamp', 'Mangrove', '#8a4640');
defBlock(BLOCKS.length, 'creation_altar', 'Creation Altar', { opaque: false, hard: 5, tool: 'pick', tier: 1, light: 9, col: '#8a3ad0' }); B.CREATION_ALTAR = BLOCKS.length - 1;
DECO[B.REED] = DECO[B.REED_TOP] = 2;
const CORALS = [];
for (const [key, name, col] of [['pink_coral', 'Pink Coral Block', '#e0508c'], ['orange_coral', 'Orange Coral Block', '#ee7c1c'], ['purple_coral', 'Purple Coral Block', '#8a42c4'], ['brain_coral', 'Brain Coral Block', '#d8b838']]) {
  const id = BLOCKS.length; defBlock(id, key, name, { hard: .8, tool: 'pick', col });
  B[key.toUpperCase()] = id; CORALS.push(id);
}
for (const [key, name, o] of [
  ['scorched_log', 'Scorched Log', { hard: 1.7, tool: 'axe', col: '#262022' }],
  ['scorched_planks', 'Scorched Planks', { hard: 1.2, tool: 'axe', col: '#3a3032' }],
  ['scorched_table', 'Scorched Crafting Table', { hard: 1.6, tool: 'axe', col: '#3a3032' }]]) {
  defBlock(BLOCKS.length, key, name, o); B[key.toUpperCase()] = BLOCKS.length - 1;
}
DOORWOODS.push(['scorched', 'Scorched', '#3a3032', 'scorched_planks']); defDoorBlocks('scorched', 'Scorched', '#3a3032');
const BASALTORE = {};      // basalt-backed versions of the ores, for the ash biome
for (const base of ['COAL', 'IRON', 'DIAMOND', 'COPPER_ORE', 'GOLD_ORE', 'EMERALD_ORE', 'SUNSTONE_ORE', 'RUBY_ORE', 'MYTHRIL_ORE', 'VOIDITE_ORE']) {
  const bb = BLOCKS[B[base]], id = BLOCKS.length;
  defBlock(id, 'basalt_' + bb.key, 'Basalt ' + bb.name, { hard: bb.hard, tool: 'pick', tier: bb.tier, light: bb.light, drop: bb.drop, col: bb.col, noItem: true });
  BASALTORE[B[base]] = id;
}
for (const s of DRIP) {      // stalagmites are collectable: both pieces drop the stalagmite item
  const tip = BLOCKS[s.tipF]; tip.noItem = false; tip.drop = BLOCKS[s.baseF].drop = tip.key;
}
defBlock(BLOCKS.length, 'dead_bush', 'Dead Bush', { solid: false, opaque: false, hard: .05, drop: 'stick', col: '#8a6a3a' }); B.DEAD_BUSH = BLOCKS.length - 1; DECO[B.DEAD_BUSH] = 2;
const SNOWL = [];      // snow tiles, 1 to 3 layers high; a 4th makes a Snow Block
for (let n = 1; n < 4; n++) { const id = BLOCKS.length; defBlock(id, n > 1 ? 'snow_tile_' + n : 'snow_tile', 'Snow Tile', { solid: false, opaque: false, hard: .1 * n, tool: 'shovel', drop: 'snow_tile', col: '#f2f8ff', noItem: n > 1 }); SNOWL.push(id); DECO[id] = 2; }
defBlock(BLOCKS.length, 'fungal_slime_block', 'Fungal Slime Block', { hard: .5, col: '#9a5ac8' });
for (const [key, name, o] of [
  ['seaweed', 'Seaweed', { solid: false, opaque: false, hard: .05, col: '#2f9a5a' }],
  ['kelp', 'Kelp', { solid: false, opaque: false, hard: .05, col: '#5c8a2a' }],
  ['palm_log', 'Palm Log', { hard: 1.7, tool: 'axe', col: '#9a7a4a' }],
  ['palm_leaves', 'Palm Leaves', { hard: .2, opaque: false, drop: null, col: '#4fa83a' }],
  ['palm_planks', 'Palm Planks', { hard: 1.2, tool: 'axe', col: '#d8b878' }],
  ['palm_table', 'Palm Crafting Table', { hard: 1.6, tool: 'axe', col: '#c8a868' }],
  ['melon', 'Melon', { hard: 1, tool: 'axe', drop: 'melon_slice', col: '#5aa83a' }],
  ['cocoa_pod', 'Cocoa Pod', { solid: false, opaque: false, hard: .2, drop: 'cocoa_beans', col: '#b8702a', noItem: true }],
  ['banana_bunch', 'Banana Bunch', { solid: false, opaque: false, hard: .1, drop: 'banana', col: '#f4d030', noItem: true }]]) {
  defBlock(BLOCKS.length, key, name, o); B[key.toUpperCase()] = BLOCKS.length - 1;
}
DOORWOODS.push(['palm', 'Palm', '#d8b878', 'palm_planks']); defDoorBlocks('palm', 'Palm', '#d8b878');
const WET = new Uint8Array(256); WET[B.KELP] = WET[B.SEAWEED] = 1;      // water plants
DECO[B.KELP] = DECO[B.SEAWEED] = 2; DECO[B.BANANA_BUNCH] = 1;
for (const [key, name, o] of [['banana_shoot', 'Banana Shoot', { drop: 'banana' }], ['banana_stem', 'Banana Stem', { drop: null }], ['melon_sprout', 'Melon Sprout', { drop: 'melon_slice' }],
  ['cocoa_young', 'Young Cocoa', { drop: 'cocoa_beans' }], ['palm_sapling', 'Palm Sapling', { drop: 'palm_sapling', noItem: false }]]) {
  defBlock(BLOCKS.length, key, name, Object.assign({ solid: false, opaque: false, hard: .05, col: '#52ac3c', noItem: true }, o)); B[key.toUpperCase()] = BLOCKS.length - 1;
}
DECO[B.BANANA_SHOOT] = DECO[B.BANANA_STEM] = DECO[B.MELON_SPROUT] = DECO[B.PALM_SAPLING] = 2; BLOCKS[B.DEAD_BUSH].drop = 'dead_bush';
defBlock(BLOCKS.length, 'void_block', 'Void Block', { hard: 8, tool: 'pick', col: '#2a0c48' }); B.VOID_BLOCK = BLOCKS.length - 1;
defBlock(BLOCKS.length, 'omni_tnt', 'OmniTNT', { hard: .5, col: '#7a28b0' }); B.OMNI_TNT = BLOCKS.length - 1;
const SOLID = new Uint8Array(256), OPQ = new Uint8Array(256), FLUID = new Uint8Array(256), LIGHTV = new Uint8Array(256), PLANT = new Uint8Array(256);
BLOCKS.forEach((b, i) => { SOLID[i] = b.solid ? 1 : 0; OPQ[i] = b.opaque ? 1 : 0; FLUID[i] = b.fluid ? 1 : 0; LIGHTV[i] = b.light; });
PLANT[B.WHEAT0] = PLANT[B.WHEAT1] = PLANT[B.WHEAT2] = PLANT[B.WHEAT3] = PLANT[B.SAPLING] = PLANT[B.BANANA_SHOOT] = PLANT[B.BANANA_STEM] = PLANT[B.MELON_SPROUT] = PLANT[B.COCOA_YOUNG] = PLANT[B.PALM_SAPLING] = PLANT[B.REED] = PLANT[B.RED_MUSHROOM] = PLANT[B.BROWN_MUSHROOM] = 1;
const MUSHSOIL = new Uint8Array(256);   // blocks a mushroom can be planted on (and grows on)
for (const k of ['GRASS', 'DIRT', 'MYCELIUM', 'MUD', 'SWAMP_GRASS', 'JUNGLE_GRASS', 'SNOW_GRASS']) MUSHSOIL[B[k]] = 1;
const IS_TABLE = new Uint8Array(256), BEDPART = new Uint8Array(256);   // BEDPART: 1 = head (left half), 2 = foot (right half)
IS_TABLE[B.TABLE] = IS_TABLE[B.SPRUCE_TABLE] = IS_TABLE[B.JUNGLE_TABLE] = IS_TABLE[B.SWAMP_TABLE] = IS_TABLE[B.SCORCHED_TABLE] = IS_TABLE[B.PALM_TABLE] = 1;
for (const bc of BEDCOLS) { BEDPART[B['BED_' + bc[0].toUpperCase() + '_HEAD']] = 1; BEDPART[B['BED_' + bc[0].toUpperCase() + '_FOOT']] = 2; }
const DOORPART = new Uint8Array(256), DOORINFO = [];   // DOORPART: 1 = bottom half, 2 = top half
for (const [k] of DOORWOODS) {
  const o = DOORIDS[k];
  DOORPART[o.cb] = 1; DOORPART[o.ct] = 2; DOORINFO[o.cb] = { k, part: 1, open: false }; DOORINFO[o.ct] = { k, part: 2, open: false };
  for (const s of ['L', 'R']) { DOORPART[o.ob[s]] = 1; DOORPART[o.ot[s]] = 2; DOORINFO[o.ob[s]] = { k, part: 1, open: true, side: s }; DOORINFO[o.ot[s]] = { k, part: 2, open: true, side: s }; }
}

const TRAPDOOR = new Uint8Array(256), TRAPIDS = {};   // TRAPDOOR: 1 = closed, 2 = open
const TD_TOP = 1, TD_RIGHT = 2, TD_THICK = 3 / 16;      // a trapdoor's flv byte: which half it sits in, which side it hinges on

const ITEMS = {};
BLOCKS.forEach((b, id) => { if (id && !b.noItem) ITEMS[b.key] = { name: b.name, block: id }; });
function defItem(key, name, o) { ITEMS[key] = Object.assign({ name }, o); }
defItem('stick', 'Stick', {});
defItem('coal', 'Coal', {});
defItem('iron_ingot', 'Iron Ingot', {});
defItem('diamond', 'Diamond', {});
defItem('pork_raw', 'Raw Porkchop', { food: 3 });
defItem('pork_cooked', 'Cooked Porkchop', { food: 8 });
defItem('apple', 'Apple', { food: 4 });
defItem('chicken_raw', 'Raw Chicken', { food: 2 });
defItem('chicken_cooked', 'Cooked Chicken', { food: 6 });
defItem('bread', 'Bread', { food: 5 });
defItem('wheat', 'Wheat', {});
defItem('seeds', 'Wheat Seeds', { plant: B.WHEAT0 });
defItem('feather', 'Feather', {});
defItem('string', 'String', {});
defItem('gunpowder', 'Gunpowder', {});
defItem('arrow', 'Arrow', {});
defItem('bow', 'Bow', { bow: true, stack: 1 });
defItem('bucket', 'Bucket', { bucket: true, stack: 1 });
defItem('water_bucket', 'Water Bucket', { bucket: true, stack: 1 });
defItem('lava_bucket', 'Lava Bucket', { bucket: true, stack: 1 });
defItem('lighter', 'Flint & Steel', { stack: 1 });
const boatKey = w => w && w !== 'oak' ? 'boat_' + w : 'boat';     // oak keeps the old key, so existing boats still work
for (const [wood, n, col] of DOORWOODS) defItem(boatKey(wood), n + ' Boat', { boat: true, wood, col, stack: 1, desc: 'Place it on water. Right-click to climb in, A / D to row, W or Space to hop out. Hit it to pick it up. It glides on ice.' });
for (const [k, n, shape, col, food] of [
  ['copper_ingot', 'Copper Ingot', 'ingot', '#e0804a'], ['gold_ingot', 'Gold Ingot', 'ingot', '#ffd83a'], ['mythril_ingot', 'Mythril Ingot', 'ingot', '#9ad0ff'],
  ['ruby', 'Ruby', 'gem', '#ff2a55'], ['emerald', 'Emerald', 'gem', '#22e070'], ['sunstone', 'Sunstone', 'gem', '#ffae20'], ['voidite', 'Voidite', 'gem', '#c040ff'],
  ['slime_ball', 'Slime Ball', 'gem', '#6ad060'], ['beef_raw', 'Raw Beef', 'meat', '#c4444e', 3], ['beef_cooked', 'Steak', 'meat', '#7a4020', 9],
  ['mutton_raw', 'Raw Mutton', 'meat', '#d8707a', 3], ['mutton_cooked', 'Cooked Mutton', 'meat', '#96562c', 7], ['golden_apple', 'Golden Apple', null, '#ffd83a', 20],
  ['camel_meat_raw', 'Raw Camel Meat', 'meat', '#c98a6a', 3], ['camel_meat_cooked', 'Roast Camel', 'meat', '#8a4a22', 9]
]) defItem(k, n, { shape, col, food });
// ---- unique mob drops
defItem('leather', 'Leather', { desc: 'Tanned hide from cows. Craft it into leather armor.' });
defItem('rotten_flesh', 'Rotten Flesh', { food: 2, desc: 'Dropped by zombies. Edible, but barely.' });
defItem('bone', 'Bone', { desc: 'Dropped by skeletons. Grind it into bone meal.' });
defItem('bone_meal', 'Bone Meal', { bonemeal: true, desc: 'Right-click crops or saplings to make them grow.' });
defItem('egg', 'Egg', { food: 1, desc: 'Laid by chickens. Cook it in a furnace.' });
defItem('fried_egg', 'Fried Egg', { food: 5 });
defItem('fish_raw', 'Raw Fish', { food: 2, desc: 'Caught from fish, sharks and penguins.' });
defItem('fish_cooked', 'Cooked Fish', { food: 6 });
defItem('reed', 'Swamp Reed', { plant: B.REED, desc: 'Cut from the reeds of the swamp. Twist 2 together into String.' });
defItem('cattail', 'Cattail', { food: 3, desc: 'The brown head of a swamp cattail. Edible raw. Roast it in a furnace for more.' });
defItem('cattail_roasted', 'Roasted Cattail', { food: 8 });
defItem('frog_leg', 'Frog Leg', { food: 2, desc: 'Dropped by frogs.' });
defItem('frog_leg_cooked', 'Fried Frog Leg', { food: 5 });
defItem('bandage', 'Bandage', { heal: 6, desc: 'Wrapped by mummies. Right-click to heal 3 hearts.' });
defItem('shark_tooth', 'Shark Tooth', { desc: 'Razor sharp. Makes 6 arrows with a stick.' });
defItem('ember_core', 'Ember Core', { desc: 'Dropped by imps. Makes 8 torches or magma blocks.' });
defItem('scorched_chitin', 'Scorched Chitin', { desc: 'A cracked shell plate dropped by Scorched Beetles.' });
defItem('bat_wing', 'Bat Wing', { desc: 'Dropped by bats. Works as arrow fletching.' });
defItem('void_pearl', 'Void Pearl', { pearl: true, stack: 16, desc: 'Dropped by stalkers. Right-click to warp to your bed or the world spawn.' });
for (const [k, n, col] of BEDCOLS) defItem('bed_' + k, n + ' Bed', { bed: true, col, headId: B['BED_' + k.toUpperCase() + '_HEAD'], footId: B['BED_' + k.toUpperCase() + '_FOOT'],
  desc: 'Place on flat ground. Right-click it at night to sleep and set your respawn point.' });
for (const [k, n, col] of DOORWOODS) defItem('door_' + k, n + ' Door', { door: true, wood: k, col, desc: 'Place on solid ground. Right-click to open or close it. A closed door blocks mobs.' });
ITEMS.creation_altar.desc = 'An ancient workbench. Place it and right-click it to brew potions.';
// ---- status effects: dur in seconds, col = HUD colour, bad = harmful. art is the 8x8 HUD glyph ('#' = col, '+' = white)
const EFFECTS = {
  burnt:       { name: 'Burnt', dur: 5, col: '#ff7a1a', bad: true, art: ['...#....', '...##...', '..###.#.', '.####.#.', '.##+###.', '##+++##.', '##+++##.', '.#####..'] },
  frost:       { name: 'Frost', dur: 6, col: '#8fd8ff', bad: true, art: ['...##...', '.#.##.#.', '..####..', '###++###', '###++###', '..####..', '.#.##.#.', '...##...'] },
  poison:      { name: 'Poison', dur: 8, col: '#7ed63a', bad: true, art: ['..####..', '.######.', '##.##.##', '##.##.##', '########', '.##..##.', '..####..', '..#..#..'] },
  hunger:      { name: 'Hunger', dur: 15, col: '#c0a040', bad: true, art: ['.####...', '######..', '##++##..', '######..', '.#####..', '....++..', '.....+++', '.....+.+'] },
  waterBreath: { name: 'Water Breathing', dur: 60, col: '#3fa8ff', art: ['.....##.', '....#++#', '.....##.', '..##....', '.#++#...', '#+###...', '.###..#.', '..#.....'] },
  drowning:    { name: 'Drowning', dur: 5, col: '#4a6ad8', bad: true, art: ['...#....', '...##...', '..####..', '.######.', '##.##.##', '###..###', '.##..##.', '..####..'] },
  fireRes:     { name: 'Fire Resistance', dur: 60, col: '#ffb030', art: ['########', '##++++##', '##+##+##', '##+##+##', '.#++++#.', '.##++##.', '..####..', '...##...'] },
  strength:    { name: 'Strength', dur: 30, col: '#e0404a', art: ['......++', '.....+++', '....+++.', '#..+++..', '.#+++...', '..##....', '.##.#...', '##...#..'] },
  weakness:    { name: 'Weakness', dur: 8, col: '#9a9aa8', bad: true, art: ['......++', '.....+++', '....+...', '......+.', '#..++...', '.##+....', '.###....', '##..#...'] },
  slowFall:    { name: 'Slow Falling', dur: 15, col: '#e8e8f4', art: ['......##', '....####', '...###+#', '..###+##', '.##+###.', '.#+###..', '.+##....', '+.......'] },
  heavyFall:   { name: 'Heavy Falling', dur: 5, col: '#b04ad8', bad: true, art: ['..####..', '..####..', '..####..', '..####..', '########', '.######.', '..####..', '...##...'] }
};
for (const [k, n, col, fx, how] of [
  ['potion_water_breathing', 'Water Breathing Potion', '#3fa8ff', 'waterBreath', 'Your air drains at half speed.'],
  ['potion_fire_resistance', 'Fire Resistance Potion', '#ffa020', 'fireRes', 'No fire damage and no Burnt. Puts out an existing burn.'],
  ['potion_strength', 'Strength Potion', '#e0303a', 'strength', 'Deal double damage.'],
  ['potion_slow_falling', 'Slow Falling Potion', '#e8e8f4', 'slowFall', 'Fall at half speed and take no fall damage.']
]) defItem(k, n, { potion: fx, col, stack: 16, desc: 'Right-click to drink. ' + how + ' Lasts ' + EFFECTS[fx].dur + ' seconds.' });
defItem('gator_scale', 'Alligator Scale', { desc: 'A thick plate dropped by Alligators. Used to brew Strength Potions.' });
defItem('vulture_feather', 'Vulture Feather', { desc: 'A dark quill dropped by the Vulture King. Used to brew Slow Falling Potions.' });
// boss calls: used up to summon a boss in its own biome (see useCall in entities.js). call = the mob it summons
for (const [k, n, call, col, where, who] of [
  ['alligator_call', 'Alligator Call', 'alligator', '#5f8f32', 'a swamp', 'an Alligator'],
  ['shark_call', 'Shark Call', 'shark', '#4f86b8', 'an ocean', 'a Shark'],
  ['vulture_call', 'Vulture Call', 'vulture', '#7a4a9a', 'a desert', 'the Vulture King'],
  ['yeti_call', 'Yeti Call', 'yeti', '#d4ecfa', 'the snow', 'a Yeti'],
  ['imp_call', 'Imp Call', 'imp', '#d8481c', 'the ash lands', 'a Hellfire Imp']
]) defItem(k, n, { call, col, stack: 16, desc: 'Right-click in ' + where + ' to summon ' + who + '. Used up when it works.' });
ITEMS.ladder.desc = 'Needs a block beside, above or below it. Hold W to climb up, S to climb down, Space to jump off.';
// key, name, pickaxe level, mining speed, pickaxe damage, sword damage, colour: weakest to strongest
const TIERS = [
  ['wood', 'Wooden', 1, 2.5, 3, 4, '#a97d46'],
  ['stone', 'Stone', 2, 4, 4, 5, '#8d8d8d'],
  ['copper', 'Copper', 3, 5.5, 5, 6, '#e0804a'],
  ['iron', 'Iron', 4, 7, 6, 8, '#e6e6e6'],
  ['gold', 'Golden', 5, 8.5, 7, 10, '#ffd83a'],
  ['diamond', 'Diamond', 6, 10, 8, 12, '#46e6e0'],
  ['ruby', 'Ruby', 7, 12, 9, 14, '#ff2a55'],
  ['mythril', 'Mythril', 8, 15, 10, 17, '#9ad0ff'],
  ['voidite', 'Voidite', 9, 18, 12, 21, '#c040ff']
];
for (const t of TIERS) {
  defItem(t[0] + '_pickaxe', t[1] + ' Pickaxe', { tool: 'pick', tier: t[2], speed: t[3], dmg: t[4], stack: 1, col: t[6] });
  defItem(t[0] + '_sword', t[1] + ' Sword', { tool: 'sword', tier: t[2], dmg: t[5], stack: 1, col: t[6] });
  defItem(t[0] + '_axe', t[1] + ' Axe', { tool: 'axe', tier: t[2], speed: t[3], dmg: t[5] - 1, stack: 1, col: t[6] });
  defItem(t[0] + '_shovel', t[1] + ' Shovel', { tool: 'shovel', tier: t[2], speed: t[3], dmg: Math.max(2, t[4] - 1), stack: 1, col: t[6] });
  defItem(t[0] + '_hoe', t[1] + ' Hoe', { tool: 'hoe', tier: t[2], dmg: t[4] - 1, stack: 1, col: t[6] });
}

// block mining requirements on the same scale: stone 1, iron ore 2, gold/diamond/ruby ore need iron (4), mythril ore needs diamond (6), voidite needs mythril (8)
BLOCKS.forEach(b => { b.tier = [0, 1, 2, 4, 6, 8][b.tier]; });

const RECIPES = [
  { out: 'planks', n: 4, in: { log: 1 } },
  { out: 'stick', n: 4, in: { any_planks: 2 } },
  { out: 'table', n: 1, in: { planks: 4 } },
  { out: 'torch', n: 4, in: { coal: 1, stick: 1 } },
  { out: 'wood_pickaxe', n: 1, in: { any_planks: 3, stick: 2 }, st: 'table' },
  { out: 'wood_sword', n: 1, in: { any_planks: 2, stick: 1 }, st: 'table' },
  { out: 'stone_pickaxe', n: 1, in: { cobble: 3, stick: 2 }, st: 'table' },
  { out: 'stone_sword', n: 1, in: { cobble: 2, stick: 1 }, st: 'table' },
  { out: 'furnace', n: 1, in: { cobble: 8 }, st: 'table' },
  { out: 'iron_ingot', n: 1, in: { iron_ore: 1, coal: 1 }, st: 'furnace' },
  { out: 'iron_pickaxe', n: 1, in: { iron_ingot: 3, stick: 2 }, st: 'table' },
  { out: 'iron_sword', n: 1, in: { iron_ingot: 2, stick: 1 }, st: 'table' },
  { out: 'diamond_pickaxe', n: 1, in: { diamond: 3, stick: 2 }, st: 'table' },
  { out: 'diamond_sword', n: 1, in: { diamond: 2, stick: 1 }, st: 'table' },
  { out: 'pork_cooked', n: 1, in: { pork_raw: 1, coal: 1 }, st: 'furnace' },
  { out: 'chicken_cooked', n: 1, in: { chicken_raw: 1, coal: 1 }, st: 'furnace' },
  { out: 'glass', n: 2, in: { sand: 2, coal: 1 }, st: 'furnace' },
  { out: 'stone', n: 1, in: { cobble: 1, coal: 1 }, st: 'furnace' },
  { out: 'brick', n: 2, in: { dirt: 3, coal: 1 }, st: 'furnace' },
  { out: 'stone_brick', n: 4, in: { stone: 4 }, st: 'table' },
  { out: 'sandstone', n: 1, in: { sand: 4 }, st: 'table' },
  { out: 'glowstone', n: 2, in: { coal: 2, glass: 1 }, st: 'table' },
  { out: 'wool', n: 1, in: { string: 4 }, st: 'table' },
  { out: 'red_wool', n: 1, in: { wool: 1, apple: 1 }, st: 'table' },
  { out: 'black_wool', n: 1, in: { wool: 1, coal: 1 }, st: 'table' },
  { out: 'bread', n: 1, in: { wheat: 3 }, st: 'table' },
  { out: 'bucket', n: 1, in: { iron_ingot: 3 }, st: 'table' },
  { out: 'bow', n: 1, in: { stick: 3, string: 3 }, st: 'table' },
  { out: 'arrow', n: 4, in: { stick: 1, feather: 1, coal: 1 } },
  { out: 'lighter', n: 1, in: { iron_ingot: 1, coal: 1 }, st: 'table' },
  { out: 'tnt', n: 1, in: { gunpowder: 4, sand: 3 }, st: 'table' },
  { out: 'chest', n: 1, in: { planks: 8 }, st: 'table' },
];
{
  const MAT = { wood: 'any_planks', stone: 'cobble', iron: 'iron_ingot', diamond: 'diamond', gold: 'gold_ingot', copper: 'copper_ingot', ruby: 'ruby', mythril: 'mythril_ingot', voidite: 'voidite' };
  for (const t of TIERS) {
    const m = MAT[t[0]];
    if (!['wood', 'stone', 'iron', 'diamond'].includes(t[0])) {
      RECIPES.push({ out: t[0] + '_pickaxe', n: 1, in: { [m]: 3, stick: 2 }, st: 'table' });
      RECIPES.push({ out: t[0] + '_sword', n: 1, in: { [m]: 2, stick: 1 }, st: 'table' });
    }
    RECIPES.push({ out: t[0] + '_axe', n: 1, in: { [m]: 3, stick: 2 }, st: 'table' });
    RECIPES.push({ out: t[0] + '_shovel', n: 1, in: { [m]: 1, stick: 2 }, st: 'table' });
    RECIPES.push({ out: t[0] + '_hoe', n: 1, in: { [m]: 2, stick: 2 }, st: 'table' });
  }
}

/* =====================================================================
   TEXTURES & ICONS (all procedural)
   ===================================================================== */
{
  const add = (out, n, inp, st = 'table') => RECIPES.push({ out, n, in: inp, st });
  for (const m of ['coal', 'copper_ingot', 'iron_ingot', 'gold_ingot', 'diamond', 'ruby', 'emerald', 'mythril_ingot', 'voidite']) {
    const bl = m.replace('_ingot', '') + '_block'; add(bl, 1, { [m]: 4 }); add(m, 4, { [bl]: 1 });
  }
  for (const m of ['copper', 'gold', 'mythril']) add(m + '_ingot', 1, { [m + '_ore']: 1, coal: 1 }, 'furnace');
  for (const w of ['spruce', 'jungle', 'swamp', 'scorched', 'palm']) add(w + '_planks', 4, { [w + '_log']: 1 }, null);
  for (const [o, i] of [['marble_brick', 'marble'], ['granite_brick', 'granite'], ['basalt_brick', 'basalt'], ['deep_brick', 'deepslate'], ['ice_brick', 'ice'], ['snow_brick', 'snow']]) add(o, 4, { [i]: 4 });
  for (const [c, i] of [['blue', 'ice'], ['green', 'cactus'], ['yellow', 'sand'], ['orange', 'copper_ingot'], ['purple', 'brown_cap']]) add(c + '_wool', 1, { wool: 1, [i]: 1 });
  add('mossy_cobble', 2, { cobble: 2, seeds: 1 }); add('smooth_stone', 2, { stone: 2, coal: 1 }, 'furnace');
  add('sun_lamp', 2, { sunstone: 1, glass: 1 }); add('slime_block', 1, { slime_ball: 4 }); add('golden_apple', 1, { gold_ingot: 4, apple: 1 });
  for (const m of ['beef', 'mutton']) add(m + '_cooked', 1, { [m + '_raw']: 1, coal: 1 }, 'furnace');
  add('spruce_table', 1, { spruce_planks: 4 }, null); add('jungle_table', 1, { jungle_planks: 4 }, null); add('swamp_table', 1, { swamp_planks: 4 }, null);
  add('scorched_table', 1, { scorched_planks: 4 }, null);
  add('bone_meal', 3, { bone: 1 }, null);
  for (const [o, i] of [['fried_egg', 'egg'], ['fish_cooked', 'fish_raw'], ['frog_leg_cooked', 'frog_leg'], ['camel_meat_cooked', 'camel_meat_raw'], ['cattail_roasted', 'cattail']]) add(o, 1, { [i]: 1, coal: 1 }, 'furnace');
  RECIPES.push({ out: 'string', n: 1, in: { reed: 2 } });      // hand-crafted, like planks and sticks
  add('torch', 8, { ember_core: 1, stick: 1 }, null);
  add('magma', 2, { ember_core: 1, cobble: 2 });
  add('arrow', 4, { stick: 1, bat_wing: 1, coal: 1 }, null);
  add('arrow', 6, { stick: 1, shark_tooth: 1 }, null);
  for (const bc of BEDCOLS) add('bed_' + bc[0], 1, { [bc[3]]: 3, any_planks: 3 });
  for (const dw of DOORWOODS) add('door_' + dw[0], 2, { [dw[3]]: 6 });
  for (const dw of DOORWOODS) add(boatKey(dw[0]), 1, { [dw[3]]: 5 });
  add('ladder', 3, { stick: 7 });
  add('creation_altar', 1, { voidite: 1, mythril_block: 2, abyssal_stone: 4, obsidian: 2 });
  add('potion_water_breathing', 1, { shark_tooth: 1, kelp: 4, fish_raw: 4 }, 'altar');
  add('potion_fire_resistance', 1, { ember_core: 1, basalt: 4, scorched_chitin: 4 }, 'altar');
  add('potion_strength', 1, { gator_scale: 1, frog_leg: 4, slime_ball: 4 }, 'altar');
  add('potion_slow_falling', 1, { vulture_feather: 1, cactus: 4, bandage: 4 }, 'altar');
  add('alligator_call', 1, { emerald: 1, slime_block: 8 }, 'altar');
  add('shark_call', 1, { emerald: 1, kelp: 8 }, 'altar');
  add('vulture_call', 1, { emerald: 1, any_camel_meat: 4, bandage: 4 }, 'altar');
  add('yeti_call', 1, { emerald: 1, snow_brick: 8 }, 'altar');
  add('imp_call', 1, { emerald: 1, magma: 8 }, 'altar');
}
defItem('fungal_slime_ball', 'Fungal Slimeball', { shape: 'gem', col: '#a868d8' });
RECIPES.push({ out: 'snow', n: 1, in: { snow_tile: 4 } }, { out: 'fungal_slime_block', n: 1, in: { fungal_slime_ball: 4 }, st: 'table' });
defItem('banana', 'Banana', { food: 4 }); defItem('melon_slice', 'Melon Slice', { food: 2 }); defItem('cocoa_beans', 'Cocoa Beans', { food: 1 });
defItem('sushi', 'Sushi', { food: 7 });
defItem('crab_raw', 'Raw Crab', { shape: 'meat', col: '#e8806a', food: 2 }); defItem('crab_cooked', 'Cooked Crab', { shape: 'meat', col: '#c0402a', food: 7 });
RECIPES.push({ out: 'sushi', n: 2, in: { fish_raw: 1, kelp: 1 } }, { out: 'sushi', n: 2, in: { fish_raw: 1, seaweed: 1 } },
  { out: 'palm_table', n: 1, in: { palm_planks: 4 } }, { out: 'crab_cooked', n: 1, in: { crab_raw: 1, coal: 1 }, st: 'furnace' });
RECIPES.push({ out: 'stick', n: 2, in: { dead_bush: 1 } });
const ARMSLOTS = ['head', 'chest', 'legs', 'feet'], ARMKEY = { head: 'helmet', chest: 'chestplate', legs: 'leggings', feet: 'boots' }, ARMCOST = { head: 5, chest: 8, legs: 7, feet: 4 };
for (const [k, n, m, col, pts, mult] of [['leather', 'Leather', 'leather', '#a0693a', [1, 3, 2, 1], .6], 
  ['copper', 'Copper', 'copper_ingot', '#e0804a', [2, 4, 3, 2]], ['iron', 'Iron', 'iron_ingot', '#e6e6e6', [3, 5, 4, 3]],
  ['gold', 'Gold', 'gold_ingot', '#ffd83a', [4, 6, 5, 4]], ['diamond', 'Diamond', 'diamond', '#46e6e0', [5, 7, 6, 5]], ['ruby', 'Ruby', 'ruby', '#ff2a55', [6, 8, 7, 6]],
  ['mythril', 'Mythril', 'mythril_ingot', '#9ad0ff', [7, 9, 8, 7]], ['voidite', 'Voidite', 'voidite', '#c040ff', [8, 10, 9, 8]]])
  ARMSLOTS.forEach((sl, i) => {
    const key = k + '_' + ARMKEY[sl];
    defItem(key, n + ' ' + ARMKEY[sl][0].toUpperCase() + ARMKEY[sl].slice(1), { armor: sl, def: pts[i], stack: 1, col, set: k, tot: pts[0] + pts[1] + pts[2] + pts[3] });
    RECIPES.push({ out: key, n: 1, in: { [m]: Math.max(2, Math.round(ARMCOST[sl] * (mult || 1))) }, st: 'table' });
  });
const TEX = [], CRACK = [];
let TEX_BACK, TEX_GREY;
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d'); return c; }

/* ---- art: block textures (ARTX.paint), item icons (ICONX) and the armor palettes (ASET) ---- */
// armor palettes, shared by the item icons (icons.js) and the worn armor on the player (player.js)
// b = base, d = shade, l = highlight, t = trim / accent
const ASET = {
  leather: { b: '#9a6234', d: '#68401e', l: '#c98c52', t: '#3e2410' },
  fur: { b: '#dfeaf2', d: '#a3bccd', l: '#ffffff', t: '#6f8ca1' },
  copper: { b: '#d9763f', d: '#9a4a22', l: '#f7aa6c', t: '#4f9a78' },
  iron: { b: '#c9ced4', d: '#858b94', l: '#f6f8fa', t: '#454a52' },
  gold: { b: '#f2c230', d: '#b3801a', l: '#fff3a6', t: '#7a5410' },
  diamond: { b: '#3cd4cf', d: '#1c8a98', l: '#c2fffc', t: '#effffe' },
  ruby: { b: '#d8264c', d: '#8a1030', l: '#ff93a8', t: '#3a0a14' },
  gator: { b: '#4f7a32', d: '#2e4a1c', l: '#8db556', t: '#d8cf8a' },
  mythril: { b: '#8cbfee', d: '#4c7cb6', l: '#e8f6ff', t: '#ffffff' },
  voidite: { b: '#5c2090', d: '#2a0c48', l: '#b466ff', t: '#e27aff' }
};

const ARTX = (() => {
  const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const mul = (c, f) => hex(hx(c).map(v => v * f));
  const mix = (a, b, t) => { const x = hx(a), y = hx(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const P = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  const Rc = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

  // tileable value noise (period = per lattice cells)
  function tn(x, y, per, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const h = (a, b) => hash2(((a % per) + per) % per, ((b % per) + per) % per, s);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fieldAt = (x, y, cells, s) => .65 * tn(x * cells / 16, y * cells / 16, cells, s) + .35 * tn(x * cells / 8, y * cells / 8, cells * 2, s + 7);
  function blotPal(g, s, pal, cells, spread) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = (fieldAt(x + .5, y + .5, cells || 4, s) - .5) * (spread || 2) + .5;
      P(g, x, y, pal[clamp(Math.floor(n * pal.length), 0, pal.length - 1)]);
    }
  }
  const blot = (g, s, base, tones, cells, spread) => blotPal(g, s, tones.map(f => mul(base, f)), cells, spread);
  function bevel(g, hi, lo) {
    g.fillStyle = 'rgba(255,255,255,' + (hi === undefined ? .2 : hi) + ')'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 1, 1, 14);
    g.fillStyle = 'rgba(0,0,0,' + (lo === undefined ? .26 : lo) + ')'; g.fillRect(0, 15, 16, 1); g.fillRect(15, 1, 1, 14);
  }
  // tileable voronoi: returns f(x,y) -> { k cell, e distance to the nearest border, t cell random, dx,dy offset from the cell centre }
  function vor(n, seed) {
    const r = mulberry32(seed), pts = []; for (let i = 0; i < n; i++) pts.push([r() * 16, r() * 16, r()]);
    return (x, y) => {
      let d1 = 1e9, d2 = 1e9, k = -1, bx = 0, by = 0;
      for (let i = 0; i < n; i++) for (let oy = -16; oy <= 16; oy += 16) for (let ox = -16; ox <= 16; ox += 16) {
        const dx = x - pts[i][0] - ox, dy = y - pts[i][1] - oy, d = dx * dx + dy * dy;
        if (d < d1) { if (i !== k) d2 = d1; d1 = d; k = i; bx = dx; by = dy; } else if (i !== k && d < d2) d2 = d;
      }
      return { k, e: Math.sqrt(d2) - Math.sqrt(d1), d: Math.sqrt(d1), t: pts[k][2], dx: bx, dy: by };
    };
  }
  function cobble(g, s, base, n, edge) {
    const V = vor(n || 9, s * 13 + 7);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = V(x + .5, y + .5);
      if (v.e < 1.05) { P(g, x, y, mul(base, edge || .4)); continue; }
      let f = .84 + v.t * .34; if (v.e < 2.1) f += (v.dx + v.dy < 0 ? .17 : -.11);
      P(g, x, y, mul(base, f));
    }
  }
  function stoneBase(g, s, deep) {
    if (deep === 2) {      // abyssal: near-black violet rock, heavy strata and faint violet flecks
      blot(g, s, '#2b2736', [.7, .85, 1, 1.14, 1.32], 2, 1.5);
      for (let k = 0; k < 3; k++) { const y = 2 + k * 5 + (hash2(k, 7, s) * 3 | 0); Rc(g, 0, y, 16, 1, 'rgba(6,4,14,.5)'); Rc(g, 0, y + 1, 16, 1, 'rgba(150,110,230,.10)'); }
    } else if (deep) {
      blot(g, s, '#4a4d5c', [.78, .9, 1, 1.1, 1.2], 2, 1.5);
      for (let k = 0; k < 4; k++) { const y = 1 + k * 4 + (hash2(k, 3, s) * 2 | 0); Rc(g, 0, y, 16, 1, 'rgba(18,20,30,.38)'); Rc(g, 0, y + 1, 16, 1, 'rgba(160,170,200,.10)'); }
    } else blot(g, s, '#8d9298', [.8, .9, 1, 1.08, 1.18], 2, 1.6);
    const r = mulberry32(s * 31 + 5);
    for (let k = 0; k < 3; k++) {
      let x = r() * 16 | 0, y = r() * 16 | 0; const dx = r() < .5 ? 1 : -1, n = 4 + (r() * 4 | 0);
      for (let i = 0; i < n; i++) { P(g, (x + 16) & 15, (y + 16) & 15, 'rgba(24,26,34,.45)'); P(g, (x + 17) & 15, (y + 16) & 15, 'rgba(255,255,255,.12)'); x += dx; y += r() < .55 ? 1 : 0; }
    }
    for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, deep === 2 ? 'rgba(170,120,255,.5)' : deep ? 'rgba(170,180,210,.30)' : 'rgba(255,255,255,.22)');
  }
  const SHAPES = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]]];
  function nuggets(g, s, body, light, dark) {
    const r = mulberry32(s * 977 + 3), spots = [];
    for (let tries = 0; tries < 60 && spots.length < 5; tries++) {
      const x = 1 + (r() * 11 | 0), y = 1 + (r() * 11 | 0);
      if (spots.every(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) > 4)) spots.push([x, y, SHAPES[r() * SHAPES.length | 0]]);
    }
    for (const [x, y, sh] of spots) {
      const occ = new Set(sh.map(([a, b]) => (x + a) + ',' + (y + b)));
      for (const [a, b] of sh) for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + a + da, ny = y + b + db;
        if (!occ.has(nx + ',' + ny) && nx >= 0 && ny >= 0 && nx < 16 && ny < 16) P(g, nx, ny, 'rgba(10,8,14,.5)');
      }
      for (const [a, b] of sh) P(g, x + a, y + b, body);
      P(g, x + sh[0][0], y + sh[0][1], light); P(g, x + sh[sh.length - 1][0], y + sh[sh.length - 1][1], dark);
      if (sh.length > 4) P(g, x + sh[2][0], y + sh[2][1], light);
    }
  }
  const T16 = (id, fn) => { const c = cv(16, 16); fn(c.getContext('2d'), mulberry32(id * 7919 + 13), id); TEX[id] = c; };

  const ART = {};   // block key -> painter(g, rng, id)
  const ORES = {
    coal_ore: ['#26262c', '#5c5c68', '#0a0a0e'], iron_ore: ['#d9a77f', '#f6d8bc', '#a0704a'], diamond_ore: ['#4fe8e0', '#cafffd', '#1a9ea4']
  };
  const oreCols = col => [col, mix(col, '#ffffff', .55), mix(col, '#000000', .45)];
  const orePaint = (cols, deep) => (g, r, id) => { stoneBase(g, id, deep); nuggets(g, id, cols[0], cols[1], cols[2]); bevel(g, .1, .18); };

  // ---------------------------------------------------------------- terrain
  const dirtBody = (g, id) => {
    blot(g, id, '#8a5a32', [.76, .88, 1, 1.1], 4, 1.8);
    const r = mulberry32(id * 53 + 1);
    for (let i = 0; i < 5; i++) { const x = 1 + (r() * 13 | 0), y = 5 + (r() * 9 | 0); P(g, x, y, '#b9a282'); P(g, x + 1, y, '#9c8666'); P(g, x, y + 1, '#5e3f24'); }
    for (let i = 0; i < 8; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#4a2f18');
  };
  ART.dirt = (g, r, id) => { dirtBody(g, id); bevel(g, .12, .22); };
  const capTex = (cols, depth) => (g, r, id) => {
    dirtBody(g, id);
    for (let x = 0; x < 16; x++) {
      const h = depth + (hash2(x, 1, id) * 3 | 0), h2 = depth + (hash2(x + 1, 1, id) * 3 | 0);
      for (let y = 0; y < h; y++) P(g, x, y, y === 0 ? cols[2] : y >= h - 1 ? cols[3] : (hash2(x, y, id + 3) < .3 ? cols[0] : cols[1]));
      if (h2 > h + 0) P(g, x, h, cols[3]);
      if (hash2(x, 9, id) > .7) P(g, x, 1, cols[2]);
    }
    bevel(g, .12, .22);
  };
  ART.grass = capTex(['#4f9a2a', '#68b838', '#8bd44c', '#2f7418'], 3);
  ART.jungle_grass = capTex(['#1f8a2a', '#2fa83a', '#58cc50', '#126a20'], 3);
  ART.mycelium = capTex(['#7a5a8a', '#9a7aaa', '#c4a6d2', '#54386a'], 2);
  ART.swamp_grass = (g, r, id) => {
    capTex(['#566b32', '#6a8240', '#8aa458', '#38481e'], 4)(g, r, id);
    for (let i = 0; i < 7; i++) P(g, r() * 16 | 0, r() * 4 | 0, 'rgba(26,44,18,.55)');
  };
  ART.snow_grass = (g, r, id) => {
    dirtBody(g, id);
    for (let x = 0; x < 16; x++) {
      const h = 4 + (hash2(x, 1, id) * 3 | 0);
      for (let y = 0; y < h; y++) P(g, x, y, y === 0 ? '#ffffff' : y >= h - 1 ? '#b8d0e8' : (hash2(x, y, id) < .3 ? '#e2eefa' : '#f2f8ff'));
      if (hash2(x, 3, id) > .6) P(g, x, h, '#d0e2f2');
    }
    bevel(g, .12, .22);
  };
  ART.stone = (g, r, id) => { stoneBase(g, id, false); bevel(g, .1, .18); };
  ART.cobble = (g, r, id) => { cobble(g, id, '#8e9296', 9); };
  ART.mossy_cobble = (g, r, id) => {
    cobble(g, id, '#8a8e8a', 9);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = fieldAt(x + .5, y + .5, 4, id + 3);
      if (n > .56 && hash2(x, y, id) > .25) P(g, x, y, n > .66 ? '#4f7a30' : hash2(x, y, 9) < .4 ? '#7aae48' : '#628c3a');
    }
  };
  ART.sand = (g, r, id) => {
    blotPal(g, id, ['#cdb56c', '#d9c37c', '#e6d38e', '#efe0a2'], 4, 1.7);
    for (let i = 0; i < 4; i++) { const x = r() * 11 | 0, y = 2 + (r() * 12 | 0); Rc(g, x, y, 4, 1, 'rgba(150,120,50,.35)'); Rc(g, x + 1, y + 1, 4, 1, 'rgba(255,248,210,.3)'); }
    for (let i = 0; i < 8; i++) P(g, r() * 16 | 0, r() * 16 | 0, 'rgba(120,96,40,.4)');
    bevel(g, .1, .14);
  };
  ART.sandstone = (g, r, id) => {
    blot(g, id, '#d8c183', [.9, 1, 1.07], 4, 1.4);
    Rc(g, 0, 0, 16, 3, '#e6d49c'); Rc(g, 0, 3, 16, 1, '#b79e60');
    for (let x = 0; x < 16; x++) { P(g, x, 7 + ((x >> 1) & 1), '#b39a5e'); P(g, x, 12 + ((x >> 2) & 1), '#b39a5e'); }
    Rc(g, 0, 15, 16, 1, '#a58c52'); bevel(g, .12, .15);
  };
  ART.farmland = (g, r, id) => {
    blot(g, id, '#6a4328', [.82, .94, 1.04], 4, 1.4);
    for (let y = 0; y < 16; y++) {
      const m = y & 3;
      if (m === 0) Rc(g, 0, y, 16, 1, 'rgba(180,130,86,.45)'); else if (m === 3) Rc(g, 0, y, 16, 1, 'rgba(26,14,6,.6)');
    }
    for (let i = 0; i < 5; i++) P(g, r() * 16 | 0, (r() * 4 | 0) * 4 + 1, 'rgba(120,160,210,.35)');
    bevel(g, .08, .2);
  };
  ART.mud = (g, r, id) => {
    blotPal(g, id, ['#3c2e24', '#4a3a2e', '#58463a'], 4, 1.6);
    for (let i = 0; i < 4; i++) { const x = r() * 13 | 0, y = r() * 15 | 0; Rc(g, x, y, 3, 1, 'rgba(150,130,110,.38)'); Rc(g, x + 1, y + 1, 2, 1, 'rgba(20,12,8,.5)'); }
    for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, 'rgba(24,16,10,.6)');
    bevel(g, .08, .22);
  };
  ART.snow = (g, r, id) => {
    blotPal(g, id, ['#d3e3f3', '#e2eefa', '#f1f7fe', '#ffffff'], 4, 1.7);
    for (let i = 0; i < 8; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#ffffff'); for (let i = 0; i < 5; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#b4cde6');
    bevel(g, .15, .14);
  };
  ART.ice = (g, r, id) => {
    blotPal(g, id, ['#8ec4ee', '#a8d6f6', '#c0e4fc'], 2, 1.5);
    for (let i = 0; i < 5; i++) { P(g, 2 + i * 2, 12 - i, 'rgba(255,255,255,.6)'); }
    for (let i = 0; i < 4; i++) { P(g, 9 + i, 5 + i, 'rgba(70,130,200,.5)'); P(g, 9 + i, 4 + i, 'rgba(255,255,255,.35)'); }
    Rc(g, 0, 0, 16, 1, 'rgba(255,255,255,.55)'); Rc(g, 0, 0, 1, 16, 'rgba(255,255,255,.4)'); Rc(g, 0, 15, 16, 1, 'rgba(30,80,150,.35)'); Rc(g, 15, 0, 1, 16, 'rgba(30,80,150,.35)');
  };
  ART.bedrock = (g, r, id) => { cobble(g, id, '#4c4c54', 7, .3); for (let i = 0; i < 10; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#16161a'); };
  ART.obsidian = (g, r, id) => {
    const V = vor(6, id * 5 + 2);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = V(x + .5, y + .5);
      P(g, x, y, v.e < .9 ? '#07030f' : mul('#241442', .75 + v.t * .6 + (v.dx + v.dy < 0 ? .22 : 0)));
    }
    for (let i = 0; i < 6; i++) { P(g, 2 + i * 2, 12 - i, '#8a5ad8'); P(g, 3 + i * 2, 12 - i, '#4a2a8a'); }
    for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#b080ff');
    bevel(g, .12, .3);
  };
  ART.basalt = (g, r, id) => {
    for (let x = 0; x < 16; x++) { const t = .84 + hash2(x, 2, id) * .32; for (let y = 0; y < 16; y++) P(g, x, y, mul('#4e4b58', t * (.94 + hash2(x, y, id + 1) * .1))); }
    for (let x = 3; x < 16; x += 4) Rc(g, x, 0, 1, 16, 'rgba(10,8,16,.42)'); for (let x = 0; x < 16; x += 4) Rc(g, x, 0, 1, 16, 'rgba(255,255,255,.1)');
    for (let i = 0; i < 4; i++) Rc(g, r() * 12 | 0, 1 + (r() * 14 | 0), 3, 1, 'rgba(10,8,16,.5)');
    bevel(g, .1, .2);
  };
  ART.deepslate = (g, r, id) => { stoneBase(g, id, true); bevel(g, .1, .22); };
  ART.abyssal_stone = (g, r, id) => { stoneBase(g, id, 2); bevel(g, .07, .3); };
  ART.marble = (g, r, id) => {
    blot(g, id, '#ece8e2', [.9, .95, 1, 1.03], 2, 1.4);
    for (let v = 0; v < 2; v++) { let x = 1 + r() * 10 | 0, y = r() * 4 | 0; for (let i = 0; i < 13; i++) { P(g, x & 15, y & 15, 'rgba(130,126,146,.65)'); P(g, (x + 1) & 15, y & 15, 'rgba(255,255,255,.4)'); y++; x += r() < .55 ? 1 : (r() < .5 ? 0 : -1); } }
    for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, 'rgba(150,146,160,.35)');
    bevel(g, .25, .16);
  };
  ART.granite = (g, r, id) => {
    blot(g, id, '#b0745e', [.84, .94, 1, 1.08], 8, 1.5);
    for (let i = 0; i < 26; i++) { const x = r() * 16 | 0, y = r() * 16 | 0, q = r(); P(g, x, y, q < .35 ? '#3a2a2a' : q < .7 ? '#f0dccc' : '#d89a8a'); }
    bevel(g, .12, .2);
  };
  ART.magma = (g, r, id) => {
    const V = vor(7, id * 3 + 1);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = V(x + .5, y + .5);
      if (v.e < .55) P(g, x, y, '#fff0a0'); else if (v.e < 1.15) P(g, x, y, '#ffb02a'); else if (v.e < 1.8) P(g, x, y, '#e2500e');
      else P(g, x, y, mul('#3c2420', .78 + v.t * .5 + (v.dx + v.dy < 0 && v.e < 3.2 ? .22 : 0)));
    }
    for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#ff9a2a');
  };
  ART.water = (g, r, id) => {
    Rc(g, 0, 0, 16, 16, 'rgba(40,96,220,.62)');
    for (const y of [2, 7, 12]) { const o = (y * 5) % 16; for (let x = 0; x < 6; x++) P(g, (o + x) & 15, y + (x === 0 || x === 5 ? 1 : 0), 'rgba(200,230,255,.38)'); for (let x = 0; x < 4; x++) P(g, (o + 3 + x) & 15, y + 1, 'rgba(8,40,140,.22)'); }
    for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, 'rgba(255,255,255,.18)');
  };
  ART.lava = (g, r, id) => {
    blotPal(g, id, ['#8a1e06', '#c83a0a', '#ee6a14', '#ffa028', '#ffd860'], 4, 2.1);
    for (let i = 0; i < 12; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#5a1204');
    for (let i = 0; i < 8; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#fff0a0');
  };
  ART.glass = g => {
    Rc(g, 0, 0, 16, 16, 'rgba(190,226,255,.13)');
    g.fillStyle = 'rgba(232,246,255,.92)'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16);
    g.fillStyle = 'rgba(150,200,240,.4)'; g.fillRect(1, 1, 14, 1); g.fillRect(1, 14, 14, 1); g.fillRect(1, 1, 1, 14); g.fillRect(14, 1, 1, 14);
    for (let i = 0; i < 4; i++) { P(g, 3 + i, 7 - i, 'rgba(255,255,255,.8)'); P(g, 9 + i, 12 - i, 'rgba(255,255,255,.5)'); }
    P(g, 3, 3, '#ffffff'); P(g, 12, 12, 'rgba(255,255,255,.7)');
  };
  // ---------------------------------------------------------------- wood
  const bark = (base, ridge) => (g, r, id) => {
    for (let x = 0; x < 16; x++) {
      const t = .88 + hash2(x >> 1, 4, id) * .24;
      for (let y = 0; y < 16; y++) P(g, x, y, mul(base, t * (.94 + hash2(x, y >> 1, id + 2) * .12)));
    }
    for (let x = 0; x < 16; x += ridge) { Rc(g, x, 0, 1, 16, 'rgba(0,0,0,.34)'); Rc(g, (x + 1) & 15, 0, 1, 16, 'rgba(255,230,180,.13)'); }
    for (let i = 0; i < 4; i++) { const x = r() * 15 | 0, y = r() * 14 | 0; Rc(g, x, y, 1, 2, 'rgba(0,0,0,.35)'); }
    // knot
    const kx = 3 + (r() * 9 | 0), ky = 4 + (r() * 8 | 0); P(g, kx, ky, '#2a1a0c'); P(g, kx + 1, ky, '#4a3018'); P(g, kx, ky + 1, '#4a3018');
    bevel(g, .08, .18);
  };
  ART.log = bark('#6a4a2c', 4); ART.jungle_log = (g, r, id) => { bark('#6e5428', 5)(g, r, id); for (let i = 0; i < 9; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#4f8a30'); };
  ART.spruce_log = bark('#4a3526', 3);
  ART.swamp_log = (g, r, id) => {        // dark reddish bark with patches of moss
    bark('#5a3d33', 4)(g, r, id);
    for (let i = 0; i < 4; i++) { const x = r() * 13 | 0, y = r() * 14 | 0; Rc(g, x, y, 2 + (r() * 2 | 0), 1, '#5f7c34'); P(g, x + 1, y + 1, '#7a9a44'); P(g, x, y - 1, '#3e5a24'); }
    for (let x = 0; x < 16; x++) if (hash2(x, 5, id) > .55) P(g, x, 0, '#6a8a3a');
  };
  ART.mush_stem = (g, r, id) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) P(g, x, y, mul('#dcd3bc', .93 + hash2(x, y >> 2, id) * .12)); for (let x = 2; x < 16; x += 4) Rc(g, x, 0, 1, 16, 'rgba(120,100,70,.35)'); for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, 'rgba(120,100,70,.4)'); bevel(g, .15, .15); };
  ART.cactus = (g, r, id) => {
    for (let x = 0; x < 16; x++) { const m = x % 5; for (let y = 0; y < 16; y++) P(g, x, y, m === 0 ? '#245e24' : m === 1 ? '#3a8a34' : m === 2 ? '#52a548' : m === 3 ? '#3f8c37' : '#2f7a2c'); }
    for (const [x, y] of [[2, 3], [7, 8], [12, 2], [4, 11], [9, 14], [14, 7], [10, 4]]) { P(g, x, y, '#f4f2cc'); P(g, x + 1, y - 1, '#c9c698'); P(g, x - 1, y + 1, '#c9c698'); }
    Rc(g, 0, 0, 16, 1, 'rgba(0,0,0,.25)'); Rc(g, 0, 15, 16, 1, 'rgba(0,0,0,.3)');
  };
  const planks = (base, nails) => (g, r, id) => {
    const rows = [[0, 5], [5, 5], [10, 6]];
    rows.forEach(([y0, h], i) => {
      const t = [1, .93, 1.07][(i + id) % 3];
      Rc(g, 0, y0, 16, h, mul(base, t)); Rc(g, 0, y0, 16, 1, mul(base, t * 1.16)); Rc(g, 0, y0 + h - 1, 16, 1, mul(base, .6));
      for (let k = 0; k < 3; k++) { const x = r() * 9 | 0; Rc(g, x, y0 + 1 + (r() * (h - 3) | 0), 4 + (r() * 3 | 0), 1, mul(base, t * .86)); }
      const sx = 2 + ((i * 7 + id * 3) % 11); Rc(g, sx, y0 + 1, 1, h - 2, mul(base, .62));
      if (nails) { P(g, (sx + 3) & 15, y0 + 2, mul(base, .45)); P(g, (sx + 13) & 15, y0 + 2, mul(base, .45)); P(g, (sx + 3) & 15, y0 + 1, mul(base, 1.2)); }
    });
    bevel(g, .08, .12);
  };
  ART.planks = planks('#b88e56', true); ART.spruce_planks = planks('#7e5c3a', true); ART.jungle_planks = planks('#bc7e5c', true); ART.swamp_planks = planks('#8a4640', true);
  const tableTex = (base, topC, edge) => (g, r, id) => {
    planks(base, false)(g, r, id);
    Rc(g, 0, 0, 16, 5, topC); Rc(g, 0, 4, 16, 1, 'rgba(0,0,0,.4)');
    for (let x = 0; x < 16; x += 4) for (let y = 0; y < 4; y += 2) { if (((x >> 2) + (y >> 1)) & 1) Rc(g, x, y, 4, 2, edge); }
    Rc(g, 0, 0, 16, 1, 'rgba(255,255,255,.3)');
    Rc(g, 0, 5, 2, 11, 'rgba(0,0,0,.35)'); Rc(g, 14, 5, 2, 11, 'rgba(0,0,0,.35)');
    // tools hanging on the front: saw and hammer
    Rc(g, 4, 7, 5, 2, '#c8ccd2'); for (let x = 4; x < 9; x += 2) P(g, x, 9, '#c8ccd2'); Rc(g, 9, 7, 2, 2, '#7a4a22');
    Rc(g, 11, 9, 1, 5, '#7a4a22'); Rc(g, 10, 8, 3, 2, '#8a8f98'); P(g, 10, 8, '#d8dce2');
    P(g, 5, 12, '#e8e8e8'); P(g, 6, 12, '#aaa');
  };
  ART.table = tableTex('#a67846', '#6a4724', '#7e5630'); ART.spruce_table = tableTex('#745636', '#46301c', '#5c4228'); ART.jungle_table = tableTex('#b07656', '#7a4a2c', '#935c3a'); ART.swamp_table = tableTex('#7e403c', '#4e2a2a', '#62332f');
  ART.chest = (g, r, id) => {
    Rc(g, 0, 0, 16, 16, '#4a2e10'); Rc(g, 1, 1, 14, 14, '#b57d36');
    for (let x = 4; x < 15; x += 4) Rc(g, x, 1, 1, 14, 'rgba(60,34,8,.45)');
    Rc(g, 1, 1, 14, 1, '#d9a458'); Rc(g, 1, 7, 14, 1, '#4a2e10'); Rc(g, 1, 8, 14, 1, '#d9a458'); Rc(g, 1, 14, 14, 1, '#7a4c1a');
    for (const x of [1, 13]) { Rc(g, x, 1, 2, 14, '#8c9198'); Rc(g, x, 1, 1, 14, '#c2c7ce'); Rc(g, x + 1, 1, 1, 14, '#5a5f66'); }
    Rc(g, 6, 5, 4, 5, '#555a62'); Rc(g, 6, 5, 4, 1, '#e8ecf0'); Rc(g, 6, 5, 1, 5, '#c2c7ce'); Rc(g, 7, 7, 2, 2, '#14141a'); P(g, 7, 6, '#aeb3ba');
  };
  ART.furnace = (g, r, id) => {
    cobble(g, id, '#9a9ea2', 8, .45);
    Rc(g, 2, 1, 12, 3, '#3a3c42'); Rc(g, 2, 1, 12, 1, '#6a6d74'); for (let x = 3; x < 13; x += 2) P(g, x, 2, '#1a1a1e');
    Rc(g, 3, 6, 10, 8, '#16161a'); Rc(g, 4, 5, 8, 1, '#16161a'); Rc(g, 3, 6, 10, 1, '#5a5c62');
    Rc(g, 4, 9, 8, 4, '#c8400c'); Rc(g, 5, 8, 6, 5, '#f07a1c'); Rc(g, 6, 10, 4, 3, '#ffd04a'); Rc(g, 7, 11, 2, 2, '#fff2b0');
    for (let x = 4; x < 12; x += 2) Rc(g, x, 6, 1, 7, 'rgba(10,10,14,.75)');
    Rc(g, 3, 14, 10, 1, '#5a5c62');
  };
  ART.torch = g => {
    Rc(g, 7, 7, 2, 9, '#7a5230'); Rc(g, 7, 7, 1, 9, '#a97c46'); Rc(g, 8, 7, 1, 9, '#4e3218'); Rc(g, 6, 7, 4, 1, '#3a2616');
    Rc(g, 7, 1, 2, 1, '#f06a10'); Rc(g, 6, 2, 4, 1, '#f08a18'); Rc(g, 5, 3, 6, 3, '#f08a18'); Rc(g, 6, 6, 4, 1, '#d8540c');
    Rc(g, 6, 3, 4, 3, '#ffb630'); Rc(g, 7, 2, 2, 2, '#ffd860'); Rc(g, 7, 4, 2, 2, '#fff2b0');
    for (const [x, y] of [[4, 4], [11, 4], [5, 2], [10, 2]]) P(g, x, y, 'rgba(255,170,50,.3)');
  };
  ART.glowstone = (g, r, id) => {
    const V = vor(8, id * 9 + 4);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = V(x + .5, y + .5);
      if (v.e < .9) P(g, x, y, '#a8681c'); else P(g, x, y, mix('#ffe48a', '#e0a030', clamp(v.d / 5, 0, 1) * .8 + (v.dx + v.dy > 0 ? .12 : 0)));
    }
    for (let i = 0; i < 6; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#ffffff'); bevel(g, .2, .22);
  };
  ART.sun_lamp = g => {
    Rc(g, 0, 0, 16, 16, '#8a5a1a'); Rc(g, 1, 1, 14, 14, '#d8a03a'); Rc(g, 1, 1, 14, 1, '#f4cc66'); Rc(g, 1, 1, 1, 14, '#f4cc66'); Rc(g, 1, 14, 14, 1, '#a8741e'); Rc(g, 14, 1, 1, 14, '#a8741e');
    Rc(g, 3, 3, 10, 10, '#a8661c'); Rc(g, 4, 4, 8, 8, '#ffe08a'); Rc(g, 5, 5, 6, 6, '#fff2b8'); Rc(g, 6, 6, 4, 4, '#ffffff');
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) P(g, x, y, '#5a3a0c');
    Rc(g, 7, 3, 2, 1, '#fff2b8'); Rc(g, 7, 12, 2, 1, '#fff2b8'); Rc(g, 3, 7, 1, 2, '#fff2b8'); Rc(g, 12, 7, 1, 2, '#fff2b8');
  };
  ART.slime_block = (g, r, id) => {
    Rc(g, 0, 0, 16, 16, '#3f9c3c'); Rc(g, 0, 0, 16, 1, '#62c85a'); Rc(g, 0, 0, 1, 16, '#62c85a'); Rc(g, 15, 0, 1, 16, '#2a7a2a'); Rc(g, 0, 15, 16, 1, '#2a7a2a');
    Rc(g, 3, 3, 10, 10, '#74dc68'); Rc(g, 3, 3, 10, 1, '#b4f4a8'); Rc(g, 3, 3, 1, 10, '#b4f4a8'); Rc(g, 12, 3, 1, 10, '#4aa840'); Rc(g, 3, 12, 10, 1, '#4aa840');
    for (const [x, y] of [[5, 5], [9, 7], [6, 9], [10, 10]]) { P(g, x, y, '#d6ffd0'); P(g, x + 1, y, '#9ae890'); }
  };
  // ---------------------------------------------------------------- manufactured
  ART.tnt = g => {
    Rc(g, 0, 0, 16, 16, '#cc3a2c');
    for (let x = 0; x < 16; x++) { const m = x & 3; if (m === 3) Rc(g, x, 0, 1, 16, '#8e2018'); else if (m === 0) Rc(g, x, 0, 1, 16, '#e45a46'); }
    for (const y of [0, 13]) { Rc(g, 0, y, 16, 3, '#d8c8a0'); Rc(g, 0, y, 16, 1, '#f0e4c4'); Rc(g, 0, y + 2, 16, 1, '#8a7a58'); for (let x = 1; x < 16; x += 3) P(g, x, y + 1, '#a8966e'); }
    Rc(g, 0, 5, 16, 6, '#f2ead8'); Rc(g, 0, 5, 16, 1, '#ffffff'); Rc(g, 0, 10, 16, 1, '#b8ae98');
    g.fillStyle = '#1e1e22';
    g.fillRect(1, 6, 3, 1); g.fillRect(2, 7, 1, 3); g.fillRect(6, 6, 1, 4); g.fillRect(8, 6, 1, 4); g.fillRect(7, 7, 1, 2); g.fillRect(11, 6, 3, 1); g.fillRect(12, 7, 1, 3);
  };
  ART.brick = (g, r, id) => {
    Rc(g, 0, 0, 16, 16, '#d2c8bc');
    const cols = ['#b2503c', '#a24632', '#c05c44', '#9a4030'];
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? 4 : 0;
      for (let k = -1; k < 3; k++) {
        const x0 = off + k * 8, y0 = row * 4, c = cols[(row * 3 + k + 2 + id) & 3], w = 7;
        const xa = Math.max(0, x0), xb = Math.min(16, x0 + w);
        if (xb <= xa) continue;
        Rc(g, xa, y0, xb - xa, 3, c); Rc(g, xa, y0, xb - xa, 1, mul(c, 1.28)); Rc(g, xa, y0 + 2, xb - xa, 1, mul(c, .72));
        for (let i = 0; i < 2; i++) { const px = xa + (r() * (xb - xa) | 0); P(g, px, y0 + 1, mul(c, .84)); }
      }
    }
  };
  const brickStone = col => (g, r, id) => {
    Rc(g, 0, 0, 16, 16, mul(col, .42));
    for (let row = 0; row < 2; row++) {
      const y0 = row * 8, off = row ? 4 : 0;
      for (let k = -1; k < 2; k++) {
        const x0 = off + k * 12 - (row ? 0 : 0), w = 11, xa = Math.max(0, x0 + (row ? 0 : 0)), xb = Math.min(16, x0 + w);
        if (xb <= xa) continue;
        const c = mul(col, .88 + hash2(row, k + 3, id) * .26);
        Rc(g, xa, y0, xb - xa, 7, c); Rc(g, xa, y0, xb - xa, 1, mul(c, 1.25)); Rc(g, xa, y0, 1, 7, mul(c, 1.2)); Rc(g, xa, y0 + 6, xb - xa, 1, mul(c, .72)); Rc(g, xb - 1, y0, 1, 7, mul(c, .75));
        for (let i = 0; i < 3; i++) P(g, xa + 1 + (r() * Math.max(1, xb - xa - 2) | 0), y0 + 2 + (r() * 3 | 0), mul(c, 1 + (r() - .5) * .22));
      }
    }
  };
  ART.stone_brick = brickStone('#9a9ea2');
  ART.marble_brick = brickStone('#e4e0da'); ART.granite_brick = brickStone('#a86f5c'); ART.basalt_brick = brickStone('#55525c');
  ART.deep_brick = brickStone('#4b4d5a'); ART.ice_brick = brickStone('#a8d8f8'); ART.snow_brick = brickStone('#e8f0fa');
  ART.smooth_stone = (g, r, id) => {
    blot(g, id, '#a8acb0', [.95, 1, 1.04], 2, 1.2);
    Rc(g, 1, 1, 14, 1, 'rgba(255,255,255,.2)'); Rc(g, 1, 14, 14, 1, 'rgba(0,0,0,.14)'); Rc(g, 1, 1, 1, 14, 'rgba(255,255,255,.14)'); Rc(g, 14, 1, 1, 14, 'rgba(0,0,0,.1)');
    bevel(g, .3, .3);
  };
  const woolTex = col => (g, r, id) => {
    Rc(g, 0, 0, 16, 16, col);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const m = (x + y) & 3; if (m === 0) P(g, x, y, mul(col, .86)); else if (m === 2) P(g, x, y, mul(col, 1.1)); }
    for (let i = 0; i < 5; i++) { const x = r() * 14 | 0, y = r() * 14 | 0; P(g, x, y, mul(col, 1.22)); P(g, x + 1, y + 1, mul(col, .74)); }
    bevel(g, .16, .22);
  };
  ART.wool = woolTex('#ececec'); ART.red_wool = woolTex('#c4302c'); ART.black_wool = woolTex('#34343a');
  ART.blue_wool = woolTex('#2f5fc8'); ART.green_wool = woolTex('#3c8a34'); ART.yellow_wool = woolTex('#e8c830'); ART.orange_wool = woolTex('#e07a22'); ART.purple_wool = woolTex('#8a3ab8');
  const cap = (base, spot, big) => (g, r, id) => {
    blot(g, id, base, [.82, .94, 1, 1.1], 4, 1.6);
    const sp = big ? [[2, 2], [9, 3], [5, 9], [12, 11], [1, 13]] : [[3, 3], [10, 2], [6, 10], [13, 12]];
    for (const [x, y] of sp) { const w = big ? 3 : 2; Rc(g, x, y, w, w - 1 + (big ? 1 : 0), spot); Rc(g, x, y + (big ? 2 : 1), w, 1, mul(spot, .78)); P(g, x, y, mul(spot, 1.1)); }
    bevel(g, .14, .22);
  };
  ART.red_cap = cap('#c4302b', '#f6ecdc', true); ART.brown_cap = cap('#8a6140', '#b98c62', false);
  const metal = col => (g, r, id) => {
    Rc(g, 0, 0, 16, 16, mul(col, .6)); Rc(g, 1, 1, 14, 14, col);
    Rc(g, 1, 1, 14, 1, mul(col, 1.3)); Rc(g, 1, 1, 1, 14, mul(col, 1.22)); Rc(g, 1, 14, 14, 1, mul(col, .8)); Rc(g, 14, 1, 1, 14, mul(col, .82));
    Rc(g, 3, 3, 10, 10, mul(col, .88)); Rc(g, 3, 3, 10, 1, mul(col, .7)); Rc(g, 3, 3, 1, 10, mul(col, .72)); Rc(g, 3, 12, 10, 1, mul(col, 1.18)); Rc(g, 12, 3, 1, 10, mul(col, 1.15));
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { P(g, x, y, mul(col, 1.4)); }
    for (let i = 0; i < 5; i++) P(g, 4 + i, 10 - i, 'rgba(255,255,255,.3)');
  };
  const gemBlock = col => (g, r, id) => {
    Rc(g, 0, 0, 16, 16, mul(col, .5));
    for (const [x0, y0] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
      Rc(g, x0 + 1, y0 + 1, 6, 6, col);
      for (let i = 0; i < 6; i++) { P(g, x0 + 1 + i, y0 + 1, mul(col, 1.4)); P(g, x0 + 1, y0 + 1 + i, mul(col, 1.3)); P(g, x0 + 6, y0 + 1 + i, mul(col, .72)); P(g, x0 + 1 + i, y0 + 6, mul(col, .7)); }
      Rc(g, x0 + 2, y0 + 2, 2, 2, mix(col, '#ffffff', .6)); P(g, x0 + 4, y0 + 4, mul(col, .84));
    }
  };
  ART.coal_block = (g, r, id) => { cobble(g, id, '#3a3a42', 6, .3); for (let i = 0; i < 10; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#7c7c8a'); bevel(g, .1, .3); };
  ART.copper_block = metal('#d0744a'); ART.iron_block = metal('#d4d8dc'); ART.gold_block = metal('#f2c82e');
  ART.diamond_block = gemBlock('#46d8d2'); ART.ruby_block = gemBlock('#d8224a'); ART.emerald_block = gemBlock('#22c060');
  ART.mythril_block = (g, r, id) => { metal('#8abcf0')(g, r, id); for (const [x, y] of [[5, 5], [10, 8], [7, 10]]) { P(g, x, y, '#ffffff'); P(g, x - 1, y, 'rgba(255,255,255,.55)'); P(g, x + 1, y, 'rgba(255,255,255,.55)'); P(g, x, y - 1, 'rgba(255,255,255,.55)'); P(g, x, y + 1, 'rgba(255,255,255,.55)'); } };
  ART.voidite_block = (g, r, id) => { metal('#5a2488')(g, r, id); Rc(g, 7, 4, 2, 8, '#e27aff'); Rc(g, 4, 7, 8, 2, '#e27aff'); Rc(g, 7, 7, 2, 2, '#ffffff'); P(g, 7, 3, 'rgba(226,122,255,.5)'); P(g, 8, 12, 'rgba(226,122,255,.5)'); };
  // ---------------------------------------------------------------- foliage
  const leaves = (base, pal, holes) => (g, r, id) => {
    blotPal(g, id, pal, 4, 2);
    for (let i = 0; i < 20; i++) { const x = r() * 15 | 0, y = r() * 15 | 0; P(g, x, y, mul(base, 1.35)); P(g, x + 1, y + 1, mul(base, .5)); }
    for (let i = 0; i < holes; i++) g.clearRect(r() * 16 | 0, r() * 16 | 0, 1, 1);
  };
  ART.leaves = leaves('#3a8a2a', ['#256a1c', '#2f8226', '#3a9a2e', '#4cb23a'], 12);
  ART.jungle_leaves = leaves('#1f7a24', ['#12581a', '#1a7022', '#238a2a', '#33a838'], 12);
  ART.swamp_leaves = (g, r, id) => { leaves('#3a5a28', ['#2a4420', '#365428', '#446a30', '#587e3a'], 9)(g, r, id); for (let i = 0; i < 7; i++) P(g, r() * 16 | 0, r() * 16 | 0, '#8a9a44'); };
  ART.spruce_leaves = (g, r, id) => {
    blotPal(g, id, ['#1c4636', '#265a46', '#306a54'], 4, 1.8);
    for (let i = 0; i < 14; i++) { const x = r() * 13 | 0, y = r() * 13 | 0; P(g, x, y, '#5aa07c'); P(g, x + 1, y + 1, '#4a8a6a'); P(g, x + 2, y + 2, '#16382c'); }
    for (let i = 0; i < 10; i++) g.clearRect(r() * 16 | 0, r() * 16 | 0, 1, 1);
  };
  // small mushrooms: one big one with a speckled cap and a little one beside it
  const shroom = (cap, light, dark, spot) => g => {
    Rc(g, 7, 9, 3, 6, '#e8dcc0'); Rc(g, 7, 9, 1, 6, '#fbf2dc'); Rc(g, 9, 9, 1, 6, '#b8a888'); Rc(g, 6, 14, 5, 1, '#8a7a5a');
    Rc(g, 6, 4, 5, 1, cap); Rc(g, 4, 5, 9, 1, cap); Rc(g, 3, 6, 11, 3, cap); Rc(g, 4, 9, 9, 1, dark); Rc(g, 5, 10, 7, 0, dark);
    Rc(g, 6, 4, 4, 1, light); Rc(g, 4, 5, 6, 1, light); Rc(g, 3, 6, 2, 2, light); Rc(g, 13, 6, 1, 3, dark); Rc(g, 12, 5, 1, 1, dark); Rc(g, 4, 8, 9, 1, mul(cap, .82));
    for (const [x, y, w] of [[5, 5, 2], [10, 6, 2], [7, 7, 2], [4, 7, 1]]) Rc(g, x, y, w, 1, spot);
    Rc(g, 3, 13, 2, 2, '#e8dcc0'); Rc(g, 3, 13, 1, 2, '#fbf2dc'); Rc(g, 1, 11, 5, 2, cap); Rc(g, 2, 10, 3, 1, cap); Rc(g, 2, 10, 2, 1, light); Rc(g, 1, 12, 5, 1, dark); P(g, 3, 11, spot);
  };
  ART.red_mushroom = shroom('#d8302a', '#f2685a', '#8a1a16', '#fff4e4');
  ART.brown_mushroom = shroom('#946640', '#b88a5e', '#5e3e24', '#c9a27a');
  ART.sapling = (g, r, id) => {
    Rc(g, 7, 9, 2, 7, '#6a4a2a'); Rc(g, 7, 9, 1, 7, '#8a6a3c'); P(g, 6, 12, '#6a4a2a'); P(g, 9, 11, '#6a4a2a');
    for (const [cx, cy, rd] of [[8, 4, 3], [4, 8, 2], [12, 8, 2]]) for (let y = -rd; y <= rd; y++) for (let x = -rd; x <= rd; x++) if (x * x + y * y <= rd * rd + 1) P(g, cx + x, cy + y, (x + y < 0) ? '#58b840' : (x + y > 1 ? '#2a7a22' : '#3f9a30'));
    P(g, 7, 3, '#a4e078'); P(g, 3, 7, '#a4e078'); P(g, 11, 7, '#a4e078');
  };
  for (let s = 0; s < 4; s++) ART['wheat_' + s] = (g, r, id) => {
    const xs = s === 0 ? [3, 8, 12] : [1, 4, 7, 10, 13];
    for (const x of xs) {
      const h = [3, 7, 11, 13][s] + (r() * 2 | 0), top = 16 - h, stem = s === 3 ? '#c8a43a' : s === 2 ? '#98b83a' : '#4ea838';
      Rc(g, x, top, 1, h, stem); P(g, x, top + h - 1, mul(stem, .6));
      if (s < 3) { P(g, x - 1, top + 1 + (s === 0 ? 0 : 2), '#74d048'); P(g, x + 1, top + 3 + (s === 0 ? 0 : 1), '#74d048'); if (s === 0) P(g, x, top - 0, '#8ae85c'); }
      if (s >= 2) { const hc = s === 3 ? '#f4d45a' : '#c0d848'; Rc(g, x - 1, top - 1, 3, 4, hc); Rc(g, x, top - 2, 1, 1, hc); P(g, x - 1, top - 1, mul(hc, 1.2)); P(g, x + 1, top + 2, mul(hc, .7)); P(g, x, top + 1, mul(hc, .75)); if (s === 3) { P(g, x - 2, top, '#e4be40'); P(g, x + 2, top + 1, '#e4be40'); } }
    }
  };
  ART.reed = (g, r, id) => {
    for (const [x, c] of [[2, '#7aa83e'], [5, '#5e8a30'], [9, '#86b248'], [13, '#5e8a30']]) {
      Rc(g, x, 0, 1, 16, c); Rc(g, x + 1, 0, 1, 16, mul(c, .66)); for (let y = 3; y < 16; y += 5) { Rc(g, x - 0, y, 2, 1, mul(c, .5)); }
      const y = 3 + (r() * 9 | 0), d = x < 8 ? 1 : -1; P(g, x + d, y, c); P(g, x + d * 2, y - 1, c);
    }
  };
  ART.reed_top = (g, r, id) => {
    for (const [x, top, head, c] of [[3, 7, 0, '#7aa83e'], [8, 4, 1, '#86b248'], [12, 6, 1, '#5e8a30'], [6, 9, 0, '#5e8a30']]) {
      Rc(g, x, top, 1, 16 - top, c); Rc(g, x + 1, top, 1, 16 - top, mul(c, .66)); for (let y = top + 3; y < 16; y += 5) Rc(g, x, y, 2, 1, mul(c, .5));
      if (head) { Rc(g, x - 1, top - 5, 3, 5, '#6a3f1f'); Rc(g, x - 1, top - 5, 1, 5, '#8e5e2e'); Rc(g, x + 1, top - 5, 1, 5, '#3e2410'); Rc(g, x, top - 7, 1, 2, '#b4a470'); P(g, x, top - 4, '#a8743c'); }
    }
  };
  // ---------------------------------------------------------------- doors, ladder, beds
  const DPAL = { palm: ['#d8b878', '#8a6a34', '#bc9c5c'], scorched: ['#3c3234', '#171214', '#2c2426'], oak: ['#b8905a', '#6e4a22', '#9a7440'], spruce: ['#7e5c3a', '#3e2a16', '#664a2c'], jungle: ['#bc7e5c', '#7a4a2c', '#a06448'], swamp: ['#8a4640', '#4a2422', '#733a36'] };
  const IRON = ['#9aa0a8', '#d4d8de', '#4a4e56'];
  function palmDoor(g, top) {      // bamboo canes, rope lashings, a sunset window and a shell handle
    for (let x = 0; x < 16; x += 3) { Rc(g, x, 0, 3, 16, '#d8b868'); Rc(g, x, 0, 1, 16, '#f4dc98'); Rc(g, x + 2, 0, 1, 16, '#8a6a34'); for (let y = (x * 5) % 7 + 1; y < 16; y += 7) Rc(g, x, y, 3, 1, '#a8843c'); }
    for (const y of top ? [12] : [2, 12]) { Rc(g, 0, y, 16, 2, '#8a5a2a'); for (let x = 0; x < 16; x += 3) { P(g, x, y, '#e8c080'); P(g, x + 1, y + 1, '#4a2c10'); } }
    if (top) { Rc(g, 3, 2, 10, 8, '#5a3a18'); Rc(g, 4, 1, 8, 1, '#5a3a18'); Rc(g, 4, 3, 8, 4, '#f8a050'); Rc(g, 5, 2, 6, 1, '#e87860'); Rc(g, 5, 4, 4, 3, '#ffe070'); Rc(g, 4, 7, 8, 2, '#2a8ac0'); Rc(g, 5, 7, 3, 1, '#a8e0f0'); Rc(g, 10, 4, 1, 4, '#2a1a0c'); Rc(g, 8, 3, 5, 1, '#1f5a1a'); P(g, 8, 4, '#1f5a1a'); P(g, 12, 4, '#1f5a1a'); }
    else { Rc(g, 11, 6, 2, 1, '#f4a8a0'); Rc(g, 10, 7, 4, 2, '#f8d0c0'); P(g, 11, 8, '#c87870'); P(g, 12, 8, '#c87870'); }
  }
  function scorchedDoor(g, r, top) {      // charred timber split by embers, riveted iron, a furnace grate
    for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) P(g, x, y, mul(x % 5 === 0 ? '#141012' : '#362c2e', .85 + r() * .35));
    let x = 3 + (r() * 3 | 0); for (let y = 0; y < 16; y++) { x += (r() * 3 | 0) - 1; P(g, x, y, '#ff7a1a'); P(g, x + 1, y, '#8a1e06'); }
    for (const y of top ? [12] : [2, 12]) { Rc(g, 0, y, 16, 2, '#4a4c54'); Rc(g, 0, y, 16, 1, '#7a7e88'); for (let i = 1; i < 16; i += 4) { P(g, i, y - 1, '#9a9ea8'); P(g, i, y, '#e0e4ec'); } }
    if (top) { Rc(g, 3, 2, 10, 8, '#6a6c76'); Rc(g, 4, 3, 8, 6, '#a8300a'); Rc(g, 4, 6, 8, 3, '#ff8a1a'); Rc(g, 5, 8, 6, 1, '#ffd050'); for (let i = 5; i < 12; i += 3) Rc(g, i, 3, 1, 6, '#1a1416'); }
    else { Rc(g, 10, 6, 4, 4, '#9a9ea8'); Rc(g, 11, 7, 2, 2, '#14101a'); P(g, 11, 7, '#ff7a1a'); P(g, 12, 7, '#ff7a1a'); }
  }
  function doorClosed(g, r, wood, top, id) {
    if (wood === 'palm') return palmDoor(g, top);
    if (wood === 'scorched') return scorchedDoor(g, r, top);
    const [base, dark] = DPAL[wood];
    for (let b = 0; b < 4; b++) {
      const t = [1, .93, 1.05, .97][(b + id) & 3], x0 = b * 4;
      Rc(g, x0, 0, 4, 16, mul(base, t)); Rc(g, x0, 0, 1, 16, mul(base, t * 1.18)); Rc(g, x0 + 3, 0, 1, 16, mul(base, .6));
      Rc(g, x0 + 1 + (b & 1), 2 + ((b * 5) & 7), 1, 3, mul(base, t * .82));
    }
    Rc(g, 0, top ? 0 : 15, 16, 1, dark); Rc(g, 0, top ? 0 : 15, 16, 1, 'rgba(0,0,0,.35)');
    if (wood === 'jungle' && top) {
      Rc(g, 3, 3, 10, 8, dark); Rc(g, 4, 4, 8, 6, '#6d94ac'); Rc(g, 4, 4, 3, 2, '#bfe0f0'); Rc(g, 9, 7, 3, 2, '#a2cce0'); Rc(g, 7, 4, 2, 6, dark); Rc(g, 4, 6, 8, 1, dark);
      P(g, 4, 4, '#ffffff'); Rc(g, 3, 11, 10, 1, mul(dark, .7));
    } else if (wood === 'swamp') {          // dark crossbars and a few clumps of moss
      for (const y of top ? [4, 11] : [3, 11]) { Rc(g, 0, y, 16, 2, dark); Rc(g, 0, y, 16, 1, mul(dark, 1.35)); P(g, 3, y, '#1a0c0c'); P(g, 12, y, '#1a0c0c'); }
      for (let i = 0; i < 6; i++) { const x = 1 + (r() * 13 | 0), y = (top ? 0 : 5) + (r() * 9 | 0); P(g, x, y, '#6a8a3a'); P(g, x + 1, y, '#4a6a28'); P(g, x, y + 1, '#8aaa4a'); }
    } else if (wood === 'spruce') {
      for (let i = 0; i < 12; i++) { P(g, 2 + i, 13 - i + (top ? -1 : 0) + 0, dark); P(g, 3 + i, 13 - i, mul(dark, .75)); }
      Rc(g, 1, top ? 12 : 2, 14, 1, mul(IRON[2], 1)); Rc(g, 1, top ? 12 : 2, 14, 1, IRON[0]);
    } else for (const y of top ? [11] : [3]) { Rc(g, 0, y, 16, 2, IRON[0]); Rc(g, 0, y, 16, 1, IRON[1]); Rc(g, 0, y + 1, 16, 1, IRON[2]); P(g, 3, y, '#ffffff'); P(g, 12, y, '#ffffff'); }
    if (!top) { Rc(g, 11, 7, 3, 3, '#6a4a14'); Rc(g, 11, 7, 2, 2, '#e0b040'); P(g, 11, 7, '#fff4a8'); Rc(g, 12, 9, 1, 1, '#8a6a1a'); }
    Rc(g, 0, 0, 1, 16, 'rgba(0,0,0,.25)'); Rc(g, 15, 0, 1, 16, 'rgba(255,255,255,.12)');
  }
  function doorOpen(g, r, wood, top, side, id) {
    const [base, dark] = DPAL[wood], x0 = side === 'L' ? 0 : 12;
    for (let x = 0; x < 4; x++) { const t = [1.12, 1, .94, .72][side === 'L' ? x : 3 - x]; Rc(g, x0 + x, 0, 1, 16, mul(base, t)); }
    for (let y = 2; y < 16; y += 5) Rc(g, x0 + 1, y, 2, 1, mul(base, .62));
    Rc(g, x0, top ? 0 : 15, 4, 1, dark);
    const hx0 = side === 'L' ? 0 : 15;
    for (const y of top ? [3, 11] : [3, 11]) { Rc(g, hx0, y, 1, 2, IRON[0]); P(g, hx0, y, IRON[1]); }
    Rc(g, side === 'L' ? 3 : 12, top ? 5 : 6, 1, 5, 'rgba(0,0,0,.18)');
  }
  for (const [w] of DOORWOODS) {
    const o = DOORIDS[w];
    ART['door_' + w + '_cb'] = (g, r, id) => doorClosed(g, r, w, false, id); ART['door_' + w + '_ct'] = (g, r, id) => doorClosed(g, r, w, true, id);
    ART['door_' + w + '_obl'] = (g, r, id) => doorOpen(g, r, w, false, 'L', id); ART['door_' + w + '_obr'] = (g, r, id) => doorOpen(g, r, w, false, 'R', id);
    ART['door_' + w + '_otl'] = (g, r, id) => doorOpen(g, r, w, true, 'L', id); ART['door_' + w + '_otr'] = (g, r, id) => doorOpen(g, r, w, true, 'R', id);
  }
  ART.ladder = g => {
    for (const x of [2, 11]) { Rc(g, x, 0, 3, 16, '#6a4220'); Rc(g, x, 0, 1, 16, '#c08850'); Rc(g, x + 2, 0, 1, 16, '#3e2410'); for (let y = 1; y < 16; y += 4) P(g, x + 1, y, '#8a5a2c'); }
    for (let y = 2; y < 16; y += 5) { Rc(g, 5, y, 6, 2, '#b07a3c'); Rc(g, 5, y, 6, 1, '#d9a45e'); Rc(g, 5, y + 2, 6, 1, 'rgba(40,22,8,.55)'); P(g, 3, y, '#d8d8d8'); P(g, 12, y, '#d8d8d8'); P(g, 4, y + 1, 'rgba(0,0,0,.3)'); }
  };
  function bedTile(g, r, col, head) {
    const wood = '#6e4624', woodD = '#3e2610', woodL = '#a87a44';
    Rc(g, head ? 0 : 13, 12, 3, 4, woodD); Rc(g, head ? 0 : 13, 12, 1, 4, wood);
    Rc(g, 0, 11, 16, 2, wood); Rc(g, 0, 11, 16, 1, woodL); Rc(g, 0, 12, 16, 1, woodD);
    const bx = head ? 0 : 13, by = head ? 2 : 6;
    Rc(g, bx, by, 3, 16 - by, wood); Rc(g, bx, by, 3, 1, woodL); Rc(g, bx, by, 1, 16 - by, woodL); Rc(g, bx + 2, by + 1, 1, 15 - by, woodD);
    P(g, bx + 1, by + 3, woodD); P(g, bx + 1, by + 7, woodD);
    const m0 = head ? 3 : 0, m1 = head ? 16 : 13;
    Rc(g, m0, 7, m1 - m0, 4, '#f6f4ee'); Rc(g, m0, 10, m1 - m0, 1, '#d2cfc4');
    if (head) { Rc(g, 4, 4, 7, 4, '#ffffff'); Rc(g, 4, 7, 7, 1, '#cbd0da'); Rc(g, 10, 4, 1, 4, '#cbd0da'); Rc(g, 5, 5, 3, 1, '#e8ecf4'); P(g, 4, 4, '#dde3ee'); P(g, 10, 4, '#dde3ee'); }
    const b0 = head ? 12 : 0, b1 = head ? 16 : 13;
    Rc(g, b0, 6, b1 - b0, 5, col); Rc(g, b0, 6, b1 - b0, 1, mul(col, 1.3)); Rc(g, b0, 10, b1 - b0, 1, mul(col, .68));
    for (let x = b0 + 1; x < b1; x += 3) { Rc(g, x, 7, 1, 3, mul(col, .84)); }
    Rc(g, b0, 8, b1 - b0, 1, mul(col, 1.12));
    if (head) { Rc(g, 11, 6, 1, 5, '#ffffff'); Rc(g, 12, 7, 1, 3, mul(col, .78)); }
    for (let i = 0; i < 4; i++) P(g, b0 + (r() * (b1 - b0) | 0), 7 + (r() * 3 | 0), 'rgba(255,255,255,.18)');
  }
  for (const bc of BEDCOLS) { const K = bc[0].toUpperCase(); ART['bed_' + bc[0] + '_head'] = (g, r) => bedTile(g, r, bc[2], true); ART['bed_' + bc[0] + '_foot'] = (g, r) => bedTile(g, r, bc[2], false); }
  // stalactites / stalagmites: banded cel shading
  function dripTex(id, col, hang, base) {
    T16(id, (g, r) => {
      for (let y = 0; y < 16; y++) {
        const t = hang ? y / 15 : 1 - y / 15, hw = base ? 7 - 3 * t : 4 - 3.3 * t, j = Math.round((hash2(y, 2, id) - .5) * 1.2);
        const x0 = Math.round(8 - hw + j), x1 = Math.round(8 + hw + j * .5), w = x1 - x0;
        for (let x = x0; x < x1; x++) { const f = w > 1 ? (x - x0) / (w - 1) : .5; P(g, x, y, mul(col, f < .3 ? 1.22 : f < .7 ? 1 : .74)); }
        if (w > 2) { P(g, x0, y, mul(col, .5)); P(g, x1 - 1, y, mul(col, .46)); }
        if (y % 5 === 2 && w > 3) Rc(g, x0 + 1, y, w - 2, 1, 'rgba(0,0,0,.14)');
      }
      P(g, 8, hang ? 15 : 0, mul(col, 1.4));
    });
  }
  ART.creation_altar = g => {
    Rc(g, 1, 13, 14, 3, '#1c1030'); Rc(g, 1, 13, 14, 1, '#4a2a8a');                       // obsidian foot
    Rc(g, 4, 8, 8, 5, '#2c2838'); Rc(g, 4, 8, 1, 5, '#4a4460'); Rc(g, 11, 8, 1, 5, '#171420');   // abyssal pillar
    for (const [x, y] of [[7, 9], [8, 10], [6, 11], [9, 11]]) P(g, x, y, '#c040ff');
    Rc(g, 0, 6, 16, 2, '#8abcf0'); Rc(g, 0, 6, 16, 1, '#e8f6ff'); Rc(g, 1, 8, 14, 1, '#4c7cb6');  // mythril top
    for (const x of [1, 13]) { Rc(g, x, 3, 2, 3, '#8abcf0'); Rc(g, x, 2, 2, 1, '#e27aff'); }
    Rc(g, 7, 0, 2, 1, '#e27aff'); Rc(g, 6, 1, 4, 3, '#c040ff'); Rc(g, 7, 4, 2, 1, '#7a28b0'); P(g, 7, 1, '#ffffff');   // floating voidite
  };
  const coralTex = (base, light, dark) => (g, r, id) => {
    blotPal(g, id, [dark, base, base, light], 4, 1.8);
    for (let i = 0; i < 10; i++) { const x = 1 + (r() * 13 | 0), y = 2 + (r() * 12 | 0); Rc(g, x, y, 2, 2, dark); Rc(g, x, y - 1, 2, 1, light); }
    bevel(g, .18, .24);
  };
  ART.pink_coral = coralTex('#e0508c', '#ff94bc', '#a82c64'); ART.orange_coral = coralTex('#ee7c1c', '#ffb454', '#ac4c08'); ART.purple_coral = coralTex('#8a42c4', '#bc7cec', '#582488');
  ART.brain_coral = (g, r, id) => {
    blotPal(g, id, ['#d0ac30', '#dcbc3c', '#ead058'], 4, 1.5);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (((y + Math.round(Math.sin(x * .9 + (y >> 2) * 2) * 1.4)) & 3) === 0) P(g, x, y, '#8e6c14');
    bevel(g, .18, .24);
  };
  ART.scorched_log = (g, r, id) => {      // charred bark with a few dying embers
    bark('#262022', 4)(g, r, id);
    for (let i = 0; i < 4; i++) { const x = 1 + (r() * 14 | 0), y = 1 + (r() * 13 | 0); Rc(g, x, y, 1, 2, '#c8480e'); P(g, x, y + 1, '#ff9a2a'); }
  };
  ART.scorched_planks = planks('#3a3032', true); ART.scorched_table = tableTex('#342a2c', '#1c1618', '#281f22');
  ART.dead_bush = g => { for (const [x, y, w, h] of [[7,8,2,8],[4,10,3,1],[3,7,1,3],[9,9,4,1],[12,5,1,4],[6,5,1,4]]) Rc(g, x, y, w, h, '#8a6a3a'); };
  for (let n = 1; n < 4; n++) ART[n > 1 ? 'snow_tile_' + n : 'snow_tile'] = g => { Rc(g, 0, 16 - 4 * n, 16, 4 * n, '#e2eefa'); Rc(g, 0, 16 - 4 * n, 16, 1, '#ffffff'); };
  ART.fungal_slime_block = cap('#8a4ab8', '#d8b8f0');
  ART.seaweed = g => { for (const [x, t] of [[3, 6], [7, 2], [11, 8]]) for (let y = t; y < 16; y++) Rc(g, x + ((y >> 2) & 1), y, 2, 1, '#2f9a5a'); };
  ART.kelp = g => { Rc(g, 7, 0, 2, 16, '#3f6a1e'); for (let y = 1; y < 16; y += 4) { Rc(g, 3, y, 4, 2, '#6c9a2a'); Rc(g, 9, y + 2, 4, 2, '#6c9a2a'); } };
  ART.palm_log = bark('#9a7a4a', 3); ART.palm_leaves = leaves('#4fa83a', ['#2f7a24', '#3f9430', '#52ac3c', '#6cc04a'], 14);
  ART.palm_planks = planks('#d8b878', true); ART.palm_table = tableTex('#c8a868', '#8a6a38', '#a88850');
  ART.melon = g => { Rc(g, 0, 0, 16, 16, '#5aa83a'); for (let x = 1; x < 16; x += 4) Rc(g, x, 0, 2, 16, '#2f7a24'); bevel(g, .2, .25); };
  ART.cocoa_pod = g => { Rc(g, 7, 2, 2, 3, '#3f6a20'); Rc(g, 5, 5, 6, 8, '#b8702a'); Rc(g, 7, 5, 1, 8, '#7a4414'); Rc(g, 6, 13, 4, 1, '#7a4414'); };
  ART.banana_bunch = g => { Rc(g, 7, 0, 2, 3, '#5a7a20'); for (const x of [3, 7, 11]) { Rc(g, x, 3, 3, 8, '#f4d030'); Rc(g, x + 1, 11, 2, 2, '#c89a10'); } };
  const Ln = (g, c, x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) P(g, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c); };
  ART.kelp = g => { const X = y => 7 + Math.round(Math.sin(y * Math.PI / 8) * 1.5);
    for (let y = 0; y < 16; y++) { P(g, X(y), y, '#8a9a30'); P(g, X(y) + 1, y, '#4a5a14'); }
    for (const [y, d] of [[1,1],[4,-1],[7,1],[10,-1],[13,1]]) { for (let i = 0; i < 5; i++) { const x = X(y) + (d > 0 ? 2 : -1) + d * i, v = y + (i >> 1); P(g, x, v - 1, '#a8c444'); P(g, x, v, '#6c9a2a'); if (i > 0 && i < 4) P(g, x, v + 1, '#3f6a1e'); } P(g, X(y), y + 2, '#e0d058'); } };
  ART.seaweed = g => { for (const [x, t, c, o] of [[2,7,'#1f7a5a',0],[5,3,'#2fa86a',2],[9,1,'#248a52',4],[12,5,'#3cbc74',1],[7,9,'#167048',3]]) for (let y = t; y < 16; y++) { const v = x + Math.round(Math.sin((y + o) * .9)); P(g, v, y, c); P(g, v + 1, y, mul(c, .65)); if (y === t) P(g, v, y, '#a8f0b0'); else if ((y + o) % 4 === 0) P(g, v - 1, y, mul(c, 1.35)); }
    Rc(g, 1, 15, 4, 1, '#6a5a3a'); Rc(g, 8, 15, 5, 1, '#6a5a3a'); };
  ART.dead_bush = g => { for (const l of [[7,15,7,10],[7,11,3,6],[3,6,2,3],[4,8,1,8],[8,11,12,7],[12,7,14,3],[11,8,15,9],[7,10,6,4],[6,6,4,2],[8,12,9,5],[9,7,11,2]]) Ln(g, '#8a6434', ...l);
    Ln(g, '#5e421e', 8, 15, 8, 11); for (const [x, y] of [[2,3],[14,3],[4,2],[11,2],[6,4],[1,8],[15,9],[9,5]]) P(g, x, y, '#c8a468'); Rc(g, 5, 15, 6, 1, '#5e421e'); };
  ART.banana_bunch = g => { for (const [x, y] of [[0,5],[15,5],[1,1],[14,0]]) { Ln(g, '#3f8a2a', 7, 3, x, y); Ln(g, '#62b83a', 7, 2, x, y - 1); Ln(g, '#2a6a1a', 7, 4, x, y + 1); }
    Rc(g, 7, 0, 2, 8, '#6a7a24');
    for (const [x, y] of [[4,6],[10,6],[7,7],[5,10],[8,11]]) { Rc(g, x, y, 2, 4, '#f6d032'); P(g, x, y, '#8ab030'); P(g, x, y + 1, '#fff08a'); Rc(g, x + 2, y + 1, 1, 2, '#c89a14'); P(g, x + 1, y + 4, '#6a4a10'); } };
  ART.banana_stem = g => { for (let y = 0; y < 16; y++) { Rc(g, 6, y, 4, 1, y % 5 === 4 ? '#5a6a1e' : '#8aa038'); P(g, 6, y, '#b0c458'); P(g, 9, y, '#4e6418'); } Ln(g, '#3f8a2a', 6, 12, 1, 8); Ln(g, '#62b83a', 6, 11, 2, 8); Ln(g, '#3f8a2a', 9, 8, 14, 4); Ln(g, '#62b83a', 9, 7, 13, 4); };
  ART.banana_shoot = g => { Rc(g, 7, 10, 2, 6, '#8aa038'); for (const [x, y] of [[2,8],[13,7],[8,3]]) { Ln(g, '#62b83a', 7, 11, x, y); Ln(g, '#3f8a2a', 8, 11, x + 1, y + 1); } };
  ART.cocoa_pod = g => { Ln(g, '#4a3018', 7, 0, 8, 3); Ln(g, '#4a8a2a', 8, 2, 12, 1);
    [[6,9],[5,10],[4,11],[4,11],[4,11],[4,11],[4,11],[5,10],[5,10],[6,9],[7,8]].forEach(([a, b], i) => { const y = i + 3; Rc(g, a, y, b - a + 1, 1, '#b8621e'); P(g, 6, y, '#8a4412'); P(g, 9, y, '#8a4412'); P(g, 7, y, '#d8822e'); P(g, a, y, '#e89a42'); P(g, b, y, '#7a3a10'); }); };
  ART.cocoa_young = g => { Ln(g, '#4a3018', 7, 2, 8, 6); [[7,8],[6,9],[6,9],[6,9],[7,8]].forEach(([a, b], i) => { Rc(g, a, i + 6, b - a + 1, 1, '#6a9a2a'); P(g, a, i + 6, '#a4d050'); P(g, b, i + 6, '#3f6a1a'); }); };
  ART.melon_sprout = g => { Ln(g, '#4a8a2a', 8, 15, 8, 10); Ln(g, '#4a8a2a', 8, 13, 2, 14); Ln(g, '#4a8a2a', 8, 12, 13, 13); for (const [x, y] of [[4,9],[9,8],[1,12],[12,11]]) { Rc(g, x, y, 3, 3, '#5ab03a'); P(g, x, y, '#a4e868'); P(g, x + 1, y + 1, '#2f7a24'); } };
  ART.palm_sapling = g => { Rc(g, 7, 9, 2, 7, '#9a7a4a'); for (let y = 10; y < 16; y += 2) Rc(g, 7, y, 2, 1, '#6a4a24'); for (const [x, y] of [[1,9],[3,3],[8,1],[13,3],[15,9]]) { Ln(g, '#52ac3c', 8, 9, x, y); Ln(g, '#2f7a24', 8, 10, x, y + 1); } Rc(g, 4, 15, 8, 1, '#d8c878'); };
  // ---------------------------------------------------------------- the pass itself
  ART.void_block = (g, r, id) => { blot(g, id, '#24103e', [.6, .85, 1.1, 1.4], 4, 1.8); Rc(g, 1, 1, 14, 1, '#6a34a8'); Rc(g, 1, 1, 1, 14, '#522688'); Rc(g, 1, 14, 14, 1, '#0a0214'); Rc(g, 14, 1, 1, 14, '#0a0214'); Rc(g, 7, 4, 2, 8, '#451678'); Rc(g, 4, 7, 8, 2, '#451678'); Rc(g, 6, 6, 4, 4, '#05000a'); Rc(g, 7, 7, 2, 2, '#e27aff'); for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]]) P(g, x, y, '#c060ff'); bevel(g, .1, .3); };
  ART.omni_tnt = (g, r, id) => { blot(g, id, '#3a1262', [.7, .9, 1.1], 4, 1.6); for (let x = 3; x < 16; x += 4) Rc(g, x, 0, 1, 16, '#16042a'); for (const y of [1, 12]) { Rc(g, 0, y, 16, 3, '#8abcf0'); Rc(g, 0, y, 16, 1, '#e8f6ff'); Rc(g, 0, y + 2, 16, 1, '#4c7cb6'); for (let x = 1; x < 16; x += 4) P(g, x, y + 1, '#2a4a70'); } Rc(g, 4, 4, 8, 8, '#4c7cb6'); Rc(g, 4, 4, 8, 1, '#e8f6ff'); Rc(g, 5, 5, 6, 6, '#0a0212'); Rc(g, 6, 6, 4, 4, '#a030e0'); Rc(g, 7, 7, 2, 2, '#ffffff'); P(g, 7, 0, '#ff9aff'); P(g, 8, 0, '#ffffff'); bevel(g, .15, .25); };
  const paint = function () {
    const EXTRASTYLE = {}; for (const [id, st] of EXTRA) EXTRASTYLE[id] = st;
    for (let id = 1; id < BLOCKS.length; id++) {
      const b = BLOCKS[id], key = b.key;
      if (ART[key]) { T16(id, ART[key]); continue; }
      if (ORES[key]) { T16(id, orePaint(ORES[key], false)); continue; }
      if (EXTRASTYLE[id] === 'o') { T16(id, orePaint(oreCols(b.col), false)); continue; }
      const dp = DRIP.findIndex(s => s.tipC === id || s.baseC === id || s.tipF === id || s.baseF === id);
      if (dp >= 0) { const s = DRIP[dp], col = ['#8f8f8f', '#5b5b66', '#3a3446'][dp]; dripTex(id, col, id === s.tipC || id === s.baseC, id === s.baseC || id === s.baseF); continue; }
    }
    // deepslate versions of every ore
    for (const bid in DEEPORE) { const bb = BLOCKS[bid]; T16(DEEPORE[bid], orePaint(ORES[bb.key] || oreCols(bb.col), true)); }
    for (const bid in BASALTORE) {      // same nugget layout as the stone version, on basalt
      const bb = BLOCKS[bid], cols = bb.key === 'coal_ore' ? ['#141418', '#9a9aaa', '#000000'] : ORES[bb.key] || oreCols(bb.col);
      T16(BASALTORE[bid], (g, r, id) => { ART.basalt(g, r, id); nuggets(g, +bid, cols[0], cols[1], cols[2]); });
    }
    for (const bid in ABYSSORE) { const bb = BLOCKS[bid]; T16(ABYSSORE[bid], orePaint(ORES[bb.key] || oreCols(bb.col), 2)); }
  };
  return { hx, hex, mul, mix, P, Rc, vor, blot, blotPal, paint };
})();

const ICONX = (() => {
  const { mul, mix } = ARTX;
  const WOOD = '#8a5a2c';
  class Grid {
    constructor() { this.c = new Array(256).fill(null); }
    set(x, y, col) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 16 && y < 16) this.c[y * 16 + x] = col; return this; }
    get(x, y) { return x < 0 || y < 0 || x > 15 || y > 15 ? null : this.c[y * 16 + x]; }
    rect(x, y, w, h, col) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, col); return this; }
    rows(list, col) { for (const [y, a, b] of list) for (let x = a; x <= b; x++) this.set(x, y, col); return this; }
    line(x0, y0, x1, y1, col) {
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy, x = x0, y = y0;
      for (let n = 0; n < 64; n++) { this.set(x, y, col); if (x === x1 && y === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; } }
      return this;
    }
    disc(cx, cy, r, col) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r) this.set(x, y, col); return this; }
    ell(cx, cy, rx, ry, rot, col) {
      const cs = Math.cos(rot || 0), sn = Math.sin(rot || 0);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const dx = x + .5 - cx, dy = y + .5 - cy, u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
        if (u * u / (rx * rx) + v * v / (ry * ry) <= 1) this.set(x, y, col);
      }
      return this;
    }
    tri(x0, y0, x1, y1, x2, y2, col) {
      const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const px = x + .5, py = y + .5;
        const a = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / d, b = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / d, c = 1 - a - b;
        if (a >= 0 && b >= 0 && c >= 0) this.set(x, y, col);
      }
      return this;
    }
    render(g) {
      g.imageSmoothingEnabled = false;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const c = this.c[y * 16 + x];
        if (!c) {
          if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) { g.fillStyle = 'rgba(24,14,10,.9)'; g.fillRect(x * 2, y * 2, 2, 2); }
          continue;
        }
        const lit = !this.get(x - 1, y) || !this.get(x, y - 1), shd = !this.get(x + 1, y) || !this.get(x, y + 1);
        g.fillStyle = lit && !shd ? mix(c, '#ffffff', .28) : shd && !lit ? mul(c, .74) : c;
        g.fillRect(x * 2, y * 2, 2, 2);
      }
    }
  }

  // ------------------------------------------------------------ tools
  function tool(gr, kind, col) {
    if (kind === 'pick') {
      gr.line(1, 14, 10, 4, WOOD); gr.line(2, 14, 10, 5, WOOD);
      for (let t = 0; t <= 1.001; t += .02) {
        const x = (1 - t) ** 2 * 4 + 2 * (1 - t) * t * 13 + t * t * 14, y = (1 - t) ** 2 * 2 + 2 * (1 - t) * t * -1 + t * t * 12;
        const dx = 2 * (1 - t) * 9 + 2 * t * 1, dy = 2 * (1 - t) * -3 + 2 * t * 13;
        gr.set(x, y, col); if (Math.abs(dy) > Math.abs(dx)) gr.set(x - 1, y, col); else gr.set(x, y + 1, col);
      }
    } else if (kind === 'sword') {
      gr.line(5, 10, 13, 2, col); gr.line(6, 10, 14, 2, col); gr.line(6, 9, 13, 2, mul(col, 1.15)); gr.set(14, 1, col); gr.set(15, 1, mul(col, .8));
      gr.line(3, 8, 8, 13, '#6e5638'); gr.line(4, 8, 8, 12, '#6e5638');
      gr.line(4, 11, 1, 14, WOOD); gr.line(5, 11, 2, 14, WOOD); gr.set(0, 15, '#d8a840');
    } else if (kind === 'axe') {
      gr.line(2, 14, 10, 6, WOOD); gr.line(3, 14, 10, 7, WOOD);
      gr.rows([[1, 9, 11], [2, 8, 13], [3, 8, 14], [4, 9, 14], [5, 10, 13], [6, 10, 12]], col);
      gr.line(14, 3, 14, 4, mul(col, 1.25));
    } else if (kind === 'shovel') {
      gr.line(2, 14, 10, 6, WOOD); gr.line(3, 14, 10, 7, WOOD);
      gr.ell(12, 4, 2.6, 3.6, .785, col); gr.set(13, 2, mul(col, 1.25));
    } else if (kind === 'hoe') {
      gr.line(2, 14, 11, 5, WOOD); gr.line(3, 14, 11, 6, WOOD);
      gr.rect(8, 2, 6, 2, col); gr.rect(12, 4, 3, 3, col); gr.set(14, 7, col); gr.set(8, 2, mul(col, 1.25));
    }
  }

  // ------------------------------------------------------------ armor
  function armorIcon(gr, slot, set) {
    const a = ASET[set] || ASET.iron;
    if (slot === 'head') {
      gr.rows([[2, 5, 10], [3, 4, 11], [4, 3, 12], [5, 3, 12], [6, 3, 12], [7, 3, 12], [8, 3, 12], [9, 3, 5], [9, 10, 12], [10, 3, 5], [10, 10, 12], [11, 3, 5], [11, 10, 12], [12, 3, 4], [12, 11, 12]], a.b);
      gr.rows([[8, 3, 12], [7, 3, 12]], a.d); gr.rows([[5, 4, 11]], a.l); gr.rect(7, 6, 2, 4, a.d);
      if (set === 'leather') { gr.rows([[2, 5, 10]], a.l); gr.line(4, 6, 11, 6, a.t); for (let x = 4; x <= 11; x += 2) gr.set(x, 7, a.t); }
      else if (set === 'fur') { for (let x = 3; x <= 12; x++) gr.set(x, 7 + (x & 1), x & 1 ? '#ffffff' : a.d); gr.rows([[2, 5, 10]], '#ffffff'); }
      else if (set === 'diamond' || set === 'ruby') { gr.rect(7, 3, 2, 2, a.t); gr.set(7, 3, '#ffffff'); }
      else if (set === 'mythril') { gr.set(7, 3, '#ffffff'); gr.set(8, 3, a.t); gr.rect(4, 5, 8, 1, a.t); }
      else if (set === 'voidite') { gr.set(3, 1, a.l); gr.set(4, 2, a.l); gr.set(12, 1, a.l); gr.set(11, 2, a.l); gr.rect(7, 3, 2, 2, a.t); gr.rect(4, 6, 8, 1, a.t); }
      else { gr.set(4, 4, a.l); gr.set(11, 4, a.l); gr.rect(3, 8, 10, 1, a.d); gr.set(4, 10, a.l); gr.set(11, 10, a.l); }
    } else if (slot === 'chest') {
      gr.rect(1, 2, 4, 4, a.b); gr.rect(11, 2, 4, 4, a.b); gr.rect(1, 6, 3, 3, a.d); gr.rect(12, 6, 3, 3, a.d);
      gr.rows([[3, 5, 6], [3, 9, 10]], a.b); gr.rect(4, 4, 8, 10, a.b); gr.rows([[14, 5, 10]], a.d); gr.rect(4, 12, 8, 2, a.d);
      gr.rect(4, 4, 8, 1, a.l); gr.rect(1, 2, 4, 1, a.l); gr.rect(11, 2, 4, 1, a.l);
      if (set === 'leather') { gr.line(7, 5, 7, 12, a.t); gr.line(8, 5, 8, 12, a.t); for (let y = 5; y <= 12; y += 2) { gr.set(6, y, a.l); gr.set(9, y, a.l); } gr.rect(4, 13, 8, 1, a.t); }
      else if (set === 'fur') { gr.rect(4, 3, 8, 2, '#ffffff'); for (let x = 1; x <= 14; x++) if (x & 1) gr.set(x, 6 + (x < 4 || x > 11 ? 3 : 0), '#ffffff'); for (let x = 4; x <= 11; x++) gr.set(x, 14, x & 1 ? '#ffffff' : a.d); gr.rect(6, 7, 4, 4, '#ffffff'); }
      else if (set === 'diamond' || set === 'ruby') { gr.rect(6, 6, 4, 4, a.t); gr.rect(6, 6, 2, 2, '#ffffff'); gr.rect(7, 8, 2, 2, a.d); gr.line(4, 11, 11, 11, a.d); }
      else if (set === 'mythril') { gr.line(7, 5, 7, 12, a.t); gr.line(8, 5, 8, 12, a.t); gr.rect(5, 8, 6, 1, a.t); gr.set(7, 8, '#ffffff'); }
      else if (set === 'voidite') { gr.rect(7, 5, 2, 6, a.t); gr.rect(5, 7, 6, 2, a.t); gr.rect(7, 7, 2, 2, '#ffffff'); gr.set(1, 1, a.l); gr.set(14, 1, a.l); gr.set(2, 1, a.l); gr.set(13, 1, a.l); }
      else { gr.line(7, 5, 7, 12, a.l); gr.line(8, 5, 8, 12, a.d); gr.set(2, 3, a.l); gr.set(13, 3, a.l); gr.set(5, 5, a.l); gr.set(10, 5, a.l); gr.rect(4, 12, 8, 1, a.l); }
    } else if (slot === 'legs') {
      gr.rect(3, 2, 10, 4, a.b); gr.rect(3, 6, 4, 8, a.b); gr.rect(9, 6, 4, 8, a.b); gr.rect(7, 6, 2, 2, a.b);
      gr.rect(3, 2, 10, 1, a.l); gr.rect(3, 12, 4, 2, a.d); gr.rect(9, 12, 4, 2, a.d); gr.rect(3, 5, 10, 1, a.d);
      if (set === 'leather') { gr.rect(7, 3, 2, 2, a.t); gr.set(7, 3, '#d8a840'); for (let y = 7; y <= 12; y += 2) { gr.set(5, y, a.t); gr.set(10, y, a.t); } }
      else if (set === 'fur') { gr.rect(3, 2, 10, 2, '#ffffff'); for (let x = 3; x <= 12; x++) if (x & 1) gr.set(x, 4, '#ffffff'); gr.rect(3, 13, 4, 1, '#ffffff'); gr.rect(9, 13, 4, 1, '#ffffff'); }
      else if (set === 'diamond' || set === 'ruby') { gr.rect(7, 2, 2, 3, a.t); gr.set(7, 2, '#ffffff'); gr.set(4, 8, a.t); gr.set(11, 8, a.t); gr.set(4, 9, '#ffffff'); gr.set(11, 9, '#ffffff'); }
      else if (set === 'mythril') { gr.rect(7, 2, 2, 3, a.t); gr.line(5, 7, 5, 12, a.t); gr.line(10, 7, 10, 12, a.t); }
      else if (set === 'voidite') { gr.rect(7, 2, 2, 3, a.t); gr.line(5, 7, 5, 12, a.l); gr.line(10, 7, 10, 12, a.l); gr.set(5, 6, a.t); gr.set(10, 6, a.t); }
      else { gr.rect(7, 2, 2, 3, a.d); gr.set(7, 3, a.l); gr.set(4, 8, a.l); gr.set(11, 8, a.l); gr.set(4, 11, a.l); gr.set(11, 11, a.l); }
    } else {
      for (const x0 of [2, 9]) {
        gr.rect(x0, 3, 4, 7, a.b); gr.rect(x0, 10, 7, 3, a.b); gr.rect(x0, 3, 4, 2, a.l); gr.rect(x0, 12, 7, 1, a.d); gr.rect(x0 + 4, 10, 3, 1, a.l);
        if (set === 'leather') { gr.rect(x0, 3, 4, 1, a.d); gr.set(x0 + 1, 6, a.t); gr.set(x0 + 2, 8, a.t); gr.rect(x0 + 4, 11, 3, 1, a.t); }
        else if (set === 'fur') { gr.rect(x0, 3, 4, 2, '#ffffff'); gr.set(x0, 5, '#ffffff'); gr.set(x0 + 2, 5, '#ffffff'); gr.rect(x0 + 4, 11, 3, 1, '#ffffff'); }
        else if (set === 'diamond' || set === 'ruby') { gr.rect(x0 + 1, 6, 2, 2, a.t); gr.set(x0 + 1, 6, '#ffffff'); }
        else if (set === 'mythril') { gr.line(x0 + 1, 6, x0 + 2, 6, a.t); gr.set(x0 + 5, 11, a.t); }
        else if (set === 'voidite') { gr.set(x0 + 1, 2, a.l); gr.set(x0 + 2, 1, a.l); gr.rect(x0 + 1, 6, 2, 2, a.t); }
        else { gr.set(x0 + 1, 7, a.l); gr.set(x0 + 5, 11, a.l); gr.rect(x0, 9, 4, 1, a.d); }
      }
    }
  }

  function scales(gr, d) { for (let y = 0; y < 16; y += 2) for (let x = (y / 2) % 2; x < 16; x += 2) if (gr.get(x, y)) gr.set(x, y, d); }

  // ------------------------------------------------------------ everything else
  const BONE = '#f0e8d8';
  function gemShape(gr, col) {
    gr.rows([[2, 5, 10], [3, 3, 12], [4, 2, 13], [5, 3, 12], [6, 4, 11], [7, 5, 10], [8, 6, 9], [9, 7, 8]], col);
    gr.rows([[2, 5, 10], [3, 3, 12]], mix(col, '#ffffff', .45));
    for (let y = 5; y <= 9; y++) for (let x = 2; x <= 13; x++) if (gr.get(x, y)) gr.set(x, y, x < 8 ? mul(col, .92) : mul(col, .66));
    gr.rows([[4, 2, 13]], mul(col, 1.0)); gr.line(7, 4, 7, 9, mix(col, '#ffffff', .25)); gr.line(3, 4, 6, 8, mul(col, 1.12)); gr.line(12, 4, 9, 8, mul(col, .6));
    gr.set(5, 3, '#ffffff'); gr.set(4, 3, mix(col, '#ffffff', .8)); gr.set(6, 2, '#ffffff');
  }
  function ingotShape(gr, col) {
    gr.rows([[5, 6, 14], [6, 5, 13], [7, 4, 12]], mix(col, '#ffffff', .4));
    gr.rows([[8, 3, 11], [9, 3, 11], [10, 3, 11]], col); gr.rows([[8, 12, 12], [7, 13, 13], [6, 14, 14]], mul(col, .7)); gr.set(12, 9, mul(col, .7)); gr.set(12, 10, mul(col, .6));
    gr.line(7, 5, 13, 5, mix(col, '#ffffff', .75)); gr.rows([[10, 3, 11]], mul(col, .82)); gr.set(6, 9, mul(col, .84)); gr.set(7, 9, mul(col, .84));
  }
  function meatShape(gr, col) {
    gr.ell(8, 8, 6.4, 4.8, -.5, col); gr.ell(7.5, 7.2, 4.2, 2.8, -.5, mix(col, '#ffffff', .22));
    gr.line(5, 9, 9, 6, mix(col, '#ffffff', .5)); gr.set(6, 5, mix(col, '#ffffff', .6)); gr.set(11, 10, mul(col, .7)); gr.set(10, 11, mul(col, .7));
  }
  function potionShape(gr, col) {      // corked round flask
    gr.rect(6, 1, 4, 2, '#9a6a3a'); gr.rect(6, 3, 4, 3, '#cfe4ee'); gr.rect(5, 3, 6, 1, '#eef8fc');
    gr.disc(8, 10, 5.6, '#cfe4ee'); gr.disc(8, 10.3, 4.4, col);
    gr.rows([[7, 5, 10]], mix(col, '#ffffff', .4)); gr.rows([[13, 5, 10]], mul(col, .7)); gr.set(5, 8, '#ffffff'); gr.set(5, 9, '#ffffff'); gr.set(9, 11, mix(col, '#ffffff', .55));
  }
  function callHorn(gr, col) {      // curved hunting horn with emerald-set gold bands, tinted for the boss it calls
    const at = t => ({ x: (1 - t) ** 2 * 2 + 2 * (1 - t) * t * 8 + t * t * 11, y: (1 - t) ** 2 * 11 + 2 * (1 - t) * t * 17 + t * t * 6 });
    for (let t = 0; t <= 1.001; t += .03) { const q = at(t); gr.disc(q.x, q.y, .9 + 2.7 * t * t, col); }
    for (let t = .08; t <= .9; t += .03) { const q = at(t); gr.set(q.x - .5, q.y - .5 - 1.6 * t * t, mix(col, '#ffffff', .4)); }
    gr.ell(11.3, 5.2, 4.3, 2.5, .3, '#f4cc34'); gr.ell(11.3, 5.1, 2.9, 1.4, .3, mul(col, .35));      // bell rim and mouth
    gr.rect(1, 9, 2, 3, '#f4cc34');                                                                  // mouthpiece
    for (let y = 9; y <= 15; y++) if (gr.get(7, y)) gr.set(7, y, '#f4cc34');                          // band
    gr.set(7, 12, '#22e070'); gr.set(7, 11, '#c8ffe0');
  }
  function drumstick(gr, col, hi) {
    gr.line(9, 9, 13, 13, BONE); gr.line(9, 10, 12, 13, BONE); gr.disc(14, 13.5, 1.4, BONE); gr.disc(13, 15, 1.2, BONE);
    gr.ell(6.5, 6.5, 4.8, 4.2, -.7, col); gr.ell(5.5, 5.5, 2.8, 2.2, -.7, hi); gr.set(8, 8, mul(col, .7));
  }
  function icon(gr, k, it) {
    if (it.egg) { gr.ell(8, 8.5, 4.8, 6, 0, it.col); for (const [x, y] of [[7, 5], [9, 7], [5, 9], [10, 11], [7, 12]]) gr.rect(x, y, 2, 1, it.spot); return; }
    if (it.armor) { armorIcon(gr, it.armor, it.set); if (it.set === 'gator') scales(gr, ASET.gator.d); return; }
    if (it.tool === 'sword' || it.tool === 'pick' || it.tool === 'axe' || it.tool === 'shovel' || it.tool === 'hoe') return tool(gr, it.tool, it.col);
    if (it.shape === 'gem') { if (k.endsWith('slime_ball')) { gr.disc(8, 8.5, 5.6, it.col); gr.disc(8, 8.5, 3.8, mix(it.col, '#ffffff', .22)); gr.set(6, 6, '#eaffe4'); gr.set(5, 7, '#d2f8c8'); gr.set(6, 7, '#d2f8c8'); gr.set(11, 11, mul(it.col, .6)); return; } return gemShape(gr, it.col); }
    if (it.shape === 'ingot') return ingotShape(gr, it.col);
    if (it.shape === 'meat') return meatShape(gr, it.col);
    if (it.potion) return potionShape(gr, it.col);
    if (it.call) return callHorn(gr, it.col);
    switch (it.boat ? 'boat' : k) {
      case 'sushi': gr.rect(2, 6, 12, 7, '#1f3a24'); gr.rect(3, 4, 10, 4, '#f6f4ee'); gr.rect(5, 5, 6, 2, '#f08a6a'); break;
      case 'banana': for (const [o, c] of [[0, '#e0b020'], [3, '#f8d83a']]) for (let t = 0; t <= 1; t += .04) gr.disc(2.5 + 10 * t, 4 + o + 6.5 * Math.sin(t * 2.2), .9 + 1.3 * Math.sin(t * 3.1), c);
        gr.line(1, 3, 3, 5, '#6a5a18'); gr.set(13, 9, '#4a3008'); gr.line(5, 11, 9, 13, '#fff29a'); break;
      case 'melon_slice': for (let y = 4; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 3.5); if (d <= 8.4) gr.set(x, y, d > 7.2 ? '#2f7a24' : d > 6.2 ? '#9ad060' : d > 5.4 ? '#f4f0d0' : '#e8404a'); }
        for (const [x, y] of [[5,6],[10,6],[7,7],[4,5],[11,5]]) gr.set(x, y, '#241010'); gr.line(3, 4, 12, 4, '#ff8088'); break;
      case 'cocoa_beans': for (const [x, y, a] of [[5,5.5,.7],[11,7,-.5],[7,11.5,.2]]) { gr.ell(x, y, 3.4, 2.4, a, '#7a3e1a'); gr.ell(x - .6, y - .6, 1.6, .9, a, '#b06a34'); gr.line(x - 2 | 0, y | 0, x + 1 | 0, y | 0, '#4a2008'); } break;
      case 'gator_scale': for (const [x, y, c] of [[6, 5.5, '#5e8e3a'], [10.5, 8, '#4f7a32'], [6, 10.5, '#3f6628']]) { gr.disc(x, y, 3.4, c); gr.line(x - 1, y - 2, x + 1, y, '#8db556'); } break;
      case 'vulture_feather': gr.ell(8.5, 7.5, 6.4, 2.8, -.785, '#4a3560'); gr.ell(9.5, 8.6, 4.6, 1.4, -.785, '#2b1f36'); gr.tri(10, 1, 15, 1, 14, 6, '#9a2448'); gr.line(2, 14, 13, 3, '#efe6d2'); gr.set(2, 14, '#b8ac92'); break;
      case 'shark_tooth': gr.tri(3, 3, 13, 3, 9, 15, '#f4f0e0'); gr.rect(3, 2, 11, 3, '#c8b890'); gr.line(8, 6, 9, 12, '#ffffff'); break;
      case 'stick': gr.line(3, 13, 12, 4, WOOD); gr.line(4, 13, 12, 5, WOOD); gr.set(13, 3, '#6a4220'); gr.set(2, 14, '#6a4220'); break;
      case 'coal': gr.disc(6, 7, 3.4, '#2c2c34'); gr.disc(10, 9, 3.8, '#363640'); gr.disc(7, 11, 2.8, '#24242c'); gr.set(5, 6, '#7a7a88'); gr.set(9, 8, '#7a7a88'); gr.set(10, 8, '#5a5a66'); gr.set(6, 10, '#5a5a66'); break;
      case 'iron_ingot': ingotShape(gr, '#d8dadc'); break;
      case 'diamond': gemShape(gr, '#46e6e0'); break;
      case 'pork_raw': case 'pork_cooked': { const c = k === 'pork_cooked'; gr.line(11, 11, 14, 14, BONE); gr.disc(14.5, 14.5, 1.3, BONE); gr.ell(8, 8, 6.6, 5, -.35, c ? '#8a4a24' : '#e4727c'); gr.ell(7.5, 7.3, 4.4, 3, -.35, c ? '#b8703a' : '#f4a0a8'); gr.line(5, 8, 9, 6, c ? '#d8a060' : '#ffd0d4'); gr.set(11, 10, c ? '#6a3416' : '#c0525c'); break; }
      case 'chicken_raw': drumstick(gr, '#f0b0a0', '#ffd8cc'); break;
      case 'chicken_cooked': drumstick(gr, '#a85a24', '#d08a3c'); break;
      case 'reed': for (const [x, c] of [[4, '#6a9a38'], [8, '#86b248'], [12, '#5e8a30']]) { gr.line(x, 14, x + (x < 8 ? 2 : x > 8 ? -2 : 0), 2, c); gr.line(x + 1, 14, x + 1 + (x < 8 ? 2 : x > 8 ? -2 : 0), 2, mul(c, .66)); } gr.rect(3, 9, 3, 1, '#3e5c20'); gr.rect(7, 7, 3, 1, '#3e5c20'); gr.rect(10, 10, 3, 1, '#3e5c20'); gr.set(9, 2, '#c4e07a'); break;
      case 'cattail': case 'cattail_roasted': { const r = k === 'cattail_roasted', h = r ? '#8a4e20' : '#6a3f1f', hl = r ? '#c8873e' : '#8e5e2e', sd = r ? '#4a2410' : '#3e2410'; gr.line(4, 15, 9, 7, '#6a9a38'); gr.line(5, 15, 10, 7, '#4e7a2a'); gr.ell(11, 5.5, 2.1, 4, -.55, h); gr.ell(10.4, 5.2, .9, 3, -.55, hl); gr.ell(12.2, 6, .8, 2.8, -.55, sd); gr.line(13, 2, 15, 0, '#b4a470'); if (r) { gr.set(10, 4, '#f0d080'); gr.set(12, 7, '#2a1408'); gr.set(11, 3, '#2a1408'); } else gr.set(10, 4, '#a8743c'); break; }
      case 'frog_leg': drumstick(gr, '#79a84a', '#b0dc72'); break;
      case 'frog_leg_cooked': drumstick(gr, '#8a4e20', '#c8873e'); break;
      case 'apple': case 'golden_apple': { const c = it.col || '#d42a2a'; gr.disc(8, 9.5, 5.4, c); gr.rect(4, 8, 8, 4, c); gr.rows([[5, 7, 8]], mul(c, .6)); gr.set(5, 7, mix(c, '#ffffff', .7)); gr.set(5, 8, mix(c, '#ffffff', .5)); gr.set(6, 7, mix(c, '#ffffff', .4)); gr.line(8, 4, 9, 2, '#5a3d1e'); gr.ell(11.5, 3.5, 2.3, 1.3, -.5, k === 'golden_apple' ? '#8fc83a' : '#4caf3a'); if (k === 'golden_apple') { gr.set(2, 3, '#fff6a0'); gr.set(13, 8, '#fff6a0'); } break; }
      case 'bread': gr.rows([[5, 4, 11], [6, 3, 12], [7, 2, 13], [8, 2, 13], [9, 2, 13], [10, 3, 12], [11, 4, 11]], '#c98a3c'); gr.rows([[5, 4, 11], [6, 3, 12]], '#e2aa58'); gr.rows([[10, 3, 12], [11, 4, 11]], '#9a6424'); for (const x of [5, 8, 11]) { gr.set(x, 6, '#8a5418'); gr.set(x + 1, 7, '#8a5418'); } break;
      case 'wheat': for (const x of [4, 8, 12]) { gr.line(x, 14, x, 6, '#c8a53a'); gr.ell(x, 4.5, 1.5, 3, 0, '#ecc84a'); gr.set(x - 1, 3, '#f8e47a'); gr.set(x + 1, 5, '#b8902a'); } gr.line(3, 11, 13, 11, '#8a6a2a'); break;
      case 'seeds': for (const [x, y, c] of [[4, 5, '#9aba4a'], [9, 3, '#7a9a2a'], [12, 7, '#9aba4a'], [6, 9, '#7a9a2a'], [10, 12, '#9aba4a'], [3, 13, '#7a9a2a']]) { gr.set(x, y, c); gr.set(x + 1, y + 1, c); gr.set(x + 1, y, mul(c, 1.2)); } break;
      case 'feather': gr.ell(8.5, 7.5, 6.4, 2.8, -.785, '#f6f6f8'); gr.ell(9.5, 8.6, 4.6, 1.4, -.785, '#dcdce6'); gr.line(2, 14, 13, 3, '#a8a8b8'); gr.set(2, 14, '#8a8a9a'); break;
      case 'string': { const pts = [[2, 13], [4, 11], [5, 9], [7, 9], [8, 11], [10, 10], [10, 7], [12, 6], [13, 4], [14, 3]]; for (let i = 1; i < pts.length; i++) gr.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], '#ececec'); gr.set(3, 12, '#bdbdbd'); gr.set(11, 6, '#bdbdbd'); break; }
      case 'gunpowder': gr.rows([[7, 6, 9], [8, 5, 10], [9, 4, 11], [10, 3, 12], [11, 2, 13], [12, 2, 13]], '#6a6a74'); gr.rows([[12, 2, 13], [11, 10, 13]], '#4a4a52'); for (const [x, y] of [[6, 8], [9, 9], [5, 10], [11, 11], [8, 11], [3, 12]]) gr.set(x, y, '#a8a8b4'); break;
      case 'arrow': gr.line(3, 13, 12, 4, '#9a7a4a'); gr.line(4, 13, 12, 5, '#9a7a4a'); gr.disc(13.5, 2.5, 2, '#c8ccd2'); gr.set(15, 0, '#c8ccd2'); gr.set(14, 4, '#8a8e96'); gr.set(11, 1, '#8a8e96'); for (const [x, y] of [[1, 11], [2, 12], [2, 11], [5, 15], [4, 14], [4, 15], [1, 12], [4, 11]]) gr.set(x, y, '#f4f4f4'); break;
      case 'bow': for (let t = 0; t <= 1.001; t += .03) { const x = 5 + 7 * Math.sin(Math.PI * t) ** 1.2, y = 1 + 14 * t; gr.set(x, y, WOOD); gr.set(x - 1, y, '#6a4220'); } gr.line(5, 1, 5, 15, '#eeeeee'); gr.set(12, 7, '#c08848'); gr.set(12, 8, '#c08848'); break;
      case 'bucket': case 'water_bucket': case 'lava_bucket': {
        for (let a = Math.PI; a <= 2 * Math.PI + .01; a += .22) gr.set(8 + 5.6 * Math.cos(a), 5 + 5 * Math.sin(a), '#6a6e76');
        gr.rows([[5, 2, 13], [6, 3, 12], [7, 3, 12], [8, 3, 12], [9, 4, 11], [10, 4, 11], [11, 4, 11], [12, 5, 10], [13, 5, 10]], '#a4aab2'); gr.rows([[5, 2, 13]], '#d6dae0'); gr.rect(4, 7, 1, 5, '#d6dae0');
        gr.rows([[13, 5, 10], [12, 5, 10]], '#7e848c'); gr.rows([[8, 5, 7], [9, 5, 8]], '#8c929a'); gr.line(4, 9, 11, 9, '#7e848c');
        if (k === 'water_bucket') { gr.rows([[5, 3, 12], [6, 4, 11]], '#3a74e0'); gr.rows([[5, 4, 6]], '#8cb8ff'); } else if (k === 'lava_bucket') { gr.rows([[5, 3, 12], [6, 4, 11]], '#f06a14'); gr.rows([[5, 5, 8]], '#ffd04a'); } else gr.rows([[5, 3, 12], [6, 4, 11]], '#2a2a30');
        break; }
      case 'lighter': gr.rect(2, 8, 9, 2, '#b8bcc4'); gr.rect(2, 8, 2, 6, '#b8bcc4'); gr.rect(9, 8, 2, 5, '#b8bcc4'); gr.rect(2, 13, 9, 1, '#7a7e86'); gr.rows([[3, 11, 14], [4, 10, 14], [5, 10, 14], [6, 11, 13], [7, 11, 12]], '#4a4a54'); gr.set(12, 4, '#7a7a86'); gr.set(8, 5, '#ffd04a'); gr.set(7, 4, '#ff9a2a'); gr.set(9, 3, '#fff0a0'); gr.set(6, 6, '#ff9a2a'); break;
      case 'boat': gr.line(3, 8, 12, 1, mul(it.col, .65)); gr.disc(12.5, 1.5, 1.6, it.col); gr.rows([[8, 1, 14], [9, 1, 14], [10, 2, 13], [11, 3, 12], [12, 4, 11]], it.col); gr.rows([[8, 1, 14]], mul(it.col, 1.27)); gr.rows([[9, 2, 13]], mul(it.col, .72)); gr.rows([[12, 4, 11], [11, 3, 12]], mul(it.col, .84)); gr.line(4, 10, 11, 10, mul(it.col, .84)); gr.rect(1, 6, 2, 3, mul(it.col, 1.08)); gr.rect(13, 6, 2, 3, mul(it.col, 1.08)); break;
      case 'leather': gr.rows([[2, 4, 11], [3, 3, 12], [4, 3, 12], [5, 2, 13], [6, 2, 13], [7, 3, 12], [8, 3, 12], [9, 3, 12], [10, 3, 12], [11, 3, 12], [12, 4, 11], [13, 4, 11]], '#a0693a'); gr.rows([[3, 4, 11], [4, 4, 11]], '#c08a52'); gr.rows([[12, 4, 11], [13, 5, 10]], '#7a4c24'); for (let x = 5; x <= 10; x += 2) { gr.set(x, 6, '#ecd2a0'); gr.set(x, 11, '#ecd2a0'); } gr.set(4, 8, '#ecd2a0'); gr.set(11, 8, '#ecd2a0'); break;
      case 'rotten_flesh': gr.rows([[4, 4, 11], [5, 3, 12], [6, 3, 12], [7, 3, 12], [8, 4, 12], [9, 4, 11], [10, 5, 10]], '#6a7a38'); gr.rows([[5, 4, 8], [6, 4, 7]], '#8a9a4a'); gr.rows([[10, 5, 10], [9, 8, 11]], '#46561f'); for (const [x, y] of [[5, 6], [9, 5], [8, 8], [11, 7]]) { gr.set(x, y, '#8a3a30'); gr.set(x + 1, y, '#6a2a24'); } gr.line(10, 10, 14, 14, '#e8e4d0'); gr.set(15, 14, '#e8e4d0'); gr.set(14, 15, '#e8e4d0'); break;
      case 'bone': gr.line(4, 12, 12, 4, BONE); gr.line(4, 11, 11, 4, BONE); gr.line(5, 12, 12, 5, '#c8c2ac'); for (const [x, y] of [[2.5, 11.5], [4, 13.5], [11.5, 2.5], [13.5, 4]]) gr.disc(x, y, 1.6, BONE); gr.set(2, 12, '#c8c2ac'); gr.set(14, 4, '#c8c2ac'); break;
      case 'bone_meal': gr.rows([[7, 6, 9], [8, 5, 10], [9, 4, 11], [10, 3, 12], [11, 2, 13], [12, 2, 13]], '#f4f1e2'); gr.rows([[12, 2, 13], [11, 10, 13], [10, 11, 12]], '#c4c0aa'); for (const [x, y] of [[6, 9], [9, 10], [4, 11], [11, 11], [8, 8]]) gr.set(x, y, '#ffffff'); gr.set(7, 11, '#a8a490'); break;
      case 'egg': gr.ell(8, 9, 4.4, 5.6, 0, '#f3ead2'); gr.rows([[11, 5, 7], [12, 6, 9], [13, 6, 9]], '#d4c8a4'); gr.set(7, 6, '#ffffff'); gr.set(6, 7, '#ffffff'); gr.set(9, 8, '#b89a64'); gr.set(7, 11, '#b89a64'); gr.set(10, 10, '#b89a64'); break;
      case 'fried_egg': gr.rows([[4, 5, 12], [5, 3, 13], [6, 2, 13], [7, 2, 14], [8, 3, 14], [9, 3, 13], [10, 4, 12], [11, 6, 11]], '#f6f3e8'); gr.rows([[11, 6, 11], [10, 9, 12], [9, 13, 13], [8, 14, 14]], '#d8cfae'); gr.disc(8, 7.5, 2.8, '#e8a010'); gr.disc(8, 7, 2.4, '#ffc83a'); gr.set(7, 6, '#fff0a0'); break;
      case 'fish_raw': case 'fish_cooked': { const c = k === 'fish_cooked'; gr.tri(11, 8, 15, 3, 15, 13, c ? '#7a4820' : '#4a7aa0'); gr.ell(7, 8, 5.9, 3.8, 0, c ? '#8a5226' : '#5f8fb4'); gr.ell(7, 9.8, 4.6, 1.6, 0, c ? '#d29a52' : '#a6c8de'); gr.tri(6, 5, 9, 2, 10, 5, c ? '#6a3c1a' : '#3f6c90'); gr.set(3, 7, '#ffffff'); gr.set(3, 8, '#101018'); gr.line(7, 5, 7, 11, c ? '#6a3c1a' : '#4a7aa0'); break; }
      case 'bandage': gr.ell(8, 8, 6.2, 4.6, 0, '#efe4bc'); gr.ell(3.5, 8, 1.8, 4.2, 0, '#fbf3d4'); gr.set(3, 8, '#b8a97c'); for (const x of [6, 8, 10, 12]) gr.line(x, 4, x, 12, '#cbbf94'); gr.rect(7, 6, 2, 5, '#c83030'); gr.rect(6, 7, 4, 2, '#c83030'); break;
      case 'yeti_fur': gr.disc(6, 9.5, 3.8, '#c4dbe9'); gr.disc(10, 9.5, 3.8, '#c4dbe9'); gr.disc(8, 6.5, 4.2, '#e8f3fa'); gr.disc(8, 10.5, 3.2, '#f6fbff'); for (const [x, y] of [[4, 11], [7, 12], [11, 12], [9, 8], [6, 7]]) gr.line(x, y, x + 1, y + 2, '#8fb0c6'); gr.set(7, 4, '#ffffff'); gr.set(8, 4, '#ffffff'); break;
      case 'abyssal_core': gr.disc(8, 8, 5.5, '#2b2736'); gr.tri(8, 0, 6, 5, 10, 5, '#554a70'); gr.tri(8, 16, 6, 11, 10, 11, '#554a70'); gr.tri(0, 8, 5, 6, 5, 10, '#554a70'); gr.tri(16, 8, 11, 6, 11, 10, '#554a70'); gr.disc(8, 8, 3.2, '#8a1ab8'); gr.disc(8, 8, 1.8, '#ff58ff'); gr.set(7, 7, '#ffffff'); break;
      case 'knowledge_book': gr.rect(3, 1, 11, 13, '#5a1e7a'); gr.rect(3, 1, 2, 13, '#3a0e52'); gr.rect(4, 14, 10, 1, '#f4f1e2'); gr.rect(5, 13, 9, 1, '#d8d0b8'); for (const [x, y] of [[12, 2], [12, 11], [6, 2], [6, 11]]) gr.rect(x, y, 2, 2, '#f4cc34'); gr.disc(9.5, 7, 2.8, '#f4cc34'); gr.disc(9.5, 7, 1.4, '#2a0c48'); gr.rect(8, 14, 1, 2, '#d82a4a'); break;
      case 'void_reactor': gr.rect(2, 3, 12, 11, '#2a0c48'); gr.rect(2, 2, 12, 2, '#f4cc34'); gr.rect(2, 13, 12, 2, '#f4cc34'); gr.disc(8, 8.5, 4, '#8a2ad0'); gr.disc(8, 8.5, 2.6, '#e27aff'); gr.disc(8, 8.5, 1.4, '#000000'); gr.set(6, 6, '#ffffff'); gr.rect(7, 0, 2, 2, '#e27aff'); break;
      case 'voidite_reactor': gr.disc(8, 8, 7, '#4c7cb6'); gr.disc(8, 8, 5.8, '#8abcf0'); gr.disc(8, 8, 4.4, '#1c0630'); gr.disc(8, 8, 2.8, '#9a30d8'); gr.disc(8, 8, 1.3, '#ffd0ff'); for (const [x, y] of [[8, 1], [8, 14], [1, 8], [14, 8]]) gr.rect(x - 1, y, 2, 2, '#e27aff'); break;
      case 'ember_core': gr.disc(8, 8, 6.2, '#e0560e'); gr.disc(8, 8, 4.8, '#ff9a1c'); gr.disc(8, 8, 2.8, '#ffe070'); gr.tri(1, 7, 4, 2, 6, 6, '#3a1a10'); gr.tri(15, 9, 12, 14, 10, 11, '#3a1a10'); gr.set(7, 7, '#ffffff'); gr.set(11, 3, '#4a2412'); gr.set(5, 13, '#4a2412'); break;
      case 'scorched_chitin': gr.ell(8, 8.5, 6.4, 5, -.4, '#241610'); gr.ell(7, 7, 3.8, 2.4, -.4, '#3e2a1e'); gr.line(4, 10, 7, 8, '#ff8a1a'); gr.line(7, 8, 9, 10, '#e0620e'); gr.line(7, 8, 9, 5, '#ff8a1a'); gr.line(9, 10, 12, 9, '#e0620e'); gr.set(5, 6, '#7a5a44'); break;
      case 'bat_wing': gr.tri(1, 3, 15, 5, 12, 10, '#5e4a70'); gr.tri(1, 3, 12, 10, 10, 14, '#5e4a70'); gr.tri(1, 3, 10, 14, 4, 12, '#5e4a70'); gr.line(1, 3, 15, 5, '#2c1c3a'); gr.line(1, 3, 12, 10, '#3a2a4a'); gr.line(1, 3, 10, 14, '#3a2a4a'); gr.line(1, 3, 4, 12, '#3a2a4a'); gr.set(14, 6, '#2c1c3a'); break;
      case 'void_pearl': gr.disc(8, 8, 6.3, '#1c0630'); gr.disc(8, 8, 5.3, '#5a1a90'); gr.disc(7, 7, 3.6, '#9a40d8'); gr.set(5, 5, '#f0c8ff'); gr.set(6, 5, '#e0a8ff'); gr.set(5, 6, '#e0a8ff'); gr.line(10, 12, 12, 10, '#7a2ab8'); gr.set(11, 4, '#c060ff'); break;
      default: gr.rect(4, 4, 8, 8, '#ff00ff'); gr.rect(4, 4, 4, 4, '#000000'); gr.rect(8, 8, 4, 4, '#000000');
    }
  }

  return {
    draw(g, k, it) {
      if (it.door) { g.imageSmoothingEnabled = false; const d = DOORIDS[it.wood]; g.drawImage(TEX[d.ct], 8, 0, 16, 16); g.drawImage(TEX[d.cb], 8, 16, 16, 16); return; }
      if (it.bed) { g.imageSmoothingEnabled = false; g.drawImage(TEX[it.headId], 0, 6, 16, 16); g.drawImage(TEX[it.footId], 16, 6, 16, 16); return; }
      const gr = new Grid(); icon(gr, k, it); gr.render(g);
    }
  };
})();

function makeTextures() {
  const R = id => mulberry32(id * 7919 + 13);
  ARTX.paint();                                // every block texture (see the art section above)
  TEX_GREY = cv(16, 16);      // the same water texture with the colour taken out
  { const g = TEX_GREY.getContext('2d'); g.drawImage(TEX[B.WATER], 0, 0); const im = g.getImageData(0, 0, 16, 16), d = im.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(255, d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 + 30);
    g.putImageData(im, 0, 0); }
  // old stone look, only used to build the cave back wall so that it stays exactly as it was
  const stoneOld = cv(16, 16);
  { const g = stoneOld.getContext('2d'), r = R(B.STONE);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = (r() - .5) * 24;
      g.fillStyle = `rgb(${clamp(125 + d, 0, 255) | 0},${clamp(125 + d, 0, 255) | 0},${clamp(125 + d, 0, 255) | 0})`; g.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(60,60,60,.5)'; g.fillRect(r() * 16 | 0, r() * 16 | 0, 1, 1); } }
  // cave back wall
  TEX_BACK = cv(16, 16);
  { const g = TEX_BACK.getContext('2d'); g.drawImage(stoneOld, 0, 0); g.fillStyle = 'rgba(25,18,12,.62)'; g.fillRect(0, 0, 16, 16); }
  // crack overlay stages
  const rr = mulberry32(4242), lines = [];
  for (let i = 0; i < 40; i++) {
    const a = rr() * Math.PI * 2, l = 3 + rr() * 6;
    lines.push([8 + Math.cos(a + 1) * rr() * 3, 8 + Math.sin(a + 1) * rr() * 3, a, l]);
  }
  for (let s = 0; s < 10; s++) {
    const c = cv(16, 16), g = c.getContext('2d');
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1;
    const n = 4 + s * 4;
    for (let i = 0; i < n && i < lines.length; i++) {
      const L = lines[i]; g.beginPath(); g.moveTo(L[0], L[1]);
      g.lineTo(L[0] + Math.cos(L[2]) * L[3], L[1] + Math.sin(L[2]) * L[3]); g.stroke();
    }
    CRACK[s] = c;
  }
}

const ICON = {}, ICON_URL = {};
function drawItemIcon(g, k, it) { ICONX.draw(g, k, it); }
function makeIcons() {
  for (const k in ITEMS) {
    const it = ITEMS[k], c = cv(32, 32), g = c.getContext('2d');
    if (it.block !== undefined) { g.imageSmoothingEnabled = false; g.drawImage(TEX[it.block], 0, 0, 32, 32); }
    else drawItemIcon(g, k, it);
    ICON[k] = c; ICON_URL[k] = c.toDataURL();
  }
}
