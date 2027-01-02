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
   The player and the armour they wear, as pixel sprites made with the creature kit below (CRIT): two art pixels to a
   game unit, 16 units to a block. drawPlayer(ox, oy) puts the origin at the centre of the feet, with negative y up and
   +x the way the player faces. Every equipped armour piece is a layer over the matching body part, styled per set
   (palettes: ASET in assets.js). p.tunic = [tunic, scarf] recolours other players and BlocklandAI. */
(() => {
  const { mul, sh } = ARTX;
  const SKIN = { skin: '#f1c29c', skinD: '#d49a70', hair: '#3a2216', hairL: '#7a4c30', tunic: '#2f8f6a', cream: '#efe4c4', belt: '#4a2e18', gold: '#e8b838',
    pants: '#46506e', boot: '#5a3a22', bootL: '#80563a', scarf: '#c83a3a', pack: '#7a5230' };
  const pal = slot => { const s = armor[slot]; if (!s || !ITEMS[s.k]) return null; const set = ITEMS[s.k].set; return { a: ASET[set] || ASET.iron, set: ASET[set] ? set : 'iron' }; };
  const METAL = new Set(['copper', 'iron', 'gold']), GEM = new Set(['diamond', 'ruby']);

  // ----------------------------------------------------------- the body
  const head = () => CRIT.spr('head', -6, -33, 12, 13, a => {
    a.box(-4, -29, 8, 8, SKIN.skin, { r: 1.5 });
    a.rect(-2, -21.5, 5, .5, SKIN.skinD);                                // chin
    a.box(-4.5, -30, 9, 3.5, SKIN.hair, { r: 1.5 });                     // crown
    a.box(-4.5, -28, 3.5, 6.5, SKIN.hair, { r: 1 });                     // back of the head
    a.poly([[-4.5, -22.5], [-2, -20.8], [-2.4, -23]], SKIN.hair);        // nape
    a.poly([[-1.5, -29.6], [1.2, -31.8], [2.8, -29.8]], SKIN.hair);      // cowlick
    a.poly([[0, -27], [4.5, -27.6], [4.4, -25.6], [3, -26.6], [2, -25.8], [1, -26.6]], SKIN.hair);      // fringe
    a.line(-3, -29.5, .5, -29.5, SKIN.hairL, .5, { over: true }); a.line(-3.5, -28.5, -4, -25, SKIN.hairL, .5, { over: true });
    a.box(-2.5, -25.5, 1.5, 2.5, SKIN.skin, { r: .5, cast: true }); a.dot(-2, -24.5, SKIN.skinD);      // ear
    a.rect(1, -25, 2.5, 2, '#ffffff'); a.rect(2, -25, 1.5, 2, '#2f6fd0'); a.rect(2.5, -24.5, 1, 1.5, '#101830'); a.dot(2, -25, '#d8ecff');      // eye
    a.rect(1, -26, 3, .5, SKIN.hair);                                    // brow
    a.rect(4, -24.5, .5, 1.5, SKIN.skinD);                               // nose
    a.rect(2, -22.5, 2, .5, '#a85444');                                  // mouth
    a.rect(.5, -23, 1, .5, '#f0a08c');                                   // cheek
  });
  const torso = S => CRIT.spr('torso' + S.tunic, -5, -22, 10, 13, a => {
    const t = S.tunic;
    a.box(-4, -21, 8, 10.5, t, { r: 1 });
    a.poly([[-1.5, -21], [3, -21], [.8, -18]], SKIN.cream, { flat: true });      // open collar
    a.line(-1.5, -21, .8, -18, sh(t, .22)); a.line(3, -21, .8, -18, sh(t, -.3));
    a.rect(.5, -18, .5, 5, sh(t, -.24));                                 // front seam
    a.dot(1, -17, SKIN.cream); a.dot(1, -15, SKIN.cream);
    a.rect(1.5, -16.5, 2, 2, sh(t, -.14)); a.rect(1.5, -16.5, 2, .5, sh(t, .2));      // pocket
    a.line(-3.5, -20.5, -1.5, -13.5, SKIN.belt, 1);                      // pack strap
    a.rect(-4, -13, 8, 2, SKIN.belt); a.rect(-4, -13, 8, .5, sh(SKIN.belt, .25));
    a.box(1, -13.5, 2.5, 3, SKIN.gold, { r: .5 }); a.rect(2, -12.5, .5, 1, SKIN.belt);
    a.rect(-4, -11, 8, .5, sh(t, -.3));
  });
  const leg = far => CRIT.spr('leg' + far, -3, -1, 7, 13, a => {
    const f = far ? .76 : 1;
    a.box(-2, 0, 4, 8, mul(SKIN.pants, f));
    a.rect(-.5, .5, .5, 6, mul(SKIN.pants, f * .84)); a.rect(-1.5, 3.5, 3, .5, mul(SKIN.pants, f * .8));      // seam and knee
    a.box(-2, 7, 4, 4, mul(SKIN.boot, f));
    a.box(-2, 9, 5.5, 2, mul(SKIN.boot, f), { r: .5 });
    a.rect(-2, 7, 4, 1, mul(SKIN.bootL, f));
    a.rect(-2, 10.5, 5.5, .5, mul(SKIN.boot, f * .55));
    a.dot(1, 8.5, mul(SKIN.gold, f));
  });
  const arm = (S, far) => CRIT.spr('arm' + far + S.tunic, -2.5, -1, 5, 13, a => {
    const f = far ? .76 : 1;
    a.box(-1.5, 0, 3, 11, mul(SKIN.skin, far ? .86 : 1), { r: 1 });
    a.box(-1.5, 0, 3, 5.5, mul(S.tunic, f), { r: 1 });
    a.rect(-1.5, 4.5, 3, 1, mul(SKIN.cream, f));
    a.box(-1.5, 8, 3, 2.5, mul(SKIN.boot, f), { r: .5 });                // fingerless glove
    a.rect(-1.5, 8, 3, .5, mul(SKIN.bootL, f));
    a.dot(0, 10.5, mul(SKIN.skinD, f));
  });
  const pack = () => CRIT.spr('pack', -10, -23, 7, 14, a => {
    a.box(-8.5, -21.8, 4.5, 2.6, '#8a9a58', { r: 1.2 });                 // bedroll
    a.rect(-7.5, -21.5, .5, 2, '#5a6636');
    a.box(-8, -20, 4.5, 9, SKIN.pack, { r: 1.5, cast: true });
    a.box(-8, -20, 4.5, 3, sh(SKIN.pack, .1), { r: 1 });                 // flap
    a.rect(-8, -17.5, 4, .5, SKIN.belt);
    a.box(-7, -18, 1.5, 1.5, SKIN.gold, { r: .3 });
    a.box(-8.6, -15.5, 3, 3.5, sh(SKIN.pack, -.12), { r: .8, cast: true });      // side pocket
  });
  const scarfTail = (S, k) => CRIT.spr('scarf' + k + S.scarf, -5.5, -2, 7, 4.5, a => {
    if (k) a.poly([[.5, -.6], [-3.6, -.9], [-2.6, .2], [-3.8, 1.1], [.5, .9]], mul(S.scarf, .76));
    else a.poly([[.5, -1], [-4.4, -.6], [-4.4, 1.2], [.5, 1.2]], mul(S.scarf, .9));
  });
  const scarfWrap = S => CRIT.spr('wrap' + S.scarf, -6, -23, 9, 5, a => {
    a.box(-4.5, -21.8, 5.5, 2, S.scarf, { r: 1 });
    a.rect(-3, -20.5, 3, .5, mul(S.scarf, .72));
    a.box(-5.2, -21.6, 2, 2, mul(S.scarf, .9), { r: .8 });                // knot
  });

  // ----------------------------------------------------------- armour
  const helmet = ({ a: c, set }) => CRIT.spr('helm' + set, -11, -38, 20, 19, a => {
    if (set === 'leather') {
      a.box(-4.5, -30.2, 9, 4.5, c.b, { r: 2 });
      a.box(-4.5, -28, 3, 7, c.b, { r: 1 });
      a.box(2, -28, 5, 1.6, c.d, { r: .6, cast: true });                 // brim
      for (let x = -3.5; x < 4; x += 1.5) a.dot(x, -28.5, c.t);          // stitches
      a.rect(-3, -30, 4, .5, c.l);
    } else if (set === 'fur') {
      a.box(-5, -31, 10, 6, c.b, { r: 2.5 });
      a.box(-5.5, -28, 3.5, 7, c.b, { r: 1.5 });
      a.box(3.4, -27.5, 2, 5, '#ffffff', { r: 1, cast: true });          // ear flap
      for (let x = -5; x < 5; x += 1.5) a.poly([[x, -26], [x + 1.5, -26], [x + .7, -24.4]], '#ffffff', { flat: true });      // fringe of fur
      a.oval(0, -32, 1.8, 1.6, '#ffffff'); a.dot(.5, -32, c.d);          // bobble
      a.shag(-5, -30.5, 10, 4, [c.d, '#ffffff'], 16, 5);
    } else {
      a.box(-4.6, -30.5, 9.2, 5.5, c.b, { r: 2.8 });                     // dome
      a.box(-4.6, -28, 3.2, 8, c.b, { r: 1 });                           // neck guard
      a.rect(-4.6, -21, 3, .5, c.d);
      a.rect(-3, -30, 4, .5, c.l);
      a.rect(-4.5, -25.5, 9, .5, c.d);
      a.box(3, -26.5, 1.6, 4.5, c.b, { r: .4, cast: true });             // nose guard
      if (set === 'gold') { a.box(-4.6, -27.6, 9.2, 1.4, c.l); a.poly([[-1.5, -30.4], [0, -33.4], [1.5, -30.4]], c.l); a.rect(-.5, -32, 1, 1, '#fff6c0'); a.dot(-3, -27, c.t); a.dot(0, -27, '#e0203c'); a.dot(3, -27, c.t); }
      else if (set === 'iron') { a.box(-4.6, -27.6, 9.2, 1.4, c.d); a.dot(-3.5, -27, c.l); a.dot(-1, -27, c.l); a.dot(1.5, -27, c.l); a.rect(-1, -31.4, 2, 1, c.d); a.line(-.5, -30.5, -.5, -28, c.l); }
      else if (set === 'copper') { a.box(-4.6, -27.6, 9.2, 1.4, c.t); for (let x = -3.5; x < 4; x += 2.5) a.dot(x, -29, c.l); a.rect(-4.6, -23.5, 3, .5, c.t); a.speckle([c.t], 5, 9, (u, v) => v < -28); }
      else if (set === 'gator') { a.rect(-4.6, -27.5, 9.2, 1, c.t); for (let x = -4; x < 3; x += 2) a.poly([[x, -29.8], [x + .9, -32.4], [x + 2, -30]], c.d); a.speckle([c.d, c.l], 14, 12, (u, v) => v < -27.5); }
      else if (GEM.has(set)) { a.rect(-4.5, -27.5, 9, .5, c.l); a.poly([[1.4, -30.4], [3.2, -28.2], [1.4, -26], [-.4, -28.2]], set === 'ruby' ? c.t : c.d, { cast: true }); a.rect(.5, -29, 1, 1, '#ffffff'); a.dot(1.5, -27, c.d); a.dot(2, -27.5, c.d); }
      else if (set === 'mythril') {
        a.rect(-4.6, -27.6, 9.2, 1, c.t);
        for (const [x, y, l] of [[-9, -31, 6], [-8, -29.5, 5], [-6.5, -28, 3.5]]) a.poly([[x, y - .5], [x + l, y], [x + l, y + 1.4], [x + 1, y + .6]], c.l, { cast: true });      // wing
        a.rect(1, -29.5, 1.5, 1.5, '#ffffff');
      } else if (set === 'voidite') {
        a.poly([[-4, -29.5], [-4.6, -35], [-2, -30]], c.l); a.poly([[1.5, -30], [4, -36.6], [4.4, -29.4]], c.l);      // horns
        a.dot(-4, -34, c.t); a.dot(-4, -34.5, c.t); a.dot(3.5, -36, c.t); a.dot(3.5, -35.5, c.t);
        a.rect(-4.5, -26, 9, 1.4, c.t); a.rect(-4.5, -25.5, 9, .5, '#ffffff');
      }
    }
  });
  const chestplate = ({ a: c, set }) => CRIT.spr('chest' + set, -6.5, -24, 13, 15, a => {
    if (set === 'leather') {
      a.box(-4.5, -21.5, 9, 10.5, c.b, { r: 1 });
      a.box(-4.5, -21.5, 9, 2.2, c.d, { r: 1 });
      a.line(.8, -19.5, .8, -13, c.d, .5);
      for (let y = -18.5; y < -13; y += 1.5) { a.dot(0, y, c.t); a.dot(1.5, y, c.l); }      // lacing
      a.rect(-4.5, -12, 9, .5, c.t);
      a.rect(-3.5, -18, 2, 2.5, c.d); a.rect(-3.5, -18, 2, .5, c.l);
    } else if (set === 'fur') {
      a.box(-4.6, -21.5, 9.2, 10.5, c.b, { r: 1.5 });
      a.shag(-4.5, -19, 9, 6, [c.d, '#ffffff'], 24, 8);
      a.box(-5.2, -22.6, 10.4, 2.8, '#ffffff', { r: 1.4, cast: true });  // collar
      for (let x = -4.6; x < 4.4; x += 1.5) a.poly([[x, -11.6], [x + 1.5, -11.6], [x + .7, -10]], '#ffffff', { flat: true });
      a.box(-1, -17.5, 4, 3, c.l, { r: .8 }); a.rect(-3.5, -16, 2, 1, c.d);
    } else {
      a.box(-4.6, -21.6, 9.2, 10.6, c.b, { r: 2 });
      a.box(-4.6, -21.6, 9.2, 2.4, sh(c.b, .16), { r: 1.2 });            // gorget
      a.rect(-4.5, -19, 9, .5, c.d);
      a.rect(-4.2, -13, 8.4, .5, c.d); a.rect(-4.2, -12.5, 8.4, .5, c.l);
      if (METAL.has(set)) {
        a.line(.6, -18.5, .6, -13.5, c.l); a.line(1.1, -18.5, 1.1, -13.5, c.d);      // ridge
        for (const [x, y] of [[-3.5, -20], [3, -20], [-3.5, -14], [3, -14]]) a.rect(x, y, .5, .5, c.l);
        if (set === 'gold') { a.rect(-2.5, -17.5, 6, .5, '#fff6c0'); a.rect(-1, -16.5, 3, 2, c.t); a.dot(0, -16, '#e0203c'); a.dot(.5, -16, '#e0203c'); }
        else if (set === 'copper') { a.rect(-4.5, -20, 9, .5, c.t); a.rect(-4.5, -14, 9, .5, c.t); a.speckle([c.t], 7, 13, (u, v) => v > -14); }
        else { a.line(-3.5, -18, -2, -14.5, c.d); a.line(3.5, -18, 2.5, -14.5, c.d); }
      } else if (set === 'gator') {
        for (let r = 0; r < 4; r++) for (let x = -4 + (r % 2); x < 4; x += 2) { a.rect(x, -18.5 + r * 1.5, 1.5, 1, c.l); a.rect(x, -17.5 + r * 1.5, 1.5, .5, c.d); }
        a.rect(-4.5, -19.5, 9, .5, c.t);
      } else if (GEM.has(set)) {
        a.poly([[2, -20], [4.4, -17], [2, -13.6], [-.4, -17]], c.t, { cast: true });
        a.poly([[2, -20], [4.4, -17], [2, -17]], '#ffffff', { flat: true }); a.poly([[2, -17], [2, -13.6], [4.4, -17]], c.d, { flat: true });
        a.dot(-3, -16.5, c.l); a.dot(3.5, -14, c.l);
      } else if (set === 'mythril') {
        a.rect(1.7, -20, .5, 8, c.t); a.rect(-3, -16, 7.5, .5, c.t);
        a.poly([[2, -18], [3.6, -16], [2, -14], [.4, -16]], '#ffffff', { flat: true });
        a.line(-3.5, -20, -1, -17.5, c.l); a.line(4, -20, 2, -17.5, c.l);
      } else if (set === 'voidite') {
        a.poly([[2, -20], [4.2, -16], [2, -12], [-.2, -16]], c.d, { cast: true });
        a.line(-4, -20, -.2, -16, c.l); a.line(4.5, -20, 4, -16.5, c.l);
      }
    }
  });
  const voidGlow = ({ a: c }, part) => CRIT.spr('glow' + part, -5, -28, 10, 17, a => {
    if (part === 'helm') a.rect(-4.5, -26, 9, 1, '#ffffff');
    else { a.rect(1.5, -19, 1, 6, c.t); a.rect(0, -16.5, 4, 1, c.t); a.rect(1.5, -16.5, 1, 1, '#ffffff'); }
  }, false);
  const pauldron = ({ a: c, set }, far) => CRIT.spr('paul' + set + far, -5, -6, 9, 16, a => {      // in the arm's frame: the shoulder is y = 0
    const k = far ? .78 : 1, b = mul(c.b, k), d = mul(c.d, k), l = mul(c.l, k);
    if (set === 'leather') { a.box(-2.5, -1, 5, 5, b, { r: 1.5 }); a.rect(-2.5, 3, 5, .5, c.t); }
    else if (set === 'fur') { a.box(-3, -1.8, 6, 4.2, mul('#ffffff', k), { r: 2 }); a.poly([[-2.5, 2], [-1, 2], [-1.8, 3.8]], '#ffffff'); a.poly([[.5, 2], [2.5, 2], [1.5, 3.8]], d); }
    else {
      a.box(-2.6, -1.6, 5.2, 5, b, { r: 2.2 });
      a.rect(-2, -1, 3, .5, l);
      a.box(-2.6, 2, 5.2, 1.5, d, { r: .5 });
      if (set === 'voidite') { a.poly([[-1.6, -1], [-.8, -5], [.4, -1.4]], l); a.poly([[.6, -1.4], [1.8, -3.6], [2.2, -1]], l); a.dot(-1, -4.5, c.t); }
      else if (GEM.has(set)) { a.rect(-1, 0, 1.5, 1.5, c.t); a.dot(-1, 0, '#ffffff'); }
      else if (set === 'gold') a.rect(-1.5, -.5, 3, .5, '#fff6c0');
      else if (set === 'mythril') { a.rect(-1, -.5, 2, .5, c.t); a.poly([[-4.4, -2], [-2.4, .4], [-2.8, 1.4]], l); }
      else if (set === 'gator') a.poly([[-1.5, -1], [-.4, -3.4], [1, -1]], d);
      else a.rect(-1, .5, .5, .5, l);
      a.box(-2, 5.5, 4, set === 'copper' ? 2 : 2.8, set === 'copper' ? b : d, { r: .5 });      // bracer
      a.rect(-2, 5.5, 4, .5, l);
    }
  });
  const waist = ({ a: c, set }) => CRIT.spr('waist' + set, -6, -15, 12, 7, a => {
    if (set === 'fur') { a.box(-4.5, -13.6, 9, 3.2, c.b, { r: .8 }); a.box(-4.6, -13.8, 9.2, 1.6, '#ffffff', { r: .8 }); }
    else {
      a.box(-4.5, -13.6, 9, 3.1, c.b, { r: .8 }); a.rect(-4.5, -13.5, 9, .5, c.l);
      if (set === 'leather') { a.box(.5, -13.2, 2.5, 2, c.t, { r: .3 }); a.rect(1, -12.7, 1.5, 1, '#d8a840'); }
      else { a.box(0, -13.4, 2.4, 2.4, c.d, { r: .4 }); a.dot(.5, -13, c.l); }
    }
  });
  const greave = ({ a: c, set }, far) => CRIT.spr('greave' + set + far, -4, -2, 8, 11, a => {      // in the leg's frame: the hip is y = 0
    const k = far ? .76 : 1, b = mul(c.b, k), d = mul(c.d, k), l = mul(c.l, k), t = mul(c.t, k);
    if (set === 'leather') { a.box(-2.4, -.4, 4.8, 8, b, { r: .6 }); a.rect(-2.4, 6.5, 4.8, .5, t); a.dot(0, 2, t); a.dot(0, 4, t); a.rect(-2, 0, 4, .5, l); }
    else if (set === 'fur') { a.box(-2.6, -.4, 5.2, 8, b, { r: 1 }); a.rect(-2.5, -.4, 5, 1.2, mul('#ffffff', k)); a.box(-2.8, 5.8, 5.6, 2.2, mul('#ffffff', k), { r: 1 }); a.shag(-2.5, 1, 5, 4, [d, mul('#ffffff', k)], 8, 15); }
    else {
      a.box(-2.5, -.4, 5, 8.2, b, { r: .8 });
      a.rect(-2.5, 0, 4.5, .5, l); a.rect(-2.5, 6.5, 5, .5, d);
      a.box(-2, 2.6, 4.2, 2.6, l, { r: 1, cast: true });                 // knee plate
      if (GEM.has(set)) { a.rect(-.5, .6, 1.5, 1.5, t); a.dot(-.5, .6, '#ffffff'); }
      else if (set === 'mythril') a.rect(0, 5.5, .5, 1.5, c.t);
      else if (set === 'voidite') { a.rect(0, .6, .5, 2, c.t); a.rect(0, 5.4, .5, 1.6, c.t); }
      else if (set === 'gold') a.rect(-2.5, 1.4, 5, .5, '#fff6c0');
      else if (set === 'copper') a.rect(-2.5, 1.5, 5, .5, t);
      else if (set === 'gator') a.speckle([d, l], 8, 16, (u, v) => v > 5);
    }
  });
  const boot = ({ a: c, set }, far) => CRIT.spr('boot' + set + far, -5, 2, 11, 11, a => {      // the sole is y = 11
    const k = far ? .76 : 1, b = mul(c.b, k), d = mul(c.d, k), l = mul(c.l, k), t = mul(c.t, k);
    if (set === 'fur') {
      a.box(-2.6, 6.4, 5.2, 4.6, b, { r: .8 }); a.box(-2.6, 8.6, 6.3, 2.4, b, { r: 1 });
      a.box(-3, 5.6, 6, 2.2, mul('#ffffff', k), { r: 1.1, cast: true });
      a.rect(-2.5, 10.5, 6, .5, d); a.dot(0, 8.5, d);
    } else {
      a.box(-2.6, 6.4, 5.2, 4.6, b, { r: .6 }); a.box(-2.6, 8.6, 6.3, 2.4, b, { r: .8 });
      a.rect(-2.5, 10.5, 6, .5, d);
      a.box(-2.9, 5.8, 5.8, 1.6, set === 'leather' ? d : l, { r: .5, cast: true });      // cuff
      a.rect(2, 8.8, 1.5, 1.4, l);                                       // toe cap
      if (set === 'leather') { a.dot(-1, 8, t); a.dot(0, 9, t); a.rect(-2.9, 7, 5.8, .5, t); }
      else if (GEM.has(set)) { a.rect(-1, 8, 1.5, 1.5, c.t); a.dot(-1, 8, '#ffffff'); }
      else if (set === 'voidite') { a.rect(-2.5, 9.5, 6, .5, c.t); a.poly([[-2.6, 7.4], [-3.8, 5.2], [-1.6, 6.4]], l); }
      else if (set === 'mythril') { a.rect(-1, 8, 2, .5, c.t); a.poly([[-2.6, 8], [-4.8, 5], [-1.6, 7]], l); }
      else if (set === 'gator') { for (const x of [2.5, 3.2]) a.dot(x, 10.5, c.t); a.rect(-1.5, 8, 2, .5, d); }
      else if (set === 'gold') a.rect(-2.6, 8, 5, .5, '#fff6c0');
    }
  });

  // ----------------------------------------------------------- the player
  window.drawPlayer = function (ox, oy) {
    const e = p, tm = G.time, S = p.tunic ? Object.assign({}, SKIN, { tunic: p.tunic[0], scarf: p.tunic[1] }) : SKIN;
    const moving = Math.abs(e.vx) > .2 && e.onGround, sw = moving ? Math.sin(e.walk) * .8 : 0, bob = moving ? -Math.abs(Math.sin(e.walk)) * .9 : 0;
    const H = pal(0), Ch = pal(1), Lg = pal(2), Bt = pal(3), sharp = ctx.imageSmoothingEnabled;
    const glow = .55 + .4 * Math.sin(tm * 4), pulse = s => { ctx.globalAlpha *= glow; CRIT.put(s); ctx.globalAlpha /= glow; };
    KIND = 'player'; MT = p.hurtT > 0 ? 1 : 0;
    ctx.save();
    ctx.translate(Math.round((e.x + e.w / 2) * T - ox), Math.round((e.y + e.h) * T - oy));
    ctx.scale(T / 16 * e.face, T / 16);
    ctx.imageSmoothingEnabled = T < 32;

    const drawLeg = (x, a, far) => {
      ctx.save(); ctx.translate(x, -11); ctx.rotate(a);
      CRIT.put(leg(far));
      if (Lg) CRIT.put(greave(Lg, far));
      if (Bt) CRIT.put(boot(Bt, far));
      ctx.restore();
    };
    const drawArm = (x, a, far) => {
      ctx.save(); ctx.translate(x, -19.5 + bob); ctx.rotate(a);
      CRIT.put(arm(S, far));
      if (Ch) CRIT.put(pauldron(Ch, far));
      if (!far) {
        const s = inv[p.sel];
        if (s && ICON[s.k] && !(p.spinT > 0 && ITEMS[s.k].scythe)) { ctx.translate(.3, 10); ctx.rotate(Math.PI * .25 + .15); ctx.drawImage(ICON[s.k], -4.5, -5.4, 9, 9); }
      }
      ctx.restore();
    };

    // backpack and scarf tail sit behind the body
    ctx.save(); ctx.translate(0, bob);
    const wv = moving ? Math.sin(tm * 14 + e.x * 2) : Math.sin(tm * 2.2) * .5;
    CRIT.put(pack());
    CRIT.put(scarfTail(S, 1), -8.4 - wv * .6, -20.4 + wv * .7, wv * .3);
    CRIT.put(scarfTail(S, 0), -4.4, -20.8, wv * .12);
    ctx.restore();

    // far arm and far leg
    drawArm(-.5, p.swing > 0 ? 0 : -sw, 1); drawLeg(-1.2, sw, 1);

    // torso
    ctx.save(); ctx.translate(0, bob);
    CRIT.put(torso(S));
    if (Lg) CRIT.put(waist(Lg));
    if (Ch) { CRIT.put(chestplate(Ch)); if (Ch.set === 'voidite') pulse(voidGlow(Ch, 'chest')); }
    ctx.restore();

    // near leg
    drawLeg(1.2, -sw, 0);

    // head
    ctx.save(); ctx.translate(0, bob);
    CRIT.put(head());
    CRIT.put(scarfWrap(S));
    if (H) { CRIT.put(helmet(H)); if (H.set === 'voidite') pulse(voidGlow(H, 'helm')); }
    ctx.restore();

    // near arm last, so the swing and the held item are always in front
    drawArm(-.8, p.swing > 0 ? -.5 - Math.sin((1 - p.swing) * Math.PI) * 1.4 : sw, 0);

    ctx.restore();
    ctx.imageSmoothingEnabled = sharp; MT = 0;
  };
})();
/* ---------- creature art ----------
   Creatures are small pixel sprites, two art pixels to a game unit (32 to a block, like the block and item art), lit from
   the top left and given a dark tinted outline. Each body part is painted once, kept, and then posed every frame by
   turning it about its joint. Origin = centre of the feet, negative y is up, +x is the way the mob faces; 16 units = 1 block. */
