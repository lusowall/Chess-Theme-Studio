/* Cœur de la page Analyse : normalisation des parties, stats d'ouvertures, détection de motifs tactiques, bilan, export/import.
   Fonctions pures (aucun accès au DOM) : utilisables dans la page et dans Node (tests). Dépend de chess.js (global ChessLib). */
(function (root) {
  'use strict';
  const A = (root.CXA = root.CXA || {});
  const Chess = () => root.ChessLib.Chess;

  const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const FILES = 'abcdefgh';
  const sq = (f, r) => FILES[f] + (r + 1);
  const opp = (c) => (c === 'w' ? 'b' : 'w');
  A.MIN_GAMES_VARIANT = 10;

  /* ------------------------------------------------------------------ normalisation des parties */
  const CC_DRAW = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);
  const TC = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', daily: 'long', ultraBullet: 'bullet', classical: 'long', correspondence: 'long' };

  function ccOpening(url) {
    if (!url) return null;
    const slug = String(url).split('/openings/')[1] || String(url).split('/').pop();
    if (!slug) return null;
    const out = [];
    for (const t of slug.split('?')[0].split('-')) { if (/^\d+\.{1,3}/.test(t) || /^\d+$/.test(t)) break; out.push(t); }
    const name = out.join(' ').trim();
    return name || null;
  }

  A.normChessCom = function (g, user) {
    if (!g || g.rules !== 'chess' || !g.white || !g.black) return null;
    const u = String(user).toLowerCase();
    const color = String(g.white.username).toLowerCase() === u ? 'w' : String(g.black.username).toLowerCase() === u ? 'b' : null;
    if (!color) return null;
    const me = color === 'w' ? g.white : g.black, other = color === 'w' ? g.black : g.white;
    let result = 'l';
    if (me.result === 'win') result = 'w'; else if (CC_DRAW.has(me.result) || CC_DRAW.has(other.result)) result = 'd';
    return { id: String(g.url || '').split('/').pop() || String(g.end_time), source: 'chesscom', color, result, opening: ccOpening(g.eco), timeClass: TC[g.time_class] || 'other',
      rating: me.rating, oppRating: other.rating, pgn: g.pgn || null, sans: null, t: (g.end_time || 0) * 1000,
      url: g.url || null, eco: g.eco || null, players: { w: { name: g.white.username, rating: g.white.rating }, b: { name: g.black.username, rating: g.black.rating } } };
  };

  A.normLichess = function (g, user) {
    if (!g || g.variant !== 'standard' || !g.players || /^(aborted|noStart)$/.test(g.status || '')) return null;
    const u = String(user).toLowerCase();
    const wn = g.players.white && g.players.white.user && g.players.white.user.name;
    const bn = g.players.black && g.players.black.user && g.players.black.user.name;
    const color = String(wn).toLowerCase() === u ? 'w' : String(bn).toLowerCase() === u ? 'b' : null;
    if (!color) return null;
    const result = !g.winner ? 'd' : g.winner === (color === 'w' ? 'white' : 'black') ? 'w' : 'l';
    const me = g.players[color === 'w' ? 'white' : 'black'], other = g.players[color === 'w' ? 'black' : 'white'];
    return { id: g.id, source: 'lichess', color, result, opening: g.opening ? g.opening.name : null, timeClass: TC[g.speed] || 'other',
      rating: me.rating, oppRating: other && other.rating, pgn: null, sans: g.moves ? String(g.moves).split(' ').filter(Boolean) : null,
      analysis: Array.isArray(g.analysis) ? g.analysis : null, t: g.lastMoveAt || g.createdAt || 0,
      url: 'https://lichess.org/' + g.id, bookPly: g.opening && g.opening.ply ? g.opening.ply : 0,
      players: { w: { name: wn || '', rating: g.players.white && g.players.white.rating }, b: { name: bn || '', rating: g.players.black && g.players.black.rating } } };
  };

  /* ------------------------------------------------------------------ stats d'ouvertures */
  A.aggregateOpenings = function (games, f) {
    f = f || {};
    const min = f.min == null ? A.MIN_GAMES_VARIANT : f.min;
    const map = new Map();
    let total = 0;
    games.forEach((g) => {
      if (!g || !g.opening) return;
      if (f.color && f.color !== 'all' && g.color !== f.color) return;
      if (f.timeClass && f.timeClass !== 'all' && g.timeClass !== f.timeClass) return;
      total++;
      const r = map.get(g.opening) || { name: g.opening, games: 0, w: 0, d: 0, l: 0 };
      r.games++; r[g.result]++; map.set(g.opening, r);
    });
    const all = [...map.values()];
    const rows = all.filter((r) => r.games >= min).sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))
      .map((r) => Object.assign(r, { wp: +(100 * r.w / r.games).toFixed(1), dp: +(100 * r.d / r.games).toFixed(1), lp: +(100 * r.l / r.games).toFixed(1) }));
    return { rows, hidden: all.length - rows.length, total, min };
  };

  /* ------------------------------------------------------------------ rejouer une partie */
  A.replay = function (g) {
    const C = Chess();
    let sans = g.sans;
    if (!sans && g.pgn) {
      try { const c = new C(); c.loadPgn(g.pgn); sans = c.history(); } catch (e) { return null; }
    }
    if (!sans || sans.length < 8) return null;
    const c = new C(), fens = [c.fen()], ucis = [], out = [];
    for (const s of sans) {
      let m;
      try { m = c.move(s); } catch (e) { return null; }
      if (!m) return null;
      ucis.push(m.from + m.to + (m.promotion || '')); out.push(m.san); fens.push(c.fen());
    }
    return { fens, ucis, sans: out, final: { mate: c.isCheckmate(), stalemate: c.isStalemate(), turn: c.turn() } };
  };

  /* ------------------------------------------------------------------ matériel / phase */
  function material(c) {
    const m = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
    c.board().forEach((row) => row.forEach((p) => { if (p && p.type !== 'k') m[p.color][p.type]++; }));
    return m;
  }
  const nonPawn = (s) => 3 * s.n + 3 * s.b + 5 * s.r + 9 * s.q;
  A.phaseOf = function (fen, ply) {
    const m = material(new (Chess())(fen));
    const tot = nonPawn(m.w) + nonPawn(m.b), queens = m.w.q + m.b.q;
    if (tot <= 24 || (queens === 0 && tot <= 32)) return 'endgame';
    return ply < 20 ? 'opening' : 'middlegame';
  };
  A.endgameType = function (fen) {
    const m = material(new (Chess())(fen)), s = { n: m.w.n + m.b.n, b: m.w.b + m.b.b, r: m.w.r + m.b.r, q: m.w.q + m.b.q };
    if (!s.n && !s.b && !s.r && !s.q) return 'pawn';
    if (s.r && !s.q && !s.n && !s.b) return 'rook';
    if (s.q && !s.r && !s.n && !s.b) return 'queen';
    if (!s.r && !s.q && (s.n || s.b)) return 'minor';
    return 'mixed';
  };

  /* ------------------------------------------------------------------ motifs tactiques */
  const DIRS = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
  DIRS.q = DIRS.r.concat(DIRS.b);
  const val = (p) => (p ? V[p.type] : 0);

  function pinsSkewers(c, color) {
    const found = new Set();
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      const s = sq(f, r), p = c.get(s);
      if (!p || p.color !== color || !DIRS[p.type]) continue;
      for (const [df, dr] of DIRS[p.type]) {
        let x = null, xs = null;
        for (let ff = f + df, rr = r + dr; ff >= 0 && ff < 8 && rr >= 0 && rr < 8; ff += df, rr += dr) {
          const q = c.get(sq(ff, rr));
          if (!q) continue;
          if (q.color === color) break;
          if (!x) { x = q; xs = sq(ff, rr); continue; }
          if (V[q.type] > V[x.type] && V[x.type] >= 3) found.add(`pin:${s}>${xs}>${sq(ff, rr)}`);
          else if (V[x.type] > V[q.type] && V[q.type] >= 3 && V[x.type] >= 5) found.add(`skewer:${s}>${xs}>${sq(ff, rr)}`);
          break;
        }
      }
    }
    return found;
  }

  function gainOfCapture(c, m, mover) {
    // gain matériel net (approx. d'échange) d'une capture
    if (!m.captured) return 0;
    const vt = V[m.captured], va = V[m.piece];
    const defenders = c.attackers(m.to, opp(mover)).length;
    if (!defenders) return vt;
    return vt > va ? vt - va : 0;
  }

  /* motif d'un coup donné (du point de vue de celui qui le joue) : mate | backRankMate | hangingPiece | fork | pin | skewer | tactic | null */
  A.motifOfMove = function (fen, uci) {
    const C = Chess(), c = new C(fen), mover = c.turn();
    const before = pinsSkewers(c, mover);
    let m;
    try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { return null; }
    if (!m) return null;
    if (c.isCheckmate()) {
      const kr = mover === 'w' ? '8' : '1', ks = (() => { for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) { const p = c.get(sq(f, r)); if (p && p.type === 'k' && p.color === opp(mover)) return sq(f, r); } })();
      return ks && ks[1] === kr && (m.piece === 'r' || m.piece === 'q') && m.to[1] === kr ? 'backRankMate' : 'mate';
    }
    // fourchette : la pièce jouée attaque au moins 2 cibles "gagnables" (roi, plus précieuse, ou sans défense)
    const targets = [];
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      const s = sq(f, r), p = c.get(s);
      if (!p || p.color === mover) continue;
      if (!c.attackers(s, mover).includes(m.to)) continue;
      if (p.type === 'k') { targets.push(s); continue; }
      if (V[p.type] < 3) continue;
      if (V[p.type] > V[m.piece] || c.attackers(s, p.color).filter((x) => x !== s).length === 0) targets.push(s);
    }
    const dest = c.attackers(m.to, opp(mover));
    const safe = !dest.length || dest.every((a) => V[c.get(a).type] > V[m.piece]) || c.attackers(m.to, mover).length > 0 && V[m.piece] <= 3 && dest.length === 1 && V[c.get(dest[0]).type] >= V[m.piece];
    if (targets.length >= 2 && safe) return 'fork';
    const now = pinsSkewers(c, mover);
    for (const k of now) if (!before.has(k)) return k.startsWith('pin') ? 'pin' : 'skewer';
    if (m.captured && gainOfCapture(new C(fen), m, mover) >= 2) return 'hangingPiece';
    if (m.captured || c.inCheck()) return 'tactic';
    return null;
  };

  /* meilleur motif "statique" disponible pour celui qui joue dans cette position (sans moteur) */
  const PRIO = { mate: 6, backRankMate: 6, fork: 5, pin: 4, skewer: 4, hangingPiece: 3, tactic: 1 };
  A.staticBestMotif = function (fen) {
    const c = new (Chess())(fen);
    let best = null, bp = 0;
    c.moves({ verbose: true }).forEach((m) => {
      const mo = A.motifOfMove(fen, m.from + m.to + (m.promotion || ''));
      if (mo && PRIO[mo] > bp) { bp = PRIO[mo]; best = mo; }
    });
    return best === 'tactic' ? null : best;
  };

  /* ------------------------------------------------------------------ évaluations */
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const cpOf = (e) => (!e ? 0 : e.mate != null && e.mate !== 0 ? (e.mate > 0 ? 1000 : -1000) : clamp(e.cp || 0, -1000, 1000));
  A.cpOf = cpOf;
  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  A.winPct = winPct;
  /* même précision que la page de revue (réglée pour coller à chess.com) : voir review/classify.js */
  const accWin = (e) => (e && e.mate != null && e.mate !== 0 ? (e.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.002 * clamp(e && e.cp != null ? e.cp : 0, -1500, 1500))));

  const TACTICS = ['fork', 'pin', 'skewer', 'hangingPiece', 'mate', 'backRankMate'];
  A.TACTICS = TACTICS;

  /* Note une partie à partir de ses évaluations : evals[i] = { cp, mate, best } (point de vue des Blancs) pour la position AVANT le coup i. */
  A.scoreGame = function (g, rp, evals) {
    const C = Chess(), n = rp.ucis.length, s = g.color === 'w' ? 1 : -1;
    const phases = { opening: { moves: 0, inacc: 0, mist: 0, blund: 0, loss: 0 }, middlegame: { moves: 0, inacc: 0, mist: 0, blund: 0, loss: 0 }, endgame: { moves: 0, inacc: 0, mist: 0, blund: 0, loss: 0 } };
    const moments = [];
    let accSum = 0, accN = 0, lossSum = 0, lossN = 0, eg = null;
    for (let i = 0; i < n; i++) {
      const ph = A.phaseOf(rp.fens[i], i);
      if (ph === 'endgame' && !eg) eg = { ply: i, type: A.endgameType(rp.fens[i]), adv: s * cpOf(evals[i]) };
      if ((i % 2 === 0) !== (g.color === 'w')) continue;
      const before = s * cpOf(evals[i]), after = s * cpOf(evals[i + 1]);
      const loss = clamp(before - after, 0, 1000);
      const wb = winPct(before), wa = winPct(after), d = wb - wa;
      accSum += Math.min(30, Math.max(0, s * (accWin(evals[i]) - accWin(evals[i + 1])))); accN++; lossSum += loss; lossN++;
      const P = phases[ph]; P.moves++; P.loss += loss;
      if (before < -600 || (before > 600 && after > 400)) continue; // partie déjà décidée : on ne juge pas
      const kind = d >= 30 ? 'blund' : d >= 20 ? 'mist' : d >= 10 ? 'inacc' : null;
      if (!kind) continue;
      P[kind]++;
      if (kind === 'inacc') continue;
      // motif : coup raté (meilleur coup = tactique) ou tactique offerte (meilleure réponse adverse = tactique)
      let motif = null, how = null;
      const ev0 = evals[i], ev1 = evals[i + 1];
      const mateAgainst = ev1 && ev1.mate != null && ev1.mate !== 0 && s * ev1.mate < 0;
      const mateFor = ev0 && ev0.mate != null && ev0.mate !== 0 && s * ev0.mate > 0;
      let m2 = null, m1 = null;
      try {
        if (mateAgainst) m2 = Math.abs(ev1.mate) === 1 && ev1.best ? A.motifOfMove(rp.fens[i + 1], ev1.best) : 'mate';
        else m2 = ev1 && ev1.best ? A.motifOfMove(rp.fens[i + 1], ev1.best) : A.staticBestMotif(rp.fens[i + 1]);
        if (mateFor) m1 = Math.abs(ev0.mate) === 1 && ev0.best ? A.motifOfMove(rp.fens[i], ev0.best) : 'mate';
        else if (ev0 && ev0.best && ev0.best !== rp.ucis[i]) m1 = A.motifOfMove(rp.fens[i], ev0.best);
      } catch (e) { /* position exotique : on ignore le motif */ }
      if (m2 && m2 !== 'tactic') { motif = m2; how = 'allowed'; }
      else if (m1 && m1 !== 'tactic') { motif = m1; how = 'missed'; }
      let bestSan = null;
      if (ev0 && ev0.best && ev0.best !== rp.ucis[i]) { try { const cc = new C(rp.fens[i]); bestSan = cc.move({ from: ev0.best.slice(0, 2), to: ev0.best.slice(2, 4), promotion: ev0.best[4] }).san; } catch (e) { /* ignore */ } }
      moments.push({ ply: i, no: Math.floor(i / 2) + 1, san: rp.sans[i], uci: rp.ucis[i], best: bestSan, bestUci: bestSan ? ev0.best : null, kind, phase: ph, loss: Math.round(loss), motif, how, fen: rp.fens[i] });
    }
    let egInfo = null;
    if (eg) egInfo = { type: eg.type, adv: Math.round(eg.adv), unconverted: eg.adv >= 300 && g.result !== 'w', saved: eg.adv <= -300 && g.result !== 'l' };
    const e20 = evals[Math.min(20, n)];
    return { id: g.id, source: g.source, color: g.color, result: g.result, opening: g.opening || null, timeClass: g.timeClass, rating: g.rating || null,
      plies: n, acpl: lossN ? Math.round(lossSum / lossN) : 0, accuracy: accN ? +(100 * Math.exp(-0.105 * accSum / accN)).toFixed(1) : null, eval20: e20 ? Math.round(s * cpOf(e20)) : null, phases, moments, endgame: egInfo };
  };

  /* Résumé d'une partie de l'historique pour le bilan (même format que scoreGame), d'après le classement de sa revue :
     les erreurs du bilan sont exactement celles de la revue (gaffes, erreurs, coups manqués, imprécisions), avec le thème en jeu
     (ce que l'adversaire peut faire après le coup, sinon ce que le meilleur coup permettait), comme « Problèmes de ma partie ».
     meta : entrée de l'historique ; data : ses données (cxRev:) ; res : CXReview.classify(...) de ces données. */
  A.REP_V = 7; // v7 : op.ep / op.cls (ce que coûte la sortie du livre : un bon coup hors du livre n'est pas une erreur à réviser)
  const KIND = { blunder: 'blund', mistake: 'mist', miss: 'miss', inaccuracy: 'inacc' };
  const P0 = () => ({ moves: 0, inacc: 0, mist: 0, miss: 0, blund: 0, loss: 0 });
  /* « 180+2 » -> { base, inc } (secondes) ; correspondance : null */
  const tcParse = (x) => { const m = /^(\d+)(?:\+(\d+))?$/.exec(String(x || '')); return m && +m[1] > 0 ? { base: +m[1], inc: +(m[2] || 0) } : null; };
  A.tcParse = tcParse;
  /* zeitnot : moins de 15 % du temps de départ (entre 10 s et 2 min) ; « trop vite » : moins de 3 s sur un coup, en blitz ou plus lent, hors zeitnot */
  A.timeLimits = (tc) => ({ tt: Math.round(Math.min(120, Math.max(10, 0.15 * tc.base))), fast: tc.base >= 180 ? 3 : null });
  A.scoreFromReview = function (meta, data, res) {
    const C = Chess(), color = meta.me === 'b' ? 'b' : 'w', s = color === 'w' ? 1 : -1, moves = res.moves, n = moves.length, ev = res.evals, eng = data.eng || {};
    const phases = { opening: P0(), middlegame: P0(), endgame: P0() }, moments = [];
    // pendule (temps restant après chaque demi-coup) : temps passé sur chaque coup, zeitnot, coups joués trop vite
    const tc = tcParse(meta.tcs), clk = tc && Array.isArray(data.clk) && data.clk.length === n ? data.clk : null, lim = clk ? A.timeLimits(tc) : null;
    const time = clk ? { base: tc.base, inc: tc.inc, tt: lim.tt, fastLim: lim.fast, n: 0, inTT: 0, err: 0, ttErr: 0, fast: 0, spent: 0, ph: { opening: [0, 0], middlegame: [0, 0], endgame: [0, 0] } } : null;
    let lossSum = 0, lossN = 0, eg = null;
    for (let i = 0; i < n; i++) {
      const m = moves[i], ph = A.phaseOf(m.fenBefore, i);
      if (ph === 'endgame' && !eg) eg = { type: A.endgameType(m.fenBefore), adv: Math.round(s * cpOf(ev[i])) };
      if (m.color !== color) continue;
      // perte en centipions : meilleur coup − coup joué, lus dans la même recherche quand on l'a (sinon : avant / après)
      const e = eng[i], top = e && e.lines && e.lines[0], pl = top && (e.lines.find((l) => l.uci === m.uci) || (e.played && e.played.uci === m.uci ? e.played : null));
      const hasCp = (l) => l && (l.cp != null || l.mate != null), loss = clamp(pl && hasCp(top) && hasCp(pl) ? s * (cpOf(top) - cpOf(pl)) : s * (cpOf(ev[i]) - cpOf(ev[i + 1])), 0, 1000);
      const P = phases[ph]; P.moves++; P.loss += loss; lossSum += loss; lossN++;
      let left = null, spent = null, tt = false;
      if (time) {
        left = clk[i]; spent = Math.max(0, Math.round(((i >= 2 ? clk[i - 2] : tc.base) + tc.inc - left) * 10) / 10); tt = left < lim.tt;
        time.n++; if (tt) time.inTT++; time.spent += spent; time.ph[ph][0] += spent; time.ph[ph][1]++;
      }
      const kind = KIND[m.cls]; if (!kind) continue;
      P[kind]++;
      if (kind === 'inacc') continue;
      if (time) { time.err++; if (tt) time.ttErr++; else if (lim.fast && spent < lim.fast) time.fast++; }
      const e1 = eng[i + 1], reply = (e1 && e1.lines && e1.lines[0] && e1.lines[0].uci) || (data.bestUcis && data.bestUcis[i + 1]) || null;
      const ev0 = ev[i], ev1 = ev[i + 1], mateAgainst = ev1 && ev1.mate != null && ev1.mate !== 0 && s * ev1.mate < 0, mateFor = ev0 && ev0.mate != null && ev0.mate !== 0 && s * ev0.mate > 0;
      let motif = null, how = null, m1 = null, m2 = null;
      try {
        if (mateAgainst) m2 = Math.abs(ev1.mate) === 1 && reply ? A.motifOfMove(m.fenAfter, reply) : 'mate';
        else m2 = reply ? A.motifOfMove(m.fenAfter, reply) : A.staticBestMotif(m.fenAfter);
        if (mateFor) m1 = Math.abs(ev0.mate) === 1 && m.bestUci ? A.motifOfMove(m.fenBefore, m.bestUci) : 'mate';
        else if (m.bestUci) m1 = A.motifOfMove(m.fenBefore, m.bestUci);
      } catch (err) { /* position exotique : pas de thème */ }
      if (m2 && m2 !== 'tactic') { motif = m2; how = 'allowed'; } else if (m1 && m1 !== 'tactic') { motif = m1; how = 'missed'; }
      let best = null; if (m.bestUci) { try { best = new C(m.fenBefore).move({ from: m.bestUci.slice(0, 2), to: m.bestUci.slice(2, 4), promotion: m.bestUci[4] }).san; } catch (err) { best = null; } }
      // evb / eva : l'évaluation de ton côté avant et après le coup (centipions, ±1000 = mat) : causes des défaites, positions à convertir ou à tenir
      moments.push({ ply: i, no: Math.floor(i / 2) + 1, san: m.san, uci: m.uci, best, bestUci: best ? m.bestUci : null, kind, cls: m.cls, phase: ph, loss: Math.round(loss), ep: +m.loss.toFixed(3), motif, how, fen: m.fenBefore,
        prev: i > 0 ? moves[i - 1].uci : null, lines: top ? e.lines.slice(0, 2).map((l) => ({ uci: l.uci, ep: l.ep })) : null, depth: (e && e.depth) || null, left, spent, tt, evb: Math.round(s * cpOf(ev[i])), eva: Math.round(s * cpOf(ev[i + 1])) });
    }
    const e20 = ev[Math.min(20, n)];
    if (time) time.spent = Math.round(time.spent);
    // sortie de la théorie : le coup qui suit le dernier coup « Théorique » de la revue ; mine : c'est toi qui en sors
    let lastBook = -1; moves.forEach((m, i) => { if (m.cls === 'book') lastBook = i; });
    const book = lastBook >= 0 && lastBook + 1 < n ? { ply: lastBook + 1, mine: moves[lastBook + 1].color === color } : null;
    // sortie du livre d'ouvertures (review/book.js, s'il est chargé) : la position, le coup joué, les coups de la théorie, la ligne suivie jusque-là
    const bx = root.CXBook && root.CX_BOOK ? root.CXBook.exit(moves) : null, dm = bx ? moves[bx.ply] : null;
    // ep / cls : la perte du coup de sortie (points attendus, 0 à 1) et son classement dans la revue
    const op = bx ? { ply: bx.ply, mine: dm.color === color, fen: dm.fenBefore, uci: dm.uci, san: dm.san, book: bx.book.slice(0, 6), name: bx.name, line: moves.slice(0, bx.ply).map((m) => m.uci),
      ep: typeof dm.loss === 'number' ? +dm.loss.toFixed(3) : null, cls: dm.cls || null } : null;
    // ton meilleur moment de la partie, après l'ouverture (une position gagnante gâchée se voit ici)
    let peak = null; for (let i = Math.min(8, n); i <= n; i++) { const v = Math.round(s * cpOf(ev[i])); if (!peak || v > peak.cp) peak = { cp: v, ply: i }; }
    // ton roque (principe d'ouverture : roquer tôt) : son demi-coup, null si tu n'as pas roqué
    const cm = moves.find((m) => m.color === color && /^O-O/.test(m.san || '')), castle = cm ? cm.ply : null;
    return { v: A.REP_V, color, plies: n, acpl: lossN ? Math.round(lossSum / lossN) : 0, accuracy: res.accuracy[color], eval20: e20 ? Math.round(s * cpOf(e20)) : null, phases, moments, endgame: eg, time, book, op, peak, castle };
  };
  /* pourquoi une partie perdue l'a été : sa cause principale. r : résumé de la partie (scoreFromReview) + result + flag.
     flag : perdue au temps ; wasted : tu as été gagnant (+3 ou plus après l'ouverture) ; puis d'après le coup décisif (ta plus grosse
     perte, quand tu n'étais pas déjà perdant) : tt (joué en zeitnot), opening (dans l'ouverture, ou sorti de l'ouverture à −2),
     tactic (un motif tactique en jeu), endgame (en finale), blunder (une grosse erreur) ; slow : aucune erreur nette, la partie a glissé.
     -> { cause, m : le coup décisif (ou null) } */
  A.LOSS_CAUSES = ['flag', 'wasted', 'tt', 'opening', 'tactic', 'endgame', 'blunder', 'slow'];
  A.lossCause = function (r) {
    const dec = (r.moments || []).filter((m) => m.kind !== 'inacc' && !(m.evb != null && m.evb <= -300)).sort((a, b) => (b.ep || 0) - (a.ep || 0))[0] || null;
    let cause;
    if (r.flag === 'me') cause = 'flag';
    else if (r.peak && r.peak.cp >= 300) cause = 'wasted';
    else if (!dec) cause = 'slow';
    else if (dec.tt) cause = 'tt';
    else if (dec.phase === 'opening' || (r.eval20 != null && r.eval20 <= -200)) cause = 'opening';
    else if (dec.motif) cause = 'tactic';
    else if (dec.phase === 'endgame') cause = 'endgame';
    else cause = 'blunder';
    return { cause, m: dec };
  };
  /* positions à rejouer contre le moteur : win = tu étais gagnant (+3) et ton erreur a laissé filer l'avantage (partie non gagnée) ;
     hold = la position se tenait (entre −3,5 et −0,6) et ton erreur l'a rendue perdue (partie perdue). -> [{ goal, m }] */
  A.convertSpots = function (r) {
    const out = [];
    (r.moments || []).forEach((m) => {
      if (m.evb == null || m.eva == null || !m.fen) return;
      if (m.evb >= 300 && m.eva < 150 && r.result && r.result !== 'w') out.push({ goal: 'win', m });
      else if (m.evb >= -350 && m.evb <= -60 && m.eva <= -400 && r.result === 'l') out.push({ goal: 'hold', m });
    });
    return out;
  };
  /* quand tu joues le mieux : par moment de la journée, jour de la semaine (lundi = 0) et rang de la partie dans une session (parties à
     moins de gapMin minutes d'écart ; pas les parties par correspondance). games : [{ at (fin de la partie), result 'w'|'d'|'l', acc, tc }].
     limit : après combien de parties d'affilée tu gagnes nettement moins qu'à la 1re (au moins 6 parties de chaque côté), sinon null */
  A.whenStats = function (games, gapMin) {
    const gap = (gapMin || 45) * 60000, B = () => ({ n: 0, w: 0, d: 0, l: 0, acc: 0, accN: 0 });
    const add = (x, g) => { x.n++; x[g.result]++; if (g.acc != null) { x.acc += g.acc; x.accN++; } };
    const part = { morning: B(), afternoon: B(), evening: B(), night: B() }, day = [0, 1, 2, 3, 4, 5, 6].map(B), rank = [B(), B(), B(), B()];
    const partOf = (h) => (h >= 6 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : h >= 18 && h < 23 ? 'evening' : 'night');
    const list = games.filter((g) => g.at > 0 && /^[wdl]$/.test(g.result || '')).sort((x, y) => x.at - y.at);
    let prev = 0, k = 0;
    list.forEach((g) => {
      const d = new Date(g.at); add(part[partOf(d.getHours())], g); add(day[(d.getDay() + 6) % 7], g);
      if (g.tc === 'long') return;
      k = prev && g.at - prev <= gap ? k + 1 : 1; prev = g.at; add(rank[Math.min(4, k) - 1], g);
    });
    const fin = (x) => Object.assign(x, { score: x.n ? (x.w + x.d / 2) / x.n : null, accAvg: x.accN ? x.acc / x.accN : null });
    Object.values(part).forEach(fin); day.forEach(fin); rank.forEach(fin);
    let limit = null;
    for (let i = 1; i < 4 && limit == null; i++) if (rank[0].n >= 6 && rank[i].n >= 6 && rank[0].score - rank[i].score >= 0.12) limit = i;
    return { n: list.length, part, day, rank, limit };
  };
  /* principes d'ouverture : ton roque, sur les parties d'au moins 20 coups (40 demi-coups). early : part des parties où tu as roqué avant
     ton 10e coup ; never : part où tu n'as pas roqué ; avg : le coup moyen de ton roque ; lossNever : part de défaites quand tu ne roques pas */
  A.castleStats = function (reviews) {
    const g = (reviews || []).filter((r) => r && r.plies >= 40 && r.castle !== undefined);
    if (!g.length) return null;
    const done = g.filter((r) => r.castle != null), no = g.filter((r) => r.castle == null), mv = (r) => Math.floor(r.castle / 2) + 1;
    return { n: g.length, early: done.filter((r) => mv(r) <= 10).length / g.length, never: no.length / g.length, avg: done.length ? done.reduce((a, r) => a + mv(r), 0) / done.length : null,
      lossNever: no.length ? no.filter((r) => r.result === 'l').length / no.length : null };
  };
  /* contre qui tu joues bien : ton score et ta précision selon l'écart de classement (adversaire − toi), comparés au score que prévoit
     l'Elo pour chaque partie (1 / (1 + 10^(écart/400))). games : [{ me, opp (classements de la partie), result: 'w' | 'd' | 'l', acc? }].
     Tranches : m2 ≤ −200 < m1 ≤ −50 < eq < +50 ≤ p1 < +200 ≤ p2. perf : la performance (classement moyen des adversaires + 400·log10(p/(1−p))) ;
     best / worst : la tranche (5 parties au moins) où tu fais le plus mieux / le moins bien que prévu. */
  A.GAP_BUCKETS = ['m2', 'm1', 'eq', 'p1', 'p2'];
  A.oppStats = function (games) {
    const bOf = (g) => (g <= -200 ? 'm2' : g <= -50 ? 'm1' : g < 50 ? 'eq' : g < 200 ? 'p1' : 'p2');
    const B = () => ({ n: 0, w: 0, d: 0, l: 0, exp: 0, acc: 0, accN: 0, gap: 0 }), by = {}, all = B();
    A.GAP_BUCKETS.forEach((k) => { by[k] = B(); });
    let opp = 0, me = 0;
    (games || []).filter((g) => g && g.me > 0 && g.opp > 0 && /^[wdl]$/.test(g.result || '')).forEach((g) => {
      const gap = g.opp - g.me, e = 1 / (1 + Math.pow(10, gap / 400));
      [by[bOf(gap)], all].forEach((x) => { x.n++; x[g.result]++; x.exp += e; x.gap += gap; if (g.acc != null) { x.acc += +g.acc; x.accN++; } });
      opp += g.opp; me += g.me;
    });
    const fin = (x) => Object.assign(x, { score: x.n ? (x.w + x.d / 2) / x.n : null, expected: x.n ? x.exp / x.n : null, diff: x.n ? (x.w + x.d / 2 - x.exp) / x.n : null,
      accAvg: x.accN ? x.acc / x.accN : null, gapAvg: x.n ? x.gap / x.n : null });
    A.GAP_BUCKETS.forEach((k) => fin(by[k])); fin(all);
    const p = all.n ? Math.min(0.97, Math.max(0.03, all.score)) : null, big = A.GAP_BUCKETS.filter((k) => by[k].n >= 5);
    return { n: all.n, by, all, perf: all.n ? Math.round(opp / all.n + 400 * Math.log10(p / (1 - p))) : null, oppAvg: all.n ? Math.round(opp / all.n) : null, meAvg: all.n ? Math.round(me / all.n) : null,
      best: big.slice().sort((a, b) => by[b].diff - by[a].diff)[0] || null, worst: big.slice().sort((a, b) => by[a].diff - by[b].diff)[0] || null };
  };
  /* gestion du temps sur plusieurs parties (celles qui ont la pendule) : part des erreurs en zeitnot, erreurs par coup avec ou sans
     zeitnot, erreurs jouées trop vite, parties perdues au temps (r.flag === 'me'), temps moyen par coup selon la phase */
  A.timeStats = function (reviews) {
    const g = reviews.filter((r) => r.time);
    if (!g.length) return null;
    const t = { games: g.length, n: 0, inTT: 0, err: 0, ttErr: 0, fast: 0, fastGames: 0, flagged: 0, spent: 0, ph: { opening: [0, 0], middlegame: [0, 0], endgame: [0, 0] }, bases: [] };
    g.forEach((r) => {
      const x = r.time; ['n', 'inTT', 'err', 'ttErr', 'fast', 'spent'].forEach((k) => { t[k] += x[k] || 0; });
      Object.keys(t.ph).forEach((p) => { t.ph[p][0] += x.ph[p][0]; t.ph[p][1] += x.ph[p][1]; });
      if (x.fastLim) t.fastGames++; if (r.flag === 'me') t.flagged++; t.bases.push(x.base);
    });
    const normal = t.n - t.inTT;
    t.ttShare = t.err ? t.ttErr / t.err : 0;                 // part de tes erreurs faites en zeitnot
    t.rateTT = t.inTT ? t.ttErr / t.inTT : 0;                // erreurs par coup joué en zeitnot
    t.rateNormal = normal ? (t.err - t.ttErr) / normal : 0;  // erreurs par coup joué sans zeitnot
    t.avg = Object.fromEntries(Object.keys(t.ph).map((p) => [p, t.ph[p][1] ? t.ph[p][0] / t.ph[p][1] : null]));
    return t;
  };

  /* ------------------------------------------------------------------ ressources : problèmes + vidéos */
  A.THEMES = {
    fork: { fr: 'fourchette', en: 'fork', es: 'horquilla', de: 'Gabel', nl: 'vork', it: 'forchetta', pt: 'garfo', label: 'Fourchettes', lichess: 'fork' },
    pin: { fr: 'clouage', en: 'pin', es: 'clavada', de: 'Fesselung', nl: 'penning', it: 'inchiodatura', pt: 'cravada', label: 'Clouages', lichess: 'pin' },
    skewer: { fr: 'enfilade', en: 'skewer', es: 'rayos X', de: 'Spieß', nl: 'skewer', it: 'infilata', pt: 'espeto', label: 'Enfilades', lichess: 'skewer' },
    hangingPiece: { fr: 'pièce en prise', en: 'hanging piece', es: 'pieza colgada', de: 'hängende Figur', nl: 'hangend stuk', it: 'pezzo in presa', pt: 'peça en prise', label: 'Pièces laissées en prise', lichess: 'hangingPiece' },
    mate: { fr: 'mat en un coup', en: 'checkmate patterns', es: 'mates básicos', de: 'Mattbilder', nl: 'matpatronen', it: 'schemi di matto', pt: 'padrões de mate', label: 'Mats manqués / subis', lichess: 'mate' },
    backRankMate: { fr: 'mat du couloir', en: 'back rank mate', es: 'mate de pasillo', de: 'Grundreihenmatt', nl: 'achterste rij mat', it: 'matto di corridoio', pt: 'mate do corredor', label: 'Mat du couloir', lichess: 'backRankMate' },
    tactic: { fr: 'tactique', en: 'tactics', es: 'táctica', de: 'Taktik', nl: 'tactiek', it: 'tattica', pt: 'tática', label: 'Tactique générale', lichess: 'mix' },
    pawn: { fr: 'finales de pions', en: 'pawn endgames', es: 'finales de peones', de: 'Bauernendspiele', nl: 'pionneneindspelen', it: 'finali di pedoni', pt: 'finais de peões', label: 'Finales de pions', lichess: 'pawnEndgame' },
    rook: { fr: 'finales de tours', en: 'rook endgames', es: 'finales de torres', de: 'Turmendspiele', nl: 'torenreindspelen', it: 'finali di torre', pt: 'finais de torres', label: 'Finales de tours', lichess: 'rookEndgame' },
    minor: { fr: 'finales de pièces mineures', en: 'minor piece endgames', es: 'finales de piezas menores', de: 'Leichtfigurenendspiele', nl: 'eindspelen met lopers en paarden', it: 'finali di pezzi minori', pt: 'finais de peças menores', label: 'Finales de pièces mineures', lichess: 'bishopEndgame' },
    queen: { fr: 'finales de dame', en: 'queen endgames', es: 'finales de dama', de: 'Damenendspiele', nl: 'damee indspelen', it: 'finali di donna', pt: 'finais de dama', label: 'Finales de dames', lichess: 'queenEndgame' },
    mixed: { fr: 'finales techniques', en: 'endgame technique', es: 'técnica de finales', de: 'Endspieltechnik', nl: 'eindspeltechniek', it: 'tecnica dei finali', pt: 'técnica de finais', label: 'Technique de finale', lichess: 'endgame' },
    conversion: { fr: 'convertir un avantage', en: 'converting a winning position', es: 'convertir una ventaja', de: 'Gewinnstellung verwerten', nl: 'voordeel omzetten', it: 'convertire un vantaggio', pt: 'converter vantagem', label: 'Convertir un avantage', lichess: 'advantage' },
    opening: { fr: 'principes de l\'ouverture', en: 'opening principles', es: 'principios de apertura', de: 'Eröffnungsprinzipien', nl: 'openingsprincipes', it: 'principi di apertura', pt: 'princípios de abertura', label: 'Ouverture', lichess: 'opening' }
  };
  const L = {
    fr: { chess: 'échecs', how: 'cours', lv: ['débutant', 'intermédiaire', 'avancé'] }, en: { chess: 'chess', how: 'tutorial', lv: ['beginner', 'intermediate', 'advanced'] },
    es: { chess: 'ajedrez', how: 'tutorial', lv: ['principiante', 'intermedio', 'avanzado'] }, de: { chess: 'Schach', how: 'Tutorial', lv: ['Anfänger', 'Fortgeschrittene', 'Experten'] },
    nl: { chess: 'schaken', how: 'tutorial', lv: ['beginners', 'gevorderden', 'expert'] }, it: { chess: 'scacchi', how: 'tutorial', lv: ['principianti', 'intermedio', 'avanzato'] },
    pt: { chess: 'xadrez', how: 'tutorial', lv: ['iniciante', 'intermediário', 'avançado'] },
    ru: { chess: 'шахматы', how: 'урок', lv: ['для начинающих', 'средний уровень', 'продвинутый'] }, tr: { chess: 'satranç', how: 'ders', lv: ['başlangıç', 'orta seviye', 'ileri'] },
    pl: { chess: 'szachy', how: 'lekcja', lv: ['dla początkujących', 'średniozaawansowany', 'zaawansowany'] }, hi: { chess: 'शतरंज', how: 'ट्यूटोरियल', lv: ['शुरुआती', 'मध्यम', 'एडवांस्ड'] },
    id: { chess: 'catur', how: 'tutorial', lv: ['pemula', 'menengah', 'mahir'] }
  };
  const BOOK = { fr: 'livre', en: 'book', es: 'libro', de: 'Buch', nl: 'boek', it: 'libro', pt: 'livro', ru: 'книга', tr: 'kitap', pl: 'książka', hi: 'किताब', id: 'buku' };
  const AMAZON = { FR: 'amazon.fr', BE: 'amazon.com.be', DE: 'amazon.de', AT: 'amazon.de', ES: 'amazon.es', IT: 'amazon.it', NL: 'amazon.nl', PL: 'amazon.pl', TR: 'amazon.com.tr', BR: 'amazon.com.br', IN: 'amazon.in', MX: 'amazon.com.mx', CA: 'amazon.ca', GB: 'amazon.co.uk', UK: 'amazon.co.uk', PT: 'amazon.es', CH: 'amazon.de', LU: 'amazon.fr' };
  A.LANGS = Object.keys(L);
  /* mots-clés par langue pour les thèmes manquants */
  const EXTRA = {
    fork: { ru: 'вилка', tr: 'çatal', pl: 'widełki', hi: 'फोर्क', id: 'fork' }, pin: { ru: 'связка', tr: 'bağlama', pl: 'związanie', hi: 'पिन', id: 'pin' },
    skewer: { ru: 'сквозной удар', tr: 'şiş', pl: 'rentgen', hi: 'स्क्युअर', id: 'skewer' }, hangingPiece: { ru: 'незащищённая фигура', tr: 'korumasız taş', pl: 'niebronione figury', hi: 'असुरक्षित मोहरा', id: 'bidak tergantung' },
    mate: { ru: 'маты', tr: 'mat kalıpları', pl: 'motywy matowe', hi: 'शह और मात', id: 'pola skakmat' }, backRankMate: { ru: 'мат по последней горизонтали', tr: 'arka sıra matı', pl: 'mat w ostatnim rzędzie', hi: 'बैक रैंक मेट', id: 'back rank mate' },
    tactic: { ru: 'тактика', tr: 'taktik', pl: 'taktyka', hi: 'टैक्टिक्स', id: 'taktik' }, pawn: { ru: 'пешечные эндшпили', tr: 'piyon oyun sonu', pl: 'końcówki pionowe', hi: 'पॉन एंडगेम', id: 'endgame pion' },
    rook: { ru: 'ладейные эндшпили', tr: 'kale oyun sonu', pl: 'końcówki wieżowe', hi: 'रूक एंडगेम', id: 'endgame benteng' }, minor: { ru: 'эндшпиль с лёгкими фигурами', tr: 'hafif taş oyun sonu', pl: 'końcówki figur lekkich', hi: 'माइनर पीस एंडगेम', id: 'endgame bidak ringan' },
    queen: { ru: 'ферзевые эндшпили', tr: 'vezir oyun sonu', pl: 'końcówki hetmańskie', hi: 'क्वीन एंडगेम', id: 'endgame menteri' }, mixed: { ru: 'техника эндшпиля', tr: 'oyun sonu tekniği', pl: 'technika końcówek', hi: 'एंडगेम तकनीक', id: 'teknik endgame' },
    conversion: { ru: 'реализация преимущества', tr: 'üstünlüğü değerlendirme', pl: 'realizacja przewagi', hi: 'बढ़त को जीत में बदलना', id: 'mengonversi keunggulan' }, opening: { ru: 'принципы дебюта', tr: 'açılış prensipleri', pl: 'zasady debiutu', hi: 'ओपनिंग के सिद्धांत', id: 'prinsip pembukaan' }
  };
  Object.keys(EXTRA).forEach((k) => Object.assign(A.THEMES[k], EXTRA[k]));
  const COUNTRY_LANG = { RU: ['ru'], BY: ['ru'], KZ: ['ru'], UA: ['ru'], TR: ['tr'], PL: ['pl'], IN: ['en', 'hi'], ID: ['id'], BE: ['fr', 'nl', 'de'], FR: ['fr'], LU: ['fr', 'de'], CH: ['fr', 'de', 'it'], CA: ['fr', 'en'], NL: ['nl'], DE: ['de'], AT: ['de'], ES: ['es'], MX: ['es'], AR: ['es'], CO: ['es'], CL: ['es'], PE: ['es'], IT: ['it'], PT: ['pt'], BR: ['pt'], MC: ['fr'], SN: ['fr'], MA: ['fr'], DZ: ['fr'], TN: ['fr'] };
  /* langue : réglage manuel > pays (+ langue du navigateur si le pays est multilingue) > anglais */
  A.pickLang = function (country, navLang, manual) {
    if (manual && manual !== 'auto' && L[manual]) return manual;
    const nl = String(navLang || '').slice(0, 2).toLowerCase(), cl = COUNTRY_LANG[String(country || '').toUpperCase()];
    if (cl) return cl.length > 1 && cl.includes(nl) ? nl : cl[0];
    return L[nl] ? nl : 'en';
  };
  A.eloLevel = (elo) => (!elo || elo < 900 ? 0 : elo < 1500 ? 1 : 2);
  A.ytQuery = function (themeKey, lang, elo, openingName) {
    const l = L[lang] || L.en, t = A.THEMES[themeKey] || A.THEMES.tactic, lv = l.lv[A.eloLevel(elo)];
    if (themeKey === 'opening' && openingName) return `${l.chess} ${openingName} ${l.how} ${lv}`;
    return `${l.chess} ${t[lang] || t.en} ${l.how} ${lv}`;
  };
  /* liens de recherche de livres (disponibilité non vérifiée) */
  A.bookLinks = function (name, lang, country, elo) {
    const l = L[lang] || L.en, q = `${l.chess} ${name} ${BOOK[lang] || 'book'} ${l.lv[A.eloLevel(elo)]}`;
    const dom = AMAZON[String(country || '').toUpperCase()] || 'amazon.com';
    return [{ label: 'Amazon', url: `https://www.${dom}/s?k=${encodeURIComponent(q)}` }, { label: 'Google Books', url: `https://www.google.com/search?tbm=bks&q=${encodeURIComponent(q)}` }];
  };
  A.ytSearchUrl = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
  A.puzzleUrl = (themeKey) => 'https://lichess.org/training/' + ((A.THEMES[themeKey] || A.THEMES.tactic).lichess);
  /* extrait les vidéos d'une page de résultats YouTube */
  A.parseYouTube = function (html) {
    const m = /var ytInitialData = (\{.*?\});<\/script>/s.exec(html) || /ytInitialData"\]?\s*=\s*(\{.*?\});/s.exec(html);
    if (!m) return [];
    let data; try { data = JSON.parse(m[1]); } catch (e) { return []; }
    const out = [];
    (function walk(o) {
      if (!o || typeof o !== 'object' || out.length >= 12) return;
      if (o.videoRenderer && o.videoRenderer.videoId) {
        const v = o.videoRenderer;
        out.push({ id: v.videoId, title: (v.title && v.title.runs && v.title.runs.map((r) => r.text).join('')) || '', channel: (v.ownerText && v.ownerText.runs && v.ownerText.runs[0].text) || '', length: (v.lengthText && v.lengthText.simpleText) || '' });
        return;
      }
      for (const k in o) walk(o[k]);
    })(data);
    return out;
  };

  /* ------------------------------------------------------------------ bilan */
  
  A.buildBilan = function (reviews, meta) {
    const n = reviews.length;
    const sum = (f) => reviews.reduce((a, r) => a + f(r), 0);
    const totals = { games: n, w: sum((r) => +(r.result === 'w')), d: sum((r) => +(r.result === 'd')), l: sum((r) => +(r.result === 'l')) };
    const accs = reviews.filter((r) => r.accuracy != null);
    totals.accuracy = accs.length ? +(accs.reduce((a, r) => a + r.accuracy, 0) / accs.length).toFixed(1) : null;
    totals.acpl = n ? Math.round(sum((r) => r.acpl) / n) : 0;
    const phases = { opening: P0(), middlegame: P0(), endgame: P0() };
    const motifs = {}, examples = {};
    const ratings = reviews.map((r) => r.rating).filter(Boolean).sort((a, b) => a - b);
    // ce qui situe une position : la partie (son nom), la revue où la rouvrir et le coup
    const where = (r, m) => ({ game: r.label || r.id, key: r.key || null, ply: m.ply != null ? m.ply : null, at: r.at || null, cls: m.cls || null, prev: m.prev || null, lines: m.lines || null, depth: m.depth || null });
    reviews.forEach((r) => {
      for (const p in phases) for (const k in phases[p]) phases[p][k] += (r.phases[p] && r.phases[p][k]) || 0;
      r.moments.forEach((m) => {
        if (!m.motif) return;
        const o = (motifs[m.motif] = motifs[m.motif] || { missed: 0, allowed: 0 });
        o[m.how]++;
        (examples[m.motif] = examples[m.motif] || []).push(Object.assign(where(r, m), { source: r.source, no: m.no, san: m.san, uci: m.uci, best: m.best, bestUci: m.bestUci, fen: m.fen, how: m.how, loss: m.loss, color: r.color, theme: m.motif }));
      });
    });
    for (const k in examples) examples[k] = examples[k].sort((a, b) => b.loss - a.loss).slice(0, 3);
    const mistakes = [];
    reviews.forEach((r) => r.moments.forEach((m) => {
      if (m.kind === 'inacc' || !m.fen || !m.bestUci) return;
      const th = m.motif || (m.phase === 'endgame' ? 'mixed' : m.phase === 'opening' ? 'opening' : 'tactic');
      mistakes.push(Object.assign(where(r, m), { source: r.source, no: m.no, san: m.san, uci: m.uci, best: m.best, bestUci: m.bestUci, fen: m.fen, loss: m.loss, color: r.color, kind: m.kind, phase: m.phase, how: m.how, theme: th, opening: r.opening || null }));
    }));
    mistakes.sort((a, b) => b.loss - a.loss);
    // finales (avantage net à l'entrée de la finale : converti ou pas, d'après le résultat quand on le connaît)
    const eg = { games: 0, byType: {}, unconverted: 0 };
    reviews.forEach((r) => {
      if (!r.endgame) return;
      eg.games++;
      const t = (eg.byType[r.endgame.type] = eg.byType[r.endgame.type] || { games: 0, mistakes: 0, unconverted: 0 });
      const un = r.endgame.unconverted != null ? r.endgame.unconverted : !!(r.result && r.endgame.adv >= 300 && r.result !== 'w');
      t.games++; if (un) { t.unconverted++; eg.unconverted++; }
      t.mistakes += r.moments.filter((m) => m.phase === 'endgame').length;
    });
    // ouvertures
    const op = new Map();
    reviews.forEach((r) => {
      if (!r.opening) return;
      const o = op.get(r.opening) || { name: r.opening, games: 0, evalSum: 0, evalN: 0, mistakes: 0 };
      o.games++; if (r.eval20 != null) { o.evalSum += r.eval20; o.evalN++; }
      o.mistakes += r.moments.filter((m) => m.phase === 'opening').length;
      op.set(r.opening, o);
    });
    const openings = [...op.values()].map((o) => ({ name: o.name, games: o.games, avgEval: o.evalN ? Math.round(o.evalSum / o.evalN) : null, mistakes: o.mistakes })).sort((a, b) => b.games - a.games);
    // points faibles (classés)
    const weaknesses = [];
    TACTICS.forEach((k) => {
      const m = motifs[k]; if (!m) return;
      const cnt = m.missed + m.allowed; if (cnt < 2) return;
      weaknesses.push({ id: k, kind: 'tactic', theme: k, score: cnt * 10 / Math.max(1, n) * 10, counts: { missed: m.missed, allowed: m.allowed }, examples: examples[k] || [] });
    });
    for (const t in eg.byType) {
      const e = eg.byType[t];
      if (e.mistakes >= 2 || e.unconverted >= 1) weaknesses.push({ id: 'eg-' + t, kind: 'endgame', theme: t, score: (e.mistakes * 6 + e.unconverted * 15) / Math.max(1, n) * 10, counts: { games: e.games, mistakes: e.mistakes, unconverted: e.unconverted } });
    }
    openings.forEach((o) => {
      if (o.games >= 2 && ((o.avgEval != null && o.avgEval <= -60) || o.mistakes >= 2)) weaknesses.push({ id: 'op-' + o.name, kind: 'opening', theme: 'opening', opening: o.name, score: (Math.max(0, -(o.avgEval || 0)) / 10 + o.mistakes * 4) * o.games / Math.max(1, n) * 3, counts: { games: o.games, avgEval: o.avgEval, mistakes: o.mistakes } });
    });
    weaknesses.sort((a, b) => b.score - a.score);
    const strengths = [];
    if (totals.accuracy != null && totals.accuracy >= 80) strengths.push({ k: 'strAcc', n: totals.accuracy });
    if (phases.endgame.moves >= 20 && phases.endgame.mist + (phases.endgame.miss || 0) + phases.endgame.blund <= 1) strengths.push({ k: 'strEnd' });
    if (phases.opening.moves >= 30 && phases.opening.mist + (phases.opening.miss || 0) + phases.opening.blund <= 1) strengths.push({ k: 'strOpen' });
    return { version: 2, meta: Object.assign({ date: new Date().toISOString() }, meta), medianRating: ratings.length ? ratings[Math.floor(ratings.length / 2)] : null, totals, phases, motifs, examples, mistakes: mistakes.slice(0, 40), endgames: eg, openings, weaknesses, strengths,
      games: reviews.map((r) => ({ id: r.id, source: r.source, color: r.color, result: r.result, opening: r.opening, acpl: r.acpl, accuracy: r.accuracy, blunders: r.moments.filter((m) => m.kind === 'blund').length })) };
  };

  /* ------------------------------------------------------------------ export / import */
  const MARK = '--- CST-DATA';
  const pc = (a, b) => (b ? Math.round(100 * a / b) : 0);
  A.bilanTitle = (b) => `${b.meta.username} · ${b.meta.platform === 'lichess' ? 'Lichess' : 'Chess.com'} · ${b.totals.games} ${A.t('thGames').toLowerCase()} · ${(b.meta.date || '').slice(0, 10)}`;
  const T = (k, p) => A.t(k, p);
  A.weaknessTitle = (w) => w.title || (w.kind === 'opening' ? T('opTitle', { o: w.opening }) : T('th.' + w.theme));
  A.weaknessDetail = function (w) {
    if (w.detail) return w.detail; const c = w.counts || {};
    if (w.kind === 'tactic') return T('dTactic', { a: c.missed, b: c.allowed });
    if (w.kind === 'endgame') return T('dEndgame', { g: c.games, m: c.mistakes, u: c.unconverted });
    return T('dOpening', { g: c.games, e: c.avgEval == null ? '?' : (c.avgEval > 0 ? '+' : '') + (c.avgEval / 100).toFixed(2), m: c.mistakes });
  };
  A.modeLabel = (m) => (m.mode === 'lichess' || m.mode === 'lichess20' ? T('mdLichess', { n: m.n || 20 }) : m.mode === 'local-fast' ? T('mdLocalFast', { n: m.n }) : m.mode === 'local-normal' ? T('mdLocalNormal', { n: m.n }) : m.mode === 'local-slow' ? T('mdLocalSlow', { n: m.n }) : m.mode === 'local-max' ? T('mdLocalMax', { n: m.n }) : m.mode === 'local-deep' ? T('mdLocalDeep', { n: m.n }) : m.mode === 'local30' ? T('mdLocal30') : m.mode === 'local50' ? T('mdLocal50', { n: m.n || 50 }) : (m.modeLabel || m.mode || ''));
  A.strengthText = (s) => (typeof s === 'string' ? s : T(s.k, { n: s.n }));
  A.bilanToText = function (b) {
    const t = b.totals, ph = b.phases, L2 = [], nm = { opening: T('phOpening'), middlegame: T('phMiddle'), endgame: T('phEnd') };
    L2.push(T('xTitle'), '='.repeat(40));
    L2.push(`${T('xDate')} : ${(b.meta.date || '').replace('T', ' ').slice(0, 16)}`, `${T('xPlayer')} : ${b.meta.username} (${b.meta.platform === 'lichess' ? 'Lichess' : 'Chess.com'})`, `${T('xMode')} : ${A.modeLabel(b.meta)}`, `${T('xGames')} : ${t.games}${b.medianRating ? ' · ' + T('xMedian') + ' ≈ ' + b.medianRating : ''}`, '');
    L2.push(T('xSummary'), `- ${T('xResults')} : ${t.w}V / ${t.d}N / ${t.l}D`, `- ${T('xAcc')} : ${t.accuracy != null ? t.accuracy + ' %' : 'n/a'} · ${T('xLoss')} : ${t.acpl} cp`);
    for (const p in ph) L2.push(`- ${nm[p]} : ` + T('xPh', { m: ph[p].moves, b: ph[p].blund, e: ph[p].mist, i: ph[p].inacc }));
    L2.push('', T('xWeak'));
    if (!b.weaknesses.length) L2.push('- ' + T('xNone'));
    b.weaknesses.forEach((w, i) => {
      L2.push(`${i + 1}. ${A.weaknessTitle(w)} — ${A.weaknessDetail(w)}`);
      (w.examples || []).forEach((e) => L2.push(`     · ${T('exLine', { g: e.game, n: e.no })} (${e.san})${e.best ? ' ; ' + T('exBest') + ' : ' + e.best : ''}`));
    });
    if (b.strengths.length) { L2.push('', T('xStrong')); b.strengths.forEach((s) => L2.push('- ' + A.strengthText(s))); }
    L2.push('', T('xOpen'));
    b.openings.slice(0, 10).forEach((o) => L2.push(`- ${o.name} : ${o.games}${o.avgEval != null ? ', eval ' + (o.avgEval / 100).toFixed(2) : ''}`));
    L2.push('', T('xPuz'));
    const seen = new Set();
    b.weaknesses.slice(0, 6).forEach((w) => { const u = A.puzzleUrl(w.theme); if (!seen.has(u)) { seen.add(u); L2.push(`- ${A.weaknessTitle(w)} : ${u}`); } });
    L2.push('', MARK + ' ' + T('xData'), JSON.stringify(b));
    return L2.join('\n');
  };
  A.parseBilanText = function (text) {
    let json = null;
    const i = text.indexOf(MARK);
    try { json = JSON.parse(i >= 0 ? text.slice(text.indexOf('\n', i) + 1).trim() : text.trim()); } catch (e) { return { ok: false, reason: 'hBad1' }; }
    if (!json || ![1, 2].includes(json.version) || !json.totals || !json.meta || !Array.isArray(json.weaknesses)) return { ok: false, reason: 'hBad2' };
    return { ok: true, bilan: json };
  };

  /* ------------------------------------------------------------------ moteur UCI (agnostique : fonctionne avec un Worker ou avec Node) */
  A.UciEngine = function (send) {
    let waiter = null, last = null;
    const api = {
      onLine(line) {
        line = String(line);
        if (/^info .* score /.test(line) && / pv /.test(line)) {
          const cp = /score cp (-?\d+)/.exec(line), mt = /score mate (-?\d+)/.exec(line), pv = / pv (\S+)/.exec(line);
          last = { cp: cp ? +cp[1] : null, mate: mt ? +mt[1] : null, best: pv ? pv[1] : null };
        }
        if (waiter && waiter.test(line)) { const w = waiter; waiter = null; w.res(line); }
      },
      wait(re) { return new Promise((res) => { waiter = { test: (l) => re.test(l), res }; }); },
      async init() {
        let p = api.wait(/^uciok/); send('uci'); await p;
        send('setoption name Threads value 1'); send('setoption name Hash value 16');
        p = api.wait(/^readyok/); send('isready'); await p;
      },
      /* évalue une position ; renvoie { cp, mate, best } du point de vue des Blancs */
      async eval(fen, depth) {
        last = null;
        const p = api.wait(/^bestmove/); // on s'abonne AVANT d'envoyer (le moteur peut répondre de façon synchrone)
        send('position fen ' + fen); send('go depth ' + depth);
        const line = await p;
        const bm = /^bestmove (\S+)/.exec(line);
        const r = last || { cp: 0, mate: null, best: null };
        const flip = fen.split(' ')[1] === 'b' ? -1 : 1;
        return { cp: r.cp == null ? null : flip * r.cp, mate: r.mate == null ? null : flip * r.mate, best: (bm && bm[1] !== '(none)' ? bm[1] : r.best) || null };
      }
    };
    return api;
  };

  /* positions finales sans coup possible : mat / pat */
  A.terminalEval = function (rp) {
    if (rp.final.mate) return { cp: rp.final.turn === 'w' ? -1000 : 1000, mate: 0, best: null };
    return { cp: 0, mate: null, best: null };
  };

  /* convertit l'analyse serveur de Lichess en evals[] (même format) */
  A.evalsFromLichess = function (analysis, rp) {
    const n = rp.ucis.length, ev = [{ cp: 15, mate: null, best: null }];
    for (let i = 0; i < n; i++) { const a = analysis[i]; ev.push(a ? { cp: a.eval != null ? a.eval : null, mate: a.mate != null ? a.mate : null, best: null } : { cp: 0, mate: null, best: null }); }
    for (let i = 0; i < n; i++) { const a = analysis[i]; if (a && a.best) ev[i].best = a.best; } // « best » = meilleur coup de la position AVANT le coup i
    if (analysis.length < n) return null;
    return ev;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = A;
})(typeof globalThis !== 'undefined' ? globalThis : this);
