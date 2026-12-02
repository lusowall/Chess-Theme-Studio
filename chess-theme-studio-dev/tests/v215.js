// v2.15: "My reviews" (folders, rename, drag and drop, overview of all the games), group analysis that reuses the reviews,
// free exploration + arrows + visible missed move, local review depth, Lichess / chess.com counters, theme of the small home
// boards, "Review" button in local mode, "When it captures", recommended and hub default settings.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright'); const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const LG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
const SANS = LG.moves.split(' ');
const pgnOf = (sans, w, b, res) => `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${res}"]\n\n${sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s).join(' ')} ${res}`;
const GAME_B = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6'];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const GAME_PAGE = `<!doctype html><html><body><div class="player-tagline" style="width:300px;height:30px"><div class="cc-user-username-component">ali8-10</div><div class="rating-score-rating">747</div></div><wc-chess-board style="display:block;width:400px;height:400px"></wc-chess-board><div class="player-tagline" style="width:300px;height:30px"><div class="cc-user-username-component">LusoWall</div><div class="rating-score-rating">794</div></div>
<div class="game-over-modal-shell-content" style="display:flex;flex-direction:column;width:400px"><div>Vous avez gagné !</div><div class="game-over-buttons"><a class="cc-button-component" href="/analysis/game/live/777?tab=review" style="display:grid;width:368px;height:56px"><span>Bilan</span></a></div></div>
<div class="moves">${['e4', 'e5', 'Nf3', 'Nc6'].map((m) => `<div class="node">${m}</div>`).join('')}</div></body></html>`;
const HOME = `<!doctype html><html><body><div class="game-preview-lazy-component recommended-activity-board-preview" style="position:relative;width:240px;height:240px">
<img class="game-preview-lazy-board" src="https://assets-themes.chess.com/image/my2xa/200.png" style="width:240px;height:240px">
<img class="game-preview-lazy-piece" src="https://assets-themes.chess.com/image/ejgfv/150/bp.png" style="position:absolute;bottom:75%;left:75%;width:30px;height:30px">
<img class="game-preview-lazy-piece" src="https://assets-themes.chess.com/image/ejgfv/150/wk.png" style="position:absolute;bottom:0;left:50%;width:30px;height:30px"></div></body></html>`;
const LI_IMPORTED = '<!doctype html><body><div class="game__meta__players"><div class="player">LusoWall</div><div class="player">ali8-10</div></div><form class="future-game-analysis" action="/game/Imp12345/request-analysis" method="post"><button type="submit">Request a computer analysis</button></form></body>';
const LI_OWN = '<!doctype html><body data-user="lusowall"><div class="game__meta__players"><a class="user-link" href="/@/LusoWall">LusoWall</a><a class="user-link" href="/@/someone">someone</a></div><form class="future-game-analysis" action="/game/Own12345/request-analysis" method="post"><button type="submit">Request a computer analysis</button></form></body>';
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(250); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 900 });
  await ctx.route('https://www.chess.com/**', (r) => { const u = r.request().url(); r.fulfill({ status: 200, contentType: 'text/html', body: /\/home$/.test(u) ? HOME : GAME_PAGE }); });
  await ctx.route('https://assets-themes.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route('https://lichess.org/**', (r) => { const u = r.request().url(); r.fulfill({ status: 200, contentType: 'text/html', body: /Own12345/.test(u) ? LI_OWN : LI_IMPORTED }); });
  const archive = { url: 'https://www.chess.com/game/live/186394337882', pgn: pgnOf(SANS, 'LusoWall', 'ali8-10', '1-0'), time_class: 'blitz', rules: 'chess', end_time: 1793600000, eco: 'https://www.chess.com/openings/Queens-Pawn-Opening-Accelerated-London-System-2...e6-3.e3', white: { username: 'LusoWall', rating: 794, result: 'win' }, black: { username: 'ali8-10', rating: 747, result: 'checkmated' } };
  const other = { url: 'https://www.chess.com/game/live/186400000001', pgn: pgnOf(GAME_B, 'LusoWall', 'opp-x', '1-0'), time_class: 'blitz', rules: 'chess', end_time: 1793700000, eco: 'https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-Fried-Liver-Attack', white: { username: 'LusoWall', rating: 800, result: 'win' }, black: { username: 'opp-x', rating: 790, result: 'resigned' } };
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url(), cors = { 'access-control-allow-origin': '*' }, j = (b) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
    if (/\/games\/archives$/.test(u)) return j({ archives: ['https://api.chess.com/pub/player/lusowall/games/2026/11'] });
    if (/\/games\/2026\/11$/.test(u)) return j({ games: [archive, other] });
    return j({});
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const o = await ctx.newPage(); watch(o, 'options');
  await o.goto(`chrome-extension://${id}/options/options.html`); await o.waitForTimeout(500);
  // French profile; a review from before v2.15 (old cxReviews format) to test the migration
  await o.evaluate(([lg]) => new Promise((r) => {
    const n = lg.moves.split(' ').length, ev = CXReview.evalsFromLichess(lg.analysis, n), sans = lg.moves.split(' ');
    const base = { key: 'li:UgIXtZYh', id: 'UgIXtZYh', local: false, at: Date.now() - 3 * 864e5, me: 'w', players: { w: { name: 'LusoWall', rating: 794 }, b: { name: 'ali8-10', rating: 747 } }, opening: 'London', winner: 'white', status: 'mate', result: '', sans, evals: ev, bestUcis: CXReview.bestFromLichess(lg.analysis, n), vars: null, bookPly: lg.opening.ply, eng: {}, acc: { w: 54.7, b: 47.2 } };
    const del = Object.assign({}, base, { key: 'test:del', at: Date.now() - 5 * 864e5, sans: sans.slice(0, 40), evals: ev.slice(0, 41), acc: { w: 40, b: 60 } });
    chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxReviews: [base, del] }, r);
  }), [LG]);
  await o.reload(); await o.waitForTimeout(900);

  // ---------------- settings: recommended, hub defaults, "When it captures", local depth, Lichess counter
  const opt = await o.evaluate(() => {
    const rec = (sel) => { const el = document.querySelector(sel); const box = el && (el.closest('label') || el); return !!(box && box.querySelector('.rec')); };
    return {
      rec: ['#hubEnabled', '#hubRating', '#rvEngine', '#rvClose', '#fSession', '#fTilt', 'input[name=lmode][value=below]', '#hubPresets input[data-id="chesscard"]', '#hubPresets input[data-id="openingtree"]'].filter((s) => !rec(s)),
      hubRating: document.getElementById('hubRating').checked,
      presets: ['chesscard', 'discord'].map((k) => document.querySelector(`#hubPresets input[data-id="${k}"]`).checked),
      discord: !!document.querySelector('#hubPresets input[data-id="discord"]'),
      ppHead: [...document.querySelectorAll('#ppTable .h')].map((h) => h.textContent).join('|'), kingCap: document.getElementById('pp-k-capture').disabled,
      depth: document.getElementById('rvDepth').value
    };
  });
  ok(!opt.rec.length, '"Recommended" badges on the advised settings', opt.rec);
  ok(opt.hubRating && opt.presets.every(Boolean) && opt.discord, 'hub: Elo card, ChessCard and Discord on by default', opt);
  ok(/Quand elle prend/.test(opt.ppHead) && !opt.kingCap, 'per-piece animations: "When it captures" (the king too)', opt.ppHead);
  ok(opt.depth === '14', 'local review depth: 14 by default', opt.depth);
  await o.click('.nav[data-tab="tab-abtn"]'); await o.waitForTimeout(200);
  await o.selectOption('#rvDepth', '10'); await o.waitForTimeout(400);
  ok(await o.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => r(x.chessSettings && x.chessSettings.features.autoLichessAnalysis.review.localDepth)))) === 10, 'chosen depth: applied right away');
  // Lichess counter: 2 imported analyses today (2 points each) + 1 of your game yesterday (1 point)
  await o.evaluate(() => new Promise((r) => { const now = Date.now(); chrome.storage.local.set({ chessLichessLog: [{ id: 'aaaaaaaa', t: now - 6e4, c: 2 }, { id: 'bbbbbbbb', t: now - 12e4, c: 2 }, { id: 'cccccccc', t: now - 864e5, c: 1 }] }, r); }));
  await o.waitForTimeout(500);
  const lq = await o.evaluate(() => ({ day: document.getElementById('lqDay').textContent, wk: document.getElementById('lqWk').textContent, next: document.getElementById('lqNext').textContent }));
  ok(lq.day === '4/40' && lq.wk === '5/200' && /remise à zéro à \d/.test(lq.next), 'Lichess counter: points of the day (UTC), 8-day week, reset time', lq);
  await o.click('#lqReset'); await o.waitForTimeout(300);

  // ---------------- "My reviews" (Analysis page): migration, overview, folders, rename, move, delete
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#revues`);
  ok(await until(an, () => document.querySelectorAll('#tab-revues .lrow').length === 2 && !!document.querySelector('#tab-revues .hfilters') && !document.querySelector('.libsum'), 8000), 'old reviews taken over in the history (filters, without the overview above)');
  const mig = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxReviews', 'cxLib'], (x) => r({ old: x.cxReviews === undefined, n: (x.cxLib || []).length, sum: !!((x.cxLib || [])[0] || {}).sum }))));
  ok(mig.old && mig.n === 2 && mig.sum, 'migration: old storage replaced, overview per category computed once', mig);
  an.once('dialog', (d) => d.accept('Tournoi')); await an.click('[data-fa="new"]'); await an.waitForTimeout(400);
  ok(await an.evaluate(() => [...document.querySelectorAll('.fchip')].some((c) => /Tournoi/.test(c.textContent) && c.classList.contains('on')) && !!document.querySelector('#tab-revues .empty')), 'new folder created and opened (empty)');
  await an.click('[data-f="all"]'); await an.waitForTimeout(200);
  const fid = await an.evaluate(() => (document.querySelector('.fchip[data-f^="f"]') || {}).dataset.f);
  await an.selectOption('.lrow[data-k="li:UgIXtZYh"] .lmv', fid); await an.waitForTimeout(400);
  ok(await an.evaluate((f) => /\b1\b/.test(document.querySelector(`.fchip[data-f="${f}"] .fn`).textContent), fid), 'game filed in the folder ("File in…" menu)');
  await an.click('.lrow[data-k="li:UgIXtZYh"] [data-a="ren"]'); await an.fill('.lren', 'Ma belle partie'); await an.press('.lren', 'Enter'); await an.waitForTimeout(400);
  ok(await an.evaluate(() => document.querySelector('.lrow[data-k="li:UgIXtZYh"] .lt').textContent === 'Ma belle partie'), 'game renamed');
  an.once('dialog', (d) => d.accept('Blitz')); await an.click('[data-fa="new"]'); await an.waitForTimeout(300); await an.click('[data-f="all"]'); await an.waitForTimeout(200);
  const fid2 = await an.evaluate(() => [...document.querySelectorAll('.fchip[data-f^="f"]')].find((c) => /Blitz/.test(c.textContent)).dataset.f);
  // native drag and drop cannot be simulated headless (no event fires): same events, created in the page
  await an.evaluate((f) => {
    const dt = new DataTransfer(), row = document.querySelector('.lrow[data-k="test:del"] .lmain'), chip = document.querySelector(`.fchip[data-f="${f}"]`);
    row.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    chip.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    chip.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, fid2);
  await an.waitForTimeout(500);
  ok(await an.evaluate((f) => /\b1\b/.test(document.querySelector(`.fchip[data-f="${f}"] .fn`).textContent), fid2), 'drag and drop a game onto a folder');
  await an.click(`.fchip[data-f="${fid}"]`); await an.waitForTimeout(300);
  ok(await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length === 1 && /^1 parties$/.test(document.getElementById('h-count').textContent)), 'the counter follows the chosen folder');
  await an.click('[data-f="all"]'); await an.fill('#lib-q', 'zzzz'); await an.waitForTimeout(300);
  ok(await an.evaluate(() => !document.querySelectorAll('#tab-revues .lrow').length && !!document.querySelector('#tab-revues .empty')), 'search without results');
  await an.fill('#lib-q', ''); await an.waitForTimeout(200);
  an.once('dialog', (d) => d.accept()); await an.click('.lrow[data-k="test:del"] [data-a="del"]'); await an.waitForTimeout(500);
  ok(await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length === 1), 'review deleted');
  await an.screenshot({ path: path.join(OUT, 'v215-library.png'), fullPage: true });

  // ---------------- game analysis = history update: the earlier review (without depth) is redone, its name and folder kept
  await an.click('.tab[data-tab="ana"]'); await an.fill('#a-n', '2'); await an.selectOption('#a-depth', '10');
  await an.click('#a-go');
  ok(await until(an, () => !!document.querySelector('#a-result .updone'), 240000), 'history updated');
  const up = await an.evaluate(() => document.querySelector('#a-result .upills').textContent);
  const lib2 = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r((x.cxLib || []).map((e) => ({ k: e.key, src: e.src, d: e.depth, tc: e.tc, title: e.title, folder: !!e.folder, local: e.local }))))));
  const redo = lib2.find((e) => e.k === 'li:UgIXtZYh'), added = lib2.find((e) => e.k === 'cc:live/186400000001');
  ok(/1 nouvelle/.test(up) && /1 refaite/.test(up) && lib2.length === 2 && redo && redo.d === 10 && redo.local && redo.title === 'Ma belle partie' && redo.folder && redo.tc === 'blitz' && added && added.src === 'bulk' && added.d === 10 && added.tc === 'blitz', 'review too shallow redone (name and folder kept), new game filed with its time control', { up, lib2 });
  await an.screenshot({ path: path.join(OUT, 'v215-bulk.png'), fullPage: true });

  // ---------------- review: free exploration, arrows, missed move
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('li:UgIXtZYh')}&o=w`);
  // v2.26: game analysed in the background, never opened: the review offers the blind analysis; here we go straight to the analysis
  if (await until(rv, () => !document.getElementById('blindAsk').hidden, 4000)) await rv.click('#blindAsk [data-bl="skip"]');
  ok(await until(rv, () => !document.getElementById('summaryPane').hidden && document.getElementById('wait').hidden, 8000), 'review reopened from the library, without computation');
  // the earlier review (without the "same search" computation) is brought up to date: wait for the end so as not to click during a redraw
  ok(await until(rv, () => /coups clés vérifiés à \d+$/.test(document.getElementById('engStatus').textContent), 240000), 'saved review brought up to date by the local engine');
  await rv.click('.tabb[data-tab="moves"]'); await rv.keyboard.press('Home'); await rv.waitForTimeout(200);
  await rv.click('#board .sq[data-s="d2"]'); await rv.click('#board .sq[data-s="d4"]'); await rv.waitForTimeout(300);
  ok(await rv.evaluate(() => !document.querySelector('.xline') && document.querySelector('#movelist .mv.on') && document.querySelector('#movelist .mv.on').dataset.p === '1'), "playing the game's move: simply moves forward in the game");
  await rv.click('#board .sq[data-s="g8"]'); await rv.click('#board .sq[data-s="f6"]');
  ok(await until(rv, () => !!document.querySelector('.xline') && /très bien|meilleur|bon|imprécision|erreur|gaffe/i.test(document.getElementById('comment').textContent), 30000), 'playing another move: exploration, move judged by the engine', await rv.evaluate(() => document.getElementById('comment').innerText.replace(/\s+/g, ' ').slice(0, 120)));
  const sqc = async (s) => { const b = await rv.locator(`#board .sq[data-s="${s}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [e2, e4, f3] = [await sqc('e2'), await sqc('e4'), await sqc('f3')];
  await rv.mouse.move(...e2); await rv.mouse.down({ button: 'right' }); await rv.mouse.move(...e4, { steps: 5 }); await rv.mouse.up({ button: 'right' });
  await rv.mouse.move(...f3); await rv.mouse.down({ button: 'right' }); await rv.mouse.up({ button: 'right' }); await rv.waitForTimeout(150);
  ok(await rv.evaluate(() => document.querySelectorAll('#board svg.draw line').length === 1 && document.querySelectorAll('#board svg.draw circle').length === 1), 'right click: an arrow and a circle');
  await rv.mouse.move(...f3); await rv.mouse.down(); await rv.mouse.up(); await rv.waitForTimeout(150);
  ok(await rv.evaluate(() => !document.querySelector('#board svg.draw line, #board svg.draw circle')), 'left click: drawings erased');
  await rv.keyboard.press('ArrowLeft'); await rv.keyboard.press('ArrowLeft'); await rv.waitForTimeout(250);
  ok(await rv.evaluate(() => !document.querySelector('.xline')), '←: back to the game');
  // missed move in "Replay my mistakes": play a legal king move (almost never the right one), retry if by chance it was right
  await rv.click('.tabb[data-tab="summary"]'); await rv.click('#btn-practice'); await rv.waitForTimeout(300);
  let wrong = false;
  for (let k = 0; k < 6 && !wrong; k++) {
    const mv = await rv.evaluate((k) => {
      const map = {}; Object.keys(CX_DEFAULT_PIECES).forEach((p) => { map[CX_DEFAULT_PIECES[p]] = p; });
      const rows = []; for (let r = 8; r >= 1; r--) { let row = '', e = 0; for (const f of 'abcdefgh') { const pc = document.querySelector(`#board .sq[data-s="${f}${r}"] .pc:not(.wpc)`), u = pc && pc.style.backgroundImage.slice(5, -2), key = u && map[u]; if (!key) { e++; continue; } if (e) { row += e; e = 0; } row += key[0] === 'w' ? key[1] : key[1].toLowerCase(); } rows.push(row + (e || '')); }
      const c = new ChessLib.Chess(rows.join('/') + ' w - - 0 1'), all = c.moves({ verbose: true }), kings = all.filter((m) => m.piece === 'k' && !m.captured), pool = kings.length ? kings : all.filter((m) => !m.captured);
      const m = pool[k % pool.length]; return m ? [m.from, m.to] : null;
    }, k);
    if (!mv) break;
    await rv.click(`#board .sq[data-s="${mv[0]}"]`); await rv.click(`#board .sq[data-s="${mv[1]}"]`);
    wrong = await until(rv, () => !!document.querySelector('#board .bd.wrong .xbad') && document.getElementById('comment').classList.contains('ko'), 15000);
    if (!wrong) { await rv.click('[data-act="quit"]').catch(() => {}); await rv.click('.tabb[data-tab="summary"]'); await rv.click('#btn-practice'); await rv.waitForTimeout(300); }
  }
  ok(wrong, 'missed move: red cross, the board shakes, the message turns red');
  await rv.screenshot({ path: path.join(OUT, 'v215-wrong.png') });

  // ---------------- chess.com: "🔬 Review" button in local mode (no Lichess counter), theme of the small home boards
  await o.bringToFront();
  await o.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => {
    const s = CX.migrate(x.chessSettings); const a = s.features.autoLichessAnalysis;
    a.enabled = true; a.method = 'local'; a.mode = 'below'; a.lichessQuota.enabled = true; a.lichessQuota.showCount = true;
    s.theme.board.mode = 'colors'; s.theme.board.lightSquareColor = '#ff0000'; s.theme.board.darkSquareColor = '#00ff00';
    s.theme.pieces.bP = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
    chrome.storage.local.set({ chessSettings: s }, r);
  })));
  const cc = await ctx.newPage(); watch(cc, 'chess.com');
  await cc.goto('https://www.chess.com/game/live/777'); await cc.waitForTimeout(2500);
  const lbl = await cc.evaluate(() => { const b = document.querySelector('[data-cx-lichess]'); return b ? b.textContent.trim() : null; });
  ok(lbl && /🔬 Revue/.test(lbl) && !/Lichess|\/40/.test(lbl), 'local mode: the button says "🔬 Review", without the Lichess counter', lbl);
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(1500);
  const home = await cc.evaluate(() => ({ board: getComputedStyle(document.querySelector('img.game-preview-lazy-board')).content, bp: getComputedStyle(document.querySelector('img.game-preview-lazy-piece[src$="/bp.png"]')).content, wk: getComputedStyle(document.querySelector('img.game-preview-lazy-piece[src$="/wk.png"]')).content }));
  ok(/data:image\/svg\+xml/.test(home.board) && /data:image\/png/.test(home.bp) && !/data:/.test(home.wk), "chess.com home: small board and pieces in the theme (piece without a custom image: the site's one)", { board: home.board.slice(0, 40), bp: home.bp.slice(0, 40), wk: home.wk.slice(0, 40) });

  // ---------------- Lichess counter: imported game = 2 points, your game = 1
  const li = await ctx.newPage(); watch(li, 'lichess');
  await li.goto('https://lichess.org/game/Imp12345'); await li.waitForTimeout(1200); await li.click('form button').catch(() => {}); await li.waitForTimeout(800);
  await li.goto('https://lichess.org/game/Own12345'); await li.waitForTimeout(1200); await li.click('form button').catch(() => {}); await li.waitForTimeout(800);
  const log = await o.evaluate(() => new Promise((r) => chrome.storage.local.get('chessLichessLog', (x) => r((x.chessLichessLog || []).map((e) => e.id + ':' + e.c)))));
  ok(log.includes('Imp12345:2') && log.includes('Own12345:1'), 'Lichess: an imported game counts double, your own game single', log);

  // ---------------- chess.com Game Review: reopening the Game Review of a game reviewed on another day does not count
  await o.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessQuota: { date: CX.localDay(), ids: [] }, chessReviewSeen: { 555: CX.localDay(Date.now() - 864e5) } }, r)));
  await cc.goto('https://www.chess.com/analysis/game/live/555?tab=review'); await cc.waitForTimeout(1500);
  await cc.goto('https://www.chess.com/analysis/game/live/556?tab=review'); await cc.waitForTimeout(1500);
  const q = await o.evaluate(() => new Promise((r) => chrome.storage.local.get('chessQuota', (x) => r(x.chessQuota.ids))));
  ok(!q.includes('555') && q.includes('556'), 'chess.com Game Review: a game already reviewed on another day does not count again', q);

  ok(errs.length === 0, 'no page error', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
