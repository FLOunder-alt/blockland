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

/* Block textures are 32 x 32 pixel art. Each painter works on a Pix buffer (below), lit from the top left,
   with shadows leaning violet and highlights leaning warm. Anything that fills its tile is made to tile. */
const ARTX = (() => {
  const S = 32;
  const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const mul = (c, f) => hex(hx(c).map(v => v * f));
  const mix = (a, b, t) => { const x = hx(a), y = hx(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const sh = (c, k) => k < 0 ? mix(c, '#1a1034', Math.min(1, -k)) : mix(c, '#fff2cc', Math.min(1, k));
  const ramp = c => [sh(c, -.55), sh(c, -.28), c, sh(c, .22), sh(c, .48)];      // darkest .. lightest

  // ---------------------------------------------------------------- pixel buffer
  const parsed = new Map();
  const rgba = c => {      // '#rrggbb', '#rrggbbaa' or 'rgba(r,g,b,a)' -> [r, g, b, alpha 0..1]
    let v = parsed.get(c);
    if (!v) {
      if (c[0] === '#') v = [...hx(c), c.length > 7 ? parseInt(c.slice(7, 9), 16) / 255 : 1];
      else { const n = c.match(/[\d.]+/g).map(Number); v = [n[0], n[1], n[2], n.length > 3 ? n[3] : 1]; }
      parsed.set(c, v);
    }
    return v;
  };
  class Pix {
    constructor(w = S, h = w) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
    p(x, y, c) {      // one pixel, painted over what is there
      x = Math.floor(x); y = Math.floor(y);
      if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
      const [r, g, b, a] = rgba(c), d = this.d, i = (y * this.w + x) * 4, under = d[i + 3] / 255;
      if (a >= 1 || !under) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a * 255; }
      else {
        const o = a + under * (1 - a), k = under * (1 - a);
        d[i] = (r * a + d[i] * k) / o; d[i + 1] = (g * a + d[i + 1] * k) / o; d[i + 2] = (b * a + d[i + 2] * k) / o; d[i + 3] = o * 255;
      }
      return this;
    }
    q(x, y, c) { const w = this.w, h = this.h; return this.p(((Math.floor(x) % w) + w) % w, ((Math.floor(y) % h) + h) % h, c); }      // wraps round, for seamless tiles
    r(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c); return this; }
    has(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0; }
    clear(x, y, w = 1, h = 1) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.d[(j * this.w + i) * 4 + 3] = 0; return this; }
    map(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.p(x, y, fn(x, y)); return this; }
    ell(cx, cy, rx, ry, c, rot = 0) {
      const cs = Math.cos(rot), sn = Math.sin(rot), m = Math.max(rx, ry) + 1;
      for (let y = Math.floor(cy - m); y <= cy + m; y++) for (let x = Math.floor(cx - m); x <= cx + m; x++) {
        const dx = x + .5 - cx, dy = y + .5 - cy, u = (dx * cs + dy * sn) / rx, v = (dy * cs - dx * sn) / ry;
        if (u * u + v * v <= 1) this.p(x, y, typeof c === 'function' ? c(u, v, x, y) : c);
      }
      return this;
    }
    poly(pts, c) {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[j];
          if ((ay > y + .5) !== (by > y + .5) && x + .5 < (bx - ax) * (y + .5 - ay) / (by - ay) + ax) inside = !inside;
        }
        if (inside) this.p(x, y, typeof c === 'function' ? c(x, y) : c);
      }
      return this;
    }
    line(x0, y0, x1, y1, c, w = 1) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) {
        const x = Math.floor(x0 + (x1 - x0) * i / n - (w - 1) / 2), y = Math.floor(y0 + (y1 - y0) * i / n - (w - 1) / 2);
        for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) this.p(x + a, y + b, c);
      }
      return this;
    }
    stamp(x, y, rows, cols, flip) {      // a little pixel map: one character per pixel, '.' is empty
      rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = cols[row[flip ? row.length - 1 - i : i]]; if (c) this.q(x + i, y + j, c); } });
      return this;
    }
    canvas() {
      const c = cv(this.w, this.h), g = c.getContext('2d'), im = g.createImageData(this.w, this.h);
      im.data.set(this.d); g.putImageData(im, 0, 0);
      return c;
    }
  }

  // ---------------------------------------------------------------- noise
  // value noise on a lattice of cx x cy pixel cells that repeats every 32 pixels
  function noise(x, y, cx, s, cy = cx) {
    const nx = S / cx, ny = S / cy, X = x / cx, Y = y / cy, xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), h = (a, b) => hash2(((a % nx) + nx) % nx, ((b % ny) + ny) % ny, s);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y, cell, s) => .65 * noise(x, y, cell, s) + .35 * noise(x, y, cell / 2, s + 31);
  // seamless voronoi on a jittered n x ny lattice: distance to the seam, and where a pixel sits in its cell
  function cells(n, s, jitter = .8, ny = n, flat = 1) {
    const sx = S / n, sy = S / ny, pts = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < n; i++)
      pts.push({ x: (i + .5 + (hash2(i, j, s) - .5) * jitter) * sx, y: (j + .5 + (hash2(i, j, s + 9) - .5) * jitter) * sy, t: hash2(i, j, s + 17) });
    return (x, y) => {
      let d1 = 1e9, d2 = 1e9, near, dx, dy;
      for (const p of pts) {
        let ax = x - p.x, ay = y - p.y;
        ax -= S * Math.round(ax / S); ay -= S * Math.round(ay / S);
        const d = Math.hypot(ax, ay * flat);
        if (d < d1) { d2 = d1; d1 = d; near = p; dx = ax; dy = ay; } else if (d < d2) d2 = d;
      }
      return { e: d2 - d1, d1, dx, dy, t: near.t };
    };
  }
  // a faint edge, so single blocks stay readable while building
  const edge = (g, hi = .08, lo = .16) => {
    const w = g.w, l = `rgba(255,255,255,${hi})`, d = `rgba(20,8,36,${lo})`;
    g.r(0, 0, w, 1, l).r(0, 1, 1, w - 1, l).r(1, w - 1, w - 1, 1, d).r(w - 1, 1, 1, w - 2, d);
  };

  const ART = {};   // block key -> painter(g, rng, id)

  // ---------------------------------------------------------------- soil and turf
  const DIRT = ['#442820', '#623a27', '#7f502f', '#976239', '#b27e52'];
  const PEBBLE = ['#4a2e22', '#80634e', '#a68970', '#c8ad92'];
  function pebble(g, x, y, w, h, c) {      // a rounded stone with a shadow under it
    const inside = (i, j) => ((i + .5 - w / 2) / (w / 2)) ** 2 + ((j + .5 - h / 2) / (h / 2)) ** 2 <= 1.1;
    for (let j = 0; j <= h; j++) for (let i = 0; i < w; i++) {
      if (inside(i, j)) g.q(x + i, y + j, j === 0 || (i === 0 && j < h - 1) ? c[3] : j >= h - 1 || i === w - 1 ? c[1] : c[2]);
      else if (inside(i, j - 1)) g.q(x + i, y + j, c[0]);
    }
  }
  function soil(g, s, c, stones = 4) {
    g.map((x, y) => { const v = fbm(x, y, 8, s); return v < .37 ? c[1] : v > .65 ? c[3] : c[2]; });
    const r = mulberry32(s * 31 + 5);
    for (let i = 0; i < 16; i++) { const x = r() * 32 | 0, y = r() * 32 | 0; g.q(x, y, c[1]).q(x + 1, y, c[1]).q(x, y + 1, c[0]).q(x, y - 1, c[3]); }
    for (let i = 0; i < 24; i++) g.q(r() * 32 | 0, r() * 32 | 0, i & 1 ? c[0] : c[4]);
    for (let i = 0; i < stones; i++) { const w = 3 + (r() * 3 | 0); pebble(g, (i % 2) * 16 + (r() * 10 | 0), (i >> 1) * 16 + 2 + (r() * 9 | 0), w, Math.max(2, w - 2), PEBBLE); }
  }
  // grass (or snow) lying over soil, with blades hanging from its lip
  function turf(g, s, c, depth, hang) {
    for (let x = 0; x < 32; x++) {
      const h = depth + Math.round((noise(x, 3, 4, s) - .5) * 4 + (hash2(x, 1, s) - .5) * 1.8);
      for (let y = 0; y < h; y++) {
        const v = fbm(x, y * 2, 4, s + 5);
        g.p(x, y, y === 0 ? (v > .55 ? c[4] : c[3]) : y < 3 ? (v > .62 ? c[4] : v < .36 ? c[2] : c[3]) : v > .63 ? c[3] : v < .37 ? c[1] : c[2]);
      }
      g.p(x, h, c[1]);
      let tip = h + 1;
      if (hash2(x, 2, s) < hang) { const n = 1 + (hash2(x, 4, s) * 3 | 0); for (let k = 0; k < n; k++) g.p(x, tip++, k === n - 1 ? c[0] : c[1]); }
      g.p(x, tip, 'rgba(24,6,20,.4)').p(x, tip + 1, 'rgba(24,6,20,.2)');
    }
    for (let i = 0; i < 14; i++) { const x = hash2(i, 5, s) * 32 | 0, y = 2 + (hash2(i, 6, s) * (depth - 4) | 0); g.p(x, y, c[4]).p(x, y + 1, c[3]).p((x + 2) % 32, y + 2, c[1]); }
  }
  const GREEN = ['#1d4e26', '#2d7629', '#46a032', '#69c03c', '#a0e056'];
  ART.dirt = (g, r, id) => { soil(g, id, DIRT); edge(g); };
  ART.grass = (g, r, id) => { soil(g, id, DIRT, 3); turf(g, id, GREEN, 8, .5); edge(g); };
  ART.jungle_grass = (g, r, id) => {
    soil(g, id, DIRT, 3); turf(g, id, ['#093c25', '#10602c', '#1b8634', '#32ae3e', '#6cda58'], 9, .75);
    for (const [x, y, c] of [[6, 3, '#ff7ab8'], [22, 4, '#ffd94a']]) g.p(x, y - 1, c).p(x - 1, y, c).p(x + 1, y, c).p(x, y + 1, c).p(x, y, '#ffffff');
    edge(g);
  };
  ART.swamp_grass = (g, r, id) => {
    soil(g, id, ['#2c2016', '#45321f', '#5b4329', '#705436', '#8a6c48'], 3); turf(g, id, ['#252f17', '#3a4a20', '#54682b', '#6f8139', '#94a252'], 8, .65);
    for (let i = 0; i < 6; i++) { const x = r() * 30 | 0, y = 2 + (r() * 4 | 0); g.p(x, y, '#2c3a1a').p(x + 1, y, '#2c3a1a').p(x, y - 1, '#b4c06a'); }
    edge(g);
  };
  ART.mycelium = (g, r, id) => {
    soil(g, id, ['#38232c', '#53343a', '#6c4648', '#835a58', '#a0766e'], 3); turf(g, id, ['#392449', '#553869', '#745087', '#9673a6', '#c4a4d4'], 8, .55);
    for (let i = 0; i < 12; i++) { const x = r() * 31 | 0, y = 1 + (r() * 12 | 0); g.p(x, y, '#f4ecfa').p(x + 1, y, '#cdb8da'); if (i < 4) g.p(x, y - 1, '#ffffff'); }
    edge(g);
  };
  const SNOW = ['#9db6da', '#c1d5ee', '#dbe8f9', '#eef5fe', '#ffffff'];
  ART.snow_grass = (g, r, id) => {
    soil(g, id, DIRT, 3); turf(g, id, ['#88a4cc', '#aac2e4', '#d4e4f6', '#edf5fe', '#ffffff'], 9, .38);
    for (let i = 0; i < 4; i++) { const x = r() * 30 | 0, y = 1 + (r() * 5 | 0); g.p(x, y, '#ffffff').p(x - 1, y, '#b0d8ff').p(x + 1, y, '#b0d8ff').p(x, y - 1, '#b0d8ff').p(x, y + 1, '#b0d8ff'); }
    edge(g, .2, .14);
  };

  // ---------------------------------------------------------------- rock
  const STONE = ['#474957', '#5b5e6c', '#727581', '#878a94', '#a6a9b2'];
  function rock(g, s, c, n = 3, jit = .9) {      // broad facets with a lit upper lip and a shaded lower one
    const at = cells(n, s, jit);
    g.map((x, y) => {
      const v = at(x + .5, y + .5), lit = v.dx + v.dy < 0, grain = hash2(x, y, s + 3);
      if (v.e < 1.1) return lit ? c[3] : c[1];
      let k = v.t > .72 ? 3 : 2;
      const f = fbm(x, y, 8, s + 11);
      if (f > .65) k++; else if (f < .35) k--;
      if (v.e < 2.8 && Math.abs(v.dx + v.dy) > 2) k += lit ? 1 : -1;
      if (grain < .06) k--; else if (grain > .95) k++;
      return c[clamp(k, 0, 4)];
    });
  }
  function cracks(g, r, n, dark, light) {
    for (let i = 0; i < n; i++) { let x = r() * 32 | 0, y = r() * 32 | 0; for (let k = 0, len = 4 + r() * 5; k < len; k++) { g.q(x, y, dark).q(x, y + 1, light); x++; if (r() < .45) y += r() < .5 ? 1 : -1; } }
  }
  const stoneBase = g => { rock(g, B.STONE, STONE); cracks(g, mulberry32(77), 3, STONE[0], STONE[3]); };
  ART.stone = g => { stoneBase(g); edge(g); };

  function cobble(g, s, c, gap) {      // nine rounded stones set in dark gaps
    const at = cells(3, s, .95);
    g.map((x, y) => {
      const v = at(x + .5, y + .5);
      if (v.e < 1.8) return gap;
      const d = (v.dx + v.dy) / 10, grain = hash2(x, y, s + 1);
      let k = v.t > .66 ? 3 : v.t < .3 ? 1 : 2;
      if (v.e < 3.4) k += d < -.1 ? 2 : d > .1 ? -1 : 0; else k += d < -.5 ? 1 : d > .4 ? -1 : 0;
      if (grain < .09) k--; else if (grain > .94) k++;
      return c[clamp(k, 0, 4)];
    });
  }
  function moss(g, s, from) {
    const M = ['#23401c', '#376029', '#4d8234', '#6ba33e', '#98c856'];
    g.map((x, y) => {
      const v = fbm(x, y, 8, s + 40) + y / 32 * .14, grain = hash2(x, y, s + 41);
      return v < from ? null : M[clamp(Math.floor((v - from) * 16) + 1 + (grain > .85 ? 1 : grain < .15 ? -1 : 0), 0, 4)];
    });
  }
  ART.cobble = (g, r, id) => { cobble(g, id, STONE, '#2b2b38'); edge(g, .06, .16); };
  ART.mossy_cobble = (g, r, id) => { cobble(g, id, STONE, '#23302a'); moss(g, id, .58); edge(g, .06, .16); };
  ART.bedrock = (g, r, id) => {
    cobble(g, id, ['#0d0d12', '#1d1d26', '#34343f', '#52525f', '#787887'], '#040406');
    for (let i = 0; i < 18; i++) g.q(r() * 32 | 0, r() * 32 | 0, i & 1 ? '#000000' : '#6a6a78');
  };
  function dressed(g, s, c) {      // a sawn slab with a bevelled face
    g.map((x, y) => { const f = fbm(x, y, 8, s), grain = hash2(x, y, s + 2); return grain < .05 ? c[1] : grain > .96 ? c[3] : f > .62 ? c[3] : c[2]; });
    g.r(0, 0, 32, 2, c[4]).r(0, 2, 2, 30, c[3]).r(2, 30, 30, 2, c[1]).r(30, 2, 2, 28, c[1]);
    g.r(3, 3, 26, 1, c[1]).r(3, 4, 1, 25, c[1]).r(4, 28, 25, 1, c[4]).r(28, 4, 1, 24, c[4]);
  }
  ART.smooth_stone = (g, r, id) => dressed(g, id, ['#4e505c', '#6e707c', '#92949d', '#a9abb2', '#c8cad0']);

  const DEEP = ['#171924', '#262936', '#353948', '#464b5c', '#606678'];
  function slate(g, s, c) {      // long flat plates of split rock, layer on layer
    const at = cells(3, s, .95, 5, 2.4);
    g.map((x, y) => {
      const v = at(x + .5, y + .5 + (noise(x, y, 8, s + 1) - .5) * 3), grain = noise(x, y, 8, s + 6, 2);
      if (v.e < 1.1) return v.dy < 0 ? c[3] : c[0];
      let k = v.t > .72 ? 3 : v.t < .24 ? 1 : 2;
      if (v.e < 3) k += v.dy < -1 ? 1 : v.dy > 1 ? -1 : 0;
      if (grain > .7) k++; else if (grain < .3) k--;
      return c[clamp(k, 0, 4)];
    });
  }
  const deepBase = g => slate(g, B.DEEPSLATE, DEEP);
  ART.deepslate = g => { deepBase(g); edge(g, .05, .15); };
  const ABYSS = ['#09070f', '#120e1c', '#1c1628', '#282038', '#3a2f52'];
  function abyssBase(g) {      // black rock with violet light in its cracks
    const s = B.ABYSSAL_STONE, r = mulberry32(s * 13 + 1);
    rock(g, s, ABYSS);
    for (let i = 0; i < 4; i++) { let x = r() * 32 | 0, y = r() * 32 | 0; for (let k = 0; k < 4; k++) { g.q(x, y, k === 1 ? '#b98cff' : '#6a36c8'); x += r() < .6 ? 1 : 0; y += r() < .6 ? 1 : -1; } }
  }
  ART.abyssal_stone = g => { abyssBase(g); edge(g, .05, .16); };
  const BASALT = ['#141319', '#26252f', '#373541', '#4a4854', '#686571'];
  function basaltBase(g) {      // four cooled columns
    const s = B.BASALT;
    for (let col = 0; col < 4; col++) {
      const x0 = col * 8;
      for (let y = 0; y < 32; y++) for (let i = 0; i < 8; i++) {
        const n = noise(x0 + i, y, 2, s, 8);
        let k = i === 0 ? 0 : i === 1 ? 3 : i < 5 ? 2 : 1;
        if (i > 1 && n > .7) k++; else if (i > 1 && n < .28) k--;
        g.p(x0 + i, y, BASALT[clamp(k, 0, 4)]);
      }
      for (let n = 0; n < 2; n++) { const y = n * 16 + 2 + (hash2(col, n, s) * 11 | 0); g.r(x0 + 1, y, 7, 1, BASALT[0]).r(x0 + 1, y + 1, 6, 1, BASALT[4]); }
    }
  }
  ART.basalt = g => { basaltBase(g); edge(g, .05, .15); };

  const MARBLE = ['#9a93a8', '#c7c2cb', '#e0dcde', '#efebe7', '#fdfbf6'];
  function veins(g, s, c) {
    g.map((x, y) => {
      const wx = x + (noise(x, y, 8, s) - .5) * 14, wy = y + (noise(x, y, 8, s + 1) - .5) * 14;
      const a = Math.abs(noise(wx, wy, 16, s + 2) - .5), b = Math.abs(noise(wx, wy, 8, s + 3) - .5), f = fbm(x, y, 8, s + 4);
      return a < .03 ? c[0] : a < .07 ? c[1] : b < .022 ? c[1] : f > .62 ? c[4] : f < .36 ? c[2] : c[3];
    });
  }
  ART.marble = (g, r, id) => { veins(g, id, MARBLE); edge(g, .12, .14); };
  const GRANITE = ['#673b38', '#8b584a', '#a87060', '#c08c78', '#dfb29c'];
  function flecks(g, s, c, n) {
    const r = mulberry32(s * 7 + 2);
    for (let i = 0; i < n; i++) {
      const x = r() * 32 | 0, y = r() * 32 | 0, t = r(), col = t < .34 ? '#332028' : t < .62 ? '#f0dcd0' : t < .8 ? c[4] : c[0];
      g.q(x, y, col); if (r() < .6) g.q(x + 1, y, col); if (r() < .4) g.q(x, y + 1, col);
    }
  }
  ART.granite = (g, r, id) => { g.map((x, y) => { const v = fbm(x, y, 4, id); return v < .38 ? GRANITE[1] : v > .64 ? GRANITE[3] : GRANITE[2]; }); flecks(g, id, GRANITE, 46); edge(g, .09, .18); };
  ART.obsidian = (g, r, id) => {
    const C = ['#06030d', '#120a22', '#1f1038', '#37195a', '#6838a4'], at = cells(3, id, 1);
    g.map((x, y) => {
      const v = at(x + .5, y + .5);
      if (v.e < 1) return v.dx + v.dy < 0 ? C[4] : C[0];
      return C[clamp(Math.floor(1.6 - (v.dx + v.dy) / 9 + v.t), 0, 3)];
    });
    for (const [x, y, n] of [[5, 10, 6], [19, 23, 5], [22, 7, 3]]) for (let i = 0; i < n; i++) g.p(x + i, y - i, i === n >> 1 ? '#e6ccff' : '#9a62d8');
    edge(g, .1, .2);
  };

  // ---------------------------------------------------------------- sand, mud, snow, ice
  const SAND = ['#b38850', '#cda565', '#e2c37c', '#eed494', '#fbe9b4'];
  ART.sand = (g, r, id) => {
    g.map((x, y) => {
      const f = fbm(x, y, 4, id), m = ((Math.round(y + Math.sin(x / 32 * Math.PI * 4 + (y >> 3) * 1.9) * 1.7) % 8) + 8) % 8;
      let k = f > .62 ? 3 : f < .34 ? 1 : 2;
      if (noise(x, y, 8, id + 2) > .42) { if (m === 0) k = 1; else if (m === 1) k = 4; }
      return SAND[k];
    });
    for (let i = 0; i < 22; i++) g.q(r() * 32 | 0, r() * 32 | 0, i % 3 === 0 ? SAND[0] : i % 3 === 1 ? '#fff6d8' : '#c79c62');
    edge(g, .07, .12);
  };
  ART.sandstone = (g, r, id) => {
    const C = ['#9a7240', '#bb9258', '#d4ac6c', '#e4c282', '#f6dca4'];
    g.map((x, y) => {
      const wave = y + Math.sin(x / 32 * Math.PI * 2 + 1) * 1.3 + (noise(x, y, 4, id) - .5) * 2.4;
      const band = Math.floor((((wave % 32) + 32) % 32) / 8), frac = ((wave % 8) + 8) % 8, grain = hash2(x, y, id + 1);
      let k = [3, 2, 3, 2][band] || 2;
      if (frac < 1) k = 0; else if (frac < 2) k = 4; else if (frac > 6.6) k--;
      if (grain < .08) k--; else if (grain > .94) k++;
      return C[clamp(k, 0, 4)];
    });
    edge(g, .1, .18);
  };
  ART.farmland = (g, r, id) => {      // tilled ridges over dark, watered soil
    const C = ['#241209', '#3c2012', '#57321e', '#734428', '#9c663c'], TOP = [3, 1, 0, 0, 0, 1, 3, 4];
    soil(g, id, ['#38211a', '#4e2e20', '#653d27', '#7a4c2f', '#966642'], 3);
    for (let x = 0; x < 32; x++) {
      const m = x % 8;      // one ridge every 8 pixels, lit from the left
      for (let y = 0; y < 8; y++) g.p(x, y, y < TOP[m] ? C[0] : y === TOP[m] ? C[m < 4 ? 4 : 2] : y < 6 ? C[m < 4 ? 3 : m < 6 ? 2 : 1] : C[1]);
      g.p(x, 8, C[0]).p(x, 9, 'rgba(20,8,12,.4)');
    }
    for (let i = 0; i < 16; i++) g.p(r() * 32 | 0, 3 + (r() * 5 | 0), i & 1 ? C[0] : C[4]);
    edge(g);
  };
  ART.mud = (g, r, id) => {
    const C = ['#1c1410', '#2a1f19', '#382a21', '#483729', '#6e5a48'];
    g.map((x, y) => { const v = fbm(x, y, 8, id); return v < .36 ? C[1] : v > .66 ? C[3] : C[2]; });
    for (let i = 0; i < 6; i++) {
      const x = r() * 32 | 0, y = r() * 32 | 0;
      for (let k = 0; k < 4; k++) g.q(x + k, y + (k === 0 || k === 3 ? 1 : 0), C[4]);
      g.q(x + 1, y + 2, C[0]).q(x + 2, y + 2, C[0]);
      if (i < 3) g.q(x + 1, y, '#c4b6a4');
    }
    edge(g);
  };
  function snowField(g, s) {
    g.map((x, y) => { const v = fbm(x, y, 8, s); return v < .33 ? SNOW[2] : v > .6 ? SNOW[4] : SNOW[3]; });
    const r = mulberry32(s * 19 + 4);
    for (let i = 0; i < 7; i++) { const x = r() * 32 | 0, y = r() * 32 | 0; for (let k = 0; k < 4; k++) g.q(x + k, y, SNOW[4]).q(x + k, y + 1, k === 0 || k === 3 ? SNOW[2] : SNOW[1]); }
    for (let i = 0; i < 5; i++) { const x = r() * 32 | 0, y = r() * 32 | 0; g.q(x, y, '#ffffff').q(x - 1, y, '#b8dcff').q(x + 1, y, '#b8dcff').q(x, y - 1, '#b8dcff').q(x, y + 1, '#b8dcff'); }
  }
  ART.snow = (g, r, id) => { snowField(g, id); edge(g, .2, .12); };
  for (let n = 1; n < 4; n++) ART[n > 1 ? 'snow_tile_' + n : 'snow_tile'] = (g, r, id) => {      // lying snow, 1 to 3 layers deep
    snowField(g, id);
    g.clear(0, 0, 32, 32 - 8 * n).r(0, 32 - 8 * n, 32, 2, '#ffffff').r(0, 30, 32, 2, SNOW[1]);
  };
  const ICE = ['#4c82c2', '#76aee1', '#9bcbf1', '#c1e3fb', '#effaff'];
  function iceFace(g, s) {
    g.map((x, y) => { const v = fbm(x, y, 8, s) + (y - x) / 64 * .25; return v < .36 ? ICE[1] : v > .64 ? ICE[3] : ICE[2]; });
    for (let i = 0; i < 14; i++) g.q(3 + i, 18 - i, 'rgba(255,255,255,.7)').q(4 + i, 18 - i, 'rgba(255,255,255,.45)');
    for (let i = 0; i < 9; i++) g.q(16 + i, 29 - i, 'rgba(255,255,255,.55)');
    for (const [x, y, dx] of [[22, 3, 1], [5, 23, 1], [13, 9, -1]]) for (let k = 0; k < 7; k++) { const px = x + k * dx + (k > 3 ? dx : 0), py = y + (k >> 1); g.q(px, py, ICE[0]).q(px, py + 1, ICE[4]); }
  }
  ART.ice = (g, r, id) => { iceFace(g, id); g.r(0, 0, 32, 1, ICE[4]).r(0, 1, 1, 31, ICE[4]).r(1, 31, 31, 1, ICE[0]).r(31, 1, 1, 30, ICE[0]); };

  // ---------------------------------------------------------------- liquids and glass
  ART.water = (g, r, id) => {
    g.map((x, y) => { const v = noise(x, y, 8, id, 4); return v > .66 ? 'rgba(54,118,230,.62)' : v < .32 ? 'rgba(34,84,198,.62)' : 'rgba(42,100,218,.62)'; });
    for (const [y0, o] of [[3, 2], [11, 19], [19, 8], [27, 25]]) {
      for (let x = 0; x < 11; x++) g.q(o + x, y0 + (x < 2 || x > 8 ? 1 : 0), 'rgba(196,230,255,.4)');
      for (let x = 0; x < 7; x++) g.q(o + 3 + x, y0 + 2, 'rgba(10,40,140,.24)');
    }
    for (let i = 0; i < 9; i++) g.q(r() * 32 | 0, r() * 32 | 0, 'rgba(255,255,255,.24)');
  };
  ART.lava = (g, r, id) => {
    const C = ['#6a1204', '#9e2606', '#d24a0a', '#f27a16', '#ffb42e', '#fff08a'];
    g.map((x, y) => {
      const wx = x + (noise(x, y, 8, id) - .5) * 12, wy = y + (noise(x, y, 8, id + 1) - .5) * 12;
      return C[clamp(Math.floor((fbm(wx, wy, 8, id + 2) - .5) * 13 + 3), 0, 5)];
    });
    for (let i = 0; i < 6; i++) pebble(g, r() * 32 | 0, r() * 32 | 0, 4, 3, ['#8a2406', '#5a1204', '#741c06', '#b4400c']);
    for (let i = 0; i < 8; i++) g.q(r() * 32 | 0, r() * 32 | 0, '#fff6c0');
  };
  ART.magma = (g, r, id) => {      // a black crust split by glowing seams
    const at = cells(3, id, 1), D = ['#170b0a', '#2a1410', '#3e1f16', '#562c1c'];
    g.map((x, y) => {
      const v = at(x + .5, y + .5);
      if (v.e < .9) return '#ffe878';
      if (v.e < 2) return '#ffa424';
      if (v.e < 3.1) return '#d2480c';
      if (v.e < 4.2) return '#7a2408';
      const f = fbm(x, y, 4, id + 3);
      return D[clamp(1 + (f > .6 ? 1 : f < .4 ? -1 : 0) + (v.dx + v.dy < -4 ? 1 : 0), 0, 3)];
    });
    edge(g, .06, .2);
  };
  function pane(g, tint, frame, inner, shine) {
    g.map(() => tint);
    g.r(0, 0, 32, 2, frame).r(0, 30, 32, 2, frame).r(0, 2, 2, 28, frame).r(30, 2, 2, 28, frame);
    g.r(2, 2, 28, 1, inner).r(2, 29, 28, 1, inner).r(2, 3, 1, 26, inner).r(29, 3, 1, 26, inner);
    for (let i = 0; i < 10; i++) g.p(6 + i, 16 - i, shine).p(7 + i, 16 - i, shine);
    for (let i = 0; i < 6; i++) g.p(20 + i, 25 - i, 'rgba(255,255,255,.5)');
    g.r(4, 4, 2, 2, '#ffffff').r(26, 26, 2, 1, 'rgba(255,255,255,.75)');
  }
  ART.glass = g => pane(g, 'rgba(186,224,255,.13)', 'rgba(232,246,255,.93)', 'rgba(140,190,232,.45)', 'rgba(255,255,255,.75)');
  ART.void_glass = g => pane(g, 'rgba(168,88,240,.2)', 'rgba(232,212,255,.93)', 'rgba(172,112,238,.48)', 'rgba(255,255,255,.8)');

  // ---------------------------------------------------------------- trunks
  function bark(g, s, c, grooves = 4) {
    g.map((x, y) => { const v = noise(x, y, 2, s, 8); return v > .66 ? c[3] : v < .32 ? c[1] : c[2]; });
    for (let i = 0; i < grooves; i++) {
      const gx = Math.round(i * 32 / grooves) + 1;
      for (let y = 0; y < 32; y++) {
        const x = gx + Math.round((noise(gx, y, 4, s + 4, 8) - .5) * 6);
        g.q(x - 1, y, c[1]).q(x, y, c[0]).q(x + 1, y, hash2(gx, y, s + 6) < .8 ? c[3] : c[4]);
      }
    }
    const r = mulberry32(s * 41 + 9);
    for (let i = 0; i < 6; i++) { const x = r() * 32 | 0, y = r() * 32 | 0; g.q(x, y, c[0]).q(x + 1, y, c[0]).q(x + 2, y, c[0]).q(x, y + 1, c[4]).q(x + 1, y + 1, c[3]); }
  }
  const knot = (g, x, y, c) => g.ell(x, y, 3.4, 4.4, c[0]).ell(x, y, 2.4, 3.3, c[3]).ell(x, y + .3, 1.3, 2.1, c[1]).p(x, y, c[0]);
  const BARK = {
    log: ['#2c1a10', '#492d19', '#6c4829', '#886036', '#a87d49'], jungle_log: ['#271f0e', '#433517', '#665126', '#816830', '#a08543'],
    spruce_log: ['#180f0c', '#2c1c15', '#473023', '#5f4230', '#7a5941'], swamp_log: ['#1c100f', '#321e1b', '#4f332f', '#68443e', '#83594f'],
    scorched_log: ['#080607', '#161012', '#281e20', '#3a2e30', '#504042']
  };
  ART.log = (g, r, id) => { bark(g, id, BARK.log); knot(g, 12 + (r() * 3 | 0), 11 + (r() * 3 | 0), BARK.log); edge(g, .06, .18); };
  ART.jungle_log = (g, r, id) => {      // olive bark wound with a creeper
    bark(g, id, BARK.jungle_log, 5);
    for (let y = 0; y < 32; y++) {
      const x = 21 + Math.round(Math.sin(y / 32 * Math.PI * 4) * 4);
      g.q(x, y, '#2c6a24').q(x + 1, y, '#4a9a32');
      if (y % 8 === 3) { const d = (y >> 3) & 1 ? 2 : -4; g.stamp(x + d, y - 1, ['.ll', 'lmm', '.d.'], { l: '#86d050', m: '#4a9a32', d: '#1f5420' }, d < 0); }
    }
    for (let i = 0; i < 7; i++) g.q(r() * 14 | 0, r() * 32 | 0, '#5c8a2e');
    edge(g, .06, .18);
  };
  ART.spruce_log = (g, r, id) => { bark(g, id, BARK.spruce_log, 6); knot(g, 20, 21, BARK.spruce_log); edge(g, .05, .18); };
  ART.swamp_log = (g, r, id) => {      // dark reddish bark with moss
    bark(g, id, BARK.swamp_log);
    for (let i = 0; i < 6; i++) { const x = r() * 30 | 0, y = r() * 30 | 0; g.stamp(x, y, ['.ll..', 'lmmmd', '.dmd.'], { l: '#8aaa48', m: '#5f7c34', d: '#38501e' }); }
    for (let x = 0; x < 32; x++) if (hash2(x, 5, id) > .5) g.p(x, 0, '#6a8a3a').p(x, 1, hash2(x, 6, id) > .6 ? '#45602a' : null);
    edge(g, .05, .18);
  };
  ART.scorched_log = (g, r, id) => {      // charred bark with dying embers in the splits
    bark(g, id, BARK.scorched_log, 5);
    for (let i = 0; i < 6; i++) {
      const x = r() * 30 | 0, y = r() * 26 | 0;
      g.p(x, y, '#8a2006').p(x, y + 1, '#e0560e').p(x, y + 2, '#ff9a2a').p(x, y + 3, '#c83a08').p(x + 1, y + 1, '#6a1404').p(x + 1, y + 2, '#a82c06');
      if (i < 3) g.p(x, y + 2, '#ffd060');
    }
    edge(g, .05, .2);
  };
  ART.palm_log = (g, r, id) => {      // a palm trunk, ringed by old leaf bases
    const C = ['#4e3618', '#745528', '#9a7a46', '#b89660', '#d8bc84'];
    g.map((x, y) => {
      const m = (y + Math.round(Math.abs((x % 16) - 8) / 3)) % 8, v = noise(x, y, 2, id, 4);
      let k = m === 0 ? 0 : m === 1 ? 4 : m < 4 ? 3 : m < 6 ? 2 : 1;
      if (m > 1 && v > .7) k++; else if (m > 1 && v < .28) k--;
      return C[clamp(k, 0, 4)];
    });
    edge(g, .06, .18);
  };
  ART.mush_stem = (g, r, id) => {
    const C = ['#8a7c64', '#b3a58a', '#d2c6aa', '#e7ddc2', '#f9f2dc'];
    g.map((x, y) => { const v = noise(x, y, 2, id, 16); return v > .64 ? C[4] : v < .3 ? C[2] : C[3]; });
    for (let i = 0; i < 16; i++) { const x = r() * 32 | 0, y = r() * 32 | 0; for (let k = 0; k < 5; k++) g.q(x, y + k, k < 4 ? C[1] : C[0]); }
    edge(g, .1, .16);
  };
  ART.cactus = (g, r, id) => {
    const C = ['#0f3416', '#1d5420', '#2d762b', '#479c3a', '#76c65a'];
    g.map((x, y) => { const m = x % 8, n = noise(x, y, 4, id); let k = [0, 2, 4, 3, 2, 2, 1, 1][m]; if (n > .72 && k < 4) k++; else if (n < .25 && k > 0) k--; return C[k]; });
    for (let col = 0; col < 4; col++) for (let y = (col & 1) * 5 + 3; y < 30; y += 10) {
      const x = col * 8 + 2;
      g.p(x, y, '#fffbe0').p(x - 1, y - 1, '#d8d4a0').p(x + 1, y - 1, '#d8d4a0').p(x - 1, y + 1, '#c8c490').p(x + 1, y + 1, '#1d5420');
    }
    edge(g, .06, .2);
  };

  // ---------------------------------------------------------------- leaves
  // c = deep shade, then three greens and a highlight
  function foliage(g, r, c, rows, n, holes) {
    g.map(() => c[0]);
    for (let i = 0; i < n; i++) {
      const tone = i < n * .4 ? 1 : i < n * .76 ? 2 : 3;
      g.stamp(r() * 32 | 0, r() * 32 | 0, rows, { h: c[tone + 1], m: c[tone], d: c[tone - 1] }, r() < .5);
    }
    for (let i = 0; i < holes; i++) g.clear(r() * 30 | 0, r() * 30 | 0, 1 + (i & 1), 1 + ((i >> 1) & 1));
  }
  const LEAF = ['...hh', '.hhhm', 'hhdmm', 'hdmm.', '.mm..'];
  const BIGLEAF = ['....hh.', '..hhhhm', '.hhhdmm', 'hhhdmmm', 'hhdmmm.', 'hdmmm..', '.mm....'];
  ART.leaves = (g, r) => { foliage(g, r, ['#143716', '#21551e', '#337827', '#489b31', '#76c847'], LEAF, 92, 14); edge(g, .04, .14); };
  ART.jungle_leaves = (g, r) => { foliage(g, r, ['#092a16', '#0e471e', '#166828', '#229034', '#4ec450'], BIGLEAF, 56, 14); edge(g, .04, .16); };
  ART.swamp_leaves = (g, r) => {
    const c = ['#19260f', '#283a18', '#3a5222', '#4f6d2e', '#78923f'];
    foliage(g, r, c, LEAF, 76, 10);
    for (let i = 0; i < 9; i++) { const x = r() * 32 | 0, y = r() * 32 | 0, n = 4 + (r() * 5 | 0); for (let k = 0; k < n; k++) g.q(x, y + k, k < 2 ? c[4] : c[3]); g.q(x + 1, y + n - 1, c[2]); }
    edge(g, .04, .14);
  };
  ART.spruce_leaves = (g, r) => {      // sprigs of needles piled on each other
    const c = ['#0b231e', '#133a2e', '#1f523f', '#2e6c54', '#62a682'];
    const SPRIGS = [['...h...', '..hmh..', '.hmdmh.', 'hmd.dmm', 'md...dm', 'd.....d'], ['..h..', '.hmm.', 'hmdmm', 'md.dm', 'd...d'], ['.h...', 'hmm..', 'mdmm.', 'd.dmm', '...dm']];
    g.map((x, y) => noise(x, y, 4, 61) > .55 ? c[1] : c[0]);
    for (let i = 0; i < 46; i++) {
      const t = i < 17 ? 1 : i < 34 ? 2 : 3;
      g.stamp(r() * 32 | 0, r() * 32 | 0, SPRIGS[i % 3], { h: c[t + 1], m: c[t], d: c[t - 1] }, r() < .5);
    }
    for (let i = 0; i < 10; i++) g.clear(r() * 30 | 0, r() * 30 | 0, 1, 2);
    edge(g, .04, .16);
  };
  ART.palm_leaves = (g, r) => {      // long fronds crossing each other
    const c = ['#1c4612', '#2c681a', '#408c28', '#58ae36', '#a0e060'];
    g.map(() => c[0]);
    for (let i = 0; i < 16; i++) {
      const x = r() * 32 | 0, y = r() * 32 | 0, d = i & 1 ? 1 : -1, t = i < 6 ? 1 : i < 12 ? 2 : 3;
      for (let k = 0; k < 14; k++) {
        const px = x + k * d, py = y + Math.round(k * k / 30);
        if (k % 2 === 0) for (let j = 1; j < 5 - (k >> 2); j++) g.q(px + j * d, py - j, c[t]).q(px + j * d, py + j + 1, c[t - 1]);
        g.q(px, py, c[t + 1]);
      }
    }
    for (let i = 0; i < 14; i++) g.clear(r() * 30 | 0, r() * 30 | 0, 1 + (i & 1), 1);
    edge(g, .04, .14);
  };

  // ---------------------------------------------------------------- timber: planks, tables, chests
  const WOOD = {
    oak: ['#4e3216', '#8a6534', '#b08750', '#c59e64', '#e0bd82'], spruce: ['#291a0c', '#573d24', '#775736', '#8c6944', '#a5845a'],
    jungle: ['#522818', '#925a3a', '#b47652', '#c88c66', '#e2aa84'], swamp: ['#26100e', '#5e2e2c', '#81403c', '#96504a', '#b0685c'],
    scorched: ['#0a0708', '#21181a', '#352a2c', '#453739', '#5c4a4b'], palm: ['#6e5022', '#b08c4c', '#d4b270', '#e6ca8a', '#f8e2a8']
  };
  function grain(g, x, y, s, c, m) {      // one pixel of a board: lit top, shaded bottom, streaks of grain between
    let k = m === 0 ? 3 : m === 6 ? 1 : m === 7 ? 0 : 2;
    if (m > 0 && m < 6) { const n = noise(x, y, 8, s + 3, 1); if (n > .72) k = 3; else if (n < .27) k = 1; }
    g.p(x, y, c[k]);
  }
  function boards(g, s, c) {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) grain(g, x, y, s + (y >> 3), c, y & 7);
    for (let b = 0; b < 4; b++) {
      const jx = (hash2(b, 3, s) * 5 | 0) + [20, 5, 25, 11][b], y = b * 8;
      for (let j = 0; j < 7; j++) g.q(jx, y + j, c[0]).q(jx + 1, y + j, c[3]);
      for (const nx of [jx - 3, jx + 3]) g.q(nx, y + 3, c[0]).q(nx + 1, y + 3, c[0]).q(nx, y + 2, c[4]);
    }
  }
  const woodKnot = (g, x, y, c) => g.ell(x, y, 3.2, 2.2, c[1]).ell(x, y, 2, 1.3, c[0]).p(x - 1, y - 1, c[3]);
  for (const [k, w] of [['planks', 'oak'], ['spruce_planks', 'spruce'], ['jungle_planks', 'jungle'], ['swamp_planks', 'swamp'], ['scorched_planks', 'scorched'], ['palm_planks', 'palm']])
    ART[k] = (g, r, id) => {
      const c = WOOD[w];
      boards(g, id, c);
      woodKnot(g, 7 + (r() * 6 | 0), 12, c); woodKnot(g, 17 + (r() * 6 | 0), 28, c);
      if (w === 'scorched') for (let i = 0; i < 7; i++) { const x = r() * 31 | 0, y = (r() * 4 | 0) * 8 + 3; g.p(x, y, '#ff7a1a').p(x + 1, y, '#a82c06'); }
      edge(g, .1, .2);
    };
  const STEEL = ['#3a3e48', '#6e747e', '#a4aab4', '#d4d9e0', '#ffffff'];
  function bench(g, s, c) {      // a workbench: chequered top, legs, a hammer and a saw on the front
    for (let y = 10; y < 32; y++) for (let x = 0; x < 32; x++) {
      const m = x % 8, n = noise(x, y, 1, s, 8);
      g.p(x, y, c[y === 10 ? 0 : y === 11 || m === 0 ? 0 : m === 1 ? 2 : n > .74 ? 2 : n < .3 ? 0 : 1]);
    }
    for (const x0 of [0, 27]) g.r(x0, 10, 5, 22, c[2]).r(x0, 10, 1, 22, c[3]).r(x0 + 4, 10, 1, 22, c[0]).r(x0 + 2, 12, 1, 2, c[0]);
    g.r(0, 0, 32, 1, c[4]).r(0, 1, 32, 1, c[3]);
    for (let x = 0; x < 32; x++) for (let y = 2; y < 8; y++) g.p(x, y, ((x >> 2) + (y >= 5 ? 1 : 0)) & 1 ? c[1] : c[3]);
    g.r(0, 8, 32, 1, c[2]).r(0, 9, 32, 1, c[0]);
    g.r(9, 15, 3, 13, '#d0a466').r(11, 15, 1, 13, '#7a5628').r(9, 27, 3, 1, '#7a5628');
    g.r(6, 13, 9, 5, STEEL[2]).r(6, 13, 9, 1, STEEL[4]).r(6, 14, 9, 1, STEEL[3]).r(6, 17, 9, 1, STEEL[0]).r(14, 14, 1, 4, STEEL[1]);
    g.r(19, 17, 4, 11, STEEL[2]).r(22, 17, 1, 11, STEEL[3]).r(19, 27, 4, 1, STEEL[0]);
    for (let y = 18; y < 27; y += 2) g.p(18, y, STEEL[2]).p(19, y + 1, STEEL[0]);
    g.r(18, 12, 6, 6, '#8a5a2c').r(18, 12, 6, 1, '#c8945a').r(18, 17, 6, 1, '#4a2c12').r(20, 14, 2, 2, '#3a2410');
  }
  for (const [k, w] of [['table', 'oak'], ['spruce_table', 'spruce'], ['jungle_table', 'jungle'], ['swamp_table', 'swamp'], ['scorched_table', 'scorched'], ['palm_table', 'palm']])
    ART[k] = (g, r, id) => { bench(g, id, WOOD[w]); edge(g, .08, .2); };

  function chest(col, side) {      // side: 0 single, 1 left half, 2 right half of a double chest
    const g = new Pix(), c = ramp(col), x0 = side === 2 ? 0 : 2, x1 = side === 1 ? 32 : 30;
    g.r(x0 - (side === 2 ? 0 : 2), 0, x1 - x0 + (side === 0 ? 4 : 2), 32, sh(col, -.75));
    for (let y = 2; y < 30; y++) for (let x = x0; x < x1; x++) grain(g, x, y, 5 + (y >> 3), c, y < 12 ? (y - 2) & 7 : (y - 13) & 7);
    g.r(x0, 2, x1 - x0, 1, c[4]).r(x0, 11, x1 - x0, 1, c[1]).r(x0, 12, x1 - x0, 2, sh(col, -.75)).r(x0, 14, x1 - x0, 1, c[4]).r(x0, 28, x1 - x0, 2, c[0]);      // lid and lip
    for (const x of [side !== 2 && 3, side !== 1 && 25]) if (x !== false) {      // iron bands
      g.r(x, 2, 4, 28, STEEL[1]).r(x, 2, 1, 28, STEEL[3]).r(x + 3, 2, 1, 28, STEEL[0]).r(x, 12, 4, 2, STEEL[0]);
      for (const y of [4, 8, 17, 25]) g.r(x + 1, y, 2, 2, STEEL[3]).p(x + 2, y + 1, STEEL[0]);
    }
    const lx = [12, 28, 0][side], lw = side ? 4 : 8;
    g.r(lx, 9, lw, 10, '#b07c10').r(lx, 9, lw, 1, '#fff6b0').r(lx, 10, lw, 7, '#e8b42c').r(lx, 10, lw, 1, '#ffd858').r(lx, 18, lw, 1, '#6a4a08');
    g.r(side === 1 ? 30 : side === 2 ? 0 : 15, 13, 2, 4, '#2a1c08');
    return g.canvas();
  }

  // ---------------------------------------------------------------- built blocks
  function masonry(g, s, o) {      // staggered bricks, each with its own tone and bevel
    const { rows, m, mortar, deco } = o, h = 32 / rows, bh = h - 2, bw = 14;
    g.map(() => mortar);
    for (let row = 0; row < rows; row++) for (let k = 0; k < 2; k++) {
      const x0 = k * 16 + (row & 1) * 8 + 1, y0 = row * h + 1, t = hash2(row, k, s), tone = t < .2 ? 1 : t > .8 ? 3 : 2;
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const n = fbm((x0 + i) % 32, y0 + j, 4, s), gr = hash2(x0 + i, y0 + j, s + 1);
        let v = tone + (j === 0 ? 2 : j === bh - 1 ? -2 : i === 0 ? 1 : i === bw - 1 ? -1 : 0) + (n > .66 ? 1 : n < .34 ? -1 : 0);
        if (gr < .05) v--; else if (gr > .96) v++;
        g.q(x0 + i, y0 + j, m[clamp(v, 0, 4)]);
      }
      if (deco) deco(g, x0, y0, bw, bh, row * 2 + k);
    }
  }
  ART.brick = (g, r, id) => { masonry(g, id, { rows: 4, m: ['#6a2418', '#8c3422', '#ac4630', '#c25a3e', '#da785a'], mortar: '#c4b294' }); edge(g, .08, .2); };
  const veinDeco = (g, x, y, w, h, i) => { for (let k = 0; k < 9; k++) g.q(x + 2 + k, y + 2 + ((i * 3 + k) >> 1) % (h - 3), MARBLE[k % 4 === 0 ? 0 : 1]); };
  const fleckDeco = (g, x, y, w, h, i) => { for (let k = 0; k < 7; k++) g.q(x + 1 + (hash2(i, k, 3) * (w - 2) | 0), y + 1 + (hash2(k, i, 4) * (h - 2) | 0), k & 1 ? '#332028' : '#f0dcd0'); };
  const gloss = (g, x, y) => { for (let k = 0; k < 6; k++) g.q(x + 2 + k, y + 7 - k, 'rgba(255,255,255,.65)'); };
  for (const [k, m, deco] of [['stone_brick', STONE], ['marble_brick', MARBLE, veinDeco], ['granite_brick', GRANITE, fleckDeco], ['basalt_brick', BASALT], ['deep_brick', DEEP], ['ice_brick', ICE, gloss], ['snow_brick', SNOW]])
    ART[k] = (g, r, id) => { masonry(g, id, { rows: 2, m, mortar: m[0], deco }); edge(g, .1, .16); };

  function knit(g, s, col) {      // rows of little stitches
    const c = ramp(col), PAT = ['2332', '3223', '2112', '1001'];
    g.map((x, y) => {
      const xx = (x + ((y >> 2) & 1) * 2) & 3, n = hash2(x, y, s);
      return c[clamp(+PAT[y & 3][xx] + (n > .93 ? 1 : n < .07 ? -1 : 0), 0, 4)];
    });
  }
  for (const [k, col] of [['wool', '#e4e4e8'], ['red_wool', '#c0322e'], ['black_wool', '#35353f'], ['blue_wool', '#2f5cc4'], ['green_wool', '#3b8834'], ['yellow_wool', '#e6c22e'], ['orange_wool', '#de7822'], ['purple_wool', '#8838b4']])
    ART[k] = (g, r, id) => { knit(g, id, col); edge(g, .1, .2); };

  function plate(g, c) {      // a riveted metal block
    g.map(() => c[2]);
    g.r(0, 0, 32, 2, c[4]).r(0, 2, 2, 30, c[3]).r(2, 30, 30, 2, c[0]).r(30, 2, 2, 28, c[1]);
    g.map((x, y) => { if (x < 6 || x > 25 || y < 6 || y > 25) return null; const d = (x + y) % 18; return d < 4 ? c[3] : d === 4 ? c[4] : d > 14 ? c[1] : null; });
    g.r(5, 5, 22, 1, c[1]).r(5, 6, 1, 21, c[1]).r(6, 26, 21, 1, c[4]).r(26, 6, 1, 20, c[4]);
    for (const [x, y] of [[2, 2], [27, 2], [2, 27], [27, 27]]) g.r(x, y, 3, 3, c[1]).r(x, y, 2, 2, c[4]).p(x + 2, y + 2, c[0]);
  }
  ART.iron_block = g => plate(g, ['#5c6270', '#8a909c', '#c2c8d2', '#dde2ea', '#ffffff']);
  ART.gold_block = g => plate(g, ['#8a5a08', '#c08a10', '#f2c32a', '#ffe062', '#fff8c0']);
  ART.copper_block = (g, r) => {
    plate(g, ['#6a2c12', '#a24c24', '#d0743e', '#e89460', '#ffc498']);
    for (let i = 0; i < 9; i++) { const x = 2 + (r() * 27 | 0), y = 24 + (r() * 6 | 0); g.p(x, y, '#3fae8c').p(x + 1, y, '#6ed0ac'); }
  };
  ART.mythril_block = g => {      // blue metal with an engraved rune
    plate(g, ['#2e5490', '#4c7cbc', '#7fb0e8', '#a8d0fa', '#eef8ff']);
    g.map((x, y) => { const d = Math.hypot(x - 15.5, y - 15.5); return d > 6.4 && d < 8 ? '#eef8ff' : d >= 8 && d < 9 ? '#4c7cbc' : null; });
    g.poly([[16, 10], [20, 16], [16, 22], [12, 16]], '#eef8ff').poly([[16, 13], [18, 16], [16, 19], [14, 16]], '#3a68a8');
    for (const [x, y] of [[9, 9], [23, 22]]) g.p(x, y, '#ffffff').p(x - 1, y, '#d8ecff').p(x + 1, y, '#d8ecff').p(x, y - 1, '#d8ecff').p(x, y + 1, '#d8ecff');
  };
  ART.voidite_block = g => {
    plate(g, ['#1c0636', '#36106a', '#5a2490', '#7c3cbc', '#b478f0']);
    g.r(14, 8, 4, 16, '#d860ff').r(8, 14, 16, 4, '#d860ff').r(15, 9, 2, 14, '#ffc8ff').r(9, 15, 14, 2, '#ffc8ff').poly([[16, 11], [21, 16], [16, 21], [11, 16]], '#e880ff').r(14, 14, 4, 4, '#ffffff');
  };
  function gems(g, c) {      // four cut stones; c = setting, shade, body, light, table
    for (const [ox, oy] of [[0, 0], [16, 0], [0, 16], [16, 16]]) {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const dx = x - 7.5, dy = y - 7.5, ax = Math.abs(dx), ay = Math.abs(dy), e = Math.max(ax, ay), d = ax + ay;
        let col;
        if (e > 6.5 || d > 11) col = e > 7 || d > 12 ? c[0] : c[1];
        else if (e <= 3.5 && d <= 5.5) col = dx + dy < -2 ? c[4] : c[3];
        else if (Math.abs(ax - ay) < .6) col = dx + dy < 0 ? c[4] : c[0];
        else col = ay > ax ? (dy < 0 ? c[3] : c[1]) : dx < 0 ? c[2] : c[1];
        g.p(ox + x, oy + y, col);
      }
      g.p(ox + 5, oy + 5, '#ffffff').p(ox + 6, oy + 5, '#ffffff').p(ox + 5, oy + 6, '#ffffff');
    }
  }
  ART.diamond_block = g => gems(g, ['#0a5c6c', '#159aa8', '#38d4d2', '#8cf4ee', '#e8fffd']);
  ART.ruby_block = g => gems(g, ['#4a0418', '#8a0c30', '#d01e4c', '#f65a7c', '#ffd0da']);
  ART.emerald_block = g => gems(g, ['#03401e', '#0a7c3c', '#18c060', '#62e896', '#dcffe8']);
  ART.coal_block = (g, r, id) => {
    cobble(g, id, ['#0a0a0e', '#17171e', '#262630', '#3a3a48', '#6a6a7e'], '#050508');
    for (let i = 0; i < 8; i++) { const x = r() * 32 | 0, y = r() * 32 | 0; g.q(x, y, '#a0a0b8').q(x + 1, y + 1, '#5a5a6c'); }
    edge(g, .1, .25);
  };

  // ---------------------------------------------------------------- mushroom caps and coral
  function cap(g, s, c, spots, sc) {
    g.map((x, y) => { const v = fbm(x, y, 8, s); return v < .37 ? c[1] : v > .65 ? c[3] : c[2]; });
    for (const [x, y, rx] of spots) g.ell(x, y + 1, rx, rx * .75, c[0]).ell(x, y, rx, rx * .75, sc[1]).ell(x - .5, y - .5, rx * .6, rx * .4, sc[2]).p(x + rx - 2, y, sc[0]);
    edge(g, .12, .2);
  }
  ART.red_cap = (g, r, id) => cap(g, id, ['#6a1018', '#9c1c22', '#c42e2a', '#de4a36', '#f07850'], [[7, 7, 4], [23, 5, 2.8], [24, 19, 4.6], [12, 23, 3], [4, 17, 2]], ['#c8b89c', '#f2e6d0', '#ffffff']);
  ART.brown_cap = (g, r, id) => cap(g, id, ['#4a2c1a', '#6a4228', '#895e3c', '#a2744c', '#c09468'], [[9, 9, 2.2], [23, 13, 1.7], [6, 24, 1.7], [19, 26, 2.2], [27, 4, 1.5]], ['#6a4228', '#bc9268', '#d8b48c']);
  function reef(g, r, c) {      // a crust of round polyps; c = gap, shade, body, light
    g.map(() => c[0]);
    for (let i = 0; i < 52; i++) {
      const x = r() * 32 | 0, y = r() * 32 | 0, rad = 2.2 + r() * 1.6, m = Math.ceil(rad);
      for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) if (dx * dx + dy * dy <= rad * rad) g.q(x + dx, y + dy, dx + dy < -rad * .7 ? c[3] : dy > rad * .45 ? c[1] : c[2]);
      if (i % 3 === 0) g.q(x, y, c[0]);
    }
  }
  ART.pink_coral = (g, r) => { reef(g, r, ['#7a1644', '#b83470', '#e85e98', '#ffb4d2']); edge(g); };
  ART.orange_coral = (g, r) => { reef(g, r, ['#7a2c02', '#c25c0c', '#ee861e', '#ffc870']); edge(g); };
  ART.purple_coral = (g, r) => { reef(g, r, ['#3c146e', '#6430a8', '#9052d4', '#cc9ef8']); edge(g); };
  ART.brain_coral = g => {      // winding ridges and grooves: the contour lines of a warped noise field
    const h = (x, y) => Math.sin(noise(x + (noise(x, y, 8, 5) - .5) * 12, y + (noise(x, y, 8, 6) - .5) * 12, 8, 7) * 24);
    g.map((x, y) => {
      const v = h(x, y);
      if (v < -.3) return v < -.75 ? '#7a560c' : '#a87c14';
      return h(x - 1, y - 1) < -.3 ? '#ffe458' : h(x + 1, y + 1) < -.3 ? '#d4a422' : '#eec230';
    });
    edge(g);
  };

  // ---------------------------------------------------------------- lights, machines and explosives
  ART.torch = g => {
    g.r(14, 15, 4, 17, '#74481f').r(14, 15, 1, 17, '#a2703a').r(17, 15, 1, 17, '#3e2410').r(15, 20, 1, 3, '#4e2e14').r(16, 26, 1, 3, '#4e2e14');
    g.r(13, 13, 6, 4, '#c9a25c').r(13, 13, 6, 1, '#ecd08c').r(13, 14, 6, 1, '#a8823c').r(13, 16, 6, 1, '#74541f');
    g.ell(16, 9, 4.6, 5, '#f0681a').poly([[13, 8], [16.5, 1], [19.5, 8]], '#f0681a');
    g.ell(16, 10, 3.1, 3.8, '#ffb02a').poly([[14, 8], [16.5, 4], [18, 9]], '#ffb02a');
    g.ell(16, 11, 1.8, 2.4, '#ffe878').r(15, 11, 2, 2, '#ffffff');
    for (const [x, y] of [[9, 8], [22, 6], [11, 3], [21, 12]]) g.p(x, y, 'rgba(255,170,50,.6)');
    for (const [x, y] of [[10, 10], [21, 9]]) g.r(x, y, 1, 2, 'rgba(255,150,40,.3)');
  };
  ART.glowstone = (g, r, id) => {
    const at = cells(4, id, .9), C = ['#8a4a0a', '#c67a14', '#efac2c', '#ffd860', '#fff6b4'];
    g.map((x, y) => {
      const v = at(x + .5, y + .5);
      if (v.e < 1.2) return C[0];
      return C[clamp(2 + (v.t > .6 ? 1 : 0) + (v.dx + v.dy < -2 ? 1 : v.dx + v.dy > 2 ? -1 : 0) + (v.d1 < 1.8 ? 1 : 0), 1, 4)];
    });
    for (let i = 0; i < 9; i++) g.q(r() * 32 | 0, r() * 32 | 0, '#ffffff');
    edge(g, .18, .2);
  };
  ART.sun_lamp = g => {      // a sunstone held in a brass frame
    const C = ['#4a2c08', '#8a5c14', '#c8922a', '#eec050', '#fff0a0'];
    g.r(0, 0, 32, 32, C[2]).r(0, 0, 32, 2, C[4]).r(0, 2, 2, 30, C[3]).r(2, 30, 30, 2, C[0]).r(30, 2, 2, 28, C[1]).r(5, 5, 22, 22, C[0]);
    g.map((x, y) => { if (x < 6 || x > 25 || y < 6 || y > 25) return null; const d = Math.hypot(x - 15.5, y - 15.5); return d < 3.5 ? '#ffffff' : d < 6 ? '#fff6c0' : d < 8.5 ? '#ffd860' : d < 11 ? '#f8b030' : '#e08a18'; });
    for (let a = 0; a < 8; a++) { const cs = Math.cos(a * Math.PI / 4), sn = Math.sin(a * Math.PI / 4); for (let t = 7; t < 12; t++) g.p(16 + cs * t, 16 + sn * t, '#fff6c0'); }
    for (const [x, y] of [[2, 2], [27, 2], [2, 27], [27, 27]]) g.r(x, y, 3, 3, C[1]).r(x, y, 2, 2, C[4]);
  };
  ART.furnace = (g, r, id) => {
    const C = ['#383a46', '#50535f', '#6c6f7b', '#868993', '#a8abb3'];
    cobble(g, id, C, '#30313c');
    g.r(0, 0, 32, 7, C[3]).r(0, 0, 32, 2, C[4]).r(0, 6, 32, 1, C[1]).r(0, 7, 32, 1, C[0]);
    for (let x = 8; x < 24; x += 4) g.r(x, 2, 2, 3, '#14141c').r(x, 5, 2, 1, C[4]);
    const arch = (x, y) => y < 29 && (y >= 19 ? x >= 6 && x < 26 : (x - 15.5) ** 2 + (y - 19) ** 2 <= 102);
    for (let y = 7; y < 29; y++) for (let x = 3; x < 29; x++) {
      if (arch(x, y)) g.p(x, y, arch(x - 1, y) && arch(x + 1, y) && arch(x, y - 1) && y < 28 ? '#160c0e' : '#22222c');
      else if (arch(x - 2, y) || arch(x + 2, y) || arch(x, y + 2)) g.p(x, y, y < 16 ? C[4] : x < 16 ? C[3] : C[1]);
    }
    for (let x = 8; x < 24; x++) {
      const h = 3 + (hash2(x, 1, id) * 5 | 0) + (x > 11 && x < 20 ? 3 : 0);
      for (let k = 0; k < h; k++) g.p(x, 27 - k, k < 2 ? '#fff0a0' : k < 4 ? '#ffb02a' : k < h - 1 ? '#f0601a' : '#a8260a');
    }
    g.r(7, 28, 18, 1, '#3a1408');
    for (const x of [11, 16, 20]) g.r(x, 19, 1, 9, '#0c0c12');
    g.r(4, 29, 24, 2, C[4]).r(4, 31, 24, 1, C[1]);
    edge(g, .08, .2);
  };
  const sticks = (g, c) => g.map(x => [c[0], c[2], c[3], c[2], c[2], c[1], c[1], c[0]][x % 8]);
  const FONT = { T: ['111', '010', '010', '010', '010'], N: ['1001', '1101', '1111', '1011', '1001'] };
  ART.tnt = g => {
    sticks(g, ['#6e130e', '#a8261c', '#d23a2a', '#f4705a']);
    for (let x = 3; x < 32; x += 8) g.r(x, 0, 2, 3, '#2a1a12').p(x, 0, '#ffd040').p(x + 1, 1, '#ff7a1a');
    g.r(0, 10, 32, 13, '#e6d6ac').r(0, 10, 32, 1, '#fff2cc').r(0, 22, 32, 1, '#9a8660').r(0, 23, 32, 1, 'rgba(0,0,0,.35)');
    let x = 4;
    for (const ch of 'TNT') { FONT[ch].forEach((row, j) => [...row].forEach((v, i) => { if (v === '1') g.r(x + i * 2, 12 + j * 2, 2, 2, '#3a1410'); })); x += FONT[ch][0].length * 2 + 2; }
    edge(g, .08, .22);
  };
  ART.omni_tnt = g => {
    sticks(g, ['#16042a', '#2c0c4e', '#451474', '#8a3cc8']);
    for (let x = 3; x < 32; x += 8) g.r(x, 0, 2, 3, '#0a0214').p(x, 0, '#ffd0ff').p(x + 1, 1, '#c040ff');
    g.r(0, 9, 32, 15, '#0c0418').r(0, 9, 32, 1, '#9a50e0').r(0, 23, 32, 1, '#6a2ab0');
    g.map((x, y) => { const d = Math.hypot(x - 15.5, y - 16); return d < 2.2 ? '#ffffff' : d < 3.6 ? '#ff9aff' : d > 4.6 && d < 6.4 ? '#c040ff' : null; });
    for (const x of [3, 25]) g.r(x, 15, 4, 2, '#c040ff').p(x + 1, 13, '#e8b0ff').p(x + 2, 19, '#e8b0ff');
    edge(g, .08, .22);
  };
  function gel(g, c) {      // c = shade, body, light, shine
    g.map(() => c[1]);
    g.r(0, 0, 32, 2, c[2]).r(0, 2, 2, 30, c[2]).r(2, 30, 30, 2, c[0]).r(30, 2, 2, 28, c[0]);
    g.r(7, 7, 18, 18, c[0]).r(8, 8, 16, 16, mix(c[1], c[0], .45)).r(8, 8, 16, 2, mix(c[1], c[0], .75)).r(8, 22, 16, 2, c[1]);
    for (const [x, y, s] of [[10, 11, 3], [18, 16, 3], [13, 19, 2], [21, 10, 2], [4, 24, 2], [25, 4, 3], [22, 27, 1]]) g.r(x, y, s, s, c[2]).p(x, y, c[3]);
    g.r(3, 3, 9, 2, c[3]).r(3, 5, 2, 6, c[3]);
  }
  ART.slime_block = g => gel(g, ['#2f8a34', '#5ccc5a', '#9aec8c', '#e8ffe0']);
  ART.fungal_slime_block = (g, r) => {
    gel(g, ['#5c2c84', '#9a56c8', '#c896ec', '#f4e2fc']);
    for (let i = 0; i < 6; i++) { const x = 3 + (r() * 25 | 0), y = 3 + (r() * 25 | 0); g.stamp(x, y, ['.ll.', 'lmml', '.ss.'], { l: '#ffe8ff', m: '#e0a0f0', s: '#f4ecd8' }); }
  };

  // ---------------------------------------------------------------- doors and ladders
  const IRON = ['#3e424c', '#7c828c', '#a8aeb8', '#e0e4ea'];
  const strap = (g, y) => { g.r(0, y, 32, 4, IRON[1]).r(0, y, 32, 1, IRON[3]).r(0, y + 3, 32, 1, IRON[0]); for (const x of [4, 15, 26]) g.r(x, y + 1, 2, 2, IRON[3]).p(x + 1, y + 2, IRON[0]); };
  const knob = g => g.r(22, 14, 6, 6, '#5a3c10').r(22, 14, 5, 5, '#dca838').r(22, 14, 3, 2, '#fff0a0').r(24, 17, 2, 2, '#8a6418');
  const upright = (g, s, c) => { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const m = x & 7; let k = m === 0 ? 3 : m === 6 ? 1 : m === 7 ? 0 : 2; if (m > 0 && m < 6) { const n = noise(x, y, 1, s + (x >> 3), 8); if (n > .72) k = 3; else if (n < .28) k = 1; } g.p(x, y, c[k]); } };
  function glassWindow(g, x, y, w, h, frame) {
    g.r(x, y, w, h, frame).r(x + 2, y + 2, w - 4, h - 4, '#6c92ac').r(x + 2, y + 2, w - 4, 3, '#587c98');
    for (let i = 0; i < 6; i++) g.p(x + 3 + i, y + 8 - i, '#d8f0fc').p(x + 4 + i, y + 8 - i, '#a8d4ec');
    g.r(x + (w >> 1) - 1, y, 2, h, frame).r(x, y + (h >> 1) - 1, w, 2, frame);
  }
  function palmDoor(g, top) {      // bamboo canes, rope lashings, a sunset window and a shell handle
    const C = ['#6e4c1e', '#a8843c', '#d4b264', '#ecd48c', '#fff0b8'];
    g.map(x => C[[3, 4, 2, 2, 1, 0][x % 6]]);
    for (let x = 0; x < 32; x += 6) for (let y = (x * 5) % 13 + 2; y < 32; y += 13) g.r(x, y, 6, 1, C[0]).r(x, y + 1, 6, 1, C[4]);
    for (const y of top ? [24] : [4, 24]) { g.r(0, y, 32, 4, '#8a5a2a'); for (let x = 0; x < 32; x += 4) g.r(x, y, 2, 2, '#e8c080').r(x + 2, y + 2, 2, 2, '#4a2c10'); }
    if (top) {
      g.r(5, 3, 22, 18, '#5a3a18').r(8, 1, 16, 2, '#5a3a18').r(7, 5, 18, 14, '#f8a050').r(7, 5, 18, 3, '#e87060').r(9, 3, 14, 2, '#e87060');
      g.ell(16, 13, 5, 5, '#ffe070').ell(16, 12, 3, 3, '#fff4b0');
      g.r(7, 14, 18, 5, '#2a8ac0').r(9, 15, 6, 1, '#a8e0f0').r(18, 17, 5, 1, '#a8e0f0');
      g.r(21, 9, 2, 6, '#3a2410').r(18, 7, 8, 2, '#1c4a1c').r(19, 6, 2, 1, '#1c4a1c').r(24, 9, 2, 2, '#1c4a1c').r(17, 9, 2, 2, '#1c4a1c');
    } else {
      g.ell(23, 15, 4.6, 4.2, '#c87870').ell(23, 14.6, 4, 3.6, '#f8d0c0').r(21, 18, 5, 2, '#e8a89c');
      for (const x of [20, 23, 26]) g.line(23, 19, x, 11, '#c87870');
    }
  }
  function scorchedDoor(g, r, top, id) {      // charred timber split by embers, riveted iron, a furnace grate
    upright(g, id, WOOD.scorched);
    let x = 5 + (r() * 6 | 0);
    for (let y = 0; y < 32; y++) { x += (r() * 3 | 0) - 1; g.p(x, y, '#ff7a1a').p(x + 1, y, '#8a1e06').p(x - 1, y, y % 3 ? null : '#c83a08'); }
    for (const y of top ? [25] : [4, 25]) strap(g, y);
    if (top) {
      g.r(6, 4, 20, 18, IRON[1]).r(6, 4, 20, 1, IRON[3]).r(8, 6, 16, 14, '#6a1c06').r(8, 11, 16, 9, '#c8440a').r(8, 15, 16, 5, '#ff8a1a').r(10, 18, 12, 2, '#ffd050');
      for (let i = 11; i < 24; i += 5) g.r(i, 6, 2, 14, '#1a1416');
    } else {
      g.r(20, 11, 9, 9, IRON[1]).r(20, 11, 9, 1, IRON[3]).r(22, 13, 5, 5, '#14101a').r(22, 13, 5, 1, '#ff7a1a').p(23, 12, IRON[0]);
    }
  }
  function doorClosed(g, r, wood, top, id) {
    if (wood === 'palm') return palmDoor(g, top);
    if (wood === 'scorched') return scorchedDoor(g, r, top, id);
    const c = WOOD[wood];
    upright(g, id, c);
    g.r(0, top ? 0 : 30, 32, 2, c[0]).r(0, top ? 2 : 29, 32, 1, c[top ? 4 : 1]).r(0, 0, 1, 32, c[1]).r(31, 0, 1, 32, c[4]);
    if (wood === 'jungle' && top) { glassWindow(g, 5, 6, 22, 18, c[0]); g.r(5, 24, 22, 2, c[3]); }
    else if (wood === 'swamp') {
      for (const y of top ? [8, 22] : [6, 22]) { g.r(0, y, 32, 4, c[0]).r(0, y, 32, 1, c[3]); for (const x of [5, 25]) g.r(x, y + 1, 2, 2, IRON[2]); }
      for (let i = 0; i < 6; i++) g.stamp(2 + (r() * 24 | 0), (top ? 1 : 10) + (r() * 17 | 0), ['.ll..', 'lmmmd', '.dm..'], { l: '#8aaa4a', m: '#62823a', d: '#3c5424' });
    } else if (wood === 'spruce') {
      g.line(3, top ? 26 : 29, 28, top ? 5 : 8, c[0], 3).line(3, top ? 24 : 27, 27, top ? 4 : 7, c[4]);
      strap(g, top ? 25 : 4);
    } else {
      strap(g, top ? 22 : 6);
      if (top) { glassWindow(g, 9, 5, 14, 13, c[0]); g.r(8, 18, 16, 1, c[4]); }
      else g.r(6, 14, 12, 12, c[1]).r(7, 15, 10, 10, c[2]).r(7, 15, 10, 1, c[0]).r(7, 24, 10, 1, c[4]);
    }
    if (!top) knob(g);
  }
  function doorOpen(g, r, wood, top, side, id) {      // the leaf seen edge on, against one side of the doorway
    const c = WOOD[wood], x0 = side === 'L' ? 0 : 24;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 8; x++) {
      const k = [3, 4, 3, 2, 2, 2, 1, 0][side === 'L' ? x : 7 - x], n = noise(x0 + x, y, 1, id, 8);
      g.p(x0 + x, y, c[clamp(k + (n > .76 ? 1 : n < .24 ? -1 : 0), 0, 4)]);
    }
    g.r(x0, top ? 0 : 30, 8, 2, c[0]);
    const hx0 = side === 'L' ? 0 : 29;
    for (const y of [6, 22]) g.r(hx0, y, 3, 5, IRON[1]).r(hx0, y, 3, 1, IRON[3]).r(hx0, y + 4, 3, 1, IRON[0]);
    if (!top) g.r(side === 'L' ? 6 : 24, 14, 2, 5, '#dca838').p(side === 'L' ? 6 : 24, 14, '#fff0a0');
  }
  for (const [w] of DOORWOODS) {
    ART['door_' + w + '_cb'] = (g, r, id) => doorClosed(g, r, w, false, id); ART['door_' + w + '_ct'] = (g, r, id) => doorClosed(g, r, w, true, id);
    ART['door_' + w + '_obl'] = (g, r, id) => doorOpen(g, r, w, false, 'L', id); ART['door_' + w + '_obr'] = (g, r, id) => doorOpen(g, r, w, false, 'R', id);
    ART['door_' + w + '_otl'] = (g, r, id) => doorOpen(g, r, w, true, 'L', id); ART['door_' + w + '_otr'] = (g, r, id) => doorOpen(g, r, w, true, 'R', id);
  }
  ART.ladder = g => {
    const c = ['#3a220c', '#6a4220', '#8e5c2c', '#ad7a40', '#d4a45e'];
    for (const x of [4, 22]) { g.r(x, 0, 6, 32, c[2]).r(x, 0, 2, 32, c[4]).r(x + 4, 0, 2, 32, c[1]); for (let y = 1; y < 32; y += 8) g.r(x + 2, y, 1, 3, c[1]); }
    for (let y = 3; y < 32; y += 8) g.r(10, y, 12, 4, c[3]).r(10, y, 12, 1, c[4]).r(10, y + 3, 12, 1, c[1]).r(10, y + 4, 12, 1, 'rgba(30,16,4,.45)').r(6, y + 1, 2, 2, '#dce0e8').r(24, y + 1, 2, 2, '#dce0e8');
  };

  // ---------------------------------------------------------------- beds: half a bed per tile, seen from the side
  function bed(g, col, head) {
    const w = ['#2e1c0c', '#4a3018', '#6e4624', '#8e6034', '#b4824a'], c = ramp(col);
    g.r(head ? 0 : 26, 25, 6, 7, w[1]).r(head ? 0 : 26, 25, 2, 7, w[2]);
    g.r(0, 22, 32, 4, w[2]).r(0, 22, 32, 1, w[4]).r(0, 25, 32, 1, w[0]);
    const bx = head ? 0 : 26, by = head ? 4 : 12;
    g.r(bx, by, 6, 26 - by, w[2]).r(bx, by, 6, 2, w[4]).r(bx, by + 2, 2, 24 - by, w[3]).r(bx + 4, by + 2, 2, 24 - by, w[1]).r(bx + 2, by + 5, 2, 24 - by - 8, w[0]);
    const m0 = head ? 6 : 0, m1 = head ? 32 : 26;
    g.r(m0, 14, m1 - m0, 8, '#f4f1e8').r(m0, 14, m1 - m0, 1, '#ffffff').r(m0, 20, m1 - m0, 2, '#cbc7ba');
    if (head) g.r(9, 8, 12, 8, '#ffffff').r(8, 10, 14, 6, '#ffffff').r(9, 14, 12, 2, '#cbd1dc').r(20, 10, 2, 4, '#dde2ec').r(11, 10, 7, 1, '#e4e9f2');
    const b0 = head ? 24 : 0, b1 = head ? 32 : 26;
    g.r(b0, 12, b1 - b0, 10, c[2]).r(b0, 12, b1 - b0, 2, c[4]).r(b0, 20, b1 - b0, 2, c[1]).r(b0, 16, b1 - b0, 1, c[3]);
    for (let x = b0 + 3; x < b1 - 1; x += 7) g.r(x, 14, 1, 6, c[1]).r(x + 1, 14, 1, 6, c[3]);
    if (head) g.r(22, 12, 2, 10, '#ffffff').r(22, 20, 2, 2, '#cbc7ba').r(24, 14, 1, 6, c[1]);
  }
  for (const [k, , col] of BEDCOLS) { ART['bed_' + k + '_head'] = g => bed(g, col, true); ART['bed_' + k + '_foot'] = g => bed(g, col, false); }

  // ---------------------------------------------------------------- altars and void blocks
  ART.creation_altar = g => {
    const c = ['#16121f', '#2a2438', '#3c3450', '#524870', '#7a6ca0'];
    g.r(2, 28, 28, 4, c[1]).r(2, 28, 28, 1, c[4]).r(6, 24, 20, 4, c[2]).r(6, 24, 20, 1, c[4]).r(11, 18, 10, 6, c[1]).r(11, 18, 2, 6, c[3]).r(19, 18, 2, 6, c[0]);
    g.r(4, 14, 24, 4, c[2]).r(4, 14, 24, 1, '#a8d4ff').r(4, 15, 24, 1, c[4]).r(4, 17, 24, 1, c[0]);
    for (const [x, y] of [[14, 19], [16, 21], [13, 22], [18, 19]]) g.r(x, y, 2, 1, '#e27aff').p(x, y + 1, '#c040ff');
    for (const x of [2, 26]) {
      g.r(x, 7, 4, 7, '#5c8cc8').r(x, 7, 1, 7, '#c4e2ff').r(x + 3, 7, 1, 7, '#34507c');
      g.poly([[x, 7], [x + 2, 0], [x + 4, 7]], '#c040ff').r(x + 1, 3, 1, 3, '#ffd8ff');
    }
    g.ell(16, 7.5, 5.6, 5.6, '#4a0c80').ell(16, 7.5, 4.3, 4.3, '#9a2ad8').ell(15, 6.5, 2.4, 2.4, '#e27aff').r(13, 4, 2, 2, '#ffffff');
    for (const [x, y] of [[8, 3], [23, 10], [9, 11], [22, 2]]) g.p(x, y, '#e8b0ff');
  };
  ART.void_block = (g, r, id) => {
    const c = ['#0c0418', '#180a30', '#261048', '#38186a', '#7a44c8'];
    g.map((x, y) => { const v = fbm(x, y, 8, id); return v < .36 ? c[1] : v > .66 ? c[3] : c[2]; });
    g.r(0, 0, 32, 2, c[4]).r(0, 2, 2, 30, '#5228a0').r(2, 30, 30, 2, c[0]).r(30, 2, 2, 28, c[0]);
    g.r(7, 7, 18, 18, c[0]).r(8, 8, 16, 16, c[1]).r(8, 24, 16, 1, '#5228a0');
    g.poly([[16, 10], [22, 16], [16, 22], [10, 16]], '#9a50e0').poly([[16, 13], [19, 16], [16, 19], [13, 16]], c[0]).r(15, 15, 2, 2, '#ffd0ff');
    for (let i = 0; i < 12; i++) g.p(2 + (r() * 28 | 0), 2 + (r() * 28 | 0), i < 3 ? '#ffffff' : '#c89aff');
  };
  ART.void_flesh_block = (g, r, id) => {      // something that used to be a block
    const c = ['#3a0828', '#5e1444', '#832264', '#a83684', '#d868ac'], at = cells(3, id, 1);
    g.map((x, y) => { const v = at(x + .5, y + .5); if (v.e < 1.4) return v.dx + v.dy < 0 ? c[3] : c[0]; const f = fbm(x, y, 8, id + 2); return c[clamp(2 + (f > .62 ? 1 : f < .38 ? -1 : 0) - (v.dx + v.dy > 5 ? 1 : 0), 0, 4)]; });
    for (let x = 0; x < 32; x++) { const y = 9 + Math.round(Math.sin(x / 32 * Math.PI * 4) * 4); g.p(x, y, '#d868ac').p(x, y + 1, '#832264').p(x, y + 2, c[0]); }
    for (const [x, y] of [[7, 22], [23, 25]]) g.ell(x, y, 3.6, 2.6, '#f4dcea').ell(x + .4, y + .2, 1.6, 1.8, '#c020a0').p(x, y, '#ffffff');
    edge(g);
  };
  ART.corrupted_void_block = (g, r, id) => {      // a red-veined block with an eye
    const c = ['#12021a', '#2a0838', '#44105a', '#7a2c9c', '#b050d0'];
    g.map((x, y) => { const v = fbm(x, y, 8, id); return v < .37 ? c[1] : v > .65 ? c[2] : mix(c[1], c[2], .5); });
    g.r(0, 0, 32, 2, c[3]).r(0, 2, 2, 30, c[3]).r(2, 30, 30, 2, c[0]).r(30, 2, 2, 28, c[0]);
    for (const [x, y] of [[2, 2], [29, 2], [2, 29], [29, 29]]) {
      let px = x, py = y;
      for (let k = 0; k < 10; k++) { g.p(px, py, k < 5 ? '#e0287c' : '#8a0e52'); px += x < 16 ? 1 : -1; if (r() < .7) py += y < 16 ? 1 : -1; }
    }
    g.ell(16, 16, 10.5, 7, '#0a0010').ell(16, 16, 9, 5.6, '#ffd4e6').ell(16, 17, 8, 4.4, '#f0b8d4').ell(16, 16, 4.2, 5, '#ff2a6a').ell(16, 16, 1.6, 4.4, '#160008').r(13, 13, 2, 2, '#ffffff');
  };
  ART.void_teleporter = g => {      // a swirl in a mythril ring
    g.map((x, y) => {
      const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), e = Math.max(Math.abs(dx), Math.abs(dy)), lit = dx + dy < 0;
      if (Math.abs(dx) > 10 && Math.abs(dy) > 10) return r > 19 ? '#7a28b0' : '#ff9aff';
      if (r > 14) return e > 14.5 ? (lit ? '#e8f6ff' : '#4c7cb6') : '#8abcf0';
      if (r > 12) return '#0a0214';
      if (r < 3) return '#ffffff';
      const s = Math.sin(Math.atan2(dy, dx) * 3 - r * .8);
      return r < 5 ? '#ffd0ff' : s > .6 ? '#e27aff' : s > 0 ? '#9a30d8' : s > -.6 ? '#4a1480' : '#1c0630';
    });
  };
  ART.blockland_core = g => {      // a green heart of light in a void and gold casing
    g.map((x, y) => {
      const dx = x - 15.5, dy = y - 15.5, a = Math.abs(dx), b = Math.abs(dy), d = a + b, e = Math.max(a, b), lit = dx + dy < 0;
      if (e > 10 && a > 9 && b > 9) return e > 14 ? '#7a5410' : lit ? '#fff3a6' : '#d8a028';
      if (e > 13) return e > 15 ? '#0a0214' : lit ? '#8a4ac8' : '#3a1062';
      if (d < 4) return '#ffffff';
      if (d < 12) return Math.abs(d - 8) < .6 || a < .6 ? '#e8fff8' : dy < 0 ? (dx < 0 ? '#a8ffe4' : '#5cffc0') : dx < 0 ? '#2fd89a' : '#14906a';
      if (d < 14) return '#04120e';
      return a < 1 || b < 1 ? '#5cffc0' : (x + y) % 7 === 0 ? '#3a1062' : '#14022a';
    });
  };
  ART.voidweed = g => {      // a clump of thorned violet blades
    const c = ['#12001c', '#3a0e5e', '#6a24a8', '#a858e8', '#e0b0ff'];
    for (const [x0, x1, y1, t] of [[6, 1, 8, 1], [10, 6, 2, 2], [14, 12, 11, 3], [16, 18, 0, 2], [20, 25, 5, 3], [24, 30, 13, 1], [12, 3, 18, 3], [22, 29, 22, 2], [9, 1, 24, 2], [18, 23, 15, 1], [15, 9, 6, 1]]) {
      for (let k = 0; k <= 1; k += .02) {
        const x = x0 + (x1 - x0) * k * k, y = 31 - (31 - y1) * k, w = Math.max(1, Math.round(3.2 * (1 - k)));
        for (let i = 0; i < w; i++) g.p(x + i, y, c[i === 0 ? Math.min(4, t + 1) : i === w - 1 ? Math.max(0, t - 1) : t]);
      }
      g.p(x1, y1, '#d8ccf0').p(x1, y1 - 1, '#ffffff');
    }
    for (const [x, y] of [[13, 24], [20, 21], [8, 27]]) g.r(x, y, 2, 2, '#ff58ff').p(x, y, '#ffe0ff');
    g.r(4, 30, 25, 2, c[1]).r(7, 29, 18, 1, c[0]);
  };

  // ---------------------------------------------------------------- plants
  const stalk = (g, x, top, c, lean, base = 31) => { for (let y = base; y >= top; y--) g.p(x + Math.round(lean * ((base - y) / Math.max(1, base - top)) ** 2), y, c); };
  function ear(g, x, y, c) {      // a head of grain
    for (let k = 0; k < 4; k++) g.p(x, y + k * 2, c[2]).p(x - 1, y + k * 2 + 1, c[1]).p(x - 2, y + k * 2, c[2]).p(x + 1, y + k * 2 + 1, c[1]).p(x + 2, y + k * 2, c[0]).p(x, y + k * 2 + 1, c[0]);
    g.p(x, y - 1, c[2]).p(x - 2, y - 2, c[1]).p(x + 2, y - 2, c[0]);
  }
  ART.wheat_0 = g => { for (const [x, t, l] of [[5, 26, -1], [10, 24, 1], [16, 25, -1], [21, 24, 1], [26, 26, 1]]) { stalk(g, x, t, '#5a9a32', l); stalk(g, x + 1, t + 2, '#86c844', l); g.p(x + l, t, '#c0ee6c'); } };
  ART.wheat_1 = g => { for (const [x, t, l, c] of [[3, 20, -3, '#5e9a30'], [7, 17, 1, '#78b43a'], [12, 19, -2, '#508a28'], [16, 16, 2, '#88c844'], [21, 19, -1, '#5e9a30'], [25, 17, 2, '#78b43a'], [29, 21, 1, '#508a28']]) { stalk(g, x, t, c, l); stalk(g, x + 1, t + 4, '#3e7020', l); g.p(x + l, t, '#b4e460'); } };
  ART.wheat_2 = g => {
    for (const [x, t, l] of [[4, 9, -2], [10, 6, 1], [16, 8, -1], [22, 4, 1], [27, 7, 2]]) { stalk(g, x, t + 8, '#5a9430', l); stalk(g, x + 2, t + 14, '#477a24', l + 3); stalk(g, x - 1, t + 16, '#72ac38', l - 3); ear(g, x + l, t, ['#5c8a24', '#86b234', '#c0da58']); }
  };
  ART.wheat_3 = g => {
    for (const [x, t, l] of [[4, 5, -2], [10, 2, 1], [16, 4, -1], [22, 2, 1], [27, 4, 2]]) { stalk(g, x, t + 8, '#c09430', l); stalk(g, x + 2, t + 12, '#8a6a1c', l + 3); stalk(g, x - 1, t + 18, '#d8ac40', l - 3); ear(g, x + l, t, ['#a8741c', '#e4b030', '#ffe878']); }
  };
  // a round bunch of small leaves; c = gap, shade, mid, light, shine
  function bush(g, r, cx, cy, rad, c) {
    g.ell(cx, cy, rad, rad * .85, c[1]);
    for (let i = 0; i < rad * rad * .8; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * (rad - 1), x = Math.round(cx + Math.cos(a) * d - 1), y = Math.round(cy + Math.sin(a) * d * .8 - 1), lit = x - cx + y - cy < 0;
      g.p(x, y, c[lit ? 4 : 3]).p(x + 1, y, c[lit ? 3 : 2]).p(x, y + 1, c[lit ? 2 : 0]);
    }
  }
  const sapTrunk = (g, c) => g.r(15, 16, 3, 16, c).r(15, 16, 1, 16, mix(c, '#ffffff', .25)).r(12, 30, 9, 2, mul(c, .7));
  ART.sapling = (g, r) => {
    sapTrunk(g, '#6e4a22'); g.line(17, 24, 23, 18, '#6e4a22', 2).line(15, 26, 8, 19, '#6e4a22', 2);
    const c = ['#1c4a1a', '#2e7024', '#43982e', '#66bc3a', '#a0e058'];
    bush(g, r, 23, 16.5, 6, c); bush(g, r, 8.5, 17.5, 5.5, c); bush(g, r, 16, 9.5, 8, c);
  };
  ART.jungle_sapling = (g, r) => {
    sapTrunk(g, '#6e5428');
    const c = ['#093418', '#0f5420', '#1a7c2c', '#2ca63a', '#66d650'];
    bush(g, r, 8, 15, 6.5, c); bush(g, r, 24, 17, 6, c); bush(g, r, 10, 25, 4.5, c); bush(g, r, 17, 7.5, 8, c);
  };
  ART.swamp_sapling = (g, r) => {
    sapTrunk(g, '#5a3d33'); g.line(10, 31, 15, 24, '#5a3d33', 2).line(23, 31, 18, 25, '#5a3d33', 2);
    const c = ['#1c2c10', '#2e441a', '#476428', '#668636', '#98ae52'];
    bush(g, r, 9, 16, 6.5, c); bush(g, r, 23, 16, 6.5, c); bush(g, r, 16, 10, 7, c);
    for (const [x, y, n] of [[4, 17, 6], [12, 19, 4], [21, 20, 5], [27, 18, 6]]) g.r(x, y, 1, n, c[3]).p(x, y + n, c[4]);
  };
  ART.spruce_sapling = g => {
    sapTrunk(g, '#4a3526');
    const c = ['#0e2a22', '#1b4634', '#2c6a4c', '#479068', '#80c098'];
    for (const [y, w] of [[3, 4], [7, 7], [11, 9], [15, 12], [19, 14]]) {
      g.poly([[16.5, y - 3], [16.5 + w * .75, y + 5], [16.5 - w * .75, y + 5]], (x, py) => c[x < 16 ? (py < y + 3 ? 3 : 2) : py < y + 3 ? 2 : 1]);
      for (let x = Math.round(16 - w * .7); x <= 16 + w * .7; x += 3) g.p(x, y + 5, c[1]).p(x, y + 4, c[x < 16 ? 4 : 3]);
    }
    g.p(16, 0, c[4]).p(16, 1, c[3]);
  };
  ART.palm_sapling = g => {
    g.r(8, 30, 16, 2, '#d8c878').r(11, 25, 10, 5, '#6a4420').r(12, 25, 5, 2, '#a87a44');
    for (let y = 13; y < 26; y += 3) g.r(14, y, 4, 3, '#9a7a4a').r(14, y, 1, 3, '#c8a868').r(14, y + 2, 4, 1, '#6a4a24');
    for (const [ex, ey, cx, cy] of [[1, 17, 5, 6], [31, 17, 27, 6], [4, 6, 11, 4], [28, 6, 21, 4], [17, 1, 14, 5]]) for (let t = 0; t <= 1; t += .05) {
      const q = 1 - t, x = Math.round(q * q * 16 + 2 * q * t * cx + t * t * ex), y = Math.round(q * q * 13 + 2 * q * t * cy + t * t * ey), w = 4 - (t * 3 | 0);
      g.r(x, y, 2, w, '#2f7a24').r(x, y, 2, 1, '#94de58').p(x, y + 1, '#52ac3c').p(x + 1, y + w, t < .85 ? '#1c5418' : null);
    }
  };
  // reeds: stalks that run the whole tile, so they join the cattail heads above
  const REEDS = [5, 11, 19, 26];
  function cane(g, x, top, c, lean) {
    for (let y = top; y < 32; y++) {
      const dx = Math.round(lean * Math.max(0, 1 - (y - top) / 16)), node = y % 11 === 6;
      g.p(x + dx, y, node ? c[0] : c[2]).p(x + dx + 1, y, node ? c[0] : c[1]);
    }
  }
  function blade(g, x, y, dx, len, c) { for (let k = 0; k < len; k++) g.p(x + dx * (1 + (k >> 1)), y - k, k > len - 4 ? c[2] : c[1]); }
  const REED = ['#3e5e20', '#58842c', '#86b446'];
  ART.reed = g => { for (const x of REEDS) cane(g, x, 0, REED, 0); for (const [x, y, d, n] of [[5, 30, -1, 14], [12, 31, 1, 12], [19, 28, -1, 10], [27, 30, 1, 14], [12, 14, 1, 9], [19, 12, -1, 8]]) blade(g, x, y, d, n, REED); };
  ART.reed_top = g => {
    for (const [i, top] of [[0, 12], [1, 6], [2, 9], [3, 15]]) {
      const x = REEDS[i];
      cane(g, x, top, REED, 0);
      if (i < 3) g.r(x - 1, top, 4, 10, '#6a3f1f').r(x - 1, top, 1, 10, '#96622e').r(x + 2, top, 1, 10, '#3e2410').r(x, top - 1, 2, 1, '#96622e').r(x, top + 10, 2, 1, '#3e2410').r(x, top - 4, 1, 3, '#c8b060').p(x, top + 2, '#b88048');
    }
    for (const [x, y, d, n] of [[5, 31, -1, 16], [12, 30, 1, 12], [26, 31, 1, 14], [19, 29, 1, 9]]) blade(g, x, y, d, n, REED);
  };
  function toadstool(g, c, stem, spots) {      // c = rim, shade, body, light
    g.r(12, 18, 8, 11, stem[1]).r(12, 18, 2, 11, stem[2]).r(19, 18, 1, 11, stem[0]).r(11, 28, 10, 2, stem[1]).r(11, 29, 10, 1, stem[0]).r(11, 21, 10, 2, stem[2]).r(11, 23, 10, 1, stem[0]);
    g.r(5, 16, 22, 2, stem[0]); for (let x = 7; x < 26; x += 3) g.r(x, 16, 1, 3, mul(stem[0], .72));
    for (let y = 8; y < 17; y++) {
      const hw = Math.round(14 * Math.sqrt(1 - ((16.5 - y) / 9) ** 2));
      for (let x = 16 - hw; x < 16 + hw; x++) {
        const dx = (x - 15.5) / 14, dy = (y - 16.5) / 9;
        g.p(x, y, y === 16 || Math.abs(x - 15.5) > hw - 1.5 ? c[0] : dx + dy < -.95 ? c[3] : dx > .45 ? c[1] : c[2]);
      }
    }
    for (const [x, y, w, h] of spots) g.r(x, y, w, h, '#fff6e6').r(x, y + h, w, 1, c[1]).p(x, y, c[3]);
    g.r(9, 10, 3, 1, 'rgba(255,255,255,.55)');
  }
  ART.red_mushroom = g => toadstool(g, ['#7a0e10', '#a81c18', '#d8302a', '#f46a52'], ['#b4a488', '#e4d8bc', '#fdf6e4'], [[9, 12, 3, 2], [19, 10, 3, 3], [14, 8, 2, 1], [24, 13, 2, 2], [5, 13, 2, 2]]);
  ART.brown_mushroom = g => toadstool(g, ['#4e2e18', '#6e4428', '#966640', '#bc8e60'], ['#a89474', '#d4c29c', '#efe0bc'], [[10, 11, 2, 1], [20, 10, 2, 2], [15, 13, 2, 1], [23, 14, 2, 1]]);
  ART.dead_bush = g => {
    for (const [x0, y0, x1, y1] of [[15, 31, 15, 19], [15, 23, 7, 13], [7, 13, 4, 5], [9, 17, 2, 16], [16, 23, 25, 15], [25, 15, 29, 6], [23, 17, 30, 19], [15, 21, 20, 8], [13, 13, 9, 4], [17, 25, 9, 22], [22, 11, 18, 5]]) {
      g.line(x0, y0, x1, y1, '#6a4a26', 2).line(x0, y0, x1, y1, '#a8834a');
      g.p(x1, y1, '#c4a066');
    }
  };
  ART.seaweed = g => {
    for (const [x, t, c, o] of [[4, 14, ['#125c44', '#2a9a68', '#6ad098'], 0], [10, 6, ['#1a7444', '#40be70', '#8cecac'], 2], [19, 2, ['#12563a', '#2ea264', '#70d49a'], 4], [26, 10, ['#188450', '#50d084', '#a4f4c0'], 1]])
      for (let y = t; y < 32; y++) {
        const dx = Math.round(Math.sin(y * Math.PI / 8 + o) * 2);
        g.p(x + dx - 1, y, y % 6 < 3 ? c[1] : null).p(x + dx, y, c[2]).p(x + dx + 1, y, c[1]).p(x + dx + 2, y, c[0]).p(x + dx + 3, y, y % 6 >= 3 ? c[0] : null);
      }
  };
  ART.kelp = g => {
    const X = y => 15 + Math.round(Math.sin(y * Math.PI / 16) * 3);
    for (let y = 0; y < 32; y++) g.p(X(y), y, '#9aae38').p(X(y) + 1, y, '#788a26').p(X(y) + 2, y, '#465610');
    for (const [y, d] of [[3, 1], [11, -1], [19, 1], [27, -1]]) for (let i = 0; i < 11; i++) {
      const x = X(y) + (d > 0 ? 3 : -1) + d * i, v = y + (i >> 1), w = i < 2 ? 2 : i < 8 ? 4 : i < 10 ? 2 : 1;
      for (let j = 0; j < w; j++) g.q(x, v + j - (w >> 1), j === 0 ? '#a4bc3c' : j === w - 1 ? '#4e6212' : '#74901e');
    }
  };
  ART.melon = g => {
    g.map((x, y) => {
      const u = x + Math.round((noise(x, y, 4, 5) - .5) * 4), m = ((u % 8) + 8) % 8;
      return m < 3 ? (m === 1 ? '#1d5a1a' : '#2f7a24') : m === 4 ? '#8ccc4c' : m === 5 ? '#6cb83c' : '#58a434';
    });
    g.r(4, 3, 5, 2, 'rgba(255,255,255,.35)').r(3, 5, 2, 4, 'rgba(255,255,255,.3)');
    edge(g, .2, .28);
  };
  ART.melon_sprout = g => {
    g.line(16, 31, 16, 20, '#3f7a24', 2).line(16, 27, 5, 28, '#3f7a24', 2).line(16, 25, 27, 27, '#3f7a24', 2);
    for (const [x, y, s] of [[2, 22, false], [21, 21, true], [11, 16, false]]) g.stamp(x, y, ['..llll...', '.lllmmmm.', 'llvmmvmmm', 'lmmvvmmdd', '.mmmmddd.', '...mdd...'], { l: '#8cd850', m: '#54a830', d: '#2f6e1e', v: '#a8e870' }, s);
  };
  ART.cocoa_pod = g => {
    g.line(14, 0, 16, 7, '#4a3018', 2).stamp(17, 1, ['.llll..', 'lmmmmdd', '.mmdd..'], { l: '#86d050', m: '#4a9a2a', d: '#2a6a1c' });
    g.ell(16, 17, 7.5, 11, '#7a4012').ell(15.5, 16.5, 6.4, 10, '#b8702a').ell(13.5, 13, 2.6, 5, '#d89444');
    for (const x of [13, 17, 20]) g.line(x, 9, x - 1, 24, '#8a4c16');
    g.r(13, 11, 2, 3, '#f0b868').r(15, 27, 3, 1, '#4a2808');
  };
  ART.cocoa_young = g => {
    g.line(14, 3, 16, 12, '#4a3018', 2).stamp(17, 6, ['.lll.', 'lmmmd', '.md..'], { l: '#8cd850', m: '#54a830', d: '#2f6e1e' });
    g.ell(16, 16.5, 4, 6, '#4a7a1c').ell(15.6, 16, 3, 5, '#7cb434').r(14, 13, 2, 3, '#b0e060').line(17, 12, 17, 21, '#5a8c24');
  };
  const frond = (g, x0, y0, x1, y1) => {      // a banana leaf: a midrib with a broad blade either side
    for (let t = 0; t <= 1; t += .03) {
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * -3, w = Math.round(Math.sin(t * Math.PI) * 4) + 1;
      for (let j = 1; j <= w; j++) g.p(x, y - j, j === w ? '#8cd850' : '#62b83a').p(x, y + j, j === w ? '#2a6820' : '#3f8a2a');
      g.p(x, y, '#c4e888');
    }
  };
  ART.banana_bunch = g => {
    frond(g, 15, 6, 0, 11); frond(g, 17, 6, 31, 11); frond(g, 14, 4, 4, 1); frond(g, 18, 4, 29, 0);
    g.r(15, 0, 3, 14, '#7a8a2a').r(15, 0, 1, 14, '#a8bc48');
    for (const [x, y] of [[8, 11], [19, 11], [13, 14], [9, 20], [17, 21]]) g.stamp(x, y, ['..nn...', '.lyyo..', 'lyyyoo.', 'lyyyoo.', 'lyyyoo.', 'lyyyoo.', '.lyyyo.', '..yyoo.', '...ooo.', '....k..'], { n: '#8ab030', l: '#fff29a', y: '#f8d434', o: '#d0a012', k: '#5a4008' });
  };
  ART.banana_stem = g => {
    for (let y = 0; y < 32; y++) {
      const m = y % 10;
      g.r(12, y, 8, 1, m === 9 ? '#5a6a1e' : m === 0 ? '#a8bc4c' : '#8aa038').p(12, y, '#b8cc60').p(13, y, '#a8bc4c').p(19, y, '#4e601a').p(18, y, '#6a7e28');
    }
    for (const [x, y, d] of [[11, 8, -1], [20, 18, 1], [11, 28, -1]]) for (let k = 0; k < 9; k++) g.p(x + d * k, y - (k >> 1), '#62b83a').p(x + d * k, y - (k >> 1) + 1, '#3f8a2a').p(x + d * k, y - (k >> 1) - 1, k > 2 && k < 7 ? '#8cd850' : null);
  };
  ART.banana_shoot = g => {
    g.r(14, 20, 4, 12, '#8aa038').r(14, 20, 1, 12, '#b0c458').r(17, 20, 1, 12, '#4e601a');
    frond(g, 15, 22, 3, 16); frond(g, 17, 22, 28, 14); frond(g, 16, 20, 17, 7);
  };

  // ---------------------------------------------------------------- ores: the rock they sit in, plus crystals or nuggets
  const ORE = {      // outline, shade, body, light
    coal_ore: { c: ['#050508', '#17171f', '#2e2e3c', '#77778c'] }, iron_ore: { c: ['#4a2e24', '#b07858', '#dca484', '#ffe2cc'] },
    copper_ore: { c: ['#3e1806', '#b4521e', '#ec8440', '#ffcc9a'], fleck: '#4ac0a0' }, gold_ore: { c: ['#5a3a04', '#d0920c', '#ffcc2a', '#fff6b0'] },
    diamond_ore: { gem: 1, c: ['#06424e', '#1aaab8', '#54ece4', '#eafffd'] }, ruby_ore: { gem: 1, c: ['#3e0212', '#bc0c3c', '#fa3462', '#ffc8d6'] },
    emerald_ore: { gem: 1, c: ['#02361a', '#0c9e4c', '#34e482', '#d4ffe6'] }, sunstone_ore: { gem: 1, c: ['#5a2000', '#e06c0c', '#ffae22', '#fff4b8'], glow: 'rgba(255,170,40,.26)' },
    mythril_ore: { gem: 1, c: ['#14305c', '#548cd4', '#9ccefc', '#f4fcff'] }, voidite_ore: { gem: 1, c: ['#1c0238', '#7418c0', '#be4cfa', '#f8dcff'], glow: 'rgba(196,84,255,.3)' }
  };
  const CRYSTAL = [['...l...', '..lllm.', '.lllmmd', '.llmmdd', '..mmdd.', '...dd..'], ['..ll...', '.lllm..', 'llmmmd.', '.lmmddd', '..mddd.'], ['..l.', '.llm', 'llmd', 'lmdd', '.dd.'], ['.ll..', 'llmmd', '.mdd.']];
  const NUGGET = [['.lll..', 'llllm.', 'llmmmd', 'mmmmdd', '.mddd.'], ['..ll...', '.lllmm.', 'llmmmmd', '.mmmddd', '...dd..'], ['.ll.', 'llmm', 'mmmd', '.dd.'], ['.lm.', 'lmmd', '.dd.']];
  function lode(g, seed, key) {      // the same layout for an ore in every kind of rock
    const o = ORE[key] || (col => ({ gem: 1, c: [mul(col, .3), mul(col, .72), col, mix(col, '#ffffff', .65)] }))(BLOCKS[seed].col);
    const r = mulberry32(seed * 977 + 3), maps = o.gem ? CRYSTAL : NUGGET, spots = [];
    for (let tries = 0; tries < 90 && spots.length < 5; tries++) {
      const x = 2 + (r() * 22 | 0), y = 2 + (r() * 22 | 0);
      if (spots.every(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) > 10)) spots.push([x, y, maps[spots.length < 3 ? (r() * 2 | 0) : 2 + (r() * 2 | 0)]]);
    }
    if (o.glow) for (const [x, y] of spots) g.ell(x + 3, y + 3, 6, 5.5, o.glow);
    for (const [x, y, m] of spots) {
      const at = (i, j) => m[j] !== undefined && m[j][i] !== undefined && m[j][i] !== '.';
      for (let j = -1; j <= m.length; j++) for (let i = -1; i <= m[0].length; i++)
        if (!at(i, j) && (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) g.p(x + i, y + j, o.c[0]);
      g.stamp(x, y, m, { d: o.c[1], m: o.c[2], l: o.c[3] });
      if (o.gem) g.p(x + 2, y + 1, '#ffffff');
      if (o.fleck) g.p(x + 1, y + m.length - 1, o.fleck).p(x + 2, y + m.length - 2, o.fleck);
    }
    if (o.gem) { const [x, y] = spots[0] || [8, 8]; g.p(x - 1, y - 1, '#ffffff').p(x - 2, y - 1, o.c[3]).p(x - 1, y - 2, o.c[3]); }
  }
  const orePaint = (seed, key, base) => g => { base(g); lode(g, seed, key); edge(g, .07, .18); };

  const T = (id, fn) => { const g = new Pix(); fn(g, mulberry32(id * 7919 + 13), id); TEX[id] = g.canvas(); };
  const paint = function () {
    const EXTRASTYLE = {}; for (const [id, st] of EXTRA) EXTRASTYLE[id] = st;
    for (let id = 1; id < BLOCKS.length; id++) {
      const key = BLOCKS[id].key;
      if (ART[key]) { T(id, ART[key]); continue; }
      if (ORE[key] || EXTRASTYLE[id] === 'o') { T(id, orePaint(id, key, stoneBase)); continue; }
      const dp = DRIP.findIndex(s => s.tipC === id || s.baseC === id || s.tipF === id || s.baseF === id);
      if (dp >= 0) { const s = DRIP[dp], col = ['#83868f', '#4c5163', '#382e50'][dp]; T(id, g => dripstone(g, id, col, id === s.tipC || id === s.baseC, id === s.baseC || id === s.baseF)); }
    }
    // the same ores set in the deeper kinds of rock
    for (const [set, base] of [[DEEPORE, deepBase], [BASALTORE, basaltBase], [ABYSSORE, abyssBase]])
      for (const bid in set) T(set[bid], orePaint(+bid, BLOCKS[bid].key, base));
  };
  // stalactites and stalagmites: banded cones, wide base pieces and thin tips
  function dripstone(g, id, col, hang, base) {
    const c = ramp(col);
    for (let y = 0; y < 32; y++) {
      const t = hang ? y / 31 : 1 - y / 31, hw = base ? 14 - 6 * t : 8 - 6.6 * t, j = (noise(y, 7, 4, id) - .5) * 2.6;
      const x0 = Math.round(16 - hw + j), x1 = Math.round(16 + hw + j * .4), w = x1 - x0;
      for (let x = x0; x < x1; x++) {
        const f = w > 1 ? (x - x0) / (w - 1) : .5, ring = (y + Math.round(f * 3)) % 8;
        let k = x === x0 ? 1 : x === x1 - 1 ? 0 : f < .18 ? 3 : f < .4 ? 4 : f < .64 ? 2 : 1;
        if (w > 4 && ring === 5) k = Math.max(0, k - 1); else if (w > 4 && ring === 6) k = Math.min(4, k + 1);
        g.p(x, y, c[k]);
      }
    }
    g.p(15, hang ? 31 : 0, c[4]).p(15, hang ? 30 : 1, c[4]);
  }

  // ---------------------------------------------------------------- the cave back wall and the mining cracks
  function backWall() {      // dim, flat rock, so that it always reads as behind the blocks
    const g = new Pix();
    rock(g, 91, ['#231b19', '#332b28', '#3e3632', '#47403b', '#544a44'], 4, .95);
    cracks(g, mulberry32(808), 4, '#241c1a', '#4a423d');
    return g.canvas();
  }
  function crackStages() {      // ten stages of one set of cracks spreading out from the middle
    const r = mulberry32(4242), segs = [];
    for (let b = 0; b < 9; b++) {
      let a = b / 9 * Math.PI * 2 + r() * .7, x = 16, y = 16;
      const start = b < 4 ? b : 4 + r() * 10;
      for (let k = 0; k < 19; k++) { a += (r() - .5) * 1.2; x += Math.cos(a); y += Math.sin(a); segs.push([Math.floor(x), Math.floor(y), start + k]); }
    }
    return Array.from({ length: 10 }, (_, s) => {
      const g = new Pix(), lim = 3 + s * 3.1;
      for (const [x, y, t] of segs) if (t < lim) g.p(x, y + 1, 'rgba(255,255,255,.22)');
      for (const [x, y, t] of segs) if (t < lim) g.p(x, y, 'rgba(12,4,18,.74)');
      return g.canvas();
    });
  }

  return { hx, hex, mul, mix, sh, ramp, Pix, noise, fbm, cells, WOOD, chest, backWall, crackStages, paint };
})();

