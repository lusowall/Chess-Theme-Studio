// Vérification sur le vrai chess.com : le hub (tous les liens, carte Elo, résumé du jour, séance et positions du jour) ne défile pas,
// dans une grande puis une petite fenêtre. node tools/real-v223.js
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 1000 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host;
  const an = await ctx.newPage(); await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(400);
  await an.evaluate(() => new Promise((r) => {
    const s = CX.migrate(null); s.features.hub.enabled = true; s.features.hub.ratingCard = true; s.features.sessionTracker.enabled = true;
    Object.keys(s.features.hub.presets || {}).forEach((k) => { s.features.hub.presets[k] = true; });
    s.features.hub.custom = [{ label: 'Mon club', url: 'https://www.chess.com/club/x' }, { label: 'Mes études', url: 'https://lichess.org/study' }];
    const d = new Date(), day = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'hikaru' }, chessWelcomeSeen: true, cxAuto: { on: false },
      chessDaily: { date: day, w: 3, l: 1, d: 1, streak: { type: 'w', n: 1 }, ids: [] }, cxDrillInfo: { dues: [Date.now() - 1000], fresh: 4, size: 5, at: Date.now() }, cxOpInfo: { dues: [], fresh: 1, size: 5, at: Date.now() }, cxStreak: { day, n: 5, cur: 2, best: 4, last: day } }, r);
  }));
  const cc = await ctx.newPage(); cc.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  for (const h of [1000, 620, 480]) {
    await cc.setViewportSize({ width: 1400, height: h });
    await cc.goto('https://www.chess.com/home', { waitUntil: 'domcontentloaded' }); await cc.waitForTimeout(5000);
    await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="toggle"]').click()); await cc.waitForTimeout(2500);
    const p = await cc.evaluate(() => { const sh = document.getElementById('cx-hub').shadowRoot, p = sh.querySelector('.panel'), r = p.getBoundingClientRect(); return { cls: p.className, w: Math.round(r.width), h: p.offsetHeight, scroll: p.scrollHeight > p.clientHeight + 1, bottom: Math.round(r.top + p.offsetHeight), vh: innerHeight, links: sh.querySelectorAll('a.l').length, rating: !!sh.querySelector('.rc'), today: [...sh.querySelectorAll('.today [data-act]')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()) }; });
    console.log(`fenêtre ${h} px :`, JSON.stringify(p));
    await cc.screenshot({ path: path.join(OUT, `real-v223-hub-${h}.png`) });
  }
  console.log('erreurs de page', errs.filter((e) => !/chess\.com/i.test(e)));
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 600)); process.exit(1); });
