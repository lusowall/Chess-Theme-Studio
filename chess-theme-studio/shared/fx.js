/* Moteur d'effets : animation des coups, animation des prises, célébration de victoire.
   Fonctionne sur le DOM de chess.com (<wc-chess-board> + .piece.wp.square-52) et sur la maquette de la page d'options. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const E = {
    linear: (t) => t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outBack: (t) => { const s = 1.9, c = s + 1; return 1 + c * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); }
  };

  /* ---------- calque plein écran pour les effets ---------- */
  function layer() {
    let l = document.getElementById('cx-fx-layer');
    if (!l) {
      l = document.createElement('div');
      l.id = 'cx-fx-layer';
      l.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000;overflow:hidden;';
      (document.body || document.documentElement).appendChild(l);
    }
    return l;
  }
  function mk(css, parent) {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;pointer-events:none;' + css;
    (parent || layer()).appendChild(d);
    return d;
  }
  function gone(el, ms) { setTimeout(() => el.remove(), ms); }
  const anim = (el, frames, opt) => { try { return el.animate(frames, opt); } catch (e) { return null; } };

  /* ---------- géométrie du plateau ---------- */
  function geom(board) {
    const r = board.getBoundingClientRect();
    const sq = r.width / 8;
    const flipped = board.classList.contains('flipped');
    return {
      r, sq, flipped,
      pos(x, y) {
        return { left: r.left + (flipped ? 8 - x : x - 1) * sq, top: r.top + (flipped ? y - 1 : 8 - y) * sq };
      }
    };
  }

  function parsePiece(el) {
    const c = typeof el.className === 'string' ? el.className : '';
    const t = /(?:^|\s)([wb][pnbrqk])(?:\s|$)/.exec(c);
    const s = /(?:^|\s)square-(\d)(\d)(?:\s|$)/.exec(c);
    if (!t || !s) return null;
    return { type: t[1], x: +s[1], y: +s[2] };
  }

  function bgOf(info, settings) {
    const k = info.type[0] + info.type[1].toUpperCase();
    return (settings.theme.pieces && settings.theme.pieces[k]) ? `url("${settings.theme.pieces[k]}")` : info.img;
  }

  function pieceDiv(left, top, sq, bg, extra) {
    return mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;background-image:${bg};background-size:100% 100%;background-repeat:no-repeat;${extra || ''}`);
  }

  /* ---------- particules DOM (étincelles, poussière) ---------- */
  function sparks(cx, cy, n, opt) {
    opt = opt || {};
    const colors = opt.colors || ['#ffffff', '#ffe08a', '#ffd23f', '#ffb347'];
    for (let i = 0; i < n; i++) {
      const sz = rand(2, opt.size || 5);
      const d = mk(`left:${cx - sz / 2}px;top:${cy - sz / 2}px;width:${sz}px;height:${sz}px;border-radius:50%;background:${pick(colors)};box-shadow:0 0 6px ${pick(colors)};opacity:0;`);
      const a = opt.angle != null ? opt.angle + rand(-opt.spread, opt.spread) : rand(0, Math.PI * 2);
      const v = rand(0.3, 1) * (opt.speed || 60);
      const dx = Math.cos(a) * v, dy = Math.sin(a) * v;
      const g = opt.gravity == null ? 40 : opt.gravity;
      const dur = rand(350, 650);
      anim(d, [
        { opacity: 1, transform: 'translate(0,0) scale(1)' },
        { opacity: 1, transform: `translate(${dx * 0.7}px,${dy * 0.7 + g * 0.2}px) scale(0.8)`, offset: 0.55 },
        { opacity: 0, transform: `translate(${dx}px,${dy + g}px) scale(0.2)` }
      ], { duration: dur, delay: opt.delay || 0, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' });
      gone(d, dur + (opt.delay || 0) + 80);
    }
  }

  function ring(cx, cy, size, delay, color) {
    const d = mk(`left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;border:2px solid ${color || 'rgba(255,255,255,.85)'};box-shadow:0 0 12px ${color || 'rgba(255,255,255,.6)'};opacity:0;`);
    anim(d, [{ opacity: 0.9, transform: 'scale(.25)' }, { opacity: 0, transform: 'scale(1.5)' }], { duration: 420, delay, easing: 'ease-out', fill: 'both' });
    gone(d, 520 + delay);
  }

  /* =========================================================
     ANIMATION DES PRISES
     ========================================================= */
  function captureSlice(left, top, sq, bg, delay) {
    const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
    const whole = mk(`inset:0;background-image:${bg};background-size:100% 100%;`, box);
    const ang = (Math.random() < 0.5 ? -1 : 1) * rand(28, 55);
    const th = (ang * Math.PI) / 180;
    const dir = { x: Math.cos(th), y: Math.sin(th) };
    const n = { x: -Math.sin(th), y: Math.cos(th) };
    const L = 220;
    const P = (px, py) => `${50 + px}% ${50 + py}%`;
    const p1 = { x: -dir.x * L, y: -dir.y * L }, p2 = { x: dir.x * L, y: dir.y * L };
    const clip = (s) => `polygon(${P(p1.x, p1.y)}, ${P(p2.x, p2.y)}, ${P(p2.x + n.x * L * s, p2.y + n.y * L * s)}, ${P(p1.x + n.x * L * s, p1.y + n.y * L * s)})`;

    const cutAt = delay + 110;
    // la pièce reste entière jusqu'au passage de la lame
    anim(whole, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: cutAt, fill: 'forwards' });

    // éclair de lame
    const slash = mk(`left:${left + sq / 2 - sq * 1.1}px;top:${top + sq / 2 - 2}px;width:${sq * 2.2}px;height:4px;border-radius:4px;background:linear-gradient(90deg,transparent,#fff 30%,#fff 70%,transparent);box-shadow:0 0 14px 3px rgba(255,255,255,.9),0 0 30px 6px rgba(255,210,90,.6);transform:rotate(${ang}deg);opacity:0;`);
    anim(slash, [
      { opacity: 1, transform: `rotate(${ang}deg) translate(${-sq}px,0) scaleX(.2)` },
      { opacity: 1, transform: `rotate(${ang}deg) translate(0,0) scaleX(1)`, offset: 0.5 },
      { opacity: 0, transform: `rotate(${ang}deg) translate(${sq * 0.4}px,0) scaleX(1.1)` }
    ], { duration: 260, delay: delay, easing: 'ease-out', fill: 'both' });
    gone(slash, delay + 360);

    // les deux moitiés
    [1, -1].forEach((sgn) => {
      const half = mk(`inset:0;background-image:${bg};background-size:100% 100%;clip-path:${clip(sgn)};opacity:0;`, box);
      const rot = sgn * rand(14, 38);
      const spread = sq * rand(0.35, 0.55);
      const up = sq * rand(0.12, 0.3);
      const fall = sq * rand(1.3, 2);
      const N = 16, fr = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const px = n.x * sgn * spread * E.outCubic(t) + sgn * sq * 0.08 * t;
        const py = n.y * sgn * spread * E.outCubic(t) - up * Math.sin(Math.PI * Math.min(1, t * 1.6)) + fall * t * t;
        fr.push({ opacity: t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45, transform: `translate(${px}px,${py}px) rotate(${rot * E.outCubic(t)}deg)`, offset: t });
      }
      anim(half, fr, { duration: 720, delay: cutAt, easing: 'linear', fill: 'both' });
    });

    // étincelles le long de la coupe
    sparks(left + sq / 2, top + sq / 2, 16, { angle: th, spread: 0.5, speed: sq * 1.1, gravity: sq * 0.8, delay: cutAt - 30 });
    sparks(left + sq / 2, top + sq / 2, 10, { angle: th + Math.PI, spread: 0.5, speed: sq * 1.1, gravity: sq * 0.8, delay: cutAt - 30 });
    gone(box, cutAt + 900);
  }

  function captureShatter(left, top, sq, bg, delay) {
    const G = 4, f = sq / G;
    const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
    const whole = mk(`inset:0;background-image:${bg};background-size:100% 100%;`, box);
    anim(whole, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: delay + 40, fill: 'forwards' });
    ring(left + sq / 2, top + sq / 2, sq * 1.2, delay, 'rgba(255,255,255,.8)');
    for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) {
      const d = mk(`left:${c * f}px;top:${r * f}px;width:${f}px;height:${f}px;background-image:${bg};background-size:${G * 100}% ${G * 100}%;background-position:${(c * 100) / (G - 1)}% ${(r * 100) / (G - 1)}%;opacity:0;`, box);
      const vx = (c - (G - 1) / 2) * sq * rand(0.25, 0.5) + rand(-6, 6);
      const vy = (r - (G - 1) / 2) * sq * rand(0.2, 0.4) - sq * rand(0.2, 0.5);
      const rot = rand(-200, 200), N = 14, fr = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        fr.push({ opacity: t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4, transform: `translate(${vx * E.outCubic(t)}px,${vy * E.outCubic(t) + sq * 1.6 * t * t}px) rotate(${rot * t}deg) scale(${1 - 0.3 * t})`, offset: t });
      }
      anim(d, fr, { duration: 750, delay: delay + 40, easing: 'linear', fill: 'both' });
    }
    sparks(left + sq / 2, top + sq / 2, 10, { speed: sq * 0.9, gravity: sq, delay: delay + 40 });
    gone(box, delay + 900);
  }

  function captureBurst(left, top, sq, bg, delay) {
    const box = mk(`left:${left}px;top:${top}px;width:${sq}px;height:${sq}px;`);
    const p = mk(`inset:0;background-image:${bg};background-size:100% 100%;`, box);
    anim(p, [
      { transform: 'scale(1)', filter: 'brightness(1)', opacity: 1 },
      { transform: 'scale(1.25)', filter: 'brightness(3)', opacity: 1, offset: 0.35 },
      { transform: 'scale(0) rotate(120deg)', filter: 'brightness(4)', opacity: 0 }
    ], { duration: 420, delay, easing: 'ease-in', fill: 'both' });
    ring(left + sq / 2, top + sq / 2, sq * 1.5, delay + 200, 'rgba(255,210,90,.9)');
    ring(left + sq / 2, top + sq / 2, sq * 1.1, delay + 260, 'rgba(255,255,255,.8)');
    sparks(left + sq / 2, top + sq / 2, 22, { speed: sq * 1.2, gravity: sq * 0.6, delay: delay + 220 });
    gone(box, delay + 600);
  }

  /* =========================================================
     CÉLÉBRATION DE VICTOIRE (aucune bannière : que des effets)
     ========================================================= */
  CX.FX = CX.FX || {};
  let celebrating = false;
  CX.FX.lastResultAt = 0;

  function fanfare(c) {
    try {
      if (c.soundUrl) { const au = new Audio(c.soundUrl); au.volume = 0.8; au.play().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => {
        const t0 = ctx.currentTime + i * 0.11;
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.18, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + (i === notes.length - 1 ? 1.4 : 0.45));
        o.connect(g); o2.connect(g); g.connect(ctx.destination);
        o.start(t0); o2.start(t0); o.stop(t0 + 1.5); o2.stop(t0 + 1.5);
      });
      setTimeout(() => ctx.close().catch(() => {}), 2500);
    } catch (e) { /* audio bloqué : tant pis */ }
  }

  function makeCanvas(z, trails) {
    const cv = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    cv.style.cssText = `position:absolute;left:0;top:0;width:100vw;height:100vh;z-index:${z};`;
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    layer().appendChild(cv);
    return { cv, ctx, trails };
  }

  const FW_COLORS = [[255, 90, 90], [255, 205, 70], [90, 220, 255], [170, 120, 255], [110, 255, 150], [255, 140, 220], [255, 255, 255]];
  const CF_COLORS = ['#81b64c', '#ffd23f', '#ff4d6d', '#3fc7ff', '#b678ff', '#ffffff', '#ff9f1c'];

  /* opts: { board, userColor: 'w'|'b' } */
  CX.FX.celebrate = function (settings, opts) {
    const c = settings.theme.celebration;
    if (!CX.FX.celebrationOn(settings) || celebrating) return;
    celebrating = true;
    CX.FX.lastResultAt = Date.now();
    opts = opts || {};
    const k = { 1: 0.55, 2: 1, 3: 1.7 }[c.intensity] || 1;
    const W = innerWidth, H = innerHeight;
    const board = opts.board && opts.board.isConnected ? opts.board : null;
    const g = board ? geom(board) : null;
    const cx = g ? g.r.left + g.r.width / 2 : W / 2, cy = g ? g.r.top + g.r.height / 2 : H / 2;
    const DURATION = 5200 + 1400 * (c.intensity || 2);
    const cleanup = [];

    if (c.soundEnabled) fanfare(c);
    if (CX.FX.extraCelebrate) CX.FX.extraCelebrate(settings, W, H, DURATION);

    // flash + ondes de choc
    if (c.shockwave) {
      const fl = mk(`inset:0;background:radial-gradient(circle at ${cx}px ${cy}px,rgba(255,255,255,.85),rgba(255,230,150,.25) 40%,transparent 70%);opacity:0;`);
      anim(fl, [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: 700, fill: 'both' });
      gone(fl, 800);
      const size = Math.max(W, H) * 1.2;
      for (let i = 0; i < 3; i++) {
        const r = mk(`left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;border:${6 - i * 1.5}px solid rgba(255,215,90,.9);box-shadow:0 0 40px rgba(255,200,60,.8),inset 0 0 40px rgba(255,200,60,.5);opacity:0;`);
        anim(r, [{ opacity: 0.95, transform: 'scale(0.02)' }, { opacity: 0, transform: 'scale(1)' }], { duration: 1500, delay: i * 220, easing: 'cubic-bezier(.1,.6,.3,1)', fill: 'both' });
        gone(r, 1900 + i * 220);
      }
    }

    // rayons de lumière qui tournent derrière le plateau
    if (c.rays) {
      const size = Math.max(W, H) * 2.4;
      const rays = mk(`left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px;background:repeating-conic-gradient(from 0deg,rgba(255,225,120,.2) 0deg 6deg,transparent 7deg 22deg);-webkit-mask-image:radial-gradient(circle,#000 3%,transparent 46%);mask-image:radial-gradient(circle,#000 3%,transparent 46%);mix-blend-mode:screen;opacity:0;`);
      anim(rays, [
        { opacity: 0, transform: 'rotate(0deg) scale(.6)' },
        { opacity: 1, transform: 'rotate(25deg) scale(1)', offset: 0.2 },
        { opacity: 1, transform: 'rotate(90deg) scale(1)', offset: 0.75 },
        { opacity: 0, transform: 'rotate(120deg) scale(1.1)' }
      ], { duration: DURATION - 500, easing: 'linear', fill: 'both' });
      gone(rays, DURATION);
    }

    // canvas : feux d'artifice (avec traînées) + confettis / pluie d'or (sans traînées)
    const fw = c.fireworks ? makeCanvas(2, true) : null;
    const cf = (c.confetti || c.goldRain) ? makeCanvas(3, false) : null;
    if (fw) cleanup.push(fw.cv);
    if (cf) cleanup.push(cf.cv);

    const rockets = [], sparksP = [], conf = [], gold = [];
    const t0 = performance.now();
    let nextRocket = 150, nextGold = 0, confBursts = [0, 700, 1500];

    function burstConfetti(x, y, ang, n) {
      for (let i = 0; i < n; i++) {
        const a = ang + rand(-0.45, 0.45), v = rand(500, 1050);
        conf.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: rand(6, 12), h: rand(4, 8), rot: rand(0, 6.28), vr: rand(-9, 9), ph: rand(0, 6.28), col: pick(CF_COLORS), shape: pick(['r', 'r', 'c', 'ribbon']), life: rand(3.2, 5) });
      }
    }
    function explode(x, y) {
      const col = pick(FW_COLORS), col2 = pick(FW_COLORS);
      const n = Math.floor(rand(55, 95) * k);
      const ringy = Math.random() < 0.3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.05, 0.05);
        const v = ringy ? 230 : rand(80, 330);
        sparksP.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: i % 3 ? col : col2, life: rand(0.9, 1.7), age: 0 });
      }
      for (let i = 0; i < 12; i++) sparksP.push({ x, y, vx: rand(-60, 60), vy: rand(-60, 60), col: [255, 255, 255], life: rand(0.5, 1), age: 0, tw: true });
    }
    const spawnY = () => H * rand(0.12, 0.45);

    let raf;
    let last = t0;
    function frame(now) {
      const t = now - t0, dt = Math.min(0.04, (now - last) / 1000);
      last = now;

      if (fw) {
        const x = fw.ctx;
        x.globalCompositeOperation = 'destination-out';
        x.fillStyle = 'rgba(0,0,0,0.22)';
        x.fillRect(0, 0, W, H);
        x.globalCompositeOperation = 'lighter';
        if (t < DURATION - 1800 && t > nextRocket) {
          nextRocket = t + rand(220, 520) / k;
          rockets.push({ x: rand(W * 0.1, W * 0.9), y: H + 10, ty: spawnY(), vy: -rand(560, 760) });
        }
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.y += r.vy * dt;
          x.fillStyle = 'rgba(255,230,170,.95)';
          x.beginPath(); x.arc(r.x, r.y, 2.4, 0, 6.3); x.fill();
          if (r.y <= r.ty) { explode(r.x, r.y); rockets.splice(i, 1); }
        }
        for (let i = sparksP.length - 1; i >= 0; i--) {
          const p = sparksP[i];
          p.age += dt;
          if (p.age > p.life) { sparksP.splice(i, 1); continue; }
          p.vx *= 0.985; p.vy = p.vy * 0.985 + 150 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          const al = 1 - p.age / p.life;
          x.fillStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${p.tw ? al * (0.5 + 0.5 * Math.sin(p.age * 40)) : al})`;
          x.beginPath(); x.arc(p.x, p.y, p.tw ? 2.2 : 2 + al, 0, 6.3); x.fill();
        }
      }

      if (cf) {
        const x = cf.ctx;
        x.clearRect(0, 0, W, H);
        if (c.confetti) {
          while (confBursts.length && t >= confBursts[0]) {
            confBursts.shift();
            burstConfetti(-10, H + 10, -Math.PI / 2 - 0.55, Math.floor(70 * k));
            burstConfetti(W + 10, H + 10, -Math.PI / 2 + 0.55, Math.floor(70 * k));
          }
          if (t < 2600 && Math.random() < 0.7 * k) {
            conf.push({ x: rand(0, W), y: -12, vx: rand(-60, 60), vy: rand(120, 260), w: rand(6, 11), h: rand(4, 8), rot: rand(0, 6.28), vr: rand(-6, 6), ph: rand(0, 6.28), col: pick(CF_COLORS), shape: pick(['r', 'c', 'ribbon']), life: rand(3.5, 5.5) });
          }
        }
        if (c.goldRain && t < DURATION - 1500 && t > nextGold) {
          nextGold = t + 28 / k;
          gold.push({ x: rand(0, W), y: -10, vy: rand(70, 170), sw: rand(0, 6.28), sz: rand(5, 11), life: rand(4, 6), age: 0, hue: rand(40, 52) });
        }
        for (let i = conf.length - 1; i >= 0; i--) {
          const p = conf[i];
          p.life -= dt;
          if (p.life <= 0 || p.y > H + 30) { conf.splice(i, 1); continue; }
          p.vx *= 0.985; p.vy = p.vy * 0.985 + 520 * dt; if (p.vy > 330 && p.y > 0) p.vy = 330 + (p.vy - 330) * 0.9;
          p.ph += dt * 7; p.rot += p.vr * dt;
          p.x += (p.vx + Math.sin(p.ph) * 40) * dt; p.y += p.vy * dt;
          x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = p.col; x.globalAlpha = Math.min(1, p.life);
          const fl = Math.cos(p.ph);
          if (p.shape === 'c') { x.beginPath(); x.ellipse(0, 0, p.w / 2, Math.max(0.5, Math.abs(fl)) * p.w / 2, 0, 0, 6.3); x.fill(); }
          else if (p.shape === 'ribbon') { x.scale(1, fl); x.fillRect(-p.w * 1.2, -1.5, p.w * 2.4, 3); }
          else { x.scale(1, fl); x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
          x.restore();
        }
        for (let i = gold.length - 1; i >= 0; i--) {
          const p = gold[i];
          p.age += dt;
          if (p.age > p.life || p.y > H + 20) { gold.splice(i, 1); continue; }
          p.y += p.vy * dt; p.sw += dt * 3; p.x += Math.sin(p.sw) * 25 * dt;
          const tw = 0.55 + 0.45 * Math.sin(p.age * 9 + p.sw);
          x.save(); x.translate(p.x, p.y); x.rotate(p.age * 1.5);
          x.globalAlpha = tw * Math.min(1, (p.life - p.age));
          x.shadowColor = `hsl(${p.hue},100%,60%)`; x.shadowBlur = 12;
          x.fillStyle = `hsl(${p.hue},100%,${68 + tw * 18}%)`;
          const s1 = p.sz, s2 = p.sz * 0.28;
          x.beginPath();
          for (let q = 0; q < 8; q++) { const r = q % 2 ? s2 : s1, a = (q * Math.PI) / 4; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
          x.closePath(); x.fill();
          x.restore();
        }
      }

      if (t < DURATION) raf = requestAnimationFrame(frame);
      else finish();
    }
    function finish() {
      cancelAnimationFrame(raf);
      cleanup.forEach((n) => n.remove());
      celebrating = false;
    }
    raf = requestAnimationFrame(frame);
    setTimeout(() => { if (celebrating) finish(); }, DURATION + 1500);
  };


  /* =========================================================
     ÉCHEC / MAT : effets sur le roi
     ========================================================= */
  function dangerGlow(left, top, sq, pulses, strong) {
    const gl = mk(`left:${left - sq * 0.25}px;top:${top - sq * 0.25}px;width:${sq * 1.5}px;height:${sq * 1.5}px;border-radius:50%;background:radial-gradient(circle,rgba(255,40,40,${strong ? 0.95 : 0.8}),rgba(255,40,40,0) 68%);opacity:0;`);
    const fr = [{ opacity: 0, transform: 'scale(.6)' }];
    for (let i = 0; i < pulses; i++) {
      fr.push({ opacity: 1, transform: 'scale(1.1)' }, { opacity: 0.35, transform: 'scale(.9)' });
    }
    fr.push({ opacity: 0, transform: 'scale(1.3)' });
    anim(gl, fr, { duration: 380 * pulses + 300, easing: 'ease-in-out', fill: 'both' });
    gone(gl, 380 * pulses + 400);
  }

  function edgeFlash(r, pulses, color) {
    const e = mk(`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;box-shadow:inset 0 0 ${r.width * 0.12}px ${r.width * 0.02}px ${color || 'rgba(255,0,0,.7)'};opacity:0;`);
    const fr = [{ opacity: 0 }];
    for (let i = 0; i < pulses; i++) fr.push({ opacity: 1 }, { opacity: 0.2 });
    fr.push({ opacity: 0 });
    anim(e, fr, { duration: 420 * pulses + 200, fill: 'both' });
    gone(e, 420 * pulses + 300);
  }

  function tremble(el, amp, ms) {
    const fr = [];
    const N = 16;
    for (let i = 0; i <= N; i++) {
      const k = i === N ? 0 : (i % 2 ? 1 : -1) * amp * (1 - i / N);
      fr.push({ transform: `translate(${k}px,${(i % 3 - 1) * amp * 0.25}px) rotate(${k * 0.4}deg)`, offset: i / N });
    }
    return anim(el, fr, { duration: ms, easing: 'linear', composite: 'add' });
  }

  /* éclair qui frappe une case depuis le haut de l'écran */
  function bolt(tx, ty, delay) {
    const x0 = tx + rand(-120, 120), y0 = -20;
    const pts = [[x0, y0]];
    const n = 9;
    for (let i = 1; i < n; i++) { const t = i / n; pts.push([x0 + (tx - x0) * t + rand(-38, 38) * (1 - t * 0.5), y0 + (ty - y0) * t]); }
    pts.push([tx, ty]);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', innerWidth); svg.setAttribute('height', innerHeight);
    svg.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;overflow:visible;opacity:0;';
    const pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    pl.setAttribute('points', pts.map((p) => p.join(',')).join(' ')); pl.setAttribute('fill', 'none');
    pl.setAttribute('stroke', '#e8f4ff'); pl.setAttribute('stroke-width', '4'); pl.setAttribute('stroke-linejoin', 'round');
    pl.style.filter = 'drop-shadow(0 0 6px #7fc4ff) drop-shadow(0 0 18px #4aa3ff)';
    svg.appendChild(pl); layer().appendChild(svg);
    anim(svg, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.2, offset: 0.2 }, { opacity: 1, offset: 0.3 }, { opacity: 0.1, offset: 0.5 }, { opacity: 0.8, offset: 0.6 }, { opacity: 0 }], { duration: 520, delay: delay || 0, fill: 'both' });
    const fl = mk(`inset:0;background:rgba(190,225,255,.35);opacity:0;`);
    anim(fl, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0 }], { duration: 350, delay: delay || 0, fill: 'both' });
    gone(svg, 700 + (delay || 0)); gone(fl, 500 + (delay || 0));
  }

  CX.FX.checkStyles = {
    glow(g, king, kingEl) {
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2;
      dangerGlow(p.left, p.top, g.sq, 3, false);
      ring(cx, cy, g.sq * 1.1, 0, 'rgba(255,60,60,.9)');
      ring(cx, cy, g.sq * 1.1, 260, 'rgba(255,60,60,.7)');
      edgeFlash(g.r, 2, 'rgba(255,0,0,.55)');
      if (kingEl) tremble(kingEl, g.sq * 0.045, 700);
      sparks(cx, cy, 10, { colors: ['#ff5a4d', '#ff9a8a', '#ffffff'], speed: g.sq * 0.7, gravity: g.sq * 0.3, size: 4 });
    },
    tremble(g, king, kingEl, board) {
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2;
      for (let i = 0; i < 3; i++) ring(cx, cy, g.sq * (1.1 + i * 0.4), i * 140, 'rgba(255,70,50,.85)');
      if (kingEl) tremble(kingEl, g.sq * 0.09, 900);
      const b = board || document.querySelector('wc-chess-board, chess-board');
      if (b) anim(b, [{ transform: 'translate(0,0)' }, { transform: `translate(${-g.sq * 0.02}px,0)` }, { transform: `translate(${g.sq * 0.02}px,0)` }, { transform: 'translate(0,0)' }], { duration: 300, composite: 'add' });
      sparks(cx, cy, 14, { colors: ['#ff5a4d', '#ffb199', '#ffffff'], speed: g.sq * 0.8, gravity: g.sq * 0.3, size: 4 });
    },
    lightning(g, king, kingEl) {
      const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2;
      bolt(cx, cy, 0);
      dangerGlow(p.left, p.top, g.sq, 2, true);
      if (kingEl) anim(kingEl, [{ filter: 'brightness(1)' }, { filter: 'brightness(4)', offset: 0.15 }, { filter: 'brightness(1)', offset: 0.3 }, { filter: 'brightness(3)', offset: 0.45 }, { filter: 'brightness(1)' }], { duration: 600 });
      sparks(cx, cy, 16, { colors: ['#e8f4ff', '#7fc4ff', '#ffffff'], speed: g.sq * 1.1, gravity: g.sq * 0.4, size: 4 });
    },
    alarm(g, king, kingEl) {
      const p = g.pos(king.x, king.y);
      edgeFlash(g.r, 4, 'rgba(255,0,0,.75)');
      const b = mk(`left:${p.left + g.sq * 0.55}px;top:${p.top - g.sq * 0.35}px;width:${g.sq * 0.5}px;height:${g.sq * 0.5}px;border-radius:50%;background:#e03131;color:#fff;font:800 ${g.sq * 0.34}px/${g.sq * 0.5}px sans-serif;text-align:center;box-shadow:0 0 12px rgba(255,0,0,.9);opacity:0;`);
      b.textContent = '!';
      anim(b, [{ opacity: 0, transform: 'scale(.2) translateY(10px)' }, { opacity: 1, transform: 'scale(1.3) translateY(-6px)', offset: 0.25 }, { opacity: 1, transform: 'scale(1) translateY(0)', offset: 0.4 }, { opacity: 1, transform: 'scale(1.12)', offset: 0.6 }, { opacity: 1, transform: 'scale(1)', offset: 0.8 }, { opacity: 0, transform: 'scale(.6)' }], { duration: 1500, fill: 'both' });
      gone(b, 1600);
      if (kingEl) tremble(kingEl, g.sq * 0.03, 600);
    }
  };
  CX.FX.checkFx = function (g, king, kingEl, style, board) {
    const f = CX.FX.checkStyles[style];
    if (f) f(g, king, kingEl, board);
  };

  /* fissures qui partent d'un point (SVG animé) */
  function cracks(cx, cy, len, n, color, delay) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', len * 2); svg.setAttribute('height', len * 2);
    svg.style.cssText = `position:absolute;left:${cx - len}px;top:${cy - len}px;pointer-events:none;overflow:visible;`;
    layer().appendChild(svg);
    const paths = [];
    for (let i = 0; i < n; i++) {
      let a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), x = len, y = len, d = `M${x} ${y}`;
      const steps = 5 + Math.floor(rand(0, 4)), L = len * rand(0.55, 1);
      for (let s = 0; s < steps; s++) {
        a += rand(-0.55, 0.55);
        x += Math.cos(a) * (L / steps); y += Math.sin(a) * (L / steps);
        d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
        if (Math.random() < 0.25) { // petite branche
          const b = a + rand(-1, 1);
          paths.push({ d: `M${x.toFixed(1)} ${y.toFixed(1)} L${(x + Math.cos(b) * L * 0.25).toFixed(1)} ${(y + Math.sin(b) * L * 0.25).toFixed(1)}`, w: 1.2 });
        }
      }
      paths.push({ d, w: 2.4 });
    }
    paths.forEach((pt, i) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', pt.d); el.setAttribute('fill', 'none'); el.setAttribute('stroke', color || '#111');
      el.setAttribute('stroke-width', pt.w); el.setAttribute('stroke-linecap', 'round');
      el.style.filter = 'drop-shadow(0 0 2px rgba(255,255,255,.5))';
      svg.appendChild(el);
      let tl = 200; try { tl = el.getTotalLength(); } catch (e) { /* ignore */ }
      el.style.strokeDasharray = tl; el.style.strokeDashoffset = tl;
      anim(el, [{ strokeDashoffset: tl, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.35 }, { strokeDashoffset: 0, opacity: 1, offset: 0.8 }, { strokeDashoffset: 0, opacity: 0 }],
        { duration: 3600, delay: (delay || 0) + (i % 5) * 40, easing: 'ease-out', fill: 'both' });
    });
    gone(svg, 4200 + (delay || 0));
  }
  CX.FX.cracks = cracks;

  /* ---- mat ---- le style gère le roi ; impact commun (flash, ondes, secousse) ; extras optionnels sur les pièces */
  CX.FX.mateStyles = {
    topple(c) {
      const dir = Math.random() < 0.5 ? 1 : -1, { g, cx, cy, kingEl } = c;
      const a = anim(kingEl, [
        { transform: 'translate(0,0) rotate(0deg)', offset: 0 },
        { transform: `translate(${dir * g.sq * 0.05}px,0) rotate(${dir * 10}deg)`, offset: 0.25 },
        { transform: `translate(${dir * g.sq * 0.3}px,${g.sq * 0.3}px) rotate(${dir * 92}deg)`, offset: 1 }
      ], { duration: 650, delay: 250, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards', composite: 'add' });
      ring(cx + dir * g.sq * 0.3, cy + g.sq * 0.35, g.sq * 1.1, 900, 'rgba(255,255,255,.6)');
      sparks(cx + dir * g.sq * 0.3, cy + g.sq * 0.35, 10, { angle: -Math.PI / 2, spread: 1.4, speed: g.sq * 0.6, gravity: g.sq * 0.5, delay: 900, size: 4, colors: ['#ddd', '#fff'] });
      return a;
    },
    explosion(c) {
      const { g, p, cx, cy, kingEl, opts } = c;
      if (opts.bg && opts.bg !== 'none') captureShatter(p.left, p.top, g.sq, opts.bg, 120);
      for (let i = 0; i < 4; i++) ring(cx, cy, g.sq * (1.2 + i * 0.8), 120 + i * 90, i % 2 ? 'rgba(255,200,80,.9)' : 'rgba(255,255,255,.9)');
      return anim(kingEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 140, fill: 'forwards' });
    },
    lightning(c) { bolt(c.cx, c.cy, 0); return CX.FX.mateStyles.topple(c); }
  };

  /* extras sur les pièces (indépendants de qui gagne) : le camp qui a maté saute, le camp maté s'affaisse */
  function mateExtras(board, g, matedColor, opts) {
    const winner = matedColor === 'w' ? 'b' : 'w';
    [...board.querySelectorAll('.piece')].forEach((el) => {
      const info = parsePiece(el);
      if (!info) return;
      const col = g.flipped ? 8 - info.x : info.x - 1;
      if (opts.winnerJump && info.type[0] === winner) {
        for (let wv = 0; wv < 2; wv++) {
          anim(el, [
            { transform: 'translate(0,0) scale(1,1) rotate(0deg)', zIndex: '80' },
            { transform: `translate(0,${-g.sq * 0.45}px) scale(1.12,1.12) rotate(${col % 2 ? 6 : -6}deg)`, zIndex: '80', offset: 0.45 },
            { transform: 'translate(0,0) scale(1.06,.94) rotate(0deg)', zIndex: '80', offset: 0.8 },
            { transform: 'translate(0,0) scale(1,1) rotate(0deg)', zIndex: '80' }
          ], { duration: 560, delay: 500 + wv * 900 + col * 75, easing: 'ease-in-out', composite: 'add' });
        }
      }
      if (opts.loserSlump && info.type[0] === matedColor && info.type[1] !== 'k') {
        const dir = Math.random() < 0.5 ? 1 : -1, T = 5200;
        anim(el, [
          { transform: 'translate(0,0) rotate(0deg) scale(1)', offset: 0 },
          { transform: `translate(0,${g.sq * 0.08}px) rotate(${dir * (4 + Math.random() * 5)}deg) scale(.93)`, offset: 0.12 },
          { transform: `translate(0,${g.sq * 0.08}px) rotate(${dir * 6}deg) scale(.93)`, offset: 0.82 },
          { transform: 'translate(0,0) rotate(0deg) scale(1)', offset: 1 }
        ], { duration: T, delay: 300, easing: 'ease-out', composite: 'add' });
        anim(el, [{ filter: 'grayscale(0) brightness(1)' }, { filter: 'grayscale(1) brightness(.7)', offset: 0.12 }, { filter: 'grayscale(1) brightness(.7)', offset: 0.82 }, { filter: 'grayscale(0) brightness(1)' }], { duration: T, delay: 300 });
      }
    });
  }
  CX.FX.mateExtras = mateExtras;

  /* retourne l'animation du roi (à annuler dès que la position change) */
  CX.FX.mateFx = function (g, king, kingEl, opts) {
    opts = opts || {};
    const style = opts.style || 'none';
    if (style === 'none') return null;
    const p = g.pos(king.x, king.y), cx = p.left + g.sq / 2, cy = p.top + g.sq / 2;
    const fl = mk(`left:${p.left - g.sq}px;top:${p.top - g.sq}px;width:${g.sq * 3}px;height:${g.sq * 3}px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.95),rgba(255,70,50,.5) 40%,transparent 70%);opacity:0;`);
    anim(fl, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)', offset: 0.2 }, { opacity: 0, transform: 'scale(1.3)' }], { duration: 650, fill: 'both' });
    gone(fl, 750);
    for (let i = 0; i < 3; i++) ring(cx, cy, g.sq * (1.6 + i * 0.9), i * 150, i ? 'rgba(255,90,60,.85)' : 'rgba(255,255,255,.95)');
    dangerGlow(p.left, p.top, g.sq, 2, true);
    edgeFlash(g.r, 3, 'rgba(255,0,0,.65)');
    sparks(cx, cy, 26, { speed: g.sq * 1.6, gravity: g.sq * 0.9, size: 6, colors: ['#ffffff', '#ffd23f', '#ff5a4d'] });
    const k = g.sq * 0.09;
    if (opts.board) anim(opts.board, [
      { transform: 'translate(0,0)' }, { transform: `translate(${-k}px,${k}px)` }, { transform: `translate(${k}px,${-k * 0.8}px)` },
      { transform: `translate(${-k * 0.8}px,${-k * 0.5}px)` }, { transform: `translate(${k * 0.5}px,${k * 0.4}px)` }, { transform: 'translate(0,0)' }
    ], { duration: 420, composite: 'add' });
    if (!kingEl) return null;
    const f = CX.FX.mateStyles[style] || CX.FX.mateStyles.topple;
    return f({ g, king, kingEl, p, cx, cy, opts });
  };

  /* =========================================================
     DÉFAITE
     ========================================================= */
  let defeating = false;
  function sadSound(d) {
    try {
      if (d && d.soundUrl) { const au = new Audio(d.soundUrl); au.volume = 0.8; au.play().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      [392, 349.23, 311.13, 261.63, 196].forEach((f, i) => {
        const t0 = ctx.currentTime + i * 0.38;
        const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * 0.94, t0 + 0.7);
        lp.type = 'lowpass'; lp.frequency.value = 900;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.14, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t0 + (i === 4 ? 1.6 : 0.75));
        o.connect(lp); lp.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + 1.8);
      });
      setTimeout(() => ctx.close().catch(() => {}), 4000);
    } catch (e) { /* audio bloqué */ }
  }

  /* opts: { board, userColor } */
  CX.FX.defeat = function (settings, opts) {
    const d = settings.theme.defeat;
    if (!d || !CX.FX.defeatOn(settings) || defeating || celebrating) return;
    defeating = true;
    CX.FX.lastResultAt = Date.now();
    opts = opts || {};
    const W = innerWidth, H = innerHeight;
    const board = opts.board && opts.board.isConnected ? opts.board : null;
    const g = board ? geom(board) : null;
    const lvl = d.intensity || 2, DUR = 4200 + 1000 * lvl;   // normal = 6200 ms comme avant ; discret plus court, maximum plus long
    const cleanup = [];
    if (d.sound) sadSound(d);
    if (CX.FX.extraDefeat) CX.FX.extraDefeat(settings, W, H, DUR);

    if (d.vignette) {
      const v = mk(`inset:0;background:radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 25%,rgba(10,0,0,.75) 100%);-webkit-backdrop-filter:grayscale(.85) brightness(.62) contrast(1.05);backdrop-filter:grayscale(.85) brightness(.62) contrast(1.05);opacity:0;`);
      anim(v, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], { duration: DUR, fill: 'both' });
      gone(v, DUR + 100);
    }

    if (board && d.cracks) {
      let kp = { left: g.r.left + g.r.width / 2 - g.sq / 2, top: g.r.top + g.r.height / 2 - g.sq / 2 };
      for (const el of board.querySelectorAll('.piece')) { const i = parsePiece(el); if (i && i.type === (opts.userColor || 'w') + 'k') { kp = g.pos(i.x, i.y); break; } }
      cracks(kp.left + g.sq / 2, kp.top + g.sq / 2, g.r.width * 0.55, 11, '#0b0b0b', 250);
      ring(kp.left + g.sq / 2, kp.top + g.sq / 2, g.sq * 1.4, 250, 'rgba(0,0,0,.7)');
    }

    if (d.ashes) {
      const cv = document.createElement('canvas');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.cssText = 'position:absolute;left:0;top:0;width:100vw;height:100vh;';
      const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
      layer().appendChild(cv); cleanup.push(cv);
      const ps = [];
      const t0 = performance.now(); let last = t0, raf;
      const frame = (now) => {
        const t = now - t0, dt = Math.min(0.04, (now - last) / 1000); last = now;
        ctx.clearRect(0, 0, W, H);
        if (t < DUR - 2200 && Math.random() < 0.9) {
          for (let i = 0, nA = { 1: 1, 2: 2, 3: 4 }[lvl] || 2; i < nA; i++) ps.push({ x: rand(-50, W + 50), y: -10, vy: rand(40, 110), vx: rand(-30, 10), r: rand(1.2, 3.6), a: rand(0.35, 0.8), ph: rand(0, 6.3), ember: Math.random() < 0.18 });
        }
        for (let i = ps.length - 1; i >= 0; i--) {
          const p = ps[i];
          p.ph += dt * 2; p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.ph) * 22) * dt;
          if (p.y > H + 10) { ps.splice(i, 1); continue; }
          ctx.globalAlpha = p.a * Math.min(1, (t < 600 ? t / 600 : 1));
          ctx.fillStyle = p.ember ? '#b8362a' : '#8d8d8d';
          if (p.ember) { ctx.shadowColor = '#ff4a30'; ctx.shadowBlur = 8; } else ctx.shadowBlur = 0;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.3); ctx.fill();
        }
        if (t < DUR) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      cleanup.push({ remove() { cancelAnimationFrame(raf); } });
    }
    setTimeout(() => { cleanup.forEach((n) => n.remove()); defeating = false; }, DUR + 300);
  };

  CX.FX.captureStyles = { slice: captureSlice, shatter: captureShatter, burst: captureBurst };
  CX.FX.k = { dangerGlow, edgeFlash, tremble, bolt, mk, anim, gone, sparks, ring, geom, parsePiece, bgOf, E, rand, pick, clamp, layer, pieceDiv, captureSlice, captureShatter, captureBurst };
  CX.FX.celebrationOn = (st) => { const c = st.theme.celebration; return !!(c.confetti || c.fireworks || c.goldRain || c.rays || c.shockwave || c.balloons || c.aurora || c.disco || c.petals || c.sparkle || c.soundEnabled); };
  CX.FX.defeatOn = (st) => { const d = st.theme.defeat; return !!(d.vignette || d.ashes || d.cracks || d.rain || d.fog || d.ink || d.glitch || d.storm || d.sound); };
  CX.FX.isCelebrating = () => celebrating;
  CX.FX.parsePiece = parsePiece;
  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