let MT = 0;                                   // 1 while the mob being drawn is flashing red from a hit
let PAL = null;                               // colour swaps for biome variants
let KIND = '';                                // what is being drawn: parts are painted once for each kind

const CRIT = (() => {
  const { sh, mix, hex, ramp, Pix } = ARTX;
  const SHEET = new Map();
  const swap = c => PAL && PAL[c.slice(0, 7)] ? PAL[c.slice(0, 7)] + c.slice(7) : c;
  const probe = cv(1, 1).getContext('2d');
  const inPoly = (pts, x, y) => {      // (no destructuring: this runs for every pixel of every polygon)
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  };

  // A part under construction. Shapes are given in game units about the part's joint. Options:
  //   flat  no shading            over  only onto what is already painted (flat unless `round`)
  //   cast  shade what lies just behind the new shape            clip  only inside this SVG path
  //   light 'tr' for parts that are drawn turned on their side   round [cx, cy, rx, ry] shades it as a rounded form
  class Art {
    constructor(x, y, w, h) { this.x = x; this.y = y; this.g = new Pix(Math.ceil(w * 2) + 2, Math.ceil(h * 2) + 2); }
    c(col) { return swap(col); }
    paint(test, col, o = {}, b) {      // b = the shape's bounds in units, if known, so only those pixels are looked at
      const g = this.g, W = g.w, H = g.h, m = new Uint8Array(W * H), clip = o.clip && new Path2D(o.clip);
      const i0 = b ? Math.max(0, Math.floor((b[0] - this.x) * 2)) : 0, i1 = b ? Math.min(W, Math.ceil((b[2] - this.x) * 2) + 3) : W;
      const j0 = b ? Math.max(0, Math.floor((b[1] - this.y) * 2)) : 0, j1 = b ? Math.min(H, Math.ceil((b[3] - this.y) * 2) + 3) : H;
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const u = this.x + (i - .5) / 2, v = this.y + (j - .5) / 2;      // the centre of this art pixel
        if (test(u, v) && !(o.over && !g.has(i, j)) && !(clip && !probe.isPointInPath(clip, u, v))) m[j * W + i] = 1;
      }
      const on = (i, j) => i >= 0 && j >= 0 && i < W && j < H && m[j * W + i] === 1;
      col = swap(col);
      const alpha = col.slice(7), tones = ramp(col.slice(0, 7)).map(t => t + alpha), dir = o.light === 'tr' ? -1 : 1;
      if (o.cast) for (let j = j0; j < Math.min(H, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(W, i1 + 1); i++) if (!on(i, j) && g.has(i, j) && (on(i - dir, j) || on(i, j - 1))) g.p(i, j, 'rgba(20,8,36,.4)');
      const flat = o.flat === undefined ? o.over : o.flat;
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        if (!m[j * W + i]) continue;
        let k = 0;
        if (o.round) {
          const [cx, cy, rx, ry] = o.round, u = (this.x + (i - .5) / 2 - cx) / rx, v = (this.y + (j - .5) / 2 - cy) / ry, d = -u * .55 * dir - v * .83;
          k = d > .74 ? 2 : d > .38 ? 1 : d < -.64 ? -2 : d < -.26 ? -1 : 0;
        }
        if (!flat) {
          const lit = !on(i - dir, j) || !on(i, j - 1), dim = !on(i + dir, j) || !on(i, j + 1);
          if (lit && !dim) k += 1; else if (dim && !lit) k -= 1;
        }
        g.p(i, j, tones[clamp(2 + k, 0, 4)]);
      }
      return this;
    }
    box(x, y, w, h, col, o = {}) {      // o.r rounds the corners
      const r = Math.min(o.r || 0, w / 2, h / 2);
      return this.paint((u, v) => u > x && u < x + w && v > y && v < y + h && (!r || Math.hypot(u - clamp(u, x + r, x + w - r), v - clamp(v, y + r, y + h - r)) <= r + .1), col, o, [x, y, x + w, y + h]);
    }
    rect(x, y, w, h, col, o) { return this.box(x, y, w, h, col, Object.assign({ flat: true }, o)); }
    oval(cx, cy, rx, ry, col, o = {}) {
      return this.paint((u, v) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1, col, o.flat || o.over ? o : Object.assign({ round: [cx, cy, rx, ry] }, o), [cx - rx, cy - ry, cx + rx, cy + ry]);
    }
    poly(pts, col, o) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
      return this.paint((u, v) => inPoly(pts, u, v), col, o, [x0, y0, x1, y1]);
    }
    path(d, col, o) { const p = new Path2D(d); return this.paint((u, v) => probe.isPointInPath(p, u, v), col, o); }
    stroke(d, col, w, o) {      // an SVG path drawn as a line
      const p = new Path2D(d);
      probe.lineWidth = Math.max(.6, w); probe.lineCap = probe.lineJoin = 'round';
      return this.paint((u, v) => probe.isPointInStroke(p, u, v), col, Object.assign({ flat: true }, o));
    }
    dot(x, y, col) { this.g.p(Math.floor((x - this.x) * 2 + 1.001), Math.floor((y - this.y) * 2 + 1.001), swap(col)); return this; }      // one art pixel
    line(x0, y0, x1, y1, col, w = .5, o = {}) {      // a hard-edged line, w units thick
      const s = Math.max(1, Math.round(w * 2)), ax = (x0 - this.x) * 2 + 1, ay = (y0 - this.y) * 2 + 1, bx = (x1 - this.x) * 2 + 1, by = (y1 - this.y) * 2 + 1;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)))), c = swap(col);
      for (let i = 0; i <= n; i++) {
        const px = Math.floor(ax + (bx - ax) * i / n - (s - 1) / 2), py = Math.floor(ay + (by - ay) * i / n - (s - 1) / 2);
        for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) if (!o.over || this.g.has(px + a, py + b)) this.g.p(px + a, py + b, c);
      }
      return this;
    }
    speckle(cols, n, seed, where) {      // single pixels of texture on what is already there
      const g = this.g, r = mulberry32(seed), spots = [];
      for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (g.has(i, j) && (!where || where(this.x + (i - .5) / 2, this.y + (j - .5) / 2))) spots.push([i, j]);
      for (let k = 0; k < n && spots.length; k++) { const [i, j] = spots[r() * spots.length | 0]; g.p(i, j, swap(cols[k % cols.length])); }
      return this;
    }
    shag(x, y, w, h, cols, n, seed) {      // short slanting strokes of fur
      const r = mulberry32(seed);
      for (let k = 0; k < n; k++) { const u = x + r() * w, v = y + r() * h; this.line(u, v, u - .5, v + 1 + r(), cols[k % cols.length], .5, { over: true }); }
      return this;
    }
    done(hurt, edge = true) {
      const g = this.g, d = g.d, W = g.w;
      if (edge) {
        const rim = [];
        for (let j = 0; j < g.h; j++) for (let i = 0; i < W; i++) {
          if (g.has(i, j)) continue;
          for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
            if (!g.has(i + a, j + b)) continue;
            const k = ((j + b) * W + i + a) * 4;
            if (d[k + 3] > 127) { rim.push([i, j, mix(hex([d[k], d[k + 1], d[k + 2]]), '#120818', .76)]); break; }
          }
        }
        for (const [i, j, c] of rim) g.p(i, j, c);
      }
      if (hurt) for (let k = 0; k < d.length; k += 4) if (d[k + 3]) { d[k] += (255 - d[k]) * .45; d[k + 1] *= .5; d[k + 2] *= .5; }
      return { c: g.canvas(), x: this.x - .5, y: this.y - .5, w: W / 2, h: g.h / 2 };
    }
  }

  // the part `name` of whatever KIND is being drawn: painted on first use, covering the unit box (x, y, w, h) round its joint
  function spr(name, x, y, w, h, draw, edge) {
    const key = KIND + '|' + name + '|' + MT;
    let s = SHEET.get(key);
    if (!s) { const a = new Art(x, y, w, h); draw(a); SHEET.set(key, s = a.done(MT, edge)); }
    return s;
  }
  function put(s, x = 0, y = 0, a = 0, sx = 1, sy = 1) {      // its joint goes to (x, y), turned by a
    if (!a && sx === 1 && sy === 1) return void ctx.drawImage(s.c, x + s.x, y + s.y, s.w, s.h);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(sx, sy); ctx.drawImage(s.c, s.x, s.y, s.w, s.h); ctx.restore();
  }
  function turn(s, px, py, a, sx = 1, sy = 1) {      // turned about the point (px, py) of the part itself
    ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.scale(sx, sy); ctx.drawImage(s.c, s.x - px, s.y - py, s.w, s.h); ctx.restore();
  }
  return { spr, put, turn };
})();

