/* Blockland - void.js: everything about The Void (boss, art, cinematic, music, gear). Load after entities.js, before main.js. */
'use strict';

const VOID_HEAL = 100;
const VPH = [null,
  { size: 2, hp: 2000, r: 5, dmg: 25, every: 2, bite: 1, speed: 0, fear: 50 },      // fear: blocks from its edge where Fear and the full music reach
  { size: 5, hp: 4000, r: 7, dmg: 40, every: 1, bite: 3, speed: 3, at: 75, fear: 75 },
  { size: 15, hp: 8000, r: 9, dmg: 60, every: 1, bite: 10, speed: 3, at: 500, fear: 100 },
  { size: 25, hp: 16000, r: 11, dmg: 80, every: 1, bite: 10, speed: /* Blockland - void.js: everything about The Void (boss, art, cinematic, music, gear). Load after entities.js, before main.js. */
'use strict';

const VOID_HEAL = 100;
const VPH = [null,
  { size: 2, hp: 2000, r: 5, dmg: 25, every: 2, bite: 1, speed: 0, fear: 50 },      // fear: blocks from its edge where Fear and the full music reach
  { size: 5, hp: 4000, r: 7, dmg: 40, every: 1, bite: 3, speed: 3, at: 75, fear: 75 },
  { size: 15, hp: 8000, r: 9, dmg: 60, every: 1, bite: 10, speed: 3, at: 500, fear: 100 },
  { size: 25, hp: 16000, r: 11, dmg: 80, every: 1, bite: 10, speed: 5, at: 5000, fear: 150 },
  { size: 40, hp: 10000, r: 11, dmg: 80, every: .2, bite: 10, speed: 7, fear: 200 }];      // Phase 5: only an OmniTNT leads here; 50 blocks a second

MOBDEF.void = { w: 2, h: 2, hp: 2000, c: '#3a0a5a', drop: [] };
BOSS.void = { name: 'The Void', col: '#8a2be2', bar: .6 };
MOBDEF.yeti.drop = [['yeti_fur', 4, 6]];
defItem('yeti_fur', 'Yeti Fur', { desc: 'Thick white fur dropped by the Yeti.' });
defItem('voidite_reactor', 'Voidite Reactor', { reactor: true, stack: 1, desc: 'Right-click to summon The Void.' });
RECIPES.push({ out: 'voidite_reactor', n: 1, st: 'altar', in: { mythril_block: 1, gator_scale: 4, shark_tooth: 4, vulture_feather: 4, yeti_fur: 4, ember_core: 4 } });

EFFECTS.fear = { name: 'Fear', dur: 1, col: '#a050e0', bad: true, aura: true, art: ['..####..', '.######.', '#++##++#', '#++##++#', '########', '###++###', '.#++++#.', '..####..'] };      // aura: no countdown (see voidMood)
const theVoid = () => mobs.find(m => m.type === 'void' && !m.dead);
function addVoid(cx, cy, saved) {
  spawnMob('void', cx - 1, cy - 1);
  const m = mobs[mobs.length - 1];
  Object.assign(m, { phase: 1, eaten: 0, max: 2000, eatT: 2, shotT: 3, age: 0, debris: [], shots: [], aimT: 5, slamT: 7, callT: 6 }, saved);
  m.w = m.h = (saved && saved.size) || VPH[m.phase].size; m.x = cx - m.w / 2; m.y = cy - m.h / 2;
}
function summonVoid() {
  if (theVoid()) { toast('The Void is already here', 1800); return; }
  addVoid(clamp(p.x + p.face * 10, 4, W - 4), Math.max(4, p.y - 7));
  consumeSel(); toast('The Void has awakened...', 3000); tone(60, 2, 'sawtooth', .15, 30);
}

let voidPending = null;      // saved boss, restored after the other mobs spawn
const voidSave = () => {
  const c = G.cine, m = theVoid(); if (!m) return null;
  if (c && c.revive && !c.done) return { x: c.vx, y: c.vy, s: { phase: 5, age: 0, eaten: m.eaten, hp: VPH[5].hp, max: VPH[5].hp, slain: false, size: VPH[5].size } };
  return { x: m.x + m.w / 2, y: m.y + m.h / 2, s: { phase: m.phase, age: m.age, eaten: m.eaten, hp: m.hp, max: m.max, slain: m.slain, size: m.w } };
};
function voidRestore() { if (voidPending) addVoid(voidPending.x, voidPending.y, voidPending.s); voidPending = null; compassRestore(); }

function voidEdible(x, y) {
  const id = getB(x, y);
  return id !== 0 && !FLUID[id] && BLOCKS[id].hard !== Infinity && id !== B.OBSIDIAN && id !== B.VOID_BLOCK && id !== B.OMNI_TNT && !BLOCKS[id].voidOnly && !BLOCKS[id].key.endsWith('voidite_ore');
}
function voidNearest(cx, cy, n, max = 200) {      // search outwards ring by ring
  const x0 = Math.floor(cx), y0 = Math.floor(cy), found = [], d = a => Math.hypot(a[0] + .5 - cx, a[1] + .5 - cy);
  for (let r = 0; r <= max && found.length < n; r++)
    for (let dy = -r; dy <= r; dy++) if (y0 + dy >= 0 && y0 + dy < H) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r)
      if (voidEdible(x0 + dx, y0 + dy)) found.push([x0 + dx, y0 + dy]);
  return found.sort((a, b) => d(a) - d(b)).slice(0, n);
}
function voidConsume(m) {
  m.eaten++; m.hp = Math.min(m.max, m.hp + VOID_HEAL);
  if (m.phase === 5 && m.age >= 300) { const g = Math.min(.002, 400 - m.w); m.w += g; m.h = m.w; m.x -= g / 2; m.y -= g / 2; }      // +0.001 radius per block, max radius 200
  const next = VPH[m.phase + 1];
  if (next && m.eaten >= next.at) {
    const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
    m.phase++; m.w = m.h = next.size; m.x = cx - m.w / 2; m.y = cy - m.h / 2;
    m.max = m.hp = next.hp;
    toast('The Void grows!', 2800); tone(50, 1.5, 'sawtooth', .18, 160);
  }
}
function voidAI(m, dt) {
  const v = VPH[m.phase];
  let cx = m.x + m.w / 2, cy = m.y + m.h / 2;
  const who = voidPick(m);      // multiplayer: head for the farthest player, attack whoever is near
  enterActor(who.chase);
  let dx = p.x + p.w / 2 - cx, dy = p.y + p.h / 2 - cy, dist = Math.hypot(dx, dy) || 1, playing = G.state === 'play' && !G.creative;
  leaveActor();
  m.hurt -= dt; m.cool -= dt;
  if (m.phase === 5) m.age += dt;
  const still = m.phase === 5 && m.age < 180;      // 3 minutes to get away
  const guarded = m.phase >= 3 && !m.slain && !(m.phase === 5 && m.age < 300);      // Phase 5 sends its Guardian at 5:00
  const quiet = still || (guarded && m.phase < 5);
  let fly = m.phase === 3 ? clamp(2 + (dist - 10) / 15, 2, 4) : still ? 0 : v.speed;      // Phase 3: faster the further away you are
  if (m.phase === 3 && guarded) fly *= .1;
  if (fly) {      // floats through everything, eating what it touches
    if (playing && dist > .5) { cx += dx / dist * fly * dt; cy += dy / dist * fly * dt; m.x = cx - m.w / 2; m.y = cy - m.h / 2; }
    const R = m.phase < 5 ? m.w / 2 : -1;      // Phase 5 eats only at its set rate
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++)
      if (Math.hypot(x + .5 - cx, y + .5 - cy) <= R && voidEdible(x, y)) { breakBlock(x, y, false, true); voidConsume(m); }
  }
  enterActor(who.attack);      // everything below that aims at a player aims at this one
  dx = p.x + p.w / 2 - cx; dy = p.y + p.h / 2 - cy; dist = Math.hypot(dx, dy) || 1; playing = G.state === 'play' && !G.creative;
  if (!still && (m.eatT -= dt) <= 0) {
    m.eatT = Math.max(0, m.eatT + v.every);
    for (const [x, y] of voidNearest(cx, cy, v.bite, 200 + m.w / 2)) {
      const id = getB(x, y); if (!id) continue;
      m.debris.push({ x: x + .5, y: y + .5, id }); breakBlock(x, y, false, true);
    }
  }
  for (let i = m.debris.length - 1; i >= 0; i--) {
    const d = m.debris[i], ex = cx - d.x, ey = cy - d.y, l = Math.hypot(ex, ey);
    if (l < m.w / 4) { m.debris.splice(i, 1); voidConsume(m); } else { d.x += ex / l * (12 + l) * dt; d.y += ey / l * (12 + l) * dt; }
  }
  if (guarded) {
    if (m.guard && m.guard.dead) {
      m.slain = true;
      if (NET.on) { const winner = m.guard.lastHit; netGive(winner, 'abyssal_core', 1); toast('The Void Guardian is slain!', 3000); }
      else { if (addItem('abyssal_core', 1)) dropItem('abyssal_core', 1, p.x, p.y); toast('You claimed the Abyssal Core!', 3000); }
    } else if (playing && !mobs.includes(m.guard)) {
      spawnMob('guardian', clamp(p.x + p.face * 12, 2, W - 4), Math.max(2, p.y - 6));
      m.guard = mobs[mobs.length - 1]; toast('The Void Guardian appears!', 3000);
    }
  }
  if ((m.shotT -= dt) <= 0 && playing && !quiet && dist < 60 + m.w / 2) {
    m.shotT = 3; tone(110, .3, 'square', .06, 50);
    m.shots.push({ x: cx, y: cy, vx: dx / dist * 12, vy: dy / dist * 12, life: 6, r: v.r, dmg: v.dmg });
  }
  for (let i = m.shots.length - 1; i >= 0; i--) {
    const s = m.shots[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
    let hit = false;
    eachPlayer(() => { if (G.state === 'play' && !G.creative && s.x > p.x - .3 && s.x < p.x + p.w + .3 && s.y > p.y - .3 && s.y < p.y + p.h + .3) hit = true; });
    if (hit || (Math.hypot(s.x - cx, s.y - cy) > m.w / 2 + 1 && solidAt(Math.floor(s.x), Math.floor(s.y)))) { m.shots.splice(i, 1); explode(s.x, s.y, s.r, s.dmg, 'void'); }
    else if (s.life <= 0) m.shots.splice(i, 1);
  }
  if (playing && !quiet) voidAttacks(m, dt, cx, cy, dist); else m.aim = m.slam = null;
  leaveActor();
  if (!still && m.cool <= 0) eachPlayer(() => {      // touching it hurts, whoever you are
    const qx = p.x + p.w / 2 - cx, qy = p.y + p.h / 2 - cy;
    if (G.state !== 'play' || G.creative || Math.hypot(qx, qy) >= m.w / 2 + .4) return;
    m.cool = 1.2; hurtPlayer(6, 'mob'); p.vx = Math.sign(qx) * 9; p.vy = -6;
  });
}
function voidAttacks(m, dt, cx, cy, dist) {
  const v = VPH[m.phase], px = p.x + p.w / 2, py = p.y + p.h / 2;
  if (m.aim) {      // Aimed Shot: leads your movement, then fires a fast bolt
    const a = m.aim; a.t -= dt;
    if (a.t > .25) { a.x = px + p.vx * Math.hypot(px - cx, py - cy) / 26; a.y = py; }
    if (a.t <= 0) {
      const d = Math.hypot(a.x - cx, a.y - cy) || 1;
      m.shots.push({ x: cx, y: cy, vx: (a.x - cx) / d * 26, vy: (a.y - cy) / d * 26, life: 3, r: 3, dmg: v.dmg });
      tone(400, .25, 'sawtooth', .08, 80); m.aim = null;
    }
  } else if ((m.aimT -= dt) <= 0 && dist < 60 + m.w / 2) { m.aimT = 7 - m.phase; m.aim = { t: 1, x: px, y: py }; tone(500, .5, 'sine', .05, 900); }
  if ((m.callT -= dt) <= 0 && dist < 60 + m.w / 2) { m.callT = 6; voidlings(cx, cy, m.phase * 3 + 1, m.phase + 2); }
  if (m.phase < 2) return;
  if (m.slam) {      // Tentacle Slam: rears up, then craters the ground
    const s = m.slam; s.t += dt;
    if (!s.hit && s.t >= 1) {
      s.hit = true; burst(s.x, s.y - .4, 45, 16); noiseBurst(.6, .28, 600); tone(60, .5, 'sawtooth', .14, 28);
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const bx = Math.floor(s.x) + x, by = Math.floor(s.y) + y; if (Math.hypot(x, y) <= 2.2 && voidEdible(bx, by)) breakBlock(bx, by, false, true); }
      eachPlayer(() => {
        const qx = p.x + p.w / 2, qy = p.y + p.h / 2;
        if (Math.hypot(qx - s.x, qy - s.y) < 3) { p.boat = null; hurtPlayer(v.dmg >> 1, 'mob', true); p.vx = (Math.sign(qx - s.x) || 1) * 12; p.vy = -9; }
      });
    }
    if (s.t > 1.6) m.slam = null;
  } else if ((m.slamT -= dt) <= 0 && dist < m.w / 2 + 18) { m.slamT = 10 - m.phase; m.slam = { x: px, y: p.y + p.h, t: 0 }; }
}

/* ---------- Voidlings: small flying Void mobs ---------- */
MOBDEF.voidling = { w: .8, h: .6, hp: 30, c: '#7a28b0', drop: [['void_pearl', 1, 1, .2]] };
HOSTILE.voidling = 1;
function voidlings(x, y, cap, count = 2) {      // up to count more, never more than cap alive
  let n = mobs.filter(o => o.type === 'voidling' && !o.dead).length;
  for (let i = 0; i < count && n < cap; i++, n++) spawnMob('voidling', x + (i - (count - 1) / 2) * 1.5, y);
}
function voidlingAI(m, dt) {      // hovers above you, then dives; flies through walls
  m.hurt -= dt; m.cool -= dt; m.t -= dt;
  const dx = p.x + p.w / 2 - m.x - m.w / 2, dy = p.y + p.h / 2 - m.y - m.h / 2;
  if (Math.hypot(dx, dy) > 90 && !m.tracked) { m.dead = true; return; }
  if (G.state !== 'play' || G.creative) return;
  if (m.t < -1.2) m.t = 2 + rand() * 2;
  const dive = m.t <= 0, gx = dive ? dx : dx + Math.sin(G.time * 2 + m.snd) * 4, gy = dive ? dy : dy - 4;
  const g = Math.hypot(gx, gy) || 1, sp = dive ? 11 : Math.min(7, g * 3), k = Math.min(1, 5 * dt);
  m.vx += (gx / g * sp - m.vx) * k; m.vy += (gy / g * sp - m.vy) * k;
  m.x += m.vx * dt; m.y += m.vy * dt; m.face = dx < 0 ? -1 : 1;
  if (m.cool <= 0 && overlap(m, p, .1)) { m.cool = 1; m.t = 2.5; hurtPlayer(12, 'mob'); p.vx += m.face * 6; p.vy = Math.min(p.vy, -4); }
}
/* ---------- Guardian, OmniTNT, zoom ---------- */
MOBDEF.guardian = { w: 2, h: 3, hp: 3000, c: '#6a1fa8', drop: [] };
BOSS.guardian = { name: 'Void Guardian', col: '#d060ff', bar: .6 };
BLOCKS[B.VOID_BLOCK].tier = 9;      // Voidite Pickaxe only
defItem('abyssal_core', 'Abyssal Core', { desc: 'Taken from the Void Guardian.' });
defItem('knowledge_book', 'Book of Knowledge', {});
defItem('void_reactor', 'Void Reactor', { stack: 1, desc: 'The prize for destroying The Void.' });
RECIPES.push({ out: 'knowledge_book', n: 1, st: 'altar', in: { leather: 2, voidite: 1 } },
  { out: 'omni_tnt', n: 1, st: 'altar', in: { mythril_block: 2, voidite_block: 4, abyssal_core: 1, knowledge_book: 1 } });

function guardianAI(m, dt) {      // flies through walls; enraged below half health
  if (G.state !== 'play' || G.creative) return;
  let cx = m.x + m.w / 2, cy = m.y + m.h / 2;
  const px = p.x + p.w / 2, py = p.y + p.h / 2, dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1, rage = m.hp < MOBDEF.guardian.hp / 2;
  m.hurt -= dt; m.cool -= dt; m.shoot -= dt; m.dash = (m.dash === undefined ? 4 : m.dash) - dt;
  if (m.dash <= -.7) m.dash = rage ? 2.5 : 4;
  const sp = m.dash <= 0 ? 18 : d > 7 ? (rage ? 8 : 6) : 0;
  m.x += dx / d * sp * dt; m.y += dy / d * sp * dt; m.face = dx < 0 ? -1 : 1;
  if (m.mark === undefined) m.mark = m.hp;
  if (m.mark - m.hp > 250) {      // blinks to your other side after taking a beating
    m.mark = m.hp; burst(cx, cy, 30, 10);
    m.x = clamp(px + (Math.sign(dx) || 1) * 9, 2, W - 3) - m.w / 2; m.y = py - 3 - m.h / 2; m.shoot = .6;
    cx = m.x + m.w / 2; cy = m.y + m.h / 2; burst(cx, cy, 30, 10);
  }
  if (m.shoot <= 0 && d < 40) {
    m.shoot = rage ? 1.3 : 1.8; m.volleys = (m.volleys || 0) + 1; SFX.shoot();
    const ring = rage && m.volleys % 3 === 0, n = ring ? 16 : rage ? 7 : 5, base = Math.atan2(py - cy, px - cx);
    for (let i = 0; i < n; i++) { const a = base + (ring ? i * Math.PI / 8 : (i - (n - 1) / 2) * .16); arrows.push({ x: cx, y: cy, vx: Math.cos(a) * 13, vy: Math.sin(a) * 13, fromPlayer: false, dmg: 18, life: 3, stuck: false, quill: true, cause: 'mob' }); }
    if (ring) voidlings(cx, cy, 3);
  }
  if (m.cool <= 0 && overlap(m, p, .1)) { m.cool = 1; hurtPlayer(28, 'mob'); p.vx = m.face * 10; p.vy = -6; }
}
const OMNI_R = 50;
function omniCrater(x, y) {      // everything goes except bedrock and the blast-proof void blocks
  for (let dy = -OMNI_R; dy <= OMNI_R; dy++) for (let dx = -OMNI_R; dx <= OMNI_R; dx++) {
    const bx = x + dx, by = y + dy;
    if (dx * dx + dy * dy > OMNI_R * OMNI_R || bx < 0 || bx >= W || by < 0 || by >= H) continue;
    const id = getB(bx, by);
    if (!id || id === B.BEDROCK || id === B.VOID_BLOCK || BLOCKS[id].voidOnly) continue;
    if (!FLUID[id]) breakBlock(bx, by, false, true);
    if (FLUID[getB(bx, by)]) setB(bx, by, 0);
  }
  arrows.length = 0; p.safeFall = true;      // no fall damage from the ground vanishing
}
function voidLoot(x, y) {      // a chest where the middle of the Void was, ringed by Void Blocks
  x = clamp(x, 1, W - 2); y = clamp(y, 1, H - 3);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const id = getB(x + dx, y + dy); if (id && id !== B.BEDROCK) breakBlock(x + dx, y + dy, false, true);
  }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) setB(x + dx, y + dy, dx || dy ? B.VOID_BLOCK : B.CHEST);
  chests.set(y * W + x, Array.from({ length: 27 }, (_, i) => i === 13 ? { k: 'void_reactor', n: 1 } : { k: 'voidite', n: 1 }));
  if (overlap(p, { x: x - 1, y: y - 1, w: 3, h: 3 })) { p.y = y - 1 - p.h - .01; p.vy = 0; p.fallFrom = p.y; }
}
function omniFinish(c) {
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i];
    if ((m === c.v && !c.revive) || (c.v && m.type === 'guardian') || (m.type !== 'void' && Math.hypot(m.x + m.w / 2 - c.x - .5, m.y + m.h / 2 - c.y - .5) <= OMNI_R)) mobs.splice(i, 1);
  }
  if (c.revive) {
    Object.assign(c.v, { phase: 5, age: 0, hp: VPH[5].hp, max: VPH[5].hp, slain: false, guard: null, eatT: 1, hurt: 0, aim: null, slam: null,
      w: VPH[5].size, h: VPH[5].size, x: c.vx - VPH[5].size / 2, y: c.vy - VPH[5].size / 2 });
    toast('Phase 5. You have 3 minutes. Run!', 5000);
  } else if (c.v) voidLoot(Math.floor(c.vx), Math.floor(c.vy));
  saveGame();
}

/* ===== Void and Guardian art, OmniTNT cinematic, zoom, music ===== */

function voidZoom() {
  if (G.cine) return;
  const m = theVoid(), base = clamp(Math.round(ch / 18), 26, 56);
  const gap = m ? Math.hypot(m.x + m.w / 2 - p.x, m.y + m.h / 2 - p.y) - m.w / 2 : 1e9;
  let z = 1;
  if (m && m.phase === 5) { if (gap < 120) z = clamp(ch / (m.w * 1.6) / base, 8 / base, .35); }      // fits the whole Void, down to 8px blocks
  else if (m && m.phase === 4 && gap < 75) z = .35;
  else if (m && m.phase === 3 && gap < 25) z = .5;
  T += Math.sign(Math.round(base * z) - T);
}

function mGuardian(e) {      // drawn on the same 16px grid as other mobs
  const t = G.time, dash = e.dash <= 0, ar = '#2a1540', arL = '#4a2870', arD = '#160a26', trim = '#9a6ad8', glow = '#ff58ff';
  ctx.translate(0, Math.sin(t * 2.5) * 1.5); if (dash) ctx.rotate(.25);
  for (let i = 0; i < 5; i++) { const x = -14 + i * 5, w = Math.sin(t * 4 + i) * 2; Pg(i % 2 ? '#14081f' : '#24103a', [[x, -33], [x + 8, -33], [x + 6 + w, -4 - (i % 2) * 6], [x + 3 + w, -10], [x - 1 + w, -1 - (i % 3) * 4]]); }
  for (let i = 0; i < 7; i++) { const s = 7 - i; R(Math.sin(t * 5 + i * .8) * i * .6 - s / 2, -17 + i * 2.5, s, 3, i % 2 ? ar : arD); }
  Bx(-19, -23 - Math.sin(t * 3) * 1.5, 6, 7, arD); R(-18, -21 - Math.sin(t * 3) * 1.5, 4, 1, trim);
  Pg(ar, [[-10, -37], [10, -37], [7, -25], [4, -16], [-4, -16], [-7, -25]]); Pg(arL, [[-10, -37], [10, -37], [8, -34], [-8, -34]]);
  R(-6, -23, 12, 1.5, trim); R(-4, -20, 8, 1, trim); R(-7, -32, 2, 7, arD); R(5, -32, 2, 7, arL);
  Pg('#05010a', [[0, -34], [6, -28], [0, -22], [-6, -28]]);
  ctx.globalAlpha = .7 + Math.sin(t * 6) * .3; Pg(glow, [[0, -32], [4, -28], [0, -24], [-4, -28]]); ctx.globalAlpha = 1; R(-1, -29, 2, 2, '#ffffff');
  for (const s of [-1, 1]) {
    Pg(s < 0 ? ar : arL, [[s * 6, -39], [s * 15, -38], [s * 17, -30], [s * 8, -32]]); Pg(trim, [[s * 8, -32], [s * 17, -30], [s * 16, -32], [s * 9, -34]]);
    Pg(trim, [[s * 10, -38], [s * 16, -47], [s * 14, -37]]); Pg(glow, [[s * 14, -43], [s * 16, -47], [s * 15, -42]]);
    Pg('#d8ccf0', [[s * 4, -46], [s * 10, -49], [s * 11, -57], [s * 7, -51], [s * 3, -48]]);
  }
  Bx(-6, -48, 12, 11, ar); R(-6, -48, 12, 2, arL); R(-4, -43, 10, 4, '#05010a'); R(-2, -42, 2.5, 2, glow); R(3, -42, 2.5, 2, glow);
  for (let i = -2; i < 5; i += 2) R(i, -39, 1, 2, trim);
  Pg(glow, [[0, -55], [2.5, -50], [0, -47], [-2.5, -50]]); R(-.5, -53, 1, 2, '#ffffff');
  ctx.save(); ctx.translate(15, -23 + Math.sin(t * 3) * 1.5); ctx.rotate(dash ? 1.3 : .22);      // greatblade
  R(-1, -2, 2, 14, '#3a3040'); R(-1.5, 11, 3, 3, glow);
  Pg('#5a2a92', [[-4, -3], [4, -3], [5, -26], [0, -35], [-5, -26]]); Pg('#a060e8', [[0, -3], [4, -3], [5, -26], [0, -35]]); R(-.5, -30, 1, 26, '#f0d8ff');
  R(-6, -4, 12, 2, trim); Bx(-3.5, 0, 7, 6, arL); ctx.restore();
  for (let i = 0; i < 5; i++) { const a = t * 1.6 + i * 1.256, x = Math.cos(a) * 22, y = -28 + Math.sin(a) * 8; Pg(i % 2 ? trim : glow, [[x, y - 3], [x + 1.5, y], [x, y + 3], [x - 1.5, y]]); }
}

