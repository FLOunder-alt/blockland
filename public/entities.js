/* Blockland - entities.js
   Player, explosions / TNT / arrows, mobs, drops and particles, day-night, update loop.
   Classic script: shares one global scope with the other game scripts.
   Load order in index.html: assets.js, world.js, entities.js, main.js */
'use strict';

/* =====================================================================
   PLAYER
   ===================================================================== */
function hurtPlayer(n, cause, force) {      // returns true if the damage landed
  if (G.state !== 'play' || G.creative || p.god > 0) return false;      // god: spawn protection
  if (NET && NET.ctx && NET.ctx.bot) {
    if (!force && p.inv > 0) return false;
    p.hp = Math.max(0, p.hp - n); p.inv = force ? Math.max(p.inv, .2) : .6; p.hurtT = .35; SFX.hurt();
    if (p.hp <= 0) { NET.ai.dead = true; NET.ai.respawnT = 5; NET.ai.mode = 'respawning'; }
    return true;
  }
  if (p.fx.fireRes && FIRE_CAUSE[cause]) return false;
  if (!force && p.inv > 0) return false;
  if (ARMOR_CAUSE[cause]) { const r = armorRed(); if (r > 0) n = Math.max(1, Math.round(n * (1 - r))); }
  p.hp -= n; p.inv = force ? Math.max(p.inv, .2) : .6; p.hurtT = .35; SFX.hurt();
  if (p.hp <= 0) { p.hp = 0; die(cause); }
  return true;
}

/* ---------- status effects ----------
   p.fx maps an effect id (EFFECTS in assets.js) to the seconds left. One entry per effect, so reapplying only refreshes the timer. */
const FIRE_CAUSE = { lava: 1, magma: 1, burnt: 1, imp: 1 };      // fire arrows are handled in updateArrows
// what each attacker inflicts when its hit lands: [effect, chance]
const MOB_FX = {
  ash_skeleton: ['burnt'], ash_zombie: ['burnt'], ash_creeper: ['burnt'], beetle: ['burnt'], imp: ['burnt'],
  snow_skeleton: ['frost'], yeti: ['frost', .2],
  mushroom_skeleton: ['poison'], swamp_skeleton: ['poison'], scorpion: ['poison'],
  desert_zombie: ['hunger'], desert_skeleton: ['hunger'], desert_creeper: ['hunger'], mummy: ['hunger'],
  ocean_skeleton: ['drowning'], ocean_creeper: ['drowning'],
  shark: ['weakness', .2], vulture: ['heavyFall']      // vulture: feather projectiles only
};
function addEffect(id) {
  const d = EFFECTS[id];
  if (!d || G.state !== 'play' || (G.creative && d.bad) || (id === 'burnt' && p.fx.fireRes)) return false;
  if (!p.fx[id]) { if (id === 'burnt') p.burnT = 0; else if (id === 'poison') p.poisonT = 0; }
  p.fx[id] = d.dur;
  if (id === 'fireRes') delete p.fx.burnt;
  return true;
}
function inflict(src) {
  const f = MOB_FX[src];
  if (f && (f[1] === undefined || rand() < f[1])) addEffect(f[0]);
}
function mobHit(n, cause, src, force) { if (hurtPlayer(n, cause, force)) inflict(src); }
function clearEffects() { p.fx = {}; p.burnT = p.poisonT = 0; }
function effectTick(n, cause) {      // damage over time: ignores armor and neither needs nor grants invulnerability frames
  p.hp -= n; p.hurtT = .25; SFX.hurt();
  if (p.hp <= 0) { p.hp = 0; die(cause); }
}
function updateEffects(dt) {
  if (G.creative) for (const id in p.fx) if (EFFECTS[id].bad) delete p.fx[id];
  if (p.fx.burnt) {
    if (rand() < dt * 18) addPart(p.x + rand() * p.w, p.y + .3 + rand() * 1.3, (rand() - .5), -2 - rand() * 2, rand() < .5 ? '#ff8a1a' : '#ffd040', .4, .12);
    p.burnT += dt; if (p.burnT >= 1 - 1e-6) { p.burnT -= 1; effectTick(1, 'burnt'); }
  }
  if (G.state !== 'play') return;
  if (p.fx.poison) {
    if (rand() < dt * 8) addPart(p.x + rand() * p.w, p.y + .2 + rand(), (rand() - .5), -1 - rand(), '#7ed63a', .5, .1);
    p.poisonT += dt; if (p.poisonT >= 1.5 - 1e-6) { p.poisonT -= 1.5; effectTick(1, 'poison'); }
  }
  if (G.state !== 'play') return;
  for (const id in p.fx) if ((p.fx[id] -= dt) <= 1e-6) delete p.fx[id];
}
const damageMult = () => (p.fx.strength ? 2 : 1) * (p.fx.weakness ? .5 : 1) * (p.fx.frost ? .8 : 1);
function drinkPotion(it) {
  if (!addEffect(it.potion)) return;
  consumeSel(); SFX.eat(); p.placeCd = .6; p.swing = 1; G.uiDirty = true;
  for (let i = 0; i < 10; i++) addPart(p.x + p.w / 2, p.y + .6, (rand() - .5) * 3, -rand() * 3, it.col, .6, .1);
}
function die(cause) {
  G.state = 'dead'; G.paused = true; closeInv(true); p.bowT = 0; p.boat = null; clearEffects();
  if (!G.keepInv) {
    for (let i = 0; i < 36; i++) {
      const s = inv[i];
      if (s) { dropItem(s.k, s.n, p.x + p.w / 2, p.y + .6, (rand() - .5) * 6, -3 - rand() * 3, 1.5); inv[i] = null; }
    }
    for (let i = 0; i < 4; i++) {
      const s = armor[i];
      if (s) { dropItem(s.k, s.n, p.x + p.w / 2, p.y + .6, (rand() - .5) * 6, -3 - rand() * 3, 1.5); armor[i] = null; }
    }
  }
  G.uiDirty = true; SFX.die();
  const msgs = { spike: 'You were impaled on a stalagmite', fall: 'You fell from a high place', lava: 'You tried to swim in lava', drowned: 'You drowned', starved: 'You starved to death',
    zombie: 'You were slain by a zombie', arrow: 'You were shot by a skeleton', explosion: 'You were blown up', spider: 'You were bitten by a spider', vulture: 'You were torn apart by the Vulture King', beetle: 'You were rammed by a Scorched Beetle', alligator: 'You were eaten by an alligator', shark: 'You were eaten by a shark', yeti: 'You were crushed by the Yeti', imp: 'You were incinerated by a hellfire imp', mob: 'You were slain by a monster', hazard: 'You were scorched or pricked', magma: 'You were scorched or pricked', burnt: 'You burned to death', poison: 'You succumbed to poison' };
  $('#deathmsg').textContent = (msgs[cause] || 'You died') + ' · Survived until day ' + (Math.floor(G.time / DAY_LEN) + 1);
  $('#death').classList.remove('hidden');
  if (G.netMenu) { G.netMenu = false; $('#menu').classList.add('hidden'); }      // the server keeps running behind the menu, so death can happen there
}
function respawn() {
  const home = homePoint(); p.x = home.x; p.y = home.y; p.vx = p.vy = 0; p.hp = 20; p.food = 20; p.sat = 5; p.exh = 0; p.air = 10; p.inv = p.god = 5; p.hurtT = 0; p.mine = null; p.bowT = 0; p.boat = null;
  p.fallFrom = p.y;
  if (!NET.on) for (let i = mobs.length - 1; i >= 0; i--) if (!mobs[i].tracked && (HOSTILE[mobs[i].type] || mobs[i].type === 'alligator' || mobs[i].type === 'imp' || mobs[i].type === 'vulture' || mobs[i].type === 'yeti') && Math.abs(mobs[i].x - p.x) < 40) mobs.splice(i, 1);
  arrows.length = 0; p.chill = 0; clearEffects();
  G.state = 'play'; G.paused = false;
  if (NET.on) toHost({ k: 'respawn', x: p.x, y: p.y });
  $('#death').classList.add('hidden');
  snapCam(); G.uiDirty = true;
}

function mouseWorld() {
  const ox = Math.round(cam.x * T), oy = Math.round(cam.y * T);
  return { x: (mouse.x + ox) / T, y: (mouse.y + oy) / T };
}
function reachOK(tx, ty) {
  const dx = tx + .5 - (p.x + p.w / 2), dy = ty + .5 - (p.y + p.h / 2);
  return dx * dx + dy * dy <= REACH * REACH;
}
function breakInfo(id) {
  if (G.creative) return { t: .08, ok: false };      // instant, no drops
  const b = BLOCKS[id], s = inv[p.sel], it = s ? ITEMS[s.k] : null;
  let sp = 1, ok = true;
  if (b.tool === 'pick') { if (it && it.tool === 'pick') { sp = it.speed; ok = it.tier >= b.tier; } else ok = b.tier === 0; }
  else if (b.tool && it && it.tool === b.tool) sp = it.speed;
  return { t: (id === B.VOID_BLOCK || b.voidOnly) && !ok ? Infinity : b.hard / sp * (ok ? 1 : 3), ok };
}
function supported(x, y) {
  return (SOLID[getB(x, y + 1)] || SOLID[getB(x - 1, y)] || SOLID[getB(x + 1, y)] || SOLID[getB(x, y - 1)]) ? true : false;
}
function ladderSupported(x, y) {   // a ladder column stays up while any rung touches a wall, or its top or bottom touches solid ground
  let top = y, bot = y;
  while (top > 0 && getB(x, top - 1) === B.LADDER) top--;
  while (bot < H - 1 && getB(x, bot + 1) === B.LADDER) bot++;
  if (SOLID[getB(x, top - 1)] || SOLID[getB(x, bot + 1)] || TRAPDOOR[getB(x, top - 1)]) return true;
  for (let r = top; r <= bot; r++) if (SOLID[getB(x - 1, r)] || SOLID[getB(x + 1, r)]) return true;
  return false;
}
function breakBlock(x, y, harvest, quiet) {
  const id = getB(x, y), b = BLOCKS[id];
  setB(x, y, WET[id] || CORALS.includes(id) && [getB(x, y - 1), getB(x - 1, y), getB(x + 1, y)].includes(B.WATER) ? B.WATER : 0);
  if (DOORPART[id]) { const oy = y + (DOORPART[id] === 1 ? -1 : 1), o = getB(x, oy); if (DOORPART[o] && DOORPART[o] !== DOORPART[id] && DOORINFO[o].k === DOORINFO[id].k) setB(x, oy, 0); }
  if (BEDPART[id]) { const ox = x + (BEDPART[id] === 1 ? 1 : -1), o = getB(ox, y); if (BEDPART[o] && BEDPART[o] !== BEDPART[id]) setB(ox, y, 0); }
  if (IS_CHEST[id] || id === B.VOID_FLESH_BLOCK) { const ck = y * W + x, c = chests.get(ck); if (c) { for (const st of c) if (st) dropItem(st.k, st.n, x + .5, y + .5); chests.delete(ck); } }
  if (harvest) {
    let drop = b.drop;
    if (id === B.LEAVES) { const r = rand(); drop = r < .06 ? 'apple' : r < .14 ? 'stick' : r < .22 ? 'sapling' : null; }
    else if (id === B.GRASS && rand() < .1) dropItem('seeds', 1, x + .5, y + .5);
    else if (id === B.WHEAT3) dropItem('seeds', 1 + (rand() * 2 | 0), x + .5, y + .5);
    if (drop) dropItem(drop, 1, x + .5, y + .5);
    for (const k in SAP) if (SAP[k].from === id && rand() < .09) dropItem(BLOCKS[k].key, 1, x + .5, y + .5);
    const extra = { [B.MELON]: 2, [B.BANANA_BUNCH]: 2, [B.COCOA_POD]: 1 }[id]; if (extra) dropItem(drop, extra, x + .5, y + .5);
    if (id === B.PALM_LEAVES && rand() < .15) dropItem('palm_sapling', 1, x + .5, y + .5);
    if (SNOWL.indexOf(id) > 0) dropItem('snow_tile', SNOWL.indexOf(id), x + .5, y + .5);
    if (id === B.REED_TOP && rand() < .5) dropItem('cattail', 1, x + .5, y + .5);     // cattails often give two heads
  }
  const np = quiet ? 2 : 7;
  for (let i = 0; i < np; i++) addPart(x + .5 + (rand() - .5) * .6, y + .5 + (rand() - .5) * .6, (rand() - .5) * 4, -rand() * 4, b.col, .6 + rand() * .4, .12 + rand() * .1);
  if (!quiet) SFX.brk();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if ((getB(nx, ny) === B.TORCH && !supported(nx, ny)) || (getB(nx, ny) === B.LADDER && !ladderSupported(nx, ny))) breakBlock(nx, ny, true, quiet);
  }
  { const up = getB(x, y - 1); if (PLANT[up] || BEDPART[up] || DOORPART[up] === 1 || DECO[up] === 2) breakBlock(x, y - 1, true, quiet); }
  if (id === B.JUNGLE_LOG) for (const d of [-1, 1]) if ([B.COCOA_POD, B.COCOA_YOUNG].includes(getB(x + d, y))) breakBlock(x + d, y, true, quiet);
  if (id === B.BANANA_STEM && getB(x, y - 1) === B.BANANA_BUNCH) breakBlock(x, y - 1, true, quiet);
  { const dn = getB(x, y + 1); if (DECO[dn] === 1) breakBlock(x, y + 1, true, quiet); }   // stalactites hang from this block
}

