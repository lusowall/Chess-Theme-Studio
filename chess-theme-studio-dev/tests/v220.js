// v2.20: daily session (day streak, number on the icon, hub button), repeated mistakes first, opening book exits
// (cards + repertoire), full backup and restore, play against the engine, annotated PGN, arrows rechecked deeper,
// game lock after several losses, automatic analysis (offscreen document, never during a game).
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const load = (files) => { const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

// the test game: 4.a3 leaves the book (Italian, Giuoco Piano) at some cost (+0.3 → −1: an inaccuracy; since
// v2.30, a book exit that costs nothing is no longer a card), then 5.Nc3 is a blunder (evaluations made for it)
const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const EVALS = DEV.concat(['']).map((_, i) => (i === 7 ? { cp: -100 } : i <= 8 ? { cp: 30 } : { cp: -450 }));
const BEST = DEV.map((_, i) => (i === 8 ? 'd2d3' : null));
const PUZ = { pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6', solution: ['h5f7'] };

/* ================================================================ without a browser: pure functions */
const P = load(['analyse/vendor/chess.js', 'review/bookkey.js', 'review/book.js', 'review/classify.js', 'analyse/lib/core.js', 'shared/library.js', 'analyse/drill.js', 'analyse/training.js', 'shared/backup.js']);
const D = P.CXDrill, DAY = 864e5, day0 = new Date(2026, 10, 4, 10).getTime();
{
  let s = null; for (let i = 0; i < 4; i++) s = D.streakAdd(s, day0);
  const v4 = D.streakView(s, day0); s = D.streakAdd(s, day0); const v5 = D.streakView(s, day0);
  for (let i = 0; i < 5; i++) s = D.streakAdd(s, day0 + DAY); const v2 = D.streakView(s, day0 + DAY);
  const gap = D.streakView(s, day0 + 3 * DAY); for (let i = 0; i < 5; i++) s = D.streakAdd(s, day0 + 3 * DAY); const v3 = D.streakView(s, day0 + 3 * DAY);
  ok(!v4.done && v4.today === 4 && v5.done && v5.cur === 1 && v2.cur === 2 && gap.cur === 0 && v3.cur === 1 && v3.best === 2, 'streak: a day counts at 5 answers; consecutive days add up; a skipped day starts again at 1, the record stays', { v4, v5, v2, gap, v3 });
}
{
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pool = 'abcdefgh'.split('').map((id, i) => ({ id, at: i, loss: 100, rep: id === 'c' ? 3 : id === 'g' ? 2 : 1 }));
  const ses = D.session(pool, {}, day0, 5, rnd).map((p) => p.id);
  ok(ses.length === 5 && ses.slice(0, 2).sort().join('') === 'cg', 'positions of the day: the repeated mistakes are taken and go first', ses);
  ok(D.counts(pool, {}, day0).rep === 2 && D.sessionCount({ dues: [day0 - 1, day0 + DAY], fresh: 3, size: 5 }, { dues: [day0 - 5], fresh: 1, size: 5 }, day0) === 6, 'counters: repeated mistakes; daily session = positions + book exits (hub, icon)');
}
const Cc = P.ChessLib.Chess, play = (sans) => { const c = new Cc(), out = []; sans.forEach((s) => { const f = c.fen(), m = c.move(s); out.push({ fenBefore: f, uci: m.from + m.to + (m.promotion || ''), color: m.color, san: m.san }); }); return out; };
{
  const ex = P.CXBook.exit(play(DEV));
  ok(ex && ex.ply === 6 && ex.book.includes('c2c3') && ex.book.includes('b2b4') && !ex.book.includes('a2a3') && /Italian Game/.test(ex.name), "book: 4.a3 leaves the theory (4.b4, 4.c3, 4.O-O… are in it), the opening's name", ex);
  ok(P.CXBook.exit(play(['e4', 'e5', 'Nf3'])) === null, 'book: a game that follows the theory does not leave it');
}
const res = P.CXReview.classify({ sans: DEV, evals: EVALS, bestUcis: BEST, bookPly: 6, bookExact: true, eng: {} }, { superBrilliant: false, mateMax: 12 });
const rep = P.CXA.scoreFromReview({ me: 'w' }, { eng: {} }, res);
ok(rep.v === P.CXA.REP_V && rep.op && rep.op.ply === 6 && rep.op.mine && rep.op.uci === 'a2a3' && rep.op.line.length === 6 && rep.op.book[0] === 'b2b4' && rep.op.ep > 0.05, "a game's overview: its book exit (position, played move, book moves, line followed)", rep.op && { ply: rep.op.ply, uci: rep.op.uci, book: rep.op.book });
ok(res.moves[8].cls === 'blunder' && rep.moments.some((m) => m.ply === 8 && m.kind === 'blund'), "the test game's blunder: 5.Nc3");
{
  const reviews = [Object.assign({ key: 'g1', at: 2 }, rep), Object.assign({ key: 'g2', at: 1 }, rep)], dp = P.CXTrain.drillPoolOf(reviews, {}), op = P.CXTrain.opPoolOf(reviews);
  ok(dp.pool.length === 1 && dp.pool[0].rep === 2 && dp.pool[0].id === 'g1#8' && op.pool.length === 1 && op.pool[0].rep === 2 && /^op:/.test(op.pool[0].id), 'cards: the same mistake in 2 games = 1 repeated card (the most recent); the same book exit too', { dp: dp.pool, op: op.pool });
}
{
  const B = P.CX.Backup;
  const cur = { cxLib: [{ key: 'a', at: 3, depth: 14 }, { key: 'b', at: 2, depth: 10, title: 'Mon titre' }], 'cxRev:a': { x: 'a' }, 'cxRev:b': { x: 'b' }, cxDrill: { c1: { last: 5, b: 2 }, c2: { last: 1, b: 1 } }, chessSettings: { v: 'ici' }, chessDaily: { date: 'ici' }, cxLibFolders: [{ id: 'f1', name: 'A' }], cxStreak: { last: '2026-11-04', cur: 2, best: 2 } };
  const bak = B.pack({ cxLib: [{ key: 'b', at: 2, depth: 16 }, { key: 'c', at: 1, depth: 14 }], 'cxRev:a': { x: 'vieux' }, 'cxRev:b': { x: 'B' }, 'cxRev:c': { x: 'C' }, 'cxRep:a': { v: 1 }, cxDrill: { c1: { last: 3, b: 4 }, c3: { last: 9, b: 1 } }, chessSettings: { v: 'sauvegarde' }, chessDaily: { date: 'vieux' }, cxLibFolders: [{ id: 'f1', name: 'A' }, { id: 'f2', name: 'B' }], cxStreak: { last: '2026-10-01', cur: 9, best: 12 } }, { cxDrillSize: '10' }, '2.20.0', 1e12);
  const m = B.merge(cur, bak.local), w = m.write;
  ok(!('cxRep:a' in bak.local) && B.check(bak) === null && B.check({ app: 'x' }) === 'format' && B.check(Object.assign({}, bak, { v: 99 })) === 'version', 'backup: format checked, overview summaries not exported (they are recomputed)');
  ok(w.cxLib.map((e) => e.key).join() === 'a,b,c' && w.cxLib[1].depth === 16 && w.cxLib[1].title === 'Mon titre' && m.added === 1 && !('cxRev:a' in w) && w['cxRev:b'].x === 'B' && w['cxRev:c'].x === 'C',
    'restore: games add up, the deepest wins (name kept), nothing here is overwritten by something older', w.cxLib);
  ok(w.cxDrill.c1.b === 2 && w.cxDrill.c3 && w.cxDrill.c2 && w.cxLibFolders.length === 2 && w.chessSettings.v === 'sauvegarde' && !('chessDaily' in w) && w.cxStreak.cur === 2 && w.cxStreak.best === 12,
    'restore: cards (the last reviewed), folders merged, settings taken over, day counters kept, streak (the most recent, best record)', { drill: w.cxDrill, streak: w.cxStreak });
}

/* ================================================================ in the browser */
const ccPage = (body) => `<!doctype html><html><head><title>chess.com</title></head><body>${body}</body></html>`;
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    const u = r.request().url(), nb = +((/[?&]nb=(\d+)/.exec(u) || [])[1] || 5);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: nb }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 900, solution: PUZ.solution, themes: [], initialPly: 5 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await ctx.route('https://www.chess.com/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    // an ongoing game (the board), which will end with "Vous avez perdu" (you lost); a game page; the home page
    const body = /^\/game\/live\//.test(u) ? '<wc-chess-board class="board" style="display:block;width:400px;height:400px"></wc-chess-board><div id="clk">3:00</div><script>let t = 180; setInterval(() => { document.getElementById("clk").textContent = (t--) + " s"; }, 400);</script>'
      : /^\/play/.test(u) ? '<div class="play-page">Jouer</div>' : '<p>accueil</p>';
    r.fulfill({ status: 200, contentType: 'text/html', body: ccPage(body) });
  });
  const sw = ctx.serviceWorkers()[0], id = new URL(sw.url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  const now = Date.now(), yest = (() => { const d = new Date(now); return P.CXDrill.dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime()); })();
  await an.evaluate(([dev, evals, best, now, yest]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false; s.features.autoLichessAnalysis.review.localDepth = 10; s.features.hub.enabled = true;
    const meta = (key, at) => ({ key, at, me: 'w', players: { w: { name: 'LusoWall', rating: 1210 }, b: { name: 'opp-' + key, rating: 1190 } }, opening: 'Italian Game', winner: 'white', status: 'resign', result: '', local: true, acc: null, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'review', depth: 14, tc: 'blitz', tcs: '180+2', title: '', folder: null });
    const data = { sans: dev, evals, bestUcis: best, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14, clk: dev.map((_, i) => 180 - 4 * i) };
    chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false, mode: 'play' },
      cxLib: [meta('mv:g1', now - 864e5), meta('mv:g2', now - 2 * 864e5)], 'cxRev:mv:g1': data, 'cxRev:mv:g2': data, cxStreak: { day: yest, n: 5, cur: 3, best: 3, last: yest } }, r);
  }), [DEV, EVALS, BEST, now, yest]);

  /* ---------------- Progress: daily session, repeated mistakes, book exits and repertoire */
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => /sortie/.test((document.querySelector('#pg-session .sebody') || {}).textContent || '') && !!document.querySelector('#pg-ops table.reptab'), 15000), 'Progress: the daily session and the book exits are ready');
  const prog = await an.evaluate(() => ({ se: document.querySelector('#pg-session').innerText.replace(/\s+/g, ' '), dr: document.querySelector('#pg-drill').innerText.replace(/\s+/g, ' '), ops: document.querySelector('#pg-ops').innerText.replace(/\s+/g, ' ') }));
  ok(/🔥 3 jour\(s\) d'affilée/.test(prog.se) && /1 sortie\(s\) du livre · 1 position\(s\) du jour · 1 finale · 5 problèmes/.test(prog.se), 'session: current streak (3 days) and what it contains (v2.24: with 1 essential endgame)', prog.se.slice(0, 220));
  ok(/1 répétée\(s\)/.test(prog.dr) && /Erreurs répétées : 1 position/.test(prog.dr) && /×2/.test(prog.dr), 'positions of the day: the same blunder in 2 games = "repeated mistake", listed first', prog.dr.slice(0, 260));
  ok(/Italian Game/.test(prog.ops) && /4\.a3 au lieu de b4 \/ c3 \/ O-O/.test(prog.ops) && /×2/.test(prog.ops) && /1 jamais vue/.test(prog.ops), 'book exits: your repertoire (opening, side, your most frequent exit and the theory instead)', prog.ops.slice(0, 300));
  // the extension icon: the daily session (1 position + 1 book exit)
  ok(await until(an, () => new Promise((r) => chrome.action.getBadgeText({}, (t) => r(t === '2'))), 8000), 'extension icon: "2" (what awaits you today)');
  await an.screenshot({ path: path.join(OUT, 'v220-prog.png'), fullPage: false });

  // site hub: "Daily session" with the streak and the number
  const cc = await ctx.newPage(); watch(cc, 'chess.com');
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(2000);
  await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="toggle"]').click()); await cc.waitForTimeout(400);
  const hubSe = await cc.evaluate(() => { const b = document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="session"]'); return b ? b.textContent.replace(/\s+/g, ' ') : null; });
  ok(hubSe && /Séance du jour/.test(hubSe) && /🔥 3/.test(hubSe) && /\b2$/.test(hubSe.trim()), 'hub: "📅 Daily session" button with the streak and the number', hubSe);

  // the session: book exits, then positions of the day, then 5 puzzles on the most frequent mistake
  await an.bringToFront();
  await an.click('#pg-session [data-p="session"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 8, 15000), 'session: 1 book exit + 1 position + 1 endgame + 5 Lichess puzzles');
  const first = await an.evaluate(() => ({ t: document.querySelector('#trainer .trn-top b').textContent, it: document.querySelector('#trainer .trn-title').textContent, sub: document.querySelector('#trainer .trn-side .muted').textContent }));
  ok(/Séance du jour/.test(first.t) && /coup 4/.test(first.it) && /4\.a3, hors du livre/.test(first.sub) && /Giuoco Piano/.test(first.sub), 'first the book exit: the position before 4.a3', first);
  // another book move than the suggested continuation: accepted right away
  await an.click('#trainer .cxb .sq[data-s="c2"]'); await an.click('#trainer .cxb .sq[data-s="c3"]'); await an.waitForTimeout(300);
  const alt = await an.evaluate(() => ({ msg: document.querySelector('#trainer .cxb-msg').textContent, dot: document.querySelector('#trainer .tdot').className }));
  ok(/c3 est aussi dans le livre \(la suite proposée : b4\)/.test(alt.msg) && /clean/.test(alt.dot), 'opening: 4.c3 (also theory) is accepted on the first try', alt);
  const opCard = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxOpDrill', 'cxOpInfo'], (x) => r({ cards: Object.values(x.cxOpDrill || {}), info: x.cxOpInfo }))));
  ok(opCard.cards.length === 1 && opCard.cards[0].b === 1 && opCard.info && opCard.info.fresh === 0, 'the opening card moves up one box (comes back in 1 day)', opCard);
  // the next 4 answers (solution seen): 5 answers today = the day counts
  // (the endgame is played against the tablebase: no solution to show, we give up)
  for (let k = 0; k < 4; k++) { await an.click('#trainer [data-t="next"]'); await an.waitForTimeout(250); await an.click('#trainer [data-b="sol"], #trainer [data-b="giveup"]'); await an.waitForTimeout(900); }
  const sk = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxStreak', (x) => r(x.cxStreak))));
  ok(sk && sk.cur === 4 && sk.best === 4 && sk.n === 5, 'streak: 5 answers today, after 3 days in a row = 4 days', sk);
  await an.keyboard.press('Escape'); await an.waitForTimeout(300);
  ok(/🔥 4 jour\(s\) d'affilée/.test(await an.evaluate(() => document.querySelector('#pg-session').innerText)) && /journée comptée/.test(await an.evaluate(() => document.querySelector('#pg-session').innerText)), "the session's card shows the new streak and the day counted");
  // the icon: nothing to do today = nothing; positions to review = their number; the session's checkbox hides it
  const badge = (want) => until(an, (w) => new Promise((r) => chrome.action.getBadgeText({}, (t) => r(t === w))), 5000, want);
  ok(await badge(''), 'icon: nothing to do today, nothing on the icon');
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ cxDrillInfo: { dues: [Date.now() - 1000], fresh: 2, size: 5, at: Date.now() } }, r)));
  ok(await badge('3'), 'icon: the number follows the cards to review (3 positions)');
  await an.click('#pg-badge');
  ok(await badge(''), 'icon: unticking "Show the number" clears it');
  await an.click('#pg-badge');
  ok(await badge('3'), 'icon: ticking it again brings it back');

  /* ---------------- full backup and restore (History tab) */
  await an.click('.tab[data-tab="revues"]');
  ok(await until(an, () => !!document.querySelector('#backup-box #bk-save') && /jamais/.test(document.getElementById('bk-stat').textContent), 5000), 'History: the "Backup" card (never done)');
  const [dl] = await Promise.all([an.waitForEvent('download'), an.click('#bk-save')]);
  const bkPath = path.join(os.tmpdir(), 'cts-backup-' + Date.now() + '.json'); await dl.saveAs(bkPath);
  const bk = JSON.parse(fs.readFileSync(bkPath, 'utf8'));
  ok(bk.app === 'chess-theme-studio' && bk.local.cxLib.length === 2 && bk.local['cxRev:mv:g2'] && bk.local.cxOpDrill && bk.local.cxStreak.cur === 4 && !Object.keys(bk.local).some((k) => /^cxRep:/.test(k)) && /chess-theme-studio-sauvegarde-\d{4}-\d\d-\d\d\.json/.test(dl.suggestedFilename()),
    'backup: one file with the history, the cards, the streak and the settings (without the recomputable summaries)', { file: dl.suggestedFilename(), keys: Object.keys(bk.local).length });
  ok(await until(an, () => /aujourd'hui/.test(document.getElementById('bk-stat').textContent), 3000), 'last backup: today');
  // we lose a game and the username, then restore
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxLib', 'chessAnalysisProfile'], (x) => { chrome.storage.local.remove('cxRev:mv:g2'); chrome.storage.local.set({ cxLib: x.cxLib.filter((e) => e.key !== 'mv:g2'), chessAnalysisProfile: Object.assign({}, x.chessAnalysisProfile, { username: 'quelquun' }) }, r); })));
  an.once('dialog', (d) => d.accept());
  await an.setInputFiles('#bk-file', bkPath); try { fs.unlinkSync(bkPath); } catch (e) { /* already gone */ } // read by the page: it can be deleted
  ok(await until(an, () => /Sauvegarde restaurée : 1 partie\(s\) ajoutée\(s\)/.test(document.getElementById('bk-msg').textContent), 8000), 'restore: the lost game comes back', await an.evaluate(() => document.getElementById('bk-msg').textContent));
  const after = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxLib', 'cxRev:mv:g2', 'chessAnalysisProfile'], (x) => r({ n: x.cxLib.length, rev: !!x['cxRev:mv:g2'], user: x.chessAnalysisProfile.username }))));
  ok(after.n === 2 && after.rev && after.user === 'LusoWall', "restore: full history, the game's data, profile taken over", after);

  /* ---------------- review: annotated PGN, play against the engine */
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:g1')}`);
  ok(await until(rv, () => !document.getElementById('summaryPane').hidden && !document.getElementById('btn-vs').hidden, 10000), 'review: "Play from here against the engine" button in the action bar', await rv.evaluate(() => document.getElementById('btn-vs').textContent));
  const [pd] = await Promise.all([rv.waitForEvent('download'), rv.click('#btn-pgn')]);
  const pgnPath = path.join(os.tmpdir(), 'cts-' + Date.now() + '.pgn'); await pd.saveAs(pgnPath);
  const pgn = fs.readFileSync(pgnPath, 'utf8'); try { fs.unlinkSync(pgnPath); } catch (e) { /* already gone */ }
  const flat = pgn.replace(/\s+/g, ' '); // the PGN is wrapped at 80 characters: a sentence can fall on two lines
  const chk = new Cc(); let parsed = false; try { chk.loadPgn(pgn); parsed = chk.history().length === DEV.length; } catch (e) { parsed = 'erreur : ' + e.message; }
  ok(/\[White "LusoWall"\]/.test(pgn) && /\[Result "1-0"\]/.test(pgn) && /\[TimeControl "180\+2"\]/.test(pgn) && /5\. Nc3 \$4/.test(flat) && /\[%eval -4\.50\]/.test(flat) && /\[%clk 0:02:28\]/.test(flat) && /\(5\. d3\b/.test(flat) && /Gaffe\. Le meilleur coup était d3/.test(flat) && /1-0\s*$/.test(pgn),
    'annotated PGN: headers, ?? symbol ($4), [%eval], [%clk], the commented blunder and the best move as a variation', pgn.split('\n').slice(0, 14).join(' | ').slice(0, 600));
  ok(parsed === true, 'annotated PGN: read back without errors by chess.js, all the moves', parsed);
  ok(/^LusoWall-opp-mv:g1|^LusoWall-oppmvg1/.test(pd.suggestedFilename()) || /\.pgn$/.test(pd.suggestedFilename()), 'PGN: file name', pd.suggestedFilename());

  await rv.click('#btn-vs');
  ok(await until(rv, () => CXRevDebug.mode() === 'vs' && /À toi \(Blancs\)/.test(document.getElementById('comment').textContent) && document.getElementById('evalbar').classList.contains('off'), 5000), 'against the engine: you have White (the side to move), no evaluation during the game');
  const lvl = await rv.evaluate(() => document.getElementById('vs-lvl').selectedOptions[0].textContent);
  ok(/≈ 1200/.test(lvl), 'engine level: the closest to your rating (1210)', lvl);
  await rv.click('#board .sq[data-s="e2"]'); await rv.click('#board .sq[data-s="e4"]');
  ok(await until(rv, () => document.querySelectorAll('#comment .xline .mvs').length === 2 && /À toi/.test(document.getElementById('comment').textContent), 30000), 'the engine replies to 1.e4', await rv.evaluate(() => document.getElementById('comment').innerText.replace(/\s+/g, ' ').slice(0, 160)));
  await rv.click('#comment [data-act="vsback"]'); await rv.waitForTimeout(200);
  ok(await rv.evaluate(() => document.querySelectorAll('#comment .xline .mvs').length === 0 && CXRevDebug.shown().startsWith('rnbqkbnr/pppppppp')), "take back: your move and the engine's reply are undone");
  await rv.selectOption('#vs-lvl', '8');
  ok(await rv.evaluate(() => localStorage.getItem('cxVsLevel') === '8'), 'chosen level: kept for next time');
  await rv.click('#comment [data-act="vsswap"]');
  ok(await until(rv, () => document.querySelectorAll('#comment .xline .mvs').length === 1 && /À toi \(Noirs\)/.test(document.getElementById('comment').textContent), 30000), 'switch sides: the engine plays White, you get Black');
  await rv.click('#comment [data-act="vsana"]');
  ok(await until(rv, () => CXRevDebug.mode() === 'explore' && /🧭|Variante|variante/.test(document.getElementById('comment').textContent + document.getElementById('comment').innerHTML), 5000), 'analyse these moves: the played game becomes an exploration (each move is classified)');
  await rv.keyboard.press('Escape');
  ok(await until(rv, () => CXRevDebug.mode() === null, 3000), 'Esc: back to the game');

  /* ---------------- arrows: rechecked 4 moves deeper (review engine on, depth 10 -> 14) */
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings); s.features.autoLichessAnalysis.review.engine = true; chrome.storage.local.set({ chessSettings: s }, r); })));
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:g2')}`);
  ok(await until(rv, () => /profondeur|depth/i.test(document.getElementById('engStatus').textContent) && !/\d+\/\d+/.test(document.getElementById('engStatus').textContent), 120000), 'review engine: game brought up to date (depth 10, check at 14)', await rv.evaluate(() => document.getElementById('engStatus').textContent));
  await rv.click('.tabb[data-tab="moves"]');
  // exploration from the starting position: the blue arrow is first at 10, then rechecked at 14
  await rv.click('#movelist .mv[data-p="1"]'); await rv.waitForTimeout(200); await rv.click('#c-first'); await rv.waitForTimeout(200);
  await rv.click('#board .sq[data-s="d2"]'); await rv.click('#board .sq[data-s="d4"]');
  ok(await until(rv, () => CXRevDebug.mode() === 'explore' && CXRevDebug.depthOf(CXRevDebug.shown()) >= 14, 60000), 'exploration: the displayed best move (blue arrow) is rechecked 4 moves deeper', await rv.evaluate(() => CXRevDebug.depthOf(CXRevDebug.shown())));
  // a "good" or "excellent" move (not checked by the review): its green arrow is rechecked when you stop on it
  const pick = await rv.evaluate(() => { for (let i = 0; i < 12; i++) if (/^(good|excellent)$/.test(CXRevDebug.cls(i) || '') && CXRevDebug.best(i) && CXRevDebug.engDepth(i) < 14) return i; return -1; });
  if (pick >= 0) {
    await rv.keyboard.press('Escape'); await rv.click(`#movelist .mv[data-p="${pick + 1}"]`);
    ok(await until(rv, (i) => CXRevDebug.engDepth(i) >= 14, 60000, pick), 'green arrow of a "good / excellent" move: rechecked at 14 when you stay on it (it changes if the engine finds better)', { ply: pick, cls: await rv.evaluate((i) => CXRevDebug.cls(i), pick) });
  } else ok(true, 'green arrow: no unchecked "good / excellent" move in this game (nothing to recheck)');

  /* ---------------- lock after several losses in a row (and ongoing game reported to the service worker) */
  const localDay = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  await an.evaluate((day) => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => {
    const s = CX.migrate(x.chessSettings); Object.assign(s.features.sessionTracker, { enabled: true, tiltAlert: true, tiltAfter: 3, tiltBlock: true, tiltBlockAfter: 5, tiltBlockMin: 10 });
    chrome.storage.local.set({ chessSettings: s, chessDaily: { date: day, w: 0, l: 4, d: 0, streak: { type: 'l', n: 4 }, ids: [] }, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'zz-no-such-player-cts' }, cxAuto: { on: true, mode: 'play' }, cxAutoState: {} }, r);
  })), localDay());
  const gp = await ctx.newPage(); watch(gp, 'game');
  await gp.goto('https://www.chess.com/game/live/777');
  ok(await until(an, () => new Promise((r) => chrome.storage.session.get('cxLive', (x) => r(Object.values(x.cxLive || {}).some((t) => t > Date.now())))), 12000), 'ongoing game: reported to the service worker (the automatic analysis waits)');
  const why = await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r)));
  ok(why === 'live', 'automatic analysis: refused during an ongoing game', why);
  await gp.evaluate(() => { const d = document.createElement('div'); d.className = 'game-over-modal-shell-content'; d.style.cssText = 'display:block;width:400px;height:200px'; d.textContent = 'Vous avez perdu'; document.body.appendChild(d); }); // like chess.com: the end-of-game window arrives
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessTiltBlock', (x) => r(!!x.chessTiltBlock && x.chessTiltBlock.n === 5 && Math.abs(x.chessTiltBlock.until - Date.now() - 600000) < 30000))), 10000), '5th loss in a row: play locked for 10 minutes');
  // v2.27: the game page stays visible (you can look at it again); the pause banner shows the countdown, "Rematch" is stopped
  ok(await until(gp, () => { const p = document.getElementById('cx-tilt-pill'); return !!p && /\d+:\d\d/.test(p.shadowRoot.getElementById('left').textContent) && !document.getElementById('cx-tilt-block'); }, 5000), 'the game page stays visible, with the pause banner and its countdown');
  await gp.evaluate(() => { const b = document.createElement('button'); b.id = 're-btn'; b.textContent = 'Revanche'; b.onclick = () => { window.__re = 1; }; document.querySelector('.game-over-modal-shell-content').appendChild(b); });
  await gp.click('#re-btn', { force: true }); await gp.waitForTimeout(300);
  ok(await gp.evaluate(() => !window.__re && /Pause : encore/.test(document.body.innerText)), '"Rematch": stopped during the pause (with the time left)');
  ok(await until(an, () => new Promise((r) => chrome.storage.session.get('cxLive', (x) => r(!Object.values(x.cxLive || {}).some((t) => t > Date.now())))), 8000), 'game over: no longer reported as ongoing');
  await gp.screenshot({ path: path.join(OUT, 'v220-tilt.png') });
  await gp.goto('https://www.chess.com/play/online');
  ok(await until(gp, () => !!document.getElementById('cx-tilt-block'), 6000), 'game page: locked too');
  await gp.goto('https://www.chess.com/home'); await gp.waitForTimeout(1500);
  ok(await gp.evaluate(() => !document.getElementById('cx-tilt-block')), 'home page: not locked (you can read, analyse…)');
  await gp.goto('https://www.chess.com/play/online'); await until(gp, () => !!document.getElementById('cx-tilt-block'), 6000);
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings); s.features.sessionTracker.tiltBlock = false; chrome.storage.local.set({ chessSettings: s }, r); })));
  ok(await until(gp, () => !document.getElementById('cx-tilt-block'), 5000), 'unticking "Lock play" lifts the lock right away');
  // Studio settings: the 3 numbers
  const op = await ctx.newPage(); watch(op, 'studio');
  await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(800);
  const st = await op.evaluate(() => ({ n: document.getElementById('fTiltBlockN').value, m: document.getElementById('fTiltBlockM').value, a: document.getElementById('fTiltN').value, lbl: document.getElementById('fTiltBlock').closest('label').textContent.replace(/\s+/g, ' ') }));
  ok(st.n === '5' && st.m === '10' && st.a === '3' && /Bloquer le jeu après/.test(st.lbl), 'Studio › Tools: alert (3) and lock (5 losses, 10 minutes) adjustable separately', st);

  /* ---------------- automatic analysis: offscreen document, storage by the service worker */
  await gp.close(); await an.waitForTimeout(500);
  const go2 = await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r)));
  ok(go2 === 'started', 'automatic analysis: "Check now" creates the offscreen document', go2);
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(!!x.cxAutoState && !x.cxAutoState.running && !!x.cxAutoState.done && !!x.cxAutoState.error))), 30000), 'the document reads the profile through the service worker, reports its state (here: unknown player) and closes', await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(x.cxAutoState)))));
  ok(await until(an, async () => (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length === 0, 5000), 'no more offscreen document afterwards (the engine no longer runs)');
  await an.click('.tab[data-tab="ana"]');
  ok(await until(an, () => /Dernière vérification/.test(document.getElementById('au-st').textContent) && document.getElementById('au-on').checked, 5000), '"Game analysis" tab: the automatic analysis card and its last state', await an.evaluate(() => document.getElementById('auto-card').innerText.replace(/\s+/g, ' ').slice(0, 200)));
  ok(/erreur : Pseudo introuvable/.test(await an.evaluate(() => document.getElementById('au-st').textContent)), 'translated error (username not found)');
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ cxAutoState: { running: false, at: Date.now() - 60000, done: Date.now() - 30000, added: 2, total: 5, error: null } }, r)));
  ok(await until(an, () => /2 nouvelle\(s\) partie\(s\) analysée\(s\) · 5 en tout/.test(document.getElementById('au-st').textContent), 5000), 'last successful check: new games and total', await an.evaluate(() => document.getElementById('au-st').textContent));
  await an.screenshot({ path: path.join(OUT, 'v220-auto.png') });

  ok(errs.length === 0, 'no page error', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
