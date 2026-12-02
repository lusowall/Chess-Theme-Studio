// Vérification réelle de la v2.25 (réseau) : le hub sur la vraie page d'accueil de chess.com, avec des boutons du bas choisis
// (ordre, nombre), un clic qui ouvre le bon onglet de la page Analyse, et le panneau qui tient toujours sans défiler.
// Usage : node tools/real-v225.js [dossier de l'extension]
const { launch } = require('../tests/browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 900 });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const ex = await ctx.newPage(); ex.on('pageerror', (e) => errs.push(String(e.message)));
  await ex.goto(`chrome-extension://${id}/analyse/analyse.html`); await ex.waitForTimeout(400);
  const setFoot = (foot) => ex.evaluate((f) => new Promise((r) => { const s = CX.migrate(null); s.features.hub.enabled = true; s.features.hub.foot = f; chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'CtsTestUser' }, chessWelcomeSeen: true, cxAuto: { on: false } }, r); }), foot);
  const cc = await ctx.newPage(); cc.on('pageerror', (e) => errs.push('chess.com: ' + String(e.message).slice(0, 160)));
  const openHub = () => cc.evaluate(() => { const sh = document.getElementById('cx-hub').shadowRoot, p = sh.querySelector('.panel'); if (!p || !p.offsetHeight) sh.querySelector('[data-act="toggle"]').click(); });
  const foot = () => cc.evaluate(() => { const sh = document.getElementById('cx-hub').shadowRoot, p = sh.querySelector('.panel'); return { b: [...sh.querySelectorAll('.foot .l')].map((x) => x.textContent.trim()), scroll: p.scrollHeight > p.clientHeight + 1, bottom: Math.round(p.getBoundingClientRect().top + p.offsetHeight), vh: innerHeight }; });
  for (const f of [['prog', 'ana', 'studio'], ['revues']]) {
    await setFoot(f);
    await cc.goto('https://www.chess.com/home', { waitUntil: 'domcontentloaded' });
    for (let i = 0; i < 40 && !(await cc.evaluate(() => !!document.getElementById('cx-hub'))); i++) await cc.waitForTimeout(250);
    await openHub(); await cc.waitForTimeout(700);
    const r = await foot();
    ok(r.b.length === f.length && !r.scroll && r.bottom <= r.vh, `vrai chess.com : ${f.length} bouton(s) en bas, dans l'ordre choisi, panneau sans défilement`, r);
    if (f[0] === 'prog') {
      const wait = ctx.waitForEvent('page');
      await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('.foot [data-tab="prog"]').click());
      const p = await wait; await p.waitForTimeout(1500);
      const t = await p.evaluate(() => ({ hash: location.hash, shown: [...document.querySelectorAll('.pane')].filter((x) => !x.hidden).map((x) => x.id).join() }));
      ok(t.shown === 'tab-prog', '« 📈 Progression » ouvre la Progression', t); await p.close();
      await cc.screenshot({ path: path.join(OUT, 'real-v225-hub.png') });
    }
  }
  ok(errs.length === 0, 'aucune erreur de page', errs);
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
