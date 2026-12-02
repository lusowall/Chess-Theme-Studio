/* Entraînement : ce que la Progression et l'analyse automatique (document hors écran) calculent de la même façon.
   - les parties choisies en haut de la Progression (filtres cxProgF : nombre, cadences, méthode, profondeur, dossier) ;
   - le résumé de chaque partie (A.scoreFromReview), calculé une fois puis gardé (cxRep:<partie>) ;
   - les cartes : positions du jour (tes erreurs, une carte par position, les erreurs répétées comptées) et sorties du livre
     d'ouvertures (une carte par position où tu as quitté la théorie) ; et ce que le hub et l'icône affichent (cxDrillInfo, cxOpInfo).
   Dépend de CXA (lib/core.js), CXReview (review/classify.js), CX.Lib (shared/library.js), CXDrill (drill.js), CXBookKey (review/bookkey.js). */
(function (root) {
  'use strict';
  const DEF = { n: 20, tc: [], m: 'all', d: 0, folder: 'all', acct: 'all' }; // tc : cadences choisies (aucune = toutes) ; acct : un de tes comptes
  const TCS = ['bullet', 'blitz', 'rapid', 'long'];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /* tc : une liste (plusieurs cadences à la fois) ; les réglages d'avant la v2.19 en gardaient une seule */
  const tcList = (x) => (Array.isArray(x) ? x.filter((t) => TCS.includes(t)) : x && x !== 'all' && TCS.includes(x) ? [x] : []);
  const posOf = (fen) => String(fen).split(' ').slice(0, 4).join(' ');
  const T = {
    DEF, tcList,
    loadF() { let f; try { f = Object.assign({}, DEF, JSON.parse(root.localStorage.getItem('cxProgF') || '{}')); } catch (e) { f = Object.assign({}, DEF); } f.tc = tcList(f.tc); return f; },
    keepF(f) { try { root.localStorage.setItem('cxProgF', JSON.stringify(f)); } catch (e) { /* simple confort */ } },
    drillSize() { const D = root.CXDrill; try { return D.sizeOf(root.localStorage.getItem('cxDrillSize')); } catch (e) { return D.SIZE; } },
    match(e, f) { const L = root.CX.Lib; return (!f.tc.length || f.tc.includes(e.tc)) && (f.m === 'all' || L.methodOf(e) === f.m) && (!f.d || (e.depth || 0) >= f.d) && (f.folder === 'all' || e.folder === f.folder) && (!f.acct || f.acct === 'all' || L.acctOf(e) === f.acct); },
    /* les parties choisies (les plus récentes d'abord) et les N d'avant (tendance) */
    pick(idx, f) { const all = idx.filter((e) => T.match(e, f)).sort((a, b) => b.at - a.at); return { all, list: f.n ? all.slice(0, f.n) : all, prev: f.n ? all.slice(f.n, 2 * f.n) : [] }; },
    /* résumés manquants (ou d'une version d'avant) : calculés une partie à la fois, puis gardés ; false si un autre calcul a pris la main.
       o : { superOn, stale(), onProg(a, b) } */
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
        } catch (err) { /* partie illisible : elle ne compte pas */ }
        if (stale()) { await L.setReps(fresh); return false; }
        if (i % 3 === 2) { if (o.onProg) o.onProg(i + 1, todo.length); await sleep(0); }
      }
      await L.setReps(fresh); await L.updateMany(patch);
      return true;
    },
    /* positions du jour : les gaffes, erreurs et coups manqués de ces parties (reviews : { key, at, moments }), une carte par position ;
       la même erreur dans plusieurs parties ne fait qu'une carte (celle déjà vue, sinon la plus récente) et compte comme répétée (rep).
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
    /* sorties du livre d'ouvertures : les parties où TU as quitté la théorie (rep.op.mine) dans une position que le livre connaît,
       avec un coup qui coûte quelque chose (imprécision ou pire, plus de 5 % de points) : un bon coup hors du livre, c'est ton
       répertoire (2.Bf4 contre 1…c6 : la London), pas une erreur. Le livre ne connaît que les lignes qui ont un nom.
       ok : les coups gardés avec « C'est mon ouverture » (cxOpMine, clé T.opMineKey).
       Une carte par position (id op:<clé>), la partie la plus récente pour l'afficher. -> { pool: [{ id, at, rep }], map: id -> { r, op, all } } */
    opPoolOf(reviews, ok) {
      const groups = new Map();
      reviews.slice().sort((x, y) => y.at - x.at).forEach((r) => {
        const op = r.op; if (!op || !op.mine || !op.fen || !op.book || !op.book.length) return;
        if (op.ep != null && op.ep <= T.OP_SOUND) return; // un bon coup : pas une carte
        if (ok && ok[T.opMineKey(op.fen, op.uci)]) return; // « C'est mon ouverture »
        const id = 'op:' + root.CXBookKey(op.fen); if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push({ r, op });
      });
      const pool = [], map = new Map();
      groups.forEach((g, id) => { pool.push({ id, at: g[0].r.at, rep: new Set(g.map((y) => y.r.key)).size }); map.set(id, { r: g[0].r, op: g[0].op, all: g }); });
      return { pool, map };
    },
    /* après une analyse automatique : les cartes du hub et de l'icône, sur les parties choisies dans la Progression (rien n'est affiché) */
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
  T.OP_SOUND = 0.05; // = « bon » dans la revue (R.THRESH.good) : jusque-là, une sortie du livre n'est pas une erreur
  T.OP_MINE = 'cxOpMine'; // { « clé de la position + ' ' + coup » : date } : les sorties gardées avec « C'est mon ouverture »
  T.opMineKey = (fen, uci) => root.CXBookKey(fen) + ' ' + uci;
  root.CXTrain = T;
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof globalThis !== 'undefined' ? globalThis : this);