function onStalagmite() {      // are the player's feet inside a floor spike?
  const y = Math.floor(p.y + p.h - .05);
  for (let x = Math.floor(p.x); x <= Math.floor(p.x + p.w - 1e-4); x++) { const id = getB(x, y); if (DRIP.some(s => s.tipF === id || s.baseF === id)) return true; }
  return false;
}
function updatePlayer(dt) {
  p.god = Math.max(0, (p.god || 0) - dt); p.inv = Math.max(0, p.inv - dt); p.hurtT = Math.max(0, p.hurtT - dt); p.atk -= dt; p.swing = Math.max(0, p.swing - dt * 4);
  const flying = G.creative && p.flying;
  if (G.creative) { p.food = 20; p.hp = maxHp(); p.air = 10; }
  updateEffects(dt); if (G.state !== 'play') return;
  const cx = Math.floor(p.x + p.w / 2);
  const cyC = Math.floor(p.y + p.h * .6), cyH = Math.floor(p.y + .3), cyF = Math.floor(p.y + p.h - .1);
  const tileC = getB(cx, cyC), tileH = getB(cx, cyH), tileF = getB(cx, cyF);
  const riding = !!p.boat, jumpEdge = K.jump && !p.jumpPrev; p.jumpPrev = K.jump;   // while in a boat the boat does the moving (see updateBoats)
  const inLava = !riding && (tileC === B.LAVA || tileH === B.LAVA || tileF === B.LAVA);
  const inWater = !riding && (deepWater(cx, cyC) || deepWater(cx, cyH));
  const swim = inLava || inWater;
  p.headWater = !riding && deepWater(cx, cyH);
  p.ladderCd -= dt;
  const rung = (id, y) => id === B.LADDER || (TRAPDOOR[id] === 2 && getB(cx, y + 1) === B.LADDER);
  const ladMid = !riding && !swim && p.ladderCd <= 0 && (rung(tileC, cyC) || rung(tileH, cyH));
  const lad = ladMid || (!riding && !swim && p.ladderCd <= 0 && rung(tileF, cyF));

  const ax = (K.right ? 1 : 0) - (K.left ? 1 : 0);
  let spd = 4.4; const sprint = K.sprint && p.food > 6 && ax !== 0;
  if (sprint) spd = 6.2; if (swim) spd *= .6; if (inLava) spd *= .6; if (lad) spd *= .7;
  if (p.bowT > .05) spd *= .6;
  if (p.chill > 0) p.chill -= dt;
  if (p.fx.frost) spd *= .5; else if (p.chill > 0) spd *= .55;      // the two slows don't stack
  if (flying) spd = K.sprint ? 14 : 8;
  const target = ax * spd, acc = p.onGround ? 50 : (swim ? 20 : 22);
  if (p.vx < target) p.vx = Math.min(target, p.vx + acc * dt); else p.vx = Math.max(target, p.vx - acc * dt);
  if (ax !== 0 && !riding) p.face = ax;
  else if (mouse.l || mouse.r) p.face = mouseWorld().x < p.x + p.w / 2 ? -1 : 1;

  if (riding) {
    p.vx = p.vy = 0; p.onGround = false; p.fallFrom = p.y;
    if (jumpEdge) dismountBoat(true);
  } else if (flying) {
    p.vy = K.jump || K.up ? -8 : K.down ? 8 : 0; p.fallFrom = p.y;
  } else if (swim) {
    p.vy += (inLava ? 6 : 10) * dt;
    if (K.jump) p.vy = Math.max(p.vy - 40 * dt, inLava ? -2.2 : -3.6);
    if (K.down) p.vy = Math.min(p.vy + 20 * dt, 4);
    p.vy = clamp(p.vy, -4, 4);
    if (K.jump && p.hitX && !p.headWater) p.vy = -8;
    p.fallFrom = p.y;
  } else if (lad) {
    // on a ladder: W climbs, S goes down, Space lets go and jumps, otherwise you hold on
    if (K.up) { if (ladMid) p.vy = p.fx.frost ? -2.3 : -4.6; else { p.vy = -8.4; p.ladderCd = .35; } }   // at the very top you hop up onto the ledge
    else if (K.down) p.vy = p.fx.frost ? 2.4 : 4.8;
    else if (K.jump) { p.vy = -8.8; p.ladderCd = .3; }
    else p.vy = 0;
    p.fallFrom = p.y;
  } else {
    // Slow / Heavy Falling scale gravity and top speed on the way down only, so jump height is unchanged
    const fm = p.vy > 0 ? (p.fx.slowFall ? .5 : 1) * (p.fx.heavyFall ? 2 : 1) : 1;
    p.vy = Math.min(p.vy + 28 * fm * dt, 26 * fm);
    if (K.jump && p.onGround) { p.vy = -9.2; p.exh += .05; }
  }
  const wasAir = !p.onGround, ox0 = p.x;
  if (!riding) moveEntity(p, dt);
  if (p.y < 0) { p.y = 0; p.vy = Math.max(0, p.vy); }      // the top of the world is a ceiling (also rescues saves stuck above it)
  if (!swim) {
    if (!p.onGround) p.fallFrom = Math.min(p.fallFrom, p.y);
    else {
      if (wasAir && !p.safeFall) {
        const d = p.y - p.fallFrom;
        const fd = p.fx.heavyFall ? 2 : 1;
        if (p.fx.slowFall) { /* lands softly */ }
        else if (d > 1.8 && onStalagmite()) hurtPlayer(fd * (4 + 2 * Math.max(0, Math.ceil(d - 3.2))), 'spike', true);
        else if (d > 3.6) hurtPlayer(fd * Math.ceil(d - 3.2), 'fall', true);
      }
      p.fallFrom = p.y;
    }
  }
  if (p.onGround || swim) p.safeFall = false;
  if (p.fx.slowFall) p.fallFrom = p.y;      // if it wears off mid-air, only the drop after that counts
  p.walk += Math.abs(p.x - ox0) * 2.2;

  // hunger
  p.exh += Math.abs(p.x - ox0) * (sprint ? .12 : .04);
  if (p.fx.hunger) p.exh += Math.max(0, p.exh - p.exhSeen);      // Hunger: everything that tires you counts double
  if (p.exh >= 4) { p.exh -= 4; if (p.sat > 0) p.sat = Math.max(0, p.sat - 1); else p.food = Math.max(0, p.food - 1); G.uiDirty = true; }
  p.exhSeen = p.exh;
  if (p.food >= 18 && p.hp < maxHp()) { p.regen += dt; if (p.regen >= 4) { p.regen = 0; p.hp = Math.min(maxHp(), p.hp + 1); p.exh += .6; } } else p.regen = 0;
  if (p.food <= 0) { p.starve += dt; if (p.starve >= 4) { p.starve = 0; if (p.hp > 1) hurtPlayer(1, 'starved', true); } } else p.starve = 0;
  // air & lava
  if (p.headWater) { p.air -= dt * (p.fx.waterBreath ? .5 : 1) * (p.fx.drowning ? 2 : 1); if (p.air <= 0) { p.air = 0; p.drownT += dt; if (p.drownT >= 1) { p.drownT = 0; hurtPlayer(2, 'drowned', true); } } }
  else { p.air = Math.min(10, p.air + dt * 5); p.drownT = 0; }
  if (inLava) { p.lavaT += dt; if (p.lavaT >= .4) { p.lavaT = 0; hurtPlayer(4, 'lava', true); } } else p.lavaT = 0;

  if (touchingBlock(B.CACTUS, .08)) hurtPlayer(1, 'hazard');
  if (touchingBlock(B.VOIDWEED, -.05)) hurtPlayer(2, 'hazard');
  if (getB(Math.floor(p.x + .05), Math.floor(p.y + p.h + .05)) === B.MAGMA || getB(Math.floor(p.x + p.w - .05), Math.floor(p.y + p.h + .05)) === B.MAGMA) hurtPlayer(1, 'magma');
  if (G.state !== 'play') return;
  if (!G.invOpen) { interact(dt); } else { p.mine = null; p.bowT = 0; }
  p.placeCd -= dt;
}

function aimedInReach(e) {      // is the mouse on this mob or player, close enough to hit, with nothing in the way?
  const m = mouseWorld(), px = p.x + p.w / 2, py = p.y + p.h / 2;
  if (!(m.x >= e.x - .15 && m.x <= e.x + e.w + .15 && m.y >= e.y - .15 && m.y <= e.y + e.h + .15)) return false;
  const nx = e.w > 1.5 ? clamp(px, e.x, e.x + e.w) : e.x + e.w / 2, ny = e.w > 1.5 ? clamp(py, e.y, e.y + e.h) : e.y + e.h / 2;
  const dx = nx - px, dy = ny - py;
  return dx * dx + dy * dy < 4.6 * 4.6 && losCells(px, p.y + .5, nx, ny, Math.floor(nx), Math.floor(ny));
}
function mobAtMouse() { return mobs.find(aimedInReach) || null; }

function fireBow(f) {
  if (!G.creative) {
    if (countItem('arrow') < 1) { toast('You have no arrows'); return; }
    takeItem('arrow', 1);
  }
  const mw = mouseWorld(), ox = p.x + p.w / 2, oy = p.y + .6;
  let dx = mw.x - ox, dy = mw.y - oy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
  const sp = 9 + 17 * f;
  arrows.push({ x: ox, y: oy, vx: dx * sp, vy: dy * sp, fromPlayer: true, dmg: (2 + f * 7) * damageMult(), life: 8, stuck: false });
  p.face = dx < 0 ? -1 : 1; p.swing = 1; SFX.shoot(); G.uiDirty = true;
}
function useBucket(k, tx, ty, tgt) {
  if (!tgt) return;
  const cur = getB(tx, ty), i = ty * W + tx;
  if (k === 'bucket') {
    if (FLUID[cur] && flv[i] >= 8) {
      const nk = cur === B.WATER ? 'water_bucket' : 'lava_bucket';
      setB(tx, ty, 0); inv[p.sel] = { k: nk, n: 1 }; SFX.pickup(); p.placeCd = .3; p.swing = 1; G.uiDirty = true; showItemName();
    }
  } else {
    const fid = k === 'water_bucket' ? B.WATER : B.LAVA;
    if (cur === 0) { setFluid(tx, ty, fid, 8); }
    else if (cur === fid) { if (flv[i] >= 8) return; setFluid(tx, ty, fid, 8); }
    else if (FLUID[cur]) { setB(tx, ty, flv[i] >= 8 ? B.OBSIDIAN : B.COBBLE); SFX.splash(); }
    else return;
    inv[p.sel] = { k: 'bucket', n: 1 }; SFX.splash(); p.placeCd = .3; p.swing = 1; G.uiDirty = true; showItemName();
  }
}

function interact(dt) {
  const mw = mouseWorld(), tx = Math.floor(mw.x), ty = Math.floor(mw.y);
  const sel = inv[p.sel], it = sel ? ITEMS[sel.k] : null;
  const tgt = canTarget(tx, ty), locked = blockLocked(tx);
  // --- bow charging
  if (it && it.bow) {
    if (mouse.r) { p.bowT = Math.min(1.2, p.bowT + dt); p.swing = Math.max(p.swing, .25); }
    else if (p.bowT > 0) { if (p.bowT > .25) fireBow(Math.min(1, p.bowT)); p.bowT = 0; }
  } else p.bowT = 0;
  // --- left: attack or mine
  if (mouse.l) {
    if (it && it.scythe && p.scytheCd <= 0) scytheSpin(it);
    const m = mobAtMouse(), foe = m ? null : playerAtMouse(), bt = m || foe || p.boat ? null : boatAtMouse();
    if (m) {
      p.mine = null;
      if (p.atk <= 0 && !(it && it.scythe)) {
        p.atk = .45; p.swing = 1;
        const dmg = (it && it.dmg ? it.dmg : 2) * damageMult();
        damageMob(m, dmg, Math.sign(m.x + m.w / 2 - (p.x + p.w / 2)) || p.face);
        p.exh += .1;
      }
    } else if (foe) {
      p.mine = null;
      if (p.atk <= 0 && !(it && it.scythe)) {
        p.atk = PVP_COOLDOWN; p.swing = 1;
        const dmg = (it && it.dmg ? it.dmg : 2) * damageMult();
        hitPlayer(foe, dmg, Math.sign(foe.ghost.x + foe.ghost.w / 2 - (p.x + p.w / 2)) || p.face);
        p.exh += .1;
      }
    } else if (bt) {
      p.mine = null;
      if (p.atk <= 0) { p.atk = .4; p.swing = 1; breakBoat(bt); }
    } else {
      const id = getB(tx, ty);
      if (locked && id !== 0 && tgt) { p.mine = null; lockedToast(); }
      else if (id !== 0 && BLOCKS[id].hard !== Infinity && tgt) {
        if (!p.mine || p.mine.x !== tx || p.mine.y !== ty || p.mine.id !== id) { const bi = breakInfo(id); p.mine = { x: tx, y: ty, id, t: 0, need: bi.t, ok: bi.ok, snd: 0 }; }
        p.mine.t += dt; p.swing = 1; p.mine.snd -= dt;
        if (p.mine.snd <= 0) { p.mine.snd = .22; SFX.hit(); if (rand() < .5) addPart(tx + .5, ty + .5, (rand() - .5) * 3, -rand() * 3, BLOCKS[id].col, .4, .1); }
        if (p.mine.t >= p.mine.need) { breakBlock(tx, ty, p.mine.ok); p.exh += .02; p.mine = null; }
      } else p.mine = null;
    }
  } else p.mine = null;

  // --- right: use / place / eat
  if (mouse.r && p.placeCd <= 0) {
    const id = getB(tx, ty);
    if (it && it.compass && compassPick()) { mouse.r = false; p.placeCd = .3; return; }
    if (!p.boat) { const bt = boatAtMouse(); if (bt) { mouse.r = false; p.bowT = 0; p.placeCd = .35; mountBoat(bt); return; } }
    if (IS_CHEST[id] && tgt) { mouse.r = false; p.bowT = 0; openInv(ty * W + tx); return; }
    if (id === B.VOID_TELEPORTER && tgt) { mouse.r = false; p.bowT = 0; p.placeCd = .6; useTeleporter(tx, ty); return; }
    const station = IS_TABLE[id] ? 'table' : id === B.FURNACE ? 'furnace' : id === B.CREATION_ALTAR ? 'altar' : null;
    if (station && tgt) { mouse.r = false; p.bowT = 0; openInv(null, station); return; }
    if (DOORPART[id] && tgt) { mouse.r = false; p.bowT = 0; p.placeCd = .25; p.swing = 1; toggleDoor(tx, ty); return; }
    if (TRAPDOOR[id] && tgt) { mouse.r = false; p.bowT = 0; p.placeCd = .25; p.swing = 1; toggleTrapdoor(tx, ty); return; }
    if (BEDPART[id] && tgt) { mouse.r = false; p.bowT = 0; p.placeCd = .5; sleepInBed(tx, ty); return; }
    if (useMilk(it)) { mouse.r = false; return; }
    if (it && it.bow) return;
    if (id === B.OMNI_TNT && tgt && !locked && sel && sel.k === 'lighter') { mouse.r = false; p.placeCd = 1; omniBlast(tx, ty); return; }
    if (id === B.TNT && tgt && !locked && sel && sel.k === 'lighter') {
      setB(tx, ty, 0); spawnTNT(tx, ty, 3); p.placeCd = .4; p.swing = 1; return;
    }
    if (sel && tgt && !locked && trySow(sel.k, tx, ty)) mouse.r = false;
    else if (it && it.compass) { mouse.r = false; compassReset(); }
    else if (it && it.potion) { mouse.r = false; drinkPotion(it); }
    else if (it && it.reactor) { mouse.r = false; p.placeCd = .6; summonVoid(); }
    else if (it && it.call) { mouse.r = false; p.placeCd = .6; useCall(it.call); }
    else if (it && it.egg) { mouse.r = false; p.placeCd = .25; useEgg(it.egg, tx, ty, tgt); }
    else if (it && it.heal) {
      if (p.hp < maxHp()) {
        p.hp = Math.min(maxHp(), p.hp + it.heal); consumeSel(); SFX.eat(); p.placeCd = .6; p.swing = 1; G.uiDirty = true;
        for (let i = 0; i < 6; i++) addPart(p.x + p.w / 2, p.y + .6, (rand() - .5) * 3, -rand() * 3, '#ff6a8a', .6, .1);
      }
    } else if (it && it.pearl) { usePearl(); }
    else if (locked && it && !it.food && (it.bonemeal || it.bed || it.door || it.trapdoor || it.bucket || it.tool === 'hoe' || it.plant || it.block !== undefined || (sel.k === 'lighter' && (id === B.TNT || id === B.OMNI_TNT)))) { lockedToast(); }
    else if (it && it.bonemeal) { useBoneMeal(tx, ty, tgt); }
    else if (it && it.bed) { placeBed(it, tx, ty, tgt); }
    else if (it && it.door) { placeDoor(it, tx, ty, tgt); }
    else if (it && it.trapdoor) { placeTrapdoor(it, tx, ty, tgt); }
    else if (it && it.boat) { placeBoat(tx, ty, tgt); }
    else if (it && it.food) {
      if (p.food < 20) {
        p.food = Math.min(20, p.food + it.food); p.sat = Math.min(p.food, p.sat + it.food * .6);
        consumeSel(); SFX.eat(); p.placeCd = .7; p.swing = 1; G.uiDirty = true;
      }
    } else if (it && it.bucket) {
      useBucket(sel.k, tx, ty, tgt);
    } else if (it && it.tool === 'hoe') {
      if (tgt && (id === B.GRASS || id === B.DIRT) && getB(tx, ty - 1) === 0) {
        setB(tx, ty, B.FARMLAND); SFX.place(); p.placeCd = .3; p.swing = 1;
      }
    } else if (it && it.plant) {
      if (tgt && id === 0 && (it.plant === B.REED ? MUSHSOIL[getB(tx, ty + 1)] || getB(tx, ty + 1) === B.SAND : getB(tx, ty + 1) === B.FARMLAND)) {
        setB(tx, ty, it.plant); consumeSel(); SFX.place(); p.placeCd = .2; p.swing = 1;
      }
    } else if (it && it.block !== undefined) {
      const tid = it.block, cur = getB(tx, ty), lv = SNOWL.indexOf(cur);
      if (tid === SNOWL[0] && lv >= 0 && tgt && !(lv === 2 && overlap(p, { x: tx, y: ty, w: 1, h: 1 }))) { setB(tx, ty, SNOWL[lv + 1] || B.SNOW); consumeSel(); SFX.place(); p.placeCd = .2; p.swing = 1; return; }
      if (ty >= 0 && ty < H && tx >= 0 && tx < W && (cur === 0 || FLUID[cur] || cur === SNOWL[0]) && tgt) {
        let nb = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = getB(tx + dx, ty + dy); if (n !== 0 && !FLUID[n]) nb = true; }
        if (tid === B.TORCH) nb = supported(tx, ty);
        else if (tid === B.LADDER) nb = ladderSupported(tx, ty);
        else if (tid === B.DEAD_BUSH || tid === B.PALM_SAPLING) { const bl = getB(tx, ty + 1); nb = bl === B.SAND || MUSHSOIL[bl] === 1; }
        else if (WET[tid]) nb = cur === B.WATER && (SOLID[getB(tx, ty + 1)] === 1 || getB(tx, ty + 1) === B.KELP);
        else if (tid === SNOWL[0] || tid === B.VOIDWEED) nb = SOLID[getB(tx, ty + 1)] === 1;
        else if (SAP[tid]) nb = SAP[tid].soil.includes(getB(tx, ty + 1));
        else if (tid === B.SAPLING) { const bl = getB(tx, ty + 1); nb = bl === B.GRASS || bl === B.DIRT; }
        else if (tid === B.RED_MUSHROOM || tid === B.BROWN_MUSHROOM) nb = MUSHSOIL[getB(tx, ty + 1)] === 1;
        const spike = DRIP.find(s => s.tipF === tid);      // a stalagmite stands on solid ground or on another of its kind
        if (spike) nb = cur === 0 && (SOLID[getB(tx, ty + 1)] === 1 || getB(tx, ty + 1) === spike.tipF);
        let blocked = false;
        if (SOLID[tid]) {
          const box = { x: tx, y: ty, w: 1, h: 1 };
          if (overlap(p, box)) blocked = true;
          for (const e of mobs) if (overlap(e, box)) blocked = true;
          for (const b of boats) if (overlap(b, box)) blocked = true;
        }
        if (tid === B.VOID_TELEPORTER && vgList(tid).length >= 2) { toast('Only two Void Teleporters can exist', 1800); p.placeCd = .6; }
        else if (nb && !blocked) { if (spike && getB(tx, ty + 1) === spike.tipF) setB(tx, ty + 1, spike.baseF); setB(tx, ty, tid); consumeSel(); SFX.place(); p.placeCd = .18; p.swing = 1; }
      }
    }
  }
}