function mVoidling(e) {
  const t = G.time, f = Math.sin(t * 14 + e.snd * 7), tip = f * 5 - 3, gape = e.t <= 0 ? 1.6 : 0;
  ctx.translate(0, -5 + Math.sin(t * 5 + e.snd) * .8);
  for (const s of [-1, 1]) {      // ribbed membrane wings
    Pg(s < 0 ? '#3a1062' : '#52208a', [[s * 3, -2], [s * 9, -8 + tip * .4], [s * 17, -4 + tip], [s * 14, 1 + tip * .6], [s * 12.5, tip * .35 - 1], [s * 10, 4 + tip * .3], [s * 7.5, .5], [s * 3, 3]]);
    limb('#b070e8', 1, [[s * 3, -2], [s * 9, -8 + tip * .4], [s * 17, -4 + tip]]);
    limb('#8a48c8', .6, [[s * 9, -8 + tip * .4], [s * 10, 4 + tip * .3]]);
    R(s * 9 - .5, -10 + tip * .4, 1, 2, '#f0e8ff');
  }
  let ax = -1, ay = 3;
  for (let i = 1; i < 7; i++) { const bx = -1 - i * 1.5, by = 3 + i * 1.4 + Math.sin(t * 8 - i) * i * .35; limb(i % 2 ? '#4a1880' : '#2a0a4a', 3.4 - i * .4, [[ax, ay], [bx, by]]); ax = bx; ay = by; }
  E(ax, ay, 1.2, 1.2, '#ff58ff');
  Pg('#d8ccf0', [[-4, -3], [-7, -10], [-1, -5]]); Pg('#f0e8ff', [[1, -5], [4.5, -11], [4.5, -3]]);
  E(0, 0, 6.2, 5.6, '#07010d'); E(0, 0, 5.3, 4.7, '#2a0848'); E(-1.5, -1.8, 2.8, 1.8, '#5a1a90');
  E(2.2, -.8, 2.8, 2.5, '#ff58ff'); E(2.2, -.8, 1.6, 1.5, '#ffd0ff'); R(2.6, -2.6, .9, 3.6, '#12001c');
  Pg('#14022a', [[-1.5, -4.5], [5.5, -2.4], [5.5, -4.8]]);
  Pg('#000000', [[0, 2], [5.5, 1.4], [4.5, 3.8 + gape], [1, 4.2 + gape]]);
  Pg('#f0e8ff', [[.6, 2], [1.4, 3.6], [2.2, 1.8]]); Pg('#f0e8ff', [[3.2, 1.7], [4, 3.3], [4.8, 1.5]]);
}

function voidTentacle(m, x, y, ox, oy) {      // grows out, rears back, whips down at t = 1, then drags back
  const s = m.slam, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const tx = s.x * T - ox, ty = s.y * T - oy, side = Math.sign(x - tx) || 1;
  const grow = ease(s.t / .5) * (1 - ease((s.t - 1.15) / .45)), hit = ease((s.t - .84) / .16);
  if (grow <= 0) return;
  x -= side * m.w * T * .25; y -= m.w * T * .18;      // sprouts from the surface, not the eye
  const ex = x + (tx + side * T * 2.5 * (1 - hit) - x) * grow, ey = y + (ty - T * 8 * (1 - hit) - y) * grow;
  const mx = (x + ex) / 2 + side * T * 2 * (1 - hit), my = Math.min(y, ey) - T * (7 - hit * 3.5) * grow, pts = [];
  for (let i = 0; i <= 30; i++) {
    const q = i / 30, g = 1 - q;
    let dx = g * (mx - x) + q * (ex - mx), dy = g * (my - y) + q * (ey - my); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const wave = Math.sin(q * 9 - G.time * 9) * Math.sin(q * Math.PI) * T * .4 * (1 - hit * .8);
    pts.push({ x: g * g * x + 2 * g * q * mx + q * q * ex - dy * wave, y: g * g * y + 2 * g * q * my + q * q * ey + dx * wave, dx, dy, nx: -dy * side, ny: dx * side, w: T * (1.1 * g + .2) });
  }
  const at = (a, k, d = 0) => [a.x + a.nx * a.w * k + a.dx * d, a.y + a.ny * a.w * k + a.dy * d];
  const path = list => { ctx.beginPath(); list.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); };
  const fill = (col, list) => { ctx.fillStyle = col; path(list); ctx.closePath(); ctx.fill(); };
  const line = (col, w, k) => { ctx.strokeStyle = col; ctx.lineWidth = w; path(pts.map(a => at(a, k))); ctx.stroke(); };
  const dot = ([a, b], r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill(); };
  const body = pts.map(a => at(a, 1)).concat(pts.map(a => at(a, -1)).reverse());
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (let i = 3; i < 28; i += 4) fill('#d8ccf0', [at(pts[i], .8), at(pts[i], 1.7, T * .4), at(pts[i + 2], .8)]);      // thorns
  ctx.strokeStyle = '#05000c'; ctx.lineWidth = T * .22; path(body); ctx.closePath(); ctx.stroke();
  const gr = ctx.createLinearGradient(x, y, ex, ey); gr.addColorStop(0, '#14022a'); gr.addColorStop(1, '#6a24a8');
  fill(gr, body);
  line('rgba(190,110,255,.55)', T * .14, .55);
  line('rgba(255,88,255,' + (.65 + .3 * Math.sin(G.time * 14)) + ')', T * .09, 0);
  for (let i = 4; i < 29; i += 3) { const c = at(pts[i], -.55), r = pts[i].w * .3; dot(c, r, '#e6a8ff'); dot(c, r * .5, '#2a0848'); }
  const e = pts[30];
  glowAt(e.x, e.y, T * 1.6, 'rgba(255,88,255,.6)');
  for (const k of [-1, 1]) fill('#f0d8ff', [[e.x + e.nx * k * T * .25, e.y + e.ny * k * T * .25], [e.x + e.dx * T * 1.2 + e.nx * k * T * .6, e.y + e.dy * T * 1.2 + e.ny * k * T * .6], [e.x + e.dx * T * .45, e.y + e.dy * T * .45]]);
  ctx.restore();
  if (s.t >= 1 && s.t < 1.3) glowAt(tx, ty, T * 4.5, 'rgba(226,150,255,' + (1.3 - s.t) * 2.8 + ')');
}

function pdisc(cx, cy, r, col) {      // crisp pixel circle
  ctx.fillStyle = col;
  for (let y = -Math.round(r); y < r; y++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - (y + .5) * (y + .5)))); ctx.fillRect(cx - w, cy + y, w * 2, 1.15); }
}
function glowAt(x, y, r, col) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(80,0,140,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function voidBody(m, x, y) {
  const r = Math.max(2, Math.round(m.w * 8)), n = [0, 8, 14, 20, 28, 36][m.phase], t = G.time;
  const sq = (px, py, s, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s); };
  ctx.save(); ctx.translate(x, y); ctx.scale(T / 16, T / 16);
  glowAt(0, 0, r * 2.3, 'rgba(120,30,200,.55)');
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) for (let k = 0; k < 20; k++) {
    const f = k / 19, a = i / n * 6.283 + t * .12 + Math.sin(t * 2.5 + i * 1.7 - f * 4) * .5 * f, d = r * (.75 + f * (1.1 + (i % 3) * .25));
    const px = Math.cos(a) * d, py = Math.sin(a) * d, s = Math.max(1, Math.round(r * .25 * (1 - f)));
    if (!pass) sq(px, py, s + 2, '#07010d');
    else { sq(px, py, s, '#2b0a48'); sq(px - s * .2, py - s * .2, Math.ceil(s * .4), '#6a24a8'); if (k % 4 === 2) sq(px, py, Math.ceil(s * .3), '#c060ff'); }
  }
  pdisc(0, 0, r + 1, '#07010d'); pdisc(0, 0, r - 1, '#5a1a90'); pdisc(-r * .05, -r * .05, r * .88, '#2a0848'); pdisc(0, 0, r * .7, '#14022a'); pdisc(0, 0, r * .45, '#000000');
  for (let j = 0; j < 5; j++) for (let k = 0; k < 20; k++) { const a = j * 1.256 + k * .2 - t * 1.8, d = r * (.46 + k * .023); sq(Math.cos(a) * d, Math.sin(a) * d, Math.max(1, Math.round(r * .08 * (1 - k / 22))), k % 2 ? '#c060ff' : '#8a2ed0'); }
  if (m.phase >= 3) { pdisc(0, 0, r * .22, '#ff58ff'); pdisc(0, 0, r * .14, '#ffd0ff'); ctx.fillStyle = '#000'; ctx.fillRect(-r * .035, -r * .2, r * .07, r * .4); }
  for (let i = 0; i < n * 2; i++) { const f = 1 - (t * .35 + i * .137) % 1, a = i * 2.4 + t; sq(Math.cos(a) * r * (.3 + f * 1.6), Math.sin(a) * r * (.3 + f * 1.6), i % 3 ? 1 : 2, '#e8b0ff'); }
  if (m.hurt > 0) pdisc(0, 0, r, 'rgba(255,90,208,.35)');
  ctx.restore();
}
function drawVoids(ox, oy) {
  for (const m of mobs) {
    if (m.dead) continue;
    const x = (m.x + m.w / 2) * T - ox, y = (m.y + m.h / 2) * T - oy;
    if (m.type === 'guardian') { glowAt(x, y - T * .2, T * 1.3, 'rgba(255,88,255,.3)'); glowAt(x + m.face * T * .1, y - T * 1.1, T * .5, 'rgba(255,120,255,.7)'); }
    if (m.type === 'voidling') glowAt(x, y, T * .8, 'rgba(255,88,255,.45)'); if (m.type === 'voidling') glowAt(x + m.face * T * .14, y, T * .4, 'rgba(255,170,255,.85)');
    if (m.type !== 'void') continue;
    for (const d of m.debris) ctx.drawImage(TEX[d.id], d.x * T - ox - T * .35, d.y * T - oy - T * .35, T * .7, T * .7);
    voidBody(m, x, y);
    if (m.slam && !G.cine) voidTentacle(m, x, y, ox, oy);
    for (const s of m.shots) { const sx = s.x * T - ox, sy = s.y * T - oy; glowAt(sx, sy, T * .8, 'rgba(176,80,255,.9)'); pdisc(Math.round(sx), Math.round(sy), Math.round(T * .24), '#000000'); }
  }
}

/* ---------- OmniTNT cinematic: charge, blast, the Void collapses, reveal ---------- */
const BOOM = 2.4, POP = 4.8, ERUPT = 9, CEND = 8;
function cineHide(on) { for (const id of ['#hotbar', '#topinfo', '#itemname']) $(id).classList.toggle('hidden', on); }
function omniBlast(x, y) {
  if (G.cine) return;
  x = clamp(x, 1, W - 2); y = clamp(y, 1, H - 2);
  const boss = theVoid();      // the Void is caught if any part of it is inside the blast
  const v = boss && Math.hypot(boss.x + boss.w / 2 - x - .5, boss.y + boss.h / 2 - y - .5) - boss.w / 2 <= OMNI_R ? boss : null;
  if (v) v.shots.length = v.debris.length = 0;
  G.cine = { t: 0, x, y, v, size: v && v.w, vx: v && v.x + v.w / 2, vy: v && v.y + v.h / 2, fx: cam.x + cw / T / 2, fy: cam.y + ch / T / 2 };
  G.cine.revive = !!v && v.phase < 5; G.cine.end = G.cine.revive ? 13 : CEND;
  arrows.length = tnts.length = 0; mouse.l = mouse.r = false; p.mine = null;
  p.god = 5; delete p.fx.burnt; delete p.fx.poison;      // immortal for 5 s; the timer waits while the cutscene plays
  cineHide(true); tone(45, BOOM, 'sawtooth', .16, 700);
}
function burst(x, y, n, sp) { for (let i = 0; i < n; i++) addPart(x, y, (rand() - .5) * sp, (rand() - .5) * sp, ['#ffffff', '#e27aff', '#7a28b0'][i % 3], .5 + rand(), .12 + rand() * .2); }
function cineUpdate(dt) {
  const c = G.cine, was = c.t, cx = c.x + .5, cy = c.y + .5; c.t += dt; G.time += dt; computeDay();
  const base = clamp(Math.round(ch / 18), 26, 56), after = c.t > BOOM;
  let gx = cx, gy = cy, tz = base * (after ? .3 : 1.5);
  if (after && c.v) { gx = (cx + c.vx) / 2; gy = (cy + c.vy) / 2; tz = clamp(ch / (Math.abs(c.vy - cy) + c.size + 8), base * .25, base * .35); }
  if (c.revive && c.t > POP) { gx = c.vx; gy = c.vy; tz = Math.max(8, Math.min(base * .35, ch / (c.t > ERUPT ? 64 : c.size + 16))); }
  T += Math.sign(Math.round(tz) - T);
  const k = 1 - Math.exp(-4 * dt), sh = c.t < BOOM ? c.t / BOOM * .15 : Math.max(0, 1 - (c.t - BOOM) / 3) * .7 + (c.revive && c.t > POP && c.t < ERUPT + 2 ? .35 : 0);
  c.fx += (gx - c.fx) * k; c.fy += (gy - c.fy) * k;
  cam.x = c.fx - cw / T / 2 + (rand() - .5) * sh; cam.y = c.fy - ch / T / 2 + (rand() - .5) * sh;
  if (!after) for (let i = 0; i < 4; i++) { const a = rand() * 6.283, d = 3 + rand() * 4; addPart(cx + Math.cos(a) * d, cy + Math.sin(a) * d, -Math.cos(a) * d * 2.5, -Math.sin(a) * d * 2.5, i % 2 ? '#e27aff' : '#9ad0ff', .4, .14); }
  else {
    if (was <= BOOM) { SFX.boom(); burst(cx, cy, 120, 30); omniCrater(c.x, c.y); }
    const reach = Math.min(OMNI_R, (c.t - BOOM) * 40);
    for (let i = mobs.length - 1; i >= 0; i--) { const m = mobs[i]; if (m.type === 'void' || Math.hypot(m.x - cx, m.y - cy) > reach) continue; if (Math.abs(m.x - cx) < 60) burst(m.x + m.w / 2, m.y + m.h / 2, 14, 8); mobs.splice(i, 1); }
    if (c.v && !c.done) {      // the Void shudders and collapses
      let s = c.size * (1 - .75 * clamp((c.t - BOOM) / (POP - BOOM), 0, 1));
      if (c.revive && c.t > POP) {      // struggles to uncollapse, then erupts
        const f = (c.t - POP) / (ERUPT - POP);
        s = c.t < ERUPT ? c.size * (.25 + Math.max(0, Math.sin(c.t * (3 + f * 4))) * f * .6) : lerp(c.size * .25, VPH[5].size, clamp((c.t - ERUPT) / .8, 0, 1));
        if (was < ERUPT && c.t >= ERUPT) { SFX.boom(); burst(c.vx, c.vy, 200, 40); tone(40, 2.5, 'sawtooth', .2, 200); }
      }
      c.v.w = c.v.h = s; c.v.x = c.vx - s / 2 + (rand() - .5) * .4; c.v.y = c.vy - s / 2 + (rand() - .5) * .4; c.v.hurt = Math.sin(c.t * 30);
      if (rand() < .5) burst(c.vx, c.vy, 4, 16);
    }
  }
  if (!c.done && c.t >= (c.revive ? ERUPT + 1 : c.v ? POP : BOOM + 1.6)) { c.done = true; omniFinish(c); if (c.v && !c.revive) { SFX.boom(); burst(c.vx, c.vy, 160, 26); } }
  updateParts(dt);
  if (G.lightDirty) { computeLight(); G.lightDirty = false; }
  if (c.t >= c.end) { G.cine = null; cineHide(false); G.uiDirty = true; }
}
function cineDraw(ox, oy) {
  const c = G.cine, t = c.t, x = (c.x + .5) * T - ox, y = (c.y + .5) * T - oy;
  const rays = (rx, ry, n, len, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + t * .7, l = len * (.6 + .4 * Math.sin(i * 7 + t * 9)); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.cos(a) * l, ry + Math.sin(a) * l); ctx.stroke(); } };
  ctx.save();
  if (t < BOOM) {
    const f = t / BOOM;
    ctx.fillStyle = 'rgba(6,0,16,' + Math.min(.7, f) + ')'; ctx.fillRect(0, 0, cw, ch);
    glowAt(x, y, T * (2 + f * 6), 'rgba(200,90,255,' + (.4 + f * .5) + ')'); rays(x, y, 12, T * (1 + f * 5), 'rgba(226,170,255,.55)', 2);
    ctx.strokeStyle = '#e27aff'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x, y, T * (4 - f * 3 + i * .6), T * (1 + i * .3), t * (3 + i) + i, 0, 6.283); ctx.stroke(); }
    const s = T * (1 + f * .5 + Math.sin(t * (10 + f * 30)) * .1); ctx.drawImage(TEX[B.OMNI_TNT], x - s / 2, y - s / 2, s, s);
  } else {
    const a = t - BOOM, R0 = Math.min(a * 40, OMNI_R) * T;
    for (const [off, col, w] of [[0, '255,255,255', .5], [1.5, '226,122,255', 1.4], [4, '90,20,160', 2.6]]) {
      ctx.strokeStyle = 'rgba(' + col + ',' + Math.max(0, 1 - a / 2.2) + ')'; ctx.lineWidth = T * w; ctx.beginPath(); ctx.arc(x, y, Math.max(0, R0 - off * T), 0, 6.283); ctx.stroke();
    }
    if (a < 2) glowAt(x, y, T * 9, 'rgba(226,150,255,' + (1 - a / 2) + ')');
    if (c.v && !c.done) { const vx = c.vx * T - ox, vy = c.vy * T - oy; rays(vx, vy, 14, T * c.size * Math.min(1.2, a / 2), 'rgba(255,255,255,.8)', T * .15); }
  }
  const flash = Math.max(t < BOOM ? 1 - (BOOM - t) / .12 : 1 - (t - BOOM) / .7, c.revive ? (t >= ERUPT ? 1 - (t - ERUPT) / .9 : 0) : c.v && c.done ? 1 - (t - POP) / .9 : 0);
  if (flash > 0) { ctx.fillStyle = 'rgba(245,230,255,' + Math.min(1, flash) + ')'; ctx.fillRect(0, 0, cw, ch); }
  const bar = ch * .11 * clamp(Math.min(t * 2, (c.end - t) * 2), 0, 1);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, bar); ctx.fillRect(0, ch - bar, cw, bar);
  const text = clamp(Math.min((t - (c.revive ? ERUPT + 1 : c.v ? POP + .7 : BOOM + 1.6)), c.end - t), 0, 1);
  if (text > 0) {
    ctx.globalAlpha = text; ctx.textAlign = 'center'; ctx.font = 'bold ' + Math.round(cw / 22) + 'px "Courier New", monospace';
    ctx.lineWidth = 6; ctx.strokeStyle = '#1a0430'; ctx.fillStyle = '#f0d8ff';
    const line = c.revive ? 'THE VOID REFUSES TO DIE' : c.v ? 'THE VOID HAS FALLEN' : theVoid() ? 'THE VOID WAS OUT OF REACH' : 'SILENCE';
    ctx.strokeText(line, cw / 2, ch * .25); ctx.fillText(line, cw / 2, ch * .25);
  }
  ctx.restore();
}

/* ---------- Void music and the Fear effect ---------- */
let VM = null, fearA = 0;
function vmOsc(f, type, vol, out, at, dur, f2, att) {      // one note with a fade in and out
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + att); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  o.connect(g); g.connect(out); o.start(at); o.stop(at + dur + .05);
}
function vmInit() {
  const bus = () => { const g = AC.createGain(); g.gain.value = 0; g.connect(AC.destination); return g; };
  const drone = (f, type, v, out) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(out); o.start(); };
  VM = { hum: bus(), fear: bus(), next: 0, step: 0 };
  for (const [f, v] of [[80, .09], [80.8, .09], [160.5, .035], [241, .012]]) drone(f, 'sine', v, VM.hum);      // slightly detuned, so it throbs
  const low = AC.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 320; low.connect(VM.fear);
  for (const f of [55, 58.3]) drone(f, 'sawtooth', .05, low);
}
function vmStep(i, at) {      // heartbeat, a creeping bass line and high clashing swells
  const out = VM.fear;
  if (i % 4 === 0) { vmOsc(110, 'sine', .3, out, at, .22, 40, .01); vmOsc(95, 'sine', .2, out, at + .17, .2, 38, .01); }
  vmOsc([146.8, 146.8, 155.6, 146.8, 174.6, 146.8, 155.6, 138.6][i % 8], 'triangle', .08, out, at, .3, 0, .02);
  if (i % 8 === 0) { const f = [440, 466.2, 415.3, 622.3][(i >> 3) % 4]; vmOsc(f, 'sine', .045, out, at, 2.4, 0, 1); vmOsc(f * 1.06, 'sine', .03, out, at, 2.4, f * 1.12, 1.2); }
  if (i % 16 === 14) vmOsc(1244, 'triangle', .02, out, at, .9, 830, .02);
}
function voidMood(dt) {      // called every frame: applies Fear and plays the music
  const m = world && theVoid(), live = m && G.state === 'play' && !G.cine;
  const d = live ? Math.hypot(m.x + m.w / 2 - p.x - p.w / 2, m.y + m.h / 2 - p.y - p.h / 2) - m.w / 2 : 1e9;
  const range = live ? VPH[m.phase].fear : 0;      // grows with each phase
  if (d <= range && !G.creative) p.fx.fear = EFFECTS.fear.dur; else if (G.state === 'play') delete p.fx.fear;
  fearA += ((p.fx.fear ? 1 : 0) - fearA) * Math.min(1, dt * 2);
  const vol = muted ? 0 : clamp((range + 30 - d) / 30, 0, 1);      // fades in from 30 blocks outside the Fear range
  if (!VM) { if (!vol || !AC) return; vmInit(); }
  const t = AC.currentTime, fear = live && m.phase > 1 ? vol : 0;
  VM.hum.gain.setTargetAtTime(live && m.phase === 1 ? vol : 0, t, .4); VM.fear.gain.setTargetAtTime(fear, t, .4);
  if (!fear) return;
  if (VM.next < t) VM.next = t + .05;
  while (VM.next < t + .3) { vmStep(VM.step++, VM.next); VM.next += [0, 0, .34, .28, .23, .18][m.phase]; }      // faster in later phases
}
document.addEventListener('visibilitychange', () => { if (VM && document.hidden) for (const b of [VM.hum, VM.fear]) { b.gain.cancelScheduledValues(0); b.gain.value = 0; } });
function drawFear() {      // darker screen, much darker edges, with a slow pulse
  if (fearA < .01) return;
  const a = fearA * (1 + Math.sin(G.time * 4) * .05), g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .15, cw / 2, ch / 2, Math.hypot(cw, ch) / 2);
  g.addColorStop(0, 'rgba(0,0,6,' + .25 * a + ')'); g.addColorStop(.6, 'rgba(0,0,6,' + .6 * a + ')'); g.addColorStop(1, 'rgba(0,0,0,' + Math.min(1, .95 * a) + ')');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
}

