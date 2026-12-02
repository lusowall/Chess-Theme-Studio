// Vérification sur les vrais sites (aucune réponse simulée) : mise à jour de l'historique depuis l'API publique de chess.com,
// Progression, et les vrais problèmes Lichess d'un point faible, résolus sur l'échiquier de la page.
// node tools/real-v217.js <pseudo chess.com> [nombre de parties] [profondeur]
const { launch } = require('../tests/browser');
const path = require('path'), fs = require('fs');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const USER = process.argv[2], N = +(process.argv[3] || 4), D = +(process.argv[4] || 10);
if (!USER) { console.log('usage : node tools/real-v217.js <pseudo> [n] [profondeur]'); process.exit(1); }
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(400); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const errs = [];
  const id = new URL(ctx.serviceWorkers()[0].url()).host;
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate((u) => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: u }, chessWelcomeSeen: true }, r)), USER);
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#ana`); await an.reload(); await an.waitForTimeout(800);
  await an.fill('#a-n', String(N)); await an.selectOption('#a-depth', String(D));
  const t0 = Date.now(); await an.click('#a-go');
  const done = await until(an, () => !!document.querySelector('#a-result .updone') || !document.getElementById('a-error').hidden, 900000);
  const res = await an.evaluate(() => ({ ok: !!document.querySelector('#a-result .updone'), pills: (document.querySelector('#a-result .upills') || {}).textContent, err: document.getElementById('a-error').hidden ? '' : document.getElementById('a-error').textContent }));
  console.log('mise à jour', done, Math.round((Date.now() - t0) / 1000) + ' s', res);
  const lib = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r((x.cxLib || []).map((e) => ({ key: e.key, tc: e.tc, winner: e.winner, status: e.status, depth: e.depth, at: new Date(e.at).toISOString().slice(0, 16), acc: e.acc && e.acc[e.me], opening: e.opening }))))));
  console.log('historique', JSON.stringify(lib, null, 1));
  // relancer : tout doit être repris
  const t1 = Date.now(); await an.click('#a-go');
  await until(an, () => /déjà à jour/.test((document.querySelector('#a-result .upills') || {}).textContent || '') || !document.getElementById('a-error').hidden, 120000);
  console.log('relance', Math.round((Date.now() - t1) / 1000) + ' s', await an.evaluate(() => (document.querySelector('#a-result .upills') || {}).textContent));
  // progression
  await an.click('[data-go="prog"]');
  await until(an, () => !!document.querySelector('#tab-prog .kpi'), 120000); await an.waitForTimeout(1200);
  const prog = await an.evaluate(() => ({ scope: (document.getElementById('pg-scope') || {}).textContent, kpis: [...document.querySelectorAll('#tab-prog .kpi')].map((k) => k.innerText.replace(/\s+/g, ' ')), weak: [...document.querySelectorAll('#tab-prog .weak h4')].map((h) => h.textContent), errors: (document.querySelector('#tab-prog [data-p="allerr"]') || {}).textContent }));
  console.log('progression', JSON.stringify(prog, null, 1));
  await an.screenshot({ path: path.join(OUT, 'real-v217-progress.png'), fullPage: true });
  // vrais problèmes Lichess du point faible n°1 (sinon : thème « mix »)
  const has = await an.evaluate(() => !!document.querySelector('#tab-prog [data-p="puz10"]'));
  if (has) {
    await an.click('#tab-prog [data-p="puz10"]');
    const open = await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length > 0, 20000);
    const p1 = await an.evaluate(() => ({ dots: document.querySelectorAll('#trainer .tdot').length, title: document.querySelector('#trainer .trn-title') && document.querySelector('#trainer .trn-title').textContent, sub: document.querySelector('#trainer .trn-side .muted') && document.querySelector('#trainer .trn-side .muted').textContent, link: [...document.querySelectorAll('#trainer .cxb-acts a')].map((a) => a.href) }));
    console.log('problèmes Lichess', open, p1);
    // la solution, coup par coup, doit se jouer jusqu'au bout sur la vraie position
    await an.click('#trainer [data-b="sol"]');
    const solved = await until(an, () => /Solution|Meilleur coup/.test(document.querySelector('#trainer .cxb-msg').textContent) && !!document.querySelector('#trainer .tdot.shown'), 30000);
    console.log('solution jouée jusqu\'au bout', solved, await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent));
    await an.screenshot({ path: path.join(OUT, 'real-v217-puzzle.png') });
    await an.keyboard.press('Escape');
  } else console.log('pas de point faible net sur ces parties : bouton 10 problèmes absent');
  // la même demande que le bouton, depuis la page de l'extension (CORS + droits d'accès réels)
  console.log('API Lichess depuis la page', await an.evaluate(async () => { const r = await fetch('https://lichess.org/api/puzzle/batch/fork?nb=10&difficulty=normal', { headers: { Accept: 'application/json' } }); const j = r.ok ? await r.json() : null; return { status: r.status, n: j ? j.puzzles.length : 0 }; }));
  // revoir mes erreurs : la première position, meilleur coup de la revue
  const hasErr = await an.evaluate(() => !!document.querySelector('#tab-prog [data-p="allerr"]'));
  if (hasErr) {
    await an.click('#tab-prog [data-p="allerr"]');
    await until(an, () => !document.getElementById('trainer').hidden, 5000);
    console.log('revoir mes erreurs', await an.evaluate(() => ({ dots: document.querySelectorAll('#trainer .tdot').length, title: document.querySelector('#trainer .trn-title').textContent, sub: (document.querySelector('#trainer .trn-side .muted') || {}).textContent })));
    await an.screenshot({ path: path.join(OUT, 'real-v217-mistakes.png') });
  }
  console.log('erreurs de page', errs);
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
