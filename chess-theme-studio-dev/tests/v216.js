// v2.16 : la revue, « réessayer » et l'exploration donnent le même verdict pour le même coup (un seul calcul, même profondeur) ;
// une revue faite trop peu profond (analyse groupée rapide) est remise à niveau à l'ouverture ; problèmes Lichess sur mes erreurs.
const { chromium } = require('playwright'); const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const LG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(250); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 900 });
  const asked = [];
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => { const a = r.request().url().split('/batch/')[1].split('?')[0]; asked.push(a); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: 12 }, (_, i) => ({ puzzle: { id: a.slice(0, 3) + i + 'zz', rating: 1500 } })) }) }); });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const errs = [];
  const o = await ctx.newPage(); await o.goto(`chrome-extension://${id}/analyse/analyse.html`); await o.waitForTimeout(500); // page qui charge la bibliothèque et le classement
  // une partie de l'analyse groupée en « rapide » (profondeur 8, évaluations sans lignes du moteur) : la revue doit la remettre à niveau
  await o.evaluate(([lg]) => new Promise((r) => {
    const n = lg.moves.split(' ').length, sans = lg.moves.split(' ');
    const meta = { key: 'cc:live/186394337882', at: Date.now(), me: 'w', players: { w: { name: 'LusoWall', rating: 794 }, b: { name: 'ali8-10', rating: 747 } }, opening: 'London', winner: 'white', status: 'mate', result: '', local: true, acc: null, sum: null, cc: 'live/186394337882', mh: CX.Lib.hash(sans), n, src: 'bulk', depth: 8, title: '', folder: null };
    const data = { sans, evals: CXReview.evalsFromLichess(lg.analysis, n), bestUcis: CXReview.bestFromLichess(lg.analysis, n), vars: null, bookPly: 5, bookExact: true, eng: {}, local: true, depth: 8 };
    chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr' }, chessWelcomeSeen: true, cxLib: [meta], ['cxRev:' + meta.key]: data }, r);
  }), [LG]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await p.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('cc:live/186394337882')}&o=w`);
  ok(await until(p, () => /coups clés vérifiés à \d+$/.test(document.getElementById('engStatus').textContent), 240000), 'revue rouverte puis remise à niveau par le moteur local', await p.evaluate(() => document.getElementById('engStatus').textContent));
  const data = await o.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxLib', 'cxRev:cc:live/186394337882'], (x) => r({ meta: x.cxLib[0], d: x['cxRev:cc:live/186394337882'] }))));
  const plies = Object.keys(data.d.eng).map(Number), shallow = plies.filter((i) => !(data.d.eng[i].played && data.d.eng[i].depth >= 14));
  ok(plies.length >= 60 && !shallow.length && data.meta.depth >= 14, 'chaque coup jugé dans la même recherche, profondeur 14 ou plus (plus de profondeur 8)', { coups: plies.length, tropPeu: shallow.length, profondeur: data.meta.depth });
  const deep = plies.filter((i) => data.d.eng[i].depth >= 18).length;
  ok(deep > 0, 'coups clés vérifiés plus profond (18)', deep);

  // ---- même verdict partout : une erreur des Blancs, son meilleur coup joué dans l'exploration
  const bad = await p.evaluate(() => { const b = [...document.querySelectorAll('#movelist .mv')].find((x) => +x.dataset.p % 2 === 1 && x.querySelector('.cxi-mistake, .cxi-blunder, .cxi-miss')); return b ? +b.dataset.p : null; });
  ok(!!bad, 'une erreur des Blancs dans la liste', bad);
  const i = bad - 1, best = data.d.eng[i].lines[0].uci, played = await p.evaluate((n) => document.querySelector(`#movelist .mv[data-p="${n}"] span`).textContent, bad);
  await p.click('.tabb[data-tab="moves"]'); await p.click(`#movelist .mv[data-p="${bad}"]`); await p.waitForTimeout(200);
  const verdict = await p.evaluate(() => document.querySelector('#comment .t').textContent);
  await p.click(`#movelist .mv[data-p="${i}"]`); await p.waitForTimeout(200);
  await p.click(`#board .sq[data-s="${best.slice(0, 2)}"]`); await p.click(`#board .sq[data-s="${best.slice(2, 4)}"]`);
  ok(await until(p, () => !!document.querySelector('.xline') && /est le meilleur coup/.test(document.querySelector('#comment .t').textContent), 60000), 'le meilleur coup de la revue, joué dans l\'exploration : « meilleur coup »', { revue: verdict, coup: best, exploration: await p.evaluate(() => document.querySelector('#comment .t').textContent) });
  // retour au début de l'exploration, puis le coup de la partie : on retrouve la partie et le verdict de la revue
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
  const g = await p.evaluate((n) => { const C = ChessLib.Chess, c = new C(); const sans = [...document.querySelectorAll('#movelist .mv span')].map((x) => x.textContent).slice(0, n); let m = null; sans.forEach((s, k) => { m = c.move(s); }); return m ? m.from + m.to : null; }, bad);
  await p.click(`#board .sq[data-s="${g.slice(0, 2)}"]`); await p.click(`#board .sq[data-s="${g.slice(2, 4)}"]`); await p.waitForTimeout(400);
  ok(await p.evaluate(([n, v]) => !document.querySelector('.xline') && document.querySelector('#movelist .mv.on').dataset.p === String(n) && document.querySelector('#comment .t').textContent === v, [bad, verdict]), 'le coup de la partie rejoué depuis l\'exploration : retour à la partie, même verdict que la revue', { coup: played, verdict });
  // réessayer : le meilleur coup est accepté
  await p.click('#comment [data-act="retry"]'); await p.waitForTimeout(200);
  await p.click(`#board .sq[data-s="${best.slice(0, 2)}"]`); await p.click(`#board .sq[data-s="${best.slice(2, 4)}"]`); await p.waitForTimeout(400);
  ok(/Bien vu/.test(await p.evaluate(() => document.getElementById('comment').textContent)), 'réessayer : le même meilleur coup est accepté');
  await p.click('#comment [data-act="quit"]');

  // ---- problèmes Lichess sur mes erreurs
  await p.click('.tabb[data-tab="summary"]'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !document.getElementById('btn-puzzles').hidden), 'bouton « Problèmes Lichess sur mes erreurs »');
  await p.click('#btn-puzzles');
  // v2.19 : une ligne par type d'erreur (avec le nombre de fois), un lien vers les problèmes Lichess du type, « 5 ici », et 5 par type en haut
  ok(await until(p, () => document.querySelectorAll('#puzzles .pz-item').length > 0 && !!document.querySelector('#puzzles a[href*="/training/"]'), 20000), 'une ligne par type d\'erreur, avec les problèmes Lichess du même type');
  const pz = await p.evaluate(() => ({ items: document.querySelectorAll('#puzzles .pz-item').length, counts: [...document.querySelectorAll('#puzzles .pz-n')].map((x) => x.textContent), here: document.querySelectorAll('#puzzles [data-pz]').length }));
  ok(pz.items >= 1 && pz.counts.length === pz.items && pz.counts.every((c) => /×\d+/.test(c)) && pz.here === pz.items + 1, 'chaque type : son nombre de fois et « 5 ici » ; en haut, 5 par type', pz);
  await p.screenshot({ path: path.join(OUT, 'v216-puzzles.png') });
  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