/* ===== Void crafting: scythe, teleporter, crystals, glass, voidweed, corrupted block, flesh, core ===== */

const VG = { weedDmg: 6, weedEvery: .5, reach: 4, cd: 1.6, spin: .35, corruptEvery: 30, coreR: 20, emeraldR: 5 };

/* ---------- blocks, items, recipes (appended last, so older saves keep their block ids) ---------- */
function vgBlock(key, name, desc, o) {
  const id = BLOCKS.length;
  defBlock(id, key, name, o); B[key.toUpperCase()] = id;
  SOLID[id] = +BLOCKS[id].solid; OPQ[id] = +BLOCKS[id].opaque; LIGHTV[id] = BLOCKS[id].light;
  defItem(key, name, { block: id, desc });
}
const vgTough = o => Object.assign({ hard: 8, tool: 'pick', tier: 9, voidOnly: true }, o);      // Voidite Pickaxe only, blast proof
vgBlock('void_glass', 'Void Glass', 'Clear violet glass.', { hard: .5, opaque: false, col: '#a060e0' });
vgBlock('voidweed', 'Voidweed', 'Spikes that hurt anything walking through them.', { hard: .8, solid: false, opaque: false, col: '#6a24a8' });
DECO[B.VOIDWEED] = 2;      // stands on the block below and breaks with it
vgBlock('void_flesh_block', 'Void Flesh Block', 'Craft into Void Flesh at a Creation Altar. Mine it to recover anything it swallowed.', { hard: .8, col: '#7a2060' });
vgBlock('void_teleporter', 'Void Teleporter', 'Right-click to warp to its partner. Only two can be placed.', vgTough({ opaque: false, light: 8, col: '#7a28d0' }));
vgBlock('corrupted_void_block', 'Corrupted Void Block', 'Every 30 seconds turns the closest block into Void Flesh, at any distance.', vgTough({ light: 5, col: '#4a0a3a' }));
vgBlock('blockland_core', 'Blockland Core', '+5 hearts within 20 blocks. Each touching Emerald Block adds 5 blocks.', vgTough({ opaque: false, light: 15, col: '#5cffc0' }));
defItem('void_crystal', 'Void Crystal', {});
defItem('void_glass_shard', 'Void Glass Shard', {});
defItem('void_flesh', 'Void Flesh', { food: 6 });
defItem('void_scythe', 'Void Scythe', { scythe: true, dmg: 24, stack: 1, desc: 'Spins to hit every mob within 4 blocks.' });

for (const [out, n, inp] of [
  ['void_scythe', 1, { void_crystal: 3, stick: 2, voidite: 1 }],
  ['void_teleporter', 1, { void_block: 3, void_pearl: 1 }],
  ['void_crystal', 4, { void_block: 1 }],
  ['void_glass', 1, { void_glass_shard: 4 }],
  ['voidweed', 1, { void_crystal: 3, gator_scale: 1 }],
  ['corrupted_void_block', 1, { void_block: 1, voidite_reactor: 2, mythril_block: 4 }],
  ['void_flesh', 4, { void_flesh_block: 1 }],
  ['blockland_core', 1, { void_block: 8, void_reactor: 1 }],
  ['void_compass', 1, { void_pearl: 1, mythril_ingot: 4 }]]) RECIPES.push({ out, n, in: inp, st: 'altar', altarOnly: true });
RECIPES.push({ out: 'void_glass_shard', n: 1, in: { void_crystal: 1, coal: 1 }, st: 'furnace' });

EFFECTS.core = { name: 'Core', dur: 1, col: '#5cffc0', aura: true, art: ['.##..##.', '#++##++#', '#++++++#', '#++++++#', '.#++++#.', '..#++#..', '...##...', '........'] };

/* ---------- textures and icons ---------- */
// pixel maps: one character per pixel, coloured by pal; '.' is empty
function vgPix(g, rows, pal, k, outline) {
  rows.forEach((row, y) => { for (let x = 0; x < 16; x++) {
    let c = pal[row[x]];
    if (!c && outline && [row[x - 1], row[x + 1], rows[y - 1] && rows[y - 1][x], rows[y + 1] && rows[y + 1][x]].some(n => pal[n])) c = '#14041c';
    if (c) { g.fillStyle = c; g.fillRect(x * k, y * k, k, k); }
  } });
}
const VG_WEED = [
  '....w...........', '....p......w....', '.w..l......p....', '.p..lm.....l..w.', '.l.glm....lm..p.', '.lm.lmd.w.lmg.l.', '.lmglmd.p.lm.lm.', 'g.lm.lm.lglmdlm.',
  '.glmdlmdl.lmdmd.', '..lmd.lmlglmdmdg', '.gdlmdlmdmlmdmd.', '..dlmmdmmdmmmdd.', '.dmmlddmpwdmlmmd', 'dmlddmmdppmddlmd', 'kdmmdkdmmddkmmdk', 'kkddkkkddkkkddkk'];
const VG_CORRUPT = [
  'llvllllrllllllvo', 'lmrvmmmvrmmmmvro', 'lmmrvmmdvmmmvrmo', 'lmmmrvdddddvrmmo', 'lmmmkkkkkkkkmmmo', 'rvvksssssssskmmo', 'lmksssekkessskmo', 'lmksssekkessskvr',
  'lmksssekkessskmo', 'lmksssekkessskmo', 'lvvkppppppppkmmo', 'vrmmkkkkkkkkvmmo', 'lmmvrmdddddmrvmo', 'lmvrmmmvrmmmmrvo', 'lvrmmmvrmmmmmmro', 'oooooroooooooovo'];
const VG_ICONS = {
  void_crystal: [['................', '.......wh.......', '......whlm......', '......hhlm......', '......hwlm..hl..', '......hwlm.hlmm.', '..hl..hhlm.hlmd.', '.hlmm.hhlmhlmd..',
    '.hlmd.hhlmhlmd..', '..hlmdhhlmlmd...', '..hlmdhllmmd....', '...hlmhlmmdd....', '....hlhlmdd.....', '...dddmmmdddd...', '....kkddddkk....', '................'],
    { w: '#fff0ff', h: '#e0a8ff', l: '#b050f0', m: '#7a28c0', d: '#44106e', k: '#20083a' }],
  void_glass_shard: [['................', '...........wh...', '..........whbh..', '.........wbaah..', '........hbwaah..', '.......hbwaaal..', '......hbwaaaal..', '.....hbaaaaaal..',
    '....hbaaaawal...', '...hbaaaawaal...', '...haaaawaaal...', '..haaaaaaall....', '..haallll.......', '.hlll...........', '................', '................'],
    { w: '#ffffff', h: '#eedcff', b: 'rgba(214,178,255,.9)', a: 'rgba(164,90,236,.65)', l: '#b88aee' }],
  void_flesh: [['................', '................', '.....vvvv.......', '...vvsffvvv.....', '..vsffffffffv...', '.vsffrrfffffff..', '.vffrpprffsffff.', '.vffrpwrffssffr.',
    '.fffrrrfffffffr.', '.rffffffssffffr.', '..rfssfffffrr...', '..rrffffrrrgg...', '...rrrrrr..ggg..', '............gggg', '............gg..', '................'],
    { v: '#d8559c', s: '#f6b4da', f: '#9a2468', r: '#5c0a40', p: '#ff58ff', w: '#ffe0ff', g: '#ece4f4' }]
};
const vgMakeTextures = makeTextures;
makeTextures = function () {
  vgMakeTextures();
  const tex = (key, fn) => {
    const id = B[key.toUpperCase()], c = cv(16, 16), g = c.getContext('2d');
    fn((x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }, g, id); TEX[id] = c;
  };
  tex('void_glass', r => {      // same build as ordinary glass, tinted purple
    r(0, 0, 16, 16, 'rgba(168,88,240,.2)');
    for (const [x, y, w, h] of [[0, 0, 16, 1], [0, 15, 16, 1], [0, 0, 1, 16], [15, 0, 1, 16]]) r(x, y, w, h, 'rgba(232,212,255,.92)');
    for (const [x, y, w, h] of [[1, 1, 14, 1], [1, 14, 14, 1], [1, 1, 1, 14], [14, 1, 1, 14]]) r(x, y, w, h, 'rgba(172,112,238,.45)');
    for (let i = 0; i < 5; i++) r(3 + i, 8 - i, 1, 1, 'rgba(255,255,255,.85)');
    for (let i = 0; i < 2; i++) r(3 + i, 11 - i, 1, 1, 'rgba(255,255,255,.55)');
    for (let i = 0; i < 4; i++) r(9 + i, 12 - i, 1, 1, 'rgba(255,255,255,.5)');
    r(2, 2, 2, 1, '#ffffff'); r(2, 3, 1, 1, '#ffffff'); r(12, 13, 2, 1, 'rgba(255,255,255,.7)'); r(13, 12, 1, 1, 'rgba(255,255,255,.7)');
  });
  tex('voidweed', (r, g) => vgPix(g, VG_WEED, { k: '#12001c', d: '#3a0e5e', m: '#6a24a8', l: '#a858e8', w: '#ffe0ff', p: '#ff58ff', g: '#d8ccf0' }, 1));
  tex('void_flesh_block', (r, g, id) => {
    ARTX.blot(g, id, '#7a2060', [.6, .85, 1.1, 1.35], 4, 1.8);
    for (let x = 0; x < 16; x++) { r(x, 4 + Math.round(Math.sin(x * .8) * 2), 1, 1, '#c04a9a'); r(x, 11 + Math.round(Math.cos(x * .7) * 2), 1, 1, '#300828'); }
  });
  tex('void_teleporter', r => {
    r(0, 0, 16, 16, '#14022a'); r(1, 1, 14, 14, '#5a1a90'); r(3, 3, 10, 10, '#1c0630'); r(4, 4, 8, 8, '#a030e0'); r(6, 6, 4, 4, '#ff9aff'); r(7, 7, 2, 2, '#ffffff');
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) r(x, y, 2, 2, '#8abcf0');
  });
  tex('corrupted_void_block', (r, g) => vgPix(g, VG_CORRUPT, { o: '#12021a', d: '#2a0838', m: '#44105a', l: '#7a2c9c', r: '#8a0e52', v: '#e0287c', k: '#0a0010', s: '#ffd4e6', p: '#c87aa4', e: '#ff2a6a' }, 1));
  tex('blockland_core', r => {
    r(0, 0, 16, 16, '#2a0c48'); r(1, 1, 14, 14, '#7a28b0'); r(2, 2, 12, 12, '#14022a');
    for (let y = 3; y < 13; y++) { const w = y < 8 ? (y - 2) * 2 : (13 - y) * 2; r(8 - w / 2, y, w, 1, '#5cffc0'); }
    r(6, 6, 4, 4, '#d8fff0'); r(7, 7, 2, 2, '#ffffff');
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) r(x, y, 2, 2, '#f4cc34');
  });
};
function vgReactorIcon(g) {      // full 32px detail: gold ring, four mythril prongs, a spiral of void around a white-hot core
  const col = (x, y) => {
    const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), lit = dx + dy < 0;
    const side = Math.min(Math.abs(dx), Math.abs(dy)), reach = Math.max(Math.abs(dx), Math.abs(dy));
    if (side < 3 && reach > 9 && reach < 15) return reach > 12.5 ? (side < 1 ? '#ffd0ff' : '#c040ff') : side < 1 ? '#e8f6ff' : lit ? '#8abcf0' : '#4c7cb6';
    if (r > 13) return null;
    if (r > 9.5) {
      if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 1.5) return r > 11 ? '#c040ff' : '#ffd0ff';      // gems on the diagonals
      return r > 11.5 ? (lit ? '#f4cc34' : '#a8741e') : lit ? '#fff3a6' : '#d8a028';
    }
    if (r > 8) return '#14022a';
    if (r < 2) return '#ffffff';
    if (r < 3.5) return '#ffd0ff';
    const arm = Math.sin(Math.atan2(dy, dx) * 3 + r * 1.1);
    return arm > .6 ? '#e27aff' : arm > 0 ? '#9a30d8' : arm > -.6 ? '#4a1480' : '#1c0630';
  };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const c = col(x, y) || ([col(x - 1, y), col(x + 1, y), col(x, y - 1), col(x, y + 1)].some(Boolean) && '#0a0212');
    if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  }
}
const vgDrawIcon = drawItemIcon;
drawItemIcon = function (g, k, it) {      // rects on a 16px grid, with a dark outline
  if (k === 'void_reactor') { vgReactorIcon(g); return; }
  if (k === 'void_compass') { vgCompassIcon(g); return; }
  if (VG_ICONS[k]) { vgPix(g, ...VG_ICONS[k], 2, true); return; }
  const shapes = {
    void_scythe: [[2, 13, 2, 2, '#f4cc34'], [3, 11, 2, 2, '#5a3a40'], [5, 9, 2, 2, '#5a3a40'], [7, 7, 2, 2, '#5a3a40'], [9, 5, 2, 2, '#5a3a40'], [11, 3, 2, 2, '#f4cc34'],
      [9, 1, 4, 2, '#e27aff'], [5, 2, 6, 2, '#a060e8'], [3, 3, 4, 2, '#7a28b0'], [2, 5, 2, 3, '#e27aff'], [13, 2, 2, 3, '#7a28b0']]
  }[k];
  if (!shapes) { vgDrawIcon(g, k, it); return; }
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * 2, y * 2, w * 2, h * 2); };
  for (const [x, y, w, h] of shapes) { r(x - 1, y, w + 2, h, '#18060c'); r(x, y - 1, w, h + 2, '#18060c'); }
  for (const s of shapes) r(...s);
};

/* ---------- placed machines: world index -> seconds until the next corruption ---------- */
const vgCells = new Map(), vgFx = [];
const vgTracked = id => id === B.VOID_TELEPORTER || id === B.CORRUPTED_VOID_BLOCK || id === B.BLOCKLAND_CORE || id === B.VOIDWEED;
function vgTrack(i, id) { if (vgTracked(id)) vgCells.set(i, id === B.CORRUPTED_VOID_BLOCK ? VG.corruptEvery : 0); else vgCells.delete(i); }
function vgScan() { vgCells.clear(); vgFx.length = 0; for (let i = 0; i < W * H; i++) if (vgTracked(world[i])) vgTrack(i, world[i]); }
const vgList = id => [...vgCells.keys()].filter(i => world[i] === id);
const vgSave = () => [...vgCells].filter(e => e[1] > 0);
function vgLoad(list) { for (const [i, t] of list || []) if (world[i] === B.CORRUPTED_VOID_BLOCK) vgCells.set(i, t); }
const maxHp = () => p.fx.core ? 30 : 20;

/* ---------- Corrupted Void Block ---------- */
const vgSafe = id => id === 0 || FLUID[id] || id === B.BEDROCK || id === B.OMNI_TNT || id === B.BLOCKLAND_CORE || /void/.test(BLOCKS[id].key);
function vgCorrupt(i) {
  const cx = i % W, cy = i / W | 0;
  let best = null, bd = Infinity;
  for (let dx = 0; dx < W && dx * dx < bd; dx++) for (const x of dx ? [cx - dx, cx + dx] : [cx]) {      // search outwards column by column
    if (x < 0 || x >= W) continue;
    for (let y = 0; y < H; y++) {
      const d = dx * dx + (y - cy) * (y - cy), id = world[y * W + x];
      if (d >= bd || vgSafe(id)) continue;
      const box = { x, y, w: 1, h: 1 };
      if (!SOLID[id] && (overlap(p, box) || (NET.on && actors().some(a => overlap(a.ghost, box))) || mobs.some(m => overlap(m, box)))) continue;      // never bury anyone
      best = [x, y, id]; bd = d;
    }
  }
  if (!best) return;
  const [x, y, id] = best;
  if (DOORPART[id]) { const oy = y + (DOORPART[id] === 1 ? -1 : 1); if (DOORPART[getB(x, oy)]) setB(x, oy, 0); }
  if (BEDPART[id]) { const ox = x + (BEDPART[id] === 1 ? 1 : -1); if (BEDPART[getB(ox, y)]) setB(ox, y, 0); }
  setB(x, y, B.VOID_FLESH_BLOCK);      // a chest's contents stay stored at this spot and spill when the flesh is broken
  vgFx.push({ x0: cx + .5, y0: cy + .5, x1: x + .5, y1: y + .5, t: 1 });
  for (let k = 0; k < 14; k++) addPart(x + .5, y + .5, (rand() - .5) * 5, (rand() - .5) * 5, rand() < .5 ? '#c04a9a' : '#4a0a3a', .7, .15);
  if (Math.hypot(x - p.x, y - p.y) < 30) tone(90, .5, 'sawtooth', .07, 45);
}

/* ---------- per-frame logic ---------- */
function coreRadius(i) {
  const x = i % W, y = i / W | 0; let n = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && getB(x + dx, y + dy) === B.EMERALD_BLOCK) n++;
  return VG.coreR + n * VG.emeraldR;
}
function vgUpdate(dt) {
  p.scytheCd = Math.max(0, (p.scytheCd || 0) - dt); p.spinT = Math.max(0, (p.spinT || 0) - dt);
  for (let k = vgFx.length - 1; k >= 0; k--) if ((vgFx[k].t -= dt) <= 0) vgFx.splice(k, 1);
  let R = 0;
  for (const [i, t] of vgCells) {
    if (world[i] === B.CORRUPTED_VOID_BLOCK) {
      if (NET.client()) continue;      // the host does the corrupting
      if (t > dt) vgCells.set(i, t - dt); else { vgCells.set(i, VG.corruptEvery); vgCorrupt(i); }
    } else if (world[i] === B.BLOCKLAND_CORE) {
      const r = coreRadius(i);
      if (Math.hypot(i % W + .5 - p.x - p.w / 2, (i / W | 0) + .5 - p.y - p.h / 2) <= r) R = Math.max(R, r);
    }
  }
  if (R) { p.fx.core = 1; EFFECTS.core.name = 'Core ' + R + ' blk'; } else delete p.fx.core;      // bonus hearts start empty
  p.hp = Math.min(p.hp, maxHp());
}
function scytheSpin(it) {
  p.scytheCd = VG.cd; p.spinT = VG.spin; p.exh += .2;
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  for (const m of mobs) {
    if (!m.dead && Math.hypot(clamp(cx, m.x, m.x + m.w) - cx, clamp(cy, m.y, m.y + m.h) - cy) <= VG.reach)
      damageMob(m, it.dmg * damageMult(), Math.sign(m.x + m.w / 2 - cx) || p.face);
  }
  tone(180, .35, 'sawtooth', .08, 520);
}
function useTeleporter(tx, ty) {
  const other = vgList(B.VOID_TELEPORTER).find(i => i !== ty * W + tx);
  if (other === undefined) { toast('Place a second Void Teleporter to link them', 2000); return; }
  const ox = other % W, oy = other / W | 0;
  for (const [dx, y] of [[0, oy - p.h - .01], [-1, oy + 1 - p.h - .01], [1, oy + 1 - p.h - .01], [0, oy + 1.01]]) {
    const x = ox + dx + .5 - p.w / 2;
    if (y < 0 || boxBlocked(x, y, p.w, p.h) || getB(ox + dx, Math.floor(y + .1)) === B.LAVA || getB(ox + dx, Math.floor(y + p.h - .1)) === B.LAVA) continue;
    const puff = () => { for (let k = 0; k < 24; k++) addPart(p.x + p.w / 2, p.y + p.h / 2, (rand() - .5) * 7, (rand() - .5) * 7, k % 2 ? '#c040ff' : '#ffd0ff', .8, .14); };
    puff(); p.boat = null; p.x = x; p.y = y; p.vx = p.vy = 0; p.fallFrom = y; puff();
    G.fade = .7; G.lightDirty = true; snapCam(); tone(300, .35, 'sine', .07, 900);
    return;
  }
  toast('The other teleporter is blocked', 1800);
}

