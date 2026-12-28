/* Blockland - world.js
   Game state, sound, world generation, fluids, line of sight, lighting, inventory, entity physics.
   Classic script: shares one global scope with the other game scripts.
   Load order in index.html: assets.js, world.js, entities.js, main.js */
'use strict';

/* =====================================================================
   GAME STATE
   ===================================================================== */
const canvas = $('#game');
let ctx = canvas.getContext('2d', { alpha: false });      // let: sprite caching swaps it briefly
let cw = 800, ch = 600, T = 36, dpr = 1;
const G = { state: 'menu', paused: true, time: DAY_LEN * 0.03, seed: 1, invOpen: false, lightDirty: true, uiDirty: true,
  near: { table: false, furnace: false }, spawnT: 2, pigT: 3, saveT: 0, stationT: 0, infoT: 0, menuMode: 'start', msgT: 0, fps: 60,
  ext: 0, fw: 0, fl: 0, plantT: 0, bedSpawn: null, fade: 0, lay: 2,
  fishKills: 0, sharkDue: 0, gatorDue: 0, snowT: 0, yetiDue: 0, swampT: 0, oceanT: 0, ashT: 0, impDue: 0, desertT: 0, vultDue: 0, huntFrom: null, huntT: 0, creative: false };   // lay = biome layout version (1 = original seven strips, 2 = adds the swamp, 3 = ocean, 4 = repeating)
const BR = {      // dm0 = night sky light, gam = shadow curve, min = darkest level, tint = shadow colour, lift = raise all shadows smoothly
  dark: { name: 'Dark', dm0: .08, gam: 1.7, min: .01, tint: [1, 2, 8], sky: [2, 3, 10, 7, 10, 24] },
  normal: { name: 'Normal', dm0: .2, gam: 1.35, min: .045, tint: [8, 12, 30], sky: [6, 8, 24, 18, 24, 50] },
  bright: { name: 'Bright', dm0: .28, gam: 1.15, min: .09, tint: [8, 12, 30], sky: [9, 12, 32, 24, 32, 64] } };
G.bright = 'normal'; G.keepInv = false; G.chest = null; G.chestIdx = null; G.station = null;
const SET_KEY = 'blockland_settings';
function loadSettings() { try { const d = JSON.parse(localStorage.getItem(SET_KEY) || '{}'); if (BR[d.bright]) G.bright = d.bright; G.keepInv = !!d.keep; } catch (e) { /* ignore */ } }
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify({ bright: G.bright, keep: G.keepInv })); } catch (e) { /* ignore */ } }
function setSwitch(id, on) { const b = $(id); b.textContent = on ? 'On' : 'Off'; b.classList.toggle('on', on); }
function syncSettingsUI() { for (const b of document.querySelectorAll('.seg button')) b.classList.toggle('on', b.dataset.b === G.bright); setSwitch('#btnKeep', G.keepInv); }
let world = null, surfY = null, spawnPt = { x: W / 2, y: 30 };
let dayf = 1, sunH = 1, phase = 0.03;
const inv = new Array(36).fill(null), armor = new Array(4).fill(null), chests = new Map();
const ARMOR_CAUSE = { zombie: 1, arrow: 1, explosion: 1, spider: 1, vulture: 1, beetle: 1, alligator: 1, shark: 1, imp: 1, mob: 1, yeti: 1, hazard: 1, magma: 1, pvp: 1 };
function armorRed() { let d = 0; for (const a of armor) if (a) d += ITEMS[a.k].def; return Math.min(.85, d * .024); }
let cursorStack = null;
const mobs = [], items = [], parts = [], arrows = [], tnts = [], boats = [];
const cam = { x: 0, y: 0 };
const K = { left: false, right: false, jump: false, up: false, down: false, sprint: false };
const mouse = { x: 0, y: 0, l: false, r: false };
let p = { ladderCd: 0, x: 0, y: 0, w: .6, h: 1.8, vx: 0, vy: 0, face: 1, onGround: false, hitX: false, hp: 20, food: 20, sat: 5, exh: 0, air: 10,
  inv: 0, hurtT: 0, atk: 0, swing: 0, fallFrom: 0, regen: 0, starve: 0, walk: 0, sel: 0, mine: null, placeCd: 0, lavaT: 0, drownT: 0, headWater: false, bowT: 0, boat: null, jumpPrev: false,
  fx: {}, burnT: 0, poisonT: 0, exhSeen: 0 };      // fx: active status effects, id -> seconds left (see EFFECTS in assets.js)

const skyL = new Uint8Array(W * H), blkL = new Uint8Array(W * H);
const LIGHT_WIN = 1152;                     // light is only computed for a window of columns around the player (the world is far too wide to relight all at once)
const LQ = new Int32Array(LIGHT_WIN * H * 4);
let LX0 = 0, LX1 = LIGHT_WIN;
const flv = new Uint8Array(W * H);            // fluid level: 8 = source, 1..7 = flowing
const actW = new Set(), actL = new Set();     // active fluid cells
const plants = new Set();                     // indices of crops / saplings

function getB(x, y) { if (x < 0 || x >= W || y >= H) return 17; if (y < 0) return 0; return world[y * W + x]; }
function solidAt(x, y) { return SOLID[getB(x, y)] === 1; }
function wake(x, y) {
  for (let k = 0; k < 5; k++) {
    const nx = x + (k === 1 ? 1 : k === 2 ? -1 : 0), ny = y + (k === 3 ? 1 : k === 4 ? -1 : 0);
    if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
    const i = ny * W + nx, id = world[i];
    if (id === B.WATER) actW.add(i); else if (id === B.LAVA) actL.add(i);
  }
}
function setB(x, y, id) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = y * W + x, old = world[i];
  if (old === id) return;
  world[i] = id;
  if (FLUID[id]) flv[i] = 8; else flv[i] = 0;
  NET.mark(i);
  vgTrack(i, id);
  if (PLANT[id]) plants.add(i);
  if (OPQ[old] !== OPQ[id] || LIGHTV[old] !== LIGHTV[id]) G.lightDirty = true;
  wake(x, y);
}
function setFluid(x, y, id, lv) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  setB(x, y, id); flv[y * W + x] = lv; NET.mark(y * W + x); wake(x, y);
}
function deepWater(x, y) {
  if (WET[getB(x, y)]) return true;
  if (getB(x, y) !== B.WATER) return false;
  return flv[y * W + x] >= 5 || getB(x, y - 1) === B.WATER;
}

