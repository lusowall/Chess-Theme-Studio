// v2.18 : aperçu avant la mise à jour (et temps estimé), pendule gardée avec chaque partie, gestion du temps, tendance contre les
// parties d'avant, niveau des problèmes Lichess (Elo puis résultats), positions du jour en répétition espacée + bouton du hub.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const LG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
const SANS = LG.moves.split(' ');
const GAME_N = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'];
const hms = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String((s % 60).toFixed(1)).padStart(4, '0')}`;
const pgnClk = (sans, clk, w, b, res) => `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${res}"]\n\n${sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : `${Math.floor(i / 2) + 1}... `) + s + ` {[%clk ${hms(clk[i])}]}`).join(' ')} ${res}`;
const CLK_A = SANS.map((_, i) => Math.max(0.5, Math.round((180 - 2.45 * i) * 10) / 10)), CLK_N = GAME_N.map((_, i) => 600 - 30 * i);
const PUZ = { pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6', solution: ['h5f7'] }; // mat du berger : un coup
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(250); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const asked = [];
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    asked.push(r.request().url().split('/batch/')[1]);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: 10 }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 900 + k, solution: PUZ.solution, themes: ['fork'], initialPly: 5 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><p>liste</p></body></html>' }));
  const end = Math.floor(Date.now() / 1000) - 3600;
  const games = [
    { url: 'https://www.chess.com/game/live/186394337882', pgn: pgnClk(SANS, CLK_A, 'LusoWall', 'ali8-10', '1-0'), time_class: 'blitz', time_control: '180', rules: 'chess', end_time: end, eco: 'https://www.chess.com/openings/Queens-Pawn-Opening-Accelerated-London-System-2...e6-3.e3', white: { username: 'LusoWall', rating: 794, result: 'win' }, black: { username: 'ali8-10', rating: 747, result: 'timeout' } },
    { url: 'https://www.chess.com/game/live/186400000009', pgn: pgnClk(GAME_N, CLK_N, 'LusoWall', 'opp-n', '0-1'), time_class: 'rapid', time_control: '600+5', rules: 'chess', end_time: end + 600, eco: 'https://www.chess.com/openings/Sicilian-Defense-Najdorf-Variation', white: { username: 'LusoWall', rating: 800, result: 'timeout' }, black: { username: 'opp-n', rating: 810, result: 'win' } }
  ];
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url(), j = (b) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (/\/games\/archives$/.test(u)) return j({ archives: ['https://api.chess.com/pub/player/lusowall/games/2026/11'] });
    if (/\/games\/2026\/11$/.test(u)) return j({ games });
    return j({});
  });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => localStorage.setItem('cxProgFilters', '1')); // v2.26 : les filtres de la Progression, dépliés
  // historique : la partie A analysée à 8 (sera refaite), et 16 parties plus anciennes dont les résumés sont prêts :
  // 8 récentes avec 1 fourchette ratée chacune, 8 d'avant avec 4 (la tendance doit baisser), précision 80 % contre 60 %
  await an.evaluate(([lg, now]) => new Promise((r) => {
    const n = lg.moves.split(' ').length, sans = lg.moves.split(' '), H = CX.Lib.hash, z = () => Object.fromEntries(CXReview.CLASSES.map((k) => [k, 0]));
    const P0 = () => ({ moves: 0, inacc: 0, mist: 0, miss: 0, blund: 0, loss: 0 });
    const fen6 = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', fen8 = 'r1bqkb1r/ppp2ppp/2n2n2/3pp1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 5';
    const mo = (ply, j) => (j % 2 ? { ply, no: Math.floor(ply / 2) + 1, san: 'exd5', uci: 'e4d5', best: 'Bxd5', bestUci: 'c4d5', fen: fen8 } : { ply, no: Math.floor(ply / 2) + 1, san: 'Ng5', uci: 'f3g5', best: 'd4', bestUci: 'd2d4', fen: fen6 });
    const out = { chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true };
    const A = { key: 'cc:live/186394337882', at: now - 864e5, me: 'w', players: { w: { name: 'LusoWall', rating: 794 }, b: { name: 'ali8-10', rating: 747 } }, opening: 'London', winner: 'white', status: '', result: '', local: true, acc: null, sum: null, cc: 'live/186394337882', mh: H(sans), n, src: 'bulk', depth: 8, tc: null, title: '', folder: null };
    out['cxRev:' + A.key] = { sans, evals: CXReview.evalsFromLichess(lg.analysis, n), bestUcis: CXReview.bestFromLichess(lg.analysis, n), vars: null, bookPly: 5, bookExact: true, eng: {}, local: true, depth: 8 };
    const idx = [A];
    for (let i = 0; i < 16; i++) {
      const k = i < 8 ? 1 : 4, key = 'mv:t' + i, sum = { w: Object.assign(z(), { mistake: k, best: 6 }), b: z() };
      idx.push({ key, at: now - (i + 2) * 864e5, me: 'w', players: { w: { name: 'LusoWall', rating: 850 }, b: { name: 'adv' + i, rating: 860 } }, opening: 'Two Knights', winner: 'black', status: '', result: '', local: true, acc: { w: i < 8 ? 80 : 60, b: 70 }, sum, cc: null, mh: 'h' + i, n: 12, src: 'bulk', depth: 10, tc: 'blitz', title: '', folder: null });
      const moments = Array.from({ length: k }, (_, j) => Object.assign(mo(6 + 2 * j, j), { kind: 'mist', cls: 'mistake', phase: 'opening', loss: 120, ep: 0.12, motif: 'fork', how: 'missed', prev: null, lines: null, depth: 10, left: null, spent: null, tt: false }));
      out['cxRep:' + key] = { v: CXA.REP_V, color: 'w', plies: 12, acpl: 30, accuracy: i < 8 ? 80 : 60, eval20: 0, phases: { opening: Object.assign(P0(), { moves: 6, mist: k, loss: 120 * k }), middlegame: P0(), endgame: P0() }, moments, endgame: null, time: null };
    }
    out.cxLib = idx; chrome.storage.local.set(out, r);
  }), [LG, Date.now()]);

  // ---------------- aperçu avant la mise à jour : ce qui sera repris, ajouté, refait, et le temps que ça prendra
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#ana`); await an.reload();
  await an.fill('#a-n', '2'); await an.selectOption('#a-depth', '10');
  ok(await until(an, () => /1 nouvelle/.test(document.getElementById('a-preview').textContent) && /1 à refaire \(prof\. 8 → 10\)/.test(document.getElementById('a-preview').textContent), 15000), 'aperçu : 1 nouvelle partie, 1 à refaire plus profond', await an.evaluate(() => document.getElementById('a-preview').textContent));
  ok(/environ \d|moins d'une minute/.test(await an.evaluate(() => document.getElementById('a-preview').textContent)), 'aperçu : temps estimé');
  await an.click('#a-go');
  ok(await until(an, () => !!document.querySelector('#a-result .updone'), 300000), 'historique mis à jour');
  const st1 = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(null, (x) => { const A = x.cxLib.find((e) => e.key === 'cc:live/186394337882'), N = x.cxLib.find((e) => e.key === 'cc:live/186400000009'); r({ A: A && { tcs: A.tcs, flag: A.flag, hasClk: A.hasClk, clk: (x['cxRev:' + A.key].clk || []).length, last: (x['cxRev:' + A.key].clk || []).slice(-1)[0] }, N: N && { tcs: N.tcs, flag: N.flag, hasClk: N.hasClk, clk: (x['cxRev:' + N.key].clk || []).length }, speed: x.cxSpeed }); })));
  ok(st1.A && st1.A.tcs === '180' && st1.A.flag === 'opp' && st1.A.hasClk && st1.A.clk === 75 && st1.A.last === 0.5 && st1.N && st1.N.tcs === '600+5' && st1.N.flag === 'me' && st1.N.clk === 10, 'pendule gardée avec chaque partie (temps après chaque demi-coup), cadence chiffrée, partie perdue au temps', st1);
  ok(st1.speed && st1.speed[10] > 0, 'vitesse de la machine mesurée pour la profondeur 10 (estimations suivantes)', st1.speed);
  ok(await until(an, () => /Tout est déjà à jour/.test(document.getElementById('a-preview').textContent), 15000), 'après la mise à jour, l\'aperçu dit que tout est à jour');

  // ---------------- progression sur 10 parties : écart avec les 8 d'avant, tendance du point faible, gestion du temps
  await an.click('.tab[data-tab="prog"]');
  await until(an, () => !!document.querySelector('#tab-prog [data-pf="n"][data-v="10"]'), 30000);
  await an.click('#tab-prog [data-pf="n"][data-v="10"]');
  ok(await until(an, () => !!document.querySelector('#tab-prog .weak') && !document.querySelector('#tab-prog .bar'), 60000), 'progression sur 10 parties');
  await an.waitForTimeout(900);
  const pr = await an.evaluate(() => ({ delta: [...document.querySelectorAll('#tab-prog .kpi .delta')].map((d) => d.className + ' ' + d.textContent), trend: [...document.querySelectorAll('#tab-prog .weak')].filter((w) => /Fourchette/.test(w.querySelector('h4').textContent)).map((w) => (w.querySelector('.trend') || {}).className + ' ' + (w.querySelector('.trend') || {}).textContent)[0], tm: (document.querySelector('#tab-prog .tm') || {}).innerText }));
  ok(pr.delta.some((d) => /up/.test(d) && /\+\d+\.\d vs les 8 d'avant/.test(d)), 'précision moyenne : écart avec les 8 parties d\'avant (en vert, c\'est mieux)', pr.delta);
  ok(/trend down/.test(pr.trend || '') && /% de moins que tes 8 parties d'avant/.test(pr.trend), 'fourchettes : tendance en baisse par rapport aux parties d\'avant', pr.trend);
  ok(/Ta gestion du temps/.test(pr.tm || '') && /2 parties avec la pendule/.test(pr.tm) && /parties perdues au temps/.test(pr.tm) && /Temps moyen par coup/.test(pr.tm), 'gestion du temps : les 2 parties avec la pendule', (pr.tm || '').slice(0, 300));
  await an.waitForTimeout(1500); await an.screenshot({ path: path.join(OUT, 'v218-progress.png'), fullPage: true }); // après les animations d'apparition

  // ---------------- niveau des problèmes : d'après ton Elo (850 : très facile), puis plus dur après 10 réussis du premier coup
  ok(await an.evaluate(() => document.getElementById('pg-lvl').value === '0' && document.getElementById('pg-lvl-auto').checked), 'niveau de départ d\'après ton Elo (≈ 850 : très facile, auto)', await an.evaluate(() => document.getElementById('pg-lvl').value));
  const forkPuz = () => an.locator('#tab-prog .weak', { hasText: 'Fourchettes' }).locator('[data-p="puz10"]').click();
  await forkPuz();
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 10, 15000) && /difficulty=easiest/.test(asked.join(' ')), 'problèmes demandés au niveau « très facile »', asked);
  for (let k = 0; k < 10; k++) {
    await an.click('#trainer .trn-board .sq[data-s="h5"]'); await an.click('#trainer .trn-board .sq[data-s="f7"]');
    await until(an, () => document.querySelectorAll('#trainer .tdot.clean').length > 0 && /résolu|meilleur/.test(document.querySelector('#trainer .cxb-msg').textContent), 3000);
    await an.click('#trainer [data-t="next"]'); await an.waitForTimeout(150);
  }
  const lv = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxPuzLevel', (x) => r(x.cxPuzLevel))));
  ok(lv && lv.d === 1, '10 sur 10 du premier coup : les problèmes passent à « facile »', lv);
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);
  ok(await an.evaluate(() => document.getElementById('pg-lvl').value === '1'), 'le niveau affiché suit');
  await forkPuz();
  ok(await (async () => { for (let i = 0; i < 40; i++) { if (asked.some((a) => /difficulty=easier/.test(a))) return true; await an.waitForTimeout(250); } return false; })(), 'série suivante demandée au niveau « facile »', asked);
  await until(an, () => !document.getElementById('trainer').hidden, 8000); // l'entraîneur s'ouvre quand les problèmes sont arrivés : on le ferme ensuite
  await an.keyboard.press('Escape'); await until(an, () => document.getElementById('trainer').hidden, 3000);

  // ---------------- positions du jour : 5 de tes erreurs (des 10 parties choisies), résultat gardé (solution vue = demain)
  ok(await until(an, () => /S'entraîner \(5\)/.test((document.querySelector('#pg-drill [data-p="drill"]') || {}).textContent || ''), 30000), 'positions du jour : 5 à faire aujourd\'hui', await an.evaluate(() => (document.querySelector('#pg-drill') || {}).innerText));
  const fresh0 = await an.evaluate(() => +((/(\d+) jamais vue/.exec(document.getElementById('pg-drill').textContent) || [])[1] || 0));
  await an.click('#pg-drill [data-p="drill"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 5, 8000), 'séance de 5 positions');
  await an.click('#trainer [data-b="sol"]');
  await until(an, () => !!document.querySelector('#trainer .tdot.shown'), 5000);
  const card = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxDrill', 'cxDrillInfo'], (x) => r({ cards: Object.values(x.cxDrill || {}), info: x.cxDrillInfo }))));
  const c0 = card.cards[0], inDay = c0 && Math.abs(c0.due - Date.now() - 864e5) < 6e4;
  ok(card.cards.length === 1 && c0.b === 1 && inDay && card.info && card.info.dues.length === 1, 'solution vue : la position revient demain (carte gardée, hub informé)', { cards: card.cards, dues: card.info && card.info.dues.length });
  await an.keyboard.press('Escape'); await an.waitForTimeout(300);
  const fresh1 = await an.evaluate(() => +((/(\d+) jamais vue/.exec(document.getElementById('pg-drill').textContent) || [])[1] || 0));
  ok(fresh1 === fresh0 - 1, 'compteur des positions jamais vues mis à jour', { avant: fresh0, après: fresh1 });

  // ---------------- hub du site : bouton « Positions du jour » qui ouvre la séance directement
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings); s.features.hub.enabled = true; chrome.storage.local.set({ chessSettings: s }, r); })));
  const cc = await ctx.newPage(); watch(cc, 'chess.com');
  await cc.goto('https://www.chess.com/games/archive/lusowall'); await cc.waitForTimeout(2000);
  await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="toggle"]').click()); await cc.waitForTimeout(400);
  const hb = await cc.evaluate(() => { const b = document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="drill"]'); return b ? b.textContent : null; });
  ok(hb && /Positions du jour\s*5/.test(hb), 'hub : bouton « 🧠 Positions du jour » avec le nombre de positions', hb);
  await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="drill"]').click());
  let dr = null; for (let i = 0; i < 40 && !dr; i++) { await cc.waitForTimeout(250); dr = ctx.pages().find((p) => /analyse\.html#(drill|prog)/.test(p.url()) && p !== an); }
  ok(!!dr && await until(dr, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length > 0, 30000), 'clic : la page Analyse s\'ouvre directement sur la séance du jour', dr && dr.url());
  if (dr) await dr.screenshot({ path: path.join(OUT, 'v218-drill.png') });

  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