/* ---------- animations (drawn after the darkness pass so they glow) ---------- */
function vgDraw(ox, oy) {
  const t = G.time;
  ctx.save();
  for (const i of vgCells.keys()) {
    const id = world[i], x = (i % W + .5) * T - ox, y = ((i / W | 0) + .5) * T - oy;
    if (x < -T * 2 || x > cw + T * 2) continue;
    if (id === B.BLOCKLAND_CORE) {      // beam up and down through the whole screen
      const w = T * (.55 + .08 * Math.sin(t * 4)), g = ctx.createLinearGradient(x - w, 0, x + w, 0);
      g.addColorStop(0, 'rgba(92,255,192,0)'); g.addColorStop(.5, 'rgba(210,255,240,.7)'); g.addColorStop(1, 'rgba(92,255,192,0)');
      ctx.fillStyle = g; ctx.fillRect(x - w, 0, w * 2, y - T / 2); ctx.fillRect(x - w, y + T / 2, w * 2, ch - y - T / 2);
      ctx.fillStyle = '#eafff6';
      for (let k = 0; k < 10; k++) { const d = ((t * 2 + k * .9) % 9 + .6) * T; ctx.fillRect(x + Math.sin(t * 3 + k * 2) * w * .5, y + (k % 2 ? d : -d), 3, 3); }
    }
    if (y < -T * 2 || y > ch + T * 2) continue;
    const pulse = .5 + .5 * Math.sin(t * 4 + i);
    if (id === B.BLOCKLAND_CORE) glowAt(x, y, T * (1.5 + pulse * .4), 'rgba(92,255,192,.5)');
    else if (id === B.VOID_TELEPORTER) {
      glowAt(x, y, T * 1.2, 'rgba(180,90,255,' + (.3 + pulse * .25) + ')'); ctx.fillStyle = '#ffd0ff';
      for (let k = 0; k < 6; k++) { const a = t * 3 + k * 1.047, r = T * (.2 + ((t + k / 6) % 1) * .5); ctx.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 3); }
    } else if (id === B.CORRUPTED_VOID_BLOCK) {
      const u = T / 16, px = (p.x + p.w / 2) * T - ox - x, py = (p.y + p.h / 2) * T - oy - y, d = Math.hypot(px, py) || 1;
      const box = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + a * u, y + b * u, w * u, h * u); };
      glowAt(x, y, T * (.9 + pulse * .5), 'rgba(255,30,120,.3)');
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {      // writhing tendrils growing out of the edges
        const a = k * 1.047 + .3, s = Math.sin(t * 3 + k * 2) * .35, at = (ang, r) => [x + Math.cos(ang) * T * r, y + Math.sin(ang) * T * r], end = at(a - s, 1.05 + pulse * .1);
        for (const [c, w] of [['#3a0830', .15], ['#d8207a', .05]]) { ctx.strokeStyle = c; ctx.lineWidth = T * w; ctx.beginPath(); ctx.moveTo(...at(a, .46)); ctx.quadraticCurveTo(...at(a + s, .85), ...end); ctx.stroke(); }
        ctx.fillStyle = '#ff7ac0'; ctx.fillRect(end[0] - u, end[1] - u, u * 2, u * 2);
      }
      if ((t + i % 7) % 3.5 < .15) { box(-5, -3, 10, 6, '#44105a'); box(-5, -.5, 10, 1, '#e0287c'); }      // blink
      else {      // the eye follows you
        const ex = px / d * 2, ey = py / d;
        box(-5, -2, 10, 4, '#ffd4e6'); box(-4, -3, 8, 6, '#ffd4e6'); box(-4, 2, 8, 1, '#c87aa4');
        box(ex - 2, ey - 2, 4, 4, '#ff2a6a'); box(ex - .6, ey - 2, 1.2, 4, '#0a0010'); box(ex - 1.6, ey - 1.6, 1, 1, '#ffffff');
      }
    } else if (id === B.VOIDWEED) {      // the glowing tips flicker one after another
      [[4, 0], [11, 1], [1, 2], [14, 3], [8, 5]].forEach(([a, b], k) => glowAt(x + (a - 7.5) * T / 16, y + (b - 7.5) * T / 16, T * (.1 + .09 * (1 + Math.sin(t * 4 + k * 1.7 + i))), 'rgba(255,120,255,.85)'));
    }
  }
  for (const f of vgFx) {      // tendril reaching from the corrupted block to what it just converted
    ctx.strokeStyle = 'rgba(220,40,140,' + f.t + ')'; ctx.lineWidth = T * .14 * f.t + 1; ctx.beginPath(); ctx.moveTo(f.x0 * T - ox, f.y0 * T - oy);
    ctx.quadraticCurveTo((f.x0 + f.x1) / 2 * T - ox, ((f.y0 + f.y1) / 2 - 2) * T - oy, f.x1 * T - ox, f.y1 * T - oy); ctx.stroke();
  }
  if (p.spinT > 0 && G.state !== 'dead') {      // the scythe's full turn
    const a = -Math.PI / 2 + p.face * (1 - p.spinT / VG.spin) * Math.PI * 2, px = (p.x + p.w / 2) * T - ox, py = (p.y + p.h / 2) * T - oy, R = VG.reach * T;
    for (let k = 0; k < 9; k++) {
      ctx.strokeStyle = 'rgba(200,110,255,' + (1 - k / 9) * .75 + ')'; ctx.lineWidth = T * .6 * (1 - k / 9) + 1; ctx.beginPath();
      ctx.arc(px, py, R * .85, a - p.face * (k + 1) * .2, a - p.face * k * .2, p.face < 0); ctx.stroke();
    }
    ctx.translate(px, py); ctx.rotate(a); ctx.scale(1, p.face); ctx.translate(R * .68, 0); ctx.rotate(Math.PI / 4);
    ctx.drawImage(ICON.void_scythe, -T * 1.2, -T * 1.2, T * 2.4, T * 2.4);
  }
  ctx.restore();
}
function vgHud(y) {      // scythe cooldown bar
  const s = inv[p.sel];
  if (s && ITEMS[s.k].compass) compassHud();
  if (!s || !ITEMS[s.k].scythe || !(p.scytheCd > 0)) return;
  ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(cw / 2 - 42, y - 20, 84, 9);
  ctx.fillStyle = '#c060ff'; ctx.fillRect(cw / 2 - 40, y - 18, 80 * (1 - p.scytheCd / VG.cd), 5);
}

/* ===== Void Compass ===== */
defItem('void_compass', 'Void Compass', { compass: true, stack: 1, desc: 'Hold it to see the way to The Void. Right-click a creature to track it instead, or right-click nothing to go back.' });
const compassMob = () => mobs.find(m => m.tracked && !m.dead);      // a tracked creature never despawns
const mobName = m => BOSS[m.type] ? BOSS[m.type].name : ITEMS['spawn_' + m.type] ? ITEMS['spawn_' + m.type].name.replace(' Spawn Egg', '') : m.type[0].toUpperCase() + m.type.slice(1);
function compassPick() {      // anything under the cursor, however far
  const w = mouseWorld(), m = mobs.find(o => !o.dead && w.x >= o.x - .15 && w.x <= o.x + o.w + .15 && w.y >= o.y - .15 && w.y <= o.y + o.h + .15);
  if (!m) return false;
  for (const o of mobs) o.tracked = false;
  m.tracked = true; toast('Tracking ' + mobName(m), 1600); tone(700, .15, 'sine', .06, 1200);
  return true;
}
function compassReset() {
  const m = compassMob(); if (!m) return;
  m.tracked = false; toast('Tracking The Void', 1600); tone(500, .15, 'sine', .06, 250);
}

let compassPending = null;      // tracked creature from the save file
const compassSave = () => { const m = compassMob(); return m && m.type !== 'void' && m.type !== 'guardian' ? { type: m.type, x: m.x, y: m.y, hp: m.hp, alt: m.alt } : null; };
function compassRestore() {
  const c = compassPending; compassPending = null;
  if (!c || !MOBDEF[c.type]) return;
  spawnMob(c.type, c.x, c.y); Object.assign(mobs[mobs.length - 1], { hp: c.hp, alt: c.alt, tracked: true });
}

function vgCompassIcon(g, needle = true) {      // 32px: gold loop, mythril case with void gems, swirling dial
  const col = (x, y) => {
    const dx = x - 15.5, dy = y - 17.5, r = Math.hypot(dx, dy), lit = dx + dy < 0;
    if (r > 13) { const h = Math.hypot(dx, y - 4); return h < 3.8 && h > 1.6 ? (x < 16 ? '#fff3a6' : '#d8a028') : null; }
    if (r > 9.5) {
      if (Math.min(Math.abs(dx), Math.abs(dy)) < 1) return r > 11 ? '#c040ff' : '#ffd0ff';
      return r > 11.5 ? (lit ? '#8abcf0' : '#4c7cb6') : lit ? '#e8f6ff' : '#8abcf0';
    }
    if (r > 8.5) return '#14022a';
    if (needle) {
      if (r < 2) return r < 1 ? '#ffffff' : '#8a2be2';
      const t = (dx - dy) * .707, u = (dx + dy) * .707;
      if (Math.abs(u) < 2.6 * (1 - Math.abs(t) / 9)) return t > 0 ? (u < 0 ? '#ffd0ff' : '#ff58ff') : u < 0 ? '#e8e0f8' : '#9a90b8';
    }
    if (r > 6.5 && Math.abs(Math.abs(dx) - Math.abs(dy)) < 1) return '#9a6ad8';
    return Math.sin(Math.atan2(dy, dx) * 2 + r * .9) > .4 ? '#3a1062' : '#1c0630';
  };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const c = col(x, y) || ([col(x - 1, y), col(x + 1, y), col(x, y - 1), col(x, y + 1)].some(Boolean) && '#0a0212');
    if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  }
}

let compassFace = null;
function compassHud() {      // bottom-right dial with a live needle; the needle spins when there is nothing to find
  if (!compassFace) { compassFace = cv(32, 32); vgCompassIcon(compassFace.getContext('2d'), false); }
  const tracked = compassMob(), m = tracked || theVoid(), cx = cw - 74, cy = cw < 760 ? hbRect.top - 100 : ch - 74;
  let a = G.time * 4, name = 'The Void', dist = 'No signal';
  if (m) {
    const dx = m.x + m.w / 2 - p.x - p.w / 2, dy = m.y + m.h / 2 - p.y - p.h / 2;
    a = Math.atan2(dy, dx); name = mobName(m); dist = Math.round(Math.hypot(dx, dy)) + ' blocks';
  }
  ctx.save(); ctx.drawImage(compassFace, cx - 32, cy - 35, 64, 64);
  ctx.translate(cx, cy); ctx.rotate(a);
  Pg('#ff58ff', [[18, 0], [0, -5], [0, 5]]); Pg('#d8ccf0', [[-14, 0], [0, -5], [0, 5]]);
  ctx.fillStyle = '#14022a'; ctx.fillRect(-3, -3, 6, 6); ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2);
  ctx.restore(); ctx.save();
  ctx.font = 'bold 13px "Courier New", monospace'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#f0d8ff';
  for (const [text, y] of [[name, cy - 42], [dist, cy + 42]]) { ctx.strokeText(text, cx, y); ctx.fillText(text, cx, y); }
  if (tracked) {      // marker over the tracked creature
    const x = (m.x + m.w / 2) * T - Math.round(cam.x * T), y = m.y * T - Math.round(cam.y * T) - 12 + Math.sin(G.time * 6) * 3;
    Pg('#ff58ff', [[x, y - 7], [x + 5, y], [x, y + 7], [x - 5, y]]);
  }
  ctx.restore();
}

/* ===== Wood chests, saplings, milk, redrawn textures (blocks stay appended last for old saves) ===== */
const IS_CHEST = new Uint8Array(256), CHESTTEX = [], SAP = {};
const CHESTWOOD = [[B.CHEST, '#b57d36']];
IS_CHEST[B.CHEST] = 1;
for (const [w, name, col, planks] of [['spruce', 'Spruce', '#7a5434', 'spruce_planks'], ['jungle', 'Jungle', '#b9785a', 'jungle_planks'], ['swamp', 'Mangrove', '#8a4640', 'swamp_planks'],
  ['scorched', 'Scorched', '#4a3e42', 'scorched_planks'], ['palm', 'Palm', '#d8b878', 'palm_planks']]) {
  const key = w + '_chest';
  vgBlock(key, name + ' Chest', 'Put two side by side for a double chest.', { hard: 1.6, tool: 'axe', col });
  IS_CHEST[BLOCKS.length - 1] = 1; CHESTWOOD.push([BLOCKS.length - 1, col]);
  RECIPES.push({ out: key, n: 1, in: { [planks]: 8 }, st: 'table' });
}
for (const [w, name, col, soil, from, h] of [['spruce', 'Spruce', '#2c6a4c', ['SNOW_GRASS', 'GRASS', 'DIRT'], 'SPRUCE_LEAVES', 8],
  ['jungle', 'Jungle', '#2fa83a', ['JUNGLE_GRASS', 'GRASS', 'DIRT'], 'JUNGLE_LEAVES', 11], ['swamp', 'Mangrove', '#6a8a3a', ['SWAMP_GRASS', 'MUD', 'GRASS', 'DIRT'], 'SWAMP_LEAVES', 7]]) {
  vgBlock(w + '_sapling', name + ' Sapling', 'Plant it and give it light to grow. Bone meal speeds it up.', { hard: .05, solid: false, opaque: false, col });
  const id = BLOCKS.length - 1;
  SAP[id] = { w, col, h, soil: soil.map(k => B[k]), from: B[from] }; PLANT[id] = 1; DECO[id] = 2;
}
/* ===== Trapdoors: one closed and one open block per wood (half and hinge side live in flv) ===== */
for (const [w, name, col, planks] of DOORWOODS) {
  const key = 'trapdoor_' + w, o = TRAPIDS[w] = {};
  for (const [slot, state, solid] of [['shut', 1, true], ['open', 2, false]]) {
    const id = o[slot] = BLOCKS.length;
    defBlock(id, key + '_' + slot, name + ' Trapdoor', { solid, opaque: solid, hard: 1.2, tool: 'axe', col, noItem: true, drop: key, wood: w });
    SOLID[id] = +solid; OPQ[id] = +solid; TRAPDOOR[id] = state;
  }
  defItem(key, name + ' Trapdoor', { trapdoor: w, col, desc: 'Click the top or bottom half of a space to place it. Right-click to open or close. Climb through one on top of a ladder.' });
  RECIPES.push({ out: key, n: 2, in: { [planks]: 6 }, st: 'table' });
}
if (BLOCKS.length > 256) throw new Error('Too many blocks');

function growSap(x, y) {      // the sapling is at (x, y)
  const s = SAP[getB(x, y)], gy = y + 1;
  for (let i = 2; i <= s.h; i++) if (SOLID[getB(x, gy - i)]) return false;
  const soft = (a, b, id) => { if (!getB(a, b)) setB(a, b, id); };
  setB(x, y, 0);
  if (s.w === 'jungle') makeTree(x, gy, 7 + (rand() * 4 | 0), getB, setB, B.JUNGLE_LOG, B.JUNGLE_LEAVES);
  else if (s.w === 'swamp') makeSwampTree(x, gy, 5 + (rand() * 2 | 0), getB, setB);
  else {
    for (let i = 3; i <= 8; i++) { const r = i >= 7 ? 0 : i % 2 ? 2 : 1; for (let d = -r; d <= r; d++) soft(x + d, gy - i, B.SPRUCE_LEAVES); }
    for (let i = 1; i <= 6; i++) setB(x, gy - i, B.SPRUCE_LOG);
  }
  return true;
}

function chestPair(x, y) {      // a row of one wood pairs up from its left end; each half keeps its own 27 slots
  const id = getB(x, y); let l = x;
  while (getB(l - 1, y) === id) l--;
  l += (x - l) & ~1;
  return getB(l + 1, y) === id ? [l, l + 1] : [x];
}
const chestTex = (x, y, id) => { const c = chestPair(x, y); return CHESTTEX[id][c[1] === undefined ? 0 : c[0] === x ? 1 : 2]; };
function joinChests(parts) {      // one 54-slot view onto both halves
  const view = { length: 54 };
  for (let i = 0; i < 54; i++) Object.defineProperty(view, i, { get: () => parts[i / 27 | 0][i % 27], set: s => { parts[i / 27 | 0][i % 27] = s; } });
  return view;
}

defItem('milk_bucket', 'Bucket of Milk', { milk: true, stack: 1, desc: 'Use an empty bucket on a cow or mooshroom. Drink to cure harmful effects.' });
function useMilk(it) {
  if (!it) return false;
  if (inv[p.sel].k === 'bucket') {
    const m = mobAtMouse(); if (!m || !/cow|mooshroom/.test(m.type)) return false;
    inv[p.sel] = { k: 'milk_bucket', n: 1 }; SFX.splash();
  } else if (it.milk) {
    for (const id in p.fx) if (EFFECTS[id].bad) delete p.fx[id];
    p.food = Math.min(20, p.food + 3); inv[p.sel] = { k: 'bucket', n: 1 }; SFX.eat();
  } else return false;
  p.placeCd = .6; p.swing = 1; G.uiDirty = true; showItemName();
  return true;
}

function paint32(g, fn) {      // per-pixel art with an automatic dark outline
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const c = fn(x, y) || ([fn(x - 1, y), fn(x + 1, y), fn(x, y - 1), fn(x, y + 1)].some(Boolean) && '#0a0212');
    if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  }
}
const ART32 = {
  blockland_core(x, y) {
    const dx = x - 15.5, dy = y - 15.5, a = Math.abs(dx), b = Math.abs(dy), d = a + b, e = Math.max(a, b), lit = dx + dy < 0;
    if (e > 10 && a > 9 && b > 9) return e > 14 ? '#7a5410' : lit ? '#fff3a6' : '#d8a028';
    if (e > 13) return e > 15 ? '#0a0214' : lit ? '#8a4ac8' : '#3a1062';
    if (d < 4) return '#ffffff';
    if (d < 12) return Math.abs(d - 8) < .6 || a < .6 ? '#e8fff8' : dy < 0 ? (dx < 0 ? '#a8ffe4' : '#5cffc0') : dx < 0 ? '#2fd89a' : '#14906a';
    if (d < 14) return '#04120e';
    return a < 1 || b < 1 ? '#5cffc0' : (x + y) % 7 === 0 ? '#3a1062' : '#14022a';
  },
  void_teleporter(x, y) {
    const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), e = Math.max(Math.abs(dx), Math.abs(dy)), lit = dx + dy < 0;
    if (Math.abs(dx) > 10 && Math.abs(dy) > 10) return r > 19 ? '#7a28b0' : '#ff9aff';
    if (r > 14) return e > 14.5 ? (lit ? '#e8f6ff' : '#4c7cb6') : '#8abcf0';
    if (r > 12) return '#0a0214';
    if (r < 3) return '#ffffff';
    const s = Math.sin(Math.atan2(dy, dx) * 3 - r * .8);
    return r < 5 ? '#ffd0ff' : s > .6 ? '#e27aff' : s > 0 ? '#9a30d8' : s > -.6 ? '#4a1480' : '#1c0630';
  },
  voidite_reactor(x, y) {
    const dx = x - 15.5, a = Math.abs(dx), d = a * 1.6 + Math.abs(y - 15.5);
    if (y < 2 || y > 29) return a < 4 ? '#f4cc34' : null;
    if (y < 8 || y > 23) { if (a > 12) return null; return y === 7 || y === 24 ? '#f4cc34' : dx < -6 ? '#e8f6ff' : dx < 5 ? '#8abcf0' : '#4c7cb6'; }
    if (a > 12) return null;
    if (a > 9) return dx < 0 ? '#8abcf0' : '#4c7cb6';
    if (d < 4) return '#ffffff';
    if (d < 9) return dx < 0 ? '#ff9aff' : '#b838e8';
    if (Math.abs(a - 6 - Math.sin(y * 1.3) * 1.5) < .7) return '#d060ff';
    return dx < -6 ? '#5a2a92' : '#1c0630';
  },
  abyssal_core(x, y) {
    const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), t = Math.atan2(dy, dx), edge = 10 + 5.5 * Math.pow(Math.abs(Math.cos(t * 2)), 8);
    if (r > edge) return null;
    if (r < 2) return '#ffffff';
    if (r < 4.5) return '#ff9aff';
    if (r < 6.5) return '#a020d0';
    if (r < 8) return '#0a0212';
    if (Math.sin(t * 6 + r * .7) > .9) return '#e060ff';
    return dx + dy < -5 ? '#6a5c8c' : dx + dy < 5 ? '#423858' : '#282038';
  },
  knowledge_book(x, y) {
    if (x >= 20 && x <= 22 && y >= 27 && y <= 31 && !(y === 31 && x === 21)) return '#d82a4a';
    if (x < 5 || x > 27 || y < 2 || y > 28) return null;
    if (y > 25 && x > 8) return y === 28 ? '#3a0e52' : y === 27 ? '#c8c0a8' : '#f4f1e2';
    if (x > 24) return x === 27 ? '#3a0e52' : x === 26 ? '#c8c0a8' : '#f4f1e2';
    if (x < 9) return y % 7 === 3 ? '#f4cc34' : x === 5 ? '#6a2a8a' : '#3a0e52';
    if ((x < 12 || x > 21) && (y < 5 || y > 22)) return '#f4cc34';
    const a = Math.abs(x - 16.5), b = Math.abs(y - 13.5), d = a + b * 1.5;
    if (a < 1 && b < 2) return '#12001c';
    if (d < 4) return '#ff9aff';
    if (d < 6) return '#2a0848';
    if (d < 9) return '#f4cc34';
    return x === 9 || y === 2 ? '#8a3aa8' : '#5a1e7a';
  }
};
function palmSaplingArt(g) {
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  r(8, 30, 16, 2, '#d8c878'); r(11, 25, 10, 5, '#6a4420'); r(12, 25, 5, 2, '#a87a44');
  for (let y = 13; y < 26; y += 3) { r(14, y, 4, 3, '#9a7a4a'); r(14, y, 1, 3, '#c8a868'); r(14, y + 2, 4, 1, '#6a4a24'); }
  for (const [ex, ey, cx, cy] of [[1, 17, 5, 6], [31, 17, 27, 6], [4, 6, 11, 4], [28, 6, 21, 4], [17, 1, 14, 5]]) for (let t = 0; t <= 1; t += .07) {
    const q = 1 - t, x = Math.round(q * q * 16 + 2 * q * t * cx + t * t * ex), y = Math.round(q * q * 13 + 2 * q * t * cy + t * t * ey);
    r(x, y, 2, 4 - (t * 3 | 0), '#2f7a24'); r(x, y, 2, 1, '#8ad850'); r(x, y + 1, 2, 1, '#4fa83a');
  }
}
function chestArt(g, col, side) {      // side: 0 single, 1 left half, 2 right half
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, m = ARTX.mul;
  const x0 = side === 2 ? 0 : 1, w = (side === 1 ? 16 : 15) - x0;
  r(0, 0, 16, 16, m(col, .3)); r(x0, 1, w, 14, col);
  for (let x = 3; x < 16; x += 4) r(x, 1, 1, 14, m(col, .75));
  for (const [y, f] of [[1, 1.35], [6, .7], [7, .3], [8, 1.3], [14, .65]]) r(x0, y, w, 1, m(col, f));
  for (const x of [side !== 2 && 1, side !== 1 && 13]) if (x) { r(x, 1, 2, 14, '#8c9198'); r(x, 1, 1, 14, '#d0d5dc'); r(x, 7, 2, 1, '#4a4e56'); }
  const lx = [6, 14, 0][side], lw = side ? 2 : 4;
  r(lx, 5, lw, 5, '#d8a028'); r(lx, 5, lw, 1, '#fff3a6'); r(side ? (side === 1 ? 15 : 0) : 7, 7, side ? 1 : 2, 2, '#2a1c08');
}
function saplingArt(g, s) {
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, m = ARTX.mul;
  const trunk = { spruce: '#4a3526', jungle: '#6e5428', swamp: '#5a3d33' }[s.w];
  r(7, 8, 2, 8, trunk); r(5, 15, 6, 1, m(trunk, .7));
  if (s.w === 'spruce') for (const [y, w] of [[1, 2], [3, 4], [5, 6], [7, 4], [9, 8], [11, 10]]) { r(8 - w / 2, y, w, 2, s.col); r(8 - w / 2, y, w / 2, 1, m(s.col, 1.5)); }
  else for (const [x, y, w] of s.w === 'jungle' ? [[5, 1, 6], [1, 5, 6], [9, 6, 6], [2, 10, 5]] : [[3, 3, 10], [1, 6, 6], [9, 6, 6]]) { r(x, y, w, 3, s.col); r(x + 1, y - 1, w - 2, 1, s.col); r(x + 1, y, w - 3, 1, m(s.col, 1.45)); r(x, y + 2, w, 1, m(s.col, .65)); }
  if (s.w === 'swamp') { r(5, 12, 1, 3, trunk); r(10, 12, 1, 3, trunk); r(6, 11, 4, 1, trunk); }
}
const moreTextures = makeTextures;
makeTextures = function () {
  moreTextures();
  const tex = (n, fn) => { const c = cv(n, n); fn(c.getContext('2d')); return c; };
  for (const k of ['blockland_core', 'void_teleporter']) TEX[B[k.toUpperCase()]] = tex(32, g => paint32(g, ART32[k]));
  TEX[B.PALM_SAPLING] = tex(32, palmSaplingArt);
  for (const [id, col] of CHESTWOOD) { CHESTTEX[id] = [0, 1, 2].map(side => tex(16, g => chestArt(g, col, side))); TEX[id] = CHESTTEX[id][0]; }
  for (const id in SAP) TEX[id] = tex(16, g => saplingArt(g, SAP[id]));
};
const moreIcons = drawItemIcon;
drawItemIcon = function (g, k, it) {
  if (ART32[k]) paint32(g, ART32[k]);
  else if (k === 'milk_bucket') { moreIcons(g, 'bucket', it); g.fillStyle = '#ffffff'; g.fillRect(6, 10, 20, 2); g.fillRect(8, 12, 16, 2); g.fillStyle = '#d8dce8'; g.fillRect(18, 12, 6, 2); }
  else moreIcons(g, k, it);
};