// ---- plain shapes drawn straight onto the screen, for thin legs, glows and particles
const _tc = new Map();
function tc(c, f) {
  if (PAL && PAL[c]) c = PAL[c];
  f = f || 1; const key = c + f + MT; let v = _tc.get(key); if (v) return v;
  let r = Math.min(255, parseInt(c.slice(1, 3), 16) * f), g = Math.min(255, parseInt(c.slice(3, 5), 16) * f), b = Math.min(255, parseInt(c.slice(5, 7), 16) * f);
  if (MT) { r += (255 - r) * .45; g *= .5; b *= .5; }
  v = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; _tc.set(key, v); return v;
}
function R(x, y, w, h, c) { ctx.fillStyle = tc(c); ctx.fillRect(x, y, w, h); }
function E(cx, cy, rx, ry, c) { ctx.fillStyle = tc(c); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); }
function Pg(c, pts) { ctx.fillStyle = tc(c); ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fill(); }
function limb(c, w, pts) { ctx.strokeStyle = tc(c); ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
function jointed(edge, c, w, pts) { limb(edge, w + .9, pts); limb(c, w, pts); }      // a leg with a dark edge
function stride(e, f) { return Math.abs(e.vx) > .2 && e.onGround ? Math.sin(e.walk) * f : 0; }

/* ---- the walking dead. Colour slots (ZOMB_C, SKEL_C) come from entities.js so the biome variants can swap them. */
function zombieArm(skin, sleeve) {
  return CRIT.spr('arm' + skin, -2, -.5, 4, 12.5, a => {
    const s = a.c(skin), o = { light: 'tr' };
    a.box(-1.5, 0, 3, 11.5, skin, o);
    a.box(-1.5, 0, 3, 4.5, sleeve, o);
    a.dot(-1.5, 4.5, sleeve); a.dot(-.5, 4.5, sleeve); a.dot(-.5, 5, sleeve); a.dot(.5, 4.5, sleeve);      // torn cuff
    a.rect(-.5, 10, .5, 1.5, ARTX.sh(s, -.4)); a.rect(.5, 10.5, .5, 1, ARTX.sh(s, -.4));      // fingers
    a.dot(0, 6.5, ARTX.sh(s, -.35)); a.dot(.5, 7, ARTX.sh(s, -.35)); a.dot(0, 7.5, ARTX.sh(s, -.35));      // old wound
  });
}
function zombieLeg(col, knee) {
  return CRIT.spr('leg' + col, -2.5, -.5, 5.5, 12, a => {
    const s = a.c(col);
    a.box(-2, 0, 4, 10, col);
    a.rect(-2, 0, 4, .5, ARTX.sh(s, -.3));
    a.line(-.5, 1.5, 0, 8.5, ARTX.sh(s, -.22));
    if (knee) { a.rect(0, 4.5, 2, 1.5, ZOMB_C[0]); a.dot(0, 4.5, ARTX.sh(s, -.45)); a.rect(.5, 6, 1, .5, ARTX.sh(s, -.45)); }      // torn knee
    a.box(-2, 9, 4.5, 2, '#241c1a', { r: .5 });
    a.rect(1, 9, 1.5, .5, '#4e403a');
  });
}
function zombieBody() {
  return CRIT.spr('body', -4.5, -.5, 9, 12, a => {
    const [skin, skinD, , shirt, shirtD] = ZOMB_C, s = a.c(shirt);
    a.box(-4, 0, 8, 10, shirt);
    a.poly([[-1.5, 0], [2.5, 0], [.5, 3.5]], skinD);                   // open collar
    a.line(-1.5, 0, .5, 3.5, ARTX.sh(s, .25)); a.line(2.5, 0, .5, 3.5, shirtD);      // lapels
    a.rect(.5, 3.5, .5, 5, shirtD);
    a.dot(1, 4.5, '#d8c890'); a.dot(1, 6.5, '#d8c890');                // buttons
    a.rect(-3.5, 4, 2.5, 3, ARTX.sh(a.c(skin), -.2)); a.rect(-3.5, 5, 2.5, .5, '#e0dcc0'); a.rect(-3.5, 6, 2, .5, '#e0dcc0');      // torn through to the ribs
    a.rect(-4, 8.5, 8, 1.5, shirtD);
    for (const [x, h] of [[-4, 1.5], [-2.5, .5], [-1, 1], [1.5, 1.5], [3, .5]]) a.rect(x, 10, 1, h, shirtD);      // ragged hem
    a.speckle([ARTX.sh(s, -.32), '#4a1a16'], 10, 7);
  });
}
function zombieHead() {
  return CRIT.spr('head', -4.5, -1.5, 9.5, 10, a => {
    const [skin, skinD] = ZOMB_C, s = a.c(skin);
    a.box(-4, 0, 8, 8, skin, { r: 1 });
    a.box(-4, 0, 8, 2, skinD, { r: 1 });                               // matted scalp
    a.rect(-4, 2, 2, 2.5, skinD); a.rect(-1.5, 2, .5, 1, skinD); a.rect(1, 2, .5, .5, skinD);
    a.rect(-2.5, -.5, .5, .5, skinD); a.rect(0, -1, .5, 1, skinD); a.rect(2, -.5, .5, .5, skinD);      // tufts
    a.rect(-2.5, 4, 1.5, 2, ARTX.sh(s, -.22)); a.dot(-2, 4.5, ARTX.sh(s, -.48));      // ear
    a.rect(.5, 2.5, 3.5, .5, ARTX.sh(s, -.38));                        // brow
    a.rect(1, 3, 3, 2, '#140604'); a.rect(2, 3.5, 1, 1, '#e02020'); a.dot(2, 3.5, '#ff9a80');      // glaring eye
    a.rect(-1, 3.5, 1, 1, '#140604'); a.dot(-.5, 3.5, '#9a1818');      // far eye
    a.rect(3.5, 4.5, .5, 1.5, ARTX.sh(s, -.35));                       // nose
    a.rect(.5, 6, 3.5, 1, '#1c2010'); a.dot(1, 6, '#e8e4c8'); a.dot(2.5, 6.5, '#e8e4c8'); a.dot(3, 6, '#e8e4c8');      // broken teeth
    a.line(-2.5, 6, -1, 7.5, '#3a1c14'); a.dot(-2, 7, '#3a1c14'); a.dot(-1.5, 5.5, '#3a1c14');      // stitches
  });
}
function mZombie(e) {
  const sw = stride(e, .7), a = -Math.PI / 2 + Math.sin(e.walk * .5) * .07, [skin, , skinF, shirt, shirtD, legs, legsF] = ZOMB_C;
  CRIT.put(zombieArm(skinF, shirtD), -1, -19, a - .1);
  CRIT.put(zombieLeg(legsF), -2, -11, sw);
  CRIT.put(zombieBody(), 0, -21);
  CRIT.put(zombieLeg(legs, true), 2, -11, -sw);
  CRIT.put(zombieArm(skin, shirt), 1, -19, a);
  CRIT.put(zombieHead(), 0, -29);
}

function boneArm(col) {
  return CRIT.spr('arm' + col, -2, -.5, 4, 12.5, a => {
    const o = { light: 'tr' };
    a.oval(0, .75, 1.3, 1.3, col, o);
    a.box(-.5, 1.5, 1.5, 3.5, col, o);
    a.oval(.25, 5.25, 1.3, 1, col, o);
    a.box(-1, 6, 1, 3, col, o); a.box(.5, 6, 1, 3, col, o);
    a.box(-1, 8.5, 2.5, 1.5, col, o);
    a.rect(-1, 10, .5, 1, col); a.rect(0, 10, .5, 1.5, col); a.rect(1, 9.5, .5, 1, col);      // finger bones
  });
}
function boneLeg(col) {
  return CRIT.spr('leg' + col, -2, -.5, 5.5, 12, a => {
    a.oval(0, .5, 1.3, 1, col);
    a.box(-.5, 1, 1.5, 4, col);
    a.oval(.25, 5.25, 1.3, 1, col);
    a.box(-.5, 6, 1.5, 4, col);
    a.box(-1, 10, 4, 1, col);
    a.dot(2.5, 10, ARTX.sh(a.c(col), -.35));
  });
}
function ribCage() {
  return CRIT.spr('body', -4, -1, 8, 12.5, a => {
    const [bone, shade] = SKEL_C, s = a.c(shade);
    a.box(-2.5, .5, 5.5, 7, '#24242c', { r: 2, flat: true });
    a.rect(-1, 0, 1, 8.5, ARTX.sh(s, -.2));
    for (let y = .5; y < 8; y += 1) a.dot(-1, y, ARTX.sh(s, .3));      // vertebrae
    for (let i = 0; i < 4; i++) {
      const y = 1 + i * 1.75, tip = i === 3 ? 1.75 : 3;
      a.line(-.5, y, tip - 1, y + .25, bone, 1); a.line(tip - 1, y + .5, tip - .5, y + 1, bone);
      a.line(-1, y, -3, y + .75, shade);
    }
    a.box(-3, -.5, 6.5, 1, bone);                                      // collar bone
    a.box(-3, 8, 6, 2.5, bone, { r: 1 });                              // pelvis
    a.rect(-1.5, 9, 1, 1, '#24242c'); a.rect(.5, 9, 1, 1, '#24242c');
  });
}
function skull() {
  return CRIT.spr('head', -4.5, -.5, 9.5, 9.5, a => {
    const [, shade, bone, eye] = SKEL_C, s = a.c(shade);
    a.box(-4, 0, 8, 6.5, bone, { r: 2 });
    a.box(-2.5, 5.5, 6, 2.5, bone, { r: .5 });
    a.rect(-4, 3.5, .5, 2, s); a.rect(-3.5, 4.5, .5, 1, s);
    for (const x of [-3, 1]) a.box(x, 2.5, 3, 3, '#141418', { r: 1, flat: true });
    a.rect(-2, 3.5, 1, 1, eye); a.rect(2, 3.5, 1, 1, eye);
    a.dot(-2, 3.5, ARTX.sh(a.c(eye), .55)); a.dot(2, 3.5, ARTX.sh(a.c(eye), .55));
    a.dot(.5, 5.5, '#2a2a2e'); a.rect(0, 6, 1.5, .5, '#2a2a2e');       // nose
    a.rect(-2, 6.5, 5.5, .5, '#38383e');                               // teeth
    for (const x of [-1.5, -.5, .5, 1.5, 2.5]) a.dot(x, 6.5, bone);
    a.line(-2.5, .5, -1.5, 1.5, s); a.line(-1.5, 1.5, -2, 2, s);       // crack
  });
}
function mSkeleton(e) {
  const sw = stride(e, .6), [bone, shade] = SKEL_C;
  CRIT.put(boneArm(shade), -1, -20, -Math.PI / 2 + .02);
  CRIT.put(boneLeg(shade), -1.5, -11, sw);
  CRIT.put(boneLeg(bone), 1.5, -11, -sw);
  CRIT.put(ribCage(), 0, -21);
  CRIT.put(boneArm(bone), 1, -20, -Math.PI / 2 + .1);
  ctx.drawImage(ICON.bow, 4, -27, 16, 16);
  CRIT.put(skull(), 0, -29);
}

/* ---- the creeper: a swollen seed pod with a smouldering stem, on two root feet (CREEP_C = skin, dark, light) */
const POD_FLASH = ['#f6fff6', '#cde6cd', '#ffffff'];
function podFoot(flash) {
  return CRIT.spr('foot' + flash, -2.5, -6.5, 6, 7, a => {
    const [body, dark] = flash ? POD_FLASH : CREEP_C;
    a.box(-1.5, -6, 3, 5, dark, { r: 1 });
    a.box(-1.5, -1.5, 4.5, 1.5, body, { r: .5 });
    a.dot(2, -.5, dark); a.dot(.5, -.5, dark);
  });
}
function podBody(flash, hot) {
  return CRIT.spr('body' + flash + hot, -8, -28, 16, 24.5, a => {
    const [body, dark, light] = flash ? POD_FLASH : CREEP_C, b = a.c(body);
    a.path('M0-21C4-21 6.2-17 6.2-12.5C6.2-7.5 3.5-4.5 0-4.5C-3.5-4.5-6.2-7.5-6.2-12.5C-6.2-17-4-21 0-21Z', body, { round: [0, -12.8, 6.6, 9] });
    for (const d of ['M-1-20.5Q-5-16-3.5-6', 'M-.5-20Q-1.5-12 .5-5', 'M2.5-20Q6.5-13 3.5-6']) a.stroke(d, ARTX.sh(b, -.26), .8, { over: true });      // gourd ribs
    a.speckle([light, dark], 16, 11);
    a.poly([[-.5, -20.5], [-5, -21], [-7.5, -16.5], [-3, -18.5]], dark, { cast: true });      // leaf collar
    a.poly([[.5, -20.5], [5, -21.5], [7.8, -17.5], [3, -19]], dark, { cast: true });
    a.poly([[-2.5, -20.5], [-.5, -23.5], [2.5, -20.5], [0, -19]], light, { cast: true });
    a.stroke('M0-22C0-24.5 1.5-25.5 3-25.5', '#6a5426', 1.4);          // the fuse
    a.oval(3.4, -25.6, 1.5, 1.5, '#ff8a1a'); a.dot(3, -26.5, '#ffe890'); a.dot(3.5, -26, '#ffe890');
    a.poly([[-1.5, -17], [6.5, -16.5], [5.8, -14.5], [2.5, -15.2], [-1, -14.5]], dark, { cast: true });      // leaf brow
    a.poly([[2, -15.2], [5.2, -14.6], [4.6, -12.8], [2.4, -13]], '#ffb020', { flat: true });      // slit eyes
    a.rect(3.5, -15, .5, 2, '#3a1a04'); a.dot(2.5, -14.5, '#fff0a0');
    a.rect(-1, -14.5, 1.5, 1.5, '#ffb020'); a.rect(0, -14.5, .5, 1.5, '#3a1a04');
    a.stroke('M-2-9L-.5-10.5L1-8.8L2.5-10.5L4-8.8L5.5-11', '#12261a', 1.3);      // the split it will burst along
    if (hot) a.stroke('M-1.5-9.3L-.5-10.2L1-8.6L2.5-10.2L4-8.6L5-10', '#ff9a20', .6);
  });
}
function mCreeper(e) {
  const flash = e.fuse > 0 && Math.floor(G.time * 10) % 2 === 0 ? 1 : 0, hot = e.fuse > 0 ? 1 : 0, sw = stride(e, 1.4), sc = 1 + Math.min(.25, e.fuse * .18);
  ctx.scale(sc, sc);
  CRIT.put(podFoot(flash), -2.5 + sw, 0);
  CRIT.put(podFoot(flash), 1.5 - sw, 0);
  CRIT.put(podBody(flash, hot), 0, -Math.abs(sw) * .4);
}

function spiderBack() {
  return CRIT.spr('back', -7, -6.5, 14, 13, a => {
    a.oval(0, 0, 5.8, 4.7, '#2e2426');
    a.stroke('M-4.5-1.8Q-1-5 3.5-3', '#5a4448', 1, { over: true });
    a.poly([[-2.5, -3.5], [1.5, -3.5], [0, -1.2], [1.5, 1.2], [-2.5, 1.2], [-1, -1.2]], '#c02c40');      // hourglass
    a.dot(-2, -3, '#ff8090');
    a.speckle(['#4a383c', '#1c1416'], 18, 3);
    for (const [x, y] of [[-5.5, -3], [-3.5, -5], [-1, -5.5], [1.5, -5.5], [4, -4], [-6.5, 0]]) a.rect(x, y, .5, 1, '#4a383c');      // bristles
  });
}
function spiderFront() {
  return CRIT.spr('front', -4, -5, 12.5, 10, a => {
    a.oval(0, 0, 3.6, 3, '#352a2c');
    a.oval(4.3, -.2, 3.3, 3.1, '#3e3034', { cast: true });
    a.rect(4.5, -1.5, 1.5, 1.5, '#ff2828'); a.dot(4.5, -1.5, '#ffb0a0');      // eyes
    a.rect(6.5, -1, 1, 1, '#ff2828'); a.dot(6.5, -1, '#ffb0a0');
    a.dot(4, -2.5, '#e02020'); a.dot(5.5, -2.5, '#e02020');
    a.stroke('M6 1.6Q7.4 2 7 3.8', '#e8e0d0', .9); a.stroke('M4.5 2.2Q5.4 3 4.8 4', '#bfb4a4', .8);      // fangs
  });
}
function mSpider(e) {
  const mv = Math.abs(e.vx) > .2 || e.hitX, ph = e.walk * 1.4;
  for (const far of [1, 0]) for (let k = 0; k < 4; k++) {      // the legs arch high over the body they hang from
    const dir = k - 1.5, s = mv ? Math.sin(ph + k * 1.7 + far * 3.1) * 1.3 : 0, ax = 1.2 + k * 1.3 + far * 1.2;
    const kx = ax + dir * 4.6 + s, ky = (k === 1 || k === 2 ? -12.8 : -11.4) + far * 1.4, fx = ax + dir * 6.6 + s * 1.6;
    jointed('#0c0608', far ? '#2a1e22' : '#4c3a40', 1.1, [[ax, -5], [kx, ky], [fx, -.6]]);
    R(kx - .6, ky - .6, 1.2, 1.2, far ? '#4a383c' : '#8a686e');
  }
  CRIT.put(spiderBack(), -5.5, -5.4);
  CRIT.put(spiderFront(), 2, -5);
}

/* ---- farm and wild animals */
function hoofLeg(col, hoof, w = 3, len = 6) {
  return CRIT.spr('leg' + col + len, -w / 2 - .5, -.5, w + 1.5, len + 1, a => {
    a.box(-w / 2, 0, w, len, col);
    a.box(-w / 2, len - 1.5, w + .5, 1.5, hoof);
  });
}
function pigLeg(col) {
  return CRIT.spr('leg' + col, -2, -.5, 4, 6.5, a => {
    a.box(-1.5, 0, 3, 5, col, { r: .5 });
    a.box(-1.5, 3.5, 3, 1.5, '#7a4048', { flat: true });
    a.rect(0, 4, .5, 1, '#4a2028');
  });
}
function pigBody() {
  return CRIT.spr('body', -11, -13.5, 20, 10, a => {
    a.path('M-8-9C-8-11.5-6-12.6-3-12.6L3-12.6C6-12.6 7.6-11 7.6-8.5C7.6-5.5 5.5-4 2-4L-4-4C-6.6-4-8-5.6-8-9Z', '#f2a6ae', { round: [-.4, -8.4, 8.8, 5] });
    a.oval(-3.5, -10.6, 2.6, 1, '#f9c4ca', { over: true });
    a.oval(2.5, -8, 1.6, 1.1, '#e08e98', { over: true }); a.oval(-5.5, -7.4, 1.1, .9, '#e08e98', { over: true });
    a.stroke('M-6-5.2Q-1-3.8 4-5.2', '#d4808c', .7, { over: true });
    a.stroke('M-8-9Q-10.6-9-10.2-11Q-9.6-12.8-8.6-11.6Q-8.2-10.4-9.6-10.6', '#e0808a', .8);      // curly tail
  });
}
function pigHead() {
  return CRIT.spr('head', 3.5, -17, 10.5, 11.5, a => {
    a.box(5, -13, 6.5, 6.5, '#f2a6ae', { r: 2.5 });
    a.poly([[5, -12.5], [4.6, -16.2], [8.4, -13]], '#e8909a', { cast: true });      // ear
    a.poly([[5.4, -13.2], [5.2, -14.8], [6.8, -13.2]], '#c86a78', { flat: true });
    a.box(9.5, -11, 3.5, 3.5, '#e8848f', { r: 1, cast: true });        // snout
    a.rect(10.5, -10, .5, 1.5, '#7a3440'); a.rect(12, -10, .5, 1.5, '#7a3440');
    a.rect(7.5, -11.5, 1, 1.5, '#241820'); a.dot(7.5, -11.5, '#ffffff');
    a.oval(7.6, -8.6, 1.1, .8, '#f7899a', { over: true });             // cheek
    a.stroke('M8-7.4Q9-6.9 10-7.4', '#b85a68', .6, { over: true });
  });
}
function mPig(e) {
  const sw = stride(e, .6);
  CRIT.put(pigLeg('#c97a84'), -6, -5, sw); CRIT.put(pigLeg('#c97a84'), 3, -5, -sw);
  CRIT.put(pigBody());
  CRIT.put(pigLeg('#e59aa3'), -3, -5, -sw); CRIT.put(pigLeg('#e59aa3'), 6, -5, sw);
  CRIT.put(pigHead());
}
function henLeg(col) {
  return CRIT.spr('leg' + col, -2, -.5, 5, 5, a => {
    a.rect(-.5, 0, 1, 3.5, col);
    a.rect(-1, 3, 3.5, 1, col);
    a.dot(2, 3, ARTX.sh(col, -.3));
  });
}
function henBody() {
  return CRIT.spr('body', -10.5, -13.5, 16, 12, a => {
    a.poly([[-4, -7], [-9.5, -12.5], [-7.8, -8.6], [-9.6, -7], [-4, -4]], '#e2e2e2');      // tail
    a.stroke('M-8.5-11L-5-7M-8.5-7.6L-5-6', '#bcbcc4', .6, { over: true });
    a.oval(-.5, -6.4, 5.2, 3.9, '#f6f6f4');
    a.path('M-4.6-7.6C-1.6-9.6 2.2-8.6 1.6-6C1-4.4-2.2-4.2-4.6-7.6Z', '#e4e4e8', { cast: true });      // wing
    a.stroke('M-3-6.6L0-6M-2-5.4L.6-5.2', '#bfc0c8', .6, { over: true });
  });
}
function henHead() {
  return CRIT.spr('head', 1, -15.5, 9, 10, a => {
    a.box(2, -12.5, 4.5, 6, '#f7f7f5', { r: 2 });
    a.oval(3.2, -12.8, 1, 1.2, '#d82a2a'); a.oval(4.6, -13.2, 1, 1.3, '#d82a2a'); a.oval(5.6, -12.3, .8, 1, '#d82a2a');      // comb
    a.poly([[6, -10.8], [9, -9.8], [6, -8.8]], '#f0a020');             // beak
    a.rect(6, -10, 2.5, .5, '#a86408');
    a.oval(6.1, -7.8, .8, 1.2, '#d82a2a');                             // wattle
    a.rect(4, -11, 1, 1.5, '#1a1418'); a.dot(4, -11, '#ffffff');
    a.oval(3.6, -8.8, .9, .6, '#f6c0bc', { over: true });
  });
}
function mChicken(e) {
  const sw = stride(e, 1.2);
  CRIT.put(henLeg('#c08010'), 2.5 - sw, -4);
  CRIT.put(henLeg('#eaa422'), -.5 + sw, -4);
  CRIT.put(henBody());
  CRIT.put(henHead());
}
function cowBody() {
  return CRIT.spr('body', -12, -17, 19.5, 15, a => {
    a.box(-9, -15, 15, 9, '#6a4530', { r: 2.5 });
    a.speckle(['#5a3824', '#7c5238'], 30, 5);
    a.poly([[-8.2, -15], [-4, -15], [-3.4, -12], [-5, -10.4], [-8.6, -11]], '#efe9e0', { over: true });      // patches
    a.poly([[-.6, -13], [2.8, -12.2], [3.6, -8], [.6, -7], [-1.6, -9.4]], '#efe9e0', { over: true });
    a.poly([[1.8, -15.5], [6, -15.5], [5.4, -12.8], [2.6, -13]], '#efe9e0', { over: true });
    a.oval(-5, -7.8, 1.4, 1, '#efe9e0', { over: true });
    a.box(-6.5, -6.5, 3.5, 2.5, '#f0a8b0', { r: 1, cast: true });      // udder
    a.rect(-6, -4.5, .5, 1, '#d88a94'); a.rect(-4.5, -4.5, .5, 1, '#d88a94');
    a.stroke('M-8.6-13.6Q-10.8-13-10.2-8.6', '#5a3824', 1);            // tail
    a.oval(-10.2, -7.8, 1.1, 1.6, '#2a1c14');
  });
}
function cowHead() {
  return CRIT.spr('head', 2, -21, 12, 13, a => {
    a.stroke('M6-16.5Q4.4-17.5 5.2-20', '#e8e0c8', 1.2);               // horns
    a.stroke('M10-16.5Q11.6-17.5 10.8-20', '#d8ceb0', 1.2);
    a.box(5, -17, 6, 7.5, '#6a4530', { r: 1.5 });
    a.poly([[8, -17], [10.4, -17], [11, -12], [8.4, -12]], '#efe9e0', { over: true });      // blaze
    a.box(8.5, -12.5, 4, 3.5, '#f0a8b0', { r: 1.5, cast: true });      // muzzle
    a.dot(10, -11, '#8a4450'); a.dot(11.5, -11, '#8a4450');
    a.rect(7, -15, 1, 1.5, '#181010'); a.dot(7, -15, '#ffffff');
    a.poly([[5.6, -15.6], [2.4, -16], [3.4, -13.4], [5.6, -13.8]], '#4e3222', { cast: true });      // ear
    a.dot(3.5, -15, '#e8a8a8'); a.dot(4, -15, '#e8a8a8'); a.dot(4, -14.5, '#e8a8a8');
  });
}
function mCow(e) {
  const sw = stride(e, .5);
  CRIT.put(hoofLeg('#4e3222', '#1c1410'), -7, -6, sw); CRIT.put(hoofLeg('#4e3222', '#1c1410'), 5, -6, -sw);
  CRIT.put(cowBody());
  CRIT.put(hoofLeg('#6a4530', '#1c1410'), -4.5, -6, -sw); CRIT.put(hoofLeg('#6a4530', '#1c1410'), 3.5, -6, sw);
  CRIT.put(cowHead());
}
function sheepFleece() {
  return CRIT.spr('body', -11, -18, 19, 15, a => {
    a.oval(-1.5, -9.6, 7.8, 5.6, '#eeeee6');
    for (const [x, y, rx, ry] of [[-6.4, -11, 3.2, 3], [3.4, -11.8, 3, 3], [-2, -13.8, 3.8, 2.6], [2.4, -8.4, 3, 2.6], [-6, -8, 2.6, 2.4], [-1.6, -7.4, 3.2, 2.4]]) a.oval(x, y, rx, ry, '#f2f2ec', { cast: true });
    for (const [x, y] of [[-6, -11], [-2.4, -13.6], [1, -11.4], [-4, -8], [1.4, -8], [-7.4, -8.6], [3.6, -12.4], [-.6, -9.6], [-3.6, -11.6]]) a.stroke(`M${x - 1} ${y}q1-1.4 2 0`, '#c4c2b8', .6, { over: true });      // curls
  });
}
function sheepHead() {
  return CRIT.spr('head', 2.5, -18, 9.5, 11.5, a => {
    a.box(5, -13.5, 5.5, 6.5, '#cdb394', { r: 2 });
    a.poly([[5.6, -12], [2.8, -11], [3.4, -9.4], [5.6, -10.4]], '#a88a6c', { cast: true });      // ear
    a.oval(7.5, -14, 3.4, 2.1, '#f2f2ec', { cast: true });             // forelock
    a.rect(8, -11.5, 1, 1.5, '#221a1a'); a.dot(8, -11.5, '#ffffff');
    a.dot(10, -9, '#7a5a4a'); a.line(8.5, -8, 10, -8.4, '#8a6a52');
  });
}
function mSheep(e) {
  const sw = stride(e, .5);
  CRIT.put(hoofLeg('#4a4038', '#241e1a', 2, 5), -5, -5, sw); CRIT.put(hoofLeg('#4a4038', '#241e1a', 2, 5), 3, -5, -sw);
  CRIT.put(sheepFleece());
  CRIT.put(hoofLeg('#5a4e44', '#241e1a', 2, 5), -2.5, -5, -sw); CRIT.put(hoofLeg('#5a4e44', '#241e1a', 2, 5), 5.5, -5, sw);
  CRIT.put(sheepHead());
}
function camelLeg(col) {
  return CRIT.spr('leg' + col, -2.5, -.5, 5.5, 13, a => {
    a.poly([[-2, 0], [2, 0], [1.2, 5], [1.2, 11], [-1.2, 11], [-1.2, 5]], col);
    a.oval(0, 5.6, 1.7, 1.3, col);                                     // knee
    a.box(-1.5, 10.5, 3.5, 1.5, '#3a2c18', { r: .5 });
  });
}
function camelBody() {
  return CRIT.spr('body', -13, -26, 21, 17, a => {
    a.stroke('M-9.4-17Q-12-15-11-13', '#9a7640', 1); a.oval(-11, -12.4, 1, 1.4, '#3a2c18');      // tail
    a.path('M-10-16C-10-19-8.6-20-7.6-20C-7-24.6-1-25-.4-20.6C1.6-19.6 4-19.6 5.6-17.6C7.2-15 6-11 3-11L-7-11C-9.6-11-10-13-10-16Z', '#c9a063', { round: [-2, -17, 9.5, 7.6] });
    a.stroke('M-6.4-21.4Q-4-24.2-1.6-21.4', '#dcb878', 1.1, { over: true });
    a.stroke('M-8.6-12Q-2-10.6 4.6-12', '#9a7640', 1, { over: true });
    a.speckle(['#b88e52', '#d8b276'], 26, 17);
  });
}
function camelNeck() {
  return CRIT.spr('neck', 1, -35, 15.5, 21, a => {
    a.poly([[2.6, -17], [8, -15.6], [9.2, -20], [11.2, -27], [10.6, -29], [7, -29], [6.4, -22]], '#c9a063');
    a.stroke('M7.6-17Q10-20 10.6-27', '#9a7640', 1, { over: true });
    a.poly([[7.6, -30.4], [6.8, -33.6], [9.2, -31]], '#9a7640');       // ear
    a.box(7, -31, 7, 4.5, '#c9a063', { r: 1.5 });
    a.box(11, -30, 4, 3.5, '#dcb878', { r: 1.2, cast: true });         // muzzle
    a.dot(14, -29, '#5a4020'); a.line(12, -27.6, 14.5, -27.8, '#8a6a34');
    a.rect(9, -30, 1, 1, '#181008'); a.dot(9, -30, '#ffffff'); a.rect(8.5, -30.5, 2, .5, '#6a4e26');      // heavy lid
  });
}
function mCamel(e) {
  const sw = stride(e, .45);
  CRIT.put(camelLeg('#9a7640'), -5, -12, sw); CRIT.put(camelLeg('#9a7640'), 6, -12, -sw);
  CRIT.put(camelBody());
  CRIT.put(camelNeck());
  CRIT.put(camelLeg('#c9a063'), -8, -12, -sw); CRIT.put(camelLeg('#c9a063'), 3, -12, sw);
}
function frogBody(air) {
  return CRIT.spr('body' + air, -10, -11, 18, 12, a => {
    const g = '#4fbf3a', gD = '#2f8a28', gL = '#7edf5a';
    if (air) { a.stroke('M-4-4L-7-2.4L-9-.8', gD, 1.8); a.stroke('M-2-3.4L-4-1.4L-6-.4', gD, 1.4); }
    else { a.oval(-3.8, -2.4, 2.8, 2.2, gD); a.rect(-6.5, -1, 4, 1, gD); }
    a.path('M-4.5-3C-4.5-6-2-7 1-7C4-7 5.5-5.5 5.5-3.5C5.5-1.5 3.5-.8.5-.8C-2.5-.8-4.5-1-4.5-3Z', g, { cast: true });
    a.speckle([gD], 9, 21, (u, v) => v < -3);
    a.oval(1, -1.8, 3.5, 1.2, '#cef4a8', { over: true });
    a.oval(.4, -7.4, 1.8, 1.8, gL); a.oval(3.8, -7.4, 1.8, 1.8, gL, { cast: true });
    a.rect(.5, -8, 1, 1.5, '#141414'); a.dot(.5, -8, '#ffffff'); a.rect(4, -8, 1, 1.5, '#141414'); a.dot(4, -8, '#ffffff');
    a.stroke('M2-3.8Q4-3 5.6-4.2', '#1c5a14', .6, { over: true });
    a.stroke(air ? 'M3-2.4L5.6-1.2' : 'M2-2.2L3-.6L4.8-.4', gD, 1.2);
  });
}
function mFrog(e) { CRIT.put(frogBody(e.onGround ? 0 : 1)); }

/* ---- the alligator */
const GATOR = ['#34481f', '#1f2d14', '#55692c', '#f2ead0'];      // hide, dark, lit, teeth
function gatorTail(k) {      // three pieces, so it can wag
  return CRIT.spr('tail' + k, -43, -22, 33, 21, a => {
    const [skin, dark, lit] = GATOR;
    a.poly([[[-12, -14], [-24, -11.6], [-24, -3.8], [-12, -3]], [[-22.4, -11.8], [-33, -9], [-33, -4.6], [-22.4, -3.8]], [[-31.4, -9.4], [-42, -7], [-31.4, -4.6]]][k], skin);
    for (const [x, y, h] of [[[-20, -12.4, 4.6], [-16, -13.2, 5.2]], [[-30, -9.8, 4], [-26, -10.8, 4.4]], [[-39.5, -7.6, 3], [-35.5, -8.4, 3.6]]][k]) a.poly([[x, y + .6], [x + 1, y - h], [x + 4.2, y]], dark, { cast: true });
    a.line(-41, -5.8 + (k === 0 ? 1 : 0), -12, -4.8, '#8f8252', 1, { over: true });
    a.speckle([dark, lit], 14, 31 + k);
  });
}
function gatorBody() {
  return CRIT.spr('body', -18, -23, 41, 23, a => {
    const [skin, dark, lit] = GATOR;
    for (let x = -14; x < 14; x += 5) a.poly([[x + 1.6, -15.5], [x + 3.8, -20.4], [x + 6.2, -15.5]], dark);      // far row of scutes
    a.poly([[-15, -3], [-16, -13], [-8, -17], [10, -16], [20.6, -14], [20.6, -3]], skin);
    for (let x = -14; x < 14; x += 5) { a.poly([[x - .6, -13.6], [x + 1, -21.6], [x + 4.8, -13.6]], '#18220e', { cast: true }); a.dot(x + 1, -20, lit); a.dot(x + 1, -19, lit); }
    for (let r = 0; r < 3; r++) for (let x = -13 + (r % 2) * 2; x < 17; x += 4) a.poly([[x, -11.4 + r * 2.2], [x + 2.8, -11.4 + r * 2.2], [x + 2, -10 + r * 2.2], [x + .6, -10 + r * 2.2]], r ? dark : lit, { over: true });      // hide plates
    a.speckle([dark, lit], 30, 41);
    a.poly([[-14, -5.6], [19.6, -5.6], [17, -2], [-12, -2]], '#a89a62');      // belly
    for (let x = -11; x < 17; x += 3.5) a.rect(x, -5, .5, 3, '#7c7044');
  });
}
function gatorLeg(col) {
  return CRIT.spr('leg' + col, -4, -1, 12, 9, a => {
    a.box(-3, 0, 6, 5.5, col, { r: 1.5 });
    a.box(-3, 4.5, 8, 2.5, col, { r: 1 });
    for (let i = 0; i < 3; i++) a.poly([[3.4 + i * .8, 4.8 + i * .5], [7 + i * .4, 6.2 + i * .3], [3.4 + i * .8, 7.2]], GATOR[3]);      // claws
  });
}
function gatorUpper(rage) {      // the head and top jaw, hinged at the origin
  return CRIT.spr('upper' + rage, -6, -13, 31, 19, a => {
    const [skin, dark, lit, ivory] = GATOR;
    for (let x = 2.4; x < 22; x += 3) a.poly([[x, -.8], [x + 1.2, x % 9 < 3 ? 5 : 3.2], [x + 2.4, -.8]], ivory);
    a.poly([[-5, .6], [-4.5, -8], [4, -9.6], [8, -5.6], [17, -4.6], [21, -6.6], [23.6, -3.6], [23, .4], [10, .6]], skin);
    a.line(6, -4, 17, -3.4, lit, 1, { over: true });
    a.line(-4, -.6, 22.5, -.4, dark, .5, { over: true });               // lip
    a.speckle([dark, lit], 14, 43, (u, v) => v < -1 && u > 6);
    a.box(-1.5, -11.6, 7.6, 5, dark, { r: 2, cast: true });             // eye bump
    a.rect(.5, -10, 4, 2.5, rage ? '#ff2010' : '#ffb000'); a.rect(2.5, -10, 1, 2.5, '#100400'); a.dot(1, -10, '#ffe8b0');
    a.poly([[-2, -10.6], [7, -11], [7, -8.6], [4.6, -9.6]], '#141c0c'); // heavy lid
    a.dot(20.5, -5.5, '#000000'); a.dot(21.5, -5.5, '#000000');         // nostril
  });
}
function gatorLower() {
  return CRIT.spr('lower', -5, -5, 29, 12.5, a => {
    const [skin, , , ivory] = GATOR;
    for (let x = 3; x < 21; x += 3) a.poly([[x, .2], [x + 1, x % 9 ? -2.8 : -4.4], [x + 2.2, .2]], ivory);
    a.poly([[-4, -1], [22, 0], [21.5, 3], [8, 6], [-4, 5]], skin);
    a.poly([[-3, 3], [20, 2.4], [8, 6], [-3, 5]], '#8f8252', { over: true });
    for (let x = 0; x < 16; x += 3) a.rect(x, 3.5, .5, 2, '#6a6036');
  });
}
const gatorGape = e => e.wind > 0 || e.lunge > 0 ? .55 : e.cool > .6 ? 0 : .2 + Math.sin(G.time * 2) * .05;
function mGator(e) {
  const sw = stride(e, .5), gape = gatorGape(e), [skin, dark] = GATOR;
  const wag = Math.sin(G.time * (e.tail > 1 ? 30 : 3)) * (e.tail > 1 ? 7 : 2);
  if (e.grab > 0) { ctx.translate(0, -8); ctx.scale(1, Math.cos(G.time * 14)); ctx.translate(0, 8); }   // death roll
  CRIT.put(gatorLeg(dark), -7, -7, -sw); CRIT.put(gatorLeg(dark), 11, -7, sw);
  CRIT.put(gatorTail(2), 0, wag); CRIT.put(gatorTail(1), 0, wag * .55); CRIT.put(gatorTail(0), 0, wag * .2);
  CRIT.put(gatorBody());
  CRIT.put(gatorLeg(skin), -11, -7, sw); CRIT.put(gatorLeg(skin), 8, -7, -sw);
  ctx.save(); ctx.translate(18, -8);
  Pg('#7a1620', [[-3, 0], [21, -gape * 20], [21, gape * 10]]);
  Pg('#b8485a', [[0, .6], [13, gape * 1.5], [15, gape * 6]]);      // tongue
  CRIT.put(gatorLower(), 0, 0, gape * .45);
  CRIT.put(gatorUpper(e.hp < MOBDEF.alligator.hp / 2 ? 1 : 0), 0, 0, -gape);
  ctx.restore();
  // (its health bar is drawn by drawBossBars, with the other bosses')
}

/* ---- sea creatures */
// back, body, belly, fins, markings, outline: clownfish, blue tang, perch, angelfish
const FISHPAL = [['#c2500c', '#f8861c', '#ffc27a', '#f0700e', '#ffffff', '#4a1c06'], ['#1a3ea8', '#2a72e8', '#7ec4ff', '#f8d030', '#0c1640', '#081030'],
  ['#3c6a2a', '#76a83e', '#ece6a8', '#e8702a', '#284a1c', '#1c3010'], ['#c89014', '#f8d438', '#fff4b0', '#f4a020', '#2c3038', '#4a3404']];
const FISHBODY = ['M7 .4C6.4-2.6 3.4-4 .4-3.9C-2.4-3.8-4.2-2.2-5.6-1L-5.6 1C-4.2 2.2-2.4 3.8.4 3.9C3.4 4 6.4 3 7 .4Z',
  'M6.8.6C6-2.8 3-4.4 0-4.3C-2.8-4.2-4.6-2-5.8-.8L-5.8.8C-4.6 2-2.8 4.2 0 4.3C3 4.4 5.8 3 6.8.6Z',
  'M7.8.4C6-2 3-3.3 0-3.2C-2.6-3-4.4-1.6-6-.9L-6 .9C-4.4 1.6-2.6 2.8 0 3C3 3.2 6 2.4 7.8.4Z',
  'M6.6.4C5-1 3.4-4.8-.2-5.4C-2.4-4-4-1.6-5.2-.6L-5.2.6C-4 1.6-2.4 4-.2 5.4C3.4 4.8 5 1.8 6.6.4Z'];
const FISHFINS = [['M-3.4-2.8Q-2-6 .2-5Q1-6.2 3.6-4.6L3.4-2.8Z', 'M-3 2.8Q-2.6 5.8.2 5L1.4 3.2Z'],
  ['M-4.6-1.8Q-2.6-6 3.4-4.6L4.6-2.6Z', 'M-4.6 1.8Q-2.6 6 2.4 4.6L3.6 2.6Z'],
  ['M-3.4-2.4L-3-5L-1.4-3.6L-.8-5.8L.8-4L1.8-5.8L3-3.4L4-4.6L4.6-2Z', 'M-3.6 1.8L-3.2 4.8L.6 3Z', 'M1 2.6L1.4 4.9L3.4 2.6Z'],
  ['M-2.6-3.4Q-4-7.4-7.6-9.6Q-2-9 2-3.8Z', 'M-2.6 3.4Q-4 7.4-7.6 9.6Q-2 9 2 3.8Z']];
function fishTail(h) {      // round, crescent, forked or veil, by kind
  return CRIT.spr('tail' + h, -11.5, -6, 8, 12, a => {
    const [, , , fin, , line] = FISHPAL[h];
    a.path(h === 0 ? 'M-5 0C-6.4-2.6-8-3.6-9.4-3.2C-10.4-1.4-10.4 1.4-9.4 3.2C-8 3.6-6.4 2.6-5 0Z' : h === 3 ? 'M-4.4 0L-9.8-4.4Q-7.8 0-9.8 4.4Z' : 'M-4.8 0L-9.8-4.2Q-7.2 0-9.8 4.2Z', fin);
    a.stroke('M-5.6-.4L-8.8-2.4M-5.6 0L-9 0M-5.6.4L-8.8 2.4', line, .6, { over: true });
  });
}
function fishBody(h) {
  return CRIT.spr('body' + h, -9, -11, 18, 22, a => {
    const [back, body, belly, fin, mark, line] = FISHPAL[h], shape = FISHBODY[h], on = { over: true, clip: shape };
    for (const d of FISHFINS[h]) a.path(d, fin);
    if (h === 3) a.stroke('M-1.8-4.2L-5.4-8M-.2-4.6L-3.2-8M-1.8 4.2L-5.4 8M-.2 4.6L-3.2 8', line, .6, { over: true });
    a.stroke(shape, line, 1.1);
    a.path(shape, body, { round: [.8, 0, 7.6, h === 3 ? 6 : 4.6] });
    a.path('M-7-7H8V-1.6Q2-3.6-7-.6Z', back, on);
    a.path('M-7 7H8V.8Q2 3.8-7 1.2Z', belly, on);
    if (h === 0) for (const d of ['M2.4-5Q4 0 2.4 5', 'M-1.6-5Q.4 0-1.6 5', 'M-5-5Q-4 0-5 5']) { a.stroke(d, '#1a1008', 2.4, on); a.stroke(d, mark, 1.3, on); }
    else if (h === 1) { a.path('M4.2-1.6C2-4.4-3-4.2-5.4-1.4C-3-1.6-1.6-.8-2.4.4C-2.2 2 .6 2.2 1 .6C1.2-.6-.4-.8-.8 0C-.6-2.2 2.2-2.4 4.2-1.6Z', mark, on); a.path('M-7-1.4L-3.4 0L-7 1.4Z', fin, on); }
    else if (h === 2) for (const [x, w] of [[-3.8, 1.1], [-1.4, 1.4], [1.2, 1.4], [3.6, 1]]) a.path(`M${x} -5h${w}L${x + w * .5} 1.6Z`, mark, on);
    else for (const [d, w] of [['M3.6-6Q2.6 0 3.6 6', 1.1], ['M.2-6Q-1 0 .2 6', 1.7], ['M-3.8-4Q-4.4 0-3.8 4', 1]]) a.stroke(d, mark, w, on);
    a.speckle([line + '50', '#ffffff50'], 9, 51 + h, (u, v) => u > -4 && u < 2 && Math.abs(v) < 2.6);      // scales
    a.stroke('M-2.4-2.5Q.8-3.5 3.6-2.3', '#ffffff' + 'b0', .6, on);      // wet shine
    a.stroke('M2.6-1.9Q1.5.3 2.6 2.2', line, .6, on);                  // gill
    a.oval(4.4, -.8, 1.5, 1.5, '#ffffff', { flat: true }); a.rect(4, -1.5, 1.5, 1.5, '#101018'); a.dot(5, -1.5, '#ffffff');
    a.stroke(h === 2 ? 'M7.6.7L5.8 1.3' : 'M6.8 1.2Q6 1.7 5.2 1.5', line, .6, { over: true });      // mouth
  });
}
function fishFin(h) {
  return CRIT.spr('fin' + h, -2.5, -.5, 5, 4.5, a => {
    const [, , , fin, , line] = FISHPAL[h];
    a.path('M1.8.6Q-.8.2-1.8 2.2Q.6 3.2 2 1.6Z', fin);
    a.line(1.2, 1, -1, 2, line, .5, { over: true });
  });
}
function mFish(e) {
  if (e.hue === undefined) e.hue = rand() * 4 | 0;
  const h = e.hue, f = Math.sin(e.walk * 3 + G.time * 5);
  ctx.translate(0, -4); ctx.rotate(clamp(e.vy * .15, -.35, .35));
  CRIT.turn(fishTail(h), -5, 0, f * .18, 1, 1 - Math.abs(f) * .08);
  CRIT.put(fishBody(h));
  CRIT.turn(fishFin(h), 1.6, .8, f * .35);
}
function sharkTail() {
  return CRIT.spr('tail', -26, -19, 14, 20, a => {
    a.poly([[-13, -8], [-24.4, -17.6], [-20, -8], [-23.4, -.6], [-13, -5]], '#5a6e82');
    a.line(-16, -8, -23, -16, '#6c8096', 1, { over: true });
  });
}
function sharkBody() {
  return CRIT.spr('body', -18, -24, 43, 29, a => {
    const top = '#5a6e82', belly = '#dfe6ea';
    a.poly([[-5, -12], [-1.6, -22.4], [6, -13]], top);                 // dorsal fin
    a.poly([[3, -5], [2, 1.6], [9, -4]], '#3c4c5e');                   // far pectoral
    a.poly([[-16, -7], [-6, -13], [6, -14], [17, -11], [23.6, -7], [14, -3], [-4, -2]], top);
    a.stroke('M-12-10.4Q3-14.2 17-10.4', '#6c829a', 1, { over: true });
    a.poly([[-14, -6.4], [2, -5.4], [23, -7], [13, -2.4], [-4, -1]], belly, { over: true });
    a.speckle(['#52667a', '#647a90'], 34, 57, (u, v) => v < -7);
    for (let x = 6; x < 11; x += 1.75) a.stroke(`M${x} -10.4q-1.2 2.2 0 4.2`, '#33424f', .6, { over: true });      // gills
    a.poly([[13, -5.6], [22.6, -6.6], [14, -2.4]], '#7a1620');         // mouth
    for (let x = 14; x < 21.5; x += 1.5) a.poly([[x, -6.2], [x + .7, -3.8], [x + 1.5, -6.4]], '#ffffff', { flat: true });
    a.rect(15, -10, 2, 2, '#06060a'); a.dot(15.5, -10, '#ffffff'); a.line(14, -11.4, 18, -10.4, '#2e3c4c', 1);      // eye and brow
    a.dot(21, -8, '#2e3c4c');
    a.poly([[0, -5.6], [-5.4, 3.4], [6.4, -4]], '#4c5e70', { cast: true });      // near pectoral
  });
}
function mShark(e) {
  const f = Math.sin(e.walk) * 3;
  CRIT.turn(sharkTail(), -14, -6.5, f * .07);
  CRIT.put(sharkBody());
}

/* ---- caves, deserts and ruins */
function gelBody() {      // a wobbling mound of ooze with a dense core
  return CRIT.spr('body', -10, -15.5, 20, 16.5, a => {
    const shape = 'M-7.6 0C-9-3.4-7.2-7.4-5.2-9C-4.2-12-1-13.6 2-12.2C5-11.6 6.6-9.2 6.8-6.8C8.6-4.6 8.8-1.6 7.6 0Z';
    a.path(shape, '#5fd06a' + 'd8');
    a.path('M-9-2.8Q0-.2 9-3V1H-9Z', '#3f9a4c', { over: true, clip: shape });
    a.oval(-.4, -5.4, 4.8, 3.9, '#2f9a44' + 'd0', { over: true });
    a.oval(-5.2, -5, 1.1, 1.1, '#c8ffcc' + '90', { over: true }); a.oval(4.6, -9, .9, .9, '#c8ffcc' + '90', { over: true }); a.dot(3.5, -11, '#c8ffcc');
    a.oval(-1.8, -6.6, 1.3, 1.7, '#0b2a12', { flat: true }); a.oval(3.2, -6.6, 1.3, 1.7, '#0b2a12', { flat: true });
    a.dot(-2, -7.5, '#e8ffe8'); a.dot(3, -7.5, '#e8ffe8');
    a.oval(.8, -3.4, 1.1, .8, '#0b2a12', { flat: true });
    a.stroke('M-6-8.2Q-4.6-11.4-1.6-12.4', '#c8ffcc', 1, { over: true });
  });
}
function mSlime(e) {
  const st = e.onGround ? Math.sin(G.time * 4 + e.x * 3) * .035 : clamp(-e.vy * .02, -.2, .22);
  ctx.scale(1 - st * .6, 1 + st);
  CRIT.put(gelBody());
}
function wrapArm(col) {
  return CRIT.spr('arm' + col, -3.5, -.5, 6, 13, a => {
    const o = { light: 'tr' };
    a.line(-1.5, 7, -2.8, 9.5, '#b9aa80'); a.line(-2.8, 9.5, -2.4, 11.5, '#b9aa80');      // loose end
    a.box(-1.5, 0, 3, 11.5, col, o);
    for (let y = 1; y < 10; y += 2.5) a.line(-1.5, y + 1, 1.5, y, '#8f8160');
    a.rect(0, 10.5, .5, 1, '#6a5e40');
  });
}
function wrapLeg(col) {
  return CRIT.spr('leg' + col, -2.5, -.5, 5.5, 12, a => {
    a.box(-2, 0, 4, 11, col);
    for (let y = 1.5; y < 9; y += 2.5) a.line(-2, y, 2, y + 1, '#8f8160');
    a.box(-2, 9.5, 5, 1.5, '#6a5e40', { r: .5 });
  });
}
function wrapBody() {
  return CRIT.spr('body', -8, -.5, 13, 13, a => {
    a.line(-4, 3, -6.5, 4.5, '#b9aa80', 1); a.line(-6.5, 4.5, -7, 7.5, '#d8cba4');      // loose ends
    a.box(-4, 0, 8, 10, '#d8cba4', { r: .5 });
    for (let i = 0; i < 5; i++) { const y = 1 + i * 2, t = i % 2; a.line(-4, y + t, 3.5, y + 1 - t, '#8f8160', .5, { over: true }); a.line(-4, y + t + .5, 3.5, y + 1.5 - t, '#efe4c0', .5, { over: true }); }
    a.rect(-2.5, 4.5, 3, 1.5, '#3a3220'); a.line(-2.5, 5.5, .5, 4.5, '#d8cba4');      // a gap in the wrappings
    a.line(-3, 10, -3.6, 12, '#b9aa80', 1);
    a.speckle(['#a89868'], 10, 53);
  });
}
function wrapHead() {
  return CRIT.spr('head', -7, -1, 12.5, 10, a => {
    a.line(-4, 2.5, -6.4, 4, '#b9aa80'); a.line(-6.4, 4, -6, 6.5, '#b9aa80');
    a.box(-4, 0, 8, 8, '#d8cba4', { r: 1.5 });
    for (const [y0, y1] of [[1.5, 1], [5.5, 6], [7, 6.5]]) a.line(-4, y0, 3.5, y1, '#8f8160', .5, { over: true });
    a.box(-3.5, 2.5, 7.5, 2.5, '#1a1408', { flat: true });             // eye slit
    a.rect(1, 3, 2, 1.5, '#ff4a1a'); a.rect(-2, 3, 2, 1.5, '#ff4a1a'); a.dot(1.5, 3, '#ffd070'); a.dot(-1.5, 3, '#ffd070');
    a.line(-4, 2, .5, 2.5, '#d8cba4', 1);                              // a strip fallen across it
  });
}
function mMummy(e) {
  const sw = stride(e, .7), a = -Math.PI / 2 + Math.sin(e.walk * .5) * .06;
  CRIT.put(wrapArm('#b9aa80'), -1, -19, a - .1);
  CRIT.put(wrapLeg('#b9aa80'), -2, -11, sw);
  CRIT.put(wrapBody(), 0, -21);
  CRIT.put(wrapLeg('#d8cba4'), 2, -11, -sw);
  CRIT.put(wrapArm('#d8cba4'), 1, -19, a);
  CRIT.put(wrapHead(), 0, -29);
}

/* ---- the Yeti */
const YETI = ['#eef6fb', '#c3d8e6', '#a3bfd2', '#8fb0c8', '#5f84a0'];      // fur, shade, shadow, skin, skin dark
function yetiArm(col, hand) {
  return CRIT.spr('arm' + col, -4.5, -2, 9, 21, a => {
    for (let y = 2; y < 13; y += 2.5) { a.poly([[-2, y], [-3.8, y + 2.4], [-2, y + 2]], col); a.poly([[2, y + 1], [3.8, y + 3.4], [2, y + 3]], col); }
    a.box(-2.6, 0, 5.2, 14, col, { r: 2 });
    a.shag(-2.5, 1, 5, 11, [YETI[1], '#ffffff'], 14, 61);
    a.line(2.2, 2, 2.2, 12, YETI[2], 1, { over: true });
    for (let i = 0; i < 3; i++) a.poly([[-2.2 + i * 1.8, 15.6], [-.8 + i * 1.8, 15.6], [-1.6 + i * 1.8, 18.4]], '#e8f4ff', { flat: true });      // claws
    a.box(-2.5, 13, 5.5, 3.5, hand, { r: 1.5, cast: true });
  });
}
function yetiLeg(col) {
  return CRIT.spr('leg' + col, -4, -1, 9, 13, a => {
    a.box(-3, 0, 6, 10, col, { r: 1.5 });
    for (let x = -3; x < 3; x += 1.5) a.rect(x, 9.5, .5, 1, col);
    a.shag(-3, 1, 6, 7, [YETI[1], YETI[0]], 9, 67);
    a.box(-3, 9.5, 7, 1.5, '#34495c', { r: .5 });
  });
}
function yetiBody() {
  return CRIT.spr('body', -10, -30, 20, 23, a => {
    const [fur, furD, furS] = YETI;
    for (let i = 0; i < 6; i++) { const y = -25 + i * 2.4; a.poly([[-6, y], [-8.8, y + 2.8], [-6, y + 2.6]], furD); a.poly([[6, y + 1], [8.8, y + 3.6], [6, y + 3.4]], furD); }
    for (let i = 0; i < 7; i++) a.poly([[-7 + i * 2, -13], [-4.8 + i * 2, -13], [-6.2 + i * 2, -10 + hash2(i, 1, 9) * 1.8]], i % 2 ? fur : furD);
    a.box(-7, -28, 14, 17, '#dbeaf4', { r: 4 });
    a.box(-7, -16.5, 14, 5.5, furD, { r: 2, over: true });             // belly in shadow
    a.speckle(['#dbeaf4'], 40, 79, (u, v) => v > -17.5 && v < -14.5);
    a.oval(2, -18, 3.6, 4.6, '#cfe2ef', { over: true });               // chest
    a.stroke('M2-22Q1.6-18 2-14.4M-.6-19Q2-17.6 4.6-19', furS, .6, { over: true });
    a.shag(-6.5, -27, 13, 14, [furD, '#ffffff', furS], 46, 71);
    a.stroke('M-5-26.4Q0-28.4 5-26.4', '#ffffff', 1, { over: true });
  });
}
function yetiHead() {
  return CRIT.spr('head', -8, -42, 15, 17, a => {
    const [fur, furD, , skin, skinD] = YETI;
    a.poly([[-4, -35.5], [-6.8, -40.8], [-1.6, -37]], '#8ccaf0'); a.poly([[1.2, -36.6], [3.2, -41.4], [4.4, -35.6]], '#bfe8ff');      // horns of blue ice
    a.poly([[-4.6, -33], [-7, -30.4], [-4.6, -30]], furD);             // cheek ruff
    a.box(-5, -37.6, 10, 10, fur, { r: 3 });
    a.shag(-5, -36.5, 4.5, 8, [furD, '#ffffff'], 14, 73);
    a.box(0, -34.5, 5.6, 6.6, skin, { r: 1.5, cast: true });           // face
    a.rect(1, -34, 4.6, 1, skinD);
    a.box(-.5, -35.8, 6.4, 1.8, fur, { r: .8 });                       // heavy brow
    a.rect(2, -33, 2, 1.5, '#14305a'); a.dot(3, -33, '#7ac8ff'); a.dot(3.5, -33, '#e0f8ff');      // eye
    a.rect(4.5, -32, 1.5, 1.5, skinD);                                 // nose
    a.box(1, -30.6, 4.6, 2.8, '#2a1a28', { r: .5, flat: true });       // maw
    a.poly([[1.4, -30.6], [2.9, -30.6], [2.1, -28.6]], '#fffbe8', { flat: true }); a.poly([[3.6, -30.6], [5.1, -30.6], [4.3, -28.6]], '#fffbe8', { flat: true });
    a.poly([[2.4, -27.8], [3.6, -27.8], [3, -29.4]], '#fffbe8', { flat: true });
    a.poly([[0, -28.4], [1.6, -25.4], [3.2, -28]], fur); a.poly([[3, -28], [4.6, -26], [5.6, -28.4]], furD);      // beard
  });
}
function mYeti(e) {
  const sw = stride(e, .5), [fur, furD, furS, skin, skinD] = YETI;
  const up = e.wind > 0 || e.roar > 0;
  CRIT.put(yetiArm(furS, skinD), -4, -27, up ? -2.9 : sw * .9 - .1);
  CRIT.put(yetiLeg(furS), -3.5, -11, sw * .6); CRIT.put(yetiLeg(furD), 3.5, -11, -sw * .6);
  CRIT.put(yetiBody());
  CRIT.put(yetiArm(fur, skin), 4, -27, up ? -2.6 : -sw * .9 + .1);
  CRIT.put(yetiHead());
}

/* ---- the Hellfire Imp */
const IMP = ['#d8401c', '#9a2a14', '#f06a3c', '#3a1a10'];      // red, dark red, light, horn and hoof
function impWing() {
  return CRIT.spr('wing', -15, -27, 17, 19, a => {
    a.poly([[-1, -15], [-10, -24], [-8.6, -19], [-13.2, -18.6], [-9, -15.6], [-12.2, -12.8], [-7, -13], [-3, -11]], '#8a2416');
    a.line(-1, -15, -10, -24, '#3a0a04', 1); a.line(-1, -15, -13, -18.5, '#3a0a04'); a.line(-1, -15, -12, -13, '#3a0a04');
    a.poly([[-10, -24], [-11.4, -26.4], [-8.8, -23.6]], '#f0e0c0', { flat: true });      // claw
  });
}
function impLeg(col) {
  return CRIT.spr('leg' + col, -2.5, -.5, 5.5, 9.5, a => {
    a.poly([[-1.6, 0], [1.6, 0], [2.2, 3], [.8, 5], [1.6, 7], [-.8, 7], [-1.6, 4.6], [0, 3]], col);
    a.poly([[-1.2, 6.4], [1.8, 6.4], [2.6, 8.2], [-1.2, 8.2]], IMP[3]);
  });
}
function impArm(col) {
  return CRIT.spr('arm' + col, -2.5, -.5, 5, 9.5, a => {
    a.box(-1, 0, 2, 5.5, col, { r: 1 });
    a.oval(0, 6, 1.4, 1.2, IMP[3]);
    for (const i of [-1, 0, 1]) a.line(i * .8, 6.6, i * 1.6, 8.2, '#e8d0b0');      // claws
  });
}
function impBody() {
  return CRIT.spr('body', -5, -17, 10, 11, a => {
    const [red, dk, lt] = IMP;
    a.box(-3, -15, 6, 8, red, { r: 2 });
    a.oval(1, -11, 2.2, 3.2, lt, { over: true });
    a.oval(1.2, -11, 1.1, 2, '#ffb040', { over: true });               // the fire inside
    a.line(-2, -12.6, 2.8, -12.2, dk, .5, { over: true }); a.line(-2, -10.4, 2.8, -10, dk, .5, { over: true });
    a.rect(-3, -8, 6, 1, IMP[3]);
  });
}
function impHead() {
  return CRIT.spr('head', -7, -29, 14, 16, a => {
    const [red, dk, lt, horn] = IMP;
    a.poly([[-3.6, -21], [-6.6, -23.8], [-3.4, -18.4]], dk);           // ears
    a.stroke('M-2.4-21.4Q-5-24-4-27.4', horn, 1.6); a.stroke('M2.4-21.4Q5-24 4-27.4', horn, 1.6);
    a.dot(-4, -27.5, '#f0c8a0'); a.dot(3.5, -27.5, '#f0c8a0');
    a.box(-4, -22, 8, 7.5, red, { r: 2.5 });
    a.box(-1, -21, 6, 4, lt, { r: 1, over: true });
    a.rect(0, -20, 3.5, 2, '#ffe020'); a.rect(1.5, -20, 1, 2, '#c00000'); a.dot(0, -20, '#fffbd0');      // burning eye
    a.line(-.6, -21.8, 4.4, -20.6, '#3a0a04', 1);                      // scowl
    a.box(-1, -17.6, 5.6, 1.8, '#2a0a05', { r: .5, flat: true });      // grin
    a.rect(0, -17.5, .5, 1.5, '#ffffff'); a.rect(3, -17.5, .5, 1.5, '#ffffff'); a.dot(1.5, -16.5, '#ffd0a0');
  });
}
function mImp(e) {
  const sw = stride(e, .8), fl = Math.sin(G.time * 12) * .5, [red, dk] = IMP;
  CRIT.turn(impWing(), -1, -15, fl * .32);
  jointed('#2a0804', dk, 1.1, [[-3, -8], [-6.6, -8.4], [-8.2, -6.2], [-8, -3.6]]);      // tail and barb
  Pg('#2a0804', [[-8, -.6], [-10.4, -4.4], [-8, -3.6], [-5.6, -4.4]]); Pg(red, [[-8, -1.6], [-9.4, -3.8], [-8, -3.2], [-6.6, -3.8]]);
  CRIT.put(impLeg(dk), -1.5, -8, sw); CRIT.put(impLeg(red), 1.5, -8, -sw);
  CRIT.put(impBody());
  CRIT.put(impArm(dk), -2, -14, .35 + sw * .3); CRIT.put(impArm(red), 2, -14, -.45 - sw * .3);
  CRIT.put(impHead());
}
function batWing() {
  return CRIT.spr('wing', 0, -12, 15, 14, a => {
    a.poly([[2, -5.6], [7, -9.2], [13.6, -8], [10.4, -4.4], [11.6, -1.8], [8, -2.8], [8.6, .4], [3, -1.4]], '#5e4a70');
    a.line(2, -5, 13.5, -8, '#2c1c3a', 1); a.line(2, -5, 11.4, -2.2, '#2c1c3a'); a.line(2, -5, 8.4, 0, '#2c1c3a');
    a.dot(7, -10, '#e8d8f0');
  });
}
function batBody() {
  return CRIT.spr('body', -4.5, -12, 9, 14, a => {
    a.rect(-1.5, -.8, 1, 1.5, '#2c1c3a'); a.rect(.5, -.8, 1, 1.5, '#2c1c3a');      // feet
    a.oval(0, -3.8, 3, 3.4, '#4a3a52');
    a.oval(0, -3.6, 1.6, 2.2, '#6a5674', { over: true });
    a.poly([[-2.8, -8], [-3, -11.8], [-.6, -9.2]], '#4a3a52'); a.poly([[2.8, -8], [3, -11.8], [.6, -9.2]], '#4a3a52');
    a.dot(-2.5, -10.5, '#c88a9a'); a.dot(2, -10.5, '#c88a9a');
    a.oval(0, -7.6, 2.8, 2.4, '#56445e', { cast: true });
    a.rect(-2, -8.5, 1.5, 1, '#ff3a3a'); a.rect(.5, -8.5, 1.5, 1, '#ff3a3a'); a.dot(-1.5, -8.5, '#ffd0d0'); a.dot(1, -8.5, '#ffd0d0');
    a.rect(-1, -6, .5, 1.5, '#ffffff'); a.rect(.5, -6, .5, 1.5, '#ffffff');        // fangs
  });
}
function mBat(e) {
  const f = Math.sin(G.time * 18 + e.x * 3);
  for (const side of [-1, 1]) { ctx.save(); ctx.scale(side, 1); CRIT.turn(batWing(), 2, -4, f * .42); ctx.restore(); }
  CRIT.put(batBody());
}
/* ---- the stalker: a hooded wraith that hangs just off the ground */
function wraithRobe() {
  return CRIT.spr('robe', -9, -25, 18, 27, a => {
    const dark = '#1a0a28', mid = '#2e1048';
    a.path('M-4-23C-6-20-4-14-5-10C-6.4-6-7-3-8 0L-5-2.6L-4 1L-2-3L0 .6L1.6-3L3.6 0L4-4L7.6-1C6-5 5-9 4.6-12C4-16 6-20 4-23Z', mid);
    a.stroke('M-2.4-20Q-3-10-5-3M1.6-15Q2-9 3.4-3', dark, 1.2, { over: true });
    a.speckle(['#3a1860', '#120620'], 22, 83);
    a.poly([[-3.4, -22.6], [3.4, -22.6], [0, -16.4]], dark, { over: true });
    a.stroke('M-4.4-22.4L0-16L4.4-22.4', '#8a2ac0', .8);
    a.poly([[0, -18.8], [1.8, -16.4], [0, -14], [-1.8, -16.4]], '#d060ff'); a.dot(-.5, -17.5, '#ffffff'); a.dot(-.5, -17, '#ffffff');      // heart crystal
  });
}
function wraithSleeve(col) {
  return CRIT.spr('sleeve' + col, -4, -1, 8, 21, a => {
    a.box(-.8, 11, 1.6, 4, '#b890e0');                                 // thin wrist
    for (const [x, t] of [[-.6, -2.4], [0, 0], [.6, 2.4]]) a.line(x, 14.5, t, 18, '#d8b8ff');      // crystal claws
    a.dot(-2.5, 17.5, '#ff58ff'); a.dot(2, 17.5, '#ff58ff'); a.dot(0, 17.5, '#ff58ff');
    a.poly([[-1.5, 0], [1.5, 0], [2.6, 12.4], [1.2, 11], [0, 13.6], [-1, 11.2], [-2.6, 12.6]], col, { cast: true });
  });
}
function wraithHood() {
  return CRIT.spr('hood', -9, -34, 18, 14, a => {
    a.stroke('M-3-28L-6-30.4L-6.4-33', '#c040ff', 1.2); a.stroke('M-4.6-29.4L-7.6-29', '#c040ff', .8);      // crystal antlers
    a.stroke('M3-28L6-30.4L6.4-33', '#e070ff', 1.2); a.stroke('M4.6-29.4L7.6-29', '#e070ff', .8);
    a.path('M-4.6-21C-6-25-4.6-30.6 0-31C4.6-30.6 6-25 4.6-21Q0-23-4.6-21Z', '#1a0a28');
    a.oval(1, -25.2, 2.8, 3.4, '#c8b0e8', { cast: true });             // pale mask
    a.stroke('M-1-27.4Q1-29 3.4-27', '#7a5aa0', .7, { over: true });
    a.rect(1, -27, 1, 4, '#ff58ff'); a.dot(1, -26, '#ffffff'); a.dot(1.5, -25.5, '#ffffff');      // one upright eye
    a.stroke('M-4-21.4Q0-23.6 4-21.4', '#3a1860', .8, { over: true });
  });
}
function mStalker(e) {
  const sw = stride(e, .5), t = G.time;
  ctx.translate(0, Math.sin(t * 3 + (e.t || 0)) * .8 - 1.5);
  CRIT.put(wraithSleeve('#1a0a28'), -3, -21, sw * .3 + .12);
  CRIT.turn(wraithRobe(), 0, -21, sw * .1);
  CRIT.put(wraithSleeve('#3a1860'), 3, -21, -sw * .3 - .12);
  CRIT.put(wraithHood());
  ctx.globalAlpha = .16 + Math.sin(t * 5) * .07; E(1.5, -25, 4.6, 4.6, '#e040ff'); E(0, -16.4, 4, 4.4, '#d060ff');
  ctx.globalAlpha = .7;
  for (let i = 0; i < 3; i++) R(Math.sin(t * 2 + i * 2.1) * 7, -6 - ((t * 6 + i * 9) % 20), 1, 1, '#d070ff');
  ctx.globalAlpha = 1;
}

/* ---- penguins, fungal cows and birds */
function penguinFlipper(col) {
  return CRIT.spr('flip' + col, -2, -.5, 4, 7, a => a.poly([[-1.2, 0], [1.2, 0], [1.4, 3.2], [.2, 6], [-1.4, 3.2]], col));
}
function penguinBody() {
  return CRIT.spr('body', -7.5, -15.5, 15.5, 16, a => {
    const blk = '#1b2030';
    a.poly([[-4, -3.4], [-6.8, -.8], [-3.4, -1.4]], blk);              // tail
    a.path('M-4.5-2C-6.5-6-4.5-12.6 0-13.6C3.6-14 4.6-11 4.2-9C5.6-5 4-1 .5-1C-2.5-1-3.8-1-4.5-2Z', blk);
    a.oval(1.4, -5.6, 3, 4.5, '#f6f8fa', { over: true });
    a.oval(1, -3.4, 2, 1.8, '#d4dce4', { over: true });
    a.oval(1.6, -8.8, 2.2, 1.6, '#f6c94a', { over: true }); a.rect(2, -8.4, 1.5, .5, '#e09a2c');      // neck patch
    a.stroke('M-3.6-10.6Q-2-13 1-13', '#3c4864', .8, { over: true });
    a.rect(1.5, -12, 1.5, 1.5, '#ffffff'); a.rect(2, -11.5, 1, 1, '#0a0a10');
    a.poly([[3.2, -11.4], [6.8, -10.6], [3.2, -9.4]], '#f2a21e'); a.rect(3.5, -10.4, 2.5, .5, '#a86408');      // beak
  });
}
function mPenguin(e) {      // emperor penguin: waddles side to side, flippers swing
  const moving = Math.abs(e.vx) > .2 && e.onGround, sw = moving ? Math.sin(e.walk) : 0;
  ctx.rotate(sw * .07);
  R(-2.8 + sw * .9, -1.3, 3, 1.3, '#c47a0e'); R(.2 - sw * .9, -1.3, 3.4, 1.3, '#f2a21e');
  CRIT.put(penguinFlipper('#141a28'), -1.4, -9.2, .32 - sw * .45);
  CRIT.put(penguinBody());
  CRIT.put(penguinFlipper('#2d364c'), -.4, -9.2, .28 - sw * .45);
}
// a mushroom rooted at (x, y): stem h tall, cap w wide
function toadstool(a, x, y, w, h, cap) {
  a.box(x - 1, y - h, 2, h, '#e8dcc0');
  a.path(`M${x - w / 2} ${y - h}C${x - w / 2} ${y - h - 4} ${x + w / 2} ${y - h - 4} ${x + w / 2} ${y - h}Z`, cap, { cast: true });
  a.rect(x - w / 2 + .5, y - h, w - 1, .5, '#f0d8b8');
  a.dot(x - w * .2, y - h - 2, '#fff4e4'); if (w > 4) a.dot(x + w * .18, y - h - 1.5, '#fff4e4');
}
/* the mushroom-land cattle: shaggy long-horned beasts with toadstools sprouting from their backs */
const FUNGUS = [['#7a4a58', '#5a323f', '#c8342c'], ['#8f7f55', '#6a5c3a', '#9a6238']];      // hide, shade, caps: red, brown
function fungusLeg(col) {
  return CRIT.spr('leg' + col, -3, -.5, 6.5, 7.5, a => {
    a.box(-1.5, 0, 3, 5, col);
    a.poly([[-2, 2.4], [2, 2.4], [2.4, 4.8], [.8, 3.8], [0, 5.2], [-1, 3.8], [-2.4, 4.8]], col);      // feathering
    a.box(-1.5, 4.8, 3.5, 1.4, '#2a1a16', { r: .5 });
  });
}
function fungusBody(k) {
  return CRIT.spr('body', -13, -27, 22, 25, a => {
    const [hide, dk, cap] = FUNGUS[k], lt = ARTX.sh(hide, .24);
    a.stroke('M-8.4-13Q-10.8-12.4-10.2-8.4', dk, 1.2); a.oval(-10.2, -7.6, 1.2, 1.8, dk);      // tail
    for (let i = 0; i < 10; i++) { const x = -9 + i * 1.5; a.poly([[x, -8], [x + 2.2, -8], [x + .8, -3.6 - hash2(i, 1, 5) * 1.6]], i % 3 ? hide : dk); }      // long belly hair
    a.box(-9, -15, 15, 9, hide, { r: 3 });
    a.shag(-8.6, -14.4, 14, 8, [dk, lt], 40, 89 + k);
    toadstool(a, -8, -13.4, 4.5, 2.5, cap);
    toadstool(a, 2, -14.6, 6, 3.4, cap);
    toadstool(a, -3.6, -14.8, 9, 5.6, cap);
  });
}
function fungusHead(k) {
  return CRIT.spr('head', 1, -23, 14.5, 16, a => {
    const [hide, dk] = FUNGUS[k];
    a.stroke('M6-16Q2.8-16.4 2.6-20.4', '#d8ceb0', 1.4);               // long horns
    a.box(5, -17, 6, 7.5, hide, { r: 1.5 });
    a.box(8.5, -12.5, 4, 3.5, '#e8d0c0', { r: 1.5, cast: true });
    a.dot(10, -11, '#7a4a4a'); a.dot(11.5, -11, '#7a4a4a');
    a.rect(8, -13.8, 1, 1.5, '#181010'); a.dot(8, -13.8, '#ffffff');
    a.poly([[4.8, -17.6], [11.2, -17.6], [11.6, -14], [10, -15.2], [9.2, -13.8], [8.2, -15.4], [6.6, -13.8], [5.4, -15.6]], dk, { cast: true });      // shaggy fringe
    a.stroke('M10-16.6Q13.2-17 13-21', '#e8e0c8', 1.4);
    a.poly([[5.6, -15], [2.6, -14.8], [3.8, -12.6], [5.8, -13]], dk, { cast: true });      // ear
  });
}
function mMooshroom(e) { mushCow(e, 0); }
function mBrownMooshroom(e) { mushCow(e, 1); }
function mushCow(e, k) {
  const sw = stride(e, .5), [hide, dk] = FUNGUS[k];
  CRIT.put(fungusLeg(dk), -7, -6, sw); CRIT.put(fungusLeg(dk), 5, -6, -sw);
  CRIT.put(fungusBody(k));
  CRIT.put(fungusLeg(hide), -4.5, -6, -sw); CRIT.put(fungusLeg(hide), 3.5, -6, sw);
  CRIT.put(fungusHead(k));
}

// body, belly, wing and tail, outline, beak: blue jay, cardinal, sparrow
const BIRDPAL = [['#3478cc', '#e4eef8', '#20529a', '#10244a', '#3a3f4a'], ['#cc342a', '#ee7a52', '#8e1e1a', '#3c0c0a', '#f28a1e'], ['#8a6a4a', '#e8dac0', '#5c432c', '#2a1c10', '#d8a040']];
function birdWing(h, far) {
  return CRIT.spr('wing' + h + far, -8.5, -9, 12, 11, a => {
    const [, , wingC, line] = BIRDPAL[h];
    a.path('M2-.2Q.2-4.6-6.4-7.4L-5.2-5.4L-7-5.2L-5-3.6L-6.4-2.8L-4-1.8L-4.8-.8Q-2 .8 2-.2Z', far ? ARTX.sh(wingC, -.25) : wingC);
    if (far) return;
    a.stroke('M0-1L-5.4-5.4M-.6-.6L-5.2-3.2M-1.4-.2L-4.2-1.6', line, .6, { over: true });
    if (h === 0) a.stroke('M.4-1.6L-2.8-3.6', '#ffffff', .8, { over: true });
    if (h === 2) a.stroke('M.4-1.5L-2.6-3.2', '#f4e8d0', .6, { over: true });
  });
}
function birdBody(h) {
  return CRIT.spr('body' + h, -11, -12, 22, 13.5, a => {
    const [body, belly, wingC, line, beak] = BIRDPAL[h];
    const shape = 'M-4.6-3.6C-3-6.2.4-6 2-7.4C3-8.7 5.8-8.6 6.4-6.4C6.8-4.6 6-3.4 5-2.4C3.4-.8.2-.6-1.8-1.4C-3.2-2-4-2.7-4.6-3.6Z', on = { over: true, clip: shape };
    a.path('M-3-4.6L-9.4-6.6L-8.4-4.8L-10-3.8L-8.4-3.2L-9-1.6L-3-2.6Z', wingC);      // tail
    a.stroke('M-3.6-4.1L-9-5M-3.6-3.3L-9-2.8', line, .6, { over: true });
    a.stroke('M-.6-1.4L-1.8 0M1-1.3L0 .2', '#c8802a', .7);             // feet
    if (h < 2) a.path('M3-7.8L2.2-10.6L4-9.4L4.4-10.4L5.8-7.9Z', body);      // crest
    a.stroke(shape, line, .7);
    a.path(shape, body, { round: [.9, -4.7, 5.8, 3.9] });
    a.path('M6.6-4.4Q4-4.6 2.6-3.6Q.4-2.4-3-2.6L-3 1H7Z', belly, on);
    if (h === 0) a.stroke('M6.6-4.8Q4.6-3.6 2.6-4.4', line, .8, on);
    else if (h === 1) a.path('M7-7L4.4-6.8Q3.6-5.4 4.6-4.4L7-4.4Z', '#1a0c0c', on);
    else { a.path('M6.6-5.6Q4.6-6 3.4-4.8Q4.6-3.8 6.6-4.4Z', '#f2e8d4', on); a.path('M2.4-7.4Q4-9 6.4-7.2L6-6.6Q4-7.6 2.4-6.6Z', '#5c432c', on); a.stroke('M2.8-2.4l-.9.7M1-2l-1 .7', line, .6, on); }
    a.poly([[6.1, -6.7], [9.4, -5.5], [6.3, -5]], beak); a.poly([[6.3, -5.1], [8.4, -4.8], [6, -3.9]], ARTX.sh(beak, -.25));
    a.oval(4.9, -6.4, 1, 1, '#ffffff', { flat: true }); a.rect(4.5, -7, 1, 1.5, '#101018'); a.dot(5, -7, '#ffffff');
  });
}
function mBird(e) {
  if (e.hue === undefined) e.hue = rand() * 3 | 0;
  const h = e.hue, f = Math.sin(G.time * (e.flee > 0 ? 22 : 11) + e.t);
  const flap = (x, y, k, far) => CRIT.put(birdWing(h, far), x, y, 0, 1, k < 0 ? Math.min(k, -.22) : Math.max(k, .22));
  flap(.8, -5, f * .85, 1);
  CRIT.put(birdBody(h));
  flap(.2, -4.4, f, 0);
}

function beetleShell() {
  return CRIT.spr('shell', -9.5, -11.5, 16, 10, a => {
    a.oval(-1.5, -6, 6.6, 4.4, '#2e1c12');
    a.stroke('M-7-7.4Q-2-11.6 3.6-8', '#4e3628', 1.2, { over: true });
    a.stroke('M-6.5-5.5L-4.5-6L-4-8L-2-8.5L-2-10.5M-4-5.5L-1-6L1-4.5M-1.5-8L1-7.5L2-9', '#ff7a10', 1, { over: true });      // magma cracks
    a.line(-4.2, -6.4, -4.2, -7.6, '#ffd850', .5, { over: true }); a.line(-2, -8.8, -2, -10, '#ffd850', .5, { over: true });
    a.line(-7.5, -4, 4.5, -4, '#140a06', .5, { over: true });
  });
}
function beetleHead() {
  return CRIT.spr('head', 2.5, -12, 10, 11, a => {
    a.poly([[5.4, -7], [9.4, -11.2], [11.2, -10.6], [9.6, -9.8], [9.6, -8.4], [8.6, -9], [7.6, -5.8]], '#4a3222');      // horn
    a.oval(5.5, -5, 2.7, 2.7, '#1e120c', { cast: true });
    a.rect(6.5, -6, 1.5, 1.5, '#ffb020'); a.dot(6.5, -6, '#ffe890');
    a.stroke('M7.4-3.4Q9-3 9-1.6', '#6a4a30', .8);
  });
}
function beetleWing() {
  return CRIT.spr('wing', -14, -16, 16, 12, a => {
    a.poly([[-1, -9], [-11, -14], [-13.4, -10.6], [-7, -6]], '#ffb060' + 'a8');
    a.line(-1, -9, -11, -14, '#ffd8a0'); a.line(-2, -8, -11, -10.6, '#ffd8a0');
  });
}
function mBeetle(e) {
  const fly = e.dive > 0, sw = Math.sin(e.walk * 2) * .5, f = Math.sin(G.time * 40);
  for (const [x, a] of [[-5, sw], [-1, -sw], [3, sw]]) { const an = fly ? .9 : a; jointed('#0a0604', '#34221a', 1, [[x, -3.5], [x - Math.sin(an) * 3.4, -3.5 + Math.cos(an) * 3.2]]); }
  if (fly) { CRIT.turn(beetleWing(), -1, -9, -f * .32); ctx.save(); ctx.translate(3, -1); CRIT.turn(beetleWing(), -1, -9, .55 + f * .32); ctx.restore(); }
  CRIT.put(beetleShell());
  CRIT.put(beetleHead());
}

/* ---- the Vulture King: heraldic wingspan, gold crown, bone ruff and skull trophy. Pose follows vultureAI's state. */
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
// the head is drawn a little oversized so the face reads at a distance: these scale its points about (17, -34)
const vultureAt = (x, y) => [17 + (x - 17) * 1.18, -34 + (y + 34) * 1.18];
const vulturePts = pts => pts.map(([x, y]) => vultureAt(x, y));
const vultureRect = (x, y, w, h) => [...vultureAt(x, y), w * 1.18, h * 1.18];
function vultureWingArt(far, rage) {      // one spread wing: root at the origin, reaching back along -x
  return CRIT.spr('wing' + far + rage, -53, -21, 62, 39, a => {
    const [flight, flight2, cov, rim] = far ? ['#150e1c', '#1e1528', '#271b32', '#43305a'] : ['#22182c', '#30223e', '#3d2c4a', '#6e528c'];
    const tip = far ? (rage ? '#b8281c' : '#641830') : (rage ? '#ff3a2a' : '#9a2448');
    for (let i = 0; i < 7; i++) {      // long separate "fingers" fanned out from the wrist
      const bx = -23 + i * 1.6, by = -7 + i * 1.5, tx = -49 + i * 3.6 + (i === 0 ? 4 : 0), ty = -15 + i * 4.3, mx = (bx + tx) / 2, my = (by + ty) / 2;
      a.poly([[bx, by - 2], [mx, my - 2.8], [tx, ty], [mx + 1, my + 1.6], [bx + 3, by + 3]], i % 2 ? flight : flight2, { cast: true });
      a.poly([[tx, ty], [tx + (mx - tx) * .45, ty + (my - ty) * .45 - 1.7], [tx + (mx - tx) * .4 + .5, ty + (my - ty) * .4 + 1]], tip);
      a.line(bx, by, mx, my - .5, rim, .5, { over: true });
    }
    for (let i = 0; i < 5; i++) {      // shorter feathers along the trailing edge
      const x = -19 + i * 4.4, l = 14 - i * .9;
      a.poly([[x, -2], [x + 5, -1], [x + 2.4, l], [x - .6, l - 1.6]], i % 2 ? flight : flight2, { cast: true });
      a.poly([[x + .4, l - 3.5], [x + 3.4, l - 3], [x + 2.4, l], [x - .6, l - 1.6]], tip);
      a.line(x + 2.4, 0, x + 1.6, l - 4, rim, .5, { over: true });
    }
    a.poly([[4, -3], [-7, -10], [-22, -12], [-29, -6], [-19, 0], [-7, 5], [4, 5]], cov, { cast: true });
    for (let i = 0; i < 6; i++) a.poly([[-22 + i * 4.3, -3 + i * .7], [-19 + i * 4.3, 2.8 + i * .5], [-17 + i * 4.3, -2.4 + i * .7]], rim, { cast: true });
    for (let i = 0; i < 4; i++) a.poly([[-18 + i * 5, -8 + i * .6], [-15.5 + i * 5, -3.4 + i * .6], [-13.5 + i * 5, -7.6 + i * .6]], rim, { cast: true });
    a.poly([[4, -3], [-7, -11], [-22, -13], [-30, -6.5], [-22, -10], [-7, -8]], rim);      // lit leading edge
    if (!far) a.poly([[-23, -12.4], [-28.5, -19.4], [-19.5, -12.8]], '#efe6d2');      // wrist spur
  });
}
function vultureTailArt(rage) {
  return CRIT.spr('tail' + rage, -37, -17, 29, 28, a => {
    const tip = rage ? '#ff3a2a' : '#9a2448';
    for (let i = 0; i < 5; i++) {
      const y = -13 + i * 3.2, ex = -33 + Math.abs(i - 2) * 2.5, ey = -11 + i * 4.4;
      a.poly([[-12, y - 2], [ex, ey - 2.2], [ex - 2.5, ey + .6], [ex + 1, ey + 2.2], [-11, y + 3]], i % 2 ? '#30223e' : '#22182c', { cast: true });
      a.poly([[ex + 3, ey - 1.6], [ex - 2.5, ey + .6], [ex + 3.5, ey + 1.6]], tip);
      a.line(-13, y, ex + 4, ey, '#4a3660', .5, { over: true });
    }
  });
}
function vultureLegArt(far) {
  return CRIT.spr('leg' + far, -7, -4, 18, 17, a => {
    const skin = far ? '#8a7440' : '#c9a850', claw = '#0e0a10';
    a.box(-1.6, 1, 3.2, 8, skin);
    for (let y = 2.5; y < 8; y += 2) a.rect(-1.5, y, 3, .5, '#7a6232');
    a.poly([[-3.5, 8], [6, 8], [6, 10], [-3.5, 10]], skin);
    for (const [tx, dir] of [[6, 1], [2.6, 1], [-3.5, -1]]) a.poly([[tx - dir * 1.2, 8], [tx + dir * 2.2, 8.4], [tx + dir * 2.8, 11.8], [tx + dir * .6, 9.6]], claw);
    a.poly([[-4, -3], [3.5, -3], [2, 3], [0, 1.5], [-2, 4]], far ? '#1c1424' : '#3d2c4a', { cast: true });      // feathered thigh
  });
}
function vultureBodyArt() {      // hunched, with rows of shaggy feathers
  return CRIT.spr('body', -20, -31, 38, 27, a => {
    a.poly([[-18, -12], [-15, -21], [-7, -27], [3, -29], [11, -25], [15, -18], [12, -10], [3, -6], [-9, -7]], '#2b1f36');
    a.poly([[-12, -20], [-5, -26], [3, -27], [10, -23], [3, -21], [-5, -20]], '#3d2c4a');
    for (let row = 0; row < 3; row++) for (let x = -12 + row * 2; x < 10; x += 5) {
      const y = -18 + row * 4;
      a.poly([[x, y], [x + 5, y], [x + 1.6, y + 4.8]], row % 2 ? '#493458' : '#3d2c4a', { cast: true });
    }
  });
}
function vultureNeckArt() {      // bare crimson neck, jagged bone-white ruff and a necklace with its trophy
  return CRIT.spr('neck', -5, -41, 27, 34, a => {
    const skin = '#b3263a', skinD = '#741426', bone = '#efe6d2', boneD = '#b8ac92';
    a.poly([[5, -26], [7, -34], [12, -39], [19, -38], [19, -33], [15, -32], [15, -23]], skinD);
    a.poly([[8, -26], [9.5, -33], [13, -37], [18, -36.5], [16, -33], [13.5, -31], [13.5, -24]], skin);
    for (const [x, y] of [[9, -31.5], [10, -34.5], [9, -28.5]]) a.rect(x, y, 4.5, 1, skinD);
    a.poly([[0, -29], [5, -27], [8, -29], [11, -26.5], [14, -28], [19.5, -25], [18.5, -19.5], [15.5, -22], [14, -16], [11.5, -21], [9, -15.5], [7, -21], [3, -17.5], [3, -22.5], [-3, -21.5], [1, -25.5]], boneD, { cast: true });
    a.poly([[2, -27], [5, -25.6], [8, -27.3], [11, -25], [14, -26.4], [17.8, -24.4], [17.2, -22], [14.8, -23.6], [13.6, -18.6], [11.4, -23], [9.2, -18.4], [7.2, -23], [4.4, -20.2], [4, -24], [0, -23.4]], bone);
    for (const [x, y] of [[5, -17], [7, -15], [15, -18.5], [14, -16]]) a.box(x, y, 2, 1.5, boneD);
    a.box(8.5, -14.5, 6.5, 5, bone, { r: 1.5, cast: true }); a.box(10, -10, 4, 2, bone);
    a.rect(9.5, -13, 2, 2, '#140c14'); a.rect(12.5, -13, 2, 2, '#140c14'); a.rect(11.5, -11, 1, 1, '#140c14');
    for (let x = 10.5; x < 13.5; x += 1) a.rect(x, -9.5, .5, 1.5, '#140c14');
  });
}
function vultureHeadArt(rage) {
  return CRIT.spr('head' + rage, 5, -58, 36, 31, a => {
    const skin = '#b3263a', skinD = '#741426', gold = '#f2c230', goldD = '#a8741e';
    a.poly(vulturePts([[11.5, -35], [13, -40.5], [19, -42.5], [25, -40], [26, -35], [22, -32], [14, -31.5]]), skin);
    a.poly(vulturePts([[11.5, -35], [14, -31.5], [22, -32], [18, -33.5], [14, -34.5]]), skinD);
    a.poly(vulturePts([[23.5, -40], [30, -39], [34, -35.5], [34, -29], [31.5, -32.5], [28, -34], [23, -34]]), '#e8c25a', { cast: true });
    a.poly(vulturePts([[24, -39.5], [30, -38.6], [33, -36], [28, -37]]), '#fbe6a0');
    a.poly(vulturePts([[31.5, -37.6], [34, -35.5], [34, -29], [31.5, -32.5]]), '#1c1410');
    a.rect(...vultureRect(26.5, -37, 1.6, 1), '#4a3410');
    a.poly(vulturePts([[16, -36], [18.5, -32.5], [17.2, -32.3]]), '#f0a0a0', { flat: true });      // old scar
    a.rect(...vultureRect(19, -38.2, 4, 2.6), rage ? '#ff2010' : '#ffc21a'); a.rect(...vultureRect(21, -38.2, 1, 2.6), '#140404');
    a.dot(...vultureAt(19.6, -38), '#fff4c0');
    a.poly(vulturePts([[15.5, -40.5], [25.5, -39], [24.5, -37], [17, -38.2]]), '#1c0810');      // heavy brow
    a.poly(vulturePts([[11.5, -40], [10, -49], [14.5, -44], [17, -52], [19.8, -44.5], [24.5, -50], [23.5, -41], [17.5, -42.5]]), gold, { cast: true });      // crown
    a.poly(vulturePts([[11.5, -40], [17.5, -42.5], [23.5, -41], [23.6, -42.8], [17.5, -44.3], [11.2, -41.8]]), goldD);
    a.rect(...vultureRect(16, -44.5, 2.6, 2.4), '#e0203c'); a.dot(...vultureAt(16.4, -44.2), '#ffd0d8');
    a.rect(...vultureRect(12, -43, 1.4, 1.4), '#46e6e0'); a.rect(...vultureRect(21.6, -43.4, 1.4, 1.4), '#46e6e0');
    for (const [x, y] of [[10.2, -49.2], [17.1, -52.2], [24.7, -50.2]]) a.oval(...vultureAt(x, y), 1.2, 1.2, '#fff3a6');
  });
}
function vultureJawArt() {
  return CRIT.spr('jaw', -4, -3, 14, 8, a => a.poly([[-2.4, -1.2], [8.4, 0], [6.6, 2.8], [-2.4, 2.4]], '#b8902e'));
}
function mVulture(e) {
  const o = vulturePose(e), rage = o.rage ? 1 : 0;
  ctx.translate(0, -18); ctx.rotate(o.tilt); ctx.translate(0, 18);
  ctx.save(); ctx.translate(-1, -21);      // far wing: spread forward behind the head, swept back when it dives
  if (o.sweep) { ctx.translate(-4, -1); CRIT.put(vultureWingArt(1, rage), 0, 0, o.wing + .4); } else { ctx.scale(-1, 1); CRIT.put(vultureWingArt(1, rage), 0, 0, o.wing * .85 + .2); }
  ctx.restore();
  CRIT.put(vultureTailArt(rage));
  const reach = e.carry > 0 ? 0 : e.act === 'swoop' ? -.75 : e.act === 'daze' ? 0 : .3;
  CRIT.put(vultureLegArt(1), 3, -10, reach);
  CRIT.put(vultureBodyArt());
  CRIT.put(vultureLegArt(0), -4, -10, reach);
  CRIT.put(vultureWingArt(0, rage), -4, -23, o.wing);
  CRIT.put(vultureNeckArt());
  CRIT.put(vultureJawArt(), ...vultureAt(23, -34), o.gape);      // lower jaw
  if (o.gape > .15) Pg('#4a0a14', vulturePts([[22, -35], [30, -34], [28, -34 + o.gape * 7], [22, -32]]));
  CRIT.put(vultureHeadArt(rage));
  if (e.act === 'daze') for (let i = 0; i < 3; i++) { const a = G.time * 5 + i * 2.1; R(17 + Math.cos(a) * 10, -62 + Math.sin(a) * 2.5, 2, 2, '#ffe27a'); }
}
function quillArt() {      // the feathers it shoots
  return CRIT.spr('quill', -10, -4.5, 19, 9, a => {
    a.poly([[8.4, 0], [-2, -3.6], [-9.6, -2], [-6, 0], [-9.6, 2], [-2, 3.6]], '#c060f0');
    a.poly([[6.5, 0], [-2, -2], [-7, -1.2], [-5, 0], [-7, 1.2], [-2, 2]], '#2b1f36');
    a.rect(-8.5, -.25, 15.5, .5, '#efe6d2');
  });
}

/* ---- scorpions, lizards and crabs */
function scorpBead(i) {
  return CRIT.spr('tail' + i, -3, -3.5, 6, 6.5, a => {
    const r = [2.4, 2.2, 2, 1.8, 1.6][i];
    a.oval(0, 0, r, r, i % 2 ? '#c88a2c' : '#b0701f');
    a.line(-r * .7, r * .35, r * .5, r * .7, '#5e3310', .5, { over: true });
  });
}
function scorpSting() {
  return CRIT.spr('sting', -7, -18, 8, 9, a => {
    a.poly([[-5, -16.6], [-.8, -15], [-1.8, -11.2], [-3, -14]], '#3a1c0a');
    a.dot(-2.5, -11, '#c8ff5a'); a.dot(-2.5, -10.5, '#c8ff5a');      // venom
  });
}
function scorpBody() {
  return CRIT.spr('body', -9, -9, 18, 9, a => {
    for (const [x, r] of [[-5, 2.6], [-2, 3], [1, 2.8]]) { a.oval(x, -4.8, r, 2.8, '#b0701f', { cast: true }); a.line(x - 1, -6.6, x + .6, -6.8, '#e8ac50', .5, { over: true }); }
    a.oval(4.6, -4.6, 3, 2.5, '#b0701f', { cast: true });
    a.line(3.6, -6, 5.6, -6, '#e8ac50', .5, { over: true });
    a.rect(5.5, -6, 1, 1, '#100804'); a.rect(3.5, -6, 1, 1, '#100804'); a.dot(5.5, -6, '#ff9060');
  });
}
function scorpClaw(far) {
  return CRIT.spr('claw' + far, -3.5, -3.5, 9, 7, a => {
    const col = far ? '#7a4616' : '#b87a24';
    a.oval(0, 0, 2.5, 1.9, col);
    a.poly([[0, -2], [4.8, -2.2], [1.6, -.2]], col); a.poly([[1, 1], [4.8, .6], [.4, 2.2]], col);
    a.dot(-1, -1, '#e8ac50');
  });
}
function mScorpion(e) {
  const mv = Math.abs(e.vx) > .2, t = e.walk * 1.6, sway = Math.sin(G.time * 3 + e.t) * .8;
  for (const far of [1, 0]) for (let k = 0; k < 4; k++) { const a = mv ? Math.sin(t + k * 1.7 + far * 3) * 1.3 : 0, x = -4 + k * 2.2 + far, dir = k - 1.5; jointed('#1c0e04', far ? '#5e3310' : '#9a5c1c', 1, [[x, -4], [x + dir * 2 + a, -6.5], [x + dir * 3 + a * 1.6, -.5]]); }
  [[-7, -5], [-9.5, -7.5], [-10, -10.8], [-8.5, -13.5], [-5.5, -15]].forEach(([x, y], i) => CRIT.put(scorpBead(i), x + sway * i * .25, y));
  CRIT.put(scorpSting(), sway, 0);
  jointed('#1c0e04', '#5e3310', 1.4, [[5, -6], [8, -4.5], [10, -7.5]]); CRIT.put(scorpClaw(1), 11, -8.5);
  CRIT.put(scorpBody());
  jointed('#1c0e04', '#8a5218', 1.4, [[5, -3.5], [8, -2], [10, -5]]); CRIT.put(scorpClaw(0), 11, -6);
}
function lizardBody() {
  return CRIT.spr('body', -9, -9, 20, 9, a => {
    const c = '#6f9a34', d = '#3d5c1c';
    for (let x = -5; x < 3; x += 1.6) a.poly([[x, -5], [x + .6, -7.2], [x + 1.6, -5]], d);      // crest
    a.oval(-1, -3.6, 5.2, 2.3, c);
    a.oval(-1, -2.4, 4, 1, '#d8d890', { over: true });
    a.oval(3.5, -4.2, 2.2, 1.8, c); a.oval(6.2, -4.7, 2.8, 1.8, c, { cast: true });
    a.rect(5, -3.5, 3.5, .5, '#d8d890');
    for (const x of [-3.5, -.5, 2]) a.rect(x, -4.5, 1.5, 1, d);
    a.rect(6, -6, 1.5, 1.5, '#ffcc20'); a.rect(6.5, -6, .5, 1.5, '#101010');
  });
}
function mLizard(e) {
  const s = Math.abs(e.vx) > .2 ? Math.sin(e.walk * 3) * 1.4 : 0, c = '#6f9a34', d = '#3d5c1c', w = Math.sin(G.time * 4 + e.t) * 1.2, edge = '#17240a';
  const leg = (x, a, col) => { jointed(edge, col, 1.1, [[x, -3], [x + 1 + a, -1.8], [x + 2 + a, -.6]]); R(x + 1.5 + a, -.9, 2.2, .9, col); };
  leg(-4, -s, d); leg(2, s, d);
  const tail = [[-4, -3], [-8, -2.6], [-11, -2 + w * .4], [-13, -3 + w]];
  limb(edge, 3, tail.slice(0, 2)); limb(edge, 2.3, tail.slice(1)); limb(d, 2.1, tail.slice(0, 2)); limb(c, 1.4, tail.slice(1));
  CRIT.put(lizardBody());
  if (Math.sin(G.time * 5 + e.t) > .7) limb('#e0485a', .6, [[8.8, -4], [10.8, -3.8], [11.8, -4.6]]);      // tongue
  leg(-3, s, c); leg(3, -s, c);
}
function crabShell() {
  return CRIT.spr('shell', -7.5, -9.5, 15, 9.5, a => {
    const c = '#d9482f', d = '#8e2417', l = '#f5805a';
    a.path('M-6.5-4C-6.5-7-3.5-8.4 0-8.4C3.5-8.4 6.5-7 6.5-4C6.5-2 3.5-1.2 0-1.2C-3.5-1.2-6.5-2-6.5-4Z', c, { round: [0, -5, 7, 3.8] });
    a.oval(-1.2, -6.9, 3.2, 1.1, l, { over: true });
    a.oval(0, -2.4, 4, 1.3, '#f6c9a0', { over: true });
    for (const [x, y] of [[-3.5, -5.5], [2, -6], [3.5, -4.5], [-1, -4.5], [-4.5, -4]]) a.rect(x, y, 1, 1, d);
    a.rect(-1, -3.5, 2, .5, '#5a140c');
  });
}
function crabClaw() {
  return CRIT.spr('claw', -4, -5.5, 8, 9, a => {
    a.poly([[-1.8, -1.4], [-.4, -5], [1, -1.2]], '#f5805a');
    a.oval(0, 0, 2.9, 2.4, '#d9482f', { cast: true });
    a.dot(-1, .5, '#f6c9a0'); a.dot(0, 1, '#f6c9a0');
  });
}
function crabPincer() {
  return CRIT.spr('pincer', -2, -4.5, 5.5, 6, a => a.poly([[-.2, .6], [2, -3.8], [2.4, -.2], [1.2, 1]], '#d9482f'));
}
function mCrab(e) {
  const mv = Math.abs(e.vx) > .2, t = e.walk * 3, d = '#8e2417', edge = '#3a0c06', snap = Math.max(0, Math.sin(G.time * 3 + e.t));
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const a = mv ? Math.sin(t + k * 2 + s) : 0; jointed(edge, '#b8361f', 1, [[s * (3 + k * .6), -4 + k * .4], [s * (6 + k * 1.3) + a, -5.5 + k * 1.2], [s * (6.5 + k * 1.6) + a * 1.5, -.5]]); }
  for (const s of [-1, 1]) {
    jointed(edge, d, 1.6, [[s * 4, -5], [s * 8, -6], [s * 7.5, -9]]);
    ctx.save(); ctx.translate(s * 7.8, -10.5); ctx.scale(s, 1);
    CRIT.put(crabPincer(), .6, -.8, snap * .35);
    CRIT.put(crabClaw());
    ctx.restore();
  }
  CRIT.put(crabShell());
  for (const s of [-1, 1]) { jointed(edge, d, .9, [[s * 1.5, -7.5], [s * 2, -10]]); E(s * 2, -10.6, 1.4, 1.4, '#141414'); R(s * 2 - .3, -11.6, .8, .8, '#ffffff'); }
}
const MOBDRAW = { crab: mCrab, scorpion: mScorpion, lizard: mLizard, vulture: mVulture, beetle: mBeetle, bird: mBird, zombie: mZombie, skeleton: mSkeleton, creeper: mCreeper, spider: mSpider, pig: mPig, chicken: mChicken, cow: mCow, mooshroom: mMooshroom, brown_mooshroom: mBrownMooshroom, penguin: mPenguin, sheep: mSheep, camel: mCamel, frog: mFrog,
  guardian: mGuardian, voidling: mVoidling, alligator: mGator, fish: mFish, shark: mShark, slime: mSlime, mummy: mMummy, yeti: mYeti, imp: mImp, bat: mBat, stalker: mStalker };

