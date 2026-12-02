// Vérification sur les vrais sites (aucune réponse simulée) : aperçu puis mise à jour de l'historique depuis l'API publique de
// chess.com avec la vraie pendule de chaque partie, gestion du temps dans la Progression, positions du jour, et le niveau des
// problèmes Lichess (paramètre difficulty, vraie réponse). node tools/real-v218.js <pseudo chess.com> [parties] [profondeur]
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const USER = process.argv[2], N = +(process.argv[3] || 4), D = +(process.argv[4] || 10);
if (!USER) { console.log('usage : node tools/real-v218.js <pseudo> [n] [profondeur]'); process.exit(1); }
const until = async (pg, fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn).catch(() => false)) return true; await pg.waitForTimeout(400); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host;
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate((u) => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: u }, chessWelcomeSeen: true }, r)), USER);
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#ana`); await an.reload(); await an.waitForTimeout(800);
  await an.fill('#a-n', String(N)); await an.selectOption('#a-depth', String(D));
  await until(an, () => /à jour|nouvelle|refaire/.test(document.getElementById('a-preview').textContent), 60000);
  console.log('aperçu', await an.evaluate(() => document.getElementById('a-preview').innerText.replace(/\s+/g, ' ')));
  const t0 = Date.now(); await an.click('#a-go');
  await until(an, () => !!document.querySelector('#a-result .updone') || !document.getElementById('a-error').hidden, 900000);
  console.log('mise à jour', Math.round((Date.now() - t0) / 1000) + ' s', await an.evaluate(() => ({ pills: (document.querySelector('#a-result .upills') || {}).textContent, err: document.getElementById('a-error').hidden ? '' : document.getElementById('a-error').textContent })));
  const lib = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(null, (x) => r({ speed: x.cxSpeed, games: (x.cxLib || []).map((e) => { const d = x['cxRev:' + e.key] || {}; return { key: e.key, tc: e.tc, tcs: e.tcs, flag: e.flag, n: e.n, clk: d.clk ? d.clk.length : 0, first: d.clk && d.clk.slice(0, 4), last: d.clk && d.clk.slice(-2) }; }) }))));
  console.log('historique', JSON.stringify(lib, null, 1));
  await until(an, () => /déjà à jour|Tout est/.test(document.getElementById('a-preview').textContent), 60000);
  console.log('aperçu après', await an.evaluate(() => document.getElementById('a-preview').innerText.replace(/\s+/g, ' ')));
  await an.click('[data-go="prog"]');
  await until(an, () => !!document.querySelector('#tab-prog .kpi') && !document.querySelector('#tab-prog .bar'), 120000); await an.waitForTimeout(2000);
  const prog = await an.evaluate(() => ({ tm: (document.querySelector('#tab-prog .tm') || {}).innerText, drill: (document.querySelector('#pg-drill') || {}).innerText, lvl: (document.getElementById('pg-lvl') || {}).value, ex: [...document.querySelectorAll('#tab-prog .mk-top .ex')].slice(0, 3).map((x) => x.innerText) }));
  console.log('progression', JSON.stringify(prog, null, 1));
  await an.screenshot({ path: path.join(OUT, 'real-v218-progress.png'), fullPage: true });
  // le niveau réel des problèmes Lichess : la même demande que le bouton, au niveau choisi
  const lv = await an.evaluate(async () => { const D = ['easiest', 'easier', 'normal', 'harder', 'hardest'], v = (await chrome.storage.local.get('cxPuzLevel')).cxPuzLevel, d = D[(v || {}).d] || 'normal'; const out = {}; for (const k of [d, 'hardest']) { const r = await fetch(`https://lichess.org/api/puzzle/batch/fork?nb=5&difficulty=${k}`, { headers: { Accept: 'application/json' } }); const j = r.ok ? await r.json() : { puzzles: [] }; out[k] = j.puzzles.map((p) => p.puzzle.rating); } return { level: d, ratings: out }; });
  console.log('niveau des problèmes (classements reçus)', JSON.stringify(lv));
  // positions du jour : la séance s'ouvre sur de vraies positions
  if (await an.evaluate(() => !!document.querySelector('#pg-drill [data-p="drill"]'))) {
    await an.click('#pg-drill [data-p="drill"]');
    await until(an, () => !document.getElementById('trainer').hidden, 8000);
    console.log('séance', await an.evaluate(() => ({ dots: document.querySelectorAll('#trainer .tdot').length, title: document.querySelector('#trainer .trn-title').textContent, sub: (document.querySelector('#trainer .trn-side .muted') || {}).textContent })));
    await an.screenshot({ path: path.join(OUT, 'real-v218-drill.png') });
  }
  console.log('erreurs de page', errs);
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