/* ---------- trapdoor art ---------- */
const TRAPTEX = {};
const trapTex = (i, id) => { const t = TRAPTEX[BLOCKS[id].wood], bits = flv[i]; return TRAPDOOR[id] === 2 ? (bits & TD_RIGHT ? t.right : t.left) : bits & TD_TOP ? t.top : t.bottom; };
function makeTrapdoorArt() {
  const { mul } = ARTX;
  for (const [w, , col, planks] of DOORWOODS) {
    const paint = fn => { const c = cv(16, 16), g = c.getContext('2d'); fn(g, (x, y, wd, h, color) => { g.fillStyle = color; g.fillRect(x, y, wd, h); }); return c; };
    const slab = y0 => paint((g, r) => {      // seen edge-on: a 3-pixel board with iron bands
      r(0, y0, 16, 3, col); r(0, y0, 16, 1, mul(col, 1.35)); r(0, y0 + 2, 16, 1, mul(col, .55));
      for (const x of [5, 10]) r(x, y0 + 1, 1, 2, mul(col, .6));
      for (const x of [1, 13]) { r(x, y0, 2, 3, '#4a4e56'); r(x, y0, 2, 1, '#d4d8de'); }
    });
    const side = x0 => paint((g, r) => {      // swung open: the same board standing against one side
      r(x0, 0, 3, 16, col); r(x0, 0, 1, 16, mul(col, 1.35)); r(x0 + 2, 0, 1, 16, mul(col, .55));
      for (const y of [5, 10]) r(x0, y, 3, 1, mul(col, .6));
      for (const y of [1, 13]) { r(x0, y, 3, 2, '#4a4e56'); r(x0, y, 1, 2, '#d4d8de'); }
    });
    const face = paint((g, r) => {      // the hatch seen from above, for the inventory
      g.drawImage(TEX[B[planks.toUpperCase()]], 0, 0);
      r(0, 0, 16, 2, mul(col, .65)); r(0, 14, 16, 2, mul(col, .65)); r(0, 0, 2, 16, mul(col, .65)); r(14, 0, 2, 16, mul(col, .65)); r(7, 2, 2, 12, mul(col, .65)); r(2, 7, 12, 2, mul(col, .65));
      for (const [x, y] of [[3, 3], [10, 3], [3, 10], [10, 10]]) { g.clearRect(x, y, 3, 3); r(x, y + 3, 3, 1, mul(col, 1.3)); }
      r(0, 0, 16, 1, mul(col, 1.3)); for (const x of [3, 11]) r(x, 14, 2, 2, '#c9ced4');
    });
    const t = TRAPTEX[w] = { top: slab(0), bottom: slab(13), left: side(0), right: side(13), face };
    TEX[TRAPIDS[w].shut] = t.bottom; TEX[TRAPIDS[w].open] = t.left;
  }
}
const texturesBeforeTraps = makeTextures;
makeTextures = function () { texturesBeforeTraps(); makeTrapdoorArt(); };
const iconsBeforeTraps = drawItemIcon;
drawItemIcon = function (g, k, it) {
  if (it.trapdoor) { g.imageSmoothingEnabled = false; g.drawImage(TRAPTEX[it.trapdoor].face, 0, 0, 32, 32); } else iconsBeforeTraps(g, k, it);
};5, at: 5000, fear: 150 },
  { size: 40, hp: 10000, r: 11, dmg: 80, every: .2, bite: 10, speed: 7, fear: 200 }];      // Phase 5: only an OmniTNT leads here; 50 blocks a second

MOBDEF.void = { w: 2, h: 2, hp: 2000, c: '#3a0a5a', drop: [] };
BOSS.void = { name: 'The Void', col: '#8a2be2', bar: .6 };
MOBDEF.yeti.drop = [['yeti_fur', 4, 6]];
defItem('yeti_fur', 'Yeti Fur', { desc: 'Thick white fur dropped by the Yeti.' });
defItem('voidite_reactor', 'Voidite Reactor', { reactor: true, stack: 1, desc: 'Right-click to summon The Void.' });
RECIPES.push({ out: 'voidite_reactor', n: 1, st: 'altar', in: { mythril_block: 1, gator_scale: 4, shark_tooth: 4, vulture_feather: 4, yeti_fur: 4, ember_core: 4 } });

EFFECTS.fear = { name: 'Fear', dur: 1, col: '#a050e0', bad: true, aura: true, art: ['..####..', '.######.', '#++##++#', '#++##++#', '########', '###++###', '.#++++#.', '..####..'] };      // aura: no countdown (see voidMood)
const theVoid = () => mobs.find(m => m.type === 'void' && !m.dead);
function addVoid(cx, cy, saved) {
  spawnMob('void', cx - 1, cy - 1);
  const m = mobs[mobs.length - 1];
  Object.assign(m, { phase: 1, eaten: 0, max: 2000, eatT: 2, shotT: 3, age: 0, debris: [], shots: [], aimT: 5, slamT: 7, callT: 6 }, saved);
  m.w = m.h = (saved && saved.size) || VPH[m.phase].size; m.x = cx - m.w / 2; m.y = cy - m.h / 2;
}
function summonVoid() {
  if (theVoid()) { toast('The Void is already here', 1800); return; }
  addVoid(clamp(p.x + p.face * 10, 4, W - 4), Math.max(4, p.y - 7));
  consumeSel(); toast('The Void has awakened...', 3000); tone(60, 2, 'sawtooth', .15, 30);
}

let voidPending = null;      // saved boss, restored after the other mobs spawn
const voidSave = () => {
  const c = G.cine, m = theVoid(); if (!m) return null;
  if (c && c.revive && !c.done) return { x: c.vx, y: c.vy, s: { phase: 5, age: 0, eaten: m.eaten, hp: VPH[5].hp, max: VPH[5].hp, slain: false, size: VPH[5].size } };
  return { x: m.x + m.w / 2, y: m.y + m.h / 2, s: { phase: m.phase, age: m.age, eaten: m.eaten, hp: m.hp, max: m.max, slain: m.slain, size: m.w } };
};
function voidRestore() { if (voidPending) addVoid(voidPending.x, voidPending.y, voidPending.s); voidPending = null; compassRestore(); }

function voidEdible(x, y) {
  const id = getB(x, y);
  return id !== 0 && !FLUID[id] && BLOCKS[id].hard !== Infinity && id !== B.OBSIDIAN && id !== B.VOID_BLOCK && id !== B.OMNI_TNT && !BLOCKS[id].voidOnly && !BLOCKS[id].key.endsWith('voidite_ore');
}
function voidNearest(cx, cy, n, max = 200) {      // search outwards ring by ring
  const x0 = Math.floor(cx), y0 = Math.floor(cy), found = [], d = a => Math.hypot(a[0] + .5 - cx, a[1] + .5 - cy);
  for (let r = 0; r <= max && found.length < n; r++)
    for (let dy = -r; dy <= r; dy++) if (y0 + dy >= 0 && y0 + dy < H) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r)
      if (voidEdible(x0 + dx, y0 + dy)) found.push([x0 + dx, y0 + dy]);
  return found.sort((a, b) => d(a) - d(b)).slice(0, n);
}
function voidConsume(m) {
  m.eaten++; m.hp = Math.min(m.max, m.hp + VOID_HEAL);
  if (m.phase === 5 && m.age >= 300) { const g = Math.min(.002, 400 - m.w); m.w += g; m.h = m.w; m.x -= g / 2; m.y -= g / 2; }      // +0.001 radius per block, max radius 200
  const next = VPH[m.phase + 1];
  if (next && m.eaten >= next.at) {
    const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
    m.phase++; m.w = m.h = next.size; m.x = cx - m.w / 2; m.y = cy - m.h / 2;
    m.max = m.hp = next.hp;
    toast('The Void grows!', 2800); tone(50, 1.5, 'sawtooth', .18, 160);
  }
}
function voidAI(m, dt) {
  const v = VPH[m.phase];
  let cx = m.x + m.w / 2, cy = m.y + m.h / 2;
  const who = voidPick(m);      // multiplayer: head for the farthest player, attack whoever is near
  enterActor(who.chase);
  let dx = p.x + p.w / 2 - cx, dy = p.y + p.h / 2 - cy, dist = Math.hypot(dx, dy) || 1, playing = G.state === 'play' && !G.creative;
  leaveActor();
  m.hurt -= dt; m.cool -= dt;
  if (m.phase === 5) m.age += dt;
  const still = m.phase === 5 && m.age < 180;      // 3 minutes to get away
  const guarded = m.phase >= 3 && !m.slain && !(m.phase === 5 && m.age < 300);      // Phase 5 sends its Guardian at 5:00
  const quiet = still || (guarded && m.phase < 5);
  let fly = m.phase === 3 ? clamp(2 + (dist - 10) / 15, 2, 4) : still ? 0 : v.speed;      // Phase 3: faster the further away you are
  if (m.phase === 3 && guarded) fly *= .1;
  if (fly) {      // floats through everything, eating what it touches
    if (playing && dist > .5) { cx += dx / dist * fly * dt; cy += dy / dist * fly * dt; m.x = cx - m.w / 2; m.y = cy - m.h / 2; }
    const R = m.phase < 5 ? m.w / 2 : -1;      // Phase 5 eats only at its set rate
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++)
      if (Math.hypot(x + .5 - cx, y + .5 - cy) <= R && voidEdible(x, y)) { breakBlock(x, y, false, true); voidConsume(m); }
  }
  enterActor(who.attack);      // everything below that aims at a player aims at this one
  dx = p.x + p.w / 2 - cx; dy = p.y + p.h / 2 - cy; dist = Math.hypot(dx, dy) || 1; playing = G.state === 'play' && !G.creative;
  if (!still && (m.eatT -= dt) <= 0) {
    m.eatT = Math.max(0, m.eatT + v.every);
    for (const [x, y] of voidNearest(cx, cy, v.bite, 200 + m.w / 2)) {
      const id = getB(x, y); if (!id) continue;
      m.debris.push({ x: x + .5, y: y + .5, id }); breakBlock(x, y, false, true);
    }
  }
  for (let i = m.debris.length - 1; i >= 0; i--) {
    const d = m.debris[i], ex = cx - d.x, ey = cy - d.y, l = Math.hypot(ex, ey);
    if (l < m.w / 4) { m.debris.splice(i, 1); voidConsume(m); } else { d.x += ex / l * (12 + l) * dt; d.y += ey / l * (12 + l) * dt; }
  }
  if (guarded) {
    if (m.guard && m.guard.dead) {
      m.slain = true;
      if (NET.on) { const winner = m.guard.lastHit; netGive(winner, 'abyssal_core', 1); toast('The Void Guardian is slain!', 3000); }
      else { if (addItem('abyssal_core', 1)) dropItem('abyssal_core', 1, p.x, p.y); toast('You claimed the Abyssal Core!', 3000); }
    } else if (playing && !mobs.includes(m.guard)) {
      spawnMob('guardian', clamp(p.x + p.face * 12, 2, W - 4), Math.max(2, p.y - 6));
      m.guard = mobs[mobs.length - 1]; toast('The Void Guardian appears!', 3000);
    }
  }
  if ((m.shotT -= dt) <= 0 && playing && !quiet && dist < 60 + m.w / 2) {
    m.shotT = 3; tone(110, .3, 'square', .06, 50);
    m.shots.push({ x: cx, y: cy, vx: dx / dist * 12, vy: dy / dist * 12, life: 6, r: v.r, dmg: v.dmg });
  }
  for (let i = m.shots.length - 1; i >= 0; i--) {
    const s = m.shots[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
    let hit = false;
    eachPlayer(() => { if (G.state === 'play' && !G.creative && s.x > p.x - .3 && s.x < p.x + p.w + .3 && s.y > p.y - .3 && s.y < p.y + p.h + .3) hit = true; });
    if (hit || (Math.hypot(s.x - cx, s.y - cy) > m.w / 2 + 1 && solidAt(Math.floor(s.x), Math.floor(s.y)))) { m.shots.splice(i, 1); explode(s.x, s.y, s.r, s.dmg, 'void'); }
    else if (s.life <= 0) m.shots.splice(i, 1);
  }
  if (playing && !quiet) voidAttacks(m, dt, cx, cy, dist); else m.aim = m.slam = null;
  leaveActor();
  if (!still && m.cool <= 0) eachPlayer(() => {      // touching it hurts, whoever you are
    const qx = p.x + p.w / 2 - cx, qy = p.y + p.h / 2 - cy;
    if (G.state !== 'play' || G.creative || Math.hypot(qx, qy) >= m.w / 2 + .4) return;
    m.cool = 1.2; hurtPlayer(6, 'mob'); p.vx = Math.sign(qx) * 9; p.vy = -6;
  });
}
function voidAttacks(m, dt, cx, cy, dist) {
  const v = VPH[m.phase], px = p.x + p.w / 2, py = p.y + p.h / 2;
  if (m.aim) {      // Aimed Shot: leads your movement, then fires a fast bolt
    const a = m.aim; a.t -= dt;
    if (a.t > .25) { a.x = px + p.vx * Math.hypot(px - cx, py - cy) / 26; a.y = py; }
    if (a.t <= 0) {
      const d = Math.hypot(a.x - cx, a.y - cy) || 1;
      m.shots.push({ x: cx, y: cy, vx: (a.x - cx) / d * 26, vy: (a.y - cy) / d * 26, life: 3, r: 3, dmg: v.dmg });
      tone(400, .25, 'sawtooth', .08, 80); m.aim = null;
    }
  } else if ((m.aimT -= dt) <= 0 && dist < 60 + m.w / 2) { m.aimT = 7 - m.phase; m.aim = { t: 1, x: px, y: py }; tone(500, .5, 'sine', .05, 900); }
  if ((m.callT -= dt) <= 0 && dist < 60 + m.w / 2) { m.callT = 6; voidlings(cx, cy, m.phase * 3 + 1, m.phase + 2); }
  if (m.phase < 2) return;
  if (m.slam) {      // Tentacle Slam: rears up, then craters the ground
    const s = m.slam; s.t += dt;
    if (!s.hit && s.t >= 1) {
      s.hit = true; burst(s.x, s.y - .4, 45, 16); noiseBurst(.6, .28, 600); tone(60, .5, 'sawtooth', .14, 28);
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const bx = Math.floor(s.x) + x, by = Math.floor(s.y) + y; if (Math.hypot(x, y) <= 2.2 && voidEdible(bx, by)) breakBlock(bx, by, false, true); }
      eachPlayer(() => {
        const qx = p.x + p.w / 2, qy = p.y + p.h / 2;
        if (Math.hypot(qx - s.x, qy - s.y) < 3) { p.boat = null; hurtPlayer(v.dmg >> 1, 'mob', true); p.vx = (Math.sign(qx - s.x) || 1) * 12; p.vy = -9; }
      });
    }
    if (s.t > 1.6) m.slam = null;
  } else if ((m.slamT -= dt) <= 0 && dist < m.w / 2 + 18) { m.slamT = 10 - m.phase; m.slam = { x: px, y: p.y + p.h, t: 0 }; }
}

/* ---------- Voidlings: small flying Void mobs ---------- */
MOBDEF.voidling = { w: .8, h: .6, hp: 30, c: '#7a28b0', drop: [['void_pearl', 1, 1, .2]] };
HOSTILE.voidling = 1;
function voidlings(x, y, cap, count = 2) {      // up to count more, never more than cap alive
  let n = mobs.filter(o => o.type === 'voidling' && !o.dead).length;
  for (let i = 0; i < count && n < cap; i++, n++) spawnMob('voidling', x + (i - (count - 1) / 2) * 1.5, y);
}
function voidlingAI(m, dt) {      // hovers above you, then dives; flies through walls
  m.hurt -= dt; m.cool -= dt; m.t -= dt;
  const dx = p.x + p.w / 2 - m.x - m.w / 2, dy = p.y + p.h / 2 - m.y - m.h / 2;
  if (Math.hypot(dx, dy) > 90 && !m.tracked) { m.dead = true; return; }
  if (G.state !== 'play' || G.creative) return;
  if (m.t < -1.2) m.t = 2 + rand() * 2;
  const dive = m.t <= 0, gx = dive ? dx : dx + Math.sin(G.time * 2 + m.snd) * 4, gy = dive ? dy : dy - 4;
  const g = Math.hypot(gx, gy) || 1, sp = dive ? 11 : Math.min(7, g * 3), k = Math.min(1, 5 * dt);
  m.vx += (gx / g * sp - m.vx) * k; m.vy += (gy / g * sp - m.vy) * k;
  m.x += m.vx * dt; m.y += m.vy * dt; m.face = dx < 0 ? -1 : 1;
  if (m.cool <= 0 && overlap(m, p, .1)) { m.cool = 1; m.t = 2.5; hurtPlayer(12, 'mob'); p.vx += m.face * 6; p.vy = Math.min(p.vy, -4); }
}
/* ---------- Guardian, OmniTNT, zoom ---------- */
MOBDEF.guardian = { w: 2, h: 3, hp: 3000, c: '#6a1fa8', drop: [] };
BOSS.guardian = { name: 'Void Guardian', col: '#d060ff', bar: .6 };
BLOCKS[B.VOID_BLOCK].tier = 9;      // Voidite Pickaxe only
defItem('abyssal_core', 'Abyssal Core', { desc: 'Taken from the Void Guardian.' });
defItem('knowledge_book', 'Book of Knowledge', {});
defItem('void_reactor', 'Void Reactor', { stack: 1, desc: 'The prize for destroying The Void.' });
RECIPES.push({ out: 'knowledge_book', n: 1, st: 'altar', in: { leather: 2, voidite: 1 } },
  { out: 'omni_tnt', n: 1, st: 'altar', in: { mythril_block: 2, voidite_block: 4, abyssal_core: 1, knowledge_book: 1 } });

function guardianAI(m, dt) {      // flies through walls; enraged below half health
  if (G.state !== 'play' || G.creative) return;
  let cx = m.x + m.w / 2, cy = m.y + m.h / 2;
  const px = p.x + p.w / 2, py = p.y + p.h / 2, dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1, rage = m.hp < MOBDEF.guardian.hp / 2;
  m.hurt -= dt; m.cool -= dt; m.shoot -= dt; m.dash = (m.dash === undefined ? 4 : m.dash) - dt;
  if (m.dash <= -.7) m.dash = rage ? 2.5 : 4;
  const sp = m.dash <= 0 ? 18 : d > 7 ? (rage ? 8 : 6) : 0;
  m.x += dx / d * sp * dt; m.y += dy / d * sp * dt; m.face = dx < 0 ? -1 : 1;
  if (m.mark === undefined) m.mark = m.hp;
  if (m.mark - m.hp > 250) {      // blinks to your other side after taking a beating
    m.mark = m.hp; burst(cx, cy, 30, 10);
    m.x = clamp(px + (Math.sign(dx) || 1) * 9, 2, W - 3) - m.w / 2; m.y = py - 3 - m.h / 2; m.shoot = .6;
    cx = m.x + m.w / 2; cy = m.y + m.h / 2; burst(cx, cy, 30, 10);
  }
  if (m.shoot <= 0 && d < 40) {
    m.shoot = rage ? 1.3 : 1.8; m.volleys = (m.volleys || 0) + 1; SFX.shoot();
    const ring = rage && m.volleys % 3 === 0, n = ring ? 16 : rage ? 7 : 5, base = Math.atan2(py - cy, px - cx);
    for (let i = 0; i < n; i++) { const a = base + (ring ? i * Math.PI / 8 : (i - (n - 1) / 2) * .16); arrows.push({ x: cx, y: cy, vx: Math.cos(a) * 13, vy: Math.sin(a) * 13, fromPlayer: false, dmg: 18, life: 3, stuck: false, quill: true, cause: 'mob' }); }
    if (ring) voidlings(cx, cy, 3);
  }
  if (m.cool <= 0 && overlap(m, p, .1)) { m.cool = 1; hurtPlayer(28, 'mob'); p.vx = m.face * 10; p.vy = -6; }
}
const OMNI_R = 50;
function omniCrater(x, y) {      // everything goes except bedrock and the blast-proof void blocks
  for (let dy = -OMNI_R; dy <= OMNI_R; dy++) for (let dx = -OMNI_R; dx <= OMNI_R; dx++) {
    const bx = x + dx, by = y + dy;
    if (dx * dx + dy * dy > OMNI_R * OMNI_R || bx < 0 || bx >= W || by < 0 || by >= H) continue;
    const id = getB(bx, by);
    if (!id || id === B.BEDROCK || id === B.VOID_BLOCK || BLOCKS[id].voidOnly) continue;
    if (!FLUID[id]) breakBlock(bx, by, false, true);
    if (FLUID[getB(bx, by)]) setB(bx, by, 0);
  }
  arrows.length = 0; p.safeFall = true;      // no fall damage from the ground vanishing
}
function voidLoot(x, y) {      // a chest where the middle of the Void was, ringed by Void Blocks
  x = clamp(x, 1, W - 2); y = clamp(y, 1, H - 3);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const id = getB(x + dx, y + dy); if (id && id !== B.BEDROCK) breakBlock(x + dx, y + dy, false, true);
  }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) setB(x + dx, y + dy, dx || dy ? B.VOID_BLOCK : B.CHEST);
  chests.set(y * W + x, Array.from({ length: 27 }, (_, i) => i === 13 ? { k: 'void_reactor', n: 1 } : { k: 'voidite', n: 1 }));
  if (overlap(p, { x: x - 1, y: y - 1, w: 3, h: 3 })) { p.y = y - 1 - p.h - .01; p.vy = 0; p.fallFrom = p.y; }
}
function omniFinish(c) {
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i];
    if ((m === c.v && !c.revive) || (c.v && m.type === 'guardian') || (m.type !== 'void' && Math.hypot(m.x + m.w / 2 - c.x - .5, m.y + m.h / 2 - c.y - .5) <= OMNI_R)) mobs.splice(i, 1);
  }
  if (c.revive) {
    Object.assign(c.v, { phase: 5, age: 0, hp: VPH[5].hp, max: VPH[5].hp, slain: false, guard: null, eatT: 1, hurt: 0, aim: null, slam: null,
      w: VPH[5].size, h: VPH[5].size, x: c.vx - VPH[5].size / 2, y: c.vy - VPH[5].size / 2 });
    toast('Phase 5. You have 3 minutes. Run!', 5000);
  } else if (c.v) voidLoot(Math.floor(c.vx), Math.floor(c.vy));
  saveGame();
}

/* ===== Void and Guardian art, OmniTNT cinematic, zoom, music ===== */

function voidZoom() {
  if (G.cine) return;
  const m = theVoid(), base = clamp(Math.round(ch / 18), 26, 56);
  const gap = m ? Math.hypot(m.x + m.w / 2 - p.x, m.y + m.h / 2 - p.y) - m.w / 2 : 1e9;
  let z = 1;
  if (m && m.phase === 5) { if (gap < 120) z = clamp(ch / (m.w * 1.6) / base, 8 / base, .35); }      // fits the whole Void, down to 8px blocks
  else if (m && m.phase === 4 && gap < 75) z = .35;
  else if (m && m.phase === 3 && gap < 25) z = .5;
  T += Math.sign(Math.round(base * z) - T);
}