/* =====================================================================
   SOUND
   ===================================================================== */
let AC = null, muted = false;
function ac() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, d, type, v, f2) {
  if (muted) return; const a = ac(); if (!a) return;
  try {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v || .05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d);
  } catch (e) { /* ignore */ }
}
function noiseBurst(d, v, fr) {
  if (muted) return; const a = ac(); if (!a) return;
  try {
    const n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = fr; g.gain.value = v;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  } catch (e) { /* ignore */ }
}
function horn(f) { tone(f, .42, 'sawtooth', .08, f * 1.04); tone(f * 1.5, .42, 'triangle', .07, f * 1.56); }
const SFX = {
  hit: () => tone(140 + rand() * 30, .06, 'square', .035),
  brk: () => noiseBurst(.14, .14, 1600),
  place: () => tone(230, .07, 'triangle', .07, 130),
  hurt: () => tone(230, .22, 'sawtooth', .08, 90),
  pickup: () => tone(640, .08, 'sine', .05, 980),
  eat: () => { tone(300, .05, 'square', .04); setTimeout(() => tone(260, .05, 'square', .04), 90); },
  craft: () => tone(520, .13, 'triangle', .07, 800),
  oink: () => tone(260, .14, 'square', .04, 180),
  cluck: () => tone(700, .08, 'square', .03, 520),
  groan: () => tone(110, .3, 'sawtooth', .05, 70),
  die: () => tone(220, .9, 'sawtooth', .1, 40),
  shoot: () => tone(520, .12, 'triangle', .05, 220),
  hiss: () => noiseBurst(.45, .05, 5000),
  boom: () => { noiseBurst(.7, .3, 600); tone(90, .6, 'sawtooth', .1, 30); },
  splash: () => noiseBurst(.18, .07, 900),
  // boss calls: a horn blast, then the answer of whatever was called
  callGator: () => { horn(196); setTimeout(() => { tone(85, .9, 'sawtooth', .14, 38); noiseBurst(.7, .09, 450); }, 450); },
  callShark: () => { horn(220); setTimeout(() => { tone(70, .35, 'triangle', .2, 55); noiseBurst(.5, .1, 700); }, 450); setTimeout(() => tone(78, .6, 'triangle', .2, 50), 850); },
  callVulture: () => { horn(262); setTimeout(() => tone(1250, .35, 'sawtooth', .07, 620), 450); setTimeout(() => { tone(1100, .55, 'sawtooth', .07, 380); noiseBurst(.3, .05, 3500); }, 750); },
  callYeti: () => { horn(147); setTimeout(() => { tone(180, 1.2, 'sawtooth', .13, 60); tone(123, 1.2, 'square', .06, 48); noiseBurst(.9, .1, 800); }, 450); },
  callImp: () => { horn(294); setTimeout(() => { tone(160, .7, 'square', .07, 960); noiseBurst(.8, .12, 2400); }, 450); },
};

/* =====================================================================
   WORLD GENERATION
   ===================================================================== */
function makeTree(x, s, th, get, put, lg, lf) {
  const top = s - th;
  for (let i = 1; i <= th; i++) put(x, s - i, lg || B.LOG);
  for (let dy = -2; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) === 2 && (dy === -2 || dy === 1)) continue;
    if (dy === -2 && Math.abs(dx) > 1) continue;
    const lx = x + dx, ly = top + dy;
    if (lx >= 0 && lx < W && ly >= 0 && get(lx, ly) === 0) put(lx, ly, lf || B.LEAVES);
  }
}
function makeSwampTree(x, s, th, get, put) {     // mangrove-ish: root stubs, tall trunk, wide flat canopy
  const top = s - th;
  for (let i = 1; i <= th; i++) put(x, s - i, B.SWAMP_LOG);
  for (const dx of [-1, 1]) { const g0 = get(x + dx, s); if (g0 !== 0 && g0 !== B.WATER && get(x + dx, s - 1) === 0) put(x + dx, s - 1, B.SWAMP_LOG); }
  for (let dy = -2; dy <= 0; dy++) for (let dx = -3; dx <= 3; dx++) {
    if (Math.abs(dx) === 3 && dy !== -1) continue;
    if (dy === -2 && Math.abs(dx) > 2) continue;
    const lx = x + dx, ly = top + dy;
    if (lx >= 0 && lx < W && ly >= 0 && get(lx, ly) === 0) put(lx, ly, B.SWAMP_LEAVES);
  }
}
function growTree(x, gy) {
  const th = 4 + (rand() * 3 | 0);
  for (let i = 2; i <= th + 1; i++) if (SOLID[getB(x, gy - i)]) return false;
  setB(x, gy - 1, 0);
  makeTree(x, gy, th, getB, setB);
  return true;
}

// a small mushroom (on the soil block at gy) grows into a giant one: a 4-tall stem with a cap on top, same shape as the ones in the mushroom biome
function growMushroom(x, gy, red) {
  const cells = [];
  for (let i = 1; i <= 4; i++) cells.push([x, gy - i, B.MUSH_STEM]);
  const cap = red ? B.RED_CAP : B.BROWN_CAP;
  for (let dx = -2; dx <= 2; dx++) { cells.push([x + dx, gy - 5, cap]); if (Math.abs(dx) < 2) cells.push([x + dx, gy - 6, cap]); }
  for (const [cx, cy] of cells) { const b = getB(cx, cy); if (b !== 0 && !(cx === x && cy === gy - 1)) return false; }
  for (const [cx, cy, id] of cells) setB(cx, cy, id);
  return true;
}

// the world is a row of equal-width biome strips. Worlds saved before the swamp existed keep layout 1 so their terrain still matches.
const BIOME_LAYOUTS = {
  1: ['snow', 'mushroom', 'desert', 'forest', 'jungle', 'ash', 'snow'],
  2: ['snow', 'mushroom', 'desert', 'forest', 'swamp', 'jungle', 'ash', 'snow'],
  3: ['snow', 'mushroom', 'desert', 'ocean', 'forest', 'swamp', 'jungle', 'ash', 'snow'] };      // 4 = repeating, see CYCLE below
