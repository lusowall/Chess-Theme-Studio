/* "Positions of the day": your mistakes come back with spaced repetition (Leitner boxes), in sessions of 5, 10, 15 or 20, picked at random.
   A position found at first try moves up a box and comes back later and later (1, 3, 7, 14, 30 then 60 days);
   found after a hint or a failed try, it moves down a box; solution shown: it comes back tomorrow.
   A position where you went wrong in several games (rep ≥ 2) comes before the others.
   The same boxes are used for opening book exits (cxOpDrill / cxOpInfo, sessions of 5).
   Storage (chrome.storage.local): cxDrill = { "<game>#<ply>": { b, due, n, ok, last } };
   cxDrillInfo = { dues: [dates of cards already seen], fresh: number of positions never seen, size: session size, at } (read by the hub and the icon);
   cxStreak = { day, n, cur, best, last }: the streak of training days (a day counts from 5 positions or puzzles).
   Pure functions (next, session, counts, streak…): usable in Node (tests). */
(function (root) {
  'use strict';
  const DAY = 864e5, IV = [0, 1, 3, 7, 14, 30, 60], KEY = 'cxDrill', INFO = 'cxDrillInfo', OP_KEY = 'cxOpDrill', OP_INFO = 'cxOpInfo', CV_KEY = 'cxCvDrill', STREAK = 'cxStreak', GOAL = 5, OP_SIZE = 5, EG_KEY = 'cxEgDrill';
  /* Fisher-Yates shuffle; rnd: Math.random (or a fixed draw, for the tests) */
  const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pad = (n) => String(n).padStart(2, '0');
  const dayOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }; // local day
  const dayBefore = (t) => { const d = new Date(t); return dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime()); };
  const repeated = (p) => (p.rep || 1) > 1;
  const D = {
    SIZE: 5, SIZES: [5, 10, 15, 20], IV, DAY, GOAL, OP_SIZE,
    idOf: (key, ply) => key + '#' + ply,
    sizeOf: (n) => (D.SIZES.includes(+n) ? +n : D.SIZE),
    /* new state of a card after a try: result = 'clean' (first try) | 'solved' (after a hint / mistake) | 'shown' (solution shown) */
    next(card, result, now) {
      const b = card ? card.b : 0, nb = result === 'clean' ? Math.min(IV.length - 1, b + 1) : result === 'solved' ? Math.max(1, b - 1) : 1;
      return { b: nb, due: now + IV[nb] * DAY, n: (card ? card.n : 0) + 1, ok: (card ? card.ok : 0) + (result === 'clean' ? 1 : 0), last: now };
    },
    /* daily session (5, 10, 15 or 20 positions): first the positions to review (the most overdue first if there are too
       many), completed with never-seen positions picked at random, the ones you got wrong several times first;
       then everything shuffled, repeated mistakes in front.
       pool: [{ id, at (game date), loss, rep? (number of games) }]; state: cxDrill */
    session(pool, state, now, size, rnd) {
      size = D.sizeOf(size); rnd = rnd || Math.random;
      const due = pool.filter((p) => state[p.id] && state[p.id].due <= now).sort((a, b) => state[a.id].due - state[b.id].due).slice(0, size);
      const freshAll = shuffle(pool.filter((p) => !state[p.id]), rnd), freshRep = freshAll.filter(repeated).sort((a, b) => b.rep - a.rep);
      const fresh = freshRep.concat(freshAll.filter((p) => !repeated(p))).slice(0, size - due.length), all = due.concat(fresh);
      return shuffle(all.filter(repeated), rnd).concat(shuffle(all.filter((p) => !repeated(p)), rnd));
    },
    /* due today, never seen, learned (next review in 14 days or more), repeated mistakes */
    counts(pool, state, now) {
      let due = 0, fresh = 0, learned = 0, rep = 0;
      pool.forEach((p) => { const c = state[p.id]; if (repeated(p)) rep++; if (!c) fresh++; else { if (c.due <= now) due++; if (c.b >= 4) learned++; } });
      return { due, fresh, learned, rep, total: pool.length };
    },
    /* what the site hub and the icon show: how many positions are waiting for you today */
    todayOf(info, now) { if (!info) return 0; const due = (info.dues || []).filter((t) => t <= now).length; return Math.min(D.sizeOf(info.size), due + (info.fresh || 0)) || 0; },
    infoOf(pool, state, now, size) { const ids = new Set(pool.map((p) => p.id)); return { dues: Object.keys(state).filter((k) => ids.has(k)).map((k) => state[k].due), fresh: pool.filter((p) => !state[p.id]).length, size: D.sizeOf(size), at: now }; },
    /* the daily session on the hub and the icon: positions of the day + book exits to review */
    sessionCount(drillInfo, opInfo, now) { return D.todayOf(drillInfo, now) + D.todayOf(opInfo, now); },
    /* ---- day streak: a day counts when you answered GOAL positions or puzzles that day (local time) */
    dayOf, dayBefore,
    streakAdd(s, now) {
      s = Object.assign({ day: null, n: 0, cur: 0, best: 0, last: null }, s);
      const day = dayOf(now);
      if (s.day !== day) { s.day = day; s.n = 0; }
      s.n++;
      if (s.n >= GOAL && s.last !== day) { s.cur = s.last === dayBefore(now) ? s.cur + 1 : 1; s.last = day; s.best = Math.max(s.best || 0, s.cur); }
      return s;
    },
    /* cur: the current streak (0 if broken), today: answers of the day, done: the day already counts */
    streakView(s, now) {
      s = s || {}; const day = dayOf(now), alive = s.last === day || s.last === dayBefore(now);
      return { cur: alive ? s.cur || 0 : 0, best: s.best || 0, today: s.day === day ? s.n || 0 : 0, goal: GOAL, done: s.last === day };
    }
  };
  const st = () => (root.CX && root.CX.storeOverride) || (root.chrome && root.chrome.storage && root.chrome.storage.local);
  const get = (k) => new Promise((r) => { const s = st(); if (!s) return r({}); s.get(k, (x) => r(x || {})); });
  const set = (o) => new Promise((r) => { const s = st(); if (!s) return r(); s.set(o, () => r()); });
  /* key / infoKey: cxDrill / cxDrillInfo (positions) by default, cxOpDrill / cxOpInfo for openings */
  D.load = (key) => get(key || KEY).then((x) => x[key || KEY] || {});
  D.save = (state, info, key, infoKey) => set(Object.assign({ [key || KEY]: state }, info ? { [infoKey || INFO]: info } : {}));
  /* an answer in a trainer (position, opening, puzzle): the streak moves on; returns streakView */
  D.hit = async (now) => { now = now || Date.now(); const s = D.streakAdd((await get(STREAK))[STREAK], now); await set({ [STREAK]: s }); return D.streakView(s, now); };
  D.streak = async (now) => D.streakView((await get(STREAK))[STREAK], now || Date.now());
  D.KEY = KEY; D.INFO = INFO; D.OP_KEY = OP_KEY; D.OP_INFO = OP_INFO; D.CV_KEY = CV_KEY; D.EG_KEY = EG_KEY; D.STREAK = STREAK; // CV: positions to convert / hold; EG: essential endgames
  root.CXDrill = D;
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
