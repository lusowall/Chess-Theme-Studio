// v2.30 : une sortie du livre qui ne coûte rien n'est pas une erreur. Le livre ne connaît que les lignes qui ont un nom : après
// 1.d4 c6 il ne cite que 2.c4 et 2.Nf3, et 2.Bf4 (la London, très bon coup) devenait une carte « joue la théorie » de la séance.
// Désormais : carte seulement si le coup de sortie coûte (imprécision ou pire) ; « ✓ C'est mon ouverture » retire une carte pour de
// bon ; dans une carte d'ouverture, un coup hors du livre que le moteur trouve aussi bon est accepté.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const load = (files) => { const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

// la London (ta partie) : 2.Bf4 sort du livre sans rien coûter (2.c4 +0,45, 2.Bf4 +0,30)
const LON = ['d4', 'c6', 'Bf4', 'd5', 'e3', 'Nf6', 'Nf3', 'Bf5', 'c4', 'e6', 'Nc3', 'Nbd7'];
const LON_EV = LON.concat(['']).map((_, i) => ({ cp: i <= 2 ? 45 : 30 }));
// l'Italienne : 4.a3 sort du livre en coûtant (+0,3 → −1), puis 5.Nc3 est une gaffe
const ITA = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const ITA_EV = ITA.concat(['']).map((_, i) => (i === 7 ? { cp: -100 } : i <= 8 ? { cp: 30 } : { cp: -450 }));
const ITA_BEST = ITA.map((_, i) => (i === 8 ? 'd2d3' : null));

/* ================================================================ sans navigateur */
const P = load(['analyse/vendor/chess.js', 'review/bookkey.js', 'review/book.js', 'review/classify.js', 'analyse/lib/core.js', 'shared/library.js', 'analyse/drill.js', 'analyse/training.js', 'shared/backup.js']);
const Cc = P.ChessLib.Chess, play = (sans) => { const c = new Cc(), out = []; sans.forEach((s) => { const f = c.fen(), m = c.move(s); out.push({ fenBefore: f, uci: m.from + m.to + (m.promotion || ''), color: m.color, san: m.san }); }); return out; };
const repOf = (sans, evals, best, bookPly) => P.CXA.scoreFromReview({ me: 'w' }, { eng: {} }, P.CXReview.classify({ sans, evals, bestUcis: best || sans.map(() => null), bookPly, bookExact: true, eng: {} }, { superBrilliant: false, mateMax: 12 }));
const ex = P.CXBook.exit(play(LON));
ok(ex && ex.ply === 2 && ex.book.includes('c2c4') && !ex.book.includes('c1f4'), 'le livre (lignes qui ont un nom) : après 1.d4 c6, seulement 2.c4 et 2.Nf3 ; 2.Bf4 en sort', ex && ex.book);
const lon = repOf(LON, LON_EV, null, 2), ita = repOf(ITA, ITA_EV, ITA_BEST, 6);
ok(P.CXA.REP_V === 7 && lon.op && lon.op.san === 'Bf4' && lon.op.ep <= 0.05 && lon.op.cls === 'excellent' && ita.op && ita.op.san === 'a3' && ita.op.ep > 0.05 && ita.op.cls === 'inaccuracy',
  'le bilan d\'une partie dit ce que coûte la sortie du livre : 2.Bf4 « excellent », 4.a3 « imprécision »', { lon: lon.op && [lon.op.ep, lon.op.cls], ita: ita.op && [ita.op.ep, ita.op.cls] });
const T = P.CXTrain, R = (rep, key, at) => Object.assign({ key, at }, rep);
const p1 = T.opPoolOf([R(lon, 'l1', 3), R(lon, 'l2', 2), R(ita, 'i1', 1)]);
ok(p1.pool.length === 1 && p1.map.get(p1.pool[0].id).op.san === 'a3', 'cartes : ta London (2 parties) n\'en fait plus ; la sortie qui coûte (4.a3) en fait une', p1.pool.map((x) => p1.map.get(x.id).op.san));
const okMap = { [T.opMineKey(ita.op.fen, ita.op.uci)]: Date.now() };
ok(T.opPoolOf([R(ita, 'i1', 1)], okMap).pool.length === 0 && T.opPoolOf([R(Object.assign({}, ita, { op: Object.assign({}, ita.op, { ep: undefined, cls: undefined }) }), 'old', 1)]).pool.length === 1,
  '« C\'est mon ouverture » : la carte ne revient plus ; un ancien bilan (sans le coût) garde sa carte jusqu\'au recalcul');
{
  const m = P.CX.Backup.merge({ cxOpMine: { a: 1 } }, P.CX.Backup.pack({ cxOpMine: { b: 2 } }).local);
  ok(m.write.cxOpMine && m.write.cxOpMine.a === 1 && m.write.cxOpMine.b === 2, 'sauvegarde : les ouvertures gardées s\'additionnent', m.write.cxOpMine);
}