/* ---------- cactus, beds, warping, bone meal ---------- */
function touchingBlock(id, m, e = p) {
  const x0 = Math.floor(e.x - m), x1 = Math.floor(e.x + e.w + m), y0 = Math.floor(e.y - m), y1 = Math.floor(e.y + e.h + m);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (getB(x, y) === id) return true;
  return false;
}
function placeDoor(it, tx, ty, tgt) {
  if (!tgt) return;
  const o = DOORIDS[it.wood];
  for (const by of [ty, ty + 1]) {            // bottom half goes on the clicked tile, or one lower if that tile floats
    if (by >= 1 && getB(tx, by) === 0 && getB(tx, by - 1) === 0 && floorAt(tx, by + 1)) {
      const box = { x: tx, y: by - 1, w: 1, h: 2 };
      if (overlap(p, box) || mobs.some(m => overlap(m, box))) { toast('Something is in the way', 1200); p.placeCd = .4; return; }
      setB(tx, by, o.cb); setB(tx, by - 1, o.ct); consumeSel(); SFX.place(); p.placeCd = .3; p.swing = 1; return;
    }
  }
  toast('A door needs a 2-tall gap on solid ground', 1800); p.placeCd = .6;
}
function toggleDoor(x, y) {
  const info = DOORINFO[getB(x, y)]; if (!info) return;
  const by = info.part === 1 ? y : y + 1, ty = by - 1, o = DOORIDS[info.k];
  if (!DOORINFO[getB(x, by)] || !DOORINFO[getB(x, ty)]) return;
  if (info.open) {
    const box = { x, y: ty, w: 1, h: 2 };
    if (overlap(p, box) || mobs.some(m => overlap(m, box))) { toast('Something is in the way', 1200); return; }
    setB(x, by, o.cb); setB(x, ty, o.ct);
  } else {
    const side = p.x + p.w / 2 < x + .5 ? 'R' : 'L';      // swings away from you
    setB(x, by, o.ob[side]); setB(x, ty, o.ot[side]);
  }
  tone(info.open ? 150 : 210, .09, 'square', .05, info.open ? 100 : 150);
}
function bedOK(x, y) { return x > 0 && x < W - 1 && getB(x, y) === 0 && floorAt(x, y + 1); }
const floorAt = (x, y) => SOLID[getB(x, y)] === 1 && !TRAPDOOR[getB(x, y)];      // doors and beds don't stand on trapdoors

/* ---------- trapdoors ---------- */
function slabInUse(x, y, top) {
  const box = { x, y: top ? y : y + 1 - TD_THICK, w: 1, h: TD_THICK };
  return overlap(p, box) || mobs.some(m => overlap(m, box)) || boats.some(b => overlap(b, box)) || (NET.on && actors().some(a => overlap(a.ghost, box)));
}
function placeTrapdoor(it, tx, ty, tgt) {
  if (!tgt || ty < 0 || ty >= H || tx < 0 || tx >= W) return;
  const cur = getB(tx, ty); if (!(cur === 0 || FLUID[cur] || cur === SNOWL[0])) return;
  if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const n = getB(tx + dx, ty + dy); return n !== 0 && !FLUID[n]; })) return;
  const top = mouseWorld().y - ty < .5;      // the half of the tile you click
  if (slabInUse(tx, ty, top)) { toast('Something is in the way', 1200); p.placeCd = .4; return; }
  setFluid(tx, ty, TRAPIDS[it.trapdoor].shut, top ? TD_TOP : 0); consumeSel(); SFX.place(); p.placeCd = .2; p.swing = 1;
}
function toggleTrapdoor(x, y) {
  const id = getB(x, y), o = TRAPIDS[BLOCKS[id].wood], bits = flv[y * W + x];
  if (TRAPDOOR[id] === 2) {
    if (slabInUse(x, y, bits & TD_TOP)) { toast('Something is in the way', 1200); return; }
    setFluid(x, y, o.shut, bits);
  } else {      // hinge on the side that has a wall; otherwise it swings away from you
    const l = floorAt(x - 1, y), r = floorAt(x + 1, y), right = l !== r ? r : p.x + p.w / 2 < x + .5;
    setFluid(x, y, o.open, (bits & TD_TOP) | (right ? TD_RIGHT : 0));
    const up = getB(x, y - 1);      // whatever was resting on it comes off
    if (PLANT[up] || DECO[up] === 2) breakBlock(x, y - 1, true);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (getB(x + dx, y + dy) === B.TORCH && !supported(x + dx, y + dy)) breakBlock(x + dx, y + dy, true);
  }
  tone(TRAPDOOR[id] === 2 ? 170 : 240, .08, 'square', .05, TRAPDOOR[id] === 2 ? 110 : 170);
}
function placeBed(it, tx, ty, tgt) {
  if (!tgt) return;
  const fx = mouseWorld().x - tx, opts = fx < .5 ? [tx, tx - 1] : [tx - 1, tx];
  for (const lx of opts) {
    if (bedOK(lx, ty) && bedOK(lx + 1, ty)) {
      setB(lx, ty, it.headId); setB(lx + 1, ty, it.footId); consumeSel(); SFX.place(); p.placeCd = .3; p.swing = 1; return;
    }
  }
  toast('A bed needs two tiles of flat, solid ground', 1800); p.placeCd = .6;
}
function homePoint() {
  const b = G.bedSpawn;
  if (b && BEDPART[getB(b.lx, b.by)] === 1 && BEDPART[getB(b.lx + 1, b.by)] === 2) {
    const x = b.lx + 1 - p.w / 2, y = b.by + 1 - p.h - .002;
    let ok = true;
    for (let ty = Math.floor(y); ty <= Math.floor(y + p.h - 1e-4); ty++) for (let tx = Math.floor(x); tx <= Math.floor(x + p.w - 1e-4); tx++) if (solidAt(tx, ty)) ok = false;
    if (ok) return { x, y };
  }
  return spawnPt;
}
function sleepInBed(bx, by) {
  const lx = BEDPART[getB(bx, by)] === 1 ? bx : bx - 1;
  G.bedSpawn = { lx, by };
  if (dayf > .5) { toast('Respawn point set. You can only sleep at night.', 2400); return; }
  if (mobs.some(m => (HOSTILE[m.type] || m.type === 'imp' || m.type === 'yeti') && !m.dead && Math.abs(m.x - p.x) < 16 && Math.abs(m.y - p.y) < 8)) { toast('Respawn point set. You cannot sleep with monsters nearby!', 2600); return; }
  if (NET.on) { lieDown(); return; }
  G.time = (Math.floor(G.time / DAY_LEN) + 1) * DAY_LEN + DAY_LEN * .03; computeDay();
  for (let i = mobs.length - 1; i >= 0; i--) if (HOSTILE[mobs[i].type] && !mobs[i].tracked) mobs.splice(i, 1);
  for (let i = 0; i < 30; i++) updatePlants();
  p.hp = Math.min(maxHp(), p.hp + 4); G.fade = 1.2;
  toast('You slept until morning. Respawn point set.', 2800); saveGame();
}
function usePearl() {
  const h = homePoint();
  for (let i = 0; i < 18; i++) addPart(p.x + p.w / 2, p.y + p.h / 2, (rand() - .5) * 6, (rand() - .5) * 6, '#c040ff', .8, .14);
  consumeSel(); p.boat = null; p.x = h.x; p.y = h.y; p.vx = p.vy = 0; p.fallFrom = p.y; p.inv = Math.max(p.inv, 1);
  for (let i = 0; i < 18; i++) addPart(p.x + p.w / 2, p.y + p.h / 2, (rand() - .5) * 6, (rand() - .5) * 6, '#e8a0ff', .8, .14);
  snapCam(); G.fade = .7; tone(300, .35, 'sine', .07, 900); p.placeCd = .8; toast('Warped home', 1400);
}
function useBoneMeal(tx, ty, tgt) {
  if (!tgt) return;
  const id = getB(tx, ty); let ok = false;
  if (SAP[id]) ok = growSap(tx, ty);
  else if (id === B.SAPLING) ok = growTree(tx, ty + 1);
  else if (id >= B.WHEAT0 && id < B.WHEAT3) { setB(tx, ty, Math.min(B.WHEAT3, id + 1 + (rand() * 2 | 0))); ok = true; }
  else if (id === B.RED_MUSHROOM || id === B.BROWN_MUSHROOM) ok = growMushroom(tx, ty + 1, id === B.RED_MUSHROOM);
  if (ok) { consumeSel(); for (let i = 0; i < 8; i++) addPart(tx + .5 + (rand() - .5), ty + .6, (rand() - .5) * 2, -rand() * 3, '#8aef6a', .6, .1); SFX.pickup(); }
  p.placeCd = .35; p.swing = 1;
}

/* =====================================================================
   BOATS
   A boat is a small solid box that floats on a spring: gravity pulls it down, and while its keel is under water the water pushes it
   back up towards the surface. The rider is pinned to it (updatePlayer skips normal movement while p.boat is set).
   ===================================================================== */
const BOATW = 1.5, BOATH = .55;
function waterTop(x, y) {               // world-y of the water surface in column x, for the water at row y (or just below it); null if none
  let cy = y;
  if (getB(x, cy) !== B.WATER) { if (getB(x, cy + 1) === B.WATER) cy++; else return null; }
  while (cy > 0 && getB(x, cy - 1) === B.WATER) cy--;
  const lv = flv[cy * W + x];
  return cy + 1 - (lv >= 8 ? .9 : Math.max(.14, lv / 8 * .8 + .06));    // same height the renderer draws
}
function boxBlocked(x, y, w, h) {
  for (let ty = Math.floor(y); ty <= Math.floor(y + h - 1e-4); ty++) for (let tx = Math.floor(x); tx <= Math.floor(x + w - 1e-4); tx++) if (solidAt(tx, ty)) return true;
  return false;
}
function placeBoat(tx, ty, tgt) {
  if (!tgt || p.boat) return;
  const cur = getB(tx, ty), bx = clamp(mouseWorld().x - BOATW / 2, .1, W - BOATW - .1);
  let by;
  if (cur === B.WATER) { const sf = waterTop(Math.floor(bx + BOATW / 2), ty); by = sf === null ? ty : sf + .3 - BOATH; }
  else if (cur === 0) by = ty + .5 - BOATH / 2;
  else by = ty - BOATH - .01;                                   // clicked a solid block: set the boat on top of it
  if (boxBlocked(bx, by, BOATW, BOATH)) { toast('No room for a boat here', 1400); p.placeCd = .4; return; }
  boats.push({ x: bx, y: by, w: BOATW, h: BOATH, vx: 0, vy: 0, face: p.face, onGround: false, hitX: false, surf: null, wood: ITEMS[inv[p.sel].k].wood });
  consumeSel(); SFX.splash(); p.placeCd = .3; p.swing = 1;
}
function boatAtMouse() {
  const m = mouseWorld(), px = p.x + p.w / 2, py = p.y + p.h / 2;
  for (const b of boats) {
    if (m.x >= b.x - .1 && m.x <= b.x + b.w + .1 && m.y >= b.y - .45 && m.y <= b.y + b.h + .15) {
      const dx = b.x + b.w / 2 - px, dy = b.y + b.h / 2 - py;
      if (dx * dx + dy * dy < 4.6 * 4.6) return b;
    }
  }
  return null;
}
function mountBoat(b) {
  p.boat = b; p.vx = p.vy = 0; p.mine = null; p.bowT = 0; p.swing = 0; syncRider(b);
  tone(240, .08, 'triangle', .05, 330);
  if (!G.boatTip) { G.boatTip = true; toast('A / D to row · W or Space to hop out · hit the boat to pick it up', 3200); }
}
function dismountBoat(hop) {
  if (!p.boat) return;
  p.boat = null; p.fallFrom = p.y; p.placeCd = .2;
  if (hop) { p.vy = -7.5; p.vx = (K.right ? 1 : K.left ? -1 : p.face) * 3.2; }
}
function breakBoat(b) {
  const i = boats.indexOf(b); if (i >= 0) boats.splice(i, 1);
  if (p.boat === b) p.boat = null;
  dropItem(boatKey(b.wood), 1, b.x + b.w / 2, b.y + .2);
  for (let k = 0; k < 8; k++) addPart(b.x + rand() * b.w, b.y + .3, (rand() - .5) * 4, -rand() * 3, k % 2 ? ITEMS[boatKey(b.wood)].col : '#4a3018', .6, .12);
  SFX.brk();
}
function syncRider(b) {
  p.x = b.x + b.w / 2 - p.w / 2 - b.face * .12; p.y = b.y + .45 - p.h;
  p.vx = p.vy = 0; p.onGround = false; p.fallFrom = p.y;
  if (!mouse.l && !mouse.r) p.face = b.face;
}
function updateBoats(dt) {
  for (let i = boats.length - 1; i >= 0; i--) {
    const b = boats[i], rider = p.boat === b;
    if (b.g) continue;      // another player's boat: they move it
    const cxi = Math.floor(b.x + b.w / 2), ymid = Math.floor(b.y + b.h * .5), ybot = Math.floor(b.y + b.h);
    if (getB(cxi, ymid) === B.LAVA || getB(cxi, ybot) === B.LAVA || b.y > H + 5) {          // lava burns it up
      for (let k = 0; k < 14; k++) addPart(b.x + rand() * b.w, b.y + .2, (rand() - .5) * 3, -rand() * 3, k % 2 ? '#ff8a2a' : '#555', .7, .14);
      SFX.splash(); if (rider) p.boat = null; boats.splice(i, 1); continue;
    }
    const surf = waterTop(cxi, ybot);
    let wet = false;
    b.vy = Math.min(b.vy + 20 * dt, 20);
    if (surf !== null) {
      const sub = clamp(b.y + b.h - surf, -.4, 2.5);                                     // how far the keel is under the surface
      if (sub > 0) { wet = true; b.vy = Math.max(b.vy - sub * 70 * dt, -5); b.vy *= Math.pow(.01, dt); }
    }
    b.surf = wet ? surf : null;
    const ice = !wet && getB(cxi, Math.floor(b.y + b.h + .08)) === B.ICE;                 // boats glide on ice
    let ax = 0, top = 5.2;
    if (rider) { ax = (K.right ? 1 : 0) - (K.left ? 1 : 0); if (K.sprint && ax) top = 7; if (p.fx.frost) top *= .5; if (ax) b.face = ax; }
    if (rider && (wet || ice)) {
      const tgt = ax * (ice ? top * 1.5 : top), acc = ice ? 6 : 14;
      if (b.vx < tgt) b.vx = Math.min(tgt, b.vx + acc * dt); else b.vx = Math.max(tgt, b.vx - acc * dt);
    } else b.vx *= Math.pow(wet ? .3 : ice ? .8 : .0005, dt);
    const ox = b.x, oy = b.y;
    moveEntity(b, dt);
    if (rider && boxBlocked(b.x + b.w / 2 - p.w / 2 - b.face * .12, b.y + .45 - p.h, p.w, p.h)) { b.x = ox; b.y = oy; b.vx = 0; if (b.vy < 0) b.vy = 0; }   // the rider's head hit a ceiling
    if (rider) syncRider(b);
  }
}

