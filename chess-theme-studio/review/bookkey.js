/* Key of a position in the opening book (review/book.js): fingerprint of the FEN without the move counters
   (placement, side to move, castling, possible en passant), two 32-bit FNV-1a in base 36. Used by the book, the review and the Analysis page.
   CXBook: reading the book (CX_BOOK, loaded after this file): the theory moves of a position, the main line,
   and where a game leaves the book. */
(function (root) {
  'use strict';
  const fnv = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  root.CXBookKey = (fen) => {
    const f = String(fen).split(' '), s = f.slice(0, 3).join(' ') + ' ' + (f[3] && f[3] !== '-' ? f[3] : '-');
    return fnv(s, 0x811c9dc5).toString(36) + fnv(s, 0x01000193).toString(36);
  };
  const B = {
    /* { name, moves: [{ uci, w }] } (the move most named openings go through first), null out of the book */
    at(fen) {
      const book = root.CX_BOOK, v = book && book.pos[root.CXBookKey(fen)]; if (!v) return null;
      const i = v.indexOf('|'), n = v.slice(0, i), ms = v.slice(i + 1);
      return { name: n === '' ? null : book.names[+n], moves: ms ? ms.split(',').map((x) => { const [u, w] = x.split(':'); return { uci: u, w: +w }; }) : [] };
    },
    /* the main line from fen: at each move, the most played (except `avoid` on the 1st move); name: the last named opening reached */
    line(fen, avoid, max) {
      const c = new root.ChessLib.Chess(fen), ucis = []; let name = null;
      for (let k = 0; k < (max || 12); k++) {
        const b = B.at(c.fen()); if (!b) break;
        const mv = b.moves.find((x) => !(k === 0 && x.uci === avoid)); if (!mv) break;
        let m = null; try { m = c.move({ from: mv.uci.slice(0, 2), to: mv.uci.slice(2, 4), promotion: mv.uci[4] }); } catch (e) { m = null; } if (!m) break;
        ucis.push(mv.uci); const nb = B.at(c.fen()); if (nb && nb.name) name = nb.name;
      }
      return { ucis, name };
    },
    /* where a game leaves the book: the first move played in a book position that is not a book move.
       moves: [{ fenBefore, uci }]; null if the game follows the book to the end of its lines (nothing to learn) or never enters it.
       { ply, book: [book moves at that point, the most played first], name: the named opening reached just before } */
    exit(moves) {
      let name = null;
      for (let i = 0; i < moves.length; i++) {
        const b = B.at(moves[i].fenBefore);
        if (!b || !b.moves.length) return null; // the named line stops here: nobody left the theory
        if (b.name) name = b.name;
        if (!b.moves.some((x) => x.uci === moves[i].uci)) return { ply: i, book: b.moves.map((x) => x.uci), name };
      }
      return null;
    }
  };
  root.CXBook = B;
})(typeof globalThis !== 'undefined' ? globalThis : this);
