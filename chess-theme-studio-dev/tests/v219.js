// v2.19: review. Action bar visible in "Summary" and "Moves"; "Replay my mistakes" resumes where you were (even after
// looking elsewhere or reloading); move played right away with a grey logo while the engine judges; Lichess
// puzzles grouped by mistake type (one row per type, on Lichess or here, 5 per type); leaving the theory (who, and the rest
// of the book); autoplay (green button) that stops on the chosen moves; % of theory exits in Progress.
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
  await an.evaluate(() => localStorage.setItem('cxProgFilters', '1')); // v2.26: the Progress filters, unfolded
  // the reference game (the opponent leaves the theory at move 3) and an Italian where it is you (4.d3); review engine off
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
  ok(await until(rv, () => !document.getElementById('summaryPane').hidden && !document.getElementById('actbar').hidden, 10000), 'review opened, action bar visible');
  const bar = () => rv.evaluate(() => ['btn-practice', 'btn-puzzles', 'btn-theory'].map((k) => { const b = document.getElementById(k); return b.hidden || !b.offsetParent ? null : b.textContent; }));
  const inSummary = await bar();
  await rv.click('.tabb[data-tab="moves"]'); await rv.waitForTimeout(150);
  const inMoves = await bar();
  ok(inSummary.every(Boolean) && inMoves.every(Boolean), 'replay my mistakes, Lichess puzzles and theory: visible in "Summary" as in "Moves"', { inSummary, inMoves });
  ok(/Ton adversaire est sorti de la théorie : 3…h6/.test(inMoves[2]), 'theory: the opponent is the one leaving it, at move 3…h6', inMoves[2]);

  // ---------------- theory: the move, who, and the continuation (here the book does not know the position: it says so)
  await rv.click('#btn-theory'); await rv.waitForTimeout(250);
  const th1 = await rv.evaluate(() => ({ on: (document.querySelector('#movelist .mv.on') || {}).dataset, ex: document.getElementById('explain').hidden ? null : document.getElementById('explain').textContent, com: document.getElementById('comment').textContent }));
  ok(th1.on && th1.on.p === '6' && /Ton adversaire est sorti de la théorie avec 3…h6/.test(th1.ex || '') && /ne va pas plus loin ici/.test(th1.ex) && /Ton adversaire sort de la théorie ici/.test(th1.com), 'click: go to this move, the panel says who left it and that the book stops there', th1);

  // ---------------- replay my mistakes: go look elsewhere, resume where you were (even after a reload)
  await rv.click('#btn-practice');
  const n0 = +((/Erreur 1\/(\d+)/.exec(await rv.evaluate(() => document.getElementById('comment').textContent)) || [])[1] || 0);
  ok(n0 >= 3, 'series: mistake 1/N', n0);
  await rv.click('#comment [data-act="sol"]'); await rv.click('#comment [data-act="next"]'); await rv.waitForTimeout(150);
  ok(/Erreur 2\//.test(await rv.evaluate(() => document.getElementById('comment').textContent)), 'next mistake: 2/N');
  await rv.click('#movelist .mv[data-p="1"]'); await rv.waitForTimeout(200);
  const resume = await rv.evaluate(() => document.getElementById('btn-practice').textContent);
  ok(new RegExp(`Reprendre mes erreurs \\(2/${n0}\\)`).test(resume), 'look at another move: the button becomes "Resume (2/N)"', resume);
  await rv.click('#btn-practice'); await rv.waitForTimeout(150);
  ok(/Erreur 2\//.test(await rv.evaluate(() => document.getElementById('comment').textContent)), 'resume: back to mistake 2');
  await rv.reload();
  ok(await until(rv, (n) => new RegExp(`Reprendre mes erreurs \\(2/${n}\\)`).test(document.getElementById('btn-practice').textContent), 10000, n0), 'after reloading the review, the series still resumes at 2/N');

  // ---------------- move played right away while the engine judges (grey logo), then the verdict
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
  ok(spun, 'move played right away on the board, with the grey logo while the engine judges');
  ok(/Pas encore|aussi bon|Bien vu|perd/i.test(verdict), "then the engine's verdict", verdict.slice(0, 120));
  await rv.screenshot({ path: path.join(OUT, 'v219-retry.png') });
  await rv.keyboard.press('Escape'); await rv.waitForTimeout(150);

  // ---------------- Lichess puzzles: one row per mistake type (with the number of times), on Lichess or here
  await rv.click('.tabb[data-tab="moves"]'); await rv.click('#btn-puzzles');
  ok(await until(rv, () => document.querySelectorAll('#puzzles .pz-item').length > 0, 10000), 'puzzle panel opened from the "Moves" tab');
  const pz = await rv.evaluate(() => [...document.querySelectorAll('#puzzles .pz-item')].map((it) => ({ label: it.querySelector('b').textContent, n: +((/×(\d+)/.exec(it.querySelector('.pz-n').textContent) || [])[1] || 0), moves: it.querySelectorAll('.pz-moves .mvx').length, li: (it.querySelector('a[href*="/training/"]') || {}).href, here: !!it.querySelector('[data-pz]') })));
  const labels = pz.map((x) => x.label);
  ok(pz.length && pz.every((x) => x.n >= 1 && x.n === x.moves && x.li && x.here) && new Set(labels).size === labels.length, 'a single row per type, with its number of times and its moves, a Lichess link and "5 here"', pz);
  await rv.click('#puzzles [data-pz="all"]');
  ok(await until(rv, (k) => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 5 * k, 15000, pz.length), 'global: 5 puzzles per mistake type, on the page', { types: pz.length, asked });
  ok(asked.length === pz.length && asked.every((a) => /nb=5&difficulty=easiest/.test(a)), "requested from Lichess: 5 per type, at your Elo's level (794: very easy)", asked);
  await rv.click('#trainer .trn-board .sq[data-s="h5"]'); await rv.click('#trainer .trn-board .sq[data-s="f7"]');
  ok(await until(rv, () => !!document.querySelector('#trainer .tdot.clean'), 3000), "puzzle solved in the review's trainer");
  const before = await rv.evaluate(() => (document.querySelector('#movelist .mv.on') || {}).dataset.p);
  await rv.keyboard.press('ArrowRight'); await rv.keyboard.press('Escape'); await rv.waitForTimeout(200);
  ok(await rv.evaluate((b) => document.getElementById('trainer').hidden && (document.querySelector('#movelist .mv.on') || {}).dataset.p === b, before), 'Esc closes the trainer; the arrows did not move the game underneath');
  await rv.click('#puzzles .pz-item [data-pz="0"]');
  ok(await until(rv, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 5, 15000), '"5 here": 5 puzzles of the chosen type');
  await rv.keyboard.press('Escape');

  // ---------------- autoplay: green button, adjustable stops
  const btns = await rv.evaluate(() => ({ next: document.getElementById('c-next').className, play: document.getElementById('c-play').className }));
  ok(!/main/.test(btns.next) && /go/.test(btns.play), 'the "next move" button turns grey again, autoplay is green', btns);
  await rv.click('#c-stops');
  const stops = await rv.evaluate(() => [...document.querySelectorAll('#stops input')].map((i) => i.value + (i.checked ? '✓' : '')));
  ok(stops.length === 10 && stops.filter((x) => /✓/.test(x)).sort().join() === ['blunder✓', 'brilliant✓', 'great✓', 'miss✓', 'mistake✓', 'superBrilliant✓'].sort().join(), 'default stops: great and better, mistake and worse', stops);
  await rv.click('#c-stops');
  await rv.keyboard.press('Home'); await rv.click('#c-play');
  const stopped = await until(rv, () => document.getElementById('c-play').textContent === '⏵', 60000);
  const at = await rv.evaluate(() => { const on = document.querySelector('#movelist .mv.on'); return on ? { p: on.dataset.p, ic: (on.querySelector('.cxi') || { getAttribute: () => '' }).getAttribute('class') } : null; });
  ok(stopped && at && /cxi-(superBrilliant|brilliant|great|mistake|miss|blunder)/.test(at.ic || ''), 'autoplay stops by itself on a chosen move', at);
  await rv.click('#c-stops'); for (const box of await rv.$$('#stops input:checked')) await box.click(); await rv.click('#c-stops');
  await rv.keyboard.press('Home'); await rv.click('#c-play'); await rv.waitForTimeout(3600);
  ok(await rv.evaluate(() => document.getElementById('c-play').textContent === '⏸' && +document.querySelector('#movelist .mv.on').dataset.p >= 3), 'no stop chosen: it carries on');
  await rv.click('#c-play');
  ok(await rv.evaluate(() => JSON.parse(localStorage.getItem('cxAutoStop')).length === 0), 'setting kept');
  await rv.evaluate(() => localStorage.removeItem('cxAutoStop'));

  // ---------------- theory known to the book: you are the one leaving it (4.d3), the theory went on…
  const it = await ctx.newPage(); watch(it, 'revue italienne');
  await it.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:italian')}&o=w`);
  ok(await until(it, () => !document.getElementById('btn-theory').hidden, 10000) && /Tu es sorti de la théorie : 4\.d3/.test(await it.evaluate(() => document.getElementById('btn-theory').textContent)), 'Italian: "You left the theory: 4.d3"', await it.evaluate(() => document.getElementById('btn-theory').textContent));
  await it.click('#btn-theory'); await it.waitForTimeout(250);
  const th2 = await it.evaluate(() => ({ ex: document.getElementById('explain').textContent, n: document.querySelectorAll('#explain .mvx[data-pv^="t:"]').length, first: (document.querySelector('#explain .mvx[data-pv="t:0"]') || {}).textContent }));
  ok(/La théorie continuait/.test(th2.ex) && th2.n >= 3 && th2.first && th2.first !== 'd3', 'the theory went on: the book line (at least 3 moves), without the played move', th2);
  await it.click('#explain .mvx[data-pv="t:0"]'); await it.waitForTimeout(150);
  ok(await it.evaluate(() => !!document.querySelector('#explain .mvx.on')), 'click on a theory move: preview on the board');
  await it.screenshot({ path: path.join(OUT, 'v219-theory.png') });

  // ---------------- Progress: who leaves the theory first
  await an.bringToFront(); await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => /Tu sors de la théorie en premier dans 50 % de tes parties \(1 sur 2\)/.test((document.querySelector('#tab-prog .bookfirst') || {}).textContent || ''), 30000), 'Progress: "you leave the theory first in 50% of your games"', await an.evaluate(() => (document.querySelector('#tab-prog .bookfirst') || {}).textContent));

  ok(await an.evaluate(() => !!document.querySelector('#tab-prog #pg-drill')), 'the positions of the day are still there');
  ok(await until(an, () => !!document.querySelector('#pg-drill-n'), 20000), 'positions of the day: adjustable session size');
  await an.selectOption('#pg-drill-n', '10'); await an.waitForTimeout(400);
  const ds = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxDrillInfo', (x) => r({ btn: document.querySelector('#pg-drill [data-p="drill"]').textContent, size: x.cxDrillInfo && x.cxDrillInfo.size }))));
  ok(/S'entraîner \(10\)/.test(ds.btn) && ds.size === 10, 'session set to 10 (the site hub follows)', ds);
  await an.click('#pg-drill [data-p="drill"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 10, 8000), 'session of 10 positions');
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);

  // ---------------- Progress: 5 puzzles per mistake type, on the page; arrows and circles on the puzzles' board
  ok(await until(an, () => !!document.querySelector('#tab-prog [data-p="pz5"]'), 30000), 'Progress: "5 puzzles per mistake type" button');
  const types = await an.evaluate(() => (document.querySelector('#tab-prog .pz5 .muted') || {}).textContent || ''), nTypes = (types.match(/×\d+/g) || []).length;
  asked.length = 0;
  await an.click('#tab-prog [data-p="pz5"]');
  ok(nTypes > 0 && await until(an, (k) => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 5 * k, 15000, nTypes) && asked.length === nTypes && asked.every((a) => /nb=5/.test(a)), 'Progress: 5 puzzles per mistake type met, on the page', { types, asked });
  const sqc = async (s) => { const b = await an.locator(`#trainer .trn-board .sq[data-s="${s}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [a2, a4, c3] = [await sqc('a2'), await sqc('a4'), await sqc('c3')];
  await an.mouse.move(...a2); await an.mouse.down({ button: 'right' }); await an.mouse.move(...a4, { steps: 5 }); await an.mouse.up({ button: 'right' });
  await an.mouse.move(...c3); await an.mouse.down({ button: 'right' }); await an.mouse.up({ button: 'right' }); await an.waitForTimeout(150);
  ok(await an.evaluate(() => document.querySelectorAll('#trainer svg.cxdraw line').length === 1 && document.querySelectorAll('#trainer svg.cxdraw circle').length === 1), 'puzzles: an arrow (right-click drag) and a circle (right click)');
  await an.bringToFront(); await an.screenshot({ path: path.join(OUT, 'v219-arrows.png') });
  await an.mouse.move(...c3); await an.mouse.down(); await an.mouse.up(); await an.waitForTimeout(150);
  ok(await an.evaluate(() => !document.querySelector('#trainer svg.cxdraw line, #trainer svg.cxdraw circle')), 'left click: drawings erased');
  await an.keyboard.press('Escape');

  // ---------------- filters: "Recommended" on 20 games, several time controls at once (Progress and History)
  ok(await an.evaluate(() => !!document.querySelector('#tab-prog [data-pf="n"][data-v="20"] .rec') && /20 recommandé/.test((document.querySelector('#tab-prog .pfn') || {}).textContent || '')), '"Last 20" marked "Recommended", with the training advice');
  const games = () => an.evaluate(() => (document.querySelector('#tab-prog .kpi b') || {}).textContent);
  const tcClick = async (v) => { await an.click(`#tab-prog [data-pf="tc"][data-v="${v}"]`); await until(an, () => !document.querySelector('#tab-prog .bar'), 20000); await an.waitForTimeout(900); };
  await tcClick('blitz'); const g1 = await games();
  await tcClick('rapid'); const g2 = await games(), on = await an.evaluate(() => [...document.querySelectorAll('#tab-prog .hchip.on[data-pf="tc"]')].map((b) => b.dataset.v).sort().join());
  await tcClick('blitz'); const g3 = await games();
  await tcClick('all');
  ok(g1 === '1' && g2 === '2' && on === 'blitz,rapid' && g3 === '1', 'Progress: blitz (1), blitz + rapid (2), then rapid alone (1)', { g1, g2, on, g3 });
  await an.click('.tab[data-tab="revues"]'); await until(an, () => document.querySelectorAll('#tab-revues .lrow').length === 2, 8000);
  await an.click('#tab-revues [data-hf="t"][data-v="blitz"]'); await an.waitForTimeout(150);
  const h1 = await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length);
  await an.click('#tab-revues [data-hf="t"][data-v="rapid"]'); await an.waitForTimeout(150);
  const h2 = await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length);
  await an.click('#tab-revues [data-hf="t"][data-v="all"]'); await an.waitForTimeout(150);
  ok(h1 === 1 && h2 === 2, 'History: several time controls at once', { h1, h2 });

  // ---------------- positions already done: not before their date (no more "anyway" session)
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get(null, (x) => {
    const cards = {}; Object.keys(x).filter((k) => /^cxRep:/.test(k)).forEach((k) => (x[k].moments || []).forEach((m) => { if (m.kind !== 'inacc' && m.bestUci) cards[k.slice(6) + '#' + m.ply] = { b: 2, due: Date.now() + 3 * 864e5, n: 1, ok: 1, last: Date.now() }; }));
    chrome.storage.local.set({ cxDrill: cards }, r);
  })));
  await an.click('.tab[data-tab="prog"]');
  ok(await until(an, () => /Rien à revoir aujourd'hui/.test((document.getElementById('pg-drill') || {}).textContent || '') && !document.querySelector('#pg-drill [data-p="drill"]'), 20000), "everything already done: nothing to review before each position's date", await an.evaluate(() => (document.getElementById('pg-drill') || {}).innerText));

  ok(errs.length === 0, 'no page error', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