/* =====================================================================
   EXPLOSIONS, TNT, ARROWS
   ===================================================================== */
function spawnTNT(x, y, fuse) {
  tnts.push({ x: x + .05, y: y + .05, w: .9, h: .9, vx: (rand() - .5) * 2, vy: -3, fuse: fuse || 3, onGround: false, hitX: false });
  SFX.hiss();
}
function updateTnts(dt) {
  for (let i = tnts.length - 1; i >= 0; i--) {
    const t = tnts[i]; if (!t) continue;
    t.vy = Math.min(t.vy + 28 * dt, 26); t.vx *= Math.pow(.05, dt);
    moveEntity(t, dt);
    t.fuse -= dt;
    if (t.fuse <= 0 || t.y > H + 5) {
      tnts.splice(i, 1);
      if (t.y <= H + 5) explode(t.x + .45, t.y + .45, 4, 22);
    }
  }
}
function explode(cx, cy, r, dmg, src) {      // src: the creeper type, for its status effect
  SFX.boom();
  const x0 = Math.floor(cx), y0 = Math.floor(cy), R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d = Math.hypot(dx, dy); if (d > r * (.8 + rand() * .3)) continue;
    const x = x0 + dx, y = y0 + dy; if (x < 0 || x >= W || y < 1 || y >= H - 1) continue;
    const id = getB(x, y);
    if (inSafe(x + .5)) continue;
    if (id === 0 || FLUID[id] || id === B.OBSIDIAN || id === B.VOID_BLOCK || id === B.OMNI_TNT || BLOCKS[id].voidOnly || BLOCKS[id].hard === Infinity || (src === 'void' && BLOCKS[id].key.endsWith('voidite_ore'))) continue;
    if (id === B.TNT) { setB(x, y, 0); spawnTNT(x, y, .3 + rand() * .5); continue; }
    breakBlock(x, y, src !== 'void' && rand() < .3, true);
  }
  if (NET.on) sendTo('all', { k: 'boom', x: cx, y: cy, r });
  for (let i = 0; i < 40; i++) addPart(cx + (rand() - .5) * r, cy + (rand() - .5) * r, (rand() - .5) * 10, (rand() - .5) * 10 - 2, rand() < .5 ? '#777' : '#ffb040', .7 + rand() * .6, .2 + rand() * .2);
  eachPlayer(() => {
    if (!src && safeBody(p)) return;      // TNT
    const pdx = p.x + p.w / 2 - cx, pdy = p.y + p.h / 2 - cy, pd = Math.hypot(pdx, pdy);
    if (G.state === 'play' && pd < r * 2) {
      const f = 1 - pd / (r * 2), dm = Math.ceil(dmg * f);
      p.vx += pdx / (pd || 1) * f * 14; p.vy = Math.min(p.vy, 0) - f * 7;
      if (dm > 0) mobHit(dm, 'explosion', src, true);
    }
  });
  for (const m of mobs) {
    if (m.dead || (src === 'void' && (m.type === 'void' || m.type === 'voidling'))) continue;
    const mx = m.x + m.w / 2 - cx, my = m.y + m.h / 2 - cy, d = Math.hypot(mx, my);
    if (d < r * 2) damageMob(m, Math.ceil(dmg * (1 - d / (r * 2))) + 1, Math.sign(mx) || 1);
  }
}
function shootArrow(m, px, py) {
  const ox = m.x + m.w / 2, oy = m.y + .5, dx = px - ox, dy = py - oy, d = Math.hypot(dx, dy) || 1, sp = 16, t = d / sp;
  arrows.push({ x: ox, y: oy, vx: dx / t + (rand() - .5) * 1.6, vy: dy / t - .5 * 14 * t + (rand() - .5) * 1.6, fromPlayer: false, dmg: 3, life: 8, stuck: false, src: m.type });
  SFX.shoot();
}
function updateArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i];
    if (a.g) { if (!a.stuck) { a.x += a.vx * dt; a.y += a.vy * dt; } continue; }      // simulated by someone else
    a.life -= dt;
    if (a.life <= 0) { arrows.splice(i, 1); continue; }
    if (a.stuck) continue;
    const sp = Math.hypot(a.vx, a.vy), n = Math.max(1, Math.ceil(sp * dt / .25)), sdt = dt / n;
    const rr = a.ball ? .3 : 0;      // fireballs are fat
    if (a.ball && rand() < .6) addPart(a.x, a.y, (rand() - .5) * 1.5, (rand() - .5) * 1.5, a.ice ? '#dff4ff' : rand() < .5 ? '#ff8a1a' : '#ffd040', .35, .14);
    let dead = false;
    for (let k = 0; k < n; k++) {
      if (!a.ball && !a.quill) a.vy += 14 * sdt; a.x += a.vx * sdt; a.y += a.vy * sdt;
      if (a.x < 0 || a.x >= W || a.y > H + 5) { dead = true; break; }
      if (a.y >= 0 && solidPoint(a.x, a.y)) {
        if (a.ball) { dead = true; for (let q = 0; q < 6; q++) addPart(a.x, a.y, (rand() - .5) * 5, (rand() - .5) * 5, a.ice ? '#bfeaff' : rand() < .5 ? '#ff8a1a' : '#ffd040', .4, .14); }      // fireballs burst on terrain
        else { a.stuck = true; a.life = a.quill ? 1.2 : 5; }
        break;
      }
      if (a.fromPlayer) {
        for (const m of mobs) {
          if (!m.dead && a.x > m.x && a.x < m.x + m.w && a.y > m.y && a.y < m.y + m.h) { damageMob(m, a.dmg, Math.sign(a.vx) || 1); dead = true; break; }
        }
        const foe = dead ? null : foes().find(o => a.x > o.ghost.x && a.x < o.ghost.x + o.ghost.w && a.y > o.ghost.y && a.y < o.ghost.y + o.ghost.h);
        if (foe) { hitPlayer(foe, a.dmg, Math.sign(a.vx) || 1); dead = true; }
      } else eachPlayer(() => {
        if (dead || !(G.state === 'play' && a.x > p.x - rr && a.x < p.x + p.w + rr && a.y > p.y - rr && a.y < p.y + p.h + rr)) return;
        if (a.ice && !G.creative) p.chill = 2.5;
        if (!(a.fire && p.fx.fireRes)) mobHit(a.dmg, a.cause || 'arrow', a.src);
        p.vx += Math.sign(a.vx) * 3; dead = true;
      });
      if (dead) break;
    }
    if (dead) arrows.splice(i, 1);
  }
}

/* =====================================================================
   MOBS
   ===================================================================== */
const MOBDEF = { zombie: { w: .6, h: 1.8, hp: 14 }, skeleton: { w: .6, h: 1.8, hp: 12 }, creeper: { w: .6, h: 1.6, hp: 12 },
  spider: { w: 1.1, h: .7, hp: 10 }, pig: { w: .9, h: .9, hp: 6 }, chicken: { w: .5, h: .5, hp: 3 } };
const HOSTILE = { zombie: 1, skeleton: 1, creeper: 1, spider: 1 }, BURNS = { zombie: 1, skeleton: 1 };
const MOBPART = { pig: '#e88a94', zombie: '#5b8f45', skeleton: '#dedede', creeper: '#4aa84a', spider: '#3a2c2c', chicken: '#ffffff' };

// pal = [skin, shirt, legs, hair, eyes]
Object.assign(MOBDEF, {
  cow: { w: 1, h: 1.1, hp: 8, c: '#6a4530', c2: '#eee', drop: [['beef_raw', 1, 2], ['leather', 0, 2]] },
  sheep: { w: .9, h: 1, hp: 7, c: '#ececec', c2: '#c9a88a', drop: [['wool', 1, 2], ['mutton_raw', 1, 2]] },
  camel: { w: 1.2, h: 1.6, hp: 10, c: '#c9a063', c2: '#a8834c', drop: [['camel_meat_raw', 1, 3]] },
  mooshroom: { w: 1, h: 1.1, hp: 8, c: '#b02a24', c2: '#f2efe6', drop: [['beef_raw', 1, 2], ['leather', 0, 2], ['red_mushroom', 1, 2]] },
  brown_mooshroom: { w: 1, h: 1.1, hp: 8, c: '#9a6a44', c2: '#f2e8d4', drop: [['beef_raw', 1, 2], ['leather', 0, 2], ['brown_mushroom', 1, 2]] },
  penguin: { w: .5, h: .8, hp: 4, c: '#22252e', drop: [['fish_raw', 1, 2]] },
  frog: { w: .5, h: .4, hp: 2, c: '#4fbf3a', drop: [['frog_leg', 1, 2]] },
  slime: { w: .9, h: .8, hp: 10, ai: 'hop', dmg: 2, spd: 3, c: '#5fd06a', drop: [['slime_ball', 1, 3]] },
  mummy: { w: .6, h: 1.8, hp: 22, ai: 'melee', dmg: 4, spd: 1.8, c: '#cbbd94', drop: [['bandage', 1, 2]] },
  yeti: { w: 1.6, h: 3.5, hp: 900, sc: 1.5, c: '#e8f2fa', drop: [] },      // boss (see yetiAI)
  imp: { w: .9, h: 2.4, hp: 900, ai: 'fly', dmg: 5, spd: 3.2, sc: 1.7, c: '#d8401c', drop: [['ember_core', 4, 7]] },      // boss; sc = how much bigger it is drawn
  bat: { w: .6, h: .4, hp: 5, ai: 'fly', dmg: 1, spd: 3, c: '#4a3a52', drop: [['bat_wing', 0, 2]] },
  stalker: { w: .6, h: 1.8, hp: 30, ai: 'tele', dmg: 6, spd: 2.8, c: '#3a1458', drop: [['void_pearl', 0, 2]] }
});
MOBDEF.alligator = { w: 5, h: 1.1, hp: 900, c: '#34481f', drop: [['gator_scale', 1, 3]] };
MOBDEF.bird = { w: .6, h: .45, hp: 3, c: '#2f6fc0', drop: [['feather', 1, 2]] };      // passive, flies high (see flyBird)
MOBDEF.beetle = { w: 1, h: .7, hp: 17, fire: true, c: '#2a1a12', drop: [['scorched_chitin', 1, 2]] };      // Scorched Beetle: replaces spiders in the ash biome
HOSTILE.beetle = 1;
MOBDEF.vulture = { w: 3.2, h: 2.2, hp: 900, c: '#3d2c4a', drop: [['feather', 12, 18], ['vulture_feather', 1, 3]] };      // the Vulture King, desert boss (see vultureAI)
MOBDEF.fish = { w: .8, h: .5, hp: 2, swim: true, c: '#f08a24', drop: [['fish_raw', 1, 1]] };
MOBDEF.shark = { w: 2.6, h: .9, hp: 900, swim: true, c: '#6c7f92', drop: [['shark_tooth', 1, 3], ['fish_raw', 1, 3]] };
// drops: [item, min, max, chance?]. No two mobs share a drop (except wool and string, which are craftable anyway).
MOBDEF.pig.drop = [['pork_raw', 1, 3]];
MOBDEF.chicken.drop = [['chicken_raw', 1, 1], ['feather', 0, 2], ['egg', 0, 1, .5]];
MOBDEF.zombie.drop = [['rotten_flesh', 1, 2]];
MOBDEF.skeleton.drop = [['bone', 0, 2], ['arrow', 0, 2]];
MOBDEF.creeper.drop = [['gunpowder', 1, 2, .85]];
MOBDEF.spider.drop = [['string', 0, 3]];
MOBDEF.imp.fire = true;
// The four biome bosses: ash imp, swamp alligator, ocean shark and desert Vulture King, 900 hp each (MOBDEF.hp). Each gets a floating health bar (drawBossBars in main.js):
// name, bar colour, and how many blocks above its box the bar floats.
const BOSS = {
  alligator: { name: 'Alligator', col: '#d9382b', bar: 1 },
  shark: { name: 'Shark', col: '#3d9be0', bar: .85 },
  imp: { name: 'Hellfire Imp', col: '#ff8a1a', bar: .75 },
  vulture: { name: 'Vulture King', col: '#b04ad8', bar: 1.75 },
  yeti: { name: 'Yeti', col: '#5cc8f0', bar: .8 } };
MOBDEF.lizard = { w: .7, h: .35, hp: 3, c: '#7a9a3a', drop: [] };
MOBDEF.scorpion = { w: 1, h: .7, hp: 13, ai: 'melee', dmg: 3, spd: 2.5, c: '#a8641e', drop: [] };
MOBDEF.fungal_slime = Object.assign({}, MOBDEF.slime, { base: 'slime', c: '#a868d8', pal: { '#5fd06a': '#a868d8', '#3f9a4c': '#6a3a90', '#2f9a44': '#7a44a8', '#c8ffcc': '#ecd8ff' }, drop: [['fungal_slime_ball', 1, 3]] });
HOSTILE.scorpion = HOSTILE.fungal_slime = 1;
MOBDEF.crab = { w: .7, h: .4, hp: 4, c: '#d8503a', drop: [['crab_raw', 1, 1]] };
// Biome variants: they act like `base`, with its art recoloured (pal) plus biome gear. Forest uses the originals.
const ZOMB_C = ['#5b9446', '#3f6a30', '#4a7d38', '#2c8fb4', '#1d6a88', '#3a3a8a', '#2a2a68'],
  SKEL_C = ['#e6e6da', '#aeaea0', '#ececdf', '#d02020'], CREEP_C = ['#4cae4a', '#2c8a2e', '#74d06a'];
