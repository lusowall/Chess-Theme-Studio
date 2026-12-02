process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright'); const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), GAME = 'q7ZvsdUF', FAKE = 'AbCd1234';
const OUT = path.join(__dirname, '..', 'out'); fs.mkdirSync(OUT, { recursive: true });
const moves = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'];
const page = `<!doctype html><html><head><title>cc</title></head><body><div class="player-tagline" style="width:300px;height:30px"><div class="cc-user-username-component">ali8-10</div><div class="rating-score-rating">747</div></div><wc-chess-board style="display:block;width:400px;height:400px"></wc-chess-board><div class="player-tagline" style="width:300px;height:30px"><div class="cc-user-username-component">LusoWall</div><div class="rating-score-rating">794</div></div>
<div class="game-over-modal-shell-content" style="display:flex;flex-direction:column;width:400px"><div>Vous avez gagn\u00e9 !</div>
<a class="quick-analysis-animated-tally-component" href="/analysis/game/live/123?tab=review" style="display:flex;width:196px;height:164px"><div><div class="ghost">0</div></div><div><div class="ghost">0</div></div><div><div class="ghost">0</div></div></a>
<div class="game-over-buttons"><a class="cc-button-component game-over-review-button" href="/analysis/game/live/123?tab=review" style="display:grid;width:368px;height:56px"><svg class="cc-icon"></svg><span class="cc-button-one-line">Bilan</span></a></div></div>
<div class="moves">${moves.map((m) => `<div class="node">${m}</div>`).join('')}</div>
<div class="sidebar" style="width:500px"><a class="quick-analysis-tally-component" href="/analysis/game/live/123?tab=review" style="display:flex;width:500px;height:56px">6 excellents coups 25 meilleurs coups 10 trÃ¨s bons coups</a>
<div class="sidebar-buttons"><a class="cc-button-component cc-button-xx-large" href="/analysis/game/live/123?tab=review" style="display:grid;width:468px;height:64px"><span class="cc-button-one-line">Bilan</span></a></div></div></body></html>`;
const until = async (p, fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn)) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const ctx = await launch(EXT, { width: 1500, height: 1000 });
  let importGame = GAME; const calls = [];
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: page }));
  await ctx.route('https://lichess.org/api/import', (r) => { calls.push('import'); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: importGame, url: 'https://lichess.org/game/' + importGame }) }); });
  await ctx.route(`https://lichess.org/game/export/${FAKE}*`, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: FAKE, status: 'unknownFinish', moves: moves.join(' ') }) }));
  await ctx.route(`https://lichess.org/game/${FAKE}/**`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><body><form class="future-game-analysis must-login" action="/x/request-analysis" method="post"><button>Request a computer analysis</button></form></body>' }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const urls = () => ctx.pages().map((p) => p.url());
  const review = () => ctx.pages().find((p) => p.url().includes('review/review.html'));
  const closeAllBut = async (keep) => { for (const p of ctx.pages()) if (!keep.includes(p)) await p.close(); };

  const o = await ctx.newPage(); const errs = []; o.on('pageerror', (e) => errs.push(e.message));
  await o.goto(`chrome-extension://${id}/options/options.html`); await o.waitForTimeout(800);
  ok(await o.textContent('.ver') === 'v2.32.0', 'version shown from manifest');
  await o.click('.nav[data-tab="tab-abtn"]'); await o.waitForTimeout(600);
  await o.check('#fLichess'); await o.check('input[name=lmode][value=beside]'); await o.click('#btn-save'); await o.waitForTimeout(300);

  // --- simple
  const cc = await ctx.newPage(); const cerr = []; cc.on('pageerror', (e) => cerr.push(e.message));
  await cc.goto('https://www.chess.com/game/live/123'); await cc.waitForTimeout(2500);
  const clone = cc.locator('[data-cx-lichess]').first();
  ok(await clone.count() === 1, 'twin button present in beside mode');
  ok((await clone.textContent()).trim() === '\u265E Lichess', 'simple label is clean', await clone.textContent());
  const placed = await cc.evaluate(() => { const c = document.querySelector('[data-cx-lichess]'), d = document.querySelector('[data-cx-analysis]'); return { twinInModal: !!c.closest('.game-over-modal-shell-content'), cand: d && d.textContent.trim(), tallyTouched: !!document.querySelector('[class*=tally][data-cx-analysis]') }; });
  ok(placed.twinInModal && placed.cand === 'Bilan' && !placed.tallyTouched, 'twin sits next to the real Bilan button of the end-of-game window, not the tally', placed);
  await clone.click({ force: true }); await cc.waitForTimeout(2500);
  ok(calls.length === 1, 'simple: exactly one import', calls);
  ok(!review() && urls().some((u) => u.includes(`lichess.org/game/${GAME}/white#cc-auto-analyse`)), 'simple: only Lichess opens', urls());
  await closeAllBut([o, cc]);

  // --- switch method live, without reloading chess.com
  await o.bringToFront(); await o.check('input[name=amethod][value=site]'); await o.waitForTimeout(400);
  ok(await o.textContent('#dirty') !== null && (await o.getAttribute('#dirty', 'class')).includes('ok'), 'method change is not flagged unsaved', await o.textContent('#dirty'));
  await o.locator('#rvCard').scrollIntoViewIfNeeded(); await o.waitForTimeout(600); await o.mouse.move(5, 5);
  await o.screenshot({ path: path.join(OUT, 'e2e-options.png') });
  const look = await o.evaluate(() => { const c = document.getElementById('rvCard'), s = (e) => getComputedStyle(e); return { op: s(c).opacity, filter: s(c).filter, border: s(c).borderTopColor, hint: s(c.querySelector('.hint')).color }; });
  ok(look.op === '1' && look.filter === 'none' && look.border === 'rgb(129, 182, 76)' && look.hint === 'rgb(220, 217, 210)', 'rvCard readable', look);
  await o.check('input[name=amethod][value=simple]'); await o.waitForTimeout(200);
  const look2 = await o.evaluate(() => getComputedStyle(document.querySelector('#rvCard .hint')).color);
  ok(look2 === 'rgb(220, 217, 210)', 'rvCard still readable with simple method', look2);
  await o.check('input[name=amethod][value=site]'); await o.waitForTimeout(200);
  await cc.bringToFront(); await cc.waitForTimeout(1500);
  ok((await clone.textContent()).includes('Review') || (await clone.textContent()).includes('Revue'), 'button label follows the method without F5', await clone.textContent());

  // --- site : vraie partie dÃ©jÃ  analysÃ©e sur Lichess, rÃ©seau rÃ©el pour l'export
  await clone.click({ force: true }); await cc.waitForTimeout(3000);
  const u1 = urls(); const iR = u1.findIndex((u) => u.includes('review/review.html')), iL = u1.findIndex((u) => u.includes(`lichess.org/game/${GAME}`));
  ok(iR >= 0, 'site: review page opens', u1);
  const rv = review(); const rerr = []; rv.on('pageerror', (e) => rerr.push(e.message));
  await until(rv, () => !document.getElementById('summaryPane').hidden, 30000);
  ok(await rv.evaluate(() => document.getElementById('fatal').hidden), 'site: no fatal error', await rv.evaluate(() => document.getElementById('fatal').textContent));
  ok(await rv.evaluate(() => !document.getElementById('summaryPane').hidden), 'site: summary rendered');
  ok(/wn=LusoWall/.test(rv.url()) && /wr=794/.test(rv.url()) && /bn=ali8-10/.test(rv.url()), 'site: player names and ratings reach the review', rv.url().split('?')[1]);
  ok(await rv.evaluate(() => document.getElementById('pbarBot').textContent.includes('LusoWall')), 'site: name shown on the board');
  const acc = await rv.evaluate(() => [...document.querySelectorAll('#summary .accv')].map((x) => x.dataset.acc));
  ok(acc.length === 2 && acc.every((x) => +x > 0), 'site: accuracy computed', acc);
  await rv.waitForTimeout(1500);
  ok(!urls().some((u) => u.includes(`lichess.org/game/${GAME}`)), 'site: Lichess tab auto-closed once review ready', urls());
  await until(rv, () => /\d/.test(document.getElementById('engStatus').textContent), 30000);
  console.log('engine status:', await rv.evaluate(() => document.getElementById('engStatus').textContent));
  await rv.bringToFront(); await rv.waitForTimeout(500); await rv.screenshot({ path: path.join(OUT, 'e2e-review.png') });
  await rv.setViewportSize({ width: 1280, height: 640 }); await rv.waitForTimeout(200);
  await rv.click('#c-next'); await rv.keyboard.press('ArrowRight');
  ok(await rv.evaluate(() => document.querySelector('.tabb.on').dataset.tab) === 'moves', 'step: list tab opens by itself');
  let maxScroll = 0; for (let i = 0; i < 45; i++) { await rv.keyboard.press('ArrowRight'); maxScroll = Math.max(maxScroll, await rv.evaluate(() => window.scrollY + document.documentElement.scrollTop)); }
  const pos = await rv.evaluate(() => { const on = document.querySelector('#movelist .mv.on').getBoundingClientRect(), box = document.getElementById('panes').getBoundingClientRect(), bd = document.getElementById('board').getBoundingClientRect(), nx = document.getElementById('c-next').getBoundingClientRect(); return { moveVisible: on.top >= box.top && on.bottom <= box.bottom, boardFits: bd.bottom <= innerHeight, nextFits: nx.bottom <= innerHeight, panelScrolled: document.getElementById('panes').scrollTop > 0 }; });
  ok(maxScroll === 0, 'next move never scrolls the page', maxScroll);
  ok(pos.moveVisible && pos.boardFits && pos.nextFits && pos.panelScrolled, 'only the list scrolls; board and buttons stay visible', pos);
  await rv.keyboard.press('Home'); await rv.keyboard.press('ArrowRight');
  ok(await rv.evaluate(() => document.querySelector('#movelist .mv.on')?.dataset.p) === '1', 'site: move navigation');
  const flipBefore = await rv.evaluate(() => document.getElementById('evalbar').classList.contains('flip'));
  await rv.keyboard.press('Control+f');
  ok(await rv.evaluate(() => document.getElementById('evalbar').classList.contains('flip')) === flipBefore, 'Ctrl+F does not flip');
  ok(rerr.length === 0, 'site: no page errors', rerr);
  await closeAllBut([o, cc]);

  // --- pas d'analyse : analyse locale de secours (+ message de connexion si l'onglet est en arriÃ¨re-plan)
  importGame = FAKE; await cc.bringToFront();
  await clone.click({ force: true }); await cc.waitForTimeout(3500);
  const rv2 = review(); ok(!!rv2, 'no analysis: review opens', urls());
  const hiddenBg = await ctx.pages().find((p) => p.url().includes(FAKE) && !p.url().includes('review')).evaluate(() => document.hidden).catch(() => 'closed');
  console.log('lichess tab hidden:', hiddenBg, ' noStart shown:', await rv2.evaluate(() => !document.getElementById('noStart').hidden));
  if (hiddenBg === true) ok(await rv2.evaluate(() => !document.getElementById('noStart').hidden), 'must-login in hidden tab: local offered at once');
  else await rv2.evaluate(() => { document.getElementById('localRow').hidden = false; });
  await rv2.selectOption('#localDepth', '10'); await rv2.click('#btn-local');
  rv2.on('pageerror', (e) => console.log('RV2 ERR', e.message)); rv2.on('console', (m) => { if (m.type() === 'error') console.log('RV2 CON', m.text().slice(0, 300)); });
  await until(rv2, () => !document.getElementById('summaryPane').hidden, 45000);
  console.log('rv2 state', await rv2.evaluate(() => ({ url: location.href, title: document.getElementById('waitTitle').textContent, fill: document.getElementById('waitFill').style.width, btn: document.getElementById('btn-local').disabled, row: document.getElementById('localRow').hidden, vis: document.visibilityState, fatal: document.getElementById('fatal').textContent })), urls());
  ok(await rv2.evaluate(() => !document.getElementById('summaryPane').hidden), 'local Stockfish analysis completes');
  ok(await rv2.evaluate(() => document.getElementById('wait').hidden), 'local: waiting panel hidden');
  await closeAllBut([o, cc]);

  // --- dÃ©mo
  const dm = await ctx.newPage(); const derr = []; dm.on('pageerror', (e) => derr.push(e.message));
  await dm.goto(`chrome-extension://${id}/review/review.html?demo=1`); await dm.waitForTimeout(1200);
  ok(await dm.evaluate(() => !document.getElementById('summaryPane').hidden) && derr.length === 0, 'demo review renders', derr);
  await dm.close();

  // --- fenÃªtre de fin de partie fermÃ©e : le jumeau passe au bouton de la colonne
  await cc.bringToFront(); await cc.evaluate(() => document.querySelector('.game-over-modal-shell-content').remove()); await cc.waitForTimeout(1800);
  const moved = await cc.evaluate(() => { const c = document.querySelector('[data-cx-lichess]'); return { n: document.querySelectorAll('[data-cx-lichess]').length, inSidebar: !!(c && c.closest('.sidebar')), text: c && c.textContent.trim() }; });
  ok(moved.n === 1 && moved.inSidebar && /Review|Revue/.test(moved.text), 'modal closed: twin moves to the sidebar button', moved);

  // --- extension rechargÃ©e, onglet chess.com pas rechargÃ©
  await cc.bringToFront(); const nb = ctx.pages().length;
  await o.evaluate(() => chrome.runtime.reload()).catch(() => {}); await cc.waitForTimeout(3000);
  await clone.click({ force: true }); await cc.waitForTimeout(1500);
  const msg = await cc.evaluate(() => document.getElementById('lichess-analyse-status').textContent);
  ok(/unreachable|injoignable/i.test(msg), 'orphaned tab: visible message instead of a silent Lichess', msg);
  ok(!urls().some((u) => u.includes('lichess.org/')), 'orphaned tab: no Lichess opened', urls());
  ok(cerr.length === 0, 'chess.com page: no errors', cerr);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