/* ================================================================ dans Edge : la séance du jour */
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    const u = r.request().url(), nb = +((/[?&]nb=(\d+)/.exec(u) || [])[1] || 5);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: nb }, (_, k) => ({ game: { id: 'g' + k, pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6' }, puzzle: { id: 'pz' + k, rating: 1200, solution: ['h5f7'], themes: ['mateIn1'], initialPly: 5 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, base = `chrome-extension://${id}/`, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  for (const p of ctx.pages()) if (/welcome\.html/.test(p.url())) await p.close();
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(base + 'analyse/analyse.html'); await an.waitForTimeout(400);
  const now = Date.now();
  await an.evaluate(([lon, lonEv, ita, itaEv, itaBest, now]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false;
    const meta = (key, at, dev, op) => ({ key, at, me: 'w', players: { w: { name: 'LusoWall', rating: 1210 }, b: { name: 'opp-' + key, rating: 1190 } }, opening: op, winner: 'white', status: 'resign', result: '', local: true, acc: null, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'review', depth: 14, tc: 'blitz', tcs: '180+2', title: '', folder: null });
    const data = (sans, evals, best, bookPly) => ({ sans, evals, bestUcis: best || sans.map(() => null), vars: null, bookPly, bookExact: true, eng: {}, local: true, depth: 14, clk: sans.map((_, i) => 180 - 4 * i) });
    chrome.storage.local.clear(() => chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false, mode: 'play' }, cxTour: { analyse: 1, studio: 1 },
      cxLib: [meta('mv:l1', now - 1e5, lon, "Queen's Pawn Game"), meta('mv:l2', now - 2e5, lon, "Queen's Pawn Game"), meta('mv:i1', now - 3e5, ita, 'Italian Game')],
      'cxRev:mv:l1': data(lon, lonEv, null, 2), 'cxRev:mv:l2': data(lon, lonEv, null, 2), 'cxRev:mv:i1': data(ita, itaEv, itaBest, 6) }, r));
  }), [LON, LON_EV, ITA, ITA_EV, ITA_BEST, now]);
  await an.goto(base + 'analyse/analyse.html#prog'); await an.reload();
  const seTxt = () => an.evaluate(() => ((document.querySelector('#pg-session .sewhat') || {}).textContent || ''));
  ok(await until(an, () => /sortie/.test((document.querySelector('#pg-session .sewhat') || {}).textContent || ''), 20000) && /^1 sortie\(s\) du livre/.test(await seTxt()),
    'séance du jour : une seule sortie du livre (4.a3), plus ta London', await seTxt());
  await an.click('#pg-session [data-p="session"]');
  await until(an, () => !document.getElementById('trainer').hidden && !!document.querySelector('#trainer .trn-title'), 15000);
  const c0 = await an.evaluate(() => ({ sub: document.querySelector('#trainer .trn-side .muted').textContent, mine: !!document.querySelector('#trainer [data-t="mine"]'), hint: (document.querySelector('#trainer .trn-mine small') || {}).textContent, dots: document.querySelectorAll('#trainer .tdot').length }));
  ok(/4\.a3, hors du livre/.test(c0.sub) && !/Bf4/.test(c0.sub) && c0.mine && /ne reviendra plus/.test(c0.hint || ''), 'la carte d\'ouverture : 4.a3 (pas 2.Bf4), avec « ✓ C\'est mon ouverture »', c0);
  await an.screenshot({ path: path.join(OUT, 'v230-carte.png') });
  // un coup hors du livre que le moteur trouve aussi bon : accepté (4.d3 est dans le livre ; 4.h3, 4.Qe2… sont jugés par le moteur)
  await an.click('#trainer [data-t="mine"]'); await an.waitForTimeout(500);
  const c1 = await an.evaluate(() => ({ dot0: document.querySelector('#trainer .tdot').className, at: document.querySelector('#trainer .trn-top .tag').textContent, title: document.querySelector('#trainer .trn-title').textContent }));
  const kept = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxOpMine', (x) => r(x.cxOpMine || {}))));
  ok(/\bmine\b/.test(c1.dot0) && /^2 \//.test(c1.at) && Object.keys(kept).length === 1 && / a2a3$/.test(Object.keys(kept)[0]), '« C\'est mon ouverture » : pastille bleue, carte suivante, coup gardé', { c1, kept: Object.keys(kept) });
  await an.click('#trainer [data-t="close"]'); await an.waitForTimeout(400);
  await an.reload(); await until(an, () => !!document.querySelector('#pg-session .sebody'), 20000); await an.waitForTimeout(1500);
  const after = await seTxt(), info = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxOpInfo', (x) => r(x.cxOpInfo || null))));
  ok(!/sortie/.test(after) && info && info.fresh === 0, 'rechargé : plus aucune sortie du livre dans la séance (ni sur le hub et l\'icône)', { after, info });

  /* ---------------- le plateau : un coup hors du livre jugé par le moteur (ici un juge simulé) */
  const judged = await an.evaluate(async () => {
    const out = {};
    for (const okv of [true, false]) {
      const el = document.createElement('div'); el.style.width = '400px'; document.body.appendChild(el); let res = null;
      CXBoard.mount(el, { T: CXA.t, fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', color: 'w', solution: ['c2c3', 'g8f6', 'd2d4'],
        judgeAlt: async (uci, fen, exp) => (okv ? { ok: true, msg: 'ALT ' + uci + ' ' + exp } : { ok: false }), onResult: (r) => { res = r; } });
      const click = (s) => el.querySelector(`.sq[data-s="${s}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true }));
      click('h2'); click('h3'); await new Promise((r) => setTimeout(r, 400));
      out[okv] = { msg: (el.querySelector('.cxb-msg') || {}).textContent, res };
      el.remove();
    }
    return out;
  });
  ok(judged.true && /ALT h2h3 c2c3/.test(judged.true.msg) && judged.true.res && judged.true.res.solved && judged.false && !(judged.false.res && judged.false.res.solved) && !/ALT/.test(judged.false.msg || ''),
    'carte d\'ouverture : un coup hors du livre aussi bon pour le moteur est réussi ; sinon, raté', judged);

  ok(!errs.length, 'aucune erreur de script dans les pages', errs);
  await ctx.close();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
