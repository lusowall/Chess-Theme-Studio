/* « Progression » (page Analyse) : le bilan global des parties de l'historique, sur le nombre de parties que tu choisis, filtré par
   cadence, méthode d'analyse, profondeur minimale et dossier : précision, qualité des coups, phases, points faibles, ouvertures.
   Pour chaque point faible : les problèmes Lichess de ce thème, 10 problèmes à résoudre ici, tes propres positions, des vidéos.
   « Revoir toutes mes erreurs » : chaque gaffe, erreur et coup manqué de ces parties, à retrouver sur l'échiquier.
   En plus : la tendance (ces parties contre les N d'avant), la gestion du temps (pendule), le niveau des problèmes Lichess
   (d'après ton Elo, puis tes résultats) et les « positions du jour » (tes erreurs en répétition espacée, drill.js), avec les erreurs
   répétées en tête ; les sorties du livre d'ouvertures (cartes + ton répertoire) ; la séance du jour (sorties du livre, positions,
   5 problèmes) et la série de jours ; le nombre à faire sur l'icône de l'extension (cxBadge).
   Le résumé de chaque partie (A.scoreFromReview) est calculé une fois puis gardé (cxRep:<partie>) : rien n'est réanalysé ;
   la sélection des parties, les résumés et les cartes viennent de training.js (le même calcul que l'analyse automatique). */
