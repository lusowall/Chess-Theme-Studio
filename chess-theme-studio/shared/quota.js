/* Compteurs des analyses gratuites. Utilisable dans les pages, les scripts de contenu et Node (tests).
   Lichess (règles lues dans son code, lila : FishnetLimiter et RequesterApi) :
   - 40 points par jour, remis à zéro à minuit UTC (1 h du matin en France l'hiver, 2 h l'été) ;
   - 200 points sur aujourd'hui + les 7 jours d'avant (8 jours UTC) ; à partir des 2/3 de la semaine, la limite du jour passe aux 2/3 ;
   - une analyse coûte 1 point sur ta propre partie Lichess, 2 sur une autre (dont toute partie importée depuis chess.com).
   chess.com : 1 bilan gratuit par jour, remis à zéro à minuit à l'heure du compte (en général l'heure locale). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const utcDay = (t) => Math.floor(t / 864e5);

  /* log : [{ id, t, c }] (c = 1 : ta partie sur Lichess ; 2 ou absent : une autre partie, compte double) */
  CX.lichessUsage = function (log, lq, now) {
    now = now || Date.now();
    const today = utcDay(now), pts = (e) => (e.c === 1 ? 1 : 2);
    let day = 0, week = 0;
    (log || []).forEach((e) => { const d = today - utcDay(e.t); if (d === 0) day += pts(e); if (d >= 0 && d <= 7) week += pts(e); });
    const dl = (lq && lq.dailyLimit) || 40, wl = (lq && lq.weekly && lq.weekly.limit) || 200;
    const cap = week >= Math.floor(wl * 2 / 3) ? Math.floor(dl * 2 / 3) : dl;
    return { day, week, cap, weekLimit: wl, hit: day >= cap || week >= wl, resetAt: (today + 1) * 864e5 };
  };
  /* journal gardé 9 jours : de quoi couvrir la fenêtre de 8 jours de Lichess */
  CX.lichessLogPrune = (log, now) => (log || []).filter((e) => (now || Date.now()) - e.t < 9 * 864e5);

  /* jour local « AAAA-M-J » du bilan chess.com */
  CX.localDay = (t) => { const d = t == null ? new Date() : new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  /* bilans chess.com déjà comptés : rouvrir le bilan d'une partie revue un autre jour ne coûte rien chez chess.com, donc ne compte pas */
  CX.reviewCounts = (seen, id, now) => !(seen && seen[id] && seen[id] !== CX.localDay(now));

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