function mGuardian(e) {      // drawn on the same 16px grid as other mobs
  const t = G.time, dash = e.dash <= 0, ar = '#2a1540', arL = '#4a2870', arD = '#160a26', trim = '#9a6ad8', glow = '#ff58ff';
  ctx.translate(0, Math.sin(t * 2.5) * 1.5); if (dash) ctx.rotate(.25);
  for (let i = 0; i < 5; i++) { const x = -14 + i * 5, w = Math.sin(t * 4 + i) * 2; Pg(i % 2 ? '#14081f' : '#24103a', [[x, -33], [x + 8, -33], [x + 6 + w, -4 - (i % 2) * 6], [x + 3 + w, -10], [x - 1 + w, -1 - (i % 3) * 4]]); }
  for (let i = 0; i < 7; i++) { const s = 7 - i; R(Math.sin(t * 5 + i * .8) * i * .6 - s / 2, -17 + i * 2.5, s, 3, i % 2 ? ar : arD); }
  Bx(-19, -23 - Math.sin(t * 3) * 1.5, 6, 7, arD); R(-18, -21 - Math.sin(t * 3) * 1.5, 4, 1, trim);
  Pg(ar, [[-10, -37], [10, -37], [7, -25], [4, -16], [-4, -16], [-7, -25]]); Pg(arL, [[-10, -37], [10, -37], [8, -34], [-8, -34]]);
  R(-6, -23, 12, 1.5, trim); R(-4, -20, 8, 1, trim); R(-7, -32, 2, 7, arD); R(5, -32, 2, 7, arL);
  Pg('#05010a', [[0, -34], [6, -28], [0, -22], [-6, -28]]);
  ctx.globalAlpha = .7 + Math.sin(t * 6) * .3; Pg(glow, [[0, -32], [4, -28], [0, -24], [-4, -28]]); ctx.globalAlpha = 1; R(-1, -29, 2, 2, '#ffffff');
  for (const s of [-1, 1]) {
    Pg(s < 0 ? ar : arL, [[s * 6, -39], [s * 15, -38], [s * 17, -30], [s * 8, -32]]); Pg(trim, [[s * 8, -32], [s * 17, -30], [s * 16, -32], [s * 9, -34]]);
    Pg(trim, [[s * 10, -38], [s * 16, -47], [s * 14, -37]]); Pg(glow, [[s * 14, -43], [s * 16, -47], [s * 15, -42]]);
    Pg('#d8ccf0', [[s * 4, -46], [s * 10, -49], [s * 11, -57], [s * 7, -51], [s * 3, -48]]);
  }
  Bx(-6, -48, 12, 11, ar); R(-6, -48, 12, 2, arL); R(-4, -43, 10, 4, '#05010a'); R(-2, -42, 2.5, 2, glow); R(3, -42, 2.5, 2, glow);
  for (let i = -2; i < 5; i += 2) R(i, -39, 1, 2, trim);
  Pg(glow, [[0, -55], [2.5, -50], [0, -47], [-2.5, -50]]); R(-.5, -53, 1, 2, '#ffffff');
  ctx.save(); ctx.translate(15, -23 + Math.sin(t * 3) * 1.5); ctx.rotate(dash ? 1.3 : .22);      // greatblade
  R(-1, -2, 2, 14, '#3a3040'); R(-1.5, 11, 3, 3, glow);
  Pg('#5a2a92', [[-4, -3], [4, -3], [5, -26], [0, -35], [-5, -26]]); Pg('#a060e8', [[0, -3], [4, -3], [5, -26], [0, -35]]); R(-.5, -30, 1, 26, '#f0d8ff');
  R(-6, -4, 12, 2, trim); Bx(-3.5, 0, 7, 6, arL); ctx.restore();
  for (let i = 0; i < 5; i++) { const a = t * 1.6 + i * 1.256, x = Math.cos(a) * 22, y = -28 + Math.sin(a) * 8; Pg(i % 2 ? trim : glow, [[x, y - 3], [x + 1.5, y], [x, y + 3], [x - 1.5, y]]); }
}

function mVoidling(e) {
  const t = G.time, f = Math.sin(t * 14 + e.snd * 7), tip = f * 5 - 3, gape = e.t <= 0 ? 1.6 : 0;
  ctx.translate(0, -5 + Math.sin(t * 5 + e.snd) * .8);
  for (const s of [-1, 1]) {      // ribbed membrane wings
    Pg(s < 0 ? '#3a1062' : '#52208a', [[s * 3, -2], [s * 9, -8 + tip * .4], [s * 17, -4 + tip], [s * 14, 1 + tip * .6], [s * 12.5, tip * .35 - 1], [s * 10, 4 + tip * .3], [s * 7.5, .5], [s * 3, 3]]);
    limb('#b070e8', 1, [[s * 3, -2], [s * 9, -8 + tip * .4], [s * 17, -4 + tip]]);
    limb('#8a48c8', .6, [[s * 9, -8 + tip * .4], [s * 10, 4 + tip * .3]]);
    R(s * 9 - .5, -10 + tip * .4, 1, 2, '#f0e8ff');
  }
  let ax = -1, ay = 3;
  for (let i = 1; i < 7; i++) { const bx = -1 - i * 1.5, by = 3 + i * 1.4 + Math.sin(t * 8 - i) * i * .35; limb(i % 2 ? '#4a1880' : '#2a0a4a', 3.4 - i * .4, [[ax, ay], [bx, by]]); ax = bx; ay = by; }
  E(ax, ay, 1.2, 1.2, '#ff58ff');
  Pg('#d8ccf0', [[-4, -3], [-7, -10], [-1, -5]]); Pg('#f0e8ff', [[1, -5], [4.5, -11], [4.5, -3]]);
  E(0, 0, 6.2, 5.6, '#07010d'); E(0, 0, 5.3, 4.7, '#2a0848'); E(-1.5, -1.8, 2.8, 1.8, '#5a1a90');
  E(2.2, -.8, 2.8, 2.5, '#ff58ff'); E(2.2, -.8, 1.6, 1.5, '#ffd0ff'); R(2.6, -2.6, .9, 3.6, '#12001c');
  Pg('#14022a', [[-1.5, -4.5], [5.5, -2.4], [5.5, -4.8]]);
  Pg('#000000', [[0, 2], [5.5, 1.4], [4.5, 3.8 + gape], [1, 4.2 + gape]]);
  Pg('#f0e8ff', [[.6, 2], [1.4, 3.6], [2.2, 1.8]]); Pg('#f0e8ff', [[3.2, 1.7], [4, 3.3], [4.8, 1.5]]);
}

function voidTentacle(m, x, y, ox, oy) {      // grows out, rears back, whips down at t = 1, then drags back
  const s = m.slam, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const tx = s.x * T - ox, ty = s.y * T - oy, side = Math.sign(x - tx) || 1;
  const grow = ease(s.t / .5) * (1 - ease((s.t - 1.15) / .45)), hit = ease((s.t - .84) / .16);
  if (grow <= 0) return;
  x -= side * m.w * T * .25; y -= m.w * T * .18;      // sprouts from the surface, not the eye
  const ex = x + (tx + side * T * 2.5 * (1 - hit) - x) * grow, ey = y + (ty - T * 8 * (1 - hit) - y) * grow;
  const mx = (x + ex) / 2 + side * T * 2 * (1 - hit), my = Math.min(y, ey) - T * (7 - hit * 3.5) * grow, pts = [];
  for (let i = 0; i <= 30; i++) {
    const q = i / 30, g = 1 - q;
    let dx = g * (mx - x) + q * (ex - mx), dy = g * (my - y) + q * (ey - my); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const wave = Math.sin(q * 9 - G.time * 9) * Math.sin(q * Math.PI) * T * .4 * (1 - hit * .8);
    pts.push({ x: g * g * x + 2 * g * q * mx + q * q * ex - dy * wave, y: g * g * y + 2 * g * q * my + q * q * ey + dx * wave, dx, dy, nx: -dy * side, ny: dx * side, w: T * (1.1 * g + .2) });
  }
  const at = (a, k, d = 0) => [a.x + a.nx * a.w * k + a.dx * d, a.y + a.ny * a.w * k + a.dy * d];
  const path = list => { ctx.beginPath(); list.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); };
  const fill = (col, list) => { ctx.fillStyle = col; path(list); ctx.closePath(); ctx.fill(); };
  const line = (col, w, k) => { ctx.strokeStyle = col; ctx.lineWidth = w; path(pts.map(a => at(a, k))); ctx.stroke(); };
  const dot = ([a, b], r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill(); };
  const body = pts.map(a => at(a, 1)).concat(pts.map(a => at(a, -1)).reverse());
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (let i = 3; i < 28; i += 4) fill('#d8ccf0', [at(pts[i], .8), at(pts[i], 1.7, T * .4), at(pts[i + 2], .8)]);      // thorns
  ctx.strokeStyle = '#05000c'; ctx.lineWidth = T * .22; path(body); ctx.closePath(); ctx.stroke();
  const gr = ctx.createLinearGradient(x, y, ex, ey); gr.addColorStop(0, '#14022a'); gr.addColorStop(1, '#6a24a8');
  fill(gr, body);
  line('rgba(190,110,255,.55)', T * .14, .55);
  line('rgba(255,88,255,' + (.65 + .3 * Math.sin(G.time * 14)) + ')', T * .09, 0);
  for (let i = 4; i < 29; i += 3) { const c = at(pts[i], -.55), r = pts[i].w * .3; dot(c, r, '#e6a8ff'); dot(c, r * .5, '#2a0848'); }
  const e = pts[30];
  glowAt(e.x, e.y, T * 1.6, 'rgba(255,88,255,.6)');
  for (const k of [-1, 1]) fill('#f0d8ff', [[e.x + e.nx * k * T * .25, e.y + e.ny * k * T * .25], [e.x + e.dx * T * 1.2 + e.nx * k * T * .6, e.y + e.dy * T * 1.2 + e.ny * k * T * .6], [e.x + e.dx * T * .45, e.y + e.dy * T * .45]]);
  ctx.restore();
  if (s.t >= 1 && s.t < 1.3) glowAt(tx, ty, T * 4.5, 'rgba(226,150,255,' + (1.3 - s.t) * 2.8 + ')');
}

function pdisc(cx, cy, r, col) {      // crisp pixel circle
  ctx.fillStyle = col;
  for (let y = -Math.round(r); y < r; y++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - (y + .5) * (y + .5)))); ctx.fillRect(cx - w, cy + y, w * 2, 1.15); }
}
function glowAt(x, y, r, col) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(80,0,140,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function voidBody(m, x, y) {
  const r = Math.max(2, Math.round(m.w * 8)), n = [0, 8, 14, 20, 28, 36][m.phase], t = G.time;
  const sq = (px, py, s, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s); };
  ctx.save(); ctx.translate(x, y); ctx.scale(T / 16, T / 16);
  glowAt(0, 0, r * 2.3, 'rgba(120,30,200,.55)');
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) for (let k = 0; k < 20; k++) {
    const f = k / 19, a = i / n * 6.283 + t * .12 + Math.sin(t * 2.5 + i * 1.7 - f * 4) * .5 * f, d = r * (.75 + f * (1.1 + (i % 3) * .25));
    const px = Math.cos(a) * d, py = Math.sin(a) * d, s = Math.max(1, Math.round(r * .25 * (1 - f)));
    if (!pass) sq(px, py, s + 2, '#07010d');
    else { sq(px, py, s, '#2b0a48'); sq(px - s * .2, py - s * .2, Math.ceil(s * .4), '#6a24a8'); if (k % 4 === 2) sq(px, py, Math.ceil(s * .3), '#c060ff'); }
  }
  pdisc(0, 0, r + 1, '#07010d'); pdisc(0, 0, r - 1, '#5a1a90'); pdisc(-r * .05, -r * .05, r * .88, '#2a0848'); pdisc(0, 0, r * .7, '#14022a'); pdisc(0, 0, r * .45, '#000000');
  for (let j = 0; j < 5; j++) for (let k = 0; k < 20; k++) { const a = j * 1.256 + k * .2 - t * 1.8, d = r * (.46 + k * .023); sq(Math.cos(a) * d, Math.sin(a) * d, Math.max(1, Math.round(r * .08 * (1 - k / 22))), k % 2 ? '#c060ff' : '#8a2ed0'); }
  if (m.phase >= 3) { pdisc(0, 0, r * .22, '#ff58ff'); pdisc(0, 0, r * .14, '#ffd0ff'); ctx.fillStyle = '#000'; ctx.fillRect(-r * .035, -r * .2, r * .07, r * .4); }
  for (let i = 0; i < n * 2; i++) { const f = 1 - (t * .35 + i * .137) % 1, a = i * 2.4 + t; sq(Math.cos(a) * r * (.3 + f * 1.6), Math.sin(a) * r * (.3 + f * 1.6), i % 3 ? 1 : 2, '#e8b0ff'); }
  if (m.hurt > 0) pdisc(0, 0, r, 'rgba(255,90,208,.35)');
  ctx.restore();
}
function drawVoids(ox, oy) {
  for (const m of mobs) {
    if (m.dead) continue;
    const x = (m.x + m.w / 2) * T - ox, y = (m.y + m.h / 2) * T - oy;
    if (m.type === 'guardian') { glowAt(x, y - T * .2, T * 1.3, 'rgba(255,88,255,.3)'); glowAt(x + m.face * T * .1, y - T * 1.1, T * .5, 'rgba(255,120,255,.7)'); }
    if (m.type === 'voidling') glowAt(x, y, T * .8, 'rgba(255,88,255,.45)'); if (m.type === 'voidling') glowAt(x + m.face * T * .14, y, T * .4, 'rgba(255,170,255,.85)');
    if (m.type !== 'void') continue;
    for (const d of m.debris) ctx.drawImage(TEX[d.id], d.x * T - ox - T * .35, d.y * T - oy - T * .35, T * .7, T * .7);
    voidBody(m, x, y);
    if (m.slam && !G.cine) voidTentacle(m, x, y, ox, oy);
    for (const s of m.shots) { const sx = s.x * T - ox, sy = s.y * T - oy; glowAt(sx, sy, T * .8, 'rgba(176,80,255,.9)'); pdisc(Math.round(sx), Math.round(sy), Math.round(T * .24), '#000000'); }
  }
}

/* ---------- OmniTNT cinematic: charge, blast, the Void collapses, reveal ---------- */
const BOOM = 2.4, POP = 4.8, ERUPT = 9, CEND = 8;
function cineHide(on) { for (const id of ['#hotbar', '#topinfo', '#itemname']) $(id).classList.toggle('hidden', on); }
function omniBlast(x, y) {
  if (G.cine) return;
  x = clamp(x, 1, W - 2); y = clamp(y, 1, H - 2);
  const boss = theVoid();      // the Void is caught if any part of it is inside the blast
  const v = boss && Math.hypot(boss.x + boss.w / 2 - x - .5, boss.y + boss.h / 2 - y - .5) - boss.w / 2 <= OMNI_R ? boss : null;
  if (v) v.shots.length = v.debris.length = 0;
  G.cine = { t: 0, x, y, v, size: v && v.w, vx: v && v.x + v.w / 2, vy: v && v.y + v.h / 2, fx: cam.x + cw / T / 2, fy: cam.y + ch / T / 2 };
  G.cine.revive = !!v && v.phase < 5; G.cine.end = G.cine.revive ? 13 : CEND;
  arrows.length = tnts.length = 0; mouse.l = mouse.r = false; p.mine = null;
  p.god = 5; delete p.fx.burnt; delete p.fx.poison;      // immortal for 5 s; the timer waits while the cutscene plays
  cineHide(true); tone(45, BOOM, 'sawtooth', .16, 700);
}
function burst(x, y, n, sp) { for (let i = 0; i < n; i++) addPart(x, y, (rand() - .5) * sp, (rand() - .5) * sp, ['#ffffff', '#e27aff', '#7a28b0'][i % 3], .5 + rand(), .12 + rand() * .2); }
function cineUpdate(dt) {
  const c = G.cine, was = c.t, cx = c.x + .5, cy = c.y + .5; c.t += dt; G.time += dt; computeDay();
  const base = clamp(Math.round(ch / 18), 26, 56), after = c.t > BOOM;
  let gx = cx, gy = cy, tz = base * (after ? .3 : 1.5);
  if (after && c.v) { gx = (cx + c.vx) / 2; gy = (cy + c.vy) / 2; tz = clamp(ch / (Math.abs(c.vy - cy) + c.size + 8), base * .25, base * .35); }
  if (c.revive && c.t > POP) { gx = c.vx; gy = c.vy; tz = Math.max(8, Math.min(base * .35, ch / (c.t > ERUPT ? 64 : c.size + 16))); }
  T += Math.sign(Math.round(tz) - T);
  const k = 1 - Math.exp(-4 * dt), sh = c.t < BOOM ? c.t / BOOM * .15 : Math.max(0, 1 - (c.t - BOOM) / 3) * .7 + (c.revive && c.t > POP && c.t < ERUPT + 2 ? .35 : 0);
  c.fx += (gx - c.fx) * k; c.fy += (gy - c.fy) * k;
  cam.x = c.fx - cw / T / 2 + (rand() - .5) * sh; cam.y = c.fy - ch / T / 2 + (rand() - .5) * sh;
  if (!after) for (let i = 0; i < 4; i++) { const a = rand() * 6.283, d = 3 + rand() * 4; addPart(cx + Math.cos(a) * d, cy + Math.sin(a) * d, -Math.cos(a) * d * 2.5, -Math.sin(a) * d * 2.5, i % 2 ? '#e27aff' : '#9ad0ff', .4, .14); }
  else {
    if (was <= BOOM) { SFX.boom(); burst(cx, cy, 120, 30); omniCrater(c.x, c.y); }
    const reach = Math.min(OMNI_R, (c.t - BOOM) * 40);
    for (let i = mobs.length - 1; i >= 0; i--) { const m = mobs[i]; if (m.type === 'void' || Math.hypot(m.x - cx, m.y - cy) > reach) continue; if (Math.abs(m.x - cx) < 60) burst(m.x + m.w / 2, m.y + m.h / 2, 14, 8); mobs.splice(i, 1); }
    if (c.v && !c.done) {      // the Void shudders and collapses
      let s = c.size * (1 - .75 * clamp((c.t - BOOM) / (POP - BOOM), 0, 1));
      if (c.revive && c.t > POP) {      // struggles to uncollapse, then erupts
        const f = (c.t - POP) / (ERUPT - POP);
        s = c.t < ERUPT ? c.size * (.25 + Math.max(0, Math.sin(c.t * (3 + f * 4))) * f * .6) : lerp(c.size * .25, VPH[5].size, clamp((c.t - ERUPT) / .8, 0, 1));
        if (was < ERUPT && c.t >= ERUPT) { SFX.boom(); burst(c.vx, c.vy, 200, 40); tone(40, 2.5, 'sawtooth', .2, 200); }
      }
      c.v.w = c.v.h = s; c.v.x = c.vx - s / 2 + (rand() - .5) * .4; c.v.y = c.vy - s / 2 + (rand() - .5) * .4; c.v.hurt = Math.sin(c.t * 30);
      if (rand() < .5) burst(c.vx, c.vy, 4, 16);
    }
  }
  if (!c.done && c.t >= (c.revive ? ERUPT + 1 : c.v ? POP : BOOM + 1.6)) { c.done = true; omniFinish(c); if (c.v && !c.revive) { SFX.boom(); burst(c.vx, c.vy, 160, 26); } }
  updateParts(dt);
  if (G.lightDirty) { computeLight(); G.lightDirty = false; }
  if (c.t >= c.end) { G.cine = null; cineHide(false); G.uiDirty = true; }
}
function cineDraw(ox, oy) {
  const c = G.cine, t = c.t, x = (c.x + .5) * T - ox, y = (c.y + .5) * T - oy;
  const rays = (rx, ry, n, len, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + t * .7, l = len * (.6 + .4 * Math.sin(i * 7 + t * 9)); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.cos(a) * l, ry + Math.sin(a) * l); ctx.stroke(); } };
  ctx.save();
  if (t < BOOM) {
    const f = t / BOOM;
    ctx.fillStyle = 'rgba(6,0,16,' + Math.min(.7, f) + ')'; ctx.fillRect(0, 0, cw, ch);
    glowAt(x, y, T * (2 + f * 6), 'rgba(200,90,255,' + (.4 + f * .5) + ')'); rays(x, y, 12, T * (1 + f * 5), 'rgba(226,170,255,.55)', 2);
    ctx.strokeStyle = '#e27aff'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x, y, T * (4 - f * 3 + i * .6), T * (1 + i * .3), t * (3 + i) + i, 0, 6.283); ctx.stroke(); }
    const s = T * (1 + f * .5 + Math.sin(t * (10 + f * 30)) * .1); ctx.drawImage(TEX[B.OMNI_TNT], x - s / 2, y - s / 2, s, s);
  } else {
    const a = t - BOOM, R0 = Math.min(a * 40, OMNI_R) * T;
    for (const [off, col, w] of [[0, '255,255,255', .5], [1.5, '226,122,255', 1.4], [4, '90,20,160', 2.6]]) {
      ctx.strokeStyle = 'rgba(' + col + ',' + Math.max(0, 1 - a / 2.2) + ')'; ctx.lineWidth = T * w; ctx.beginPath(); ctx.arc(x, y, Math.max(0, R0 - off * T), 0, 6.283); ctx.stroke();
    }
    if (a < 2) glowAt(x, y, T * 9, 'rgba(226,150,255,' + (1 - a / 2) + ')');
    if (c.v && !c.done) { const vx = c.vx * T - ox, vy = c.vy * T - oy; rays(vx, vy, 14, T * c.size * Math.min(1.2, a / 2), 'rgba(255,255,255,.8)', T * .15); }
  }
  const flash = Math.max(t < BOOM ? 1 - (BOOM - t) / .12 : 1 - (t - BOOM) / .7, c.revive ? (t >= ERUPT ? 1 - (t - ERUPT) / .9 : 0) : c.v && c.done ? 1 - (t - POP) / .9 : 0);
  if (flash > 0) { ctx.fillStyle = 'rgba(245,230,255,' + Math.min(1, flash) + ')'; ctx.fillRect(0, 0, cw, ch); }
  const bar = ch * .11 * clamp(Math.min(t * 2, (c.end - t) * 2), 0, 1);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, bar); ctx.fillRect(0, ch - bar, cw, bar);
  const text = clamp(Math.min((t - (c.revive ? ERUPT + 1 : c.v ? POP + .7 : BOOM + 1.6)), c.end - t), 0, 1);
  if (text > 0) {
    ctx.globalAlpha = text; ctx.textAlign = 'center'; ctx.font = 'bold ' + Math.round(cw / 22) + 'px "Courier New", monospace';
    ctx.lineWidth = 6; ctx.strokeStyle = '#1a0430'; ctx.fillStyle = '#f0d8ff';
    const line = c.revive ? 'THE VOID REFUSES TO DIE' : c.v ? 'THE VOID HAS FALLEN' : theVoid() ? 'THE VOID WAS OUT OF REACH' : 'SILENCE';
    ctx.strokeText(line, cw / 2, ch * .25); ctx.fillText(line, cw / 2, ch * .25);
  }
  ctx.restore();
}

