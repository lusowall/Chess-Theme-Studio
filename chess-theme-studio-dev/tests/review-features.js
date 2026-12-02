// What's new in the review: retry, explain, replay my mistakes, autoplay, history, 100% local method.
// Lichess is simulated with the real recorded answer for game UgIXtZYh (fixtures).
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright'); const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const LG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
const moves = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'];
const page = `<!doctype html><html><body><div class="player-tagline" style="width:300px;height:30px"><div class="cc-user-username-component">ali8-10</div><div class="rating-score-rating">747</div></div><wc-chess-board style="display:block;width:400px;height:400px"></wc-chess-board><div class="player-tagline" style="width:300px;height:30px"><div class="cc-user-username-component">LusoWall</div><div class="rating-score-rating">794</div></div>
<div class="game-over-modal-shell-content" style="display:flex;flex-direction:column;width:400px"><div>Vous avez gagné !</div><div class="game-over-buttons"><a class="cc-button-component" href="/analysis/game/live/123?tab=review" style="display:grid;width:368px;height:56px"><span>Bilan</span></a></div></div>
<div class="eco-opening-component"><a class="cc-icon-button-component" href="/openings/Ruy-Lopez-Opening-Morphy-Defense-4.Ba4-Nf6"></a></div>
<div class="moves">${moves.map((m) => `<div class="node">${m}</div>`).join('')}</div></body></html>`;
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const ctx = await launch(EXT, { width: 1488, height: 812 });
  let exports = 0, imports = 0;
  await ctx.route('https://lichess.org/game/export/UgIXtZYh*', (r) => { exports++; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(LG) }); });
  await ctx.route('https://lichess.org/api/import', (r) => { imports++; r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"UgIXtZYh","url":"https://lichess.org/game/UgIXtZYh"}' }); });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: page }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const o = await ctx.newPage(); await o.goto(`chrome-extension://${id}/options/options.html`); await o.waitForTimeout(500);
  await o.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr' }, chessWelcomeSeen: true }, r)));
  const errs = [];
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg)) return true; await pg.waitForTimeout(250); } return false; };
  const URL0 = `chrome-extension://${id}/review/review.html?id=UgIXtZYh&o=w&wn=LusoWall&wr=794&bn=ali8-10&br=747`;
  await p.goto(URL0);
  ok(await until(p, () => !document.getElementById('summaryPane').hidden, 20000), 'review displayed');
  const prac = await p.evaluate(() => { const b = document.getElementById('btn-practice'); return { hidden: b.hidden, text: b.textContent }; });
  ok(!prac.hidden && /Rejouer mes erreurs \(\d+\)/.test(prac.text), '"Replay my mistakes" button with the number of mistakes', prac.text);

  // ---- explaining 7.Nbd2 (blunder)
  const ply = 12, best = LG.analysis[ply].best; // 7.Nbd2, move 13 of the list
  await p.evaluate(() => document.querySelector('#movelist .mv[data-p="13"]').click());
  ok(await p.evaluate(() => !!document.querySelector('#comment [data-act="retry"]') && !!document.querySelector('#comment [data-act="explain"]')), 'Retry and Explain buttons on a mistake');
  await p.click('#comment [data-act="explain"]');
  ok(await until(p, () => !document.getElementById('explain').hidden && !!document.querySelector('#explain .exv'), 30000), 'explanation computed');
  const ex = await p.evaluate(() => ({ verdict: document.querySelector('#explain .exv').textContent, lines: [...document.querySelectorAll('#explain .exl')].map((l) => l.textContent.replace(/\s+/g, ' ').trim().slice(0, 80)) }));
  ok(/matériel|mat/.test(ex.verdict) && ex.lines.length === 2, 'verdict + best line + line after the played move', ex);
  const fen0 = await p.evaluate(() => document.getElementById('board').innerHTML.length);
  await p.click('#explain .mvx[data-pv="r:1"]');
  const pv = await p.evaluate(() => ({ on: !!document.querySelector('#explain .mvx.on'), changed: document.getElementById('board').innerHTML.length }));
  ok(pv.on, 'click on a move of the variation: preview on the board');
  await p.keyboard.press('Escape');
  ok(await p.evaluate(() => !document.querySelector('#board .tint[style*="5c8bb0"]')), 'Esc: back to the game position');

  // ---- retry: the game's move, a bad move, then the best one by drag and drop
  await p.click('#comment [data-act="retry"]');
  ok(await p.evaluate(() => !!document.querySelector('#board .bd.play') && /trouve mieux que Nbd2/.test(document.getElementById('comment').textContent)), 'Retry mode: playable board, instruction displayed');
  const clickSq = async (s) => { const b = await p.locator(`#board .sq[data-s="${s}"]`).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(120); };
  await clickSq('b1'); ok(await p.evaluate(() => document.querySelectorAll('#board .sq.tgt, #board .sq.cap').length > 0), 'piece selected: possible squares displayed');
  await clickSq('d2'); ok(/coup de la partie/.test(await p.evaluate(() => document.getElementById('comment').textContent)), "replaying the game's move is refused");
  await clickSq('a2'); await clickSq('a3');
  ok(await until(p, () => /perd environ \d+ %/.test(document.getElementById('comment').textContent), 30000), 'a weak move is judged by the engine (loss in %)', await p.evaluate(() => document.querySelector('#comment .s').textContent));
  const a = await p.locator(`#board .sq[data-s="${best.slice(0, 2)}"]`).boundingBox(), b2 = await p.locator(`#board .sq[data-s="${best.slice(2, 4)}"]`).boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 + 10, { steps: 4 }); await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(300);
  ok(/Bien vu/.test(await p.evaluate(() => document.getElementById('comment').textContent)), `drag and drop of the best move (${best}): success`);
  await p.click('#comment [data-act="quit"]');
  // the board stays playable (free exploration since v2.15): check that "retry" mode is exited
  ok(await p.evaluate(() => !document.getElementById('comment').classList.contains('try') && document.querySelector('#movelist .mv.on').dataset.p === '13'), "Quit: back to the game's move");

  // ---- replay my mistakes: solution, then next mistake
  await p.click('.tabb[data-tab="summary"]'); await p.click('#btn-practice');
  ok(/Erreur 1\/\d+/.test(await p.evaluate(() => document.getElementById('comment').textContent)), 'training: mistake 1/N');
  await p.click('#comment [data-act="sol"]');
  ok(await p.evaluate(() => /La solution/.test(document.getElementById('comment').textContent) && !!document.querySelector('#comment [data-act="next"]')), 'solution displayed, "Next mistake" button');
  await p.click('#comment [data-act="next"]');
  ok(/Erreur 2\/\d+/.test(await p.evaluate(() => document.getElementById('comment').textContent)), 'next mistake: 2/N');
  await p.keyboard.press('Escape');

  // ---- autoplay (without stopping on key moves: this test checks that it moves forward, then stops on the second click)
  await p.bringToFront(); await p.evaluate(() => localStorage.setItem('cxAutoStop', '[]')); await p.reload();
  await (async () => { for (let i = 0; i < 40; i++) { if (await p.evaluate(() => !!document.querySelector('#movelist .mv[data-p="1"]')).catch(() => false)) return; await p.waitForTimeout(250); } })();
  await p.evaluate(() => document.querySelector('#movelist .mv[data-p="1"]').click());
  await p.click('#c-play'); await p.waitForTimeout(5500);
  await p.click('#c-play'); const c1 = await p.evaluate(() => +document.querySelector('#movelist .mv.on').dataset.p); await p.waitForTimeout(1600);
  const c2 = await p.evaluate(() => +document.querySelector('#movelist .mv.on').dataset.p);
  ok(c1 >= 3 && c2 === c1, 'autoplay: moves forward by itself, stops on the second click', { c1, c2 });

  // ---- history: instant reopening, list, deletion
  ok(await until(p, () => /coups clés vérifiés à \d+$/.test(document.getElementById('engStatus').textContent), 120000), 'local engine finished (review saved)');
  const e0 = exports; const t0 = Date.now(); await p.goto(URL0);
  ok(await until(p, () => !document.getElementById('summaryPane').hidden, 8000) && exports === e0, 'reopening: from the history, without asking Lichess again', { ms: Date.now() - t0, exports: exports - e0 });
  await p.click('#btn-history'); await p.waitForTimeout(300);
  const rows = await p.evaluate(() => [...document.querySelectorAll('#history .hrow')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
  ok(rows.length === 1 && /LusoWall – ali8-10/.test(rows[0]), 'history: the review is listed with the usernames', rows);
  await p.screenshot({ path: path.join(OUT, 'features-history.png') });
  // ---- 100% local method from the fake chess.com
  await o.bringToFront(); await o.reload(); await o.waitForTimeout(700);
  await o.click('.nav[data-tab="tab-abtn"]'); await o.waitForTimeout(300); await o.check('#fLichess'); await o.check('input[name=amethod][value=local]'); await o.check('input[name=lmode][value=below]'); await o.click('#btn-save'); await o.waitForTimeout(300);
  const cc = await ctx.newPage(); await cc.goto('https://www.chess.com/game/live/123'); await cc.waitForTimeout(2500);
  const i0 = imports; await cc.locator('[data-cx-lichess]').first().click({ force: true }); await cc.waitForTimeout(1500);
  const lr = ctx.pages().find((x) => /review\.html\?local=/.test(x.url()));
  ok(!!lr && imports === i0, 'local method: review page opened, nothing sent to Lichess', { url: lr && lr.url().split('?')[1], imports: imports - i0 });
  if (lr) {
    ok(await until(lr, () => !document.getElementById('summaryPane').hidden, 120000), 'local method: full review');
    ok(await lr.evaluate(() => document.getElementById('pbarBot').textContent.includes('LusoWall') && document.querySelectorAll('#movelist .mv').length === 8), 'local method: usernames and moves displayed');
    const op = await lr.evaluate(() => ({ name: document.getElementById('openingName').textContent, book: [...document.querySelectorAll('#summary .rw')].filter((r) => r.querySelector('.lb2').textContent === 'Théorique').map((r) => [...r.querySelectorAll('.n')].map((x) => +x.textContent))[0] }));
    ok(/^Ruy Lopez Opening Morphy Defense/.test(op.name) && op.book && op.book[0] === 4 && op.book[1] === 4, 'local method: opening and theory read from the chess.com page', op);
    await lr.screenshot({ path: path.join(OUT, 'features-local.png') });
  }
  // deletion in the history (latest review on top)
  await p.bringToFront(); await p.goto(`chrome-extension://${id}/review/review.html?history=1`); await p.waitForTimeout(1500);
  const n1 = await p.evaluate(() => document.querySelectorAll('#history .hrow').length);
  await p.locator('#history .hrow .hdel').last().click(); await p.waitForTimeout(500); // the list ends with the link to the whole library
  ok(n1 === 2 && await p.evaluate(() => document.querySelectorAll('#history .hrow').length) === 1, 'history: 2 reviews, one deleted', n1);
  ok(errs.length === 0, 'no page error', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
