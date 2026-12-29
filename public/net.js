/* Blockland - net.js: the Global Server (multiplayer for up to 4).
   Load after void.js and before main.js. Single-player worlds never touch any of this (NET.on stays false).

   One player's browser is the HOST: it runs mobs, bosses, water, crops, TNT and dropped items for everyone.
   Each browser runs its own player, and sends block / chest changes to the others through the server.
   The game code was written for one player, `p`. While the host runs something aimed at another player,
   `p` is swapped for a stand-in of that player, and whatever happens to the stand-in is sent to them. */
'use strict';

const PROTO = 2;                // bumped when the world's size or format changes: everyone must run the same one
const NET_HZ = 12;              // messages per second while others are online (4 when alone)
const VOID_NEAR = 20;           // a player within this many blocks of the Void's edge is "near" it
const SEEN_BRIGHT = .1;         // darker than this (0 black, 1 full light) and a player's name stays hidden
const TUNICS = [null, ['#3a62c0', '#e8b838'], ['#8a4ab0', '#48b8a0'], ['#c06a2a', '#3a7ad0']];      // [tunic, scarf] per player slot
const ME = p;                   // the real player object of this browser
const CREATIVE_NAME = 'Flounder-alt';      // the only account that can use Creative on the server (Ctrl+Shift+C)

var NET = {
  on: false, host: false, ready: false, ws: null, id: null, slot: 0, peers: new Map(),
  dirty: new Set(), pending: new Map(), sent: new Map(), n: 0, seq: 0, ev: [], shadow: new Map(),
  name: '', creative: false, ctx: null, savedState: 'play', snap: null, acc: 0, idle: 0, snapT: 0, metaT: 0, lastS: '', lastMe: '', sleeping: null, queue: Promise.resolve(), fromNet: false, ai: null, aiT: 0,
  client() { return this.on && !this.host; },
  mark(i) { if (this.on && this.ready) this.dirty.add(i); }
};

/* ---------- players and stand-ins ---------- */
function newGhost() {
  return { x: 0, y: 0, w: .6, h: 1.8, vx: 0, vy: 0, face: 1, onGround: true, hitX: false, hp: 20, boat: null, fx: {}, chill: 0, god: 0, inv: 0, hurtT: 0, walk: 0, sel: 0, swing: 0, spinT: 0, fallFrom: 0, bowT: 0, mine: null, placeCd: 0 };
}
function startBlocklandAI() {
  if (NET.ai) return;
  const ghost = newGhost(); ghost.x = clamp(spawnPt.x + 4, 2, W - 3); ghost.y = spawnPt.y; ghost.face = 1; ghost.god = 999;
  Object.assign(ghost, { hp: 20, food: 20, sat: 5, exh: 0, air: 10, atk: 0, regen: 0, starve: 0, lavaT: 0, drownT: 0, exhSeen: 0, jumpPrev: false, ladderCd: 0, burnT: 0, poisonT: 0, safeFall: true });
  NET.ai = { id: 'blocklandai', name: 'BlocklandAI', slot: 2, ghost, seen: true, dead: false, away: false, creative: false, armor: [], held: 'log', full: false, sleeping: false, trk: null, push: null, bot: true, direction: 1, jumpNext: false, wood: 0, mode: 'exploring', targetX: ghost.x, think: 0, built: false };
  NET.aiT = 1.5;
}
function updateBlocklandAI(dt) {
  if (!NET.host || !NET.ai || !world) return;
  const a = NET.ai, g = a.ghost;
  a.think -= dt;
  a.attackCd = Math.max(0, (a.attackCd || 0) - dt);
  a.recover = Math.max(0, (a.recover || 0) - dt);
  const gx = Math.floor(g.x + g.w / 2), gy = Math.floor(g.y + g.h);
  const night = dayf < .38;

  // Combat takes priority: BlocklandAI actively defends itself against nearby, non-Creative players.
  const enemies = [meActor, ...[...NET.peers.values()].filter(q => q.seen)]
    .filter(q => !q.dead && !q.away && !(q.me ? NET.creative : q.creative) && !safeBody(q.ghost));
  let enemy = null, enemyDist = Infinity;
  for (const q of enemies) {
    const d = gapTo({ x: g.x, y: g.y, w: g.w, h: g.h }, q);
    if (d < enemyDist && d < 22) { enemy = q; enemyDist = d; }
  }
  const mobTarget = !enemy ? mobs.filter(m => !m.dead && HOSTILE[m.type] && Math.hypot(m.x + m.w/2 - (g.x+g.w/2), m.y + m.h/2 - (g.y+g.h/2)) < 18).sort((x,y) => Math.hypot(x.x+x.w/2-g.x,x.y+x.h/2-g.y)-Math.hypot(y.x+y.w/2-g.x,y.y+y.h/2-g.y))[0] : null;
  if (mobTarget) {
    const mx = mobTarget.x + mobTarget.w/2, my = mobTarget.y + mobTarget.h/2;
    const md = Math.hypot(mx-(g.x+g.w/2),my-(g.y+g.h/2));
    a.targetId = 'mob:' + (mobTarget.nid || mobs.indexOf(mobTarget)); a.mode = 'fighting ' + mobTarget.type;
    a.targetX = mx - Math.sign(mx-(g.x+g.w/2) || 1) * (md < 3 ? 2 : .8);
    if (md < 3.1 && Math.abs(my-(g.y+g.h/2)) < 2.5 && a.attackCd <= 0 && losCells(g.x+g.w/2,g.y+g.h*.55,mx,my,Math.floor(mx),Math.floor(my))) {
      a.attackCd = .8; g.face = Math.sign(mx-(g.x+g.w/2)) || g.face; g.swing = 1;
      asActor(aiActor, () => damageMob(mobTarget, 4, g.face));
    }
  } else if (enemy) {
    const eg = enemy.ghost, ex = eg.x + eg.w / 2, ey = eg.y + eg.h / 2;
    const dxEnemy = ex - (g.x + g.w / 2), dyEnemy = ey - (g.y + g.h / 2);
    const visible = losCells(g.x + g.w / 2, g.y + g.h * .55, ex, ey, Math.floor(ex), Math.floor(ey));
    a.targetId = enemy.id;
    a.mode = g.hp <= 6 ? 'retreating from player' : enemyDist <= 2.25 && visible ? 'attacking player' : 'defending against player';
    if (g.hp <= 6) {
      a.targetX = clamp(g.x - Math.sign(dxEnemy || 1) * 9, 3, W - 4);
    } else {
      a.targetX = ex - Math.sign(dxEnemy || 1) * (enemyDist < 3 ? 3.2 : 1.0);
    }
    if (enemyDist <= 2.25 && Math.abs(dyEnemy) < 2.2 && visible && a.attackCd <= 0 && !safeBody(eg)) {
      const dir = Math.sign(dxEnemy) || g.face || 1;
      a.attackCd = 1.05;
      g.face = dir; g.swing = 1; a.mode = 'attacking player';
      const damage = 3 + (g.hp < 10 ? 1 : 0);
      if (enemy.me) {
        if (hurtPlayer(damage, 'blocklandai')) { p.vx += dir * 5.5; p.vy = Math.min(p.vy, -3.5); }
      } else {
        sendTo(enemy.id, { k: 'aihit', n: damage, dir, source: 'BlocklandAI' });
      }
    }
  } else {
    a.targetId = null;
    if (a.think <= 0) {
      a.think = 1.0;
      if (a.wood < 8) {
        let best = null, bd = 22;
        for (let x = Math.max(2, gx - 22); x <= Math.min(W - 3, gx + 22); x++) {
          for (let y = Math.max(2, gy - 3); y <= Math.min(H - 3, gy + 3); y++) {
            const id = getB(x, y), name = BLOCKS[id] && BLOCKS[id].name || '';
            if (!/log/i.test(name) || inSafe(x)) continue;
            const d = Math.hypot(x - gx, (y - gy) * 1.5);
            if (d < bd) { bd = d; best = { x, y }; }
          }
        }
        if (best) { a.targetX = best.x + .5; a.mode = 'gathering wood'; a.tree = best; }
        else { a.tree = null; a.mode = night && a.wood >= 4 ? 'building shelter' : 'exploring'; a.targetX = clamp(gx + (rand() < .5 ? -1 : 1) * (8 + rand() * 10), 3, W - 4); }
      } else if (night && a.wood >= 4 && !a.built) { a.mode = 'building shelter'; a.targetX = gx; }
      else { a.tree = null; a.mode = 'exploring'; a.targetX = clamp(gx + (rand() < .5 ? -1 : 1) * (10 + rand() * 18), 3, W - 4); }
    }
  }

  const dx = a.targetX - (g.x + g.w / 2);
  a.direction = Math.abs(dx) < .7 ? 0 : Math.sign(dx);
  const front = Math.floor(g.x + (a.direction > 0 ? g.w + .12 : -.12));
  const feet = Math.floor(g.y + g.h - .08);
  a.jumpNext = a.direction !== 0 && (solidAt(front, feet - 1) || solidAt(front, feet - 2)) && g.onGround;
  const oldP = p, oldState = G.state, oldK = Object.assign({}, K), oldL = mouse.l, oldR = mouse.r;
  p = g; G.state = 'play';
  for (const k in K) K[k] = false;
  K.left = a.direction < 0; K.right = a.direction > 0; K.jump = !!a.jumpNext;
  K.sprint = !!enemy && g.hp > 6;
  mouse.l = mouse.r = false;
  try { updatePlayer(dt); } finally {
    p = oldP; G.state = oldState;
    for (const k in K) K[k] = !!oldK[k];
    mouse.l = oldL; mouse.r = oldR;
  }
  g.walk += Math.abs(g.vx) * dt * 2.2;
  if (!enemy && a.tree && Math.abs(g.x + g.w / 2 - a.tree.x) < 2.8 && Math.abs(g.y - a.tree.y) < 5) {
    const id = getB(a.tree.x, a.tree.y), name = BLOCKS[id] && BLOCKS[id].name || '';
    if (/log/i.test(name) && !inSafe(a.tree.x)) { setB(a.tree.x, a.tree.y, 0); a.wood++; a.held = 'log'; g.swing = 1; a.tree = null; a.think = .2; }
    else { a.tree = null; a.think = .1; }
  }
  if (!enemy && night && a.wood >= 4 && !a.built && Math.abs(g.vx) < .5 && g.onGround) {
    const x = Math.floor(g.x + g.w / 2), y = Math.floor(g.y + g.h);
    if (!inSafe(x) && y > 4 && y < H - 4) {
      let placed = 0;
      for (let dx2 = -2; dx2 <= 2; dx2++) for (let dy2 = -1; dy2 >= -3; dy2--) {
        if (dx2 === 0 && dy2 === -1) continue;
        const bx = x + dx2, by = y + dy2;
        if (getB(bx, by) === 0 && placed < a.wood) { setB(bx, by, B.LOG); placed++; }
      }
      if (placed >= 4) { a.wood -= placed; a.built = true; a.mode = 'sheltering'; }
    }
  }
  if (g.hp <= 0 && !a.dead) { a.dead = true; a.respawnT = 5; a.mode = 'respawning'; }
  if (a.dead) { a.respawnT = Math.max(0, (a.respawnT || 5) - dt); if (a.respawnT <= 0) { a.dead = false; g.hp = 20; g.x = clamp(spawnPt.x + 4, 2, W - 3); g.y = spawnPt.y; g.vx = g.vy = 0; g.inv = 2; a.mode = 'returning'; } }
  if (g.x < 2 || g.x > W - 3) a.direction = -a.direction;
}

