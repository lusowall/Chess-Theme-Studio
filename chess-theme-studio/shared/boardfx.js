/* Suivi d'un plateau chess.com (ou de la maquette de la page d'options) :
   détecte coups / prises / échecs / mats à partir du DOM et déclenche les effets de fx.js. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const { mk, anim, gone, sparks, ring, geom, parsePiece, bgOf, E, pieceDiv, captureSlice, captureShatter, captureBurst } = CX.FX.k;

  /* style effectif pour un type de pièce ('p','n','b','r','q','k') : réglage par pièce si activé, sinon réglage global */
  function styleFor(a, letter, kind) {
    const base = kind === 'move' ? a.moveStyle : a.captureStyle;
    const pp = a.perPiece;
    if (!pp || !pp.enabled || !pp[letter]) return base;
    const v = pp[letter][kind];
    return !v || v === 'inherit' ? base : v;
  }
  CX.FX.styleFor = styleFor;

  /* l'extension ne surveille un plateau que si au moins un effet est choisi (par défaut : aucun => aucun travail) */
  function needsWork(s) {
    const a = s.theme.animation, pp = a.perPiece;
    const per = pp.enabled && ['p', 'n', 'b', 'r', 'q', 'k'].some((l) => ['move', 'capture'].some((k) => !['inherit', 'none'].includes(pp[l][k])));
    return a.moveStyle !== 'none' || a.captureStyle !== 'none' || a.check.style !== 'none' || a.mate.style !== 'none' || a.mate.winnerJump || a.mate.loserSlump || per ||
      CX.FX.celebrationOn(s) || CX.FX.defeatOn(s);
  }
  CX.FX.needsWork = needsWork;

  const ARRIVE_WINDOW = 1200; // un déplacement et la disparition de la pièce prise peuvent arriver dans des lots de mutations différents
  const PENDING_WINDOW = 1000;

  class BoardFX {
    constructor(board, getSettings, hooks) {
      this.board = board;
      this.getSettings = getSettings;
      this.hooks = hooks || {};
      this.pieces = new Map();
      this.arrivals = [];
      this.pending = [];
      this.dupSeen = new WeakSet();
      this.kingAnim = null;
      this.timer = null;
      this.drag = null;
      this.dragEnd = null;
      this.mo = null;
      if (!(this.hooks.force || needsWork(getSettings()))) return; // rien à faire : aucun observateur, aucun écouteur
      this.snapshot();
      this.mo = new MutationObserver(() => this.onMutations());
      this.mo.observe(board, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

      board.addEventListener('pointerdown', (e) => {
        const p = e.target.closest && e.target.closest('.piece');
        const info = p && this.pieces.get(p);
        this.drag = p && info ? { from: { x: info.x, y: info.y }, sx: e.clientX, sy: e.clientY, moved: false } : null;
      }, true);
      this._move = (e) => { if (this.drag && !this.drag.moved && Math.hypot(e.clientX - this.drag.sx, e.clientY - this.drag.sy) > 8) this.drag.moved = true; };
      this._up = () => { if (this.drag) { this.dragEnd = { from: this.drag.from, moved: this.drag.moved, t: performance.now() }; this.drag = null; } };
      window.addEventListener('pointermove', this._move, true);
      window.addEventListener('pointerup', this._up, true);
    }

    destroy() {
      if (!this.mo) return;
      this.mo.disconnect();
      clearTimeout(this.timer);
      window.removeEventListener('pointermove', this._move, true);
      window.removeEventListener('pointerup', this._up, true);
    }

    read() {
      const cur = new Map();
      this.board.querySelectorAll('.piece').forEach((el) => {
        const info = parsePiece(el);
        if (!info) return;
        const old = this.pieces.get(el);
        if (old && old.type === info.type && old.img) info.img = old.img;
        else info.img = getComputedStyle(el).backgroundImage;
        cur.set(el, info);
      });
      return cur;
    }
    snapshot() { this.pieces = this.read(); }

    clearKingAnim() { if (this.kingAnim) { try { this.kingAnim.cancel(); } catch (e) { /* ignore */ } this.kingAnim = null; } }

    onMutations() {
      const s = this.getSettings();
      const a = s.theme.animation;
      if (!this.hooks.force && !needsWork(s)) return;
      const cur = this.read();
      const prev = this.pieces;
      this.pieces = cur;
      const now = performance.now();
      this.arrivals = this.arrivals.filter((r) => now - r.t < ARRIVE_WINDOW);
      this.pending = this.pending.filter((r) => now - r.t < PENDING_WINDOW);

      let moved = [], goneP = [], fresh = [];
      for (const [el, i] of cur) {
        const p = prev.get(el);
        if (!p) fresh.push({ el, info: i });
        else if (p.x !== i.x || p.y !== i.y) moved.push({ el, from: p, to: i });
      }
      for (const [el, p] of prev) if (!cur.has(el)) goneP.push(p);

      // éléments recréés par le site : on relie "disparu" et "nouveau" de même type
      for (const f of fresh.slice()) {
        let best = -1, bd = 1e9;
        goneP.forEach((g, gi) => {
          if (g.type !== f.info.type || (g.x === f.info.x && g.y === f.info.y)) return;
          const d = Math.abs(g.x - f.info.x) + Math.abs(g.y - f.info.y);
          if (d < bd) { bd = d; best = gi; }
        });
        if (best >= 0 && moved.length < 3) {
          moved.push({ el: f.el, from: goneP[best], to: f.info });
          goneP.splice(best, 1);
          fresh.splice(fresh.indexOf(f), 1);
        }
      }

      // la pièce prise est restée dans le DOM (masquée/en fondu) : deux éléments sur la même case
      const bySq = new Map();
      for (const [el, i] of cur) { const k = i.x + ',' + i.y; if (!bySq.has(k)) bySq.set(k, []); bySq.get(k).push(el); }
      const movedEls = new Set(moved.map((m) => m.el));
      for (const els of bySq.values()) {
        if (els.length < 2) continue;
        const winner = els.find((e) => movedEls.has(e)) || els.find((e) => this.arrivals.some((r) => r.el === e));
        if (!winner) continue;
        els.forEach((e) => {
          if (e !== winner && prev.has(e) && !this.dupSeen.has(e)) {
            this.dupSeen.add(e);
            goneP.push(Object.assign({}, cur.get(e))); // on ne touche JAMAIS à l'élément du site (risque de faire disparaître une pièce)
          }
        });
      }

      if (!moved.length && !goneP.length) { this.resolveCaptures(a, s); return; }
      this.clearKingAnim();
      if (moved.length > 2 || moved.length + goneP.length > 4) { this.arrivals = []; this.pending = []; return; } // saut de position / nouvelle partie

      const g = geom(this.board);
      if (!g.sq) return;
      const wasDrag = this.dragEnd && this.dragEnd.moved && now - this.dragEnd.t < 900;
      let travel = 0;
      moved.forEach((m) => {
        const dragged = wasDrag && m.from.x === this.dragEnd.from.x && m.from.y === this.dragEnd.from.y;
        const main = this.animateMove(m, g, a, s, dragged, goneP.length > 0);
        travel = Math.max(travel, main);
        this.arrivals.push({ el: m.el, x: m.to.x, y: m.to.y, fx: m.from.x, fy: m.from.y, type: m.to.type, t: now, main, endAt: now + main });
      });
      goneP.forEach((p) => this.pending.push({ p, t: now }));
      this.dragEnd = null;
      this.resolveCaptures(a, s);

      if (moved.length) this.scheduleAnalysis(moved[0].to.type[0], travel + 60);
    }

    /* relie les pièces disparues aux arrivées récentes (même case, ou prise en passant) */
    resolveCaptures(a, s) {
      if (!this.pending.length || !this.arrivals.length) return;
      const g = geom(this.board);
      this.pending = this.pending.filter(({ p }) => {
        const hit = this.arrivals.find((r) => r.type[0] !== p.type[0] &&
          ((r.x === p.x && r.y === p.y) || (r.type[1] === 'p' && p.type[1] === 'p' && r.x === p.x && r.fy === p.y && r.fx !== r.x)));
        if (!hit) return true;
        const delay = Math.max(0, hit.endAt - hit.main * 0.12 - performance.now());
        this.animateCapture(p, g, a, s, delay, hit.type[1]);
        return false;
      });
    }

    animateMove(m, g, a, s, dragged, isCapture) {
      const from = g.pos(m.from.x, m.from.y), to = g.pos(m.to.x, m.to.y);
      const dx = from.left - to.left, dy = from.top - to.top;
      const dist = Math.hypot(dx, dy) / g.sq;
      const sty = styleFor(a, m.to.type[1], 'move');
      if (sty === 'none') return 0;
      const isKnight = m.to.type[1] === 'n';
      let main = 0;

      if (!dragged && dist > 0.01) {
        const custom = CX.FX.moveStyles && CX.FX.moveStyles[sty];
        if (custom) {
          main = custom({ el: m.el, dx, dy, dist, sq: g.sq, a, from, to, bg: bgOf(m.to, s), board: this.board }).main;
        } else {
          main = sty === 'snap' ? a.durationMs * 0.45 : a.durationMs * (0.75 + 0.1 * Math.min(dist, 6));
          const ease = sty === 'spring' ? E.outBack : sty === 'snap' ? E.outCubic : E.inOutCubic;
          const lift = sty === 'arc' ? g.sq * (isKnight ? 0.6 : 0.3) : sty === 'glide' ? g.sq * 0.06 : 0;
          const grow = sty === 'arc' ? 0.22 : sty === 'glide' ? 0.08 : sty === 'spring' ? 0.12 : 0;
          const squash = a.landingPulse && sty !== 'snap' ? 150 : 0;
          const total = main + squash;
          const N = 22, fr = [];
          for (let i = 0; i <= N; i++) {
            const t = i / N, p = ease(t);
            const x = dx * (1 - p), y = dy * (1 - p) - lift * Math.sin(Math.PI * t);
            const sc = 1 + grow * Math.sin(Math.PI * t);
            fr.push({ transform: `translate(${x}px,${y}px) scale(${sc},${sc})`, zIndex: '70', offset: (t * main) / total });
          }
          if (squash) {
            [[0.35, 1.1, 0.9], [0.7, 0.97, 1.04], [1, 1, 1]].forEach(([u, sx, sy]) =>
              fr.push({ transform: `translate(0px,${(1 - sy) * g.sq * 0.5}px) scale(${sx},${sy})`, zIndex: '70', offset: (main + squash * u) / total }));
          }
          anim(m.el, fr, { duration: total, easing: 'linear', composite: 'add' });

          if (a.trail && dist > 0.6 && sty !== 'snap') {
            const bg = bgOf(m.to, s);
            for (let k = 1; k <= 3; k++) {
              const gh = pieceDiv(to.left, to.top, g.sq, bg, `opacity:0;filter:drop-shadow(0 0 6px rgba(255,255,255,.7)) blur(${k * 0.4}px);`);
              const f2 = fr.slice(0, N + 1).map((f) => ({ transform: f.transform.replace(/scale\([^)]*\)/, 'scale(1,1)'), opacity: 0.38 / k, offset: f.offset }));
              f2.push({ transform: 'translate(0px,0px) scale(1,1)', opacity: 0, offset: 1 });
              anim(gh, f2, { duration: total + 140, delay: k * 38, easing: 'linear', fill: 'forwards' });
              gone(gh, total + 140 + k * 38 + 80);
            }
          }
        }
      }

      if (a.landingPulse) {
        const cx = to.left + g.sq / 2, cy = to.top + g.sq * 0.85;
        const d = dragged ? 0 : main;
        ring(cx, cy, g.sq * 0.9, d, 'rgba(255,255,255,.55)');
        if (!isCapture) sparks(cx, cy, 5, { angle: -Math.PI / 2, spread: 1.3, speed: g.sq * 0.4, gravity: g.sq * 0.4, delay: d, size: 3, colors: ['#ffffff', '#e8e8e8'] });
      }
      return dragged ? 0 : main;
    }

    animateCapture(p, g, a, s, delay, by) {
      const sty = styleFor(a, by || p.type[1], 'capture'); // réglage par pièce : celui de la pièce qui prend
      if (sty === 'none') return;
      const pos = g.pos(p.x, p.y);
      const bg = bgOf(p, s);
      const fx = (CX.FX.captureStyles || {})[sty] || captureSlice;
      fx(pos.left, pos.top, g.sq, bg, delay);

      const fl = mk(`left:${pos.left}px;top:${pos.top}px;width:${g.sq}px;height:${g.sq}px;background:radial-gradient(circle,rgba(255,80,60,.75),rgba(255,200,80,.0) 70%);opacity:0;`);
      anim(fl, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 520, delay: delay + 80, fill: 'both' });
      gone(fl, delay + 700);
      if (a.captureShake) {
        const k = g.sq * 0.05;
        anim(this.board, [
          { transform: 'translate(0,0)' }, { transform: `translate(${-k}px,${k * 0.6}px)` }, { transform: `translate(${k}px,${-k * 0.6}px)` },
          { transform: `translate(${-k * 0.6}px,0)` }, { transform: 'translate(0,0)' }
        ], { duration: 260, delay: delay + 90, composite: 'add' });
      }
    }

    /* position actuelle { "52": "wp", ... } (sans les doublons masqués) */
    state() {
      const b = {};
      const arrived = new Set(this.arrivals.map((r) => r.el));
      for (const [el, i] of this.read()) {
        if (this.dupSeen.has(el)) continue;
        const k = '' + i.x + i.y;
        if (!b[k] || arrived.has(el)) b[k] = i.type;
      }
      return b;
    }

    scheduleAnalysis(moverColor, delay) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.analyse(moverColor), delay);
    }

    analyse(moverColor) {
      if (!this.board.isConnected) return;
      const s = this.getSettings(), a = s.theme.animation;
      const b = this.state();
      const side = CX.Chess.opp(moverColor); // le camp qui doit jouer
      const st = CX.Chess.status(b, side);
      if (!st.check) return;
      const g = geom(this.board);
      let kingEl = null, kingInfo = null;
      for (const [el, i] of this.pieces) if (i.type === side + 'k' && !this.dupSeen.has(el)) { kingEl = el; kingInfo = i; }

      // échec simple
      if (!st.mate) { if (a.check.style !== 'none') CX.FX.checkFx(g, st.king, kingEl, a.check.style, this.board); return; }

      // échec et mat : animation du mat (roi + pièces), jouée que ce soit moi ou l'adversaire qui mate
      if (a.mate.style !== 'none') this.kingAnim = CX.FX.mateFx(g, st.king, kingEl, { board: this.board, style: a.mate.style, bg: kingInfo ? bgOf(kingInfo, s) : '' });
      if (a.mate.winnerJump || a.mate.loserSlump) CX.FX.mateExtras(this.board, g, side, a.mate);

      // victoire / défaite : effets d'écran, seulement si la partie est "en direct" (jamais sur une partie déjà jouée)
      const userColor = g.flipped ? 'b' : 'w';
      const live = this.hooks.live ? this.hooks.live() : true;
      if (!live) return;
      setTimeout(() => {
        if (!this.board.isConnected) return;
        if (this.hooks.onMate) this.hooks.onMate({ matedColor: side, userColor, board: this.board });
        else if (side === userColor) CX.FX.defeat(this.getSettings(), { board: this.board, userColor });
        else CX.FX.celebrate(this.getSettings(), { board: this.board, userColor });
      }, a.mate.style !== 'none' ? 1100 : 250);
    }
  }

  /* ---------- détection / attache aux plateaux de la page ---------- */
  const boards = new Map();
  /* repère les plateaux de la page (appel ponctuel : plus aucun timer permanent) */
  CX.FX.attach = function (getSettings, hooks) {
    const found = new Set(document.querySelectorAll('wc-chess-board, chess-board'));
    found.forEach((b) => { if (!boards.has(b)) boards.set(b, new BoardFX(b, getSettings, hooks)); });
    for (const [b, fx] of boards) if (!found.has(b) || !b.isConnected) { fx.destroy(); boards.delete(b); }
    return boards.size;
  };
  CX.FX.boards = boards;
  CX.FX.BoardFX = BoardFX;

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