const SURF = { forest: B.GRASS, snow: B.SNOW_GRASS, desert: B.SAND, jungle: B.JUNGLE_GRASS, mushroom: B.MYCELIUM, ash: B.BASALT, swamp: B.SWAMP_GRASS, ocean: B.SAND };
// Layout 4 (new worlds): the biomes repeat five times across the world, with snow at both ends.
// A widened older world (G.ext = its old width) keeps its own strips up to there, then the same biomes repeat after them.
const CYCLE = ['snow', 'mushroom', 'desert', 'ocean', 'forest', 'swamp', 'jungle', 'ash'], REPEATS = 5, NEW_STRIP = 640;
function stripIndex(x) {
  if (G.ext) {
    const L = BIOME_LAYOUTS[G.lay] || BIOME_LAYOUTS[2];
    return x < G.ext ? Math.max(0, Math.floor(x / (G.ext / L.length))) : L.length + Math.floor((Math.min(x, W - 1) - G.ext) / NEW_STRIP);
  }
  const n = G.lay >= 4 ? CYCLE.length * REPEATS + 1 : (BIOME_LAYOUTS[G.lay] || BIOME_LAYOUTS[2]).length;
  return clamp(Math.floor(x / (W / n)), 0, n - 1);
}
function strip(k) {      // { name, a, b } of the k-th biome strip
  const L = BIOME_LAYOUTS[G.lay] || BIOME_LAYOUTS[2];
  if (G.ext) {
    if (k < L.length) { const w = G.ext / L.length; return { name: L[k], a: k * w, b: (k + 1) * w }; }
    const j = k - L.length, a = G.ext + j * NEW_STRIP;      // the old world ends in snow, so carry on from the mushrooms
    return { name: CYCLE[(j + 1) % CYCLE.length], a, b: Math.min(W, a + NEW_STRIP) };
  }
  if (G.lay >= 4) { const w = W / (CYCLE.length * REPEATS + 1); return { name: CYCLE[k % CYCLE.length], a: k * w, b: (k + 1) * w }; }
  const w = W / L.length; return { name: L[k], a: k * w, b: (k + 1) * w };
}
function biomeAt(x) {
  return strip(stripIndex(x + (vnoise1(x / 9, G.seed + 91) - .5) * 14)).name;
}
function nearStrips(x, name) {      // the strips of one biome at or beside column x
  const k = stripIndex(x), out = [];
  for (let i = Math.max(0, k - 1); i <= k + 1; i++) {
    const s = strip(i); if (s.name === name && s.a < W) out.push(s);
  }
  return out;
}
// 0..1: how strongly the swamp pulls the terrain down to sea level at column x (fades in and out over its edges)
function swampW(x) {
  const sm = (lo, hi, v) => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
  let w = 0;
  for (const { a, b } of nearStrips(x, 'swamp')) w = Math.max(w, sm(a - 12, a + 22, x) * (1 - sm(b - 22, b + 12, x)));
  return w;
}

// 0..1: how strongly the ocean pulls the sea floor down, sloping in from its beaches
function oceanW(x) {
  let w = 0;
  for (const { a, b } of nearStrips(x, 'ocean')) { const k = clamp((Math.min(x - a, b - x) + 12) / 90, 0, 1); w = Math.max(w, k * k * (3 - 2 * k)); }
  return w;
}

