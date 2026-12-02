/* Clé d'une position dans le livre d'ouvertures (review/book.js) : empreinte de la FEN sans les compteurs de coups
   (placement, trait, roques, prise en passant possible), deux FNV-1a 32 bits en base 36. Utilisée par le livre, la revue et la page Analyse.
   CXBook : lecture du livre (CX_BOOK, chargé après ce fichier) : les coups de la théorie d'une position, la ligne principale,
   et l'endroit où une partie sort du livre. */
(function (root) {
  'use strict';
  const fnv = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  root.CXBookKey = (fen) => {
    const f = String(fen).split(' '), s = f.slice(0, 3).join(' ') + ' ' + (f[3] && f[3] !== '-' ? f[3] : '-');
    return fnv(s, 0x811c9dc5).toString(36) + fnv(s, 0x01000193).toString(36);
  };
  const B = {
    /* { name, moves: [{ uci, w }] } (le coup par lequel passent le plus d'ouvertures nommées d'abord), null hors du livre */
    at(fen) {
      const book = root.CX_BOOK, v = book && book.pos[root.CXBookKey(fen)]; if (!v) return null;
      const i = v.indexOf('|'), n = v.slice(0, i), ms = v.slice(i + 1);
      return { name: n === '' ? null : book.names[+n], moves: ms ? ms.split(',').map((x) => { const [u, w] = x.split(':'); return { uci: u, w: +w }; }) : [] };
    },
    /* la ligne principale depuis fen : à chaque coup, le plus joué (sauf `avoid` au 1er coup) ; name : la dernière ouverture nommée atteinte */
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
    /* où une partie sort du livre : le premier coup joué dans une position du livre qui n'est pas un coup du livre.
       moves : [{ fenBefore, uci }] ; null si la partie suit le livre jusqu'au bout de ses lignes (rien à apprendre) ou n'y entre pas.
       { ply, book: [coups du livre à cet endroit, le plus joué d'abord], name : l'ouverture nommée atteinte juste avant } */
    exit(moves) {
      let name = null;
      for (let i = 0; i < moves.length; i++) {
        const b = B.at(moves[i].fenBefore);
        if (!b || !b.moves.length) return null; // la ligne nommée s'arrête ici : personne n'est sorti de la théorie
        if (b.name) name = b.name;
        if (!b.moves.some((x) => x.uci === moves[i].uci)) return { ply: i, book: b.moves.map((x) => x.uci), name };
      }
      return null;
    }
  };
  root.CXBook = B;
})(typeof globalThis !== 'undefined' ? globalThis : this);