/* ---------- Void music and the Fear effect ---------- */
let VM = null, fearA = 0;
function vmOsc(f, type, vol, out, at, dur, f2, att) {      // one note with a fade in and out
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + att); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  o.connect(g); g.connect(out); o.start(at); o.stop(at + dur + .05);
}
function vmInit() {
  const bus = () => { const g = AC.createGain(); g.gain.value = 0; g.connect(AC.destination); return g; };
  const drone = (f, type, v, out) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(out); o.start(); };
  VM = { hum: bus(), fear: bus(), next: 0, step: 0 };
  for (const [f, v] of [[80, .09], [80.8, .09], [160.5, .035], [241, .012]]) drone(f, 'sine', v, VM.hum);      // slightly detuned, so it throbs
  const low = AC.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 320; low.connect(VM.fear);
  for (const f of [55, 58.3]) drone(f, 'sawtooth', .05, low);
}
function vmStep(i, at) {      // heartbeat, a creeping bass line and high clashing swells
  const out = VM.fear;
  if (i % 4 === 0) { vmOsc(110, 'sine', .3, out, at, .22, 40, .01); vmOsc(95, 'sine', .2, out, at + .17, .2, 38, .01); }
  vmOsc([146.8, 146.8, 155.6, 146.8, 174.6, 146.8, 155.6, 138.6][i % 8], 'triangle', .08, out, at, .3, 0, .02);
  if (i % 8 === 0) { const f = [440, 466.2, 415.3, 622.3][(i >> 3) % 4]; vmOsc(f, 'sine', .045, out, at, 2.4, 0, 1); vmOsc(f * 1.06, 'sine', .03, out, at, 2.4, f * 1.12, 1.2); }
  if (i % 16 === 14) vmOsc(1244, 'triangle', .02, out, at, .9, 830, .02);
}
function voidMood(dt) {      // called every frame: applies Fear and plays the music
  const m = world && theVoid(), live = m && G.state === 'play' && !G.cine;
  const d = live ? Math.hypot(m.x + m.w / 2 - p.x - p.w / 2, m.y + m.h / 2 - p.y - p.h / 2) - m.w / 2 : 1e9;
  const range = live ? VPH[m.phase].fear : 0;      // grows with each phase
  if (d <= range && !G.creative) p.fx.fear = EFFECTS.fear.dur; else if (G.state === 'play') delete p.fx.fear;
  fearA += ((p.fx.fear ? 1 : 0) - fearA) * Math.min(1, dt * 2);
  const vol = muted ? 0 : clamp((range + 30 - d) / 30, 0, 1);      // fades in from 30 blocks outside the Fear range
  if (!VM) { if (!vol || !AC) return; vmInit(); }
  const t = AC.currentTime, fear = live && m.phase > 1 ? vol : 0;
  VM.hum.gain.setTargetAtTime(live && m.phase === 1 ? vol : 0, t, .4); VM.fear.gain.setTargetAtTime(fear, t, .4);
  if (!fear) return;
  if (VM.next < t) VM.next = t + .05;
  while (VM.next < t + .3) { vmStep(VM.step++, VM.next); VM.next += [0, 0, .34, .28, .23, .18][m.phase]; }      // faster in later phases
}
document.addEventListener('visibilitychange', () => { if (VM && document.hidden) for (const b of [VM.hum, VM.fear]) { b.gain.cancelScheduledValues(0); b.gain.value = 0; } });
function drawFear() {      // darker screen, much darker edges, with a slow pulse
  if (fearA < .01) return;
  const a = fearA * (1 + Math.sin(G.time * 4) * .05), g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .15, cw / 2, ch / 2, Math.hypot(cw, ch) / 2);
  g.addColorStop(0, 'rgba(0,0,6,' + .25 * a + ')'); g.addColorStop(.6, 'rgba(0,0,6,' + .6 * a + ')'); g.addColorStop(1, 'rgba(0,0,0,' + Math.min(1, .95 * a) + ')');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
}

/* ===== Void crafting: scythe, teleporter, crystals, glass, voidweed, corrupted block, flesh, core ===== */

const VG = { weedDmg: 6, weedEvery: .5, reach: 4, cd: 1.6, spin: .35, corruptEvery: 30, coreR: 20, emeraldR: 5 };

/* ---------- blocks, items, recipes (appended last, so older saves keep their block ids) ---------- */
function vgBlock(key, name, desc, o) {
  const id = BLOCKS.length;
  defBlock(id, key, name, o); B[key.toUpperCase()] = id;
  SOLID[id] = +BLOCKS[id].solid; OPQ[id] = +BLOCKS[id].opaque; LIGHTV[id] = BLOCKS[id].light;
  defItem(key, name, { block: id, desc });
}
const vgTough = o => Object.assign({ hard: 8, tool: 'pick', tier: 9, voidOnly: true }, o);      // Voidite Pickaxe only, blast proof
vgBlock('void_glass', 'Void Glass', 'Clear violet glass.', { hard: .5, opaque: false, col: '#a060e0' });
vgBlock('voidweed', 'Voidweed', 'Spikes that hurt anything walking through them.', { hard: .8, solid: false, opaque: false, col: '#6a24a8' });
DECO[B.VOIDWEED] = 2;      // stands on the block below and breaks with it
vgBlock('void_flesh_block', 'Void Flesh Block', 'Craft into Void Flesh at a Creation Altar. Mine it to recover anything it swallowed.', { hard: .8, col: '#7a2060' });
vgBlock('void_teleporter', 'Void Teleporter', 'Right-click to warp to its partner. Only two can be placed.', vgTough({ opaque: false, light: 8, col: '#7a28d0' }));
vgBlock('corrupted_void_block', 'Corrupted Void Block', 'Every 30 seconds turns the closest block into Void Flesh, at any distance.', vgTough({ light: 5, col: '#4a0a3a' }));
vgBlock('blockland_core', 'Blockland Core', '+5 hearts within 20 blocks. Each touching Emerald Block adds 5 blocks.', vgTough({ opaque: false, light: 15, col: '#5cffc0' }));
defItem('void_crystal', 'Void Crystal', {});
defItem('void_glass_shard', 'Void Glass Shard', {});
defItem('void_flesh', 'Void Flesh', { food: 6 });
defItem('void_scythe', 'Void Scythe', { scythe: true, dmg: 24, stack: 1, desc: 'Spins to hit every mob within 4 blocks.' });

for (const [out, n, inp] of [
  ['void_scythe', 1, { void_crystal: 3, stick: 2, voidite: 1 }],
  ['void_teleporter', 1, { void_block: 3, void_pearl: 1 }],
  ['void_crystal', 4, { void_block: 1 }],
  ['void_glass', 1, { void_glass_shard: 4 }],
  ['voidweed', 1, { void_crystal: 3, gator_scale: 1 }],
  ['corrupted_void_block', 1, { void_block: 1, voidite_reactor: 2, mythril_block: 4 }],
  ['void_flesh', 4, { void_flesh_block: 1 }],
  ['blockland_core', 1, { void_block: 8, void_reactor: 1 }],
  ['void_compass', 1, { void_pearl: 1, mythril_ingot: 4 }]]) RECIPES.push({ out, n, in: inp, st: 'altar', altarOnly: true });
RECIPES.push({ out: 'void_glass_shard', n: 1, in: { void_crystal: 1, coal: 1 }, st: 'furnace' });

EFFECTS.core = { name: 'Core', dur: 1, col: '#5cffc0', aura: true, art: ['.##..##.', '#++##++#', '#++++++#', '#++++++#', '.#++++#.', '..#++#..', '...##...', '........'] };

/* ---------- textures and icons ---------- */
// pixel maps: one character per pixel, coloured by pal; '.' is empty
function vgPix(g, rows, pal, k, outline) {
  rows.forEach((row, y) => { for (let x = 0; x < 16; x++) {
    let c = pal[row[x]];
    if (!c && outline && [row[x - 1], row[x + 1], rows[y - 1] && rows[y - 1][x], rows[y + 1] && rows[y + 1][x]].some(n => pal[n])) c = '#14041c';
    if (c) { g.fillStyle = c; g.fillRect(x * k, y * k, k, k); }
  } });
}
const VG_WEED = [
  '....w...........', '....p......w....', '.w..l......p....', '.p..lm.....l..w.', '.l.glm....lm..p.', '.lm.lmd.w.lmg.l.', '.lmglmd.p.lm.lm.', 'g.lm.lm.lglmdlm.',
  '.glmdlmdl.lmdmd.', '..lmd.lmlglmdmdg', '.gdlmdlmdmlmdmd.', '..dlmmdmmdmmmdd.', '.dmmlddmpwdmlmmd', 'dmlddmmdppmddlmd', 'kdmmdkdmmddkmmdk', 'kkddkkkddkkkddkk'];
const VG_CORRUPT = [
  'llvllllrllllllvo', 'lmrvmmmvrmmmmvro', 'lmmrvmmdvmmmvrmo', 'lmmmrvdddddvrmmo', 'lmmmkkkkkkkkmmmo', 'rvvksssssssskmmo', 'lmksssekkessskmo', 'lmksssekkessskvr',
  'lmksssekkessskmo', 'lmksssekkessskmo', 'lvvkppppppppkmmo', 'vrmmkkkkkkkkvmmo', 'lmmvrmdddddmrvmo', 'lmvrmmmvrmmmmrvo', 'lvrmmmvrmmmmmmro', 'oooooroooooooovo'];
const VG_ICONS = {
  void_crystal: [['................', '.......wh.......', '......whlm......', '......hhlm......', '......hwlm..hl..', '......hwlm.hlmm.', '..hl..hhlm.hlmd.', '.hlmm.hhlmhlmd..',
    '.hlmd.hhlmhlmd..', '..hlmdhhlmlmd...', '..hlmdhllmmd....', '...hlmhlmmdd....', '....hlhlmdd.....', '...dddmmmdddd...', '....kkddddkk....', '................'],
    { w: '#fff0ff', h: '#e0a8ff', l: '#b050f0', m: '#7a28c0', d: '#44106e', k: '#20083a' }],
  void_glass_shard: [['................', '...........wh...', '..........whbh..', '.........wbaah..', '........hbwaah..', '.......hbwaaal..', '......hbwaaaal..', '.....hbaaaaaal..',
    '....hbaaaawal...', '...hbaaaawaal...', '...haaaawaaal...', '..haaaaaaall....', '..haallll.......', '.hlll...........', '................', '................'],
    { w: '#ffffff', h: '#eedcff', b: 'rgba(214,178,255,.9)', a: 'rgba(164,90,236,.65)', l: '#b88aee' }],
  void_flesh: [['................', '................', '.....vvvv.......', '...vvsffvvv.....', '..vsffffffffv...', '.vsffrrfffffff..', '.vffrpprffsffff.', '.vffrpwrffssffr.',
    '.fffrrrfffffffr.', '.rffffffssffffr.', '..rfssfffffrr...', '..rrffffrrrgg...', '...rrrrrr..ggg..', '............gggg', '............gg..', '................'],
    { v: '#d8559c', s: '#f6b4da', f: '#9a2468', r: '#5c0a40', p: '#ff58ff', w: '#ffe0ff', g: '#ece4f4' }]
};
const vgMakeTextures = makeTextures;
makeTextures = function () {
  vgMakeTextures();
  const tex = (key, fn) => {
    const id = B[key.toUpperCase()], c = cv(16, 16), g = c.getContext('2d');
    fn((x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }, g, id); TEX[id] = c;
  };
  tex('void_glass', r => {      // same build as ordinary glass, tinted purple
    r(0, 0, 16, 16, 'rgba(168,88,240,.2)');
    for (const [x, y, w, h] of [[0, 0, 16, 1], [0, 15, 16, 1], [0, 0, 1, 16], [15, 0, 1, 16]]) r(x, y, w, h, 'rgba(232,212,255,.92)');
    for (const [x, y, w, h] of [[1, 1, 14, 1], [1, 14, 14, 1], [1, 1, 1, 14], [14, 1, 1, 14]]) r(x, y, w, h, 'rgba(172,112,238,.45)');
    for (let i = 0; i < 5; i++) r(3 + i, 8 - i, 1, 1, 'rgba(255,255,255,.85)');
    for (let i = 0; i < 2; i++) r(3 + i, 11 - i, 1, 1, 'rgba(255,255,255,.55)');
    for (let i = 0; i < 4; i++) r(9 + i, 12 - i, 1, 1, 'rgba(255,255,255,.5)');
    r(2, 2, 2, 1, '#ffffff'); r(2, 3, 1, 1, '#ffffff'); r(12, 13, 2, 1, 'rgba(255,255,255,.7)'); r(13, 12, 1, 1, 'rgba(255,255,255,.7)');
  });
  tex('voidweed', (r, g) => vgPix(g, VG_WEED, { k: '#12001c', d: '#3a0e5e', m: '#6a24a8', l: '#a858e8', w: '#ffe0ff', p: '#ff58ff', g: '#d8ccf0' }, 1));
  tex('void_flesh_block', (r, g, id) => {
    ARTX.blot(g, id, '#7a2060', [.6, .85, 1.1, 1.35], 4, 1.8);
    for (let x = 0; x < 16; x++) { r(x, 4 + Math.round(Math.sin(x * .8) * 2), 1, 1, '#c04a9a'); r(x, 11 + Math.round(Math.cos(x * .7) * 2), 1, 1, '#300828'); }
  });
  tex('void_teleporter', r => {
    r(0, 0, 16, 16, '#14022a'); r(1, 1, 14, 14, '#5a1a90'); r(3, 3, 10, 10, '#1c0630'); r(4, 4, 8, 8, '#a030e0'); r(6, 6, 4, 4, '#ff9aff'); r(7, 7, 2, 2, '#ffffff');
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) r(x, y, 2, 2, '#8abcf0');
  });
  tex('corrupted_void_block', (r, g) => vgPix(g, VG_CORRUPT, { o: '#12021a', d: '#2a0838', m: '#44105a', l: '#7a2c9c', r: '#8a0e52', v: '#e0287c', k: '#0a0010', s: '#ffd4e6', p: '#c87aa4', e: '#ff2a6a' }, 1));
  tex('blockland_core', r => {
    r(0, 0, 16, 16, '#2a0c48'); r(1, 1, 14, 14, '#7a28b0'); r(2, 2, 12, 12, '#14022a');
    for (let y = 3; y < 13; y++) { const w = y < 8 ? (y - 2) * 2 : (13 - y) * 2; r(8 - w / 2, y, w, 1, '#5cffc0'); }
    r(6, 6, 4, 4, '#d8fff0'); r(7, 7, 2, 2, '#ffffff');
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) r(x, y, 2, 2, '#f4cc34');
  });
};
function vgReactorIcon(g) {      // full 32px detail: gold ring, four mythril prongs, a spiral of void around a white-hot core
  const col = (x, y) => {
    const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), lit = dx + dy < 0;
    const side = Math.min(Math.abs(dx), Math.abs(dy)), reach = Math.max(Math.abs(dx), Math.abs(dy));
    if (side < 3 && reach > 9 && reach < 15) return reach > 12.5 ? (side < 1 ? '#ffd0ff' : '#c040ff') : side < 1 ? '#e8f6ff' : lit ? '#8abcf0' : '#4c7cb6';
    if (r > 13) return null;
    if (r > 9.5) {
      if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 1.5) return r > 11 ? '#c040ff' : '#ffd0ff';      // gems on the diagonals
      return r > 11.5 ? (lit ? '#f4cc34' : '#a8741e') : lit ? '#fff3a6' : '#d8a028';
    }
    if (r > 8) return '#14022a';
    if (r < 2) return '#ffffff';
    if (r < 3.5) return '#ffd0ff';
    const arm = Math.sin(Math.atan2(dy, dx) * 3 + r * 1.1);
    return arm > .6 ? '#e27aff' : arm > 0 ? '#9a30d8' : arm > -.6 ? '#4a1480' : '#1c0630';
  };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const c = col(x, y) || ([col(x - 1, y), col(x + 1, y), col(x, y - 1), col(x, y + 1)].some(Boolean) && '#0a0212');
    if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  }
}
const vgDrawIcon = drawItemIcon;
drawItemIcon = function (g, k, it) {      // rects on a 16px grid, with a dark outline
  if (k === 'void_reactor') { vgReactorIcon(g); return; }
  if (k === 'void_compass') { vgCompassIcon(g); return; }
  if (VG_ICONS[k]) { vgPix(g, ...VG_ICONS[k], 2, true); return; }
  const shapes = {
    void_scythe: [[2, 13, 2, 2, '#f4cc34'], [3, 11, 2, 2, '#5a3a40'], [5, 9, 2, 2, '#5a3a40'], [7, 7, 2, 2, '#5a3a40'], [9, 5, 2, 2, '#5a3a40'], [11, 3, 2, 2, '#f4cc34'],
      [9, 1, 4, 2, '#e27aff'], [5, 2, 6, 2, '#a060e8'], [3, 3, 4, 2, '#7a28b0'], [2, 5, 2, 3, '#e27aff'], [13, 2, 2, 3, '#7a28b0']]
  }[k];
  if (!shapes) { vgDrawIcon(g, k, it); return; }
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * 2, y * 2, w * 2, h * 2); };
  for (const [x, y, w, h] of shapes) { r(x - 1, y, w + 2, h, '#18060c'); r(x, y - 1, w, h + 2, '#18060c'); }
  for (const s of shapes) r(...s);
};

/* ---------- placed machines: world index -> seconds until the next corruption ---------- */
const vgCells = new Map(), vgFx = [];
const vgTracked = id => id === B.VOID_TELEPORTER || id === B.CORRUPTED_VOID_BLOCK || id === B.BLOCKLAND_CORE || id === B.VOIDWEED;
function vgTrack(i, id) { if (vgTracked(id)) vgCells.set(i, id === B.CORRUPTED_VOID_BLOCK ? VG.corruptEvery : 0); else vgCells.delete(i); }
function vgScan() { vgCells.clear(); vgFx.length = 0; for (let i = 0; i < W * H; i++) if (vgTracked(world[i])) vgTrack(i, world[i]); }
const vgList = id => [...vgCells.keys()].filter(i => world[i] === id);
const vgSave = () => [...vgCells].filter(e => e[1] > 0);
function vgLoad(list) { for (const [i, t] of list || []) if (world[i] === B.CORRUPTED_VOID_BLOCK) vgCells.set(i, t); }
const maxHp = () => p.fx.core ? 30 : 20;

/* ---------- Corrupted Void Block ---------- */
const vgSafe = id => id === 0 || FLUID[id] || id === B.BEDROCK || id === B.OMNI_TNT || id === B.BLOCKLAND_CORE || /void/.test(BLOCKS[id].key);
function vgCorrupt(i) {
  const cx = i % W, cy = i / W | 0;
  let best = null, bd = Infinity;
  for (let dx = 0; dx < W && dx * dx < bd; dx++) for (const x of dx ? [cx - dx, cx + dx] : [cx]) {      // search outwards column by column
    if (x < 0 || x >= W) continue;
    for (let y = 0; y < H; y++) {
      const d = dx * dx + (y - cy) * (y - cy), id = world[y * W + x];
      if (d >= bd || vgSafe(id)) continue;
      const box = { x, y, w: 1, h: 1 };
      if (!SOLID[id] && (overlap(p, box) || (NET.on && actors().some(a => overlap(a.ghost, box))) || mobs.some(m => overlap(m, box)))) continue;      // never bury anyone
      best = [x, y, id]; bd = d;
    }
  }
  if (!best) return;
  const [x, y, id] = best;
  if (DOORPART[id]) { const oy = y + (DOORPART[id] === 1 ? -1 : 1); if (DOORPART[getB(x, oy)]) setB(x, oy, 0); }
  if (BEDPART[id]) { const ox = x + (BEDPART[id] === 1 ? 1 : -1); if (BEDPART[getB(ox, y)]) setB(ox, y, 0); }
  setB(x, y, B.VOID_FLESH_BLOCK);      // a chest's contents stay stored at this spot and spill when the flesh is broken
  vgFx.push({ x0: cx + .5, y0: cy + .5, x1: x + .5, y1: y + .5, t: 1 });
  for (let k = 0; k < 14; k++) addPart(x + .5, y + .5, (rand() - .5) * 5, (rand() - .5) * 5, rand() < .5 ? '#c04a9a' : '#4a0a3a', .7, .15);
  if (Math.hypot(x - p.x, y - p.y) < 30) tone(90, .5, 'sawtooth', .07, 45);
}

/* ---------- per-frame logic ---------- */
function coreRadius(i) {
  const x = i % W, y = i / W | 0; let n = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && getB(x + dx, y + dy) === B.EMERALD_BLOCK) n++;
  return VG.coreR + n * VG.emeraldR;
}
function vgUpdate(dt) {
  p.scytheCd = Math.max(0, (p.scytheCd || 0) - dt); p.spinT = Math.max(0, (p.spinT || 0) - dt);
  for (let k = vgFx.length - 1; k >= 0; k--) if ((vgFx[k].t -= dt) <= 0) vgFx.splice(k, 1);
  let R = 0;
  for (const [i, t] of vgCells) {
    if (world[i] === B.CORRUPTED_VOID_BLOCK) {
      if (NET.client()) continue;      // the host does the corrupting
      if (t > dt) vgCells.set(i, t - dt); else { vgCells.set(i, VG.corruptEvery); vgCorrupt(i); }
    } else if (world[i] === B.BLOCKLAND_CORE) {
      const r = coreRadius(i);
      if (Math.hypot(i % W + .5 - p.x - p.w / 2, (i / W | 0) + .5 - p.y - p.h / 2) <= r) R = Math.max(R, r);
    }
  }
  if (R) { p.fx.core = 1; EFFECTS.core.name = 'Core ' + R + ' blk'; } else delete p.fx.core;      // bonus hearts start empty
  p.hp = Math.min(p.hp, maxHp());
}
function scytheSpin(it) {
  p.scytheCd = VG.cd; p.spinT = VG.spin; p.exh += .2;
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  for (const m of mobs) {
    if (!m.dead && Math.hypot(clamp(cx, m.x, m.x + m.w) - cx, clamp(cy, m.y, m.y + m.h) - cy) <= VG.reach)
      damageMob(m, it.dmg * damageMult(), Math.sign(m.x + m.w / 2 - cx) || p.face);
  }
  tone(180, .35, 'sawtooth', .08, 520);
}
function useTeleporter(tx, ty) {
  const other = vgList(B.VOID_TELEPORTER).find(i => i !== ty * W + tx);
  if (other === undefined) { toast('Place a second Void Teleporter to link them', 2000); return; }
  const ox = other % W, oy = other / W | 0;
  for (const [dx, y] of [[0, oy - p.h - .01], [-1, oy + 1 - p.h - .01], [1, oy + 1 - p.h - .01], [0, oy + 1.01]]) {
    const x = ox + dx + .5 - p.w / 2;
    if (y < 0 || boxBlocked(x, y, p.w, p.h) || getB(ox + dx, Math.floor(y + .1)) === B.LAVA || getB(ox + dx, Math.floor(y + p.h - .1)) === B.LAVA) continue;
    const puff = () => { for (let k = 0; k < 24; k++) addPart(p.x + p.w / 2, p.y + p.h / 2, (rand() - .5) * 7, (rand() - .5) * 7, k % 2 ? '#c040ff' : '#ffd0ff', .8, .14); };
    puff(); p.boat = null; p.x = x; p.y = y; p.vx = p.vy = 0; p.fallFrom = y; puff();
    G.fade = .7; G.lightDirty = true; snapCam(); tone(300, .35, 'sine', .07, 900);
    return;
  }
  toast('The other teleporter is blocked', 1800);
}

