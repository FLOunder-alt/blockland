/* Blockland - main.js
   Rendering, UI and crafting, save / load, menu, input, main loop and boot.
   Classic script: shares one global scope with the other game scripts.
   Load order in index.html: assets.js, world.js, entities.js, main.js */
'use strict';

/* =====================================================================
   RENDERING
   ===================================================================== */
const STARS = []; { const r = mulberry32(99); for (let i = 0; i < 90; i++) STARS.push([r(), r() * .6, r() * 1.5 + .8]); }
const CLOUDS = []; { const r = mulberry32(77); for (let i = 0; i < 7; i++) CLOUDS.push({ x: r(), y: .05 + r() * .3, w: .1 + r() * .12, s: .002 + r() * .003 }); }
let lightCv = null, lightCtx = null, lightImg = null, hbRect = { left: 0, top: 0, width: 0 };

function drawSky(ox, oy) {
  const d = dayf;
  const S = BR[G.bright].sky, top = [lerp(S[0], 110, d), lerp(S[1], 175, d), lerp(S[2], 255, d)], bot = [lerp(S[3], 195, d), lerp(S[4], 226, d), lerp(S[5], 255, d)];
  const dusk = clamp(1 - Math.abs(sunH) * 3.2, 0, 1) * .55;
  bot[0] = lerp(bot[0], 255, dusk); bot[1] = lerp(bot[1], 140, dusk); bot[2] = lerp(bot[2], 80, dusk);
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, `rgb(${top[0] | 0},${top[1] | 0},${top[2] | 0})`); g.addColorStop(1, `rgb(${bot[0] | 0},${bot[1] | 0},${bot[2] | 0})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  if (d < .7) {
    ctx.fillStyle = '#fff';
    for (const s of STARS) { ctx.globalAlpha = (.7 - d) / .7 * .9; ctx.fillRect(s[0] * cw, s[1] * ch, s[2], s[2]); }
    ctx.globalAlpha = 1;
  }
  const a = phase * Math.PI * 2, sz = Math.max(44, T * 1.5);
  const sx = cw / 2 - Math.cos(a) * cw * .46, sy2 = ch * .5 - Math.sin(a) * ch * .45;
  const mx = cw / 2 + Math.cos(a) * cw * .46, my = ch * .5 + Math.sin(a) * ch * .45;
  ctx.fillStyle = 'rgba(255,230,120,.25)'; ctx.fillRect(sx - sz * .8, sy2 - sz * .8, sz * 1.6, sz * 1.6);
  ctx.fillStyle = '#ffe27a'; ctx.fillRect(sx - sz / 2, sy2 - sz / 2, sz, sz);
  ctx.fillStyle = '#e8ecf5'; ctx.fillRect(mx - sz * .4, my - sz * .4, sz * .8, sz * .8);
  ctx.fillStyle = '#b8bfd0'; ctx.fillRect(mx - sz * .2, my - sz * .15, sz * .18, sz * .18); ctx.fillRect(mx + sz * .05, my + sz * .08, sz * .14, sz * .14);
  // clouds
  ctx.fillStyle = `rgba(255,255,255,${.15 + d * .65})`;
  for (const c of CLOUDS) {
    const x = ((c.x + G.time * c.s) % 1.3 - .15) * cw - ox * .1, y = c.y * ch, w = c.w * cw;
    ctx.fillRect(x, y, w, w * .16); ctx.fillRect(x + w * .15, y - w * .1, w * .5, w * .12);
  }
  // distant hills
  const base = 41 * T - oy;
  const hills = (par, amp, freq, seedOff, col) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, ch);
    for (let x = 0; x <= cw + 16; x += 16) ctx.lineTo(x, base - vnoise1((x + ox * par) / T * freq, G.seed + seedOff) * amp * T + amp * T * .35);
    ctx.lineTo(cw + 16, ch); ctx.closePath(); ctx.fill();
  };
  const f = .25 + d * .75;
  hills(.25, 9, .06, 31, `rgb(${60 * f + 8 | 0},${100 * f + 10 | 0},${110 * f + 20 | 0})`);
  hills(.5, 6, .1, 57, `rgb(${40 * f + 6 | 0},${90 * f + 8 | 0},${70 * f + 14 | 0})`);
}

/* ---------- player ----------
   New player skin and worn armor. drawPlayer(ox, oy) draws on the same 16-pixels-per-block grid as the mobs
   (origin = centre of the feet, negative y is up, +x is the way the player faces); every equipped armor piece is
   a layer on top of the matching body part, styled per armor set (palettes: ASET in assets.js). */
(() => {
  const { mul, mix } = ARTX;
  const SKIN = { skin: '#f1c29c', skinD: '#d49a70', hair: '#3a2216', hairL: '#66402a', tunic: '#2f8f6a', cream: '#efe4c4', belt: '#4a2e18', gold: '#e8b838',
    pants: '#46506e', boot: '#5a3a22', bootL: '#80563a', scarf: '#c83a3a', pack: '#7a5230' };
  let HURT = false;
  const C = (c, f) => { if (f) c = mul(c, f); return HURT ? mix(c, '#ff3a3a', .5) : c; };
  const rc = (x, y, w, h, c, f) => { ctx.fillStyle = C(c, f); ctx.fillRect(x, y, w, h); };
  const bx = (x, y, w, h, c) => {               // box with a lit top edge and a shaded bottom edge
    rc(x, y, w, h, c);
    if (h >= 3 && w >= 2) { rc(x, y, w, 1, c, 1.22); rc(x, y + h - 1, w, 1, c, .7); }
  };
  const pal = slot => { const s = armor[slot]; if (!s) return null; const it = ITEMS[s.k]; return { a: ASET[it.set] || ASET.iron, set: it.set }; };
  const METAL = new Set(['copper', 'iron', 'gold']), GEM = new Set(['diamond', 'ruby']);

  // ----------------------------------------------------------- armor layers
  function helmet(t, tm) {
    const { a, set } = t;
    if (set === 'leather') {
      bx(-4.5, -30, 9, 4, a.b); rc(-4.5, -27, 3, 6, a.b); rc(-4.5, -27, 3, 1, a.d); bx(2, -28, 5, 1.6, a.d);
      for (let x = -3; x < 4; x += 2) rc(x, -29, 1, 1, a.t); rc(-4.5, -30, 9, 1, a.l);
    } else if (set === 'fur') {
      bx(-5, -31, 10, 6, a.b); rc(-5, -31, 10, 1.5, '#ffffff'); rc(-5.5, -27, 3, 5, a.b); rc(-5.5, -27, 1.2, 5, '#ffffff');
      for (let x = -5; x < 5; x += 2) { rc(x, -25.5, 1, 1.4, '#ffffff'); rc(x + 1, -25.5, 1, 1, a.d); }
      rc(3.6, -27, 1.8, 4.5, '#ffffff'); rc(-1, -33, 3, 2, '#ffffff'); rc(0, -33, 1, 1, a.d);
    } else {
      bx(-4.5, -30, 9, 4.5, a.b); rc(-4.5, -26, 3, 6, a.b); rc(-4.5, -26, 3, 1, a.d); rc(-4.5, -30, 9, 1, a.l); rc(-4.5, -25.5, 9, 1, a.d);
      rc(3, -26, 1.4, 4, a.d);                                                     // nose guard
      if (set === 'gold') { rc(-1, -32, 2, 2, a.l); rc(-1, -32, 2, 1, '#fff6c0'); rc(-4.5, -28, 9, 1, a.l); }
      else if (set === 'iron') { rc(-4.5, -28, 9, 1, a.d); rc(-3, -29, 1, 1, a.l); rc(1, -29, 1, 1, a.l); rc(-1, -31, 2, 1, a.d); }
      else if (set === 'copper') { rc(-4.5, -28, 9, 1, a.t); for (let x = -3; x < 4; x += 3) rc(x, -29, 1, 1, a.l); rc(-4.5, -26, 3, 1, a.t); }
      else if (set === 'gator') { rc(-4.5, -28, 9, 1, a.t); for (let x = -4; x < 3; x += 2.5) rc(x, -31.5, 1.4, 1.8, a.d); }
      else if (GEM.has(set)) { rc(0, -29, 3, 3, a.t); rc(0, -29, 1.5, 1.5, '#ffffff'); rc(1.5, -27.5, 1.5, 1.5, a.d); rc(-4.5, -28, 4, 1, a.l); }
      else if (set === 'mythril') { rc(-4.5, -28, 9, 1, a.t); rc(-8, -29, 4, 1, a.l); rc(-7, -28, 3, 1, a.l); rc(-6, -27, 2, 1, a.b); rc(0, -29.5, 2, 1.5, '#ffffff'); }
      else if (set === 'voidite') {
        rc(-3.5, -34, 1.2, 4, a.l); rc(-3.5, -34, 1.2, 1.2, a.t); rc(2.5, -36, 1.4, 6, a.l); rc(2.5, -36, 1.4, 1.2, a.t);
        rc(-4.5, -26, 9, 1.4, a.t, .45 + .35 * Math.sin(tm * 4)); rc(-4.5, -25.5, 9, .7, '#ffffff', .8);
      }
    }
  }
  function chestplate(t, tm) {
    const { a, set } = t;
    if (set === 'leather') {
      bx(-4.5, -21.5, 9, 10.5, a.b); rc(-4.5, -21.5, 9, 2, a.d); rc(-4.5, -12, 9, 1, a.d);
      for (let y = -19; y < -12; y += 2) { rc(0, y, 1, 1, a.t); rc(2, y, 1, 1, a.l); } rc(-4.5, -21.5, 9, 1, a.l);
    } else if (set === 'fur') {
      bx(-4.5, -21.5, 9, 10.5, a.b); rc(-5, -22.5, 10, 3, '#ffffff');
      for (let x = -5; x < 5; x += 2) { rc(x, -19.8, 1, 1.4, '#ffffff'); rc(x + 1, -19.8, 1, 1, a.d); }
      for (let x = -4.5; x < 4.5; x += 2) { rc(x, -12.4, 1, 1.6, '#ffffff'); rc(x + 1, -12, 1, 1.2, a.d); }
      rc(-1, -17, 4, 3, a.l); rc(-3, -16, 2, 1, a.d);
    } else {
      bx(-4.5, -21.5, 9, 10.5, a.b); rc(-4.5, -21.5, 9, 1, a.l); rc(-4.5, -21.5, 9, 2.5, a.b, 1.1); rc(-4.5, -12.2, 9, 1.4, a.d); rc(-4.5, -11.4, 9, .8, a.d, .7);
      if (METAL.has(set)) { rc(0, -19, 1, 7, a.l); rc(1, -19, 1, 7, a.d); for (const [x, y] of [[-3.5, -20], [2.8, -20], [-3.5, -13.5], [2.8, -13.5]]) rc(x, y, 1, 1, a.l); if (set === 'gold') rc(-3, -17, 6, 1, a.l); if (set === 'copper') { rc(-4.5, -20, 9, 1, a.t); rc(-4.5, -13, 9, 1, a.t); } }
      else if (set === 'gator') { for (let r = 0; r < 4; r++) for (let x = -3.5 + r % 2; x < 4; x += 2) rc(x, -19 + r * 1.8, 1, 1, a.d); }
      else if (GEM.has(set)) { rc(-1, -19, 4, 4, a.t); rc(-1, -19, 2, 2, '#ffffff'); rc(1, -17, 2, 2, a.d); rc(-3, -16, 1, 1, a.l); rc(3, -16, 1, 1, a.l); }
      else if (set === 'mythril') { rc(0, -20, 1, 8, a.t); rc(-3, -16, 7, 1, a.t); rc(-.5, -16.5, 2, 2, '#ffffff'); }
      else if (set === 'voidite') { rc(0, -20, 2, 8, a.t, .5 + .4 * Math.sin(tm * 4)); rc(-2.5, -17, 7, 2, a.t, .5 + .4 * Math.sin(tm * 4)); rc(.5, -16.5, 1, 1, '#ffffff'); }
    }
  }
  function pauldron(t, far, tm) {      // drawn in the arm's rotated frame, the shoulder is y = 0
    const { a, set } = t;
    if (set === 'leather') { bx(-2.5, -1, 5, 5, a.b); rc(-2.5, 3, 5, 1, a.t); }
    else if (set === 'fur') { rc(-3, -1.5, 6, 4, '#ffffff'); rc(-2.5, 2, 1, 1.5, '#ffffff'); rc(.5, 2, 1, 1.5, a.d); rc(1.5, 2, 1, 1, '#ffffff'); }
    else {
      bx(-3, -1.5, 6, 5, a.b); rc(-3, -1.5, 6, 1, a.l); rc(-3, 2, 6, 1.5, a.d);
      if (set === 'voidite') { rc(-1, -4.5, 1.4, 3.2, a.l); rc(-1, -4.5, 1.4, 1, a.t); rc(1, -3.3, 1, 2, a.l); }
      else if (GEM.has(set)) rc(-1, 0, 2, 2, a.t);
      else if (set === 'gold') rc(-1.5, -.5, 3, 1, '#fff6c0');
      else if (set === 'mythril') { rc(-1, -.5, 2, 1, a.t); rc(-3.5, 0, 1, 1.5, a.l); }
      else rc(-1.5, 0, 1, 1, a.l);
      if (set !== 'copper') rc(-2.4, 5.5, 4.8, 3, a.d);                                     // bracer
      else rc(-2.4, 5.5, 4.8, 2.4, a.b);
    }
  }
  function leggingsBody(t) {            // waist plate, drawn on the torso
    const { a, set } = t;
    if (set === 'fur') { rc(-4.5, -13.5, 9, 3, a.b); rc(-4.5, -13.5, 9, 1.4, '#ffffff'); }
    else { bx(-4.5, -13.5, 9, 3, a.b); rc(-4.5, -13.5, 9, 1, a.l); if (set === 'leather') { rc(0, -12.6, 2, 1.6, a.t); rc(.3, -12.6, 1.4, 1, '#d8a840'); } else rc(0, -13, 2, 2, a.d); }
  }
  function leggingsLeg(t, far) {        // drawn in the leg's rotated frame, the hip is y = 0
    const { a, set } = t, f = far ? .8 : 1;
    if (set === 'leather') { bx(-2.5, -.5, 5, 8.5, a.b); rc(-2.5, 7, 5, 1, a.t); rc(0, 2, 1, 1, a.t); rc(0, 4, 1, 1, a.t); rc(-2.5, -.5, 5, 1, a.l); }
    else if (set === 'fur') { rc(-2.7, -.5, 5.4, 8, a.b); rc(-2.7, -.5, 5.4, 1.5, '#ffffff'); rc(-2.7, 6.2, 5.4, 1.8, '#ffffff'); rc(-1.7, 8, 1, .8, '#ffffff'); rc(.3, 8, 1, .8, a.d); }
    else {
      bx(-2.5, -.5, 5, 8.5, a.b); rc(-2.5, -.5, 5, 1, a.l); rc(-2.5, 6.8, 5, 1.2, a.d);
      rc(-2, 3, 4, 2, a.l); rc(-2, 4.2, 4, .8, a.d);                                         // knee plate
      if (GEM.has(set)) { rc(-.5, .8, 2, 2, a.t); rc(-.5, .8, 1, 1, '#ffffff'); }
      else if (set === 'mythril') rc(0, 5, 1, 2, a.t);
      else if (set === 'voidite') { rc(0, .8, 1, 6, a.t, .55); rc(-1, 3.5, 3, 1, a.t, .55); }
      else if (set === 'gold') rc(-2.5, 1.4, 5, 1, '#fff6c0');
    }
  }
  function bootLayer(t, far) {          // drawn in the leg's rotated frame, the hip is y = 0 and the sole is y = 11
    const { a, set } = t;
    if (set === 'fur') {
      rc(-2.7, 6.5, 5.4, 4.5, a.b); rc(-2.7, 8.5, 6.4, 2.5, a.b); rc(-3, 6, 6, 2, '#ffffff'); rc(-2, 8, 1, .8, '#ffffff'); rc(0, 8, 1, .8, a.d); rc(-2.7, 10.4, 6.4, .6, a.d);
    } else {
      bx(-2.7, 6.5, 5.4, 4.5, a.b); rc(-2.7, 8.5, 6.4, 2.5, a.b); rc(-2.7, 10.4, 6.4, .7, a.d, .8); rc(-3, 6, 6, 1.6, a.l);
      rc(2.2, 8.7, 1.5, 1.7, a.l);                                                            // toe cap
      if (set === 'leather') { rc(-3, 6, 6, 1, a.d); rc(-1, 8, 1, 1, a.t); rc(0, 9, 1, 1, a.t); rc(-3, 7, 6, .6, a.t); }
      else if (GEM.has(set)) rc(-1, 7.8, 1.5, 1.5, a.t);
      else if (set === 'voidite') { rc(-2.7, 9.6, 6.4, .8, a.t, .6); rc(-1.4, 4.8, 1, 2, a.l); }
      else if (set === 'mythril') rc(-1, 8, 2, .8, a.t);
    }
  }

  // ----------------------------------------------------------- the player
  window.drawPlayer = function (ox, oy) {
    const e = p, tm = G.time, S = p.tunic ? Object.assign({}, SKIN, { tunic: p.tunic[0], scarf: p.tunic[1] }) : SKIN;
    HURT = p.hurtT > 0;
    const moving = Math.abs(e.vx) > .2 && e.onGround, sw = moving ? Math.sin(e.walk) * .8 : 0, bob = moving ? -Math.abs(Math.sin(e.walk)) * .9 : 0;
    const H = pal(0), Ch = pal(1), Lg = pal(2), Bt = pal(3);
    ctx.save();
    ctx.translate(Math.round((e.x + e.w / 2) * T - ox), Math.round((e.y + e.h) * T - oy));
    ctx.scale(T / 16 * e.face, T / 16);

    const leg = (x, a, far) => {
      ctx.save(); ctx.translate(x, -11); ctx.rotate(a);
      const f = far ? .78 : 1;
      rc(-2, 0, 4, 7.5, S.pants, f); rc(-2, 0, 1, 7.5, S.pants, f * 1.15); rc(-2, 3, 4, 1, S.pants, f * .86);
      rc(-2, 7, 4, 4, S.boot, f); rc(-2, 7, 4, 1.4, S.bootL, f); rc(-2, 9, 5.5, 2, S.boot, f); rc(-2, 10.4, 5.5, .6, S.boot, f * .6); rc(2.5, 9.2, 1, 1, S.bootL, f);
      if (Lg) leggingsLeg(Lg, far);
      if (Bt) bootLayer(Bt, far);
      ctx.restore();
    };
    const arm = (x, a, far) => {
      ctx.save(); ctx.translate(x, -19.5 + bob); ctx.rotate(a);
      const f = far ? .8 : 1;
      rc(-1.5, 0, 3, 11, S.skin, far ? .88 : 1); rc(-1.5, 0, 1, 11, S.skin, far ? .8 : 1.06);
      rc(-1.5, 0, 3, 5, S.tunic, f); rc(-1.5, 0, 1, 5, S.tunic, f * 1.2); rc(-1.5, 4.4, 3, 1.2, S.cream, f);
      rc(-1.5, 8, 3, 3, S.boot, f); rc(-1.5, 8, 3, 1, S.bootL, f);                          // fingerless glove
      if (Ch) pauldron(Ch, far, tm);
      if (!far) {
        const s = inv[p.sel];
        if (s && ICON[s.k] && !(p.spinT > 0 && ITEMS[s.k].scythe)) { ctx.translate(.3, 10); ctx.rotate(Math.PI * .25 + .15); ctx.drawImage(ICON[s.k], -4.5, -5.4, 9, 9); }
      }
      ctx.restore();
    };

    // backpack and scarf tail sit behind the body
    ctx.save(); ctx.translate(0, bob);
    rc(-8, -20, 4, 9, S.pack); rc(-8, -20, 4, 1.2, S.pack, 1.25); rc(-8, -12, 4, 1, S.pack, .65); rc(-8, -16.5, 4, 1, S.belt); rc(-7, -15.6, 1.4, 1.6, S.gold); rc(-8, -21.4, 3, 1.4, S.pack, .8); rc(-4.2, -19, 1, 6, S.belt);
    const wv = moving ? Math.sin(tm * 14 + e.x * 2) : Math.sin(tm * 2.2) * .5;
    rc(-4.5, -21.5, 4.6, 2.4, S.scarf); rc(-8.5 - wv * .4, -21, 4.2, 1.6, S.scarf, .86); rc(-11 - wv * .8, -20.2 + wv * .6, 3, 1.4, S.scarf, .72);
    ctx.restore();

    // far arm and far leg
    arm(-.5, p.swing > 0 ? 0 : -sw, true); leg(-1.2, sw, true);

    // torso
    ctx.save(); ctx.translate(0, bob);
    bx(-4, -21, 8, 10.5, S.tunic); rc(-4, -21, 8, 1.2, S.cream); rc(-4, -19.9, 8, .7, S.cream, .8); rc(0, -17.8, 3.2, 3, S.tunic, .84); rc(0, -17.8, 3.2, 1, S.tunic, .7);
    rc(-4, -13, 8, 2, S.belt); rc(-4, -13, 8, .7, S.belt, 1.4); rc(1, -13, 2.4, 2, S.gold); rc(1.6, -12.4, 1.2, .9, S.belt, .7); rc(-4, -11.2, 8, .8, S.tunic, .72);
    if (Lg) leggingsBody(Lg);
    if (Ch) chestplate(Ch, tm);
    ctx.restore();

    // near leg
    leg(1.2, -sw, false);

    // head
    ctx.save(); ctx.translate(0, bob);
    bx(-4, -29, 8, 8, S.skin);
    rc(-4, -22, 8, .8, S.skin, .9);
    rc(-4, -29.5, 8, 3.5, S.hair); rc(-4.4, -27, 3.4, 5.5, S.hair); rc(-4.4, -22.6, 2, 1, S.hair, .8); rc(1, -27, 3.4, 1.2, S.hair); rc(-1, -30.5, 3.4, 1.4, S.hair); rc(1, -31.4, 1, 1, S.hair);
    rc(-3, -29.5, 4, 1, S.hairL); rc(-4, -27.4, 1, 3, S.hairL, .9);
    rc(1, -25, 2.4, 2, '#ffffff'); rc(2.2, -25, 1.2, 2, '#2f6fd0'); rc(2.8, -24.6, .7, 1.2, '#101830'); rc(1, -25.9, 3, 1, S.hair, .8);
    rc(4, -24, 1, 1.4, S.skinD); rc(-2, -25, 1, 2, S.skinD); rc(2, -22.2, 2, .8, '#b0604a'); rc(3, -23.3, 1.4, .8, S.skin, 1.06);
    if (H) helmet(H, tm);
    ctx.restore();

    // near arm last, so the swing and the held item are always in front
    let ang;
    if (p.swing > 0) ang = -.5 - Math.sin((1 - p.swing) * Math.PI) * 1.4; else ang = sw;
    arm(.5, ang, false);

    ctx.restore();
    HURT = false;
  };
})();
/* ---------- mob art ----------
   Every mob is drawn on a 16-pixels-per-block grid. Origin = centre of the feet, negative y is up, +x is the way the mob faces. */
let MT = 0;                                   // 1 while the mob being drawn is flashing red from a hit
const _tc = new Map();
let PAL = null;                               // colour swaps for biome variants
function tc(c, f) {
  if (PAL && PAL[c]) c = PAL[c];
  f = f || 1; const key = c + f + MT; let v = _tc.get(key); if (v) return v;
  let r = Math.min(255, parseInt(c.slice(1, 3), 16) * f), g = Math.min(255, parseInt(c.slice(3, 5), 16) * f), b = Math.min(255, parseInt(c.slice(5, 7), 16) * f);
  if (MT) { r += (255 - r) * .45; g *= .5; b *= .5; }
  v = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; _tc.set(key, v); return v;
}
function R(x, y, w, h, c) { ctx.fillStyle = tc(c); ctx.fillRect(x, y, w, h); }
function Bx(x, y, w, h, c) {                  // rectangle with a lit top edge and a shaded bottom edge
  ctx.fillStyle = tc(c); ctx.fillRect(x, y, w, h);
  if (h >= 3 && w >= 2) { ctx.fillStyle = tc(c, 1.22); ctx.fillRect(x, y, w, 1); ctx.fillStyle = tc(c, .7); ctx.fillRect(x, y + h - 1, w, 1); }
}
function E(cx, cy, rx, ry, c) { ctx.fillStyle = tc(c); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); }
function Lb(x, y, w, l, a, c, hoof, stripe) {  // hinged leg
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); Bx(-w / 2, 0, w, l, c);
  if (stripe) for (let i = 2; i < l - 1; i += 3) R(-w / 2, i, w, 1, stripe);
  if (hoof) R(-w / 2, l - 1.5, w, 1.5, hoof);
  ctx.restore();
}
function Arm(x, y, a, c, sleeve, len, w, tip, stripe) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); Bx(-w / 2, 0, w, len, c);
  if (stripe) for (let i = 2; i < len - 1; i += 3) R(-w / 2, i, w, 1, stripe);
  if (sleeve && sleeve !== c) Bx(-w / 2, 0, w, Math.min(5, len - 2), sleeve);
  if (tip) Bx(-w / 2 - .5, len - 3, w + 1, 3, tip);
  ctx.restore();
}
function stride(e, f) { return Math.abs(e.vx) > .2 && e.onGround ? Math.sin(e.walk) * f : 0; }

function mZombie(e) {
  const sw = stride(e, .7), a = -Math.PI / 2 + Math.sin(e.walk * .5) * .07;
  const skin = '#5b9446', skinD = '#3f6a30', shirt = '#2c8fb4', shirtD = '#1d6a88';
  Arm(-1, -19, a - .1, '#4a7d38', '#1d6a88', 11, 3);
  Lb(-2, -11, 4, 11, sw, '#2a2a68', '#15152e');
  Bx(-4, -21, 8, 10, shirt);
  R(-4, -13, 8, 2, shirtD); R(-3, -11, 2, 1, shirtD); R(1, -11, 3, 1, shirtD);
  R(1, -18, 3, 3, skin); R(-3, -15, 2, 2, skinD);
  Lb(2, -11, 4, 11, -sw, '#3a3a8a', '#15152e');
  Arm(1, -19, a, skin, shirt, 11, 3);
  Bx(-4, -29, 8, 8, skin);
  R(-4, -29, 8, 2, skinD); R(-4, -27, 2, 3, skinD); R(-2, -25, 2, 1, skinD); R(1, -27, 4, 1, skinD);
  R(1, -26, 3, 2, '#100000'); R(2, -26, 1, 1, '#e02020'); R(4, -25, 1, 2, '#4a7a38');
  R(1, -23, 3, 1, '#1c3012'); R(2, -23, 1, 1, '#e8e8d0');
}
function mSkeleton(e) {
  const sw = stride(e, .6), bone = '#e6e6da', boneD = '#aeaea0';
  Arm(-1, -20, -Math.PI / 2 + .02, boneD, null, 10, 2);
  Lb(-1.5, -11, 3, 11, sw, boneD); Lb(1.5, -11, 3, 11, -sw, bone);
  R(-3, -13, 6, 2, bone);
  R(-3, -21, 6, 9, '#26262c');
  for (let i = 0; i < 3; i++) R(-3, -20 + i * 3, 6, 2, i % 2 ? boneD : bone);
  R(-1, -21, 2, 9, '#8c8c80');
  Arm(1, -20, -Math.PI / 2 + .1, bone, null, 10, 2);
  ctx.drawImage(ICON.bow, 4, -27, 16, 16);
  Bx(-4, -29, 8, 8, '#ececdf'); R(-4, -25, 1, 3, boneD);
  R(-3, -26, 3, 3, '#16161a'); R(1, -26, 3, 3, '#16161a'); R(2, -25, 1, 1, '#d02020'); R(-2, -25, 1, 1, '#d02020');
  R(0, -23, 1, 2, '#2a2a2a'); R(-3, -22, 7, 1, '#34343a'); R(-2, -22, 1, 1, '#ececdf'); R(0, -22, 1, 1, '#ececdf'); R(2, -22, 1, 1, '#ececdf');
}
function mCreeper(e) {
  const flash = e.fuse > 0 && Math.floor(G.time * 10) % 2 === 0, sw = stride(e, 1.4), sc = 1 + Math.min(.25, e.fuse * .18);
  const base = flash ? '#f6fff6' : '#4cae4a', dk = flash ? '#cde6cd' : '#2c8a2e', lt = flash ? '#ffffff' : '#74d06a', face = flash ? '#8a8a8a' : '#12261a';
  const spk = (x, y, w, h, s) => { R(x, y, w, h, base); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = hash2(i, j, s); if (v < .24) R(x + i, y + j, 1, 1, dk); else if (v > .84) R(x + i, y + j, 1, 1, lt); } };
  ctx.scale(sc, sc);
  spk(-4 + sw, -6, 4, 6, 3); spk(0 - sw, -6, 4, 6, 4);
  R(-4 + sw, -1, 4, 1, dk); R(0 - sw, -1, 4, 1, dk);
  spk(-4, -18, 8, 12, 1); R(-4, -7, 8, 1, dk);
  spk(-4, -26, 8, 8, 2);
  R(-3, -24, 2, 2, face); R(1, -24, 2, 2, face); R(-1, -22, 2, 1, face); R(-2, -21, 4, 2, face); R(-2, -19, 1, 1, face); R(1, -19, 1, 1, face);
}
function mSpider(e) {
  const mv = Math.abs(e.vx) > .2 || e.hitX, ph = e.walk * 1.4;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const far of [1, 0]) {
    ctx.strokeStyle = tc(far ? '#241a1c' : '#161012'); ctx.lineWidth = 1.4;
    for (let k = 0; k < 4; k++) {
      const dir = k - 1.5, s = mv ? Math.sin(ph + k * 1.7 + far * 3.1) * 1.3 : 0, ax = 1 + k * 1.6 + far * .8;
      const kx = ax + dir * 3 + s, ky = -9.5 - (k & 1) * 1.2, fx = ax + dir * 5.4 + s * 1.6;
      ctx.beginPath(); ctx.moveTo(ax, -4.5); ctx.lineTo(kx, ky); ctx.lineTo(fx, 0); ctx.stroke();
      R(kx - .7, ky - .7, 1.4, 1.4, '#4a383c');
    }
  }
  E(-5.5, -5.3, 5.6, 4.6, '#2e2426'); E(-6.2, -7.3, 3.2, 1.5, '#4a383c');
  R(-7.5, -8.5, 3, 1.6, '#b02a3c'); R(-6.5, -7, 1, 2, '#b02a3c'); R(-7.5, -5.4, 3, 1.6, '#b02a3c');
  E(2, -5, 3.4, 2.9, '#352a2c'); E(6.3, -5.2, 3.2, 3, '#3e3034');
  R(6, -7.2, 1, 1, '#ff3030'); R(8, -6.2, 1, 1, '#ff3030'); R(7, -5.2, 1, 1, '#ff6a6a');
  R(8.2, -3.8, .9, 1.8, '#e0d8c8'); R(6.6, -3.2, .8, 1.4, '#e0d8c8');
}
function mPig(e) {
  const sw = stride(e, .6), pk = '#f2a6ae', pkD = '#d98890';
  Lb(-6, -5, 3, 5, sw, '#c97a84', '#6a3a40'); Lb(3, -5, 3, 5, -sw, '#c97a84', '#6a3a40');
  Bx(-8, -12, 15, 8, pk);
  R(-5, -11, 4, 1, '#f9c8ce'); R(1, -9, 3, 2, '#e898a0'); R(-7, -9, 2, 2, '#e898a0');
  Lb(-3, -5, 3, 5, -sw, '#e59aa3', '#6a3a40'); Lb(6, -5, 3, 5, sw, '#e59aa3', '#6a3a40');
  Bx(5, -13, 6, 6, pk); Bx(9, -11, 3, 3, '#e8848f'); R(10, -10, 1, 1, '#7a3a44');
  R(7, -12, 2, 2, '#ffffff'); R(8, -12, 1, 2, '#202030');
  R(5, -15, 3, 2, '#e07f8a'); R(5, -14, 2, 1, pk);
  R(-9, -10, 1, 1, pkD); R(-10, -11, 1, 1, pkD); R(-10, -12, 1, 1, pkD); R(-9, -13, 1, 1, pkD);
}
function mChicken(e) {
  const sw = stride(e, 1.2);
  R(-1 + sw, -4, 1, 4, '#e8a020'); R(2 - sw, -4, 1, 4, '#c98a18'); R(-2 + sw, -1, 3, 1, '#f0b030'); R(1 - sw, -1, 3, 1, '#d89820');
  R(-7, -10, 2, 4, '#e4e4e4'); R(-6, -11, 2, 3, '#f4f4f4'); R(-8, -9, 2, 2, '#d8d8d8');
  E(-.5, -6, 5, 3.8, '#cfcfcf'); E(-.5, -6.6, 5, 3.6, '#f7f7f7');
  E(-1.5, -6.2, 3.2, 2.2, '#e2e2e2'); R(-4, -5, 5, 1, '#c8c8c8');
  Bx(2, -12, 4, 5, '#f7f7f7');
  R(3, -14, 2, 2, '#d82a2a'); R(4, -13, 1, 1, '#b01c1c'); R(6, -10, 2, 1, '#f0a020'); R(6, -9, 1, 2, '#d82a2a'); R(4.5, -11, 1, 1, '#111111');
}
function mCow(e) {
  const sw = stride(e, .5), br = '#6a4530', brD = '#4e3222', wh = '#efe9e0', pink = '#f0a8b0';
  Lb(-7, -6, 3, 6, sw, brD, '#1c1410'); Lb(5, -6, 3, 6, -sw, brD, '#1c1410');
  Bx(-9, -15, 15, 9, br); R(-8, -14, 4, 4, wh); R(-1, -12, 4, 5, wh); R(2, -15, 4, 2, wh); R(-6, -9, 2, 2, wh);
  Bx(-6, -6, 3, 2, pink); R(-5, -4, 1, 1, '#d88a94');
  Lb(-4.5, -6, 3, 6, -sw, br, '#1c1410'); Lb(3.5, -6, 3, 6, sw, br, '#1c1410');
  R(-10, -14, 1, 6, br); R(-10, -8, 2, 2, '#1c1410');
  Bx(5, -17, 6, 7, br); R(8, -16, 3, 6, wh); Bx(9, -12, 3, 3, pink); R(10.5, -11, 1, 1, '#a05a64');
  R(7, -15, 1, 1, '#111111'); R(5, -19, 1, 3, '#e8e0c8'); R(10, -19, 1, 3, '#e8e0c8');
  R(3, -16, 3, 2, brD); R(3, -15, 2, 1, '#e8a8a8');
}
function mSheep(e) {
  const sw = stride(e, .5), wl = '#f2f2ec', wd = '#cfcfc4';
  Lb(-5, -5, 2, 5, sw, '#4a4038', '#241e1a'); Lb(3, -5, 2, 5, -sw, '#4a4038', '#241e1a');
  E(-1.5, -9, 7.8, 5.6, wd); E(-1.5, -9.8, 7.8, 5.6, wl);
  E(-6, -11, 3.2, 3, wl); E(3.5, -12, 3, 3, wl); E(-2, -14, 3.6, 2.4, wl); E(2.5, -8.5, 3, 2.6, wl);
  ctx.strokeStyle = tc(wd); ctx.lineWidth = .8;
  for (const [x, y] of [[-5, -10], [-1, -12], [3, -10], [-3, -7], [1, -7], [-7, -8]]) { ctx.beginPath(); ctx.arc(x, y, 1.4, 0, 3.6); ctx.stroke(); }
  Lb(-2.5, -5, 2, 5, -sw, '#5a4e44', '#241e1a'); Lb(5.5, -5, 2, 5, sw, '#5a4e44', '#241e1a');
  Bx(5, -13, 5, 6, '#cdb394'); E(7.5, -14, 3.2, 1.8, wl); R(8, -11, 1, 1, '#222222'); R(9, -9, 1, 1, '#7a5a4a'); R(4, -11, 2, 1, '#a88a6c');
}
function mCamel(e) {
  const sw = stride(e, .45), c = '#c9a063', cD = '#9a7640', cL = '#dcb878';
  Lb(-5, -12, 3, 12, sw, cD, '#3a2c18'); Lb(6, -12, 3, 12, -sw, cD, '#3a2c18');
  Bx(-10, -20, 16, 9, c); R(-9, -12, 14, 1, cD);
  E(-4, -21.5, 3.8, 3, c); E(-4.5, -22.8, 2.2, 1.3, cL); R(-8, -18, 8, 1, cD);
  ctx.fillStyle = tc(c); ctx.beginPath(); ctx.moveTo(3, -17); ctx.lineTo(7.5, -17); ctx.lineTo(10, -26.5); ctx.lineTo(6.5, -26.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = tc(cD); ctx.beginPath(); ctx.moveTo(7.5, -17); ctx.lineTo(8.3, -17); ctx.lineTo(10.8, -26.5); ctx.lineTo(10, -26.5); ctx.closePath(); ctx.fill();
  Lb(-8, -12, 3, 12, -sw, c, '#3a2c18'); Lb(3, -12, 3, 12, sw, c, '#3a2c18');
  Bx(7, -30, 7, 4, c); Bx(11, -29, 4, 3, cL); R(14, -28, 1, 1, '#5a4020'); R(9, -29, 1, 1, '#111111'); R(7, -32, 2, 2, cD);
  R(-11, -19, 1, 6, cD); R(-12, -14, 2, 2, '#3a2c18');
}
function mFrog(e) {
  const g = '#4fbf3a', gD = '#2f8a28', gL = '#7edf5a', air = !e.onGround;
  if (air) { R(-8, -2, 5, 2, gD); R(-5, -4, 3, 2, gD); } else { R(-5, -3, 4, 3, gD); R(-6, -1, 3, 1, gD); }
  Bx(-4, -6, 9, 5, g); R(-3, -2, 7, 1, '#c8f0a0'); R(-2, -5, 1, 1, gD); R(0, -4, 1, 1, gD); R(2, -5, 1, 1, gD);
  R(2, -2, 2, 2, gD); R(3, -1, 3, 1, gD);
  Bx(-1, -9, 3, 3, gL); R(0, -8, 1, 2, '#111111'); Bx(2, -9, 3, 3, gL); R(3.5, -8.5, 1, 2, '#111111');
  R(2, -3.5, 4, 1, '#1c5a14');
}
const gatorGape = e => e.wind > 0 || e.lunge > 0 ? .55 : e.cool > .6 ? 0 : .2 + Math.sin(G.time * 2) * .05;
function mGator(e) {
  const sw = stride(e, .5), skin = '#34481f', dark = '#1f2d14', lit = '#55692c', ivory = '#f2ead0', gape = gatorGape(e);
  const wag = Math.sin(G.time * (e.tail > 1 ? 30 : 3)) * (e.tail > 1 ? 7 : 2);
  const poly = (c, pts) => { ctx.fillStyle = tc(c); ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fill(); };
  const leg = (x, a, c) => {
    ctx.save(); ctx.translate(x, -7); ctx.rotate(a); Bx(-3, 0, 6, 5, c); Bx(-3, 5, 8, 2, c);
    for (let i = 0; i < 3; i++) poly(ivory, [[3 + i, 5 + i * .6], [7 + i, 6 + i * .5], [3 + i, 7]]);
    ctx.restore();
  };
  if (e.grab > 0) { ctx.translate(0, -8); ctx.scale(1, Math.cos(G.time * 14)); ctx.translate(0, 8); }   // death roll
  leg(-7, -sw, dark); leg(11, sw, dark);
  poly(skin, [[-13, -14], [-27, -11 + wag * .4], [-41, -7 + wag], [-27, -4 + wag * .4], [-13, -3]]);
  for (let i = 0; i < 6; i++) { const x = -37 + i * 4, y = -8 - i + wag * (1 - i / 6); poly(dark, [[x, y], [x + 1, y - 5], [x + 4, y - 1]]); }
  poly(skin, [[-15, -3], [-16, -13], [-8, -17], [10, -16], [20, -14], [20, -3]]);
  poly('#a89a62', [[-14, -5], [19, -5], [17, -2], [-12, -2]]);
  for (let x = -11; x < 17; x += 4) R(x, -5, 1, 3, '#7c7044');
  for (let x = -14; x < 14; x += 5) { poly(dark, [[x + 2, -16], [x + 4, -20], [x + 6, -16]]); poly('#141c0c', [[x, -15], [x + 1, -21], [x + 5, -15]]); }
  for (let i = 0; i < 22; i++) R(-13 + (hash2(i, 1, 4) * 30 | 0), -14 + (hash2(i, 2, 4) * 8 | 0), 2, 1, i % 2 ? dark : lit);
  leg(-11, sw, skin); leg(8, -sw, skin);
  ctx.save(); ctx.translate(18, -8);
  poly('#7a1620', [[-3, 0], [21, -gape * 20], [21, gape * 10]]);
  ctx.save(); ctx.rotate(gape * .45);
  poly(skin, [[-4, -1], [22, 0], [21, 3], [8, 6], [-4, 5]]); R(-2, 3, 20, 2, '#8f8252');
  for (let x = 3; x < 21; x += 3) poly(ivory, [[x, 0], [x + 1, x % 9 ? -2.5 : -4], [x + 2, 0]]);
  ctx.restore();
  ctx.rotate(-gape);
  poly(skin, [[-5, 0], [-4, -8], [4, -9], [8, -5], [17, -4], [21, -6], [23, -3], [22, 0]]);
  R(6, -4, 12, 1, lit);
  for (let x = 2; x < 22; x += 3) poly(ivory, [[x, 0], [x + 1, x % 9 === 2 ? 5 : 3], [x + 2.4, 0]]);
  Bx(-1, -11, 7, 4, dark); R(1, -10, 4, 3, e.hp < MOBDEF.alligator.hp / 2 ? '#ff2010' : '#ffb000'); R(3, -10, 1, 3, '#000000');
  poly('#141c0c', [[-2, -10], [7, -10], [7, -8]]);
  R(20, -6, 2, 1, '#000000');
  ctx.restore();
  // (its health bar is drawn by drawBossBars, with the other bosses')
}
function Pg(c, pts) { ctx.fillStyle = tc(c); ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fill(); }
// smooth shapes written as SVG path text: Sh fills one, Ol outlines it
function Sh(c, d) { ctx.fillStyle = tc(c); ctx.fill(new Path2D(d)); }
function Ol(c, w, d) { ctx.strokeStyle = tc(c); ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(new Path2D(d)); }
// back, body, belly, fins, markings, outline: clownfish, blue tang, perch, angelfish
const FISHPAL = [['#c2500c', '#f8861c', '#ffc27a', '#f0700e', '#ffffff', '#4a1c06'], ['#1a3ea8', '#2a72e8', '#7ec4ff', '#f8d030', '#0c1640', '#081030'],
  ['#3c6a2a', '#76a83e', '#ece6a8', '#e8702a', '#284a1c', '#1c3010'], ['#c89014', '#f8d438', '#fff4b0', '#f4a020', '#2c3038', '#4a3404']];
const FISHBODY = ['M7 .4C6.4-2.6 3.4-4 .4-3.9C-2.4-3.8-4.2-2.2-5.6-1L-5.6 1C-4.2 2.2-2.4 3.8.4 3.9C3.4 4 6.4 3 7 .4Z',
  'M6.8.6C6-2.8 3-4.4 0-4.3C-2.8-4.2-4.6-2-5.8-.8L-5.8.8C-4.6 2-2.8 4.2 0 4.3C3 4.4 5.8 3 6.8.6Z',
  'M7.8.4C6-2 3-3.3 0-3.2C-2.6-3-4.4-1.6-6-.9L-6 .9C-4.4 1.6-2.6 2.8 0 3C3 3.2 6 2.4 7.8.4Z',
  'M6.6.4C5-1 3.4-4.8-.2-5.4C-2.4-4-4-1.6-5.2-.6L-5.2.6C-4 1.6-2.4 4-.2 5.4C3.4 4.8 5 1.8 6.6.4Z'];
function mFish(e) {
  if (e.hue === undefined) e.hue = rand() * 4 | 0;
  const h = e.hue, [back, body, belly, fin, mark, line] = FISHPAL[h], f = Math.sin(e.walk * 3 + G.time * 5) * 1.3, shape = FISHBODY[h];
  ctx.translate(0, -4); ctx.rotate(clamp(e.vy * .15, -.35, .35));
  const finned = (d, rays) => { Sh(fin, d); Ol(line, .45, d); if (rays) Ol(line, .25, rays); };
  // tail: round, crescent, forked or veil, by kind
  if (h === 0) finned(`M-5 0C-6.4-2.6-8-${3.6 - f * .5}-9.4-${3 - f}C-10.2-1.4-10.2 1.4-9.4 ${3 + f}C-8 ${3.6 + f * .5}-6.4 2.6-5 0Z`, `M-5.6-.4L-8.8-${2 - f}M-5.6 0L-9.4 ${f * .8}M-5.6.4L-8.8 ${2 + f}`);
  else if (h === 3) finned(`M-4.6 0L-9.6-${4.2 - f}Q-8 ${f * .5}-9.6 ${4.2 + f}Z`, `M-5.2-.3L-8.8-${2.6 - f}M-5.2 0L-8.4 ${f * .7}M-5.2.3L-8.8 ${2.6 + f}`);
  else finned(`M-5.2 0L-9.6-${4 - f}Q-7.4 ${f * .7}-9.6 ${4 + f}Z`, `M-5.8-.3L-8.8-${2.6 - f}M-5.8.3L-8.8 ${2.6 + f}`);
  // back and belly fins
  if (h === 0) { finned('M-3.4-2.8Q-2-6 .2-5Q1-6.2 3.6-4.6L3.4-2.8Z'); finned('M-3 2.8Q-2.6 5.8.2 5L1.4 3.2Z'); }
  else if (h === 1) { finned('M-4.6-1.8Q-2.6-6 3.4-4.6L4.6-2.6Z'); finned('M-4.6 1.8Q-2.6 6 2.4 4.6L3.6 2.6Z'); }
  else if (h === 2) { finned('M-3.4-2.4L-3-5L-1.4-3.6L-.8-5.8L.8-4L1.8-5.8L3-3.4L4-4.6L4.6-2Z'); finned('M-3.6 1.8L-3.2 4.8L.6 3Z'); finned('M1 2.6L1.4 4.9L3.4 2.6Z'); }
  else { finned('M-2.6-3.4Q-4-7.4-7.6-9.6Q-2-9 2-3.8Z', 'M-1.8-4.2L-5.4-8M-.2-4.6L-3.2-8'); finned('M-2.6 3.4Q-4 7.4-7.6 9.6Q-2 9 2 3.8Z', 'M-1.8 4.2L-5.4 8M-.2 4.6L-3.2 8'); Ol(fin, .5, `M2 3.4Q1 6.4-2 ${8.6 + f * .4}`); }
  // body: shading and markings are clipped to its outline
  Sh(body, shape);
  ctx.save(); ctx.clip(new Path2D(shape));
  Sh(back, 'M-7-7H8V-1.6Q2-3.6-7-.6Z');
  Sh(belly, 'M-7 7H8V.8Q2 3.8-7 1.2Z');
  if (h === 0) for (const d of ['M2.4-5Q4 0 2.4 5', 'M-1.6-5Q.4 0-1.6 5', 'M-5-5Q-4 0-5 5']) { Ol('#1a1008', 2.3, d); Ol(mark, 1.3, d); }
  else if (h === 1) { Sh(mark, 'M4.2-1.6C2-4.4-3-4.2-5.4-1.4C-3-1.6-1.6-.8-2.4.4C-2.2 2 .6 2.2 1 .6C1.2-.6-.4-.8-.8 0C-.6-2.2 2.2-2.4 4.2-1.6Z'); Sh(fin, 'M-7-1.4L-3.4 0L-7 1.4Z'); }
  else if (h === 2) { for (const [x, w] of [[-3.8, 1], [-1.4, 1.3], [1.2, 1.3], [3.6, .9]]) Sh(mark, `M${x} -5h${w}L${x + w * .5} 1.6Z`); }
  else for (const [d, w] of [['M3.6-6Q2.6 0 3.6 6', 1.1], ['M.2-6Q-1 0 .2 6', 1.7], ['M-3.8-4Q-4.4 0-3.8 4', .9]]) Ol(mark, w, d);
  // scales and a wet shine along the back
  ctx.globalAlpha = .28;
  for (const [x, y] of [[-3.4, -.4], [-2, -1.6], [-2, .8], [-.6, -.4], [.8, -1.6], [.8, .8]]) Ol(line, .3, `M${x} ${y - .8}q1 .8 0 1.6`);
  ctx.globalAlpha = .55; Ol('#ffffff', .55, 'M-2.4-2.5Q.8-3.5 3.6-2.3'); ctx.globalAlpha = 1;
  ctx.restore();
  Ol(line, .55, shape);
  Ol(line, .35, 'M2.6-1.9Q1.5.3 2.6 2.2');                 // gill
  finned(`M1.6.5Q-.8 ${.2 + f * .5}-1.6 ${2 + f * .8}Q.6 ${2.8 + f * .3} 1.8 1.4Z`);      // side fin, paddling
  E(4.3, -.8, 1.45, 1.45, '#ffffff'); E(4.55, -.75, .92, .98, '#101018'); E(4.95, -1.15, .34, .34, '#ffffff');
  Ol(line, .4, h === 2 ? 'M7.6.7L5.8 1.3' : 'M6.7 1.2Q6 1.7 5.2 1.5');      // mouth
}
function mShark(e) {
  const f = Math.sin(e.walk) * 3, top = '#5a6e82', belly = '#dfe6ea';
  Pg(top, [[-14, -8], [-24, -17 + f], [-20, -7 + f * .5], [-23, -1 + f], [-14, -5]]);
  Pg(top, [[-16, -7], [-6, -13], [6, -14], [17, -11], [23, -7], [14, -3], [-4, -2]]);
  Pg(belly, [[-14, -6], [2, -5], [22, -7], [13, -2], [-4, -1]]);
  Pg(top, [[-5, -12], [-1, -22], [6, -13]]); Pg('#48596b', [[0, -5], [-5, 3], [6, -4]]);
  Pg('#7a1620', [[13, -5], [22, -6], [14, -2]]);
  for (let x = 14; x < 21; x += 2) Pg('#ffffff', [[x, -5.5], [x + 1, -3.5], [x + 2, -5.7]]);
  R(15, -10, 2, 2, '#050505');
  for (let x = 6; x < 11; x += 2) R(x, -10, .8, 4, '#3a4a5a');
}
function mSlime(e) {
  const st = e.onGround ? 0 : clamp(-e.vy * .02, -.2, .22);
  ctx.scale(1 - st * .6, 1 + st);
  ctx.globalAlpha = .88; Bx(-7, -13, 14, 13, '#5fd06a'); R(-7, -2, 14, 2, '#3f9a4c');
  ctx.globalAlpha = 1; Bx(-4, -9, 8, 7, '#2f9a44');
  R(-3, -8, 2, 2, '#0b2a12'); R(1, -8, 2, 2, '#0b2a12'); R(-1, -5, 2, 1, '#0b2a12');
  R(-6, -12, 3, 1, '#c8ffcc'); R(-6, -11, 1, 2, '#c8ffcc');
}
function mMummy(e) {
  const sw = stride(e, .7), a = -Math.PI / 2 + Math.sin(e.walk * .5) * .06, w1 = '#d8cba4', w2 = '#b9aa80', w3 = '#8f8160';
  Arm(-1, -19, a - .1, w2, null, 11, 3, null, w3);
  Lb(-2, -11, 4, 11, sw, w2, '#6a5e40', w3);
  Bx(-4, -21, 8, 10, w1);
  for (let i = 0; i < 5; i++) { R(-4, -20 + i * 2, 8, 1, w3); R(-4 + (i * 3) % 6 + 1, -20 + i * 2, 2, 1, w1); }
  R(-6, -18, 2, 1, w2); R(-7, -17, 2, 1, w1); R(-6, -14, 1, 4, w2);
  Lb(2, -11, 4, 11, -sw, w1, '#6a5e40', w3);
  Arm(1, -19, a, w1, null, 11, 3, null, w3);
  Bx(-4, -29, 8, 8, w1); R(-4, -28, 8, 1, w3); R(-4, -24, 8, 1, w3); R(-4, -22, 8, 1, w3);
  R(-4, -26, 8, 2, '#1a1408'); R(1, -26, 2, 2, '#ff4a1a'); R(-2, -26, 2, 2, '#ff4a1a'); R(1, -26, 1, 1, '#ffd070'); R(-2, -26, 1, 1, '#ffd070');
  R(-5, -27, 2, 1, w1); R(-6, -26, 2, 1, w2);
}
function mYeti(e) {
  const sw = stride(e, .5), fur = '#eef6fb', furD = '#c3d8e6', furS = '#a3bfd2', skin = '#8fb0c8', skinD = '#5f84a0';
  const up = e.wind > 0 || e.roar > 0;
  Arm(-4, -27, up ? -2.9 : sw * .9 - .1, furS, furS, 16, 5, skinD);
  Lb(-3.5, -11, 6, 11, sw * .6, furS, '#34495c'); Lb(3.5, -11, 6, 11, -sw * .6, furD, '#34495c');
  Bx(-7, -28, 14, 17, fur);
  for (let i = 0; i < 7; i++) R(-7 + i * 2, -12, 2, 1 + (hash2(i, 1, 9) * 3 | 0), i % 2 ? fur : furD);
  for (let i = 0; i < 26; i++) { const x = -6 + (hash2(i, 2, 5) * 12 | 0), y = -27 + (hash2(i, 3, 5) * 14 | 0); R(x, y, 1, 2, i % 3 ? furD : '#ffffff'); }
  R(-1, -22, 6, 8, '#dcebf4');
  Arm(4, -27, up ? -2.6 : -sw * .9 + .1, fur, fur, 16, 5, skin);
  Bx(-5, -37, 10, 9, fur); Bx(0, -34, 5, 6, skin);
  R(-4, -38, 3, 1, fur); R(0, -38, 3, 1, fur); R(3, -38, 2, 1, furD); R(-6, -34, 2, 2, furD); R(-1, -35, 6, 2, fur);
  R(1, -34, 4, 1, skinD); R(2, -33, 2, 2, '#14305a'); R(3, -33, 1, 1, '#7ac8ff'); R(5, -32, 1, 2, skinD);
  R(1, -29, 4, 2, '#2a1a28'); R(1.5, -30, 1, 2, '#fffbe8'); R(3.5, -30, 1, 2, '#fffbe8');
}
function mImp(e) {
  const sw = stride(e, .8), fl = Math.sin(G.time * 12) * .5, red = '#d8401c', redD = '#9a2a14', redL = '#f06a3c', dark = '#3a1a10';
  ctx.fillStyle = tc('#7a1c10'); ctx.beginPath(); ctx.moveTo(-1, -15); ctx.lineTo(-10, -24 + fl * 5); ctx.lineTo(-8, -18 + fl * 3); ctx.lineTo(-12, -17 + fl * 3); ctx.lineTo(-7, -13); ctx.lineTo(-3, -11); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = tc('#4a1008'); ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(-1, -15); ctx.lineTo(-10, -24 + fl * 5); ctx.moveTo(-1, -15); ctx.lineTo(-12, -17 + fl * 3); ctx.stroke();
  ctx.strokeStyle = tc(redD); ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-3, -8); ctx.quadraticCurveTo(-9, -8, -8, -3); ctx.stroke();
  ctx.fillStyle = tc(dark); ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(-10.5, -5); ctx.lineTo(-5.5, -5); ctx.closePath(); ctx.fill();
  Lb(-1.5, -8, 3, 8, sw, redD, dark); Lb(1.5, -8, 3, 8, -sw, red, dark);
  Bx(-3, -15, 6, 8, red); R(0, -14, 3, 5, redL);
  Arm(-2, -14, .35 + sw * .3, redD, null, 6, 2, dark); Arm(2, -14, -.45 - sw * .3, red, null, 6, 2, dark);
  Bx(-4, -22, 8, 7, red); R(-4, -25, 2, 3, dark); R(2, -25, 2, 3, dark); R(-5, -26, 1, 2, dark); R(4, -26, 1, 2, dark); R(-5, -20, 1, 2, redD);
  ctx.globalAlpha = .35; R(-1, -21, 6, 4, '#ffe020'); ctx.globalAlpha = 1;
  R(0, -20, 3, 2, '#ffe020'); R(1, -20, 1, 2, '#c00000');
  R(-1, -17, 5, 1, '#2a0a05'); R(0, -17, 1, 2, '#ffffff'); R(3, -17, 1, 2, '#ffffff');
}
function mBat(e) {
  const f = Math.sin(G.time * 18 + e.x * 3), wing = '#5e4a70', wD = '#2c1c3a';
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    ctx.fillStyle = tc(wing); ctx.beginPath(); ctx.moveTo(2, -5); ctx.lineTo(13, -8 + f * 5); ctx.lineTo(10.5, -4 + f * 3.5); ctx.lineTo(11.5, -2 + f * 2.5); ctx.lineTo(8, -2.5 + f * 1.8); ctx.lineTo(8.5, f); ctx.lineTo(3, -1.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = tc(wD); ctx.lineWidth = .9; ctx.beginPath(); ctx.moveTo(2, -5); ctx.lineTo(13, -8 + f * 5); ctx.moveTo(2, -5); ctx.lineTo(11.5, -2 + f * 2.5); ctx.moveTo(2, -5); ctx.lineTo(8.5, f); ctx.stroke();
    ctx.restore();
  }
  E(0, -4, 2.8, 3.2, '#4a3a52'); E(0, -7.4, 2.5, 2.2, '#56445e');
  R(-2.5, -10.5, 1.2, 2.5, '#4a3a52'); R(1.3, -10.5, 1.2, 2.5, '#4a3a52'); R(-1.8, -9.5, .5, 1.5, '#c88a9a');
  R(-1.7, -8, 1, 1, '#ff3a3a'); R(.7, -8, 1, 1, '#ff3a3a'); R(-1, -5.8, .7, 1.2, '#ffffff'); R(.3, -5.8, .7, 1.2, '#ffffff');
  R(-1.5, -1, 1, 1.6, wD); R(.5, -1, 1, 1.6, wD);
}
function mStalker(e) {
  const sw = stride(e, .5), t = G.time, dark = '#1a0a28', mid = '#2e1048', crystal = '#c040ff';
  Lb(-1.5, -14, 3, 14, sw * .5, dark); Lb(1.5, -14, 3, 14, -sw * .5, mid);
  Arm(-3, -21, sw * .3 + .05, dark, null, 18, 2, '#8a2ac0');
  Bx(-3, -22, 6, 9, mid);
  ctx.globalAlpha = .6 + Math.sin(t * 5) * .3; R(0, -20, 1, 5, '#d060ff'); ctx.globalAlpha = 1;
  Arm(3, -21, -sw * .3 - .05, mid, null, 18, 2, crystal);
  ctx.fillStyle = tc(crystal); ctx.beginPath(); ctx.moveTo(-4, -22); ctx.lineTo(-6.5, -27); ctx.lineTo(-2, -23); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(2, -22); ctx.lineTo(5, -27.5); ctx.lineTo(4, -22); ctx.closePath(); ctx.fill();
  Bx(-3.5, -29, 7, 7, dark);
  ctx.globalAlpha = .3; R(-4, -27, 8, 4, '#e040ff'); ctx.globalAlpha = 1;
  R(-3, -26, 2, 2, '#ff58ff'); R(1, -26, 2, 2, '#ff58ff'); R(-3, -26, 1, 1, '#ffffff'); R(1, -26, 1, 1, '#ffffff');
  R(-3, -31, 1, 2, crystal); R(-.5, -32, 1, 3, crystal); R(2, -31, 1, 2, crystal);
  for (let i = 0; i < 3; i++) { ctx.globalAlpha = .7; R(Math.sin(t * 2 + i * 2.1) * 7, -8 - ((t * 6 + i * 9) % 20), 1, 1, '#d070ff'); }
  ctx.globalAlpha = 1;
}
function mPenguin(e) {                       // emperor penguin: waddles side to side, flippers swing, yellow neck patch
  const moving = Math.abs(e.vx) > .2 && e.onGround, sw = moving ? Math.sin(e.walk) : 0;
  const blk = '#1b2030', blkL = '#2d364c', wht = '#f6f8fa', whtD = '#cdd5de', org = '#f2a21e', orgD = '#c47a0e', yel = '#f6c94a', yelD = '#e09a2c';
  ctx.rotate(sw * .07);
  // feet and tail
  R(-2.8 + sw * .9, -1.3, 3, 1.3, orgD); R(.2 - sw * .9, -1.3, 3.4, 1.3, org); R(3.2 - sw * .9, -1.3, .8, .6, org);
  R(-5.3, -2.6, 1.7, 1.5, blk); R(-5.9, -1.9, 1, 1, blk);
  // back flipper (far side)
  ctx.save(); ctx.translate(-1.4, -9.2); ctx.rotate(.32 - sw * .45); Bx(-.9, 0, 2, 5.4, '#141a28'); ctx.restore();
  // body: dark back, white belly
  E(-.7, -6.3, 4.4, 5.6, blk); E(-1.6, -6.9, 2.2, 3.8, blkL);
  E(1.2, -5.7, 2.9, 4.6, wht); E(.6, -4.6, 1.5, 2.4, whtD);
  // head
  E(.9, -11, 3, 2.7, blk); E(.5, -11.6, 1.6, 1.2, blkL);
  // yellow neck patch fading into the belly
  E(1.5, -8.6, 2.1, 1.5, yel); R(2, -8, 1.8, .9, yelD); E(1.9, -7.4, 1.4, .9, '#f9e08a');
  // eye and beak
  R(2.3, -12, 1.2, 1.2, '#ffffff'); R(2.9, -11.8, .7, .9, '#0a0a10'); R(2.3, -12, .5, .5, '#ffffff');
  R(3.6, -10.9, 2.6, 1, org); R(3.6, -9.9, 2, .7, orgD); R(5.7, -10.8, .7, .6, '#ffd070');
  // front flipper: hangs from the shoulder, angled slightly back, swings as it waddles
  ctx.save(); ctx.translate(-.4, -9.4); ctx.rotate(.28 - sw * .45); Bx(-1.1, 0, 2.3, 5.8, blkL); R(-1.1, 4.6, 2.3, 1.2, blk); ctx.restore();
}
function mMooshroom(e) { mushCow(e, false); }
function mBrownMooshroom(e) { mushCow(e, true); }
function mushCow(e, brown) {                  // red (or chestnut) cow with white splotches and mushrooms growing on its back
  const sw = stride(e, .5), rd = brown ? '#9a6a44' : '#b3261f', rdD = brown ? '#6a4326' : '#85180f', wh = brown ? '#f2e8d4' : '#f4f0e6', pink = '#f0a8b0';
  Lb(-7, -6, 3, 6, sw, rdD, '#2a1612'); Lb(5, -6, 3, 6, -sw, rdD, '#2a1612');
  Bx(-9, -15, 15, 9, rd); R(-8, -14, 4, 3, wh); R(-1, -12, 4, 4, wh); R(2, -15, 3, 2, wh); R(-6, -9, 3, 2, wh); R(3, -9, 2, 2, wh);
  Bx(-6, -6, 3, 2, pink); R(-5, -4, 1, 1, '#d88a94');
  Lb(-4.5, -6, 3, 6, -sw, rd, '#2a1612'); Lb(3.5, -6, 3, 6, sw, rd, '#2a1612');
  R(-10, -14, 1, 6, rd); R(-10, -8, 2, 2, '#2a1612');
  // the mushrooms: a red one with white dots and a brown one
  if (brown) {
    R(-5, -18, 2, 3, '#e8e0c8'); Bx(-8, -21, 8, 3.5, '#946640'); R(-7, -20, 1, 1, '#c9a27a'); R(-4.5, -20.4, 1.2, 1.2, '#c9a27a'); R(-2, -19.8, 1, 1, '#c9a27a');
    R(1.5, -17, 1.6, 2, '#e8e0c8'); Bx(-.5, -19.5, 6, 2.8, '#b88a5e'); R(1, -19, 1, 1, '#d8b88e'); R(3.5, -18.8, 1, 1, '#d8b88e');
  } else {
    R(-5, -18, 2, 3, '#e8e0c8'); Bx(-8, -21, 8, 3.5, '#d8302a'); R(-7, -20, 1, 1, wh); R(-4.5, -20.4, 1.2, 1.2, wh); R(-2, -19.8, 1, 1, wh);
    R(1.5, -17, 1.6, 2, '#e8e0c8'); Bx(-.5, -19.5, 6, 2.8, '#8a6140'); R(1, -19, 1, 1, '#b08a64'); R(3.5, -18.8, 1, 1, '#b08a64');
  }
  // head
  Bx(5, -17, 6, 7, rd); R(8, -16, 3, 6, wh); Bx(9, -12, 3, 3, pink); R(10.5, -11, 1, 1, '#a05a64');
  R(7, -15, 1, 1, '#111111'); R(5, -19, 1, 3, '#e8e0c8'); R(10, -19, 1, 3, '#e8e0c8');
  R(3, -16, 3, 2, rdD); R(3, -15, 2, 1, '#e8a8a8');
}
function drawBoat(b, ox, oy) {
  const cx = Math.round((b.x + b.w / 2) * T - ox), by = Math.round((b.y + b.h) * T - oy), u = T / 16, rower = (p.boat === b || (b.g && !!riderOf(b))) && Math.abs(b.vx) > .3;
  const c = ITEMS[boatKey(b.wood)].col, m = ARTX.mul;
  ctx.save(); ctx.translate(cx, by); ctx.scale(u * b.face, u);
  const poly = (c, pts) => { ctx.fillStyle = c; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); };
  // oar (behind the hull), swings while rowing
  ctx.save(); ctx.translate(-1, -8.6); ctx.rotate(.9 + (rower ? Math.sin(G.time * 7) * .35 : 0));
  ctx.fillStyle = m(c, .65); ctx.fillRect(-.6, 0, 1.2, 10); ctx.fillStyle = c; ctx.fillRect(-1.4, 9, 2.8, 4); ctx.restore();
  poly(m(c, .72), [[-12, -7], [12, -7], [9.5, 0], [-9.5, 0]]);              // hull, dark keel
  poly(c, [[-12.5, -8.6], [12.5, -8.6], [11.2, -3.6], [-11.2, -3.6]]);
  ctx.fillStyle = 'rgba(70,44,20,.55)'; ctx.fillRect(-11, -5.2, 22, .8); ctx.fillRect(-10, -2.2, 20, .7);
  ctx.fillStyle = m(c, 1.27); ctx.fillRect(-12.5, -9.6, 25, 1.6); ctx.fillStyle = m(c, 1.42); ctx.fillRect(-12.5, -9.6, 25, .6);
  poly(m(c, 1.05), [[9, -9.6], [14, -13.5], [15.4, -13.5], [14, -7]]); ctx.fillStyle = m(c, 1.27); ctx.fillRect(12.4, -13.5, 3, 1);   // raised bow
  poly(m(c, 1.05), [[-12, -9.6], [-14.4, -12], [-15.6, -12], [-13, -7]]);                                                         // stern
  ctx.restore();
  if (b.surf !== null && b.surf < b.y + b.h) {                              // the lower hull sits in the water
    const sy = Math.round(b.surf * T - oy);
    ctx.fillStyle = 'rgba(44,96,214,.45)'; ctx.fillRect(cx - 13 * u, sy, 26 * u, by - sy);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(cx - 14 * u, sy, 28 * u, Math.max(1, u * .8));
  }
}
// body, belly, wing and tail, outline, beak: blue jay, cardinal, sparrow
const BIRDPAL = [['#3478cc', '#e4eef8', '#20529a', '#10244a', '#3a3f4a'], ['#cc342a', '#ee7a52', '#8e1e1a', '#3c0c0a', '#f28a1e'], ['#8a6a4a', '#e8dac0', '#5c432c', '#2a1c10', '#d8a040']];
function mBird(e) {
  if (e.hue === undefined) e.hue = rand() * 3 | 0;
  const h = e.hue, [body, belly, wingC, line, beak] = BIRDPAL[h], f = Math.sin(G.time * (e.flee > 0 ? 22 : 11) + e.t);
  const flap = (x, y, k, col, near) => {      // one wing with ragged flight feathers, swinging from the shoulder
    const d = 'M2-.2Q.2-4.6-6.4-7.4L-5.2-5.4L-7-5.2L-5-3.6L-6.4-2.8L-4-1.8L-4.8-.8Q-2 .8 2-.2Z';
    ctx.save(); ctx.translate(x, y); ctx.scale(1, k < 0 ? Math.min(k, -.22) : Math.max(k, .22));
    Sh(col, d); Ol(line, .4, d);
    if (near) { Ol(line, .28, 'M0-1L-5.4-5.4M-.6-.6L-5.2-3.2M-1.4-.2L-4.2-1.6'); if (h === 0) Ol('#ffffff', .7, 'M.4-1.6L-2.8-3.6'); if (h === 2) Ol('#f4e8d0', .5, 'M.4-1.5L-2.6-3.2'); }
    ctx.restore();
  };
  const tail = 'M-3-4.6L-9.4-6.6L-8.4-4.8L-10-3.8L-8.4-3.2L-9-1.6L-3-2.6Z';
  Sh(wingC, tail); Ol(line, .4, tail); Ol(line, .28, 'M-3.6-4.1L-9-5M-3.6-3.3L-9-2.8');
  flap(.8, -5, f * .85, wingC, false);
  Ol('#c8802a', .5, 'M-.6-1.4L-1.8-.1M1-1.3L0 0');      // tucked feet
  const shape = 'M-4.6-3.6C-3-6.2.4-6 2-7.4C3-8.7 5.8-8.6 6.4-6.4C6.8-4.6 6-3.4 5-2.4C3.4-.8.2-.6-1.8-1.4C-3.2-2-4-2.7-4.6-3.6Z';
  Sh(body, shape);
  ctx.save(); ctx.clip(new Path2D(shape));
  Sh(belly, 'M6.6-4.4Q4-4.6 2.6-3.6Q.4-2.4-3-2.6L-3 1H7Z');
  if (h === 0) { Ol('#10244a', .8, 'M6.6-4.8Q4.6-3.6 2.6-4.4'); }
  else if (h === 1) Sh('#1a0c0c', 'M7-7L4.4-6.8Q3.6-5.4 4.6-4.4L7-4.4Z');
  else { Sh('#f2e8d4', 'M6.6-5.6Q4.6-6 3.4-4.8Q4.6-3.8 6.6-4.4Z'); Sh('#5c432c', 'M2.4-7.4Q4-9 6.4-7.2L6-6.6Q4-7.6 2.4-6.6Z'); Ol(line, .3, 'M2.8-2.4l-.9.7M1-2l-1 .7M3.8-3l-.8.8'); }
  ctx.restore();
  Ol(line, .5, shape);
  if (h < 2) { const crest = 'M3-7.8L2.2-10.6L4-9.4L4.4-10.4L5.8-7.9Z'; Sh(body, crest); Ol(line, .4, 'M3-7.8L2.2-10.6L4-9.4L4.4-10.4L5.8-7.9'); }
  Sh(beak, 'M6.1-6.7L9.2-5.5L6.3-5.1Z'); Sh(beak, 'M6.3-5.1L8.3-4.9L6-4Z'); Ol(line, .28, 'M6.1-6.7L9.2-5.5L8 -5.2L8.3-4.9L6-4M6.3-5.1L9-5.4');
  E(4.8, -6.4, .9, .9, '#ffffff'); E(5, -6.4, .62, .66, '#101018'); E(5.25, -6.65, .22, .22, '#ffffff');
  flap(.2, -4.4, f, wingC, true);
}
function mBeetle(e) {
  const fly = e.dive > 0, sw = Math.sin(e.walk * 2) * .5, f = Math.sin(G.time * 40);
  for (const [x, a] of [[-5, sw], [-1, -sw], [3, sw]]) Lb(x, -3.5, 1.3, 3.8, fly ? .9 : a, '#140c08');
  if (fly) { ctx.globalAlpha = .6; Pg('#ffb060', [[-1, -9], [-12, -13 - f * 4], [-7, -6]]); Pg('#ffd8a0', [[1, -9], [-6, -16 + f * 4], [-3, -8]]); ctx.globalAlpha = 1; }
  E(-1.5, -6, 6.5, 4.3, '#241610'); E(-2, -7.8, 4, 1.8, '#3e2a1e');
  for (const [x, y, w, h] of [[-6.5, -6, 2.5, .8], [-4.5, -7, .8, 1.4], [-2, -9.5, .8, 3], [-1.6, -6.8, 3, .8], [1, -6, .8, 2.4]]) R(x, y, w, h, '#ff8a1a');
  E(5.5, -5, 2.6, 2.6, '#1a100c'); R(6.6, -6, 1.2, 1, '#ffb020');
  Pg('#3e2a1e', [[6.5, -7], [10.5, -10.5], [8.5, -6.5]]);      // horn
}
// The Vulture King: heraldic wingspan, gold crown, bone ruff and skull trophy. Pose follows vultureAI's state.
function vulturePose(e) {
  const t = G.time, a = e.act, o = { wing: Math.sin(t * 5) * .55 + .25, tilt: 0, sweep: false, gape: 0, rage: e.hp < MOBDEF.vulture.hp / 2 };
  if (e.carry > 0 || a === 'rise') o.wing = Math.sin(t * 13) * .6 + .3;
  else if (a === 'wind' || a === 'aim') { o.wing = 1.05 + Math.sin(t * 30) * .06; o.tilt = -.14; o.gape = .55; }
  else if (a === 'shoot') { o.wing = -.3; o.gape = .55; }
  else if (a === 'swoop') { o.wing = .45 + Math.sin(t * 9) * .08; o.sweep = true; o.tilt = clamp(Math.atan2(e.vy, Math.abs(e.vx)), -.45, .65); o.gape = .45; }
  else if (a === 'plunge') { o.wing = .2; o.sweep = true; o.tilt = 1; o.gape = .5; }
  else if (a === 'daze') { o.wing = -.5; o.tilt = .1; o.gape = .25; }
  return o;
}
function vultureWing(a, c, spur) {      // one spread wing: root at the origin, reaching back along -x, a > 0 raises it
  ctx.save(); ctx.rotate(a);
  for (let i = 0; i < 7; i++) {      // long separate "fingers" fanned out from the wrist
    const bx = -23 + i * 1.6, by = -7 + i * 1.5, tx = -49 + i * 3.6 + (i === 0 ? 4 : 0), ty = -15 + i * 4.3, mx = (bx + tx) / 2, my = (by + ty) / 2;
    Pg(i % 2 ? c.flight : c.flight2, [[bx, by - 2], [mx, my - 2.8], [tx, ty], [mx + 1, my + 1.6], [bx + 3, by + 3]]);
    Pg(c.tip, [[tx, ty], [tx + (mx - tx) * .45, ty + (my - ty) * .45 - 1.7], [tx + (mx - tx) * .4 + .5, ty + (my - ty) * .4 + 1]]);
  }
  for (let i = 0; i < 5; i++) {      // shorter feathers along the trailing edge
    const x = -19 + i * 4.4, l = 14 - i * .9;
    Pg(i % 2 ? c.flight : c.flight2, [[x, -2], [x + 5, -1], [x + 2.4, l], [x - .6, l - 1.6]]);
    Pg(c.tip, [[x + .4, l - 3.5], [x + 3.4, l - 3], [x + 2.4, l], [x - .6, l - 1.6]]);
  }
  Pg(c.cov, [[4, -3], [-7, -10], [-22, -12], [-29, -6], [-19, 0], [-7, 5], [4, 5]]);
  for (let i = 0; i < 6; i++) Pg(c.rim, [[-22 + i * 4.3, -3 + i * .7], [-19 + i * 4.3, 2.6 + i * .5], [-17 + i * 4.3, -2.4 + i * .7]]);
  for (let i = 0; i < 4; i++) Pg(c.rim, [[-18 + i * 5, -8 + i * .6], [-15.5 + i * 5, -3.6 + i * .6], [-13.5 + i * 5, -7.6 + i * .6]]);
  Pg(c.rim, [[4, -3], [-7, -11], [-22, -13], [-30, -6.5], [-22, -10], [-7, -8]]);      // lit leading edge
  if (spur) Pg('#efe6d2', [[-23, -12.4], [-28.5, -19], [-19.5, -12.8]]);             // wrist spur
  ctx.restore();
}
function vultureLeg(x, a, far) {
  ctx.save(); ctx.translate(x, -10); ctx.rotate(a);
  const skin = far ? '#8a7440' : '#c9a850', claw = '#0e0a10';
  Pg(far ? '#1c1424' : '#3d2c4a', [[-4, -3], [3.5, -3], [2, 3], [0, 1.5], [-2, 4]]);      // feathered thigh
  R(-1.6, 1, 3, 8, skin); for (let y = 2.5; y < 8; y += 2) R(-1.6, y, 3, .7, '#7a6232');
  Pg(skin, [[-3.5, 8], [6, 8], [6, 10], [-3.5, 10]]);
  for (const [tx, dir] of [[6, 1], [2.6, 1], [-3.5, -1]]) Pg(claw, [[tx - dir * 1.2, 8], [tx + dir * 2.2, 8.4], [tx + dir * 2.8, 11.6], [tx + dir * .6, 9.6]]);
  ctx.restore();
}
function mVulture(e) {
  const o = vulturePose(e), bone = '#efe6d2', boneD = '#b8ac92', skin = '#b3263a', skinD = '#741426', gold = '#f2c230', goldD = '#a8741e';
  const tip = o.rage ? '#ff3a2a' : '#9a2448';
  const NEAR = { flight: '#22182c', flight2: '#30223e', cov: '#3d2c4a', rim: '#6e528c', tip };
  const FAR = { flight: '#150e1c', flight2: '#1e1528', cov: '#271b32', rim: '#43305a', tip: o.rage ? '#b8281c' : '#641830' };
  ctx.translate(0, -18); ctx.rotate(o.tilt); ctx.translate(0, 18);

  ctx.save(); ctx.translate(-1, -21);      // far wing: spread forward behind the head, swept back when it dives
  if (o.sweep) { ctx.translate(-4, -1); vultureWing(o.wing + .4, FAR); } else { ctx.scale(-1, 1); vultureWing(o.wing * .85 + .2, FAR); }
  ctx.restore();

  for (let i = 0; i < 5; i++) {      // tail fan
    const y = -13 + i * 3.2, ex = -33 + Math.abs(i - 2) * 2.5, ey = -11 + i * 4.4;
    Pg(i % 2 ? '#30223e' : '#22182c', [[-12, y - 2], [ex, ey - 2.2], [ex - 2.5, ey + .6], [ex + 1, ey + 2.2], [-11, y + 3]]);
    Pg(tip, [[ex + 3, ey - 1.6], [ex - 2.5, ey + .6], [ex + 3.5, ey + 1.6]]);
  }
  const reach = e.carry > 0 ? 0 : e.act === 'swoop' ? -.75 : e.act === 'daze' ? 0 : .3;
  vultureLeg(3, reach, true);

  // hunched body with rows of shaggy feathers
  Pg('#2b1f36', [[-18, -12], [-15, -21], [-7, -27], [3, -29], [11, -25], [15, -18], [12, -10], [3, -6], [-9, -7]]);
  Pg('#3d2c4a', [[-12, -20], [-5, -26], [3, -27], [10, -23], [3, -21], [-5, -20]]);
  for (let row = 0; row < 3; row++) for (let x = -12 + row * 2; x < 10; x += 5) {
    const y = -18 + row * 4;
    Pg(row % 2 ? '#493458' : '#3d2c4a', [[x, y], [x + 5, y], [x + 1.6, y + 4.4]]);
  }
  vultureLeg(-4, reach, false);

  ctx.save(); ctx.translate(-4, -23); vultureWing(o.wing, NEAR, true); ctx.restore();

  // bare crimson neck
  Pg(skinD, [[5, -26], [7, -34], [12, -39], [19, -38], [19, -33], [15, -32], [15, -23]]);
  Pg(skin, [[8, -26], [9.5, -33], [13, -37], [18, -36.5], [16, -33], [13.5, -31], [13.5, -24]]);
  for (const [x, y] of [[9, -31], [10, -34], [9, -28]]) R(x, y, 4.5, .8, skinD);

  // jagged bone-white ruff: a collar of hanging hackles around the base of the neck
  Pg(boneD, [[0, -29], [5, -27], [8, -29], [11, -26.5], [14, -28], [19.5, -25], [18.5, -19.5], [15.5, -22], [14, -16], [11.5, -21], [9, -15.5], [7, -21], [3, -17.5], [3, -22.5], [-3, -21.5], [1, -25.5]]);
  Pg(bone, [[2, -27], [5, -25.6], [8, -27.3], [11, -25], [14, -26.4], [17.8, -24.4], [17.2, -22], [14.8, -23.6], [13.6, -18.6], [11.4, -23], [9.2, -18.4], [7.2, -23], [4.4, -20.2], [4, -24], [0, -23.4]]);

  // necklace of bones with a skull trophy
  for (const [x, y] of [[5, -17], [7.2, -14.8], [15, -18.5], [14, -15.8]]) R(x, y, 2, 1.6, boneD);
  Bx(8.5, -14.5, 6.5, 5, bone); R(10, -9.8, 3.8, 1.8, bone); R(9.6, -13, 1.8, 1.8, '#140c14'); R(12.6, -13, 1.8, 1.8, '#140c14');
  R(11.6, -11, .9, .9, '#140c14'); for (let x = 10.6; x < 13.5; x += 1.3) R(x, -9.4, .5, 1.4, '#140c14');

  // head (drawn a little oversized so the face reads at a distance)
  ctx.save(); ctx.translate(17, -34); ctx.scale(1.18, 1.18); ctx.translate(-17, 34);
  ctx.save(); ctx.translate(23, -34); ctx.rotate(o.gape);      // lower jaw
  Pg('#b8902e', [[-2, -1], [7, 0], [5.5, 2.4], [-2, 2]]); ctx.restore();
  if (o.gape > .15) Pg('#4a0a14', [[22, -35], [30, -34], [28, -34 + o.gape * 7], [22, -32]]);
  Pg(skin, [[11.5, -35], [13, -40.5], [19, -42.5], [25, -40], [26, -35], [22, -32], [14, -31.5]]);
  Pg(skinD, [[11.5, -35], [14, -31.5], [22, -32], [18, -33.5], [14, -34.5]]);
  Pg('#e8c25a', [[23.5, -40], [30, -39], [34, -35.5], [34, -29], [31.5, -32.5], [28, -34], [23, -34]]);
  Pg('#fbe6a0', [[24, -39.5], [30, -38.6], [33, -36], [28, -37]]);
  Pg('#1c1410', [[31.5, -37.6], [34, -35.5], [34, -29], [31.5, -32.5]]);
  R(26.5, -37, 1.6, 1, '#4a3410');
  Pg('#1c0810', [[15.5, -40.5], [25.5, -39], [24.5, -37], [17, -38.2]]);      // heavy brow
  R(19, -38.2, 4, 2.6, o.rage ? '#ff2010' : '#ffc21a'); R(21, -38.2, 1, 2.6, '#140404');
  Pg('#f0a0a0', [[16, -36], [18.5, -32.5], [17.2, -32.3]]);                    // old scar

  // crown
  Pg(gold, [[11.5, -40], [10, -49], [14.5, -44], [17, -52], [19.8, -44.5], [24.5, -50], [23.5, -41], [17.5, -42.5]]);
  Pg(goldD, [[11.5, -40], [17.5, -42.5], [23.5, -41], [23.6, -42.8], [17.5, -44.3], [11.2, -41.8]]);
  R(16, -44.5, 2.6, 2.4, '#e0203c'); R(16, -44.5, 1, 1, '#ffd0d8'); R(12, -43, 1.4, 1.4, '#46e6e0'); R(21.6, -43.4, 1.4, 1.4, '#46e6e0');
  for (const [x, y] of [[9.4, -50], [16.3, -53], [23.9, -51]]) R(x, y, 1.6, 1.6, '#fff3a6');
  ctx.restore();

  if (e.act === 'daze') for (let i = 0; i < 3; i++) { const a = G.time * 5 + i * 2.1; R(17 + Math.cos(a) * 10, -60 + Math.sin(a) * 2.5, 2, 2, '#ffe27a'); }
}
function limb(c, w, pts) { ctx.strokeStyle = tc(c); ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
function mScorpion(e) {
  const mv = Math.abs(e.vx) > .2, t = e.walk * 1.6, c = '#b0701f', d = '#5e3310', l = '#e8ac50', sway = Math.sin(G.time * 3 + e.t) * .8;
  for (const far of [1, 0]) for (let k = 0; k < 4; k++) { const a = mv ? Math.sin(t + k * 1.7 + far * 3) * 1.3 : 0, x = -4 + k * 2.2 + far, dir = k - 1.5; limb(far ? d : '#8a5218', 1.1, [[x, -4], [x + dir * 2 + a, -6.5], [x + dir * 3 + a * 1.6, 0]]); }
  [[-7,-5,2.4],[-9.5,-7.5,2.2],[-10,-10.8,2],[-8.5,-13.5,1.8],[-5.5,-15,1.6]].forEach(([x, y, r], i) => { const v = x + sway * i * .25; E(v, y, r, r, d); E(v, y - .4, r * .75, r * .75, i % 2 ? l : c); });
  Pg('#3a1c0a', [[-5 + sway, -16.5], [-1 + sway, -15], [-2 + sway, -11.5], [-3 + sway, -14]]); R(-2.4 + sway, -11, .9, 1, '#b6ff4a');
  for (const [x, r] of [[-5, 2.6], [-2, 3], [1, 2.8]]) { E(x, -4.5, r, 2.8, d); E(x, -5, r * .85, 2.3, c); R(x - 1, -6.8, 2, .7, l); }
  E(4.5, -4.5, 3, 2.5, c); E(4.5, -5.8, 1.8, .8, l); R(5.3, -6, 1, 1, '#100804'); R(3.3, -6, 1, 1, '#100804');
  for (const [o, col] of [[-2.5, d], [0, c]]) { limb(d, 1.6, [[5, -3.5 + o], [8, -2 + o], [10, -5 + o]]); E(11, -6 + o, 2.4, 1.8, col); Pg(col, [[11, -8 + o], [15.5, -8 + o], [12.5, -6.2 + o]]); Pg(col, [[12, -5 + o], [15.5, -5.4 + o], [11.5, -4 + o]]); }
}
function mLizard(e) {
  const s = Math.abs(e.vx) > .2 ? Math.sin(e.walk * 3) * 1.4 : 0, c = '#6f9a34', d = '#3d5c1c', w = Math.sin(G.time * 4 + e.t) * 1.2;
  const leg = (x, a, col) => { limb(col, 1.3, [[x, -3], [x + 1 + a, -1.8], [x + 2 + a, -.4]]); R(x + 1.5 + a, -.8, 2.2, .8, col); };
  leg(-4, -s, d); leg(2, s, d);
  limb(d, 2.2, [[-4, -3], [-8, -2.6]]); limb(c, 1.4, [[-8, -2.6], [-11, -2 + w * .4], [-13, -3 + w]]);
  for (let x = -5; x < 3; x += 1.6) Pg(d, [[x, -5], [x + .6, -6.9], [x + 1.6, -5]]);
  E(-1, -3.5, 5, 2.2, c); E(-1, -2.4, 4, 1, '#d8d890'); E(3.5, -4.2, 2, 1.8, c); E(6, -4.6, 2.6, 1.7, c); R(5, -3.6, 3.4, .6, '#d8d890');
  for (const x of [-3, 0, 2]) R(x, -4.4, 1.2, 1, d);
  E(6.3, -5.4, .9, .9, '#ffcc20'); R(6.2, -5.9, .4, 1, '#101010');
  if (Math.sin(G.time * 5 + e.t) > .7) limb('#e0485a', .6, [[8.4, -4], [10.5, -3.8], [11.5, -4.6]]);
  leg(-3, s, c); leg(3, -s, c);
}
function mCrab(e) {
  const mv = Math.abs(e.vx) > .2, t = e.walk * 3, c = '#d9482f', d = '#8e2417', l = '#f5805a', cr = '#f6c9a0', snap = Math.max(0, Math.sin(G.time * 3 + e.t)) * 1.5;
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const a = mv ? Math.sin(t + k * 2 + s) : 0; limb(d, 1.1, [[s * (3 + k * .6), -4 + k * .4], [s * (6 + k * 1.3) + a, -5.5 + k * 1.2], [s * (6.5 + k * 1.6) + a * 1.5, 0]]); }
  for (const s of [-1, 1]) { limb(d, 1.8, [[s * 4, -5], [s * 8, -6], [s * 7.5, -9]]); E(s * 7.8, -10.5, 2.8, 2.3, c); Pg(l, [[s * 6, -12], [s * 8, -15 - snap * .3], [s * 8.5, -11.5]]); Pg(c, [[s * 9, -11.5], [s * 11, -13.5 + snap], [s * 10.3, -10]]); R(s * 7 - .5, -11.5, 1, 1, cr); }
  E(0, -4.5, 6, 3.4, d); E(0, -5.2, 5.6, 3, c); E(-1, -6.8, 3.2, 1.1, l); E(0, -2.8, 3.6, 1.2, cr);
  for (const [x, y] of [[-3,-5],[2,-6],[3.5,-4.5],[-1,-4.4]]) R(x, y, 1, .8, d);
  for (const s of [-1, 1]) { limb(d, .9, [[s * 1.5, -7], [s * 2, -10]]); E(s * 2, -10.6, 1.2, 1.2, '#141414'); R(s * 2, -11.3, .6, .6, '#ffffff'); }
  R(-1, -3.8, 2, .6, '#5a140c');
}
const MOBDRAW = { crab: mCrab, scorpion: mScorpion, lizard: mLizard, vulture: mVulture, beetle: mBeetle, bird: mBird, zombie: mZombie, skeleton: mSkeleton, creeper: mCreeper, spider: mSpider, pig: mPig, chicken: mChicken, cow: mCow, mooshroom: mMooshroom, brown_mooshroom: mBrownMooshroom, penguin: mPenguin, sheep: mSheep, camel: mCamel, frog: mFrog,
  guardian: mGuardian, voidling: mVoidling, alligator: mGator, fish: mFish, shark: mShark, slime: mSlime, mummy: mMummy, yeti: mYeti, imp: mImp, bat: mBat, stalker: mStalker };
// biome gear for variants: [x, y, w, h, colour] around the head
const BIOGEAR = {
  snow: [[-5, -31, 10, 3, '#ffffff'], [-5, -28, 2, 6, '#ffffff']],
  desert: [[-4, -30, 8, 3, '#e6d49c'], [-6, -28, 2, 7, '#b8904a'], [-4, -28, 8, 1, '#a03a2a']],
  mushroom: [[-6, -31, 12, 3, '#c4302b'], [-4, -33, 8, 2, '#c4302b'], [-3, -31, 2, 1, '#fff4e4'], [2, -32, 2, 1, '#fff4e4']],
  ocean: [[-4, -30, 8, 2, '#1f7a6a'], [-5, -28, 1, 8, '#2a9a7a'], [2, -32, 1, 3, '#f08070'], [1, -31, 3, 1, '#f08070']],
  swamp: [[-4, -30, 8, 3, '#4a6a28'], [-4, -27, 1, 5, '#6a8a3a'], [2, -27, 1, 2, '#6a8a3a']],
  ash: [[-3, -31, 2, 2, '#ff7a1a'], [2, -33, 1, 4, '#ffd04a'], [-1, -31, 2, 2, '#e2500e']] };
// a mushroom growing from (x, y): stem h tall, cap w wide
function shroom(x, y, w, h, red) {
  const c = red ? '#d8302a' : '#946640';
  R(x - 1, y - h, 2, h, '#e8dcc0');
  Bx(x - w / 2, y - h - 2, w, 2.5, c); R(x - w / 2 + 1, y - h - 3, w - 2, 1, c);
  R(x - w / 2 + 1, y - h - 1.5, 1, 1, '#fff4e4'); if (w > 4) R(x + 1, y - h - 3, 1.5, 1, '#fff4e4');
}
function infested() {      // mycelium patches, shelf fungus, mushrooms everywhere and drifting spores
  for (const [x, y, w, h] of [[-4, -28, 3, 2], [-1, -23, 2, 1], [-4, -19, 3, 3], [1, -15, 3, 2], [-3, -9, 2, 4], [1, -5, 3, 2], [5, -20, 2, 2]]) R(x, y, w, h, '#cbb8d8');
  for (const [x, y, w] of [[-8, -19, 5], [-9, -14, 6], [2, -7, 4], [-7, -5, 4]]) { R(x, y, w, 1.5, '#b88a5e'); R(x + 1, y + 1.5, w - 1, 1, '#e8dcc0'); }
  shroom(-2, -28, 11, 3, true); shroom(4, -28, 6, 2, false); shroom(-6, -21, 7, 3, false); shroom(8, -20, 5, 2, true);
  shroom(0, -15, 4, 1, true); shroom(3, -10, 4, 1, false); shroom(-4, -6, 5, 1, true); shroom(11, -19, 3, 1, false);
  for (let i = 0; i < 6; i++) R(Math.sin(G.time * 2 + i * 2) * 10, -4 - ((G.time * 5 + i * 7) % 32), 1, 1, '#f0e6cc');
}
function frostCloak() {    // tattered cloak behind a snow skeleton
  Pg('#47667f', [[-1, -22], [-6, -21], [-10, -5], [-8, -7], [-7, -2], [-5, -6], [-3, -3], [-2, -12]]);
  Pg('#5f84a0', [[-2, -22], [-6, -20], [-7, -9], [-4, -12]]);
}
function frostGear() {     // hood, snowy shoulders, torn tunic, ice crystals and icicles
  R(-5, -31, 10, 3, '#6f90ac'); R(-5, -28, 2, 8, '#6f90ac'); R(-5, -31, 10, 1, '#ffffff'); R(-3, -28, 7, 1, '#47667f');
  Pg('#bfeaff', [[-3, -31], [-2, -37], [0, -31]]); Pg('#e8f8ff', [[1, -31], [3, -35], [4, -31]]);
  R(-4, -21, 8, 2, '#6f90ac'); R(-6, -22, 5, 2, '#ffffff'); R(2, -22, 3, 1.5, '#ffffff');
  R(-3, -14, 6, 2, '#47667f'); R(-3, -12, 2, 4, '#6f90ac'); R(1, -12, 2, 2, '#6f90ac');
  for (const [x, y, h] of [[3, -28, 2], [-4, -19, 3], [5, -19, 3], [8, -19, 2]]) R(x, y, 1, h, '#bfeaff');
  R(-2, -25, 1, 1, '#e0faff'); R(2, -25, 1, 1, '#e0faff');
  for (let i = 0; i < 4; i++) R(Math.sin(G.time + i * 2) * 9, -34 + ((G.time * 6 + i * 9) % 32), 1, 1, '#ffffff');
}
// custom gear: [drawn behind the body, drawn over it]
const MOBGEAR = { snow_creeper: [null, () => {}], snow_skeleton: [frostCloak, frostGear], snow_zombie: [null, frostGear], mushroom_zombie: [null, infested], mushroom_skeleton: [null, infested] };
// animals are painted once per animation frame, then reused as images
const SPRITE = new Map(), CACHED = new Set(['fish', 'pig', 'chicken', 'cow', 'sheep', 'camel', 'mooshroom', 'brown_mooshroom', 'penguin', 'frog']);
let spriteT = 0;
function drawCached(e, ox, oy) {
  if (spriteT !== T) { SPRITE.clear(); spriteT = T; }
  const fish = e.type === 'fish', u = T / 16, N = 16;
  if (fish && e.hue === undefined) e.hue = rand() * 4 | 0;
  const moving = Math.abs(e.vx) > .2 && e.onGround, ph = fish ? e.walk * 3 + G.time * 5 : e.walk;
  const fr = fish || moving ? ((Math.round(ph / 6.2832 * N) % N) + N) % N : -1;
  const air = e.type === 'frog' && !e.onGround, hurt = e.hurt > 0 ? 1 : 0, key = [e.type, fr, e.hue, hurt, air].join();
  let c = SPRITE.get(key);
  if (!c) {
    c = cv(Math.ceil(40 * u * dpr), Math.ceil(42 * u * dpr));
    const main = ctx, a = fr * 6.2832 / N;
    ctx = c.getContext('2d'); ctx.scale(u * dpr, u * dpr); ctx.translate(20, 36); MT = hurt;
    MOBDRAW[e.type]({ walk: fish ? (a - G.time * 5) / 3 : a, vx: fr < 0 ? 0 : 1, vy: 0, onGround: !air, hue: e.hue });
    ctx = main; MT = 0; SPRITE.set(key, c);
  }
  ctx.save(); ctx.translate(Math.round((e.x + e.w / 2) * T - ox), Math.round((e.y + e.h) * T - oy)); ctx.scale(e.face, 1);
  if (fish) { ctx.translate(0, -4 * u); ctx.rotate(clamp(e.vy * .15, -.35, .35)); ctx.translate(0, 4 * u); }
  ctx.drawImage(c, -20 * u, -36 * u, c.width / dpr, c.height / dpr);
  ctx.restore();
}
function drawMob(e, ox, oy) {
  if (CACHED.has(e.type)) return drawCached(e, ox, oy);
  const d = MOBDEF[e.type], f = MOBDRAW[d.base || e.type]; if (!f) return;
  MT = e.hurt > 0 ? 1 : 0;
  ctx.save(); ctx.translate(Math.round((e.x + e.w / 2) * T - ox), Math.round((e.y + e.h) * T - oy)); { const sc = d.sc || 1; ctx.scale(T / 16 * e.face * sc, T / 16 * sc); }      // sc: the imp boss is drawn bigger than its art grid
  const [behind, over] = MOBGEAR[e.type] || [];
  if (behind) behind();
  PAL = d.pal || null; f(e); PAL = null;
  if (over) over();
  else if (d.biome) { if (d.base === 'creeper') ctx.translate(0, 3); for (const g of BIOGEAR[d.biome]) R(...g); }
  ctx.restore(); MT = 0;
}
function drawArrow(a, ox, oy) {
  if (a.ball || a.quill) return;      // fireballs and vulture feathers are drawn after the lighting pass (drawBossFx) so they glow in the dark
  if (a.fire) { ctx.fillStyle = '#ff7a1a'; ctx.fillRect(a.x * T - ox - T * .15, a.y * T - oy - T * .15, T * .3, T * .3); return; }
  ctx.save(); ctx.translate(Math.round(a.x * T - ox), Math.round(a.y * T - oy));
  ctx.rotate(a.stuck ? a.ang || 0 : Math.atan2(a.vy, a.vx)); if (!a.stuck) a.ang = Math.atan2(a.vy, a.vx);
  ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = Math.max(2, T * .06); ctx.beginPath(); ctx.moveTo(-T * .5, 0); ctx.lineTo(T * .2, 0); ctx.stroke();
  ctx.fillStyle = '#bbb'; ctx.beginPath(); ctx.moveTo(T * .32, 0); ctx.lineTo(T * .16, -T * .07); ctx.lineTo(T * .16, T * .07); ctx.fill();
  ctx.strokeStyle = '#eee'; ctx.beginPath(); ctx.moveTo(-T * .5, 0); ctx.lineTo(-T * .58, -T * .07); ctx.moveTo(-T * .5, 0); ctx.lineTo(-T * .58, T * .07); ctx.stroke();
  ctx.restore();
}

function drawBossFx(ox, oy) {      // glows drawn after the darkness pass so they shine in caves: the imp's halo (it swells while charging a nova) and its fireballs
  for (const m of mobs) {
    if (m.type !== 'imp' || m.dead) continue;
    const x = (m.x + m.w / 2) * T - ox, y = (m.y + m.h / 2) * T - oy, rage = m.hp < MOBDEF.imp.hp / 2, wind = m.charge > 0 ? 1 - m.charge / 1.1 : 0;
    const r = T * (1.9 + wind * 2.4) * (1 + Math.sin(G.time * (rage ? 14 : 8)) * .06);
    if (x < -r || x > cw + r || y < -r || y > ch + r) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,' + (rage ? 110 : 170) + ',40,' + ((rage ? .4 : .26) + wind * .3) + ')'); g.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (const m of mobs) {      // Vulture King: burning eye, red aura when enraged, and a marker where a dive bomb is about to land
    if (m.type !== 'vulture' || m.dead) continue;
    const o = vulturePose(m), u = T / 16, bx = (m.x + m.w / 2) * T - ox, by = (m.y + m.h) * T - oy;
    if (bx < -T * 8 || bx > cw + T * 8) continue;
    if (o.rage) {
      const y = by - T * 1.2, r = T * 3.6 * (1 + Math.sin(G.time * 10) * .05), g = ctx.createRadialGradient(bx, y, 0, bx, y, r);
      g.addColorStop(0, 'rgba(255,40,30,.28)'); g.addColorStop(1, 'rgba(255,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(bx - r, y - r, r * 2, r * 2);
    }
    const c = Math.cos(o.tilt), s = Math.sin(o.tilt), ex = 21.7, ey = -37.4 + 18;
    const x = bx + m.face * (c * ex - s * ey) * u, y = by + (s * ex + c * ey - 18) * u, r = u * (m.act === 'wind' ? 11 : 6);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, o.rage ? 'rgba(255,60,30,.9)' : 'rgba(255,200,40,.85)'); g.addColorStop(1, 'rgba(255,80,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    if (m.act === 'aim' || m.act === 'plunge') {
      const col = Math.floor(m.x + m.w / 2);
      for (let k = Math.floor(m.y + m.h), end = k + 18; k < end; k++) if (solidAt(col, k)) {
        ctx.strokeStyle = 'rgba(255,50,30,' + (.55 + Math.sin(G.time * 18) * .35) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(bx, k * T - oy, T * 3.8, T * .35, 0, 0, 7); ctx.stroke(); break;
      }
    }
  }
  for (const a of arrows) {
    if (!a.quill) continue;
    if (!a.stuck) a.ang = Math.atan2(a.vy, a.vx);
    ctx.save(); ctx.translate(a.x * T - ox, a.y * T - oy); ctx.rotate(a.ang || 0); ctx.scale(T / 16, T / 16); MT = 0;
    Pg('#c060f0', [[8, 0], [-2, -3.2], [-9, -2], [-6, 0], [-9, 2], [-2, 3.2]]);
    Pg('#2b1f36', [[6.5, 0], [-2, -2], [-7, -1.2], [-5, 0], [-7, 1.2], [-2, 2]]);
    R(-8, -.4, 15, .8, '#efe6d2');
    ctx.restore();
  }
  for (const a of arrows) {
    if (!a.ball) continue;
    const x = a.x * T - ox, y = a.y * T - oy, r = T * (.5 + Math.sin(G.time * 28 + a.x * 5) * .05);
    if (x < -r || x > cw + r || y < -r || y > ch + r) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const C = a.ice ? ['#ffffff', '#bfeaff', 'rgba(90,180,240,.5)', 'rgba(60,140,255,0)'] : ['rgba(255,245,190,1)', 'rgba(255,170,40,.95)', 'rgba(255,80,10,.45)', 'rgba(255,40,0,0)'];
    [0, .3, .7, 1].forEach((t, i) => g.addColorStop(t, C[i]));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
}
function drawBossBars(ox, oy) {      // floating health bar over each boss (alligator, shark, imp): coloured fill, a pale trail where the latest hits landed, a tick at half health where it turns enraged
  const bw = Math.round(clamp(T * 3.4, 90, 180)), bh = 8;
  ctx.save(); ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const m of mobs) {
    const bs = BOSS[m.type]; if (!bs || m.dead || m.type === 'void') continue;      // the Void's bar is pinned to the screen (drawVoidBar)
    const max = m.max || MOBDEF[m.type].hp, f = clamp(m.hp / max, 0, 1), cx = Math.round((m.x + m.w / 2) * T - ox), x = cx - (bw >> 1), top = m.y * T - oy;
    if (cx < -bw || cx > cw + bw || top > ch + 40 || top < -80) continue;
    const y = Math.max(22, Math.round(top - bs.bar * T)), rage = f < .5;
    if (m.trail === undefined || m.trail < m.hp) m.trail = m.hp; else m.trail += (m.hp - m.trail) * .04;
    ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(x - 2, y - 2, bw + 4, bh + 4);
    ctx.fillStyle = '#2b0d0d'; ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = '#f0e2c8'; ctx.fillRect(x, y, bw * clamp(m.trail / max, 0, 1), bh);
    ctx.fillStyle = rage ? '#ff3b1f' : bs.col; ctx.fillRect(x, y, bw * f, bh);
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x, y, bw * f, 2);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x + (bw >> 1), y, 1, bh);
    const label = bs.name + (rage ? ' · ENRAGED' : '') + '  ' + Math.ceil(m.hp) + ' / ' + max;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(label, cx, y - 5);
    ctx.fillStyle = rage ? '#ffb0a0' : '#ffffff'; ctx.fillText(label, cx, y - 5);
  }
  ctx.restore();
  drawVoidBar();
}
function voidBarRect() {      // top centre; drops below the info line on narrow windows
  const w = Math.min(460, cw - 40), x = Math.round((cw - w) / 2);
  return { x, w, y: x < 430 ? 46 : 24 };
}
function drawVoidBar() {      // on screen for as long as the Void lives, however far away it is
  const m = theVoid(); if (!m) return;
  const { x, y, w } = voidBarRect(), h = 14, f = clamp(m.hp / m.max, 0, 1);
  if (m.trail === undefined || m.trail < m.hp) m.trail = m.hp; else m.trail += (m.hp - m.trail) * .04;
  ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#1c0630'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#f0d8ff'; ctx.fillRect(x, y, w * clamp(m.trail / m.max, 0, 1), h);
  ctx.fillStyle = '#8a2be2'; ctx.fillRect(x, y, w * f, h);
  ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x, y, w * f, 3);
  const label = 'THE VOID · Phase ' + m.phase + (m.phase < 5 ? ' of 4  ' : '  ') + Math.ceil(m.hp) + ' / ' + m.max;
  ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(label, cw / 2, y - 7);
  ctx.fillStyle = '#f0d8ff'; ctx.fillText(label, cw / 2, y - 7);
  ctx.restore();
}
function drawHeart(x, y, s, fill) {
  const path = () => {
    ctx.beginPath(); ctx.moveTo(x + s / 2, y + s * .92);
    ctx.bezierCurveTo(x - s * .25, y + s * .45, x + s * .1, y - s * .2, x + s / 2, y + s * .28);
    ctx.bezierCurveTo(x + s * .9, y - s * .2, x + s * 1.25, y + s * .45, x + s / 2, y + s * .92); ctx.closePath();
  };
  path(); ctx.fillStyle = '#3a1010'; ctx.fill();
  if (fill > 0) { ctx.save(); path(); ctx.clip(); ctx.fillStyle = '#e03030'; ctx.fillRect(x - 2, y - 2, (s + 4) * (fill >= 1 ? 1 : .5), s + 4); ctx.restore(); }
  path(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke();
}
function drawDrum(x, y, s, fill) {
  ctx.fillStyle = '#3a2410'; ctx.beginPath(); ctx.arc(x + s * .42, y + s * .4, s * .42, 0, 7); ctx.fill();
  if (fill > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(x - 2, y - 2, (s + 4) * (fill >= 1 ? 1 : .5), s + 4); ctx.clip();
    ctx.fillStyle = '#c0732a'; ctx.beginPath(); ctx.arc(x + s * .42, y + s * .4, s * .36, 0, 7); ctx.fill();
    ctx.fillStyle = '#e29a4a'; ctx.beginPath(); ctx.arc(x + s * .34, y + s * .32, s * .14, 0, 7); ctx.fill(); ctx.restore();
  }
  ctx.strokeStyle = '#eee'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + s * .66, y + s * .68); ctx.lineTo(x + s * .95, y + s * .95); ctx.stroke();
}
const FXICON = {};
function fxIcon(id) {
  if (!FXICON[id]) {
    const d = EFFECTS[id], c = cv(8, 8), g = c.getContext('2d');
    d.art.forEach((row, y) => { for (let x = 0; x < 8; x++) if (row[x] !== '.') { g.fillStyle = row[x] === '+' ? '#ffffff' : d.col; g.fillRect(x, y, 1, 1); } });
    FXICON[id] = c;
  }
  return FXICON[id];
}
function drawEffects() {      // top-right list: icon, name, seconds left and a draining bar
  const w = 178, h = 30, x = cw - w - 10;
  let y = cw < 900 ? 46 : 10;      // on narrow windows, stay clear of the info line
  if (theVoid()) { const b = voidBarRect(); if (b.x + b.w > x - 8) y = b.y + 24; }      // and of the Void's bar
  ctx.save(); ctx.textBaseline = 'middle';
  for (const id in EFFECTS) {
    const t = p.fx[id]; if (!t) continue;
    const d = EFFECTS[id];
    ctx.fillStyle = 'rgba(18,18,26,.78)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = d.bad ? '#a55' : '#5a5'; ctx.fillRect(x + 1, y + 1, 3, h - 2);
    ctx.drawImage(fxIcon(id), x + 8, y + 7, 16, 16);
    ctx.font = '12px "Courier New", ui-monospace, monospace'; ctx.fillStyle = '#fff';
    ctx.textAlign = 'left'; ctx.fillText(d.name, x + 30, y + 12);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd34a'; ctx.fillText(d.aura ? '' : Math.ceil(t) + 's', x + w - 6, y + 12);
    ctx.fillStyle = d.col; ctx.fillRect(x + 30, y + 22, (w - 36) * clamp(t / d.dur, 0, 1), 3);
    y += h + 5;
  }
  ctx.restore();
}
function drawHUD() {
  drawEffects();
  const s = 17, gap = 19, y = hbRect.top - s - 10;
  const x0 = hbRect.left, x1 = hbRect.left + hbRect.width;
  const bob = p.hp <= 6 ? (Math.floor(G.time * 8) % 2) : 0;
  for (let i = 0; i < 10 && !G.creative; i++) {
    const v = p.hp - i * 2; drawHeart(x0 + i * gap, y + (bob && i % 2 ? 2 : 0), s, v >= 2 ? 1 : v >= 1 ? .5 : 0);
  }
  for (let i = 10; i < maxHp() / 2 && !G.creative; i++) {      // Blockland Core bonus hearts, in a second row
    const v = p.hp - i * 2; drawHeart(x0 + (i - 10) * gap, y - gap - 2, s, v >= 2 ? 1 : v >= 1 ? .5 : 0); ctx.strokeStyle = '#5cffc0'; ctx.stroke();
  }
  vgHud(y);
  for (let i = 0; i < 10 && !G.creative; i++) {
    const v = p.food - i * 2, x = x1 - (i + 1) * gap + 2; drawDrum(x, y, s, v >= 2 ? 1 : v >= 1 ? .5 : 0);
  }
  if (p.air < 10) {
    const n = Math.ceil(p.air); ctx.fillStyle = 'rgba(170,220,255,.85)'; ctx.strokeStyle = '#1a4a8a'; ctx.lineWidth = 1.5;
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x1 - (i + 1) * gap + 10, y - 12, 6, 0, 7); ctx.fill(); ctx.stroke(); }
  }
  if (p.bowT > .05) {
    const f = Math.min(1, p.bowT);
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(cw / 2 - 42, y - 20, 84, 9);
    ctx.fillStyle = f >= 1 ? '#7fd36a' : '#ffd34a'; ctx.fillRect(cw / 2 - 40, y - 18, 80 * f, 5);
  }
}

function cellBright(wx, wy, BRP, dm) {      // how brightly a cell is drawn: 0 black, 1 full light
  let L = 0;
  if (wx >= 0 && wx < W && wy >= 0 && wy < H) { const i = wy * W + wx; L = Math.max(skyL[i] * dm, blkL[i]); }
  else if (wy < 0) L = 15 * dm;
  const b = Math.pow(L / 15, BRP.gam);
  return BRP.lift ? BRP.min + (1 - BRP.min) * b : Math.max(b, BRP.min);
}
function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
  if (!world) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch); return; }
  const ox = Math.round(cam.x * T), oy = Math.round(cam.y * T);
  drawSky(ox, oy);
  const tx0 = Math.floor(ox / T), ty0 = Math.floor(oy / T), tx1 = Math.ceil((ox + cw) / T), ty1 = Math.ceil((oy + ch) / T);
  // tiles
  for (let ty = ty0; ty <= ty1; ty++) {
    if (ty < 0 || ty >= H) continue;
    const sy = ty * T - oy;
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || tx >= W) continue;
      const idx = ty * W + tx, id = world[idx], sx = tx * T - ox, under = ty >= surfY[tx];
      if (id === 0) { if (under) ctx.drawImage(TEX_BACK, sx, sy, T, T); continue; }
      const grey = id === B.WATER && biomeAt(tx) === 'mushroom';
      if (id === B.WATER && !under && ty > SEA) { ctx.fillStyle = grey ? '#44474d' : '#123a70'; ctx.fillRect(sx, sy, T, T); }   // deep water hides the hills
      if ((!OPQ[id] || TRAPDOOR[id]) && under) ctx.drawImage(TEX_BACK, sx, sy, T, T);
      if (WET[id]) { if (ty > SEA) { ctx.fillStyle = '#123a70'; ctx.fillRect(sx, sy, T, T); } ctx.drawImage(TEX[B.WATER], sx, sy, T, T); }
      if (FLUID[id]) {
        const lv = flv[idx], upid = ty > 0 ? world[idx - W] : 0;
        let hh = 1;
        if (upid !== id && !WET[upid]) hh = lv >= 8 ? .9 : Math.max(.14, lv / 8 * .8 + .06);
        const dh = Math.round(T * hh);
        const tex = grey ? TEX_GREY : TEX[id];
        ctx.drawImage(tex, 0, tex.height * (1 - hh), tex.width, tex.height * hh, sx, sy + T - dh, T, dh);
        if (id === B.WATER && upid === 0) { ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(sx, sy + T - dh, T, 2); }
        continue;
      }
      ctx.drawImage(TRAPDOOR[id] ? trapTex(idx, id) : IS_CHEST[id] ? chestTex(tx, ty, id) : TEX[id], sx, sy, T, T);
    }
  }
  // crack overlay
  if (p.mine && p.mine.need > 0) {
    const st = clamp(Math.floor(p.mine.t / p.mine.need * 10), 0, 9);
    ctx.drawImage(CRACK[st], p.mine.x * T - ox, p.mine.y * T - oy, T, T);
  }
  // items
  for (const e of items) {
    const bob = Math.sin(G.time * 3 + e.x * 2) * .05, s = T * .45;
    ctx.drawImage(ICON[e.k], Math.round((e.x + .15) * T - ox - s / 2), Math.round((e.y + .1 + bob) * T - oy - s / 2 + T * .1), s, s);
  }
  // primed TNT
  for (const t of tnts) {
    const sx = Math.round(t.x * T - ox), sy = Math.round(t.y * T - oy);
    ctx.drawImage(TEX[B.TNT], sx, sy, T * .9, T * .9);
    if (Math.floor(t.fuse * 5) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fillRect(sx, sy, T * .9, T * .9); }
  }
  // mobs
  for (const m of mobs) {      // skip anything well off screen
    const x = m.x * T - ox, y = m.y * T - oy, pad = 6 * T;
    if (x < cw + pad && x + m.w * T > -pad && y < ch + pad && y + m.h * T > -pad) drawMob(m, ox, oy);
  }
  // arrows
  for (const a of arrows) drawArrow(a, ox, oy);
  // player
  if (G.state !== 'dead') {
    if (p.inv > 0 && Math.floor(p.inv * 14) % 2 === 0 && p.hurtT <= 0) ctx.globalAlpha = .55;
    drawPlayer(ox, oy); ctx.globalAlpha = 1;      // player.js: new skin + the worn armor pieces
  }
  drawPeers(ox, oy);
  // boats (drawn after the player so the hull hides the rider's legs)
  for (const b of boats) drawBoat(b, ox, oy);
  // particles
  for (const q of parts) {
    ctx.globalAlpha = clamp(q.life / q.max * 1.5, 0, 1); ctx.fillStyle = q.col;
    const s = Math.max(2, q.size * T); ctx.fillRect(Math.round(q.x * T - ox - s / 2), Math.round(q.y * T - oy - s / 2), s, s);
  }
  ctx.globalAlpha = 1;
  // lighting overlay
  const lw = tx1 - tx0 + 1, lh = ty1 - ty0 + 1;
  if (!lightCv) { lightCv = cv(1, 1); lightCtx = lightCv.getContext('2d'); }
  if (lightCv.width !== lw || lightCv.height !== lh) { lightCv.width = lw; lightCv.height = lh; lightImg = lightCtx.createImageData(lw, lh); }
  if (!lightImg) lightImg = lightCtx.createImageData(lw, lh);
  const dd = lightImg.data, BRP = BR[G.bright], dm = BRP.dm0 + (1 - BRP.dm0) * dayf;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const wx = tx0 + x, wy = ty0 + y, o = (y * lw + x) * 4;
    const b = cellBright(wx, wy, BRP, dm);
    dd[o] = BRP.tint[0]; dd[o + 1] = BRP.tint[1]; dd[o + 2] = BRP.tint[2]; dd[o + 3] = Math.round((1 - b) * 255);
  }
  lightCtx.putImageData(lightImg, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lightCv, tx0 * T - ox, ty0 * T - oy, lw * T, lh * T);
  ctx.imageSmoothingEnabled = false;
  // alligator eyes glow through the dark
  for (const a of mobs) {
    if (a.type !== 'alligator' || a.grab > 0) continue;
    const g = gatorGape(a), ex = 18 + 3 * Math.cos(g) - 8.5 * Math.sin(g), ey = -8 - 3 * Math.sin(g) - 8.5 * Math.cos(g);
    const x = (a.x + a.w / 2) * T - ox + a.face * ex * T / 16, y = (a.y + a.h) * T - oy + ey * T / 16, u = T / 16;
    ctx.fillStyle = 'rgba(255,60,0,.3)'; ctx.fillRect(x - u * 3, y - u * 2, u * 6, u * 4);
    ctx.fillStyle = a.hp < MOBDEF.alligator.hp / 2 ? '#ff2010' : '#ffb000'; ctx.fillRect(x - u, y - u / 2, u * 2, u);
  }
  if (!G.cine) drawFear();      // under the Void, so it still glows through
  vgDraw(ox, oy); drawVoids(ox, oy); drawBossFx(ox, oy); if (!G.cine) drawBossBars(ox, oy);      // boss glows and health bars sit above the darkness pass
  if (p.fx.burnt && G.state !== 'dead') {      // flames licking up the player, drawn after the darkness pass so they glow
    const u = T / 16;
    for (let i = 0; i < 7; i++) {
      const x = (p.x + p.w * (i + .5) / 7) * T - ox, y = (p.y + p.h - (i % 3) * .35) * T - oy, hh = u * (6 + 3 * Math.sin(G.time * 17 + i * 2.3));
      ctx.fillStyle = 'rgba(255,110,20,.8)'; ctx.fillRect(x - u, y - hh, u * 2, hh); ctx.fillStyle = 'rgba(255,215,70,.9)'; ctx.fillRect(x - u / 2, y - hh * .55, u, hh * .55);
    }
  }
  // target outline (white = usable, red = in reach but blocked from view)
  if (G.state === 'play' && !G.invOpen && !G.paused && !G.cine) {
    const mw = mouseWorld(), tx = Math.floor(mw.x), ty = Math.floor(mw.y);
    if (reachOK(tx, ty)) {
      ctx.strokeStyle = canTarget(tx, ty) ? 'rgba(255,255,255,.85)' : 'rgba(255,90,90,.6)'; ctx.lineWidth = 2;
      ctx.strokeRect(tx * T - ox + 1, ty * T - oy + 1, T - 2, T - 2);
    }
  }
  if (!G.cine) { drawSafeZone(ox, oy); drawNames(ox, oy); }
  // underwater tint / damage flash
  if (p.headWater) { ctx.fillStyle = biomeAt(Math.floor(p.x)) === 'mushroom' ? 'rgba(90,95,100,.35)' : 'rgba(30,80,190,.35)'; ctx.fillRect(0, 0, cw, ch); }
  if (p.hurtT > 0) { ctx.fillStyle = `rgba(255,0,0,${p.hurtT * .6})`; ctx.fillRect(0, 0, cw, ch); }
  if (p.chill > 0 || p.fx.frost) { ctx.fillStyle = 'rgba(140,210,255,.2)'; ctx.fillRect(0, 0, cw, ch); }
  if (p.fx.poison) { ctx.fillStyle = 'rgba(90,190,40,.1)'; ctx.fillRect(0, 0, cw, ch); }
  if (G.fade > 0) { ctx.fillStyle = `rgba(0,0,12,${Math.min(1, G.fade)})`; ctx.fillRect(0, 0, cw, ch); }
  if (G.cine) cineDraw(ox, oy); else if (G.state !== 'menu') drawHUD();
}

/* =====================================================================
   UI (hotbar, inventory, crafting, menus)
   ===================================================================== */
const hotbarEl = $('#hotbar'), invGrid = $('#invgrid'), cursorEl = $('#cursoritem');
const hotSlots = [], invSlots = new Array(36);
function mkSlot(i, withNum) {
  const el = document.createElement('div'); el.className = 'slot';
  const img = new Image(); img.alt = ''; img.draggable = false;
  const cnt = document.createElement('span'); cnt.className = 'cnt';
  el.appendChild(img); el.appendChild(cnt);
  if (withNum) { const n = document.createElement('span'); n.className = 'num'; n.textContent = i + 1; el.appendChild(n); }
  return { el, img, cnt, key: null, i };
}
function paintSlot(s, st) {
  const k = st ? st.k : null;
  if (k !== s.key) {
    s.key = k;
    if (k) { s.img.src = ICON_URL[k]; s.img.style.visibility = 'visible'; s.el.title = ITEMS[k].name + (ITEMS[k].desc ? '\n' + ITEMS[k].desc : ''); }
    else { s.img.style.visibility = 'hidden'; s.el.title = ''; }
  }
  const t = st && st.n > 1 ? String(st.n) : '';
  if (s.cnt.textContent !== t) s.cnt.textContent = t;
}
function buildUI() {
  for (let i = 0; i < 9; i++) {
    const s = mkSlot(i, true); hotSlots.push(s); hotbarEl.appendChild(s.el);
    s.el.addEventListener('mousedown', e => { e.stopPropagation(); e.preventDefault(); selectSlot(i); });
    s.el.addEventListener('contextmenu', e => e.preventDefault());
  }
  const order = []; for (let i = 9; i < 36; i++) order.push(i); order.push('gap'); for (let i = 0; i < 9; i++) order.push(i);
  for (const i of order) {
    if (i === 'gap') { const g = document.createElement('div'); g.className = 'gap'; invGrid.appendChild(g); continue; }
    const s = mkSlot(i, false); invSlots[i] = s; invGrid.appendChild(s.el);
    s.el.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); slotClick(inv, i, e.button, e.shiftKey); });
    s.el.addEventListener('contextmenu', e => e.preventDefault());
  }
}
const chestSlots = [], armorSlots = [], ARMLBL = ['Helm', 'Chest', 'Legs', 'Boots'];
function buildUI2() {
  for (let i = 0; i < 54; i++) {
    const sl = mkSlot(i, false); chestSlots[i] = sl; $('#chestgrid').appendChild(sl.el);
    sl.el.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); if (G.chest) slotClick(G.chest, i, e.button, e.shiftKey); });
    sl.el.addEventListener('contextmenu', e => e.preventDefault());
  }
  for (let i = 0; i < 4; i++) {
    const sl = mkSlot(i, true); sl.el.querySelector('.num').textContent = ARMLBL[i]; armorSlots[i] = sl; $('#armorrow').appendChild(sl.el);
    sl.el.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); slotClick(armor, i, e.button, e.shiftKey); });
    sl.el.addEventListener('contextmenu', e => e.preventDefault());
  }
}
function selectSlot(i) {
  if (p.sel === i) return; p.sel = i; p.mine = null; p.bowT = 0; G.uiDirty = true; showItemName();
}
let itemNameT = 0;
function showItemName() {
  const s = inv[p.sel], el = $('#itemname');
  if (!s) { el.classList.remove('show'); return; }
  el.textContent = ITEMS[s.k].name; el.classList.add('show'); clearTimeout(itemNameT); itemNameT = setTimeout(() => el.classList.remove('show'), 1600);
}
function quickMove(i) {
  const st = inv[i]; if (!st) return;
  const [a, b] = i >= 9 ? [0, 9] : [9, 36], ms = maxStack(st.k);
  for (let j = a; j < b && st.n > 0; j++) { const s = inv[j]; if (s && s.k === st.k && s.n < ms) { const m = Math.min(ms - s.n, st.n); s.n += m; st.n -= m; } }
  for (let j = a; j < b && st.n > 0; j++) { if (!inv[j]) { inv[j] = { k: st.k, n: st.n }; st.n = 0; } }
  if (st.n <= 0) inv[i] = null;
}
function slotClick(arr, i, btn, shift) {
  const st = arr[i], isArm = arr === armor;
  if (isArm && btn === 2) btn = 0;
  if (shift && btn === 0 && !cursorStack) {
    if (!st) return;
    const ai = ITEMS[st.k].armor ? ARMSLOTS.indexOf(ITEMS[st.k].armor) : -1;
    if (isArm) { if (!addItem(st.k, st.n)) arr[i] = null; }
    else if (arr === inv && ai >= 0 && !armor[ai]) { armor[ai] = st; arr[i] = null; }
    else if (G.chest) {
      const dst = arr === inv ? G.chest : inv, len = dst.length, ms = maxStack(st.k);
      let n = st.n;
      for (let j = 0; j < len && n > 0; j++) { const t = dst[j]; if (t && t.k === st.k && t.n < ms) { const m = Math.min(ms - t.n, n); t.n += m; n -= m; } }
      for (let j = 0; j < len && n > 0; j++) if (!dst[j]) { const m = Math.min(ms, n); dst[j] = { k: st.k, n: m }; n -= m; }
      if (n <= 0) arr[i] = null; else st.n = n;
    } else if (arr === inv) quickMove(i);
    G.uiDirty = true; return;
  }
  if (btn === 0) {
    if (!cursorStack) { if (st) { cursorStack = st; arr[i] = null; } }
    else if (isArm && ITEMS[cursorStack.k].armor !== ARMSLOTS[i]) return;
    else if (!st) { arr[i] = cursorStack; cursorStack = null; }
    else if (st.k === cursorStack.k && maxStack(st.k) > 1) {
      const m = Math.min(maxStack(st.k) - st.n, cursorStack.n); st.n += m; cursorStack.n -= m; if (cursorStack.n <= 0) cursorStack = null;
    } else { arr[i] = cursorStack; cursorStack = st; }
  } else if (btn === 2) {
    if (!cursorStack) { if (st) { const h = Math.ceil(st.n / 2); cursorStack = { k: st.k, n: h }; st.n -= h; if (st.n <= 0) arr[i] = null; } }
    else if (!st) { arr[i] = { k: cursorStack.k, n: 1 }; cursorStack.n--; if (cursorStack.n <= 0) cursorStack = null; }
    else if (st.k === cursorStack.k && st.n < maxStack(st.k)) { st.n++; cursorStack.n--; if (cursorStack.n <= 0) cursorStack = null; }
  }
  G.uiDirty = true;
}
const CRAFT_CATS = [
  ['all', 'All Recipes', 'table'], ['tools', 'Tools', 'iron_pickaxe'], ['weapons', 'Weapons & Ammo', 'iron_sword'], ['armor', 'Armor', 'iron_chestplate'],
  ['build', 'Building Blocks', 'stone_brick'], ['decor', 'Furniture & Lighting', 'bed_red'], ['metals', 'Ingots, Gems & Storage', 'iron_ingot'],
  ['food', 'Food & Healing', 'bread'], ['misc', 'Materials & Misc', 'string'], ['eggs', 'Spawn eggs', 'spawn_pig']];
const CRAFT_SECTION = ['Ready to craft', 'Needs a station nearby', 'Missing materials'];
const craftUI = { tab: 'all', q: '', only: false, sel: null, heads: [], empty: null };
const TOOLORD = { pick: 0, axe: 1, shovel: 2, hoe: 3 };
const DECOR = new Set(['creation_altar', 'furnace', 'chest', 'ladder', 'torch', 'glowstone', 'sun_lamp', 'magma', 'slime_block']);
const GEMS = new Set(['coal', 'diamond', 'ruby', 'emerald', 'voidite']);
function catOf(r) {
  const k = r.out, it = ITEMS[k];
  if (it.armor) return 'armor';
  if (it.scythe || it.tool === 'sword' || it.bow || k === 'arrow' || k === 'tnt') return 'weapons';
  if (it.tool || it.bucket || it.boat || k === 'lighter' || it.bonemeal) return 'tools';
  if (it.food || it.heal || it.potion) return 'food';
  if (it.bed || it.door || it.trapdoor || DECOR.has(k) || IS_CHEST[it.block] || /wool$/.test(k) || (it.block !== undefined && IS_TABLE[it.block])) return 'decor';
  if (/_(ingot|block)$/.test(k) || GEMS.has(k)) return 'metals';
  if (it.block !== undefined) return 'build';
  return 'misc';
}
function recipeOrder(r, i) {          // keeps tools grouped by type then tier, armor by set then slot, everything else in definition order
  const it = ITEMS[r.out]; let a = 50, b = 0;
  if (it.armor) { a = it.tot; b = ARMSLOTS.indexOf(it.armor); }
  else if (it.tool === 'sword') { a = 0; b = it.tier; }
  else if (it.bow) a = 1; else if (r.out === 'arrow') a = 2; else if (r.out === 'tnt') a = 3;
  else if (it.tool) { a = TOOLORD[it.tool] === undefined ? 4 : TOOLORD[it.tool]; b = it.tier; }
  else if (it.bucket || it.boat || r.out === 'lighter' || it.bonemeal) a = 8;
  else if (r.cat === 'decor') a = it.block !== undefined && IS_TABLE[it.block] ? 0 : r.out === 'furnace' ? 1 : r.out === 'chest' ? 2 : it.door ? 3 : it.trapdoor ? 3.2 : r.out === 'ladder' ? 3.5 : it.bed ? 4 : /wool$/.test(r.out) ? 7 : 5;
  else if (r.cat === 'metals') a = /_block$/.test(r.out) ? 1 : /_ingot$/.test(r.out) ? 0 : 2;
  return a * 10000 + b * 200 + i;
}
RECIPES.forEach((r, i) => { r.cat = catOf(r); r.ord = recipeOrder(r, i); });
function stationName(s) { return s === 'table' ? 'Crafting Table' : s === 'altar' ? 'Creation Altar' : 'Furnace'; }
function maxCraft(r) { let m = 99; for (const k in r.in) m = Math.min(m, Math.floor(haveIng(k) / r.in[k])); return m; }
function craftMax(r) { let n = 0; while (n < 64 && craft(r, true)) n++; if (!n) craft(r); }
function statTags(k) {
  const it = ITEMS[k], t = [], tag = (txt, c) => t.push('<span class="stat ' + c + '">' + txt + '</span>');
  if (it.speed) tag('Speed ' + it.speed, 'sp');
  if (it.dmg) tag('Damage ' + it.dmg, 'dm'); if (it.scythe) { tag('Cooldown 1.6s', 'sp'); tag('Reach 4', 'tr'); }
  if (it.tool === 'pick') tag('Mines tier ' + it.tier, 'tr');
  if (it.armor) tag('Defense ' + it.def, 'df');
  if (it.food) tag('Hunger +' + it.food, 'fd');
  if (it.heal) tag('Heals ' + it.heal / 2 + ' hearts', 'fd');
  if (it.potion) tag(EFFECTS[it.potion].name + ' ' + EFFECTS[it.potion].dur + 's', 'lt');
  if (it.block !== undefined && BLOCKS[it.block].light) tag('Light ' + BLOCKS[it.block].light, 'lt');
  return t.join('');
}
function buildCraftUI() {
  const tabs = $('#crafttabs'), grid = $('#craftgrid');
  for (const [k, name, icon] of CRAFT_CATS) {
    const b = document.createElement('button'); b.className = 'ctab'; b.dataset.k = k; b.title = name;
    b.innerHTML = '<img src="' + ICON_URL[icon] + '" alt=""><span>' + ({ all: 'All', weapons: 'Weapons', build: 'Building', decor: 'Furniture', metals: 'Metals', food: 'Food', misc: 'Materials' }[k] || name) + '</span><span class="cc"></span>';
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => { craftUI.tab = k; G.uiDirty = true; grid.scrollTop = 0; });
    tabs.appendChild(b);
  }
  RECIPES.forEach(r => {
    const el = document.createElement('div'); el.className = 'rt';
    const img = new Image(); img.alt = ''; img.draggable = false; img.src = ICON_URL[r.out]; el.appendChild(img);
    const q = document.createElement('span'); q.className = 'rq'; q.textContent = r.n > 1 ? r.n : ''; el.appendChild(q);
    const nm = document.createElement('span'); nm.className = 'rn'; nm.textContent = ITEMS[r.out].name; el.appendChild(nm);
    el.title = ITEMS[r.out].name + '\n' + Object.keys(r.in).map(k => r.in[k] + ' ' + ingName(k)).join(', ');
    el.addEventListener('mousedown', e => e.preventDefault());
    el.addEventListener('click', e => { craftUI.sel = r; if (e.shiftKey) craftMax(r); G.uiDirty = true; });
    el.addEventListener('dblclick', () => craft(r));
    r.el = el;
  });
  for (let i = 0; i < 3; i++) { const d = document.createElement('div'); d.className = 'rh'; craftUI.heads.push(d); }
  craftUI.empty = document.createElement('div'); craftUI.empty.className = 'empty';
  const only = $('#craftonly'); only.addEventListener('mousedown', e => e.preventDefault());
  only.addEventListener('click', () => { craftUI.only = !craftUI.only; G.uiDirty = true; });
  const s = $('#craftsearch');
  s.addEventListener('input', () => { craftUI.q = s.value.trim().toLowerCase(); G.uiDirty = true; grid.scrollTop = 0; });
  s.addEventListener('keydown', e => { if (e.code === 'Escape') { s.blur(); return; } e.stopPropagation(); });
  s.addEventListener('keyup', e => e.stopPropagation());
  const det = $('#craftdetail');
  det.addEventListener('mousedown', e => e.preventDefault());
  det.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled || !craftUI.sel) return;
    if (b.dataset.act === 'one') craft(craftUI.sel); else craftMax(craftUI.sel);
  });
}
function renderDetail(x) {
  const el = $('#craftdetail');
  if (!x) { el.innerHTML = '<div class="empty">Pick a recipe to see what it needs.</div>'; return; }
  const r = x.r, it = ITEMS[r.out], mx = Math.min(64, maxCraft(r));
  const st = r.st ? '<b class="' + (x.stOK ? 'ok' : 'no') + '">' + (x.stOK ? '✓ ' : '✗ ') + stationName(r.st) + '</b>' : '<b class="ok">Craft by hand</b>';
  const ings = Object.keys(r.in).map(k => {
    const h = haveIng(k), ok = h >= r.in[k];
    return '<div class="ic' + (ok ? '' : ' bad') + '"><img src="' + ICON_URL[ingIcon(k)] + '" alt=""><span class="in">' + ingName(k) + '</span><span class="ct">' + h + ' / ' + r.in[k] + '</span></div>';
  }).join('');
  const label = x.can ? 'Craft' + (r.n > 1 ? ' ×' + r.n : '') : (!x.stOK && x.have ? 'Needs ' + stationName(r.st) : 'Missing materials');
  el.innerHTML = '<div class="dtop"><div class="dicon"><img src="' + ICON_URL[r.out] + '" alt=""></div><div class="dinfo"><div class="dname">' + it.name + (r.n > 1 ? '<small>×' + r.n + '</small>' : '') + '</div>' +
    '<div class="dsub">' + st + '</div><div class="dstats">' + statTags(r.out) + '</div></div></div>' +
    (it.desc ? '<div class="ddesc">' + it.desc + '</div>' : '') + '<div class="ding">' + ings + '</div>' +
    '<div class="dbtns"><button class="cbtn" data-act="one"' + (x.can ? '' : ' disabled') + '>' + label + '</button>' +
    '<button class="cbtn alt" data-act="max"' + (x.can && mx > 1 ? '' : ' disabled') + '>Craft max' + (mx > 1 && x.can ? ' (' + mx + ')' : '') + '</button></div>';
}
let catalog = null;
function renderCatalog() {      // creative: every item, click for a full stack (click while holding one to delete it)
  if (!catalog) catalog = Object.keys(ITEMS).map(k => {
    const el = document.createElement('div'); el.className = 'rt can'; el.title = ITEMS[k].name;
    const img = new Image(); img.alt = ''; img.draggable = false; img.src = ICON_URL[k]; el.appendChild(img);
    el.addEventListener('mousedown', e => {
      e.preventDefault();
      if (cursorStack) cursorStack = null; else if (addItem(k, maxStack(k)) === maxStack(k)) toast('Inventory is full');
      G.uiDirty = true;
    });
    el.addEventListener('mouseenter', () => { $('#crafttitle').textContent = ITEMS[k].name; });
    return { el, name: ITEMS[k].name.toLowerCase(), cat: ITEMS[k].egg ? 'eggs' : catOf({ out: k }) };
  });
  const list = catalog.filter(c => (craftUI.tab === 'all' || c.cat === craftUI.tab) && c.name.includes(craftUI.q)), grid = $('#craftgrid'), top = grid.scrollTop;
  $('#crafttitle').textContent = list.length + ' items. Click one for a stack';
  grid.replaceChildren(...list.map(c => c.el)); grid.scrollTop = top;
}
function renderCraft() {      // four menus: inventory (by hand), crafting table, furnace, Creation Altar
  const free = G.creative && !G.station;      // the creative item list lives in the inventory menu
  const mine = RECIPES.filter(r => (r.st || null) === G.station);
  const used = new Set(mine.map(r => r.cat)).add('all');
  if (!free && !used.has(craftUI.tab)) craftUI.tab = 'all';
  $('#crhead h2').textContent = free ? 'Creative items' : G.station ? stationName(G.station) : 'Inventory crafting';
  for (const b of document.querySelectorAll('#crafttabs .ctab')) {
    b.classList.toggle('on', b.dataset.k === craftUI.tab);
    b.classList.toggle('hidden', !free && !used.has(b.dataset.k));
    if (free) b.querySelector('.cc').classList.remove('show');
  }
  $('#craftgrid').classList.toggle('catalog', free);
  for (const id of ['#craftonly', '#craftdetail']) $(id).classList.toggle('hidden', free);
  $('#stations').classList.add('hidden');
  if (free) { renderCatalog(); return; }
  const near = G.near, grid = $('#craftgrid'), scroll = grid.scrollTop;
  const rows = mine.map(r => {
    let have = true; for (const k in r.in) if (haveIng(k) < r.in[k]) { have = false; break; }
    const stOK = !r.st || near[r.st];
    return { r, have, stOK, can: have && stOK, rank: have ? (stOK ? 0 : 1) : 2 };
  });
  const cnt = {}; for (const x of rows) if (x.can) { cnt.all = (cnt.all || 0) + 1; cnt[x.r.cat] = (cnt[x.r.cat] || 0) + 1; }
  document.querySelectorAll('#crafttabs .ctab').forEach(b => {
    b.classList.toggle('on', b.dataset.k === craftUI.tab);
    const c = b.querySelector('.cc'), n = cnt[b.dataset.k] || 0; c.textContent = n; c.classList.toggle('show', n > 0);
  });
  $('#craftonly').classList.toggle('on', craftUI.only);
  const q = craftUI.q, catIdx = {}; CRAFT_CATS.forEach((c, i) => { catIdx[c[0]] = i; });
  const shown = rows.filter(x => {
    if (craftUI.tab !== 'all' && x.r.cat !== craftUI.tab) return false;
    if (craftUI.only && !x.can) return false;
    if (!q) return true;
    if (ITEMS[x.r.out].name.toLowerCase().indexOf(q) >= 0) return true;
    for (const k in x.r.in) if (ingName(k).toLowerCase().indexOf(q) >= 0) return true;
    return false;
  });
  shown.sort((a, b) => a.rank - b.rank || catIdx[a.r.cat] - catIdx[b.r.cat] || a.r.ord - b.r.ord);
  const cat = CRAFT_CATS.find(c => c[0] === craftUI.tab);
  $('#crafttitle').innerHTML = cat[1] + '<small>' + shown.length + ' recipe' + (shown.length === 1 ? '' : 's') + '</small>';
  const nodes = [], per = [0, 0, 0]; for (const x of shown) per[x.rank]++;
  let last = -1;
  for (const x of shown) {
    if (x.rank !== last) { last = x.rank; const h = craftUI.heads[x.rank]; h.textContent = CRAFT_SECTION[x.rank] + '  ·  ' + per[x.rank]; nodes.push(h); }
    x.r.el.className = 'rt ' + (x.can ? 'can' : x.have ? 'stn' : 'no') + (x.r === craftUI.sel ? ' sel' : '');
    nodes.push(x.r.el);
  }
  if (!shown.length) { craftUI.empty.textContent = craftUI.only ? 'Nothing is craftable right now. Gather more materials!' : 'No recipes match your search.'; nodes.push(craftUI.empty); }
  grid.replaceChildren(...nodes); grid.scrollTop = scroll;
  if (!craftUI.sel || !shown.some(x => x.r === craftUI.sel)) { craftUI.sel = shown.length ? shown[0].r : null; if (craftUI.sel) craftUI.sel.el.classList.add('sel'); }
  renderDetail(shown.find(x => x.r === craftUI.sel) || null);
}
function refreshUI() {
  for (let i = 0; i < 9; i++) { paintSlot(hotSlots[i], inv[i]); hotSlots[i].el.classList.toggle('sel', i === p.sel); }
  if (G.invOpen) {
    for (let i = 0; i < 36; i++) paintSlot(invSlots[i], inv[i]);
    for (let i = 0; i < 4; i++) paintSlot(armorSlots[i], armor[i]);
    $('#defn').textContent = ' · Protection ' + Math.round(armorRed() * 100) + '%';
    $('#chestwrap').classList.toggle('hidden', !G.chest);
    if (G.chest) chestSlots.forEach((s, i) => { s.el.classList.toggle('hidden', i >= G.chest.length); paintSlot(s, G.chest[i]); });
    renderCraft();
  }
  if (cursorStack) {
    cursorEl.classList.remove('hidden'); cursorEl.querySelector('img').src = ICON_URL[cursorStack.k];
    cursorEl.querySelector('.cnt').textContent = cursorStack.n > 1 ? cursorStack.n : '';
  } else cursorEl.classList.add('hidden');
  G.uiDirty = false;
}
function openInv(ci, station) {
  if (G.state !== 'play' || G.cine) return;
  if (ci != null && chestBusy(chestPair(ci % W, (ci / W) | 0).map(x => ((ci / W) | 0) * W + x))) { toast('Someone else is using that chest', 1600); return; }
  G.invOpen = true; G.station = station || null; craftUI.tab = 'all'; craftUI.q = ''; $('#craftsearch').value = ''; $('#craftgrid').scrollTop = 0; $('#invwrap').classList.remove('hidden'); scanStations(); G.uiDirty = true; p.mine = null; p.bowT = 0;
  G.chest = G.chestIdx = null;
  if (ci != null) {
    const y = (ci / W) | 0, ids = chestPair(ci % W, y).map(x => y * W + x);
    const parts = ids.map(i => { if (!chests.has(i)) chests.set(i, new Array(27).fill(null)); return chests.get(i); });
    G.chest = parts[1] ? joinChests(parts) : parts[0]; G.chestIdx = ids;
    $('#chestwrap h2').textContent = (parts[1] ? 'Double ' : '') + BLOCKS[world[ci]].name;
  }
}
function closeInv(silent) {
  if (!G.invOpen && !cursorStack) return;
  G.chest = null; G.chestIdx = null; G.station = null; $('#chestwrap').classList.add('hidden');
  G.invOpen = false; $('#invwrap').classList.add('hidden'); $('#craftsearch').blur();
  if (cursorStack) {
    const left = addItem(cursorStack.k, cursorStack.n);
    if (left > 0) dropItem(cursorStack.k, left, p.x + p.w / 2, p.y + .5, p.face * 3, -2, 1);
    cursorStack = null;
  }
  G.uiDirty = true;
}
let toastT = 0;
function toast(msg, ms) {
  if (netToast(msg, ms)) return;
  const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms || 2200);
}

/* =====================================================================
   SAVE / LOAD
   ===================================================================== */
function toB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(s); }
function fromB64(str) { const s = atob(str), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
function rleEnc(arr) {
  const n = arr.length, out = new Uint8Array(n * 2), quad = new Uint32Array(arr.buffer, arr.byteOffset, n >> 2); let i = 0, o = 0;
  while (i < n) {
    const v = arr[i], four = (v * 0x01010101) >>> 0; let c = 1;
    while (i + c < n && c < 255) { const j = i + c; if (!(j & 3) && c <= 251 && quad[j >> 2] === four) c += 4; else if (arr[j] === v) c++; else break; }      // long runs four at a time
    out[o++] = v; out[o++] = c; i += c;
  }
  return toB64(out.subarray(0, o));
}
function rleDec(str, len) {
  const rle = fromB64(str), w = new Uint8Array(len); let o = 0;
  for (let i = 0; i + 1 < rle.length; i += 2) { const v = rle[i], c = rle[i + 1]; if (o + c > len) return null; w.fill(v, o, o + c); o += c; }
  return o === len ? w : null;
}
function worldData() {
    return { cp: compassSave(), vd: voidSave(), vg: vgSave(), v: 2, coral: 1, deco: 1, deco2: 1, scorch: 1, magma: 1, bore: 1, h: H, ww: W, ext: G.ext, seed: G.seed, time: G.time, sel: p.sel, spawn: spawnPt,
      p: { x: p.x, y: p.y, hp: p.hp, food: p.food, sat: p.sat, fx: p.fx }, bed: G.bedSpawn,
      inv: inv, armor: armor, chests: Array.from(chests.entries()), surf: Array.from(surfY), world: rleEnc(world), fl: rleEnc(flv),
      lay: G.lay, cr: G.creative, uc: G.usedCreative, hunt: [G.fishKills, G.sharkDue], wait: [G.swampT, G.oceanT, G.gatorDue, G.ashT, G.impDue, G.desertT, G.vultDue, G.snowT, G.yetiDue], boats: boats.map(b => ({ x: b.x, y: b.y, f: b.face, r: p.boat === b ? 1 : 0, w: b.wood })) };
}
function saveGame() {
  if (NET.on) { if (!loading) netSave(); return; }
  if (!world || !worldId || G.state === 'dead' || loading) return;      // never save a half-loaded world
  try {
    const data = worldData();
    storePut(worldId, JSON.stringify(data)).catch(() => toast('Could not save: browser storage is full or blocked', 4000));
    const w = worlds.find(x => x.id === worldId);
    if (w) { w.day = Math.floor(G.time / DAY_LEN) + 1; w.creative = !!G.usedCreative; saveList(); }
  } catch (e) { /* storage unavailable or full */ }
}
function loadGame(raw) {
  try {
    if (!raw) return false;
    const d = JSON.parse(raw); if (!d || (d.v !== 1 && d.v !== 2)) return false;
    const oh = d.h || 128, ow = d.ww || OLD_W;      // older worlds are narrower, and the oldest are shallower too
    let w = rleDec(d.world, ow * oh); if (!w || oh > H || ow > W) return false;
    let grown = null, sy = Uint8Array.from(d.surf);
    if (oh < H || ow < W) { grown = growWorld(w, ow, oh, sy, d.seed, d.lay || 1); w = grown.wd; sy = grown.sy; }
    surfY = sy; world = w.map(id => BLOCKS[id] ? id : 0); G.seed = d.seed; G.time = d.time; spawnPt = d.spawn;
    [G.fishKills, G.sharkDue] = d.hunt || [0, 0]; [G.swampT, G.oceanT, G.gatorDue, G.ashT = 0, G.impDue = 0, G.desertT = 0, G.vultDue = 0, G.snowT = 0, G.yetiDue = 0] = d.wait || [0, 0, 0, 0, 0]; G.huntFrom = null;
    G.lay = d.lay || 1; G.ext = ow < W ? ow : d.ext || 0; G.creative = !!d.cr; G.usedCreative = !!(d.uc || d.cr); p.flying = false;                     // older worlds keep their own biome strips
    if (!d.coral) growCoral(world, surfY, d.seed);
    if (!d.scorch) growScorchedTrees(world, surfY, d.seed);
    if (!d.magma) growMagma(world, surfY, d.seed);
    if (!d.bore) basaltOres(world, surfY);
    if (!d.deco) decorate();
    if (!d.deco2) decorate2();
    if (grown) { w = world; grown.wd.set(w); grown.finish(); world = grown.wd; }
    initFluids();
    const at = i => ow === W ? i : ((i / ow) | 0) * W + i % ow;      // a cell number from the save, in today's width
    vgLoad((d.vg || []).map(([i, t]) => [at(+i), t]));
    if (d.fl) { const f = rleDec(d.fl, ow * oh); if (f) { for (let y = 0; y < oh; y++) flv.set(f.subarray(y * ow, (y + 1) * ow), y * W); for (let i = 0; i < W * H; i++) if (FLUID[world[i]] && !flv[i]) flv[i] = 8; } }
    for (let i = 0; i < 36; i++) inv[i] = d.inv[i] && ITEMS[d.inv[i].k] ? d.inv[i] : null;
    for (let i = 0; i < 4; i++) armor[i] = d.armor && d.armor[i] && ITEMS[d.armor[i].k] ? d.armor[i] : null;
    chests.clear();
    for (const [k, c] of d.chests || []) if (Array.isArray(c) && c.length === 27) chests.set(at(+k), c.map(x => x && ITEMS[x.k] ? x : null));
    p.x = d.p.x; p.y = d.p.y; p.hp = d.p.hp; p.food = d.p.food; p.sat = d.p.sat; p.sel = d.sel | 0;
    p.vx = p.vy = 0; p.air = 10; p.fallFrom = p.y; p.bowT = 0; G.bedSpawn = d.bed || null;
    clearEffects(); for (const id in EFFECTS) { const t = d.p.fx && +d.p.fx[id]; if (t > 0) p.fx[id] = Math.min(t, EFFECTS[id].dur); }
    boats.length = 0; p.boat = null;
    for (const o of d.boats || []) { const b = { x: o.x, y: o.y, wood: o.w || 'oak', w: BOATW, h: BOATH, vx: 0, vy: 0, face: o.f || 1, onGround: false, hitX: false, surf: null }; boats.push(b); if (o.r) p.boat = b; }
    // wake every fluid cell that borders air so older worlds settle correctly
    for (let i = 0; i < W * H; i++) {
      const id = world[i]; if (!FLUID[id]) continue;
      const x = i % W, y = (i / W) | 0;
      if ((x > 0 && !world[i - 1]) || (x < W - 1 && !world[i + 1]) || (y < H - 1 && !world[i + W])) (id === B.WATER ? actW : actL).add(i);
    }
    voidPending = d.vd || null; compassPending = d.cp || null; G.lightDirty = true; return true;
  } catch (e) { return false; }
}
/* ---------- world slots: names in localStorage, world data in IndexedDB (room for all five) ---------- */
const MAX_WORLDS = 5, LIST_KEY = 'blockland_worlds';
let worlds = [], worldId = null, db = null;
const lsKey = id => id === 'legacy' ? SAVE_KEY : 'blockland_world_' + id;      // legacy = the single save from before world slots
const openDB = () => new Promise(done => {
  try { const r = indexedDB.open('blockland', 1); r.onupgradeneeded = () => r.result.createObjectStore('worlds'); r.onsuccess = () => done(r.result); r.onerror = () => done(null); }
  catch (e) { done(null); }
});
const idb = (mode, fn) => new Promise((ok, bad) => { const t = db.transaction('worlds', mode), q = fn(t.objectStore('worlds')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => bad(t.error); });
async function storePut(id, s) { if (!db) return localStorage.setItem(lsKey(id), s); await idb('readwrite', st => st.put(s, id)); localStorage.removeItem(lsKey(id)); }
async function storeGet(id) { return localStorage.getItem(lsKey(id)) || (db ? idb('readonly', st => st.get(id)) : null); }
async function storeDel(id) { localStorage.removeItem(lsKey(id)); if (db) await idb('readwrite', st => st.delete(id)); }
function saveList() { try { localStorage.setItem(LIST_KEY, JSON.stringify(worlds)); } catch (e) { toast('Could not save the world list', 4000); } }
function loadList() {
  try {
    worlds = JSON.parse(localStorage.getItem(LIST_KEY)) || [];
    if (localStorage.getItem(SAVE_KEY) && worlds.length < MAX_WORLDS && !worlds.some(w => w.id === 'legacy')) { worlds.push({ id: 'legacy', name: 'My World' }); saveList(); }
  } catch (e) { worlds = []; }
}

function newWorld() {
  if (G.cine) { G.cine = null; cineHide(false); }
  genWorld((Math.random() * 1e9) | 0);
  for (let i = 0; i < 36; i++) inv[i] = null; cursorStack = null; armor.fill(null); chests.clear();
  items.length = 0; parts.length = 0; arrows.length = 0; tnts.length = 0; boats.length = 0; clearEffects(); p.chill = 0;
  Object.assign(p, { boat: null, x: spawnPt.x, y: spawnPt.y, vx: 0, vy: 0, hp: 20, food: 20, sat: 5, exh: 0, air: 10, inv: 5, god: 5, hurtT: 0, sel: 0, mine: null, fallFrom: spawnPt.y, face: 1, bowT: 0 });
  G.bedSpawn = null; G.fade = 0; G.fishKills = G.sharkDue = G.gatorDue = G.swampT = G.oceanT = G.ashT = G.impDue = G.desertT = G.vultDue = G.snowT = G.yetiDue = 0; G.huntFrom = null; G.creative = G.usedCreative = false; p.flying = false; G.time = DAY_LEN * 0.03;
}
function lightWorld() { computeDay(); computeLight(); G.lightDirty = false; snapCam(); G.uiDirty = true; }
function newGame() { newWorld(); spawnInitialMobs(); lightWorld(); }

/* ---------- loading screen ---------- */
let loading = false;
const nextPaint = () => new Promise(done => requestAnimationFrame(() => setTimeout(done, 0)));
async function runLoading(title, steps) {      // steps: [message, work]. The screen repaints before each one
  let ok = true;
  loading = true; $('#loadtitle').textContent = title; $('#loading').classList.remove('hidden');
  try {
    for (let i = 0; i < steps.length; i++) {
      $('#loadtext').textContent = steps[i][0]; $('#loadfill').style.width = i / steps.length * 100 + '%';
      await nextPaint(); steps[i][1]();
    }
    $('#loadtext').textContent = 'Ready!'; $('#loadfill').style.width = '100%';
    await new Promise(done => setTimeout(done, 350));
  } catch (e) { ok = false; toast('Game error: ' + e.message, 10000); }
  loading = false; $('#loading').classList.add('hidden');
  return ok;
}

/* =====================================================================
   MENU / FLOW
   ===================================================================== */
function openMenu(mode) {
  G.menuMode = mode; G.paused = true; if (G.state === 'play') G.state = 'menu';
  closeInv(); $('#menu').classList.remove('hidden');
  const pause = mode === 'pause';
  for (const id of ['#btnResume', '#btnQuit']) $(id).classList.toggle('hidden', !pause);
  $('#worlds').classList.toggle('hidden', pause);
  if (pause) saveGame(); else renderWorlds();
  syncCreative();
  $('#btnQuit').textContent = NET.on ? 'Leave global server' : 'Save and quit to worlds';
  if (NET.on && pause) {      // the shared world keeps going behind the menu
    if (G.state === 'menu') G.state = 'play';
    G.paused = false; G.netMenu = true; for (const k in K) K[k] = false; mouse.l = mouse.r = false;
  }
}
let creativeArmed = false;
function syncCreative() {
  creativeArmed = false; setSwitch('#btnCreative', G.creative);
  const pause = G.menuMode === 'pause', w = worlds.find(x => x.id === worldId);
  $('#menu .sub').textContent = 'Version 4.0' + (pause && w ? ' · ' + w.name : '') + (pause && G.usedCreative ? ' · ★ Creative used' : '');
  $('#rowCreative').classList.toggle('hidden', !pause || NET.on);      // no Creative on the Global Server
  if (NET.on && pause) $('#menu .sub').textContent = 'Version 4.0 · Global Server';
}
function renderWorlds() {
  const list = $('#worldlist'), el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  list.replaceChildren();
  netMenuRow(list);
  for (const w of worlds) {
    const row = el('div', 'row', ''), label = el('span', '', w.name), btns = el('div', 'wbtns', ''), play = el('button', 'on', 'Play'), del = el('button', '', 'Delete');
    label.appendChild(el('small', '', w.day ? 'Day ' + w.day + (w.creative ? ', creative used' : '') : 'Saved world'));
    play.onclick = () => playWorld(w);
    del.onclick = () => {
      if (del.textContent === 'Delete') { del.textContent = 'Confirm delete'; return; }
      worlds = worlds.filter(x => x !== w); saveList(); storeDel(w.id).catch(() => {}); renderWorlds();
    };
    btns.append(play, del); row.append(label, btns); list.appendChild(row);
  }
  if (!worlds.length) list.appendChild(el('p', '', 'No worlds yet. Name one below to start.'));
  const full = worlds.length >= MAX_WORLDS, input = $('#worldname');
  input.disabled = $('#btnNew').disabled = full; input.value = '';
  input.placeholder = full ? 'All 5 slots used. Delete a world first.' : 'Name your new world';
}
function resume() {
  if (G.state === 'dead' || !world) return;
  G.state = 'play'; G.paused = false; G.netMenu = false; $('#menu').classList.add('hidden'); ac(); G.uiDirty = true;
}
function resetSession() {      // nothing may carry over from one world to another
  if (G.cine) { G.cine = null; cineHide(false); }
  items.length = parts.length = mobs.length = 0; inv.fill(null); cursorStack = null; p.mine = null; p.chill = p.inv = p.god = 0; G.uiDirty = true;
}
async function playWorld(w) {
  if (loading) return;
  ac(); $('#menu').classList.add('hidden'); resetSession();
  let raw = null, loaded = false;
  try { raw = await storeGet(w.id); } catch (e) { /* reported below */ }
  const ok = await runLoading('LOADING WORLD', [
    ['Loading ' + w.name + '...', () => { loaded = loadGame(raw); }],
    ['Adding creatures...', () => { if (loaded) spawnInitialMobs(); }],
    ['Lighting the caves...', () => { if (loaded) lightWorld(); }]]);
  if (!ok || !loaded) { world = null; toast('Could not load that world', 4000); openMenu('start'); return; }
  worldId = w.id; resume();
}
async function startNew() {
  if (loading || worlds.length >= MAX_WORLDS) return;
  const name = $('#worldname').value.trim() || 'World ' + (worlds.length + 1);
  ac(); $('#menu').classList.add('hidden'); resetSession();
  const ok = await runLoading('NEW WORLD', [['Shaping the land...', newWorld], ['Adding creatures...', spawnInitialMobs], ['Lighting the caves...', lightWorld]]);
  if (!ok) { world = null; openMenu('start'); return; }
  worldId = 'w' + Date.now(); worlds.push({ id: worldId, name }); resume(); saveGame();
  toast('Punch a tree (hold left mouse) to collect wood. Press E to craft!', 5000);
}
function quitToWorlds() { saveGame(); netDisconnect(); worldId = null; world = null; resetSession(); $('#topinfo').textContent = ''; openMenu('start'); }
$('#btnResume').addEventListener('click', resume);
$('#btnNew').addEventListener('click', startNew);
$('#btnQuit').addEventListener('click', quitToWorlds);
$('#worldname').addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Enter') startNew(); });
$('#btnSound').addEventListener('click', () => { muted = !muted; setSwitch('#btnSound', !muted); });
for (const b of document.querySelectorAll('.seg button')) b.addEventListener('click', () => { G.bright = b.dataset.b; saveSettings(); syncSettingsUI(); });
for (const b of document.querySelectorAll('.mtabs button')) b.addEventListener('click', () => {
  for (const o of b.parentNode.children) o.classList.toggle('on', o === b);
  for (const page of ['set', 'ctl']) $('#pg-' + page).classList.toggle('hidden', b.dataset.page !== page);
});
$('#btnKeep').addEventListener('click', () => { G.keepInv = !G.keepInv; saveSettings(); syncSettingsUI(); });
$('#btnCreative').addEventListener('click', () => {
  if (NET.on) return;
  if (!G.usedCreative && !creativeArmed) { creativeArmed = true; $('#btnCreative').textContent = 'Confirm?'; return; }
  G.creative = !G.creative; if (G.creative) G.usedCreative = true;
  else { p.flying = false; p.fallFrom = p.y; p.safeFall = true; }      // no fall damage for dropping out of flight
  saveGame(); syncCreative(); G.uiDirty = true;
});
$('#btnRespawn').addEventListener('click', respawn);

/* =====================================================================
   INPUT
   ===================================================================== */
const KEYMAP = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'jump', ArrowUp: 'jump', Space: 'jump', KeyS: 'down', ArrowDown: 'down', ShiftLeft: 'sprint', ShiftRight: 'sprint' };
window.addEventListener('keydown', e => {
  if (loading) return;
  if (G.netMenu) { if (e.code === 'Escape' && !e.repeat) resume(); return; }
  if (netCreativeKey(e)) return;
  if (netChatKey(e)) return;
  const a = KEYMAP[e.code];
  if (a) { K[a] = true; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); }
  if (e.code === 'KeyW' || e.code === 'ArrowUp') K.up = true;
  if (e.repeat) return;
  if (e.code === 'Escape') {
    if (G.invOpen) closeInv(); else if (G.state === 'play') openMenu('pause'); else if (G.state === 'menu' && G.menuMode === 'pause') resume();
    return;
  }
  if (e.code === 'KeyM') { muted = !muted; setSwitch('#btnSound', !muted); if (G.state === 'play') toast('Sound ' + (muted ? 'off' : 'on'), 900); return; }
  if (G.state !== 'play') return;
  if (e.code === 'KeyF' && G.creative && !G.invOpen) { p.flying = !p.flying; toast('Flying ' + (p.flying ? 'on' : 'off'), 900); return; }
  if (e.code === 'KeyE') { if (G.invOpen) closeInv(); else openInv(); e.preventDefault(); return; }
  if (e.code === 'KeyQ' && !G.invOpen) {
    const s = inv[p.sel];
    if (s) {
      const n = e.shiftKey ? s.n : 1; s.n -= n; if (s.n <= 0) inv[p.sel] = null;
      dropItem(s.k, n, p.x + p.w / 2, p.y + .5, p.face * 5, -2, 1.2); G.uiDirty = true;
    }
    return;
  }
  if (e.code.startsWith('Digit')) { const n = parseInt(e.code.slice(5), 10); if (n >= 1 && n <= 9) selectSlot(n - 1); }
});
window.addEventListener('keyup', e => { const a = KEYMAP[e.code]; if (a) K[a] = false; if (e.code === 'KeyW' || e.code === 'ArrowUp') K.up = false; });
window.addEventListener('blur', () => { for (const k in K) K[k] = false; mouse.l = mouse.r = false; });
canvas.addEventListener('mousedown', e => {
  ac(); mouse.x = e.clientX; mouse.y = e.clientY;
  if (e.button === 0) mouse.l = true; else if (e.button === 2) mouse.r = true;
  e.preventDefault();
});
window.addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; else if (e.button === 2) mouse.r = false; });
window.addEventListener('mousemove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (cursorStack) { cursorEl.style.transform = 'translate(' + (e.clientX - 16) + 'px,' + (e.clientY - 16) + 'px)'; }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('wheel', e => {
  if (G.state !== 'play' || G.invOpen) return;
  selectSlot((p.sel + (e.deltaY > 0 ? 1 : -1) + 9) % 9);
}, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') openMenu('pause'); });
window.addEventListener('beforeunload', saveGame);

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 1); SPRITE.clear();
  canvas.style.imageRendering = Number.isInteger(window.devicePixelRatio) ? 'pixelated' : 'auto'; cw = window.innerWidth; ch = window.innerHeight;
  canvas.width = Math.floor(cw * dpr); canvas.height = Math.floor(ch * dpr);
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  T = clamp(Math.round(ch / 18), 26, 56);
  const r = hotbarEl.getBoundingClientRect(); hbRect = { left: r.left, top: r.top, width: r.width };
  lightImg = null;
}
window.addEventListener('resize', resize);

/* =====================================================================
   MAIN LOOP
   ===================================================================== */
function healTextures() {      // if the browser wiped the block textures anyway, paint them again
  if (TEX[B.STONE].getContext('2d').getImageData(8, 8, 1, 1).data[3] !== 0) return;
  makeTextures(); makeIcons(); SPRITE.clear(); lightCv = null; G.uiDirty = true; toast('Graphics restored', 2000);
}
window.addEventListener('error', e => toast('Game error: ' + e.message + ' (' + String(e.filename).split('/').pop() + ':' + e.lineno + ')', 10000));
function updateInfo() {
  const hrs = (phase * 24 + 6) % 24, hh = Math.floor(hrs), mm = Math.floor((hrs - hh) * 60);
  const depth = Math.max(0, Math.floor(p.y + p.h - surfY[clamp(Math.floor(p.x), 0, W - 1)]));
  $('#topinfo').textContent = 'Day ' + (Math.floor(G.time / DAY_LEN) + 1) + '  ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') +
    '  ·  ' + (p.y + p.h < surfY[clamp(Math.floor(p.x), 0, W - 1)] ? 'Surface' : 'Depth ' + depth) + '  ·  ' + Math.round(G.fps) + ' fps  ·  ' + biomeAt(Math.floor(p.x)) + (G.usedCreative ? '  ·  ★ ' + (G.creative ? 'Creative' : 'Creative used') : '') + (NET.on ? '  ·  ' + (NET.peers.size + 1) + '/4 online' + (safeBody(p) ? '  ·  Safe zone' : '') : '');
}
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (loading) { last = now; return; }
  let dt = (now - last) / 1000; last = now; if (dt > .1) dt = .1; if (dt > 0) G.fps = lerp(G.fps, 1 / dt, .05);
  if (world && (NET.on ? NET.ready : !G.paused)) { acc += dt; while (acc >= STEP) { if (NET.on) mpUpdate(STEP); else update(STEP); acc -= STEP; } }
  if (NET.on) netPump(dt);
  if (G.uiDirty) refreshUI();
  G.infoT -= dt; if (G.infoT <= 0 && world) { G.infoT = .25; if ((G.healN = (G.healN || 0) + 1) % 20 === 0) healTextures(); updateInfo(); }
  voidMood(dt); render();
}

async function boot() {
  db = await openDB();
  await runLoading('LOADING', [
    ['Painting blocks...', () => { makeTextures(); makeIcons(); }],
    ['Building menus...', () => { buildUI(); buildUI2(); buildCraftUI(); resize(); loadSettings(); syncSettingsUI(); loadList(); }]]);
  G.state = 'menu'; openMenu('start');
  refreshUI();
  requestAnimationFrame(frame);
}
boot();

if (window.__BL_TEST) window.__bl = { p, G, K, mouse, inv, mobs, boats, items, arrows, tnts, update, render, genWorld, newGame, getWorld: () => world, getSurf: () => surfY, B, BLOCKS, ITEMS, RECIPES, craft, addItem, countItem, setB, setFluid, getB, flv, computeLight, respawn, resume, saveGame, loadGame, breakBlock, spawnMob, explode, spawnTNT, W, H, SEA, lightAt, hurtPlayer, scanStations };
