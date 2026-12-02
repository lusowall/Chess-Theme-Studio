// Check on the real sites (no simulated answer):
// - Lichess: a real ongoing game (lichess.org/tv) is reported to the service worker (the automatic analysis waits), the home page is not;
// - chess.com: the lock after several losses covers the real game page, not the home page;
// - automatic analysis: a player's real latest games (public API), only one new, analysed in the offscreen document.
// node tools/real-v220.js <chess.com username>
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const USER = process.argv[2] || 'hikaru';
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(400); } return false; };
const liveCount = (pg) => pg.evaluate(() => new Promise((r) => chrome.storage.session.get('cxLive', (x) => r(Object.values(x.cxLive || {}).filter((t) => t > Date.now()).length))));
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host;
  const liveWithin = async (ms, want) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await liveCount(an) > 0) === want) return true; await an.waitForTimeout(500); } return false; };
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push('analyse: ' + String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => new Promise((r) => { const s = CX.migrate(null); Object.assign(s.features.sessionTracker, { enabled: true, tiltBlock: true, tiltBlockAfter: 5, tiltBlockMin: 10 }); chrome.storage.local.set({ chessSettings: s, chessWelcomeSeen: true, cxAuto: { on: false, mode: 'play' } }, r); }));

  // ---- Lichess: a game being played right now (TV)
  const li = await ctx.newPage(); li.on('pageerror', (e) => errs.push('lichess: ' + String(e.message).slice(0, 200)));
  await li.goto('https://lichess.org/tv', { waitUntil: 'domcontentloaded' });
  const clock = await until(li, () => !!document.querySelector('.rclock.running'), 20000);
  console.log('lichess tv: clock running', clock, '· reported as ongoing', await liveWithin(20000, true));
  console.log('meanwhile, "check now":', await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r))));
  await li.goto('https://lichess.org/', { waitUntil: 'domcontentloaded' });
  console.log('lichess home: no longer ongoing', await liveWithin(15000, false));
  await li.close();

  // ---- chess.com: lock (5 losses in a row) on the real game page
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessTiltBlock: { until: Date.now() + 600000, n: 5 } }, r)));
  const cc = await ctx.newPage(); cc.on('pageerror', (e) => errs.push('chess.com: ' + String(e.message).slice(0, 200)));
  await cc.goto('https://www.chess.com/play/online', { waitUntil: 'domcontentloaded' });
  const blocked = await until(cc, () => !!document.getElementById('cx-tilt-block'), 20000);
  console.log('chess.com /play/online: locked', blocked, blocked ? await cc.evaluate(() => document.getElementById('cx-tilt-block').shadowRoot.getElementById('left').textContent) : '');
  await cc.screenshot({ path: path.join(OUT, 'real-v220-block.png') });
  await cc.goto('https://www.chess.com/home', { waitUntil: 'domcontentloaded' }); await cc.waitForTimeout(4000);
  console.log('chess.com /home: locked', await cc.evaluate(() => !!document.getElementById('cx-tilt-block')));
  // Lichess: the home page (create a game) locked; puzzles, analysis and TV not
  for (const u of ['https://lichess.org/', 'https://lichess.org/training', 'https://lichess.org/analysis', 'https://lichess.org/tv']) {
    await cc.goto(u, { waitUntil: 'domcontentloaded' }); await cc.waitForTimeout(4000);
    console.log('lichess', new URL(u).pathname, ': locked', await cc.evaluate(() => !!document.getElementById('cx-tilt-block')));
  }
  await an.evaluate(() => new Promise((r) => chrome.storage.local.remove('chessTiltBlock', r)));
  await cc.close();

  // ---- automatic analysis: the player's last 10 games, 9 already "known": only one to analyse, for real
  const games = await an.evaluate((u) => CXUp.loadGames('chesscom', u, 10, { tc: null }), USER);
  console.log('games read', games.length, games.slice(0, 3).map((g) => g.url));
  await an.evaluate(([u, gs]) => new Promise((r) => {
    const known = gs.slice(1).map((g) => { const rp = CXA.replay(g), mh = rp ? CX.Lib.hash(rp.sans) : 'x' + g.id, cc = CX.Lib.ccOf(g.url); return { key: CXUp.libKeyOf(g, mh), at: g.t, me: g.color, players: g.players, opening: g.opening || '', cc, mh, n: rp ? rp.sans.length : 0, depth: 99, src: 'bulk', tc: CX.Lib.tcOf(g.timeClass), local: true, title: '', folder: null }; });
    chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: u, depth: 10 }, cxLib: known, cxAutoState: {} }, r);
  }), [USER, games]);
  const t0 = Date.now();
  console.log('"check now":', await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r))));
  await until(an, () => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(!!x.cxAutoState && !!x.cxAutoState.done && !x.cxAutoState.running))), 300000);
  const st = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxAutoState', 'cxLib', 'cxDrillInfo'], (x) => r({ state: x.cxAutoState, auto: (x.cxLib || []).filter((e) => e.src === 'auto').map((e) => ({ key: e.key, depth: e.depth, acc: e.acc, opening: e.opening })), info: x.cxDrillInfo }))));
  console.log('automatic analysis in', Math.round((Date.now() - t0) / 1000), 's:', JSON.stringify(st.state), '· new games', JSON.stringify(st.auto), '· positions of the day', JSON.stringify(st.info && { fresh: st.info.fresh, dues: st.info.dues.length }));
  console.log('the new game is the most recent:', st.auto.length === 1 && CXUpOk(st.auto[0].key, games[0]));
  console.log('offscreen document closed:', await an.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length === 0));
  console.log('page errors', errs);
  await ctx.close();
  function CXUpOk(key, g) { return key.endsWith(String(g.url || '').split('/').pop()); }
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