// Everything underground that depends on depth: caves, ores, lava lakes and cave formations. y0 lets an older, shallower world be extended downwards (see loadGame).
function layerAt(x, y, sd) {
  const abY = ABYSS_Y + Math.round((vnoise1(x / 7, sd + 55) - .5) * 4), dpY = DEEP_Y + Math.round((vnoise1(x / 9, sd + 61) - .5) * 4);
  return y >= abY ? B.ABYSSAL_STONE : y > dpY ? B.DEEPSLATE : B.STONE;
}
function genUnderground(wd, sy, sd, rnd, y0) {
  // caves
  for (let x = 0; x < W; x++) for (let y = Math.max(sy[x] + 5, y0); y < H - 4; y++) {
    const i = y * W + x; if (wd[i] === B.BEDROCK) continue;
    const nn = vnoise2(x / 18, y / 12, sd + 11) * .7 + vnoise2(x / 8, y / 6, sd + 17) * .3;
    if (Math.abs(nn - .5) < .03 || (y > sy[x] + 14 && vnoise2(x / 34, y / 22, sd + 23) > .77)) wd[i] = B.AIR;
  }
  // ores. Layers: 0 = stone, 1 = deepslate, 2 = abyssal stone. An ore may appear in its own layer and every layer below it, and takes that layer's look.
  //   layer 0 (any rock): coal, copper, iron, gold, marble, granite
  //   layer 1 (deepslate and below): sunstone, diamond, ruby, emerald
  //   layer 2 (abyssal only): mythril, voidite
  // Rarity: diamond > ruby > emerald > mythril > voidite (about 50 voidite in a whole world)
  const HOSTL = {}; HOSTL[B.STONE] = 0; HOSTL[B.DEEPSLATE] = 1; HOSTL[B.ABYSSAL_STONE] = 2;
  function vein(id, count, ymin, ymax, size, vary, minLayer) {
    const lo = Math.max(ymin, y0); if (lo >= ymax) return;
    const n = Math.round(count * WORLD_SCALE * (ymax - lo) / (ymax - ymin));      // veins per 1152 columns over the full range; fewer when only part of it is being generated
    for (let i = 0; i < n; i++) {
      let x = rnd() * W | 0, y = lo + (rnd() * (ymax - lo) | 0);
      const sz = vary ? 1 + (rnd() * size | 0) : size;
      for (let k = 0; k < sz; k++) {
        if (x >= 0 && x < W && y >= 0 && y < H) {
          const L = HOSTL[wd[y * W + x]];
          if (L !== undefined && L >= minLayer) wd[y * W + x] = L === 2 ? (ABYSSORE[id] || id) : L === 1 ? (DEEPORE[id] || id) : id;
        }
        x += (rnd() * 3 | 0) - 1; y += (rnd() * 3 | 0) - 1;
      }
    }
  }
  const end = H - 4;
  // [ore, veins per 1152 columns, ymin, ymax, vein size, random size 1..size, lowest layer it may appear in]
  for (const [id, n, lo, hi, size, vary, layer] of [
    [B.MARBLE, 275, 50, end, 34, false, 0], [B.GRANITE, 275, 50, end, 34, false, 0],
    [B.COAL, 2300, 44, end, 9, false, 0], [B.COPPER_ORE, 2200, 44, end, 7, false, 0], [B.IRON, 990, 56, end, 6, false, 0], [B.GOLD_ORE, 500, 70, end, 5, false, 0],
    [B.SUNSTONE_ORE, 80, DEEP_Y, end, 4, false, 1], [B.DIAMOND, 120, DEEP_Y, end, 3, true, 1], [B.RUBY_ORE, 48, DEEP_Y, end, 3, false, 1], [B.EMERALD_ORE, 40, DEEP_Y, end, 2, false, 1],
    [B.MYTHRIL_ORE, MYTHRIL_N, ABYSS_Y - 4, end, 2, false, 2], [B.VOIDITE_ORE, VOIDITE_N, ABYSS_Y - 4, end, 2, false, 2]]) vein(id, n, lo, hi, size, vary, layer);
  // lava lakes deep down, in the lower abyssal layer
  for (let x = 0; x < W; x++) for (let y = Math.max(LAVA_Y, y0); y < H - 1; y++) if (wd[y * W + x] === B.AIR) wd[y * W + x] = B.LAVA;
  // stalactites hang from cave ceilings, stalagmites rise from cave floors (some are two blocks tall); each layer has its own set
  const rock = v => v === B.STONE || v === B.DEEPSLATE || v === B.ABYSSAL_STONE || v === B.GRANITE || v === B.MARBLE;
  const dripFor = (host, y) => DRIP[host === B.ABYSSAL_STONE ? 2 : host === B.DEEPSLATE ? 1 : host === B.STONE ? 0 : y >= ABYSS_Y ? 2 : y > DEEP_Y ? 1 : 0];
  for (let x = 2; x < W - 2; x++) for (let y = Math.max(sy[x] + 6, y0); y < LAVA_Y; y++) {
    const i = y * W + x; if (wd[i] !== B.AIR) continue;
    if (rock(wd[i - W]) && rnd() < .11) {
      const set = dripFor(wd[i - W], y);
      if (wd[i + W] === B.AIR && rnd() < .45) { wd[i] = set.baseC; wd[i + W] = set.tipC; } else wd[i] = set.tipC;
    } else if (rock(wd[i + W]) && rnd() < .11) {
      const set = dripFor(wd[i + W], y);
      if (wd[i - W] === B.AIR && rnd() < .45) { wd[i] = set.baseF; wd[i - W] = set.tipF; } else wd[i] = set.tipF;
    }
  }
}
// Older saves are narrower (and the oldest only 128 rows deep). Their own blocks stay exactly where they were; freshly generated
// land fills the rest. Returns the old area placed in a full-size world, plus finish() which adds the new land afterwards
// (so the old-save upgrades in loadGame only ever touch the old area).
function growWorld(old, ow, oh, oldSurf, sd, lay) {
  genWorld(sd, ow < W ? ow : 0, lay);
  const gen = world, sy = surfY.slice(), wd = new Uint8Array(W * H);
  sy.set(oldSurf.subarray(0, ow));
  const keep = oh < H ? oh - 3 : H;       // a shallow world gets new rock from just above its old bedrock down
  for (let y = 0; y < H; y++) wd.set(y < keep ? old.subarray(y * ow, (y + 1) * ow) : gen.subarray(y * W, y * W + ow), y * W);
  return { wd, sy, finish() { for (let y = 0; y < H; y++) wd.set(gen.subarray(y * W + ow, (y + 1) * W), y * W + ow); } };
}
function growCoral(wd, sy, sd) {      // reef mounds on the sea floor; only ever replaces water
  const r = mulberry32(sd ^ 0xc0a1);
  for (let x = 2; x < W - 2; x++) {
    const s = sy[x], v = vnoise1(x / 7, sd + 83);
    if (biomeAt(x) !== 'ocean' || s < SEA + 5 || v < .52 || !SOLID[wd[s * W + x]]) continue;
    const id = CORALS[hash2(x / 5 | 0, 1, sd) * CORALS.length | 0], n = 1 + Math.min(2, (v - .52) * 7 + r() * .8 | 0);
    for (let k = 1; k <= n && wd[(s - k) * W + x] === B.WATER; k++) wd[(s - k) * W + x] = id;
  }
}
function growScorchedTrees(wd, sy, sd) {      // leafless dead trees on the ash biome's basalt; only ever fills air
  const rnd = mulberry32(sd ^ 0x5c0c);
  const set = (x, y) => { if (wd[y * W + x] === B.AIR) wd[y * W + x] = B.SCORCHED_LOG; };
  for (let x = 5; x < W - 5; x++) {
    const s = sy[x];
    if (biomeAt(x) !== 'ash' || s > SEA || wd[s * W + x] !== B.BASALT || rnd() > .25) continue;
    let clear = wd[(s - 1) * W + x] === B.AIR && wd[(s - 2) * W + x] === B.AIR;
    for (let a = x - 3; a <= x + 3; a++) for (let b = s - 13; b < s - 3; b++) if (wd[b * W + a] !== B.AIR) clear = false;
    if (!clear) continue;
    const th = 6 + (rnd() * 4 | 0);
    for (let i = 1; i <= th; i++) set(x, s - i);
    let side = rnd() < .5 ? -1 : 1;
    for (let h = 3; h < th - 1; h += 2) {      // branches alternate sides, reaching out and up
      let bx = x, by = s - h;
      for (let k = 0, len = 2 + (rnd() * 2 | 0); k < len; k++) { bx += side; set(bx, by); if (k > 0) set(bx, --by); }
      side = -side;
    }
    for (let i = 0; i < 3; i++) set(x - 1, s - th - i);      // forked crown
    for (let i = 0; i < 2; i++) set(x + 1, s - th - i);
    x += 7;
  }
}
function growMagma(wd, sy, sd) {      // ash biome: a thicker basalt layer with large magma veins, shaped like the marble and granite ones
  const rnd = mulberry32(sd ^ 0x3a63);
  for (let x = 0; x < W; x++) if (biomeAt(x) === 'ash') for (let y = sy[x]; y < sy[x] + 18; y++) if (wd[y * W + x] === B.STONE) wd[y * W + x] = B.BASALT;
  for (let x = 0; x < W; x++) {
    if (biomeAt(x) !== 'ash' || rnd() > .07) continue;
    let vx = x, vy = sy[x] + (rnd() * 16 | 0);
    for (let k = 0; k < 40; k++) {
      if (vx >= 0 && vx < W && vy >= sy[vx] && wd[vy * W + vx] === B.BASALT) wd[vy * W + vx] = B.MAGMA;
      vx += (rnd() * 3 | 0) - 1; vy += (rnd() * 3 | 0) - 1;
    }
  }
}
function basaltOres(wd, sy) {      // ores inside the ash basalt layer take the basalt look
  for (let x = 0; x < W; x++) if (biomeAt(x) === 'ash') for (let y = sy[x]; y < sy[x] + 18; y++) { const v = BASALTORE[wd[y * W + x]]; if (v) wd[y * W + x] = v; }
}
function genWorld(sd, ext = 0, oldLay = 4) {      // ext, oldLay: only when widening an older world
  G.seed = sd; G.ext = ext; G.lay = ext ? oldLay : 4;
  const rnd = mulberry32(sd);
  const wd = new Uint8Array(W * H), sy = new Uint8Array(W);
  for (let x = 0; x < W; x++) {
    let h = 42 + (vnoise1(x / 70, sd) - .5) * 30 + (vnoise1(x / 25, sd + 7) - .5) * 11 + (vnoise1(x / 8, sd + 13) - .5) * 3;
    const sw = swampW(x);                    // the swamp is a low, flat basin around sea level: ponds, mud banks and islands of grass
    if (sw > 0) h = lerp(h, SEA + (vnoise1(x / 6, sd + 41) - .5) * 7 + (vnoise1(x / 17, sd + 47) - .5) * 3, sw * .92);
    const oc = oceanW(x);
    if (oc > 0) h = lerp(h, SEA + 18 + (vnoise1(x / 14, sd + 71) - .5) * 10, oc);
    h = clamp(Math.round(h), 20, 70); sy[x] = h;
  }
  for (let x = 0; x < W; x++) {
    const bm = biomeAt(x), s = sy[x], low = s >= SEA - 1, sandy = low && bm !== 'swamp', muddy = low && bm === 'swamp', dirtD = 3 + (rnd() < .5 ? 1 : 0);
    for (let y = s; y < H; y++) {
      const d = y - s; let id;
      if (y === H - 1 || (y === H - 2 && rnd() < .6) || (y === H - 3 && rnd() < .25)) id = B.BEDROCK;
      else if (d === 0) id = sandy ? B.SAND : muddy ? B.MUD : SURF[bm];
      else if (d <= dirtD) id = sandy || bm === 'desert' ? B.SAND : muddy ? B.MUD : bm === 'ash' ? B.BASALT : B.DIRT;
      else if (bm === 'desert' && d < 12) id = B.SANDSTONE;
      else id = layerAt(x, y, sd);
      wd[y * W + x] = id;
    }
    if (s > SEA) for (let y = SEA; y < s; y++) wd[y * W + x] = bm === 'ash' ? B.LAVA : bm === 'snow' && y === SEA ? B.ICE : B.WATER;
  }
  genUnderground(wd, sy, sd, rnd, 0);
  growCoral(wd, sy, sd);
  growScorchedTrees(wd, sy, sd);
  growMagma(wd, sy, sd);
  basaltOres(wd, sy);
  // trees
  const get = (a, b) => wd[b * W + a], put = (a, b, id) => { wd[b * W + a] = id; };
  let x = ext ? ext + 3 : 5;
  while (x < W - 5) {
    const s = sy[x], t = wd[s * W + x], q = rnd(); let gap = 1;
    if (t === B.GRASS && q < .5) { makeTree(x, s, 4 + (rnd() * 3 | 0), get, put); gap = 4 + (rnd() * 5 | 0); }
    else if (t === B.JUNGLE_GRASS && q < .7) { makeTree(x, s, 7 + (rnd() * 5 | 0), get, put, B.JUNGLE_LOG, B.JUNGLE_LEAVES); gap = 4; }
    else if (t === B.SNOW_GRASS && q < .4) {
      for (let i = 3; i <= 8; i++) { const w = i >= 7 ? 0 : i % 2 ? 2 : 1; for (let dx = -w; dx <= w; dx++) put(x + dx, s - i, B.SPRUCE_LEAVES); }
      for (let i = 1; i <= 6; i++) put(x, s - i, B.SPRUCE_LOG);
      gap = 5;
    } else if (t === B.SAND && biomeAt(x) === 'desert' && q < .14) { for (let i = 1; i <= 2 + (q < .07); i++) put(x, s - i, B.CACTUS); gap = 4; }
    else if (t === B.MYCELIUM && q < .4) {
      const cap = q < .2 ? B.RED_CAP : B.BROWN_CAP;
      for (let i = 1; i <= 4; i++) put(x, s - i, B.MUSH_STEM);
      for (let dx = -2; dx <= 2; dx++) { put(x + dx, s - 5, cap); if (Math.abs(dx) < 2) put(x + dx, s - 6, cap); }
      gap = 7;
    } else if (t === B.SWAMP_GRASS && q < .4) { makeSwampTree(x, s, 5 + (rnd() * 3 | 0), get, put); gap = 6 + (rnd() * 4 | 0); }
    else if ((t === B.MUD || t === B.SWAMP_GRASS) && s <= SEA && get(x, s - 1) === 0 && (sy[x - 1] > SEA || sy[x + 1] > SEA ? q < .55 : q < .05)) {
      const hgt = 2 + (q < .2 ? 1 : 0);       // reeds along the water's edge
      for (let i = 1; i < hgt; i++) put(x, s - i, B.REED);
      put(x, s - hgt, B.REED_TOP); gap = 2;
    }
    x += gap;
  }
  world = wd; surfY = sy; decorate(); decorate2();
  // spawn
  let best = -1;
  for (let o = 0; o < W / 2 && best < 0; o++) for (const sgn of [1, -1]) {
    const cx = (W >> 1) + o * sgn;
    if (cx > 8 && cx < W - 8 && wd[sy[cx] * W + cx] === B.GRASS && sy[cx] <= SEA - 2) { best = cx; break; }
  }
  if (best < 0) best = W >> 1;
  // keep the spawn area free of trees so the player never starts inside one
  for (let dx = -3; dx <= 3; dx++) for (let yy = sy[best] - 12; yy < sy[best]; yy++) {
    const id = wd[yy * W + best + dx]; if (id === B.LOG || id === B.LEAVES) wd[yy * W + best + dx] = B.AIR;
  }
  spawnPt = { x: best + .2, y: sy[best] - 2.2 };
  initFluids();
  G.lightDirty = true;
}
function initFluids() {
  flv.fill(0); actW.clear(); actL.clear(); plants.clear(); vgScan();
  for (let i = 0; i < W * H; i++) { const id = world[i]; if (FLUID[id]) flv[i] = 8; else if (PLANT[id]) plants.add(i); }
}

