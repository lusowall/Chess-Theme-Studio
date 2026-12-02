/* Analyse à l'aveugle : tu notes toi-même tes coups dans la revue, sans voir le moteur (gaffe, erreur, manqué, imprécision, ou
   excellent, brillant ; sans étiquette = un coup normal), puis tu révèles et tu compares.
   Seuls tes coups comptent, hors théorie et coups forcés. Les coups marquants sont ceux que le moteur classe gaffe, erreur, manqué,
   imprécision, excellent ou brillant : la bonne étiquette rapporte 1 point, la bonne famille (mauvais coup ou très bon coup) ½ point.
   Une fausse alerte (un coup normal que tu as marqué) enlève ½ point. Note sur 100 = points / coups marquants.
   Fonction pure score(moves, labels, me), utilisable dans Node (tests). */
(function (root) {
  'use strict';
  // tes étiquettes, du meilleur au pire ; 'ok' = rien à signaler (la valeur sans étiquette)
  const LABELS = ['brilliant', 'great', 'ok', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  const GLYPH = { brilliant: '!!', great: '!', ok: '✓', inaccuracy: '?!', mistake: '?', miss: '✗', blunder: '??' };
  const SKIP = ['book', 'forced'];
  const norm = (cls) => (cls === 'superBrilliant' ? 'brilliant' : ['best', 'excellent', 'good'].includes(cls) ? 'ok' : cls);
  const FAM = (l) => (l === 'brilliant' || l === 'great' ? 'top' : ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(l) ? 'bad' : 'ok');
  /* moves : RES.moves (classés) ; labels : { demi-coup: étiquette } ; me : 'w' | 'b' */
  function score(moves, labels, me) {
    labels = labels || {};
    let n = 0, hit = 0, fa = 0, mine = 0;
    const rows = [];
    (moves || []).forEach((m) => {
      if (!m || m.color !== me || SKIP.includes(m.cls)) return;
      mine++;
      const eng = norm(m.cls), you = LABELS.includes(labels[m.ply]) ? labels[m.ply] : 'ok', notable = eng !== 'ok';
      let pts = 0;
      if (notable) { n++; pts = you === eng ? 1 : FAM(you) === FAM(eng) ? 0.5 : 0; hit += pts; }
      else if (you !== 'ok') fa++;
      if (notable || you !== 'ok') rows.push({ ply: m.ply, san: m.san, color: m.color, eng, you, pts, fa: !notable });
    });
    const note = n ? Math.max(0, Math.min(100, Math.round(100 * (hit - 0.5 * fa) / n))) : Math.max(0, 100 - 20 * fa);
    return { n, hit, fa, note, mine, labeled: Object.keys(labels).filter((k) => labels[k] && labels[k] !== 'ok').length, rows };
  }
  /* un coup à toi, à noter (pas de la théorie, pas forcé) */
  const counts = (m, me) => !!m && m.color === me && !SKIP.includes(m.cls);

  if (root.CXA) root.CXA.extend({
    blTitle: { fr: '📝 Analyse à l\'aveugle', en: '📝 Blind analysis' },
    blAskT: { fr: '📝 Analyser ta partie à l\'aveugle ?', en: '📝 Analyse your game blind?' },
    blAsk: { fr: 'Avant de voir le moteur, note toi-même tes coups : gaffe, erreur, manqué, imprécision… ou excellent, brillant. Puis « Révéler » : tu vois combien tu en as trouvé, et ta note d\'analyse. Les entraîneurs le conseillent : c\'est en cherchant seul qu\'on apprend à voir ses erreurs.', en: 'Before seeing the engine, label your own moves: blunder, mistake, miss, inaccuracy… or great, brilliant. Then “Reveal”: you see how many you found, and your analysis score. Coaches advise it: searching alone is how you learn to see your mistakes.' },
    blGo: { fr: '📝 Annoter ma partie', en: '📝 Annotate my game' }, blSkip: { fr: 'Voir l\'analyse', en: 'See the analysis' },
    blNever: { fr: 'Ne plus me le proposer (réglable dans le Studio, onglet Bouton d\'analyse)', en: 'Do not offer it again (setting in the Studio, Analysis button tab)' },
    blStart: { fr: 'Avance coup par coup (→) et note tes coups marquants. Sans étiquette, un coup compte comme normal.', en: 'Step through the moves (→) and label your notable moves. Without a label, a move counts as normal.' },
    blYour: { fr: 'Ton coup {m} : comment le notes-tu ?', en: 'Your move {m}: how do you rate it?' }, blOpp: { fr: 'Coup adverse {m} : pense à sa menace, puis avance.', en: 'Opponent\'s move {m}: think about its threat, then go on.' },
    blBook: { fr: '{m} : coup de théorie, il ne compte pas.', en: '{m}: a book move, it does not count.' },
    blCount: { fr: '{a} coup(s) noté(s) sur tes {b}. Touches 1 à 7 pour noter, ← → pour avancer.', en: '{a} move(s) labelled out of your {b}. Keys 1 to 7 to label, ← → to move.' },
    blReveal: { fr: '👁 Révéler', en: '👁 Reveal' }, blGiveUp: { fr: 'Passer', en: 'Skip' },
    bl_brilliant: { fr: 'Brillant', en: 'Brilliant' }, bl_great: { fr: 'Excellent', en: 'Great' }, bl_ok: { fr: 'Normal', en: 'Normal' }, bl_inaccuracy: { fr: 'Imprécision', en: 'Inaccuracy' },
    bl_mistake: { fr: 'Erreur', en: 'Mistake' }, bl_miss: { fr: 'Manqué', en: 'Miss' }, bl_blunder: { fr: 'Gaffe', en: 'Blunder' },
    blResT: { fr: '📝 Ton analyse à l\'aveugle', en: '📝 Your blind analysis' },
    blRes: { fr: '{a} sur {b} coup(s) marquant(s) trouvé(s)', en: '{a} out of {b} notable move(s) found' }, blFa: { fr: '{n} fausse(s) alerte(s)', en: '{n} false alarm(s)' },
    blNone: { fr: 'Aucun coup marquant de ton côté : rien à trouver.', en: 'No notable move on your side: nothing to find.' },
    blRow: { fr: '{m} · toi : {y} · moteur : {e}', en: '{m} · you: {y} · engine: {e}' },
    blHow: { fr: 'Bonne étiquette = 1 point ; bonne famille (mauvais coup ou très bon coup) = ½ ; fausse alerte = −½. Note = points / coups marquants.', en: 'Right label = 1 point; right family (bad move or very good move) = ½; false alarm = −½. Score = points / notable moves.' }
  });

  const B = { LABELS, GLYPH, score, counts, norm, FAM };
  root.CXBlind = B;
  if (typeof module !== 'undefined' && module.exports) module.exports = B;
})(typeof globalThis !== 'undefined' ? globalThis : this);