function variant(biome, base, from, to) {
  const k = biome + '_' + base, pal = {};
  from.forEach((c, i) => { pal[c] = to[i]; });
  MOBDEF[k] = Object.assign({}, MOBDEF[base], { base, biome, pal, c: to[0], sea: biome === 'ocean', fire: biome === 'ash' });
  HOSTILE[k] = 1; if (BURNS[base]) BURNS[k] = 1;
}
variant('swamp', 'zombie', ZOMB_C, ['#6a7a3c', '#485626', '#56642e', '#5a4a32', '#3e3220', '#3c4a30', '#2c3822']);
variant('ocean', 'zombie', ZOMB_C, ['#4fa8a0', '#2f7470', '#408a84', '#2a5a7a', '#1c3e56', '#34466a', '#243050']);
variant('mushroom', 'zombie', ZOMB_C, ['#a89a86', '#75685a', '#8f8272', '#7a4a3a', '#5a342a', '#5a4a44', '#40342f']);
variant('snow', 'zombie', ZOMB_C, ['#a9d4e8', '#6f9cb8', '#8ab8d0', '#3f5f8a', '#2a4266', '#4a5470', '#343c54']);      // Frozen Zombie
// biome, bone, bone shade, eyes, creeper body, dark, light
for (const [b, bone, shade, eye, body, dk, lt] of [
  ['snow', '#cfe4f0', '#8fb0c6', '#3aa0ff', '#2c5a48', '#1c4636', '#3f7a5e'],
  ['desert', '#e6d38e', '#b39a5e', '#a05a10', '#d8c183', '#a58c52', '#efe0a2'],
  ['mushroom', '#e8dcc0', '#b8a888', '#d8302a', '#b3261f', '#85180f', '#f4f0e6'],
  ['ocean', '#8fc8b8', '#4f8a80', '#30e0ff', '#2f7ab8', '#1c4a80', '#7ac8e0'],
  ['swamp', '#a8b078', '#6a7448', '#c0ff30', '#5a6a32', '#38481e', '#8aa458'],
  ['ash', '#6a6672', '#44404a', '#ff7a1a', '#4b4650', '#2a2630', '#e2500e']]) {
  variant(b, 'skeleton', SKEL_C, [bone, shade, bone, eye]);
  variant(b, 'creeper', CREEP_C, [body, dk, lt]);
}
variant('ash', 'zombie', [...ZOMB_C, '#e02020'], ['#5a5058', '#332c34', '#443c46', '#7a2e14', '#521c0a', '#35303a', '#221e26', '#ff8a1a']);      // Scorched Zombie
variant('desert', 'zombie', ZOMB_C, ['#b8a060', '#8a7440', '#a08a50', '#c8a878', '#9a7c50', '#7a5a38', '#5a4028']);
for (const k of ['ash_zombie', 'ash_skeleton', 'desert_zombie', 'desert_skeleton']) delete BURNS[k];
for (const t of ['zombie', 'skeleton', 'creeper']) { const d = MOBDEF['ash_' + t]; d.drop = d.drop.concat([['coal', 1, 2]]); }      // all Scorched mobs also drop coal
for (const k of ['slime', 'mummy', 'bat', 'stalker']) HOSTILE[k] = 1;      // the imp is a boss now (see BOSS), not a random hostile
for (const t in MOBDEF) {
  const col = MOBPART[t] || MOBDEF[t].c, light = [1, 3, 5].reduce((n, i) => n + parseInt(col.slice(i, i + 2), 16), 0) > 330;
  defItem('spawn_' + t, t.replace(/^ash_/, 'scorched_').replace('snow_zombie', 'frozen_zombie').split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') + ' Spawn Egg',
    { egg: t, col, spot: ARTX.mix(col, light ? '#000000' : '#ffffff', .55) });
}
function useEgg(type, tx, ty, tgt) {
  if (!tgt) return;
  const d = MOBDEF[type], x = tx + .5 - d.w / 2, y = ty + 1 - d.h - .01;
  if (boxBlocked(x, y, d.w, d.h)) { toast('No room to spawn that here', 1400); return; }
  spawnMob(type, x, y); consumeSel(); p.swing = 1; SFX.pickup();
}
function spawnMob(type, x, y) {
  const d = MOBDEF[type];
  mobs.push({ type, x, y, w: d.w, h: d.h, hp: d.hp, vx: 0, vy: 0, face: rand() < .5 ? -1 : 1, onGround: false, hitX: false,
    walk: 0, hurt: 0, cool: 0, fallFrom: y, hazT: 0, t: rand() * 3, dir: 0, flee: 0, burn: 0, dead: false, snd: 3 + rand() * 6, fuse: 0, shoot: 1 + rand() * 2, anger: 0 });
}
function dropN(k, n, x, y) { if (n > 0) dropItem(k, n, x, y); }
function damageMob(m, dmg, dir, env) {      // env: the world hurt it (no knockback, anger or fleeing)
  if (m.dead) return;
  const big = m.type === 'alligator', boss = !!BOSS[m.type];      // thick hide, no knockback
  m.hp -= big ? dmg * .7 : dmg; m.hurt = .3;
  if (m.type === 'void' && m.phase === 5) m.hp = Math.max(1, m.hp);      // only an OmniTNT can finish Phase 5
  if (m.type === 'imp' && !env) m.taken = (m.taken || 0) + dmg;      // a flurry of hits makes the imp blink away (see impAI)
  if (!env) {
    if (!big && m.type !== 'vulture' && m.type !== 'yeti' && m.type !== 'void' && m.type !== 'guardian') { m.vx = dir * 6; m.vy = -4.5; }
    if (m.type === 'pig') { m.flee = 3; SFX.oink(); }
    else if (m.type === 'chicken') { m.flee = 3; SFX.cluck(); }
    else if (!HOSTILE[m.type] && !boss) m.flee = 3;
    else m.anger = big ? 30 : boss ? 20 : 10;
  }
  if (!env || Math.hypot(m.x - p.x, m.y - p.y) < 14) SFX.hit();      // distant accidents are silent
  for (let i = 0; i < 5; i++) addPart(m.x + m.w / 2, m.y + m.h / 2, (rand() - .5) * 4, -rand() * 3, MOBPART[m.type] || MOBDEF[m.type].c, .5, .1);
  if (m.hp <= 0 && !m.dead) {
    m.dead = true;
    if (BOSS[m.type] && Math.hypot(m.x - p.x, m.y - p.y) < 60) {
      toast(BOSS[m.type].name + ' defeated!', 2800);
      for (let i = 0; i < 30; i++) addPart(m.x + m.w / 2 + (rand() - .5) * m.w, m.y + m.h / 2 + (rand() - .5) * m.h, (rand() - .5) * 8, (rand() - .5) * 8, MOBDEF[m.type].c, .8, .2);
    }
    const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
    for (const [k, a, b, ch] of MOBDEF[m.type].drop || []) { if (ch !== undefined && rand() > ch) continue; dropN(k, a + (rand() * (b - a + 1) | 0), cx, cy); }
  }
}
function mobHazards(m, dt) {      // same damage as the player takes; fire creatures (imps, ash variants) are fireproof: lava and magma don't hurt them
  m.hazT -= dt; if (m.hazT > 0) return;
  const fireproof = MOBDEF[m.type].fire;
  if (!fireproof && touchingBlock(B.LAVA, -.05, m)) { m.hazT = .4; damageMob(m, 4, 0, true); return; }
  let magma = false;
  if (!fireproof) for (let x = Math.floor(m.x + .05); x <= Math.floor(m.x + m.w - .05); x++) if (getB(x, Math.floor(m.y + m.h + .05)) === B.MAGMA) magma = true;
  if (touchingBlock(B.VOIDWEED, -.05, m)) { m.hazT = VG.weedEvery; damageMob(m, VG.weedDmg, 0, true); return; }
  if (magma || touchingBlock(B.CACTUS, .08, m)) {
    m.hazT = .6; damageMob(m, 1, 0, true);
    m.dir = -(m.dir || m.face); m.t = 2;      // a wandering mob turns away
  }
}
function wander(m, dt) {
  m.t -= dt; if (m.t <= 0) { m.t = 1.5 + rand() * 3; m.dir = rand() < .4 ? 0 : (rand() < .5 ? -1 : 1); }
  return m.dir;
}
function updateMobs(dt) {
  for (const m of mobs) {
    if (m.dead) continue;
    mobEnter(m);      // multiplayer: this mob now deals with its nearest player
    const px = p.x + p.w / 2, py = p.y + p.h / 2, playing = G.state === 'play' && !G.creative;      // mobs ignore creative players
    if (m.type === 'spider' && biomeAt(m.x) === 'desert') Object.assign(m, { type: 'scorpion', w: 1, h: .7, hp: 13 });      // one that wandered in
    const mcx = m.x + m.w / 2, mcy = m.y + m.h / 2;
    const dx = px - mcx, dy = py - mcy, dist = Math.hypot(dx, dy);
    if (m.type === 'guardian') { guardianAI(m, dt); continue; }
    if (m.type === 'voidling') { voidlingAI(m, dt); continue; }
    if (m.type === 'void') { voidAI(m, dt); continue; }
    if (dist > (BOSS[m.type] || m.type === 'bird' ? 100 : 60) && !HOSTILE[m.type]) continue;               // animals far from the player simply wait
    m.hurt -= dt; m.cool -= dt; m.snd -= dt; m.anger -= dt;
    mobHazards(m, dt); if (m.dead) continue;
    if (MOBDEF[m.type].swim) { swimMob(m, dt, dx, dy, dist); continue; }
    if (m.type === 'vulture') { vultureAI(m, dt, dx, dy, dist, playing); continue; }
    if (m.type === 'bird') { flyBird(m, dt, dx); continue; }
    if (m.type === 'beetle') { beetleAI(m, dt, dx, dy, dist, playing); continue; }
    const cx = Math.floor(mcx), wy = Math.floor(m.y + m.h * .6);
    const inWater = deepWater(cx, wy), inLava = getB(cx, wy) === B.LAVA;
    let want = 0, speed = 1, fo = 0;
    const sea = MOBDEF[m.type].sea, chase = sea && playing && p.boat && dist < 30;
    if (chase && MOBDEF[m.type].base !== 'creeper' && m.cool <= 0 && overlap(m, p.boat, .35)) { m.cool = 1.4; ramBoat(m, .5, 3, 'mob'); }
    switch (MOBDEF[m.type].base || m.type) {
      case 'zombie':
        if (dist < 24 && playing) { want = Math.sign(dx); if (Math.abs(dx) < .35) want = 0; speed = 2.5; }
        else { want = wander(m, dt); speed = 1; }
        if (m.snd <= 0) { m.snd = 6 + rand() * 8; if (dist < 18) SFX.groan(); }
        if (playing && m.cool <= 0 && overlap(m, p, .1)) {
          mobHit(3, 'zombie', m.type); m.cool = 1; if (m.type === 'snow_zombie' && !G.creative) p.chill = 2;
          p.vx += Math.sign(dx) * 6; p.vy = Math.min(p.vy, -4);
        }
        break;
      case 'skeleton':
        if (dist < 24 && playing) {
          fo = Math.sign(dx) || m.face;
          if (dist < 6) want = -fo; else if (dist > 10) want = fo; else want = 0;
          speed = 1.7;
          m.shoot -= dt;
          if (dist < 17 && m.shoot <= 0 && losCells(mcx, m.y + .5, px, py, Math.floor(px), Math.floor(py))) { m.shoot = 1.6 + rand() * 1.2; shootArrow(m, px, py); if (MOBDEF[m.type].fire) Object.assign(arrows[arrows.length - 1], { fire: true, dmg: 4 }); }
        } else { want = wander(m, dt); speed = 1; }
        break;
      case 'creeper': {
        if (playing && dist < 22) { want = Math.sign(dx); speed = 2.1; if (Math.abs(dx) < .3) want = 0; }
        else { want = wander(m, dt); speed = 1; }
        const near = playing && dist < 2.8 && Math.abs(dy) < 2;
        if (near) { if (m.fuse === 0) SFX.hiss(); m.fuse += dt; want = 0; } else m.fuse = Math.max(0, m.fuse - dt * 2);
        if (m.fuse >= 1.4) { m.dead = true; explode(mcx, mcy, MOBDEF[m.type].fire ? 4 : 3.3, 16, m.type); }
        break;
      }
      case 'spider': {
        const aggro = playing && dist < 20 && (m.anger > 0 || lightAt(cx, Math.floor(m.y + m.h / 2)) < 9);
        if (aggro) {
          want = Math.sign(dx); speed = 3.4; if (Math.abs(dx) < .4) want = 0;
          if (m.cool <= 0 && overlap(m, p, .15)) { hurtPlayer(2, 'spider'); m.cool = 1; p.vx += Math.sign(dx) * 4; }
        } else { want = wander(m, dt); speed = 1.2; }
        break;
      }
      case 'alligator': {      // ambush predator: lunge, death roll, tail whip, rage below half health
        if (m.wind === undefined) Object.assign(m, { wind: 0, lunge: 0, grab: 0, turn: 0, rest: 1.5, tail: 0, tick: 0 });
        const rage = m.hp < MOBDEF.alligator.hp / 2, level = p.y < m.y + m.h + .3 && p.y + p.h > m.y - .5;
        m.rest -= dt; m.tail -= dt; m.lunge -= dt;
        if (m.grab > 0) {      // death roll: any hit on the alligator breaks it
          m.grab -= dt; m.tick -= dt; fo = m.face;
          const gx = mcx + m.face * 2.7 - p.w / 2, gy = m.y - .9;
          if (!playing || dist > 5) m.grab = 0;
          else if (m.hurt > 0 || m.grab <= 0) { m.grab = 0; m.cool = 1.5; p.vx = m.face * 9; p.vy = -8; }
          else {
            if (!boxBlocked(gx, gy, p.w, p.h)) { p.x = gx; p.y = gy; }
            p.vx = p.vy = 0; p.fallFrom = p.y;
            if (m.tick <= 0) { m.tick = .5; hurtPlayer(2, 'alligator', true); SFX.brk(); }
          }
          break;
        }
        if (!playing || dist > (m.anger > 0 ? 30 : 14)) { m.wind = 0; want = wander(m, dt); speed = .8; break; }
        if (m.snd <= 0) { m.snd = 3 + rand() * 3; tone(80, .6, 'sawtooth', .12, 40); SFX.hiss(); }
        if (dx * m.face < -.5) { m.turn += dt; if (m.turn > (rage ? .25 : .5)) { m.face = -m.face; m.turn = 0; } } else m.turn = 0;
        fo = m.face;
        const ahead = dx * m.face, see = losCells(mcx + m.face * 2, m.y + .3, px, py, Math.floor(px), Math.floor(py));
        if (m.wind > 0) {      // crouched with jaws wide: the warning before a lunge
          m.wind -= dt;
          if (m.wind <= 0) { m.lunge = .55; m.vy = -6 - clamp(-dy, 0, 3) * 1.8; tone(120, .4, 'sawtooth', .14, 50); }
          break;
        }
        if (m.lunge > 0) { want = m.face; speed = 12; }
        else {
          want = m.turn > 0 || Math.abs(dx) < 2 ? 0 : m.face; speed = (inWater ? 6.5 : 4) * (rage ? 1.25 : 1);
          if (see && m.rest <= 0 && ahead > 3 && ahead < 10 && Math.abs(dy) < 4) { m.wind = rage ? .35 : .6; m.rest = rage ? 2 : 3.5; SFX.groan(); }
        }
        if (level && see && m.cool <= 0 && ahead > .8 && ahead < 3.4) {
          m.cool = rage ? .7 : 1.1; p.boat = null; hurtPlayer(8, 'alligator');
          if (m.lunge > 0 || rand() < .3) { m.grab = 1.8; m.hurt = 0; m.tick = .5; m.lunge = 0; toast('It has you! Hit it to break free!', 1800); }
          else { p.vx += m.face * 8; p.vy = -6; }
        } else if (level && m.tail <= 0 && ahead < -1 && ahead > -3.8) {
          m.tail = 1.5; hurtPlayer(5, 'alligator'); p.vx = -m.face * 14; p.vy = -9; noiseBurst(.25, .2, 500);
        } else if (m.cool <= 0 && overlap(m, p)) { m.cool = 1; hurtPlayer(3, 'alligator'); }
        break;
      }
      case 'imp': {      // Hellfire Imp boss: all of its behaviour is in impAI
        const r = impAI(m, dt, mcx, mcy, px, py, dx, dist, playing);
        want = r.want; speed = r.speed; fo = r.fo;
        break;
      }
      case 'yeti': {
        const r = yetiAI(m, dt, dx, dy, dist, playing);
        want = r.want; speed = r.speed; fo = r.fo;
        break;
      }
      default:
        if (MOBDEF[m.type].ai) {
          const d = MOBDEF[m.type], aggro = playing && dist < 20;
          want = aggro ? Math.sign(dx) : wander(m, dt); speed = aggro ? d.spd : 1; m.shoot -= dt;
          if (d.ai === 'hop' && m.onGround) { if (m.shoot <= 0) { m.vy = -8.5; m.shoot = 1.2; } else want = 0; }
          if (d.ai === 'ranged' && aggro) {
            fo = want; if (dist < 6) want = -want; else if (dist < 10) want = 0;
            if (m.shoot <= 0 && losCells(mcx, m.y + .5, px, py, Math.floor(px), Math.floor(py))) { m.shoot = 2.2; shootArrow(m, px, py); Object.assign(arrows[arrows.length - 1], { fire: true, dmg: d.dmg }); }
          }
          if (d.ai === 'tele' && aggro && m.shoot <= 0 && dist > 4) {
            const nx = px + (dx > 0 ? 2 : -2), ny = p.y;
            if (!solidAt(Math.floor(nx), Math.floor(ny)) && !solidAt(Math.floor(nx), Math.floor(ny + 1))) { m.x = nx - m.w / 2; m.y = m.fallFrom = ny; }
            m.shoot = 4;
          }
          if (d.ai !== 'ranged' && playing && m.cool <= 0 && overlap(m, p, .1)) { mobHit(d.dmg, 'mob', m.type); m.cool = 1; p.vx += Math.sign(dx) * 5; }
          break;
        }
        want = wander(m, dt); speed = m.type === 'chicken' ? .9 : 1.2;
        if (m.flee > 0) { m.flee -= dt; want = -Math.sign(dx) || 1; speed = m.type === 'chicken' ? 3 : 3.6; }
        if (m.snd <= 0) { m.snd = 8 + rand() * 12; if (dist < 12) { if (m.type === 'pig') SFX.oink(); else SFX.cluck(); } }
    }
    if (m.dead) continue;
    if (chase) {
      if (MOBDEF[m.type].base !== 'skeleton' && !m.fuse) want = Math.sign(dx);
      if (want === Math.sign(dx)) speed = 6;
    }
    // sunlight burns undead
    if (BURNS[m.type] && !sea) {
      const bx = cx, by = Math.floor(m.y + .3);
      if (dayf > .5 && !inWater && by >= 0 && by < H && skyL[by * W + bx] >= 15) {
        m.burn += dt; if (rand() < .3) addPart(m.x + m.w / 2, m.y + .2, (rand() - .5) * 2, -2, '#ff8a2a', .5, .1);
        if (m.burn >= .5) { m.burn = 0; damageMob(m, 2, 0); }
      } else m.burn = 0;
      if (m.dead) continue;
    }
    if (want !== 0) m.face = want;
    if (fo) m.face = fo;
    const tgt = want * speed, acc = 30;
    if (m.vx < tgt) m.vx = Math.min(tgt, m.vx + acc * dt); else m.vx = Math.max(tgt, m.vx - acc * dt);
    if (inWater && MOBDEF[m.type].sea) m.vy = playing && dist < (chase ? 30 : 22) ? clamp(dy, -1, 1) * (chase ? 4.5 : 2.2) : 1.2;      // drowned swim, not float
    else if ((inWater || inLava) && m.type !== 'crab') { m.vy += 8 * dt; m.vy = Math.min(m.vy, 3); if (m.vy > -2) m.vy -= 24 * dt; }
    else { m.vy = Math.min(m.vy + 28 * dt, 26); if (m.type === 'chicken' && m.vy > 2) m.vy = 2; }
    if (MOBDEF[m.type].ai === 'fly') m.vy = m.type === 'imp' ? m.hv : (playing && dist < 20 ? Math.sign(dy) * 2.5 : 0) + Math.sin(G.time * 6 + m.x) * 1.5;      // the imp steers its own height (impAI sets hv)
    if (m.type === 'spider') { if (m.hitX && want !== 0) m.vy = -4.5; }
    else if (m.type !== 'imp' && m.hitX && want !== 0 && (m.onGround || (inWater && m.type === 'alligator'))) m.vy = -8.8;
    const ox = m.x; moveEntity(m, dt);
    // fall damage: water breaks a fall; bats fly and chickens flutter down
    const wet = getB(Math.floor(m.x + m.w / 2), Math.floor(m.y + m.h - .1)) === B.WATER;
    if (wet || m.type === 'yeti' || m.type === 'chicken' || MOBDEF[m.type].ai === 'fly') m.fallFrom = m.y;
    else if (m.onGround) {
      const drop = m.y - m.fallFrom; m.fallFrom = m.y;
      if (drop > 3.6) damageMob(m, Math.ceil(drop - 3.2), 0, true);
    } else m.fallFrom = Math.min(m.fallFrom, m.y);
    m.walk += Math.abs(m.x - ox) * 2.4;
    if (m.y > H + 5) m.dead = true;
    if (HOSTILE[m.type] && dist > 70 && !m.tracked) m.dead = true;
  }
  leaveActor();
  for (let i = mobs.length - 1; i >= 0; i--) if (mobs[i].dead) mobs.splice(i, 1);
}
function ramBoat(m, hits, dmg, cause) {      // damages the rider and stalls the boat; 3 points of damage sink it
  const b = p.boat; b.hits = (b.hits || 0) + hits; b.vx *= .25; b.vy = -2.5;
  noiseBurst(.25, .2, 400);
  for (let i = 0; i < 10; i++) addPart(b.x + rand() * b.w, b.y + .3, (rand() - .5) * 5, -2 - rand() * 3, '#dff4ff', .6, .12);
  if (b.hits >= 3) { breakBoat(b); toast('Your boat was smashed!', 2000); } else toast('Something is attacking your boat!', 1500);
  mobHit(dmg, cause, m.type);
}
function beetleAI(m, dt, dx, dy, dist, playing) {      // crawls slowly, then every 10 seconds flies straight at the player
  m.next = m.next === undefined ? 10 : m.next - dt;
  if (m.next <= 0 && playing && dist < 22) { m.dive = 2; m.next = 10; noiseBurst(.4, .06, 2500); }
  if (m.dive > 0 && playing) {
    m.dive -= dt;
    m.vx = dx / (dist || 1) * 9; m.vy = m.hitX ? -6 : dy / (dist || 1) * 9;
    if (overlap(m, p, .1)) { mobHit(4, 'beetle', 'beetle'); p.vx += Math.sign(dx) * 5; m.dive = 0; m.vy = -5; }
  } else {
    m.dive = 0;
    if (m.hitX) m.dir = -m.dir;
    m.vx += (wander(m, dt) - m.vx) * Math.min(1, 8 * dt);
    m.vy = Math.min(m.vy + 28 * dt, 26);
  }
  if (Math.abs(m.vx) > .1) m.face = m.vx > 0 ? 1 : -1;
  const ox = m.x; moveEntity(m, dt); m.walk += Math.abs(m.x - ox) * 3;
  if ((dist > 70 && !m.tracked) || m.y > H + 5) m.dead = true;
}
/* ---------- Vulture King boss ---------- */
// m.act: circle (picks the next attack) -> wind (the warning) -> swoop -> recover (low and slow: the time to hit it), or wind -> shoot (feather volley).
// A swoop that lands can carry the player off. Below half health it is enraged: faster, bigger volleys, and a dive bomb (rise -> aim -> plunge -> daze).
function vultureQuills(m, px, py, n) {      // razor feathers fanned out around the line to the player
  const ox = m.x + m.w / 2, oy = m.y + m.h * .35, base = Math.atan2(py - oy, px - ox);
  for (let i = 0; i < n; i++) {
    const a = base + (i - (n - 1) / 2) * .15;
    arrows.push({ x: ox, y: oy, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12, fromPlayer: false, dmg: 4, life: 3, stuck: false, quill: true, cause: 'vulture', src: 'vulture' });
  }
  noiseBurst(.3, .12, 2600); SFX.shoot();
}
function vultureSlam(m) {      // the end of a dive bomb: a shockwave along the ground
  const cx = m.x + m.w / 2, by = m.y + m.h;
  for (let i = 0; i < 44; i++) { const s = i % 2 ? 1 : -1; addPart(cx + s * rand() * 2, by - .1, s * (3 + rand() * 9), -rand() * 6, rand() < .5 ? '#e6d38e' : '#b39a5e', .8, .2); }
  noiseBurst(.6, .28, 700); tone(80, .5, 'sawtooth', .12, 30);
  if (!m.struck) eachPlayer(() => {
    if (G.state !== 'play' || Math.abs(p.x + p.w / 2 - cx) >= 3.8 || Math.abs(p.y + p.h - by) >= 2.2) return;
    p.boat = null; hurtPlayer(8, 'vulture'); p.vx = (Math.sign(p.x + p.w / 2 - cx) || 1) * 11; p.vy = -8;
  });
}
function vultureAI(m, dt, dx, dy, dist, playing) {
  if (m.act === undefined) Object.assign(m, { act: 'circle', tm: 3, kind: '', turns: 0, shots: 0, grabCd: 0, mad: false, struck: false, ux: 0, uy: 0 });
  const rage = m.hp < MOBDEF.vulture.hp / 2, mcx = m.x + m.w / 2, mcy = m.y + m.h / 2, px = p.x + p.w / 2, py = p.y + p.h / 2;
  const go = (act, tm) => { m.act = act; m.tm = tm; };
  const steer = (vx, vy, rate) => { const k = Math.min(1, rate * dt); m.vx += (vx - m.vx) * k; m.vy += (vy - m.vy) * k; };
  const seek = (gx, gy, sp, rate) => { const x = gx - mcx, y = gy - mcy, d = Math.hypot(x, y) || 1, s = Math.min(sp, d * 3); steer(x / d * s, y / d * s, rate); };
  const screech = () => { tone(980, .45, 'sawtooth', .07, 380); noiseBurst(.3, .06, 3500); };
  m.tm -= dt; m.grabCd -= dt;
  if (rage && !m.mad) { m.mad = true; if (dist < 40) { toast('The Vulture King screeches with fury!', 2400); screech(); } }
  if (rand() < dt * (rage ? 16 : 3)) addPart(mcx + (rand() - .5) * m.w * 1.4, mcy + (rand() - .5) * m.h, (rand() - .5) * 1.5, -rand() * 1.5, rage && rand() < .6 ? '#ff3a2a' : '#3d2c4a', .7, .14);

  if (m.carry > 0) {      // hauling the player up into the sky: any hit breaks free
    m.carry -= dt; m.vx = m.face * 3; m.vy = -5;
    moveEntity(m, dt);
    const gx = m.x + m.w / 2 - p.w / 2, gy = m.y + m.h - .2, blocked = boxBlocked(gx, gy, p.w, p.h);
    if (playing && !blocked) { p.x = gx; p.y = gy; p.vx = p.vy = 0; p.fallFrom = p.y; }
    if (!playing || blocked || m.hurt > 0 || m.carry <= 0 || m.hitX || m.vy === 0 || m.y < 1) { m.carry = 0; if (m.hurt > 0) go('recover', 1.6); else go('circle', rage ? 1.6 : 2.6); toast('The Vulture King let go!', 1500); }      // breaking free leaves it open
    return;
  }
  if ((!playing || dist > 40) && m.act !== 'circle') go('circle', 2);
  if (Math.abs(dx) > .4 && m.act !== 'swoop' && m.act !== 'plunge') m.face = dx > 0 ? 1 : -1;

  switch (m.act) {
    case 'circle':
      seek(px + Math.sin(G.time * .9 + m.t) * 7, p.y - 5.5, rage ? 8 : 6, 4);
      if (playing && m.tm <= 0 && dist < 28 && losCells(mcx, mcy, px, py, Math.floor(px), Math.floor(py))) {
        m.turns++;
        m.kind = rage && m.turns % 3 === 0 ? 'dive' : m.turns % 2 ? 'swoop' : 'volley';
        screech();
        if (m.kind === 'dive') go('rise', 1.1); else go('wind', rage ? .45 : .75);
      }
      break;
    case 'wind':      // rears back with both wings high
      steer(-m.face * 1.5, -1, 6);
      if (m.tm <= 0) {
        if (m.kind === 'volley') { vultureQuills(m, px, py, rage ? 7 : 5); m.shots = rage ? 1 : 0; go('shoot', .4); }
        else {
          const ay = dy - .5, d = Math.hypot(dx, ay) || 1, sp = rage ? 17 : 13;
          m.ux = dx / d * sp; m.uy = ay / d * sp; m.face = dx > 0 ? 1 : -1; go('swoop', Math.min(1.4, (d + 3) / sp));
        }
      }
      break;
    case 'shoot':
      steer(0, 0, 6);
      if (m.tm <= 0) {
        if (m.shots > 0) { m.shots--; vultureQuills(m, px, py, 6); m.tm = .4; }
        else go('circle', rage ? 1.1 : 2.2);
      }
      break;
    case 'swoop': m.vx = m.ux; m.vy = m.uy; break;
    case 'recover':
      seek(px - m.face * 3.2, p.y - .6, 3.5, 3);
      if (playing && m.cool <= 0 && overlap(m, p)) { m.cool = 1.4; hurtPlayer(3, 'vulture'); p.vx += m.face * 7; p.vy = -5; }
      if (m.tm <= 0) go('circle', rage ? 1 : 2);
      break;
    case 'rise':      // climbs high above the player
      seek(px, p.y - 9, 13, 6);
      if (m.tm <= 0) go('aim', .7);
      break;
    case 'aim':      // hangs there, following: move away once it screeches
      seek(px, p.y - 9, 6, 5);
      if (m.tm <= 0) { m.struck = false; m.vx = 0; screech(); go('plunge', 1.8); }
      break;
    case 'plunge': m.vx = 0; m.vy = Math.min(Math.max(m.vy, 8) + 50 * dt, 24); break;
    case 'daze': m.vx = 0; m.vy = Math.min(m.vy + 28 * dt, 26); if (m.tm <= 0) go('circle', 1.2); break;
  }
  if (m.hitX && (m.act === 'circle' || m.act === 'recover' || m.act === 'rise')) m.vy = -6;
  moveEntity(m, dt);

  if (m.act === 'swoop') {
    if (playing && overlap(m, p, .1)) {
      p.boat = null; hurtPlayer(5, 'vulture');
      const x = px - m.w / 2, y = p.y - m.h + .2;
      if (G.state === 'play' && m.grabCd <= 0 && !boxBlocked(x, y, m.w, m.h)) {
        m.x = x; m.y = y; m.carry = 2.2; m.hurt = 0; m.grabCd = 12; go('circle', 2); toast('The Vulture King has you! Hit it to break free!', 2000);
      } else { p.vx += m.face * 9; p.vy = -6; go('recover', rage ? 1.6 : 2.4); }
    } else if (m.hitX || m.onGround || m.tm <= 0) go('recover', rage ? 1.8 : 2.6);
  } else if (m.act === 'plunge') {
    if (playing && !m.struck && overlap(m, p, .1)) { m.struck = true; p.boat = null; hurtPlayer(8, 'vulture'); p.vx = (Math.sign(dx) || 1) * 11; p.vy = -6; }
    if (m.onGround) { vultureSlam(m); go('daze', 2.4); }
    else if (m.tm <= 0) go('recover', 1.5);
  }
  if (dist > 90 && !m.tracked) m.dead = true;
}
function spawnBird(x) {
  if (x < 3 || x > W - 4 || biomeAt(x) === 'ash') return;
  const alt = 7 + rand() * 5, y = Math.max(2, Math.min(surfY[x], SEA) - alt);
  if (!boxBlocked(x, y, MOBDEF.bird.w, MOBDEF.bird.h)) { spawnMob('bird', x, y); mobs[mobs.length - 1].alt = alt; }
}
function flyBird(m, dt, dx) {      // cruises well above the ground, speeds away when hit
  m.dir = m.dir || m.face; m.flee -= dt;
  if (m.flee > 0) m.dir = -Math.sign(dx) || 1;
  if (m.x < 4) m.dir = 1; else if (m.x > W - 5) m.dir = -1;
  else if (biomeAt(m.x + m.dir * 6) === 'ash') m.dir = -m.dir;      // birds keep out of the ash biome
  const col = o => surfY[clamp(Math.floor(m.x + o), 0, W - 1)];
  const goal = Math.max(2, Math.min(col(0), col(m.dir * 5), SEA) - (m.alt || 9));      // looks ahead so it rises before hills
  m.vx += (m.dir * (m.flee > 0 ? 6 : 2.5) - m.vx) * Math.min(1, 3 * dt);
  m.vy = m.hitX ? -4 : clamp((goal - m.y) * 1.5, -4, 4) + Math.sin(G.time * 3 + m.t) * .6;
  m.face = m.dir;
  moveEntity(m, dt);
}
function swimMob(m, dt, dx, dy, dist) {
  const wet = () => { const c = getB(Math.floor(m.x + m.w / 2), Math.floor(m.y + m.h / 2)); return c === B.WATER || WET[c] === 1; };
  if (!wet()) {      // beached: flop around and suffocate
    m.vy = Math.min(m.vy + 28 * dt, 26); if (m.onGround) { m.vy = -4; m.vx = (rand() - .5) * 3; }
    moveEntity(m, dt); m.dry = (m.dry || 0) + dt; if (m.dry > 1) { m.dry = 0; damageMob(m, 2, 0); }
    return;
  }
  const shark = m.type === 'shark';
  const prey = shark && G.state === 'play' && !G.creative && dist < (m.anger > 0 ? 70 : p.boat ? 34 : 18) && (p.boat || getB(Math.floor(p.x + p.w / 2), Math.floor(p.y + p.h * .6)) === B.WATER);
  let ax, ay, sp;
  m.dry = 0; m.t -= dt; m.flee -= dt;
  if (prey) { ax = Math.sign(dx); ay = clamp(dy, -1, 1); sp = 5;
    if (p.boat) {      // faster than rowing, with bursts faster than sprint-rowing
      m.rush = (m.rush || 0) + dt; const burst = m.rush % 4 > 2.4; sp = burst ? 9.5 : 6.4;
      if (burst && rand() < .5) addPart(m.x + m.w / 2, m.y, (rand() - .5) * 3, -2 - rand() * 2, '#dff4ff', .5, .12);
    }
  }
  else {
    if (m.t <= 0 || !m.dir) { m.t = 1 + rand() * 3; m.dir = rand() < .5 ? -1 : 1; m.rise = rand() - .5; }
    ax = m.dir; ay = m.rise || 0; sp = shark ? 2 : 1.4;
    if (!shark && (dist < 3 || m.flee > 0)) { ax = -Math.sign(dx) || 1; sp = 4; }
  }
  if (ay < 0 && getB(Math.floor(m.x + m.w / 2), Math.floor(m.y + m.h / 2) - 1) !== B.WATER) ay = 0;   // stay under the surface
  const k = Math.min(1, 4 * dt), ox = m.x, oy = m.y;
  m.vx += (ax * sp - m.vx) * k; m.vy += (ay * sp * .7 - m.vy) * k;
  if (ax) m.face = ax > 0 ? 1 : -1;
  moveEntity(m, dt);
  if (m.hitX) m.dir = -m.dir;
  if (!wet()) { m.y = oy; m.vy = 0; if (!wet()) { m.x = ox; m.vx = 0; m.dir = -m.dir; } }
  m.walk += dt * sp * 3;
  if (prey && m.cool <= 0 && overlap(m, p.boat || p, p.boat ? .6 : .2)) {
    m.cool = p.boat ? 2 : 1.2;
    if (p.boat) { ramBoat(m, 1, 3, 'shark');
    } else { mobHit(6, 'shark', 'shark'); p.vx += m.face * 6; }
  }
}
function spawnFishNear() {      // any water deep and wide enough, including caves and pools you pour yourself
  let n = 0;
  for (let i = mobs.length - 1; i >= 0; i--) {
    const o = mobs[i]; if (o.type !== 'fish') continue;
    const d = Math.abs(o.x - p.x);
    if (nearestDist(o.x) > 90 && !o.tracked) mobs.splice(i, 1); else if (d < 60 && Math.abs(o.y - p.y) < 22) n++;
  }
  if (n >= FISH_MAX) return;
  for (let i = 0; i < 80; i++) {
    const x = Math.floor(p.x + (rand() * 2 - 1) * 32), y = Math.floor(p.y + (rand() * 2 - 1) * 20);
    if (x < 2 || x > W - 3 || y < 1 || y > H - 2 || Math.hypot(x - p.x, y - p.y) < 8) continue;
    if (NOFISH[biomeAt(x)] || !deepWater(x, y) || getB(x - 1, y) !== B.WATER || getB(x + 1, y) !== B.WATER) continue;
    spawnMob('fish', x + .1, y + .25); return;
  }
}
function updateFish(dt) {      // bosses no longer arrive on their own: they are only summoned with their calls (see useCall)
  G.huntT -= dt; if (G.huntT > 0) return; G.huntT = 8;
  eachPlayer(spawnFishNear);
}
/* ---------- Hellfire Imp boss ---------- */
function fireball(x, y, ang, sp, dmg, life) {
  arrows.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, fromPlayer: false, dmg, life: life || 6, stuck: false, fire: true, ball: true, cause: 'imp', src: 'imp' });
}
function fireVolley(m, px, py, n, dmg) {      // n fireballs fanned out around the line to the player
  const ox = m.x + m.w / 2, oy = m.y + m.h * .4, base = Math.atan2(py - oy, px - ox);
  for (let i = 0; i < n; i++) fireball(ox, oy, base + (i - (n - 1) / 2) * .16, 10.5, dmg);
  noiseBurst(.25, .05, 3000); tone(200, .3, 'sawtooth', .07, 80);
}
function novaBurst(m) {      // Ember Nova: a full ring of fireballs
  const ox = m.x + m.w / 2, oy = m.y + m.h * .5, n = 16, off = rand() * Math.PI * 2;
  for (let i = 0; i < n; i++) fireball(ox, oy, off + i / n * Math.PI * 2, 7.5, 4, 4.5);
  for (let i = 0; i < 40; i++) { const a = rand() * 6.283, s = 3 + rand() * 7; addPart(ox, oy, Math.cos(a) * s, Math.sin(a) * s, rand() < .5 ? '#ff8a1a' : '#ffd040', .7, .2); }
  noiseBurst(.5, .16, 900); tone(80, .5, 'sawtooth', .12, 28);
}
function blinkImp(m, rage) {      // Infernal Blink: vanish in a burst of fire (it scorches anyone close), reappear above and away with a clear line to the player
  const px = p.x + p.w / 2, py = p.y + p.h / 2, ocx = m.x + m.w / 2, ocy = m.y + m.h / 2;
  for (let i = 0; i < 40; i++) {
    const side = rand() < .5 ? -1 : 1, x = px + side * (7 + rand() * 6) - m.w / 2, y = py - 1.5 - rand() * 4 - m.h / 2;
    if (x < 2 || x > W - 4 || y < 2 || y > H - 6 || Math.hypot(x + m.w / 2 - px, y + m.h / 2 - py) < 6 || Math.hypot(x - m.x, y - m.y) < 5) continue;
    if (boxBlocked(x, y, m.w, m.h) || !losCells(x + m.w / 2, y + m.h / 2, px, py, Math.floor(px), Math.floor(py))) continue;
    for (let k = 0; k < 26; k++) addPart(ocx + (rand() - .5) * m.w, ocy + (rand() - .5) * m.h, (rand() - .5) * 9, (rand() - .5) * 9, rand() < .5 ? '#ff8a1a' : '#ffd040', .6, .18);
    if (G.state === 'play' && Math.hypot(ocx - px, ocy - py) < 3.6) {      // the flash at the spot it leaves
      hurtPlayer(rage ? 6 : 4, 'imp'); p.vx = (Math.sign(px - ocx) || 1) * 11; p.vy = Math.min(p.vy, -6);
    }
    m.x = x; m.y = y; m.vx = m.vy = 0; m.hv = 0; m.fallFrom = y; m.taken = 0;
    for (let k = 0; k < 26; k++) addPart(x + m.w / 2 + (rand() - .5) * m.w, y + m.h / 2 + (rand() - .5) * m.h, (rand() - .5) * 9, (rand() - .5) * 9, rand() < .5 ? '#ff5a10' : '#ffd040', .6, .18);
    m.blink = rage ? 2.6 : 4.5; m.volley = Math.min(m.volley, .35);      // and it opens fire straight away
    tone(500, .3, 'sine', .08, 120);
    return true;
  }
  m.blink = .8; return false;
}
const IMPOUT = { want: 0, speed: 1, fo: 0 };
// Hellfire Imp: hovers above the fight and holds a firing range, fans out fireball volleys, blinks away when cornered or after a flurry of damage,
// and once below half health goes enraged: faster, five-fireball volleys and a telegraphed Ember Nova.
function impAI(m, dt, mcx, mcy, px, py, dx, dist, playing) {
  const o = IMPOUT; o.want = 0; o.speed = 1; o.fo = 0;
  if (m.hv === undefined) Object.assign(m, { hv: 0, blink: 3, volley: 2.5, nova: 99, charge: 0, taken: 0, sdir: rand() < .5 ? -1 : 1, st: 2, mad: false });
  const max = MOBDEF.imp.hp, rage = m.hp < max / 2, aggro = playing && dist < (m.anger > 0 ? 45 : 30);
  m.blink -= dt; m.volley -= dt; m.st -= dt;
  if (rage && !m.mad) { m.mad = true; m.nova = 3; if (dist < 40) { toast('The imp\'s flames roar to life!', 2400); tone(90, .9, 'sawtooth', .12, 220); } }
  if (rand() < dt * (rage ? 26 : 14)) addPart(mcx + (rand() - .5) * m.w, m.y + m.h * (.3 + rand() * .6), (rand() - .5) * 1.5, -1 - rand() * 2, rand() < .5 ? '#ff8a1a' : '#ffd040', .5, .12);
  if (!aggro) {      // nobody to fight: drift a few blocks above the ground
    m.charge = 0; o.want = wander(m, dt); o.speed = .9;
    let gy = -1; const y0 = Math.floor(m.y + m.h);
    for (let k = 0; k < 12; k++) if (solidAt(Math.floor(mcx), y0 + k)) { gy = y0 + k; break; }
    m.hv = gy < 0 ? 1.5 : clamp((gy - 3.2 - (m.y + m.h)) * 1.6, -3, 3);
    return o;
  }
  o.fo = Math.sign(dx) || m.face;
  if (rage) m.nova -= dt;
  if (rage && m.charge <= 0 && m.nova <= 0 && dist < 28) { m.charge = 1.1; tone(70, 1.1, 'sawtooth', .12, 420); }
  if (m.charge > 0) {      // Ember Nova wind-up: it stops and swells (the glow is drawn in drawBossFx), then a ring of fireballs flies out
    m.charge -= dt; m.hv *= Math.pow(.05, dt);
    if (rand() < dt * 40) { const a = rand() * 6.283; addPart(mcx + Math.cos(a) * 1.6, mcy + Math.sin(a) * 1.6, -Math.cos(a) * 4, -Math.sin(a) * 4, '#ffb030', .35, .14); }
    if (m.charge <= 0) { novaBurst(m); m.nova = 8; m.volley = Math.max(m.volley, 1.4); }
    return o;
  }
  if (m.st <= 0) { m.st = 1.5 + rand() * 2; m.sdir = rand() < .5 ? -1 : 1; }
  const sp = rage ? 4.2 : 3.2;
  if (dist < 7) { o.want = -Math.sign(dx) || 1; o.speed = sp; }        // too close: back off
  else if (dist > 12) { o.want = Math.sign(dx) || 1; o.speed = sp; }   // too far: close in
  else { o.want = m.sdir; o.speed = sp * .5; }                         // strafe at firing range
  m.hv = clamp((py - 3.6 - mcy) * 2.2 + Math.sin(G.time * 3 + m.x) * .8, -4.5, 4.5);      // hover about 3.5 blocks above the player
  if (m.hitX) m.hv = -4.5;                                              // climb over walls
  if (m.blink <= 0 && (dist < 3 || m.taken >= max * (rage ? .06 : .08))) blinkImp(m, rage);
  if (m.volley <= 0 && dist < 26 && losCells(mcx, mcy, px, py, Math.floor(px), Math.floor(py))) {
    fireVolley(m, px, py, rage ? 5 : 3, rage ? 5 : 4); m.volley = rage ? 1.9 : 3.2;
  }
  return o;
}
/* ---------- Yeti boss ---------- */
function iceBall(x, y, vx, vy, dmg) {
  arrows.push({ x, y, vx, vy, fromPlayer: false, dmg, life: 5, stuck: false, ball: true, ice: true, cause: 'yeti', src: 'yeti' });
}
// Swipes up close, throws ice boulders, leaps into a freezing ground slam, smashes through spruce trees, and below half health calls down icicles.
function yetiAI(m, dt, dx, dy, dist, playing) {
  if (m.throwT === undefined) Object.assign(m, { throwT: 2, leapT: 5, rainT: 2, wind: 0, roar: 0, air: false, airT: 0 });
  const rage = m.hp < MOBDEF.yeti.hp / 2, mcx = m.x + m.w / 2, px = p.x + p.w / 2, py = p.y + p.h / 2, dir = Math.sign(dx) || m.face;
  m.throwT -= dt; m.leapT -= dt; m.roar -= dt;
  if (!playing || dist > (m.anger > 0 ? 45 : 28)) { m.wind = 0; m.air = false; return { want: wander(m, dt), speed: .9, fo: 0 }; }
  if (m.cool <= 0 && overlap(m, p, .2)) { m.cool = rage ? .9 : 1.3; p.boat = null; mobHit(7, 'yeti', 'yeti'); p.vx = dir * 10; p.vy = -6; }
  const fx = Math.floor(mcx + dir * (m.w / 2 + .3));
  for (let y = Math.floor(m.y); y < m.y + m.h - .1; y++) { const id = getB(fx, y); if ((id === B.SPRUCE_LOG || id === B.SPRUCE_LEAVES) && !inSafe(fx + .5)) breakBlock(fx, y, false, true); }
  if (m.wind > 0) {      // crouch before the leap, arms raised
    m.wind -= dt;
    if (m.wind <= 0) { m.air = true; m.airT = 0; m.vy = -13; m.vx = clamp(dx / .93, -12, 12); }
    else return { want: 0, speed: 1, fo: dir };
  }
  if (m.air) {
    m.airT += dt;
    if (m.airT > .2 && m.onGround) {      // Glacier Slam
      m.air = false;
      for (let i = 0; i < 36; i++) { const s = i % 2 ? 1 : -1; addPart(mcx + s * rand() * 1.5, m.y + m.h - .1, s * (2 + rand() * 8), -rand() * 6, rand() < .5 ? '#ffffff' : '#bfeaff', .8, .2); }
      noiseBurst(.5, .28, 600); tone(70, .5, 'sawtooth', .12, 30);
      eachPlayer(() => {
        const qx = p.x + p.w / 2;
        if (Math.abs(qx - mcx) < 4.5 && Math.abs(p.y + p.h - m.y - m.h) < 2) { p.boat = null; p.chill = 2.5; mobHit(8, 'yeti', 'yeti'); p.vx = (Math.sign(qx - mcx) || 1) * 11; p.vy = -8; }
      });
    } else if (m.airT > 2) m.air = false;
    return { want: Math.sign(m.vx), speed: Math.abs(m.vx), fo: dir };
  }
  if (rage && (m.rainT -= dt) <= 0) {      // Avalanche Roar
    m.rainT = 9; m.roar = 1; tone(120, 1, 'sawtooth', .14, 45); toast('The Yeti roars. Icicles are falling!', 1800);
    for (let i = -4; i <= 4; i++) iceBall(px + i * 1.7 + rand() - .5, Math.max(0, p.y - 11 - rand() * 4), 0, 7 + rand() * 2, 5);
  }
  if (m.throwT <= 0 && dist > 4 && dist < 24 && losCells(mcx, m.y + .8, px, py, Math.floor(px), Math.floor(py))) {
    m.throwT = rage ? 2 : 3.2;
    const n = rage ? 5 : 3, ox = mcx + dir, oy = m.y + .8, base = Math.atan2(py - oy, px - ox);
    for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * .17; iceBall(ox, oy, Math.cos(a) * 11, Math.sin(a) * 11, rage ? 5 : 4); }
    noiseBurst(.25, .1, 1200);
  }
  if (m.leapT <= 0 && m.onGround && dist > 3 && dist < 18) { m.leapT = rage ? 4.5 : 7; m.wind = rage ? .4 : .7; SFX.groan(); }
  return { want: Math.abs(dx) < 1 ? 0 : dir, speed: rage ? 4.5 : 3.4, fo: dir };
}
/* ---------- boss calls ---------- */
const CALL_RANGE = 40;      // the boss appears within this many blocks of the player
const CALLS = {      // keyed by mob type; lift = how far above the player a flyer likes to appear
  alligator: { biome: 'swamp', where: 'a swamp', sfx: 'callGator', msg: 'Something huge is stirring in the swamp...' },
  shark: { biome: 'ocean', where: 'an ocean', sfx: 'callShark', msg: 'A shark is hunting nearby...' },
  vulture: { biome: 'desert', where: 'a desert', sfx: 'callVulture', msg: 'The Vulture King is circling overhead...', lift: 8 },
  yeti: { biome: 'snow', where: 'the snow', sfx: 'callYeti', msg: 'A Yeti answers the call...' },
  imp: { biome: 'ash', where: 'the ash lands', sfx: 'callImp', msg: 'A hellfire imp rises from the ashes...', lift: 5 }
};
function callFits(type, x, y) {      // is there room for this boss with its box at x, y?
  const d = MOBDEF[type];
  if (x < 1 || x + d.w > W - 1 || y < 1 || y + d.h > H - 1) return false;
  for (let ty = Math.floor(y); ty <= Math.floor(y + d.h - 1e-4); ty++) for (let tx = Math.floor(x); tx <= Math.floor(x + d.w - 1e-4); tx++) {
    const id = getB(tx, ty), water = id === B.WATER || WET[id] === 1;
    if (SOLID[id] || id === B.LAVA) return false;
    if (type === 'shark' ? !water : water && type !== 'alligator') return false;
  }
  if (type !== 'alligator' && type !== 'yeti') return true;      // swimmers and flyers need nothing underneath
  const by = Math.floor(y + d.h + .05);
  for (let tx = Math.floor(x); tx <= Math.floor(x + d.w - 1e-4); tx++) if (solidAt(tx, by) || (type === 'alligator' && getB(tx, by) === B.WATER)) return true;
  return false;
}
function findCallSpot(type) {      // best free spot within CALL_RANGE: about 18 blocks off and in view if possible
  const d = MOBDEF[type], c = CALLS[type], px = p.x + p.w / 2, py = p.y + p.h / 2, R = CALL_RANGE;
  let best = null, bs = Infinity;
  for (let ty = Math.floor(py) - R; ty <= Math.floor(py) + R; ty++) for (let tx = Math.floor(px) - R; tx <= Math.floor(px) + R; tx++) {
    const x = tx + .05, y = ty + 1 - d.h - .01, mx = x + d.w / 2, my = y + d.h / 2, dist = Math.hypot(mx - px, my - py);
    if (dist > R || dist < 6 || !callFits(type, x, y) || biomeAt(Math.floor(mx)) !== c.biome) continue;
    let s = Math.abs(dist - 18) + rand() * 3;
    if (c.lift) s += Math.abs(my - (py - c.lift)); else if (type !== 'shark') s += Math.abs(y + d.h - p.y - p.h);
    if (s >= bs) continue;
    if (!losCells(px, p.y + .5, mx, my, Math.floor(mx), Math.floor(my))) s += 25;
    if (s < bs) { bs = s; best = { x, y }; }
  }
  return best;
}
function useCall(type) {      // the call is only used up if something actually comes
  const c = CALLS[type];
  if (biomeAt(Math.floor(p.x + p.w / 2)) !== c.biome) { toast('This call only works in ' + c.where, 1800); return; }
  const at = findCallSpot(type);
  if (!at) { toast('Nothing has room to appear here. Try somewhere more open.', 2400); return; }
  spawnMob(type, at.x, at.y);
  const m = mobs[mobs.length - 1]; m.anger = 60; m.face = at.x + m.w / 2 < p.x + p.w / 2 ? 1 : -1;
  for (let i = 0; i < 14; i++) addPart(p.x + p.w / 2, p.y + .6, (rand() - .5) * 5, -rand() * 4, ITEMS[inv[p.sel].k].col, .7, .12);
  consumeSel(); SFX[c.sfx](); p.swing = 1; G.uiDirty = true;
  toast(c.msg, 2800);
}
function pickHostile(x, y) {
  if (biomeAt(x) === 'desert' && rand() < .35) return 'scorpion';
  const q = rand();
  if (y > (surfY[x] || 0) + 8) { if (y > 88 && q < .25) return 'stalker'; if (q < .45) return 'bat'; }
  else { const t = { desert: 'mummy', jungle: 'slime', mushroom: 'fungal_slime', swamp: 'slime' }[biomeAt(x)]; if (t && q < .55) return t; } const r = rand(), base = r < .4 ? 'zombie' : r < .62 ? 'skeleton' : r < .84 ? 'creeper' : 'spider';
  const bm = biomeAt(x);
  if (base === 'spider') { if (bm === 'ash') return 'beetle'; if (bm === 'desert') return 'scorpion'; if (/snow|mushroom|ocean/.test(bm)) return bm + '_zombie'; }
  if (bm === 'ocean' && y > (surfY[x] || 0) + 8) return 'bat';
  return MOBDEF[bm + '_' + base] ? bm + '_' + base : base; }
