// Bouton 🔬 dans la liste de parties chess.com, liens du hub à ton nom, courbe de progression, bouton « Mes revues » du popup.
const { chromium } = require('playwright'); const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const LG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
const sans = LG.moves.split(' '), body = sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s + ` {[%clk 0:02:5${i % 10}]}`).join(' ');
const PGN = `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "LusoWall"]\n[Black "ali8-10"]\n[Result "1-0"]\n\n${body} 1-0`;
const row = (href, label) => `<div class="game-history-games-row" style="position:relative;height:60px"><a class="game-history-games-row-link" href="${href}" style="position:absolute;inset:0;z-index:0"></a><div class="game-players-component"><div class="cc-user-username-component">LusoWall</div> ${label}</div><div class="game-history-games-actions" style="position:relative;z-index:1"><button>♡</button></div></div>`;
const ARCHIVE = `<!doctype html><html><body><div class="game-history-games-component">${row('/game/live/186394337882', 'contre ali8-10')}${row('/game/daily/999999', 'partie en cours')}</div></body></html>`;
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 820 });
  let api = 0;
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: /games\/archive/.test(r.request().url()) ? ARCHIVE : '<!doctype html><html><body><p>accueil</p></body></html>' }));
  await ctx.route('https://api.chess.com/**', (r) => {
    api++; const u = r.request().url(), cors = { 'access-control-allow-origin': '*' };
    if (/\/games\/archives$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ archives: ['https://api.chess.com/pub/player/lusowall/games/2026/10', 'https://api.chess.com/pub/player/lusowall/games/2026/11'] }) });
    if (/\/2026\/11$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ games: [{ url: 'https://www.chess.com/game/live/186394337882', pgn: PGN, eco: 'https://www.chess.com/openings/Queens-Pawn-Opening-Accelerated-London-System-2...e6-3.e3', time_class: 'blitz', time_control: '180', end_time: 1793600000, white: { username: 'LusoWall', rating: 794, result: 'win' }, black: { username: 'ali8-10', rating: 747, result: 'checkmated' } }] }) });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ games: [] }) });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const errs = [];
  const o = await ctx.newPage(); o.on('pageerror', (e) => errs.push('options: ' + e.message));
  await o.goto(`chrome-extension://${id}/options/options.html`); await o.waitForTimeout(500);
  await o.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true }, r)));
  await o.reload(); await o.waitForTimeout(800);
  // ---- réglages : bouton actif, méthode locale, hub avec liens à ton nom
  await o.click('.nav[data-tab="tab-abtn"]'); await o.waitForTimeout(300); await o.check('#fLichess'); await o.check('input[name=amethod][value=local]');
  await o.click('.nav[data-tab="tab-hub"]'); await o.waitForTimeout(300); await o.check('#hubEnabled');
  await o.evaluate(() => ['chesscom-stats', 'chesscom-archive'].forEach((k) => document.querySelector(`#hubPresets input[data-id="${k}"]`).click()));
  await o.waitForTimeout(300);
  const prev = await o.evaluate(() => [...document.getElementById('hubPreview').shadowRoot.querySelectorAll('a.l')].map((a) => a.getAttribute('href')));
  ok(prev.includes('https://www.chess.com/member/lusowall/stats') && prev.includes('https://www.chess.com/games/archive/lusowall'), 'hub : liens à ton nom dans l\'aperçu', prev);
  ok(/member\/lusowall\/stats/.test(await o.evaluate(() => document.querySelector('#hubPresets input[data-id="chesscom-stats"]').closest('label').textContent)), 'hub : l\'adresse affichée contient ton pseudo');
  await o.click('#btn-save'); await o.waitForTimeout(300);
  // ---- liste de parties chess.com : bouton 🔬
  const cc = await ctx.newPage(); cc.on('pageerror', (e) => errs.push('chess.com: ' + e.message));
  await cc.goto('https://www.chess.com/games/archive/lusowall'); await cc.waitForTimeout(2500);
  ok(await cc.evaluate(() => document.querySelectorAll('.cx-row-review').length) === 2, 'un bouton 🔬 par partie de la liste');
  const before = ctx.pages().length;
  // relié par le port de débogage, un nouvel onglet peut mettre quelques secondes à être vu (machine chargée) : on l'attend
  const tabOf = async (re, ms) => { for (let t = 0; t < ms; t += 250) { const p = ctx.pages().find((x) => re.test(x.url())); if (p) return p; await cc.waitForTimeout(250); } return null; };
  await cc.click('.game-history-games-row:nth-child(1) .cx-row-review');
  const rv = await tabOf(/review\.html\?local=/, 10000);
  ok(!!rv && /wn=LusoWall/.test(rv.url()) && /bn=ali8-10/.test(rv.url()) && /o=w/.test(rv.url()), 'clic 🔬 : revue ouverte avec les pseudos (sans ouvrir la partie)', rv && rv.url().split('?')[1]);
  ok(cc.url().endsWith('/games/archive/lusowall'), 'la page de la liste n\'a pas changé (le lien de la ligne n\'est pas suivi)');
  if (rv) ok(await (async () => { for (let i = 0; i < 300; i++) { if (await rv.evaluate(() => !document.getElementById('summaryPane').hidden)) return true; await rv.waitForTimeout(400); } return false; })(), 'revue locale complète, 75 coups', await rv.evaluate(() => document.querySelectorAll('#movelist .mv').length));
  if (rv) {
    const op = await rv.evaluate(() => ({ name: document.getElementById('openingName').textContent, book: [...document.querySelectorAll('#summary .rw')].filter((r) => r.querySelector('.lb2').textContent === 'Théorique').map((r) => [...r.querySelectorAll('.n')].map((x) => +x.textContent))[0] }));
    ok(/^Queen's Pawn Opening Accelerated London System/.test(op.name) && op.book && op.book[0] === 3 && op.book[1] === 2, 'ouverture et coups théoriques comme le bilan chess.com (3 / 2)', op);
  }
  // la revue est rangée avec la cadence, le résultat et la date lus dans l'archive chess.com
  const kept = await o.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r((x.cxLib || []).find((e) => e.key === 'cc:live/186394337882') || null))));
  ok(kept && kept.tc === 'blitz' && kept.winner === 'white' && kept.at === 1793600000000 && kept.local === true, 'revue rangée dans l\'historique avec sa cadence (blitz), son résultat et la date de la partie', kept && { tc: kept.tc, winner: kept.winner, at: kept.at });
  const clkSaved = await o.evaluate(() => new Promise((r) => chrome.storage.local.get('cxRev:cc:live/186394337882', (x) => { const d = x['cxRev:cc:live/186394337882']; r(d && d.clk ? [d.clk.length, d.clk[0], d.clk[1]] : null); })));
  ok(kept && kept.hasClk && kept.tcs === '180' && clkSaved && clkSaved[0] === 75 && clkSaved[0 + 1] === 170 && clkSaved[2] === 171, 'la revue garde aussi la pendule de la partie (lue dans le PGN de l\'archive)', { tcs: kept && kept.tcs, clk: clkSaved });
  // la même partie une 2e fois : rouverte depuis l'historique, rien n'est recalculé
  await cc.bringToFront(); await cc.waitForTimeout(4200); // le bouton reprend son 🔬 après 4 s
  await cc.click('.game-history-games-row:nth-child(1) .cx-row-review');
  let again = null, sawDone = false; // le bouton dit « déjà faite » pendant 4 s : on le lit pendant qu'on attend l'onglet
  for (let i = 0; i < 40 && !(again && sawDone); i++) {
    await cc.waitForTimeout(250);
    again = again || ctx.pages().find((x) => /review\.html\?saved=/.test(x.url()));
    sawDone = sawDone || await cc.evaluate(() => /déjà faite/.test(document.querySelectorAll('.cx-row-review')[0].title));
  }
  ok(!!again && /saved=cc%3Alive%2F186394337882/.test(again.url()) && sawDone, '2e clic : la revue enregistrée se rouvre (pas de nouvelle analyse)', again && again.url().split('?')[1]);
  if (again) ok(await (async () => { for (let i = 0; i < 40; i++) { if (await again.evaluate(() => !document.getElementById('summaryPane').hidden && document.getElementById('wait').hidden)) return true; await again.waitForTimeout(250); } return false; })(), 'revue rouverte tout de suite, sans calcul');
  await cc.bringToFront(); await cc.click('.game-history-games-row:nth-child(2) .cx-row-review'); await cc.waitForTimeout(1500);
  const warn = await cc.evaluate(() => { const b = document.querySelectorAll('.cx-row-review')[1]; return { t: b.textContent, title: b.title }; });
  ok(warn.t === '⚠' && /introuvable/.test(warn.title), 'partie absente de l\'API (en cours) : refusée', warn);
  // ---- hub sur le site, avec ton pseudo
  await cc.evaluate(() => { const h = document.getElementById('cx-hub'); h.shadowRoot.querySelector('[data-act="toggle"]').click(); }); await cc.waitForTimeout(500);
  const hubLinks = await cc.evaluate(() => [...document.getElementById('cx-hub').shadowRoot.querySelectorAll('a.l')].map((a) => a.getAttribute('href')));
  ok(hubLinks.includes('https://www.chess.com/member/lusowall/stats'), 'hub sur chess.com : liens à ton nom', hubLinks);
  await cc.screenshot({ path: path.join(OUT, 'extras-archive.png') });
  // ---- page Analyse : l'historique (une ligne par partie) et « Progression » (bilan de toutes les parties + courbe)
  if (rv) await rv.waitForTimeout(500);
  const seed = await o.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => {
    const l = x.cxLib || [], base = l[0], out = {};
    const more = [62.5, 58.1, 70.3].map((a, i) => Object.assign({}, base, { key: 'test:' + i, cc: null, mh: 'test' + i, at: Date.now() - (i + 1) * 864e5, acc: { w: a, b: 50 } }));
    chrome.storage.local.get('cxRev:' + base.key, (d) => { more.forEach((m) => { out['cxRev:' + m.key] = d['cxRev:' + base.key]; }); out.cxLib = l.concat(more); chrome.storage.local.set(out, () => r(l.length + more.length)); });
  })));
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push('analyse: ' + e.message));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#revues`); await an.waitForTimeout(1500);
  const rowsN = await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length);
  await an.click('.tab[data-tab="prog"]');
  await (async () => { for (let i = 0; i < 60; i++) { if (await an.evaluate(() => !!document.querySelector('#tab-prog .prog svg'))) return; await an.waitForTimeout(250); } })();
  await an.waitForTimeout(800);
  const prog = await an.evaluate(() => ({ dots: document.querySelectorAll('#tab-prog .prog svg circle').length, trend: (document.querySelector('#tab-prog .prog .row .muted') || {}).textContent, games: (document.querySelector('#tab-prog .kpi b') || {}).textContent }));
  ok(prog.dots === seed && /Moyenne/.test(prog.trend || '') && rowsN === seed && +prog.games === seed, 'historique : une ligne par partie ; Progression : un point par partie, bilan de toutes les parties', Object.assign({ rows: rowsN }, prog));
  await an.screenshot({ path: path.join(OUT, 'extras-progress.png'), fullPage: true });
  // ---- popup : « Mes revues »
  const pp = await ctx.newPage(); await pp.goto(`chrome-extension://${id}/popup/popup.html`); await pp.waitForTimeout(600);
  ok(/Historique/.test(await pp.evaluate(() => document.getElementById("btn-reviews").textContent)), "popup : bouton « Historique » (ex-« Mes revues »)");
  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
