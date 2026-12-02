// v2.21 : pourquoi tu perds (cause de chaque défaite), positions à convertir / tenir contre le moteur, quand tu joues le mieux (et la
// pause conseillée après N parties d'affilée), problèmes ratés en révision, arbre d'ouvertures, plusieurs comptes, rapport HTML discret.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const load = (files) => { const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const ev = (arr) => DEV.concat(['']).map((_, i) => ({ cp: arr[i] != null ? arr[i] : arr[arr.length - 1] }));
const WIN_THEN_LOST = ev([30, 30, 30, 30, 30, 30, 30, 30, 400, 50, -300]); // +4 avant 5.Nc3 (ton erreur), puis perdue
const OPENING_LOST = ev([30, 30, 30, 30, 30, 30, 30, 30, 30, -450]);      // la gaffe 5.Nc3 dans l'ouverture
const EVEN = ev([20]);
const BEST = DEV.map((_, i) => (i === 8 ? 'd2d3' : null));
const PUZ = { pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6', solution: ['h5f7'] };

/* ================================================================ sans navigateur */
const P = load(['analyse/vendor/chess.js', 'review/bookkey.js', 'review/book.js', 'review/classify.js', 'analyse/lib/i18n.js', 'analyse/lib/core.js', 'shared/library.js']);
const A = P.CXA, R = P.CXReview, L = P.CX.Lib;
const repOf = (evals, meta) => A.scoreFromReview(Object.assign({ me: 'w' }, meta), { eng: {} }, R.classify({ sans: DEV, evals, bestUcis: BEST, bookPly: 6, bookExact: true, eng: {} }, { superBrilliant: false, mateMax: 12 }));
{
  const wl = repOf(WIN_THEN_LOST), ol = repOf(OPENING_LOST);
  ok(wl.v === A.REP_V && wl.peak && wl.peak.cp === 400 && wl.moments.some((m) => m.ply === 8 && m.evb === 400 && m.eva === 50), 'résumé v5 : ton meilleur moment (+4) et l\'évaluation avant / après chaque erreur', { peak: wl.peak, m: wl.moments.map((m) => [m.ply, m.evb, m.eva]) });
  const c1 = A.lossCause(Object.assign({}, wl, { result: 'l' })), c2 = A.lossCause(Object.assign({}, ol, { result: 'l' })), c3 = A.lossCause(Object.assign({}, ol, { result: 'l', flag: 'me' }));
  const c4 = A.lossCause({ result: 'l', moments: [], peak: { cp: 50 } }), c5 = A.lossCause({ result: 'l', moments: [{ kind: 'blund', ep: 0.4, phase: 'middlegame', motif: 'fork', evb: 0 }], peak: { cp: 40 } });
  const c6 = A.lossCause({ result: 'l', moments: [{ kind: 'blund', ep: 0.4, phase: 'middlegame', motif: 'fork', tt: true, evb: 0 }], peak: { cp: 40 } });
  ok(c1.cause === 'wasted' && c2.cause === 'opening' && c3.cause === 'flag' && c4.cause === 'slow' && c5.cause === 'tactic' && c6.cause === 'tt',
    'cause d\'une défaite : gagnant gâché, ouverture, au temps, petit à petit, tactique, zeitnot', [c1, c2, c3, c4, c5, c6].map((c) => c.cause));
  const sp = A.convertSpots(Object.assign({}, wl, { result: 'l' })), sp2 = A.convertSpots(Object.assign({}, wl, { result: 'w' }));
  const hold = A.convertSpots({ result: 'l', moments: [{ fen: 'x', evb: -150, eva: -600 }, { fen: 'y', evb: -900, eva: -1000 }] });
  ok(sp.length === 1 && sp[0].goal === 'win' && sp[0].m.ply === 8 && !sp2.length && hold.length === 1 && hold[0].goal === 'hold', 'à rejouer : la position gagnante non convertie (pas si la partie est gagnée), la position tenable perdue', { sp: sp.length, hold: hold.length });
}
{
  // 6 sessions de 3 parties (9 h, 9 h 10, 9 h 20) : les 2 premières gagnées, la 3e perdue -> pause conseillée après 2 parties
  const games = []; for (let d = 0; d < 6; d++) for (let k = 0; k < 3; k++) games.push({ at: new Date(2026, 9, 5 + d, 9, 10 * k).getTime(), result: k < 2 ? 'w' : 'l', acc: k < 2 ? 85 : 60, tc: 'blitz' });
  games.push({ at: new Date(2026, 9, 20, 21, 0).getTime(), result: 'd', acc: null, tc: 'long' });
  const w = A.whenStats(games);
  ok(w.n === 19 && w.part.morning.n === 18 && w.part.evening.n === 1 && w.rank[0].n === 6 && w.rank[2].n === 6 && w.rank[2].score === 0 && w.limit === 2 && w.rank.reduce((s, x) => s + x.n, 0) === 18,
    'quand tu joues le mieux : moment de la journée, rang dans la session (pas la correspondance), pause conseillée après 2 parties', { limit: w.limit, rank: w.rank.map((x) => [x.n, x.score]) });
}
{
  const e1 = { key: 'cc:live/1', me: 'w', players: { w: { name: 'LusoWall' }, b: { name: 'x' } } }, e2 = { key: 'li:abcd1234', me: 'b', players: { w: { name: 'x' }, b: { name: 'Other_LI' } } };
  const accs = L.accountsOf({ platform: 'chesscom', username: 'LusoWall', accounts: [{ platform: 'lichess', username: 'Other_LI' }, { platform: 'chesscom', username: 'lusowall' }] });
  ok(L.acctOf(e1) === 'chesscom:lusowall' && L.acctOf(e2) === 'lichess:other_li' && accs.length === 2 && accs[1].id === 'lichess:other_li', 'comptes : le compte de chaque partie, tes comptes sans doublon', accs);
}

/* ================================================================ dans le navigateur */
const ccPage = (body) => `<!doctype html><html><head><title>chess.com</title></head><body>${body}</body></html>`;
const CC_GAMES = (n) => Array.from({ length: n }, (_, k) => ({ url: 'https://www.chess.com/game/live/99' + k, rules: 'chess', time_class: 'blitz', time_control: '180+2', end_time: Math.floor(Date.now() / 1000) - 3600 * (k + 1), pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 *', white: { username: 'LusoWall', rating: 1210, result: 'win' }, black: { username: 'adv' + k, rating: 1200, result: 'resigned' } }));
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    const u = r.request().url(), nb = +((/[?&]nb=(\d+)/.exec(u) || [])[1] || 5);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: nb }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 900, solution: PUZ.solution, themes: [], initialPly: 5 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  // comptes : l'API de chess.com (LusoWall) et celle de Lichess (Other_LI), simulées
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url();
    if (/games\/archives$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ archives: ['https://api.chess.com/pub/player/lusowall/games/2026/11'] }) });
    if (/games\/2026\/11$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ games: CC_GAMES(3) }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await ctx.route('https://lichess.org/api/games/user/**', (r) => r.fulfill({ status: 200, contentType: 'application/x-ndjson', headers: { 'access-control-allow-origin': '*' },
    body: [1, 2].map((k) => JSON.stringify({ id: 'liGame0' + k, variant: 'standard', speed: 'blitz', status: 'resign', winner: 'black', createdAt: Date.now() - 7200000 * k, lastMoveAt: Date.now() - 7000000 * k, moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7', players: { white: { user: { name: 'advli' }, rating: 1500 }, black: { user: { name: 'Other_LI' }, rating: 1520 } } })).join('\n') + '\n' }));
  await ctx.route('https://www.chess.com/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    const body = /^\/game\/live\//.test(u) ? '<wc-chess-board class="board" style="display:block;width:400px;height:400px"></wc-chess-board><div id="clk">3:00</div><script>let t = 180; setInterval(() => { document.getElementById("clk").textContent = (t--) + " s"; }, 400);</script>' : '<p>page</p>';
    r.fulfill({ status: 200, contentType: 'text/html', body: ccPage(body) });
  });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => localStorage.setItem('cxProgFilters', '1')); // v2.26 : les filtres de la Progression, dépliés
  const now = Date.now();
  await an.evaluate(([dev, wl, ol, even, best, now]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false; s.features.autoLichessAnalysis.review.localDepth = 10;
    const meta = (key, at, winner, flag) => ({ key, at, me: 'w', players: { w: { name: 'LusoWall', rating: 1210 }, b: { name: 'opp-' + key.slice(-3), rating: 1190 } }, opening: 'Italian Game', winner, status: 'resign', result: '', local: true, acc: null, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'review', depth: 14, tc: 'blitz', tcs: '180+2', flag: flag || null, title: '', folder: null });
    const data = (evals) => ({ sans: dev, evals, bestUcis: best, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14 });
    const lib = [meta('mv:gwl', now - 1 * 36e5, 'black'), meta('mv:gol', now - 2 * 36e5, 'black'), meta('mv:gfl', now - 3 * 36e5, 'black', 'me')], o = {};
    o['cxRev:mv:gwl'] = data(wl); o['cxRev:mv:gol'] = data(ol); o['cxRev:mv:gfl'] = data(ol);
    // 6 sessions de 3 parties du matin : 2 gagnées puis 1 perdue
    for (let d = 0; d < 6; d++) for (let k = 0; k < 3; k++) { const key = `mv:s${d}${k}`, t = new Date(now - (d + 2) * 864e5); t.setHours(9, 10 * k, 0, 0); lib.push(meta(key, t.getTime(), k < 2 ? 'white' : 'black')); o['cxRev:' + key] = data(even); }
    chrome.storage.local.set(Object.assign(o, { chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false }, cxLib: lib }), r);
  }), [DEV, WIN_THEN_LOST, OPENING_LOST, EVEN, BEST, now]);

  /* ---------------- Progression : pourquoi tu perds, à rejouer, quand tu joues le mieux */
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => !!document.querySelector('#pg-loss') && !!document.querySelector('#pg-when'), 20000), 'Progression : « Pourquoi tu perds » et « Quand joues-tu le mieux » sont là');
  const loss = await an.evaluate(() => ({ t: document.querySelector('#pg-loss').innerText.replace(/\s+/g, ' '), rows: [...document.querySelectorAll('#pg-loss .lsrow')].map((x) => x.dataset.k) }));
  ok(/9 défaites sur 20 parties/.test(loss.t) && ['flag', 'wasted', 'opening', 'blunder'].every((k) => loss.rows.includes(k) || k === 'blunder') && loss.rows.includes('flag') && loss.rows.includes('wasted') && loss.rows.includes('opening'),
    'pourquoi tu perds : une cause par défaite (au temps, gagnant gâché, ouverture…), en pourcentages', { rows: loss.rows, t: loss.t.slice(0, 200) });
  ok(/1 position\(s\) gagnante\(s\) à convertir · 0 à tenir/.test(loss.t) && !!(await an.$('#pg-cv [data-p="cv"]')), 'à rejouer contre le moteur : la position gagnante non convertie', loss.t.slice(-400));
  const when = await an.evaluate(() => document.querySelector('#pg-when').innerText.replace(/\s+/g, ' '));
  ok(/Matin \(6 h – 12 h\) \d+ %/.test(when) && /3e .*0 %/.test(when) && /fais une pause après 2 partie\(s\)/.test(when), 'quand tu joues le mieux : par moment, par jour, par rang ; pause conseillée après 2 parties', when.slice(0, 400));
  await an.click('#pg-when [data-p="whlimit"]');
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => r(x.chessSettings.features.sessionTracker.sessionLimit === 2))), 4000) && /Pause après 2 partie\(s\) d'affilée/.test(await an.evaluate(() => document.querySelector('#pg-when').innerText)),
    '« Me bloquer après 2 parties » : réglé dans le Studio, la carte le dit');
  // convertir contre le moteur : 10 coups, le moteur répond ; abandon = la position revient demain
  await an.click('#pg-cv [data-p="cv"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && /garde l'avantage \(10 coups contre le moteur\)/.test(document.querySelector('#trainer .cxb-msg').textContent), 8000), 'convertir : la position avant ton erreur, à jouer 10 coups contre le moteur', await an.evaluate(() => (document.querySelector('#trainer .cxb-msg') || {}).textContent));
  ok(/Tu étais à \+4\.0 avant Nc3/.test(await an.evaluate(() => document.querySelector('#trainer .trn-side .muted').textContent)), 'la carte dit l\'avantage que tu avais (+4.0) et le coup qui l\'a gâché');
  await an.click('#trainer .cxb .sq[data-s="d2"]'); await an.click('#trainer .cxb .sq[data-s="d3"]');
  ok(await until(an, () => /encore 9 coup/.test(document.querySelector('#trainer .cxb-msg').textContent), 30000), 'le moteur répond, il te reste 9 coups', await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent));
  await an.click('#trainer [data-b="giveup"]'); await an.waitForTimeout(300);
  const cv = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxCvDrill', (x) => r(Object.values(x.cxCvDrill || {})))));
  ok(cv.length === 1 && cv[0].b === 1 && cv[0].ok === 0, 'abandon : la position revient demain (carte en boîte 1)', cv);
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);

  /* ---------------- problèmes ratés : ils reviennent dans les positions du jour */
  await an.click('#pg-session [data-p="session"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length > 5, 15000), 'séance du jour : positions, position à rejouer et problèmes', await an.evaluate(() => document.querySelectorAll('#trainer .tdot').length));
  const dots = await an.evaluate(() => document.querySelectorAll('#trainer .tdot').length);
  // aller au premier problème Lichess (les 5 derniers) et voir la solution : raté
  await an.click(`#trainer .tdot[data-i="${dots - 5}"]`); await an.waitForTimeout(250);
  await an.click('#trainer [data-b="sol"]'); await an.waitForTimeout(1500);
  const pz = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxPzSaved', 'cxDrill'], (x) => r({ saved: Object.keys(x.cxPzSaved || {}), card: (x.cxDrill || {})['pz:pz0'] }))));
  ok(pz.saved.includes('pz:pz0') && pz.card && pz.card.b === 1, 'problème raté : gardé, avec sa carte (il revient demain)', pz);
  await an.keyboard.press('Escape');
  ok(await until(an, () => /🧩 1 problème\(s\) raté\(s\)/.test(document.querySelector('#pg-drill').innerText), 8000), 'positions du jour : « 🧩 1 problème raté »', await an.evaluate(() => document.querySelector('#pg-drill .upills').innerText.replace(/\s+/g, ' ')));
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxDrill', (x) => { const d = x.cxDrill; d['pz:pz0'].due = Date.now() - 1000; chrome.storage.local.set({ cxDrill: d }, r); })));
  await an.reload(); await until(an, () => !!document.querySelector('#pg-drill [data-p="drill"]'), 15000);
  await an.click('#pg-drill [data-p="drill"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden, 8000) && await an.evaluate(() => [...document.querySelectorAll('#trainer .tdot')].length >= 2), 'séance des positions du jour ouverte');
  const titles = []; const n2 = await an.evaluate(() => document.querySelectorAll('#trainer .tdot').length);
  for (let k = 0; k < n2; k++) { await an.click(`#trainer .tdot[data-i="${k}"]`); await an.waitForTimeout(120); titles.push(await an.evaluate(() => document.querySelector('#trainer .trn-title').textContent)); }
  ok(titles.some((t) => /Problème raté, à revoir/.test(t)), 'le problème raté revient dans les positions du jour', titles);
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);

  /* ---------------- rapport HTML, très discret */
  const htmlBtn = await an.evaluate(() => { const b = document.querySelector('[data-p="html"]'); return b ? { t: b.textContent, cls: b.className, op: getComputedStyle(b).opacity } : null; });
  ok(htmlBtn && htmlBtn.t === 'html' && /tiny/.test(htmlBtn.cls) && +htmlBtn.op < 0.7, 'rapport : un tout petit bouton « html » à côté de l\'export .txt', htmlBtn);
  const [dl] = await Promise.all([an.waitForEvent('download'), an.click('[data-p="html"]')]);
  const hp = path.join(os.tmpdir(), 'cts-' + Date.now() + '.html'); await dl.saveAs(hp); const html = fs.readFileSync(hp, 'utf8'); try { fs.unlinkSync(hp); } catch (e) { /* déjà parti */ }
  ok(/^<!doctype html>/.test(html) && /Bilan de LusoWall/.test(html) && /Pourquoi tu perds/.test(html) && /Quand joues-tu le mieux/.test(html) && !/<button/.test(html) && !/Ta séance du jour/.test(html) && /\.card\{/.test(html),
    'rapport : une page autonome (styles inclus), le bilan sans l\'entraînement ni les boutons', { size: html.length, name: dl.suggestedFilename() });

  /* ---------------- arbre d'ouvertures (onglet Ouvertures) */
  await an.evaluate(() => new Promise((r) => {
    const g = (mv, result, color) => ({ opening: 'x', color: color || 'w', result, timeClass: 'blitz', mv });
    const games = [g('e4 e5 Nf3 Nc6 Bc4', 'w'), g('e4 e5 Nf3 Nc6 Bc4', 'w'), g('e4 e5 Nf3 Nc6 Bb5', 'd'), g('e4 c5 Nf3 d6', 'l'), g('e4 c5 Nf3 d6', 'l'), g('e4 c5 Nf3 Nc6', 'l'), g('d4 d5 c4', 'w'), g('d4 Nf6 c4', 'w'), g('e4 e5', 'w', 'b'), g('d4 d5', 'l', 'b')];
    chrome.storage.local.set({ chessOpeningsCache: { key: 'chesscom:lusowall', t: Date.now(), games, elo: 1200 } }, r);
  }));
  await an.reload(); await an.click('.tab[data-tab="open"]');
  ok(await until(an, () => document.querySelectorAll('#o-tree .trtab tr[data-m]').length === 2, 8000), 'arbre : 2 premiers coups avec les Blancs (1.e4, 1.d4)', await an.evaluate(() => [...document.querySelectorAll('#o-tree .trtab tr[data-m]')].map((t) => t.innerText.replace(/\s+/g, ' '))));
  const e4 = await an.evaluate(() => document.querySelector('#o-tree tr[data-m="e4"]').innerText.replace(/\s+/g, ' '));
  ok(/1\.e4 ★ ton coup 6 42 %/.test(e4) && /📖/.test(e4), '1.e4 : ton coup habituel, 6 parties, ton score 42 % (2 victoires, 1 nulle, 3 défaites), coup du livre', e4);
  await an.click('#o-tree tr[data-m="e4"]'); await an.waitForTimeout(150);
  const after = await an.evaluate(() => ({ head: document.querySelector('#o-tree .trmoves > b').textContent, rows: [...document.querySelectorAll('#o-tree .trtab tr[data-m]')].map((t) => t.dataset.m + (t.classList.contains('hurt') ? '!' : '')), path: document.querySelector('#o-tree .trpath').innerText.replace(/\s+/g, ' ') }));
  ok(/Ce que jouent tes adversaires/.test(after.head) && after.rows.join() === 'e5,c5!' && /Départ › 1\.e4/.test(after.path), 'après 1.e4 : les réponses de tes adversaires ; 1…c5 « te gêne » (0 % sur 3 parties)', after);
  ok(/1\.e4 c5 : 0 % sur 3 parties/.test(await an.evaluate(() => [...document.querySelectorAll('#o-tree .trsur')].map((x) => x.innerText).join(' '))), 'les coups adverses qui te gênent : 1.e4 c5');
  await an.click('#o-tree .tree .seg [data-tc="b"]'); await an.waitForTimeout(150);
  ok(await an.evaluate(() => /Ce que jouent tes adversaires/.test(document.querySelector('#o-tree .trmoves > b').textContent) && document.querySelectorAll('#o-tree .trtab tr[data-m]').length === 2), 'avec les Noirs : les premiers coups de tes adversaires');
  await an.screenshot({ path: path.join(OUT, 'v221-tree.png') });

  /* ---------------- plusieurs comptes : profil, mise à jour (les deux API), filtres */
  await an.click('#p-edit'); // v2.24 : le profil est replié sur une ligne quand le pseudo est connu
  await an.fill('#pa-user', 'Other_LI'); await an.selectOption('#pa-plat', 'lichess'); await an.click('#pa-add');
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessAnalysisProfile', (x) => r((x.chessAnalysisProfile.accounts || []).some((a) => a.platform === 'lichess' && a.username === 'Other_LI')))), 5000), 'autre compte gardé dans le profil (Lichess · Other_LI)');
  const accTxt = await an.evaluate(() => document.getElementById('p-accts').innerText.replace(/\s+/g, ' '));
  ok(/Lichess · Other_LI/.test(accTxt), 'la carte du profil le montre', accTxt.slice(0, 160));
  await an.click('.tab[data-tab="ana"]'); await an.fill('#a-n', '3');
  ok(await until(an, () => /Sur tes 5 dernières parties/.test(document.getElementById('a-preview').textContent), 15000), 'mise à jour : les parties des deux comptes (3 chess.com + 2 Lichess)', await an.evaluate(() => document.getElementById('a-preview').innerText.replace(/\s+/g, ' ')));
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => chrome.storage.local.get('cxRev:' + x.cxLib[0].key, (d) => { const e = Object.assign({}, x.cxLib[0], { key: 'li:liGame01', mh: 'z', players: { w: { name: 'advli', rating: 1500 }, b: { name: 'Other_LI', rating: 1520 } }, me: 'b', at: Date.now() }); chrome.storage.local.set({ cxLib: [e].concat(x.cxLib), 'cxRev:li:liGame01': d['cxRev:' + x.cxLib[0].key] }, r); }))));
  await an.click('.tab[data-tab="revues"]');
  ok(await until(an, () => [...document.querySelectorAll('#tab-revues [data-hf="a"]')].length === 3, 6000), 'historique : filtre « Compte » (tous, ♟ lusowall, ♞ other_li)');
  await an.click('#tab-revues [data-hf="a"][data-v="lichess:other_li"]'); await an.waitForTimeout(200);
  ok(await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length === 1), 'historique filtré sur le compte Lichess : 1 partie');
  await an.click('#tab-revues [data-hf="a"][data-v="all"]');
  await an.click('.tab[data-tab="prog"]');
  ok(await until(an, () => [...document.querySelectorAll('[data-pf="acct"]')].length === 3, 15000), 'Progression : filtre « Compte » aussi');
  await an.click('[data-pf="acct"][data-v="lichess:other_li"]');
  ok(await until(an, () => /Bilan de tes 1 dernières parties|tes 1 dernières parties/.test((document.getElementById('pg-scope') || {}).textContent || ''), 15000), 'Progression sur le compte Lichess : sa seule partie', await an.evaluate(() => (document.getElementById('pg-scope') || {}).textContent));
  await an.click('[data-pf="acct"][data-v="all"]');

  /* ---------------- pause après N parties d'affilée (réglée plus haut à 2) : sur le site */
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings); s.features.sessionTracker.enabled = true; chrome.storage.local.set({ chessSettings: s, chessDaily: null }, r); })));
  const gp = await ctx.newPage(); watch(gp, 'partie');
  for (const g of ['777', '778']) {
    await gp.goto('https://www.chess.com/game/live/' + g); await gp.waitForTimeout(5500);
    await gp.evaluate(() => { const d = document.createElement('div'); d.className = 'game-over-modal-shell-content'; d.style.cssText = 'display:block;width:400px;height:200px'; d.textContent = 'Vous avez gagné !'; document.body.appendChild(d); });
    await gp.waitForTimeout(1500);
  }
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessTiltBlock', (x) => r(!!x.chessTiltBlock && x.chessTiltBlock.why === 'session' && x.chessTiltBlock.n === 2))), 8000), '2 parties d\'affilée (même gagnées) : pause, comme demandé');
  // v2.27 : la page de la partie reste visible, le bandeau de pause dit pourquoi (au survol) ; la page « jouer en ligne » est recouverte
  ok(await until(gp, () => { const p = document.getElementById('cx-tilt-pill'); return !!p && /2 parties d'affilée/.test(p.shadowRoot.querySelector('.p').title) && !document.getElementById('cx-tilt-block'); }, 5000), 'la page de la partie reste visible ; le bandeau de pause dit « 2 parties d\'affilée »');
  await gp.goto('https://www.chess.com/play/online');
  ok(await until(gp, () => !!document.getElementById('cx-tilt-block') && /2 parties d'affilée/.test(document.getElementById('cx-tilt-block').shadowRoot.textContent), 6000), 'jouer en ligne : le compte à rebours dit « 2 parties d\'affilée »');
  await gp.screenshot({ path: path.join(OUT, 'v221-session.png') });
  const op = await ctx.newPage(); watch(op, 'studio');
  await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(800);
  ok(await op.evaluate(() => document.getElementById('fSessLim').value === '2'), 'Studio › Outils : « Pause aussi après 2 parties d\'affilée »');

  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
