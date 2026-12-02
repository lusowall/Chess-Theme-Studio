// v2.19 : revue. Barre d'action visible dans « Bilan » et « Coups » ; « Rejouer mes erreurs » reprend où on en était (même après
// être allé voir ailleurs ou avoir rechargé) ; coup joué tout de suite avec un logo gris pendant que le moteur juge ; problèmes
// Lichess regroupés par type d'erreur (une ligne par type, sur Lichess ou ici, 5 par type) ; sortie de la théorie (qui, et la suite
// du livre) ; lecture automatique (bouton vert) qui s'arrête sur les coups choisis ; % de sorties de théorie dans la Progression.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const LG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
const ITA = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Bc5', 'c3', 'd6', 'O-O', 'O-O'];
const PUZ = { pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6', solution: ['h5f7'] };
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const asked = [];
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    const u = r.request().url(), nb = +((/[?&]nb=(\d+)/.exec(u) || [])[1] || 5); asked.push(u.split('/batch/')[1]);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: nb }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 900, solution: PUZ.solution, themes: [], initialPly: 5 } })) }) });
  });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => localStorage.setItem('cxProgFilters', '1')); // v2.26 : les filtres de la Progression, dépliés
  // la partie de référence (l'adversaire sort de la théorie au 3e coup) et une Italienne où c'est toi (4.d3) ; moteur de la revue coupé
  await an.evaluate(([lg, ita, now]) => new Promise((r) => {
    const n = lg.moves.split(' ').length, sans = lg.moves.split(' '), s = CX.migrate(null);
    s.features.autoLichessAnalysis.review.engine = false;
    const A = { key: 'cc:live/186394337882', at: now - 864e5, me: 'w', players: { w: { name: 'LusoWall', rating: 794 }, b: { name: 'ali8-10', rating: 747 } }, opening: 'London', winner: 'white', status: 'mate', result: '', local: true, acc: null, sum: null, cc: 'live/186394337882', mh: CX.Lib.hash(sans), n, src: 'review', depth: 14, tc: 'blitz', title: '', folder: null };
    const B = { key: 'mv:italian', at: now - 2 * 864e5, me: 'w', players: { w: { name: 'LusoWall', rating: 800 }, b: { name: 'opp-i', rating: 790 } }, opening: 'Italian Game', winner: null, status: 'draw', result: '', local: true, acc: null, sum: null, cc: null, mh: CX.Lib.hash(ita), n: ita.length, src: 'review', depth: 14, tc: 'rapid', title: '', folder: null };
    chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxLib: [A, B],
      ['cxRev:' + A.key]: { sans, evals: CXReview.evalsFromLichess(lg.analysis, n), bestUcis: CXReview.bestFromLichess(lg.analysis, n), vars: null, bookPly: 5, bookExact: true, eng: {}, local: true, depth: 14 },
      ['cxRev:' + B.key]: { sans: ita, evals: ita.concat(['']).map(() => ({ cp: 20 })), bestUcis: null, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14 } }, r);
  }), [LG, ITA, Date.now()]);

  const rv = await ctx.newPage(); watch(rv, 'revue');
  const url = `chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('cc:live/186394337882')}&o=w`;
  await rv.goto(url);
  ok(await until(rv, () => !document.getElementById('summaryPane').hidden && !document.getElementById('actbar').hidden, 10000), 'revue ouverte, barre d\'action visible');
  const bar = () => rv.evaluate(() => ['btn-practice', 'btn-puzzles', 'btn-theory'].map((k) => { const b = document.getElementById(k); return b.hidden || !b.offsetParent ? null : b.textContent; }));
  const inSummary = await bar();
  await rv.click('.tabb[data-tab="moves"]'); await rv.waitForTimeout(150);
  const inMoves = await bar();
  ok(inSummary.every(Boolean) && inMoves.every(Boolean), 'rejouer mes erreurs, problèmes Lichess et théorie : visibles dans « Bilan » comme dans « Coups »', { inSummary, inMoves });
  ok(/Ton adversaire est sorti de la théorie : 3…h6/.test(inMoves[2]), 'théorie : c\'est l\'adversaire qui en sort, au coup 3…h6', inMoves[2]);

  // ---------------- théorie : le coup, qui, et la suite (ici le livre ne connaît pas la position : il le dit)
  await rv.click('#btn-theory'); await rv.waitForTimeout(250);
  const th1 = await rv.evaluate(() => ({ on: (document.querySelector('#movelist .mv.on') || {}).dataset, ex: document.getElementById('explain').hidden ? null : document.getElementById('explain').textContent, com: document.getElementById('comment').textContent }));
  ok(th1.on && th1.on.p === '6' && /Ton adversaire est sorti de la théorie avec 3…h6/.test(th1.ex || '') && /ne va pas plus loin ici/.test(th1.ex) && /Ton adversaire sort de la théorie ici/.test(th1.com), 'clic : on va sur ce coup, le panneau dit qui en est sorti et que le livre s\'arrête là', th1);

  // ---------------- rejouer mes erreurs : on part voir ailleurs, on reprend où on en était (même après rechargement)
  await rv.click('#btn-practice');
  const n0 = +((/Erreur 1\/(\d+)/.exec(await rv.evaluate(() => document.getElementById('comment').textContent)) || [])[1] || 0);
  ok(n0 >= 3, 'série : erreur 1/N', n0);
  await rv.click('#comment [data-act="sol"]'); await rv.click('#comment [data-act="next"]'); await rv.waitForTimeout(150);
  ok(/Erreur 2\//.test(await rv.evaluate(() => document.getElementById('comment').textContent)), 'erreur suivante : 2/N');
  await rv.click('#movelist .mv[data-p="1"]'); await rv.waitForTimeout(200);
  const resume = await rv.evaluate(() => document.getElementById('btn-practice').textContent);
  ok(new RegExp(`Reprendre mes erreurs \\(2/${n0}\\)`).test(resume), 'aller voir un autre coup : le bouton devient « Reprendre (2/N) »', resume);
  await rv.click('#btn-practice'); await rv.waitForTimeout(150);
  ok(/Erreur 2\//.test(await rv.evaluate(() => document.getElementById('comment').textContent)), 'reprendre : on revient à l\'erreur 2');
  await rv.reload();
  ok(await until(rv, (n) => new RegExp(`Reprendre mes erreurs \\(2/${n}\\)`).test(document.getElementById('btn-practice').textContent), 10000, n0), 'après rechargement de la revue, la série reprend encore à 2/N');

  // ---------------- coup joué tout de suite pendant que le moteur juge (logo gris), puis le verdict
  const legalOther = () => rv.evaluate(() => {
    const map = {}; Object.keys(CX_DEFAULT_PIECES).forEach((p) => { map[CX_DEFAULT_PIECES[p]] = p; });
    const rows = []; for (let r = 8; r >= 1; r--) { let row = '', e = 0; for (const f of 'abcdefgh') { const pc = document.querySelector(`#board .sq[data-s="${f}${r}"] .pc:not(.wpc)`), u = pc && pc.style.backgroundImage.slice(5, -2), key = u && map[u]; if (!key) { e++; continue; } if (e) { row += e; e = 0; } row += key[0] === 'w' ? key[1] : key[1].toLowerCase(); } rows.push(row + (e || '')); }
    const played = (/Trouve mieux que ([^ .]+)/.exec(document.getElementById('comment').textContent) || [])[1];
    const c = new ChessLib.Chess(rows.join('/') + ' w - - 0 1'), all = c.moves({ verbose: true }).filter((m) => m.san.replace(/[+#]/, '') !== (played || '').replace(/[+#]/, '') && !m.captured);
    const pick = all.find((m) => m.piece === 'p') || all[0]; return pick ? [pick.from, pick.to] : null;
  });
  await rv.click('#btn-practice'); await rv.waitForTimeout(200);
  let spun = false, verdict = '';
  for (let k = 0; k < 4 && !spun; k++) {
    const mv = await legalOther(); if (!mv) break;
    await rv.click(`#board .sq[data-s="${mv[0]}"]`); await rv.click(`#board .sq[data-s="${mv[1]}"]`);
    spun = await until(rv, (to) => !!document.querySelector(`#board .sq[data-s="${to}"] .bdg.ld`) && !!document.querySelector(`#board .sq[data-s="${to}"] .pc`), 600, mv[1]);
    await until(rv, () => !document.querySelector('#board .bdg.ld'), 40000);
    verdict = await rv.evaluate(() => document.getElementById('comment').textContent);
    if (!spun) { await rv.click('#comment [data-act="sol"]').catch(() => {}); await rv.click('#comment [data-act="next"]').catch(() => {}); await rv.waitForTimeout(200); }
  }
  ok(spun, 'coup joué tout de suite sur l\'échiquier, avec le logo gris pendant que le moteur juge');
  ok(/Pas encore|aussi bon|Bien vu|perd/i.test(verdict), 'puis le verdict du moteur', verdict.slice(0, 120));
  await rv.screenshot({ path: path.join(OUT, 'v219-retry.png') });
  await rv.keyboard.press('Escape'); await rv.waitForTimeout(150);

  // ---------------- problèmes Lichess : une ligne par type d'erreur (avec le nombre de fois), sur Lichess ou ici
  await rv.click('.tabb[data-tab="moves"]'); await rv.click('#btn-puzzles');
  ok(await until(rv, () => document.querySelectorAll('#puzzles .pz-item').length > 0, 10000), 'panneau des problèmes ouvert depuis l\'onglet « Coups »');
  const pz = await rv.evaluate(() => [...document.querySelectorAll('#puzzles .pz-item')].map((it) => ({ label: it.querySelector('b').textContent, n: +((/×(\d+)/.exec(it.querySelector('.pz-n').textContent) || [])[1] || 0), moves: it.querySelectorAll('.pz-moves .mvx').length, li: (it.querySelector('a[href*="/training/"]') || {}).href, here: !!it.querySelector('[data-pz]') })));
  const labels = pz.map((x) => x.label);
  ok(pz.length && pz.every((x) => x.n >= 1 && x.n === x.moves && x.li && x.here) && new Set(labels).size === labels.length, 'une seule ligne par type, avec son nombre de fois et ses coups, un lien Lichess et « 5 ici »', pz);
  await rv.click('#puzzles [data-pz="all"]');
  ok(await until(rv, (k) => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 5 * k, 15000, pz.length), 'global : 5 problèmes par type d\'erreur, sur la page', { types: pz.length, asked });
  ok(asked.length === pz.length && asked.every((a) => /nb=5&difficulty=easiest/.test(a)), 'demandés à Lichess : 5 par type, au niveau de ton Elo (794 : très facile)', asked);
  await rv.click('#trainer .trn-board .sq[data-s="h5"]'); await rv.click('#trainer .trn-board .sq[data-s="f7"]');
  ok(await until(rv, () => !!document.querySelector('#trainer .tdot.clean'), 3000), 'problème résolu dans l\'entraîneur de la revue');
  const before = await rv.evaluate(() => (document.querySelector('#movelist .mv.on') || {}).dataset.p);
  await rv.keyboard.press('ArrowRight'); await rv.keyboard.press('Escape'); await rv.waitForTimeout(200);
  ok(await rv.evaluate((b) => document.getElementById('trainer').hidden && (document.querySelector('#movelist .mv.on') || {}).dataset.p === b, before), 'Échap ferme l\'entraîneur ; les flèches ne bougeaient pas la partie dessous');
  await rv.click('#puzzles .pz-item [data-pz="0"]');
  ok(await until(rv, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 5, 15000), '« 5 ici » : 5 problèmes du type choisi');
  await rv.keyboard.press('Escape');

  // ---------------- lecture automatique : bouton vert, arrêts réglables
  const btns = await rv.evaluate(() => ({ next: document.getElementById('c-next').className, play: document.getElementById('c-play').className }));
  ok(!/main/.test(btns.next) && /go/.test(btns.play), 'le bouton « coup suivant » redevient gris, la lecture automatique est verte', btns);
  await rv.click('#c-stops');
  const stops = await rv.evaluate(() => [...document.querySelectorAll('#stops input')].map((i) => i.value + (i.checked ? '✓' : '')));
  ok(stops.length === 10 && stops.filter((x) => /✓/.test(x)).sort().join() === ['blunder✓', 'brilliant✓', 'great✓', 'miss✓', 'mistake✓', 'superBrilliant✓'].sort().join(), 'arrêts par défaut : excellent et mieux, erreur et pire', stops);
  await rv.click('#c-stops');
  await rv.keyboard.press('Home'); await rv.click('#c-play');
  const stopped = await until(rv, () => document.getElementById('c-play').textContent === '⏵', 60000);
  const at = await rv.evaluate(() => { const on = document.querySelector('#movelist .mv.on'); return on ? { p: on.dataset.p, ic: (on.querySelector('.cxi') || { getAttribute: () => '' }).getAttribute('class') } : null; });
  ok(stopped && at && /cxi-(superBrilliant|brilliant|great|mistake|miss|blunder)/.test(at.ic || ''), 'la lecture s\'arrête toute seule sur un coup choisi', at);
  await rv.click('#c-stops'); for (const box of await rv.$$('#stops input:checked')) await box.click(); await rv.click('#c-stops');
  await rv.keyboard.press('Home'); await rv.click('#c-play'); await rv.waitForTimeout(3600);
  ok(await rv.evaluate(() => document.getElementById('c-play').textContent === '⏸' && +document.querySelector('#movelist .mv.on').dataset.p >= 3), 'sans arrêt choisi : elle continue');
  await rv.click('#c-play');
  ok(await rv.evaluate(() => JSON.parse(localStorage.getItem('cxAutoStop')).length === 0), 'réglage gardé');
  await rv.evaluate(() => localStorage.removeItem('cxAutoStop'));

  // ---------------- théorie connue du livre : c'est toi qui en sors (4.d3), la théorie continuait…
  const it = await ctx.newPage(); watch(it, 'revue italienne');
  await it.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:italian')}&o=w`);
  ok(await until(it, () => !document.getElementById('btn-theory').hidden, 10000) && /Tu es sorti de la théorie : 4\.d3/.test(await it.evaluate(() => document.getElementById('btn-theory').textContent)), 'Italienne : « Tu es sorti de la théorie : 4.d3 »', await it.evaluate(() => document.getElementById('btn-theory').textContent));
  await it.click('#btn-theory'); await it.waitForTimeout(250);
  const th2 = await it.evaluate(() => ({ ex: document.getElementById('explain').textContent, n: document.querySelectorAll('#explain .mvx[data-pv^="t:"]').length, first: (document.querySelector('#explain .mvx[data-pv="t:0"]') || {}).textContent }));
  ok(/La théorie continuait/.test(th2.ex) && th2.n >= 3 && th2.first && th2.first !== 'd3', 'la théorie continuait : la ligne du livre (au moins 3 coups), sans le coup joué', th2);
  await it.click('#explain .mvx[data-pv="t:0"]'); await it.waitForTimeout(150);
  ok(await it.evaluate(() => !!document.querySelector('#explain .mvx.on')), 'clic sur un coup de la théorie : aperçu sur l\'échiquier');
  await it.screenshot({ path: path.join(OUT, 'v219-theory.png') });

  // ---------------- Progression : qui sort de la théorie en premier
  await an.bringToFront(); await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => /Tu sors de la théorie en premier dans 50 % de tes parties \(1 sur 2\)/.test((document.querySelector('#tab-prog .bookfirst') || {}).textContent || ''), 30000), 'Progression : « tu sors de la théorie en premier dans 50 % de tes parties »', await an.evaluate(() => (document.querySelector('#tab-prog .bookfirst') || {}).textContent));

  ok(await an.evaluate(() => !!document.querySelector('#tab-prog #pg-drill')), 'les positions du jour sont toujours là');
  ok(await until(an, () => !!document.querySelector('#pg-drill-n'), 20000), 'positions du jour : taille de la séance réglable');
  await an.selectOption('#pg-drill-n', '10'); await an.waitForTimeout(400);
  const ds = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxDrillInfo', (x) => r({ btn: document.querySelector('#pg-drill [data-p="drill"]').textContent, size: x.cxDrillInfo && x.cxDrillInfo.size }))));
  ok(/S'entraîner \(10\)/.test(ds.btn) && ds.size === 10, 'séance réglée sur 10 (le hub du site suit)', ds);
  await an.click('#pg-drill [data-p="drill"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 10, 8000), 'séance de 10 positions');
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);

  // ---------------- Progression : 5 problèmes par type d'erreur, sur la page ; flèches et cercles sur l'échiquier des problèmes
  ok(await until(an, () => !!document.querySelector('#tab-prog [data-p="pz5"]'), 30000), 'Progression : bouton « 5 problèmes par type d\'erreur »');
  const types = await an.evaluate(() => (document.querySelector('#tab-prog .pz5 .muted') || {}).textContent || ''), nTypes = (types.match(/×\d+/g) || []).length;
  asked.length = 0;
  await an.click('#tab-prog [data-p="pz5"]');
  ok(nTypes > 0 && await until(an, (k) => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 5 * k, 15000, nTypes) && asked.length === nTypes && asked.every((a) => /nb=5/.test(a)), 'Progression : 5 problèmes par type d\'erreur rencontré, sur la page', { types, asked });
  const sqc = async (s) => { const b = await an.locator(`#trainer .trn-board .sq[data-s="${s}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [a2, a4, c3] = [await sqc('a2'), await sqc('a4'), await sqc('c3')];
  await an.mouse.move(...a2); await an.mouse.down({ button: 'right' }); await an.mouse.move(...a4, { steps: 5 }); await an.mouse.up({ button: 'right' });
  await an.mouse.move(...c3); await an.mouse.down({ button: 'right' }); await an.mouse.up({ button: 'right' }); await an.waitForTimeout(150);
  ok(await an.evaluate(() => document.querySelectorAll('#trainer svg.cxdraw line').length === 1 && document.querySelectorAll('#trainer svg.cxdraw circle').length === 1), 'problèmes : une flèche (clic droit glissé) et un cercle (clic droit)');
  await an.bringToFront(); await an.screenshot({ path: path.join(OUT, 'v219-arrows.png') });
  await an.mouse.move(...c3); await an.mouse.down(); await an.mouse.up(); await an.waitForTimeout(150);
  ok(await an.evaluate(() => !document.querySelector('#trainer svg.cxdraw line, #trainer svg.cxdraw circle')), 'clic gauche : dessins effacés');
  await an.keyboard.press('Escape');

  // ---------------- filtres : « Recommandé » sur 20 parties, plusieurs cadences à la fois (Progression et Historique)
  ok(await an.evaluate(() => !!document.querySelector('#tab-prog [data-pf="n"][data-v="20"] .rec') && /20 recommandé/.test((document.querySelector('#tab-prog .pfn') || {}).textContent || '')), '« 20 dernières » marqué « Recommandé », avec le conseil pour l\'entraînement');
  const games = () => an.evaluate(() => (document.querySelector('#tab-prog .kpi b') || {}).textContent);
  const tcClick = async (v) => { await an.click(`#tab-prog [data-pf="tc"][data-v="${v}"]`); await until(an, () => !document.querySelector('#tab-prog .bar'), 20000); await an.waitForTimeout(900); };
  await tcClick('blitz'); const g1 = await games();
  await tcClick('rapid'); const g2 = await games(), on = await an.evaluate(() => [...document.querySelectorAll('#tab-prog .hchip.on[data-pf="tc"]')].map((b) => b.dataset.v).sort().join());
  await tcClick('blitz'); const g3 = await games();
  await tcClick('all');
  ok(g1 === '1' && g2 === '2' && on === 'blitz,rapid' && g3 === '1', 'Progression : blitz (1), blitz + rapide (2), puis rapide seul (1)', { g1, g2, on, g3 });
  await an.click('.tab[data-tab="revues"]'); await until(an, () => document.querySelectorAll('#tab-revues .lrow').length === 2, 8000);
  await an.click('#tab-revues [data-hf="t"][data-v="blitz"]'); await an.waitForTimeout(150);
  const h1 = await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length);
  await an.click('#tab-revues [data-hf="t"][data-v="rapid"]'); await an.waitForTimeout(150);
  const h2 = await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length);
  await an.click('#tab-revues [data-hf="t"][data-v="all"]'); await an.waitForTimeout(150);
  ok(h1 === 1 && h2 === 2, 'Historique : plusieurs cadences à la fois', { h1, h2 });

  // ---------------- positions déjà faites : pas avant leur date (plus de séance « quand même »)
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get(null, (x) => {
    const cards = {}; Object.keys(x).filter((k) => /^cxRep:/.test(k)).forEach((k) => (x[k].moments || []).forEach((m) => { if (m.kind !== 'inacc' && m.bestUci) cards[k.slice(6) + '#' + m.ply] = { b: 2, due: Date.now() + 3 * 864e5, n: 1, ok: 1, last: Date.now() }; }));
    chrome.storage.local.set({ cxDrill: cards }, r);
  })));
  await an.click('.tab[data-tab="prog"]');
  ok(await until(an, () => /Rien à revoir aujourd'hui/.test((document.getElementById('pg-drill') || {}).textContent || '') && !document.querySelector('#pg-drill [data-p="drill"]'), 20000), 'tout est déjà fait : rien à revoir avant la date de chaque position', await an.evaluate(() => (document.getElementById('pg-drill') || {}).innerText));

  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
