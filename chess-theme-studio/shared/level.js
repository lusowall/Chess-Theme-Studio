/* Ton niveau, sur une seule échelle : le classement chess.com en partie rapide. Les paliers d'apprentissage (0-500, 500-1000, 1000-1500,
   1500-2000, 2000+) sont pensés sur cette échelle : un 1000 sur Lichess n'est pas un 1000 sur chess.com (Lichess rapide est environ 400 points
   plus haut vers 1000, 300 vers 1500, 170 vers 2000 ; le blitz chess.com est plus bas que le rapide en dessous de 1500).
   Correspondances : tableau de ChessGoals (enquête auprès de joueurs, mise à jour de juillet 2026), interpolées linéairement ;
   au-delà des points connus, le même écart que le point le plus proche. Fonctions pures, utilisables dans Node (tests). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  // [classement sur la plateforme et la cadence, équivalent chess.com rapide]
  const ANCH = {
    'chesscom:rapid': [[0, 0], [3000, 3000]],
    'chesscom:blitz': [[500, 815], [800, 1085], [900, 1170], [1300, 1500], [1700, 1800], [2000, 1995]],
    'lichess:rapid': [[1290, 815], [1490, 1085], [1555, 1170], [1795, 1500], [2015, 1800], [2165, 1995]],
    'lichess:blitz': [[1090, 815], [1290, 1085], [1360, 1170], [1620, 1500], [1885, 1800], [2080, 1995]]
  };
  // la partie lente se lit comme la rapide, le bullet comme le blitz
  const SPEED = { rapid: 'rapid', long: 'rapid', daily: 'rapid', classical: 'rapid', correspondence: 'rapid', blitz: 'blitz', bullet: 'blitz' };
  function interp(pts, x) {
    if (x <= pts[0][0]) return x + (pts[0][1] - pts[0][0]);
    const last = pts[pts.length - 1]; if (x >= last[0]) return x + (last[1] - last[0]);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
    return x;
  }
  /* équivalent chess.com rapide d'un classement ; platform : 'chesscom' | 'lichess' ; tc : bullet | blitz | rapid | long… (inconnu = rapide) */
  function toCc(rating, platform, tc) {
    const r = +rating; if (!(r > 0)) return null;
    const t = ANCH[(platform === 'lichess' ? 'lichess' : 'chesscom') + ':' + (SPEED[tc] || 'rapid')];
    return Math.max(100, Math.round(interp(t, r)));
  }
  const BRACKETS = [{ id: 'b0', min: 0, max: 500 }, { id: 'b1', min: 500, max: 1000 }, { id: 'b2', min: 1000, max: 1500 }, { id: 'b3', min: 1500, max: 2000 }, { id: 'b4', min: 2000, max: Infinity }];
  const bracketOf = (lvl) => (lvl == null ? null : BRACKETS.find((b) => lvl >= b.min && lvl < b.max) || BRACKETS[BRACKETS.length - 1]);
  /* la plateforme d'une partie de l'historique : chess.com si elle a son identifiant chess.com (même analysée via Lichess), Lichess pour
     une clé li: sans lui ; les revues locales (mv:) viennent de chess.com */
  const platformOf = (e) => (e && (e.cc || /^cc:/.test(e.key || '')) ? 'chesscom' : /^li:/.test((e && e.key) || '') ? 'lichess' : 'chesscom');
  /* ton niveau d'après des parties de l'historique (index cxLib) : la médiane de tes classements ramenés à l'échelle chess.com rapide,
     sur les `n` plus récentes qui ont ton classement */
  function fromEntries(entries, n) {
    const xs = (entries || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map((e) => {
      const me = e.me === 'b' ? 'b' : 'w', r = e.players && e.players[me] && +e.players[me].rating;
      return r > 0 ? toCc(r, platformOf(e), e.tc) : null;
    }).filter((x) => x != null).slice(0, n || 20).sort((a, b) => a - b);
    return xs.length ? xs[Math.floor(xs.length / 2)] : null;
  }
  /* l'analyse à l'aveugle (revue) est proposée d'office, et marquée « Recommandé », à partir de ce niveau */
  const BLIND_MIN = 1000;
  CX.Level = { ANCH, BRACKETS, BLIND_MIN, toCc, bracketOf, fromEntries, platformOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX.Level;
})(typeof globalThis !== 'undefined' ? globalThis : this);