const meActor = { me: true, get id() { return NET.id; }, get ghost() { return ME; }, get dead() { return (NET.ctx ? NET.savedState : G.state) === 'dead'; } };
function actors() { return [meActor, ...[...NET.peers.values()].filter(a => a.seen)]; }
const aiActor = { bot: true, id: 'blocklandai', name: 'BlocklandAI', get ghost() { return NET.ai && NET.ai.ghost; }, get dead() { return !NET.ai || !!NET.ai.dead; }, away: false, creative: false };
const living = () => actors().filter(a => !a.dead && !a.away);      // away: their tab is hidden, so leave them be
const targets = () => [...living().filter(a => !(a.me ? NET.creative : a.creative)), ...(NET.ai && !NET.ai.dead ? [aiActor] : [])];      // include the AI as a mob target
const actorById = id => id === NET.id ? meActor : NET.peers.get(id);
const gapTo = (m, a) => Math.hypot(a.ghost.x + a.ghost.w / 2 - m.x - m.w / 2, a.ghost.y + a.ghost.h / 2 - m.y - m.h / 2);

function leaveActor() {
  const a = NET.ctx; if (!a) return;
  const g = p;
  if (a.bot) { p = ME; G.state = NET.savedState; G.creative = NET.creative; NET.ctx = null; return; }
  const s = NET.snap, d = a.push || (a.push = {});
  if (g.vx !== s.vx) d.dvx = (d.dvx || 0) + g.vx - s.vx;
  if (g.vy !== s.vy) d.vy = g.vy;
  if (g.x !== s.x || g.y !== s.y) { d.x = g.x; d.y = g.y; }
  if (g.chill > s.chill) d.chill = g.chill;
  if (s.boat && !g.boat) d.unboat = 1;
  p = ME; G.state = NET.savedState; G.creative = NET.creative; NET.ctx = null;
}
function enterActor(a) {
  leaveActor();
  if (!a || a.me) return;
  NET.savedState = G.state; NET.ctx = a; p = a.ghost; G.state = a.dead ? 'dead' : 'play'; G.creative = !!a.creative;
  NET.snap = { vx: p.vx, vy: p.vy, x: p.x, y: p.y, chill: p.chill, boat: p.boat };
}
function asActor(a, fn) {
  const before = NET.ctx;
  enterActor(a);
  try { return fn(); } finally { leaveActor(); enterActor(before); }
}
function eachPlayer(fn) {      // run fn once per living player (just once in a single-player world)
  if (!NET.on) return fn();
  for (const a of living()) asActor(a, fn);
}
function mobEnter(m) {         // host: which player is this mob dealing with?
  if (!NET.on) return;
  leaveActor();
  if (m.type === 'void') return;      // the Void picks its own targets (voidPick)
  const list = targets();
  let cur = list.find(a => a.id === m.aimId);
  if (cur && (m.carry > 0 || m.grab > 0)) { enterActor(cur); return; }      // carrying or death-rolling someone: stay on them
  let best = null, bd = Infinity;
  for (const a of list) { const d = gapTo(m, a); if (d < bd) { bd = d; best = a; } }
  if (cur && gapTo(m, cur) < bd + 3) best = cur;
  if (best) { m.aimId = best.id; enterActor(best); }
}
function voidPick(m) {         // the Void heads for the FARTHEST player, and attacks anyone near it on the way
  if (!NET.on) return { chase: null, attack: null };
  const list = targets(); if (!list.length) return { chase: meActor, attack: meActor };
  let far = list[0], near = list[0];
  for (const a of list) { if (gapTo(m, a) > gapTo(m, far)) far = a; if (gapTo(m, a) < gapTo(m, near)) near = a; }
  const cur = list.find(a => a.id === m.chaseId);
  if (cur && gapTo(m, cur) > gapTo(m, far) - 4) far = cur;      // don't flip-flop between two equally far players
  m.chaseId = far.id;
  return { chase: far, attack: gapTo(m, near) - m.w / 2 <= VOID_NEAR ? near : far };
}
const nearestDist = x => !NET.on ? Math.abs(x - p.x) : Math.min(...actors().map(a => Math.abs(x - a.ghost.x)));

