// v2.26 : ton plan selon ton niveau (paliers sur l'échelle chess.com rapide, Lichess et blitz convertis), la Progression rangée en
// sections (filtres repliés, plan en tête, navigation, sections repliables, explications rangées), l'analyse à l'aveugle dans la revue
// (proposée à la 1re ouverture à partir de 1000, étiquettes, révéler, note) et son réglage dans le Studio.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const load = (files) => { const ctx = { console, setTimeout, clearTimeout }; ctx.globalThis = ctx; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const ev = (arr) => DEV.concat(['']).map((_, i) => ({ cp: arr[i] != null ? arr[i] : arr[arr.length - 1] }));
const BLUNDER_NC3 = ev([20, 20, 20, 20, 20, 20, 20, 20, 20, -700]); // 5.Nc3 ?? (demi-coup 8), le reste tient
const PUZ = { pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6', solution: ['h5f7'] };

/* ================================================================ sans navigateur */
const P = load(['analyse/vendor/chess.js', 'review/bookkey.js', 'review/book.js', 'review/classify.js', 'analyse/lib/i18n.js', 'analyse/lib/core.js', 'shared/library.js', 'shared/level.js', 'review/blind.js']);
const A = P.CXA, R = P.CXReview, Lv = P.CX.Level, B = P.CXBlind;
{ // niveaux
  ok(Lv.toCc(1325, 'chesscom', 'rapid') === 1325 && Lv.toCc(1300, 'chesscom', 'blitz') === 1500 && Lv.toCc(1795, 'lichess', 'rapid') === 1500 && Lv.toCc(1490, 'lichess', 'rapid') === 1085 && Lv.toCc(1620, 'lichess', 'blitz') === 1500 && Lv.toCc(1300, 'chesscom', 'bullet') === 1500,
    'échelle commune (chess.com rapide) : correspondances ChessGoals exactes aux points connus (blitz chess.com, Lichess rapide et blitz ; bullet lu comme blitz)');
  ok(Lv.toCc(1000, 'lichess', 'rapid') === 525 && Lv.toCc(2400, 'lichess', 'rapid') === 2230 && Lv.toCc(0) === null && Lv.toCc(1640, 'lichess', 'rapid') > 1170 && Lv.toCc(1640, 'lichess', 'rapid') < 1500,
    'entre les points : interpolation ; au-delà : même écart qu\'au point le plus proche', [Lv.toCc(1000, 'lichess', 'rapid'), Lv.toCc(2400, 'lichess', 'rapid'), Lv.toCc(1640, 'lichess', 'rapid')]);
  ok(['b0', 'b1', 'b2', 'b3', 'b4'].join() === [499, 500, 1499, 1500, 2600].map((x) => Lv.bracketOf(x).id).join() && Lv.bracketOf(null) === null && Lv.BLIND_MIN === 1000, 'paliers : moins de 500, 500-1000, 1000-1500, 1500-2000, 2000 et plus');
  const E = (key, rating, extra) => Object.assign({ key, at: rating, me: 'w', players: { w: { rating } }, tc: 'rapid' }, extra);
  ok(Lv.platformOf(E('li:abc', 1)) === 'lichess' && Lv.platformOf(E('li:abc', 1, { cc: 'live/1' })) === 'chesscom' && Lv.platformOf(E('mv:x', 1)) === 'chesscom' && Lv.platformOf(E('cc:live/2', 1)) === 'chesscom',
    'plateforme d\'une partie : une partie chess.com analysée via Lichess reste chess.com');
  ok(Lv.fromEntries([E('cc:1', 1200), E('cc:2', 1300), E('li:3', 1795), E('cc:4', 0)], 20) === 1300 && Lv.fromEntries([], 20) === null, 'ton niveau : la médiane de tes classements convertis', Lv.fromEntries([E('cc:1', 1200), E('cc:2', 1300), E('li:3', 1795)], 20));
}
{ // la note de l'analyse à l'aveugle
  const mv = [{ ply: 0, color: 'w', san: 'e4', cls: 'book' }, { ply: 1, color: 'b', san: 'e5', cls: 'blunder' }, { ply: 2, color: 'w', san: 'Nf3', cls: 'best' }, { ply: 4, color: 'w', san: 'Bc4', cls: 'blunder' },
    { ply: 6, color: 'w', san: 'Ng5', cls: 'mistake' }, { ply: 8, color: 'w', san: 'Qh5', cls: 'superBrilliant' }, { ply: 10, color: 'w', san: 'a3', cls: 'good' }, { ply: 12, color: 'w', san: 'Kh1', cls: 'forced' }];
  const r = B.score(mv, { 4: 'blunder', 6: 'blunder', 8: 'brilliant', 10: 'mistake', 12: 'blunder', 1: 'blunder' }, 'w');
  ok(r.n === 3 && r.hit === 2.5 && r.fa === 1 && r.note === 67 && r.mine === 5 && r.rows.map((x) => x.ply + ':' + x.pts).join() === '4:1,6:0.5,8:1,10:0',
    'note : bonne étiquette 1, bonne famille ½, fausse alerte −½ ; théorie, coup forcé et coups adverses hors jeu ; super brillant = brillant', r);
  ok(B.score(mv, {}, 'w').note === 0 && B.score([{ ply: 0, color: 'w', cls: 'best' }], {}, 'w').note === 100 && B.score([{ ply: 0, color: 'w', cls: 'best' }], { 0: 'mistake' }, 'w').note === 80 && B.score(mv, { 4: 'great' }, 'w').hit === 0,
    'rien trouvé = 0 ; partie sans coup marquant = 100 moins les fausses alertes ; mauvaise famille = 0');
}
{ // le roque dans le résumé de chaque partie, et la statistique
  const rep = (me) => A.scoreFromReview({ me }, { eng: {} }, R.classify({ sans: DEV, evals: ev([20]), bookPly: 6, bookExact: true, eng: {} }, { superBrilliant: false, mateMax: 12 }));
  ok(A.REP_V >= 6 && rep('b').castle === 9 && rep('w').castle === null, 'résumé v6 : le demi-coup de ton roque (null sans roque)', [rep('b').castle, rep('w').castle]);
  const g = (castle, result) => ({ plies: 60, castle, result });
  const cs = A.castleStats([g(9, 'w'), g(15, 'w'), g(25, 'l'), g(null, 'l'), g(null, 'w'), { plies: 20, castle: null }]);
  ok(cs.n === 5 && cs.early === 0.4 && cs.never === 0.4 && cs.avg === (5 + 8 + 13) / 3 && cs.lossNever === 0.5 && A.castleStats([]) === null, 'roque : avant le 10e coup, jamais, coup moyen, défaites sans roque (parties de 20 coups et plus)', cs);
}

/* ================================================================ dans Edge */
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    const u = r.request().url(), nb = +((/[?&]nb=(\d+)/.exec(u) || [])[1] || 5);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: nb }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 900, solution: PUZ.solution, themes: [], initialPly: 5 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(400);
  const seed = (rating, games, extra) => an.evaluate(([dev, evs, now, rating, games, extra]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false; Object.assign(s.features.autoLichessAnalysis.review, extra || {});
    const lib = [], o = {};
    for (let i = 0; i < games; i++) {
      const key = 'mv:p' + i, lose = i % 3 === 0;
      lib.push({ key, at: now - i * 36e5, me: 'w', players: { w: { name: 'LusoWall', rating }, b: { name: 'opp' + i, rating: rating - 40 } }, opening: 'Italian Game', winner: lose ? 'black' : 'white', status: 'resign', result: '', local: true, acc: { w: 72, b: 64 }, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: i === games - 1 && games > 2 ? 'review' : 'bulk', depth: 14, tc: 'rapid', tcs: '600', flag: null, title: '', folder: null });
      o['cxRev:' + key] = { sans: dev, evals: lose ? evs : dev.concat(['']).map(() => ({ cp: 20 })), bestUcis: null, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14 };
    }
    chrome.storage.local.clear(() => chrome.storage.local.set(Object.assign(o, { chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false }, cxLib: lib }), r));
  }), [DEV, BLUNDER_NC3, Date.now(), rating, games, extra]);
  await seed(1310, 24);
  await an.evaluate(() => { localStorage.removeItem('cxLevelPick'); localStorage.removeItem('cxProgSec'); localStorage.removeItem('cxProgFilters'); });

  /* ---------------- Progression : filtres repliés, ton plan, sections */
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => !!document.querySelector('#pg-plan') && !!document.querySelector('#ps-bilan .kpi'), 30000), 'Progression : le plan et le bilan sont là');
  const top = await an.evaluate(() => {
    const kids = [...document.getElementById('tab-prog').children].map((x) => x.id || x.className.split(' ').slice(0, 3).join('.'));
    const fl = document.querySelector('details.pfd');
    return { kids, filtersOpen: fl.open, scope: document.getElementById('pg-scope').textContent, chipsVisible: document.querySelector('[data-pf="n"]').checkVisibility() };
  });
  ok(top.kids.slice(0, 7).join('|') === 'card.pfil.pfd|pg-plan|pnav|ps-train|ps-bilan|ps-habits|ps-open' && !top.filtersOpen && !top.chipsVisible && /20 dernières parties/.test(top.scope),
    'en haut : les filtres repliés sur une ligne (le choix en résumé), le plan, la navigation, puis 4 sections', top);
  const plan = await an.evaluate(() => { const c = document.getElementById('pg-plan'); return { lvl: document.getElementById('pg-lvlpick').selectedOptions[0].textContent, br: c.querySelector('.plbr').textContent, items: [...c.querySelectorAll('.pli')].map((x) => (x.classList.contains('mine') ? '★' : '') + x.querySelector('.plb > b').textContent), acts: c.querySelectorAll('.plbtn').length, reco: [...document.querySelectorAll('.card.reco')].map((x) => x.id) }; });
  ok(/Auto \(≈ 1310 rapide chess\.com\)/.test(plan.lvl) && plan.br === '1000 à 1500 : calcul et finales de base' && plan.items.length === 4 && /^★D'après tes parties : 100 % de tes défaites viennent de « Ouverture ratée »/.test(plan.items[0]) && plan.items[1] === 'Calcul forcé : échecs, captures, menaces',
    'ton plan : ton niveau (≈ 1310), ton palier, d\'abord ce que disent tes parties, puis les priorités du palier', plan);
  ok(plan.acts >= 6 && plan.reco.includes('pg-ops') && plan.reco.includes('pg-eg') && await an.evaluate(() => /pour ton niveau/.test(document.querySelector('#pg-eg h2').textContent)), 'chaque priorité a ses boutons ; les cartes conseillées sont marquées « 🎯 pour ton niveau »', plan.reco);
  // un autre palier, choisi à la main
  await an.selectOption('#pg-lvlpick', 'b0'); await an.waitForTimeout(300);
  const p0 = await an.evaluate(() => ({ br: document.querySelector('#pg-plan .plbr').textContent, items: [...document.querySelectorAll('#pg-plan .pli .plb > b')].map((x) => x.textContent), pick: localStorage.getItem('cxLevelPick') }));
  ok(p0.br === 'Moins de 500 : la sécurité des pièces' && p0.items.includes('Ne plus donner de pièces') && p0.items.includes('Les mats de base : deux tours, la dame') && p0.pick === 'b0', 'niveau choisi à la main : le plan du palier « moins de 500 » (gardé)', p0);
  // problèmes d'un thème, depuis le plan
  await an.click('#pg-plan [data-p="pzt"][data-angle="hangingPiece"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 10, 8000) && await an.evaluate(() => /10 problèmes « pièce en prise »/.test(document.querySelector('#trainer .trn-top b').textContent)),
    '« 10 problèmes « pièce en prise » » : l\'entraîneur s\'ouvre sur 10 problèmes Lichess du thème');
  await an.keyboard.press('Escape'); await an.waitForTimeout(300);
  await an.click('#pg-plan [data-p="eg1"][data-id="eg:mate-2r"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && /deux tours/.test(document.querySelector('#trainer .trn-title').textContent), 5000), 'une finale du plan s\'ouvre sur le plateau');
  await an.keyboard.press('Escape'); await an.waitForTimeout(300);
  await an.selectOption('#pg-lvlpick', 'auto'); await an.waitForTimeout(300);
  // navigation et sections repliables
  await an.click('.pnav [data-goto="ps-open"]');
  ok(await until(an, () => { const r = document.getElementById('ps-open').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }, 4000), 'navigation : « 📖 Tes ouvertures » amène à sa section');
  await an.click('#ps-habits .psech'); await an.waitForTimeout(200);
  ok(await an.evaluate(() => document.getElementById('ps-habits').classList.contains('shut') && !document.querySelector('#ps-habits .psecb').offsetParent && JSON.parse(localStorage.getItem('cxProgSec')).habits === true), 'une section se replie d\'un clic sur son titre (gardé)');
  await an.click('.pnav [data-goto="ps-habits"]'); await an.waitForTimeout(500);
  ok(await an.evaluate(() => !document.getElementById('ps-habits').classList.contains('shut')), 'la navigation déplie une section repliée');
  await an.click('details.pfd > summary'); await an.waitForTimeout(200);
  ok(await an.evaluate(() => document.querySelector('details.pfd').open && document.querySelector('[data-pf="n"]').checkVisibility() && localStorage.getItem('cxProgFilters') === '1'), 'les filtres se déplient (gardé)');
  const hd = await an.evaluate(() => ({ n: document.querySelectorAll('#tab-prog details.hintd').length, long: [...document.querySelectorAll('#tab-prog .psecb .card p.hint')].filter((p) => p.textContent.length >= 160 && !p.closest('details')).length }));
  ok(hd.n >= 3 && hd.long === 0, 'les longues explications sont rangées sous « ⓘ Comment ça marche »', hd);
  ok(await an.evaluate(() => !!document.querySelector('#ps-bilan .psech [data-p="html"]') && !!document.querySelector('#ps-bilan .psech [data-p="txt"]')), 'l\'export du bilan (.txt, html) est dans l\'en-tête du bilan');
  await an.screenshot({ path: path.join(OUT, 'v226-prog.png') });
  // « Me proposer l'analyse à l'aveugle » depuis le plan
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { x.chessSettings.features.autoLichessAnalysis.review.blindAsk = false; chrome.storage.local.set({ chessSettings: x.chessSettings }, r); })));
  await an.evaluate(() => localStorage.setItem('cxLevelPick', 'b3')); await an.reload();
  ok(await until(an, () => !!document.querySelector('#pg-plan [data-p="blindon"]'), 25000), 'réglage refusé : le plan propose « 📝 Me proposer l\'analyse à l\'aveugle »');
  await an.click('#pg-plan [data-p="blindon"]');
  ok(await until(an, () => /Analyse à l'aveugle proposée/.test(document.getElementById('pg-plan').textContent), 3000) && await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => r(x.chessSettings.features.autoLichessAnalysis.review.blindAsk === true)))),
    'un clic : réglé tout de suite dans le Studio');
  await an.evaluate(() => localStorage.removeItem('cxLevelPick'));

  /* ---------------- revue : l'analyse à l'aveugle, proposée d'office à partir de 1000 */
  await seed(1310, 3);
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:p0')}`);
  ok(await until(rv, () => !document.getElementById('blindAsk').hidden, 15000), 'revue d\'une partie jamais vue (niveau ≈ 1310) : « 📝 Analyser ta partie à l\'aveugle ? »');
  const hid = await rv.evaluate(() => ({ blind: document.body.classList.contains('blind'), evalbar: getComputedStyle(document.getElementById('evalbar')).visibility, icons: document.querySelectorAll('#movelist .mv svg, #movelist .mv img').length, colored: [...document.querySelectorAll('#movelist .mv')].filter((b) => b.style.color).length, sumTab: getComputedStyle(document.querySelector('.tabb[data-tab="summary"]')).display, acc: document.querySelectorAll('#pbarTop .acc, #pbarBot .acc').length }));
  ok(hid.blind && hid.evalbar === 'hidden' && hid.icons === 0 && hid.colored === 0 && hid.sumTab === 'none' && hid.acc === 0, 'derrière la question, rien du moteur : ni évaluation, ni classes, ni précision, ni bilan', hid);
  await rv.click('#blindAsk [data-bl="go"]'); await rv.waitForTimeout(300);
  ok(await rv.evaluate(() => document.getElementById('blindAsk').hidden && /Avance coup par coup/.test(document.getElementById('comment').textContent)), '« Annoter ma partie » : la question se ferme, la consigne s\'affiche');
  for (let k = 0; k < 9; k++) { await rv.keyboard.press('ArrowRight'); await rv.waitForTimeout(60); }
  const c9 = await rv.evaluate(() => ({ t: document.getElementById('comment').textContent, chips: document.querySelectorAll('#comment .blc').length, badge: document.querySelectorAll('#board .bdg').length, arrow: document.querySelectorAll('#board svg line, #board svg polygon').length }));
  ok(/Ton coup 5\.Nc3 : comment le notes-tu \?/.test(c9.t) && c9.chips === 7 && c9.badge === 0, 'ton coup 5.Nc3 : 7 étiquettes, pas de pastille ni de flèche du moteur', c9);
  await rv.keyboard.press('7'); await rv.waitForTimeout(150); // ?? Gaffe
  await rv.screenshot({ path: path.join(OUT, 'v226-blind.png') });
  ok(await rv.evaluate(() => /\?\?/.test(document.querySelector('#movelist .mv[data-p="9"]').textContent) && document.querySelector('#comment .blc.bl-blunder').classList.contains('on')), 'touche 7 : « ?? Gaffe », visible dans la liste des coups');
  for (let k = 0; k < 2; k++) { await rv.keyboard.press('ArrowLeft'); await rv.waitForTimeout(60); }
  await rv.click('#comment [data-l="mistake"]'); await rv.waitForTimeout(150); // 4.a3 ? : une fausse alerte
  await rv.keyboard.press('ArrowLeft'); await rv.waitForTimeout(100);
  ok(await rv.evaluate(() => /Coup adverse 3…Bc5/.test(document.getElementById('comment').textContent) && !document.querySelector('#comment .blc')), 'coup adverse : pas d\'étiquette, juste « pense à sa menace »');
  await rv.click('#comment [data-bl="reveal"]'); await rv.waitForTimeout(500);
  const res = await rv.evaluate(() => { const b = document.getElementById('blindRes'); return { shown: !b.hidden, txt: b.innerText.replace(/\s+/g, ' '), rows: [...b.querySelectorAll('.blrow')].map((x) => x.className.replace('blrow ', '') + ':' + x.dataset.p), blind: document.body.classList.contains('blind'), tab: document.querySelector('.tabb.on').dataset.tab, evalbar: getComputedStyle(document.getElementById('evalbar')).visibility }; });
  ok(res.shown && !res.blind && res.tab === 'summary' && res.evalbar === 'visible' && /^📝 Ton analyse à l'aveugle 50\/100 1 sur 1 coup\(s\) marquant\(s\) trouvé\(s\) · 1 fausse\(s\) alerte\(s\)/.test(res.txt) && res.rows.join() === 'ko:7,ok:9',
    '« Révéler » : la revue complète revient, avec ta note (50/100 : la gaffe trouvée, une fausse alerte) et le détail coup par coup', res);
  const st = await rv.evaluate(() => new Promise((r) => chrome.storage.local.get('cxBlind', (x) => r(x.cxBlind['mv:p0']))));
  ok(st && st.st === 'done' && st.note === 50 && st.n === 1 && st.fa === 1 && st.labels[8] === 'blunder' && st.labels[6] === 'mistake', 'résultat gardé (cxBlind)', st);
  await rv.click('#blindRes .blrow[data-p="9"]'); await rv.waitForTimeout(300);
  ok(await rv.evaluate(() => /5\.Nc3|Nc3/.test(document.getElementById('comment').textContent) && !!document.querySelector('#board .bdg')), 'un clic sur une ligne du détail : le coup, avec sa vraie classe');
  await rv.screenshot({ path: path.join(OUT, 'v226-blind-res.png') });
  await rv.reload(); await rv.waitForTimeout(2500);
  ok(await rv.evaluate(() => document.getElementById('blindAsk').hidden && !document.getElementById('blindRes').hidden && /50/.test(document.getElementById('blindRes').textContent)), 'rouverte : plus de question, la note reste en tête du bilan');
  // « Voir l'analyse » + « Ne plus me le proposer »
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:p1')}`);
  ok(await until(rv, () => !document.getElementById('blindAsk').hidden, 15000), 'une autre partie jamais vue : la question revient');
  await rv.check('#blindNever'); await rv.click('#blindAsk [data-bl="skip"]'); await rv.waitForTimeout(600);
  const sk = await rv.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxBlind', 'chessSettings'], (x) => r({ seen: x.cxBlind['mv:p1'] && x.cxBlind['mv:p1'].st, ask: x.chessSettings.features.autoLichessAnalysis.review.blindAsk, blind: document.body.classList.contains('blind'), acc: document.querySelectorAll('#summary .accv').length }))));
  ok(sk.seen === 'seen' && sk.ask === false && !sk.blind && sk.acc === 2, '« Voir l\'analyse » + « Ne plus me le proposer » : la revue normale, le réglage passe à non', sk);
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:p2')}`); await rv.waitForTimeout(2500);
  ok(await rv.evaluate(() => document.getElementById('blindAsk').hidden && !document.body.classList.contains('blind')) && await rv.evaluate(() => new Promise((r) => chrome.storage.local.get('cxBlind', (x) => r(x.cxBlind['mv:p2'].st === 'seen')))),
    'réglé sur non : plus de question, la partie compte comme vue');
  // en dessous de 1000 (réglage pas choisi) : pas de question
  await seed(700, 2);
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:p0')}`); await rv.waitForTimeout(2500);
  ok(await rv.evaluate(() => document.getElementById('blindAsk').hidden && !document.body.classList.contains('blind')), 'niveau ≈ 700 (réglage pas choisi) : la revue s\'ouvre directement');
  // une partie déjà revue (avant la v2.26, sans marque « vue ») : pas de question, même à 1310 avec le réglage sur oui
  await seed(1310, 3, { blindAsk: true });
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:p2')}`); await rv.waitForTimeout(2500);
  ok(await rv.evaluate(() => document.getElementById('blindAsk').hidden && !document.body.classList.contains('blind') && document.querySelectorAll('#summary .accv').length === 2),
    'partie déjà revue (src « review ») : la revue s\'ouvre directement, sans question');

  /* ---------------- Studio : le réglage et son « Recommandé » selon ton niveau */
  await seed(700, 2);
  const op = await ctx.newPage(); watch(op, 'options');
  const opt = async () => { await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(1200); return op.evaluate(() => ({ on: document.getElementById('rvBlind').checked, rec: !document.getElementById('rvBlindRec').hidden })); };
  ok(JSON.stringify(await opt()) === JSON.stringify({ on: false, rec: false }), 'Studio, niveau ≈ 700 : case décochée, pas de « Recommandé »');
  await seed(1310, 3);
  ok(JSON.stringify(await opt()) === JSON.stringify({ on: true, rec: true }), 'niveau ≈ 1310 : cochée d\'office et « Recommandé »');
  await op.click('.nav[data-tab="tab-analysis"], .nav[data-tab="tab-lichess"], .nav[data-tab="tab-review"]').catch(() => {});
  await op.evaluate(() => { const c = document.getElementById('rvBlind'); c.checked = false; c.dispatchEvent(new Event('change')); }); await op.waitForTimeout(400);
  ok(await op.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => r(x.chessSettings.features.autoLichessAnalysis.review.blindAsk === false)))), 'décochée : enregistré tout de suite (non)');

  ok(errs.length === 0, 'aucune erreur de page', errs);
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
