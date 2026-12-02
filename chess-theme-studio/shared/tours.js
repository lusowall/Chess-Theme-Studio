/* Visites guidées de la page Analyse (une par onglet, précédée d'une présentation de la page la 1re fois) et de la page de revue,
   avec le moteur shared/tour.js. Textes en français et en anglais (les autres langues de l'interface prennent l'anglais).
   Le bouton « 🎓 Visite guidée » de l'en-tête la lance (un point vert tant qu'elle n'a jamais été ouverte).
   Vue : chrome.storage.local cxTour = { analyse, review, studio : date }. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {}), A = root.CXA;
  if (!A || !CX.Tour) return;
  const T = A.t;
  A.extend({
    tgBtn: { fr: 'Visite guidée', en: 'Guided tour' },
    tgNext: { fr: 'Suivant →', en: 'Next →' }, tgPrev: { fr: '← Précédent', en: '← Back' }, tgSkip: { fr: 'Passer', en: 'Skip' }, tgDone: { fr: 'C\'est parti !', en: 'Let\'s go!' },
    tgAnaT: { fr: '📊 La page Analyse', en: '📊 The Analysis page' },
    tgAna: { fr: 'Ici, l\'extension étudie tes parties pour te dire quoi travailler. Tout se calcule sur ton ordinateur, et rien ne t\'aide pendant une partie.', en: 'Here the extension studies your games to tell you what to work on. Everything is computed on your computer, and nothing helps you during a game.' },
    tgTabsT: { fr: '🗂 Quatre onglets', en: '🗂 Four tabs' },
    tgTabs: { fr: '{a} : tes ouvertures. {b} : analyser tes parties. {c} : toutes tes revues. {d} : ton plan et ta séance du jour.', en: '{a}: your openings. {b}: analyse your games. {c}: all your reviews. {d}: your plan and daily session.' },
    tgProfT: { fr: '👤 Ton profil', en: '👤 Your profile' },
    tgProf: { fr: 'Ton pseudo chess.com ou Lichess, et tes autres comptes : les parties étudiées viennent d\'eux.', en: 'Your chess.com or Lichess username, and your other accounts: the games studied come from them.' },
    tgRcT: { fr: '📈 Ton classement', en: '📈 Your rating' },
    tgRc: { fr: 'Ton Elo et sa courbe. Un clic : une autre cadence.', en: 'Your rating and its curve. One click: another time control.' },
    tgO1T: { fr: '♟ Tes ouvertures', en: '♟ Your openings' },
    tgO1: { fr: 'Choisis combien de parties regarder, ta couleur et la cadence, puis charge-les.', en: 'Choose how many games to look at, your colour and the time control, then load them.' },
    tgO2T: { fr: '🌳 L\'arbre de tes coups', en: '🌳 The tree of your moves' },
    tgO2: { fr: 'Pour chaque coup : combien de parties et ton score. Clique un coup pour avancer ; vert = tu y marques bien, rouge = mal.', en: 'For each move: how many games and your score. Click a move to go on; green = you score well there, red = badly.' },
    tgA1T: { fr: '⏱️ Les cadences', en: '⏱️ Time controls' },
    tgA1: { fr: 'Coche les cadences à analyser. Tout coché = toutes tes parties.', en: 'Tick the time controls to analyse. All ticked = all your games.' },
    tgA2: { fr: 'Analyse tes dernières parties avec Stockfish, sur ta machine et sans limite. L\'aperçu dit combien sont nouvelles et le temps que ça prendra.', en: 'Analyses your latest games with Stockfish, on your machine and without limit. The preview tells how many are new and how long it will take.' },
    tgA3T: { fr: '🤖 Analyse automatique', en: '🤖 Automatic analysis' },
    tgA3: { fr: 'Coche-la pour que tes nouvelles parties soient analysées toutes seules, jamais pendant une partie en cours.', en: 'Tick it so your new games get analysed on their own, never during a game in progress.' },
    tgR1T: { fr: '📁 Dossiers et filtres', en: '📁 Folders and filters' },
    tgR1: { fr: 'Range tes revues dans des dossiers, cherche un joueur ou une ouverture, trie et filtre.', en: 'File your reviews into folders, search a player or an opening, sort and filter.' },
    tgR2T: { fr: '📋 Toutes tes revues', en: '📋 All your reviews' },
    tgR2: { fr: 'Chaque ligne est une partie analysée : clique dessus pour rouvrir sa revue, sans rien recalculer.', en: 'Each line is an analysed game: click it to reopen its review, without computing anything again.' },
    tgR3T: { fr: '💾 Ta sauvegarde', en: '💾 Your backup' },
    tgR3: { fr: 'Toutes tes données dans un seul fichier : télécharge-le de temps en temps, et restaure-le sur un autre ordinateur.', en: 'All your data in one file: download it now and then, and restore it on another computer.' },
    tgP1T: { fr: '⚙️ Quelles parties ?', en: '⚙️ Which games?' },
    tgP1: { fr: 'Les filtres : nombre de parties, cadence, couleur, compte. Le bilan se calcule sur cette sélection.', en: 'The filters: number of games, time control, colour, account. The report is computed on this selection.' },
    tgP2T: { fr: '🎯 Ton plan', en: '🎯 Your plan' },
    tgP2: { fr: 'Ce qui rapporte le plus de points à ton niveau, dans l\'ordre. Le niveau se change à droite ; tout le reste reste disponible.', en: 'What gains you the most points at your level, in order. Change the level on the right; everything else stays available.' },
    tgP3T: { fr: '🧭 Les sections', en: '🧭 The sections' },
    tgP3: { fr: 'Saute à une section. Un clic sur son titre la replie ou la rouvre.', en: 'Jump to a section. A click on its title folds or reopens it.' },
    tgP4T: { fr: '📅 Ta séance du jour', en: '📅 Your daily session' },
    tgP4: { fr: 'Quelques minutes par jour : tes erreurs à retrouver, une finale, des problèmes. Le meilleur endroit pour commencer.', en: 'A few minutes a day: your mistakes to find again, an endgame, puzzles. The best place to start.' },
    tgP5T: { fr: '♔ Les finales', en: '♔ Endgames' },
    tgP5: { fr: 'Les finales essentielles à savoir gagner, vérifiées par la base de finales de Lichess.', en: 'The essential endgames to know how to win, checked by the Lichess tablebase.' },
    tgP6T: { fr: '📊 Ton bilan', en: '📊 Your report' },
    tgP6: { fr: 'Tes points faibles, tes défaites, la qualité de tes coups, avec des vidéos pour progresser.', en: 'Your weak points, your losses, the quality of your moves, with videos to improve.' },
    tgEndT: { fr: '🏁 À toi !', en: '🏁 Your turn!' },
    tgEndA: { fr: 'Le bouton « 🎓 Visite guidée » explique l\'onglet ouvert, quand tu veux.', en: 'The “🎓 Guided tour” button explains the open tab, whenever you want.' },
    tgV0T: { fr: '🔬 Ta revue', en: '🔬 Your review' },
    tgV0: { fr: 'Ta partie coup par coup, avec l\'avis du moteur. Je te montre où tout se trouve.', en: 'Your game move by move, with the engine\'s opinion. Let me show you where everything is.' },
    tgV1T: { fr: '♟ L\'échiquier', en: '♟ The board' },
    tgV1: { fr: 'Avance avec ◀ ▶ ou les flèches du clavier. Joue un autre coup sur l\'échiquier pour explorer une variante.', en: 'Step with ◀ ▶ or the arrow keys. Play another move on the board to explore a line.' },
    tgV2T: { fr: '📏 La barre d\'évaluation', en: '📏 The evaluation bar' },
    tgV2: { fr: 'Qui est mieux, et de combien, après chaque coup.', en: 'Who is better, and by how much, after each move.' },
    tgV3T: { fr: '💬 Le commentaire', en: '💬 The comment' },
    tgV3: { fr: 'Le classement du coup (brillant, meilleur, imprécision, gaffe…) et pourquoi.', en: 'The move\'s rating (brilliant, best, inaccuracy, blunder…) and why.' },
    tgV4T: { fr: '📈 La courbe', en: '📈 The graph' },
    tgV4: { fr: 'Toute la partie d\'un coup d\'œil : clique dessus pour sauter à un moment.', en: 'The whole game at a glance: click it to jump to a moment.' },
    tgV5T: { fr: '🎯 Entraîne-toi', en: '🎯 Practise' },
    tgV5: { fr: 'Rejoue tes erreurs, fais des problèmes sur tes points faibles, revois la théorie ou rejoue la position contre le moteur.', en: 'Replay your mistakes, solve puzzles on your weak points, review the theory or replay the position against the engine.' },
    tgV6T: { fr: '📋 Résumé et coups', en: '📋 Summary and moves' },
    tgV6: { fr: 'Le résumé : ta précision, le récit de la partie et ses moments clés. Les coups : la liste complète, classée.', en: 'The summary: your accuracy, the story of the game and its key moments. The moves: the full list, rated.' },
    tgV7T: { fr: '⏯ Les commandes', en: '⏯ The controls' },
    tgV7: { fr: 'Lecture automatique, ⚙ arrêts sur les moments importants, ➚ flèche du meilleur coup, ⇅ retourner l\'échiquier.', en: 'Autoplay, ⚙ stops on the important moments, ➚ best-move arrow, ⇅ flip the board.' },
    tgV8T: { fr: '🗂 Tes autres revues', en: '🗂 Your other reviews' },
    tgV8: { fr: 'Toutes tes parties déjà analysées, à rouvrir d\'un clic.', en: 'All your games already analysed, to reopen in one click.' },
    tgEndV: { fr: 'Le bouton 🎓 en haut relance cette visite quand tu veux.', en: 'The 🎓 button at the top restarts this tour whenever you want.' }
  });

  const q = (s) => document.querySelector(s);
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const vis = (e) => !!(e && e.isConnected && e.getClientRects().length && (!e.checkVisibility || e.checkVisibility()) && e.getBoundingClientRect().height > 4);
  const elOf = (s) => (typeof s.el === 'function' ? s.el() : s.el ? q(s.el) : null);
  const step = (el, title, text) => ({ el, title, text });
  const keep = (steps) => steps.filter((s) => !s.el || vis(elOf(s))); // une zone absente (pas de données, mode aveugle…) : étape sautée
  const until = (test, ms) => new Promise((res) => { const t0 = Date.now(); (function poll() { let v = null; try { v = test(); } catch (e) { /* pas encore */ } if (v || Date.now() - t0 > ms) return res(v); setTimeout(poll, 100); })(); });
  const labels = () => ({ next: T('tgNext'), prev: T('tgPrev'), skip: T('tgSkip'), done: T('tgDone') });
  const getTour = () => new Promise((r) => (hasChrome ? chrome.storage.local.get('cxTour', (x) => r((x && x.cxTour) || {})) : r({})));
  const setTour = async (patch) => { if (!hasChrome) return; const t = await getTour(); chrome.storage.local.set({ cxTour: Object.assign(t, patch) }); };
  const mark = (k) => setTour({ [k]: Date.now() });

  /* ---------------------------------------------------------------- page Analyse */
  const curTab = () => { const b = q('.tabs .tab.on'); return b ? b.dataset.tab : 'open'; };
  const READY = { open: '#tab-open .card', ana: '#auto-card h2', revues: '#revues-box .card', prog: '#pg-plan' };
  const TABSTEPS = {
    open: () => [step('#tab-open .card', T('tgO1T'), T('tgO1')), step('#o-tree .card', T('tgO2T'), T('tgO2'))],
    ana: () => [step('#tc-card', T('tgA1T'), T('tgA1')), step('.upcard', '🔄 ' + T('upTitle'), T('tgA2')), step('#auto-card', T('tgA3T'), T('tgA3'))],
    revues: () => [step('#revues-box .libtop', T('tgR1T'), T('tgR1')), step('#revues-box .card.lib', T('tgR2T'), T('tgR2')), step('#backup-box', T('tgR3T'), T('tgR3'))],
    prog: () => [step('#tab-prog .pfd', T('tgP1T'), T('tgP1')), step('#pg-plan', T('tgP2T'), T('tgP2')), step('#tab-prog .pnav', T('tgP3T'), T('tgP3')),
      step('#pg-session', T('tgP4T'), T('tgP4')), step('#pg-eg', T('tgP5T'), T('tgP5')), step('#ps-bilan .psech', T('tgP6T'), T('tgP6'))]
  };
  async function analyse(intro) {
    if (CX.Tour.active()) return;
    const t = curTab();
    await until(() => vis(q(READY[t])), 4000);
    const tab = (k) => { const b = q('.tabs .tab[data-tab="' + k + '"]'); return b ? b.textContent.trim() : k; };
    const steps = (intro ? [step(null, T('tgAnaT'), T('tgAna')),
      step('.tabs', T('tgTabsT'), T('tgTabs', { a: tab('open'), b: tab('ana'), c: tab('revues'), d: tab('prog') })),
      step('#profile', T('tgProfT'), T('tgProf')), step('#rating-card .rc', T('tgRcT'), T('tgRc'))] : [])
      .concat((TABSTEPS[t] || (() => []))(), [step('#btn-tour', T('tgEndT'), T('tgEndA'))]);
    window.scrollTo(0, 0);
    CX.Tour.run(keep(steps), { labels: labels(), onEnd: () => mark('analyse') });
  }

  /* ---------------------------------------------------------------- page de revue */
  function review() {
    if (CX.Tour.active()) return;
    CX.Tour.run(keep([step(null, T('tgV0T'), T('tgV0')), step('#board', T('tgV1T'), T('tgV1')), step('#evalbar', T('tgV2T'), T('tgV2')),
      step('#comment', T('tgV3T'), T('tgV3')), step('#graphCard', T('tgV4T'), T('tgV4')), step('#actbar', T('tgV5T'), T('tgV5')),
      step('#tabs', T('tgV6T'), T('tgV6')), step('.controls', T('tgV7T'), T('tgV7')), step('#btn-history', T('tgV8T'), T('tgV8')),
      step('#btn-tour', T('tgEndT'), T('tgEndV'))]), { labels: labels(), onEnd: () => mark('review') });
  }

  /* ---------------------------------------------------------------- le bouton « 🎓 Visite guidée » de l'en-tête explique la page ;
     un petit point vert tant que sa visite n'a jamais été ouverte (rien ne s'affiche par-dessus la page) */
  const isAnalyse = !!q('.tabs .tab[data-tab="prog"]'), isReview = !!q('#comment') && !!q('#evalbar');
  const btn = q('#btn-tour'), page = isAnalyse ? 'analyse' : isReview ? 'review' : null;
  if (btn && page) {
    getTour().then((t) => btn.classList.toggle('new', !t[page]));
    btn.addEventListener('click', () => { btn.classList.remove('new'); if (isReview) review(); else getTour().then((t) => analyse(!t.analyse)); });
  }
  CX.Tours = { analyse, review };
})(typeof globalThis !== 'undefined' ? globalThis : this);
