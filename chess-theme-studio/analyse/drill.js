/* « Positions du jour » : tes erreurs reviennent en répétition espacée (méthode des boîtes de Leitner), par séances de 5, 10, 15 ou 20, tirées au hasard.
   Une position trouvée du premier coup monte d'une boîte et revient de plus en plus tard (1, 3, 7, 14, 30 puis 60 jours) ;
   trouvée après une aide ou un essai raté, elle redescend d'une boîte ; solution vue : elle revient demain.
   Une position où tu t'es trompé dans plusieurs parties (rep ≥ 2) passe avant les autres.
   Les mêmes boîtes servent aux sorties du livre d'ouvertures (cxOpDrill / cxOpInfo, séances de 5).
   Stockage (chrome.storage.local) : cxDrill = { "<partie>#<demi-coup>": { b, due, n, ok, last } } ;
   cxDrillInfo = { dues: [dates des cartes déjà vues], fresh: nombre de positions jamais vues, size: taille d'une séance, at } (lu par le hub et l'icône) ;
   cxStreak = { day, n, cur, best, last } : la série de jours d'entraînement (un jour compte à partir de 5 positions ou problèmes).
   Fonctions pures (next, session, counts, streak…) : utilisables dans Node (tests). */
(function (root) {
  'use strict';
  const DAY = 864e5, IV = [0, 1, 3, 7, 14, 30, 60], KEY = 'cxDrill', INFO = 'cxDrillInfo', OP_KEY = 'cxOpDrill', OP_INFO = 'cxOpInfo', CV_KEY = 'cxCvDrill', STREAK = 'cxStreak', GOAL = 5, OP_SIZE = 5, EG_KEY = 'cxEgDrill';
  /* mélange de Fisher-Yates ; rnd : Math.random (ou un tirage fixé, pour les tests) */
  const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pad = (n) => String(n).padStart(2, '0');
  const dayOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }; // jour local
  const dayBefore = (t) => { const d = new Date(t); return dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime()); };
  const repeated = (p) => (p.rep || 1) > 1;
  const D = {
    SIZE: 5, SIZES: [5, 10, 15, 20], IV, DAY, GOAL, OP_SIZE,
    idOf: (key, ply) => key + '#' + ply,
    sizeOf: (n) => (D.SIZES.includes(+n) ? +n : D.SIZE),
    /* nouvel état d'une carte après un essai : result = 'clean' (premier coup) | 'solved' (après aide / erreur) | 'shown' (solution vue) */
    next(card, result, now) {
      const b = card ? card.b : 0, nb = result === 'clean' ? Math.min(IV.length - 1, b + 1) : result === 'solved' ? Math.max(1, b - 1) : 1;
      return { b: nb, due: now + IV[nb] * DAY, n: (card ? card.n : 0) + 1, ok: (card ? card.ok : 0) + (result === 'clean' ? 1 : 0), last: now };
    },
    /* séance du jour (5, 10, 15 ou 20 positions) : d'abord les positions à revoir (les plus en retard passent avant si elles sont trop
       nombreuses), complétées par des positions jamais vues tirées au hasard, celles où tu t'es trompé plusieurs fois en premier ;
       puis le tout dans le désordre, les erreurs répétées devant.
       pool : [{ id, at (date de la partie), loss, rep? (nombre de parties) }] ; state : cxDrill */
    session(pool, state, now, size, rnd) {
      size = D.sizeOf(size); rnd = rnd || Math.random;
      const due = pool.filter((p) => state[p.id] && state[p.id].due <= now).sort((a, b) => state[a.id].due - state[b.id].due).slice(0, size);
      const freshAll = shuffle(pool.filter((p) => !state[p.id]), rnd), freshRep = freshAll.filter(repeated).sort((a, b) => b.rep - a.rep);
      const fresh = freshRep.concat(freshAll.filter((p) => !repeated(p))).slice(0, size - due.length), all = due.concat(fresh);
      return shuffle(all.filter(repeated), rnd).concat(shuffle(all.filter((p) => !repeated(p)), rnd));
    },
    /* à revoir aujourd'hui, jamais vues, apprises (revues dans 14 jours ou plus), erreurs répétées */
    counts(pool, state, now) {
      let due = 0, fresh = 0, learned = 0, rep = 0;
      pool.forEach((p) => { const c = state[p.id]; if (repeated(p)) rep++; if (!c) fresh++; else { if (c.due <= now) due++; if (c.b >= 4) learned++; } });
      return { due, fresh, learned, rep, total: pool.length };
    },
    /* ce que le hub du site et l'icône affichent : combien de positions t'attendent aujourd'hui */
    todayOf(info, now) { if (!info) return 0; const due = (info.dues || []).filter((t) => t <= now).length; return Math.min(D.sizeOf(info.size), due + (info.fresh || 0)) || 0; },
    infoOf(pool, state, now, size) { const ids = new Set(pool.map((p) => p.id)); return { dues: Object.keys(state).filter((k) => ids.has(k)).map((k) => state[k].due), fresh: pool.filter((p) => !state[p.id]).length, size: D.sizeOf(size), at: now }; },
    /* la séance du jour sur le hub et l'icône : positions du jour + sorties du livre à revoir */
    sessionCount(drillInfo, opInfo, now) { return D.todayOf(drillInfo, now) + D.todayOf(opInfo, now); },
    /* ---- série de jours : un jour compte quand tu as répondu à GOAL positions ou problèmes ce jour-là (heure locale) */
    dayOf, dayBefore,
    streakAdd(s, now) {
      s = Object.assign({ day: null, n: 0, cur: 0, best: 0, last: null }, s);
      const day = dayOf(now);
      if (s.day !== day) { s.day = day; s.n = 0; }
      s.n++;
      if (s.n >= GOAL && s.last !== day) { s.cur = s.last === dayBefore(now) ? s.cur + 1 : 1; s.last = day; s.best = Math.max(s.best || 0, s.cur); }
      return s;
    },
    /* cur : la série en cours (0 si elle est cassée), today : réponses du jour, done : le jour compte déjà */
    streakView(s, now) {
      s = s || {}; const day = dayOf(now), alive = s.last === day || s.last === dayBefore(now);
      return { cur: alive ? s.cur || 0 : 0, best: s.best || 0, today: s.day === day ? s.n || 0 : 0, goal: GOAL, done: s.last === day };
    }
  };
  const st = () => (root.CX && root.CX.storeOverride) || (root.chrome && root.chrome.storage && root.chrome.storage.local);
  const get = (k) => new Promise((r) => { const s = st(); if (!s) return r({}); s.get(k, (x) => r(x || {})); });
  const set = (o) => new Promise((r) => { const s = st(); if (!s) return r(); s.set(o, () => r()); });
  /* key / infoKey : cxDrill / cxDrillInfo (positions) par défaut, cxOpDrill / cxOpInfo pour les ouvertures */
  D.load = (key) => get(key || KEY).then((x) => x[key || KEY] || {});
  D.save = (state, info, key, infoKey) => set(Object.assign({ [key || KEY]: state }, info ? { [infoKey || INFO]: info } : {}));
  /* une réponse dans un entraîneur (position, ouverture, problème) : la série avance ; renvoie streakView */
  D.hit = async (now) => { now = now || Date.now(); const s = D.streakAdd((await get(STREAK))[STREAK], now); await set({ [STREAK]: s }); return D.streakView(s, now); };
  D.streak = async (now) => D.streakView((await get(STREAK))[STREAK], now || Date.now());
  D.KEY = KEY; D.INFO = INFO; D.OP_KEY = OP_KEY; D.OP_INFO = OP_INFO; D.CV_KEY = CV_KEY; D.EG_KEY = EG_KEY; D.STREAK = STREAK; // CV : positions à convertir / tenir ; EG : finales essentielles
  root.CXDrill = D;
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
