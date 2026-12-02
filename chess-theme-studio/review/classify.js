/* Move classification "chess.com style": expected points, brilliant, great, missed chance, book…
   Pure module (no DOM): works in the review page and in Node (tests).
   Input: moves in SAN + evaluations (White's point of view, { cp } or { mate }) from Lichess (or the local engine).
   Output: each move's class, both sides' accuracy, counters. */
(function (root) {
  'use strict';
  const R = (root.CXReview = root.CXReview || {});
  const Chess = () => root.ChessLib.Chess;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const K = 0.002; // cp -> win probability curve, calibrated on games analysed by chess.com (flatter than Lichess's, 0.00368)

  /* display order + colour of each class (colours close to chess.com's) */
  R.CLASSES = ['superBrilliant', 'brilliant', 'great', 'book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder', 'forced'];
  R.COLORS = { superBrilliant: '#f2b705', brilliant: '#1baca6', great: '#5c8bb0', best: '#81b64c', excellent: '#81b64c', good: '#95b776', book: '#a88865', inaccuracy: '#f7c631', mistake: '#ffa459', miss: '#ff7769', blunder: '#fa412d', forced: '#9e9e9e' };
  /* expected-points loss thresholds (0 to 1): under "best" = engine move (evaluation noise margin) */
  R.THRESH = { best: 0.004, excellent: 0.02, good: 0.05, inaccuracy: 0.10, mistake: 0.20 };
  R.DEFAULTS = { superBrilliant: false, mateMax: 12 };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const isMate = (e) => e && e.mate != null && e.mate !== 0;

  /* expected points (0..1) for `color` from an evaluation seen from White */
  R.ep = function (e, color) {
    let w;
    if (isMate(e)) w = e.mate > 0 ? 1 : 0;
    else w = 1 / (1 + Math.exp(-K * clamp(e && e.cp != null ? e.cp : 0, -1500, 1500)));
    return color === 'w' ? w : 1 - w;
  };

  /* ------------------------------------------------------------------ material + sacrifice */
  function balance(c, color) {
    let s = 0;
    const b = c.board();
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const p = b[r][f]; if (p) s += (p.color === color ? 1 : -1) * VAL[p.type]; }
    return s;
  }
  /* quiescence search (captures only), negamax: score = material balance of the side to move */
  function qs(c, alpha, beta, depth) {
    const inCheck = c.isCheck();
    let best;
    if (!inCheck) { best = balance(c, c.turn()); if (best >= beta) return best; if (best > alpha) alpha = best; } else best = -100;
    if (depth <= 0) return inCheck ? balance(c, c.turn()) : best;
    let mv = c.moves({ verbose: true });
    if (inCheck) { if (!mv.length) return -100; } else mv = mv.filter((m) => m.captured || m.promotion);
    mv.sort((a, b) => (VAL[b.captured || 'p'] - VAL[b.piece] / 10) - (VAL[a.captured || 'p'] - VAL[a.piece] / 10));
    for (const m of mv) {
      c.move({ from: m.from, to: m.to, promotion: m.promotion });
      const sc = -qs(c, -beta, -alpha, depth - 1);
      c.undo();
      if (sc > best) best = sc;
      if (sc > alpha) alpha = sc;
      if (alpha >= beta) break;
    }
    return best;
  }
  /* material lost (net) because of the move, once the exchanges are over: negative = sacrifice. null if the move is invalid.
     Cached: the review reclassifies the game at each batch of engine computations, but the positions do not change. */
  const SAC = new Map();
  R.sacrificeNet = function (fen, uci) {
    const key = fen + ' ' + uci;
    if (!SAC.has(key)) { if (SAC.size > 20000) SAC.clear(); SAC.set(key, sacrificeNet(fen, uci)); }
    return SAC.get(key);
  };
  function sacrificeNet(fen, uci) {
    const C = Chess(), c = new C(fen), us = c.turn();
    const before = balance(c, us), inCheck = c.isCheck();
    let mv;
    try { mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { return null; }
    if (!mv) return null;
    if (c.isCheckmate()) return 0;
    const after = -qs(c, -99, 99, 6);
    c.undo();
    if (after - before > -2) return after - before; // nothing given away: no need to measure the threat
    let threat = 0; // material that was going to be lost anyway (piece already hanging): it is not a sacrifice
    if (!inCheck) {
      try {
        const p = fen.split(' '); p[1] = us === 'w' ? 'b' : 'w'; p[3] = '-';
        const c0 = new C(p.join(' '));
        threat = Math.max(0, before - (-qs(c0, -99, 99, 6)));
      } catch (e) { threat = 0; }
    } else {
      // in check, you cannot "pass" to measure the threat: compare with the parry that keeps the most material.
      // Without it, parrying the check while leaving an already attacked piece passed for a sacrifice (and so for a brilliant move).
      let keep = -100;
      for (const m of c.moves({ verbose: true })) {
        c.move({ from: m.from, to: m.to, promotion: m.promotion });
        const a = c.isCheckmate() ? before : -qs(c, -99, 99, 6);
        c.undo();
        if (a > keep) keep = a;
      }
      threat = Math.max(0, before - keep);
    }
    return after - before + threat;
  }

  /* ------------------------------------------------------------------ clean evaluations */
  /* analysis = the Lichess API "analysis" array ({eval}|{mate}, White's view, after each move) -> evals[0..n] */
  R.evalsFromLichess = function (analysis, n) {
    const ev = [{ cp: 15 }];
    let last = { cp: 15 };
    for (let i = 0; i < n; i++) {
      const a = analysis && analysis[i];
      if (a && (a.mate != null || a.eval != null)) last = a.mate != null ? { mate: a.mate } : { cp: a.eval };
      ev.push(Object.assign({}, last));
    }
    return ev;
  };
  R.bestFromLichess = function (analysis, n) { // "best" = best move of the position BEFORE move i (given by Lichess for mistakes)
    const out = [];
    for (let i = 0; i < n; i++) { const a = analysis && analysis[i]; out.push(a && a.best ? a.best : null); }
    return out;
  };

  /* ------------------------------------------------------------------ opening according to chess.com */
  /* chess.com names a game's opening with an address, …/openings/Queens-Pawn-Opening-Accelerated-London-System-2...e6-3.e3:
     the name, then the moves played next as long as they stay in its book. The last cited move (3.e3 = 5th ply) is the end of
     the theory, exactly the "Book" moves of its review. Without a cited move, the end of the theory is unknown (0). */
  R.openingOf = function (url) {
    const m = /\/openings\/([^/?#]+)/.exec(url || '');
    if (!m) return null;
    let slug; try { slug = decodeURIComponent(m[1]); } catch (e) { return null; }
    const k = slug.search(/(?:^|-|\.\.\.)\d+\./);
    let ply = 0;
    if (k >= 0) slug.slice(k).replace(/^(?:-|\.\.\.)/, '').replace(/O-O-O/g, 'OOO').replace(/O-O/g, 'OO').split('-').forEach((t) => { const d = /^(\d+)\.(\.\.)?/.exec(t); ply = d ? 2 * +d[1] - (d[2] ? 0 : 1) : ply + 1; });
    const name = (k >= 0 ? slug.slice(0, k) : slug).replace(/-/g, ' ').replace(/\b(Queen|King|Petrov|Alekhine|Bishop|Owen|Bird)s\b/g, "$1's").trim();
    return name || ply ? { name, ply } : null;
  };

  /* class of a move from its loss, with the classification rule (no brilliant, great or miss): free exploration */
  R.classOfLoss = function (loss, isBest) {
    const TH = R.THRESH;
    if (isBest) return 'best';
    return loss <= TH.excellent ? 'excellent' : loss <= TH.good ? 'good' : loss <= TH.inaccuracy ? 'inaccuracy' : loss <= TH.mistake ? 'mistake' : 'blunder';
  };

  /* ------------------------------------------------------------------ accuracy */
  /* chess.com's formula is not public: this one approximates it, tuned on 36 games (72 sides, from 600 to 3400 Elo).
     Average gap with chess.com: under 3 points (Lichess's formula: nearly 7, and more than 10 under 1000 Elo). */
  function accuracyOf(color, moves) {
    const own = moves.filter((m) => m.color === color);
    if (!own.length) return null;
    const mean = own.reduce((t, m) => t + Math.min(30, m.loss * 100), 0) / own.length; // a single catastrophic move does not count more than 30%
    return +(100 * Math.exp(-0.105 * mean)).toFixed(1);
  }

  /* ------------------------------------------------------------------ classification */
  /* input: { sans[], evals[] (n+1), bookPly?, bookExact?, bestUcis?[], eng?: { [ply]: { lines: [{uci, ep}] } } }   opt: { superBrilliant, mateMax } */
  R.classify = function (input, opt) {
    const C = Chess(), o = Object.assign({}, R.DEFAULTS, opt), TH = R.THRESH;
    const n = input.sans.length, c = new C(), moves = [];
    for (let i = 0; i < n; i++) {
      const fenBefore = c.fen(), color = c.turn(), legal = c.moves().length;
      const mv = c.move(input.sans[i]);
      if (!mv) throw new Error('coup illégal : ' + input.sans[i]);
      moves.push({ ply: i, color, san: mv.san, uci: mv.from + mv.to + (mv.promotion || ''), from: mv.from, to: mv.to, piece: mv.piece, captured: mv.captured || null, check: /[+#]/.test(mv.san), mate: mv.san.endsWith('#'), fenBefore, fenAfter: c.fen(), legal });
    }
    const ev = input.evals.slice(0, n + 1);
    while (ev.length < n + 1) ev.push(ev[ev.length - 1] || { cp: 0 });
    if (n) { // final position: mate or stalemate known for sure
      if (c.isCheckmate()) ev[n] = { mate: moves[n - 1].color === 'w' ? 1 : -1, terminal: true };
      else if (c.isStalemate() || c.isDraw()) ev[n] = { cp: 0, terminal: true };
    }
    // 1st pass: expected-points losses. When the local engine evaluated the best move AND the played move in the same search
    // (eng[i].lines + eng[i].played), the loss is read directly: no comparison between two computations (position before / after)
    // that do not see as far. Fairer (average gap with chess.com's accuracy: 2.36 points against 2.42 over 36 games)
    // and it is the same computation as "retry" and exploration: the same move gets the same verdict everywhere.
    moves.forEach((m, i) => {
      m.epBefore = R.ep(ev[i], m.color); m.epAfter = R.ep(ev[i + 1], m.color);
      const e = input.eng && input.eng[i], top = e && e.lines && e.lines[0];
      const pl = top && (e.lines.find((l) => l.uci === m.uci) || (e.played && e.played.uci === m.uci ? e.played : null));
      if (pl) { m.epBefore = top.ep; m.epAfter = pl.ep; m.same = true; m.depth = e.depth || null; }
      m.loss = Math.max(0, m.epBefore - m.epAfter); m.evalBefore = ev[i]; m.evalAfter = ev[i + 1];
    });
    const mateFor = (e, color) => (isMate(e) && (e.mate > 0) === (color === 'w') ? Math.abs(e.mate) : null);
    const epOf = (cp) => R.ep({ cp }, 'w'), WON = epOf(600), BETTER = epOf(110), HOLDS = epOf(-50); // thresholds in centipawns, independent of the curve
    // end of theory given by chess.com (bookExact): already exact. Lichess's only names known positions: the next 2 moves, if good, stay theory
    const bookEnd = input.bookPly ? input.bookPly + (input.bookExact ? 0 : 2) : 0;
    // 2nd pass: classes
    moves.forEach((m, i) => {
      const prev = i > 0 ? moves[i - 1] : null, loss = m.loss, eng = input.eng && input.eng[i];
      const engBest = eng && eng.lines && eng.lines[0] ? eng.lines[0].uci : null;
      const known = (m.same && engBest) || (input.bestUcis && input.bestUcis[i]) || engBest || null; // same search: its best move
      m.bestUci = known && known !== m.uci ? known : null;
      let cls;
      if (known === m.uci) cls = 'best';
      else if (loss <= TH.best) cls = known ? 'excellent' : 'best';
      else if (loss <= TH.excellent) cls = 'excellent';
      else if (loss <= TH.good) cls = 'good';
      else if (loss <= TH.inaccuracy) cls = 'inaccuracy';
      else if (loss <= TH.mistake) cls = 'mistake';
      else cls = 'blunder';
      const good = loss <= TH.excellent;
      m.sacNet = null;
      if (m.legal === 1) cls = 'forced';
      else if (i < (input.bookPly || 0) || (i < bookEnd && loss <= TH.excellent)) cls = 'book';
      else if (m.mate) cls = 'best';
      else {
        // brilliant: real material sacrifice + (near) perfect move + not already winning / not losing afterwards
        if (loss <= 0.03) m.sacNet = R.sacrificeNet(m.fenBefore, m.uci);
        const sac = m.sacNet != null && m.sacNet <= -2;
        const mateAfter = mateFor(ev[i + 1], m.color), mateBefore = mateFor(ev[i], m.color);
        if (sac && good && m.epAfter >= HOLDS && m.epBefore <= WON) cls = 'brilliant';
        // super brilliant: the sacrifice leads to a FORCED MATE and is necessary. A plain mate never is one: mating right away = "best" (see above), and without a sacrifice neither.
        const alt = eng && eng.lines ? eng.lines.find((l) => l.uci !== m.uci) : null;
        const altMate = alt && alt.mate != null && (alt.mate > 0) === (m.color === 'w') ? Math.abs(alt.mate) : null;
        const needed = altMate == null || altMate > mateAfter + 1; // if another move mates just as fast, sacrificing was not required
        if (o.superBrilliant && sac && good && needed && mateAfter != null && mateAfter <= o.mateMax && !(mateBefore != null && mateAfter > mateBefore + 2)) { cls = 'superBrilliant'; m.mateIn = mateAfter + 1; }
        if (cls !== 'brilliant' && cls !== 'superBrilliant') {
          // great: only good move (the 2nd best clearly loses), checked by the local engine
          if (eng && eng.lines && eng.lines.length >= 2) {
            const a = eng.lines[0], b = eng.lines[1], recap = prev && prev.captured && m.captured && prev.to === m.to;
            if (a.uci === m.uci && a.ep - b.ep >= 0.065 && a.ep >= epOf(-470) && !recap && !(a.ep >= epOf(945) && b.ep >= epOf(600))) { cls = 'great'; m.gap = a.ep - b.ep; }
          }
          // miss: the opponent just went wrong (their last move, or the one before if the advantage was not thrown away yet) and the move lets the chance go, whatever its size
          const chance = (prev && prev.loss >= TH.good) || (i >= 3 && moves[i - 3].loss >= TH.good && moves[i - 2].loss < TH.good);
          // or a forced mate is lost or clearly delayed
          const lostMate = mateBefore != null && (mateAfter == null || mateAfter - (mateBefore - 1) >= 2);
          if (cls !== 'great' && ((chance && m.epBefore >= BETTER && loss >= TH.good && m.epAfter < WON) || lostMate)) cls = 'miss';
        }
      }
      m.cls = cls;
    });
    const summary = { w: {}, b: {} };
    R.CLASSES.forEach((k) => { summary.w[k] = 0; summary.b[k] = 0; });
    moves.forEach((m) => { summary[m.color][m.cls]++; });
    return { moves, evals: ev, summary, accuracy: { w: accuracyOf('w', moves), b: accuracyOf('b', moves) } };
  };

  /* positions to check with the local engine (2 lines): the critical moments first (great moves, sacrifices), then all the others to know whether the played move really was the best */
  R.engineCandidates = function (res, input, max) {
    const out = [];
    res.moves.forEach((m, i) => {
      if (m.legal === 1 || m.mate || m.cls === 'book') return;
      if (m.cls === 'superBrilliant') { out.push({ i, score: 9 }); return; } // checks that the sacrifice really was necessary
      if (m.cls === 'brilliant' || m.loss > 0.03 || m.epBefore < R.ep({ cp: -470 }, 'w') || m.epBefore > R.ep({ cp: 945 }, 'w')) { out.push({ i, score: 0 }); return; }
      const prev = i > 0 ? res.moves[i - 1] : null;
      let score = 0;
      if (prev && prev.loss >= 0.08) score += 3;           // a mistake must be punished
      if (m.captured || m.check) score += 2;               // tactical moment
      if (m.epBefore <= 0.5) score += 1;                   // "only move" defence
      out.push({ i, score });
    });
    out.sort((a, b) => b.score - a.score || a.i - b.i);
    return out.slice(0, max || 400).map((x) => x.i);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})(typeof globalThis !== 'undefined' ? globalThis : this);
