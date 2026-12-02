// v2.21: why you lose (cause of each loss), positions to convert / hold against the engine, when you play best (and the
// advised break after N games in a row), failed puzzles in review, opening tree, several accounts, discreet HTML report.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const load = (files) => { const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const ev = (arr) => DEV.concat(['']).map((_, i) => ({ cp: arr[i] != null ? arr[i] : arr[arr.length - 1] }));
const WIN_THEN_LOST = ev([30, 30, 30, 30, 30, 30, 30, 30, 400, 50, -300]); // +4 before 5.Nc3 (your mistake), then lost
const OPENING_LOST = ev([30, 30, 30, 30, 30, 30, 30, 30, 30, -450]);      // the 5.Nc3 blunder in the opening
const EVEN = ev([20]);
const BEST = DEV.map((_, i) => (i === 8 ? 'd2d3' : null));
const PUZ = { pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6', solution: ['h5f7'] };

/* ================================================================ without a browser */
const P = load(['analyse/vendor/chess.js', 'review/bookkey.js', 'review/book.js', 'review/classify.js', 'analyse/lib/i18n.js', 'analyse/lib/core.js', 'shared/library.js']);
const A = P.CXA, R = P.CXReview, L = P.CX.Lib;
const repOf = (evals, meta) => A.scoreFromReview(Object.assign({ me: 'w' }, meta), { eng: {} }, R.classify({ sans: DEV, evals, bestUcis: BEST, bookPly: 6, bookExact: true, eng: {} }, { superBrilliant: false, mateMax: 12 }));
{
  const wl = repOf(WIN_THEN_LOST), ol = repOf(OPENING_LOST);
  ok(wl.v === A.REP_V && wl.peak && wl.peak.cp === 400 && wl.moments.some((m) => m.ply === 8 && m.evb === 400 && m.eva === 50), 'summary v5: your best moment (+4) and the evaluation before / after each mistake', { peak: wl.peak, m: wl.moments.map((m) => [m.ply, m.evb, m.eva]) });
  const c1 = A.lossCause(Object.assign({}, wl, { result: 'l' })), c2 = A.lossCause(Object.assign({}, ol, { result: 'l' })), c3 = A.lossCause(Object.assign({}, ol, { result: 'l', flag: 'me' }));
  const c4 = A.lossCause({ result: 'l', moments: [], peak: { cp: 50 } }), c5 = A.lossCause({ result: 'l', moments: [{ kind: 'blund', ep: 0.4, phase: 'middlegame', motif: 'fork', evb: 0 }], peak: { cp: 40 } });
  const c6 = A.lossCause({ result: 'l', moments: [{ kind: 'blund', ep: 0.4, phase: 'middlegame', motif: 'fork', tt: true, evb: 0 }], peak: { cp: 40 } });
  ok(c1.cause === 'wasted' && c2.cause === 'opening' && c3.cause === 'flag' && c4.cause === 'slow' && c5.cause === 'tactic' && c6.cause === 'tt',
    'cause of a loss: winning position thrown away, opening, on time, little by little, tactics, time trouble', [c1, c2, c3, c4, c5, c6].map((c) => c.cause));
  const sp = A.convertSpots(Object.assign({}, wl, { result: 'l' })), sp2 = A.convertSpots(Object.assign({}, wl, { result: 'w' }));
  const hold = A.convertSpots({ result: 'l', moments: [{ fen: 'x', evb: -150, eva: -600 }, { fen: 'y', evb: -900, eva: -1000 }] });
  ok(sp.length === 1 && sp[0].goal === 'win' && sp[0].m.ply === 8 && !sp2.length && hold.length === 1 && hold[0].goal === 'hold', 'to replay: the unconverted winning position (not if the game is won), the holdable position lost', { sp: sp.length, hold: hold.length });
}
{
  // 6 sessions of 3 games (9:00, 9:10, 9:20): the first 2 won, the 3rd lost -> advised break after 2 games
  const games = []; for (let d = 0; d < 6; d++) for (let k = 0; k < 3; k++) games.push({ at: new Date(2026, 9, 5 + d, 9, 10 * k).getTime(), result: k < 2 ? 'w' : 'l', acc: k < 2 ? 85 : 60, tc: 'blitz' });
  games.push({ at: new Date(2026, 9, 20, 21, 0).getTime(), result: 'd', acc: null, tc: 'long' });
  const w = A.whenStats(games);
  ok(w.n === 19 && w.part.morning.n === 18 && w.part.evening.n === 1 && w.rank[0].n === 6 && w.rank[2].n === 6 && w.rank[2].score === 0 && w.limit === 2 && w.rank.reduce((s, x) => s + x.n, 0) === 18,
    'when you play best: time of day, rank in the session (not correspondence), advised break after 2 games', { limit: w.limit, rank: w.rank.map((x) => [x.n, x.score]) });
}
{
  const e1 = { key: 'cc:live/1', me: 'w', players: { w: { name: 'LusoWall' }, b: { name: 'x' } } }, e2 = { key: 'li:abcd1234', me: 'b', players: { w: { name: 'x' }, b: { name: 'Other_LI' } } };
  const accs = L.accountsOf({ platform: 'chesscom', username: 'LusoWall', accounts: [{ platform: 'lichess', username: 'Other_LI' }, { platform: 'chesscom', username: 'lusowall' }] });
  ok(L.acctOf(e1) === 'chesscom:lusowall' && L.acctOf(e2) === 'lichess:other_li' && accs.length === 2 && accs[1].id === 'lichess:other_li', "accounts: each game's account, your accounts without duplicates", accs);
}

/* ================================================================ in the browser */
const ccPage = (body) => `<!doctype html><html><head><title>chess.com</title></head><body>${body}</body></html>`;
const CC_GAMES = (n) => Array.from({ length: n }, (_, k) => ({ url: 'https://www.chess.com/game/live/99' + k, rules: 'chess', time_class: 'blitz', time_control: '180+2', end_time: Math.floor(Date.now() / 1000) - 3600 * (k + 1), pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 *', white: { username: 'LusoWall', rating: 1210, result: 'win' }, black: { username: 'adv' + k, rating: 1200, result: 'resigned' } }));
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    const u = r.request().url(), nb = +((/[?&]nb=(\d+)/.exec(u) || [])[1] || 5);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: nb }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 900, solution: PUZ.solution, themes: [], initialPly: 5 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  // accounts: chess.com's API (LusoWall) and Lichess's (Other_LI), simulated
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url();
    if (/games\/archives$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ archives: ['https://api.chess.com/pub/player/lusowall/games/2026/11'] }) });
    if (/games\/2026\/11$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ games: CC_GAMES(3) }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await ctx.route('https://lichess.org/api/games/user/**', (r) => r.fulfill({ status: 200, contentType: 'application/x-ndjson', headers: { 'access-control-allow-origin': '*' },
    body: [1, 2].map((k) => JSON.stringify({ id: 'liGame0' + k, variant: 'standard', speed: 'blitz', status: 'resign', winner: 'black', createdAt: Date.now() - 7200000 * k, lastMoveAt: Date.now() - 7000000 * k, moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7', players: { white: { user: { name: 'advli' }, rating: 1500 }, black: { user: { name: 'Other_LI' }, rating: 1520 } } })).join('\n') + '\n' }));
  await ctx.route('https://www.chess.com/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    const body = /^\/game\/live\//.test(u) ? '<wc-chess-board class="board" style="display:block;width:400px;height:400px"></wc-chess-board><div id="clk">3:00</div><script>let t = 180; setInterval(() => { document.getElementById("clk").textContent = (t--) + " s"; }, 400);</script>' : '<p>page</p>';
    r.fulfill({ status: 200, contentType: 'text/html', body: ccPage(body) });
  });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => localStorage.setItem('cxProgFilters', '1')); // v2.26: the Progress filters, unfolded
  const now = Date.now();
  await an.evaluate(([dev, wl, ol, even, best, now]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false; s.features.autoLichessAnalysis.review.localDepth = 10;
    const meta = (key, at, winner, flag) => ({ key, at, me: 'w', players: { w: { name: 'LusoWall', rating: 1210 }, b: { name: 'opp-' + key.slice(-3), rating: 1190 } }, opening: 'Italian Game', winner, status: 'resign', result: '', local: true, acc: null, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'review', depth: 14, tc: 'blitz', tcs: '180+2', flag: flag || null, title: '', folder: null });
    const data = (evals) => ({ sans: dev, evals, bestUcis: best, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14 });
    const lib = [meta('mv:gwl', now - 1 * 36e5, 'black'), meta('mv:gol', now - 2 * 36e5, 'black'), meta('mv:gfl', now - 3 * 36e5, 'black', 'me')], o = {};
    o['cxRev:mv:gwl'] = data(wl); o['cxRev:mv:gol'] = data(ol); o['cxRev:mv:gfl'] = data(ol);
    // 6 sessions of 3 morning games: 2 won, then 1 lost
    for (let d = 0; d < 6; d++) for (let k = 0; k < 3; k++) { const key = `mv:s${d}${k}`, t = new Date(now - (d + 2) * 864e5); t.setHours(9, 10 * k, 0, 0); lib.push(meta(key, t.getTime(), k < 2 ? 'white' : 'black')); o['cxRev:' + key] = data(even); }
    chrome.storage.local.set(Object.assign(o, { chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false }, cxLib: lib }), r);
  }), [DEV, WIN_THEN_LOST, OPENING_LOST, EVEN, BEST, now]);

  /* ---------------- Progress: why you lose, to replay, when you play best */
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => !!document.querySelector('#pg-loss') && !!document.querySelector('#pg-when'), 20000), 'Progress: "Why you lose" and "When do you play best" are there');
  const loss = await an.evaluate(() => ({ t: document.querySelector('#pg-loss').innerText.replace(/\s+/g, ' '), rows: [...document.querySelectorAll('#pg-loss .lsrow')].map((x) => x.dataset.k) }));
  ok(/9 défaites sur 20 parties/.test(loss.t) && ['flag', 'wasted', 'opening', 'blunder'].every((k) => loss.rows.includes(k) || k === 'blunder') && loss.rows.includes('flag') && loss.rows.includes('wasted') && loss.rows.includes('opening'),
    'why you lose: one cause per loss (on time, winning position thrown away, opening…), in percentages', { rows: loss.rows, t: loss.t.slice(0, 200) });
  ok(/1 position\(s\) gagnante\(s\) à convertir · 0 à tenir/.test(loss.t) && !!(await an.$('#pg-cv [data-p="cv"]')), 'to replay against the engine: the unconverted winning position', loss.t.slice(-400));
  const when = await an.evaluate(() => document.querySelector('#pg-when').innerText.replace(/\s+/g, ' '));
  ok(/Matin \(6 h – 12 h\) \d+ %/.test(when) && /3e .*0 %/.test(when) && /fais une pause après 2 partie\(s\)/.test(when), 'when you play best: by time of day, by day, by rank; advised break after 2 games', when.slice(0, 400));
  await an.click('#pg-when [data-p="whlimit"]');
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => r(x.chessSettings.features.sessionTracker.sessionLimit === 2))), 4000) && /Pause après 2 partie\(s\) d'affilée/.test(await an.evaluate(() => document.querySelector('#pg-when').innerText)),
    '"Lock me after 2 games": set in the Studio, the card says so');
  // convert against the engine: 10 moves, the engine replies; giving up = the position comes back tomorrow
  await an.click('#pg-cv [data-p="cv"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && /garde l'avantage \(10 coups contre le moteur\)/.test(document.querySelector('#trainer .cxb-msg').textContent), 8000), 'convert: the position before your mistake, to play 10 moves against the engine', await an.evaluate(() => (document.querySelector('#trainer .cxb-msg') || {}).textContent));
  ok(/Tu étais à \+4\.0 avant Nc3/.test(await an.evaluate(() => document.querySelector('#trainer .trn-side .muted').textContent)), 'the card states the advantage you had (+4.0) and the move that threw it away');
  await an.click('#trainer .cxb .sq[data-s="d2"]'); await an.click('#trainer .cxb .sq[data-s="d3"]');
  ok(await until(an, () => /encore 9 coup/.test(document.querySelector('#trainer .cxb-msg').textContent), 30000), 'the engine replies, you have 9 moves left', await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent));
  await an.click('#trainer [data-b="giveup"]'); await an.waitForTimeout(300);
  const cv = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxCvDrill', (x) => r(Object.values(x.cxCvDrill || {})))));
  ok(cv.length === 1 && cv[0].b === 1 && cv[0].ok === 0, 'giving up: the position comes back tomorrow (card in box 1)', cv);
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);

  /* ---------------- failed puzzles: they come back in the positions of the day */
  await an.click('#pg-session [data-p="session"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length > 5, 15000), 'daily session: positions, position to replay and puzzles', await an.evaluate(() => document.querySelectorAll('#trainer .tdot').length));
  const dots = await an.evaluate(() => document.querySelectorAll('#trainer .tdot').length);
  // go to the first Lichess puzzle (the last 5) and see the solution: failed
  await an.click(`#trainer .tdot[data-i="${dots - 5}"]`); await an.waitForTimeout(250);
  await an.click('#trainer [data-b="sol"]'); await an.waitForTimeout(1500);
  const pz = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxPzSaved', 'cxDrill'], (x) => r({ saved: Object.keys(x.cxPzSaved || {}), card: (x.cxDrill || {})['pz:pz0'] }))));
  ok(pz.saved.includes('pz:pz0') && pz.card && pz.card.b === 1, 'failed puzzle: kept, with its card (it comes back tomorrow)', pz);
  await an.keyboard.press('Escape');
  ok(await until(an, () => /🧩 1 problème\(s\) raté\(s\)/.test(document.querySelector('#pg-drill').innerText), 8000), 'positions of the day: "🧩 1 failed puzzle"', await an.evaluate(() => document.querySelector('#pg-drill .upills').innerText.replace(/\s+/g, ' ')));
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxDrill', (x) => { const d = x.cxDrill; d['pz:pz0'].due = Date.now() - 1000; chrome.storage.local.set({ cxDrill: d }, r); })));
  await an.reload(); await until(an, () => !!document.querySelector('#pg-drill [data-p="drill"]'), 15000);
  await an.click('#pg-drill [data-p="drill"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden, 8000) && await an.evaluate(() => [...document.querySelectorAll('#trainer .tdot')].length >= 2), 'positions of the day session opened');
  const titles = []; const n2 = await an.evaluate(() => document.querySelectorAll('#trainer .tdot').length);
  for (let k = 0; k < n2; k++) { await an.click(`#trainer .tdot[data-i="${k}"]`); await an.waitForTimeout(120); titles.push(await an.evaluate(() => document.querySelector('#trainer .trn-title').textContent)); }
  ok(titles.some((t) => /Problème raté, à revoir/.test(t)), 'the failed puzzle comes back in the positions of the day', titles);
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);

  /* ---------------- HTML report, very discreet */
  const htmlBtn = await an.evaluate(() => { const b = document.querySelector('[data-p="html"]'); return b ? { t: b.textContent, cls: b.className, op: getComputedStyle(b).opacity } : null; });
  ok(htmlBtn && htmlBtn.t === 'html' && /tiny/.test(htmlBtn.cls) && +htmlBtn.op < 0.7, 'report: a tiny "html" button next to the .txt export', htmlBtn);
  const [dl] = await Promise.all([an.waitForEvent('download'), an.click('[data-p="html"]')]);
  const hp = path.join(os.tmpdir(), 'cts-' + Date.now() + '.html'); await dl.saveAs(hp); const html = fs.readFileSync(hp, 'utf8'); try { fs.unlinkSync(hp); } catch (e) { /* already gone */ }
  ok(/^<!doctype html>/.test(html) && /Bilan de LusoWall/.test(html) && /Pourquoi tu perds/.test(html) && /Quand joues-tu le mieux/.test(html) && !/<button/.test(html) && !/Ta séance du jour/.test(html) && /\.card\{/.test(html),
    'report: a standalone page (styles included), the overview without the training or the buttons', { size: html.length, name: dl.suggestedFilename() });

  /* ---------------- opening tree (Openings tab) */
  await an.evaluate(() => new Promise((r) => {
    const g = (mv, result, color) => ({ opening: 'x', color: color || 'w', result, timeClass: 'blitz', mv });
    const games = [g('e4 e5 Nf3 Nc6 Bc4', 'w'), g('e4 e5 Nf3 Nc6 Bc4', 'w'), g('e4 e5 Nf3 Nc6 Bb5', 'd'), g('e4 c5 Nf3 d6', 'l'), g('e4 c5 Nf3 d6', 'l'), g('e4 c5 Nf3 Nc6', 'l'), g('d4 d5 c4', 'w'), g('d4 Nf6 c4', 'w'), g('e4 e5', 'w', 'b'), g('d4 d5', 'l', 'b')];
    chrome.storage.local.set({ chessOpeningsCache: { key: 'chesscom:lusowall', t: Date.now(), games, elo: 1200 } }, r);
  }));
  await an.reload(); await an.click('.tab[data-tab="open"]');
  ok(await until(an, () => document.querySelectorAll('#o-tree .trtab tr[data-m]').length === 2, 8000), 'tree: first 2 moves with White (1.e4, 1.d4)', await an.evaluate(() => [...document.querySelectorAll('#o-tree .trtab tr[data-m]')].map((t) => t.innerText.replace(/\s+/g, ' '))));
  const e4 = await an.evaluate(() => document.querySelector('#o-tree tr[data-m="e4"]').innerText.replace(/\s+/g, ' '));
  ok(/1\.e4 ★ ton coup 6 42 %/.test(e4) && /📖/.test(e4), '1.e4: your usual move, 6 games, your score 42% (2 wins, 1 draw, 3 losses), book move', e4);
  await an.click('#o-tree tr[data-m="e4"]'); await an.waitForTimeout(150);
  const after = await an.evaluate(() => ({ head: document.querySelector('#o-tree .trmoves > b').textContent, rows: [...document.querySelectorAll('#o-tree .trtab tr[data-m]')].map((t) => t.dataset.m + (t.classList.contains('hurt') ? '!' : '')), path: document.querySelector('#o-tree .trpath').innerText.replace(/\s+/g, ' ') }));
  ok(/Ce que jouent tes adversaires/.test(after.head) && after.rows.join() === 'e5,c5!' && /Départ › 1\.e4/.test(after.path), 'after 1.e4: your opponents\' replies; 1…c5 "troubles you" (0% over 3 games)', after);
  ok(/1\.e4 c5 : 0 % sur 3 parties/.test(await an.evaluate(() => [...document.querySelectorAll('#o-tree .trsur')].map((x) => x.innerText).join(' '))), 'the opponent moves that trouble you: 1.e4 c5');
  await an.click('#o-tree .tree .seg [data-tc="b"]'); await an.waitForTimeout(150);
  ok(await an.evaluate(() => /Ce que jouent tes adversaires/.test(document.querySelector('#o-tree .trmoves > b').textContent) && document.querySelectorAll('#o-tree .trtab tr[data-m]').length === 2), "with Black: your opponents' first moves");
  await an.screenshot({ path: path.join(OUT, 'v221-tree.png') });

  /* ---------------- several accounts: profile, update (both APIs), filters */
  await an.click('#p-edit'); // v2.24: the profile is folded onto one line when the username is known
  await an.fill('#pa-user', 'Other_LI'); await an.selectOption('#pa-plat', 'lichess'); await an.click('#pa-add');
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessAnalysisProfile', (x) => r((x.chessAnalysisProfile.accounts || []).some((a) => a.platform === 'lichess' && a.username === 'Other_LI')))), 5000), 'other account kept in the profile (Lichess · Other_LI)');
  const accTxt = await an.evaluate(() => document.getElementById('p-accts').innerText.replace(/\s+/g, ' '));
  ok(/Lichess · Other_LI/.test(accTxt), "the profile's card shows it", accTxt.slice(0, 160));
  await an.click('.tab[data-tab="ana"]'); await an.fill('#a-n', '3');
  ok(await until(an, () => /Sur tes 5 dernières parties/.test(document.getElementById('a-preview').textContent), 15000), 'update: the games of both accounts (3 chess.com + 2 Lichess)', await an.evaluate(() => document.getElementById('a-preview').innerText.replace(/\s+/g, ' ')));
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => chrome.storage.local.get('cxRev:' + x.cxLib[0].key, (d) => { const e = Object.assign({}, x.cxLib[0], { key: 'li:liGame01', mh: 'z', players: { w: { name: 'advli', rating: 1500 }, b: { name: 'Other_LI', rating: 1520 } }, me: 'b', at: Date.now() }); chrome.storage.local.set({ cxLib: [e].concat(x.cxLib), 'cxRev:li:liGame01': d['cxRev:' + x.cxLib[0].key] }, r); }))));
  await an.click('.tab[data-tab="revues"]');
  ok(await until(an, () => [...document.querySelectorAll('#tab-revues [data-hf="a"]')].length === 3, 6000), 'history: "Account" filter (all, ♟ lusowall, ♞ other_li)');
  await an.click('#tab-revues [data-hf="a"][data-v="lichess:other_li"]'); await an.waitForTimeout(200);
  ok(await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length === 1), 'history filtered on the Lichess account: 1 game');
  await an.click('#tab-revues [data-hf="a"][data-v="all"]');
  await an.click('.tab[data-tab="prog"]');
  ok(await until(an, () => [...document.querySelectorAll('[data-pf="acct"]')].length === 3, 15000), 'Progress: "Account" filter too');
  await an.click('[data-pf="acct"][data-v="lichess:other_li"]');
  ok(await until(an, () => /Bilan de tes 1 dernières parties|tes 1 dernières parties/.test((document.getElementById('pg-scope') || {}).textContent || ''), 15000), 'Progress on the Lichess account: its only game', await an.evaluate(() => (document.getElementById('pg-scope') || {}).textContent));
  await an.click('[data-pf="acct"][data-v="all"]');

  /* ---------------- break after N games in a row (set to 2 above): on the site */
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings); s.features.sessionTracker.enabled = true; chrome.storage.local.set({ chessSettings: s, chessDaily: null }, r); })));
  const gp = await ctx.newPage(); watch(gp, 'game');
  for (const g of ['777', '778']) {
    await gp.goto('https://www.chess.com/game/live/' + g); await gp.waitForTimeout(5500);
    await gp.evaluate(() => { const d = document.createElement('div'); d.className = 'game-over-modal-shell-content'; d.style.cssText = 'display:block;width:400px;height:200px'; d.textContent = 'Vous avez gagné !'; document.body.appendChild(d); });
    await gp.waitForTimeout(1500);
  }
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessTiltBlock', (x) => r(!!x.chessTiltBlock && x.chessTiltBlock.why === 'session' && x.chessTiltBlock.n === 2))), 8000), '2 games in a row (even won): break, as requested');
  // v2.27: the game page stays visible, the pause banner says why (on hover); the "play online" page is covered
  ok(await until(gp, () => { const p = document.getElementById('cx-tilt-pill'); return !!p && /2 parties d'affilée/.test(p.shadowRoot.querySelector('.p').title) && !document.getElementById('cx-tilt-block'); }, 5000), 'the game page stays visible; the pause banner says "2 games in a row"');
  await gp.goto('https://www.chess.com/play/online');
  ok(await until(gp, () => !!document.getElementById('cx-tilt-block') && /2 parties d'affilée/.test(document.getElementById('cx-tilt-block').shadowRoot.textContent), 6000), 'play online: the countdown says "2 games in a row"');
  await gp.screenshot({ path: path.join(OUT, 'v221-session.png') });
  const op = await ctx.newPage(); watch(op, 'studio');
  await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(800);
  ok(await op.evaluate(() => document.getElementById('fSessLim').value === '2'), 'Studio › Tools: "Also pause after 2 games in a row"');

  ok(errs.length === 0, 'no page error', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
