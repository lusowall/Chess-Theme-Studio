/* Training: what Progress and the automatic analysis (offscreen document) compute the same way.
   - the games chosen at the top of Progress (cxProgF filters: number, time controls, method, depth, folder);
   - each game's summary (A.scoreFromReview), computed once then kept (cxRep:<game>);
   - the cards: positions of the day (your mistakes, one card per position, repeated mistakes counted) and opening book
     exits (one card per position where you left the theory); and what the hub and the icon show (cxDrillInfo, cxOpInfo).
   Depends on CXA (lib/core.js), CXReview (review/classify.js), CX.Lib (shared/library.js), CXDrill (drill.js), CXBookKey (review/bookkey.js). */
(function (root) {
  'use strict';
  const DEF = { n: 20, tc: [], m: 'all', d: 0, folder: 'all', acct: 'all' }; // tc: chosen time controls (none = all); acct: one of your accounts
  const TCS = ['bullet', 'blitz', 'rapid', 'long'];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /* tc: a list (several time controls at once); settings from before v2.19 kept a single one */
  const tcList = (x) => (Array.isArray(x) ? x.filter((t) => TCS.includes(t)) : x && x !== 'all' && TCS.includes(x) ? [x] : []);
  const posOf = (fen) => String(fen).split(' ').slice(0, 4).join(' ');
  const T = {
    DEF, tcList,
    loadF() { let f; try { f = Object.assign({}, DEF, JSON.parse(root.localStorage.getItem('cxProgF') || '{}')); } catch (e) { f = Object.assign({}, DEF); } f.tc = tcList(f.tc); return f; },
    keepF(f) { try { root.localStorage.setItem('cxProgF', JSON.stringify(f)); } catch (e) { /* simple confort */ } },
    drillSize() { const D = root.CXDrill; try { return D.sizeOf(root.localStorage.getItem('cxDrillSize')); } catch (e) { return D.SIZE; } },
    match(e, f) { const L = root.CX.Lib; return (!f.tc.length || f.tc.includes(e.tc)) && (f.m === 'all' || L.methodOf(e) === f.m) && (!f.d || (e.depth || 0) >= f.d) && (f.folder === 'all' || e.folder === f.folder) && (!f.acct || f.acct === 'all' || L.acctOf(e) === f.acct); },
    /* the chosen games (most recent first) and the N before (trend) */
    pick(idx, f) { const all = idx.filter((e) => T.match(e, f)).sort((a, b) => b.at - a.at); return { all, list: f.n ? all.slice(0, f.n) : all, prev: f.n ? all.slice(f.n, 2 * f.n) : [] }; },
    /* missing summaries (or from an older version): computed one game at a time, then kept; false if another computation took over.
       o: { superOn, stale(), onProg(a, b) } */
    async ensureReps(entries, have, o) {
      o = o || {}; const A = root.CXA, R = root.CXReview, L = root.CX.Lib, stale = o.stale || (() => false);
      const fresh = {}, patch = {}, todo = entries.filter((e) => !(have[e.key] && have[e.key].v === A.REP_V));
      if (todo.length && o.onProg) o.onProg(0, todo.length);
      for (let i = 0; i < todo.length; i++) {
        const e = todo[i], d = await L.get(e.key); if (!d) continue;
        try {
          const x = d.data, res = R.classify({ sans: x.sans, evals: x.evals, bestUcis: x.bestUcis, bookPly: x.bookPly, bookExact: x.bookExact, eng: x.eng || {} }, { superBrilliant: !!o.superOn, mateMax: 12 });
          have[e.key] = fresh[e.key] = A.scoreFromReview(e, x, res);
          if (!e.sum) { e.sum = res.summary; patch[e.key] = { sum: res.summary, acc: e.acc || res.accuracy }; }
        } catch (err) { /* unreadable game: it does not count */ }
        if (stale()) { await L.setReps(fresh); return false; }
        if (i % 3 === 2) { if (o.onProg) o.onProg(i + 1, todo.length); await sleep(0); }
      }
      await L.setReps(fresh); await L.updateMany(patch);
      return true;
    },
    /* positions of the day: the blunders, mistakes and missed moves of these games (reviews: { key, at, moments }), one card per position;
       the same mistake in several games makes a single card (the one already seen, otherwise the most recent) and counts as repeated (rep).
       -> { pool: [{ id, at, loss, rep }], map: id -> { r, m, all: [{ r, m }] } } */
    drillPoolOf(reviews, state) {
      const D = root.CXDrill, groups = new Map();
      reviews.slice().sort((x, y) => y.at - x.at).forEach((r) => (r.moments || []).forEach((m) => {
        if (m.kind === 'inacc' || !m.bestUci || !m.fen) return;
        const p = posOf(m.fen); if (!groups.has(p)) groups.set(p, []);
        groups.get(p).push({ id: D.idOf(r.key, m.ply), r, m });
      }));
      const pool = [], map = new Map();
      groups.forEach((g) => {
        const x = g.find((y) => state[y.id]) || g[0], rep = new Set(g.map((y) => y.r.key)).size;
        pool.push({ id: x.id, at: x.r.at, loss: x.m.loss, rep }); map.set(x.id, { r: x.r, m: x.m, all: g });
      });
      return { pool, map };
    },
    /* opening book exits: the games where YOU left the theory (rep.op.mine) in a position the book knows,
       with a move that costs something (inaccuracy or worse, more than 5% of points): a good move out of the book is your
       repertoire (2.Bf4 against 1…c6: the London), not a mistake. The book only knows named lines.
       ok: the moves kept with "This is my opening" (cxOpMine, key T.opMineKey).
       One card per position (id op:<key>), the most recent game to show it. -> { pool: [{ id, at, rep }], map: id -> { r, op, all } } */
    opPoolOf(reviews, ok) {
      const groups = new Map();
      reviews.slice().sort((x, y) => y.at - x.at).forEach((r) => {
        const op = r.op; if (!op || !op.mine || !op.fen || !op.book || !op.book.length) return;
        if (op.ep != null && op.ep <= T.OP_SOUND) return; // a good move: not a card
        if (ok && ok[T.opMineKey(op.fen, op.uci)]) return; // "This is my opening"
        const id = 'op:' + root.CXBookKey(op.fen); if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push({ r, op });
      });
      const pool = [], map = new Map();
      groups.forEach((g, id) => { pool.push({ id, at: g[0].r.at, rep: new Set(g.map((y) => y.r.key)).size }); map.set(id, { r: g[0].r, op: g[0].op, all: g }); });
      return { pool, map };
    },
    /* after an automatic analysis: the hub and icon cards, on the games chosen in Progress (nothing is displayed) */
    async refreshInfos(o) {
      const L = root.CX.Lib, D = root.CXDrill, f = T.loadF(), folders = await L.folders();
      if (f.folder !== 'all' && !folders.some((x) => x.id === f.folder)) f.folder = 'all';
      const { list } = T.pick(await L.list(), f), have = await L.reps(list.map((e) => e.key));
      await T.ensureReps(list, have, { superOn: !!(o && o.superOn) });
      const reviews = list.filter((e) => have[e.key]).map((e) => Object.assign({}, have[e.key], { key: e.key, at: e.at }));
      const now = Date.now(), ds = await D.load(), os = await D.load(D.OP_KEY), dp = T.drillPoolOf(reviews, ds), opp = T.opPoolOf(reviews, await D.load(T.OP_MINE));
      await D.save(ds, D.infoOf(dp.pool, ds, now, T.drillSize()));
      await D.save(os, D.infoOf(opp.pool, os, now, D.OP_SIZE), D.OP_KEY, D.OP_INFO);
      return { positions: D.todayOf(D.infoOf(dp.pool, ds, now, T.drillSize()), now), openings: D.todayOf(D.infoOf(opp.pool, os, now, D.OP_SIZE), now) };
    }
  };
  T.OP_SOUND = 0.05; // = "good" in the review (R.THRESH.good): up to that, leaving the book is not a mistake
  T.OP_MINE = 'cxOpMine'; // { "position key + ' ' + move": date }: the exits kept with "This is my opening"
  T.opMineKey = (fen, uci) => root.CXBookKey(fen) + ' ' + uci;
  root.CXTrain = T;
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof globalThis !== 'undefined' ? globalThis : this);
