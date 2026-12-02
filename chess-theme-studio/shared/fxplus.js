/* v2.11 : encore plus d'animations (déplacements, prises, échecs, mats, victoire, défaite). Branché dans les registres de fx.js / fxmore.js.
   Tout est du DOM + Web Animations : rien ne tourne en continu, tout est retiré à la fin. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  if (!CX.FX || !CX.FX.k) return;
  const { mk, anim, gone, sparks, ring, E, rand, pick, clamp, dangerGlow, edgeFlash, tremble, bolt, captureShatter } = CX.FX.k;
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const whole = (box, bg, extra) => mk(`inset:0;background-image:${bg};background-size:100% 100%;background-repeat:no-repeat;${extra || ''}`, box);
  const both = (a, b) => ({ cancel() { [a, b].forEach((x) => { try { if (x) x.cancel(); } catch (e) { /* ignore */ } }); } }); // le roi peut porter 2 animations (transformation + opacité)

  /* =================== DÉPLACEMENTS ===================
     reçoivent { el, dx, dy, dist, sq, a, from, to, bg, board } et retournent { main } */
  Object.assign(CX.FX.moveStyles, {
    jelly(c) { // gélatine : s'étire en filant, s'écrase à l'arrivée puis oscille
      const { el, dx, dy, dist, sq, a } = c;
      const main = a.durationMs * (0.8 + 0.08 * Math.min(dist, 6)) + 380, N = 44, fr = [];
      const ang = (Math.atan2(-dy, -dx) * 180) / Math.PI, split = 0.55;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        let x, y, sx, sy;
        if (t < split) { const u = t / split, p = E.inOutCubic(u), s = 1 + 0.38 * Math.sin(Math.PI * u); x = dx * (1 - p); y = dy * (1 - p); sx = s; sy = 1 / s; }
        else { const u = (t - split) / (1 - split), w = Math.exp(-4.2 * u) * Math.cos(u * 3.4 * Math.PI * 2) * 0.3; x = 0; y = 0; sx = 1 - w; sy = 1 + w * 0.9; }
        fr.push({ transform: `translate(${x}px,${y}px) rotate(${ang}deg) scale(${sx},${sy}) rotate(${-ang}deg)`, zIndex: '70', offset: t });
      }
      fr[N].transform = 'translate(0px,0px) rotate(0deg) scale(1,1) rotate(0deg)';
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      return { main: main * split };
    },
    rocket(c) { // frémit, puis part en accélérant avec une traînée de feu
      const { el, dx, dy, dist, sq, a, from, to } = c;
      const main = a.durationMs * (0.7 + 0.08 * Math.min(dist, 6)) + 260, N = 40, fr = [], shakeEnd = 0.2;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        let x, y, sc;
        if (t < shakeEnd) { const k = Math.sin(t * 90) * sq * 0.025 * (t / shakeEnd); x = dx + k; y = dy - k * 0.6; sc = 1 + 0.06 * (t / shakeEnd); }
        else { const u = (t - shakeEnd) / (1 - shakeEnd), p = u * u * u; x = dx * (1 - p); y = dy * (1 - p); sc = 1.06 - 0.06 * u; }
        fr.push({ transform: `translate(${x}px,${y}px) scale(${sc},${sc})`, zIndex: '70', offset: t });
      }
      fr[N].transform = 'translate(0px,0px) scale(1,1)';
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      anim(el, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.6) drop-shadow(0 0 10px #ff7a1f)', offset: shakeEnd + 0.05 }, { filter: 'brightness(1.3) drop-shadow(0 0 12px #ff4d1f)', offset: 0.85 }, { filter: 'brightness(1)' }], { duration: main + 80 });
      const steps = clamp(Math.round(dist * 3), 5, 22);
      for (let k = 0; k < steps; k++) {
        const u = (k + 1) / (steps + 1), p = u * u * u, t = shakeEnd + u * (1 - shakeEnd);
        const x = from.left + sq / 2 + (to.left - from.left) * p, y = from.top + sq / 2 + (to.top - from.top) * p;
        sparks(x, y, 3, { speed: sq * 0.3, gravity: sq * 0.25, delay: main * t, size: 6, colors: ['#fff3b0', '#ffb02e', '#ff5a1f'] });
      }
      const t2 = { x: to.left + sq / 2, y: to.top + sq / 2 };
      ring(t2.x, t2.y, sq * 1.4, main, 'rgba(255,150,40,.9)');
      sparks(t2.x, t2.y, 12, { speed: sq, gravity: sq * 0.4, delay: main, size: 5, colors: ['#fff', '#ffd23f', '#ff7a1f'] });
      return { main };
    }
  });

  /* =================== PRISES ===================  (left, top, sq, bg, delay) */
  Object.assign(CX.FX.captureStyles, {
    coins(left, top, sq, bg, delay) { // la pièce se retourne, devient dorée puis éclate en pièces d'or
      const cx = left + sq / 2, cy = top + sq / 2, t0 = delay + 600;
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      anim(w, [
        { transform: 'perspective(500px) rotateY(0deg) scale(1)', filter: 'none', opacity: 1 },
        { transform: 'perspective(500px) rotateY(540deg) scale(.92)', filter: 'sepia(1) saturate(4) brightness(1.3)', opacity: 1, offset: 0.7 },
        { transform: 'perspective(500px) rotateY(900deg) scale(.15)', filter: 'sepia(1) saturate(5) brightness(1.7)', opacity: 0 }
      ], { duration: 720, delay, easing: 'ease-in', fill: 'both' });
      for (let i = 0; i < 9; i++) {
        const sz = sq * rand(0.16, 0.26), ang = rand(-Math.PI * 0.95, -Math.PI * 0.05), v = sq * rand(0.7, 1.5), dx = Math.cos(ang) * v, dy = Math.sin(ang) * v;
        const co = mk(`left:${cx - sz / 2}px;top:${cy - sz / 2}px;width:${sz}px;height:${sz}px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff7b0,#ffd23f 45%,#c98a00);border:1.5px solid #8a5a00;box-shadow:0 0 8px rgba(255,200,60,.8);opacity:0;`);
        anim(co, [
          { opacity: 0, transform: 'translate(0,0) scaleX(1)' },
          { opacity: 1, transform: `translate(${dx * 0.5}px,${dy}px) scaleX(-1)`, offset: 0.4 },
          { opacity: 1, transform: `translate(${dx}px,${dy * 0.2 + sq * 0.7}px) scaleX(1)`, offset: 0.8 },
          { opacity: 0, transform: `translate(${dx * 1.1}px,${sq * 1.05}px) scaleX(-1)` }
        ], { duration: 1000, delay: t0 + rand(0, 140), easing: 'ease-out', fill: 'both' });
        gone(co, t0 + 1300);
      }
      ring(cx, cy, sq * 1.7, t0, 'rgba(255,210,70,.95)');
      sparks(cx, cy, 14, { colors: ['#fff7b0', '#ffd23f', '#ffb300'], speed: sq * 0.85, gravity: sq * 0.5, delay: t0, size: 5 });
      gone(box, delay + 900);
    },
    sink(left, top, sq, bg, delay) { // elle s'enfonce dans le plateau comme dans des sables mouvants
      const cx = left + sq / 2, by = top + sq * 0.88;
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;overflow:hidden;`);
      const w = whole(box, bg);
      anim(w, [
        { transform: 'translateY(0) rotate(0deg) scale(1)', filter: 'brightness(1)' },
        { transform: `translateY(${sq * 0.25}px) rotate(-6deg) scale(.96)`, filter: 'brightness(.9)', offset: 0.35 },
        { transform: `translateY(${sq * 1.05}px) rotate(8deg) scale(.9)`, filter: 'brightness(.5)' }
      ], { duration: 950, delay, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
      [0, 200, 400].forEach((d, i) => ring(cx, by, sq * (1.1 + i * 0.35), delay + 250 + d, 'rgba(160,130,90,.85)'));
      sparks(cx, by, 10, { colors: ['#b59a6a', '#8a7048', '#d9c49a'], speed: sq * 0.5, gravity: sq * 0.6, delay: delay + 450, size: 4, angle: -Math.PI / 2, spread: 1.2 });
      gone(box, delay + 1100);
    }
  });

  /* =================== ÉCHECS ===================  (g, king, kingEl, board) */
  Object.assign(CX.FX.checkStyles, {
    warning(g, king, kingEl) { // un panneau ⚠ jaillit au-dessus du roi
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2;
      const t = mk(`left:${cx - g.sq * 0.5}px;top:${cy - g.sq * 1.2}px;width:${g.sq}px;height:${g.sq}px;font:700 ${g.sq * 0.8}px/${g.sq}px sans-serif;text-align:center;color:#ffd23f;text-shadow:0 0 10px #ff9a00,0 0 22px #ff3b1f;opacity:0;`);
      t.textContent = '⚠';
      anim(t, [
        { opacity: 0, transform: 'scale(.2) rotate(-25deg)' }, { opacity: 1, transform: 'scale(1.35) rotate(8deg)', offset: 0.25 }, { opacity: 1, transform: 'scale(1) rotate(-4deg)', offset: 0.4 },
        { opacity: 1, transform: 'scale(1.12) rotate(3deg)', offset: 0.55 }, { opacity: 1, transform: 'scale(1) rotate(0deg)', offset: 0.7 }, { opacity: 0, transform: `scale(1) translateY(${-g.sq * 0.15}px)` }
      ], { duration: 1300, fill: 'both' });
      gone(t, 1400);
      dangerGlow(p.left, p.top, g.sq, 2, true); edgeFlash(g.r, 2, 'rgba(255,170,0,.6)');
      if (kingEl) tremble(kingEl, g.sq * 0.035, 600);
    },
    shockwave(g, king, kingEl, board) { // onde de choc rouge qui traverse tout le plateau
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2, S = g.r.width * 1.7;
      [0, 170, 340].forEach((d, i) => {
        const r = mk(`left:${cx - S / 2}px;top:${cy - S / 2}px;width:${S}px;height:${S}px;border-radius:50%;border:${3 - i}px solid rgba(255,${60 + i * 40},60,.85);box-shadow:0 0 18px rgba(255,60,40,.6),inset 0 0 18px rgba(255,60,40,.35);opacity:0;`);
        anim(r, [{ opacity: 0.95, transform: 'scale(.05)' }, { opacity: 0, transform: 'scale(1)' }], { duration: 950, delay: d, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' });
        gone(r, 1150 + d);
      });
      if (board) anim(board, [{ transform: 'scale(1)' }, { transform: 'scale(1.012)', offset: 0.15 }, { transform: 'scale(1)' }], { duration: 450, composite: 'add' });
      dangerGlow(p.left, p.top, g.sq, 2, true);
      if (kingEl) tremble(kingEl, g.sq * 0.04, 650);
    }
  });

  /* =================== MATS (le roi) ===================  c = { g, king, kingEl, p, cx, cy, opts } ; on retourne ce qu'il faut pour annuler */
  Object.assign(CX.FX.mateStyles, {
    vortex(c) { // le roi est aspiré dans un tourbillon
      const { g, cx, cy, kingEl } = c;
      const mask = 'radial-gradient(circle,transparent 18%,#000 22%,#000 60%,transparent 70%)';
      const sw = mk(`left:${cx - g.sq * 1.1}px;top:${cy - g.sq * 1.1}px;width:${g.sq * 2.2}px;height:${g.sq * 2.2}px;border-radius:50%;background:conic-gradient(from 0deg,rgba(120,80,255,0),rgba(120,80,255,.75),rgba(60,200,255,0),rgba(255,80,200,.65),rgba(120,80,255,0));-webkit-mask:${mask};mask:${mask};opacity:0;`);
      anim(sw, [{ opacity: 0, transform: 'scale(.2) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(360deg)', offset: 0.25 }, { opacity: 1, transform: 'scale(.9) rotate(1080deg)', offset: 0.75 }, { opacity: 0, transform: 'scale(.1) rotate(1500deg)' }], { duration: 1600, easing: 'ease-in-out', fill: 'both' });
      gone(sw, 1700);
      [0, 1, 2].forEach((i) => ring(cx, cy, g.sq * (2.5 - i * 0.6), 200 + i * 200, 'rgba(150,120,255,.85)'));
      sparks(cx, cy, 24, { colors: ['#b9a0ff', '#6fd3ff', '#ff8fe6', '#ffffff'], speed: g.sq * 1.2, gravity: 0, delay: 950, size: 5 });
      const a = anim(kingEl, [{ transform: 'rotate(0deg) scale(1)' }, { transform: 'rotate(1080deg) scale(.05)' }], { duration: 1150, delay: 250, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards', composite: 'add' });
      return both(a, anim(kingEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 1350, fill: 'forwards' }));
    },
    freeze(c) { // le roi se couvre de glace puis vole en éclats
      const { g, p, cx, cy, kingEl, opts } = c;
      const ice = mk(`left:${p.left}px;top:${p.top}px;width:${g.sq}px;height:${g.sq}px;border-radius:12%;background:linear-gradient(135deg,rgba(210,245,255,.75),rgba(120,200,255,.35) 55%,rgba(220,250,255,.7));border:2px solid rgba(220,250,255,.95);box-shadow:0 0 18px rgba(130,210,255,.9),inset 0 0 14px rgba(255,255,255,.7);opacity:0;`);
      anim(ice, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.3 }, { opacity: 1, transform: 'scale(1)', offset: 0.65 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 1300, fill: 'both' });
      gone(ice, 1400);
      ring(cx, cy, g.sq * 1.6, 100, 'rgba(170,230,255,.9)');
      sparks(cx, cy, 10, { colors: ['#e6faff', '#9fe0ff'], speed: g.sq * 0.5, gravity: -g.sq * 0.1, delay: 150, size: 4 });
      if (opts.bg && opts.bg !== 'none') captureShatter(p.left, p.top, g.sq, opts.bg, 900);
      sparks(cx, cy, 26, { colors: ['#e6faff', '#9fe0ff', '#ffffff'], speed: g.sq * 1.5, gravity: g.sq * 0.8, delay: 900, size: 5 });
      ring(cx, cy, g.sq * 2, 900, 'rgba(220,250,255,.9)');
      const tint = anim(kingEl, [{ filter: 'none' }, { filter: 'grayscale(.6) sepia(1) hue-rotate(165deg) saturate(3) brightness(1.25)', offset: 0.5 }, { filter: 'grayscale(.6) sepia(1) hue-rotate(165deg) saturate(3) brightness(1.4)' }], { duration: 900, fill: 'forwards' });
      return both(tint, anim(kingEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 900, fill: 'forwards' }));
    },
    ascend(c) { // le roi monte au ciel dans un faisceau de lumière
      const { g, cx, cy, kingEl } = c;
      const beam = mk(`left:${cx - g.sq * 0.5}px;top:${g.r.top - g.sq * 2}px;width:${g.sq}px;height:${cy - g.r.top + g.sq * 2}px;background:linear-gradient(180deg,rgba(255,250,200,0),rgba(255,245,180,.55) 40%,rgba(255,255,255,.85));clip-path:polygon(30% 0,70% 0,100% 100%,0 100%);opacity:0;`);
      anim(beam, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 2000, fill: 'both' });
      gone(beam, 2100);
      ring(cx, cy, g.sq * 1.8, 100, 'rgba(255,245,190,.9)'); ring(cx, cy, g.sq * 2.6, 350, 'rgba(255,255,255,.7)');
      for (let k = 0; k < 6; k++) sparks(cx, cy, 5, { angle: -Math.PI / 2, spread: 0.5, speed: g.sq * 1.3, gravity: -g.sq * 0.4, delay: 200 + k * 250, size: 5, colors: ['#fff7c2', '#ffffff', '#ffe08a'] });
      const up = anim(kingEl, [{ transform: 'translateY(0) scale(1)', filter: 'brightness(1)' }, { transform: `translateY(${-g.sq * 1.8}px) scale(1.15)`, filter: 'brightness(2.2) drop-shadow(0 0 12px #fff4b0)' }], { duration: 1500, delay: 300, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'forwards', composite: 'add' });
      return both(up, anim(kingEl, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 1500, delay: 300, fill: 'forwards' }));
    },
    earthquake(c) { // le plateau tremble, des fissures partent du roi, puis il s'écroule
      const { g, cx, cy, opts } = c, k = g.sq * 0.16, N = 30, fr = [];
      for (let i = 0; i <= N; i++) { const amp = i === N ? 0 : k * (1 - i / N), s = i % 2 ? 1 : -1; fr.push({ transform: `translate(${s * amp * rand(0.6, 1)}px,${(i % 3 - 1) * amp * 0.7}px) rotate(${s * amp * 0.04}deg)`, offset: i / N }); }
      if (opts.board) anim(opts.board, fr, { duration: 1800, easing: 'linear', composite: 'add' });
      if (CX.FX.cracks) CX.FX.cracks(cx, cy, g.r.width * 0.6, 12, '#120c06', 150);
      for (let i = 0; i < 9; i++) sparks(g.r.left + rand(0, g.r.width), g.r.top + g.r.height * rand(0.2, 1), 3, { angle: -Math.PI / 2, spread: 0.8, speed: g.sq * 0.5, gravity: g.sq * 0.4, delay: rand(0, 1300), size: 6, colors: ['#bfa882', '#8a7a5a', '#d8c8a0'] });
      ring(cx, cy, g.sq * 3, 100, 'rgba(210,180,120,.8)'); ring(cx, cy, g.sq * 5, 330, 'rgba(210,180,120,.6)');
      return CX.FX.mateStyles.topple(c);
    }
  });

  /* =================== VICTOIRE : effets d'écran en plus ===================  (appelé par fx.js après les ballons de la v2.10) */
  const prevCelebrate = CX.FX.extraCelebrate;
  CX.FX.extraCelebrate = function (settings, W, H, DURATION) {
    if (prevCelebrate) prevCelebrate(settings, W, H, DURATION);
    const c = settings.theme.celebration;
    if (reduced()) return;
    const lvl = c.intensity || 2;

    if (c.aurora) { // aurore boréale : trois rideaux de lumière qui ondulent
      [['rgba(60,255,160,.0)', 'rgba(60,255,160,.5)'], ['rgba(70,200,255,.0)', 'rgba(70,200,255,.42)'], ['rgba(180,110,255,.0)', 'rgba(180,110,255,.4)']].forEach(([c0, c1], i) => {
        const el = mk(`left:${-W * 0.1}px;top:${-H * 0.05}px;width:${W * 1.2}px;height:${H * 0.62}px;background:linear-gradient(180deg,${c1},${c0} 88%);clip-path:polygon(0 100%,0 32%,10% 14%,22% 36%,35% 10%,48% 30%,60% 8%,75% 34%,88% 14%,100% 34%,100% 100%);opacity:0;`);
        anim(el, [
          { opacity: 0, transform: `translateX(${-W * 0.06}px) skewX(-6deg) scaleY(.7)` }, { opacity: 1, transform: 'translateX(0) skewX(4deg) scaleY(1)', offset: 0.2 },
          { opacity: 0.9, transform: `translateX(${W * 0.04}px) skewX(-4deg) scaleY(1.1)`, offset: 0.6 }, { opacity: 0, transform: `translateX(${W * 0.07}px) skewX(5deg) scaleY(.8)` }
        ], { duration: DURATION, delay: i * 350, easing: 'ease-in-out', fill: 'both' });
        gone(el, DURATION + i * 350 + 100);
      });
    }

    if (c.disco) { // faisceaux colorés qui balaient l'écran
      const cols = ['#ff3b6b', '#3bd1ff', '#ffd23f', '#7dff6b', '#b46bff', '#ff9a3b'];
      for (let i = 0; i < 6; i++) {
        const wd = Math.max(110, W * 0.1), x = W * (0.08 + 0.168 * i), s = i % 2 ? 1 : -1, col = cols[i];
        const b = mk(`left:${x - wd / 2}px;top:-10px;width:${wd}px;height:${H * 1.15}px;background:linear-gradient(180deg,${col}d9,${col}00 92%);clip-path:polygon(44% 0,56% 0,100% 100%,0 100%);transform-origin:50% 0;mix-blend-mode:screen;opacity:0;`);
        anim(b, [
          { opacity: 0, transform: `rotate(${-35 * s}deg)` }, { opacity: 0.85, transform: `rotate(${-30 * s}deg)`, offset: 0.12 }, { opacity: 0.85, transform: `rotate(${30 * s}deg)`, offset: 0.5 },
          { opacity: 0.85, transform: `rotate(${-24 * s}deg)`, offset: 0.88 }, { opacity: 0, transform: `rotate(${-18 * s}deg)` }
        ], { duration: DURATION, delay: i * 120, easing: 'ease-in-out', fill: 'both' });
        gone(b, DURATION + i * 120 + 100);
      }
    }

    if (c.petals) { // pétales de cerisier qui tourbillonnent
      const n = { 1: 18, 2: 34, 3: 56 }[lvl] || 34, cols = ['#ffb7d5', '#ff9ec4', '#ffd1e3', '#ffc2dc'];
      for (let i = 0; i < n; i++) {
        const sz = rand(10, 20), x = rand(-0.05, 1.05) * W, dur = rand(4200, 7200), delay = rand(0, DURATION * 0.45), ph = rand(0, 6.28), drift = rand(-140, 140), spin = rand(360, 900);
        const p = mk(`left:${x}px;top:${-sz * 2}px;width:${sz}px;height:${sz * 0.75}px;border-radius:150% 0 150% 0;background:linear-gradient(135deg,${pick(cols)},#ff8fb8);box-shadow:0 0 4px rgba(255,150,190,.4);opacity:0;`);
        const fr = [];
        for (let k = 0; k <= 20; k++) { const t = k / 20; fr.push({ transform: `translate(${Math.sin(t * 5 + ph) * 45 + drift * t}px,${(H + sz * 4) * t}px) rotate3d(1,1,0,${t * spin * 1.5}deg) rotate(${t * spin}deg)`, opacity: t < 0.04 ? t * 25 : t > 0.94 ? (1 - t) * 16 : 1, offset: t }); }
        anim(p, fr, { duration: dur, delay, easing: 'linear', fill: 'both' });
        gone(p, dur + delay + 200);
      }
    }

    if (c.sparkle) { // étoiles scintillantes un peu partout
      const n = { 1: 24, 2: 44, 3: 70 }[lvl] || 44, cols = ['#ffffff', '#ffe9a8', '#bfe8ff', '#ffd1f0'];
      for (let i = 0; i < n; i++) {
        const sz = rand(14, 34), col = pick(cols), delay = rand(0, DURATION * 0.75), dur = rand(700, 1300);
        const s = mk(`left:${rand(0.02, 0.96) * W}px;top:${rand(0.03, 0.95) * H}px;font:700 ${sz}px/1 sans-serif;color:${col};text-shadow:0 0 8px ${col},0 0 18px rgba(255,255,255,.8);opacity:0;`);
        s.textContent = '✦';
        anim(s, [{ opacity: 0, transform: 'scale(0) rotate(-40deg)' }, { opacity: 1, transform: 'scale(1.25) rotate(0deg)', offset: 0.4 }, { opacity: 0.8, transform: 'scale(.9) rotate(25deg)', offset: 0.7 }, { opacity: 0, transform: 'scale(0) rotate(60deg)' }], { duration: dur, delay, easing: 'ease-in-out', fill: 'both' });
        gone(s, dur + delay + 150);
      }
    }
  };

  /* =================== DÉFAITE : effets d'écran en plus ===================  (appelé par fx.js après la pluie de la v2.10) */
  const prevDefeat = CX.FX.extraDefeat;
  CX.FX.extraDefeat = function (settings, W, H, DUR) {
    if (prevDefeat) prevDefeat(settings, W, H, DUR);
    const d = settings.theme.defeat;
    if (reduced()) return;
    const kD = { 1: 0.55, 2: 1, 3: 1.7 }[d.intensity] || 1;   // intensité de la défaite : densité des effets

    if (d.fog) { // du brouillard glisse sur l'écran
      for (let i = 0, nF = Math.max(3, Math.round(5 * kD)); i < nF; i++) {
        const w = W * rand(0.7, 1.1), h = H * rand(0.35, 0.55), y = H * rand(0.3, 0.75), dir = i % 2 ? 1 : -1;
        const f = mk(`left:${-w * 0.1}px;top:${y}px;width:${w}px;height:${h}px;border-radius:50%;background:radial-gradient(ellipse at center,rgba(190,196,210,.42),rgba(150,158,175,.18) 55%,transparent 72%);opacity:0;`);
        anim(f, [{ opacity: 0, transform: `translateX(${-dir * W * 0.25}px)` }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: `translateX(${dir * W * 0.25}px)` }], { duration: DUR, delay: i * 220, easing: 'ease-in-out', fill: 'both' });
        gone(f, DUR + i * 220 + 100);
      }
    }

    if (d.ink) { // de l'encre noire coule depuis le haut de l'écran
      const bar = mk(`left:0;top:0;width:${W}px;height:${H * 0.07}px;background:linear-gradient(180deg,rgba(8,8,14,.92),rgba(8,8,14,0));opacity:0;`);
      anim(bar, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: DUR, fill: 'both' });
      gone(bar, DUR + 100);
      const n = Math.max(6, Math.round((W / 75) * kD));
      for (let i = 0; i < n; i++) {
        const w = rand(8, 22), x = ((i + rand(0.1, 0.9)) * W) / n, len = H * rand(0.18, 0.62), delay = rand(0, 1400), dur = rand(1800, 3200) + DUR * 0.4;
        const dr = mk(`left:${x - w / 2}px;top:0;width:${w}px;height:${len}px;transform-origin:top;opacity:0;`);
        mk(`left:${w * 0.3}px;top:0;width:${w * 0.4}px;height:100%;background:linear-gradient(180deg,#07070c,#12121c);border-radius:0 0 ${w}px ${w}px;`, dr);
        mk(`left:0;bottom:${-w * 0.5}px;width:${w}px;height:${w * 1.25}px;border-radius:50% 50% 55% 55%;background:radial-gradient(circle at 35% 30%,#2a2a3a,#07070c 60%);`, dr);
        anim(dr, [{ opacity: 1, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)', offset: 0.5 }, { opacity: 1, transform: `scaleY(1) translateY(${H * 0.05}px)`, offset: 0.82 }, { opacity: 0, transform: `scaleY(1) translateY(${H * 0.12}px)` }], { duration: dur, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' });
        gone(dr, dur + delay + 100);
      }
    }

    if (d.glitch) { // l'écran bugge : lignes de parasites, décalages de couleurs, lignes de balayage
      const scan = mk('inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.2) 0 2px,transparent 2px 4px);opacity:0;');
      anim(scan, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: DUR * 0.7, fill: 'both' });
      gone(scan, DUR);
      const tint = mk('inset:0;-webkit-backdrop-filter:hue-rotate(150deg) contrast(1.25) saturate(1.6);backdrop-filter:hue-rotate(150deg) contrast(1.25) saturate(1.6);opacity:0;');
      const tf = []; for (let i = 0; i <= 12; i++) tf.push({ opacity: i % 3 === 1 ? 1 : 0, offset: i / 12 });
      anim(tint, tf, { duration: 1500, delay: 80, easing: 'steps(1,end)', fill: 'both' });
      gone(tint, 1700);
      for (let i = 0, nG = Math.round(14 * kD); i < nG; i++) {
        const h = rand(6, 70), y = rand(0, H - h), col = pick(['rgba(0,255,255,.28)', 'rgba(255,0,200,.26)', 'rgba(255,40,40,.25)', 'rgba(255,255,255,.18)']);
        const b = mk(`left:0;top:${y}px;width:${W}px;height:${h}px;background:${col};opacity:0;`), fr = [], n = 7;
        for (let k = 0; k < n; k++) fr.push({ opacity: k === n - 1 ? 0 : k % 2 ? 0 : 1, transform: `translateX(${rand(-60, 60)}px)`, offset: k / (n - 1) });
        const dur = rand(500, 1100), delay = rand(0, DUR * 0.5);
        anim(b, fr, { duration: dur, delay, iterations: 2, easing: 'steps(1,end)', fill: 'both' });
        gone(b, dur * 2 + delay + 100);
      }
    }

    if (d.storm) { // orage : ciel qui s'assombrit, éclairs et flashs
      const sky = mk('inset:0;background:rgba(15,20,40,.4);opacity:0;');
      anim(sky, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: DUR, fill: 'both' });
      gone(sky, DUR + 100);
      const nB = Math.max(2, Math.round(4 * kD)), stepB = Math.min(1200, (DUR - 1800) / (nB - 1));   // normal : 500, 1700, 2900, 4100 comme avant
      Array.from({ length: nB }, (_, i) => Math.round(500 + i * stepB)).forEach((t) => {
        if (t > DUR - 800) return;
        bolt(W * rand(0.15, 0.85), H * rand(0.4, 0.85), t);
        const fl = mk('inset:0;background:rgba(220,235,255,.5);opacity:0;');
        anim(fl, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.15, offset: 0.2 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }], { duration: 420, delay: t, fill: 'both' });
        gone(fl, t + 520);
      });
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