function spawnSea(type, x) {      // fully submerged, any time of day, at most 4 at once
  if (x < 2 || x > W - 4 || mobs.filter(o => MOBDEF[o.type].sea).length >= 4) return;
  const y = SEA + 2 + (rand() * 7 | 0);
  for (let xx = x; xx <= x + 1; xx++) for (let yy = y - 1; yy <= Math.floor(y + MOBDEF[type].h); yy++) if (getB(xx, yy) !== B.WATER) return;
  spawnMob(type, x + .05, y);
}
function updateSpawns(dt) {
  G.spawnT -= dt; G.pigT -= dt;
  if (G.spawnT <= 0) { G.spawnT = 1.4; eachPlayer(spawnHostileNear); }
  if (G.pigT <= 0) { G.pigT = 7; eachPlayer(spawnPassiveNear); }
}
function spawnHostileNear() {
    let hc = 0; for (const m of mobs) if (HOSTILE[m.type] && (!NET.on || Math.abs(m.x - p.x) < 60)) hc++;
    if (hc < 10) {
            const side = rand() < .5 ? -1 : 1, x = Math.floor(p.x + side * (12 + rand() * 16));
      const type = pickHostile(x, p.y), d = MOBDEF[type];
      if (d.sea) spawnSea(type, x);
      else if (x > 2 && x < W - 4) {
        const sea = MOBDEF[type].sea, y0 = sea && p.y < surfY[x] + 8 ? surfY[x] - 4 : Math.floor(p.y - 8 + rand() * 20), wx = Math.ceil(d.w + .2);
        for (let y = Math.max(2, y0); y < Math.min(H - 3, y0 + 14); y++) {
          let free = SOLID[getB(x, y + 1)] === 1;
          for (let xx = x; xx < x + wx && free; xx++) {
            for (let yy = y - Math.ceil(d.h) + 1; yy <= y; yy++) if (SOLID[getB(xx, yy)] || (FLUID[getB(xx, yy)] && !(sea && getB(xx, yy) === B.WATER))) { free = false; break; }
          }
          if (free) {
            if (lightAt(x, y) <= 4) spawnMob(type, x + .05, y + 1 - d.h - .01);
            break;
          }
        }
      }
    }
}
function spawnPassiveNear() {
    for (let i = mobs.length - 1; i >= 0; i--) if (mobs[i].type === 'bird' && nearestDist(mobs[i].x) > 90 && !mobs[i].tracked) mobs.splice(i, 1);
    if (dayf > .5 && mobs.filter(m => m.type === 'bird' && Math.abs(m.x - p.x) < 45).length < 5) spawnBird(Math.floor(p.x + (rand() < .5 ? -1 : 1) * (22 + rand() * 14)));
    if (dayf > .5 && mobs.filter(m => !HOSTILE[m.type] && !MOBDEF[m.type].swim && m.type !== 'bird' && Math.abs(m.x - p.x) < 60).length < 10) spawnFauna(Math.floor(p.x + (rand() < .5 ? -1 : 1) * (18 + rand() * 22)));
}

