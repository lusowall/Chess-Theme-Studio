/* Generates the theme's CSS (page background, board, pieces). */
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

  /* opts.page=false: does not touch the page background (preview in the options page) */
  CX.buildThemeCSS = function (settings, opts) {
    opts = opts || {};
    const t = settings.theme;
    let css = '';

    const look = t.enabled !== false; // the Studio switch: off, the site keeps its background, board and pieces
    if (look && opts.page !== false) {
      const bg = t.background;
      if (bg.type === 'color' && bg.color) {
        css += `html, body, .theme-dark, .theme-light { background-color: ${bg.color} !important; background-image: none !important; }\n`;
      } else if (bg.type === 'gradient' && bg.gradient) {
        css += `html, body, .theme-dark, .theme-light { background: ${bg.gradient} !important; background-attachment: fixed !important; }\n`;
      } else if (bg.type === 'image' && bg.imageUrl) {
        // the image goes on <html> (always full screen); body and containers become transparent
        css += `html { background-color: #111 !important; background-image: url(${q(bg.imageUrl)}) !important; background-size: cover !important; background-attachment: fixed !important; background-position: center !important; background-repeat: no-repeat !important; }\n` +
          `body, .theme-dark, .theme-light { background: transparent !important; }\n`;
      }
    }

    // chess.com draws the squares with ONE background image on <wc-chess-board>
    const img = look ? CX.boardImageOf(settings) : '';
    if (img) {
      css += `wc-chess-board, chess-board, cg-board { background-image: url(${q(img)}) !important; background-size: 100% 100% !important; background-repeat: no-repeat !important; }\n`;
      // small boards on chess.com's home pages ("Recommended activity", daily puzzle…): the board there is a plain image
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
      // .piece + any board element that carries the piece code (e.g. the copy used by chess.com's end-of-game animation)
      rules += `.piece.${c}${p}, .promotion-piece.${c}${p}, wc-chess-board [class~="${c}${p}"]:not(.hint):not(.highlight), chess-board [class~="${c}${p}"]:not(.hint):not(.highlight), cg-board piece.${ROLE[k[1]]}.${c === 'w' ? 'white' : 'black'} { background-image: var(--cx-${c}${p}) !important; background-size: 100% 100% !important; }\n`;
      // the pieces of these small boards are images whose name gives the piece (…/150/bp.png)
      rules += `img.game-preview-lazy-piece[src*="/${c}${p}.png"] { content: var(--cx-${c}${p}) !important; }\n`;
    }
    if (rules) css += `:root { ${vars}}\n${rules}`;

    // native transitions cut: the animation is handled by fx.js
    if (t.animation.moveStyle !== 'none' || (t.animation.perPiece.enabled && ['p', 'n', 'b', 'r', 'q', 'k'].some((l) => !['inherit', 'none'].includes(t.animation.perPiece[l].move)))) css += `wc-chess-board .piece, chess-board .piece { transition: none !important; }\n`;
    // chess.com's native animations (shaking king, red check/mate square): we cut them, ours replace them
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