(function () {
  'use strict';
  const A = globalThis.CXA, R = globalThis.CXReview, CX = globalThis.CX, L = CX.Lib, H = globalThis.CXHist, DR = globalThis.CXDrill, TR = globalThis.CXTrain, BK = globalThis.CXBook, T = A.t;
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NS = [10, 20, 50, 100, 0], DEPTHS = [0, 10, 12, 14, 16, 18], DEF = TR.DEF;
  const CLS = R.CLASSES.filter((k) => k !== 'forced'), ERR = ['blunder', 'mistake', 'miss'];
  /* niveau des problèmes Lichess (paramètre difficulty, pour un visiteur anonyme) : classement médian relevé le 04/11/2026 sur 30 problèmes par niveau */
  const PZ = CX.Puz, DIFFS = PZ.DIFFS, DIFF_ELO = PZ.DIFF_ELO;
  const tcList = TR.tcList;
  // pool / poolMap : positions du jour ; ops / opMap / opState : sorties du livre ; streak : série de jours ; badge : le nombre sur l'icône
  const st = { box: null, ctx: null, f: TR.loadF(), tok: 0, list: [], all: 0, idxN: 0, reviews: [], prev: [], bilan: null, folders: [], order: 'new', pool: null, poolMap: new Map(), drill: {}, lvl: null, autoDrill: false, autoSession: false, drillTok: 0,
    ops: null, opMap: new Map(), opState: {}, myBook: new Map(), streak: null, badge: true,
    cvs: null, cvMap: new Map(), cvState: {}, idx: [], pzSaved: {}, pzDirty: false, lossRows: [] }; // cvs : positions à convertir / tenir ; pzSaved : problèmes ratés
  const keepF = () => TR.keepF(st.f);

  A.extend({
    tProg: { fr: 'Progression', en: 'Progress' }, vsOpp: { fr: 'contre {o}', en: 'vs {o}' },
    pfN: { fr: 'Parties', en: 'Games' }, pfLast: { fr: '{n} dernières', en: 'last {n}' }, pfAllG: { fr: 'Toutes', en: 'All' },
    pfMinD: { fr: 'Profondeur min.', en: 'Min. depth' }, pfFolder: { fr: 'Dossier', en: 'Folder' },
    pfNHint: { fr: 'Pour t\'entraîner : tes 10 à 50 dernières parties (20 recommandé), pour travailler les erreurs que tu fais encore. 100 et « Toutes » : pour voir l\'ensemble.', en: 'To train: your last 10 to 50 games (20 recommended), to work on the mistakes you still make. 100 and “All”: to see the big picture.' },
    pfMulti: { fr: 'plusieurs choix possibles', en: 'several choices possible' },
    pgLoading: { fr: 'Préparation du bilan… {a}/{b} parties (une seule fois par partie, rien n\'est réanalysé)', en: 'Preparing the report… {a}/{b} games (once per game, nothing is re-analysed)' },
    pgEmptyAll: { fr: 'L\'historique est vide : mets-le à jour dans « Analyse de parties » (ou lance une revue avec le bouton 🔬 sur chess.com), puis reviens ici.', en: 'The history is empty: update it in “Game analysis” (or start a review with the 🔬 button on chess.com), then come back here.' },
    pgEmpty: { fr: 'Aucune partie de l\'historique ne correspond à ces filtres.', en: 'No game of the history matches these filters.' },
    pgScope: { fr: 'Bilan de {what} · {from} → {to}', en: 'Report of {what} · {from} → {to}' },
    pgWhatN: { fr: 'tes {n} dernières parties analysées', en: 'your last {n} analysed games' }, pgWhatAll: { fr: 'tes {n} parties analysées', en: 'your {n} analysed games' },
    pgOfAll: { fr: '{n} sur {t} correspondent aux filtres', en: '{n} of {t} match the filters' },
    pgTxt: { fr: '📄 Exporter (.txt)', en: '📄 Export (.txt)' },
    pgWDL: { fr: '{w}V · {d}N · {l}D', en: '{w}W · {d}D · {l}L' }, pgUnknown: { fr: '{n} sans résultat connu', en: '{n} with no known result' },
    bgGames: { fr: 'Parties', en: 'Games' }, bgRes: { fr: 'Résultats', en: 'Results' }, bgAcc: { fr: 'Ta précision moyenne', en: 'Your average accuracy' },
    bgBest: { fr: 'Ta meilleure précision', en: 'Your best accuracy' }, bgErr: { fr: 'Gaffes + erreurs + manqués par partie', en: 'Blunders + mistakes + misses per game' },
    bgPer: { fr: 'par partie', en: 'per game' },
    bgCats: { fr: '🏅 Qualité de tes coups (même classement que la revue)', en: '🏅 Quality of your moves (same classification as the review)' },
    pgTitle: { fr: '📈 Ta précision, partie après partie', en: '📈 Your accuracy, game after game' },
    pgNeed: { fr: 'Il faut au moins 2 parties pour voir ta progression.', en: 'At least 2 games are needed to see your progress.' },
    pgTrend: { fr: 'Moyenne des 5 dernières : {a} % ({d} par rapport aux 5 d\'avant)', en: 'Last 5 average: {a}% ({d} vs the 5 before)' },
    pgAvg: { fr: 'Moyenne : {a} %', en: 'Average: {a}%' },
    pgHint: { fr: 'Un point par partie (clic = rouvrir la revue). La ligne claire est la moyenne glissante sur 5 parties.', en: 'One dot per game (click to reopen its review). The light line is the 5-game moving average.' },
    phTitle: { fr: '🧭 Par phase de jeu', en: '🧭 By game phase' }, thPer: { fr: 'Perte moy. / coup', en: 'Avg. loss / move' },
    thMiss: { fr: 'Manqués', en: 'Misses' },
    pwTitle: { fr: '🎯 Tes points faibles', en: '🎯 Your weak points' },
    pwHint: { fr: 'Classés d\'après les erreurs de ces parties. Pour chacun : des problèmes Lichess du même thème, tes propres positions à retrouver, et des vidéos.', en: 'Ranked from the mistakes in these games. For each: Lichess puzzles of the same theme, your own positions to find again, and videos.' },
    pwPuzTheme: { fr: '🧩 Problèmes Lichess : {t}', en: '🧩 Lichess puzzles: {t}' },
    pwPuz10: { fr: '🎯 10 problèmes à résoudre ici', en: '🎯 10 puzzles to solve here' },
    pwMine: { fr: '🔁 Mes {n} positions', en: '🔁 My {n} positions' },
    pwPuz5All: { fr: '🎯 {n} problèmes ici : 5 par type d\'erreur', en: '🎯 {n} puzzles here: 5 per mistake type' },
    pwTypes: { fr: 'Tes types d\'erreurs dans ces parties : {t}', en: 'Your mistake types in these games: {t}' },
    pwPuz5Title: { fr: '🎯 Mes types d\'erreurs ({n} problèmes)', en: '🎯 My mistake types ({n} puzzles)' },
    pwLoading: { fr: 'Chargement…', en: 'Loading…' },
    pwFail: { fr: 'Lichess ne répond pas (réessaie dans une minute) : le bouton « Problèmes Lichess » marche toujours.', en: 'Lichess is not answering (try again in a minute): the “Lichess puzzles” button still works.' },
    exOpen: { fr: 'ouvrir la revue à ce coup', en: 'open the review at this move' },
    exMove: { fr: '{g}, coup {n}', en: '{g}, move {n}' },
    meTitle: { fr: '🔁 Revoir mes erreurs', en: '🔁 Review my mistakes' },
    meTag: { fr: '{n} erreurs dans ces {g} parties', en: '{n} mistakes in these {g} games' },
    meHint: { fr: 'Chaque gaffe, erreur et coup manqué de ces parties, sur l\'échiquier : retrouve le bon coup. Un autre coup aussi bon selon le moteur est accepté.', en: 'Every blunder, mistake and miss of these games, on the board: find the right move. Another move just as good according to the engine is accepted.' },
    meAll: { fr: '🔁 Revoir toutes mes erreurs ({n})', en: '🔁 Review all my mistakes ({n})' },
    meNew: { fr: 'Les plus récentes d\'abord', en: 'Newest first' }, meLoss: { fr: 'Les plus graves d\'abord', en: 'Costliest first' },
    meNone: { fr: 'Aucune gaffe, erreur ni coup manqué dans ces parties : bravo !', en: 'No blunder, mistake or miss in these games: well done!' },
    meTop: { fr: 'Les plus coûteuses :', en: 'The costliest:' },
    opTitle2: { fr: '♟ Tes ouvertures dans ces parties', en: '♟ Your openings in these games' },
    thOpening: { fr: 'Ouverture', en: 'Opening' }, thBookFirst: { fr: 'Toi hors théorie en 1er', en: 'You left theory first' },
    opBookFirst: { fr: '📖 Tu sors de la théorie en premier dans {p} % de tes parties ({a} sur {b}) · en moyenne au coup {m}', en: '📖 You leave the theory first in {p}% of your games ({a} of {b}) · on average at move {m}' }, thEval10: { fr: 'Éval. au coup 10', en: 'Eval at move 10' }, thOpErr: { fr: 'Erreurs d\'ouverture', en: 'Opening mistakes' },
    trMove: { fr: 'coup {n}', en: 'move {n}' }, trYouPlayed: { fr: 'Dans la partie : {m} ({c}). Trouve mieux.', en: 'In the game: {m} ({c}). Find better.' },
    trOpenRev: { fr: '🔬 Ouvrir la revue', en: '🔬 Open the review' },
    trTitlePuz: { fr: '🎯 10 problèmes : {t}', en: '🎯 10 puzzles: {t}' }, trTitleMine: { fr: '🔁 Mes erreurs : {t}', en: '🔁 My mistakes: {t}' },
    trTitleAll: { fr: '🔁 Toutes mes erreurs ({n})', en: '🔁 All my mistakes ({n})' },
    // tendance : ces parties contre les N d'avant
    tdDown: { fr: '↘ {p} % de moins que tes {n} parties d\'avant', en: '↘ {p}% less than your {n} games before' },
    tdUp: { fr: '↗ {p} % de plus que tes {n} parties d\'avant', en: '↗ {p}% more than your {n} games before' },
    tdFlat: { fr: '≈ comme tes {n} parties d\'avant', en: '≈ same as your {n} games before' },
    tdNew: { fr: '↗ nouveau : absent de tes {n} parties d\'avant', en: '↗ new: absent from your {n} games before' },
    tdGone: { fr: '↘ tu ne le fais plus (encore {p} fois avant)', en: '↘ gone (still {p} times before)' },
    tdKpi: { fr: '{d} vs les {n} d\'avant', en: '{d} vs the {n} before' },
    // gestion du temps
    tmTitle: { fr: '⏱️ Ta gestion du temps', en: '⏱️ Your time management' }, tmGames: { fr: '{n} parties avec la pendule', en: '{n} games with the clock' },
    tmShare: { fr: 'de tes erreurs faites en zeitnot', en: 'of your mistakes made in time trouble' },
    tmShareSub: { fr: 'zeitnot = moins de 15 % de ton temps de départ', en: 'time trouble = under 15% of your starting time' },
    tmRate: { fr: '1 erreur tous les {a} coups en zeitnot', en: '1 mistake every {a} moves in time trouble' }, tmRateSub: { fr: 'contre 1 tous les {b} coups sinon', en: 'vs 1 every {b} moves otherwise' },
    tmRateNone: { fr: 'aucune erreur en zeitnot', en: 'no mistake in time trouble' }, tmNever: { fr: 'jamais', en: 'never' },
    tmFast: { fr: 'erreurs jouées en moins de 3 s', en: 'mistakes played in under 3 s' }, tmFastSub: { fr: 'hors zeitnot, en blitz ou plus lent', en: 'outside time trouble, blitz or slower' },
    tmFlag: { fr: 'parties perdues au temps', en: 'games lost on time' },
    tmAvg: { fr: 'Temps moyen par coup : ouverture {a} · milieu de partie {b} · finale {c}', en: 'Average time per move: opening {a} · middlegame {b} · endgame {c}' },
    tmTipTT: { fr: '💡 La plupart de tes erreurs arrivent en zeitnot : garde du temps pour la fin (joue l\'ouverture plus vite, ne t\'enlise pas sur un seul coup).', en: '💡 Most of your mistakes come in time trouble: keep time for the end (play the opening faster, do not get stuck on a single move).' },
    tmTipFast: { fr: '💡 Tu joues tes erreurs trop vite : avant chaque coup, prends 3 secondes pour regarder les échecs, les prises et les menaces de l\'adversaire.', en: '💡 You play your mistakes too fast: before each move, take 3 seconds to look at the opponent\'s checks, captures and threats.' },
    tmTipFlag: { fr: '💡 {n} parties perdues au temps : en zeitnot, joue des coups simples et sûrs plutôt que de chercher le meilleur.', en: '💡 {n} games lost on time: in time trouble, play simple, safe moves rather than looking for the best one.' },
    tmTipOpen: { fr: '💡 Tu passes beaucoup de temps dans l\'ouverture : mieux connaître ton répertoire (OpenChess, Listudy…) te laisserait du temps pour le milieu de partie.', en: '💡 You spend a lot of time in the opening: knowing your repertoire better (OpenChess, Listudy…) would leave time for the middlegame.' },
    tmTipOk: { fr: '✓ Bonne gestion du temps : tes erreurs ne viennent pas de la pendule.', en: '✓ Good time management: your mistakes do not come from the clock.' },
    tmTT: { fr: '🔁 Mes erreurs en zeitnot ({n})', en: '🔁 My time-trouble mistakes ({n})' }, trTitleTT: { fr: '🔁 Mes erreurs en zeitnot ({n})', en: '🔁 My time-trouble mistakes ({n})' },
    tmNone: { fr: '⏱️ Ta gestion du temps apparaîtra quand tes parties auront leur pendule : mets l\'historique à jour dans « Analyse de parties » (chess.com et Lichess la donnent).', en: '⏱️ Your time management will show once your games have their clock: update the history in “Game analysis” (chess.com and Lichess provide it).' },
    tmLeft: { fr: 'il te restait {s}', en: '{s} left on your clock' }, tmSpent: { fr: 'joué en {s}', en: 'played in {s}' },
    // niveau des problèmes
    lvTitle: { fr: '🎚 Niveau des problèmes', en: '🎚 Puzzle level' }, lvAuto: { fr: 'auto', en: 'auto' },
    lvHint: { fr: '≈ {r} · réglé d\'après ton Elo, puis tes résultats (8 sur 10 du premier coup : plus dur ; 3 ou moins : plus facile)', en: '≈ {r} · set from your rating, then your results (8 of 10 at first try: harder; 3 or fewer: easier)' },
    lv_easiest: { fr: 'Très facile', en: 'Easiest' }, lv_easier: { fr: 'Facile', en: 'Easier' }, lv_normal: { fr: 'Normal', en: 'Normal' }, lv_harder: { fr: 'Difficile', en: 'Harder' }, lv_hardest: { fr: 'Très difficile', en: 'Hardest' },
    lvUp: { fr: 'Problèmes plus durs : {l} (tu en as réussi {a} sur {b} du premier coup)', en: 'Harder puzzles: {l} (you solved {a} of {b} at first try)' },
    lvDown: { fr: 'Problèmes plus faciles : {l} ({a} sur {b} du premier coup)', en: 'Easier puzzles: {l} ({a} of {b} at first try)' },
    // positions du jour (répétition espacée)
    drTitle: { fr: '🧠 Tes positions du jour', en: '🧠 Your positions of the day' },
    drHint: { fr: 'Les erreurs des parties choisies en haut (tes 20 dernières par défaut) reviennent comme des cartes à réviser, tirées au hasard, chaque position une seule fois. Trouvée du premier coup, une position revient de plus en plus tard (1, 3, 7, 14, 30 puis 60 jours) ; ratée, elle revient demain ; d\'ici là, elle n\'est pas proposée.', en: 'The mistakes of the games chosen at the top (your last 20 by default) come back like flashcards, drawn at random, each position once. Found at first try, a position comes back later and later (1, 3, 7, 14, 30 then 60 days); missed, it comes back tomorrow; until then it is not offered.' },
    drGo: { fr: '🧠 S\'entraîner ({n})', en: '🧠 Train ({n})' }, drMore: { fr: '🧠 S\'entraîner quand même', en: '🧠 Train anyway' },
    drDue: { fr: '{n} à revoir aujourd\'hui', en: '{n} to review today' }, drFresh: { fr: '{n} jamais vue(s)', en: '{n} never seen' }, drLearned: { fr: '{n} apprise(s)', en: '{n} learned' },
    drNone: { fr: 'Pas encore d\'erreur à réviser : mets l\'historique à jour, tes gaffes, erreurs et coups manqués arriveront ici.', en: 'No mistake to review yet: update the history, your blunders, mistakes and misses will show up here.' },
    drDone: { fr: '✓ Rien à revoir aujourd\'hui. Prochaine position dans {d}.', en: '✓ Nothing to review today. Next position in {d}.' },
    drLoad: { fr: 'Préparation des positions de tout l\'historique… {a}/{b}', en: 'Preparing the positions of the whole history… {a}/{b}' },
    drSet: { fr: '🧠 Positions du jour', en: '🧠 Positions of the day' }, drDays: { fr: '{n} j', en: '{n} d' }, drHours: { fr: '{n} h', en: '{n} h' },
    drBox: { fr: 'Prochaine révision : dans {d}', en: 'Next review: in {d}' },
    drSize: { fr: 'positions par séance', en: 'positions per session' }
  });
  A.extend({
    // erreurs répétées (positions du jour)
    drRep: { fr: '{n} répétée(s)', en: '{n} repeated' },
    drRepTitle: { fr: '🔁 Erreurs répétées : {n} position(s) où tu t\'es trompé dans plusieurs parties. Elles passent en premier dans tes séances.', en: '🔁 Repeated mistakes: {n} position(s) where you went wrong in several games. They come first in your sessions.' },
    drRepGo: { fr: '🔁 Les revoir ({n})', en: '🔁 Review them ({n})' }, drRepSet: { fr: '🔁 Erreurs répétées ({n})', en: '🔁 Repeated mistakes ({n})' },
    drRepIn: { fr: 'dans {n} parties', en: 'in {n} games' }, drRepMore: { fr: '… et {n} autre(s)', en: '… and {n} more' },
    // sorties du livre d'ouvertures et répertoire
    opTitle3: { fr: '📖 Tes sorties du livre d\'ouvertures', en: '📖 Where you leave the opening book' },
    opHint: { fr: 'Chaque fois que tu as quitté la théorie (les 3865 ouvertures nommées de Lichess) dans les parties choisies en haut, la position revient comme une carte : retrouve le coup du livre, puis la suite (jusqu\'à 3 coups). Un autre coup du livre est aussi accepté. Mêmes boîtes que les positions du jour, séances de 5.', en: 'Each time you left the theory (Lichess\'s 3865 named openings) in the games chosen at the top, the position comes back as a card: find the book move, then the follow-up (up to 3 moves). Another book move is accepted too. Same boxes as the positions of the day, sessions of 5.' },
    opGo: { fr: '📖 S\'entraîner ({n})', en: '📖 Train ({n})' }, opSet: { fr: '📖 Sorties du livre', en: '📖 Book exits' },
    opNone: { fr: 'Aucune sortie du livre de ton côté dans ces parties : tu suis la théorie jusqu\'au bout des lignes connues, ou c\'est l\'adversaire qui en sort le premier.', en: 'No book exit on your side in these games: you follow the theory to the end of the known lines, or your opponent leaves it first.' },
    opDone: { fr: '✓ Rien à revoir aujourd\'hui. Prochaine dans {d}.', en: '✓ Nothing to review today. Next one in {d}.' },
    opYouPlayed: { fr: 'Dans la partie : {m}, hors du livre. Joue la théorie, puis la suite.', en: 'In the game: {m}, out of book. Play the theory, then the follow-up.' },
    opAlt: { fr: '✓ {m} se joue aussi : le moteur le trouve aussi bon (la théorie : {b})', en: '✓ {m} works too: the engine rates it as good (theory: {b})' },
    opAlso: { fr: '✓ {m} est aussi dans le livre (la suite proposée : {b})', en: '✓ {m} is in the book too (the suggested line: {b})' },
    opRepTitle: { fr: 'Ton répertoire dans ces parties', en: 'Your repertoire in these games' },
    thColor: { fr: 'Camp', en: 'Side' }, thOutMe: { fr: 'Toi hors du livre', en: 'You out of book' }, thOutOpp: { fr: 'L\'adversaire', en: 'Opponent' },
    thOften: { fr: 'Ta sortie la plus fréquente', en: 'Your most frequent exit' },
    opOften: { fr: '{m} au lieu de {b}', en: '{m} instead of {b}' }, opRow: { fr: '🎯 {n}', en: '🎯 {n}' }, opRowT: { fr: 'S\'entraîner sur ces positions', en: 'Train on these positions' },
    opRowSet: { fr: '📖 {o} ({c})', en: '📖 {o} ({c})' },
    // séance du jour, série, icône
    seTitle: { fr: '📅 Ta séance du jour', en: '📅 Your session of the day' },
    seStreak: { fr: '🔥 {n} jour(s) d\'affilée', en: '🔥 {n} day(s) in a row' }, seBest: { fr: 'record : {n}', en: 'best: {n}' },
    seNoStreak: { fr: 'Pas encore de série : fais ta séance aujourd\'hui pour en commencer une.', en: 'No streak yet: do your session today to start one.' },
    seToday: { fr: 'aujourd\'hui : {a}/{b} réponses pour compter la journée', en: 'today: {a}/{b} answers to count the day' }, seCounted: { fr: '✓ journée comptée', en: '✓ day counted' },
    seOps: { fr: '{n} sortie(s) du livre', en: '{n} book exit(s)' }, sePos: { fr: '{n} position(s) du jour', en: '{n} position(s) of the day' }, sePuz: { fr: '5 problèmes « {t} »', en: '5 “{t}” puzzles' },
    seGo: { fr: '▶ Commencer la séance', en: '▶ Start the session' },
    seHint: { fr: 'Dans l\'ordre : tes sorties du livre, tes positions du jour (et tes problèmes ratés), 2 positions à rejouer contre le moteur, 1 finale essentielle, puis 5 problèmes Lichess de ton type d\'erreur le plus fréquent. Un jour compte dans la série à partir de 5 réponses, dans n\'importe quel entraînement.', en: 'In this order: your book exits, your positions of the day (and missed puzzles), 2 positions to replay against the engine, 1 essential endgame, then 5 Lichess puzzles of your most frequent mistake type. A day counts in the streak from 5 answers, in any training.' },
    seEmpty: { fr: 'Rien à revoir aujourd\'hui : la séance se limite à une finale et aux 5 problèmes de ton erreur la plus fréquente.', en: 'Nothing to review today: the session is just an endgame and the 5 puzzles of your most frequent mistake.' },
    seNone: { fr: 'Ta séance apparaîtra avec tes premières parties analysées.', en: 'Your session will show up with your first analysed games.' },
    seBadge: { fr: 'Afficher le nombre à faire sur l\'icône de l\'extension', en: 'Show the count on the extension icon' },
    seSet: { fr: '📅 Séance du jour', en: '📅 Session of the day' }, seLoading: { fr: 'Préparation…', en: 'Preparing…' }
  });

  A.extend({
    // pourquoi tu perds
    lsTitle: { fr: '💔 Pourquoi tu perds', en: '💔 Why you lose' }, lsTag: { fr: '{n} défaites sur {g} parties', en: '{n} losses out of {g} games' },
    lsN: { fr: '{n} partie(s)', en: '{n} game(s)' }, lsNone: { fr: 'Aucune défaite dans ces parties.', en: 'No loss in these games.' }, lsGames: { fr: 'Voir les parties', en: 'See the games' },
    ls_flag: { fr: '⏱ Au temps', en: '⏱ On time' }, lsd_flag: { fr: 'Ta pendule est tombée.', en: 'Your clock ran out.' },
    ls_wasted: { fr: '🏳 Position gagnante gâchée', en: '🏳 Winning position thrown away' }, lsd_wasted: { fr: 'Tu as été gagnant (+3 ou plus après l\'ouverture), puis tu as perdu.', en: 'You were winning (+3 or more after the opening), then you lost.' },
    ls_tt: { fr: '⏳ Erreur en zeitnot', en: '⏳ Mistake in time trouble' }, lsd_tt: { fr: 'Le coup qui décide de la partie, joué avec peu de temps.', en: 'The move that decided the game, played short of time.' },
    ls_opening: { fr: '📖 Ouverture ratée', en: '📖 Opening gone wrong' }, lsd_opening: { fr: 'Le coup décisif est dans l\'ouverture, ou tu en sors à −2 ou pire.', en: 'The decisive move is in the opening, or you leave it at −2 or worse.' },
    ls_tactic: { fr: '⚔ Coup tactique', en: '⚔ Tactic' }, lsd_tactic: { fr: 'Une tactique ratée ou laissée à l\'adversaire : {t}.', en: 'A tactic missed or allowed: {t}.' },
    ls_endgame: { fr: '♚ Finale', en: '♚ Endgame' }, lsd_endgame: { fr: 'Le coup décisif est en finale.', en: 'The decisive move is in the endgame.' },
    ls_blunder: { fr: '💥 Grosse erreur', en: '💥 Big mistake' }, lsd_blunder: { fr: 'Une grosse erreur sans motif tactique net (plan, pièce perdue de vue…).', en: 'A big mistake with no clear tactical motif (plan, piece overlooked…).' },
    ls_slow: { fr: '🐌 Petit à petit', en: '🐌 Little by little' }, lsd_slow: { fr: 'Aucune erreur nette : de petites imprécisions se sont accumulées, l\'adversaire a mieux joué.', en: 'No clear mistake: small inaccuracies added up, the opponent played better.' },
    lsPuz: { fr: '🎯 5 problèmes « {t} »', en: '🎯 5 “{t}” puzzles' }, lsTime: { fr: '⏱ Ta gestion du temps', en: '⏱ Your time management' }, lsOps: { fr: '📖 Tes sorties du livre', en: '📖 Your book exits' },
    lsErr: { fr: '🔁 Revoir ces coups ({n})', en: '🔁 Review these moves ({n})' }, lsCv: { fr: '♟ Convertir ces positions', en: '♟ Convert these positions' }, lsSet: { fr: '💔 {t}', en: '💔 {t}' },
    lsHint: { fr: 'Une cause par défaite : d\'abord la pendule, puis une position gagnante gâchée, sinon le coup qui a fait basculer la partie (ta plus grosse perte, quand tu n\'étais pas déjà perdant).', en: 'One cause per loss: first the clock, then a winning position thrown away, otherwise the move that turned the game (your biggest loss, when you were not already lost).' },
    // convertir et tenir
    cvTitle: { fr: '♟ À rejouer contre le moteur', en: '♟ To replay against the engine' }, cvCounts: { fr: '{w} position(s) gagnante(s) à convertir · {h} à tenir', en: '{w} winning position(s) to convert · {h} to hold' },
    cvGo: { fr: '♟ Jouer ({n})', en: '♟ Play ({n})' }, cvSet: { fr: '♟ Convertir et tenir', en: '♟ Convert and hold' },
    cvHint: { fr: 'La position juste avant ton erreur, à jouer 10 coups contre le moteur à ton niveau (celui de « jouer contre le moteur » dans la revue) : garde l\'avantage (+3) ou tiens la position (−1,5 ou mieux). Mêmes boîtes que les positions du jour.', en: 'The position just before your mistake, to play for 10 moves against the engine at your level (the one of “play against the engine” in the review): keep the advantage (+3) or hold the position (−1.5 or better). Same boxes as the positions of the day.' },
    cvWinSub: { fr: 'Tu étais à {e} avant {m} : garde l\'avantage.', en: 'You were at {e} before {m}: keep the advantage.' }, cvHoldSub: { fr: 'Ça se tenait ({e}) avant {m} : tiens la position.', en: 'It was holding ({e}) before {m}: hold the position.' },
    seCv: { fr: '{n} position(s) à rejouer', en: '{n} position(s) to replay' },
    // contre qui tu joues bien (A.oppStats)
    gpTitle: { fr: '⚔️ Contre qui tu joues bien', en: '⚔️ Who you play well against' },
    gpSub: { fr: 'Ton score selon l\'écart de classement avec ton adversaire, comparé à ce que prévoit l\'Elo, sur {n} parties (toutes celles des filtres du haut qui ont les deux classements).', en: 'Your score by rating gap with your opponent, compared with what Elo predicts, over {n} games (all those matching the filters above with both ratings).' },
    gpNeed: { fr: 'Il faut au moins 10 parties avec le classement des deux joueurs ({n} pour l\'instant).', en: 'At least 10 games with both players\' ratings are needed ({n} so far).' },
    gpB_m2: { fr: 'Bien plus faible (−200 et moins)', en: 'Much weaker (−200 or less)' }, gpB_m1: { fr: 'Plus faible (−200 à −50)', en: 'Weaker (−200 to −50)' }, gpB_eq: { fr: 'Même niveau (±50)', en: 'Same level (±50)' },
    gpB_p1: { fr: 'Plus fort (+50 à +200)', en: 'Stronger (+50 to +200)' }, gpB_p2: { fr: 'Bien plus fort (+200 et plus)', en: 'Much stronger (+200 or more)' },
    gpExp: { fr: 'attendu {e}', en: 'expected {e}' }, gpN: { fr: '{n} partie(s)', en: '{n} game(s)' }, gpAcc: { fr: 'précision {a}', en: 'accuracy {a}' },
    gpPerf: { fr: 'Performance sur ces parties : {p} (ton classement moyen : {r}, celui de tes adversaires : {o}).', en: 'Performance over these games: {p} (your average rating: {r}, your opponents\': {o}).' },
    gpTip_down_m: { fr: 'Contre plus faible que toi, tu marques {d} points de moins que prévu sur 100 : ces parties te coûtent du classement. Joue-les aussi sérieusement que les autres, sans coup « facile ».', en: 'Against weaker players you score {d} points per 100 less than expected: these games cost you rating. Play them as seriously as the others, no “easy” moves.' },
    gpTip_down_eq: { fr: 'À niveau égal, tu marques {d} points de moins que prévu sur 100 : c\'est là que se gagne le classement.', en: 'At equal level you score {d} points per 100 less than expected: that is where rating is won.' },
    gpTip_down_p: { fr: 'Contre plus fort, tu marques {d} points de moins que prévu sur 100 : vise la solidité, une nulle rapporte déjà des points.', en: 'Against stronger players you score {d} points per 100 less than expected: aim for solidity, a draw already gains points.' },
    gpTip_up_m: { fr: 'Contre plus faible, tu fais mieux que prévu (+{d} sur 100) : tu sais conclure.', en: 'Against weaker players you beat the prediction (+{d} per 100): you know how to finish.' },
    gpTip_up_eq: { fr: 'À niveau égal, tu fais mieux que prévu (+{d} sur 100) : ton classement devrait monter.', en: 'At equal level you beat the prediction (+{d} per 100): your rating should go up.' },
    gpTip_up_p: { fr: 'Contre plus fort, tu fais mieux que prévu (+{d} sur 100) : ne crains pas les gros classements.', en: 'Against stronger players you beat the prediction (+{d} per 100): do not fear big ratings.' },
    gpTipEven: { fr: 'Tes résultats suivent ce que prévoit l\'Elo, quel que soit l\'adversaire.', en: 'Your results follow what Elo predicts, whoever the opponent.' },
    // quand tu joues le mieux
    whTitle: { fr: '🕐 Quand joues-tu le mieux ?', en: '🕐 When do you play best?' }, whNeed: { fr: 'Il faut au moins 10 parties avec un résultat (tu en as {n}).', en: 'At least 10 games with a result are needed (you have {n}).' },
    whSub: { fr: 'Sur tes {n} parties de l\'historique qui passent les filtres du haut (toutes, pas seulement les dernières). Score : points marqués (victoire 1, nulle ½) ; précision moyenne à côté.', en: 'Over your {n} history games that pass the filters at the top (all of them, not only the latest). Score: points scored (win 1, draw ½); average accuracy next to it.' },
    whPart: { fr: 'Moment de la journée', en: 'Time of day' }, wh_morning: { fr: 'Matin (6 h – 12 h)', en: 'Morning (6–12)' }, wh_afternoon: { fr: 'Après-midi (12 h – 18 h)', en: 'Afternoon (12–18)' },
    wh_evening: { fr: 'Soir (18 h – 23 h)', en: 'Evening (18–23)' }, wh_night: { fr: 'Nuit (23 h – 6 h)', en: 'Night (23–6)' },
    whDay: { fr: 'Jour de la semaine', en: 'Day of the week' }, whDays: { fr: 'Lun,Mar,Mer,Jeu,Ven,Sam,Dim', en: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun' },
    whRank: { fr: 'Rang dans la session (parties à moins de 45 min d\'écart)', en: 'Rank in the session (games less than 45 min apart)' },
    whR1: { fr: '1re partie', en: '1st game' }, whR2: { fr: '2e', en: '2nd' }, whR3: { fr: '3e', en: '3rd' }, whR4: { fr: '4e et +', en: '4th and later' },
    whN: { fr: '{n} p.', en: '{n} g.' }, whAcc: { fr: 'préc. {a} %', en: 'acc. {a}%' },
    whBest: { fr: '✓ Ton meilleur moment : {p} ({s})', en: '✓ Your best time: {p} ({s})' },
    whTip: { fr: '💡 À partir de ta {k1}e partie d\'affilée, ton score tombe à {a} (contre {b} à la 1re) : fais une pause après {k} partie(s).', en: '💡 From your game {k1} in a row, your score drops to {a} (vs {b} for the 1st): take a break after {k} game(s).' },
    whSet: { fr: '⏸ Me bloquer après {k} partie(s) d\'affilée', en: '⏸ Block me after {k} game(s) in a row' }, whIsSet: { fr: '✓ Pause après {k} partie(s) d\'affilée (réglable dans Studio › Outils)', en: '✓ Break after {k} game(s) in a row (set in Studio › Tools)' },
    whDone: { fr: 'Pause après {k} partie(s) d\'affilée : réglé (Studio › Outils)', en: 'Break after {k} game(s) in a row: set (Studio › Tools)' }, whNoTip: { fr: '✓ Pas de baisse nette selon le nombre de parties d\'affilée.', en: '✓ No clear drop with the number of games in a row.' },
    // problèmes ratés, rapport
    pzAgain: { fr: '🧩 Problème raté, à revoir', en: '🧩 Missed puzzle, to review' }, drPz: { fr: '🧩 {n} problème(s) raté(s)', en: '🧩 {n} missed puzzle(s)' },
    pgHtmlT: { fr: 'Le bilan en une page HTML (à envoyer, ou à imprimer en PDF)', en: 'The report as one HTML page (to send, or to print as PDF)' },
    pgHtmlTitle: { fr: 'Bilan de {u} — {d}', en: '{u}\'s report — {d}' }, pgHtmlDone: { fr: 'Page du bilan téléchargée', en: 'Report page downloaded' }
  });

  const label = (e) => (e.title ? e.title : T('vsOpp', { o: H.opponent(e) })) + ' · ' + H.shortDate(e.at);
  const myRating = (e) => (e.players && e.players[e.me || 'w'] && e.players[e.me || 'w'].rating) || null;
  /* ---------------- calcul : les parties choisies (et les N d'avant, pour la tendance), leur résumé (gardé), le bilan (training.js) */
  // la précision est celle de l'historique (la même que dans la revue et les chiffres du haut)
  const mapReview = (e, rep) => Object.assign({}, rep, { id: label(e), label: label(e), key: e.key, at: e.at, result: H.resultOf(e), timeClass: e.tc || null, opening: e.opening || null, rating: myRating(e), source: e.cc ? 'chesscom' : 'lichess', flag: e.flag || null, entry: e }, H.myAcc(e) != null ? { accuracy: H.myAcc(e) } : {});
  async function compute() {
    const tok = ++st.tok, stale = () => tok !== st.tok;
    const idx = await L.list(); st.folders = await L.folders(); st.idxN = idx.length; st.idx = idx;
    if (st.f.folder !== 'all' && !st.folders.some((f) => f.id === st.f.folder)) st.f.folder = 'all';
    const { all, list, prev } = TR.pick(idx, st.f);
    st.all = all.length; st.list = list;
    await loadLevel(null); await loadExtras();
    if (!list.length) { st.bilan = null; st.reviews = []; st.prev = []; st.cvs = []; st.cvMap = new Map(); render(); drillPool(); return; }
    const both = list.concat(prev), have = await L.reps(both.map((e) => e.key));
    if (!await TR.ensureReps(both, have, { superOn: st.ctx.superOn, stale, onProg: paintLoading }) || stale()) return;
    const p = st.ctx.profile;
    st.reviews = list.filter((e) => have[e.key]).map((e) => mapReview(e, have[e.key]));
    st.prev = prev.filter((e) => have[e.key]).map((e) => mapReview(e, have[e.key]));
    { const cv = cvPoolOf(st.reviews); st.cvs = cv.pool; st.cvMap = cv.map; }
    st.bilan = A.buildBilan(st.reviews, { username: p.username || '', platform: p.platform, mode: 'history', modeLabel: scopeWhat(), n: st.reviews.length, country: p.country });
    await loadLevel(st.bilan.medianRating); // 1re fois : d'après ton Elo
    render();
    drillPool();
  }
  function paintLoading(a, b) { if (!st.box) return; st.box.innerHTML = `<div class="card pfil">${filtersHtml()}</div><div class="card"><p class="muted">⏳ ${esc(T('pgLoading', { a, b }))}</p><div class="bar"><div style="width:${b ? 100 * a / b : 0}%"></div></div></div>`; }

  /* ---------------- rendu */
  const tcName = (t) => T('tc_' + t);
  function scopeWhat() {
    const parts = [st.f.n ? T('pgWhatN', { n: st.list.length }) : T('pgWhatAll', { n: st.list.length })];
    if (st.f.tc.length) parts.push(st.f.tc.map(tcName).join(' + '));
    if (st.f.m !== 'all') parts.push(T(st.f.m === 'local' ? 'mLocalB' : 'mLichess'));
    if (st.f.d) parts.push(T('libDepth', { d: st.f.d + '+' }));
    if (st.f.folder !== 'all') parts.push('📁 ' + ((st.folders.find((f) => f.id === st.f.folder) || {}).name || ''));
    return parts.join(' · ');
  }
  const accts = () => L.accountsOf(st.ctx && st.ctx.profile);
  function filtersHtml() {
    const chip = (g, v, txt) => `<button class="hchip${String(st.f[g]) === String(v) ? ' on' : ''}" data-pf="${g}" data-v="${esc(v)}">${txt}</button>`;
    const group = (lbl, body) => `<div class="hf"><span class="hfl">${esc(lbl)}</span>${body}</div>`;
    return `<div class="hfilters">`
      + group(T('pfN'), NS.map((v) => chip('n', v, esc(v ? T('pfLast', { n: v }) : T('pfAllG')) + (v === 20 ? ` <span class="rec">${esc(T('recommended'))}</span>` : ''))).join(''))
      + `<p class="hint pfn">${esc(T('pfNHint'))}</p>`
      + group(T('hfTc'), ['all'].concat(L.TCS).map((v) => `<button class="hchip${(v === 'all' ? !st.f.tc.length : st.f.tc.includes(v)) ? ' on' : ''}" data-pf="tc" data-v="${v}">${v === 'all' ? esc(T('hfAll')) : H.ICON[v] + esc(tcName(v))}</button>`).join('') + `<span class="muted small">${esc(T('pfMulti'))}</span>`)
      + group(T('hfMethod'), ['all', 'lichess', 'local'].map((v) => chip('m', v, v === 'all' ? esc(T('hfAll')) : H.ICON[v] + esc(T(v === 'local' ? 'mLocalB' : 'mLichess')))).join(''))
      + group(T('pfMinD'), DEPTHS.map((v) => chip('d', v, v ? H.ICON.depth + esc(v + '+') : esc(T('hfAll')))).join(''))
      + (accts().length > 1 ? group(T('hfAcct'), ['all'].concat(accts().map((a) => a.id)).map((v) => chip('acct', v, v === 'all' ? esc(T('hfAll')) : esc(v.replace(/^chesscom:/, '♟ ').replace(/^lichess:/, '♞ ')))).join('')) : '')
      + (st.folders.length ? group(T('pfFolder'), `<select id="pg-folder"><option value="all">${esc(T('libAll'))}</option>${st.folders.map((f) => `<option value="${esc(f.id)}"${st.f.folder === f.id ? ' selected' : ''}>📁 ${esc(f.name)}</option>`).join('')}</select>`) : '')
      + '</div>';
  }
  const kpi = (v, l, sub, delta) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(l)}</span>${sub ? `<small class="muted">${esc(sub)}</small>` : ''}${delta || ''}</div>`;
  /* précision moyenne et erreurs par partie d'une liste d'entrées */
  function avgOf(entries) {
    const accs = entries.map(H.myAcc).filter((a) => a != null); let nSum = 0, errs = 0;
    entries.forEach((e) => { const s = e.sum && e.sum[e.me || 'w']; if (s) { nSum++; ERR.forEach((k) => { errs += s[k] || 0; }); } });
    return { acc: accs.length ? accs.reduce((x, y) => x + y, 0) / accs.length : null, best: accs.length ? Math.max(...accs) : null, err: nSum ? errs / nSum : null };
  }
  /* écart avec les N parties d'avant (au moins 5) : vert si c'est mieux */
  const prevOk = () => st.prev.length >= 5;
  function deltaHtml(now, before, higherIsBetter, digits) {
    if (!prevOk() || now == null || before == null) return '';
    const d = now - before, good = higherIsBetter ? d > 0 : d < 0, txt = (d > 0 ? '+' : '') + d.toFixed(digits);
    return `<small class="delta ${Math.abs(d) < Math.pow(10, -digits) ? '' : good ? 'up' : 'down'}">${esc(T('tdKpi', { d: txt, n: st.prev.length }))}</small>`;
  }
  function kpisHtml() {
    const list = st.list, res = { w: 0, d: 0, l: 0, u: 0 }, now = avgOf(list), before = prevOk() ? avgOf(st.prev.map((r) => r.entry)) : {};
    list.forEach((e) => { const r = H.resultOf(e); res[r || 'u']++; });
    return `<div class="grid">${kpi(list.length, T('bgGames'), st.all > list.length ? T('pgOfAll', { n: list.length, t: st.all }) : '')}${kpi(T('pgWDL', res), T('bgRes'), res.u ? T('pgUnknown', { n: res.u }) : '')}`
      + kpi(now.acc == null ? '–' : now.acc.toFixed(1) + ' %', T('bgAcc'), '', deltaHtml(now.acc, before.acc, true, 1))
      + kpi(now.best == null ? '–' : now.best.toFixed(1) + ' %', T('bgBest'))
      + kpi(now.err == null ? '–' : now.err.toFixed(1), T('bgErr'), '', deltaHtml(now.err, before.err, false, 1))
      + kpi(st.bilan ? st.bilan.totals.acpl : '–', T('kAcpl')) + '</div>';
  }
  function curveHtml() {
    const rv = st.list.filter((e) => H.myAcc(e) != null).sort((a, b) => a.at - b.at).slice(-100);
    if (rv.length < 2) return `<div class="card prog"><b>${esc(T('pgTitle'))}</b><p class="hint">${esc(T('pgNeed'))}</p></div>`;
    const ys = rv.map(H.myAcc), W = 640, Hh = 150, P = 16, lo = Math.max(0, Math.min(...ys) - 8), hi = Math.min(100, Math.max(...ys) + 8);
    const X = (i) => (P + i * (W - 2 * P) / (ys.length - 1)).toFixed(1), Y = (v) => (Hh - P - (v - lo) / ((hi - lo) || 1) * (Hh - 2 * P)).toFixed(1);
    const avg = ys.map((_, i) => { const w = ys.slice(Math.max(0, i - 4), i + 1); return w.reduce((a, b) => a + b, 0) / w.length; });
    const dots = rv.map((e, i) => `<a href="${H.reviewUrl(e)}" target="_blank"><circle cx="${X(i)}" cy="${Y(ys[i])}" r="4.5" fill="#81b64c" stroke="#1b1a18" stroke-width="1.5"><title>${esc(H.shortDate(e.at))} · ${esc(H.titleOf(e))} · ${ys[i].toFixed(1)} %</title></circle></a>`).join('');
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, last = ys.slice(-5), prev = ys.slice(-10, -5);
    const trend = prev.length ? T('pgTrend', { a: mean(last).toFixed(1), d: (mean(last) - mean(prev) >= 0 ? '+' : '') + (mean(last) - mean(prev)).toFixed(1) }) : T('pgAvg', { a: mean(ys).toFixed(1) });
    return `<div class="card prog"><div class="row"><b>${esc(T('pgTitle'))}</b><div class="grow"></div><span class="muted">${esc(trend)}</span></div>`
      + `<svg viewBox="0 0 ${W} ${Hh}" class="progsvg"><rect width="${W}" height="${Hh}" rx="8" fill="#1f1d1b"/>`
      + [lo, (lo + hi) / 2, hi].map((v) => `<line x1="${P}" x2="${W - P}" y1="${Y(v)}" y2="${Y(v)}" stroke="#34322e"/><text x="${W - P}" y="${+Y(v) - 3}" fill="#6f6c66" font-size="10" text-anchor="end">${Math.round(v)} %</text>`).join('')
      + `<polyline points="${ys.map((v, i) => X(i) + ',' + Y(v)).join(' ')}" fill="none" stroke="#4f6b37" stroke-width="1.5"/><polyline points="${avg.map((v, i) => X(i) + ',' + Y(v)).join(' ')}" fill="none" stroke="#a6d46a" stroke-width="2.5" stroke-linejoin="round"/>${dots}</svg>`
      + `<p class="hint">${esc(T('pgHint'))}</p></div>`;
  }
  function qualityHtml() {
    const me = {}, op = {}; CLS.forEach((k) => { me[k] = 0; op[k] = 0; });
    let n = 0;
    st.list.forEach((e) => { if (!e.sum) return; n++; const c = e.me || 'w', o = c === 'w' ? 'b' : 'w'; CLS.forEach((k) => { me[k] += (e.sum[c] && e.sum[c][k]) || 0; op[k] += (e.sum[o] && e.sum[o][k]) || 0; }); });
    if (!n) return '';
    const per = (x) => (x / n).toFixed(1);
    const rows = CLS.filter((k) => k !== 'superBrilliant' || st.ctx.superOn || me[k] || op[k]).map((k) => `<div class="lc-row" title="${esc(T('cd_' + k))}"><span class="lc-ic">${R.icon(k, 22)}</span><span class="lc-name" style="color:${R.COLORS[k]}">${esc(T('cl_' + k))}</span><b class="lc-n">${me[k]}</b><span class="lc-per">${per(me[k])}</span><span class="lc-op">${op[k]}</span></div>`).join('');
    return `<div class="card"><h2>${esc(T('bgCats'))}</h2><div class="lc"><div class="lc-row lc-head"><span></span><span></span><b class="lc-n">${esc(T('bgYou'))}</b><span class="lc-per">${esc(T('bgPer'))}</span><span class="lc-op">${esc(T('bgOpp'))}</span></div>${rows}</div></div>`;
  }
  function phasesHtml() {
    const ph = st.bilan.phases, PHN = { opening: T('phOpening'), middlegame: T('phMiddle'), endgame: T('phEnd') }, c = (k) => `style="color:${R.COLORS[k]}"`;
    return `<div class="card"><h2>${esc(T('phTitle'))}</h2><table><thead><tr><th>${esc(T('thPhase'))}</th><th class="num">${esc(T('thMoves'))}</th><th class="num">${esc(T('thInacc'))}</th><th class="num">${esc(T('thMist'))}</th><th class="num">${esc(T('thMiss'))}</th><th class="num">${esc(T('thBlund'))}</th><th class="num">${esc(T('thPer'))}</th></tr></thead><tbody>`
      + Object.keys(ph).map((p) => `<tr><td>${esc(PHN[p])}</td><td class="num">${ph[p].moves}</td><td class="num" ${c('inaccuracy')}>${ph[p].inacc}</td><td class="num" ${c('mistake')}>${ph[p].mist}</td><td class="num" ${c('miss')}>${ph[p].miss || 0}</td><td class="num" ${c('blunder')}>${ph[p].blund}</td><td class="num">${ph[p].moves ? Math.round(ph[p].loss / ph[p].moves) : '–'}</td></tr>`).join('')
      + '</tbody></table></div>';
  }
  /* mes erreurs (gaffes, erreurs, coups manqués) d'un point faible, ou toutes : [{ r, m }] */
  function errorsOf(reviews, w) {
    const out = [];
    reviews.forEach((r) => r.moments.forEach((m) => {
      if (m.kind === 'inacc' || !m.bestUci || !m.fen) return;
      if (w) {
        if (w.kind === 'tactic' && m.motif !== w.theme) return;
        if (w.kind === 'endgame' && !(m.phase === 'endgame' && r.endgame && r.endgame.type === w.theme)) return;
        if (w.kind === 'opening' && !(m.phase === 'opening' && r.opening === w.opening)) return;
      }
      out.push({ r, m });
    }));
    return out;
  }
  const myErrors = (w) => errorsOf(st.reviews, w);
  function typeGroups() {
    const g = new Map();
    myErrors(null).forEach(({ m }) => {
      const angle = m.motif ? (A.THEMES[m.motif] || A.THEMES.tactic).lichess : m.phase, label = m.motif ? T('th.' + m.motif) : T(m.phase === 'opening' ? 'phOpening' : m.phase === 'endgame' ? 'phEnd' : 'phMiddle');
      const x = g.get(angle) || { angle, label, n: 0 }; x.n++; g.set(angle, x);
    });
    return [...g.values()].sort((a, b) => b.n - a.n);
  }
  /* tendance d'un point faible : erreurs par partie, ces parties contre les N d'avant (au moins 5 parties avant) */
  function trendHtml(w) {
    if (!prevOk()) return '';
    const a = errorsOf(st.reviews, w).length / st.reviews.length, before = errorsOf(st.prev, w).length, b = before / st.prev.length, n = st.prev.length;
    if (!b) return a ? `<div class="trend up">${esc(T('tdNew', { n }))}</div>` : '';
    if (!a) return `<div class="trend down">${esc(T('tdGone', { p: before }))}</div>`;
    const d = (a - b) / b, p = Math.round(Math.abs(d) * 100);
    return Math.abs(d) < 0.15 ? `<div class="trend">${esc(T('tdFlat', { n }))}</div>` : `<div class="trend ${d < 0 ? 'down' : 'up'}">${esc(T(d < 0 ? 'tdDown' : 'tdUp', { p, n }))}</div>`;
  }
  const howTxt = (m) => (m.how === 'missed' ? ' — ' + T('exMissed') : m.how === 'allowed' ? ' — ' + T('exOffered') : '');
  const secs = (s) => (s >= 60 ? Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0') + ' s' : (s < 10 ? s.toFixed(1) : Math.round(s)) + ' s');
  const clockTxt = (m) => (m.left != null ? ' · ⏱ ' + T('tmLeft', { s: secs(m.left) }) + (m.spent != null ? ', ' + T('tmSpent', { s: secs(m.spent) }) : '') : '');
  const exLine = (r, m) => `<div class="ex">· ${esc(T('exMove', { g: r.label, n: m.no }))} : <b>${esc(m.san)}</b> <span style="color:${R.COLORS[m.cls] || '#ccc'}">${esc(m.cls ? T('cl_' + m.cls) : '')}</span>${m.best ? ' (' + esc(T('exBest')) + ' : ' + esc(m.best) + ')' : ''}${esc(howTxt(m))}<span class="muted">${esc(clockTxt(m))}</span> <a class="exl" href="${H.reviewUrl(r.entry, m.ply + 1)}" target="_blank" title="${esc(T('exOpen'))}">🔬</a></div>`;
  function levelHtml() {
    const l = st.lvl || { d: 2, auto: true };
    return `<div class="lvl" id="pg-lvl-box"><span class="lvt">${esc(T('lvTitle'))}</span><select id="pg-lvl">${DIFFS.map((d, i) => `<option value="${i}"${i === l.d ? ' selected' : ''}>${esc(T('lv_' + d))}</option>`).join('')}</select>`
      + `<label class="check"><input type="checkbox" id="pg-lvl-auto"${l.auto ? ' checked' : ''}> ${esc(T('lvAuto'))}</label><small class="muted">${esc(T('lvHint', { r: DIFF_ELO[l.d] }))}</small></div>`;
  }
  function paintLevel() { const b = st.box && st.box.querySelector('#pg-lvl-box'); if (b) b.outerHTML = levelHtml(); }
  function weakHtml() {
    const b = st.bilan;
    const groups = typeGroups();
    let h = `<div class="card"><h2>${esc(T('pwTitle'))}</h2><p class="hint">${esc(T('pwHint'))}</p>${levelHtml()}`
      + (groups.length ? `<div class="pz5"><button class="primary" data-p="pz5">${esc(T('pwPuz5All', { n: groups.length * 5 }))}</button><span class="muted">${esc(T('pwTypes', { t: groups.map((x) => x.label + ' ×' + x.n).join(' · ') }))}</span></div>` : '');
    if (!b.weaknesses.length) h += `<p class="empty">${esc(T('wNone'))}</p>`;
    b.weaknesses.slice(0, 6).forEach((w, i) => {
      const kind = w.kind === 'tactic' ? T('wTactic') : w.kind === 'endgame' ? T('wEndgame') : T('wOpening'), mine = myErrors(w).sort((x, y) => y.m.loss - x.m.loss);
      h += `<div class="weak"><h4>${i + 1}. ${esc(A.weaknessTitle(w))} <span class="tag">${esc(kind)}</span></h4><div>${esc(A.weaknessDetail(w))}</div>${trendHtml(w)}
        ${mine.slice(0, 3).map((x) => exLine(x.r, x.m)).join('')}
        <div class="acts"><a class="btn" target="_blank" rel="noopener" href="${esc(A.puzzleUrl(w.theme))}">${esc(T('pwPuzTheme', { t: A.weaknessTitle(w) }))}</a>
        <button data-p="puz10" data-i="${i}">${esc(T('pwPuz10'))}</button>
        ${mine.length ? `<button data-p="mine" data-i="${i}">${esc(T('pwMine', { n: mine.length }))}</button>` : ''}
        <button data-p="vids" data-i="${i}">▶ ${esc(T('wVid'))}</button></div><div class="vids" id="pv-${i}"></div></div>`;
    });
    return h + '</div>';
  }
  /* ---------------- gestion du temps (parties avec la pendule) */
  function timeHtml() {
    const t = A.timeStats(st.reviews);
    if (!t) return st.reviews.length ? `<div class="card tm"><p class="hint">${esc(T('tmNone'))}</p></div>` : '';
    const every = (r) => (r ? Math.max(1, Math.round(1 / r)) : null), a = every(t.rateTT), b = every(t.rateNormal), sec = (v) => (v == null ? '–' : secs(v));
    const tt = errorsOf(st.reviews, null).filter((x) => x.m.tt), tips = [];
    if (t.ttErr >= 2 && t.ttShare >= 0.4) tips.push(T('tmTipTT'));
    if (t.fastGames && t.fast >= 3 && t.fast / Math.max(1, t.err) >= 0.3) tips.push(T('tmTipFast'));
    if (t.flagged >= 2) tips.push(T('tmTipFlag', { n: t.flagged }));
    if (t.avg.opening != null && t.avg.middlegame != null && t.avg.opening > 8 && t.avg.opening > 1.5 * t.avg.middlegame) tips.push(T('tmTipOpen'));
    return `<div class="card tm" id="pg-time"><h2>${esc(T('tmTitle'))} <span class="tag">${esc(T('tmGames', { n: t.games }))}</span></h2>
      <div class="grid">${kpi(t.err ? Math.round(100 * t.ttShare) + ' %' : '–', T('tmShare'), T('tmShareSub'))}
      ${kpi(t.inTT ? (a ? T('tmRate', { a }) : T('tmRateNone')) : '–', '', t.inTT && b ? T('tmRateSub', { b }) : '')}
      ${t.fastGames ? kpi(t.fast, T('tmFast'), T('tmFastSub')) : ''}${kpi(t.flagged, T('tmFlag'))}</div>
      <p class="muted">${esc(T('tmAvg', { a: sec(t.avg.opening), b: sec(t.avg.middlegame), c: sec(t.avg.endgame) }))}</p>
      ${(tips.length ? tips : [T('tmTipOk')]).map((x) => `<p class="${tips.length ? 'tip' : 'good'}">${esc(x)}</p>`).join('')}
      ${tt.length ? `<div class="acts"><button data-p="tterr">${esc(T('tmTT', { n: tt.length }))}</button></div>` : ''}</div>`;
  }
  function errorsHtml() {
    const all = myErrors(null), top = all.slice().sort((x, y) => y.m.loss - x.m.loss).slice(0, 6);
    if (!all.length) return `<div class="card"><h2>${esc(T('meTitle'))}</h2><p class="good">✓ ${esc(T('meNone'))}</p></div>`;
    return `<div class="card"><h2>${esc(T('meTitle'))} <span class="tag">${esc(T('meTag', { n: all.length, g: st.reviews.length }))}</span></h2><p class="hint">${esc(T('meHint'))}</p>
      <div class="row"><select id="pg-order"><option value="new"${st.order === 'new' ? ' selected' : ''}>${esc(T('meNew'))}</option><option value="loss"${st.order === 'loss' ? ' selected' : ''}>${esc(T('meLoss'))}</option></select><button class="primary" data-p="allerr">${esc(T('meAll', { n: all.length }))}</button></div>
      <div class="mk-top"><b class="muted">${esc(T('meTop'))}</b>${top.map((x) => exLine(x.r, x.m)).join('')}</div></div>`;
  }
  function openingsHtml() {
    const ops = st.bilan.openings.slice(0, 8); if (!ops.length) return '';
    const ev = (v) => (v == null ? '–' : (v > 0 ? '+' : '') + (v / 100).toFixed(2));
    // qui sort de la théorie en premier (le coup après le dernier coup « Théorique » de chaque revue)
    const wb = st.reviews.filter((r) => r.book), mine = wb.filter((r) => r.book.mine).length;
    const first = wb.length ? `<p class="bookfirst">${esc(T('opBookFirst', { p: Math.round(100 * mine / wb.length), a: mine, b: wb.length, m: Math.round(wb.reduce((t, r) => t + Math.floor(r.book.ply / 2) + 1, 0) / wb.length) }))}</p>` : '';
    const byOp = (name) => { const g = wb.filter((r) => r.opening === name); return g.length ? g.filter((r) => r.book.mine).length + '/' + g.length : '–'; };
    return `<div class="card"><h2>${esc(T('opTitle2'))}</h2>${first}<table><thead><tr><th>${esc(T('thOpening'))}</th><th class="num">${esc(T('thGames'))}</th><th class="num">${esc(T('thEval10'))}</th><th class="num">${esc(T('thOpErr'))}</th><th class="num">${esc(T('thBookFirst'))}</th></tr></thead><tbody>`
      + ops.map((o) => `<tr><td>${esc(o.name)}</td><td class="num">${o.games}</td><td class="num ${o.avgEval != null && o.avgEval < -50 ? 'lp' : o.avgEval > 50 ? 'wp' : ''}">${ev(o.avgEval)}</td><td class="num">${o.mistakes}</td><td class="num">${byOp(o.name)}</td></tr>`).join('') + '</tbody></table></div>';
  }
  function strengthsHtml() { const s = st.bilan.strengths; return s.length ? `<div class="card"><h2>${esc(T('strTitle'))}</h2>${s.map((x) => `<div class="good">✓ ${esc(A.strengthText(x))}</div>`).join('')}</div>` : ''; }

  /* ---------------- positions du jour : tes erreurs de tout l'historique, en répétition espacée (drill.js) */
  const drillSize = () => TR.drillSize();
  const inDur = (ms) => (ms < 864e5 ? T('drHours', { n: Math.max(1, Math.round(ms / 36e5)) }) : T('drDays', { n: Math.round(ms / 864e5) }));
  const pill = (key, n, cls) => (n ? `<span class="upill ${cls}">${esc(T(key, { n }))}</span>` : '');
  const nextDue = (pool, state) => Math.min(...pool.map((p) => (state[p.id] ? state[p.id].due : Infinity)));
  /* les erreurs où tu t'es trompé dans plusieurs parties (la même position) : en tête des séances */
  const repeatedOf = () => (st.pool || []).filter((p) => p.rep > 1).sort((a, b) => b.rep - a.rep || b.at - a.at);
  function drillInner(prog) {
    if (prog) return `<p class="muted">⏳ ${esc(T('drLoad', prog))}</p>`;
    if (!st.pool) return '<p class="muted">⏳</p>';
    if (!st.pool.length) return `<p class="hint">${esc(T('drNone'))}</p>`;
    const now = Date.now(), c = DR.counts(st.pool, st.drill, now), size = drillSize(), k = Math.min(size, c.due + c.fresh), reps = repeatedOf();
    const next = k ? 0 : nextDue(st.pool, st.drill);
    const repLine = (p) => { const x = st.poolMap.get(p.id), r = x.r, m = x.m; return `<div class="ex">· <b class="repn">×${p.rep}</b> ${esc(T('exMove', { g: r.label, n: m.no }))} : <b>${esc(m.san)}</b> <span style="color:${R.COLORS[m.cls] || '#ccc'}">${esc(m.cls ? T('cl_' + m.cls) : '')}</span>${m.best ? ' (' + esc(T('exBest')) + ' : ' + esc(m.best) + ')' : ''} <a class="exl" href="${H.reviewUrl(r.entry, m.ply + 1)}" target="_blank" title="${esc(T('exOpen'))}">🔬</a></div>`; };
    const npz = st.pool.filter((p) => /^pz:/.test(p.id)).length;
    return `<div class="row drrow"><div class="upills">${pill('drDue', c.due, 'redo')}${pill('drFresh', c.fresh, 'add')}${pill('drLearned', c.learned, 'kept')}${pill('drRep', c.rep, 'rep')}${pill('drPz', npz, 'pz')}</div><div class="grow"></div>`
      + `<label class="drsize"><select id="pg-drill-n">${DR.SIZES.map((n) => `<option value="${n}"${n === size ? ' selected' : ''}>${n}</option>`).join('')}</select> ${esc(T('drSize'))}</label>`
      + (k ? `<button class="primary" data-p="drill">${esc(T('drGo', { n: k }))}</button>` : '') + '</div>'
      + (k ? '' : `<p class="good">${esc(T('drDone', { d: inDur(Math.max(0, next - now)) }))}</p>`)
      + (reps.length ? `<div class="drrep" id="pg-drrep"><p>${esc(T('drRepTitle', { n: reps.length }))}</p>${reps.slice(0, 4).map(repLine).join('')}${reps.length > 4 ? `<p class="muted small">${esc(T('drRepMore', { n: reps.length - 4 }))}</p>` : ''}<div class="acts"><button data-p="drrep">${esc(T('drRepGo', { n: reps.length }))}</button></div></div>` : '')
      + `<p class="hint">${esc(T('drHint'))}</p>`;
  }
  const drillHtml = () => `<div class="card drill" id="pg-drill"><h2>${esc(T('drTitle'))}</h2><div class="drbody">${drillInner()}</div></div>`;
  function paintDrill(prog) { const b = st.box && st.box.querySelector('#pg-drill .drbody'); if (b) b.innerHTML = drillInner(prog); paintSession(); }

  /* ---------------- sorties du livre d'ouvertures : une carte par position où tu as quitté la théorie, et ton répertoire */
  const sanAt = (fen, uci) => { try { return new globalThis.ChessLib.Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch (e) { return uci; } };
  const moveNo = (ply, san) => (Math.floor(ply / 2) + 1) + (ply % 2 === 0 ? '.' : '…') + san;
  /* la position avant ta sortie ; à jouer : la ligne principale du livre depuis là (ton coup, sa réponse… jusqu'à 3 de tes coups), un autre coup du livre est accepté */
  function opItem(r, op, rep) {
    const id = 'op:' + globalThis.CXBookKey(op.fen), c = st.opState[id], now = Date.now(), line = myLine(op.fen, r.color, 5);
    if (line.length % 2 === 0) line.pop(); // la suite finit sur ton coup
    if (!line.length) return null;
    const pv = op.line && op.line[op.ply - 1];
    return { id, kind: 'op', fen: op.fen, color: r.color, solution: line, playedUci: op.uci, playedSan: op.san, lastMove: pv ? { from: pv.slice(0, 2), to: pv.slice(2, 4) } : null,
      title: r.label + ' · ' + T('trMove', { n: Math.floor(op.ply / 2) + 1 }),
      sub: T('opYouPlayed', { m: moveNo(op.ply, op.san) }) + (op.name ? ' · ' + op.name : '') + (rep > 1 ? ' · ' + T('drRepIn', { n: rep }) : '') + (c && c.due > now ? ' · ' + T('drBox', { d: inDur(c.due - now) }) : ''),
      accept: (uci, step, fen) => { const b = BK.at(fen); return b && b.moves.some((x) => x.uci === uci) ? { msg: T('opAlso', { m: sanAt(fen, uci), b: sanAt(fen, line[step]) }) } : null; },
      // hors du livre aussi : un coup que le moteur trouve aussi bon (à 2 % de points près) est accepté ; « C'est mon ouverture » retire la carte
      judgeAlt: async (uci, fen, exp) => { const j = await judgeMine({ fen, depth: 14 }, uci); return j && j.ok ? { ok: true, msg: T('opAlt', { m: sanAt(fen, uci), b: sanAt(fen, exp) }) } : { ok: false }; },
      mine: true,
      links: [{ label: T('trOpenRev'), url: H.reviewUrl(r.entry, op.ply) }, { label: '♟ ' + T('bdLichess'), url: `https://lichess.org/analysis/${op.fen.replace(/ /g, '_')}?color=${r.color === 'b' ? 'black' : 'white'}` }] };
  }
  /* ton répertoire : dans chaque position du livre, le coup que tu y joues d'habitude (les lignes suivies jusqu'à la sortie du livre) */
  function myBookOf(reviews) {
    const cnt = new Map();
    reviews.forEach((r) => {
      if (!r.op || !r.op.line) return;
      const c = new globalThis.ChessLib.Chess();
      for (const u of r.op.line) {
        if (c.turn() === r.color) { const k = globalThis.CXBookKey(c.fen()), o = cnt.get(k) || {}; o[u] = (o[u] || 0) + 1; cnt.set(k, o); }
        let m = null; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { m = null; } if (!m) break;
      }
    });
    const out = new Map(); cnt.forEach((o, k) => out.set(k, Object.keys(o).sort((a, b) => o[b] - o[a])[0])); return out;
  }
  /* la suite à jouer : à tes coups, celui de ton répertoire s'il est dans le livre, sinon le plus cité du livre ; aux siens, le plus cité */
  function myLine(fen, color, max) {
    const c = new globalThis.ChessLib.Chess(fen), out = [];
    for (let k = 0; k < max; k++) {
      const b = BK.at(c.fen()); if (!b || !b.moves.length) break;
      const pref = c.turn() === color ? st.myBook.get(globalThis.CXBookKey(c.fen())) : null, uci = pref && b.moves.some((x) => x.uci === pref) ? pref : b.moves[0].uci;
      let m = null; try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { m = null; } if (!m) break;
      out.push(uci);
    }
    return out;
  }
  const opItems = (ids) => ids.map((id) => { const x = st.opMap.get(id), p = (st.ops || []).find((y) => y.id === id); return x ? opItem(x.r, x.op, p ? p.rep : 1) : null; }).filter(Boolean);
  /* par camp et par ouverture (le nom de l'historique) : parties, qui sort du livre en premier, ta sortie la plus fréquente */
  function repertoireOf() {
    const g = new Map();
    st.reviews.forEach((r) => {
      const k = r.color + '|' + (r.opening || ''); if (!g.has(k)) g.set(k, { k, color: r.color, name: r.opening || T('unkOpening'), games: 0, me: 0, opp: 0, devs: new Map() });
      const x = g.get(k); x.games++;
      if (!r.op) return;
      if (!r.op.mine) { x.opp++; return; }
      x.me++; const dk = globalThis.CXBookKey(r.op.fen) + r.op.uci, d = x.devs.get(dk) || { op: r.op, n: 0 }; d.n++; x.devs.set(dk, d);
    });
    return [...g.values()].sort((a, b) => b.games - a.games).slice(0, 8);
  }
  const opIdsOfGroup = (x) => [...new Set([...x.devs.values()].map((d) => 'op:' + globalThis.CXBookKey(d.op.fen)))].filter((id) => st.opMap.has(id));
  function opsInner() {
    if (!st.ops) return '<p class="muted">⏳</p>';
    const now = Date.now(), c = DR.counts(st.ops, st.opState, now), k = Math.min(DR.OP_SIZE, c.due + c.fresh);
    let h = !st.ops.length ? `<p class="hint">${esc(T('opNone'))}</p>`
      : `<div class="row drrow"><div class="upills">${pill('drDue', c.due, 'redo')}${pill('drFresh', c.fresh, 'add')}${pill('drLearned', c.learned, 'kept')}${pill('drRep', c.rep, 'rep')}</div><div class="grow"></div>${k ? `<button class="primary" data-p="ops">${esc(T('opGo', { n: k }))}</button>` : ''}</div>`
        + (k ? '' : `<p class="good">${esc(T('opDone', { d: inDur(Math.max(0, nextDue(st.ops, st.opState) - now)) }))}</p>`);
    const rep = repertoireOf();
    if (rep.length) {
      h += `<h4>${esc(T('opRepTitle'))}</h4><table class="reptab"><thead><tr><th>${esc(T('thOpening'))}</th><th>${esc(T('thColor'))}</th><th class="num">${esc(T('thGames'))}</th><th class="num">${esc(T('thOutMe'))}</th><th class="num">${esc(T('thOutOpp'))}</th><th>${esc(T('thOften'))}</th><th></th></tr></thead><tbody>`
        + rep.map((x, i) => {
          const top = [...x.devs.values()].sort((a, b) => b.n - a.n)[0], ids = opIdsOfGroup(x);
          const often = top ? `${esc(T('opOften', { m: moveNo(top.op.ply, top.op.san), b: top.op.book.slice(0, 3).map((u) => sanAt(top.op.fen, u)).join(' / ') }))}${top.n > 1 ? ` <b class="repn">×${top.n}</b>` : ''}` : '–';
          return `<tr><td>${esc(x.name)}</td><td>${x.color === 'w' ? '♔' : '♚'}</td><td class="num">${x.games}</td><td class="num">${x.me}</td><td class="num">${x.opp}</td><td>${often}</td><td>${ids.length ? `<button class="mini" data-p="opg" data-i="${i}" title="${esc(T('opRowT'))}">${esc(T('opRow', { n: ids.length }))}</button>` : ''}</td></tr>`;
        }).join('') + '</tbody></table>';
    }
    return h + `<p class="hint">${esc(T('opHint'))}</p>`;
  }
  const opsHtml = () => `<div class="card drill ops" id="pg-ops"><h2>${esc(T('opTitle3'))}</h2><div class="drbody">${opsInner()}</div></div>`;
  function paintOps() { const b = st.box && st.box.querySelector('#pg-ops .drbody'); if (b) b.innerHTML = opsInner(); paintSession(); }

  /* ---------------- séance du jour : sorties du livre + positions du jour + 5 problèmes du type d'erreur le plus fréquent ; la série */
  function sessionInner() {
    const now = Date.now(), sv = st.streak || DR.streakView(null, now);
    const ops = st.ops ? Math.min(DR.OP_SIZE, (({ due, fresh }) => due + fresh)(DR.counts(st.ops, st.opState, now))) : 0;
    const pos = st.pool ? Math.min(drillSize(), (({ due, fresh }) => due + fresh)(DR.counts(st.pool, st.drill, now))) : 0, top = typeGroups()[0];
    const cvn = st.cvs ? Math.min(2, (({ due, fresh }) => due + fresh)(DR.counts(st.cvs, st.cvState, now))) : 0;
    const egn = Math.min(1, (({ due, fresh }) => due + fresh)(DR.counts(egPool(), st.egState || {}, now)));
    const parts = [ops ? T('seOps', { n: ops }) : '', pos ? T('sePos', { n: pos }) : '', cvn ? T('seCv', { n: cvn }) : '', egn ? T('seEg', { n: egn }) : '', top ? T('sePuz', { t: top.label }) : ''].filter(Boolean);
    const streak = sv.cur ? `<span class="streak on">${esc(T('seStreak', { n: sv.cur }))}</span>` : `<span class="streak">${esc(T('seNoStreak'))}</span>`;
    return `<div class="row serow">${streak}${sv.best ? `<span class="muted small">${esc(T('seBest', { n: sv.best }))}</span>` : ''}<span class="muted small">${esc(sv.done ? T('seCounted') : T('seToday', { a: sv.today, b: sv.goal }))}</span></div>`
      + (parts.length ? `<div class="row serow"><b class="sewhat">${esc(parts.join(' · '))}</b><div class="grow"></div><button class="primary" data-p="session">${esc(T('seGo'))}</button></div>${!ops && !pos && top ? `<p class="muted small">${esc(T('seEmpty'))}</p>` : ''}` : `<p class="hint">${esc(T('seNone'))}</p>`)
      + `<p class="hint">${esc(T('seHint'))}</p><label class="check"><input type="checkbox" id="pg-badge"${st.badge ? ' checked' : ''}> ${esc(T('seBadge'))}</label>`;
  }
  const sessionHtml = () => `<div class="card session" id="pg-session"><h2>${esc(T('seTitle'))}</h2><div class="sebody">${sessionInner()}</div></div>`;
  function paintSession() { const b = st.box && st.box.querySelector('#pg-session .sebody'); if (b) b.innerHTML = sessionInner(); tidy(st.box); }
  async function loadExtras() {
    st.streak = await DR.streak();
    try { st.badge = (await new Promise((r) => chrome.storage.local.get('cxBadge', r))).cxBadge !== false; } catch (e) { st.badge = true; }
    st.cvState = await DR.load(DR.CV_KEY); st.egState = await DR.load(DR.EG_KEY);
    try { st.blind = (await new Promise((r) => chrome.storage.local.get('cxBlind', r))).cxBlind || {}; } catch (e) { st.blind = {}; }
  }

  /* les cartes des parties choisies en haut (on travaille ce qu'on fait encore) ; le hub et l'icône lisent cxDrillInfo et cxOpInfo */
  async function drillPool() {
    st.drill = await DR.load(); st.opState = await DR.load(DR.OP_KEY); st.opOk = await DR.load(TR.OP_MINE);
    const d = TR.drillPoolOf(st.reviews, st.drill), o = TR.opPoolOf(st.reviews, st.opOk), now = Date.now();
    st.pzSaved = await PZ.saved(); st.pzDirty = false;
    Object.keys(st.pzSaved).forEach((id) => { d.pool.push({ id, at: st.pzSaved[id].at || 0, loss: 0, rep: 1 }); d.map.set(id, { pz: st.pzSaved[id] }); }); // problèmes ratés
    st.pool = d.pool; st.poolMap = d.map; st.ops = o.pool; st.opMap = o.map; st.myBook = myBookOf(st.reviews);
    await DR.save(st.drill, DR.infoOf(st.pool, st.drill, now, drillSize()));
    await DR.save(st.opState, DR.infoOf(st.ops, st.opState, now, DR.OP_SIZE), DR.OP_KEY, DR.OP_INFO);
    paintDrill(); paintOps();
    if (st.autoDrill) { st.autoDrill = false; startDrill(); }
    if (st.autoSession) { st.autoSession = false; startSession(); }
  }
  function startDrill() {
    if (!st.pool || !st.pool.length) return;
    const ses = DR.session(st.pool, st.drill, Date.now(), drillSize()); // au hasard, celles à revoir d'abord ; les autres attendent leur date
    if (!ses.length) return;
    openTrainer(ses.map(poolItem), T('drSet'));
  }
  function startOps() {
    if (!st.ops || !st.ops.length) return;
    const items = opItems(DR.session(st.ops, st.opState, Date.now(), DR.OP_SIZE).map((p) => p.id));
    if (items.length) openTrainer(items, T('opSet'));
  }
  async function startSession(btn) {
    const now = Date.now(), items = [], txt = btn && btn.textContent;
    if (st.ops && st.ops.length) items.push(...opItems(DR.session(st.ops, st.opState, now, DR.OP_SIZE).map((p) => p.id)));
    if (st.pool && st.pool.length) DR.session(st.pool, st.drill, now, drillSize()).forEach((p) => items.push(poolItem(p)));
    items.push(...cvSession(2)); // 2 positions à rejouer contre le moteur au plus (c'est plus long)
    items.push(...egSession(1)); // et 1 finale essentielle
    const top = typeGroups()[0];
    if (top) {
      if (btn) { btn.disabled = true; btn.textContent = T('seLoading'); }
      try { const l = st.lvl || await loadLevel(null); items.push(...await PZ.fetchItems(top.angle, 5, l.d, (k) => `${top.label} · ${k + 1}/5`, T)); } catch (e) { /* Lichess ne répond pas : la séance se fait sans les problèmes */ }
      if (btn) { btn.disabled = false; btn.textContent = txt; }
    }
    if (items.length) openTrainer(items, T('seSet')); else if (top) st.ctx.toast(T('pwFail'));
  }

  /* ---------------- pourquoi tu perds : la cause de chaque défaite (A.lossCause), avec l'entraînement qui la travaille */
  const fmtCp = (cp) => (Math.abs(cp) >= 1000 ? T('bdMate') : (cp > 0 ? '+' : cp < 0 ? '−' : '') + Math.abs(cp / 100).toFixed(1));
  function lossRows() {
    const lost = st.reviews.filter((r) => r.result === 'l'), by = new Map();
    lost.forEach((r) => { const c = A.lossCause(r); if (!by.has(c.cause)) by.set(c.cause, []); by.get(c.cause).push({ r, m: c.m }); });
    return { lost, rows: A.LOSS_CAUSES.filter((k) => by.has(k)).map((k) => ({ k, list: by.get(k) })).sort((a, b) => b.list.length - a.list.length) };
  }
  const topMotifs = (list) => { const c = {}; list.forEach((x) => { if (x.m && x.m.motif) c[x.m.motif] = (c[x.m.motif] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a]); };
  const lsErrs = (row) => row.list.filter((x) => x.m && x.m.bestUci && x.m.fen);
  function lossAct(row, i) {
    const k = row.k;
    if (k === 'tactic') { const t = topMotifs(row.list)[0]; return t ? `<button data-p="lspz" data-t="${esc(t)}">${esc(T('lsPuz', { t: T('th.' + t) }))}</button>` : ''; }
    if (k === 'endgame') return `<button data-p="lspz" data-t="endgame">${esc(T('lsPuz', { t: T('phEnd') }))}</button>`;
    if (k === 'flag' || k === 'tt') return `<button data-p="totime">${esc(T('lsTime'))}</button>`;
    if (k === 'opening' && st.ops && st.ops.length) return `<button data-p="ops">${esc(T('lsOps'))}</button>`;
    if (k === 'wasted' && (st.cvs || []).some((p) => p.goal === 'win')) return `<button data-p="cv">${esc(T('lsCv'))}</button>`;
    const n = lsErrs(row).length; return n ? `<button data-p="lserr" data-i="${i}">${esc(T('lsErr', { n }))}</button>` : '';
  }
  const lsLine = (r, m) => `<div class="ex">· ${m ? `${esc(T('exMove', { g: r.label, n: m.no }))} : <b>${esc(m.san)}</b>${m.best ? ' (' + esc(T('exBest')) + ' : ' + esc(m.best) + ')' : ''}` : esc(r.label)} <a class="exl" href="${H.reviewUrl(r.entry, m ? m.ply + 1 : 0)}" target="_blank" title="${esc(T('exOpen'))}">🔬</a></div>`;
  function lossHtml() {
    const { lost, rows } = lossRows(); st.lossRows = rows;
    const cw = (st.cvs || []).filter((p) => p.goal === 'win').length, chh = (st.cvs || []).filter((p) => p.goal === 'hold').length;
    if (!lost.length && !cw && !chh) return '';
    let h = `<div class="card losses" id="pg-loss"><h2>${esc(T('lsTitle'))} <span class="tag">${esc(T('lsTag', { n: lost.length, g: st.reviews.length }))}</span></h2>`;
    if (!lost.length) h += `<p class="good">✓ ${esc(T('lsNone'))}</p>`;
    rows.forEach((row, i) => {
      const p = Math.round(100 * row.list.length / lost.length), mot = row.k === 'tactic' ? topMotifs(row.list).slice(0, 3).map((t) => T('th.' + t)).join(', ') : '';
      h += `<div class="lsrow" data-k="${row.k}"><div class="row lshead"><b>${esc(T('ls_' + row.k))}</b><span class="muted small">${esc(T('lsN', { n: row.list.length }))}</span><div class="grow"></div><b class="lsp">${p} %</b></div>`
        + `<div class="lsbar"><i style="width:${p}%"></i></div><div class="muted small">${esc(T('lsd_' + row.k, { t: mot }))}</div>`
        + `<details class="lsd"><summary>${esc(T('lsGames'))}</summary>${row.list.slice(0, 8).map((x) => lsLine(x.r, x.m)).join('')}</details><div class="acts">${lossAct(row, i)}</div></div>`;
    });
    if (cw + chh) {
      const now = Date.now(), c = DR.counts(st.cvs, st.cvState, now), k = Math.min(3, c.due + c.fresh);
      h += `<div class="cvrow" id="pg-cv"><div class="row"><b>${esc(T('cvTitle'))}</b><span class="muted">${esc(T('cvCounts', { w: cw, h: chh }))}</span><div class="grow"></div>`
        + (k ? `<button class="primary" data-p="cv">${esc(T('cvGo', { n: k }))}</button>` : `<span class="good">${esc(T('opDone', { d: inDur(Math.max(0, nextDue(st.cvs, st.cvState) - now)) }))}</span>`) + `</div><p class="hint">${esc(T('cvHint'))}</p></div>`;
    }
    return h + (lost.length ? `<p class="hint">${esc(T('lsHint'))}</p>` : '') + '</div>';
  }
  function paintLoss() { const b = st.box && st.box.querySelector('#pg-loss'); if (b) b.outerHTML = lossHtml(); tidy(st.box); paintPlan(); }

  /* ---------------- convertir et tenir : tes positions gagnantes non converties et tenables perdues, rejouées contre le moteur (10 coups) */
  function cvPoolOf(reviews) {
    const g = new Map();
    reviews.slice().sort((x, y) => y.at - x.at).forEach((r) => A.convertSpots(r).forEach((x) => {
      const id = 'cv:' + globalThis.CXBookKey(x.m.fen); if (!g.has(id)) g.set(id, { id, r, x, n: 0 }); g.get(id).n++;
    }));
    const pool = [], map = new Map();
    g.forEach((v) => { pool.push({ id: v.id, at: v.r.at, loss: v.x.m.loss, rep: v.n, goal: v.x.goal }); map.set(v.id, v); });
    return { pool, map };
  }
  // le moteur adverse joue au niveau de « jouer contre le moteur » (réglé dans la revue, sinon d'après ton Elo) ; le juge, à pleine force
  let cvE = null, cvQ = Promise.resolve();
  const cvRun = (fn) => { const run = cvQ.then(async () => { if (!cvE) { const e = CX.Engine(); await e.init(); cvE = e; } return fn(cvE); }); cvQ = run.catch(() => {}); return run; };
  const cvEngine = () => ({
    move: (fen) => cvRun((e) => e.play(fen, CX.VS_LEVELS[CX.vsLevel(st.bilan && st.bilan.medianRating)])),
    eval: (fen) => withEngine(async (e) => { const l = (await e.analyse(fen, 12, 1))[0]; return l ? (l.mate != null ? { mate: l.mate } : { cp: l.cp || 0 }) : { cp: 0 }; })
  });
  function cvItem(id) {
    const v = st.cvMap.get(id); if (!v) return null;
    const r = v.r, m = v.x.m, goal = v.x.goal, c = st.cvState[id], now = Date.now();
    return { id, kind: 'cv', fen: m.fen, color: r.color, lastMove: m.prev ? { from: m.prev.slice(0, 2), to: m.prev.slice(2, 4) } : null,
      title: r.label + ' · ' + T('trMove', { n: m.no }), sub: T(goal === 'win' ? 'cvWinSub' : 'cvHoldSub', { e: fmtCp(m.evb), m: m.san }) + (c && c.due > now ? ' · ' + T('drBox', { d: inDur(c.due - now) }) : ''),
      play: { goal, moves: 10, engine: cvEngine() }, links: [{ label: T('trOpenRev'), url: H.reviewUrl(r.entry, m.ply) }] };
  }
  const cvSession = (k) => DR.session(st.cvs || [], st.cvState, Date.now(), 5).slice(0, k).map((p) => cvItem(p.id)).filter(Boolean);

  /* ---------------- finales essentielles (endgames.js) : contre la tablebase de Lichess, cartes cxEgDrill ; là même sans partie analysée */
  const EG = globalThis.CXEnd;
  const egPool = () => EG.LIST.map((x) => ({ id: EG.idOf(x), at: 0, loss: 0, rep: 1 }));
  function egItem(id) {
    const x = EG.byId(id); if (!x) return null;
    const c = (st.egState || {})[id], now = Date.now();
    return { id, kind: 'eg', fen: x.fen, color: x.fen.split(' ')[1], title: T('egN_' + x.id),
      sub: T('egGoal_' + x.goal, { n: x.moves }) + ' · ' + T('egT_' + x.id) + (c && c.due > now ? ' · ' + T('drBox', { d: inDur(c.due - now) }) : ''),
      play: EG.playOf(x, withEngine, T) };
  }
  /* à revoir d'abord (les plus en retard), puis les nouvelles dans l'ordre de la liste (des mats simples à Lucena) */
  function egSession(k) {
    const now = Date.now(), s = st.egState || {}, pool = egPool();
    const due = pool.filter((p) => s[p.id] && s[p.id].due <= now).sort((a, b) => s[a.id].due - s[b.id].due);
    return due.concat(pool.filter((p) => !s[p.id])).slice(0, k).map((p) => egItem(p.id)).filter(Boolean);
  }
  function egInner() {
    const now = Date.now(), s = st.egState || {}, pool = egPool(), c = DR.counts(pool, s, now), k = Math.min(3, c.due + c.fresh);
    const stOf = (id) => { const x = s[id]; return !x ? 'new' : x.due <= now ? 'due' : x.b >= 4 ? 'learned' : 'wait'; };
    const h = '<div class="eggrid">' + EG.GROUPS.map((g) => `<div class="egg"><h4>${esc(T('egG_' + g))}</h4>` + EG.LIST.filter((x) => x.group === g).map((x) => {
      const id = EG.idOf(x), k2 = stOf(id), lbl = k2 === 'wait' ? inDur(s[id].due - now) : T('egSt_' + k2), tip = s[id] && s[id].due > now ? T('drBox', { d: inDur(s[id].due - now) }) : T('egPlay');
      return `<button class="egi ${k2}" data-p="eg1" data-id="${esc(id)}" title="${esc(tip)}"><span class="egn">${esc(T('egN_' + x.id))}</span><small>${esc(T('egGoal_' + x.goal, { n: x.moves }))}</small><i class="egs">${esc(lbl)}</i></button>`;
    }).join('') + '</div>').join('') + '</div>';
    return h + `<div class="row egrow"><div class="grow"></div>${k ? `<button class="primary" data-p="eg">${esc(T('egGo', { n: k }))}</button>` : `<span class="good">${esc(T('egUpToDate', { d: inDur(Math.max(0, nextDue(pool, s) - now)) }))}</span>`}</div>`;
  }
  function egHtml() {
    const s = st.egState || {}, a = EG.LIST.filter((x) => (s[EG.idOf(x)] || {}).b >= 4).length;
    return `<div class="card eg" id="pg-eg"><h2>${esc(T('egTitle'))} <span class="tag">${esc(T('egTag', { a, n: EG.LIST.length }))}</span></h2><p class="hint">${esc(T('egSub'))}</p><div class="egbody">${egInner()}</div></div>`;
  }
  function paintEg() { const b = st.box && st.box.querySelector('#pg-eg'); if (b) b.outerHTML = egHtml(); paintSession(); }

  /* ---------------- quand tu joues le mieux : toutes les parties qui passent les filtres du haut (pas seulement les N dernières) */
  const pct = (x) => (x == null ? '–' : Math.round(100 * x) + ' %');
  function whenHtml() {
    const games = TR.pick(st.idx || [], Object.assign({}, st.f, { n: 0 })).all.map((e) => ({ at: e.at, result: H.resultOf(e), acc: H.myAcc(e), tc: e.tc })), w = A.whenStats(games);
    if (w.n < 10) return `<div class="card when" id="pg-when"><h2>${esc(T('whTitle'))}</h2><p class="hint">${esc(T('whNeed', { n: w.n }))}</p></div>`;
    const cell = (x, lbl) => `<div class="whc${x.n < 3 ? ' faint' : ''}"><span>${esc(lbl)}</span><b>${pct(x.score)}</b><small class="muted">${esc(T('whN', { n: x.n }))}${x.accAvg != null ? ' · ' + esc(T('whAcc', { a: x.accAvg.toFixed(0) })) : ''}</small><i class="whbar" style="width:${x.score == null ? 0 : Math.round(100 * x.score)}%"></i></div>`;
    const parts = ['morning', 'afternoon', 'evening', 'night'], best = parts.filter((p) => w.part[p].n >= 5).sort((a, b) => w.part[b].score - w.part[a].score)[0];
    const days = T('whDays').split(','), lim = w.limit, cur = (((st.ctx.S || {}).features || {}).sessionTracker || {}).sessionLimit || 0;
    return `<div class="card when" id="pg-when"><h2>${esc(T('whTitle'))}</h2><p class="hint">${esc(T('whSub', { n: w.n }))}</p>`
      + `<h4>${esc(T('whPart'))}</h4><div class="whgrid">${parts.map((p) => cell(w.part[p], T('wh_' + p))).join('')}</div>`
      + `<h4>${esc(T('whDay'))}</h4><div class="whgrid days">${w.day.map((x, i) => cell(x, days[i])).join('')}</div>`
      + `<h4>${esc(T('whRank'))}</h4><div class="whgrid">${w.rank.map((x, i) => cell(x, T('whR' + (i + 1)))).join('')}</div>`
      + (best ? `<p class="good">${esc(T('whBest', { p: T('wh_' + best), s: pct(w.part[best].score) }))}</p>` : '')
      + (lim ? `<p class="tip">${esc(T('whTip', { k1: lim + 1, k: lim, a: pct(w.rank[lim].score), b: pct(w.rank[0].score) }))}</p>`
        + (cur === lim ? `<p class="good">${esc(T('whIsSet', { k: lim }))}</p>` : `<div class="acts"><button data-p="whlimit" data-k="${lim}">${esc(T('whSet', { k: lim }))}</button></div>`)
        : `<p class="good">${esc(T('whNoTip'))}</p>`) + '</div>';
  }

  /* ---------------- contre qui tu joues bien : toutes les parties des filtres du haut qui ont les deux classements (A.oppStats) */
  function oppGames() {
    return TR.pick(st.idx || [], Object.assign({}, st.f, { n: 0 })).all.map((e) => {
      const me = e.me === 'b' ? 'b' : 'w', P = e.players || {};
      return { me: +((P[me] || {}).rating) || 0, opp: +((P[me === 'w' ? 'b' : 'w'] || {}).rating) || 0, result: H.resultOf(e), acc: H.myAcc(e) };
    });
  }
  function gapHtml() {
    const g = A.oppStats(oppGames());
    if (g.n < 10) return `<div class="card when gap" id="pg-gap"><h2>${esc(T('gpTitle'))}</h2><p class="hint">${esc(T('gpNeed', { n: g.n }))}</p></div>`;
    const sg = (d) => (d >= 0 ? '+' : '−') + Math.abs(Math.round(100 * d));
    const cell = (k) => { const x = g.by[k];
      return `<div class="whc${x.n < 3 ? ' faint' : ''}"><span>${esc(T('gpB_' + k))}</span><b>${pct(x.score)}</b><small class="muted">${esc(T('gpN', { n: x.n }))}${x.n ? ' · ' + esc(T('gpExp', { e: pct(x.expected) })) : ''}</small>`
        + (x.n ? `<small class="gpd ${x.diff >= 0.03 ? 'up' : x.diff <= -0.03 ? 'down' : ''}">${sg(x.diff)}</small>` : '') + (x.accAvg != null ? `<small class="muted">${esc(T('gpAcc', { a: x.accAvg.toFixed(0) }))}</small>` : '')
        + `<i class="whbar" style="width:${x.score == null ? 0 : Math.round(100 * x.score)}%"></i></div>`; };
    const side = (k) => (k[0] === 'm' ? 'm' : k === 'eq' ? 'eq' : 'p'), tips = [];
    if (g.worst && g.by[g.worst].diff <= -0.08) tips.push(T('gpTip_down_' + side(g.worst), { d: Math.round(-100 * g.by[g.worst].diff) }));
    if (g.best && g.best !== g.worst && g.by[g.best].diff >= 0.08) tips.push(T('gpTip_up_' + side(g.best), { d: Math.round(100 * g.by[g.best].diff) }));
    return `<div class="card when gap" id="pg-gap"><h2>${esc(T('gpTitle'))}</h2><p class="hint">${esc(T('gpSub', { n: g.n }))}</p>`
      + `<div class="whgrid gp">${A.GAP_BUCKETS.map(cell).join('')}</div>`
      + `<p class="muted small gpperf">${esc(T('gpPerf', { p: g.perf, r: g.meAvg, o: g.oppAvg }))}</p>`
      + (tips.length ? tips.map((t) => `<p class="tip">${esc(t)}</p>`).join('') : `<p class="good">${esc(T('gpTipEven'))}</p>`) + '</div>';
  }

  /* ---------------- problèmes ratés : ils reviennent dans les positions du jour (shared/puzzles.js : cxPzSaved, cartes dans cxDrill) */
  function pzItem(id, x) {
    const c = st.drill[id], now = Date.now();
    return { id, again: true, puzzle: true, fen: x.fen, color: x.color, lastMove: x.lastMove, solution: x.solution, title: T('pzAgain'), sub: T('trRating', { r: x.rating || '?' }) + (c && c.due > now ? ' · ' + T('drBox', { d: inDur(c.due - now) }) : ''),
      links: [{ label: T('trOnLichess'), url: 'https://lichess.org/training/' + x.pid }] };
  }
  const poolItem = (p) => { const x = st.poolMap.get(p.id); return x.pz ? pzItem(p.id, x.pz) : errItem(x.r, x.m); };

  /* ---------------- rapport à partager : la Progression en une page HTML autonome (sans l'entraînement ni les boutons) */
  function download(text, name, type) {
    const url = URL.createObjectURL(new Blob([text], { type })), x = document.createElement('a');
    x.href = url; x.download = name.replace(/[^\w.-]+/g, '_'); document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function htmlReport() {
    let css = ''; try { css = await (await fetch(chrome.runtime.getURL('analyse/analyse.css'))).text(); } catch (e) { css = ''; }
    const c = st.box.cloneNode(true);
    c.querySelectorAll('.psec.shut').forEach((x) => x.classList.remove('shut')); // le rapport montre tout
    c.querySelectorAll('#pg-plan, .pnav, .pfd, .pschev, #ps-train, #pg-session, #pg-drill, #pg-ops, #pg-cv, #pg-eg, .recot, .hfilters, .pfn, button, select, input, label.check, .acts, .vids, .lvl, .pz5').forEach((n) => n.remove());
    c.querySelectorAll('a').forEach((x) => x.replaceWith(...x.childNodes));
    c.querySelectorAll('details').forEach((d) => d.setAttribute('open', ''));
    const who = String(st.ctx.profile.username || ''), day = new Date().toLocaleDateString(A.getLang()), title = esc(T('pgHtmlTitle', { u: who, d: day }));
    const doc = `<!doctype html><html lang="${A.getLang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}\nbody{max-width:1040px;margin:0 auto;padding:24px}.card{break-inside:avoid}</style></head><body><h1>📈 ${title}</h1>${c.innerHTML}<p class="muted small">Chess Theme Studio</p></body></html>`;
    download(doc, `bilan-${who || 'parties'}-${new Date().toISOString().slice(0, 10)}.html`, 'text/html;charset=utf-8');
    st.ctx.toast(T('pgHtmlDone'));
  }


  /* ================================================================ ton plan : par où commencer à ton niveau
     Les paliers (shared/level.js, échelle chess.com rapide) donnent les priorités ; ce que disent tes parties passe devant
     (la cause de 30 % ou plus de tes défaites). Rien n'est caché : le plan pointe vers les cartes de la page, toutes disponibles. */
  A.extend({
    plTitle: { fr: '🎯 Ton plan pour progresser', en: '🎯 Your plan to improve' }, plLevel: { fr: 'Ton niveau', en: 'Your level' },
    plAuto: { fr: 'Auto (≈ {r} rapide chess.com)', en: 'Auto (≈ {r} chess.com rapid)' }, plAutoNone: { fr: 'Auto (pas encore de classement)', en: 'Auto (no rating yet)' },
    plPick: { fr: 'Choisis ton niveau pour voir par où commencer.', en: 'Pick your level to see where to start.' },
    plB_b0: { fr: 'Moins de 500 : la sécurité des pièces', en: 'Under 500: piece safety' }, plB_b1: { fr: '500 à 1000 : principes et tactiques simples', en: '500 to 1000: principles and simple tactics' },
    plB_b2: { fr: '1000 à 1500 : calcul et finales de base', en: '1000 to 1500: calculation and basic endgames' }, plB_b3: { fr: '1500 à 2000 : plans, structures, finales de tours', en: '1500 to 2000: plans, structures, rook endgames' },
    plB_b4: { fr: '2000 et plus : préparation et précision', en: '2000 and up: preparation and precision' },
    plWhyT: { fr: 'Pourquoi ces priorités ?', en: 'Why these priorities?' },
    plWhy: { fr: 'Les paliers suivent l\'échelle chess.com en partie rapide : sur Lichess, compte environ 400 points de plus vers 1000 et 200 vers 2000 (ton niveau est converti tout seul). Ce que dit la recherche : l\'étude seule (problèmes, analyse de tes parties) prédit mieux le niveau que le nombre de parties jouées, et les motifs tactiques se retiennent à force d\'en voir, en les revoyant à intervalles croissants. Le plan dit seulement par où commencer : tout le reste de la page reste là.', en: 'The levels follow the chess.com rapid scale: on Lichess, count about 400 points more around 1000 and 200 around 2000 (your level is converted automatically). What research says: study alone (puzzles, analysing your games) predicts strength better than the number of games played, and tactical patterns stick by seeing many of them, reviewed at growing intervals. The plan only says where to start: everything else on the page stays available.' },
    plMine: { fr: 'D\'après tes parties : {p} de tes défaites viennent de « {c} »', en: 'From your games: {p} of your losses come from “{c}”' },
    plForYou: { fr: 'pour ton niveau', en: 'for your level' }, plCastle: { fr: 'Tu roques avant ton 10e coup dans {a} de tes parties ; sans roque, tu en perds {b}.', en: 'You castle before move 10 in {a} of your games; without castling, you lose {b} of them.' },
    plCastleOk: { fr: 'Tu roques avant ton 10e coup dans {a} de tes parties : continue.', en: 'You castle before move 10 in {a} of your games: keep it up.' },
    plBlindAvg: { fr: '📝 Analyse à l\'aveugle : note moyenne {n}/100 sur tes {k} dernière(s).', en: '📝 Blind analysis: average score {n}/100 over your last {k}.' },
    plBlindOn: { fr: '📝 Me proposer l\'analyse à l\'aveugle', en: '📝 Offer me the blind analysis' }, plBlindIsOn: { fr: '✓ Analyse à l\'aveugle proposée', en: '✓ Blind analysis offered' },
    plBlindDone: { fr: 'La revue te proposera d\'annoter ta partie avant de voir le moteur.', en: 'The review will offer to annotate your game before showing the engine.' },
    plPz: { fr: '🧩 10 problèmes « {t} »', en: '🧩 10 “{t}” puzzles' }, plDrill: { fr: '🧠 Tes positions du jour', en: '🧠 Your positions of the day' },
    plOps: { fr: '📖 Tes sorties du livre', en: '📖 Your book exits' }, plTree: { fr: '🌳 Ton arbre d\'ouvertures', en: '🌳 Your opening tree' }, plTime: { fr: '⏱ Ta gestion du temps', en: '⏱ Your time management' },
    plEgs: { fr: '♚ Finales essentielles', en: '♚ Essential endgames' }, plCv: { fr: '🎯 Positions à convertir', en: '🎯 Positions to convert' },
    pz_hangingPiece: { fr: 'pièce en prise', en: 'hanging piece' }, pz_mateIn1: { fr: 'mat en 1', en: 'mate in 1' }, pz_mateIn2: { fr: 'mat en 2', en: 'mate in 2' }, pz_fork: { fr: 'fourchette', en: 'fork' },
    pz_pin: { fr: 'clouage', en: 'pin' }, pz_skewer: { fr: 'enfilade', en: 'skewer' }, pz_discoveredAttack: { fr: 'attaque à la découverte', en: 'discovered attack' }, pz_defensiveMove: { fr: 'coup défensif', en: 'defensive move' },
    pz_long: { fr: 'en 3 coups', en: '3 moves' }, pz_veryLong: { fr: 'en 4 coups et plus', en: '4+ moves' }, pz_rookEndgame: { fr: 'finale de tours', en: 'rook endgame' }, pz_quietMove: { fr: 'coup calme', en: 'quiet move' }, pz_endgame: { fr: 'finale', en: 'endgame' },
    pr_safety: { fr: 'Ne plus donner de pièces', en: 'Stop giving pieces away' }, pw_safety: { fr: 'À ce niveau, la plupart des parties se perdent sur une pièce laissée en prise. Avant chaque coup : la case d\'arrivée est-elle attaquée ?', en: 'At this level, most games are lost to a piece left hanging. Before each move: is the arrival square attacked?' },
    pr_mates: { fr: 'Les mats de base : deux tours, la dame', en: 'Basic mates: two rooks, the queen' }, pw_mates: { fr: 'Savoir conclure : le mat de l\'escalier et le mat avec la dame suffisent pour gagner les parties gagnées.', en: 'Know how to finish: the ladder mate and the queen mate win the won games.' },
    pr_mate1: { fr: 'Voir les mats en 1', en: 'See mates in 1' }, pw_mate1: { fr: 'Repérer le coup qui gagne tout de suite, chez toi comme chez l\'adversaire.', en: 'Spot the move that wins at once, for you and for your opponent.' },
    pr_tactics: { fr: 'Tactiques en 1-2 coups', en: '1-2 move tactics' }, pw_tactics: { fr: 'Fourchette, clouage, enfilade, attaque à la découverte : beaucoup de petits problèmes, pour reconnaître les motifs.', en: 'Fork, pin, skewer, discovered attack: many short puzzles, to recognise the patterns.' },
    pr_principles: { fr: 'Principes d\'ouverture', en: 'Opening principles' }, pw_principles: { fr: 'Pions au centre, cavaliers et fous dehors, roque avant le 10e coup.', en: 'Pawns in the centre, knights and bishops out, castle before move 10.' },
    pr_threat: { fr: '« Pourquoi l\'adversaire a-t-il joué ce coup ? »', en: '“Why did my opponent play that move?”' }, pw_threat: { fr: 'D\'abord la menace adverse, ensuite ton plan : tes positions du jour reprennent les moments où tu ne l\'as pas vue.', en: 'The opponent\'s threat first, then your plan: your positions of the day bring back the moments you missed it.' },
    pr_calc: { fr: 'Calcul forcé : échecs, captures, menaces', en: 'Forcing calculation: checks, captures, threats' }, pw_calc: { fr: 'Des problèmes de 2-3 coups à résoudre de tête, sans toucher les pièces avant d\'avoir vu la fin.', en: '2-3 move puzzles solved in your head, without touching the pieces before seeing the end.' },
    pr_basicEg: { fr: 'Finales de base : la règle du carré, l\'opposition', en: 'Basic endgames: rule of the square, opposition' }, pw_basicEg: { fr: 'Roi et pion contre roi : la finale qui décide de toutes les finales de pions.', en: 'King and pawn against king: the ending behind every pawn endgame.' },
    pr_own: { fr: 'Tes erreurs, en problèmes', en: 'Your mistakes, as puzzles' }, pw_own: { fr: 'Retrouve le bon coup de tes propres erreurs, et annote tes parties à l\'aveugle avant de voir le moteur.', en: 'Find the right move of your own mistakes, and annotate your games blind before seeing the engine.' },
    pr_convert: { fr: 'Convertir l\'avantage', en: 'Converting the advantage' }, pw_convert: { fr: 'Tes positions gagnantes non converties, à rejouer contre le moteur.', en: 'Your winning positions not converted, to replay against the engine.' },
    pr_repertoire: { fr: 'Ton répertoire et ses plans', en: 'Your repertoire and its plans' }, pw_repertoire: { fr: 'Les coups du livre où tu sors de la théorie, et ce que tes adversaires jouent contre toi.', en: 'The book moves where you leave theory, and what your opponents play against you.' },
    pr_rookEg: { fr: 'Finales de tours : Lucena, Philidor', en: 'Rook endgames: Lucena, Philidor' }, pw_rookEg: { fr: 'Les finales les plus fréquentes : gagner avec Lucena, tenir avec Philidor.', en: 'The most frequent endgames: win with Lucena, hold with Philidor.' },
    pr_prophylaxis: { fr: 'Prophylaxie et coups calmes', en: 'Prophylaxis and quiet moves' }, pw_prophylaxis: { fr: 'Trouver le plan de l\'adversaire et le couper ; choisir le coup calme plutôt que l\'attaque.', en: 'Find the opponent\'s plan and cut it; choose the quiet move over the attack.' },
    pr_blind: { fr: 'Analyse tes parties à l\'aveugle', en: 'Analyse your games blind' }, pw_blind: { fr: 'Note tes coups avant de voir le moteur, puis compare : les entraîneurs le conseillent à partir de ce niveau.', en: 'Annotate your moves before seeing the engine, then compare: coaches advise it from this level.' },
    pr_deepCalc: { fr: 'Calcul long', en: 'Long calculation' }, pw_deepCalc: { fr: 'Des combinaisons de 4 coups et plus, résolues de tête.', en: 'Combinations of 4 moves or more, solved in your head.' },
    // sections de la page
    ps_plan: { fr: '🎯 Ton plan', en: '🎯 Your plan' }, ps_train: { fr: '🏋️ S\'entraîner', en: '🏋️ Train' }, ps_bilan: { fr: '📊 Ton bilan', en: '📊 Your report' }, ps_habits: { fr: '⏱ Tes habitudes', en: '⏱ Your habits' }, ps_open: { fr: '📖 Tes ouvertures', en: '📖 Your openings' },
    psd_train: { fr: 'séance du jour, positions, finales', en: 'daily session, positions, endgames' }, psd_bilan: { fr: 'précision, défaites, erreurs, points faibles', en: 'accuracy, losses, mistakes, weaknesses' },
    psd_habits: { fr: 'pendule, moments, adversaires', en: 'clock, times of day, opponents' }, psd_open: { fr: 'sorties du livre, ouvertures jouées', en: 'book exits, openings played' },
    pfTitle: { fr: 'Filtres', en: 'Filters' }, pfNone: { fr: 'aucune partie analysée pour l\'instant', en: 'no analysed game yet' }, pgHow: { fr: 'Comment ça marche', en: 'How it works' }
  });
  const LV = CX.Level;
  const PLAN = {
    b0: [{ id: 'safety', acts: [{ p: 'drill' }, { p: 'pzt', angle: 'hangingPiece' }], card: 'pg-drill' }, { id: 'mates', acts: [{ p: 'eg1', eg: 'mate-2r' }, { p: 'eg1', eg: 'mate-q' }], card: 'pg-eg' }, { id: 'mate1', acts: [{ p: 'pzt', angle: 'mateIn1' }] }],
    b1: [{ id: 'tactics', acts: [{ p: 'pzt', angle: 'fork' }, { p: 'pzt', angle: 'pin' }, { p: 'pzt', angle: 'skewer' }, { p: 'pzt', angle: 'discoveredAttack' }] }, { id: 'principles', acts: [{ p: 'goto', to: 'pg-ops' }], card: 'pg-ops' }, { id: 'threat', acts: [{ p: 'drill' }, { p: 'pzt', angle: 'defensiveMove' }], card: 'pg-drill' }],
    b2: [{ id: 'calc', acts: [{ p: 'pzt', angle: 'long' }, { p: 'pzt', angle: 'mateIn2' }] }, { id: 'basicEg', acts: [{ p: 'eg1', eg: 'kp-square' }, { p: 'eg1', eg: 'kp-win' }, { p: 'eg1', eg: 'kp-hold' }], card: 'pg-eg' }, { id: 'own', acts: [{ p: 'drill' }, { p: 'blindon' }], card: 'pg-drill' }, { id: 'convert', acts: [{ p: 'cv' }], need: 'cv' }],
    b3: [{ id: 'repertoire', acts: [{ p: 'ops' }, { p: 'tree' }], card: 'pg-ops' }, { id: 'rookEg', acts: [{ p: 'eg1', eg: 'r-lucena' }, { p: 'eg1', eg: 'r-philidor' }, { p: 'pzt', angle: 'rookEndgame' }], card: 'pg-eg' }, { id: 'prophylaxis', acts: [{ p: 'pzt', angle: 'quietMove' }, { p: 'pzt', angle: 'defensiveMove' }] }, { id: 'blind', acts: [{ p: 'blindon' }] }],
    b4: [{ id: 'repertoire', acts: [{ p: 'ops' }, { p: 'tree' }], card: 'pg-ops' }, { id: 'deepCalc', acts: [{ p: 'pzt', angle: 'veryLong' }] }, { id: 'rookEg', acts: [{ p: 'eg1', eg: 'r-lucena' }, { p: 'eg1', eg: 'r-philidor' }, { p: 'pzt', angle: 'rookEndgame' }], card: 'pg-eg' }, { id: 'blind', acts: [{ p: 'blindon' }] }]
  };
  const levelPick = () => { try { const v = localStorage.getItem('cxLevelPick'); return LV.BRACKETS.some((b) => b.id === v) ? v : 'auto'; } catch (e) { return 'auto'; } };
  /* ton niveau : la médiane de tes classements (parties choisies en haut, sinon tout l'historique), ramenée à l'échelle chess.com rapide */
  function myLevel() {
    const auto = LV.fromEntries(st.reviews && st.reviews.length ? st.reviews.map((r) => r.entry) : (st.idx || []), 20), pick = levelPick();
    return { lvl: auto, b: pick !== 'auto' ? LV.BRACKETS.find((x) => x.id === pick) : LV.bracketOf(auto) };
  }
  /* la cause de 30 % ou plus de tes défaites (5 défaites au moins), avec l'entraînement qui la travaille */
  function minePrio() {
    if (!st.bilan) return null;
    const { lost, rows } = lossRows(); if (lost.length < 5 || !rows.length) return null;
    const top = rows[0], share = top.list.length / lost.length; if (share < 0.3) return null;
    const k = top.k, mot = k === 'tactic' ? topMotifs(top.list)[0] : null;
    const acts = k === 'tactic' ? [{ p: 'pzt', angle: (A.THEMES[mot] || A.THEMES.tactic).lichess, label: T('plPz', { t: T('th.' + (mot || 'tactic')) }) }]
      : k === 'flag' || k === 'tt' ? [{ p: 'goto', to: 'pg-time' }] : k === 'opening' ? [{ p: 'ops' }, { p: 'tree' }]
      : k === 'endgame' ? [{ p: 'goto', to: 'pg-eg' }, { p: 'pzt', angle: 'endgame' }] : k === 'wasted' ? [{ p: 'cv' }] : [{ p: 'drill' }];
    const card = { flag: 'pg-time', tt: 'pg-time', opening: 'pg-ops', endgame: 'pg-eg', wasted: 'pg-loss', blunder: 'pg-drill', slow: 'pg-drill' }[k] || null;
    return { id: 'mine', k, share, acts, card };
  }
  const blindOn = () => { const r = (((st.ctx.S || {}).features || {}).autoLichessAnalysis || {}).review || {}; return r.blindAsk === true || (r.blindAsk == null && (myLevel().lvl || 0) >= LV.BLIND_MIN); };
  function actHtml(a) {
    if (a.p === 'blindon') return blindOn() ? `<span class="plok">${esc(T('plBlindIsOn'))}</span>` : `<button class="plbtn" data-p="blindon">${esc(T('plBlindOn'))}</button>`;
    if (a.p === 'cv' && !(st.cvs || []).some((x) => x.goal === 'win')) return '';
    const lbl = a.label || (a.p === 'pzt' ? T('plPz', { t: T('pz_' + a.angle) }) : a.p === 'eg1' ? '♚ ' + T('egN_' + a.eg) : a.p === 'drill' ? T('plDrill') : a.p === 'ops' ? T('plOps') : a.p === 'tree' ? T('plTree') : a.p === 'cv' ? T('plCv')
      : a.p === 'goto' ? T(a.to === 'pg-time' ? 'plTime' : a.to === 'pg-eg' ? 'plEgs' : 'plOps') : a.p);
    return `<button class="plbtn" data-p="${a.p}"${a.angle ? ` data-angle="${esc(a.angle)}"` : ''}${a.eg ? ` data-id="eg:${esc(a.eg)}"` : ''}${a.to ? ` data-to="${esc(a.to)}"` : ''}>${esc(lbl)}</button>`;
  }
  function planItems() {
    const { b } = myLevel(), list = b ? PLAN[b.id].filter((x) => !x.need || (st.cvs || []).some((c) => c.goal === 'win')) : [], mine = minePrio();
    return (mine ? [mine] : []).concat(list); // ce que disent tes parties, puis les priorités du palier (4 au plus)
  }
  function planHtml() {
    const { lvl, b } = myLevel(), pick = levelPick(), items = planItems();
    const sel = `<select id="pg-lvlpick"><option value="auto"${pick === 'auto' ? ' selected' : ''}>${esc(lvl ? T('plAuto', { r: lvl }) : T('plAutoNone'))}</option>${LV.BRACKETS.map((x) => `<option value="${x.id}"${pick === x.id ? ' selected' : ''}>${esc(T('plB_' + x.id))}</option>`).join('')}</select>`;
    const cs = A.castleStats(st.reviews || []), pc = (x) => Math.round(100 * x) + ' %';
    const li = items.map((x, i) => {
      const title = x.id === 'mine' ? T('plMine', { p: pc(x.share), c: T('ls_' + x.k).replace(/^\S+\s/, '') }) : T('pr_' + x.id), why = x.id === 'mine' ? T('lsd_' + x.k, { t: '' }).replace(/\s*:\s*\.$/, '.') : T('pw_' + x.id);
      const extra = x.id === 'principles' && cs && cs.n >= 5 ? `<div class="plx">${esc(cs.early < 0.6 ? T('plCastle', { a: pc(cs.early), b: cs.lossNever == null ? '–' : pc(cs.lossNever) }) : T('plCastleOk', { a: pc(cs.early) }))}</div>` : '';
      return `<li class="pli${x.id === 'mine' ? ' mine' : ''}"><b class="pln">${i + 1}</b><div class="plb"><b>${esc(title)}</b><div class="muted small">${esc(why)}</div>${extra}<div class="placts">${x.acts.map(actHtml).join('')}</div></div></li>`;
    }).join('');
    const bl = Object.values(st.blind || {}).filter((x) => x && x.st === 'done' && x.note != null).sort((a, c) => (c.at || 0) - (a.at || 0)).slice(0, 10);
    return `<div class="card plan" id="pg-plan"><div class="row plhead"><h2>${esc(T('plTitle'))}</h2><div class="grow"></div><label class="inline"><span class="muted small">${esc(T('plLevel'))}</span> ${sel}</label></div>`
      + (b ? `<p class="plbr">${esc(T('plB_' + b.id))}</p><ol class="plist">${li}</ol>` : `<p class="hint">${esc(T('plPick'))}</p>`)
      + (bl.length ? `<p class="muted small">${esc(T('plBlindAvg', { n: Math.round(bl.reduce((a, x) => a + x.note, 0) / bl.length), k: bl.length }))}</p>` : '')
      + `<details class="hintd"><summary>ⓘ ${esc(T('plWhyT'))}</summary><p class="hint">${esc(T('plWhy'))}</p></details></div>`;
  }
  /* les cartes conseillées par le plan : un liseré et « 🎯 pour ton niveau » */
  function markReco() {
    if (!st.box) return;
    st.box.querySelectorAll('.card.reco').forEach((c) => { c.classList.remove('reco'); const t = c.querySelector('.recot'); if (t) t.remove(); });
    planItems().forEach((x) => { const c = x.card && st.box.querySelector('#' + x.card); if (c && !c.classList.contains('reco')) { c.classList.add('reco'); const h = c.querySelector('h2'); if (h) h.insertAdjacentHTML('beforeend', ` <span class="recot">🎯 ${esc(T('plForYou'))}</span>`); } });
  }
  function paintPlan() { const b = st.box && st.box.querySelector('#pg-plan'); if (b) b.outerHTML = planHtml(); markReco(); }
  /* sections repliables (le choix est gardé) et longues explications rangées sous « ⓘ Comment ça marche » */
  const SECS = ['train', 'bilan', 'habits', 'open'];
  const secShut = () => { try { return JSON.parse(localStorage.getItem('cxProgSec') || '{}') || {}; } catch (e) { return {}; } };
  const sec = (id, body, tools) => (body ? `<section class="psec${secShut()[id] ? ' shut' : ''}" id="ps-${id}"><div class="psech" data-sec="${id}"><b>${esc(T('ps_' + id))}</b><small class="muted">${esc(T('psd_' + id))}</small><span class="grow"></span>${tools || ''}<i class="pschev">▾</i></div><div class="psecb">${body}</div></section>` : '');
  const navHtml = () => `<nav class="pnav">${['plan'].concat(SECS).map((id) => `<button class="pnavb" data-goto="${id === 'plan' ? 'pg-plan' : 'ps-' + id}">${esc(T('ps_' + id))}</button>`).join('')}</nav>`;
  const fOpen = () => { try { return localStorage.getItem('cxProgFilters') === '1'; } catch (e) { return false; } };
  function tidy(box) {
    if (!box) return;
    box.querySelectorAll('.psecb .card p.hint').forEach((p) => {
      if (p.closest('details') || p.textContent.length < 160) return;
      const d = document.createElement('details'); d.className = 'hintd'; d.innerHTML = `<summary>ⓘ ${esc(T('pgHow'))}</summary>`; p.replaceWith(d); d.appendChild(p);
    });
  }

  function render() {
    if (!st.box) return;
    // filtres repliés sur une ligne (le choix est gardé), le plan, puis les sections ; l'export du bilan va dans l'en-tête du bilan
    const has = st.list.length > 0, B = has && st.bilan;
    const exp = has ? `<button class="ghost" data-p="txt">${esc(T('pgTxt'))}</button><button class="ghost tiny" data-p="html" title="${esc(T('pgHtmlT'))}">html</button>` : '';
    let h = `<details class="card pfil pfd"${fOpen() ? ' open' : ''}><summary><b class="pft">⚙️ ${esc(T('pfTitle'))}</b><span class="muted" id="pg-scope">${esc(has ? T('pgScope', { what: scopeWhat(), from: H.shortDate(st.list[st.list.length - 1].at), to: H.shortDate(st.list[0].at) }) : T('pfNone'))}</span></summary>${filtersHtml()}</details>`;
    h += planHtml() + navHtml();
    h += sec('train', sessionHtml() + drillHtml() + egHtml());
    h += sec('bilan', has ? kpisHtml() + curveHtml() + (B ? lossHtml() + qualityHtml() + phasesHtml() + weakHtml() + errorsHtml() + strengthsHtml() : '') : `<div class="card empty">${esc(st.idxN ? T('pgEmpty') : T('pgEmptyAll'))}</div>`, exp);
    h += sec('habits', B ? timeHtml() + whenHtml() + gapHtml() : '');
    h += sec('open', opsHtml() + (B ? openingsHtml() : ''));
    st.box.innerHTML = h;
    tidy(st.box); markReco();
    if (!has) return;
    countUp(st.box);
    const w0 = st.bilan && st.bilan.weaknesses[0], vb = st.box.querySelector('#pv-0'); // vidéos du point faible n°1 tout de suite
    if (w0 && vb) st.ctx.fillVideos(vb, w0.theme, w0.opening, st.bilan.medianRating, st.ctx.profile.country);
  }
  function countUp(root) {
    try {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      root.querySelectorAll('.kpi b').forEach((n) => {
        const m = /^(\d+(?:\.\d+)?)(.*)$/.exec(n.textContent.trim()); if (!m) return;
        const end = +m[1], dec = (m[1].split('.')[1] || '').length, tail = m[2], t0 = performance.now(), D = 700;
        const step = (now) => { const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3); n.textContent = (end * e).toFixed(dec) + tail; if (p < 1) requestAnimationFrame(step); else n.textContent = m[1] + tail; };
        requestAnimationFrame(step);
      });
    } catch (e) { /* animation facultative */ }
  }

  /* ---------------- niveau des problèmes Lichess (shared/puzzles.js) : d'après ton Elo au départ, puis tes 10 derniers problèmes */
  async function loadLevel(elo) { st.lvl = await PZ.level(elo); return st.lvl; }
  async function levelResult(clean) {
    const r = await PZ.result(clean); st.lvl = r.level;
    if (r.change) st.ctx.toast(T(r.change.up ? 'lvUp' : 'lvDown', { l: T('lv_' + DIFFS[st.lvl.d]), a: r.change.a, b: r.change.b }));
    paintLevel();
  }

  /* ---------------- entraîneur : mes positions, problèmes Lichess */
  let eng = null, engQ = Promise.resolve();
  const withEngine = (fn) => { const run = engQ.then(async () => { if (!eng) { const e = CX.Engine(); await e.init(); eng = e; } return fn(eng); }); engQ = run.catch(() => {}); return run; };
  /* un autre coup que celui de la revue : aussi bon (à 2 % de points près) dans la même position, à la même profondeur */
  async function judgeMine(m, uci) {
    const TH = R.THRESH.excellent, turn = m.fen.split(' ')[1], depth = Math.max(12, m.depth || 14);
    let best = m.lines && m.lines[0], have = m.lines && m.lines.find((l) => l.uci === uci);
    if (best && have) return { ok: best.ep - have.ep <= TH };
    return withEngine(async (e) => {
      if (!best) { const ls = CX.linesFor(await e.analyse(m.fen, depth, 2), turn); best = ls[0]; have = ls.find((l) => l.uci === uci); }
      if (best && best.uci === uci) return { ok: true };
      if (!have) have = CX.linesFor(await e.analyse(m.fen, depth, 1, uci), turn)[0];
      return { ok: !!(best && have) && best.ep - have.ep <= TH };
    });
  }
  /* une de mes erreurs à retrouver ; id : sa carte de répétition espacée (tout essai compte, d'où qu'il vienne) */
  const errItem = (r, m) => {
    const id = DR.idOf(r.key, m.ply), c = st.drill[id];
    return {
      id, fen: m.fen, color: r.color, lastMove: m.prev ? { from: m.prev.slice(0, 2), to: m.prev.slice(2, 4) } : null, bestUci: m.bestUci, bestSan: m.best, playedUci: m.uci, playedSan: m.san,
      title: r.label + ' · ' + T('trMove', { n: m.no }), sub: T('trYouPlayed', { m: m.san, c: T('cl_' + m.cls) }) + clockTxt(m) + (c && c.due > Date.now() ? ' · ' + T('drBox', { d: inDur(c.due - Date.now()) }) : ''),
      links: [{ label: T('trOpenRev'), url: H.reviewUrl(r.entry, m.ply + 1) }, { label: '♟ ' + T('bdLichess'), url: `https://lichess.org/analysis/${m.fen.replace(/ /g, '_')}?color=${r.color === 'b' ? 'black' : 'white'}` }],
      judge: (uci) => judgeMine(m, uci)
    };
  };
  async function puzzles(theme, title) {
    const l = st.lvl || await loadLevel(null);
    return PZ.fetchItems((A.THEMES[theme] || A.THEMES.tactic).lichess, 10, l.d, (k) => title + ' · ' + (k + 1), T);
  }
  /* résultat du premier essai : la carte de la position (mes erreurs), le niveau (problèmes Lichess) */
  async function onItem(item, res) {
    const now = Date.now();
    if (item.kind === 'op') { st.opState[item.id] = DR.next(st.opState[item.id], res, now); await DR.save(st.opState, st.ops ? DR.infoOf(st.ops, st.opState, now, DR.OP_SIZE) : null, DR.OP_KEY, DR.OP_INFO); }
    else if (item.kind === 'cv') { st.cvState[item.id] = DR.next(st.cvState[item.id], res, now); await DR.save(st.cvState, null, DR.CV_KEY); }
    else if (item.kind === 'eg') { st.egState = st.egState || {}; st.egState[item.id] = DR.next(st.egState[item.id], res, now); await DR.save(st.egState, null, DR.EG_KEY); }
    else if (item.id) { st.drill[item.id] = DR.next(st.drill[item.id], res, now); await DR.save(st.drill, st.pool ? DR.infoOf(st.pool, st.drill, now, drillSize()) : null); }
    if (item.puzzle && !item.again) { // un problème Lichess : le niveau ; raté, il revient dans les positions du jour
      await levelResult(res === 'clean');
      if (await PZ.keep(item, res, st.drill)) { st.pzDirty = true; await DR.save(st.drill, st.pool ? DR.infoOf(st.pool, st.drill, now, drillSize()) : null); }
    }
    st.streak = await DR.hit(now); paintSession(); // chaque réponse compte pour la série du jour
  }
  /* « ✓ C'est mon ouverture » : ce coup hors du livre est le tien ; sa carte disparaît et ne revient plus (cxOpMine) */
  async function onMine(item) {
    if (item.kind !== 'op' || !item.playedUci) return;
    st.opOk = Object.assign({}, st.opOk, { [TR.opMineKey(item.fen, item.playedUci)]: Date.now() });
    await DR.save(st.opOk, null, TR.OP_MINE);
    const o = TR.opPoolOf(st.reviews, st.opOk), now = Date.now(); st.ops = o.pool; st.opMap = o.map;
    await DR.save(st.opState, DR.infoOf(st.ops, st.opState, now, DR.OP_SIZE), DR.OP_KEY, DR.OP_INFO);
    paintSession();
  }
  function openTrainer(items, title) {
    const wrap = document.getElementById('trainer'), box = document.getElementById('trainer-box'), look = CX.boardLook(st.ctx.S);
    if (!wrap || !items.length) return;
    wrap.hidden = false; document.body.classList.add('modal-open');
    globalThis.CXTrainer.open(box, items, { T, title, light: look.light, dark: look.dark, img: look.img, pieces: look.pieces, onItemResult: onItem, onMine, onClose: () => { wrap.hidden = true; document.body.classList.remove('modal-open'); if (st.pzDirty) drillPool(); else { paintDrill(); paintOps(); } paintLoss(); paintEg(); } });
  }
  const sortErr = (list) => (st.order === 'loss' ? list.sort((x, y) => y.m.loss - x.m.loss) : list.sort((x, y) => y.r.at - x.r.at || x.m.ply - y.m.ply));

  function wire(box) {
    box.addEventListener('toggle', (ev) => { if (ev.target.classList && ev.target.classList.contains('pfd')) { try { localStorage.setItem('cxProgFilters', ev.target.open ? '1' : '0'); } catch (e) { /* simple confort */ } } }, true);
    box.addEventListener('click', async (ev) => {
      const sh = ev.target.closest('.psech');
      if (sh && !ev.target.closest('button, a, select, input')) { // replier / déplier une section (gardé)
        const s = sh.closest('.psec'), o = secShut(); s.classList.toggle('shut'); o[sh.dataset.sec] = s.classList.contains('shut');
        try { localStorage.setItem('cxProgSec', JSON.stringify(o)); } catch (e) { /* simple confort */ } return;
      }
      const gt = ev.target.closest('[data-goto], [data-p="goto"]');
      if (gt) { // aller à une section ou à une carte : la section se déplie, la carte clignote
        const el = document.getElementById(gt.dataset.goto || gt.dataset.to); if (!el) return;
        const s = el.closest('.psec'); if (s && s.classList.contains('shut')) s.querySelector('.psech').click();
        el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); return;
      }
      const f = ev.target.closest('[data-pf]');
      if (f) {
        const g = f.dataset.pf, v = f.dataset.v;
        if (g === 'tc') { st.f.tc = v === 'all' ? [] : st.f.tc.includes(v) ? st.f.tc.filter((x) => x !== v) : st.f.tc.concat(v); if (st.f.tc.length === L.TCS.length) st.f.tc = []; } // plusieurs cadences à la fois
        else st.f[g] = g === 'n' || g === 'd' ? +v : v;
        keepF(); compute(); return;
      }
      const a = ev.target.closest('[data-p]'); if (!a) return;
      if (a.dataset.p === 'drill') { startDrill(); return; }
      if (a.dataset.p === 'tree') { location.hash = '#open'; return; } // l'arbre d'ouvertures : l'onglet Ouvertures
      if (a.dataset.p === 'blindon') { // la revue proposera l'analyse à l'aveugle (réglage du Studio, tout de suite)
        const r = await new Promise((x) => chrome.storage.local.get('chessSettings', x)), s2 = CX.migrate(r.chessSettings);
        s2.features.autoLichessAnalysis.review.blindAsk = true; await new Promise((x) => chrome.storage.local.set({ chessSettings: s2 }, x));
        if (st.ctx.S && st.ctx.S.features) st.ctx.S.features.autoLichessAnalysis.review.blindAsk = true;
        paintPlan(); st.ctx.toast(T('plBlindDone')); return;
      }
      if (a.dataset.p === 'pzt') { // 10 problèmes Lichess d'un thème, à ton niveau de problèmes
        const txt = a.textContent; a.disabled = true; a.textContent = T('pwLoading');
        try { const l = st.lvl || await loadLevel(null), items = await PZ.fetchItems(a.dataset.angle, 10, l.d, (k) => `${txt} · ${k + 1}/10`, T); if (!items.length) throw new Error('vide'); openTrainer(items, txt); } catch (e) { st.ctx.toast(T('pwFail')); }
        a.disabled = false; a.textContent = txt; return;
      }
      if (a.dataset.p === 'session') { startSession(a); return; }
      if (a.dataset.p === 'ops') { startOps(); return; }
      if (a.dataset.p === 'opg') { const x = repertoireOf()[+a.dataset.i]; if (x) { const items = opItems(opIdsOfGroup(x)); if (items.length) openTrainer(items, T('opRowSet', { o: x.name, c: x.color === 'w' ? '♔' : '♚' })); } return; }
      if (a.dataset.p === 'drrep') { const reps = repeatedOf(); openTrainer(reps.map(poolItem), T('drRepSet', { n: reps.length })); return; }
      if (a.dataset.p === 'cv') { const items = cvSession(3); if (items.length) openTrainer(items, T('cvSet')); return; }
      if (a.dataset.p === 'eg') { const items = egSession(3); if (items.length) openTrainer(items, T('egSet')); return; }
      if (a.dataset.p === 'eg1') { const it = egItem(a.dataset.id); if (it) openTrainer([it], T('egSet')); return; }
      if (a.dataset.p === 'lserr') { const row = st.lossRows[+a.dataset.i]; if (row) openTrainer(lsErrs(row).map((x) => errItem(x.r, x.m)), T('lsSet', { t: T('ls_' + row.k) })); return; }
      if (a.dataset.p === 'totime') { const c = st.box.querySelector('.card.tm'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (a.dataset.p === 'html') { await htmlReport(); return; }
      if (a.dataset.p === 'whlimit') { // pause conseillée après k parties d'affilée : le réglage du Studio (Outils), tout de suite
        const k = +a.dataset.k, r = await new Promise((x) => chrome.storage.local.get('chessSettings', x)), s2 = CX.migrate(r.chessSettings);
        s2.features.sessionTracker.sessionLimit = k; await new Promise((x) => chrome.storage.local.set({ chessSettings: s2 }, x));
        if (st.ctx.S && st.ctx.S.features && st.ctx.S.features.sessionTracker) st.ctx.S.features.sessionTracker.sessionLimit = k;
        const b = st.box.querySelector('#pg-when'); if (b) b.outerHTML = whenHtml(); st.ctx.toast(T('whDone', { k })); return;
      }
      if (a.dataset.p === 'lspz') { // 5 problèmes Lichess sur la cause de tes défaites (motif tactique, ou finale)
        const t = a.dataset.t, angle = t === 'endgame' ? 'endgame' : (A.THEMES[t] || A.THEMES.tactic).lichess, txt = a.textContent; a.disabled = true; a.textContent = T('pwLoading');
        try { const l = st.lvl || await loadLevel(null), items = await PZ.fetchItems(angle, 5, l.d, (k) => `${txt} · ${k + 1}/5`, T); if (!items.length) throw new Error('vide'); openTrainer(items, txt); } catch (e) { st.ctx.toast(T('pwFail')); }
        a.disabled = false; a.textContent = txt; return;
      }
      if (a.dataset.p === 'pz5') { // 5 problèmes Lichess par type d'erreur rencontré dans ces parties, ici
        const groups = typeGroups(), txt = a.textContent; if (!groups.length) return;
        a.disabled = true; a.textContent = T('pwLoading');
        try {
          const l = st.lvl || await loadLevel(null), sets = await Promise.all(groups.map((g) => PZ.fetchItems(g.angle, 5, l.d, (k) => `${g.label} · ${k + 1}/5`, T).catch(() => [])));
          const items = [].concat(...sets); if (!items.length) throw new Error('vide'); openTrainer(items, T('pwPuz5Title', { n: items.length }));
        } catch (e) { st.ctx.toast(T('pwFail')); }
        a.disabled = false; a.textContent = txt; return;
      }
      if (!st.bilan) return;
      const w = st.bilan.weaknesses[+a.dataset.i];
      if (a.dataset.p === 'txt') {
        const url = URL.createObjectURL(new Blob([A.bilanToText(st.bilan)], { type: 'text/plain;charset=utf-8' })), x = document.createElement('a');
        x.href = url; x.download = `bilan-${st.bilan.meta.username || 'parties'}-${(st.bilan.meta.date || '').slice(0, 10)}.txt`.replace(/[^\w.-]+/g, '_'); document.body.appendChild(x); x.click(); x.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000); st.ctx.toast(T('toastTxt'));
      } else if (a.dataset.p === 'vids' && w) { a.disabled = true; await st.ctx.fillVideos(box.querySelector('#pv-' + a.dataset.i), w.theme, w.opening, st.bilan.medianRating, st.ctx.profile.country); a.disabled = false; }
      else if (a.dataset.p === 'mine' && w) openTrainer(sortErr(myErrors(w)).map((x) => errItem(x.r, x.m)), T('trTitleMine', { t: A.weaknessTitle(w) }));
      else if (a.dataset.p === 'allerr') { const all = sortErr(myErrors(null)); openTrainer(all.map((x) => errItem(x.r, x.m)), T('trTitleAll', { n: all.length })); }
      else if (a.dataset.p === 'tterr') { const tt = sortErr(myErrors(null).filter((x) => x.m.tt)); openTrainer(tt.map((x) => errItem(x.r, x.m)), T('trTitleTT', { n: tt.length })); }
      else if (a.dataset.p === 'puz10' && w) {
        const txt = a.textContent; a.disabled = true; a.textContent = T('pwLoading');
        try { const items = await puzzles(w.theme, A.weaknessTitle(w)); if (!items.length) throw new Error('vide'); openTrainer(items, T('trTitlePuz', { t: A.weaknessTitle(w) })); } catch (e) { st.ctx.toast(T('pwFail')); }
        a.disabled = false; a.textContent = txt;
      }
    });
    box.addEventListener('change', async (ev) => {
      const t = ev.target;
      if (t.id === 'pg-folder') { st.f.folder = t.value; keepF(); compute(); }
      else if (t.id === 'pg-lvlpick') { try { localStorage.setItem('cxLevelPick', t.value); } catch (e) { /* simple confort */ } paintPlan(); }
      else if (t.id === 'pg-order') st.order = t.value;
      else if (t.id === 'pg-drill-n') { try { localStorage.setItem('cxDrillSize', String(DR.sizeOf(t.value))); } catch (e) { /* simple confort */ } if (st.pool) await DR.save(st.drill, DR.infoOf(st.pool, st.drill, Date.now(), drillSize())); paintDrill(); }
      else if (t.id === 'pg-lvl') { const l = st.lvl; l.d = +t.value; l.hist = []; delete l.fresh; await PZ.save(l); paintLevel(); }
      else if (t.id === 'pg-lvl-auto') { const l = st.lvl; l.auto = t.checked; delete l.fresh; await PZ.save(l); }
      else if (t.id === 'pg-badge') { st.badge = t.checked; try { chrome.storage.local.set({ cxBadge: t.checked }); } catch (e) { /* hors extension */ } }
    });
  }

  globalThis.CXProg = {
    /* ctx : { S, profile, superOn, fillVideos, toast } (lus à chaque affichage) */
    show(box, ctx) { if (st.box !== box) { st.box = box; wire(box); } st.ctx = ctx; return compute(); },
    /* filtres choisis ailleurs (historique, analyse de parties) */
    preset(f) { st.f = Object.assign({}, DEF, f); st.f.tc = tcList(st.f.tc); keepF(); },
    /* bouton « Positions du jour » du hub : la séance démarre dès que les positions sont prêtes */
    wantDrill() { st.autoDrill = true; },
    /* bouton « Séance du jour » du hub */
    wantSession() { st.autoSession = true; }
  };
})();
