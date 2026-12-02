// Vérification sur les vrais sites (aucune réponse simulée) : une vraie partie chess.com (API publique) analysée puis ouverte dans
// la revue : barre d'action, sortie de la théorie, problèmes Lichess regroupés par type (les vrais, 5 par type), coup jugé avec le
// logo gris, lecture automatique qui s'arrête. node tools/real-v219.js <pseudo chess.com>
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const USER = process.argv[2] || 'hikaru';
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(300); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host, asked = [];
  ctx.on('request', (r) => { if (/lichess\.org\/api\/puzzle\/batch/.test(r.url())) asked.push(r.url().split('/batch/')[1]); });
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate((u) => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: u }, chessWelcomeSeen: true }, r)), USER);
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#ana`); await an.reload(); await an.waitForTimeout(800);
  await an.fill('#a-n', '2'); await an.selectOption('#a-depth', '10'); await an.click('#a-go');
  await until(an, () => !!document.querySelector('#a-result .updone') || !document.getElementById('a-error').hidden, 600000);
  const key = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r(((x.cxLib || []).slice().sort((a, b) => b.at - a.at)[0] || {}).key))));
  console.log('partie', key);
  const rv = await ctx.newPage(); rv.on('pageerror', (e) => errs.push('revue: ' + String(e.message).slice(0, 200)));
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent(key)}`);
  await until(rv, () => !document.getElementById('actbar').hidden, 20000);
  console.log('barre', await rv.evaluate(() => ['btn-practice', 'btn-puzzles', 'btn-theory'].map((k) => (document.getElementById(k).hidden ? '-' : document.getElementById(k).textContent))));
  if (await rv.evaluate(() => !document.getElementById('btn-theory').hidden)) {
    await rv.click('#btn-theory'); await rv.waitForTimeout(400);
    console.log('théorie', await rv.evaluate(() => document.getElementById('explain').innerText.replace(/\s+/g, ' ').slice(0, 400)));
    await rv.screenshot({ path: path.join(OUT, 'real-v219-theory.png') });
  }
  await rv.click('#btn-puzzles');
  await until(rv, () => document.querySelectorAll('#puzzles .pz-item').length > 0 || /Aucune erreur/.test(document.getElementById('puzzles').textContent), 20000);
  console.log('types', await rv.evaluate(() => [...document.querySelectorAll('#puzzles .pz-item')].map((it) => it.querySelector('.pz-row').innerText.replace(/\s+/g, ' '))));
  if (await rv.evaluate(() => !!document.querySelector('#puzzles [data-pz="all"]'))) {
    await rv.click('#puzzles [data-pz="all"]');
    await until(rv, () => !document.getElementById('trainer').hidden, 30000);
    console.log('entraîneur', await rv.evaluate(() => ({ dots: document.querySelectorAll('#trainer .tdot').length, title: document.querySelector('#trainer .trn-top b').textContent, sub: document.querySelector('#trainer .trn-side .muted').textContent })), asked);
    await rv.click('#trainer [data-b="sol"]'); await until(rv, () => !!document.querySelector('#trainer .tdot.shown'), 20000);
    console.log('solution', await rv.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent));
    await rv.screenshot({ path: path.join(OUT, 'real-v219-puzzles.png') });
    await rv.keyboard.press('Escape');
  }
  // rejouer mes erreurs : un coup qui n'est ni le meilleur ni celui de la partie -> logo gris tout de suite, puis le verdict
  if (await rv.evaluate(() => !document.getElementById('btn-practice').hidden)) {
    await rv.click('#btn-practice'); await rv.waitForTimeout(400);
    const mv = await rv.evaluate(() => {
      const map = {}; Object.keys(CX_DEFAULT_PIECES).forEach((p) => { map[CX_DEFAULT_PIECES[p]] = p; });
      const rows = []; for (let r = 8; r >= 1; r--) { let row = '', e = 0; for (const f of 'abcdefgh') { const pc = document.querySelector(`#board .sq[data-s="${f}${r}"] .pc:not(.wpc)`), u = pc && pc.style.backgroundImage.slice(5, -2), k = u && map[u]; if (!k) { e++; continue; } if (e) { row += e; e = 0; } row += k[0] === 'w' ? k[1] : k[1].toLowerCase(); } rows.push(row + (e || '')); }
      const side = /Aux Noirs/.test(document.getElementById('comment').textContent) ? 'b' : 'w', c = new ChessLib.Chess(rows.join('/') + ' ' + side + ' - - 0 1');
      const all = c.moves({ verbose: true }).filter((m) => !m.captured && m.piece !== 'k'); const m = all[Math.floor(all.length / 2)]; return m ? [m.from, m.to] : null;
    });
    if (mv) {
      const t0 = Date.now(); await rv.click(`#board .sq[data-s="${mv[0]}"]`); await rv.click(`#board .sq[data-s="${mv[1]}"]`);
      const spin = await until(rv, (to) => !!document.querySelector(`#board .sq[data-s="${to}"] .bdg.ld`), 800, mv[1]), shownMs = Date.now() - t0;
      await until(rv, () => !document.querySelector('#board .bdg.ld'), 60000);
      console.log('coup', mv.join('-'), 'logo gris', spin, 'affiché en', shownMs, 'ms ; verdict en', Date.now() - t0, 'ms :', await rv.evaluate(() => document.getElementById('comment').innerText.replace(/\s+/g, ' ').slice(0, 160)));
    }
    await rv.keyboard.press('Escape');
  }
  // lecture automatique : s'arrête sur un coup marquant
  await rv.keyboard.press('Home'); await rv.click('#c-play');
  await until(rv, () => document.getElementById('c-play').textContent === '⏵', 120000);
  console.log('lecture arrêtée sur', await rv.evaluate(() => { const on = document.querySelector('#movelist .mv.on'); return on ? on.textContent + ' ' + ((on.querySelector('.cxi') || { getAttribute: () => '' }).getAttribute('class')) : null; }));
  console.log('erreurs de page', errs);
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
