/* Default settings + migration. Usable in the browser (global CX) and in Node (tests). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  CX.PIECE_KEYS = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

  CX.DEFAULT_SETTINGS = {
    version: '2.32.0',
    activeThemeName: 'Mon thème',
    activeThemeId: null, // library theme currently applied
    theme: {
      enabled: true, // the Studio switch: off, the site keeps its background, board and pieces
      background: { type: 'none', color: '#161512', gradient: 'linear-gradient(135deg, #161512 0%, #282420 100%)', imageUrl: '' },
      board: { mode: 'default', lightSquareColor: '#f0d9b5', darkSquareColor: '#b58863', boardBgImage: '', borderColor: '#423f3c', borderWidth: 0 },
      pieces: { wK: '', wQ: '', wR: '', wB: '', wN: '', wP: '', bK: '', bQ: '', bR: '', bB: '', bN: '', bP: '' },
      // By default: NOTHING (no animation, no sound, no celebration). Only the imported theme applies.
      animation: {
        moveStyle: 'none',      // none | arc | glide | spring | snap | bounce | spin | teleport | drop | swing | cannon | comet | flip | zigzag | jelly | rocket
        durationMs: 300, trail: false, landingPulse: false,
        captureStyle: 'none',   // none | slice | shatter | burst | dissolve | fire | launch | squash | freeze | lightning | blackhole | bubble | pixel | ghost | coins | sink
        captureShake: false,
        check: { style: 'none' },  // none | glow | tremble | lightning | alarm | pulse | siren | flames | target | radar | laser | warning | shockwave
        mate: {                    // checkmate animation (whether I or the opponent mates)
          style: 'none',           // none | topple | explosion | lightning | ghost | meteor | supernova | crown | spotlight | vortex | freeze | ascend | earthquake
          winnerJump: false,       // the mating side's pieces jump in a wave
          loserSlump: false        // the mated side's pieces sag and turn grey
        },
        blockNative: true,         // turns off chess.com's king animation + red square (the only box ticked by default)
        perPiece: {                // different settings per piece type (move = movement, capture = effect on the piece it takes)
          enabled: false,
          p: { move: 'inherit', capture: 'inherit' }, n: { move: 'inherit', capture: 'inherit' }, b: { move: 'inherit', capture: 'inherit' },
          r: { move: 'inherit', capture: 'inherit' }, q: { move: 'inherit', capture: 'inherit' }, k: { move: 'inherit', capture: 'inherit' }
        }
      },
      // Clock: time trouble effects (pure CSS rendering)
      clock: { style: 'none', threshold: 30, scope: 'mine', bar: false, tick: false }, // style : none | glow | pulse | shake | neon | flames | glitch | rainbow | ice | siren | bomb | electric
      // Win / loss: screen effects only (nothing touches the pieces). Each box is an effect: none ticked = nothing happens.
      celebration: { confetti: false, fireworks: false, goldRain: false, rays: false, shockwave: false, balloons: false, aurora: false, disco: false, petals: false, sparkle: false, intensity: 2, soundEnabled: false, soundUrl: '' },
      defeat: { vignette: false, ashes: false, cracks: false, rain: false, fog: false, ink: false, glitch: false, storm: false, sound: false, intensity: 2, soundUrl: '' }
    },
    features: {
      lichessProblems: { enabled: true, perError: 5 }, // "Puzzles from my game" button on lichess.org
      autoLichessAnalysis: {
        enabled: false,
        method: 'simple', // simple (sends to Lichess and opens the page) | site (sends to Lichess AND brings the analysis back to the extension's review page, chess.com style)
        review: { superBrilliant: false, engine: true, closeTab: true, localDepth: 14, blindAsk: null }, // review: super brilliant (sacrifice -> forced mate) / local engine for "great" moves / close the Lichess tab when the review is ready / depth of the 100% local review
        mode: 'floating', // floating (round button) | replace (replaces "Game Review") | beside (half + twin button) | below (twin button UNDERNEATH, chess.com's own untouched)
        // counter of the analyses requested on Lichess (editable limits: Lichess has already changed them several times)
        lichessQuota: {
          enabled: false, dailyLimit: 40, orangeAt: 20, colorMode: 'levels', limitStyle: 'red', showCount: true, // colorMode: levels (green/orange/red) | limit (red or grey only at the limit)
          weekly: { enabled: false, limit: 200, onlyNearEnd: false, nearEnd: 50 }
        },
        quota: { enabled: false, perDay: 1, style: 'red' } // 1 free Game Review per day on chess.com; greys out / turns its button red once it is used
      },
      opponentStatsWidget: { enabled: false },
      sessionTracker: { enabled: false, tiltAlert: false, tiltAfter: 3, tiltBlock: false, tiltBlockAfter: 5, tiltBlockMin: 10, sessionLimit: 0 }, // sessionLimit: break after N games in a row (0 = never) // daily summary (W/D/L) + break alert after N losses in a row + game lock after N losses, M minutes
      pgnCopy: { enabled: false },                                         // "copy the PGN" button in the popup (finished / reviewed games only)
      hub: { enabled: false, position: 'top-right', ratingCard: true, presets: { chesscard: true, discord: true, openchess: true, chesstempo: true }, custom: [], foot: ['open', 'revues', 'prog', 'studio'] } // hub of links on the site (never during an ongoing game)
    }
  };

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  /* "2.14.1" < "2.15.0"; a missing version (very old settings) counts as older */
  const verLt = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
  CX.clone = (o) => JSON.parse(JSON.stringify(o));
  /* is the theme (background, board, pieces) on? (the Studio's switch) */
  CX.themeOn = (s) => !(s && s.theme && s.theme.enabled === false);
  /* the boards of the extension pages (training, opening tree, review): the active theme's board and pieces.
     img: the board image ("Image" mode); light / dark: the squares ("Colours" mode); null = the page's usual board;
     pieces: the theme's pieces (null = the default ones). Theme off: nothing. */
  CX.boardLook = (s) => {
    const on = CX.themeOn(s), t = (s && s.theme) || {}, b = (on && t.board) || {};
    const img = b.mode === 'image' && b.boardBgImage ? b.boardBgImage : null, col = b.mode === 'colors';
    return { img, light: col ? b.lightSquareColor || null : null, dark: col ? b.darkSquareColor || null : null, pieces: on && t.pieces ? t.pieces : null };
  };
  CX.LOCAL_DEPTHS = [10, 12, 14, 16, 18];
  CX.localDepth = (review) => { const d = +((review || {}).localDepth); return CX.LOCAL_DEPTHS.includes(d) ? d : 14; }; // depth of the 100% local review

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
      // v2.0 -> v2.4: no more global switch nor "enable" box: each animation has a "None" choice
      if (a.enabled === false) { a.moveStyle = 'none'; a.captureStyle = 'none'; a.check = { style: 'none' }; a.mate = Object.assign({}, a.mate, { style: 'none' }); }
      if (a.check && a.check.enabled === false) a.check.style = 'none';
      if (a.mate && a.mate.enabled === false) a.mate.style = 'none';
      if (typeof a.checkFx === 'boolean') { a.check = { style: a.checkFx ? 'glow' : 'none' }; a.mate = Object.assign({}, a.mate, { style: a.checkFx ? 'topple' : 'none' }); }
      delete a.enabled; delete a.checkFx;
      if (a.check) delete a.check.enabled;
      if (a.mate) delete a.mate.enabled;
    }
    // v2.4 -> v2.5: no more global "enable" box for victory / defeat: active = at least one effect ticked
    if (t.celebration && t.celebration.enabled === false) ['confetti', 'fireworks', 'goldRain', 'rays', 'shockwave', 'balloons', 'aurora', 'disco', 'petals', 'sparkle', 'soundEnabled'].forEach((k) => { t.celebration[k] = false; });
    if (t.defeat && t.defeat.enabled === false) ['vignette', 'ashes', 'cracks', 'rain', 'fog', 'ink', 'glitch', 'storm', 'sound'].forEach((k) => { t.defeat[k] = false; });
    if (t.celebration) delete t.celebration.enabled;
    if (t.defeat) delete t.defeat.enabled;
    if (t.celebration) {
      delete t.celebration.bannerText; delete t.celebration.bannerImage;
      // what used to affect the pieces now belongs to the mate animation
      if (t.celebration.piecesWave !== undefined) { t.animation = t.animation || {}; t.animation.mate = Object.assign({ style: 'none' }, t.animation.mate, { winnerJump: !!t.celebration.piecesWave }); }
      delete t.celebration.piecesWave; delete t.celebration.kingFall;
    }
    if (t.defeat) {
      if (t.defeat.slump !== undefined) { t.animation = t.animation || {}; t.animation.mate = Object.assign({ style: 'none' }, t.animation.mate, { loserSlump: !!t.defeat.slump }); }
      delete t.defeat.slump; delete t.defeat.kingFall;
    }
    // v2.15: the hub's Elo card is on by default; settings saved before kept "no" without anyone having chosen it
    if (verLt(old.version, '2.15.0') && isObj(old.features) && isObj(old.features.hub) && old.features.hub.ratingCard === false) old.features.hub.ratingCard = true;
    const merged = CX.mergeDeep(CX.clone(CX.DEFAULT_SETTINGS), Object.assign({}, old, { theme: t })); // deep copy: never an object shared with the defaults
    merged.version = CX.DEFAULT_SETTINGS.version;
    return merged;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
