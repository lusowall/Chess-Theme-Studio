// v2.17 : page Analyse réorganisée. « Analyse de parties » ne fait que mettre l'historique à jour (partie reprise si analysée assez
// profond, sinon refaite en gardant son nom et son dossier) ; « Historique » = la liste des parties, filtrée par méthode, profondeur et
// cadence, avec des pastilles ; « Progression » = le bilan global filtrable, 10 problèmes Lichess par point faible et « revoir mes erreurs »
// sur l'échiquier. Revue ouverte sur un coup donné ; nouveaux liens du hub.
const { chromium } = require('playwright'); const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const LG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
const SANS = LG.moves.split(' ');
const GAME_B = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6'];
const GAME_C = ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'];
const GAME_N = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'];
const pgnOf = (sans, w, b, res) => `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${res}"]\n\n${sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s).join(' ')} ${res}`;
const PUZ = { pgn: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6', solution: ['f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'] }; // mat de Légal : 3 coups à trouver, 2 réponses
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(250); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const asked = [];
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    asked.push(r.request().url().split('/batch/')[1]);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: 10 }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 1500 + k, solution: PUZ.solution, themes: ['fork'], initialPly: 7 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  const now = Date.now(), end = Math.floor(now / 1000) - 3600;
  const games = [
    { url: 'https://www.chess.com/game/live/186394337882', pgn: pgnOf(SANS, 'LusoWall', 'ali8-10', '1-0'), time_class: 'blitz', rules: 'chess', end_time: end, eco: 'https://www.chess.com/openings/Queens-Pawn-Opening-Accelerated-London-System-2...e6-3.e3', white: { username: 'LusoWall', rating: 794, result: 'win' }, black: { username: 'ali8-10', rating: 747, result: 'checkmated' } },
    { url: 'https://www.chess.com/game/live/186400000009', pgn: pgnOf(GAME_N, 'LusoWall', 'opp-n', '0-1'), time_class: 'rapid', rules: 'chess', end_time: end + 600, eco: 'https://www.chess.com/openings/Sicilian-Defense-Najdorf-Variation', white: { username: 'LusoWall', rating: 800, result: 'resigned' }, black: { username: 'opp-n', rating: 810, result: 'win' } }
  ];
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url(), j = (b) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (/\/games\/archives$/.test(u)) return j({ archives: ['https://api.chess.com/pub/player/lusowall/games/2026/11'] });
    if (/\/games\/2026\/11$/.test(u)) return j({ games });
    return j({});
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));

  // ---------------- le hub : OpenChess et ChessTempo cochés par défaut
  const o = await ctx.newPage(); watch(o, 'options');
  await o.goto(`chrome-extension://${id}/options/options.html`); await o.waitForTimeout(700);
  const hub = await o.evaluate(() => ({ oc: (document.querySelector('#hubPresets input[data-id="openchess"]') || {}).checked, ct: (document.querySelector('#hubPresets input[data-id="chesstempo"]') || {}).checked, rec: !!document.querySelector('#hubPresets input[data-id="chesstempo"]').closest('label').querySelector('.rec'), niche: ['listudy', 'chesstactics', 'wintrchess', 'chessvision', 'chessgames', 'chessmonitor', '365chess', 'wikibooks-openings'].filter((k) => !document.querySelector(`#hubPresets input[data-id="${k}"]`)) }));
  ok(hub.oc && hub.ct && hub.rec && !hub.niche.length, 'hub : OpenChess et ChessTempo (recommandé) cochés, ressources de niche au catalogue', hub);

  // ---------------- historique de départ : une partie analysée trop peu profond (8), une via Lichess (14, rapide), une locale (18, cadence inconnue)
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => localStorage.setItem('cxProgFilters', '1')); // v2.26 : les filtres de la Progression, dépliés
  await an.evaluate(([lg, B, C, now]) => new Promise((r) => {
    const n = lg.moves.split(' ').length, sans = lg.moves.split(' '), H = CX.Lib.hash, ev = (k) => Array.from({ length: k + 1 }, (_, i) => ({ cp: 20 + (i % 3) * 5 }));
    const P0 = () => ({ moves: 0, inacc: 0, mist: 0, miss: 0, blund: 0, loss: 0 }), z = () => Object.fromEntries(CXReview.CLASSES.map((k) => [k, 0]));
    const A = { key: 'cc:live/186394337882', at: now - 864e5, me: 'w', players: { w: { name: 'LusoWall', rating: 794 }, b: { name: 'ali8-10', rating: 747 } }, opening: 'London', winner: 'white', status: 'mate', result: '', local: true, acc: null, sum: null, cc: 'live/186394337882', mh: H(sans), n, src: 'bulk', depth: 8, tc: null, title: 'Ma partie', folder: 'f1' };
    const sumB = { w: Object.assign(z(), { mistake: 2, best: 4 }), b: z() };
    const Bm = { key: 'li:Bbbbbbbb', at: now - 2 * 864e5, me: 'w', players: { w: { name: 'LusoWall', rating: 800 }, b: { name: 'opp-b', rating: 790 } }, opening: 'Two Knights', winner: 'black', status: 'resign', result: '', local: false, acc: { w: 70, b: 65 }, sum: sumB, cc: null, mh: H(B), n: B.length, src: 'review', depth: 14, tc: 'rapid', title: '', folder: null };
    const Cm = { key: 'mv:ccc', at: now - 3 * 864e5, me: 'b', players: { w: { name: 'opp-c', rating: 820 }, b: { name: 'LusoWall', rating: 805 } }, opening: 'QGD', winner: null, status: 'draw', result: '', local: true, acc: { w: 80, b: 82 }, sum: { w: z(), b: Object.assign(z(), { best: 5 }) }, cc: null, mh: H(C), n: C.length, src: 'bulk', depth: 18, tc: null, title: '', folder: null };
    const fen6 = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', fen8 = 'r1bqkb1r/ppp2ppp/2n2n2/3pp1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 5';
    const mo = (ply, san, uci, fen, best, bestUci, prev) => ({ ply, no: Math.floor(ply / 2) + 1, san, uci, best, bestUci, kind: 'mist', cls: 'mistake', phase: 'opening', loss: 120, ep: 0.12, motif: 'fork', how: 'missed', fen, prev, lines: [{ uci: bestUci, ep: 0.55 }, { uci: uci, ep: 0.43 }], depth: 10 });
    const repB = { v: CXA.REP_V, color: 'w', plies: B.length, acpl: 40, accuracy: 70, eval20: 10, phases: { opening: Object.assign(P0(), { moves: 6, mist: 2, loss: 240 }), middlegame: P0(), endgame: P0() }, moments: [mo(6, 'Ng5', 'f3g5', fen6, 'd4', 'd2d4', 'g8f6'), mo(8, 'exd5', 'e4d5', fen8, 'Bxd5', 'c4d5', 'd7d5')], endgame: null };
    const lb = (s) => CXReview.bestFromLichess(lg.analysis, n);
    chrome.storage.local.set({
      chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxLibFolders: [{ id: 'f1', name: 'Club' }], cxLib: [A, Bm, Cm],
      ['cxRev:' + A.key]: { sans, evals: CXReview.evalsFromLichess(lg.analysis, n), bestUcis: lb(), vars: null, bookPly: 5, bookExact: true, eng: {}, local: true, depth: 8 },
      ['cxRev:' + Bm.key]: { sans: B, evals: ev(B.length), bestUcis: null, vars: null, bookPly: 0, eng: {}, depth: 14 }, ['cxRep:' + Bm.key]: repB,
      ['cxRev:' + Cm.key]: { sans: C, evals: ev(C.length), bestUcis: null, vars: null, bookPly: 0, eng: {}, local: true, depth: 18 }
    }, r);
  }), [LG, GAME_B, GAME_C, now]);
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#revues`); await an.reload(); // même page : sans rechargement, le profil (français) ne serait pas relu
  ok(await until(an, () => document.querySelectorAll('#tab-revues .lrow').length === 3, 8000), 'historique : 3 parties, une ligne chacune');
  const rowB = await an.evaluate(() => { const r = document.querySelector('.lrow[data-k="li:Bbbbbbbb"]'); return { tc: !!r.querySelector('.bdg.tc-rapid'), m: !!r.querySelector('.bdg.m-lichess'), d: (r.querySelector('.bdg.dp') || {}).textContent }; });
  const rowC = await an.evaluate(() => { const r = document.querySelector('.lrow[data-k="mv:ccc"]'); return { tc: !!r.querySelector('.bdg.tc-none'), m: !!r.querySelector('.bdg.m-local') }; });
  ok(rowB.tc && rowB.m && /14/.test(rowB.d || '') && rowC.tc && rowC.m, 'pastilles : cadence, méthode (Lichess / local), profondeur', { rowB, rowC });
  const rows = () => an.evaluate(() => [...document.querySelectorAll('#tab-revues .lrow')].map((r) => r.dataset.k).sort());
  await an.click('[data-hf="m"][data-v="lichess"]'); await an.waitForTimeout(150);
  const byM = await rows();
  await an.click('[data-hf="m"][data-v="all"]'); await an.click('[data-hf="d"][data-v="18"]'); await an.waitForTimeout(150);
  const byD = await rows();
  await an.click('[data-hf="d"][data-v="all"]'); await an.click('[data-hf="t"][data-v="none"]'); await an.waitForTimeout(150);
  const byT = await rows();
  ok(byM.join() === 'li:Bbbbbbbb' && byD.join() === 'mv:ccc' && byT.join() === 'cc:live/186394337882,mv:ccc', 'filtres : via Lichess, profondeur 18, cadence inconnue', { byM, byD, byT });
  ok(/2 sur 3 parties/.test(await an.evaluate(() => document.getElementById('h-count').textContent)), 'compteur : 2 sur 3 parties');
  await an.click('[data-a="clearf"]'); await an.waitForTimeout(150);
  ok((await rows()).length === 3, 'effacer les filtres : les 3 parties');
  await an.screenshot({ path: path.join(OUT, 'v217-history.png'), fullPage: true });

  // ---------------- analyse de parties : la partie analysée à 8 est refaite à 10 (nom, dossier gardés), la nouvelle est ajoutée
  await an.click('.tab[data-tab="ana"]'); await an.fill('#a-n', '2'); await an.selectOption('#a-depth', '10');
  await an.click('#a-go');
  ok(await until(an, () => !!document.querySelector('#a-result .updone') || !document.getElementById('a-error').hidden, 300000) && await an.evaluate(() => !!document.querySelector('#a-result .updone')), 'historique mis à jour (2 parties, profondeur 10)', await an.evaluate(() => ({ err: document.getElementById('a-error').hidden ? '' : document.getElementById('a-error').textContent, step: document.getElementById('pg-step').textContent })));
  const up1 = await an.evaluate(() => document.querySelector('#a-result .upills').textContent);
  const lib = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(null, (x) => r({ idx: x.cxLib, eng: Object.values((x['cxRev:cc:live/186394337882'] || {}).eng || {}) }))));
  const A1 = lib.idx.find((e) => e.key === 'cc:live/186394337882'), N1 = lib.idx.find((e) => e.key === 'cc:live/186400000009');
  ok(/1 nouvelle/.test(up1) && /1 refaite/.test(up1) && A1 && A1.depth === 10 && A1.title === 'Ma partie' && A1.folder === 'f1' && A1.tc === 'blitz' && N1 && N1.tc === 'rapid' && N1.winner === 'black' && lib.idx.length === 4, 'refaite plus profond en gardant nom et dossier, nouvelle partie avec cadence et résultat', { up1, A1: A1 && { d: A1.depth, t: A1.title, f: A1.folder, tc: A1.tc }, N1: N1 && { tc: N1.tc, w: N1.winner } });
  ok(lib.eng.length >= 60 && lib.eng.every((e) => e.played && e.depth >= 10) && lib.eng.some((e) => e.depth >= 14), 'même calcul que la revue : chaque coup avec le meilleur coup dans la même recherche, coups clés vérifiés à 14', { coups: lib.eng.length, verif: lib.eng.filter((e) => e.depth >= 14).length });
  await an.screenshot({ path: path.join(OUT, 'v217-update.png'), fullPage: true });
  const t0 = Date.now(); await an.click('#a-go');
  ok(await until(an, () => /2 déjà à jour/.test((document.querySelector('#a-result .upills') || {}).textContent || ''), 30000) && Date.now() - t0 < 20000, 'relancée à la même profondeur : tout est repris, rien n\'est recalculé', Date.now() - t0);

  // ---------------- progression : le bilan suit les filtres
  await an.click('[data-go="prog"]');
  const kpi = () => an.evaluate(() => { const k = document.querySelector('#tab-prog .kpi b'); return k ? k.textContent : null; });
  ok(await until(an, () => !!document.querySelector('#tab-prog .kpi') && !!document.querySelector('#tab-prog .prog'), 60000), 'progression : bilan affiché');
  const pf = async (g, v) => { await an.click(`#tab-prog [data-pf="${g}"][data-v="${v}"]`); await until(an, () => !document.querySelector('#tab-prog .bar'), 30000); await an.waitForTimeout(900); return kpi(); };
  const all = await pf('n', '0'), blitz = await pf('tc', 'blitz');
  await pf('tc', 'all'); const lichess = await pf('m', 'lichess');
  await pf('m', 'all'); const deep = await pf('d', '14');
  ok(all === '4' && blitz === '1' && lichess === '1' && deep === '2', 'filtres du bilan : toutes (4), blitz (1), via Lichess (1), profondeur 14+ (2)', { all, blitz, lichess, deep });
  ok(/prof\. 14\+/.test(await an.evaluate(() => document.getElementById('pg-scope').textContent)), 'le titre du bilan dit ce qui est filtré', await an.evaluate(() => document.getElementById('pg-scope').textContent));
  const weak = await an.evaluate(() => [...document.querySelectorAll('#tab-prog .weak h4')].map((h) => h.textContent));
  ok(weak.some((t) => /Fourchette/i.test(t)) && await an.evaluate(() => !!document.querySelector('#tab-prog [data-p="puz10"]') && !!document.querySelector('#tab-prog a[href="https://lichess.org/training/fork"]')), 'point faible « fourchettes » : bouton Lichess du thème + « 10 problèmes »', weak);
  await an.screenshot({ path: path.join(OUT, 'v217-progress.png'), fullPage: true });

  // ---------------- 10 problèmes Lichess du point faible, résolus sur l'échiquier de la page (réponses de l'adversaire jouées toutes seules)
  await an.click('#tab-prog [data-p="puz10"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 10, 15000), '10 problèmes : l\'entraîneur s\'ouvre (10 pastilles)', asked);
  ok(asked.some((a) => /^fork\?nb=10/.test(a)), 'problèmes demandés à Lichess sur le thème du point faible', asked);
  const play = async (u) => { await an.click(`#trainer .trn-board .sq[data-s="${u.slice(0, 2)}"]`); await an.click(`#trainer .trn-board .sq[data-s="${u.slice(2, 4)}"]`); };
  await play('f3e5'); ok(await until(an, () => /À toi/.test(document.querySelector('#trainer .cxb-msg').textContent), 4000), 'bon coup : l\'adversaire répond tout seul, à toi de continuer');
  await play('c4f7'); await until(an, () => /À toi/.test(document.querySelector('#trainer .cxb-msg').textContent), 4000);
  await play('c3d5');
  ok(await until(an, () => /Problème résolu/.test(document.querySelector('#trainer .cxb-msg').textContent) && !!document.querySelector('#trainer .tdot.clean'), 4000), 'problème en 3 coups résolu : pastille verte');
  await an.click('#trainer [data-t="next"]'); await an.waitForTimeout(200);
  await play('a2a3');
  ok(await until(an, () => !!document.querySelector('#trainer .cxb.wrong .xbad'), 3000), 'mauvais coup : croix rouge sur l\'échiquier');
  await an.click('#trainer [data-b="sol"]');
  ok(await until(an, () => !!document.querySelector('#trainer .tdot.shown') && /Solution : 5\. Nxe5 Bxd1 6\. Bxf7\+ Ke7 7\. Nd5#/.test(document.querySelector('#trainer .cxb-msg').textContent), 8000), 'solution montrée coup par coup, puis toute la suite : pastille rouge', await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent));
  await an.screenshot({ path: path.join(OUT, 'v217-puzzles.png') });
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);
  ok(await an.evaluate(() => document.getElementById('trainer').hidden), 'Échap ferme l\'entraîneur');

  // ---------------- mes positions du point faible : le coup de la revue est accepté, le coup de la partie refusé, un autre coup jugé par le moteur
  await an.click('#tab-prog [data-p="mine"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 2, 8000), 'mes 2 positions « fourchette » dans l\'entraîneur');
  const first = await an.evaluate(() => document.querySelector('#trainer .trn-title').textContent);
  await play('d2d4');
  ok(await until(an, () => /meilleur coup/.test(document.querySelector('#trainer .cxb-msg').textContent), 3000), 'le meilleur coup de la revue : trouvé', first);
  await an.click('#trainer [data-t="next"]'); await an.waitForTimeout(200);
  await play('e4d5');
  ok(await until(an, () => /coup que tu as joué/.test(document.querySelector('#trainer .cxb-msg').textContent), 3000), 'le coup joué dans la partie : refusé');
  await an.waitForTimeout(1100); await play('a2a3');
  ok(await until(an, () => /n.est pas le meilleur coup/.test(document.querySelector('#trainer .cxb-msg').textContent), 40000), 'un autre coup : jugé par le moteur (ici trop faible)');
  const links = await an.evaluate(() => [...document.querySelectorAll('#trainer .cxb-acts a')].map((a) => a.getAttribute('href')));
  ok(links.some((h) => /review\.html\?saved=li%3ABbbbbbbb&p=9$/.test(h)), 'lien « ouvrir la revue » sur ce coup', links);
  await an.keyboard.press('Escape');

  // ---------------- revoir toutes mes erreurs (toutes les parties)
  await pf('d', '0');
  const btn = await an.evaluate(() => (document.querySelector('#tab-prog [data-p="allerr"]') || {}).textContent || '');
  const nErr = +((/\((\d+)\)/.exec(btn) || [])[1] || 0);
  await an.click('#tab-prog [data-p="allerr"]');
  ok(nErr >= 3 && await until(an, () => document.querySelectorAll('#trainer .tdot').length === +document.querySelector('#trainer .trn-top .tag').textContent.split('/')[1], 5000) && await an.evaluate((n) => document.querySelectorAll('#trainer .tdot').length === n, nErr), 'revoir toutes mes erreurs : une position par erreur', nErr);
  await an.keyboard.press('Escape');
  await an.click('#tab-prog [data-p="txt"]');
  ok(await until(an, () => !document.getElementById('toast').hidden && /txt/.test(document.getElementById('toast').textContent), 3000), 'bilan exporté en .txt');

  // ---------------- depuis l'historique : « Bilan de ces parties » reprend les filtres
  await an.click('.tab[data-tab="revues"]'); await an.waitForTimeout(400);
  await an.click('[data-hf="m"][data-v="lichess"]'); await an.waitForTimeout(150);
  await an.click('[data-a="toprog"]');
  ok(await until(an, () => location.hash === '#prog' && (document.querySelector('#tab-prog .kpi b') || {}).textContent === '1' && document.querySelector('#tab-prog .hchip.on[data-pf="m"]').dataset.v === 'lichess', 15000), 'historique → progression avec les mêmes filtres');

  // ---------------- revue ouverte sur un coup donné
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('cc:live/186394337882')}&o=w&p=13`);
  ok(await until(rv, () => { const b = document.querySelector('#movelist .mv.on'); return !!b && b.dataset.p === '13' && !document.getElementById('movelist').hidden; }, 10000), 'revue ouverte directement sur le coup demandé');

  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
