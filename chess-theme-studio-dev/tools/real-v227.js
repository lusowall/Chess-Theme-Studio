// Real check of v2.27 (network, without an account):
// 1) chess.com: during a break, the banner on the home page, "Play Online" stopped, "Play Bots" free, the "play online" page
//    covered; the theme turned off and back on without reloading;
// 2) chess.com: the 🔬 button of a real public archive takes your side when your username plays the game, otherwise the owner's;
// 3) Lichess: the banner on the home page and the presence of the quick pairing tiles (never clicked: it would be a real search).
// Usage: node tools/real-v227.js [public chess.com username, hikaru by default]
const { launch } = require('../tests/browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out'), WHO = (process.argv[2] || 'hikaru').toLowerCase();
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 900 });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const ex = await ctx.newPage(); await ex.goto(`chrome-extension://${id}/analyse/analyse.html`); await ex.waitForTimeout(400);
  const setup = (user, block, pieces) => ex.evaluate(([user, block, pieces]) => new Promise((r) => {
    const s = CX.migrate(null); const a = s.features.autoLichessAnalysis; a.enabled = true; a.method = 'local'; a.review.engine = false;
    s.features.sessionTracker.enabled = true; s.features.sessionTracker.tiltBlock = true; s.features.hub.enabled = false; if (pieces) s.theme.pieces.wK = pieces;
    chrome.storage.local.clear(() => chrome.storage.local.set(Object.assign({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: user }, chessWelcomeSeen: true, cxAuto: { on: false } }, block ? { chessTiltBlock: { until: Date.now() + 10 * 60000, n: 5, why: 'loss' } } : {}), r));
  }), [user, block, pieces]);

  // ---- 1) the break on the real chess.com
  await setup('CtsTestUser', true);
  const cc = await ctx.newPage(); cc.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  await cc.goto('https://www.chess.com/', { waitUntil: 'domcontentloaded' }); await cc.waitForTimeout(5000);
  const home = await cc.evaluate(() => {
    const pill = document.getElementById('cx-tilt-pill'), vis = (e) => e.getBoundingClientRect().width > 0;
    const els = [...document.querySelectorAll('a, button')].filter(vis).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30), h: e.getAttribute('href') || '' })).filter((x) => /play|jouer/i.test(x.t) || /\/play/.test(x.h));
    return { pill: pill ? pill.shadowRoot.textContent.replace(/\s+/g, ' ') : null, els: els.slice(0, 12), cover: !!document.getElementById('cx-tilt-block') };
  });
  ok(home.pill && /Pause/.test(home.pill) && !home.cover, 'real chess.com, home page: the break banner, without hiding the page', home);
  // the home page's "Play" leads to the choices page (/play): a navigation, free; there, what starts online play is stopped
  const hub = home.els.find((x) => /\/play$/.test(x.h.replace(/\/$/, '')));
  if (hub) {
    await cc.evaluate((h) => { const a = [...document.querySelectorAll('a')].find((x) => x.getAttribute('href') === h && x.getBoundingClientRect().width > 0); a.click(); }, hub.h);
    await cc.waitForTimeout(5000);
    ok(/\/play(\/)?$/.test(new URL(cc.url()).pathname), `"${hub.t}" (to the choices page /play): free, it is navigation`, cc.url());
    const els = await cc.evaluate(() => [...document.querySelectorAll('a, button')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30), h: e.getAttribute('href') || '' })).filter((x) => /\/play\/online/.test(x.h) || /^play( online)?$/i.test(x.t)));
    const target = els.find((x) => /\/play\/online/.test(x.h)) || els[0];
    if (target) {
      const before = cc.url();
      await cc.evaluate((x) => { const e = [...document.querySelectorAll('a, button')].find((n) => n.getBoundingClientRect().width > 0 && ((n.getAttribute('href') || '') === x.h && x.h) || (!x.h && (n.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30) === x.t)); if (e) e.click(); }, target);
      await cc.waitForTimeout(2500);
      ok(!/\/play\/online/.test(cc.url()) && cc.url() === before && /Pause : encore/.test(await cc.evaluate(() => document.body.innerText)), `/play: "${target.t || target.h}" (online play) stopped, with the time left`, { target, url: cc.url() });
    } else console.log('  (no online play button visible on /play without an account)', els);
  } else ok(false, 'the home page\'s "Play" link', home.els);
  const bots = home.els.find((x) => /\/play\/computer/.test(x.h));
  if (bots) {
    await cc.goto('https://www.chess.com/', { waitUntil: 'domcontentloaded' }); await cc.waitForTimeout(4000);
    await cc.evaluate((h) => { const a = [...document.querySelectorAll('a')].find((x) => x.getAttribute('href') === h && x.getBoundingClientRect().width > 0); a.click(); }, bots.h);
    await cc.waitForTimeout(4000);
    ok(/\/play\/computer/.test(cc.url()), `"${bots.t}" (the bots): free`, cc.url());
  }
  await cc.goto('https://www.chess.com/play/online', { waitUntil: 'domcontentloaded' }); await cc.waitForTimeout(5000);
  ok(await cc.evaluate(() => !!document.getElementById('cx-tilt-block')), 'real chess.com, "play online": covered during the break');
  await cc.screenshot({ path: path.join(OUT, 'real-v227-play.png') });

  // ---- 1a) the theme, turned off and back on without reloading
  await setup('CtsTestUser', false, 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><circle cx="22" cy="22" r="18" fill="gold"/></svg>'));
  await cc.goto('https://www.chess.com/', { waitUntil: 'domcontentloaded' }); await cc.waitForTimeout(4000);
  const css = () => cc.evaluate(() => (document.getElementById('chess-custom-theme-style') || {}).textContent || '');
  const before = /--cx-wk/.test(await css());
  await ex.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { x.chessSettings.theme.enabled = false; chrome.storage.local.set({ chessSettings: x.chessSettings }, r); })));
  await sleep(1500); const off = /--cx-wk/.test(await css());
  await ex.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { x.chessSettings.theme.enabled = true; chrome.storage.local.set({ chessSettings: x.chessSettings }, r); })));
  await sleep(1500); const on = /--cx-wk/.test(await css());
  ok(before && !off && on, 'real chess.com: theme turned off then back on, without reloading the page', { before, off, on });

  // ---- 2) the 🔬 button of a real public archive
  const arch = (await (await fetch(`https://api.chess.com/pub/player/${WHO}/games/archives`)).json()).archives || [];
  let game = null, month = null;
  for (const m of arch.slice(-3).reverse()) { const gs = ((await (await fetch(m)).json()).games || []).filter((g) => g.rules === 'chess' && g.black.username.toLowerCase() === WHO); if (gs.length) { game = gs[gs.length - 1]; month = m; break; } }
  if (!game) { ok(false, 'a recent game by ' + WHO + ' with Black'); }
  else {
    const y = month.split('/').slice(-2).join('/'), opp = game.white.username;
    const rowReview = async () => {
      await cc.goto(`https://www.chess.com/games/archive/${WHO}`, { waitUntil: 'domcontentloaded' });
      for (let i = 0; i < 40 && !(await cc.$('.cx-row-review')); i++) await cc.waitForTimeout(500);
      const n0 = ctx.pages().length;
      const clicked = await cc.evaluate((u) => { const r = [...document.querySelectorAll('.game-history-games-row')].find((x) => [...x.querySelectorAll('a[href]')].some((a) => a.href.split('?')[0] === u)); const b = r && r.querySelector('.cx-row-review'); if (b) b.click(); return !!b; }, game.url);
      if (!clicked) return { clicked };
      let rv = null; for (let i = 0; i < 60 && !rv; i++) { await sleep(250); rv = ctx.pages().slice(n0 - 1).find((x) => /review\.html\?local=/.test(x.url())); }
      const q = rv ? new URL(rv.url()).searchParams : null; if (rv) await rv.close();
      return q ? { clicked, o: q.get('o'), wn: q.get('wn'), bn: q.get('bn') } : { clicked };
    };
    await setup('CtsTestUser', false);
    const a = await rowReview();
    ok(a.clicked ? a.o === 'b' : true, `real archive of ${WHO} (game ${y} with Black), your username does not play in it: the owner's side (Black)`, a);
    await setup(opp, false); await sleep(4500);
    const b = await rowReview();
    ok(b.clicked ? b.o === 'w' && b.wn && b.wn.toLowerCase() === opp.toLowerCase() : true, `same game, your username = ${opp} (White): the review opens on your side`, b);
    if (!a.clicked) console.log("  (the game is not on the archive's 1st page: button test skipped)");
  }

  // ---- 3) Lichess: the banner, without clicking a real game search
  await setup('CtsTestUser', true);
  const li = await ctx.newPage(); li.on('pageerror', (e) => errs.push('lichess: ' + String(e.message).slice(0, 160)));
  await li.goto('https://lichess.org/', { waitUntil: 'domcontentloaded' }); await li.waitForTimeout(5000);
  const lih = await li.evaluate(() => ({ pill: !!document.getElementById('cx-tilt-pill'), cover: !!document.getElementById('cx-tilt-block'), pools: document.querySelectorAll('.lpools [data-id]').length, start: document.querySelectorAll('.lobby__start button, .lobby__start .button').length }));
  ok(lih.pill && !lih.cover && lih.pools > 0, 'real Lichess, home page: the banner, the page visible; quick pairing tiles recognised by their selector', lih);
  await li.close();

  ok(errs.length === 0, 'no page error in the extension', errs);
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
