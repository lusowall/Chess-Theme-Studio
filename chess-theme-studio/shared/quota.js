/* Counters of the free analyses. Usable in pages, content scripts and Node (tests).
   Lichess (rules read in its code, lila: FishnetLimiter and RequesterApi):
   - 40 points per day, reset at midnight UTC (1 am in France in winter, 2 am in summer);
   - 200 points over today + the 7 days before (8 UTC days); from 2/3 of the week on, the day's limit drops to 2/3;
   - an analysis costs 1 point on your own Lichess game, 2 on another one (including any game imported from chess.com).
   chess.com: 1 free Game Review per day, reset at midnight in the account's time zone (usually local time). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const utcDay = (t) => Math.floor(t / 864e5);

  /* log: [{ id, t, c }] (c = 1: your game on Lichess; 2 or missing: another game, counts double) */
  CX.lichessUsage = function (log, lq, now) {
    now = now || Date.now();
    const today = utcDay(now), pts = (e) => (e.c === 1 ? 1 : 2);
    let day = 0, week = 0;
    (log || []).forEach((e) => { const d = today - utcDay(e.t); if (d === 0) day += pts(e); if (d >= 0 && d <= 7) week += pts(e); });
    const dl = (lq && lq.dailyLimit) || 40, wl = (lq && lq.weekly && lq.weekly.limit) || 200;
    const cap = week >= Math.floor(wl * 2 / 3) ? Math.floor(dl * 2 / 3) : dl;
    return { day, week, cap, weekLimit: wl, hit: day >= cap || week >= wl, resetAt: (today + 1) * 864e5 };
  };
  /* log kept 9 days: enough to cover Lichess's 8-day window */
  CX.lichessLogPrune = (log, now) => (log || []).filter((e) => (now || Date.now()) - e.t < 9 * 864e5);

  /* local day "YYYY-M-D" of the chess.com Game Review */
  CX.localDay = (t) => { const d = t == null ? new Date() : new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  /* chess.com Game Reviews already counted: reopening the review of a game reviewed on another day costs nothing at chess.com, so it does not count */
  CX.reviewCounts = (seen, id, now) => !(seen && seen[id] && seen[id] !== CX.localDay(now));

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