function decorate() {      // snow cover and dead bushes; only fills air
  const r = mulberry32(G.seed ^ 0xdec0);
  for (let x = 0; x < W; x++) {
    const s = surfY[x], i = (s - 1) * W + x, top = world[s * W + x], bm = biomeAt(x);
    if (world[i]) continue;
    if (bm === 'snow' && top === B.SNOW_GRASS) world[i] = SNOWL[0];
    else if (bm === 'desert' && top === B.SAND && r() < .08) world[i] = B.DEAD_BUSH;
  }
}
function decorate2() {      // water plants, palm trees and jungle fruit; only fills air or water
  const r = mulberry32(G.seed ^ 0xf00d), get = (x, y) => world[y * W + x], put = (x, y, id) => { world[y * W + x] = id; };
  let lastPalm = -9;
  for (let x = 4; x < W - 4; x++) {
    const s = surfY[x], bm = biomeAt(x), top = get(x, s);
    if (bm === 'ocean') {
      if (s > SEA + 1 && SOLID[top] && get(x, s - 1) === B.WATER) {
        const q = r();
        if (q < .18) { for (let y = s - 1, n = 2 + r() * 8; n > 0 && y > SEA + 2 && get(x, y) === B.WATER; y--, n--) put(x, y, B.KELP); }
        else if (q < .36) put(x, s - 1, B.SEAWEED);
      } else if (s <= SEA && top === B.SAND && x - lastPalm > 6 && r() < .25) {
        const h = 5 + (r() * 3 | 0), t = s - h;
        let clear = true; for (let y = t; y < s; y++) if (get(x, y)) clear = false;
        if (!clear) continue;
        for (let y = t; y < s; y++) put(x, y, B.PALM_LOG);
        for (const [dx, dy] of [[0,-1],[1,-1],[-1,-1],[2,-1],[-2,-1],[3,0],[-3,0],[1,0],[-1,0],[3,1],[-3,1],[0,-2]]) if (!get(x + dx, t + dy)) put(x + dx, t + dy, B.PALM_LEAVES);
        lastPalm = x;
      }
    } else if (bm === 'jungle') {
      if (top === B.JUNGLE_GRASS && !get(x, s - 1) && r() < .06) put(x, s - 1, B.MELON);
      if (get(x, s - 1) === B.JUNGLE_LOG && r() < .6) { const d = r() < .5 ? -1 : 1, y = s - 3 - (r() * 3 | 0); if (!get(x + d, y) && get(x, y) === B.JUNGLE_LOG) put(x + d, y, B.COCOA_POD); }
      for (let y = s - 15; y < s - 2; y++) if (get(x, y) === B.JUNGLE_LEAVES && !get(x, y + 1) && r() < .12) { put(x, y + 1, B.BANANA_BUNCH); break; }
    }
  }
}
const NOFISH = { snow: 1, mushroom: 1 };
const FISH_MAX = 3;      // fish allowed around one spot; kept low so that water doesn't cause lag
const FAUNA = { forest: ['pig', 'chicken', 'cow', 'sheep'], snow: ['penguin', 'sheep'], desert: ['camel'], jungle: ['frog', 'chicken', 'lizard'], mushroom: ['mooshroom', 'brown_mooshroom', 'mooshroom', 'brown_mooshroom'], swamp: ['frog', 'frog', 'lizard'], ocean: [], ash: [] };
function spawnFauna(x) {
  if (x < 3 || x > W - 4) return;
  const list = FAUNA[biomeAt(x)], s = surfY[x];
  const fishFull = () => mobs.filter(m => m.type === 'fish' && Math.abs(m.x - x) < 60).length >= FISH_MAX;
  if (biomeAt(x) === 'ocean') {      // open water can get a pair; sharks only come from a Shark Call
    if (rand() < .5 && !boxBlocked(x, s - .45, .7, .4)) { spawnMob('crab', x, s - .45); return; }
    if (s - SEA < 5 || fishFull()) return;
    const y = SEA + 1 + rand() * (s - SEA - 3);
    for (let i = 0; i < 2; i++) if (!fishFull() && getB(x + i, Math.floor(y)) === B.WATER) spawnMob('fish', x + i, y);
    return;
  }
  if (s > SEA && getB(x, s - 1) === B.WATER) {
    if (NOFISH[biomeAt(x)] || fishFull()) return;      // lakes, ponds and swamp water get fish
    spawnMob('fish', x + .1, s - .8); return;
  }
  if (!list.length || !SOLID[getB(x, s)] || (getB(x, s - 1) !== 0 && getB(x, s - 1) !== SNOWL[0])) return;
  const t = list[rand() * list.length | 0]; const d = MOBDEF[t];
  if (!boxBlocked(x + .05, s - d.h - .05, d.w, d.h)) spawnMob(t, x + .05, s - d.h - .05);
}
function spawnInitialMobs() {
  mobs.length = 0; arrows.length = 0; tnts.length = 0;
  for (let i = 0; i < 160 * WORLD_SCALE; i++) spawnFauna(6 + (rand() * (W - 12) | 0));
  for (let i = 0; i < 5; i++) spawnBird(Math.floor(p.x + (rand() * 2 - 1) * 30));
  voidRestore();
}
function stepFluid(i) {
  const id = world[i]; if (id !== B.WATER && id !== B.LAVA) return;
  const x = i % W, y = (i / W) | 0, isW = id === B.WATER, loss = isW ? 1 : 2;
  let lv = flv[i];
  // lava touching water turns solid
  if (!isW) {
    const ns = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const n of ns) if (n >= 0 && world[n] === B.WATER) {
      setB(x, y, lv >= 8 ? B.OBSIDIAN : B.COBBLE); SFX.splash();
      for (let k = 0; k < 6; k++) addPart(x + .5, y + .3, (rand() - .5) * 3, -rand() * 3, '#ddd', .6, .12);
      return;
    }
  } else {
    // make sure neighbouring lava notices us
    const ns = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y < H - 1 ? i + W : -1];
    for (const n of ns) if (n >= 0 && world[n] === B.LAVA) actL.add(n);
  }
  // flowing cells need a feeder, otherwise they drain
  if (lv < 8) {
    let best = 0;
    if (y > 0 && world[i - W] === id) best = isW ? 7 : 6;
    if (x > 0 && world[i - 1] === id) best = Math.max(best, flv[i - 1] - loss);
    if (x < W - 1 && world[i + 1] === id) best = Math.max(best, flv[i + 1] - loss);
    if (best < lv) {
      if (best <= 0) { setB(x, y, 0); return; }
      flv[i] = best; lv = best; NET.mark(i); wake(x, y);
    } else if (best > lv) { flv[i] = best; lv = best; NET.mark(i); wake(x, y); }
  }
  // spread
  let below = y < H - 1 ? world[i + W] : 17, fellDown = false;
  if (y < H - 1 && below === 0) { setFluid(x, y + 1, id, isW ? 7 : 6); fellDown = true; }
  const supported = !(below === 0 || below === id);
  const nlv = lv - loss;
  if (nlv > 0 && (lv === 8 || supported)) {
    for (let dx = -1; dx <= 1; dx += 2) {
      const nx = x + dx; if (nx < 0 || nx >= W) continue;
      if (inSafe(nx + .5) && !inSafe(x + .5)) continue;      // nothing pours into the safe zone from outside
      const n = i + dx, nid = world[n];
      if (nid === 0) setFluid(nx, y, id, nlv);
      else if (nid === id && flv[n] < nlv) { flv[n] = nlv; NET.mark(n); wake(nx, y); }
    }
  }
  void fellDown;
}
function processFluids(set) {
  if (!set.size) return;
  const arr = Array.from(set); set.clear();
  for (const i of arr) stepFluid(i);
}