/* ---------- events between players ---------- */
const sendTo = (to, ev) => { NET.ev.push(Object.assign(ev, { to })); };
function toHost(ev) { if (NET.host) hostEvent(ev, meActor); else sendTo('h', ev); }
function giveItem(k, n) {
  const left = addItem(k, n);
  if (left > 0) dropItem(k, left, p.x + p.w / 2, p.y + .5);
  if (left < n) SFX.pickup();
}
function netGive(id, k, n) { const a = actorById(id) || meActor; if (a.me) asActor(meActor, () => giveItem(k, n)); else sendTo(a.id, { k: 'give', item: k, n }); }
function netToast(msg, ms) {      // called by toast(): messages raised while acting for another player belong to them
  if (NET.on && NET.host && /^(The Void grows|The Void Guardian|Phase 5)/.test(msg)) { sendTo('all', { k: 'toast', msg, ms }); return false; }
  if (!NET.ctx) return false;
  if (/Void|defeated|Yeti|imp's/.test(msg)) { sendTo('all', { k: 'toast', msg, ms }); return false; }
  sendTo(NET.ctx.id, { k: 'toast', msg, ms }); return true;
}

function hostEvent(e, from) {      // requests only the host can carry out
  if (e.k === 'hit') {
    const m = mobs.find(o => o.nid === e.nid && !o.dead); if (!m) return;
    m.aimId = from.id;
    asActor(from, () => damageMob(m, e.dmg, e.dir, e.env));
  } else if (e.k === 'drop') {
    dropItem(e.item, e.n, e.x, e.y, e.vx === null ? undefined : e.vx, e.vy === null ? undefined : e.vy, e.delay === null ? undefined : e.delay);
  } else if (e.k === 'take') {
    const i = items.findIndex(o => o.nid === e.nid); if (i < 0 || items[i].delay > 0) return;
    const [it] = items.splice(i, 1);
    netGive(from.id, it.k, it.n);
  } else if (e.k === 'spawn' && MOBDEF[e.type]) {
    spawnMob(e.type, e.x, e.y);
    const m = mobs[mobs.length - 1]; m.aimId = from.id; if (BOSS[e.type]) m.anger = 60;
  } else if (e.k === 'tnt') spawnTNT(e.x, e.y, e.fuse);
  else if (e.k === 'void') {
    if (theVoid()) return;
    asActor(from, () => addVoid(clamp(p.x + p.face * 10, 4, W - 4), Math.max(4, p.y - 7)));
    sendTo('all', { k: 'toast', msg: 'The Void has awakened...', ms: 3000 }); toast('The Void has awakened...', 3000);
  } else if (e.k === 'respawn') {
    for (let i = mobs.length - 1; i >= 0; i--) { const m = mobs[i]; if (!m.tracked && m.type !== 'void' && m.type !== 'guardian' && (HOSTILE[m.type] || BOSS[m.type]) && Math.abs(m.x - e.x) < 40) mobs.splice(i, 1); }
  }
}
function handleEvent(e, from) {
  if (e.to === 'h') { if (NET.host) hostEvent(e, from); return; }
  if (e.to !== NET.id && e.to !== 'all') return;
  if (e.k === 'hurt') hurtPlayer(e.n, e.cause, e.force);
  else if (e.k === 'mobhit') mobHit(e.n, e.cause, e.src, e.force);
  else if (e.k === 'pvp') pvpHurt(e.n, e.dir, from);
  else if (e.k === 'aihit') { if (!safeBody(p) && hurtPlayer(e.n, 'blocklandai')) { p.vx += e.dir * 5.5; p.vy = Math.min(p.vy, -3.5); } }
  else if (e.k === 'chat') chatLine(from.name + ': ' + String(e.text).slice(0, 120));
  else if (e.k === 'death') chatLine(from.name + ' ' + String(e.how).slice(0, 80), 'death');
  else if (e.k === 'push') {
    if (G.state !== 'play') return;
    if (e.unboat) p.boat = null;
    if (e.x !== undefined) { p.x = e.x; p.y = e.y; p.vx = p.vy = 0; p.fallFrom = p.y; }
    if (e.dvx) p.vx += clamp(e.dvx, -16, 16);
    if (e.vy !== undefined) p.vy = e.vy;
    if (e.chill) p.chill = e.chill;
  } else if (e.k === 'ram') { if (p.boat) ramBoat({ type: e.type }, e.hits, e.dmg, e.cause); }
  else if (e.k === 'give') giveItem(e.item, e.n);
  else if (e.k === 'toast') toast(e.msg, e.ms);
  else if (e.k === 'boom') { SFX.boom(); for (let i = 0; i < 40; i++) addPart(e.x + (rand() - .5) * e.r, e.y + (rand() - .5) * e.r, (rand() - .5) * 10, (rand() - .5) * 10 - 2, rand() < .5 ? '#777' : '#ffb040', .7 + rand() * .6, .2 + rand() * .2); }
  else if (e.k === 'claim') { const i = boats.findIndex(b => b.bid === e.bid && !b.g); if (i >= 0) { if (p.boat === boats[i]) p.boat = null; boats.splice(i, 1); } }
  else if (e.k === 'omni') { NET.fromNet = true; omniBlast(e.x, e.y); NET.fromNet = false; }
  else if (e.k === 'morning') morning();
}

/* ---------- safe zone around the world's spawn point (Global Server only) ----------
   No damage from other players or TNT, and only CREATIVE_NAME can build or break. Explosions, the Void, OmniTNT,
   Corrupted Void Blocks and flowing water or lava can't get at its blocks either. It reaches from the sky to bedrock. */
const SAFE_R = 20;      // blocks to each side of the spawn point
const safeLeft = () => Math.floor(spawnPt.x + .3) - SAFE_R;
const safeRight = () => safeLeft() + SAFE_R * 2 + 1;
const inSafe = x => NET.on && x >= safeLeft() && x < safeRight();
const safeBody = e => inSafe(e.x + e.w / 2);
const blockLocked = tx => inSafe(tx + .5) && NET.name !== CREATIVE_NAME;
const lockedToast = () => toast('Safe zone: you can\'t build or break here', 1400);
function drawSafeZone(ox, oy) {      // a dashed line down each edge
  if (!NET.on) return;
  ctx.save(); ctx.strokeStyle = 'rgba(120,255,160,.55)'; ctx.lineWidth = 2; ctx.setLineDash([8, 10]);
  for (const edge of [safeLeft(), safeRight()]) {
    const x = edge * T - ox; if (x < 0 || x > cw) continue;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke();
  }
  ctx.restore();
}

/* ---------- friendly fire: the attacker's screen decides what was hit, the victim's browser applies armor and damage ---------- */
const PVP_COOLDOWN = .65;      // a little longer than the .6 s of safety after a hit, so that every swing counts
const foes = () => NET.on ? [...NET.peers.values()].filter(a => a.seen && !a.dead && !a.away && !a.creative) : [];
const playerAtMouse = () => foes().find(a => aimedInReach(a.ghost)) || null;
function hitPlayer(a, dmg, dir) {
  const g = a.ghost;
  if (safeBody(p) || safeBody(g)) return;
  sendTo(a.id, { k: 'pvp', n: Math.max(1, Math.round(dmg)), dir });
  g.hurtT = .35; SFX.hit();
  for (let i = 0; i < 5; i++) addPart(g.x + g.w / 2, g.y + g.h / 2, (rand() - .5) * 4, -rand() * 3, '#c83030', .5, .1);
}
function pvpHurt(n, dir, from) {
  if (safeBody(p) || safeBody(from.ghost)) return;
  NET.killer = from.name;      // for the death messages
  if (!hurtPlayer(n, 'pvp') || G.state === 'dead') return;      // no damage (spawn protection, just hit, Creative), or it was fatal
  p.vx += dir * 6; p.vy = Math.min(p.vy, -4);
}

/* ---------- chat and death messages ---------- */
const CHAT_LINES = 10;      // how many messages stay on screen
function chatLine(text, kind) {
  const log = $('#chatlog'), el = document.createElement('div');
  el.textContent = text; el.className = kind || '';      // textContent: what people type is never treated as HTML
  log.appendChild(el);
  while (log.children.length > CHAT_LINES) log.firstChild.remove();
  setTimeout(() => el.classList.add('old'), 10000);      // fades, and comes back while you are typing
}
function openChat() {
  for (const k in K) K[k] = false;
  mouse.l = mouse.r = false;
  const box = $('#chatinput'); box.value = ''; box.classList.remove('hidden'); $('#chat').classList.add('open'); box.focus();
}
function closeChat() {
  const box = $('#chatinput'); if (box.classList.contains('hidden')) return;
  box.classList.add('hidden'); $('#chat').classList.remove('open'); box.blur();
}
function sendChat(typed) {
  const text = typed.trim().slice(0, 120); if (!text || !NET.on) return;
  chatLine(NET.name + ': ' + text); sendTo('all', { k: 'chat', text });
}
const isEnter = e => e.code === 'Enter' || e.code === 'NumpadEnter';
function netChatKey(e) {      // true if this key press opened the chat box
  if (!isEnter(e) || !NET.on || !NET.ready || G.state !== 'play' || G.invOpen || G.cine) return false;
  e.preventDefault();
  if (!e.repeat) openChat();
  return true;
}
$('#chatinput').addEventListener('keydown', e => {
  e.stopPropagation();      // typing must not move or use anything
  if (e.isComposing) return;
  if (isEnter(e)) { e.preventDefault(); sendChat(e.target.value); closeChat(); }
  else if (e.code === 'Escape') { e.preventDefault(); closeChat(); }
});
$('#chatinput').addEventListener('blur', closeChat);

const DEATH_NEWS = { spike: 'was impaled on a stalagmite', fall: 'fell from a high place', lava: 'tried to swim in lava', drowned: 'drowned', starved: 'starved to death',
  blocklandai: 'was attacked by BlocklandAI', zombie: 'was slain by a zombie', arrow: 'was shot by a skeleton', explosion: 'was blown up', spider: 'was bitten by a spider', vulture: 'was torn apart by the Vulture King', beetle: 'was rammed by a Scorched Beetle',
  alligator: 'was eaten by an alligator', shark: 'was eaten by a shark', yeti: 'was crushed by the Yeti', imp: 'was incinerated by a hellfire imp', mob: 'was slain by a monster', hazard: 'was scorched or pricked', magma: 'was scorched or pricked', burnt: 'burned to death', poison: 'succumbed to poison' };
const soloDie = die;
die = function (cause) {
  soloDie(cause);
  if (!NET.on) return;
  closeChat();
  const byPlayer = cause === 'pvp', byAI = cause === 'blocklandai';
  if (byPlayer) { const el = $('#deathmsg'); el.textContent = el.textContent.replace('You died', 'You were slain by ' + NET.killer); }
  else if (byAI) { const el = $('#deathmsg'); el.textContent = el.textContent.replace('You died', 'You were attacked by BlocklandAI'); }
  const how = byPlayer ? 'was slain by ' + NET.killer : DEATH_NEWS[cause] || 'died';
  chatLine(NET.name + ' ' + how, 'death'); sendTo('all', { k: 'death', how });
};

/* ---------- hooks into the game (single-player falls straight through) ---------- */
const soloHurt = hurtPlayer;
hurtPlayer = function (n, cause, force) {
  if (!NET.ctx) { const hit = soloHurt(n, cause, force); if (hit) NET.sleeping = null; return hit; }
  if (NET.ctx.dead) return false;
  sendTo(NET.ctx.id, { k: 'hurt', n, cause, force }); return true;
};
const soloMobHit = mobHit;
mobHit = function (n, cause, src, force) {
  if (!NET.ctx) return soloMobHit(n, cause, src, force);
  if (!NET.ctx.dead) sendTo(NET.ctx.id, { k: 'mobhit', n, cause, src, force });
};
const soloRam = ramBoat;
ramBoat = function (m, hits, dmg, cause) {
  if (!NET.ctx) return soloRam(m, hits, dmg, cause);
  sendTo(NET.ctx.id, { k: 'ram', hits, dmg, cause, type: m.type });
};
const soloDamage = damageMob;
damageMob = function (m, dmg, dir, env) {
  if (!NET.client()) { if (NET.on && !env) m.lastHit = NET.ctx ? NET.ctx.id : NET.id; return soloDamage(m, dmg, dir, env); }
  if (m.dead || !m.nid) return;
  m.hurt = .3; SFX.hit();
  for (let i = 0; i < 5; i++) addPart(m.x + m.w / 2, m.y + m.h / 2, (rand() - .5) * 4, -rand() * 3, MOBPART[m.type] || MOBDEF[m.type].c, .5, .1);
  toHost({ k: 'hit', nid: m.nid, dmg, dir, env });
};
const soloDrop = dropItem;
dropItem = function (k, n, x, y, vx, vy, delay) {
  if (!NET.client()) return soloDrop(k, n, x, y, vx, vy, delay);
  toHost({ k: 'drop', item: k, n, x, y, vx: vx === undefined ? null : vx, vy: vy === undefined ? null : vy, delay: delay === undefined ? null : delay });
};
const soloSpawn = spawnMob;
spawnMob = function (type, x, y) {
  soloSpawn(type, x, y);      // on a guest this is only a stand-in until the host's next update
  if (NET.client()) toHost({ k: 'spawn', type, x, y });
};
const soloTNT = spawnTNT;
spawnTNT = function (x, y, fuse) {
  if (!NET.client()) return soloTNT(x, y, fuse);
  SFX.hiss(); toHost({ k: 'tnt', x, y, fuse });
};
const soloSummon = summonVoid;
summonVoid = function () {
  if (!NET.client()) return soloSummon();
  if (theVoid()) { toast('The Void is already here', 1800); return; }
  consumeSel(); tone(60, 2, 'sawtooth', .15, 30); toHost({ k: 'void' });
};
const soloOmni = omniBlast;
omniBlast = function (x, y) {
  if (G.cine) return;
  if (NET.on && !NET.fromNet) sendTo('all', { k: 'omni', x, y });
  closeInv(); NET.sleeping = null;
  soloOmni(x, y);
};
const soloCrater = omniCrater;
omniCrater = function (x, y) { if (NET.client()) { p.safeFall = true; return; } soloCrater(x, y); if (NET.on) p.safeFall = true; };
const soloFinish = omniFinish;
omniFinish = function (c) { if (!NET.client()) soloFinish(c); };
const soloMount = mountBoat, soloBreakBoat = breakBoat;
const riderOf = b => [...NET.peers.values()].find(a => a.riding === b.bid);
function claimBoat(b) {      // boats belong to whoever last used them
  if (!b.g) return true;
  if (riderOf(b)) { toast('Someone is in that boat', 1400); return false; }
  sendTo(b.owner, { k: 'claim', bid: b.bid }); delete b.g; delete b.owner; return true;
}
mountBoat = function (b) { if (!NET.on || claimBoat(b)) soloMount(b); };
breakBoat = function (b) { if (!NET.on || claimBoat(b)) soloBreakBoat(b); };

function chestBusy(ids) { return NET.on && [...NET.peers.values()].some(a => a.chest && a.chest.some(i => ids.includes(i))); }

/* ---------- sleeping: night is skipped when everyone is in bed ---------- */
function lieDown() {
  NET.sleeping = { x: p.x, y: p.y };
  const n = 1 + [...NET.peers.values()].filter(a => a.sleeping).length;
  toast('Waiting for everyone to sleep (' + n + ' of ' + (NET.peers.size + 1) + ')', 2600);
}
function morning() {
  if (!NET.sleeping) return;
  NET.sleeping = null; p.hp = Math.min(maxHp(), p.hp + 4); G.fade = 1.2;
  toast('You slept until morning.', 2800);
}
function checkSleep() {
  const up = living(); if (!up.length || dayf > .5 || !up.every(a => a.me ? NET.sleeping : a.sleeping)) return;
  G.time = (Math.floor(G.time / DAY_LEN) + 1) * DAY_LEN + DAY_LEN * .03; computeDay();
  for (let i = mobs.length - 1; i >= 0; i--) if (HOSTILE[mobs[i].type] && !mobs[i].tracked) mobs.splice(i, 1);
  for (let i = 0; i < 30; i++) updatePlants();
  for (const a of NET.peers.values()) a.sleeping = false;
  sendTo('all', { k: 'morning' }); morning();
}

/* ---------- the multiplayer game step (the world never pauses) ---------- */
function mpItems(dt) {
  const host = NET.host;
  for (let i = items.length - 1; i >= 0; i--) {
    const e = items[i];
    const mx = p.x + p.w / 2 - e.x - .15, my = p.y + p.h / 2 - e.y - .15, md = Math.hypot(mx, my);
    if (!host) {
      e.delay -= dt; e.x += (e.netX - e.x) * Math.min(1, dt * 14); e.y += (e.netY - e.y) * Math.min(1, dt * 14);
      if (e.delay <= 0 && G.state === 'play' && md < .9 && canFit(e.k) && !(e.asked > performance.now() - 1000)) { e.asked = performance.now(); toHost({ k: 'take', nid: e.nid }); }
      continue;
    }
    e.age += dt; e.delay -= dt;
    let pull = null, d = 2.6;
    for (const a of living()) {
      if (a.me ? !canFit(e.k) : a.full) continue;
      const q = Math.hypot(a.ghost.x + a.ghost.w / 2 - e.x - .15, a.ghost.y + a.ghost.h / 2 - e.y - .15);
      if (q < d) { d = q; pull = a; }
    }
    if (e.delay <= 0 && pull) { const g = pull.ghost, dx = g.x + g.w / 2 - e.x - .15, dy = g.y + g.h / 2 - e.y - .15, l = Math.hypot(dx, dy) || 1; e.vx = dx / l * 7; e.vy = dy / l * 7 - 1; }
    else e.vy = Math.min(e.vy + 22 * dt, 20);
    e.vx *= e.onGround ? Math.pow(.02, dt) : Math.pow(.6, dt);
    moveEntity(e, dt);
    if (solidPoint(e.x + .15, e.y + .15)) { e.y -= .5; e.vy = -3; }
    if (getB(Math.floor(e.x + .15), Math.floor(e.y + .15)) === B.LAVA || e.age > 600 || e.y > H + 5) { items.splice(i, 1); continue; }
    if (e.delay <= 0 && G.state === 'play' && md < .9) {
      const left = addItem(e.k, e.n);
      if (left < e.n) { SFX.pickup(); if (left <= 0) items.splice(i, 1); else e.n = left; }
    }
  }
}
function glide(o, dt, far) {      // ease a mirrored thing towards where the host last had it
  if (o.netX === undefined) return;
  const k = Math.hypot(o.netX - o.x, o.netY - o.y) > far ? 1 : Math.min(1, dt * 14);
  o.x += (o.netX - o.x) * k; o.y += (o.netY - o.y) * k;
}
function mpUpdate(dt) {
  if (G.cine) { cineUpdate(dt); return; }
  G.time += dt; computeDay(); G.fade = Math.max(0, G.fade - dt * .7); G.creative = NET.creative;
  vgUpdate(dt);
  if (G.state === 'play') updatePlayer(dt);
  if (NET.sleeping && (G.state !== 'play' || Math.abs(p.x - NET.sleeping.x) > .3 || Math.abs(p.y - NET.sleeping.y) > .6)) NET.sleeping = null;
  if (G.chestIdx && G.chestIdx.some(i => !IS_CHEST[world[i]])) closeInv();
  updateBoats(dt);
  if (NET.host) {
    if (!NET.ai) startBlocklandAI(); updateBlocklandAI(dt);
    updateMobs(dt); updateSpawns(dt); updateFish(dt); updateArrows(dt); updateTnts(dt); mpItems(dt);
    G.fw += dt; if (G.fw >= .12) { G.fw = 0; processFluids(actW); }
    G.fl += dt; if (G.fl >= .55) { G.fl = 0; processFluids(actL); }
    G.plantT += dt; if (G.plantT >= 1) { G.plantT = 0; updatePlants(); }
    checkSleep();
  } else {
    for (const m of mobs) { const ox = m.x; glide(m, dt, 5); m.walk += Math.abs(m.x - ox) * 2.4; m.hurt -= dt; }
    updateArrows(dt); mpItems(dt);
    for (const t of tnts) t.fuse -= dt;
  }
  for (const a of NET.peers.values()) if (a.seen) { const g = a.ghost, ox = g.x; glide(g, dt, 6); g.walk += Math.abs(g.x - ox) * 2.2; g.swing = Math.max(0, g.swing - dt * 4); g.spinT = Math.max(0, g.spinT - dt); g.hurtT = Math.max(0, g.hurtT - dt); }
  if (NET.ai && !NET.host) { const g = NET.ai.ghost, ox = g.x; glide(g, dt, 6); g.walk += Math.abs(g.x - ox) * 2.2; g.swing = Math.max(0, g.swing - dt * 4); }
  for (const b of boats) if (b.g) glide(b, dt, 4);
  updateParts(dt);
  if (Math.abs(p.x - G.lightCx) > 300) G.lightDirty = true;
  G.lightT -= dt;
  if (G.lightDirty && !(G.lightT > 0)) { computeLight(); G.lightDirty = false; G.lightT = theVoid() ? .25 : .1; }
  updateCam(dt, false);
  G.stationT -= dt; if (G.stationT <= 0) { G.stationT = .4; scanStations(); }
}

/* ---------- sending ---------- */
const round = (k, v) => k === 'guard' || k === 'netX' || k === 'netY' || k === 'tracked' || k === 'trail' ? undefined : typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v;
function myState() {
  const s = inv[p.sel];
  return {
    x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: p.face, og: p.onGround, swing: p.swing, hurtT: p.hurtT, spinT: p.spinT || 0, chill: p.chill || 0,
    cr: NET.creative, away: document.hidden, held: s ? s.k : null, armor: armor.map(a => a ? a.k : null), dead: G.state === 'dead', fx: Object.keys(p.fx), full: inv.every(x => x),
    boats: boats.filter(b => !b.g).map(b => ({ bid: b.bid || (b.bid = Math.random().toString(36).slice(2, 9)), x: b.x, y: b.y, vx: b.vx, face: b.face, wood: b.wood || 'oak', surf: b.surf })),
    riding: p.boat ? p.boat.bid : null, chest: G.chestIdx, sleeping: !!NET.sleeping, trk: (compassMob() || {}).nid || null,
    arrows: arrows.filter(a => !a.g && a.fromPlayer).map(a => ({ x: a.x, y: a.y, vx: a.vx, vy: a.vy, stuck: a.stuck }))
  };
}
const myData = () => ({ inv: inv, armor: armor, cursor: cursorStack, x: p.x, y: p.y, hp: p.hp, food: p.food, sat: p.sat, sel: p.sel, fx: p.fx, bed: G.bedSpawn, dead: G.state === 'dead' });
function hostState() {
  const others = actors().filter(a => !a.me), tracked = new Set(others.map(a => a.trk).filter(Boolean));
  for (const m of mobs) { if (!m.nid) m.nid = 1 + (Math.random() * 1e9 | 0); if (tracked.has(m.nid)) m.tracked = true; }
  for (const e of items) if (!e.nid) e.nid = 1 + (Math.random() * 1e9 | 0);
  const close = o => others.some(a => Math.abs(o.x - a.ghost.x) < 70 && Math.abs(o.y - a.ghost.y) < 55);
  return {
    time: G.time,
    mobs: mobs.filter(m => !m.dead && (BOSS[m.type] || tracked.has(m.nid) || close(m))),
    items: items.filter(close).map(e => ({ nid: e.nid, k: e.k, n: e.n, x: e.x, y: e.y, delay: e.delay })),
    arrows: arrows.filter(a => !a.g && !a.fromPlayer),
    tnts: tnts.map(t => ({ x: t.x, y: t.y, fuse: t.fuse })),
    ai: NET.ai ? { x: NET.ai.ghost.x, y: NET.ai.ghost.y, vx: NET.ai.ghost.vx, vy: NET.ai.ghost.vy, face: NET.ai.ghost.face, og: NET.ai.ghost.onGround, swing: NET.ai.ghost.swing, walk: NET.ai.ghost.walk, hp: NET.ai.ghost.hp, dead: NET.ai.dead, wood: NET.ai.wood, mode: NET.ai.mode, built: NET.ai.built } : null
  };
}
function chestChanges() {
  let out = null;
  for (const [k, c] of chests) { const s = JSON.stringify(c); if (NET.shadow.get(k) !== s) { NET.shadow.set(k, s); (out || (out = {}))[k] = c; } }
  for (const k of NET.shadow.keys()) if (!chests.has(k)) { NET.shadow.delete(k); (out || (out = {}))[k] = null; }
  return out;
}
const raw = s => { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(s); };
function flushNet(force) {
  if (!NET.ready || !NET.ws || NET.ws.readyState !== 1) return;
  const m = { t: 'tick' };
  for (const a of NET.peers.values()) if (a.push) { if (Object.keys(a.push).length) sendTo(a.id, Object.assign(a.push, { k: 'push' })); a.push = null; }
  if (NET.dirty.size) {
    m.ops = [];
    for (const i of NET.dirty) { m.ops.push([i, world[i], flv[i]]); NET.dirty.delete(i); if (m.ops.length >= 20000) break; }
  }
  const ch = chestChanges(); if (ch) m.ch = ch;
  if (m.ops || m.ch) {
    m.n = ++NET.n; m.gw = W;
    const cells = (m.ops || []).map(o => o[0]);
    for (const i of cells) NET.pending.set(i, (NET.pending.get(i) || 0) + 1);
    NET.sent.set(m.n, cells);
  }
  const me = JSON.stringify(myData()); if (me !== NET.lastMe) { NET.lastMe = me; m.me = JSON.parse(me); }
  if (NET.host && NET.peers.size) m.w = hostState();
  if (NET.host && (NET.metaT <= 0 || force)) { NET.metaT = 5; m.meta = { time: G.time, vd: voidSave(), boats: allBoats() }; }
  if (NET.ev.length) m.ev = NET.ev.splice(0);
  m.s = myState();
  const s = JSON.stringify(m.s, round), changed = s !== NET.lastS; NET.lastS = s;
  if (!changed && !m.ops && !m.ch && !m.me && !m.w && !m.meta && !m.ev && !force && NET.idle < 1) return;
  NET.idle = 0;
  raw(JSON.stringify(m, round));
}
const allBoats = () => boats.map(b => ({ x: b.x, y: b.y, f: b.face, r: 0, w: b.wood }));
async function sendSnapshot() {
  if (!NET.on || !NET.host || !world) return;
  flushNet(true);
  const data = worldData();
  Object.assign(data, { inv: new Array(36).fill(null), armor: [null, null, null, null], p: { x: spawnPt.x, y: spawnPt.y, hp: 20, food: 20, sat: 5, fx: {} }, bed: null, sel: 0, cr: false, uc: false, boats: allBoats() });
  const upTo = NET.seq, json = JSON.stringify(data);
  const gz = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const out = new Uint8Array(gz.length + 4); new DataView(out.buffer).setUint32(0, upTo); out.set(gz, 4);
  raw(out);
}
function netPump(dt) {      // called every frame
  if (!NET.ready) return;
  NET.acc += dt; NET.idle += dt; NET.metaT -= dt;
  const rate = NET.peers.size ? NET_HZ : 4;
  if (NET.acc >= 1 / rate) { NET.acc = 0; flushNet(); }
  if (NET.host) { NET.snapT += dt; if (NET.snapT > 120) { NET.snapT = 0; sendSnapshot(); } }      // the world is big: upload it rarely, changes are logged in between
}

/* ---------- receiving ---------- */
function applyCell(i, id, lv) {
  if (world[i] !== id) {
    const old = world[i];
    world[i] = id; vgTrack(i, id); if (PLANT[id]) plants.add(i);
    if (OPQ[old] !== OPQ[id] || LIGHTV[old] !== LIGHTV[id]) G.lightDirty = true;
  }
  flv[i] = lv; wake(i % W, (i / W) | 0);
}
function applyChests(ch) {
  for (const key in ch) {
    const k = +key, c = ch[key];
    if (!c) { chests.delete(k); NET.shadow.delete(k); continue; }
    const cur = chests.get(k);
    if (cur) cur.splice(0, 27, ...c); else chests.set(k, c);
    NET.shadow.set(k, JSON.stringify(c)); G.uiDirty = true;
  }
}
function applyPeer(a, s) {
  const g = a.ghost;
  if (!a.seen || Math.hypot(s.x - g.x, s.y - g.y) > 6) { g.x = s.x; g.y = s.y; }
  a.seen = true; g.netX = s.x; g.netY = s.y;
  Object.assign(g, { vx: s.vx, vy: s.vy, face: s.face, onGround: s.og, chill: s.chill, hurtT: s.hurtT, spinT: s.spinT, fallFrom: s.y });
  if (s.swing > g.swing || s.swing === 0) g.swing = s.swing;
  g.fx = {}; for (const k of s.fx) g.fx[k] = 1;
  a.creative = !!s.cr && a.name === CREATIVE_NAME;
  Object.assign(a, { away: s.away, held: s.held, armor: s.armor, dead: s.dead, full: s.full, riding: s.riding, chest: s.chest, sleeping: s.sleeping, trk: s.trk });
  // their boats and arrows
  const ids = new Set(s.boats.map(b => b.bid));
  for (let i = boats.length - 1; i >= 0; i--) if (boats[i].g && boats[i].owner === a.id && !ids.has(boats[i].bid)) boats.splice(i, 1);
  for (const o of s.boats) {
    let b = boats.find(x => x.bid === o.bid);
    if (b && !b.g) continue;      // I've taken this one over
    if (!b) { b = { x: o.x, y: o.y, w: BOATW, h: BOATH, vy: 0, onGround: false, hitX: false, bid: o.bid }; boats.push(b); }
    Object.assign(b, { g: true, owner: a.id, netX: o.x, netY: o.y, vx: o.vx, face: o.face, wood: o.wood, surf: o.surf });
  }
  g.boat = boats.find(b => b.bid === s.riding) || null;
  for (let i = arrows.length - 1; i >= 0; i--) if (arrows[i].g === a.id) arrows.splice(i, 1);
  for (const o of s.arrows) arrows.push(Object.assign(o, { g: a.id, fromPlayer: true, life: 1 }));
}
function applyWorld(w) {
  if (Math.abs(G.time - w.time) > .5) G.time = w.time;
  const old = new Map(mobs.map(m => [m.nid, m])), cineBoss = G.cine && G.cine.v;
  mobs.length = 0;
  for (const d of w.mobs) {
    let m = old.get(d.nid);
    if (!MOBDEF[d.type]) continue;
    if (!m) m = Object.assign({}, d);
    else if (m !== cineBoss) { const { x, y, walk } = m, tracked = m.tracked; Object.assign(m, d, { x, y, walk, tracked }); }
    if (m !== cineBoss) { m.netX = d.x; m.netY = d.y; }
    mobs.push(m);
  }
  if (cineBoss && !mobs.includes(cineBoss) && !G.cine.done) mobs.push(cineBoss);
  const had = new Map(items.map(e => [e.nid, e]));
  items.length = 0;
  for (const d of w.items) {
    const e = had.get(d.nid) || Object.assign({ w: .3, h: .3, vx: 0, vy: 0, age: 0 }, d);
    Object.assign(e, { k: d.k, n: d.n, delay: d.delay, netX: d.x, netY: d.y }); items.push(e);
  }
  for (let i = arrows.length - 1; i >= 0; i--) if (arrows[i].g === 'host') arrows.splice(i, 1);
  for (const a of w.arrows) arrows.push(Object.assign(a, { g: 'host' }));
  tnts.length = 0; for (const t of w.tnts) tnts.push(Object.assign({ w: .9, h: .9, vx: 0, vy: 0 }, t));
  if (w.ai) { if (!NET.ai) startBlocklandAI(); const g = NET.ai.ghost; Object.assign(g, { netX: w.ai.x, netY: w.ai.y, vx: w.ai.vx, vy: w.ai.vy, face: w.ai.face, onGround: w.ai.og, swing: w.ai.swing, walk: w.ai.walk }); if (NET.host) { g.x = w.ai.x; g.y = w.ai.y; delete g.netX; delete g.netY; } NET.ai.wood = w.ai.wood || 0; NET.ai.mode = w.ai.mode || 'exploring'; NET.ai.built = !!w.ai.built; NET.ai.ghost.hp = w.ai.hp === undefined ? NET.ai.ghost.hp : w.ai.hp; NET.ai.dead = !!w.ai.dead; }
  else if (!NET.host) NET.ai = null;
}
function becomeHost() {      // take over running the world
  if (NET.host) return;
  NET.host = true; NET.metaT = 0; NET.snapT = 110;
  if (!NET.ready || !world) return;
  for (const m of mobs) { if (m.netX !== undefined) { m.x = m.netX; m.y = m.netY; delete m.netX; delete m.netY; } m.fallFrom = m.y; }
  for (const e of items) { if (e.netX !== undefined) { e.x = e.netX; e.y = e.netY; } Object.assign(e, { onGround: false, hitX: false }); }
  for (const t of tnts) Object.assign(t, { onGround: false, hitX: false });
  for (let i = arrows.length - 1; i >= 0; i--) if (arrows[i].g === 'host') delete arrows[i].g;
  const v = theVoid(); if (v) v.guard = mobs.find(m => m.type === 'guardian' && !m.dead);
  voidPending = compassPending = null;
  for (let i = 0; i < W * H; i++) {      // get water and lava flowing again
    const id = world[i]; if (!FLUID[id]) continue;
    const x = i % W, y = (i / W) | 0;
    if ((x > 0 && !world[i - 1]) || (x < W - 1 && !world[i + 1]) || (y < H - 1 && !world[i + W])) (id === B.WATER ? actW : actL).add(i);
  }
  if (mobs.filter(m => !HOSTILE[m.type] && !BOSS[m.type]).length < 200) {      // restock animals away from players
    for (let i = 0; i < 160 * WORLD_SCALE; i++) { const x = 6 + (rand() * (W - 12) | 0); if (nearestDist(x) > 60) spawnFauna(x); }
  }
}
function removePeer(id) {
  const a = NET.peers.get(id); if (!a) return;
  NET.peers.delete(id);
  for (let i = arrows.length - 1; i >= 0; i--) if (arrows[i].g === id) arrows.splice(i, 1);
  for (const b of boats) if (b.owner === id) { if (NET.host) { delete b.g; delete b.owner; b.vy = 0; } else b.owner = null; }
  toast(a.name + ' left', 2200);
}
const addPeer = d => NET.peers.set(d.id, { id: d.id, name: d.name, slot: d.slot, ghost: newGhost(), seen: false, armor: [], fx: {} });

function receive(m) {
  if (m.t === 'p') {
    const a = NET.peers.get(m.id);
    if (m.seq) NET.seq = m.seq;
    if (!NET.ready) return;
    if (m.ops) for (const [i, id, lv] of m.ops) if (!NET.pending.get(i)) applyCell(i, id, lv);      // my own newer change to a cell wins
    if (m.ch) applyChests(m.ch);
    if (a && m.s) applyPeer(a, m.s);
    if (m.w && NET.client()) applyWorld(m.w);
    if (m.ev && a) for (const e of m.ev) handleEvent(e, a);
  } else if (m.t === 'ack') {
    NET.seq = m.seq;
    for (const i of NET.sent.get(m.n) || []) { const c = NET.pending.get(i) - 1; if (c > 0) NET.pending.set(i, c); else NET.pending.delete(i); }
    NET.sent.delete(m.n);
  } else if (m.t === 'join') { addPeer(m); toast(m.name + ' joined', 2200); }
  else if (m.t === 'leave') removePeer(m.id);
  else if (m.t === 'host') { if (m.id === NET.id) becomeHost(); else NET.host = false; }
}

/* ---------- joining and leaving ---------- */
function resetNet() {
  NET.on = NET.host = NET.ready = false; NET.ai = null; NET.aiT = 0; delete ME.tunic; NET.peers.clear(); NET.dirty.clear(); NET.pending.clear(); NET.sent.clear(); NET.shadow.clear();
  Object.assign(NET, { name: '', creative: false, n: 0, seq: 0, ev: [], ctx: null, acc: 0, idle: 0, snapT: 0, metaT: 0, lastS: '', lastMe: '', sleeping: null, queue: Promise.resolve() });
  p = ME; G.netMenu = false;
  closeChat(); $('#chatlog').textContent = '';
}
function netDisconnect() {
  if (!NET.ws) return;
  const ws = NET.ws; NET.ws = null;
  ws.onclose = ws.onmessage = ws.onerror = null;
  try { ws.close(1000); } catch (e) { /* already closed */ }
  resetNet(); G.creative = G.usedCreative = false; p.flying = false; boats.length = 0; p.boat = null; G.cine && (G.cine = null, cineHide(false));
}
function resetAllowanceTime() { const t = new Date(); t.setUTCHours(24, 0, 0, 0); return t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
function netLost(why) {
  netDisconnect(); world = null; resetSession(); $('#topinfo').textContent = ''; $('#death').classList.add('hidden'); $('#loading').classList.add('hidden'); loading = false;
  openMenu('start');
  toast(why || 'Couldn\'t reach the global server. If today\'s free limit is used up, it resets at ' + resetAllowanceTime() + '. Your own worlds still work.', 9000);
}
function startWorld(welcome, data, replay) {      // build the world on this screen and start playing
  resetSession(); clearEffects(); armor.fill(null); chests.clear(); arrows.length = tnts.length = boats.length = 0; p.boat = null;
  if (data) {
    if (!loadGame(data)) { netLost('Could not load the global world'); return; }
    if (replay.meta) { G.time = replay.meta.time; voidPending = replay.meta.vd || null; }
    for (const c of replay.log) {
      const ow = c.gw || OLD_W, at = i => ow === W ? i : ((i / ow) | 0) * W + i % ow;      // changes made before the world was widened
      if (c.ops) for (const [i, id, lv] of c.ops) applyCell(at(i), id, lv);
      if (c.ch) applyChests(Object.fromEntries(Object.entries(c.ch).map(([k, v]) => [at(+k), v])));
    }
    NET.seq = replay.seq;
    if (replay.meta && replay.meta.boats) { boats.length = 0; for (const o of replay.meta.boats) if (NET.host) boats.push({ x: o.x, y: o.y, wood: o.w || 'oak', w: BOATW, h: BOATH, vx: 0, vy: 0, face: o.f || 1, onGround: false, hitX: false, surf: null }); }
    else if (!NET.host) boats.length = 0;
  } else newWorld();
  G.creative = G.usedCreative = false; p.flying = false; G.bedSpawn = null;
  for (const [k, c] of chests) NET.shadow.set(k, JSON.stringify(c));
  Object.assign(p, { x: spawnPt.x, y: spawnPt.y, vx: 0, vy: 0, hp: 20, food: 20, sat: 5, exh: 0, air: 10, inv: 5, god: 5, hurtT: 0, sel: 0, mine: null, face: 1, bowT: 0, chill: 0 });
  inv.fill(null);
  const me = welcome.me;
  if (me) {
    for (let i = 0; i < 36; i++) inv[i] = me.inv[i] && ITEMS[me.inv[i].k] ? me.inv[i] : null;
    for (let i = 0; i < 4; i++) armor[i] = me.armor[i] && ITEMS[me.armor[i].k] ? me.armor[i] : null;
    if (me.cursor && ITEMS[me.cursor.k]) addItem(me.cursor.k, me.cursor.n);
    G.bedSpawn = me.bed; p.sel = me.sel | 0;
    if (!me.dead) { Object.assign(p, { x: me.x, y: me.y, hp: me.hp, food: me.food, sat: me.sat }); for (const id in me.fx) if (EFFECTS[id]) p.fx[id] = me.fx[id]; }
    else { const h = homePoint(); p.x = h.x; p.y = h.y; }
  }
  p.fallFrom = p.y;
  if (!me) toast('Welcome to the Global Server! Walk out of the safe zone and punch a tree to get started.', 6000);
}
let login = null;      // { name, token }: kept so you stay signed in (the password is never stored)
function savedLogin() {
  try { const l = JSON.parse(localStorage.getItem('blockland_login')); if (l && l.name && l.token) return l; } catch (e) { /* storage unavailable */ }
  return login;
}
function saveLogin(name, token) { login = { name, token }; try { localStorage.setItem('blockland_login', JSON.stringify(login)); } catch (e) { /* storage unavailable */ } }
function forgetLogin() { login = null; try { localStorage.removeItem('blockland_login'); } catch (e) { /* storage unavailable */ } }
function netJoin(auth) {
  if (NET.ws || loading) return;
  if (!location.host) { toast('The Global Server only works from its web address, not from a file on your computer.', 6000); return; }
  ac(); $('#menu').classList.add('hidden'); resetSession(); resetNet(); worldId = null; world = null;
  loading = true; $('#loadtitle').textContent = 'GLOBAL SERVER'; $('#loadtext').textContent = 'Connecting...'; $('#loadfill').style.width = '20%'; $('#loading').classList.remove('hidden');
  let welcome = null, data = null, replay = null, refused = false;
  const ws = NET.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => ws.send(JSON.stringify(Object.assign({ t: 'hello', v: PROTO }, auth)));
  const handle = async d => {
    if (ws !== NET.ws) return;
    if (typeof d !== 'string') { data = await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); $('#loadtext').textContent = 'Building the world...'; $('#loadfill').style.width = '70%'; await nextPaint(); return; }
    const m = JSON.parse(d);
    if (m.t === 'refused') {
      refused = true;
      if (m.code === 'token') forgetLogin(); else if (m.token) saveLogin(m.name, m.token);
      netLost(m.why);
    } else if (m.t === 'welcome') {
      saveLogin(m.name, m.token);
      if (m.v !== PROTO) { refused = true; netLost('The server has not been updated yet. Upload src/server.js too.'); return; }
      welcome = m; NET.name = m.name; NET.id = m.id; NET.slot = m.slot; ME.tunic = TUNICS[m.slot]; NET.host = m.hostId === m.id;
      $('#loadtext').textContent = m.hasWorld ? 'Downloading the world...' : NET.host ? 'Creating the world...' : 'Waiting for the world to be created...'; $('#loadfill').style.width = '45%';
      await nextPaint();
    } else if (m.t === 'replay') replay = m;
    else if (m.t === 'ready') {
      NET.host = m.hostId === NET.id; NET.peers.clear(); for (const d2 of m.peers) addPeer(d2);
      NET.on = true;
      startWorld(welcome, data, replay); if (!NET.ws) return;
      if (NET.host) { spawnInitialMobs(); startBlocklandAI(); } else { mobs.length = 0; voidPending = compassPending = null; }
      lightWorld(); NET.ready = true;
      loading = false; $('#loading').classList.add('hidden'); resume();
      if (NET.host) sendSnapshot();
      if (document.hidden) raw(JSON.stringify({ t: 'vis', hidden: true }));
    } else receive(m);
  };
  ws.onmessage = e => { NET.queue = NET.queue.then(() => handle(e.data)).catch(err => { console.error(err); toast('Network error: ' + err.message, 6000); }); };
  ws.onclose = e => { if (ws === NET.ws && !refused) netLost(e.code === 4008 || e.code === 4002 ? e.reason : ''); };
  setTimeout(() => { if (ws === NET.ws && !NET.ready) netLost(); }, 45000);      // never sit on the loading screen for ever
}
function netSave() {      // used instead of the single-player save while on the server
  if (!NET.ready) return;
  flushNet(true);
  if (NET.host) sendSnapshot();
}
document.addEventListener('visibilitychange', () => { if (NET.on) { flushNet(true); raw(JSON.stringify({ t: 'vis', hidden: document.hidden })); } });

/* ---------- Creative for one account ---------- */
function netCreativeKey(e) {      // true if this key press was the Creative shortcut and was used
  if (!(e.ctrlKey && e.shiftKey && e.code === 'KeyC')) return false;
  if (!NET.on || !NET.ready || NET.name !== CREATIVE_NAME) return false;      // everyone else: the browser does its usual thing
  e.preventDefault();
  if (e.repeat || G.state !== 'play') return true;
  closeInv();
  NET.creative = G.creative = G.usedCreative = !NET.creative;
  if (!NET.creative) { p.flying = false; p.fallFrom = p.y; p.safeFall = true; }      // no fall damage for dropping out of flight
  G.uiDirty = true; flushNet(true);
  toast(NET.creative ? 'Creative on (F to fly)' : 'Creative off', 2000);
  return true;
}

/* ---------- menu entry and drawing ---------- */
function netMenuRow(list) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text || ''; return e; };
  const row = el('div', 'row'), label = el('span', '', 'Global Server'), btns = el('div', 'wbtns'), join = el('button', 'on', 'Join');
  const info = el('small', '', 'Up to 4 players, survival only'); label.appendChild(info);
  const form = el('div', 'row netform hidden'), saved = savedLogin();
  if (saved) {      // already signed in on this device
    const who = el('span', '', 'Signed in as ' + saved.name), play = el('button', 'on', 'Play'), out = el('button', '', 'Log out');
    play.onclick = () => netJoin({ mode: 'token', name: saved.name, token: saved.token });
    out.onclick = () => { forgetLogin(); renderWorlds(); $('#worldlist button').click(); };      // show the log in form again
    form.append(who, play, out);
  } else {
    const field = (hint, type) => { const i = el('input', ''); i.placeholder = hint; i.type = type; i.autocomplete = 'off'; return i; };
    const name = field('Username', 'text'), pass = field('Password', 'password'), again = field('Type password again', 'password');
    const login = el('button', 'on', 'Log in'), signup = el('button', '', 'Sign up');
    name.maxLength = 16; again.classList.add('hidden');
    try { name.value = localStorage.getItem('blockland_name') || ''; } catch (e) { /* storage unavailable */ }
    const submit = mode => {
      const n = name.value.trim(); if (!n) { name.focus(); return; }
      if (!pass.value) { pass.focus(); return; }
      if (mode === 'signup') {
        if (again.classList.contains('hidden')) { again.classList.remove('hidden'); again.focus(); toast('Type the password again, then press Sign up', 3500); return; }
        if (pass.value.length < 6) { toast('Use a password of at least 6 characters', 3000); return; }
        if (pass.value !== again.value) { toast('The passwords don\'t match', 3000); return; }
      }
      try { localStorage.setItem('blockland_name', n); } catch (e) { /* storage unavailable */ }
      netJoin({ mode, name: n, pass: pass.value });
    };
    login.onclick = () => { again.classList.add('hidden'); submit('login'); };
    signup.onclick = () => submit('signup');
    for (const i of [name, pass, again]) i.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Enter') submit(again.classList.contains('hidden') ? 'login' : 'signup'); });
    form.append(name, pass, again, login, signup);
  }
  join.onclick = () => {
    form.classList.toggle('hidden');
    fetch('status').then(r => r.json()).then(s => { info.textContent = s.online + ' of ' + s.max + ' online, survival only'; })
      .catch(() => { info.textContent = 'Unavailable right now. Your own worlds still work.'; });
  };
  btns.appendChild(join); row.append(label, btns);
  list.append(row, form);
}
function drawPeers(ox, oy) {
  if (!NET.on) return;
  const keep = armor.slice(), held = inv[ME.sel];
  for (const a of NET.peers.values()) {
    if (!a.seen || a.dead) continue;
    const g = a.ghost;
    for (let i = 0; i < 4; i++) armor[i] = a.armor[i] && ITEMS[a.armor[i]] ? { k: a.armor[i], n: 1 } : null;
    g.sel = ME.sel; inv[ME.sel] = a.held && ITEMS[a.held] ? { k: a.held, n: 1 } : null;
    g.tunic = TUNICS[a.slot];
    p = g; try { drawPlayer(ox, oy); } finally { p = ME; }
  }
  if (NET.ai && NET.ai.seen && !NET.ai.dead) { const g = NET.ai.ghost; for (let i = 0; i < 4; i++) armor[i] = null; g.sel = ME.sel; inv[ME.sel] = null; g.tunic = ['#2a9d8f', '#f4d35e']; p = g; try { drawPlayer(ox, oy); } finally { p = ME; } }
  for (let i = 0; i < 4; i++) armor[i] = keep[i];
  inv[ME.sel] = held;
}
function canSee(g, ox, oy) {      // is any part of this player on screen and not lost in the dark?
  const BRP = BR[G.bright], dm = BRP.dm0 + (1 - BRP.dm0) * dayf;
  for (const x of [g.x + .05, g.x + g.w - .05]) for (const y of [g.y + .2, g.y + g.h / 2, g.y + g.h - .2]) {
    const sx = x * T - ox, sy = y * T - oy;
    if (sx >= 0 && sx <= cw && sy >= 0 && sy <= ch && cellBright(Math.floor(x), Math.floor(y), BRP, dm) > SEEN_BRIGHT) return true;
  }
  return false;
}
function drawNames(ox, oy) {
  if (!NET.on) return;
  ctx.save(); ctx.font = 'bold 12px "Courier New", monospace'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
  for (const a of NET.peers.values()) {
    if (!a.seen || a.dead || !canSee(a.ghost, ox, oy)) continue;      // a name only shows while you can see its player
    const x = (a.ghost.x + a.ghost.w / 2) * T - ox, y = a.ghost.y * T - oy - T * .35;
    const tx = clamp(x, 70, cw - 70), ty = clamp(y, 60, ch - 120);      // kept clear of the screen edges and hotbar
    ctx.strokeText(a.name, tx, ty); ctx.fillStyle = a.sleeping ? '#9ad0ff' : '#ffffff'; ctx.fillText(a.name, tx, ty);
  }
  if (NET.ai && NET.ai.seen && canSee(NET.ai.ghost, ox, oy)) { const g = NET.ai.ghost, x = (g.x + g.w / 2) * T - ox, y = g.y * T - oy - T * .35; const tx = clamp(x, 70, cw - 70), ty = clamp(y, 60, ch - 120); const tag = 'BlocklandAI · ' + (NET.ai.mode || 'exploring') + ' · ' + (NET.ai.wood || 0) + ' wood'; ctx.strokeText(tag, tx, ty); ctx.fillStyle = '#7ee7d8'; ctx.fillText(tag, tx, ty); }
  ctx.restore();
}
