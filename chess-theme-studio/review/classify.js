/* Classification des coups « à la chess.com » : points attendus (expected points), brillant, génial, occasion manquée, théorie…
   Module pur (aucun DOM) : fonctionne dans la page de revue et dans Node (tests).
   Entrée  : coups en SAN + évaluations (point de vue des Blancs, { cp } ou { mate }) venant de Lichess (ou du moteur local).
   Sortie  : classe de chaque coup, précision des deux camps, compteurs. */
(function (root) {
  'use strict';
  const R = (root.CXReview = root.CXReview || {});
  const Chess = () => root.ChessLib.Chess;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const K = 0.002; // courbe cp -> probabilité de gain, calibrée sur des parties analysées par chess.com (plus plate que celle de Lichess, 0.00368)

  /* ordre d'affichage + couleur de chaque classe (couleurs proches de chess.com) */
  R.CLASSES = ['superBrilliant', 'brilliant', 'great', 'book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder', 'forced'];
  R.COLORS = { superBrilliant: '#f2b705', brilliant: '#1baca6', great: '#5c8bb0', best: '#81b64c', excellent: '#81b64c', good: '#95b776', book: '#a88865', inaccuracy: '#f7c631', mistake: '#ffa459', miss: '#ff7769', blunder: '#fa412d', forced: '#9e9e9e' };
  /* seuils de perte de points attendus (0 à 1) : sous « best » = coup du moteur (marge de bruit de l'évaluation) */
  R.THRESH = { best: 0.004, excellent: 0.02, good: 0.05, inaccuracy: 0.10, mistake: 0.20 };
  R.DEFAULTS = { superBrilliant: false, mateMax: 12 };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const isMate = (e) => e && e.mate != null && e.mate !== 0;

  /* points attendus (0..1) pour la couleur `color` à partir d'une évaluation vue des Blancs */
  R.ep = function (e, color) {
    let w;
    if (isMate(e)) w = e.mate > 0 ? 1 : 0;
    else w = 1 / (1 + Math.exp(-K * clamp(e && e.cp != null ? e.cp : 0, -1500, 1500)));
    return color === 'w' ? w : 1 - w;
  };

  /* ------------------------------------------------------------------ matériel + sacrifice */
  function balance(c, color) {
    let s = 0;
    const b = c.board();
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const p = b[r][f]; if (p) s += (p.color === color ? 1 : -1) * VAL[p.type]; }
    return s;
  }
  /* recherche de quiescence (captures seulement), négamax : score = balance matérielle du camp au trait */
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
  /* matériel perdu (net) à cause du coup, une fois les échanges terminés : négatif = sacrifice. null si le coup est invalide.
     Mis en cache : la revue reclasse la partie à chaque lot de calculs du moteur, les positions, elles, ne changent pas. */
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
    if (after - before > -2) return after - before; // rien de lâché : inutile de mesurer la menace
    let threat = 0; // matériel qu'on allait de toute façon perdre (pièce déjà en prise) : ce n'est pas un sacrifice
    if (!inCheck) {
      try {
        const p = fen.split(' '); p[1] = us === 'w' ? 'b' : 'w'; p[3] = '-';
        const c0 = new C(p.join(' '));
        threat = Math.max(0, before - (-qs(c0, -99, 99, 6)));
      } catch (e) { threat = 0; }
    } else {
      // en échec, on ne peut pas « passer son tour » pour mesurer la menace : on compare avec la parade qui garde le plus de matériel.
      // Sans ça, parer l'échec en laissant une pièce déjà attaquée passait pour un sacrifice (et donc pour un brillant).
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

  /* ------------------------------------------------------------------ évaluations propres */
  /* analysis = tableau « analysis » de l'API Lichess ({eval}|{mate}, vue des Blancs, après chaque coup) -> evals[0..n] */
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
  R.bestFromLichess = function (analysis, n) { // « best » = meilleur coup de la position AVANT le coup i (donné par Lichess pour les erreurs)
    const out = [];
    for (let i = 0; i < n; i++) { const a = analysis && analysis[i]; out.push(a && a.best ? a.best : null); }
    return out;
  };

  /* ------------------------------------------------------------------ ouverture d'après chess.com */
  /* chess.com désigne l'ouverture d'une partie par une adresse, …/openings/Queens-Pawn-Opening-Accelerated-London-System-2...e6-3.e3 :
     le nom, puis les coups joués ensuite tant qu'ils restent dans son livre. Le dernier coup cité (3.e3 = 5e demi-coup) est la fin de
     la théorie, soit exactement les coups « Théorique » de son bilan. Sans coup cité, la fin de la théorie est inconnue (0). */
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

  /* classe d'un coup d'après sa perte, avec la règle de la classification (sans brillant, génial ni manqué) : exploration libre */
  R.classOfLoss = function (loss, isBest) {
    const TH = R.THRESH;
    if (isBest) return 'best';
    return loss <= TH.excellent ? 'excellent' : loss <= TH.good ? 'good' : loss <= TH.inaccuracy ? 'inaccuracy' : loss <= TH.mistake ? 'mistake' : 'blunder';
  };

  /* ------------------------------------------------------------------ précision */
  /* la formule de chess.com n'est pas publique : celle-ci en est une approximation, réglée sur 36 parties (72 camps, de 600 à 3400 Elo).
     Écart moyen avec chess.com : moins de 3 points (la formule de Lichess : près de 7, et plus de 10 sous 1000 Elo). */
  function accuracyOf(color, moves) {
    const own = moves.filter((m) => m.color === color);
    if (!own.length) return null;
    const mean = own.reduce((t, m) => t + Math.min(30, m.loss * 100), 0) / own.length; // un seul coup catastrophique ne compte pas plus que 30 %
    return +(100 * Math.exp(-0.105 * mean)).toFixed(1);
  }

  /* ------------------------------------------------------------------ classification */
  /* input : { sans[], evals[] (n+1), bookPly?, bookExact?, bestUcis?[], eng?: { [ply]: { lines: [{uci, ep}] } } }   opt : { superBrilliant, mateMax } */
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
    if (n) { // position finale : mat ou pat connus avec certitude
      if (c.isCheckmate()) ev[n] = { mate: moves[n - 1].color === 'w' ? 1 : -1, terminal: true };
      else if (c.isStalemate() || c.isDraw()) ev[n] = { cp: 0, terminal: true };
    }
    // 1re passe : pertes de points attendus. Quand le moteur local a évalué le meilleur coup ET le coup joué dans la même recherche
    // (eng[i].lines + eng[i].played), la perte se lit directement : pas de comparaison entre deux calculs (position avant / position après)
    // qui ne voient pas aussi loin. Plus juste (écart moyen avec la précision de chess.com : 2,36 points contre 2,42 sur 36 parties)
    // et c'est le même calcul que « réessayer » et l'exploration : un même coup a le même verdict partout.
    moves.forEach((m, i) => {
      m.epBefore = R.ep(ev[i], m.color); m.epAfter = R.ep(ev[i + 1], m.color);
      const e = input.eng && input.eng[i], top = e && e.lines && e.lines[0];
      const pl = top && (e.lines.find((l) => l.uci === m.uci) || (e.played && e.played.uci === m.uci ? e.played : null));
      if (pl) { m.epBefore = top.ep; m.epAfter = pl.ep; m.same = true; m.depth = e.depth || null; }
      m.loss = Math.max(0, m.epBefore - m.epAfter); m.evalBefore = ev[i]; m.evalAfter = ev[i + 1];
    });
    const mateFor = (e, color) => (isMate(e) && (e.mate > 0) === (color === 'w') ? Math.abs(e.mate) : null);
    const epOf = (cp) => R.ep({ cp }, 'w'), WON = epOf(600), BETTER = epOf(110), HOLDS = epOf(-50); // repères exprimés en centipions, indépendants de la courbe
    // fin de théorie donnée par chess.com (bookExact) : déjà exacte. Celle de Lichess ne nomme que les positions connues : les 2 coups suivants, s'ils sont bons, restent de la théorie
    const bookEnd = input.bookPly ? input.bookPly + (input.bookExact ? 0 : 2) : 0;
    // 2e passe : classes
    moves.forEach((m, i) => {
      const prev = i > 0 ? moves[i - 1] : null, loss = m.loss, eng = input.eng && input.eng[i];
      const engBest = eng && eng.lines && eng.lines[0] ? eng.lines[0].uci : null;
      const known = (m.same && engBest) || (input.bestUcis && input.bestUcis[i]) || engBest || null; // même recherche : son meilleur coup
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
        // brillant : vrai sacrifice de matériel + coup (quasi) parfait + on n'est pas déjà gagnant / on ne perd pas après
        if (loss <= 0.03) m.sacNet = R.sacrificeNet(m.fenBefore, m.uci);
        const sac = m.sacNet != null && m.sacNet <= -2;
        const mateAfter = mateFor(ev[i + 1], m.color), mateBefore = mateFor(ev[i], m.color);
        if (sac && good && m.epAfter >= HOLDS && m.epBefore <= WON) cls = 'brilliant';
        // super brillant : le sacrifice mène à un MAT FORCÉ et il est nécessaire. Un mat ordinaire n'en est jamais un : mater tout de suite = « meilleur » (voir plus haut), et sans sacrifice non plus.
        const alt = eng && eng.lines ? eng.lines.find((l) => l.uci !== m.uci) : null;
        const altMate = alt && alt.mate != null && (alt.mate > 0) === (m.color === 'w') ? Math.abs(alt.mate) : null;
        const needed = altMate == null || altMate > mateAfter + 1; // si un autre coup mate aussi vite, sacrifier n'avait rien d'obligatoire
        if (o.superBrilliant && sac && good && needed && mateAfter != null && mateAfter <= o.mateMax && !(mateBefore != null && mateAfter > mateBefore + 2)) { cls = 'superBrilliant'; m.mateIn = mateAfter + 1; }
        if (cls !== 'brilliant' && cls !== 'superBrilliant') {
          // génial : seul bon coup (le 2e meilleur perd nettement), vérifié par le moteur local
          if (eng && eng.lines && eng.lines.length >= 2) {
            const a = eng.lines[0], b = eng.lines[1], recap = prev && prev.captured && m.captured && prev.to === m.to;
            if (a.uci === m.uci && a.ep - b.ep >= 0.065 && a.ep >= epOf(-470) && !recap && !(a.ep >= epOf(945) && b.ep >= epOf(600))) { cls = 'great'; m.gap = a.ep - b.ep; }
          }
          // manqué : l'adversaire vient de se tromper (son dernier coup, ou l'avant-dernier si on n'a pas encore gâché l'avantage) et le coup laisse filer l'occasion, quelle qu'en soit l'ampleur
          const chance = (prev && prev.loss >= TH.good) || (i >= 3 && moves[i - 3].loss >= TH.good && moves[i - 2].loss < TH.good);
          // ou un mat forcé est perdu ou nettement retardé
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

  /* positions à vérifier avec le moteur local (2 lignes) : les moments critiques d'abord (coups excellents, sacrifices), puis tous les autres pour savoir si le coup joué était vraiment le meilleur */
  R.engineCandidates = function (res, input, max) {
    const out = [];
    res.moves.forEach((m, i) => {
      if (m.legal === 1 || m.mate || m.cls === 'book') return;
      if (m.cls === 'superBrilliant') { out.push({ i, score: 9 }); return; } // vérifie que le sacrifice était bien nécessaire
      if (m.cls === 'brilliant' || m.loss > 0.03 || m.epBefore < R.ep({ cp: -470 }, 'w') || m.epBefore > R.ep({ cp: 945 }, 'w')) { out.push({ i, score: 0 }); return; }
      const prev = i > 0 ? res.moves[i - 1] : null;
      let score = 0;
      if (prev && prev.loss >= 0.08) score += 3;           // il faut punir une erreur
      if (m.captured || m.check) score += 2;               // moment tactique
      if (m.epBefore <= 0.5) score += 1;                   // défense « seul coup »
      out.push({ i, score });
    });
    out.sort((a, b) => b.score - a.score || a.i - b.i);
    return out.slice(0, max || 400).map((x) => x.i);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})(typeof globalThis !== 'undefined' ? globalThis : this);
