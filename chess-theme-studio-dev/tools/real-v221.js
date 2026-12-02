// Check on the real sites (no simulated answer): two real accounts, their real games analysed, then Progress
// (why you lose, when you play best, to replay, "Account" filter), the opening tree on the real games, and
// automatic analysis on both accounts (only one new game, from the 2nd account).
// node tools/real-v221.js <chess.com username> <platform:username of the 2nd account> (e.g. chesscom:DanielNaroditsky;
// Lichess no longer gives a player's games without being logged in, which this test browser is not)
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const CC = process.argv[2] || 'hikaru', [P2, U2] = (process.argv[3] || 'chesscom:DanielNaroditsky').split(':');
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(400); } return false; };
const txt = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ') : null; }, sel);
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host;
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(([cc, p2, u2]) => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: cc, accounts: [{ platform: p2, username: u2 }] }, chessWelcomeSeen: true, cxAuto: { on: false } }, r)), [CC, P2, U2]);
  // ---- update: 6 games from each account, depth 10
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#ana`); await an.reload(); await an.waitForTimeout(800);
  await an.fill('#a-n', '6'); await an.selectOption('#a-depth', '10');
  console.log('preview', await until(an, () => /Sur tes 12 dernières/.test(document.getElementById('a-preview').textContent), 60000), await txt(an, '#a-preview'));
  await an.click('#a-go');
  await until(an, () => !!document.querySelector('#a-result .updone') || !document.getElementById('a-error').hidden, 900000);
  console.log('update', await txt(an, '#a-result') || await txt(an, '#a-error'));
  const keys = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r((x.cxLib || []).map((e) => e.key)))));
  const byAcct = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => { const c = {}; (x.cxLib || []).forEach((e) => { const a = CX.Lib.acctOf(e); c[a] = (c[a] || 0) + 1; }); r(c); })));
  console.log('history', keys.length, 'games, per account:', JSON.stringify(byAcct));
  // ---- Progress (the last 20 by default)
  await an.click('.tab[data-tab="prog"]');
  await until(an, () => !!document.querySelector('#pg-when') || !!document.querySelector('.card.empty'), 120000);
  console.log('why you lose:', (await txt(an, '#pg-loss') || '(no loss)').slice(0, 600));
  console.log('when you play best:', (await txt(an, '#pg-when') || '').slice(0, 500));
  console.log('Account filter:', await an.evaluate(() => [...document.querySelectorAll('[data-pf="acct"]')].map((b) => b.textContent.trim())));
  const second = await an.evaluate(() => [...document.querySelectorAll('[data-pf="acct"]')].map((b) => b.dataset.v)[2]);
  if (second) { await an.click(`[data-pf="acct"][data-v="${second}"]`); await an.waitForTimeout(1500); console.log('Progress of the 2nd account:', await txt(an, '#pg-scope')); await an.click('[data-pf="acct"][data-v="all"]'); await an.waitForTimeout(1500); }
  await an.screenshot({ path: path.join(OUT, 'real-v221-prog.png'), fullPage: true });
  // ---- opening tree: 200 real games from the main account
  await an.click('.tab[data-tab="open"]'); await an.selectOption('#o-count', '200'); await an.click('#o-load');
  await until(an, () => document.querySelectorAll('#o-tree .trtab tr[data-m]').length > 0, 180000);
  console.log('tree (White):', await an.evaluate(() => [...document.querySelectorAll('#o-tree .trtab tr[data-m]')].slice(0, 4).map((t) => t.innerText.replace(/\s+/g, ' '))));
  console.log('moves that trouble you:', (await txt(an, '#o-tree .trsur') || '').slice(0, 300));
  // ---- automatic analysis on both accounts: everything is known except one game of the 2nd account not analysed yet
  const games = await an.evaluate(async () => { const out = []; for (const a of CX.Lib.accountsOf((await new Promise((r) => chrome.storage.local.get('chessAnalysisProfile', r))).chessAnalysisProfile)) out.push(...(await CXUp.loadGames(a.platform, a.username, 10, { tc: null }))); return out; });
  const ccId = (u) => { const m = /\/game\/(live|daily)\/(\d+)/.exec(u || ''); return m ? m[1] + '/' + m[2] : null; };
  const keyOf = (g) => (g.source === 'lichess' ? 'li:' + g.id : 'cc:' + ccId(g.url));
  const have = new Set(keys), mine2 = games.filter((g) => String(((g.players || {})[g.color] || {}).name || '').toLowerCase() === U2.toLowerCase() && !have.has(keyOf(g)));
  console.log('games read for the automatic analysis', games.length, '· from the 2nd account, not analysed yet', mine2.length);
  if (mine2.length) {
    const target = keyOf(mine2[0]);
    await an.evaluate(([gs, keep]) => new Promise((r) => chrome.storage.local.get(['cxLib', 'chessAnalysisProfile'], (x) => {
      const idx = x.cxLib || [], known = new Set(idx.map((e) => e.key));
      gs.forEach((g) => { const rp = CXA.replay(g), mh = rp ? CX.Lib.hash(rp.sans) : 'x' + g.id, key = CXUp.libKeyOf(g, mh); if (key === keep || known.has(key)) return; idx.push({ key, at: g.t, me: g.color, players: g.players, opening: g.opening || '', cc: CX.Lib.ccOf(g.url), mh, n: rp ? rp.sans.length : 0, depth: 99, src: 'bulk', tc: CX.Lib.tcOf(g.timeClass), local: true, title: '', folder: null }); known.add(key); });
      chrome.storage.local.set({ cxLib: idx, cxAutoState: {}, chessAnalysisProfile: Object.assign({}, x.chessAnalysisProfile, { depth: 10 }) }, r);
    })), [games, target]);
    const t0 = Date.now();
    console.log('"check now":', await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r))));
    await until(an, () => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(!!x.cxAutoState && !!x.cxAutoState.done && !x.cxAutoState.running))), 300000);
    const st = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(x.cxAutoState))));
    console.log('automatic analysis in', Math.round((Date.now() - t0) / 1000), 's:', JSON.stringify({ added: st.added, kept: st.kept, games: st.games, keys: st.keys, error: st.error }), '· expected', target);
  }
  console.log('page errors', errs);
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
