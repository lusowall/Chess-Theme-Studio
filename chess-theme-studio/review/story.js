/* « Le récit de ta partie » : quelques phrases en tête du bilan de la revue — ton ouverture et qui a quitté la théorie, la première
   prise d'avantage, le tournant, les occasions manquées, la fin (et ce qu'elle cache), la pendule, la précision.
   Fonction pure build(d, T) → [phrases], utilisable dans Node (tests). d : {
     me: 'w' | 'b', moves: RES.moves (cls, color, ply, san, mate, evalBefore, evalAfter, loss — évaluations vues des Blancs),
     ep: (éval vue des Blancs) => points attendus de ton camp (0 à 1), fmt: (éval) => texte (+1.2, −M3 ; l'éval lui arrive déjà dans ton camp),
     opening, theory: { ply, mine, m } | null, winner: 'white' | 'black' | null, status, flag: 'me' | 'opp' | null,
     clk: [secondes restantes après chaque demi-coup] | null, tc: { base, inc } | null, acc: { w, b } } */
(function (root) {
  'use strict';
  const GLYPH = { blunder: '??', mistake: '?', miss: '?', inaccuracy: '?!', brilliant: '!!', superBrilliant: '!!', great: '!' };
  const moveNo = (m) => Math.floor(m.ply / 2) + 1;
  const label = (m, glyph) => `${moveNo(m)}${m.color === 'w' ? '.' : '…'}${m.san}${glyph === false ? '' : GLYPH[m.cls] || ''}`;
  const flipE = (e) => (!e ? e : Object.assign({}, e, { cp: e.cp == null ? e.cp : -e.cp, mate: e.mate == null ? e.mate : -e.mate }));
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return s >= 60 ? Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s' : s + ' s'; };
  const DRAWS = ['repetition', 'stalemate', 'agreed', 'insufficient', '50move', 'timevsinsufficient'];

  function build(d, T) {
    const me = d.me === 'b' ? 'b' : 'w', op = me === 'w' ? 'b' : 'w', mv = (d.moves || []).filter((m) => m && m.san), out = [];
    if (!mv.length) return out;
    const mine = (e) => (me === 'w' ? e : flipE(e));
    const ev = (e) => d.fmt(mine(e)), P = (e) => d.ep(e);
    const cpMe = (e) => { const x = mine(e); return !x ? 0 : x.mate != null && x.mate !== 0 ? (x.mate > 0 ? 1e4 : -1e4) : x.cp || 0; };
    const join = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' ' + T('stAnd') + ' ' + a[a.length - 1] : a[0] || '');

    // 1. l'ouverture, et qui en est sorti le premier
    const col = T(me === 'w' ? 'stWhite' : 'stBlack'), th = d.theory && d.theory.m ? d.theory : null;
    out.push(d.opening ? T('stOpen', { o: d.opening, c: col }) : T('stOpenNo', { c: col }));
    if (th) out.push(T(th.mine ? 'stThMine' : 'stThOpp', { n: moveNo(th.m), m: label(th.m, false) }));

    // 2. la première prise d'avantage nette (±1,5 qui tient au coup suivant), d'un côté ou de l'autre
    let first = null;
    for (let i = th ? th.ply : 0; i < mv.length && !first; i++) {
      const was = cpMe(mv[i].evalBefore), a = cpMe(mv[i].evalAfter), b = i + 1 < mv.length ? cpMe(mv[i + 1].evalAfter) : a;
      if (Math.abs(was) < 150 && Math.abs(a) >= 150 && Math.abs(b) >= 100 && Math.sign(a) === Math.sign(b)) first = { m: mv[i], up: a > 0 };
    }
    if (first) {
      const m = first.m, byMe = m.color === me;
      out.push(T(first.up ? (byMe ? 'stAdvMe' : 'stAdvGift') : (byMe ? 'stDisMe' : 'stDisOpp'), { n: moveNo(m), m: label(m), e: ev(m.evalAfter) }));
    }

    // 3. le tournant : la plus grosse bascule (gaffe, erreur ou occasion manquée, des deux côtés)
    let turn = null;
    mv.forEach((m) => { if (!['blunder', 'mistake', 'miss'].includes(m.cls)) return; const dp = P(m.evalAfter) - P(m.evalBefore); if (!turn || Math.abs(dp) > Math.abs(turn.dp)) turn = { m, dp }; });
    if (turn && Math.abs(turn.dp) >= 0.2 && !(first && first.m === turn.m)) out.push(T(turn.m.color === me ? 'stTurnMe' : 'stTurnOpp', { n: moveNo(turn.m), m: label(turn.m), a: ev(turn.m.evalBefore), b: ev(turn.m.evalAfter) }));

    // 4. tes occasions manquées (hors tournant)
    const misses = mv.filter((m) => m.color === me && m.cls === 'miss' && !(turn && turn.m === m) && !(first && first.m === m));
    if (misses.length) out.push(T(misses.length > 1 ? 'stMissP' : 'stMiss', { n: misses.length, m: label(misses[0]) }));

    // 5. la fin, et ce qu'elle cache
    const last = mv[mv.length - 1], st = String(d.status || '').toLowerCase();
    const winner = d.winner || (last.mate ? (last.color === 'w' ? 'white' : 'black') : null), won = winner === (me === 'w' ? 'white' : 'black'), lost = !!winner && !won;
    const how = last.mate || /mate/.test(st) ? 'Mate' : d.flag || /timeout|outoftime|time$/.test(st) ? 'Time' : /resign/.test(st) ? 'Resign' : /abandon/.test(st) ? 'Abandon' : '';
    const drawKind = !winner ? DRAWS.find((k) => st.includes(k)) || (/draw|nulle/.test(st) || (last.evalAfter && last.evalAfter.terminal && !last.mate) ? '' : null) : null;
    if (won) out.push(T('stWon' + how)); else if (lost) out.push(T('stLost' + how)); else if (drawKind != null) out.push(T(drawKind ? 'stDraw_' + drawKind : 'stDraw'));
    const pts = mv.map((m) => P(m.evalAfter)), body = pts.slice(0, Math.max(0, pts.length - 2));
    const maxI = body.length ? body.indexOf(Math.max(...body)) : -1, minI = body.length ? body.indexOf(Math.min(...body)) : -1;
    if (won && minI >= 0 && pts[minI] <= 0.2) out.push(T('stComeback', { e: ev(mv[minI].evalAfter), n: moveNo(mv[minI]) }));
    else if (lost && maxI >= 0 && pts[maxI] >= 0.8) out.push(T('stThrown', { e: ev(mv[maxI].evalAfter), n: moveNo(mv[maxI]) }));
    else if (drawKind != null && maxI >= 0 && pts[maxI] >= 0.8) out.push(T('stDrawWon', { e: ev(mv[maxI].evalAfter), n: moveNo(mv[maxI]) }));
    if (lost && how === 'Time' && pts[pts.length - 1] >= 0.55) out.push(T('stTimeBetter', { e: ev(last.evalAfter) }));

    // 6. la pendule : ta plus longue réflexion, ton passage sous 10 % du temps
    const tc = d.tc, clk = d.clk;
    if (tc && tc.base > 0 && Array.isArray(clk) && clk.length >= mv.length) {
      let prev = tc.base, longest = null, tt = null;
      mv.forEach((m, i) => {
        if (m.color !== me || clk[i] == null) return;
        const left = +clk[i], spent = prev - left + (tc.inc || 0);
        if (!longest || spent > longest.s) longest = { m, s: spent };
        if (!tt && left < 0.1 * tc.base && tc.base >= 60) tt = { m, left };
        prev = left;
      });
      if (longest && longest.s >= Math.max(20, 0.08 * tc.base)) out.push(T('stThink', { t: mmss(longest.s), n: moveNo(longest.m), m: label(longest.m, false) }));
      if (tt) out.push(T(lost && how === 'Time' ? 'stTTLost' : 'stTT', { n: moveNo(tt.m), t: mmss(tt.left) }));
    }

    // 7. précision et coups marquants
    const a = d.acc || {};
    if (a[me] != null) out.push(T(a[op] != null ? 'stAcc' : 'stAccMe', { a: (+a[me]).toFixed(1), b: a[op] != null ? (+a[op]).toFixed(1) : '' }));
    const cnt = {}; mv.forEach((m) => { if (m.color === me) cnt[m.cls] = (cnt[m.cls] || 0) + 1; });
    const list = (ks) => ks.filter((k) => cnt[k]).map((k) => T('stK_' + k + (cnt[k] > 1 ? 'P' : ''), { n: cnt[k] }));
    const bad = list(['blunder', 'mistake', 'miss', 'inaccuracy']), good = list(['superBrilliant', 'brilliant', 'great']);
    out.push(bad.length ? T(good.length ? 'stCountBoth' : 'stCountBad', { b: join(bad), g: join(good) }) : good.length ? T('stCountGood', { g: join(good) }) : T('stClean'));
    return out;
  }

  if (root.CXA) root.CXA.extend({
    stTitle: { fr: '📖 Le récit de ta partie', en: '📖 The story of your game' },
    stWhite: { fr: 'les Blancs', en: 'White' }, stBlack: { fr: 'les Noirs', en: 'Black' }, stAnd: { fr: 'et', en: 'and' },
    stOpen: { fr: 'Ouverture : {o}, tu avais {c}.', en: 'Opening: {o}, you had {c}.' }, stOpenNo: { fr: 'Tu avais {c}.', en: 'You had {c}.' },
    stThMine: { fr: 'Tu as quitté la théorie le premier, au coup {n} ({m}).', en: 'You left theory first, on move {n} ({m}).' },
    stThOpp: { fr: 'Ton adversaire a quitté la théorie le premier, au coup {n} ({m}).', en: 'Your opponent left theory first, on move {n} ({m}).' },
    stAdvMe: { fr: 'Tu as pris l\'avantage au coup {n} avec {m} ({e}).', en: 'You took the advantage on move {n} with {m} ({e}).' },
    stAdvGift: { fr: 'Au coup {n}, {m} de ton adversaire t\'a donné l\'avantage ({e}).', en: 'On move {n}, your opponent\'s {m} gave you the advantage ({e}).' },
    stDisMe: { fr: 'Au coup {n}, {m} t\'a mis en difficulté ({e}).', en: 'On move {n}, {m} put you in trouble ({e}).' },
    stDisOpp: { fr: 'Ton adversaire a pris l\'avantage au coup {n} avec {m} ({e}).', en: 'Your opponent took the advantage on move {n} with {m} ({e}).' },
    stTurnMe: { fr: 'Le tournant : ton {m} au coup {n}, qui fait passer la partie de {a} à {b}.', en: 'The turning point: your {m} on move {n}, from {a} to {b}.' },
    stTurnOpp: { fr: 'Le tournant : {m} de ton adversaire au coup {n}, de {a} à {b}.', en: 'The turning point: your opponent\'s {m} on move {n}, from {a} to {b}.' },
    stMiss: { fr: 'Tu as laissé passer une occasion avec {m}.', en: 'You let a chance slip with {m}.' },
    stMissP: { fr: 'Tu as laissé passer {n} occasions, dont {m}.', en: 'You let {n} chances slip, including {m}.' },
    stWonMate: { fr: 'Tu as gagné par échec et mat.', en: 'You won by checkmate.' }, stWonTime: { fr: 'Tu as gagné au temps.', en: 'You won on time.' },
    stWonResign: { fr: 'Ton adversaire a abandonné.', en: 'Your opponent resigned.' }, stWonAbandon: { fr: 'Ton adversaire a quitté la partie.', en: 'Your opponent abandoned the game.' }, stWon: { fr: 'Tu as gagné.', en: 'You won.' },
    stLostMate: { fr: 'Tu as été maté.', en: 'You were checkmated.' }, stLostTime: { fr: 'Tu as perdu au temps.', en: 'You lost on time.' },
    stLostResign: { fr: 'Tu as abandonné.', en: 'You resigned.' }, stLostAbandon: { fr: 'Tu as quitté la partie.', en: 'You abandoned the game.' }, stLost: { fr: 'Tu as perdu.', en: 'You lost.' },
    stDraw: { fr: 'La partie est nulle.', en: 'The game is a draw.' }, stDraw_repetition: { fr: 'Nulle par répétition.', en: 'Draw by repetition.' }, stDraw_stalemate: { fr: 'Nulle par pat.', en: 'Draw by stalemate.' },
    stDraw_agreed: { fr: 'Nulle d\'un commun accord.', en: 'Draw by agreement.' }, stDraw_insufficient: { fr: 'Nulle : matériel insuffisant.', en: 'Draw: insufficient material.' },
    stDraw_50move: { fr: 'Nulle : règle des 50 coups.', en: 'Draw: 50-move rule.' }, stDraw_timevsinsufficient: { fr: 'Nulle : temps écoulé, mais pas assez de matériel pour gagner.', en: 'Draw: time ran out, but not enough material to win.' },
    stComeback: { fr: 'Belle remontée : tu étais à {e} au coup {n}.', en: 'Nice comeback: you were at {e} on move {n}.' },
    stThrown: { fr: 'Dommage : tu étais gagnant ({e}) au coup {n}.', en: 'Too bad: you were winning ({e}) on move {n}.' },
    stDrawWon: { fr: 'Tu as été gagnant ({e}) au coup {n} : une nulle qui laisse des regrets.', en: 'You were winning ({e}) on move {n}: a draw with regrets.' },
    stTimeBetter: { fr: 'Et pourtant, la position était pour toi ({e}).', en: 'And yet the position was yours ({e}).' },
    stThink: { fr: 'Ta plus longue réflexion : {t} au coup {n} ({m}).', en: 'Your longest think: {t} on move {n} ({m}).' },
    stTT: { fr: 'Tu es passé sous les 10 % de ta pendule au coup {n} (il te restait {t}).', en: 'You dropped under 10 % of your clock on move {n} ({t} left).' },
    stTTLost: { fr: 'Tu étais en zeitnot dès le coup {n}.', en: 'You were in time trouble from move {n}.' },
    stAcc: { fr: 'Précision : {a} contre {b} pour ton adversaire.', en: 'Accuracy: {a} against {b} for your opponent.' }, stAccMe: { fr: 'Ta précision : {a}.', en: 'Your accuracy: {a}.' },
    stCountBad: { fr: 'De ton côté : {b}.', en: 'On your side: {b}.' }, stCountGood: { fr: 'De ton côté : {g}, et aucune erreur.', en: 'On your side: {g}, and no mistakes.' },
    stCountBoth: { fr: 'De ton côté : {b}, mais aussi {g}.', en: 'On your side: {b}, but also {g}.' }, stClean: { fr: 'Aucune erreur de ta part : une partie propre.', en: 'No mistakes on your side: a clean game.' },
    stK_blunder: { fr: '{n} gaffe', en: '{n} blunder' }, stK_blunderP: { fr: '{n} gaffes', en: '{n} blunders' },
    stK_mistake: { fr: '{n} erreur', en: '{n} mistake' }, stK_mistakeP: { fr: '{n} erreurs', en: '{n} mistakes' },
    stK_miss: { fr: '{n} occasion manquée', en: '{n} miss' }, stK_missP: { fr: '{n} occasions manquées', en: '{n} misses' },
    stK_inaccuracy: { fr: '{n} imprécision', en: '{n} inaccuracy' }, stK_inaccuracyP: { fr: '{n} imprécisions', en: '{n} inaccuracies' },
    stK_superBrilliant: { fr: '{n} coup super brillant', en: '{n} super brilliant move' }, stK_superBrilliantP: { fr: '{n} coups super brillants', en: '{n} super brilliant moves' },
    stK_brilliant: { fr: '{n} coup brillant', en: '{n} brilliant move' }, stK_brilliantP: { fr: '{n} coups brillants', en: '{n} brilliant moves' },
    stK_great: { fr: '{n} coup « Excellent »', en: '{n} great move' }, stK_greatP: { fr: '{n} coups « Excellent »', en: '{n} great moves' }
  });

  const S = { build, label, mmss };
  root.CXStory = S;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof globalThis !== 'undefined' ? globalThis : this);