function watered(fx, fy) {
  for (let dx = -4; dx <= 4; dx++) for (let dy = -1; dy <= 0; dy++) if (getB(fx + dx, fy + dy) === B.WATER) return true;
  return false;
}
function trySow(k, x, y) {      // banana, melon slice and cocoa beans are food that can also be planted
  if (getB(x, y) !== 0) return false;
  const below = getB(x, y + 1);
  let id = 0;
  if (k === 'banana' && MUSHSOIL[below]) id = B.BANANA_SHOOT;
  else if (k === 'melon_slice' && (MUSHSOIL[below] || below === B.FARMLAND)) id = B.MELON_SPROUT;
  else if (k === 'cocoa_beans' && (getB(x - 1, y) === B.JUNGLE_LOG || getB(x + 1, y) === B.JUNGLE_LOG)) id = B.COCOA_YOUNG;
  if (!id) return false;
  setB(x, y, id); consumeSel(); SFX.place(); p.placeCd = .25; p.swing = 1; return true;
}
function growPalm(x, gy) {
  const h = 5 + (rand() * 3 | 0), t = gy - h;
  for (let y = t - 2; y < gy - 1; y++) if (SOLID[getB(x, y)]) return;
  for (let y = t; y < gy; y++) setB(x, y, B.PALM_LOG);
  for (const [dx, dy] of [[0,-1],[1,-1],[-1,-1],[2,-1],[-2,-1],[3,0],[-3,0],[1,0],[-1,0],[3,1],[-3,1],[0,-2]]) if (!getB(x + dx, t + dy)) setB(x + dx, t + dy, B.PALM_LEAVES);
}
function growNew(x, y, id) {
  const ripe = rand() < 1 / 60, free = !getB(x, y - 1);
  if (id === B.BANANA_SHOOT) { if (ripe && free) { setB(x, y, B.BANANA_STEM); setB(x, y - 1, B.BANANA_BUNCH); } }
  else if (id === B.BANANA_STEM) { if (ripe && free) setB(x, y - 1, B.BANANA_BUNCH); }
  else if (id === B.MELON_SPROUT) { if (ripe && !overlap(p, { x, y, w: 1, h: 1 })) setB(x, y, B.MELON); }
  else if (id === B.COCOA_YOUNG) { if (ripe) setB(x, y, B.COCOA_POD); }
  else if (id === B.PALM_SAPLING) { if (ripe) growPalm(x, y + 1); }
  else if (SAP[id]) {
    if (!SAP[id].soil.includes(getB(x, y + 1))) breakBlock(x, y, true);
    else if (lightAt(x, y) >= 9 && rand() < 1 / 70) growSap(x, y);
  }
  else return false;
  return true;
}
function updatePlants() {
  for (const i of plants) {
    const id = world[i];
    if (!PLANT[id]) { plants.delete(i); continue; }
    const x = i % W, y = (i / W) | 0;
    if (nearestDist(x) > 64) continue;
    const below = getB(x, y + 1);
    if (id === B.RED_MUSHROOM || id === B.BROWN_MUSHROOM) {      // mushrooms only grow at night
      if (!MUSHSOIL[below]) { breakBlock(x, y, true); continue; }
      if (dayf < .3 && rand() < 1 / 25) growMushroom(x, y + 1, id === B.RED_MUSHROOM);
    } else if (growNew(x, y, id)) {
    } else if (id === B.REED) {
      if (!SOLID[below] && below !== B.REED) breakBlock(x, y, true);
      else if (getB(x, y - 1) === 0 && lightAt(x, y) >= 9 && rand() < 1 / 45) setB(x, y - 1, below === B.REED || rand() < .5 ? B.REED_TOP : B.REED);
    } else if (id === B.SAPLING) {
      if (below !== B.GRASS && below !== B.DIRT) { breakBlock(x, y, true); continue; }
      if (lightAt(x, y) >= 9 && rand() < 1 / 70) growTree(x, y + 1);
    } else {
      if (below !== B.FARMLAND) { breakBlock(x, y, true); continue; }
      if (id < B.WHEAT3 && lightAt(x, y) >= 9 && rand() < (watered(x, y + 1) ? 1 / 16 : 1 / 40)) setB(x, y, id + 1);
    }
  }
}