/* =====================================================================
   LINE OF SIGHT
   ===================================================================== */
function losCells(ax, ay, bx, by, tx, ty) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(len / .15));
  const sx = Math.floor(ax), sy = Math.floor(ay);
  for (let k = 1; k <= n; k++) {
    const t = k / n, cx = Math.floor(ax + dx * t), cy = Math.floor(ay + dy * t);
    if (cx === tx && cy === ty) return true;
    if ((cx !== sx || cy !== sy) && SOLID[getB(cx, cy)]) return false;
  }
  return true;
}
function canTarget(tx, ty) {
  if (!reachOK(tx, ty)) return false;
  const pcx = p.x + p.w / 2;
  return losCells(pcx, p.y + .5, tx + .5, ty + .5, tx, ty) || losCells(pcx, p.y + 1.2, tx + .5, ty + .5, tx, ty);
}

/* =====================================================================
   LIGHTING
   ===================================================================== */
function bfsLight(arr, qt) {
  let qh = 0; const cap = LQ.length;
  while (qh < qt) {
    const i = LQ[qh++], nv = arr[i] - 1; if (nv <= 0) continue;
    const x = i % W;
    let n;
    if (x > LX0) { n = i - 1; if (arr[n] < nv) { arr[n] = nv; if (!OPQ[world[n]] && qt < cap) LQ[qt++] = n; } }
    if (x < LX1 - 1) { n = i + 1; if (arr[n] < nv) { arr[n] = nv; if (!OPQ[world[n]] && qt < cap) LQ[qt++] = n; } }
    if (i >= W) { n = i - W; if (arr[n] < nv) { arr[n] = nv; if (!OPQ[world[n]] && qt < cap) LQ[qt++] = n; } }
    if (i < W * (H - 1)) { n = i + W; if (arr[n] < nv) { arr[n] = nv; if (!OPQ[world[n]] && qt < cap) LQ[qt++] = n; } }
  }
}
function computeLight() {
  const cx = p.x > 0 ? p.x : spawnPt.x;                       // relight only the window of columns around the player
  LX0 = clamp(Math.floor(cx - LIGHT_WIN / 2), 0, W - LIGHT_WIN); LX1 = LX0 + LIGHT_WIN; G.lightCx = LX0 + LIGHT_WIN / 2;
  skyL.fill(0); blkL.fill(0);
  let qt = 0;
  const top = new Int16Array(LX1 - LX0);
  for (let x = LX0; x < LX1; x++) {
    let y = 0;
    for (; y < H && !OPQ[world[y * W + x]]; y++) skyL[y * W + x] = 15;
    if (y < H) skyL[y * W + x] = 14;
    top[x - LX0] = y;
  }
  for (let j = 0; j < top.length; j++) {      // only sky cells beside higher ground can spread light
    const lo = Math.min(j > 0 ? top[j - 1] : H, j < top.length - 1 ? top[j + 1] : H);
    for (let y = lo + 1; y < top[j]; y++) LQ[qt++] = y * W + LX0 + j;
  }
  bfsLight(skyL, qt);
  qt = 0;
  const src = [];
  for (let y = 0; y < H; y++) for (let x = LX0; x < LX1; x++) { const i = y * W + x, L = LIGHTV[world[i]]; if (L) { blkL[i] = L; src.push(i); } }
  for (const i of src) {      // skip sources with nothing to light (inside lava lakes)
    const v = blkL[i] - 1, x = i % W;
    if ((x > LX0 && blkL[i - 1] < v) || (x < LX1 - 1 && blkL[i + 1] < v) || (i >= W && blkL[i - W] < v) || (i < W * (H - 1) && blkL[i + W] < v)) LQ[qt++] = i;
  }
  bfsLight(blkL, qt);
}
function lightAt(x, y) {
  if (x < 0 || x >= W || y < 0 || y >= H) return 0;
  const i = y * W + x;
  if (NET.on && (x < LX0 || x >= LX1)) {      // far from this screen (another player is there): estimate instead of reading the lit window
    let sky = 15; for (let k = y; k >= 0; k--) if (OPQ[world[k * W + x]]) { sky = 0; break; }
    let lit = 0; for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) lit = Math.max(lit, LIGHTV[getB(x + dx, y + dy)] - Math.abs(dx) - Math.abs(dy));
    return Math.max(sky * (0.2 + 0.8 * dayf), lit);
  }
  return Math.max(skyL[i] * (0.2 + 0.8 * dayf), blkL[i]);
}

