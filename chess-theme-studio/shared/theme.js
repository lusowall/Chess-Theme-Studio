/* Génère le CSS du thème (fond de page, plateau, pions). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  const ROLE = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  const q = (u) => '"' + String(u).replace(/["\\\n]/g, '') + '"';

  function checkerSvg(light, dark) {
    let r = `<rect width='8' height='8' fill='${light}'/>`;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) r += `<rect x='${x}' y='${y}' width='1' height='1' fill='${dark}'/>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8' shape-rendering='crispEdges'>${r}</svg>`);
  }

  CX.boardImageOf = function (settings) {
    const b = settings.theme.board;
    if (b.mode === 'image' && b.boardBgImage) return b.boardBgImage;
    if (b.mode === 'colors') return checkerSvg(b.lightSquareColor, b.darkSquareColor);
    return '';
  };

  /* opts.page=false : ne touche pas au fond de la page (aperçu dans la page d'options) */
  CX.buildThemeCSS = function (settings, opts) {
    opts = opts || {};
    const t = settings.theme;
    let css = '';

    const look = t.enabled !== false; // l'interrupteur du Studio : désactivé, le site garde son fond, son plateau et ses pièces
    if (look && opts.page !== false) {
      const bg = t.background;
      if (bg.type === 'color' && bg.color) {
        css += `html, body, .theme-dark, .theme-light { background-color: ${bg.color} !important; background-image: none !important; }\n`;
      } else if (bg.type === 'gradient' && bg.gradient) {
        css += `html, body, .theme-dark, .theme-light { background: ${bg.gradient} !important; background-attachment: fixed !important; }\n`;
      } else if (bg.type === 'image' && bg.imageUrl) {
        // l'image va sur <html> (toujours plein écran) ; body et conteneurs deviennent transparents
        css += `html { background-color: #111 !important; background-image: url(${q(bg.imageUrl)}) !important; background-size: cover !important; background-attachment: fixed !important; background-position: center !important; background-repeat: no-repeat !important; }\n` +
          `body, .theme-dark, .theme-light { background: transparent !important; }\n`;
      }
    }

    // chess.com dessine les cases avec UNE image de fond sur <wc-chess-board>
    const img = look ? CX.boardImageOf(settings) : '';
    if (img) {
      css += `wc-chess-board, chess-board, cg-board { background-image: url(${q(img)}) !important; background-size: 100% 100% !important; background-repeat: no-repeat !important; }\n`;
      // petits échiquiers des pages d'accueil de chess.com (« Activité recommandée », problème du jour…) : le plateau y est une simple image
      css += `img.game-preview-lazy-board { content: url(${q(img)}) !important; }\n`;
    }
    if (look && t.board.borderWidth > 0) {
      css += `wc-chess-board, chess-board, .cg-wrap { box-shadow: 0 0 0 ${t.board.borderWidth}px ${t.board.borderColor}, 0 12px 40px rgba(0,0,0,.45) !important; }\n`;
    }

    let vars = '', rules = '';
    for (const k of CX.PIECE_KEYS) {
      const url = look ? t.pieces[k] : '';
      if (!url) continue;
      const c = k[0].toLowerCase(), p = k[1].toLowerCase();
      vars += `--cx-${c}${p}: url(${q(url)}); `;
      // .piece + tout élément du plateau qui porte le code de la pièce (ex: copie utilisée par l'animation de fin de partie de chess.com)
      rules += `.piece.${c}${p}, .promotion-piece.${c}${p}, wc-chess-board [class~="${c}${p}"]:not(.hint):not(.highlight), chess-board [class~="${c}${p}"]:not(.hint):not(.highlight), cg-board piece.${ROLE[k[1]]}.${c === 'w' ? 'white' : 'black'} { background-image: var(--cx-${c}${p}) !important; background-size: 100% 100% !important; }\n`;
      // les pièces de ces petits échiquiers sont des images dont le nom donne la pièce (…/150/bp.png)
      rules += `img.game-preview-lazy-piece[src*="/${c}${p}.png"] { content: var(--cx-${c}${p}) !important; }\n`;
    }
    if (rules) css += `:root { ${vars}}\n${rules}`;

    // transitions natives coupées : l'animation est gérée par fx.js
    if (t.animation.moveStyle !== 'none' || (t.animation.perPiece.enabled && ['p', 'n', 'b', 'r', 'q', 'k'].some((l) => !['inherit', 'none'].includes(t.animation.perPiece[l].move)))) css += `wc-chess-board .piece, chess-board .piece { transition: none !important; }\n`;
    // animations natives de chess.com (roi qui tremble, case rouge d'échec/mat) : on les coupe, les nôtres les remplacent
    if (t.animation.blockNative) {
      css += `wc-chess-board .piece, chess-board .piece, wc-chess-board [class~="wk"], wc-chess-board [class~="bk"] { animation: none !important; }\n` +
        `wc-chess-board [class~="check"]:not(.piece), wc-chess-board [class~="checkmate"]:not(.piece), wc-chess-board [class*="in-check"]:not(.piece), wc-chess-board [class*="check-highlight"]:not(.piece), wc-chess-board [class*="king-in"]:not(.piece),\n` +
        `chess-board [class~="check"]:not(.piece), chess-board [class~="checkmate"]:not(.piece), chess-board [class*="in-check"]:not(.piece), chess-board [class*="check-highlight"]:not(.piece) { animation: none !important; background: transparent !important; }\n`;
    }
    if (CX.buildClockCSS) css += CX.buildClockCSS(t.clock);
    return css;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
