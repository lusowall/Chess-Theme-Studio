/* Styles supplémentaires : déplacements, prises, échecs, mats. Branchés dans les registres de fx.js. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const K = CX.FX.k;
  const { mk, anim, gone, sparks, ring, E, rand, pick, clamp, pieceDiv, dangerGlow, edgeFlash, tremble, bolt, captureShatter } = K;
  const cxOf = (pos, sq) => ({ x: pos.left + sq / 2, y: pos.top + sq / 2 });

  /* =================== DÉPLACEMENTS ===================
     chaque style reçoit { el, dx, dy, dist, sq, a, from, to, bg, board } (dx,dy = décalage départ → arrivée en px) et retourne { main } (ms avant l'arrivée) */
  CX.FX.moveStyles = {
    bounce(c) { // rebonds successifs comme une balle
      const { el, dx, dy, dist, sq, a } = c;
      const main = a.durationMs * (0.9 + 0.12 * Math.min(dist, 6)), tail = 160, total = main + tail;
      const hops = clamp(Math.round(dist * 1.3), 2, 6), N = 48, fr = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, g = Math.abs(Math.sin(Math.PI * hops * t));
        const x = dx * (1 - t), y = dy * (1 - t) - g * sq * 0.38 * (1 - 0.55 * t);
        const sy = 0.86 + 0.14 * Math.min(1, g * 3);
        fr.push({ transform: `translate(${x}px,${y}px) scale(${2 - sy},${sy})`, zIndex: '70', offset: (t * main) / total });
      }
      fr.push({ transform: 'translate(0px,0px) scale(1,1)', zIndex: '70', offset: 1 });
      anim(el, fr, { duration: total, easing: 'linear', composite: 'add' });
      return { main };
    },
    spin(c) { // vrille : tourne sur elle-même en se déplaçant
      const { el, dx, dy, dist, sq, a } = c;
      const main = a.durationMs * (0.8 + 0.1 * Math.min(dist, 6)), turns = dist > 3 ? 2 : 1, N = 30, fr = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = E.inOutCubic(t);
        fr.push({ transform: `translate(${dx * (1 - p)}px,${dy * (1 - p) - sq * 0.18 * Math.sin(Math.PI * t)}px) rotate(${360 * turns * p}deg) scale(${1 + 0.18 * Math.sin(Math.PI * t)})`, zIndex: '70', offset: t });
      }
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      return { main };
    },
    teleport(c) { // disparaît de la case de départ dans un éclair, réapparaît à l'arrivée
      const { el, sq, from, to, bg } = c, main = 380;
      const gh = pieceDiv(from.left, from.top, sq, bg, '');
      anim(gh, [{ opacity: 1, transform: 'scale(1)', filter: 'brightness(1)' }, { opacity: 0.9, transform: 'scale(1.1)', filter: 'brightness(2.5)', offset: 0.4 }, { opacity: 0, transform: 'scale(.1)', filter: 'brightness(4)' }], { duration: 260, easing: 'ease-in', fill: 'both' });
      gone(gh, 400);
      const f = cxOf(from, sq), t2 = cxOf(to, sq);
      ring(f.x, f.y, sq * 1.2, 0, 'rgba(160,200,255,.9)');
      sparks(f.x, f.y, 12, { colors: ['#cfe6ff', '#ffffff', '#8fc3ff'], speed: sq * 0.9, gravity: 0, size: 4 });
      anim(el, [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: main, easing: 'linear' });
      anim(el, [{ transform: 'translate(0,0) scale(.2)' }, { transform: 'translate(0,0) scale(.2)', offset: 0.5 }, { transform: 'translate(0,0) scale(1.18)', offset: 0.8 }, { transform: 'translate(0,0) scale(1)' }], { duration: main, easing: 'ease-out', composite: 'add' });
      ring(t2.x, t2.y, sq * 1.2, main * 0.5, 'rgba(160,200,255,.9)');
      sparks(t2.x, t2.y, 12, { colors: ['#cfe6ff', '#ffffff', '#8fc3ff'], speed: sq * 0.9, gravity: 0, size: 4, delay: main * 0.5 });
      return { main };
    },
    drop(c) { // aspirée vers le haut à l'arrivée … puis elle tombe du ciel sur sa case
      const { el, sq, from, to, bg, board } = c, main = 480;
      const gh = pieceDiv(from.left, from.top, sq, bg, '');
      anim(gh, [{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: `translateY(${-sq * 1.3}px) scale(.6)` }], { duration: 260, easing: 'ease-in', fill: 'both' });
      gone(gh, 380);
      anim(el, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1 }], { duration: main, easing: 'linear' });
      anim(el, [
        { transform: `translate(0,${-sq * 3.2}px) scale(1.5,1.5)`, offset: 0, easing: 'cubic-bezier(.55,0,1,.6)' },
        { transform: 'translate(0,0) scale(1,1)', offset: 0.72 },
        { transform: `translate(0,${sq * 0.04}px) scale(1.25,.78)`, offset: 0.82 },
        { transform: 'translate(0,0) scale(.95,1.06)', offset: 0.92 },
        { transform: 'translate(0,0) scale(1,1)', offset: 1 }
      ], { duration: main, easing: 'linear', composite: 'add' });
      const t2 = cxOf(to, sq), land = main * 0.72;
      ring(t2.x, t2.y + sq * 0.3, sq * 1.7, land, 'rgba(255,255,255,.7)');
      sparks(t2.x, t2.y + sq * 0.35, 8, { angle: 0, spread: 0.25, speed: sq * 0.9, gravity: 0, delay: land, size: 4, colors: ['#ddd', '#bbb'] });
      sparks(t2.x, t2.y + sq * 0.35, 8, { angle: Math.PI, spread: 0.25, speed: sq * 0.9, gravity: 0, delay: land, size: 4, colors: ['#ddd', '#bbb'] });
      if (board) anim(board, [{ transform: 'translate(0,0)' }, { transform: `translate(0,${sq * 0.03}px)` }, { transform: 'translate(0,0)' }], { duration: 160, delay: land, composite: 'add' });
      return { main };
    },
    swing(c) { // balancier : ondule de gauche à droite pendant le trajet
      const { el, dx, dy, dist, sq, a } = c;
      const main = a.durationMs * (0.9 + 0.12 * Math.min(dist, 6)), N = 36, fr = [];
      const len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = E.inOutCubic(t), w = Math.sin(2 * Math.PI * 2.2 * t) * sq * 0.28 * (1 - t);
        fr.push({ transform: `translate(${dx * (1 - p) + px * w}px,${dy * (1 - p) + py * w}px) rotate(${Math.cos(2 * Math.PI * 2.2 * t) * 16 * (1 - t)}deg) scale(${1 + 0.06 * Math.sin(Math.PI * t)})`, zIndex: '70', offset: t });
      }
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      return { main };
    }
  };

  /* =================== PRISES ===================  (left, top, sq, bg, delay) */
  const whole = (box, bg, extra) => mk(`inset:0;background-image:${bg};background-size:100% 100%;${extra || ''}`, box);
  Object.assign(CX.FX.captureStyles, {
    dissolve(left, top, sq, bg, delay) { // la pièce part en poussière, de gauche à droite
      const G = 9, f = sq / G;
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      anim(w, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: delay + 30, fill: 'forwards' });
      for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) {
        const d = mk(`left:${c * f}px;top:${r * f}px;width:${f + 0.5}px;height:${f + 0.5}px;background-image:${bg};background-size:${G * 100}% ${G * 100}%;background-position:${(c * 100) / (G - 1)}% ${(r * 100) / (G - 1)}%;opacity:0;`, box);
        const dl = delay + 30 + (c / G) * 380 + rand(0, 120);
        anim(d, [
          { opacity: 1, transform: 'translate(0,0) rotate(0deg) scale(1)', filter: 'blur(0px)' },
          { opacity: 0, transform: `translate(${(rand(0.5, 1.7) + c * 0.18) * sq * 0.9}px,${-rand(0.1, 1.1) * sq * 0.8}px) rotate(${rand(-180, 180)}deg) scale(.3)`, filter: 'blur(2px)' }
        ], { duration: 800, delay: dl, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'both' });
      }
      gone(box, delay + 1500);
    },
    fire(left, top, sq, bg, delay) { // brûlée vive puis cendres
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg, 'transform-origin:50% 100%;');
      anim(w, [
        { filter: 'sepia(0) saturate(1) brightness(1)', transform: 'scale(1,1)', opacity: 1 },
        { filter: 'sepia(1) saturate(5) hue-rotate(-25deg) brightness(1.3)', transform: 'scale(1,1)', opacity: 1, offset: 0.3 },
        { filter: 'sepia(1) saturate(2) brightness(.25)', transform: 'scale(1.05,.9)', opacity: 1, offset: 0.65 },
        { filter: 'brightness(.1)', transform: 'scale(1.1,.4)', opacity: 0 }
      ], { duration: 1000, delay, easing: 'ease-in', fill: 'both' });
      const cx = left + sq / 2, by = top + sq * 0.85;
      for (let k = 0; k < 7; k++) sparks(cx, by, 6, { angle: -Math.PI / 2, spread: 0.7, speed: sq * 0.9, gravity: -sq * 0.5, delay: delay + k * 110, size: 8, colors: ['#ff9a1f', '#ffd23f', '#ff4d1f', '#ffec99'] });
      sparks(cx, top + sq * 0.5, 10, { angle: Math.PI / 2, spread: 1.2, speed: sq * 0.3, gravity: sq * 0.7, delay: delay + 650, size: 3, colors: ['#777', '#555', '#999'] });
      ring(cx, by, sq * 1.3, delay, 'rgba(255,140,40,.8)');
      gone(box, delay + 1300);
    },
    launch(left, top, sq, bg, delay) { // propulsée dans les airs, finit en étoile (clin d'œil à la Team Rocket)
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      const dx = rand(-0.8, 0.8) * sq * 2, dy = -Math.max(innerHeight * 0.55, sq * 4);
      anim(w, [
        { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1, offset: 0 },
        { transform: `translate(${dx * 0.1}px,${sq * 0.12}px) rotate(-8deg) scale(1.05,.9)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${dx}px,${dy}px) rotate(${rand(540, 900)}deg) scale(.15)`, opacity: 0.2 }
      ], { duration: 950, delay, easing: 'cubic-bezier(.6,0,.9,.6)', fill: 'both' });
      ring(left + sq / 2, top + sq * 0.9, sq * 1.3, delay, 'rgba(255,255,255,.8)');
      sparks(left + sq / 2, top + sq * 0.9, 12, { angle: Math.PI / 2, spread: 1, speed: sq * 0.7, gravity: sq * 0.2, delay, size: 4 });
      const st = mk(`left:${left + sq / 2 + dx - 14}px;top:${top + dy - 14}px;width:28px;height:28px;font:700 26px/28px sans-serif;color:#fff7b0;text-shadow:0 0 12px #ffe45c,0 0 24px #ffb300;text-align:center;opacity:0;`);
      st.textContent = '★';
      anim(st, [{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.6) rotate(20deg)', offset: 0.5 }, { opacity: 0, transform: 'scale(.6) rotate(60deg)' }], { duration: 500, delay: delay + 900, fill: 'both' });
      gone(box, delay + 1100); gone(st, delay + 1500);
    },
    squash(left, top, sq, bg, delay) { // écrasée comme une crêpe puis s'évapore
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg, 'transform-origin:50% 100%;');
      anim(w, [
        { transform: 'scale(1,1)', opacity: 1, offset: 0 },
        { transform: 'scale(1.7,.1)', opacity: 1, offset: 0.14 },
        { transform: 'scale(1.7,.1)', opacity: 1, offset: 0.72 },
        { transform: 'scale(2.1,.02)', opacity: 0 }
      ], { duration: 900, delay, easing: 'ease-in', fill: 'both' });
      const cx = left + sq / 2, by = top + sq * 0.95;
      ring(cx, by, sq * 1.8, delay + 100, 'rgba(255,255,255,.75)');
      sparks(cx, by, 8, { angle: 0, spread: 0.2, speed: sq * 1.1, gravity: 0, delay: delay + 100, size: 4, colors: ['#ddd', '#ffffff'] });
      sparks(cx, by, 8, { angle: Math.PI, spread: 0.2, speed: sq * 1.1, gravity: 0, delay: delay + 100, size: 4, colors: ['#ddd', '#ffffff'] });
      gone(box, delay + 1000);
    },
    freeze(left, top, sq, bg, delay) { // se fige en glace puis vole en éclats
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      anim(w, [{ filter: 'hue-rotate(0deg) saturate(1) brightness(1)' }, { filter: 'hue-rotate(160deg) saturate(2.2) brightness(1.35)', offset: 0.5 }, { filter: 'hue-rotate(160deg) saturate(2.2) brightness(1.35)' }], { duration: 400, delay, fill: 'both' });
      const ice = mk(`inset:-6%;border-radius:18%;background:linear-gradient(135deg,rgba(210,240,255,.55),rgba(120,190,255,.25) 50%,rgba(220,245,255,.5));border:2px solid rgba(220,245,255,.85);box-shadow:0 0 16px rgba(150,210,255,.8);opacity:0;`, box);
      anim(ice, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: 0.5 }, { opacity: 1, transform: 'scale(1)' }], { duration: 400, delay, fill: 'both' });
      anim(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: delay + 420, fill: 'forwards' });
      ring(left + sq / 2, top + sq / 2, sq * 1.3, delay, 'rgba(170,220,255,.9)');
      sparks(left + sq / 2, top + sq / 2, 10, { colors: ['#e6f6ff', '#9fd4ff', '#ffffff'], speed: sq * 0.5, gravity: 0, delay, size: 4 });
      captureShatter(left, top, sq, bg, delay + 420);
      sparks(left + sq / 2, top + sq / 2, 16, { colors: ['#e6f6ff', '#9fd4ff', '#ffffff'], speed: sq * 1.2, gravity: sq * 0.9, delay: delay + 420, size: 5 });
      gone(box, delay + 600);
    },
    lightning(left, top, sq, bg, delay) { // foudroyée : carbonisée puis cendres
      const cx = left + sq / 2, cy = top + sq / 2;
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      bolt(cx, cy, delay);
      anim(w, [
        { filter: 'brightness(1)', opacity: 1, offset: 0 },
        { filter: 'brightness(6)', opacity: 1, offset: 0.12 },
        { filter: 'brightness(.08)', opacity: 1, offset: 0.3 },
        { filter: 'brightness(.08)', opacity: 1, offset: 0.7 },
        { filter: 'brightness(.08)', opacity: 0 }
      ], { duration: 1200, delay, fill: 'both' });
      sparks(cx, cy, 18, { colors: ['#e8f4ff', '#7fc4ff', '#ffffff'], speed: sq * 1.2, gravity: sq * 0.4, delay, size: 4 });
      sparks(cx, cy, 12, { angle: -Math.PI / 2, spread: 0.9, speed: sq * 0.5, gravity: -sq * 0.2, delay: delay + 500, size: 6, colors: ['#555', '#777', '#999'] });
      gone(box, delay + 1400);
    }
  });

  /* =================== ÉCHECS ===================  (g, king, kingEl, board) */
  Object.assign(CX.FX.checkStyles, {
    pulse(g, king, kingEl) { // battement de cœur
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2;
      dangerGlow(p.left, p.top, g.sq, 2, true);
      [0, 380].forEach((d) => { ring(cx, cy, g.sq * 1.4, d, 'rgba(255,40,40,.9)'); ring(cx, cy, g.sq * 1.0, d + 90, 'rgba(255,120,100,.8)'); });
      if (kingEl) anim(kingEl, [
        { transform: 'scale(1)', offset: 0 }, { transform: 'scale(1.28)', offset: 0.12 }, { transform: 'scale(1)', offset: 0.24 },
        { transform: 'scale(1.2)', offset: 0.34 }, { transform: 'scale(1)', offset: 0.5 }, { transform: 'scale(1.28)', offset: 0.62 },
        { transform: 'scale(1)', offset: 0.74 }, { transform: 'scale(1.2)', offset: 0.84 }, { transform: 'scale(1)', offset: 1 }
      ], { duration: 1500, composite: 'add' });
      edgeFlash(g.r, 2, 'rgba(255,0,0,.45)');
    },
    siren(g) { // gyrophare rouge / bleu qui balaie le plateau
      const wrap = mk(`left:${g.r.left}px;top:${g.r.top}px;width:${g.r.width}px;height:${g.r.height}px;overflow:hidden;opacity:0;`);
      const sz = g.r.width * 1.8;
      const beam = mk(`left:${(g.r.width - sz) / 2}px;top:${(g.r.height - sz) / 2}px;width:${sz}px;height:${sz}px;background:conic-gradient(from 0deg,rgba(255,30,30,.55),transparent 22%,transparent 50%,rgba(40,100,255,.55) 50%,transparent 72%,transparent);mix-blend-mode:screen;`, wrap);
      anim(beam, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(540deg)' }], { duration: 1700, easing: 'linear', fill: 'both' });
      anim(wrap, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], { duration: 1700, fill: 'both' });
      gone(wrap, 1800);
      edgeFlash(g.r, 3, 'rgba(255,0,0,.5)');
    },
    flames(g, king, kingEl) { // des flammes montent de la case du roi
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, by = p.top + g.sq * 0.85;
      dangerGlow(p.left, p.top, g.sq, 3, false);
      for (let k = 0; k < 8; k++) sparks(cx, by, 7, { angle: -Math.PI / 2, spread: 0.65, speed: g.sq * 0.9, gravity: -g.sq * 0.55, delay: k * 150, size: 9, colors: ['#ff4d1f', '#ff9a1f', '#ffd23f', '#ffec99'] });
      if (kingEl) tremble(kingEl, g.sq * 0.035, 1100);
    },
    target(g, king) { // viseur qui se verrouille sur le roi
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2, S = g.sq * 1.7;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', S); svg.setAttribute('height', S); svg.setAttribute('viewBox', '0 0 100 100');
      svg.style.cssText = `position:absolute;left:${cx - S / 2}px;top:${cy - S / 2}px;pointer-events:none;overflow:visible;opacity:0;filter:drop-shadow(0 0 4px #ff2a2a);`;
      svg.innerHTML = '<g fill="none" stroke="#ff3030" stroke-width="3" stroke-linecap="round"><circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="6" fill="#ff3030"/><path d="M50 4v22M50 74v22M4 50h22M74 50h22"/></g>';
      K.layer().appendChild(svg);
      anim(svg, [
        { opacity: 0, transform: 'scale(3) rotate(120deg)' }, { opacity: 1, transform: 'scale(1) rotate(0deg)', offset: 0.35 },
        { opacity: 1, transform: 'scale(1.12) rotate(0deg)', offset: 0.5 }, { opacity: 1, transform: 'scale(1) rotate(0deg)', offset: 0.62 },
        { opacity: 1, transform: 'scale(1.12) rotate(0deg)', offset: 0.74 }, { opacity: 0, transform: 'scale(.9) rotate(0deg)' }
      ], { duration: 1500, fill: 'both' });
      gone(svg, 1600);
      ring(cx, cy, g.sq * 1.2, 520, 'rgba(255,40,40,.9)');
      dangerGlow(p.left, p.top, g.sq, 2, true);
      edgeFlash(g.r, 2, 'rgba(255,0,0,.4)');
    }
  });

  /* =================== MATS (le roi) =================== */
  Object.assign(CX.FX.mateStyles, {
    ghost(c) { // le roi devient un fantôme qui s'élève et s'évapore
      const { g, p, cx, cy, kingEl, opts } = c;
      if (opts.bg && opts.bg !== 'none') {
        const gh = pieceDiv(p.left, p.top, g.sq, opts.bg, 'opacity:0;');
        anim(gh, [
          { opacity: 0.95, transform: 'translateY(0) scale(1)', filter: 'grayscale(.8) brightness(1.6) blur(0px)' },
          { opacity: 0.7, transform: `translateY(${-g.sq * 0.8}px) scale(1.12)`, filter: 'grayscale(1) brightness(2) blur(1px)', offset: 0.5 },
          { opacity: 0, transform: `translateY(${-g.sq * 1.9}px) scale(1.35)`, filter: 'grayscale(1) brightness(2.4) blur(4px)' }
        ], { duration: 1700, delay: 150, easing: 'ease-out', fill: 'both' });
        gone(gh, 2000);
      }
      for (let k = 0; k < 6; k++) sparks(cx, cy, 5, { angle: -Math.PI / 2, spread: 0.9, speed: g.sq * 0.7, gravity: -g.sq * 0.25, delay: 150 + k * 200, size: 5, colors: ['#ffffff', '#cfe6ff', '#e8e8ff'] });
      ring(cx, cy, g.sq * 1.8, 200, 'rgba(210,225,255,.8)');
      return anim(kingEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 150, fill: 'forwards' });
    },
    meteor(c) { // un météore s'écrase sur le roi
      const { g, p, cx, cy, kingEl } = c, T = 480;
      const L = g.sq * 7;
      const head = mk(`left:${cx - g.sq * 0.28}px;top:${cy - g.sq * 0.28}px;width:${g.sq * 0.56}px;height:${g.sq * 0.56}px;border-radius:50%;background:radial-gradient(circle,#fff,#ffd23f 40%,#ff5a1f 70%,transparent);box-shadow:0 0 24px 10px rgba(255,120,30,.8);opacity:0;`);
      const tail = mk(`left:${cx - L}px;top:${cy - g.sq * 0.14}px;width:${L}px;height:${g.sq * 0.28}px;background:linear-gradient(90deg,transparent,rgba(255,150,40,.7));border-radius:50%;transform-origin:100% 50%;opacity:0;`);
      const ang = -38; // vient du haut à gauche
      const from = `translate(${-g.sq * 7}px,${-g.sq * 5.5}px)`;
      anim(head, [{ opacity: 1, transform: from }, { opacity: 1, transform: 'translate(0,0)' }, { opacity: 0, transform: 'translate(0,0) scale(2)' }], { duration: T + 60, easing: 'cubic-bezier(.5,0,1,.7)', fill: 'both' });
      anim(tail, [{ opacity: 0.9, transform: `${from} rotate(${ang}deg)` }, { opacity: 0.9, transform: `translate(0,0) rotate(${ang}deg)` }, { opacity: 0, transform: `translate(0,0) rotate(${ang}deg) scaleX(.1)` }], { duration: T + 60, easing: 'cubic-bezier(.5,0,1,.7)', fill: 'both' });
      gone(head, 700); gone(tail, 700);
      const crater = mk(`left:${cx - g.sq * 0.7}px;top:${cy - g.sq * 0.25}px;width:${g.sq * 1.4}px;height:${g.sq * 0.7}px;border-radius:50%;background:radial-gradient(ellipse,rgba(10,5,0,.85),rgba(60,20,0,.4) 60%,transparent 70%);opacity:0;`);
      anim(crater, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 3600, delay: T, fill: 'both' });
      gone(crater, T + 3800);
      for (let i = 0; i < 4; i++) ring(cx, cy, g.sq * (1.8 + i * 0.8), T + i * 90, i % 2 ? 'rgba(255,170,60,.9)' : 'rgba(255,255,255,.9)');
      sparks(cx, cy, 34, { speed: g.sq * 2, gravity: g.sq * 0.9, delay: T, size: 7, colors: ['#ffffff', '#ffd23f', '#ff7a1f', '#ff3b1f'] });
      const dir = Math.random() < 0.5 ? 1 : -1;
      return anim(kingEl, [
        { transform: 'translate(0,0) rotate(0deg)', offset: 0 },
        { transform: `translate(${dir * g.sq * 0.34}px,${g.sq * 0.3}px) rotate(${dir * 96}deg)`, offset: 1 }
      ], { duration: 520, delay: T, easing: 'cubic-bezier(.2,.8,.4,1)', fill: 'forwards', composite: 'add' });
    }
  });

  /* =================== v2.10 : NOUVELLES ANIMATIONS =================== */
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  /* --- déplacements --- */
  Object.assign(CX.FX.moveStyles, {
    cannon(c) { // recul, puis tir de boulet de canon avec impact
      const { el, dx, dy, dist, sq, a, to } = c;
      const main = a.durationMs * (0.85 + 0.08 * Math.min(dist, 6)) + 140, N = 40, fr = [];
      const len = Math.hypot(dx, dy) || 1, rx = (dx / len) * sq * 0.3, ry = (dy / len) * sq * 0.3;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        let x, y, sc;
        if (t < 0.3) { const p = E.outCubic(t / 0.3); x = dx + rx * p; y = dy + ry * p; sc = 1 - 0.12 * p; }
        else { const u = (t - 0.3) / 0.7, p = u * u * u; x = (dx + rx) * (1 - p); y = (dy + ry) * (1 - p); sc = 0.88 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.12 * u; }
        fr.push({ transform: `translate(${x}px,${y}px) scale(${sc},${sc})`, zIndex: '70', offset: t });
      }
      fr[N].transform = 'translate(0px,0px) scale(1,1)';
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      const t2 = cxOf(to, sq);
      ring(t2.x, t2.y, sq * 1.5, main, 'rgba(255,170,60,.9)');
      sparks(t2.x, t2.y, 14, { speed: sq * 1.1, gravity: sq * 0.5, delay: main, size: 5, colors: ['#fff', '#ffd23f', '#ff7a1f'] });
      return { main };
    },
    comet(c) { // glissade rapide avec une queue de comète
      const { el, dx, dy, dist, sq, a, from, to } = c;
      const main = a.durationMs * (0.55 + 0.07 * Math.min(dist, 6)), N = 26, fr = [];
      for (let i = 0; i <= N; i++) { const t = i / N, p = E.inOutCubic(t); fr.push({ transform: `translate(${dx * (1 - p)}px,${dy * (1 - p)}px) scale(${1 + 0.1 * Math.sin(Math.PI * t)})`, zIndex: '70', offset: t }); }
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      anim(el, [{ filter: 'brightness(1.7) drop-shadow(0 0 8px #ff9a1f)' }, { filter: 'brightness(1.4) drop-shadow(0 0 10px #ff6a1f)', offset: 0.6 }, { filter: 'brightness(1)' }], { duration: main + 120 });
      const steps = clamp(Math.round(dist * 2.2), 3, 16);
      for (let k = 0; k < steps; k++) {
        const t = (k + 1) / (steps + 1), p = E.inOutCubic(t);
        const x = from.left + sq / 2 + (to.left - from.left) * p, y = from.top + sq / 2 + (to.top - from.top) * p;
        sparks(x, y, 3, { speed: sq * 0.35, gravity: sq * 0.2, delay: main * t, size: 6, colors: ['#ffe08a', '#ff9a1f', '#ff4d1f'] });
      }
      return { main };
    },
    flip(c) { // salto : la pièce fait une pirouette verticale en l'air
      const { el, dx, dy, dist, sq, a } = c;
      const main = a.durationMs * (0.9 + 0.1 * Math.min(dist, 6)), N = 32, fr = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = E.inOutCubic(t);
        fr.push({ transform: `translate(${dx * (1 - p)}px,${dy * (1 - p) - sq * (0.45 + 0.05 * Math.min(dist, 4)) * Math.sin(Math.PI * t)}px) perspective(${sq * 6}px) rotateX(${360 * p}deg) scale(${1 + 0.15 * Math.sin(Math.PI * t)})`, zIndex: '70', offset: t });
      }
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      return { main };
    },
    zigzag(c) { // esquive en zigzag qui se calme à l'arrivée
      const { el, dx, dy, dist, sq, a } = c;
      const main = a.durationMs * (0.8 + 0.1 * Math.min(dist, 6)), N = 40, fr = [];
      const len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len, zig = clamp(Math.round(dist * 1.2), 3, 7);
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = E.inOutCubic(t), ph = (t * zig) % 1, tri = (ph < 0.5 ? ph * 4 - 1 : 3 - ph * 4) * sq * 0.22 * (1 - t);
        fr.push({ transform: `translate(${dx * (1 - p) + px * tri}px,${dy * (1 - p) + py * tri}px) skewX(${tri / sq * -40}deg)`, zIndex: '70', offset: t });
      }
      anim(el, fr, { duration: main, easing: 'linear', composite: 'add' });
      return { main };
    }
  });

  /* --- prises --- */
  Object.assign(CX.FX.captureStyles, {
    blackhole(left, top, sq, bg, delay) { // aspirée par un trou noir
      const cx = left + sq / 2, cy = top + sq / 2;
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      const hole = mk(`left:${cx - sq * 0.9}px;top:${cy - sq * 0.9}px;width:${sq * 1.8}px;height:${sq * 1.8}px;border-radius:50%;background:radial-gradient(circle,#000 0,#12001f 35%,rgba(110,40,190,.55) 55%,transparent 72%);opacity:0;`);
      anim(hole, [{ opacity: 0, transform: 'scale(.1) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(200deg)', offset: 0.3 }, { opacity: 1, transform: 'scale(1) rotate(520deg)', offset: 0.8 }, { opacity: 0, transform: 'scale(.1) rotate(720deg)' }], { duration: 1000, delay, fill: 'both' });
      anim(w, [{ transform: 'scale(1) rotate(0deg)', opacity: 1, filter: 'brightness(1)' }, { transform: 'scale(.02) rotate(900deg)', opacity: 0.2, filter: 'brightness(.3) blur(2px)' }], { duration: 780, delay: delay + 120, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'both' });
      ring(cx, cy, sq * 2, delay + 80, 'rgba(160,90,255,.9)'); ring(cx, cy, sq * 1.3, delay + 260, 'rgba(120,60,220,.8)');
      sparks(cx, cy, 14, { colors: ['#c9a0ff', '#7a3cff', '#ffffff'], speed: sq * 0.7, gravity: 0, delay: delay + 850, size: 4 });
      gone(box, delay + 1000); gone(hole, delay + 1100);
    },
    bubble(left, top, sq, bg, delay) { // enfermée dans une bulle qui s'envole puis éclate
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      whole(box, bg, 'transform:scale(.8);');
      mk(`inset:-8%;border-radius:50%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.85),rgba(170,220,255,.18) 38%,rgba(120,190,255,.28) 100%);border:2px solid rgba(220,240,255,.9);box-shadow:0 0 14px rgba(150,210,255,.7),inset 0 0 12px rgba(255,255,255,.5);`, box);
      const rise = sq * 1.4, fr = [];
      for (let i = 0; i <= 20; i++) { const t = i / 20; fr.push({ transform: `translate(${Math.sin(t * 9) * sq * 0.12}px,${-rise * E.outCubic(t)}px) scale(${0.6 + 0.55 * Math.min(1, t * 3)})`, opacity: 1, offset: t }); }
      anim(box, fr, { duration: 900, delay, easing: 'linear', fill: 'both' });
      anim(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: delay + 900, fill: 'forwards' });
      const px = left + sq / 2, py = top + sq / 2 - rise;
      ring(px, py, sq * 1.5, delay + 900, 'rgba(190,230,255,.95)');
      sparks(px, py, 16, { colors: ['#e6f6ff', '#9fd4ff', '#ffffff'], speed: sq * 0.9, gravity: sq * 0.5, delay: delay + 900, size: 4 });
      gone(box, delay + 1100);
    },
    pixel(left, top, sq, bg, delay) { // se désintègre en gros pixels qui tombent par à-coups
      const G = 6, f = sq / G;
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      anim(w, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: delay + 40, fill: 'forwards' });
      for (let r = 0; r < G; r++) for (let c2 = 0; c2 < G; c2++) {
        const d = mk(`left:${c2 * f}px;top:${r * f}px;width:${f + 0.5}px;height:${f + 0.5}px;background-image:${bg};background-size:${G * 100}% ${G * 100}%;background-position:${(c2 * 100) / (G - 1)}% ${(r * 100) / (G - 1)}%;opacity:0;image-rendering:pixelated;`, box);
        anim(d, [{ opacity: 1, transform: 'translate(0,0)' }, { opacity: 1, transform: `translate(${rand(-0.3, 0.3) * sq}px,${sq * rand(0.15, 0.35)}px)`, offset: 0.6 }, { opacity: 0, transform: `translate(${rand(-0.5, 0.5) * sq}px,${sq * rand(0.6, 1.1)}px)` }], { duration: 720, delay: delay + 40 + (G - 1 - r) * 55 + rand(0, 90), easing: 'steps(6,end)', fill: 'both' });
      }
      gone(box, delay + 1300);
    },
    ghost(left, top, sq, bg, delay) { // devient un fantôme qui s'élève en ondulant
      const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
      const w = whole(box, bg);
      const fr = [];
      for (let i = 0; i <= 18; i++) { const t = i / 18; fr.push({ transform: `translate(${Math.sin(t * 11) * sq * 0.1}px,${-sq * 1.7 * t}px) scale(${1 + 0.3 * t})`, opacity: 0.95 * (1 - t * t), filter: `grayscale(1) brightness(${1.5 + t}) blur(${t * 3}px)`, offset: t }); }
      anim(w, fr, { duration: 1300, delay, easing: 'ease-out', fill: 'both' });
      for (let k = 0; k < 5; k++) sparks(left + sq / 2, top + sq / 2, 4, { angle: -Math.PI / 2, spread: 0.9, speed: sq * 0.6, gravity: -sq * 0.2, delay: delay + k * 160, size: 5, colors: ['#ffffff', '#cfe6ff', '#e8e8ff'] });
      ring(left + sq / 2, top + sq / 2, sq * 1.5, delay, 'rgba(220,235,255,.8)');
      gone(box, delay + 1500);
    }
  });

  /* --- échecs --- */
  Object.assign(CX.FX.checkStyles, {
    radar(g, king, kingEl) { // balayage de radar autour du roi
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2, S = g.sq * 3.2;
      const sweep = mk(`left:${cx - S / 2}px;top:${cy - S / 2}px;width:${S}px;height:${S}px;border-radius:50%;background:conic-gradient(from 0deg,rgba(255,40,40,0) 0deg,rgba(255,40,40,.55) 70deg,rgba(255,40,40,0) 72deg);border:2px solid rgba(255,60,60,.7);opacity:0;`);
      anim(sweep, [{ opacity: 0, transform: 'rotate(0deg) scale(.4)' }, { opacity: 1, transform: 'rotate(240deg) scale(1)', offset: 0.25 }, { opacity: 1, transform: 'rotate(720deg) scale(1)', offset: 0.8 }, { opacity: 0, transform: 'rotate(900deg) scale(1.05)' }], { duration: 1500, easing: 'linear', fill: 'both' });
      gone(sweep, 1600);
      [0, 420, 840].forEach((d) => ring(cx, cy, g.sq * 3, d, 'rgba(255,70,70,.8)'));
      dangerGlow(p.left, p.top, g.sq, 2, true);
      if (kingEl) tremble(kingEl, g.sq * 0.03, 700);
    },
    laser(g, king, kingEl) { // lignes laser en croix qui se verrouillent sur le roi
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2;
      const h = mk(`left:${g.r.left}px;top:${cy - 1.5}px;width:${g.r.width}px;height:3px;background:linear-gradient(90deg,transparent,#ff2a2a 20%,#ff2a2a 80%,transparent);box-shadow:0 0 10px #ff2a2a;opacity:0;`);
      const v = mk(`left:${cx - 1.5}px;top:${g.r.top}px;width:3px;height:${g.r.height}px;background:linear-gradient(180deg,transparent,#ff2a2a 20%,#ff2a2a 80%,transparent);box-shadow:0 0 10px #ff2a2a;opacity:0;`);
      anim(h, [{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'scaleX(1)', offset: 0.3 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1100, fill: 'both' });
      anim(v, [{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)', offset: 0.3 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1100, fill: 'both' });
      gone(h, 1200); gone(v, 1200);
      ring(cx, cy, g.sq * 1.4, 330, 'rgba(255,40,40,.95)');
      sparks(cx, cy, 12, { colors: ['#ff5a4d', '#ffffff'], speed: g.sq * 0.8, gravity: g.sq * 0.3, delay: 330, size: 4 });
      dangerGlow(p.left, p.top, g.sq, 2, true);
      if (kingEl) tremble(kingEl, g.sq * 0.04, 700);
    }
  });

  /* --- mats --- */
  Object.assign(CX.FX.mateStyles, {
    supernova(c) { // le roi gonfle, flash géant, ondes de couleurs
      const { g, p, cx, cy, kingEl, opts } = c;
      const fl = mk(`left:${g.r.left - g.r.width * 0.1}px;top:${g.r.top - g.r.height * 0.1}px;width:${g.r.width * 1.2}px;height:${g.r.height * 1.2}px;border-radius:50%;background:radial-gradient(circle at ${cx - g.r.left + g.r.width * 0.1}px ${cy - g.r.top + g.r.height * 0.1}px,#fff 0,rgba(255,240,200,.85) 18%,rgba(255,150,60,.35) 45%,transparent 70%);opacity:0;`);
      anim(fl, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 0, transform: 'scale(.3)', offset: 0.2 }, { opacity: 1, transform: 'scale(1)', offset: 0.4 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 1500, fill: 'both' });
      gone(fl, 1600);
      ['rgba(255,255,255,.95)', 'rgba(255,220,120,.9)', 'rgba(255,120,60,.9)', 'rgba(150,120,255,.9)'].forEach((col, i) => ring(cx, cy, g.sq * (2.2 + i * 1.1), 300 + i * 110, col));
      sparks(cx, cy, 40, { speed: g.sq * 2.4, gravity: g.sq * 0.3, delay: 300, size: 7, colors: ['#ffffff', '#ffe08a', '#ff9a1f', '#b48cff'] });
      anim(kingEl, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.5)', filter: 'brightness(5)' }], { duration: 300, easing: 'ease-in', fill: 'forwards', composite: 'add' });
      return anim(kingEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 300, fill: 'forwards' });
    },
    crown(c) { // la couronne s'envole et le roi tombe
      const { g, p, cx, cy } = c;
      const cr = mk(`left:${cx - g.sq * 0.3}px;top:${cy - g.sq * 0.55}px;width:${g.sq * 0.6}px;height:${g.sq * 0.6}px;font:700 ${g.sq * 0.55}px/${g.sq * 0.6}px serif;color:#ffd23f;text-shadow:0 0 12px #ff9a1f,0 0 24px #ffb300;text-align:center;opacity:0;`);
      cr.textContent = '♛';
      const dir = Math.random() < 0.5 ? 1 : -1;
      anim(cr, [{ opacity: 1, transform: 'translate(0,0) rotate(0deg)' }, { opacity: 1, transform: `translate(${dir * g.sq * 0.4}px,${-g.sq * 1.1}px) rotate(${dir * 180}deg)`, offset: 0.4 }, { opacity: 1, transform: `translate(${dir * g.sq * 0.9}px,${g.sq * 0.5}px) rotate(${dir * 420}deg)`, offset: 0.85 }, { opacity: 0, transform: `translate(${dir * g.sq * 1}px,${g.sq * 0.55}px) rotate(${dir * 460}deg)` }], { duration: 1500, delay: 120, easing: 'ease-in-out', fill: 'both' });
      gone(cr, 1800);
      sparks(cx, cy - g.sq * 0.3, 18, { colors: ['#ffd23f', '#ffffff', '#ffb300'], speed: g.sq * 1.1, gravity: g.sq * 0.6, delay: 120, size: 5 });
      ring(cx + dir * g.sq * 0.9, cy + g.sq * 0.5, g.sq * 1.1, 1400, 'rgba(255,215,90,.9)');
      return CX.FX.mateStyles.topple(c);
    },
    spotlight(c) { // la salle s'assombrit, un projecteur reste sur le roi couché
      const { g, cx, cy } = c;
      const R = g.sq * 1.3;
      const dark = mk(`left:${g.r.left}px;top:${g.r.top}px;width:${g.r.width}px;height:${g.r.height}px;background:radial-gradient(circle at ${cx - g.r.left}px ${cy - g.r.top}px,transparent 0,transparent ${R}px,rgba(0,0,0,.72) ${R * 1.9}px);opacity:0;`);
      anim(dark, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 3200, fill: 'both' });
      gone(dark, 3300);
      const cone = mk(`left:${cx - g.sq * 0.9}px;top:${g.r.top - g.sq}px;width:${g.sq * 1.8}px;height:${cy - g.r.top + g.sq}px;background:linear-gradient(180deg,rgba(255,250,210,0),rgba(255,250,210,.32));clip-path:polygon(35% 0,65% 0,100% 100%,0 100%);opacity:0;`);
      anim(cone, [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 3200, fill: 'both' });
      gone(cone, 3300);
      return CX.FX.mateStyles.topple(c);
    }
  });

  /* --- victoire : ballons ; défaite : pluie (DOM léger, sans canvas) --- */
  CX.FX.extraCelebrate = function (settings, W, H, DURATION) {
    const c = settings.theme.celebration;
    if (!c.balloons || reduced()) return;
    const n = { 1: 9, 2: 16, 3: 26 }[c.intensity] || 16, cols = ['#ff4d6d', '#ffb703', '#4cc9f0', '#80ed99', '#b388ff', '#ff8fab'];
    for (let i = 0; i < n; i++) {
      const sz = rand(34, 62), x = rand(0.04, 0.96) * W, col = pick(cols), dur = rand(3600, 5600), delay = rand(0, 1800);
      const b = mk(`left:${x}px;top:${H}px;width:${sz}px;height:${sz * 1.25}px;border-radius:50% 50% 48% 48%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.75),${col} 45%,${col});box-shadow:inset -4px -6px 10px rgba(0,0,0,.18);opacity:0;`);
      mk(`left:${sz / 2}px;top:${sz * 1.25}px;width:1.5px;height:${sz * 0.9}px;background:rgba(255,255,255,.55);`, b);
      const fr = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16; fr.push({ transform: `translate(${Math.sin(t * 7 + i) * 26}px,${-(H + sz * 3) * E.inOutCubic(t)}px) rotate(${Math.sin(t * 6 + i) * 8}deg)`, opacity: t < 0.05 ? t * 20 : 1, offset: t }); }
      anim(b, fr, { duration: dur, delay, easing: 'linear', fill: 'both' });
      gone(b, dur + delay + 200);
    }
  };
  CX.FX.extraDefeat = function (settings, W, H, DUR) {
    const d = settings.theme.defeat;
    if (!d.rain || reduced()) return;
    const n = Math.round(70 * ({ 1: 0.55, 2: 1, 3: 1.7 }[d.intensity] || 1));
    for (let i = 0; i < n; i++) {
      const x = rand(-0.05, 1.05) * W, len = rand(14, 30), dur = rand(550, 900), delay = rand(0, DUR - 2400);
      const r = mk(`left:${x}px;top:${-len}px;width:1.5px;height:${len}px;background:linear-gradient(180deg,transparent,rgba(170,190,220,.7));opacity:0;`);
      anim(r, [{ opacity: 0.9, transform: 'translate(0,0) rotate(12deg)' }, { opacity: 0.9, transform: `translate(${-H * 0.2}px,${H + len}px) rotate(12deg)` }], { duration: dur, delay, iterations: 2, easing: 'linear', fill: 'both' });
      gone(r, dur * 2 + delay + 100);
    }
    const dim = mk('inset:0;background:rgba(20,30,50,.28);opacity:0;');
    anim(dim, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: DUR, fill: 'both' });
    gone(dim, DUR + 100);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
