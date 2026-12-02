/* Textes ajoutés en v2.9. Chaque clé : { fr, en, … } ; une langue absente retombe sur l'anglais. */
(function (root) {
  'use strict';
  const A = root.CXA; if (!A || !A.extend) return;
  A.extend({
    /* ---- popup ---- */
    popReload: { fr: "Recharger l'onglet actif", en: 'Reload active tab', es: 'Recargar la pestaña activa', ru: 'Перезагрузить вкладку', pt: 'Recarregar a aba ativa', de: 'Aktiven Tab neu laden', tr: 'Etkin sekmeyi yenile', it: 'Ricarica la scheda attiva', pl: 'Odśwież aktywną kartę', hi: 'सक्रिय टैब रीलोड करें', id: 'Muat ulang tab aktif' },
    popStudio: { fr: 'Ouvrir le Studio de Thèmes', en: 'Open Theme Studio', es: 'Abrir el Estudio de temas', ru: 'Открыть студию тем', pt: 'Abrir o Estúdio de temas', de: 'Theme-Studio öffnen', tr: 'Tema Stüdyosunu aç', it: 'Apri lo Studio dei temi', pl: 'Otwórz Studio motywów', hi: 'थीम स्टूडियो खोलें', id: 'Buka Studio tema' },
    popLoading: { fr: 'Chargement…', en: 'Loading…', es: 'Cargando…', pt: 'Carregando…', de: 'Lädt…', it: 'Caricamento…' },
    popUnavail: { fr: 'Profil indisponible (hors ligne ou pseudo introuvable)', en: 'Profile unavailable (offline or username not found)' },
    popSwitch: { fr: 'Clique pour changer de cadence', en: 'Click to switch rating type' },
    popLast: { fr: 'sur les {n} dernières parties', en: 'over the last {n} games' },
    /* ---- bienvenue (1er lancement) ---- */
    wlTitle: { fr: 'Bienvenue dans Chess Theme Studio', en: 'Welcome to Chess Theme Studio', es: 'Bienvenido a Chess Theme Studio', de: 'Willkommen bei Chess Theme Studio', pt: 'Bem-vindo ao Chess Theme Studio', it: 'Benvenuto in Chess Theme Studio' },
    wlSub: { fr: "Deux questions rapides pour personnaliser l'extension.", en: 'Two quick questions to personalise the extension.' },
    wlUser: { fr: 'Ton pseudo Chess.com', en: 'Your Chess.com username', es: 'Tu usuario de Chess.com', de: 'Dein Chess.com-Benutzername', pt: 'Seu usuário do Chess.com', it: 'Il tuo nome utente Chess.com' },
    wlLang: { fr: 'Langue parlée', en: 'Language you speak', es: 'Idioma que hablas', de: 'Gesprochene Sprache', pt: 'Idioma que você fala', it: 'Lingua parlata' },
    wlLangHint: { fr: "Sert pour l'interface et pour les vidéos proposées.", en: 'Used for the interface and for the videos we suggest.' },
    wlGo: { fr: 'Commencer', en: 'Start', es: 'Empezar', de: 'Los geht’s', pt: 'Começar', it: 'Inizia' },
    wlSkip: { fr: 'Plus tard', en: 'Skip for now', es: 'Más tarde', de: 'Später', pt: 'Depois', it: 'Più tardi' },
    wlChecking: { fr: 'Vérification…', en: 'Checking…' },
    wlNotFound: { fr: 'Pseudo Chess.com introuvable.', en: 'Chess.com user not found.' },
    wlDone: { fr: "C'est prêt ! Tu peux fermer cet onglet ou ouvrir l'analyse.", en: 'All set! You can close this tab or open the analysis.' },
    wlNeed: { fr: 'Entre ton pseudo Chess.com.', en: 'Enter your Chess.com username.' },
    /* ---- modes d'analyse (v2.9.1) ---- */
    mLocal: { fr: 'Analyse locale', en: 'Local analysis' },
    mLocalSub: { fr: "sur ta machine · jusqu'à 5000 parties", en: 'on your machine · up to 5000 games' },
    mLocalNote: { fr: "Tu peux annuler à tout moment : les parties déjà analysées donnent quand même un bilan.", en: 'You can cancel at any time: the games already analysed still give a report.' },
    mdLichess: { fr: 'Analyse Lichess (≤ {n} parties)', en: 'Lichess analysis (≤ {n} games)' },
    mdLocalFast: { fr: 'Analyse locale rapide (≤ {n} parties)', en: 'Local analysis, fast (≤ {n} games)' },
    mdLocalDeep: { fr: 'Analyse locale poussée (≤ {n} parties)', en: 'Local analysis, deep (≤ {n} games)' },
    nPartial: { fr: 'Analyse annulée : bilan sur les parties déjà analysées', en: 'Run cancelled: report based on the games analysed so far' },
    /* ---- analyse rapide (v2.9) ---- */
    /* ---- plateau interactif / apprendre de ses erreurs ---- */
    mkTitle: { fr: 'Apprendre de tes erreurs', en: 'Learn from your mistakes', es: 'Aprende de tus errores', de: 'Aus Fehlern lernen', pt: 'Aprenda com seus erros', it: 'Impara dai tuoi errori' },
    mkHint: { fr: 'Ouvre une position, trouve toi-même le meilleur coup, puis entraîne-toi avec des problèmes et des vidéos.', en: 'Open a position, find the best move yourself, then train with puzzles and videos.' },
    mkMore: { fr: 'Voir plus', en: 'Show more' },
    mkLoss: { fr: 'perte ≈ {l}', en: 'loss ≈ {l}' },
    bdWhite: { fr: 'Aux Blancs de jouer : trouve le meilleur coup', en: 'White to move: find the best move' },
    bdBlack: { fr: 'Aux Noirs de jouer : trouve le meilleur coup', en: 'Black to move: find the best move' },
    bdPlayed: { fr: 'Dans la partie tu as joué {m}', en: 'In the game you played {m}' },
    bdOk: { fr: '✓ Bravo, c’est le meilleur coup : {m}', en: '✓ Nice, that is the best move: {m}' },
    bdSame: { fr: '✗ C’est le coup que tu as joué dans la partie ({m}). Cherche autre chose.', en: '✗ That is the move you played in the game ({m}). Look for another one.' },
    bdWrong: { fr: '✗ Ce n’est pas le meilleur coup, réessaie.', en: '✗ Not the best move, try again.' },
    bdHint: { fr: 'Indice', en: 'Hint' },
    bdSol: { fr: 'Solution', en: 'Solution' },
    bdSolIs: { fr: 'Meilleur coup : {m}', en: 'Best move: {m}' },
    bdReset: { fr: 'Recommencer', en: 'Reset' },
    bdLichess: { fr: 'Ouvrir sur Lichess', en: 'Open on Lichess' },
    bdPuz: { fr: 'Problèmes sur ce thème', en: 'Puzzles on this theme' }
  });

  /* ---- v2.11 : cadence à analyser + analyse Lichess plus robuste ---- */
  A.extend({
    tcTitle: { fr: 'Cadence à analyser', en: 'Time control to analyse', es: 'Ritmo a analizar', de: 'Bedenkzeit zum Analysieren', pt: 'Ritmo a analisar', it: 'Cadenza da analizzare' },
    tcHint: { fr: 'Seules les parties de ces cadences sont analysées (Lichess et analyse locale). Tout coché = toutes les parties.', en: 'Only games with these time controls are analysed (Lichess and local analysis). Everything ticked = all games.' },
    nTc: { fr: 'Cadence analysée : {c}.', en: 'Time control analysed: {c}.' },
    stFetchN: { fr: 'Récupération des parties : {a}/{b}…', en: 'Fetching games: {a}/{b}…', es: 'Obteniendo partidas: {a}/{b}…', de: 'Partien werden geladen: {a}/{b}…', pt: 'Buscando partidas: {a}/{b}…', it: 'Recupero partite: {a}/{b}…' },
  });

  /* ---- v2.12 : analyse locale en 4 niveaux (plus d'analyse Lichess ni de quota), épinglage, accueil ---- */
  A.extend({
    mLocalSub: { fr: "sur ta machine (aucune limite) · jusqu'à 5000 parties", en: 'on your machine (no limit) · up to 5000 games', es: 'en tu equipo (sin límite) · hasta 5000 partidas', de: 'auf deinem Rechner (ohne Limit) · bis zu 5000 Partien', pt: 'no seu computador (sem limite) · até 5000 partidas', it: 'sul tuo computer (nessun limite) · fino a 5000 partite' },
    lvFast: { fr: '🏃 Rapide · profondeur 8', en: '🏃 Fast · depth 8', es: '🏃 Rápido · profundidad 8', de: '🏃 Schnell · Tiefe 8', pt: '🏃 Rápido · profundidade 8', it: '🏃 Veloce · profondità 8' },
    lvNormal: { fr: '⚖️ Normal · profondeur 11', en: '⚖️ Normal · depth 11', es: '⚖️ Normal · profundidad 11', de: '⚖️ Normal · Tiefe 11', pt: '⚖️ Normal · profundidade 11', it: '⚖️ Normale · profondità 11' },
    lvSlow: { fr: '🐢 Lent · profondeur 14 (plus précis)', en: '🐢 Slow · depth 14 (more accurate)', es: '🐢 Lento · profundidad 14 (más preciso)', de: '🐢 Langsam · Tiefe 14 (genauer)', pt: '🐢 Lento · profundidade 14 (mais preciso)', it: '🐢 Lento · profondità 14 (più preciso)' },
    lvMax: { fr: '🔬 Pousser · profondeur 18 (le plus précis, le plus long)', en: '🔬 Push · depth 18 (most accurate, slowest)', es: '🔬 A fondo · profundidad 18 (el más preciso, el más lento)', de: '🔬 Maximal · Tiefe 18 (am genauesten, am langsamsten)', pt: '🔬 Ao máximo · profundidade 18 (o mais preciso, o mais lento)', it: '🔬 Al massimo · profondità 18 (il più preciso, il più lento)' },
    mdLocalNormal: { fr: 'Analyse locale normale (≤ {n} parties)', en: 'Local analysis, normal (≤ {n} games)' },
    mdLocalSlow: { fr: 'Analyse locale lente (≤ {n} parties)', en: 'Local analysis, slow (≤ {n} games)' },
    mdLocalMax: { fr: 'Analyse locale poussée au maximum (≤ {n} parties)', en: 'Local analysis, pushed to the max (≤ {n} games)' },
    mLocalNote: { fr: "Plus le niveau est haut, plus l'analyse est précise et plus elle prend du temps. Tu peux annuler à tout moment : les parties déjà analysées donnent quand même un bilan.", en: 'The higher the level, the more accurate the analysis and the longer it takes. You can cancel at any time: games already analysed still give a report.' },
    tcHint: { fr: 'Seules les parties de ces cadences sont analysées. Tout coché = toutes les parties.', en: 'Only games with these time controls are analysed. Everything ticked = all games.', es: 'Solo se analizan las partidas con estos ritmos. Todo marcado = todas las partidas.', de: 'Nur Partien mit diesen Bedenkzeiten werden analysiert. Alles angehakt = alle Partien.', pt: 'Só são analisadas as partidas com estes ritmos. Tudo marcado = todas as partidas.', it: 'Vengono analizzate solo le partite con queste cadenze. Tutto spuntato = tutte le partite.' },
    /* ---- accueil : épinglage + réglages ---- */
    wlDone: { fr: "C'est prêt ! Ouvre les réglages pour choisir ton thème et tes animations.", en: 'All set! Open the settings to pick your theme and animations.', es: '¡Todo listo! Abre los ajustes para elegir tu tema y tus animaciones.', de: 'Fertig! Öffne die Einstellungen, um Theme und Animationen zu wählen.', pt: 'Tudo pronto! Abra as configurações para escolher seu tema e animações.', it: 'Tutto pronto! Apri le impostazioni per scegliere tema e animazioni.' },
    wlOpenSettings: { fr: 'Ouvrir les réglages', en: 'Open the settings', es: 'Abrir los ajustes', de: 'Einstellungen öffnen', pt: 'Abrir as configurações', it: 'Apri le impostazioni' },
    wlPinTitle: { fr: "📌 Épingle l'extension", en: '📌 Pin the extension', es: '📌 Fija la extensión', de: '📌 Erweiterung anheften', pt: '📌 Fixe a extensão', it: '📌 Fissa l’estensione' },
    wlPinHow: { fr: "Clique sur l'icône puzzle 🧩 en haut à droite du navigateur, puis sur l'épingle à côté de Chess Theme Studio. (Chrome ne permet pas à une extension de s'épingler toute seule.)", en: 'Click the puzzle icon 🧩 at the top right of the browser, then the pin next to Chess Theme Studio. (Chrome does not let an extension pin itself.)', es: 'Haz clic en el icono de puzle 🧩 arriba a la derecha del navegador y luego en la chincheta junto a Chess Theme Studio. (Chrome no permite que una extensión se fije sola.)', de: 'Klicke oben rechts im Browser auf das Puzzle-Symbol 🧩 und dann auf die Pinnnadel neben Chess Theme Studio. (Chrome erlaubt es Erweiterungen nicht, sich selbst anzuheften.)', pt: 'Clique no ícone de quebra-cabeça 🧩 no canto superior direito do navegador e depois no alfinete ao lado de Chess Theme Studio. (O Chrome não deixa uma extensão se fixar sozinha.)', it: 'Clicca sull’icona del puzzle 🧩 in alto a destra nel browser, poi sulla puntina accanto a Chess Theme Studio. (Chrome non permette a un’estensione di fissarsi da sola.)' },
    wlPinned: { fr: '✅ Extension épinglée, parfait !', en: '✅ Extension pinned, perfect!', es: '✅ Extensión fijada, ¡perfecto!', de: '✅ Erweiterung angeheftet, super!', pt: '✅ Extensão fixada, perfeito!', it: '✅ Estensione fissata, perfetto!' }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