/* ---- what the biomes add to their walking dead */
function biomeGear(biome) {      // worn on the head: the origin is the top of it
  return CRIT.spr('gear', -8, -7, 16, 17, a => {
    if (biome === 'desert') {      // wrapped headcloth with a red band and a loose end
      a.box(-6, 1, 2.5, 7.5, '#b8904a', { r: .5 });
      a.box(-4.5, -1.2, 9, 3.2, '#e6d49c', { r: 1.2 });
      a.rect(-4.5, 1, 9, 1, '#a03a2a'); a.line(-3, -.8, 3, .4, '#c8b478');
    } else if (biome === 'swamp') {      // weed and reed draped over it
      for (const [x, l] of [[-4.6, 6.5], [-2.5, 2.5], [1.5, 2], [3.6, 4.5]]) a.box(x, .5, 1, l, '#6a8a3a');
      a.box(-4.5, -1.6, 9, 3, '#4a6a28', { r: 1.5 });
      a.dot(-2, -1, '#a0c255'); a.dot(2.5, -1, '#a0c255'); a.dot(0, -.5, '#a0c255');
    } else if (biome === 'ocean') {      // kelp, coral and a barnacle
      a.stroke('M-4.4 0Q-6.6 4-4.8 8.4', '#2a9a7a', 1.2);
      a.box(-4.5, -.8, 9, 2.2, '#1f7a6a', { r: 1 });
      a.stroke('M2.4 0L2.4-3.6M2.4-2L4-3.6M2.4-1L1-2.6', '#f08070', 1);
      a.oval(-2, -.6, 1.3, 1, '#d8d0c0'); a.dot(-2, -1, '#6a6258');
    } else if (biome === 'ash') {      // it is still burning
      a.poly([[-3.8, .8], [-3, -3.8], [-1.4, -.2]], '#e2500e', { flat: true });
      a.poly([[-1.6, .8], [0, -2.6], [1.2, .8]], '#ff7a1a', { flat: true });
      a.poly([[.8, .8], [3, -5.4], [4.2, .8]], '#ff8a1a', { flat: true });
      a.dot(2.5, -2, '#ffd04a'); a.dot(2.5, -1.5, '#ffd04a'); a.dot(2.5, -1, '#ffd04a'); a.dot(-3, -1, '#ffd04a'); a.dot(0, -.5, '#ffd04a');
    }
  }, biome !== 'ash');
}
function podGear(biome) {      // the same, on the creeper's crown: the origin is where its stem starts
  return CRIT.spr('gear', -9, -8, 18, 22, a => {
    if (biome === 'desert') { a.oval(-3, -1.5, 1.8, 1.6, '#f06a9a'); a.dot(-3.5, -2, '#ffd040'); a.dot(-3, -1.5, '#ffd040'); }      // cactus flower
    else if (biome === 'swamp') { for (const [x, y, l] of [[-6.4, 3, 6], [-4, .5, 3], [5.6, 2, 5]]) a.box(x, y, 1, l, '#8aa448'); a.box(-4, -.5, 3, 1.5, '#4a6a28', { r: .7 }); }
    else if (biome === 'ocean') { a.stroke('M-3 0L-4-4M-3.5-2L-6-3.4M-3.4-1.4L-1.6-3.6', '#f08070', 1); a.oval(-4.6, 6, 1.3, 1.1, '#d8d0c0'); a.oval(-3, 8, 1, .9, '#d8d0c0'); }
    else if (biome === 'ash') { a.stroke('M-4 6L-2 8L-3 11M3 9L4.5 11L3.5 13', '#ff8a1a', .8); a.poly([[-4.6, 1], [-4, -3], [-2.6, .4]], '#ff7a1a', { flat: true }); a.dot(-4, -.5, '#ffd04a'); }
    else if (biome === 'mushroom') { toadstool(a, -4.5, 1.5, 6, 2.5, '#c4302b'); }
    else if (biome === 'snow') { a.box(-5.5, -.6, 11, 2.6, '#ffffff', { r: 1.3 }); for (const [x, l] of [[-4.5, 3], [-2, 1.8], [3.8, 2.6]]) a.poly([[x, 1.6], [x + 1.4, 1.6], [x + .7, 1.6 + l]], '#cdf0ff', { flat: true }); }
  });
}
function frostCloak() {      // tattered cloak behind a snow skeleton
  CRIT.put(CRIT.spr('cloak', -12, -24, 12, 24, a => {
    a.poly([[-1, -22], [-6, -21], [-10, -5], [-8, -7], [-7, -2], [-5, -6], [-3, -3], [-2, -12]], '#47667f');
    a.poly([[-2, -22], [-6, -20], [-7.5, -9], [-4, -12]], '#5f84a0', { over: true });
    a.stroke('M-5-20Q-8-12-8.6-6', '#7aa0bc', .7, { over: true });
  }));
}
function frostGear() {      // hood, snowy shoulders, torn tunic, ice crystals and icicles
  CRIT.put(CRIT.spr('frost', -8, -39, 18, 32, a => {
    a.box(-5.5, -29, 2.5, 9, '#6f90ac', { r: .5 });
    a.box(-5, -31.4, 10, 3.4, '#6f90ac', { r: 1.2 }); a.rect(-4.5, -31.4, 9, 1, '#ffffff'); a.rect(-3, -28.5, 7, .5, '#47667f');
    a.poly([[-3, -30.6], [-2, -37.2], [0, -30.6]], '#bfeaff'); a.poly([[1, -30.6], [3.2, -35.4], [4.6, -30.6]], '#e8f8ff');
    a.box(-4.5, -21.5, 9, 2.5, '#6f90ac', { r: .5 }); a.box(-6.6, -22.6, 5, 2.6, '#ffffff', { r: 1.2 }); a.box(2, -22.6, 4, 2.2, '#ffffff', { r: 1 });
    a.rect(-3, -14, 6, 2, '#47667f'); a.rect(-3, -12, 2, 4, '#6f90ac'); a.rect(1, -12, 2, 2, '#6f90ac');
    for (const [x, y, h] of [[3, -28, 2.6], [-4.4, -19, 3], [5, -20, 3.6], [8, -19, 2]]) a.poly([[x, y], [x + 1.3, y], [x + .6, y + h]], '#cdf0ff', { flat: true });
  }));
  R(-2, -25.5, 1, 1, '#e0faff'); R(2, -25.5, 1, 1, '#e0faff');
  for (let i = 0; i < 4; i++) R(Math.sin(G.time + i * 2) * 9, -34 + ((G.time * 6 + i * 9) % 32), 1, 1, '#ffffff');
}
function infested() {      // mycelium patches, shelf fungus, mushrooms everywhere and drifting spores
  CRIT.put(CRIT.spr('fungus', -12, -37, 26, 37, a => {
    for (const [x, y, w, h] of [[-4, -28, 3, 2], [-1, -23, 2, 1], [-4, -19, 3, 3], [1, -15, 3, 2], [-3, -9, 2, 4], [1, -5, 3, 2], [5, -20, 2, 2]]) a.box(x, y, w, h, '#cbb8d8', { r: 1 });
    for (const [x, y, w] of [[-8, -19, 5], [-9, -14, 6], [2, -7, 4], [-7, -5, 4]]) { a.path(`M${x} ${y + 1.5}C${x} ${y - 1} ${x + w} ${y - 1} ${x + w} ${y + 1.5}Z`, '#b88a5e'); a.rect(x + 1, y + 1.5, w - 2, .5, '#e8dcc0'); }
    for (const [x, y, w, h, red] of [[-2, -28, 11, 3, 1], [4, -28, 6, 2, 0], [-6, -21, 7, 3, 0], [8, -20, 5, 2, 1], [0, -15, 4, 1, 1], [3, -10, 4, 1, 0], [-4, -6, 5, 1, 1], [11, -19, 3, 1, 0]]) toadstool(a, x, y, w, h, red ? '#d8302a' : '#946640');
  }));
  for (let i = 0; i < 6; i++) R(Math.sin(G.time * 2 + i * 2) * 10, -4 - ((G.time * 5 + i * 7) % 32), 1, 1, '#f0e6cc');
}
// custom gear: [drawn behind the body, drawn over it]
const MOBGEAR = { snow_skeleton: [frostCloak, frostGear], snow_zombie: [null, frostGear], mushroom_zombie: [null, infested], mushroom_skeleton: [null, infested] };

