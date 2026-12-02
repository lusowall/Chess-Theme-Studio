/* Réglages par défaut + migration. Utilisable dans le navigateur (global CX) et dans Node (tests). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  CX.PIECE_KEYS = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

  CX.DEFAULT_SETTINGS = {
    version: '2.32.0',
    activeThemeName: 'Mon thème',
    activeThemeId: null, // thème de la bibliothèque actuellement appliqué
    theme: {
      enabled: true, // l'interrupteur du Studio : désactivé, le site garde son fond, son plateau et ses pièces
      background: { type: 'none', color: '#161512', gradient: 'linear-gradient(135deg, #161512 0%, #282420 100%)', imageUrl: '' },
      board: { mode: 'default', lightSquareColor: '#f0d9b5', darkSquareColor: '#b58863', boardBgImage: '', borderColor: '#423f3c', borderWidth: 0 },
      pieces: { wK: '', wQ: '', wR: '', wB: '', wN: '', wP: '', bK: '', bQ: '', bR: '', bB: '', bN: '', bP: '' },
      // Par défaut : RIEN (aucune animation, aucun son, aucune célébration). Seul le thème importé s'applique.
      animation: {
        moveStyle: 'none',      // none | arc | glide | spring | snap | bounce | spin | teleport | drop | swing | cannon | comet | flip | zigzag | jelly | rocket
        durationMs: 300, trail: false, landingPulse: false,
        captureStyle: 'none',   // none | slice | shatter | burst | dissolve | fire | launch | squash | freeze | lightning | blackhole | bubble | pixel | ghost | coins | sink
        captureShake: false,
        check: { style: 'none' },  // none | glow | tremble | lightning | alarm | pulse | siren | flames | target | radar | laser | warning | shockwave
        mate: {                    // animation de l'échec et mat (que ce soit moi ou l'adversaire qui mate)
          style: 'none',           // none | topple | explosion | lightning | ghost | meteor | supernova | crown | spotlight | vortex | freeze | ascend | earthquake
          winnerJump: false,       // les pièces du camp qui a maté sautent en vague
          loserSlump: false        // les pièces du camp maté s'affaissent et se grisent
        },
        blockNative: true,         // coupe l'animation du roi + case rouge de chess.com (seule case cochée par défaut)
        perPiece: {                // réglages différents par type de pièce (move = déplacement, capture = effet sur la pièce qu'elle prend)
          enabled: false,
          p: { move: 'inherit', capture: 'inherit' }, n: { move: 'inherit', capture: 'inherit' }, b: { move: 'inherit', capture: 'inherit' },
          r: { move: 'inherit', capture: 'inherit' }, q: { move: 'inherit', capture: 'inherit' }, k: { move: 'inherit', capture: 'inherit' }
        }
      },
      // Horloge : effets de zeitnot (rendu en CSS pur)
      clock: { style: 'none', threshold: 30, scope: 'mine', bar: false, tick: false }, // style : none | glow | pulse | shake | neon | flames | glitch | rainbow | ice | siren | bomb | electric
      // Victoire / défaite : effets d'écran uniquement (rien ne touche aux pièces). Chaque case est un effet : aucune cochée = rien ne se passe.
      celebration: { confetti: false, fireworks: false, goldRain: false, rays: false, shockwave: false, balloons: false, aurora: false, disco: false, petals: false, sparkle: false, intensity: 2, soundEnabled: false, soundUrl: '' },
      defeat: { vignette: false, ashes: false, cracks: false, rain: false, fog: false, ink: false, glitch: false, storm: false, sound: false, intensity: 2, soundUrl: '' }
    },
    features: {
      lichessProblems: { enabled: true, perError: 5 }, // bouton « Problèmes de ma partie » sur lichess.org
      autoLichessAnalysis: {
        enabled: false,
        method: 'simple', // simple (envoie sur Lichess et ouvre la page) | site (envoie sur Lichess ET renvoie l'analyse à la page de revue de l'extension, style chess.com)
        review: { superBrilliant: false, engine: true, closeTab: true, localDepth: 14, blindAsk: null }, // revue : super brillant (sacrifice -> mat forcé) / moteur local pour les coups « géniaux » / fermer l'onglet Lichess quand la revue est prête / profondeur de la revue 100 % locale
        mode: 'floating', // floating (bouton rond) | replace (remplace "Game Review") | beside (moitié + bouton jumeau) | below (bouton jumeau EN DESSOUS, celui de chess.com intact)
        // compteur d'analyses demandées sur Lichess (limites modifiables : Lichess les a déjà changées plusieurs fois)
        lichessQuota: {
          enabled: false, dailyLimit: 40, orangeAt: 20, colorMode: 'levels', limitStyle: 'red', showCount: true, // colorMode : levels (vert/orange/rouge) | limit (rouge ou gris seulement à la limite)
          weekly: { enabled: false, limit: 200, onlyNearEnd: false, nearEnd: 50 }
        },
        quota: { enabled: false, perDay: 1, style: 'red' } // 1 bilan gratuit par jour chez chess.com ; grise / rougit son bouton quand il est utilisé
      },
      opponentStatsWidget: { enabled: false },
      sessionTracker: { enabled: false, tiltAlert: false, tiltAfter: 3, tiltBlock: false, tiltBlockAfter: 5, tiltBlockMin: 10, sessionLimit: 0 }, // sessionLimit : pause après N parties d'affilée (0 = jamais) // résumé du jour (V/N/D) + alerte pause après N défaites d'affilée + blocage du jeu après N défaites, M minutes
      pgnCopy: { enabled: false },                                         // bouton "copier le PGN" dans le popup (parties terminées / revues seulement)
      hub: { enabled: false, position: 'top-right', ratingCard: true, presets: { chesscard: true, discord: true, openchess: true, chesstempo: true }, custom: [], foot: ['open', 'revues', 'prog', 'studio'] } // hub de liens sur le site (jamais pendant une partie en cours)
    }
  };

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  /* « 2.14.1 » < « 2.15.0 » ; une version absente (très anciens réglages) compte comme plus ancienne */
  const verLt = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
  CX.clone = (o) => JSON.parse(JSON.stringify(o));
  /* le thème (fond, plateau, pièces) est-il activé ? (l'interrupteur du Studio) */
  CX.themeOn = (s) => !(s && s.theme && s.theme.enabled === false);
  /* les échiquiers des pages de l'extension (entraînements, arbre d'ouvertures, revue) : le plateau et les pièces du thème actif.
     img : l'image du plateau (mode « Image ») ; light / dark : les cases (mode « Couleurs ») ; null = le plateau habituel de la page ;
     pieces : les pièces du thème (null = celles par défaut). Thème éteint : rien. */
  CX.boardLook = (s) => {
    const on = CX.themeOn(s), t = (s && s.theme) || {}, b = (on && t.board) || {};
    const img = b.mode === 'image' && b.boardBgImage ? b.boardBgImage : null, col = b.mode === 'colors';
    return { img, light: col ? b.lightSquareColor || null : null, dark: col ? b.darkSquareColor || null : null, pieces: on && t.pieces ? t.pieces : null };
  };
  CX.LOCAL_DEPTHS = [10, 12, 14, 16, 18];
  CX.localDepth = (review) => { const d = +((review || {}).localDepth); return CX.LOCAL_DEPTHS.includes(d) ? d : 14; }; // profondeur de la revue 100 % locale

  CX.mergeDeep = function mergeDeep(base, over) {
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    if (!isObj(over)) return out;
    for (const k of Object.keys(over)) {
      if (isObj(base[k]) && isObj(over[k])) out[k] = mergeDeep(base[k], over[k]);
      else if (over[k] !== undefined) out[k] = over[k];
    }
    return out;
  };

  CX.migrate = function migrate(stored) {
    const old = isObj(stored) ? CX.clone(stored) : {};
    const t = old.theme || {};
    if (t.board && !t.board.mode) t.board.mode = t.board.boardBgImage ? 'image' : 'default';
    if (t.background && t.background.type === 'color' && t.background.color === '#161512' && !t.background.imageUrl) t.background.type = 'none';
    const a = t.animation;
    if (a) {
      if (!a.moveStyle && a.enabled !== false) a.durationMs = 300; // v1
      // v2.0 -> v2.4 : plus d'interrupteur général ni de case "activer" : chaque animation a un choix "Aucune"
      if (a.enabled === false) { a.moveStyle = 'none'; a.captureStyle = 'none'; a.check = { style: 'none' }; a.mate = Object.assign({}, a.mate, { style: 'none' }); }
      if (a.check && a.check.enabled === false) a.check.style = 'none';
      if (a.mate && a.mate.enabled === false) a.mate.style = 'none';
      if (typeof a.checkFx === 'boolean') { a.check = { style: a.checkFx ? 'glow' : 'none' }; a.mate = Object.assign({}, a.mate, { style: a.checkFx ? 'topple' : 'none' }); }
      delete a.enabled; delete a.checkFx;
      if (a.check) delete a.check.enabled;
      if (a.mate) delete a.mate.enabled;
    }
    // v2.4 -> v2.5 : plus de case "activer" générale pour la victoire / défaite : l'activité = au moins un effet coché
    if (t.celebration && t.celebration.enabled === false) ['confetti', 'fireworks', 'goldRain', 'rays', 'shockwave', 'balloons', 'aurora', 'disco', 'petals', 'sparkle', 'soundEnabled'].forEach((k) => { t.celebration[k] = false; });
    if (t.defeat && t.defeat.enabled === false) ['vignette', 'ashes', 'cracks', 'rain', 'fog', 'ink', 'glitch', 'storm', 'sound'].forEach((k) => { t.defeat[k] = false; });
    if (t.celebration) delete t.celebration.enabled;
    if (t.defeat) delete t.defeat.enabled;
    if (t.celebration) {
      delete t.celebration.bannerText; delete t.celebration.bannerImage;
      // ce qui touchait les pièces appartient maintenant à l'animation de mat
      if (t.celebration.piecesWave !== undefined) { t.animation = t.animation || {}; t.animation.mate = Object.assign({ style: 'none' }, t.animation.mate, { winnerJump: !!t.celebration.piecesWave }); }
      delete t.celebration.piecesWave; delete t.celebration.kingFall;
    }
    if (t.defeat) {
      if (t.defeat.slump !== undefined) { t.animation = t.animation || {}; t.animation.mate = Object.assign({ style: 'none' }, t.animation.mate, { loserSlump: !!t.defeat.slump }); }
      delete t.defeat.slump; delete t.defeat.kingFall;
    }
    // v2.15 : la carte Elo du hub est activée par défaut ; les réglages enregistrés avant gardaient « non » sans que personne l'ait choisi
    if (verLt(old.version, '2.15.0') && isObj(old.features) && isObj(old.features.hub) && old.features.hub.ratingCard === false) old.features.hub.ratingCard = true;
    const merged = CX.mergeDeep(CX.clone(CX.DEFAULT_SETTINGS), Object.assign({}, old, { theme: t })); // copie profonde : jamais d'objet partagé avec les défauts
    merged.version = CX.DEFAULT_SETTINGS.version;
    return merged;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
