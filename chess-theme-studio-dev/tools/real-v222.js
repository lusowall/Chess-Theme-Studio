// Vérification sur le vrai chess.com (aucune réponse simulée) : « Retrouver » la cadence de vraies parties d'il y a 3 mois enregistrées
// sans cadence (comme une revue faite depuis la page de la partie), puis l'arbre d'ouvertures sur 200 vraies parties : flèches,
// avis du moteur, entraînement sur la ligne. node tools/real-v222.js <pseudo chess.com>
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const USER = process.argv[2] || 'hikaru';
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(400); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 1000 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host;
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  // deux vraies parties d'il y a 3 mois, gardées sans cadence et datées d'aujourd'hui (la date de la revue)
  const real = await an.evaluate(async (u) => {
    const arch = (await (await fetch(`https://api.chess.com/pub/player/${u}/games/archives`)).json()).archives, m = arch[arch.length - 4];
    const gs = ((await (await fetch(m)).json()).games || []).filter((g) => g.rules === 'chess').slice(0, 2);
    return { month: m.split('/games/')[1], games: gs.map((g) => ({ cc: CX.Lib.ccOf(g.url), tc: CX.Lib.tcOf(g.time_class), tcs: g.time_control, end: g.end_time * 1000, me: String(g.white.username).toLowerCase() === u ? 'w' : 'b', w: g.white.username, b: g.black.username })) };
  }, USER.toLowerCase());
  console.log('vraies parties du mois', real.month, JSON.stringify(real.games.map((g) => [g.cc, g.tc, g.tcs])));
  await an.evaluate(([u, gs]) => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: u }, chessWelcomeSeen: true, cxAuto: { on: false },
    cxLib: gs.map((g) => ({ key: 'cc:' + g.cc, cc: g.cc, at: Date.now(), me: g.me, players: { w: { name: g.w }, b: { name: g.b } }, opening: '', winner: null, status: '', result: '', local: true, acc: null, sum: null, mh: g.cc, n: 40, src: 'review', depth: 14, tc: null, title: '', folder: null })) }, r)), [USER, real.games]);
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#revues`); await an.reload();
  await until(an, () => !!document.querySelector('#tab-revues [data-a="tcfind"]'), 8000);
  const t0 = Date.now(); await an.click('#tab-revues [data-a="tcfind"]');
  await until(an, () => /retrouvée/.test(document.getElementById('tab-revues').innerText), 120000);
  const got = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r(x.cxLib.map((e) => [e.cc, e.tc, e.tcs, e.at])))));
  console.log('« Retrouver » en', Math.round((Date.now() - t0) / 1000), 's :', (document => document)(await an.evaluate(() => (document.querySelector('#tab-revues .tcmsg') || {}).textContent)), JSON.stringify(got));
  console.log('cadences justes :', real.games.every((g) => got.some((x) => x[0] === g.cc && x[1] === g.tc && String(x[2]) === String(g.tcs) && x[3] === g.end)));
  // l'arbre sur 200 vraies parties
  await an.click('.tab[data-tab="open"]'); await an.selectOption('#o-count', '200'); await an.click('#o-load');
  await until(an, () => document.querySelectorAll('#o-tree svg.trsvg g.tra[data-m]').length > 0, 180000);
  console.log('flèches :', await an.evaluate(() => [...document.querySelectorAll('#o-tree g.tra[data-m]')].map((g) => g.dataset.m + ' ' + g.querySelector('line').getAttribute('stroke') + ' ' + (+g.querySelector('line').getAttribute('stroke-width')).toFixed(2))));
  await an.click('#o-tree [data-t="eng"]');
  await until(an, () => /meilleur coup/.test((document.querySelector('#o-tree .treng') || {}).textContent || ''), 90000);
  console.log('moteur :', await an.evaluate(() => document.querySelector('#o-tree .treng').innerText.replace(/\s+/g, ' ')));
  console.log('ligne la plus jouée :', await an.evaluate(() => (document.querySelector('#o-tree .trml') || {}).innerText));
  console.log('à retravailler :', await an.evaluate(() => [...document.querySelectorAll('#o-tree .trsur')].map((x) => x.innerText.replace(/\s+/g, ' ').slice(0, 160))));
  await an.click('#o-tree [data-t="train"]');
  console.log('entraînement :', await until(an, () => !document.getElementById('trainer').hidden, 5000), await an.evaluate(() => ({ items: document.querySelectorAll('#trainer .tdot').length, title: (document.querySelector('#trainer .trn-title') || {}).textContent, sub: (document.querySelector('#trainer .trn-side .muted') || {}).textContent })));
  await an.screenshot({ path: path.join(OUT, 'real-v222-tree.png') });
  console.log('erreurs de page', errs);
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