/* =====================================================================
   INVENTORY
   ===================================================================== */
const GROUP = { any_planks: ['planks', 'spruce_planks', 'jungle_planks', 'swamp_planks', 'scorched_planks', 'palm_planks'],   // 'planks' alone means oak only
  any_camel_meat: ['camel_meat_raw', 'camel_meat_cooked'] };      // raw is used up first
const GROUPNAME = { any_planks: 'Any Planks', any_camel_meat: 'Camel Meat' };
function haveIng(k) { const g = GROUP[k]; if (!g) return countItem(k); let c = 0; for (const j of g) c += countItem(j); return c; }
function takeIng(k, n) { const g = GROUP[k]; if (!g) return takeItem(k, n); for (const j of g) { const m = Math.min(n, countItem(j)); if (m > 0) { takeItem(j, m); n -= m; } } }
function ingName(k) { return GROUP[k] ? GROUPNAME[k] : ITEMS[k].name; }
function ingIcon(k) { return GROUP[k] ? GROUP[k][0] : k; }
function maxStack(k) { return ITEMS[k].stack || 64; }
function addItem(k, n) {
  const ms = maxStack(k), orig = n;
  for (let i = 0; i < 36 && n > 0; i++) { const s = inv[i]; if (s && s.k === k && s.n < ms) { const m = Math.min(ms - s.n, n); s.n += m; n -= m; } }
  for (let i = 0; i < 36 && n > 0; i++) { if (!inv[i]) { const m = Math.min(ms, n); inv[i] = { k, n: m }; n -= m; } }
  if (n !== orig) G.uiDirty = true;
  return n;
}
function canFit(k) {
  const ms = maxStack(k);
  for (let i = 0; i < 36; i++) { const s = inv[i]; if (!s || (s.k === k && s.n < ms)) return true; }
  return false;
}
function countItem(k) { let c = 0; for (let i = 0; i < 36; i++) if (inv[i] && inv[i].k === k) c += inv[i].n; return c; }
function takeItem(k, n) {
  for (let i = 0; i < 36 && n > 0; i++) {
    const s = inv[i]; if (s && s.k === k) { const m = Math.min(s.n, n); s.n -= m; n -= m; if (s.n <= 0) inv[i] = null; }
  }
  G.uiDirty = true;
}
function consumeSel() { const s = inv[p.sel]; if (!s || G.creative) return; s.n--; if (s.n <= 0) inv[p.sel] = null; G.uiDirty = true; }