/* ---------- animations (drawn after the darkness pass so they glow) ---------- */
function vgDraw(ox, oy) {
  const t = G.time;
  ctx.save();
  for (const i of vgCells.keys()) {
    const id = world[i], x = (i % W + .5) * T - ox, y = ((i / W | 0) + .5) * T - oy;
    if (x < -T * 2 || x > cw + T * 2) continue;
    if (id === B.BLOCKLAND_CORE) {      // beam up and down through the whole screen
      const w = T * (.55 + .08 * Math.sin(t * 4)), g = ctx.createLinearGradient(x - w, 0, x + w, 0);
      g.addColorStop(0, 'rgba(92,255,192,0)'); g.addColorStop(.5, 'rgba(210,255,240,.7)'); g.addColorStop(1, 'rgba(92,255,192,0)');
      ctx.fillStyle = g; ctx.fillRect(x - w, 0, w * 2, y - T / 2); ctx.fillRect(x - w, y + T / 2, w * 2, ch - y - T / 2);
      ctx.fillStyle = '#eafff6';
      for (let k = 0; k < 10; k++) { const d = ((t * 2 + k * .9) % 9 + .6) * T; ctx.fillRect(x + Math.sin(t * 3 + k * 2) * w * .5, y + (k % 2 ? d : -d), 3, 3); }
    }
    if (y < -T * 2 || y > ch + T * 2) continue;
    const pulse = .5 + .5 * Math.sin(t * 4 + i);
    if (id === B.BLOCKLAND_CORE) glowAt(x, y, T * (1.5 + pulse * .4), 'rgba(92,255,192,.5)');
    else if (id === B.VOID_TELEPORTER) {
      glowAt(x, y, T * 1.2, 'rgba(180,90,255,' + (.3 + pulse * .25) + ')'); ctx.fillStyle = '#ffd0ff';
      for (let k = 0; k < 6; k++) { const a = t * 3 + k * 1.047, r = T * (.2 + ((t + k / 6) % 1) * .5); ctx.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 3); }
    } else if (id === B.CORRUPTED_VOID_BLOCK) {
      const u = T / 16, px = (p.x + p.w / 2) * T - ox - x, py = (p.y + p.h / 2) * T - oy - y, d = Math.hypot(px, py) || 1;
      const box = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + a * u, y + b * u, w * u, h * u); };
      glowAt(x, y, T * (.9 + pulse * .5), 'rgba(255,30,120,.3)');
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {      // writhing tendrils growing out of the edges
        const a = k * 1.047 + .3, s = Math.sin(t * 3 + k * 2) * .35, at = (ang, r) => [x + Math.cos(ang) * T * r, y + Math.sin(ang) * T * r], end = at(a - s, 1.05 + pulse * .1);
        for (const [c, w] of [['#3a0830', .15], ['#d8207a', .05]]) { ctx.strokeStyle = c; ctx.lineWidth = T * w; ctx.beginPath(); ctx.moveTo(...at(a, .46)); ctx.quadraticCurveTo(...at(a + s, .85), ...end); ctx.stroke(); }
        ctx.fillStyle = '#ff7ac0'; ctx.fillRect(end[0] - u, end[1] - u, u * 2, u * 2);
      }
      if ((t + i % 7) % 3.5 < .15) { box(-5, -3, 10, 6, '#44105a'); box(-5, -.5, 10, 1, '#e0287c'); }      // blink
      else {      // the eye follows you
        const ex = px / d * 2, ey = py / d;
        box(-5, -2, 10, 4, '#ffd4e6'); box(-4, -3, 8, 6, '#ffd4e6'); box(-4, 2, 8, 1, '#c87aa4');
        box(ex - 2, ey - 2, 4, 4, '#ff2a6a'); box(ex - .6, ey - 2, 1.2, 4, '#0a0010'); box(ex - 1.6, ey - 1.6, 1, 1, '#ffffff');
      }
    } else if (id === B.VOIDWEED) {      // the glowing tips flicker one after another
      [[4, 0], [11, 1], [1, 2], [14, 3], [8, 5]].forEach(([a, b], k) => glowAt(x + (a - 7.5) * T / 16, y + (b - 7.5) * T / 16, T * (.1 + .09 * (1 + Math.sin(t * 4 + k * 1.7 + i))), 'rgba(255,120,255,.85)'));
    }
  }
  for (const f of vgFx) {      // tendril reaching from the corrupted block to what it just converted
    ctx.strokeStyle = 'rgba(220,40,140,' + f.t + ')'; ctx.lineWidth = T * .14 * f.t + 1; ctx.beginPath(); ctx.moveTo(f.x0 * T - ox, f.y0 * T - oy);
    ctx.quadraticCurveTo((f.x0 + f.x1) / 2 * T - ox, ((f.y0 + f.y1) / 2 - 2) * T - oy, f.x1 * T - ox, f.y1 * T - oy); ctx.stroke();
  }
  if (p.spinT > 0 && G.state !== 'dead') {      // the scythe's full turn
    const a = -Math.PI / 2 + p.face * (1 - p.spinT / VG.spin) * Math.PI * 2, px = (p.x + p.w / 2) * T - ox, py = (p.y + p.h / 2) * T - oy, R = VG.reach * T;
    for (let k = 0; k < 9; k++) {
      ctx.strokeStyle = 'rgba(200,110,255,' + (1 - k / 9) * .75 + ')'; ctx.lineWidth = T * .6 * (1 - k / 9) + 1; ctx.beginPath();
      ctx.arc(px, py, R * .85, a - p.face * (k + 1) * .2, a - p.face * k * .2, p.face < 0); ctx.stroke();
    }
    ctx.translate(px, py); ctx.rotate(a); ctx.scale(1, p.face); ctx.translate(R * .68, 0); ctx.rotate(Math.PI / 4);
    ctx.drawImage(ICON.void_scythe, -T * 1.2, -T * 1.2, T * 2.4, T * 2.4);
  }
  ctx.restore();
}
function vgHud(y) {      // scythe cooldown bar
  const s = inv[p.sel];
  if (s && ITEMS[s.k].compass) compassHud();
  if (!s || !ITEMS[s.k].scythe || !(p.scytheCd > 0)) return;
  ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(cw / 2 - 42, y - 20, 84, 9);
  ctx.fillStyle = '#c060ff'; ctx.fillRect(cw / 2 - 40, y - 18, 80 * (1 - p.scytheCd / VG.cd), 5);
}

/* ===== Void Compass ===== */
defItem('void_compass', 'Void Compass', { compass: true, stack: 1, desc: 'Hold it to see the way to The Void. Right-click a creature to track it instead, or right-click nothing to go back.' });
const compassMob = () => mobs.find(m => m.tracked && !m.dead);      // a tracked creature never despawns
const mobName = m => BOSS[m.type] ? BOSS[m.type].name : ITEMS['spawn_' + m.type] ? ITEMS['spawn_' + m.type].name.replace(' Spawn Egg', '') : m.type[0].toUpperCase() + m.type.slice(1);
function compassPick() {      // anything under the cursor, however far
  const w = mouseWorld(), m = mobs.find(o => !o.dead && w.x >= o.x - .15 && w.x <= o.x + o.w + .15 && w.y >= o.y - .15 && w.y <= o.y + o.h + .15);
  if (!m) return false;
  for (const o of mobs) o.tracked = false;
  m.tracked = true; toast('Tracking ' + mobName(m), 1600); tone(700, .15, 'sine', .06, 1200);
  return true;
}
function compassReset() {
  const m = compassMob(); if (!m) return;
  m.tracked = false; toast('Tracking The Void', 1600); tone(500, .15, 'sine', .06, 250);
}

let compassPending = null;      // tracked creature from the save file
const compassSave = () => { const m = compassMob(); return m && m.type !== 'void' && m.type !== 'guardian' ? { type: m.type, x: m.x, y: m.y, hp: m.hp, alt: m.alt } : null; };
function compassRestore() {
  const c = compassPending; compassPending = null;
  if (!c || !MOBDEF[c.type]) return;
  spawnMob(c.type, c.x, c.y); Object.assign(mobs[mobs.length - 1], { hp: c.hp, alt: c.alt, tracked: true });
}

function vgCompassIcon(g, needle = true) {      // 32px: gold loop, mythril case with void gems, swirling dial
  const col = (x, y) => {
    const dx = x - 15.5, dy = y - 17.5, r = Math.hypot(dx, dy), lit = dx + dy < 0;
    if (r > 13) { const h = Math.hypot(dx, y - 4); return h < 3.8 && h > 1.6 ? (x < 16 ? '#fff3a6' : '#d8a028') : null; }
    if (r > 9.5) {
      if (Math.min(Math.abs(dx), Math.abs(dy)) < 1) return r > 11 ? '#c040ff' : '#ffd0ff';
      return r > 11.5 ? (lit ? '#8abcf0' : '#4c7cb6') : lit ? '#e8f6ff' : '#8abcf0';
    }
    if (r > 8.5) return '#14022a';
    if (needle) {
      if (r < 2) return r < 1 ? '#ffffff' : '#8a2be2';
      const t = (dx - dy) * .707, u = (dx + dy) * .707;
      if (Math.abs(u) < 2.6 * (1 - Math.abs(t) / 9)) return t > 0 ? (u < 0 ? '#ffd0ff' : '#ff58ff') : u < 0 ? '#e8e0f8' : '#9a90b8';
    }
    if (r > 6.5 && Math.abs(Math.abs(dx) - Math.abs(dy)) < 1) return '#9a6ad8';
    return Math.sin(Math.atan2(dy, dx) * 2 + r * .9) > .4 ? '#3a1062' : '#1c0630';
  };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const c = col(x, y) || ([col(x - 1, y), col(x + 1, y), col(x, y - 1), col(x, y + 1)].some(Boolean) && '#0a0212');
    if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  }
}

let compassFace = null;
function compassHud() {      // bottom-right dial with a live needle; the needle spins when there is nothing to find
  if (!compassFace) { compassFace = cv(32, 32); vgCompassIcon(compassFace.getContext('2d'), false); }
  const tracked = compassMob(), m = tracked || theVoid(), cx = cw - 74, cy = cw < 760 ? hbRect.top - 100 : ch - 74;
  let a = G.time * 4, name = 'The Void', dist = 'No signal';
  if (m) {
    const dx = m.x + m.w / 2 - p.x - p.w / 2, dy = m.y + m.h / 2 - p.y - p.h / 2;
    a = Math.atan2(dy, dx); name = mobName(m); dist = Math.round(Math.hypot(dx, dy)) + ' blocks';
  }
  ctx.save(); ctx.drawImage(compassFace, cx - 32, cy - 35, 64, 64);
  ctx.translate(cx, cy); ctx.rotate(a);
  Pg('#ff58ff', [[18, 0], [0, -5], [0, 5]]); Pg('#d8ccf0', [[-14, 0], [0, -5], [0, 5]]);
  ctx.fillStyle = '#14022a'; ctx.fillRect(-3, -3, 6, 6); ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2);
  ctx.restore(); ctx.save();
  ctx.font = 'bold 13px "Courier New", monospace'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#f0d8ff';
  for (const [text, y] of [[name, cy - 42], [dist, cy + 42]]) { ctx.strokeText(text, cx, y); ctx.fillText(text, cx, y); }
  if (tracked) {      // marker over the tracked creature
    const x = (m.x + m.w / 2) * T - Math.round(cam.x * T), y = m.y * T - Math.round(cam.y * T) - 12 + Math.sin(G.time * 6) * 3;
    Pg('#ff58ff', [[x, y - 7], [x + 5, y], [x, y + 7], [x - 5, y]]);
  }
  ctx.restore();
}

/* ===== Wood chests, saplings, milk, redrawn textures (blocks stay appended last for old saves) ===== */
const IS_CHEST = new Uint8Array(256), CHESTTEX = [], SAP = {};
const CHESTWOOD = [[B.CHEST, '#b57d36']];
IS_CHEST[B.CHEST] = 1;
for (const [w, name, col, planks] of [['spruce', 'Spruce', '#7a5434', 'spruce_planks'], ['jungle', 'Jungle', '#b9785a', 'jungle_planks'], ['swamp', 'Mangrove', '#8a4640', 'swamp_planks'],
  ['scorched', 'Scorched', '#4a3e42', 'scorched_planks'], ['palm', 'Palm', '#d8b878', 'palm_planks']]) {
  const key = w + '_chest';
  vgBlock(key, name + ' Chest', 'Put two side by side for a double chest.', { hard: 1.6, tool: 'axe', col });
  IS_CHEST[BLOCKS.length - 1] = 1; CHESTWOOD.push([BLOCKS.length - 1, col]);
  RECIPES.push({ out: key, n: 1, in: { [planks]: 8 }, st: 'table' });
}
for (const [w, name, col, soil, from, h] of [['spruce', 'Spruce', '#2c6a4c', ['SNOW_GRASS', 'GRASS', 'DIRT'], 'SPRUCE_LEAVES', 8],
  ['jungle', 'Jungle', '#2fa83a', ['JUNGLE_GRASS', 'GRASS', 'DIRT'], 'JUNGLE_LEAVES', 11], ['swamp', 'Mangrove', '#6a8a3a', ['SWAMP_GRASS', 'MUD', 'GRASS', 'DIRT'], 'SWAMP_LEAVES', 7]]) {
  vgBlock(w + '_sapling', name + ' Sapling', 'Plant it and give it light to grow. Bone meal speeds it up.', { hard: .05, solid: false, opaque: false, col });
  const id = BLOCKS.length - 1;
  SAP[id] = { w, col, h, soil: soil.map(k => B[k]), from: B[from] }; PLANT[id] = 1; DECO[id] = 2;
}
if (BLOCKS.length > 256) throw new Error('Too many blocks');

function growSap(x, y) {      // the sapling is at (x, y)
  const s = SAP[getB(x, y)], gy = y + 1;
  for (let i = 2; i <= s.h; i++) if (SOLID[getB(x, gy - i)]) return false;
  const soft = (a, b, id) => { if (!getB(a, b)) setB(a, b, id); };
  setB(x, y, 0);
  if (s.w === 'jungle') makeTree(x, gy, 7 + (rand() * 4 | 0), getB, setB, B.JUNGLE_LOG, B.JUNGLE_LEAVES);
  else if (s.w === 'swamp') makeSwampTree(x, gy, 5 + (rand() * 2 | 0), getB, setB);
  else {
    for (let i = 3; i <= 8; i++) { const r = i >= 7 ? 0 : i % 2 ? 2 : 1; for (let d = -r; d <= r; d++) soft(x + d, gy - i, B.SPRUCE_LEAVES); }
    for (let i = 1; i <= 6; i++) setB(x, gy - i, B.SPRUCE_LOG);
  }
  return true;
}

function chestPair(x, y) {      // a row of one wood pairs up from its left end; each half keeps its own 27 slots
  const id = getB(x, y); let l = x;
  while (getB(l - 1, y) === id) l--;
  l += (x - l) & ~1;
  return getB(l + 1, y) === id ? [l, l + 1] : [x];
}
const chestTex = (x, y, id) => { const c = chestPair(x, y); return CHESTTEX[id][c[1] === undefined ? 0 : c[0] === x ? 1 : 2]; };
function joinChests(parts) {      // one 54-slot view onto both halves
  const view = { length: 54 };
  for (let i = 0; i < 54; i++) Object.defineProperty(view, i, { get: () => parts[i / 27 | 0][i % 27], set: s => { parts[i / 27 | 0][i % 27] = s; } });
  return view;
}

defItem('milk_bucket', 'Bucket of Milk', { milk: true, stack: 1, desc: 'Use an empty bucket on a cow or mooshroom. Drink to cure harmful effects.' });
function useMilk(it) {
  if (!it) return false;
  if (inv[p.sel].k === 'bucket') {
    const m = mobAtMouse(); if (!m || !/cow|mooshroom/.test(m.type)) return false;
    inv[p.sel] = { k: 'milk_bucket', n: 1 }; SFX.splash();
  } else if (it.milk) {
    for (const id in p.fx) if (EFFECTS[id].bad) delete p.fx[id];
    p.food = Math.min(20, p.food + 3); inv[p.sel] = { k: 'bucket', n: 1 }; SFX.eat();
  } else return false;
  p.placeCd = .6; p.swing = 1; G.uiDirty = true; showItemName();
  return true;
}

function paint32(g, fn) {      // per-pixel art with an automatic dark outline
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const c = fn(x, y) || ([fn(x - 1, y), fn(x + 1, y), fn(x, y - 1), fn(x, y + 1)].some(Boolean) && '#0a0212');
    if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  }
}
const ART32 = {
  blockland_core(x, y) {
    const dx = x - 15.5, dy = y - 15.5, a = Math.abs(dx), b = Math.abs(dy), d = a + b, e = Math.max(a, b), lit = dx + dy < 0;
    if (e > 10 && a > 9 && b > 9) return e > 14 ? '#7a5410' : lit ? '#fff3a6' : '#d8a028';
    if (e > 13) return e > 15 ? '#0a0214' : lit ? '#8a4ac8' : '#3a1062';
    if (d < 4) return '#ffffff';
    if (d < 12) return Math.abs(d - 8) < .6 || a < .6 ? '#e8fff8' : dy < 0 ? (dx < 0 ? '#a8ffe4' : '#5cffc0') : dx < 0 ? '#2fd89a' : '#14906a';
    if (d < 14) return '#04120e';
    return a < 1 || b < 1 ? '#5cffc0' : (x + y) % 7 === 0 ? '#3a1062' : '#14022a';
  },
  void_teleporter(x, y) {
    const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), e = Math.max(Math.abs(dx), Math.abs(dy)), lit = dx + dy < 0;
    if (Math.abs(dx) > 10 && Math.abs(dy) > 10) return r > 19 ? '#7a28b0' : '#ff9aff';
    if (r > 14) return e > 14.5 ? (lit ? '#e8f6ff' : '#4c7cb6') : '#8abcf0';
    if (r > 12) return '#0a0214';
    if (r < 3) return '#ffffff';
    const s = Math.sin(Math.atan2(dy, dx) * 3 - r * .8);
    return r < 5 ? '#ffd0ff' : s > .6 ? '#e27aff' : s > 0 ? '#9a30d8' : s > -.6 ? '#4a1480' : '#1c0630';
  },
  voidite_reactor(x, y) {
    const dx = x - 15.5, a = Math.abs(dx), d = a * 1.6 + Math.abs(y - 15.5);
    if (y < 2 || y > 29) return a < 4 ? '#f4cc34' : null;
    if (y < 8 || y > 23) { if (a > 12) return null; return y === 7 || y === 24 ? '#f4cc34' : dx < -6 ? '#e8f6ff' : dx < 5 ? '#8abcf0' : '#4c7cb6'; }
    if (a > 12) return null;
    if (a > 9) return dx < 0 ? '#8abcf0' : '#4c7cb6';
    if (d < 4) return '#ffffff';
    if (d < 9) return dx < 0 ? '#ff9aff' : '#b838e8';
    if (Math.abs(a - 6 - Math.sin(y * 1.3) * 1.5) < .7) return '#d060ff';
    return dx < -6 ? '#5a2a92' : '#1c0630';
  },
  abyssal_core(x, y) {
    const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), t = Math.atan2(dy, dx), edge = 10 + 5.5 * Math.pow(Math.abs(Math.cos(t * 2)), 8);
    if (r > edge) return null;
    if (r < 2) return '#ffffff';
    if (r < 4.5) return '#ff9aff';
    if (r < 6.5) return '#a020d0';
    if (r < 8) return '#0a0212';
    if (Math.sin(t * 6 + r * .7) > .9) return '#e060ff';
    return dx + dy < -5 ? '#6a5c8c' : dx + dy < 5 ? '#423858' : '#282038';
  },
  knowledge_book(x, y) {
    if (x >= 20 && x <= 22 && y >= 27 && y <= 31 && !(y === 31 && x === 21)) return '#d82a4a';
    if (x < 5 || x > 27 || y < 2 || y > 28) return null;
    if (y > 25 && x > 8) return y === 28 ? '#3a0e52' : y === 27 ? '#c8c0a8' : '#f4f1e2';
    if (x > 24) return x === 27 ? '#3a0e52' : x === 26 ? '#c8c0a8' : '#f4f1e2';
    if (x < 9) return y % 7 === 3 ? '#f4cc34' : x === 5 ? '#6a2a8a' : '#3a0e52';
    if ((x < 12 || x > 21) && (y < 5 || y > 22)) return '#f4cc34';
    const a = Math.abs(x - 16.5), b = Math.abs(y - 13.5), d = a + b * 1.5;
    if (a < 1 && b < 2) return '#12001c';
    if (d < 4) return '#ff9aff';
    if (d < 6) return '#2a0848';
    if (d < 9) return '#f4cc34';
    return x === 9 || y === 2 ? '#8a3aa8' : '#5a1e7a';
  }
};
function palmSaplingArt(g) {
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  r(8, 30, 16, 2, '#d8c878'); r(11, 25, 10, 5, '#6a4420'); r(12, 25, 5, 2, '#a87a44');
  for (let y = 13; y < 26; y += 3) { r(14, y, 4, 3, '#9a7a4a'); r(14, y, 1, 3, '#c8a868'); r(14, y + 2, 4, 1, '#6a4a24'); }
  for (const [ex, ey, cx, cy] of [[1, 17, 5, 6], [31, 17, 27, 6], [4, 6, 11, 4], [28, 6, 21, 4], [17, 1, 14, 5]]) for (let t = 0; t <= 1; t += .07) {
    const q = 1 - t, x = Math.round(q * q * 16 + 2 * q * t * cx + t * t * ex), y = Math.round(q * q * 13 + 2 * q * t * cy + t * t * ey);
    r(x, y, 2, 4 - (t * 3 | 0), '#2f7a24'); r(x, y, 2, 1, '#8ad850'); r(x, y + 1, 2, 1, '#4fa83a');
  }
}
function chestArt(g, col, side) {      // side: 0 single, 1 left half, 2 right half
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, m = ARTX.mul;
  const x0 = side === 2 ? 0 : 1, w = (side === 1 ? 16 : 15) - x0;
  r(0, 0, 16, 16, m(col, .3)); r(x0, 1, w, 14, col);
  for (let x = 3; x < 16; x += 4) r(x, 1, 1, 14, m(col, .75));
  for (const [y, f] of [[1, 1.35], [6, .7], [7, .3], [8, 1.3], [14, .65]]) r(x0, y, w, 1, m(col, f));
  for (const x of [side !== 2 && 1, side !== 1 && 13]) if (x) { r(x, 1, 2, 14, '#8c9198'); r(x, 1, 1, 14, '#d0d5dc'); r(x, 7, 2, 1, '#4a4e56'); }
  const lx = [6, 14, 0][side], lw = side ? 2 : 4;
  r(lx, 5, lw, 5, '#d8a028'); r(lx, 5, lw, 1, '#fff3a6'); r(side ? (side === 1 ? 15 : 0) : 7, 7, side ? 1 : 2, 2, '#2a1c08');
}
function saplingArt(g, s) {
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, m = ARTX.mul;
  const trunk = { spruce: '#4a3526', jungle: '#6e5428', swamp: '#5a3d33' }[s.w];
  r(7, 8, 2, 8, trunk); r(5, 15, 6, 1, m(trunk, .7));
  if (s.w === 'spruce') for (const [y, w] of [[1, 2], [3, 4], [5, 6], [7, 4], [9, 8], [11, 10]]) { r(8 - w / 2, y, w, 2, s.col); r(8 - w / 2, y, w / 2, 1, m(s.col, 1.5)); }
  else for (const [x, y, w] of s.w === 'jungle' ? [[5, 1, 6], [1, 5, 6], [9, 6, 6], [2, 10, 5]] : [[3, 3, 10], [1, 6, 6], [9, 6, 6]]) { r(x, y, w, 3, s.col); r(x + 1, y - 1, w - 2, 1, s.col); r(x + 1, y, w - 3, 1, m(s.col, 1.45)); r(x, y + 2, w, 1, m(s.col, .65)); }
  if (s.w === 'swamp') { r(5, 12, 1, 3, trunk); r(10, 12, 1, 3, trunk); r(6, 11, 4, 1, trunk); }
}
const moreTextures = makeTextures;
makeTextures = function () {
  moreTextures();
  const tex = (n, fn) => { const c = cv(n, n); fn(c.getContext('2d')); return c; };
  for (const k of ['blockland_core', 'void_teleporter']) TEX[B[k.toUpperCase()]] = tex(32, g => paint32(g, ART32[k]));
  TEX[B.PALM_SAPLING] = tex(32, palmSaplingArt);
  for (const [id, col] of CHESTWOOD) { CHESTTEX[id] = [0, 1, 2].map(side => tex(16, g => chestArt(g, col, side))); TEX[id] = CHESTTEX[id][0]; }
  for (const id in SAP) TEX[id] = tex(16, g => saplingArt(g, SAP[id]));
};
const moreIcons = drawItemIcon;
drawItemIcon = function (g, k, it) {
  if (ART32[k]) paint32(g, ART32[k]);
  else if (k === 'milk_bucket') { moreIcons(g, 'bucket', it); g.fillStyle = '#ffffff'; g.fillRect(6, 10, 20, 2); g.fillRect(8, 12, 16, 2); g.fillStyle = '#d8dce8'; g.fillRect(18, 12, 6, 2); }
  else moreIcons(g, k, it);
};