/* Item icons are 32 x 32 pixel art built from shapes: each part is shaded from the top left,
   throws a small shadow on the part behind it, and the whole icon gets a dark, tinted outline. */
const ICONX = (() => {
  const { hex, mul, mix, sh, ramp, Pix, WOOD } = ARTX;
  const N = 32;
  const HAFT = '#8a5a2c', LEATHER = '#7a4a24', BRASS = '#d09c30', BONE = '#ece4cc', STEEL = '#aeb4c0';

  // ------------------------------------------------------------ shapes, as 32 x 32 masks
  const mask = fn => { const m = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fn(x + .5, y + .5)) m[y * N + x] = 1; return m; };
  const ell = (cx, cy, rx, ry, rot = 0) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    return mask((x, y) => { const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (dy * c - dx * s) / ry; return u * u + v * v <= 1; });
  };
  const disc = (cx, cy, r) => ell(cx, cy, r, r);
  const box = (x, y, w, h) => mask((px, py) => px > x && px < x + w && py > y && py < y + h);
  const poly = pts => mask((x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  });
  const bar = (x0, y0, x1, y1, w0, w1 = w0) => mask((x, y) => {      // a thick, round-ended stroke, optionally tapering
    const dx = x1 - x0, dy = y1 - y0, t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) <= (w0 + (w1 - w0) * t) / 2;
  });
  const bez = (a, b, c, t) => [0, 1].map(i => (1 - t) * (1 - t) * a[i] + 2 * (1 - t) * t * b[i] + t * t * c[i]);
  const arc = (a, b, c, width) => {      // a stroke along a curve
    const pts = Array.from({ length: 49 }, (_, i) => [...bez(a, b, c, i / 48), width(i / 48) / 2]);
    return mask((x, y) => pts.some(([px, py, r]) => (x - px) ** 2 + (y - py) ** 2 <= r * r));
  };
  const join = (...ms) => ms[0].map((v, i) => ms.some(m => m[i]) ? 1 : 0);
  const cut = (a, b) => a.map((v, i) => v && !b[i] ? 1 : 0);
  const clip = (a, b) => a.map((v, i) => v && b[i] ? 1 : 0);
  const inside = (m, x, y) => x >= 0 && y >= 0 && x < N && y < N && !!m[y * N + x];
  const shrink = (m, n = 1) => { for (let k = 0; k < n; k++) { const o = m; m = o.map((v, i) => { const x = i % N, y = i / N | 0; return v && inside(o, x - 1, y) && inside(o, x + 1, y) && inside(o, x, y - 1) && inside(o, x, y + 1) ? 1 : 0; }); } return m; };
  const each = (m, fn) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (m[y * N + x]) fn(x, y); };

  // ------------------------------------------------------------ paint
  function fill(g, m, col, o = {}) {
    let x0 = N, y0 = N, x1 = 0, y1 = 0;
    each(m, (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
    if (o.shadow !== false) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!m[y * N + x] && g.has(x, y) && (inside(m, x - 1, y) || inside(m, x, y - 1))) g.p(x, y, 'rgba(20,8,36,.34)');
    const tones = ramp(col);
    each(m, (x, y) => {
      let k = 0;
      if (!o.flat) {
        const u = ((x - x0) / (x1 - x0 || 1) + (y - y0) / (y1 - y0 || 1)) / 2;
        k = u < .3 ? 1 : u > .72 ? -1 : 0;
        const lit = !inside(m, x - 1, y) || !inside(m, x, y - 1), dim = !inside(m, x + 1, y) || !inside(m, x, y + 1);
        if (lit && !dim) k += 1; else if (dim && !lit) k -= 1;
      }
      g.p(x, y, tones[clamp(2 + k, 0, 4)]);
    });
    return g;
  }
  function outline(g) {
    const d = g.d, edge = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (g.has(x, y)) continue;
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (g.has(x + dx, y + dy)) {
        const i = ((y + dy) * N + x + dx) * 4;
        edge.push([x, y, mix(hex([d[i], d[i + 1], d[i + 2]]), '#120818', .8)]);
        break;
      }
    }
    for (const [x, y, c] of edge) g.p(x, y, c);
  }
  const dots = (g, pts, c) => { for (const [x, y] of pts) g.p(x, y, c); return g; };
  const sparkle = (g, x, y, c = '#ffffff') => g.p(x, y, c).p(x - 1, y, c).p(x + 1, y, c).p(x, y - 1, c).p(x, y + 1, c).p(x - 2, y, c + '70').p(x + 2, y, c + '70').p(x, y - 2, c + '70').p(x, y + 2, c + '70');
  const speckle = (g, m, seed, n, cols) => { const r = mulberry32(seed), spots = []; each(shrink(m), (x, y) => spots.push([x, y])); for (let i = 0; i < n && spots.length; i++) { const [x, y] = spots[r() * spots.length | 0]; g.p(x, y, cols[i % cols.length]); } };
  const stripes = (g, m, col, period, width = 1) => each(shrink(m), (x, y) => { if (((x - y + 64) % period) < width) g.p(x, y, col); });

  // ------------------------------------------------------------ tools: handle from bottom left, head at top right
  function haft(g, x, y) {
    fill(g, bar(4, 28, x, y, 3.6), HAFT);
    for (const [wx, wy] of [[6, 25], [8, 23], [10, 21]]) g.line(wx, wy, wx + 2, wy + 2, '#4e2c12');
  }
  const TOOLS = {
    pick(g, col) {
      haft(g, 22, 10);
      fill(g, arc([6.5, 6.5], [29, 2], [25.5, 25.5], t => 2 + 4.6 * Math.sin(Math.PI * t)), col);
      fill(g, disc(22.4, 9.6, 2.7), mul(col, .7));
      g.line(11, 5, 19, 4, sh(col, .7)).line(26, 14, 26, 21, sh(col, .25));
    },
    sword(g, col, guard) {
      fill(g, poly([[9.5, 18.5], [23, 5], [30.6, 1.4], [27.4, 9.2], [13.5, 22.5]]), col);
      g.line(12, 20, 28, 4, sh(col, .7)).line(13, 21, 26, 8, sh(col, -.25));
      fill(g, bar(9, 23, 4.5, 27.5, 3.6), LEATHER);
      g.line(7, 23, 9, 25, '#3e2008').line(5, 25, 7, 27, '#3e2008');
      fill(g, bar(6, 17, 15, 26, 3.6), guard);
      fill(g, disc(4, 28, 2.7), guard);
      dots(g, [[27, 4], [28, 3], [29, 2]], '#ffffff');
    },
    axe(g, col) {
      haft(g, 22, 10);
      fill(g, poly([[13.6, 9.6], [16.4, 6.8], [20, 10.4], [17.2, 13.2]]), mul(col, .7));
      fill(g, poly([[15, 8], [20.5, 2.5], [24, 1.4], [28.5, 5], [31, 10], [31, 15], [28.4, 18.4], [26, 14.5], [22.5, 13.5], [19, 13]]), col);
      g.line(23, 3, 28, 6, sh(col, .7)).line(28, 6, 30, 10, sh(col, .7)).line(30, 10, 30, 14, sh(col, .7)).line(30, 14, 28, 16, sh(col, .45));
      g.line(21, 6, 26, 12, sh(col, -.2));
    },
    shovel(g, col) {
      fill(g, bar(4, 28, 20, 12, 3.4), HAFT);
      fill(g, bar(1.8, 25.8, 6.2, 30.2, 2.8), HAFT);
      fill(g, ell(23.6, 8.4, 7.8, 5.7, -Math.PI / 4), col);
      g.line(20, 13, 27, 6, sh(col, -.25)).line(19, 12, 26, 5, sh(col, .6));
      fill(g, bar(17.4, 14.6, 20.2, 11.8, 4.4), mul(col, .7));
    },
    hoe(g, col) {
      haft(g, 23, 9);
      fill(g, poly([[10.4, 5.6], [13, 3.4], [25, 3.4], [29.4, 7], [29.4, 13], [25, 12.4], [24.4, 8.8], [16, 8.8], [14.8, 14], [10.4, 14]]), col);
      g.line(11, 13, 13, 13, sh(col, .7)).line(13, 4, 24, 4, sh(col, .65));
      fill(g, disc(24.2, 7.8, 2.4), mul(col, .72));
    }
  };

  // ------------------------------------------------------------ armour
  const gem = (g, x, y, r, c) => { fill(g, poly([[x, y - r - .5], [x + r, y], [x, y + r + .5], [x - r, y]]), c); g.p(x - 1, y - 1, '#ffffff'); };
  const ARMOR = {
    head(g, set, a) {
      if (set === 'voidite') for (const s of [-1, 1]) fill(g, arc([16 + s * 9, 11], [16 + s * 17, 9], [16 + s * 13.5, 1], t => 4.8 - 3.6 * t), a.l);
      if (set === 'mythril') for (const s of [-1, 1]) fill(g, poly([[16 + s * 9, 11], [16 + s * 15.6, 1], [16 + s * 14, 8], [16 + s * 15.8, 7], [16 + s * 13, 14], [16 + s * 10, 16]]), '#e8f6ff');
      if (set === 'gold') for (const x of [8, 16, 24]) fill(g, poly([[x - 3.4, 8], [x, .8], [x + 3.4, 8]]), a.b);
      const dome = clip(ell(16, 15.5, 12, 12.6), box(0, 0, 32, 17));
      const cheeks = join(poly([[4, 16], [12, 16], [12, 22], [10.5, 26.5], [7, 26.5], [4, 22.5]]), poly([[28, 16], [20, 16], [20, 22], [21.5, 26.5], [25, 26.5], [28, 22.5]]));
      fill(g, join(dome, cheeks), a.b);
      fill(g, box(4, 13, 24, 4), a.d);
      g.r(5, 13, 22, 1, a.l);
      if (set !== 'leather') { fill(g, box(14, 16, 4, 8), a.b); g.r(15, 3, 1, 10, a.l).r(16, 3, 1, 10, a.d); }
      if (set === 'leather') { for (let x = 6; x < 27; x += 3) g.p(x, 15, a.t); for (let y = 5; y < 13; y += 3) g.r(15, y, 2, 1, a.t); g.r(7, 22, 3, 2, BRASS).r(22, 22, 3, 2, BRASS); }
      else if (set === 'iron' || set === 'copper') { for (const x of [7, 11, 20, 24]) g.p(x, 15, '#ffffff').p(x + 1, 15, a.t); if (set === 'copper') dots(g, [[8, 24], [9, 25], [23, 23], [6, 10], [24, 8]], a.t); }
      else if (set === 'gold') { gem(g, 16, 14, 2.6, '#d82a4a'); for (const x of [7, 24]) g.r(x, 14, 2, 2, a.l); }
      else if (set === 'diamond') { gem(g, 16, 10, 3.6, '#d8fffd'); for (const x of [7, 24]) g.r(x, 14, 2, 2, a.t); }
      else if (set === 'ruby') { gem(g, 16, 10, 3.6, '#ff6a88'); for (const x of [7, 24]) g.r(x, 14, 2, 2, '#ffd0da'); }
      else if (set === 'mythril') { gem(g, 16, 10, 3, '#ffffff'); g.r(8, 15, 16, 1, a.t); }
      else if (set === 'voidite') { gem(g, 16, 10, 3.4, a.t); g.r(6, 15, 7, 1, a.t).r(19, 15, 7, 1, a.t); }
      else if (set === 'fur') for (let x = 5; x < 27; x += 2) g.r(x, 16 + (x & 3 ? 0 : 1), 1, 2, '#ffffff');
      g.r(9, 7, 2, 3, sh(a.l, .5)).p(11, 6, sh(a.l, .5));
    },
    chest(g, set, a) {
      for (const x of [3, 23.5]) fill(g, box(x, 11, 5.5, 10), a.d);
      const torso = poly([[9, 4.6], [13, 4.6], [14.6, 8], [17.4, 8], [19, 4.6], [23, 4.6], [25, 10], [23, 15], [23, 28], [9, 28], [9, 15], [7, 10]]);
      fill(g, torso, a.b);
      for (const x of [7.4, 24.6]) fill(g, ell(x, 9, 5.8, 4.8), a.b);
      for (const x of [3, 24]) g.r(x + 1, 18, 3, 1, a.t);
      fill(g, box(9, 22.5, 14, 3), a.d);
      g.r(14, 22, 4, 4, a.d).r(15, 23, 2, 2, a.l);
      if (set === 'leather') { g.r(15, 9, 2, 13, a.d); for (let y = 10; y < 21; y += 3) g.line(13, y, 18, y + 2, a.l); for (let x = 10; x < 23; x += 3) g.p(x, 27, a.t); }
      else if (set === 'iron' || set === 'copper') { g.r(15, 9, 1, 13, a.l).r(16, 9, 1, 13, a.d); for (const [x, y] of [[11, 12], [20, 12], [11, 19], [20, 19]]) g.p(x, y, '#ffffff').p(x + 1, y, a.t); g.line(10, 16, 14, 19, a.d).line(21, 16, 17, 19, a.d); if (set === 'copper') dots(g, [[10, 26], [11, 27], [21, 20], [5, 19]], a.t); }
      else if (set === 'gold') { fill(g, disc(16, 15, 4), a.l); gem(g, 16, 15, 2.4, '#d82a4a'); for (let x = 10; x < 23; x += 3) g.p(x, 20, a.t); }
      else if (set === 'diamond' || set === 'ruby') { gem(g, 16, 15, 4.6, set === 'ruby' ? '#ff6a88' : '#d8fffd'); g.line(10, 10, 13, 13, a.l).line(21, 10, 18, 13, a.l); g.r(10, 20, 12, 1, a.d); }
      else if (set === 'mythril') { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.line(16 + s * 2, 13 + i * 3, 16 + s * (6 - i), 10 + i * 3, a.t); gem(g, 16, 16, 2.4, '#ffffff'); }
      else if (set === 'voidite') { g.r(15, 10, 2, 11, a.t).r(11, 14, 10, 2, a.t); gem(g, 16, 15, 2.8, '#ffd8ff'); for (const x of [4, 27]) fill(g, poly([[x - 2, 6], [x + .5, 1], [x + 3, 6]]), a.l); }
      else if (set === 'fur') { fill(g, box(9, 4, 14, 4), '#ffffff'); fill(g, box(9, 26, 14, 3), '#ffffff'); }
      dots(g, [[10, 11], [10, 12], [11, 11], [5, 7], [6, 6]], sh(a.l, .5));
    },
    legs(g, set, a) {
      fill(g, join(box(7, 4, 18, 8), poly([[7, 10], [15.6, 10], [14.6, 29], [7.6, 29]]), poly([[16.4, 10], [25, 10], [24.4, 29], [17.4, 29]])), a.b);
      fill(g, box(7, 4, 18, 3.5), a.d);
      g.r(14, 4, 4, 3, a.d).r(15, 5, 2, 1, a.l).line(16, 8, 16, 14, a.d).line(9, 8, 12, 12, a.d).line(23, 8, 20, 12, a.d);
      if (set !== 'leather') for (const x of [11.2, 20.8]) fill(g, ell(x, 19, 3.6, 3), a.l);
      for (const x of [8, 18]) g.r(x, 26, 6, 1, a.d);
      if (set === 'leather') { for (let y = 10; y < 28; y += 3) g.p(11, y, a.t).p(20, y, a.t); g.r(9, 18, 5, 4, a.l).r(18, 18, 5, 4, a.l); }
      else if (set === 'copper') dots(g, [[9, 27], [10, 26], [22, 14], [19, 27]], a.t);
      else if (set === 'gold') gem(g, 16, 6, 2, '#d82a4a');
      else if (set === 'diamond' || set === 'ruby') { for (const x of [11, 21]) gem(g, x, 19, 2.2, set === 'ruby' ? '#ffd0da' : '#ffffff'); }
      else if (set === 'mythril') { for (const x of [11, 21]) g.r(x, 9, 1, 7, a.t).r(x, 23, 1, 3, a.t); }
      else if (set === 'voidite') { for (const x of [11, 21]) g.r(x, 9, 1, 7, a.t).r(x, 23, 1, 3, a.t).r(x - 1, 18, 3, 3, a.t).p(x, 19, '#ffffff'); }
      else if (set === 'fur') fill(g, box(7, 26, 18, 3), '#ffffff');
    },
    feet(g, set, a) {
      for (const x0 of [2, 17]) {
        fill(g, join(box(x0 + 1, 8, 8, 15), poly([[x0 + 1, 19], [x0 + 9, 19], [x0 + 13.4, 22], [x0 + 13.4, 27], [x0 + .6, 27]])), a.b);
        fill(g, box(x0, 26.5, 14, 3), mul(a.d, .7));
        fill(g, box(x0 + .4, 6, 9.2, 3.6), set === 'fur' ? '#ffffff' : a.l);
        g.r(x0 + 2, 16, 6, 1, a.d).p(x0 + 3, 11, sh(a.l, .5)).p(x0 + 3, 12, sh(a.l, .5)).r(x0 + 10, 22, 2, 1, a.l);
        if (set === 'leather') g.line(x0 + 2, 12, x0 + 7, 15, a.t).line(x0 + 7, 12, x0 + 2, 15, a.t);
        else if (set === 'iron' || set === 'copper') { g.p(x0 + 3, 20, '#ffffff').p(x0 + 4, 20, a.t); if (set === 'copper') g.p(x0 + 7, 24, a.t).p(x0 + 8, 24, a.t); }
        else if (set === 'gold') gem(g, x0 + 5, 13, 1.8, '#d82a4a');
        else if (set === 'diamond' || set === 'ruby') gem(g, x0 + 5, 13, 2.2, set === 'ruby' ? '#ffd0da' : '#ffffff');
        else if (set === 'mythril') { fill(g, poly([[x0 + 2, 11], [x0 - 1.4, 8], [x0 + 1, 15], [x0 + 3, 15]]), '#ffffff'); g.r(x0 + 4, 12, 3, 1, a.t); }
        else if (set === 'voidite') { g.r(x0 + 4, 11, 2, 6, a.t).r(x0 + 3, 13, 4, 2, a.t).p(x0 + 4, 13, '#ffffff'); }
      }
    }
  };

  // ------------------------------------------------------------ gems and ingots
  const facet = (g, pts, c) => fill(g, poly(pts), c, { flat: true, shadow: false });
  function brilliant(g, col) {
    facet(g, [[9, 4.5], [23, 4.5], [29.8, 12], [16, 29], [2.2, 12]], col);
    facet(g, [[9, 4.5], [23, 4.5], [21, 8], [11, 8]], sh(col, .6));
    facet(g, [[9, 4.5], [11, 8], [9, 12], [2.2, 12]], sh(col, .28));
    facet(g, [[11, 8], [21, 8], [23, 12], [9, 12]], sh(col, .42));
    facet(g, [[9, 12], [16, 12], [16, 29]], sh(col, .14));
    facet(g, [[16, 12], [23, 12], [16, 29]], sh(col, -.14));
    facet(g, [[23, 12], [29.8, 12], [16, 29]], sh(col, -.4));
    facet(g, [[23, 4.5], [29.8, 12], [23, 12], [21, 8]], sh(col, -.1));
    g.line(3, 12, 28, 12, sh(col, .5));
    sparkle(g, 11, 8); dots(g, [[7, 14], [8, 15]], '#ffffff');
  }
  const CUTS = {
    diamond: brilliant,
    ruby(g, col) {      // eight-sided step cut
      const out = [[11, 3], [21, 3], [29, 11], [29, 21], [21, 29], [11, 29], [3, 21], [3, 11]];
      const inn = [[12.5, 9], [19.5, 9], [23, 12.5], [23, 19.5], [19.5, 23], [12.5, 23], [9, 19.5], [9, 12.5]];
      facet(g, out, col);
      [.55, .2, -.15, -.35, -.5, -.3, 0, .3].forEach((k, i) => { const j = (i + 1) % 8; facet(g, [out[i], out[j], inn[j], inn[i]], sh(col, k)); });
      facet(g, inn, sh(col, .15)); g.line(10, 19, 19, 10, sh(col, .5)).line(10, 20, 20, 10, sh(col, .35));
      sparkle(g, 10, 9);
    },
    emerald(g, col) {
      facet(g, [[10, 2], [22, 2], [27, 7], [27, 25], [22, 30], [10, 30], [5, 25], [5, 7]], sh(col, -.35));
      facet(g, [[10, 2], [22, 2], [27, 7], [23, 9], [20.5, 6], [11.5, 6], [9, 9], [5, 7]], sh(col, .45));
      facet(g, [[5, 7], [9, 9], [9, 23], [5, 25]], sh(col, .2));
      facet(g, [[9, 9], [11.5, 6], [20.5, 6], [23, 9], [23, 23], [20.5, 26], [11.5, 26], [9, 23]], col);
      facet(g, [[12, 10], [20, 10], [20, 22], [12, 22]], sh(col, .25));
      g.line(12, 19, 18, 11, sh(col, .65)).line(13, 21, 19, 13, sh(col, .45));
      sparkle(g, 9, 8);
    },
    sunstone(g, col) {
      fill(g, disc(16, 16, 12.6), col);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4; facet(g, [[16, 16], [16 + Math.cos(a) * 11, 16 + Math.sin(a) * 11], [16 + Math.cos(b) * 11, 16 + Math.sin(b) * 11]], sh(col, [-.1, -.3, -.15, .05, .3, .55, .35, .1][i])); }
      fill(g, disc(16, 16, 5.4), '#ffd860', { shadow: false }); fill(g, disc(15.4, 15.4, 2.8), '#fff6c0', { shadow: false });
      sparkle(g, 9, 9);
    },
    voidite(g, col) { crystals(g, col); }
  };
  function crystal(g, pts, ridge, col) {      // a pointed prism: lit left face, shaded right face
    const whole = poly(pts);
    fill(g, whole, col);
    const left = clip(whole, mask((x, y) => x < ridge[0] + (ridge[2] - ridge[0]) * (y - ridge[1]) / (ridge[3] - ridge[1])));
    each(shrink(left), (x, y) => g.p(x, y, sh(col, .3)));
    each(shrink(cut(whole, left)), (x, y) => g.p(x, y, sh(col, -.3)));
    g.line(ridge[0], ridge[1], ridge[2], ridge[3], sh(col, .65));
  }
  function crystals(g, col) {
    crystal(g, [[3, 17], [6.5, 11], [11, 16], [12, 27], [6, 29]], [6.5, 12, 9, 28], mul(col, .82));
    crystal(g, [[20, 16], [26, 9], [29.6, 15], [26, 27], [20, 28]], [26, 10, 23, 27], mul(col, .82));
    crystal(g, [[11, 8], [17, 1], [22, 8], [21, 26], [16, 30], [11, 26]], [17, 2, 16, 29], col);
    sparkle(g, 14, 8);
  }
  function slimeBall(g, col) {
    fill(g, ell(16, 17, 12, 11), col);
    fill(g, ell(15, 16, 7.5, 7), sh(col, .18), { shadow: false });
    g.r(10, 10, 3, 2, '#ffffffd0').p(9, 12, '#ffffffd0').p(14, 9, '#ffffffa0');
    dots(g, [[21, 21], [22, 20], [19, 23]], sh(col, .45)); dots(g, [[12, 20], [18, 13]], sh(col, -.35));
  }
  function ingot(g, col) {
    fill(g, poly([[10, 8], [30, 8], [23.5, 17], [3, 17]]), sh(col, .22), { flat: true });
    fill(g, poly([[3, 17], [23.5, 17], [23.5, 25], [3, 25]]), col, { flat: true, shadow: false });
    fill(g, poly([[23.5, 17], [30, 8], [30, 16], [23.5, 25]]), sh(col, -.34), { flat: true, shadow: false });
    g.line(10, 8, 29, 8, sh(col, .75)).line(3, 17, 23, 17, sh(col, .65)).line(9, 9, 4, 16, sh(col, .5));
    g.line(4, 24, 22, 24, sh(col, -.25));
    g.line(14, 15, 19, 10, sh(col, .6)).line(17, 15, 22, 10, sh(col, .6)).line(21, 15, 23, 13, sh(col, .5));
    g.r(8, 20, 10, 2, sh(col, -.2)).r(8, 22, 10, 1, sh(col, .35));
    sparkle(g, 26, 8);
  }

  // ------------------------------------------------------------ food
  function drumstick(g, col) {
    fill(g, bar(17, 17, 26, 26, 3.8), BONE);
    fill(g, disc(27.6, 24.6, 2.5), BONE); fill(g, disc(24.6, 27.6, 2.5), BONE);
    const meat = join(ell(12.5, 12, 10.2, 8.6, -.75), bar(14, 14, 20, 20, 6.4));
    fill(g, meat, col);
    g.line(8, 10, 12, 7, sh(col, .55)).line(8, 12, 9, 11, sh(col, .55)).line(14, 17, 18, 19, sh(col, -.3));
    speckle(g, meat, 5, 9, [sh(col, -.22), sh(col, .2)]);
  }
  function crabClaw(g, col) {
    fill(g, bar(5, 28, 12, 21, 7), mul(col, .82));
    fill(g, arc([13, 13], [17, 0], [30, 6], t => 8 - 6.4 * t), col);
    fill(g, arc([19, 20], [30, 21], [29.4, 10], t => 6 - 4.6 * t), mul(col, .92));
    fill(g, ell(14.5, 17, 8.4, 7.4, -.7), col);
    g.line(9, 25, 11, 27, sh(col, -.35)).line(12, 22, 14, 24, sh(col, -.35));
    dots(g, [[11, 14], [12, 13], [13, 13], [16, 7], [18, 5], [21, 4]], sh(col, .65));
    dots(g, [[16, 19], [13, 20], [18, 15]], sh(col, -.35));
    dots(g, [[29, 6], [29, 10]], '#fff2e0');
  }
  function meat(g, k, col) {
    const cooked = k.endsWith('cooked'), rim = cooked ? '#d89a58' : '#f6dccc';
    if (k.startsWith('crab')) return crabClaw(g, col);
    let m;
    if (k.startsWith('mutton')) {
      fill(g, bar(17, 18, 27, 27, 3.6), BONE); fill(g, disc(28, 25.6, 2.3), BONE); fill(g, disc(25.6, 28, 2.3), BONE);
      m = ell(13.5, 13.5, 11, 9.6, -.6);
    } else if (k.startsWith('camel')) m = poly([[4, 13], [9, 7], [16, 9], [22, 4.5], [29, 11], [28, 21], [20, 27], [8, 26], [3, 20]]);
    else m = join(ell(13.5, 13, 11, 9, -.35), ell(19, 18.5, 10, 8));
    fill(g, m, rim);
    const lean = shrink(m, 2);
    fill(g, lean, col, { shadow: false });
    if (k.startsWith('beef')) { fill(g, bar(9, 14, 23, 19, 2.8), BONE); fill(g, bar(16, 10, 15, 17, 2.6), BONE, { shadow: false }); g.line(8, 9, 12, 8, rim).line(19, 23, 24, 20, rim).line(8, 20, 11, 22, rim); }
    else if (k.startsWith('mutton')) { fill(g, disc(11.5, 11.5, 2.4), BONE); g.p(11, 11, '#b09878').line(14, 18, 19, 14, rim).line(7, 14, 10, 18, rim); }
    else { g.line(8, 15, 13, 12, rim).line(15, 20, 23, 15, rim).line(9, 22, 14, 21, rim).line(19, 9, 23, 12, rim); }
    if (cooked) stripes(g, lean, sh(col, -.45), 7, 2);
    else speckle(g, lean, 11, 10, [sh(col, .35), sh(col, -.2)]);
    dots(g, [[7, 11], [8, 10], [9, 9]], sh(col, .6));
  }
  function porkChop(g, cooked) {
    const rim = cooked ? '#d89a58' : '#ffe4dc', col = cooked ? '#9c5a2a' : '#e87c88';
    fill(g, bar(19, 19, 27, 27, 3.6), BONE); fill(g, disc(28, 25.8, 2.3), BONE); fill(g, disc(25.8, 28, 2.3), BONE);
    const m = join(ell(13.5, 13, 11.4, 9, -.45), ell(19, 17.5, 7, 6.4));
    fill(g, m, rim);
    const lean = shrink(m, 2);
    fill(g, lean, col, { shadow: false });
    g.line(8, 13, 13, 9, sh(col, .5)).line(10, 16, 17, 11, sh(col, .28)).line(14, 20, 20, 17, sh(col, -.2));
    fill(g, ell(19, 17, 3, 2.4, -.4), rim, { shadow: false });
    if (cooked) stripes(g, lean, sh(col, -.45), 7, 2);
  }
  function fish(g, cooked) {
    const col = cooked ? '#a0602a' : '#5c90b8', belly = cooked ? '#dca45c' : '#c4deea', fin = cooked ? '#70401c' : '#38648c';
    fill(g, poly([[22, 16], [30.6, 7], [28.4, 16], [30.6, 25]]), fin);
    fill(g, poly([[9, 11], [16, 4], [21, 11]]), fin);
    fill(g, poly([[13, 21], [18, 27], [20, 21]]), fin);
    const body = ell(14.5, 16, 12.6, 8);
    fill(g, body, col);
    each(shrink(clip(body, box(0, 18.5, 32, 14))), (x, y) => g.p(x, y, belly));
    for (const [x, y] of [[14, 12], [18, 12], [16, 15], [20, 15], [14, 18]]) g.p(x, y, sh(col, .4)).p(x + 1, y + 1, sh(col, .4)).p(x, y + 2, sh(col, .4));
    g.line(10, 11, 11, 14, sh(col, -.3)).line(11, 14, 11, 19, sh(col, -.3)).line(11, 19, 9, 22, sh(col, -.3));
    g.r(5, 13, 3, 3, '#ffffff').r(6, 14, 2, 2, '#101018').line(2, 18, 5, 19, sh(col, -.45));
    if (cooked) for (const x of [13, 18, 23]) g.line(x, 11, x - 3, 21, '#4a2408');
    g.line(8, 10, 17, 9, sh(col, .5));
  }

  // ------------------------------------------------------------ flasks, horns, eggs, buckets
  function potion(g, col) {
    fill(g, disc(16, 20, 10.8), '#c4deee');
    const liquid = clip(disc(16, 20, 8.8), box(0, 16.5, 32, 16));
    fill(g, liquid, col, { shadow: false });
    each(liquid, (x, y) => { if (y === 16 || y === 17) g.p(x, y, sh(col, .45)); });
    fill(g, box(12.4, 6, 7.2, 7), '#d4e8f2');
    fill(g, box(10.6, 6.6, 10.8, 3), '#f0fafe');
    fill(g, box(12.4, 1.6, 7.2, 5), '#a8743c');
    g.r(9, 17, 2, 6, '#ffffffd8').r(11, 14, 2, 2, '#ffffffd8').p(10, 24, '#ffffffa0');
    dots(g, [[19, 22], [20, 25], [14, 26], [21, 19]], sh(col, .6));
  }
  function horn(g, col) {      // a curved hunting horn with gold bands and an emerald, tinted for the boss it calls
    const a = [4.5, 21], b = [11, 35], c = [23, 12], width = t => 2.8 + 9 * t * t, body = arc(a, b, c, width);
    fill(g, body, col);
    for (const t of [.3, .66]) {
      const [x, y] = bez(a, b, c, t), dx = 2 * (1 - t) * (b[0] - a[0]) + 2 * t * (c[0] - b[0]), dy = 2 * (1 - t) * (b[1] - a[1]) + 2 * t * (c[1] - b[1]), n = Math.hypot(dx, dy);
      const r = width(t) / 2 + .8;
      fill(g, bar(x - -dy / n * r, y - dx / n * r, x + -dy / n * r, y + dx / n * r, 2.4), BRASS);
    }
    for (let t = .1; t < .92; t += .04) { const [x, y] = bez(a, b, c, t); g.p(x - 1, y - width(t) * .26, sh(col, .5)); }
    fill(g, ell(23.3, 11.4, 7.2, 4.4, .46), BRASS);
    fill(g, ell(23.6, 11, 4.9, 2.6, .46), mul(col, .34), { shadow: false });
    fill(g, bar(2.6, 18.6, 6, 22.6, 3.2), BRASS);
    const [ex, ey] = bez(a, b, c, .66);
    g.r(ex - 1, ey - 1, 3, 3, '#22e070').p(ex - 1, ey - 1, '#d8ffe8');
  }
  function spawnEgg(g, k, it) {
    const shell = mask((x, y) => { const v = (y - 17) / 13, w = 10.6 - (v < 0 ? -v * 2.6 : 0), u = (x - 16) / w; return u * u + v * v <= 1; });
    fill(g, shell, it.col);
    let seed = 7;
    for (let i = 0; i < k.length; i++) seed = (seed * 31 + k.charCodeAt(i)) | 0;
    const r = mulberry32(seed), at = [[11, 12], [20, 10], [15, 18], [22, 20], [10, 22], [17, 26]];
    for (const [x, y] of at) fill(g, clip(ell(x + r() * 2 - 1, y + r() * 2 - 1, 1.6 + r() * 1.6, 1.4 + r() * 1.3, r() * 3), shrink(shell)), it.spot, { shadow: false });
    g.r(11, 8, 2, 3, '#ffffffc8').p(13, 7, '#ffffffc8').p(10, 11, '#ffffff90');
  }
  function bucket(g, fillCol) {
    fill(g, arc([5.6, 11], [16, -5], [26.4, 11], () => 2.2), '#70747e');
    fill(g, poly([[4.6, 11], [27.4, 11], [23.6, 29], [8.4, 29]]), STEEL);
    g.line(6, 17, 25, 17, sh(STEEL, -.3)).line(6, 18, 25, 18, sh(STEEL, .5)).line(8, 25, 23, 25, sh(STEEL, -.3)).line(8, 13, 10, 27, sh(STEEL, .6));
    fill(g, ell(16, 11, 12, 4.2), '#d6dae2');
    const mouth = ell(16, 11.2, 9.8, 2.8);
    fill(g, mouth, fillCol || '#2c2c36', { flat: true, shadow: false });
    if (fillCol) g.r(10, 10, 6, 1, sh(fillCol, .6)).p(20, 12, sh(fillCol, .4));
    else g.r(8, 10, 16, 1, '#16161e');
    for (const x of [5, 26]) g.r(x, 10, 2, 3, '#50545e');
  }

  // ------------------------------------------------------------ doors and beds, as they stand in the world
  function doorIcon(g, wood) {
    const c = WOOD[wood];
    fill(g, box(7, 1, 18, 30), c[2]);
    for (let x = 11; x < 23; x += 4) g.r(x, 2, 1, 28, c[1]).r(x + 1, 2, 1, 28, c[3]);
    const strap = y => g.r(8, y, 16, 2, '#8a909a').r(8, y, 16, 1, '#dce0e8').p(9, y + 1, '#3e424c').p(22, y + 1, '#3e424c');
    const window = (x, y, w, h) => { g.r(x, y, w, h, c[0]).r(x + 1, y + 1, w - 2, h - 2, '#7cacc8').r(x + 1, y + 1, w - 2, 2, '#5c8ca8').r(x + (w >> 1), y, 1, h, c[0]).r(x, y + (h >> 1), w, 1, c[0]).p(x + 2, y + 3, '#e0f4ff').p(x + 3, y + 2, '#e0f4ff'); };
    if (wood === 'oak') { window(11, 5, 10, 8); strap(15); strap(26); g.r(10, 19, 12, 6, c[1]).r(11, 20, 10, 4, c[2]); }
    else if (wood === 'spruce') { g.line(9, 27, 22, 5, c[0], 3).line(9, 26, 21, 5, c[4]); strap(3); strap(27); }
    else if (wood === 'jungle') { window(10, 4, 12, 12); g.r(9, 19, 14, 9, c[1]).r(10, 20, 12, 7, c[2]).r(10, 20, 12, 1, c[0]); }
    else if (wood === 'swamp') { for (const y of [5, 14, 25]) g.r(8, y, 16, 3, c[0]).r(8, y, 16, 1, c[3]); for (const [x, y] of [[9, 8], [18, 17], [12, 22], [19, 28]]) g.r(x, y, 4, 1, '#8aaa4a').r(x + 1, y + 1, 2, 1, '#52722e'); }
    else if (wood === 'scorched') { g.r(10, 4, 12, 10, '#8a909a').r(11, 5, 10, 8, '#c8440a').r(11, 9, 10, 4, '#ff9a1c').r(13, 5, 1, 8, '#14101a').r(17, 5, 1, 8, '#14101a'); g.line(13, 17, 11, 22, '#ff7a1a').line(11, 22, 14, 29, '#ff7a1a'); strap(15); strap(27); }
    else { g.r(10, 4, 12, 11, '#5a3a18').r(11, 5, 10, 9, '#f8a050').r(11, 5, 10, 2, '#e87060').r(13, 7, 5, 4, '#ffe070').r(11, 11, 10, 3, '#2a8ac0').r(12, 12, 4, 1, '#a8e0f0'); for (const y of [17, 27]) g.r(8, y, 16, 2, '#8a5a2a').r(8, y, 16, 1, '#e8c080'); }
    g.r(20, 17, 3, 3, '#e0a830').p(20, 17, '#fff0a0').p(22, 19, '#7a5410');
  }
  function bedIcon(g, col) {
    const w = '#6e4624';
    fill(g, box(2, 23, 4, 5), mul(w, .8)); fill(g, box(26, 23, 4, 5), mul(w, .8));
    fill(g, box(1, 7, 4.6, 18), w); fill(g, box(26.4, 13, 4.6, 12), w);
    fill(g, box(5, 20, 22, 4), w);
    fill(g, box(5, 15, 22, 5.5), '#f2eee4');
    fill(g, ell(9.8, 13.6, 4.8, 3), '#ffffff');
    fill(g, box(13.6, 12.4, 13.4, 9), col);
    g.r(14, 13, 2, 8, '#ffffff').r(16, 16, 11, 1, sh(col, .35)).r(19, 14, 1, 6, sh(col, -.25)).r(23, 14, 1, 6, sh(col, -.25));
  }
  function boat(g, col) {
    const hull = poly([[1, 11], [6.5, 14.6], [22, 15.4], [31.4, 9], [29, 19], [24.4, 26], [8.4, 26], [3.4, 20]]);
    fill(g, hull, col);
    fill(g, poly([[3.6, 14], [7, 16], [22, 16.8], [28.6, 12.6], [26.4, 19], [7, 19]]), mul(col, .52), { flat: true, shadow: false });
    g.line(3, 13, 7, 15.4, sh(col, .6), 1).line(7, 15, 22, 16, sh(col, .6), 1).line(22, 16, 30, 11, sh(col, .6), 1);
    g.line(5, 20, 28, 19, sh(col, .45)).line(6, 22, 26, 22, sh(col, -.45)).line(8, 24, 24, 24, sh(col, -.3));
    for (const x of [8, 15, 22]) g.p(x, 21, sh(col, -.6)).p(x, 23, sh(col, -.6));
    fill(g, bar(20, 9, 9.4, 27, 2.4), sh(col, .2));
    fill(g, ell(8.6, 28.4, 2.6, 4, .53), sh(col, .12));
    fill(g, disc(20.4, 8.6, 1.8), mul(col, .7));
  }

  // ------------------------------------------------------------ void things
  function compass(g2, needle = true) {      // gold loop, mythril case set with void gems, a swirling dial (centre 16, 17.5)
    const g = new Pix();
    fill(g, cut(disc(16, 4.6, 4.2), disc(16, 4.6, 2)), BRASS);
    fill(g, disc(16, 17.5, 13.6), '#8abcf0');
    fill(g, cut(disc(16, 17.5, 11.2), disc(16, 17.5, 9.8)), '#4c6ea8', { flat: true, shadow: false });
    fill(g, disc(16, 17.5, 9.8), '#22063e', { flat: true, shadow: false });
    each(disc(16, 17.5, 9.2), (x, y) => { const dx = x - 15.5, dy = y - 17, s = Math.sin(Math.atan2(dy, dx) * 2 + Math.hypot(dx, dy) * .9); if (s > .45) g.p(x, y, '#44127a'); });
    for (const [x, y] of [[11, 12], [20, 12], [11, 21], [20, 21]]) g.r(x, y, 2, 2, '#9a6ad8');
    for (const [x, y] of [[16, 6], [16, 29], [4.5, 17.5], [27.5, 17.5]]) gem(g, x, y, 1.6, '#c040ff');
    if (needle) {
      fill(g, poly([[23.5, 10], [18.4, 18.4], [14.6, 15.4]]), '#ff58ff');
      fill(g, poly([[8.5, 25], [13.6, 16.6], [17.4, 19.6]]), '#c8c0e4');
      g.r(15, 16, 3, 3, '#5a1a90').p(15, 16, '#ffffff');
    }
    outline(g);
    g2.drawImage(g.canvas(), 0, 0);
  }
  const VOID = {
    void_crystal(g) {
      crystal(g, [[16, .8], [23.4, 11], [22, 22], [16, 31.2], [10, 22], [8.6, 11]], [16, 1, 16, 31], '#6a22b0');
      fill(g, poly([[16, 8], [19.6, 14], [16, 23], [12.4, 14]]), '#e070ff', { shadow: false });
      fill(g, poly([[16, 11], [17.8, 14.6], [16, 19], [14.2, 14.6]]), '#ffd8ff', { shadow: false });
      crystal(g, [[4.4, 17], [7, 21], [4.4, 28], [2, 22]], [4.4, 17, 4.4, 28], '#9a48d8');
      crystal(g, [[27.6, 3], [30, 8], [27.6, 14], [25.4, 8]], [27.6, 3, 27.6, 14], '#9a48d8');
      dots(g, [[5, 6], [27, 24], [3, 12], [29, 19]], '#e8b0ff');
    },
    void_glass_shard(g) {
      const m = poly([[3.4, 29], [8, 17], [24, 2.6], [29.6, 4.6], [20, 22.4]]);
      each(m, (x, y) => g.p(x, y, 'rgba(172,104,240,.74)'));
      each(clip(m, poly([[3.4, 29], [24, 2.6], [8, 17]])), (x, y) => g.p(x, y, 'rgba(226,200,255,.6)'));
      each(cut(m, shrink(m)), (x, y) => g.p(x, y, x + y < 33 ? '#f4eaff' : '#c496f4'));
      g.line(10, 22, 23, 6, '#ffffff').line(16, 20, 24, 9, 'rgba(255,255,255,.6)');
      sparkle(g, 25, 5);
    },
    void_flesh(g) {
      const m = join(ell(14, 15, 11, 9.6, -.3), ell(21, 21, 8, 6.6, .3), disc(9, 21, 6));
      fill(g, m, '#9a2468');
      g.line(5, 19, 11, 14, '#d8559c').line(11, 14, 14, 17, '#d8559c').line(19, 25, 24, 20, '#5c0a40').line(17, 9, 22, 13, '#d8559c');
      for (const [x, y, r] of [[13, 12, 3.4], [20, 20, 2.6]]) { fill(g, disc(x, y, r), '#f4dcea'); fill(g, disc(x + .4, y + .4, r * .55), '#c020a0', { shadow: false }); g.p(x, y, '#18000e').p(x - 1, y - 1, '#ffffff'); }
      speckle(g, m, 23, 14, ['#f6b4da', '#5c0a40']);
      fill(g, bar(24, 25, 27, 29, 2.6, 1.4), '#832264');
    },
    void_scythe(g) {
      fill(g, bar(3.6, 29.4, 23, 8.4, 3), '#5a3448');
      for (const [x, y] of [[6, 25], [9, 22], [12, 19]]) g.line(x, y, x + 2, y + 2, '#d09c30');
      const inner = [[23.6, 10], [9, 3.6], [2.6, 20]];
      fill(g, join(arc([25.4, 5.6], [8, -4.6], [2, 19.4], t => 1.2 + 4.6 * Math.pow(1 - t, .8)), arc([24, 8.6], [10, 1.6], [2.4, 18.4], t => 1 + 3.4 * (1 - t))), '#8c3ed2');
      for (let t = .03; t < .97; t += .015) { const [x, y] = bez(...inner, t); g.p(x, y, '#f2a0ff'); }
      for (let t = .12; t < .75; t += .02) { const [x, y] = bez([25, 4.6], [9, -2.6], [4, 14], t); g.p(x, y + 1, '#c07cff'); }
      fill(g, disc(24.6, 7.8, 3.4), BRASS);
      g.r(23, 6, 2, 2, '#e27aff').p(23, 6, '#ffffff');
      fill(g, bar(25, 7.4, 29.6, 2.8, 2.8, 1), '#e27aff');
    },
    void_compass: null,      // drawn by compass()
    void_reactor(g) {
      for (const [x, y, w, h] of [[14, 1, 4, 7], [14, 24, 4, 7], [1, 14, 7, 4], [24, 14, 7, 4]]) fill(g, box(x, y, w, h), '#8abcf0');
      for (const [x, y] of [[15, 1], [15, 29], [1, 15], [29, 15]]) g.r(x, y, 2, 2, '#e27aff').p(x, y, '#ffffff');
      fill(g, disc(16, 16, 11.6), '#e0ac30');
      fill(g, disc(16, 16, 8.4), '#1c0630', { flat: true, shadow: false });
      each(disc(16, 16, 7.8), (x, y) => { const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), s = Math.sin(Math.atan2(dy, dx) * 3 + r * 1.1); g.p(x, y, r < 2 ? '#ffffff' : r < 3.4 ? '#ffd0ff' : s > .6 ? '#e27aff' : s > 0 ? '#9a30d8' : s > -.6 ? '#4a1480' : '#1c0630'); });
      for (const [x, y] of [[9, 9], [22, 9], [9, 22], [22, 22]]) gem(g, x, y, 2, '#c040ff');
    },
    voidite_reactor(g) {
      fill(g, box(9, 7, 14, 18), '#2a0c4c');
      each(box(10, 8, 12, 16), (x, y) => { if (Math.abs(Math.abs(x - 15.5) - 4 - Math.sin(y * 1.3) * 1.2) < .7) g.p(x, y, '#d060ff'); });
      fill(g, poly([[16, 9], [20.6, 16], [16, 23], [11.4, 16]]), '#b838e8');
      fill(g, poly([[16, 12], [18.6, 16], [16, 20], [13.4, 16]]), '#ff9aff', { shadow: false });
      g.r(15, 14, 2, 4, '#ffffff').r(10, 9, 1, 13, 'rgba(232,212,255,.6)');
      for (const y of [2.6, 24]) { fill(g, box(6, y, 20, 5.6), '#8abcf0'); g.r(7, y + 2, 18, 1, '#e8f6ff'); }
      for (const y of [7.6, 23]) g.r(6, y, 20, 1, '#f4cc34').r(6, y + 1, 20, 1, '#8a5c14');
      for (const y of [1, 29]) fill(g, box(12, y, 8, 2), '#f4cc34');
    },
    abyssal_core(g) {
      for (const [a, b, c] of [[[16, .6], [11, 12], [21, 12]], [[16, 31.4], [11, 20], [21, 20]], [[.6, 16], [12, 11], [12, 21]], [[31.4, 16], [20, 11], [20, 21]]]) fill(g, poly([a, b, c]), '#4c4268');
      fill(g, disc(16, 16, 10), '#3a3252');
      for (const [x, y] of [[9.6, 9.6], [22.4, 9.6], [9.6, 22.4], [22.4, 22.4]]) g.p(x, y, '#8a7cb4').p(x, y + 1, '#1c1628');
      fill(g, disc(16, 16, 6.8), '#0c0416', { flat: true, shadow: false });
      fill(g, disc(16, 16, 5), '#a020d0', { shadow: false });
      fill(g, disc(16, 16, 3), '#ff9aff', { shadow: false });
      g.r(14, 14, 3, 3, '#ffffff').p(18, 18, '#ffd0ff');
      dots(g, [[16, 7], [16, 24], [7, 16], [24, 16]], '#e060ff');
    },
    knowledge_book(g) {
      fill(g, box(8, 4, 20, 26), '#f0ead6');
      fill(g, box(5, 2, 21, 26), '#5e2080');
      fill(g, box(4, 2, 5, 26), '#42105c');
      for (const y of [6, 12, 18, 23]) g.r(4, y, 5, 1, '#f4cc34').r(4, y + 1, 5, 1, '#7a5410');
      for (const [x, y] of [[10, 3], [22, 3], [10, 23], [22, 23]]) g.r(x, y, 3, 3, '#f4cc34').p(x, y, '#fff6b0').p(x + 2, y + 2, '#8a6418');
      fill(g, poly([[17, 7.4], [23.4, 15], [17, 22.6], [10.6, 15]]), '#f4cc34');
      fill(g, ell(17, 15, 4.2, 3), '#2a0848', { shadow: false });
      g.r(16, 13, 2, 4, '#ff9aff').p(16, 14, '#ffffff').p(17, 17, '#c040ff');
      fill(g, poly([[20, 27], [23.4, 27], [23.4, 31.6], [21.7, 30], [20, 31.6]]), '#d82a4a');
    }
  };

  // ------------------------------------------------------------ everything else
  const pile = (g, col, seed, lumps) => {      // a heap of powder
    const m = poly([[2.4, 27.6], [7, 21], [11, 17.6], [15, 13.6], [19, 15], [23, 20], [29.6, 27.6]]);
    fill(g, m, col);
    speckle(g, m, seed, 46, [sh(col, .5), sh(col, -.35), sh(col, .25), sh(col, -.2)]);
    for (const [x, y] of lumps) fill(g, disc(x, y, 1.6), col);
  };
  const scale = (g, x, y, col) => { fill(g, poly([[x - 6, y - 4], [x, y - 7], [x + 6, y - 4], [x + 5, y + 2], [x, y + 7], [x - 5, y + 2]]), col); g.line(x, y - 5, x, y + 4, sh(col, .45)).line(x - 3, y - 2, x - 1, y + 2, sh(col, .25)).line(x + 3, y - 2, x + 1, y + 2, sh(col, -.3)); };
  const MISC = {
    stick(g) {
      fill(g, bar(6, 27, 25, 6, 3.6), HAFT); fill(g, bar(16, 16, 22, 15.4, 2.6, 2), HAFT);
      g.line(10, 24, 12, 21, '#b4824a').line(19, 13, 22, 9, '#b4824a'); dots(g, [[13, 20], [14, 20], [22, 10]], '#4e2c12'); dots(g, [[25, 5], [5, 28]], '#c89a60');
    },
    coal(g) {
      fill(g, poly([[2.6, 15], [8, 7], [16, 9], [18.4, 17], [12, 23], [4.6, 21]]), '#30303c');
      fill(g, poly([[14, 8], [22, 4], [29.4, 11], [28, 20], [19, 21]]), '#3c3c4a');
      fill(g, poly([[8, 21], [17, 15], [25.6, 19], [23, 28], [12, 29]]), '#2a2a34');
      for (const [x0, y0, x1, y1] of [[6, 13, 10, 10], [18, 9, 23, 7], [12, 21, 17, 18]]) g.line(x0, y0, x1, y1, '#8c8ca4');
      g.line(10, 10, 14, 15, '#4a4a5a').line(23, 7, 24, 14, '#52525f').line(17, 18, 20, 24, '#3e3e4a');
      dots(g, [[7, 12], [20, 8], [14, 20]], '#e0e0f4');
    },
    iron_ingot: g => ingot(g, '#d4d8de'),
    diamond: g => brilliant(g, '#3cdcd8'),
    pork_raw: g => porkChop(g, false), pork_cooked: g => porkChop(g, true),
    chicken_raw: g => drumstick(g, '#f0b4a2'), chicken_cooked: g => drumstick(g, '#b0602a'),
    fish_raw: g => fish(g, false), fish_cooked: g => fish(g, true),
    frog_leg: g => frogLeg(g, '#74a844'), frog_leg_cooked: g => frogLeg(g, '#96582a'),
    reed(g) {
      for (const [x0, x1, y, c] of [[9, 5, 6, '#6a9a38'], [15, 17, 2, '#86b248'], [21, 27, 8, '#5c8a30']]) {
        fill(g, bar(x0, 29, x1, y, 3.6), c);
        for (const t of [.3, .66]) { const x = x0 + (x1 - x0) * t, ny = 29 + (y - 29) * t; g.r(x - 2, ny, 4, 1, '#34521a').r(x - 2, ny - 1, 4, 1, '#c4e07a'); }
      }
      fill(g, arc([14, 27], [4, 20], [3, 14], t => 3.4 - 2.8 * t), '#7aaa40');
      fill(g, arc([18, 22], [26, 16], [29, 17], t => 3 - 2.4 * t), '#7aaa40');
    },
    cattail: g => cattail(g, '#6e4020', false), cattail_roasted: g => cattail(g, '#96561e', true),
    apple: (g, it) => apple(g, it.col || '#d8302e', false),
    golden_apple: (g, it) => apple(g, it.col || '#ffd83a', true),
    bread(g) {
      const loaf = ell(16, 18, 14, 8.6, -.38);
      fill(g, loaf, '#b87430');
      fill(g, clip(ell(15, 15.6, 12.6, 6, -.38), shrink(loaf)), '#e0a050', { shadow: false });
      for (const [x, y] of [[9, 17], [15, 14], [21, 11]]) { g.line(x, y - 2, x + 4, y + 4, '#8a5018', 2); g.line(x + 2, y - 2, x + 5, y + 3, '#ffd890'); }
      speckle(g, loaf, 31, 12, ['#f4c478', '#8a5018']);
    },
    wheat(g) {
      for (const [x, y] of [[6, 9], [11, 5], [16, 4], [21, 5], [26, 9]]) g.line(16, 29, x, y + 4, '#b48a2c', 2);
      for (const [x, y] of [[6, 9], [26, 9], [11, 6], [21, 6], [16, 5]]) {
        const a = (x - 16) * .045;
        fill(g, ell(x, y, 2.8, 5.6, a), '#e8bc3c');
        for (let i = -3; i <= 3; i += 2) g.p(x + Math.round(i * -a) - 1, y + i, '#a87c18').p(x + Math.round(i * -a), y + i + 1, '#fff0a0');
        g.line(x, y - 6, x + (x - 16) * .25, y - 9, '#d8ac40');
      }
      fill(g, box(11.6, 20.6, 8.8, 3.6), '#8a5a2a'); g.r(12, 21, 8, 1, '#c89458');
    },
    seeds(g) {
      for (const [x, y, a, c] of [[9, 9, .7, '#9aba4a'], [20, 7, -.4, '#7e9c34'], [25, 17, .9, '#a8c856'], [13, 18, -.7, '#8aaa3e'], [21, 25, .3, '#9aba4a'], [7, 25, 1, '#7e9c34']]) {
        fill(g, ell(x, y, 3.8, 2.6, a), c);
        g.line(x - 2 * Math.cos(a), y - 2 * Math.sin(a), x + 2 * Math.cos(a), y + 2 * Math.sin(a), sh(c, -.3));
      }
    },
    feather(g) {
      const vane = cut(join(ell(18.6, 12.4, 13, 5.8, -.8), ell(13, 19, 8, 4.4, -.8)), join(poly([[16, 10], [8, 9], [14, 13]]), poly([[24, 15], [30, 20], [21, 18]])));
      fill(g, vane, '#f2f2f8');
      for (const [x, y] of [[12, 19], [16, 15], [20, 11], [24, 7]]) g.line(x, y, x - 4, y - 2, '#c4c4d4').line(x + 1, y + 1, x + 3, y + 5, '#c4c4d4');
      g.line(3, 29, 27, 4, '#8e8ea4').line(4, 29, 9, 24, '#d8d0b8', 2);
    },
    string(g) {
      const w = () => 2.3;
      fill(g, join(arc([4, 28], [6, 12], [17, 11], w), arc([17, 11], [28, 11], [24, 20], w), arc([24, 20], [18, 28], [12, 22], w), arc([12, 22], [8, 14], [18, 7], w), arc([18, 7], [24, 2], [29, 6], w)), '#e4e4ee');
    },
    gunpowder: g => pile(g, '#62626e', 61, [[6, 27], [26, 26]]),
    bone_meal: g => pile(g, '#e8e4d0', 62, [[5, 27], [27, 27]]),
    arrow(g) {
      fill(g, bar(6, 26, 24, 8, 2.6), '#9a7a4a');
      fill(g, poly([[3, 21], [8, 20], [11, 23], [7, 25.4]]), '#f0f0f4'); fill(g, poly([[11, 29], [12, 24], [9, 21], [6.6, 25]]), '#d4d4e0');
      fill(g, poly([[20.6, 4.6], [30.6, 1.4], [27.4, 11.4], [24.6, 7.4]]), '#c4cad4');
      g.line(25, 7, 29, 3, '#ffffff').line(4, 22, 8, 24, '#b0b0c0');
    },
    bow(g) {
      g.line(10, 2, 10, 29, '#e4e4ea');
      fill(g, arc([9.6, 2], [33, 16], [9.6, 30], t => 2.6 + 1.8 * Math.sin(Math.PI * t)), HAFT);
      fill(g, box(19, 12.2, 4.6, 8), '#5e3416');
      for (let y = 13; y < 20; y += 2) g.line(19, y, 23, y + 1, '#d09a58');
      for (const y of [1, 29]) g.r(9, y, 3, 2, '#4e2c12');
    },
    bucket: g => bucket(g), water_bucket: g => bucket(g, '#3a78e8'), lava_bucket: g => bucket(g, '#f87414'), milk_bucket: g => bucket(g, '#f8f8fc'),
    lighter(g) {
      const ring = cut(cut(ell(10.6, 19.4, 9, 10), ell(10.6, 19.4, 4.6, 5.6)), poly([[10, 17], [24, 8], [24, 27]]));
      fill(g, ring, STEEL);
      fill(g, bar(3.4, 14.4, 3.4, 24.4, 3.6), '#767c8a');
      fill(g, poly([[16.4, 17], [23, 10.6], [30, 15.4], [28.4, 25], [20.4, 27]]), '#45454f');
      g.line(20, 17, 23, 12, '#9a9aae').line(23, 12, 28, 16, '#76768a').line(21, 25, 27, 23, '#24242c').line(20, 17, 24, 20, '#2c2c36').line(24, 20, 28, 16, '#5c5c6c');
      for (const [x, y, c] of [[16, 11, '#ff9a2a'], [13, 7, '#ffd04a'], [18, 7, '#fff0a0'], [20, 3, '#ffb02a'], [10, 8, '#ff7a1a'], [15, 3, '#ff9a2a']]) g.r(x, y, 2, 2, c);
      sparkle(g, 16, 14, '#fff6c0');
    },
    leather(g) {
      const hide = poly([[5, 3], [11, 6.6], [16, 4.6], [21, 6.6], [27, 3], [29, 9], [25.6, 13], [27, 20], [30, 27.6], [23, 25.6], [16, 29], [9, 25.6], [2, 27.6], [5, 20], [6.4, 13], [3, 9]]);
      fill(g, hide, '#a86e3a');
      fill(g, shrink(hide, 4), '#bc8448', { shadow: false });
      for (let x = 11; x < 23; x += 3) g.r(x, 10, 2, 1, '#ecd2a0').r(x, 22, 2, 1, '#ecd2a0');
      for (let y = 13; y < 21; y += 3) g.r(9, y, 1, 2, '#ecd2a0').r(22, y, 1, 2, '#ecd2a0');
      speckle(g, hide, 41, 14, ['#8a5428', '#cc9860']);
    },
    rotten_flesh(g) {
      const m = poly([[6, 7], [14, 5], [21, 8], [26, 14], [22, 18], [24, 22], [17, 26], [10, 23], [11, 19], [5, 15]]);
      fill(g, bar(19, 19, 27, 27, 3), BONE); fill(g, disc(28, 26, 2.1), BONE); fill(g, disc(26, 28, 2.1), BONE);
      fill(g, m, '#6e7e38');
      for (const [x, y, rx, ry] of [[11, 11, 3, 2.2], [19, 13, 2.4, 2.6], [15, 20, 3.4, 2.4]]) fill(g, ell(x, y, rx, ry, .4), '#8e3a30', { shadow: false });
      speckle(g, m, 43, 22, ['#a4b458', '#40501c', '#c4645a']);
    },
    bone(g) {
      fill(g, bar(9, 23, 23, 9, 4.6), BONE);
      for (const [x, y] of [[5.6, 22.8], [9.2, 26.4], [22.8, 5.6], [26.4, 9.2]]) fill(g, disc(x, y, 3.4), BONE, { shadow: false });
      g.line(11, 22, 21, 12, '#fffcf0').line(12, 23, 22, 13, '#c4bca0');
      dots(g, [[5, 22], [22, 5]], '#ffffff');
    },
    egg(g) {
      const m = mask((x, y) => { const v = (y - 17) / 12, w = 9.6 - (v < 0 ? -v * 2.4 : 0), u = (x - 16) / w; return u * u + v * v <= 1; });
      fill(g, m, '#f0e4c4');
      speckle(g, m, 47, 18, ['#c4a870', '#dcc898']);
      g.r(12, 9, 2, 3, '#ffffff').p(14, 8, '#ffffff').p(11, 12, '#fffaf0');
    },
    fried_egg(g) {
      fill(g, join(ell(16, 17, 13, 9.6, -.2), disc(8, 13, 5), disc(23, 21, 6), disc(21, 11, 5)), '#f6f2e6');
      fill(g, disc(15.6, 16, 6.2), '#f4a818');
      fill(g, disc(15, 15.4, 4.4), '#ffca38', { shadow: false });
      g.r(12, 12, 2, 2, '#fff4b0').p(14, 12, '#fff4b0');
      dots(g, [[5, 14], [27, 21], [24, 9], [9, 23]], '#d8ccA0');
    },
    bandage(g) {
      fill(g, box(9, 8, 19, 16), '#efe4bc');
      for (const x of [13, 18, 23]) g.line(x, 9, x - 2, 22, '#cfc296').line(x + 1, 9, x - 1, 22, '#fffaE0');
      fill(g, ell(9, 16, 5, 8), '#fbf4d8');
      fill(g, ell(9, 16, 2.6, 4.6), '#d8cc9c', { flat: true, shadow: false }); fill(g, ell(9, 16, 1.2, 2), '#a89c70', { flat: true, shadow: false });
      g.r(19, 11, 4, 10, '#d03030').r(16, 14, 10, 4, '#d03030').r(19, 11, 4, 1, '#f46a5a').r(16, 17, 3, 1, '#8a1818').r(23, 17, 3, 1, '#8a1818').r(19, 20, 4, 1, '#8a1818');
    },
    shark_tooth(g) {
      fill(g, poly([[5, 3], [12, 5], [16, 4], [20, 5], [27, 3], [26, 11], [16, 9], [6, 11]]), '#c4b088');
      const crown = poly([[6.4, 10], [16, 8.4], [25.6, 10], [21, 19], [16.6, 30.4], [12.4, 20]]);
      fill(g, crown, '#f4f0e2');
      for (let y = 12; y < 27; y += 3) { const t = (y - 10) / 20; g.p(7 + t * 9, y, '#b8ac94').p(25 - t * 8.4, y, '#b8ac94'); }
      g.line(13, 12, 16, 26, '#ffffff').line(19, 12, 18, 21, '#d4ccb4');
      dots(g, [[9, 6], [22, 6], [16, 6]], '#8a7450');
    },
    ember_core(g) {
      fill(g, disc(16, 16, 12.6), '#d8500e');
      fill(g, disc(16, 16, 9), '#ff9418', { shadow: false });
      fill(g, disc(15.6, 15.6, 5.4), '#ffd850', { shadow: false });
      fill(g, disc(15.2, 15.2, 2.6), '#fff8d0', { shadow: false });
      for (const pts of [[[2.6, 14], [8, 4.6], [13, 7], [9, 10], [8, 14]], [[29.6, 18], [24, 27.6], [19, 25], [23, 22], [24, 18]], [[21, 3.6], [27, 8], [23, 11], [21, 8]], [[6, 23], [11, 28.6], [12, 23], [9, 21]]]) fill(g, poly(pts), '#3c1c12');
      dots(g, [[16, 3], [28, 12], [4, 19], [15, 29]], '#ffd850');
    },
    scorched_chitin(g) {
      const shell = ell(16, 16.5, 13.6, 10.6, -.45);
      fill(g, shell, '#3a241a');
      fill(g, clip(ell(12, 13, 9, 5.6, -.45), shrink(shell)), '#4c3222', { shadow: false });
      for (const [x0, y0, x1, y1] of [[7, 22, 13, 17], [13, 17, 17, 19], [13, 17, 16, 9], [17, 19, 25, 16], [16, 9, 22, 8]]) g.line(x0, y0 + 1, x1, y1 + 1, '#8a2a06').line(x0, y0, x1, y1, '#ff8a1a');
      dots(g, [[13, 17], [17, 19]], '#ffd860');
      dots(g, [[8, 15], [9, 13], [11, 11], [20, 12]], '#8a6448');
    },
    bat_wing(g) {
      const wing = poly([[2.4, 5], [13, 3.6], [30, 8], [28, 16], [24.4, 13.4], [23, 22], [18.6, 18], [16, 27], [12, 21], [6.4, 26], [5, 16]]);
      fill(g, wing, '#644e78');
      for (const [x, y] of [[29, 9], [23, 21], [16, 26], [7, 25]]) g.line(4, 6, x, y, '#2c1c3a', 2);
      g.line(4, 5, 13, 4, '#9a84b0').line(13, 4, 28, 8, '#9a84b0');
      fill(g, disc(4, 6, 2.2), '#8a6c9c');
      dots(g, [[3, 2], [3, 3]], '#e8e0d0');
    },
    void_pearl(g) {
      fill(g, disc(16, 16, 12.6), '#3c0e66');
      fill(g, disc(15, 15, 8.6), '#6a22a8', { shadow: false });
      for (let t = 0; t < 1; t += .012) { const a = t * 8.4, r = 1 + t * 8; g.p(16 + Math.cos(a) * r, 16 + Math.sin(a) * r, t < .5 ? '#d884ff' : '#9a40d8'); }
      g.r(9, 8, 3, 3, '#f4d8ff').p(12, 7, '#d8a8ff').p(8, 11, '#d8a8ff');
      dots(g, [[22, 22], [23, 21]], '#c060ff');
    },
    yeti_fur(g) {
      fill(g, poly([[16, 2], [19, 7], [25, 4.6], [24.6, 11], [30.6, 12.6], [26.6, 17], [30, 23], [24.4, 23], [25, 30], [19.6, 25.6], [16, 31], [12.4, 25.6], [7, 30], [7.6, 23], [2, 23], [5.4, 17], [1.4, 12.6], [7.4, 11], [7, 4.6], [13, 7]]), '#dceaf4');
      fill(g, ell(15, 15, 8, 8.6), '#f6fbff', { shadow: false });
      for (const [x0, y0, x1, y1] of [[11, 12, 6, 7], [20, 12, 24, 8], [10, 18, 5, 21], [21, 18, 27, 21], [13, 21, 9, 27], [19, 21, 22, 27], [16, 11, 16, 5], [16, 22, 16, 28]]) g.line(x0, y0, x1, y1, '#9ab8d0').line(x0 + 1, y0, x1 + 1, y1, '#ffffff');
    },
    gator_scale(g) {
      for (const [x, y, c] of [[9.6, 8, '#6f8e3a'], [22.4, 8, '#64842f'], [16, 15, '#587a2c'], [9.6, 21.6, '#4a6a26'], [22.4, 21.6, '#3f5e22']]) {
        fill(g, poly([[x - 7, y - 5], [x + 7, y - 5], [x + 7, y + 1], [x + 3.6, y + 6], [x, y + 8], [x - 3.6, y + 6], [x - 7, y + 1]]), c);
        fill(g, poly([[x - 1.6, y - 3.6], [x + 1.6, y - 3.6], [x + 1, y + 4], [x, y + 5.4], [x - 1, y + 4]]), sh(c, .3), { shadow: false });
        g.line(x - 5, y - 4, x + 4, y - 4, sh(c, .5)).p(x - 4, y, sh(c, -.4)).p(x + 4, y, sh(c, -.4));
      }
    },
    vulture_feather(g) {
      const vane = cut(join(ell(18.6, 12.4, 13, 5.8, -.8), ell(13, 19, 8, 4.4, -.8)), poly([[16, 10], [8, 9], [14, 13]]));
      fill(g, vane, '#4e3866');
      each(clip(vane, poly([[20, 0], [32, 0], [32, 14]])), (x, y) => g.p(x, y, x + y < 34 ? '#c03460' : '#9a2448'));
      for (const [x, y] of [[12, 19], [16, 15], [20, 11]]) g.line(x, y, x - 4, y - 2, '#2e2040').line(x + 1, y + 1, x + 3, y + 5, '#2e2040');
      g.line(3, 29, 27, 4, '#f0e8d4').line(4, 29, 9, 24, '#d4c8a0', 2);
    },
    sushi(g) {
      for (const [x, y, c] of [[11, 12, '#f4805c'], [21, 21, '#6cb448']]) {
        fill(g, disc(x, y, 9), '#1e3a26');
        fill(g, disc(x, y, 6.8), '#f4f2ea', { shadow: false });
        speckle(g, disc(x, y, 6.8), x, 16, ['#ffffff', '#d4d0c0']);
        fill(g, disc(x, y, 3.2), c, { shadow: false });
        g.p(x - 2, y - 2, sh(c, .6));
      }
    },
    banana(g) {
      for (const [a, b, c, col] of [[[9, 4], [13, 19], [29, 18], '#e8bc20'], [[4, 8], [6, 27], [27, 25], '#fbda38']]) {
        fill(g, arc(a, b, c, t => 2.2 + 6.4 * Math.sin(Math.PI * (t * .86 + .07))), col);
        for (let t = .12; t < .86; t += .03) { const [x, y] = bez(a, b, c, t); g.p(x + 1, y - 1, sh(col, .5)); }
        g.r(a[0] - 1, a[1] - 2, 3, 3, '#7a6a18').r(c[0], c[1] - 1, 2, 2, '#4a3408');
      }
    },
    melon_slice(g) {
      const half = box(0, 7, 32, 25);
      for (const [r, c] of [[15.4, '#2c7422'], [13.6, '#8ccc54'], [12.2, '#f4f0d0'], [11, '#ec424c']]) fill(g, clip(disc(16, 9, r), half), c, { shadow: false });
      for (const [x, y] of [[9, 11], [15, 12], [22, 11], [12, 16], [19, 16]]) g.r(x, y, 2, 2, '#2a1014').p(x, y, '#6a3a40');
      g.r(6, 8, 20, 1, '#ff8a90');
    },
    cocoa_beans(g) {
      for (const [x, y, a] of [[10, 11, .7], [22, 14, -.5], [14, 23, .2]]) {
        fill(g, ell(x, y, 7, 5, a), '#80421c');
        g.line(x - 5 * Math.cos(a), y - 5 * Math.sin(a), x + 5 * Math.cos(a), y + 5 * Math.sin(a), '#48200a');
        g.p(x - 3, y - 2, '#c47c40').p(x - 2, y - 3, '#c47c40').p(x - 1, y - 3, '#c47c40');
      }
    }
  };
  function frogLeg(g, col) {
    fill(g, ell(10.6, 10.6, 8.4, 6.4, .75), col);
    fill(g, bar(14, 15, 24, 12.6, 5.6, 3.6), col);
    fill(g, bar(24, 13, 19, 23, 4, 2.8), col);
    fill(g, join(bar(19, 23, 29, 25.6, 2.6, 1.8), bar(19, 23, 26, 29.4, 2.6, 1.8), bar(19, 23, 19.6, 30, 2.6, 1.8), poly([[19, 22.6], [28, 25.6], [26, 28.6], [20, 29]])), mul(col, .88));
    g.line(6, 8, 10, 6, sh(col, .5)).line(15, 13, 21, 12, sh(col, .5));
    speckle(g, ell(10.6, 10.6, 8.4, 6.4, .75), 53, 9, [sh(col, -.3), sh(col, .3)]);
  }
  function cattail(g, col, roasted) {
    fill(g, bar(5, 30, 18, 15, 2.6), '#6a9a38');
    fill(g, arc([9, 27], [10, 15], [3, 9], t => 3.2 - 2.6 * t), '#7aaa40');
    fill(g, bar(17.6, 15.6, 25, 7, 8.6), col);
    fill(g, bar(26.4, 5.4, 29.4, 2, 2), '#c4ae6c');
    g.line(16, 13, 22, 6, sh(col, .4)).line(22, 17, 27, 11, sh(col, -.4));
    if (roasted) { for (const [x0, y0] of [[17, 12], [20, 9], [22, 15]]) g.line(x0, y0, x0 + 3, y0 + 3, '#3a1c08'); dots(g, [[19, 13], [23, 9], [21, 16]], '#f4cc70'); }
    else speckle(g, bar(17.6, 15.6, 25, 7, 8.6), 59, 10, ['#9a6434', '#3e2410']);
  }
  function apple(g, col, gold) {
    fill(g, join(disc(11.6, 18, 9.4), disc(20.4, 18, 9.4), ell(16, 20, 10, 9.6)), col);
    g.line(13, 9, 16, 11, sh(col, -.4)).line(16, 11, 19, 9, sh(col, -.4));
    fill(g, bar(16, 10.4, 17.6, 3, 2.2), '#6e4820');
    fill(g, ell(22.4, 6, 5.4, 3, -.55), gold ? '#a4d43c' : '#4cac38');
    g.line(19, 8, 25, 4, gold ? '#e4f48c' : '#a0e070');
    g.r(8, 15, 2, 5, sh(col, .75)).r(9, 13, 3, 2, sh(col, .75)).p(12, 12, sh(col, .75));
    dots(g, [[24, 22], [23, 24], [21, 26]], sh(col, -.3));
    if (gold) { sparkle(g, 4, 6, '#fff6a0'); sparkle(g, 27, 15, '#fff6a0'); sparkle(g, 8, 28, '#fff6a0'); }
  }

  function icon(g, k, it) {
    if (it.egg) return spawnEgg(g, k, it);
    if (it.armor) {
      ARMOR[it.armor](g, it.set, ASET[it.set] || ASET.iron);
      if (it.set === 'gator') each(shrink(mask((x, y) => g.has(x - .5, y - .5))), (x, y) => { if (((x + (y >> 2 & 1) * 2) & 3) === 0 && y & 2) g.p(x, y, ASET.gator.d); });
      return;
    }
    if (TOOLS[it.tool]) return TOOLS[it.tool](g, it.col, k.startsWith('wood_') ? '#5e3c18' : k.startsWith('stone_') ? '#5c5e6c' : BRASS);
    if (it.door) return doorIcon(g, it.wood);
    if (it.bed) return bedIcon(g, it.col);
    if (it.boat) return boat(g, it.col);
    if (it.potion) return potion(g, it.col);
    if (it.call) return horn(g, it.col);
    if (it.shape === 'gem') return k.endsWith('slime_ball') ? slimeBall(g, it.col) : (CUTS[k] || brilliant)(g, it.col);
    if (it.shape === 'ingot') return ingot(g, it.col);
    if (it.shape === 'meat') return meat(g, k, it.col);
    const special = VOID[k] || MISC[k];
    if (special) return special(g, it);
    fill(g, box(6, 6, 20, 20), '#ff00ff'); g.r(6, 6, 10, 10, '#000000').r(16, 16, 10, 10, '#000000');      // no art for this item
  }

  return {
    compass,
    draw(g2, k, it) {
      if (k === 'void_compass') return compass(g2);
      const g = new Pix();
      icon(g, k, it);
      outline(g);
      g2.drawImage(g.canvas(), 0, 0);
    }
  };
})();

function makeTextures() {
  ARTX.paint();                                // every block texture (see the art section above)
  const n = TEX[B.WATER].width;
  TEX_GREY = cv(n, n);      // the same water texture with the colour taken out
  { const g = TEX_GREY.getContext('2d'); g.drawImage(TEX[B.WATER], 0, 0); const im = g.getImageData(0, 0, n, n), d = im.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(255, d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 + 30);
    g.putImageData(im, 0, 0); }
  TEX_BACK = ARTX.backWall();                  // cave back wall
  ARTX.crackStages().forEach((c, i) => CRACK[i] = c);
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
