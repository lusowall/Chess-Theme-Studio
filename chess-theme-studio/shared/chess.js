/* Mini moteur d'échecs : détecte échec / mat / pat à partir des pièces posées sur le plateau.
   Plateau = objet { "52": "wp", "51": "wk", ... } (clé = colonne+rangée comme les classes square-52 de chess.com).
   Pas de roque ni de prise en passant (inutiles pour détecter un échec, et quasi jamais décisifs pour un mat). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  const opp = (c) => (c === 'w' ? 'b' : 'w');
  const K = (x, y) => '' + x + y;
  const inB = (x, y) => x >= 1 && x <= 8 && y >= 1 && y <= 8;
  const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const BISH = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const KNI = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

  function attacked(b, x, y, by) {
    const pdir = by === 'w' ? -1 : 1; // un pion blanc attaque vers le haut : il se trouve une rangée plus bas
    for (const dx of [-1, 1]) if (inB(x + dx, y + pdir) && b[K(x + dx, y + pdir)] === by + 'p') return true;
    for (const [dx, dy] of KNI) if (inB(x + dx, y + dy) && b[K(x + dx, y + dy)] === by + 'n') return true;
    for (const [dx, dy] of ROOK.concat(BISH)) if (inB(x + dx, y + dy) && b[K(x + dx, y + dy)] === by + 'k') return true;
    for (const [dirs, kinds] of [[ROOK, 'rq'], [BISH, 'bq']]) {
      for (const [dx, dy] of dirs) {
        let cx = x + dx, cy = y + dy;
        while (inB(cx, cy)) {
          const p = b[K(cx, cy)];
          if (p) { if (p[0] === by && kinds.includes(p[1])) return true; break; }
          cx += dx; cy += dy;
        }
      }
    }
    return false;
  }

  function findKing(b, c) {
    for (let x = 1; x <= 8; x++) for (let y = 1; y <= 8; y++) if (b[K(x, y)] === c + 'k') return { x, y };
    return null;
  }

  function inCheck(b, c) {
    const k = findKing(b, c);
    return !!k && attacked(b, k.x, k.y, opp(c));
  }

  function targets(b, x, y, p) {
    const c = p[0], t = p[1], out = [];
    const add = (nx, ny) => { if (inB(nx, ny)) { const q = b[K(nx, ny)]; if (!q || q[0] !== c) out.push([nx, ny]); } };
    if (t === 'p') {
      const d = c === 'w' ? 1 : -1, start = c === 'w' ? 2 : 7;
      if (inB(x, y + d) && !b[K(x, y + d)]) {
        out.push([x, y + d]);
        if (y === start && !b[K(x, y + 2 * d)]) out.push([x, y + 2 * d]);
      }
      for (const dx of [-1, 1]) if (inB(x + dx, y + d)) { const q = b[K(x + dx, y + d)]; if (q && q[0] !== c) out.push([x + dx, y + d]); }
    } else if (t === 'n') KNI.forEach(([dx, dy]) => add(x + dx, y + dy));
    else if (t === 'k') ROOK.concat(BISH).forEach(([dx, dy]) => add(x + dx, y + dy));
    else {
      const dirs = t === 'r' ? ROOK : t === 'b' ? BISH : ROOK.concat(BISH);
      for (const [dx, dy] of dirs) {
        let nx = x + dx, ny = y + dy;
        while (inB(nx, ny)) {
          const q = b[K(nx, ny)];
          if (!q) out.push([nx, ny]);
          else { if (q[0] !== c) out.push([nx, ny]); break; }
          nx += dx; ny += dy;
        }
      }
    }
    return out;
  }

  function hasLegalMove(b, c) {
    for (let x = 1; x <= 8; x++) for (let y = 1; y <= 8; y++) {
      const p = b[K(x, y)];
      if (!p || p[0] !== c) continue;
      for (const [nx, ny] of targets(b, x, y, p)) {
        const from = K(x, y), to = K(nx, ny), cap = b[to];
        b[to] = p; delete b[from];
        const ok = !inCheck(b, c);
        b[from] = p; if (cap) b[to] = cap; else delete b[to];
        if (ok) return true;
      }
    }
    return false;
  }

  /* état du camp "side" (celui qui doit jouer) */
  function status(b, side) {
    const king = findKing(b, side);
    if (!king) return { check: false, mate: false, stalemate: false, king: null };
    const check = attacked(b, king.x, king.y, opp(side));
    const any = hasLegalMove(b, side);
    return { check, mate: check && !any, stalemate: !check && !any, king };
  }

  CX.Chess = { status, inCheck, attacked, hasLegalMove, opp };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
