/* Your level, on a single scale: the chess.com rapid rating. The learning tiers (0-500, 500-1000, 1000-1500,
   1500-2000, 2000+) are designed on this scale: a 1000 on Lichess is not a 1000 on chess.com (Lichess rapid is about 400 points
   higher around 1000, 300 around 1500, 170 around 2000; chess.com blitz is lower than rapid below 1500).
   Conversions: ChessGoals table (survey of players, July 2026 update), linearly interpolated;
   beyond the known points, the same gap as the closest point. Pure functions, usable in Node (tests). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  // [rating on the platform and time control, chess.com rapid equivalent]
  const ANCH = {
    'chesscom:rapid': [[0, 0], [3000, 3000]],
    'chesscom:blitz': [[500, 815], [800, 1085], [900, 1170], [1300, 1500], [1700, 1800], [2000, 1995]],
    'lichess:rapid': [[1290, 815], [1490, 1085], [1555, 1170], [1795, 1500], [2015, 1800], [2165, 1995]],
    'lichess:blitz': [[1090, 815], [1290, 1085], [1360, 1170], [1620, 1500], [1885, 1800], [2080, 1995]]
  };
  // a classical game reads like a rapid one, bullet like blitz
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
  /* chess.com rapid equivalent of a rating; platform: 'chesscom' | 'lichess'; tc: bullet | blitz | rapid | long… (unknown = rapid) */
  function toCc(rating, platform, tc) {
    const r = +rating; if (!(r > 0)) return null;
    const t = ANCH[(platform === 'lichess' ? 'lichess' : 'chesscom') + ':' + (SPEED[tc] || 'rapid')];
    return Math.max(100, Math.round(interp(t, r)));
  }
  const BRACKETS = [{ id: 'b0', min: 0, max: 500 }, { id: 'b1', min: 500, max: 1000 }, { id: 'b2', min: 1000, max: 1500 }, { id: 'b3', min: 1500, max: 2000 }, { id: 'b4', min: 2000, max: Infinity }];
  const bracketOf = (lvl) => (lvl == null ? null : BRACKETS.find((b) => lvl >= b.min && lvl < b.max) || BRACKETS[BRACKETS.length - 1]);
  /* the platform of a history game: chess.com if it has its chess.com id (even if analysed via Lichess), Lichess for
     a li: key without it; local reviews (mv:) come from chess.com */
  const platformOf = (e) => (e && (e.cc || /^cc:/.test(e.key || '')) ? 'chesscom' : /^li:/.test((e && e.key) || '') ? 'lichess' : 'chesscom');
  /* your level from history games (cxLib index): the median of your ratings converted to the chess.com rapid scale,
     over the `n` most recent ones that have your rating */
  function fromEntries(entries, n) {
    const xs = (entries || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map((e) => {
      const me = e.me === 'b' ? 'b' : 'w', r = e.players && e.players[me] && +e.players[me].rating;
      return r > 0 ? toCc(r, platformOf(e), e.tc) : null;
    }).filter((x) => x != null).slice(0, n || 20).sort((a, b) => a - b);
    return xs.length ? xs[Math.floor(xs.length / 2)] : null;
  }
  /* blind analysis (review) is offered by default, and marked "Recommended", from this level on */
  const BLIND_MIN = 1000;
  CX.Level = { ANCH, BRACKETS, BLIND_MIN, toCc, bracketOf, fromEntries, platformOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX.Level;
})(typeof globalThis !== 'undefined' ? globalThis : this);