/* ---- boats */
function hullArt(key) {
  return CRIT.spr('hull' + key, -18, -16, 36, 17.5, a => {
    const c = ITEMS[key].col, m = ARTX.mul, seam = m(c, .5);
    a.poly([[-12.6, -8.6], [12.6, -8.6], [9.8, 0], [-9.8, 0]], m(c, .72));      // keel
    a.poly([[-13, -8.8], [13, -8.8], [11.3, -3.4], [-11.3, -3.4]], c);
    a.line(-11.4, -5.5, 11.4, -5.5, seam, .5, { over: true }); a.line(-10.4, -2.5, 10.4, -2.5, seam, .5, { over: true });      // planks
    for (const x of [-5, 4]) { a.line(x, -8, x, -5.5, seam, .5, { over: true }); a.line(x + 4, -5, x + 4, -2.5, seam, .5, { over: true }); }
    for (let x = -9; x <= 9; x += 6) { a.dot(x, -7, '#2e2016'); a.dot(x + 2.5, -4.5, '#2e2016'); }      // nails
    a.speckle([m(c, .84), m(c, 1.12)], 40, 97);
    a.poly([[9, -10], [13.8, -14.2], [15.8, -14.2], [14, -7]], m(c, 1.05));      // raised bow
    a.poly([[-12, -10], [-14.4, -12.6], [-16, -12.6], [-13, -7]], m(c, 1.05));   // stern
    a.box(-13.2, -10.2, 26.4, 2, m(c, 1.25), { r: .5 });                        // gunwale
    a.box(12.4, -15, 4, 1.6, m(c, 1.3), { r: .7 }); a.box(-16.6, -13.4, 3.4, 1.4, m(c, 1.3), { r: .7 });
  });
}
function oarArt(key) {
  return CRIT.spr('oar' + key, -2.5, -.5, 5, 15, a => {
    const c = ITEMS[key].col, m = ARTX.mul;
    a.box(-.6, 0, 1.2, 10, m(c, .65));
    a.box(-1.6, 9, 3.2, 5, c, { r: 1.4 });
  });
}
function drawBoat(b, ox, oy) {
  const cx = Math.round((b.x + b.w / 2) * T - ox), by = Math.round((b.y + b.h) * T - oy), u = T / 16, rower = (p.boat === b || (b.g && !!riderOf(b))) && Math.abs(b.vx) > .3;
  const key = boatKey(b.wood), sharp = ctx.imageSmoothingEnabled;
  KIND = 'boat'; MT = 0;
  ctx.save(); ctx.translate(cx, by); ctx.scale(u * b.face, u); ctx.imageSmoothingEnabled = T < 32;
  CRIT.put(oarArt(key), -1, -8.6, .9 + (rower ? Math.sin(G.time * 7) * .35 : 0));      // behind the hull, swings while rowing
  CRIT.put(hullArt(key));
  ctx.restore(); ctx.imageSmoothingEnabled = sharp;
  if (b.surf !== null && b.surf < b.y + b.h) {                              // the lower hull sits in the water
    const sy = Math.round(b.surf * T - oy);
    ctx.fillStyle = 'rgba(44,96,214,.45)'; ctx.fillRect(cx - 13 * u, sy, 26 * u, by - sy);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(cx - 14 * u, sy, 28 * u, Math.max(1, u * .8));
  }
}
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
    ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = T < 32; ctx.scale(u * dpr, u * dpr); ctx.translate(20, 36); MT = hurt;
    MOBDRAW[e.type]({ walk: fish ? (a - G.time * 5) / 3 : a, vx: fr < 0 ? 0 : 1, vy: 0, onGround: !air, hue: e.hue, x: 0 });
    ctx = main; MT = 0; SPRITE.set(key, c);
  }
  ctx.save(); ctx.translate(Math.round((e.x + e.w / 2) * T - ox), Math.round((e.y + e.h) * T - oy)); ctx.scale(e.face, 1);
  if (fish) { ctx.translate(0, -4 * u); ctx.rotate(clamp(e.vy * .15, -.35, .35)); ctx.translate(0, 4 * u); }
  ctx.drawImage(c, -20 * u, -36 * u, c.width / dpr, c.height / dpr);
  ctx.restore();
}
function drawMob(e, ox, oy) {
  KIND = e.type;
  if (CACHED.has(e.type)) return drawCached(e, ox, oy);
  const d = MOBDEF[e.type], f = MOBDRAW[d.base || e.type]; if (!f) return;
  const sharp = ctx.imageSmoothingEnabled;
  MT = e.hurt > 0 ? 1 : 0;
  ctx.save(); ctx.translate(Math.round((e.x + e.w / 2) * T - ox), Math.round((e.y + e.h) * T - oy)); { const sc = d.sc || 1; ctx.scale(T / 16 * e.face * sc, T / 16 * sc); }      // sc: the imp boss is drawn bigger than its art grid
  ctx.imageSmoothingEnabled = T < 32;      // when the art is shrunk, smoothing keeps its thin lines
  const [behind, over] = MOBGEAR[e.type] || [];
  if (behind) behind();
  PAL = d.pal || null; f(e); PAL = null;
  if (over) over();
  else if (d.biome) { if (d.base === 'creeper') CRIT.put(podGear(d.biome), 0, -21); else CRIT.put(biomeGear(d.biome), 0, -29); }
  ctx.restore(); ctx.imageSmoothingEnabled = sharp; MT = 0;
}
function arrowArt() {
  return CRIT.spr('arrow', -10, -2.5, 16.5, 5, a => {
    a.rect(-8, -.5, 11, 1, '#8a6a3a'); a.rect(-8, -.5, 11, .5, '#b08c50');
    a.poly([[2.4, -1.8], [5.6, 0], [2.4, 1.8]], '#c4c8d0');
    a.poly([[-9.6, -2.2], [-6.4, -.4], [-4.4, -.4], [-7.6, -2.2]], '#eeeeee'); a.poly([[-9.6, 2.2], [-6.4, .4], [-4.4, .4], [-7.6, 2.2]], '#d4d4de');
    a.rect(-8.5, -.5, 1, 1, '#c83a3a');
  });
}
function drawArrow(a, ox, oy) {
  if (a.ball || a.quill) return;      // fireballs and vulture feathers are drawn after the lighting pass (drawBossFx) so they glow in the dark
  if (a.fire) { ctx.fillStyle = '#ff7a1a'; ctx.fillRect(a.x * T - ox - T * .15, a.y * T - oy - T * .15, T * .3, T * .3); return; }
  const sharp = ctx.imageSmoothingEnabled;
  KIND = 'arrow'; MT = 0;
  ctx.save(); ctx.translate(Math.round(a.x * T - ox), Math.round(a.y * T - oy));
  ctx.rotate(a.stuck ? a.ang || 0 : Math.atan2(a.vy, a.vx)); if (!a.stuck) a.ang = Math.atan2(a.vy, a.vx);
  ctx.scale(T / 16, T / 16); ctx.imageSmoothingEnabled = T < 32;
  CRIT.put(arrowArt());
  ctx.restore(); ctx.imageSmoothingEnabled = sharp;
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
    ctx.save(); ctx.translate(a.x * T - ox, a.y * T - oy); ctx.rotate(a.ang || 0); ctx.scale(T / 16, T / 16); MT = 0; KIND = 'quill';
    CRIT.put(quillArt());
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