/* =====================================================================
   ITEMS & PARTICLES
   ===================================================================== */
function dropItem(k, n, x, y, vx, vy, delay) {
  items.push({ k, n, x: x - .15, y: y - .15, w: .3, h: .3, vx: vx === undefined ? (rand() - .5) * 3 : vx, vy: vy === undefined ? -3 : vy, age: 0, delay: delay === undefined ? .5 : delay, onGround: false, hitX: false });
  if (items.length > 320) items.shift();
}
function updateItems(dt) {
  const px = p.x + p.w / 2, py = p.y + p.h / 2;
  for (let i = items.length - 1; i >= 0; i--) {
    const e = items[i]; e.age += dt; e.delay -= dt;
    const dx = px - (e.x + .15), dy = py - (e.y + .15), d = Math.hypot(dx, dy);
    if (e.delay <= 0 && G.state === 'play' && d < 2.6 && canFit(e.k)) { e.vx = dx / (d || 1) * 7; e.vy = dy / (d || 1) * 7 - 1; }
    else e.vy = Math.min(e.vy + 22 * dt, 20);
    e.vx *= e.onGround ? Math.pow(.02, dt) : Math.pow(.6, dt);
    moveEntity(e, dt);
    if (solidPoint(e.x + .15, e.y + .15)) { e.y -= .5; e.vy = -3; }
    const t = getB(Math.floor(e.x + .15), Math.floor(e.y + .15));
    if (t === B.LAVA || e.age > 600 || e.y > H + 5) { items.splice(i, 1); continue; }
    if (e.delay <= 0 && G.state === 'play' && d < .9) {
      const left = addItem(e.k, e.n);
      if (left < e.n) { SFX.pickup(); if (left <= 0) { items.splice(i, 1); continue; } e.n = left; }
    }
  }
}
function addPart(x, y, vx, vy, col, life, size) { if (parts.length < 400) parts.push({ x, y, vx, vy, life, max: life, col, size }); }
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; }
    q.vy += 18 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
  }
}

/* =====================================================================
   DAY / NIGHT, CAMERA, UPDATE LOOP
   ===================================================================== */
function computeDay() {
  phase = (G.time / DAY_LEN) % 1;
  sunH = Math.sin(phase * Math.PI * 2);
  dayf = clamp((sunH + .2) * 2.5, 0, 1);
}
function snapCam() { updateCam(1, true); }
function updateCam(dt, snap) {
  voidZoom();
  const vw = cw / T, vh = ch / T;
  let tx = p.x + p.w / 2 - vw / 2, ty = p.y + p.h / 2 - vh / 2 - .5;
  tx = clamp(tx, 0, Math.max(0, W - vw)); ty = clamp(ty, 0, Math.max(0, H - vh));
  if (snap) { cam.x = tx; cam.y = ty; } else { const k = 1 - Math.exp(-10 * dt); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; }
}
function update(dt) {
  if (G.cine) { cineUpdate(dt); return; }
  G.time += dt; computeDay(); G.fade = Math.max(0, G.fade - dt * .7);
  vgUpdate(dt); updatePlayer(dt);
  if (G.state !== 'play') return;
  if (G.chestIdx && G.chestIdx.some(i => !IS_CHEST[world[i]])) closeInv();
  updateMobs(dt); updateBoats(dt); updateSpawns(dt); updateFish(dt); updateArrows(dt); updateTnts(dt); updateItems(dt); updateParts(dt);
  G.fw += dt; if (G.fw >= .12) { G.fw = 0; processFluids(actW); }
  G.fl += dt; if (G.fl >= .55) { G.fl = 0; processFluids(actL); }
  G.plantT += dt; if (G.plantT >= 1) { G.plantT = 0; updatePlants(); }
  if (Math.abs(p.x - G.lightCx) > 300) G.lightDirty = true;     // walked towards the edge of the lit window
  G.lightT -= dt;      // relight at most 4 times a second while the Void is feeding
  if (G.lightDirty && !(G.lightT > 0)) { computeLight(); G.lightDirty = false; G.lightT = theVoid() ? .25 : .1; }
  updateCam(dt, false);
  G.stationT -= dt; if (G.stationT <= 0) { G.stationT = .4; scanStations(); }
  G.saveT += dt; if (G.saveT > 20) { G.saveT = 0; saveGame(); }
}
