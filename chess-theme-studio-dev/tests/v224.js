// v2.24 : finales essentielles contre la tablebase, « Contre qui tu joues bien », le récit de ta partie, l'analyse automatique désactivée
// par défaut, « Analyse » et « Historique » du hub sur des onglets bien distincts (profil replié, onglet dans l'en-tête), badges de prix
// des liens du hub. Tout est hors ligne : la tablebase de Lichess est simulée (la vraie : tools/real-v224.js).
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const load = (files) => { const ctx = { console, setTimeout, clearTimeout }; ctx.globalThis = ctx; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

/* ================================================================ sans navigateur */
const P = load(['analyse/vendor/chess.js', 'analyse/lib/i18n.js', 'analyse/lib/core.js', 'analyse/endgames.js', 'review/story.js']);
const A = P.CXA, E = P.CXEnd, S = P.CXStory, Chess = P.ChessLib.Chess;
A.setLang('fr');
const T = A.t;
{ // finales : la liste, le verdict, l'objectif atteint
  const ids = E.LIST.map((x) => x.id), legal = E.LIST.every((x) => { try { const g = new Chess(x.fen); return g.moves().length > 0 && !g.isGameOver(); } catch (e) { return false; } });
  ok(E.LIST.length === 11 && new Set(ids).size === 11 && legal && E.LIST.every((x) => ['mate', 'win', 'hold'].includes(x.goal) && x.moves > 0 && E.GROUPS.includes(x.group)),
    '11 finales essentielles, positions légales, un objectif et un budget de coups chacune', ids);
  ok(E.LIST.every((x) => T('egN_' + x.id) !== 'egN_' + x.id && T('egT_' + x.id) !== 'egT_' + x.id), 'chaque finale a un nom et une consigne');
  ok(E.LIST.filter((x) => E.pieces(x.fen) > 7).map((x) => x.id).join() === 'kp-break', 'toutes jouables contre la tablebase (7 pièces au plus), sauf la percée (Stockfish)');
  const v = (g, c, d) => { const r = E.verdict(g, c, d); return r && r.res + ':' + r.key; };
  ok(v('hold', 'draw') === 'clean:egHeld' && v('hold', 'win') === 'clean:egHeld' && v('hold', 'loss') === 'fail:egLost' && v('mate', 'win') === 'solved:egNoMate' && v('mate', 'draw') === 'fail:egDrawn'
    && v('win', 'win', true) === 'clean:egWon' && v('win', 'win', false) === 'solved:egNotYet' && v('win', 'loss') === 'fail:egLost' && E.verdict('win', null) === null,
    'verdict de la tablebase : tenu, perdu, devenu nulle, pas encore mat, objectif atteint ou pas');
  ok(E.catOf('cursed-win') === 'draw' && E.catOf('blessed-loss') === 'draw' && E.catOf('syzygy-win') === 'win' && E.catOf('maybe-loss') === 'loss' && E.catOf('unknown') === null && E.flip('win') === 'loss' && E.flip('draw') === 'draw',
    'catégories de la tablebase (règle des 50 coups = nulle) et changement de camp');
  const kw = E.byId('kp-win'), qp = E.byId('q-pawn7');
  ok(E.doneOf(kw, '4Q3/5K2/8/2k5/8/8/8/8 b - - 0 11', 'w') && !E.doneOf(kw, kw.fen, 'w') && E.doneOf(qp, '8/8/8/8/8/2Q5/4k3/7K b - - 0 2', 'w') && !E.doneOf(qp, qp.fen, 'w') && !E.doneOf(E.byId('mate-q'), E.byId('mate-q').fen, 'w'),
    'objectif atteint : pion promu (une dame de plus), pion adverse pris');
  const pl = E.playOf(kw, () => null, T);
  ok(pl.goal === 'win' && pl.moves === 16 && pl.ok === 400 && pl.half === 150 && typeof pl.judge === 'function' && typeof pl.done === 'function' && E.playOf(E.byId('mate-r'), () => null, T).done === null,
    'options du plateau : objectif, budget, seuils du moteur si la tablebase manque, juge et objectif atteint');
}
{ // contre qui tu joues bien
  const g = [];
  for (let i = 0; i < 8; i++) g.push({ me: 1210, opp: 950, result: i < 4 ? 'w' : 'l', acc: 70 });
  for (let i = 0; i < 6; i++) g.push({ me: 1210, opp: 1200, result: i < 3 ? 'w' : 'l', acc: 80 });
  for (let i = 0; i < 6; i++) g.push({ me: 1210, opp: 1450, result: i < 3 ? 'w' : 'd' });
  g.push({ me: 0, opp: 1300, result: 'w' }, { me: 1200, opp: 1300, result: null });
  const r = A.oppStats(g), m2 = r.by.m2, p2 = r.by.p2;
  ok(r.n === 20 && m2.n === 8 && r.by.eq.n === 6 && p2.n === 6 && r.by.m1.n === 0 && Math.abs(m2.score - 0.5) < 1e-9 && Math.abs(m2.expected - 1 / (1 + Math.pow(10, -260 / 400))) < 1e-9,
    'tranches d\'écart de classement (parties sans les deux classements ou sans résultat ignorées), score attendu de l\'Elo', { n: r.n, m2: [m2.n, m2.score, m2.expected] });
  ok(r.worst === 'm2' && r.best === 'p2' && m2.diff < -0.25 && p2.diff > 0.5 && m2.accAvg === 70 && p2.accAvg === null && r.meAvg === 1210 && r.oppAvg === Math.round((8 * 950 + 6 * 1200 + 6 * 1450) / 20),
    'où tu fais moins bien (contre bien plus faible) et mieux (contre bien plus fort) que prévu, précision par tranche', { worst: r.worst, best: r.best });
  ok(r.perf === Math.round(r.oppAvg + 400 * Math.log10(0.575 / 0.425)) && r.perf === 1228 && Math.abs(r.all.score - 0.575) < 1e-9 && A.oppStats([]).n === 0 && A.oppStats([]).perf === null, 'performance : classement moyen des adversaires + 400·log10(p/(1−p))', r.perf);
}
{ // le récit de ta partie
  const ep = (e) => (e.mate != null && e.mate !== 0 ? (e.mate > 0 ? 1 : 0) : 1 / (1 + Math.exp(-0.004 * (e.cp || 0))));
  const fmt = (e) => (e.mate != null && e.mate !== 0 ? (e.mate > 0 ? '+' : '−') + 'M' + Math.abs(e.mate) : (e.cp > 0 ? '+' : e.cp < 0 ? '−' : '') + Math.abs((e.cp || 0) / 100).toFixed(1));
  const mk = (list) => list.map(([san, cls, b, a], i) => ({ ply: i, color: i % 2 ? 'b' : 'w', san, cls, evalBefore: { cp: b }, evalAfter: { cp: a }, mate: san.endsWith('#'), loss: 0 }));
  const mv = mk([['e4', 'book', 20, 30], ['e5', 'book', 30, 30], ['Nf3', 'best', 30, 30], ['f6', 'blunder', 30, 250], ['Nxe5', 'best', 250, 260], ['fxe5', 'mistake', 260, 600], ['Qh5+', 'miss', 600, 100], ['Ke7', 'best', 100, 100]]);
  const base = { me: 'w', moves: mv, ep: (e) => ep(e), fmt, opening: 'Italian Game', theory: { ply: 3, mine: false, m: mv[3] }, winner: 'black', status: '', flag: 'me', clk: [178, 179, 170, 175, 100, 170, 15, 160], tc: { base: 180, inc: 0 }, acc: { w: 71.2, b: 64 } };
  const s = S.build(base, T), txt = s.join(' ');
  ok(s[0] === 'Ouverture : Italian Game, tu avais les Blancs.' && s[1] === 'Ton adversaire a quitté la théorie le premier, au coup 2 (2…f6).' && /Au coup 2, 2…f6\?\? de ton adversaire t'a donné l'avantage \(\+2\.5\)\./.test(txt),
    'récit : ouverture, qui a quitté la théorie, la première prise d\'avantage (un cadeau de l\'adversaire)', s.slice(0, 3));
  ok(/Le tournant : ton 4\.Qh5\+\? au coup 4, qui fait passer la partie de \+6\.0 à \+1\.0\./.test(txt) && /Tu as perdu au temps\./.test(txt) && /Dommage : tu étais gagnant \(\+6\.0\) au coup 3\./.test(txt) && /Et pourtant, la position était pour toi \(\+1\.0\)\./.test(txt),
    'récit : le tournant, la défaite au temps, l\'avantage gâché et la position encore pour toi', txt);
  ok(/Ta plus longue réflexion : 1 min 25 s au coup 4 \(4\.Qh5\+\)\./.test(txt) && /Tu étais en zeitnot dès le coup 4\./.test(txt) && /Précision : 71\.2 contre 64\.0 pour ton adversaire\./.test(txt) && /De ton côté : 1 occasion manquée\./.test(txt),
    'récit : la pendule (plus longue réflexion, zeitnot), la précision et tes coups marquants', txt);
  const blk = S.build(Object.assign({}, base, { me: 'b', ep: (e) => 1 - ep(e), winner: 'black', flag: null, status: 'resign', clk: null, theory: null }), T).join(' ');
  ok(/tu avais les Noirs/.test(blk) && /Ton adversaire a abandonné\./.test(blk) && /Belle remontée : tu étais à −6\.0 au coup 3\./.test(blk) && /De ton côté : 1 gaffe et 1 erreur\./.test(blk) && !/réflexion/.test(blk),
    'récit vu des Noirs : évaluations retournées, abandon, belle remontée, gaffe et erreur', blk);
  const mate = mk([['e4', 'best', 20, 30], ['g5', 'inaccuracy', 30, 120], ['d4', 'best', 120, 130], ['f5', 'blunder', 130, 900], ['Qh5#', 'best', 900, 900]]);
  const ms = S.build({ me: 'w', moves: mate, ep, fmt, opening: '', theory: null, winner: null, status: '', acc: { w: 99, b: 20 } }, T).join(' ');
  ok(/^Tu avais les Blancs\./.test(ms) && /Tu as gagné par échec et mat\./.test(ms) && /Aucune erreur de ta part : une partie propre\./.test(ms), 'récit : gagné par mat (lu sur le dernier coup), partie propre', ms);
  const dr = S.build({ me: 'w', moves: mk([['e4', 'best', 20, 30], ['e5', 'best', 30, 30], ['Qh5', 'great', 30, 900], ['Ke7', 'best', 900, 900], ['Qe5+', 'blunder', 900, 0], ['Kf7', 'best', 0, 0], ['Qh5+', 'best', 0, 0], ['Ke7', 'best', 0, 0]]), ep, fmt, status: 'repetition', acc: {} }, T).join(' ');
  ok(/Nulle par répétition\./.test(dr) && /Tu as été gagnant \(\+9\.0\) au coup 2 : une nulle qui laisse des regrets\./.test(dr) && /De ton côté : 1 gaffe, mais aussi 1 coup « Excellent »\./.test(dr), 'récit : nulle par répétition qui laisse des regrets, gaffe et coup « Excellent »', dr);
  A.setLang('en'); const en = S.build(base, A.t).join(' '); A.setLang('fr');
  ok(/^Opening: Italian Game, you had White\./.test(en) && /You lost on time\./.test(en) && /Your longest think: 1 min 25 s/.test(en), 'récit en anglais', en.slice(0, 120));
}

/* ================================================================ dans Edge */
const TB = {}; let tbCalls = [], tb429 = new Set();
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><title>chess.com</title></head><body><p>accueil</p></body></html>' }));
  // tablebase simulée : réponses par position (plateau + trait) ; une position marquée 429 répond d'abord « trop de requêtes » ; le reste : 503
  await ctx.route('https://tablebase.lichess.ovh/**', (r) => {
    const fen = new URL(r.request().url()).searchParams.get('fen') || '', k = fen.split(' ').slice(0, 2).join(' ');
    tbCalls.push(k);
    if (tb429.has(k)) { tb429.delete(k); return r.fulfill({ status: 429, body: '' }); }
    return TB[k] ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(TB[k]) }) : r.fulfill({ status: 503, body: '' });
  });
  const sw = ctx.serviceWorkers()[0], id = new URL(sw.url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);

  /* ---------------- analyse automatique : désactivée tant qu'on ne la coche pas */
  await an.evaluate(() => new Promise((r) => chrome.storage.local.remove(['cxAuto', 'cxAutoState'], r)));
  const swOff = await sw.evaluate(async () => (await autoCfg()).on);
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#ana`); await an.reload(); await an.waitForTimeout(900);
  ok(swOff === false && await an.evaluate(() => !!document.getElementById('au-on') && !document.getElementById('au-on').checked), 'analyse automatique désactivée par défaut (service worker et case de la page)', swOff);

  /* ---------------- page Analyse : profil replié, onglet dans l'en-tête */
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: '' }, chessWelcomeSeen: true, cxAuto: { on: false } }, r)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.reload(); await an.waitForTimeout(800);
  const noUser = await an.evaluate(() => ({ mini: document.getElementById('profile').classList.contains('mini'), fold: document.getElementById('p-fold').hidden }));
  ok(!noUser.mini && noUser.fold, 'sans pseudo : le formulaire du profil reste ouvert', noUser);
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall', accounts: [{ platform: 'lichess', username: 'Luso2' }] } }, r)));
  await an.reload(); await an.waitForTimeout(800);
  const pr = await an.evaluate(() => ({ mini: document.getElementById('profile').className, txt: document.getElementById('p-mini').textContent, h: document.getElementById('h-tab').textContent, title: document.title, height: document.getElementById('profile').offsetHeight }));
  ok(/mini/.test(pr.mini) && /LusoWall · Chess\.com/.test(pr.txt) && /\+ 1 compte/.test(pr.txt) && pr.h === '› ♟ Ouvertures' && /— Ouvertures$/.test(pr.title) && pr.height < 70,
    'pseudo connu : profil replié sur une ligne, l\'onglet ouvert écrit dans l\'en-tête et le titre', pr);
  await an.click('#p-edit'); await an.waitForTimeout(200);
  const opened = await an.evaluate(() => ({ mini: document.getElementById('profile').classList.contains('mini'), fold: !document.getElementById('p-fold').hidden, focus: document.activeElement && document.activeElement.id }));
  await an.click('#p-fold'); await an.waitForTimeout(200);
  ok(!opened.mini && opened.fold && opened.focus === 'p-user' && await an.evaluate(() => document.getElementById('profile').classList.contains('mini')), '« ✎ Modifier le profil » le rouvre, « ▲ Réduire » le replie', opened);
  await an.click('.tab[data-tab="revues"]'); await an.waitForTimeout(400);
  ok(await an.evaluate(() => document.getElementById('h-tab').textContent === '› 🗂 Historique' && /Historique$/.test(document.title)), 'changer d\'onglet change l\'en-tête');

  /* ---------------- hub : « Analyse » et « Historique » ouvrent deux onglets différents */
  await an.evaluate(() => new Promise((r) => { const s = CX.migrate(null); s.features.hub.enabled = true; s.features.hub.ratingCard = false; chrome.storage.local.set({ chessSettings: s }, r); }));
  const cc = await ctx.newPage(); watch(cc, 'chess.com');
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(1800);
  const opened2 = {};
  for (const act of ['open', 'revues']) { // v2.25 : les boutons du bas ouvrent chacun un onglet (data-tab)
    await cc.evaluate(() => { const sh = document.getElementById('cx-hub').shadowRoot, p = sh.querySelector('.panel'); if (!p || !p.offsetHeight) sh.querySelector('[data-act="toggle"]').click(); }); await cc.waitForTimeout(500);
    if (act === 'revues') opened2.label = await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('[data-tab="revues"]').textContent.trim());
    const wait = ctx.waitForEvent('page');
    await cc.evaluate((a) => document.getElementById('cx-hub').shadowRoot.querySelector(`[data-tab="${a}"]`).click(), act);
    const p = await wait; await p.waitForTimeout(1500);
    opened2[act] = await p.evaluate(() => ({ hash: location.hash, h: document.getElementById('h-tab').textContent, shown: [...document.querySelectorAll('.pane')].filter((x) => !x.hidden).map((x) => x.id).join() }));
    await p.close();
  }
  ok(opened2.open.shown === 'tab-open' && opened2.revues.shown === 'tab-revues' && opened2.open.h !== opened2.revues.h && opened2.label === '🗂 Historique',
    'hub : « ♟ Ouvertures » ouvre les Ouvertures, « 🗂 Historique » l\'historique (même nom que l\'onglet)', opened2);
  const pp = await ctx.newPage(); await pp.goto(`chrome-extension://${id}/popup/popup.html`); await pp.waitForTimeout(500);
  ok(/Historique/.test(await pp.evaluate(() => document.getElementById('btn-reviews').textContent)), 'popup : bouton « Historique »'); await pp.close();

  /* ---------------- options : badges de prix des liens du hub */
  const op = await ctx.newPage(); watch(op, 'options');
  await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(1200);
  const pz = await op.evaluate(() => {
    const row = (id) => document.querySelector(`#hubPresets input[data-id="${id}"]`).closest('.hlink').querySelector('.price');
    return { n: document.querySelectorAll('#hubPresets .hlink .price').length, legend: [...document.querySelectorAll('#hubPresets .plegend .price')].map((x) => x.className.replace('price ', '')), cc: [row('chesscom-puzzles').className, row('chesscom-puzzles').title, row('chesscom-puzzles').textContent],
      li: row('lichess-puzzles').className, ct: [row('chesstempo').className, row('chesstempo').title], rec: getComputedStyle(document.querySelector('#hubPresets .rec')).backgroundColor, price: getComputedStyle(row('lichess-puzzles')).backgroundColor };
  });
  ok(pz.n === 33 && pz.legend.join() === 'p-free,p-enough,p-limited,p-paid', 'options du hub : un badge de prix par lien et la légende (gratuit, gratuit suffisant, gratuit limité, payant)', { n: pz.n, legend: pz.legend });
  ok(/p-limited/.test(pz.cc[0]) && /3 problèmes notés/.test(pz.cc[1]) && /p-free/.test(pz.li) && /p-enough/.test(pz.ct[0]) && /tactiques illimitées/.test(pz.ct[1]) && pz.price === 'rgba(0, 0, 0, 0)' && pz.rec !== pz.price,
    'problèmes chess.com : gratuit limité (3 par jour, au survol) ; Lichess gratuit ; ChessTempo gratuit suffisant ; badges en contour, distincts de « Recommandé »', pz);
  await op.close();

  /* ---------------- finales essentielles */
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => !!document.querySelector('#pg-eg'), 15000), 'Progression sans partie analysée : la carte « ♚ Finales essentielles » est là');
  const egc = await an.evaluate(() => { const c = document.getElementById('pg-eg'); return { n: c.querySelectorAll('.egi').length, g: [...c.querySelectorAll('.egg h4')].map((x) => x.textContent), go: (c.querySelector('[data-p="eg"]') || {}).textContent, tag: c.querySelector('.tag').textContent, newN: c.querySelectorAll('.egi.new').length, se: (document.querySelector('#pg-session .sewhat') || {}).textContent }; });
  ok(egc.n === 11 && egc.g.join('|') === 'Mats de base|Finales de pions|Dame et tour' && egc.go === 'S\'entraîner (3)' && egc.tag === '0 / 11 apprises' && egc.newN === 11, 'les 11 finales en 3 groupes, toutes nouvelles, « S\'entraîner (3) »', egc);
  // une finale de test (mat en 1), ajoutée à la liste : le plateau, le mat, la carte cxEgDrill
  await an.evaluate(() => { CXEnd.LIST.push({ id: 'test-m1', group: 'mate', fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', goal: 'mate', moves: 3 }); CXA.extend({ 'egN_test-m1': { fr: 'Test : mat en 1', en: 'Test: mate in 1' }, 'egT_test-m1': { fr: 'La dame mate seule.', en: 'The queen mates alone.' } }); });
  await an.click('.tab[data-tab="prog"]');
  ok(await until(an, () => !!document.querySelector('#pg-eg [data-id="eg:test-m1"]'), 10000), 'la carte suit la liste des finales');
  await an.click('#pg-eg [data-id="eg:test-m1"]');
  ok(await until(an, () => !!document.querySelector('#trainer:not([hidden]) .trn-board[data-fen]'), 5000), 'un clic sur une finale ouvre le plateau');
  const tr = await an.evaluate(() => ({ title: document.querySelector('#trainer .trn-top b').textContent, item: document.querySelector('#trainer .trn-title').textContent, sub: document.querySelector('#trainer .trn-side .muted').textContent, msg: document.querySelector('#trainer .cxb-msg').textContent, giveup: !!document.querySelector('#trainer [data-b="giveup"]') }));
  ok(tr.title === 'Finales essentielles' && tr.item === 'Test : mat en 1' && /^Mate en 3 coups au plus · La dame mate seule\./.test(tr.sub) && /À toi : mate \(3 coups/.test(tr.msg) && tr.giveup, 'plateau : titre, objectif et consigne, mode jeu (abandon possible)', tr);
  await an.click('#trainer .sq[data-s="h1"]'); await an.click('#trainer .sq[data-s="h8"]');
  ok(await until(an, () => /Échec et mat/.test(document.querySelector('#trainer .cxb-msg').textContent) && /clean/.test(document.querySelector('#trainer .tdot').className), 4000), 'Dh8# : « ✓ Échec et mat ! », réussi du premier coup');
  const card1 = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxEgDrill', (o) => r((o.cxEgDrill || {})['eg:test-m1']))));
  ok(card1 && card1.b === 1 && card1.ok === 1 && card1.due > Date.now() + 864e5 - 6e4, 'carte cxEgDrill : boîte 1, revient dans un jour', card1);
  await an.click('#trainer [data-t="close"]'); await an.waitForTimeout(400);
  ok(await an.evaluate(() => /wait/.test(document.querySelector('#pg-eg [data-id="eg:test-m1"]').className) && /1 finale/.test(document.querySelector('#pg-session .sewhat').textContent)), 'à la fermeture : la carte se met à jour, la séance du jour compte 1 finale');
  await an.click('#pg-eg [data-p="eg"]');
  ok(await until(an, () => !!document.querySelector('#trainer:not([hidden]) .trn-board[data-fen]'), 5000) && await an.evaluate(() => document.querySelector('#trainer .tag').textContent === '1 / 3' && document.querySelector('#trainer .trn-title').textContent === 'Mat avec deux tours (l\'escalier)'),
    '« S\'entraîner » : 3 finales, les nouvelles dans l\'ordre de la liste (des mats simples à Lucena)');
  await an.click('#trainer [data-t="close"]'); await an.waitForTimeout(300);

  // le juge et l'adversaire, avec la tablebase simulée
  const K = (f) => f.split(' ').slice(0, 2).join(' ');
  const F1 = '8/8/8/8/8/8/8/K6k w - - 0 1', F2 = '8/8/8/8/8/8/8/K6k b - - 0 1', F3 = '4Q3/5K2/8/2k5/8/8/8/8 b - - 0 11', F4 = '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1', F5 = '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', F6 = '8/8/8/3k4/8/8/8/R3K2R w - - 0 1';
  TB[K(F1)] = { category: 'loss', moves: [] }; TB[K(F2)] = { category: 'loss', moves: [] }; TB[K(F3)] = { category: 'loss', moves: [] };
  TB[K(F4)] = { category: 'win', moves: [{ uci: 'e2e3', category: 'loss' }, { uci: 'e4d4', category: 'loss' }, { uci: 'e4d3', category: 'draw' }] };
  TB[K(F5)] = { category: 'draw', moves: [{ uci: 'e8e7', category: 'draw' }, { uci: 'e8d8', category: 'draw' }, { uci: 'e8f8', category: 'win' }] };
  tb429.add(K(F6)); TB[K(F6)] = { category: 'win', moves: [{ uci: 'a1a5', category: 'loss' }] };
  const jr = await an.evaluate(async ([f1, f2, f3]) => {
    const g = (fen) => ({ fen: () => fen, turn: () => fen.split(' ')[1] }), T = CXA.t;
    const hold = { id: 'x', goal: 'hold', fen: '8/8/8/8/8/8/8/K6k b - - 0 1' }, win = Object.assign({}, CXEnd.byId('kp-win'));
    return [await CXEnd.judgeFor(hold, 'b', T)(g(f1), 6), await CXEnd.judgeFor(hold, 'b', T)(g(f2), 6), await CXEnd.judgeFor(win, 'w', T)(g(f3), 11), await CXEnd.judgeFor(win, 'w', T)(g('8/8/8/8/8/8/1k6/K7 w - - 0 1'), 3)];
  }, [F1, F2, F3]);
  ok(jr[0].res === 'clean' && /Tenu : toujours nulle après tes 6 coups/.test(jr[0].txt) && jr[1].res === 'fail' && /^Perdu/.test(jr[1].txt) && jr[2].res === 'clean' && /pion promu/.test(jr[2].txt) && jr[3] === null,
    'juge : la catégorie de la tablebase vue de ton camp (tenu, perdu, pion promu) ; sans tablebase, null (le moteur juge)', jr);
  const er = await an.evaluate(async ([f4, f5, f6]) => {
    const seen = []; const run = (fn) => fn({ analyse: async (fen, d, k, only) => { seen.push(only || null); return [{ uci: only ? only.split(' ').slice(-1)[0] : 'sf-best' }]; } });
    const eng = CXEnd.engineFor(run), t0 = Date.now();
    return { win: await eng.move(f4), draw: await eng.move(f5), off: await eng.move('8/8/8/8/8/8/1k6/K7 w - - 0 1'), retry: await eng.move(f6), waited: Date.now() - t0, seen };
  }, [F4, F5, F6]);
  ok(er.win === 'e2e3' && er.draw === 'e8d8' && er.seen[0] === 'e8e7 e8d8' && er.off === 'sf-best' && er.retry === 'a1a5' && er.waited >= 1000,
    'adversaire : le meilleur coup de la tablebase ; dans une position nulle, le choix de Stockfish parmi les coups qui tiennent ; hors tablebase, Stockfish ; 429 : il réessaie', er);
  ok(tbCalls.filter((k) => k === K(F4)).length === 1 && await an.evaluate(async (f) => !!(await CXEnd.tb(f)), F4) && tbCalls.filter((k) => k === K(F4)).length === 1, 'tablebase : une position déjà vue n\'est pas redemandée');

  /* ---------------- contre qui tu joues bien (Progression) */
  const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
  await an.evaluate(([dev, now]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false; s.features.autoLichessAnalysis.review.localDepth = 10;
    const evs = dev.concat(['']).map(() => ({ cp: 20 })), lib = [], o = {};
    const add = (i, opp, winner) => { const key = 'mv:gp' + i; lib.push({ key, at: now - i * 36e5, me: 'w', players: { w: { name: 'LusoWall', rating: 1210 }, b: { name: 'opp' + i, rating: opp } }, opening: 'Italian Game', winner, status: winner ? 'resign' : 'draw', result: '', local: true, acc: { w: 75, b: 70 }, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'review', depth: 14, tc: 'blitz', tcs: '180+2', flag: null, title: '', folder: null });
      o['cxRev:' + key] = { sans: dev, evals: evs, bestUcis: null, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14 }; };
    let i = 0;
    for (let k = 0; k < 8; k++) add(i++, 950, k < 4 ? 'white' : 'black');      // bien plus faible : 50 % (attendu 82 %)
    for (let k = 0; k < 6; k++) add(i++, 1200, k < 3 ? 'white' : 'black');     // même niveau : 50 %
    for (let k = 0; k < 6; k++) add(i++, 1450, k < 3 ? 'white' : null);        // bien plus fort : 75 % (attendu 20 %)
    chrome.storage.local.set(Object.assign(o, { chessSettings: s, cxLib: lib }), r);
  }), [DEV, Date.now()]);
  await an.reload();
  ok(await until(an, () => !!document.querySelector('#pg-gap .whgrid'), 25000), 'Progression : la carte « ⚔️ Contre qui tu joues bien »');
  const gp = await an.evaluate(() => { const c = document.getElementById('pg-gap'); return { cells: [...c.querySelectorAll('.whc')].map((x) => x.innerText.replace(/\s+/g, ' ')), txt: c.innerText.replace(/\s+/g, ' '), order: [...document.querySelectorAll('#tab-prog .card')].map((x) => x.id).filter(Boolean) }; });
  ok(gp.cells.length === 5 && /^Bien plus faible \(−200 et moins\) 50 % 8 partie\(s\) · attendu 82 % −32 précision 75/.test(gp.cells[0]) && /^Bien plus fort \(\+200 et plus\) 75 % 6 partie\(s\) · attendu 20 % \+55/.test(gp.cells[4]) && /^Plus faible \(−200 à −50\) – 0 partie/.test(gp.cells[1]),
    'cinq tranches : score, nombre de parties, score attendu, écart (vert / rouge), précision', gp.cells);
  ok(/Performance sur ces parties : 1228 \(ton classement moyen : 1210, celui de tes adversaires : 1175\)/.test(gp.txt) && /Contre plus faible que toi, tu marques 32 points de moins que prévu sur 100/.test(gp.txt) && /Contre plus fort, tu fais mieux que prévu \(\+55 sur 100\)/.test(gp.txt),
    'performance et conseils : ce que te coûtent les plus faibles, ce que tu prends aux plus forts', gp.txt.slice(0, 600));
  ok(gp.order.indexOf('pg-gap') === gp.order.indexOf('pg-when') + 1, 'placée juste après « Quand joues-tu le mieux »', gp.order);

  /* ---------------- le récit de ta partie (revue de démonstration) */
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?demo=1`); await rv.waitForTimeout(2500);
  await rv.evaluate(() => { const b = document.querySelector('.tabb[data-tab="summary"]'); if (b) b.click(); }); await rv.waitForTimeout(500);
  const story = await rv.evaluate(() => { const s = document.getElementById('story'), sum = document.getElementById('summary'); return { shown: !!s && !s.hidden, txt: s ? s.textContent.replace(/\s+/g, ' ') : '', first: s && sum && !!(s.compareDocumentPosition(sum) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
  ok(story.shown && story.first && /^📖 Le récit de ta partie\s*Ouverture : Philidor Defense/.test(story.txt) && /Tu as gagné par échec et mat\./.test(story.txt) && /Précision : 95\.1 contre 68\.7 pour ton adversaire\./.test(story.txt),
    'revue : « 📖 Le récit de ta partie » en tête du bilan (ouverture, fin, précision)', story.txt);
  await rv.screenshot({ path: path.join(OUT, 'v224-story.png') }); await rv.close();

  ok(errs.length === 0, 'aucune erreur de page', errs);
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