function scanStations() {
  const cx = Math.floor(p.x + p.w / 2), cy = Math.floor(p.y + p.h / 2), r = { table: false, furnace: false, altar: false };
  for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) {
    const id = getB(x, y); if (IS_TABLE[id]) r.table = true; else if (id === B.FURNACE) r.furnace = true; else if (id === B.CREATION_ALTAR) r.altar = true;
  }
  if (r.table !== G.near.table || r.furnace !== G.near.furnace || r.altar !== G.near.altar) G.uiDirty = true;
  G.near = r;
}
function craft(r, silent) {
  scanStations();
  if (r.altarOnly && G.station !== 'altar') { if (!silent) toast('Craft this at a Creation Altar'); return false; }
  if (r.st && !G.near[r.st]) { if (!silent) toast('You need a ' + (r.st === 'table' ? 'crafting table' : r.st === 'altar' ? 'Creation Altar' : 'furnace') + ' nearby'); return false; }
  for (const k in r.in) if (haveIng(k) < r.in[k]) return false;
  for (const k in r.in) takeIng(k, r.in[k]);
  const left = addItem(r.out, r.n);
  if (left > 0) dropItem(r.out, left, p.x + p.w / 2, p.y + .5, p.face * 3, -2);
  SFX.craft(); G.uiDirty = true;
  return true;
}

/* =====================================================================
   ENTITY PHYSICS
   ===================================================================== */
// the solid part of a tile: all of it, except for a closed trapdoor
const solidTop = (x, y) => TRAPDOOR[getB(x, y)] && !(flv[y * W + x] & TD_TOP) ? y + 1 - TD_THICK : y;
const solidBot = (x, y) => TRAPDOOR[getB(x, y)] && flv[y * W + x] & TD_TOP ? y + TD_THICK : y + 1;
function solidPoint(px, py) { const x = Math.floor(px), y = Math.floor(py); return solidAt(x, y) && py >= solidTop(x, y) && py < solidBot(x, y); }
const touches = (e, x, y) => solidAt(x, y) && e.y < solidBot(x, y) && e.y + e.h > solidTop(x, y);
function roomAt(e, y) {      // could e stand with its top at y?
  const f = { x: e.x, y, w: e.w, h: e.h };
  for (let ty = Math.floor(y); ty <= Math.floor(y + e.h - 1e-4); ty++) for (let tx = Math.floor(e.x); tx <= Math.floor(e.x + e.w - 1e-4); tx++) if (touches(f, tx, ty)) return false;
  return true;
}
function moveEntity(e, dt) {
  const grounded = e.onGround;
  e.hitX = false; e.onGround = false;
  e.x += e.vx * dt;
  let x0 = Math.floor(e.x), x1 = Math.floor(e.x + e.w - 1e-4), y0 = Math.floor(e.y), y1 = Math.floor(e.y + e.h - 1e-4);
  hx: for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (touches(e, tx, ty)) {
      const lip = solidTop(tx, ty);      // walk up onto a trapdoor lying on the floor
      if (grounded && lip > ty && e.y + e.h - lip <= TD_THICK + .01 && roomAt(e, lip - e.h - 1e-3)) { e.y = lip - e.h - 1e-3; continue; }
      if (e.vx > 0) e.x = tx - e.w - 1e-3; else if (e.vx < 0) e.x = tx + 1 + 1e-3; else continue;
      e.vx = 0; e.hitX = true; break hx;
    }
  }
  e.y += e.vy * dt;
  x0 = Math.floor(e.x); x1 = Math.floor(e.x + e.w - 1e-4); y0 = Math.floor(e.y); y1 = Math.floor(e.y + e.h - 1e-4);
  hy: for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (touches(e, tx, ty)) {
      if (e.vy > 0) { e.y = solidTop(tx, ty) - e.h - 1e-3; e.onGround = true; } else if (e.vy < 0) e.y = solidBot(tx, ty) + 1e-3; else continue;
      e.vy = 0; break hy;
    }
  }
}
function overlap(a, b, m) {
  m = m || 0;
  return a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
}
