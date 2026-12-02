// v2.20 : séance du jour (série de jours, nombre sur l'icône, bouton du hub), erreurs répétées en tête, sorties du livre d'ouvertures
// (cartes + répertoire), sauvegarde complète et restauration, jouer contre le moteur, PGN annoté, flèches revérifiées plus profond,
// blocage du jeu après plusieurs défaites, analyse automatique (document hors écran, jamais pendant une partie).
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), os = require('os'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const load = (files) => { const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

// la partie de test : 4.a3 sort du livre (Italienne, Giuoco Piano) en coûtant quelque chose (+0,3 → −1 : une imprécision ; depuis la
// v2.30, une sortie du livre qui ne coûte rien n'est plus une carte), puis 5.Nc3 est une gaffe (évaluations faites pour)
const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const EVALS = DEV.concat(['']).map((_, i) => (i === 7 ? { cp: -100 } : i <= 8 ? { cp: 30 } : { cp: -450 }));
const BEST = DEV.map((_, i) => (i === 8 ? 'd2d3' : null));
const PUZ = { pgn: 'e4 e5 Qh5 Nc6 Bc4 Nf6', solution: ['h5f7'] };

/* ================================================================ sans navigateur : fonctions pures */
const P = load(['analyse/vendor/chess.js', 'review/bookkey.js', 'review/book.js', 'review/classify.js', 'analyse/lib/core.js', 'shared/library.js', 'analyse/drill.js', 'analyse/training.js', 'shared/backup.js']);
const D = P.CXDrill, DAY = 864e5, day0 = new Date(2026, 10, 4, 10).getTime();
{
  let s = null; for (let i = 0; i < 4; i++) s = D.streakAdd(s, day0);
  const v4 = D.streakView(s, day0); s = D.streakAdd(s, day0); const v5 = D.streakView(s, day0);
  for (let i = 0; i < 5; i++) s = D.streakAdd(s, day0 + DAY); const v2 = D.streakView(s, day0 + DAY);
  const gap = D.streakView(s, day0 + 3 * DAY); for (let i = 0; i < 5; i++) s = D.streakAdd(s, day0 + 3 * DAY); const v3 = D.streakView(s, day0 + 3 * DAY);
  ok(!v4.done && v4.today === 4 && v5.done && v5.cur === 1 && v2.cur === 2 && gap.cur === 0 && v3.cur === 1 && v3.best === 2, 'série : un jour compte à 5 réponses ; les jours d\'affilée s\'additionnent ; un jour sauté repart à 1, le record reste', { v4, v5, v2, gap, v3 });
}
{
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pool = 'abcdefgh'.split('').map((id, i) => ({ id, at: i, loss: 100, rep: id === 'c' ? 3 : id === 'g' ? 2 : 1 }));
  const ses = D.session(pool, {}, day0, 5, rnd).map((p) => p.id);
  ok(ses.length === 5 && ses.slice(0, 2).sort().join('') === 'cg', 'positions du jour : les erreurs répétées sont prises et passent en premier', ses);
  ok(D.counts(pool, {}, day0).rep === 2 && D.sessionCount({ dues: [day0 - 1, day0 + DAY], fresh: 3, size: 5 }, { dues: [day0 - 5], fresh: 1, size: 5 }, day0) === 6, 'compteurs : erreurs répétées ; séance du jour = positions + sorties du livre (hub, icône)');
}
const Cc = P.ChessLib.Chess, play = (sans) => { const c = new Cc(), out = []; sans.forEach((s) => { const f = c.fen(), m = c.move(s); out.push({ fenBefore: f, uci: m.from + m.to + (m.promotion || ''), color: m.color, san: m.san }); }); return out; };
{
  const ex = P.CXBook.exit(play(DEV));
  ok(ex && ex.ply === 6 && ex.book.includes('c2c3') && ex.book.includes('b2b4') && !ex.book.includes('a2a3') && /Italian Game/.test(ex.name), 'livre : 4.a3 sort de la théorie (4.b4, 4.c3, 4.O-O… en sont), nom de l\'ouverture', ex);
  ok(P.CXBook.exit(play(['e4', 'e5', 'Nf3'])) === null, 'livre : une partie qui suit la théorie n\'en sort pas');
}
const res = P.CXReview.classify({ sans: DEV, evals: EVALS, bestUcis: BEST, bookPly: 6, bookExact: true, eng: {} }, { superBrilliant: false, mateMax: 12 });
const rep = P.CXA.scoreFromReview({ me: 'w' }, { eng: {} }, res);
ok(rep.v === P.CXA.REP_V && rep.op && rep.op.ply === 6 && rep.op.mine && rep.op.uci === 'a2a3' && rep.op.line.length === 6 && rep.op.book[0] === 'b2b4' && rep.op.ep > 0.05, 'bilan d\'une partie : sa sortie du livre (position, coup joué, coups du livre, ligne suivie)', rep.op && { ply: rep.op.ply, uci: rep.op.uci, book: rep.op.book });
ok(res.moves[8].cls === 'blunder' && rep.moments.some((m) => m.ply === 8 && m.kind === 'blund'), 'la gaffe de la partie de test : 5.Nc3');
{
  const reviews = [Object.assign({ key: 'g1', at: 2 }, rep), Object.assign({ key: 'g2', at: 1 }, rep)], dp = P.CXTrain.drillPoolOf(reviews, {}), op = P.CXTrain.opPoolOf(reviews);
  ok(dp.pool.length === 1 && dp.pool[0].rep === 2 && dp.pool[0].id === 'g1#8' && op.pool.length === 1 && op.pool[0].rep === 2 && /^op:/.test(op.pool[0].id), 'cartes : la même erreur dans 2 parties = 1 carte répétée (la plus récente) ; la même sortie du livre aussi', { dp: dp.pool, op: op.pool });
}
{
  const B = P.CX.Backup;
  const cur = { cxLib: [{ key: 'a', at: 3, depth: 14 }, { key: 'b', at: 2, depth: 10, title: 'Mon titre' }], 'cxRev:a': { x: 'a' }, 'cxRev:b': { x: 'b' }, cxDrill: { c1: { last: 5, b: 2 }, c2: { last: 1, b: 1 } }, chessSettings: { v: 'ici' }, chessDaily: { date: 'ici' }, cxLibFolders: [{ id: 'f1', name: 'A' }], cxStreak: { last: '2026-11-04', cur: 2, best: 2 } };
  const bak = B.pack({ cxLib: [{ key: 'b', at: 2, depth: 16 }, { key: 'c', at: 1, depth: 14 }], 'cxRev:a': { x: 'vieux' }, 'cxRev:b': { x: 'B' }, 'cxRev:c': { x: 'C' }, 'cxRep:a': { v: 1 }, cxDrill: { c1: { last: 3, b: 4 }, c3: { last: 9, b: 1 } }, chessSettings: { v: 'sauvegarde' }, chessDaily: { date: 'vieux' }, cxLibFolders: [{ id: 'f1', name: 'A' }, { id: 'f2', name: 'B' }], cxStreak: { last: '2026-10-01', cur: 9, best: 12 } }, { cxDrillSize: '10' }, '2.20.0', 1e12);
  const m = B.merge(cur, bak.local), w = m.write;
  ok(!('cxRep:a' in bak.local) && B.check(bak) === null && B.check({ app: 'x' }) === 'format' && B.check(Object.assign({}, bak, { v: 99 })) === 'version', 'sauvegarde : format vérifié, résumés du bilan non exportés (ils se recalculent)');
  ok(w.cxLib.map((e) => e.key).join() === 'a,b,c' && w.cxLib[1].depth === 16 && w.cxLib[1].title === 'Mon titre' && m.added === 1 && !('cxRev:a' in w) && w['cxRev:b'].x === 'B' && w['cxRev:c'].x === 'C',
    'restauration : les parties s\'additionnent, la plus profonde gagne (nom gardé), rien d\'ici n\'est écrasé par plus ancien', w.cxLib);
  ok(w.cxDrill.c1.b === 2 && w.cxDrill.c3 && w.cxDrill.c2 && w.cxLibFolders.length === 2 && w.chessSettings.v === 'sauvegarde' && !('chessDaily' in w) && w.cxStreak.cur === 2 && w.cxStreak.best === 12,
    'restauration : cartes (la dernière révisée), dossiers réunis, réglages repris, compteurs du jour gardés, série (la plus récente, meilleur record)', { drill: w.cxDrill, streak: w.cxStreak });
}

/* ================================================================ dans le navigateur */
const ccPage = (body) => `<!doctype html><html><head><title>chess.com</title></head><body>${body}</body></html>`;
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => {
    const u = r.request().url(), nb = +((/[?&]nb=(\d+)/.exec(u) || [])[1] || 5);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ puzzles: Array.from({ length: nb }, (_, k) => ({ game: { id: 'g' + k, pgn: PUZ.pgn }, puzzle: { id: 'pz' + k, rating: 900, solution: PUZ.solution, themes: [], initialPly: 5 } })) }) });
  });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await ctx.route('https://www.chess.com/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    // une partie en cours (le plateau), qui finira par « Vous avez perdu » ; une page de jeu ; l'accueil
    const body = /^\/game\/live\//.test(u) ? '<wc-chess-board class="board" style="display:block;width:400px;height:400px"></wc-chess-board><div id="clk">3:00</div><script>let t = 180; setInterval(() => { document.getElementById("clk").textContent = (t--) + " s"; }, 400);</script>'
      : /^\/play/.test(u) ? '<div class="play-page">Jouer</div>' : '<p>accueil</p>';
    r.fulfill({ status: 200, contentType: 'text/html', body: ccPage(body) });
  });
  const sw = ctx.serviceWorkers()[0], id = new URL(sw.url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  const now = Date.now(), yest = (() => { const d = new Date(now); return P.CXDrill.dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime()); })();
  await an.evaluate(([dev, evals, best, now, yest]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false; s.features.autoLichessAnalysis.review.localDepth = 10; s.features.hub.enabled = true;
    const meta = (key, at) => ({ key, at, me: 'w', players: { w: { name: 'LusoWall', rating: 1210 }, b: { name: 'opp-' + key, rating: 1190 } }, opening: 'Italian Game', winner: 'white', status: 'resign', result: '', local: true, acc: null, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'review', depth: 14, tc: 'blitz', tcs: '180+2', title: '', folder: null });
    const data = { sans: dev, evals, bestUcis: best, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14, clk: dev.map((_, i) => 180 - 4 * i) };
    chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false, mode: 'play' },
      cxLib: [meta('mv:g1', now - 864e5), meta('mv:g2', now - 2 * 864e5)], 'cxRev:mv:g1': data, 'cxRev:mv:g2': data, cxStreak: { day: yest, n: 5, cur: 3, best: 3, last: yest } }, r);
  }), [DEV, EVALS, BEST, now, yest]);

  /* ---------------- Progression : séance du jour, erreurs répétées, sorties du livre et répertoire */
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  ok(await until(an, () => /sortie/.test((document.querySelector('#pg-session .sebody') || {}).textContent || '') && !!document.querySelector('#pg-ops table.reptab'), 15000), 'Progression : la séance du jour et les sorties du livre sont prêtes');
  const prog = await an.evaluate(() => ({ se: document.querySelector('#pg-session').innerText.replace(/\s+/g, ' '), dr: document.querySelector('#pg-drill').innerText.replace(/\s+/g, ' '), ops: document.querySelector('#pg-ops').innerText.replace(/\s+/g, ' ') }));
  ok(/🔥 3 jour\(s\) d'affilée/.test(prog.se) && /1 sortie\(s\) du livre · 1 position\(s\) du jour · 1 finale · 5 problèmes/.test(prog.se), 'séance : série en cours (3 jours) et ce qu\'elle contient (v2.24 : avec 1 finale essentielle)', prog.se.slice(0, 220));
  ok(/1 répétée\(s\)/.test(prog.dr) && /Erreurs répétées : 1 position/.test(prog.dr) && /×2/.test(prog.dr), 'positions du jour : la même gaffe dans 2 parties = « erreur répétée », listée en tête', prog.dr.slice(0, 260));
  ok(/Italian Game/.test(prog.ops) && /4\.a3 au lieu de b4 \/ c3 \/ O-O/.test(prog.ops) && /×2/.test(prog.ops) && /1 jamais vue/.test(prog.ops), 'sorties du livre : ton répertoire (ouverture, camp, ta sortie la plus fréquente et la théorie à la place)', prog.ops.slice(0, 300));
  // l'icône de l'extension : la séance du jour (1 position + 1 sortie du livre)
  ok(await until(an, () => new Promise((r) => chrome.action.getBadgeText({}, (t) => r(t === '2'))), 8000), 'icône de l\'extension : « 2 » (ce qui t\'attend aujourd\'hui)');
  await an.screenshot({ path: path.join(OUT, 'v220-prog.png'), fullPage: false });

  // hub du site : « Séance du jour » avec la série et le nombre
  const cc = await ctx.newPage(); watch(cc, 'chess.com');
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(2000);
  await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="toggle"]').click()); await cc.waitForTimeout(400);
  const hubSe = await cc.evaluate(() => { const b = document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="session"]'); return b ? b.textContent.replace(/\s+/g, ' ') : null; });
  ok(hubSe && /Séance du jour/.test(hubSe) && /🔥 3/.test(hubSe) && /\b2$/.test(hubSe.trim()), 'hub : bouton « 📅 Séance du jour » avec la série et le nombre', hubSe);

  // la séance : sorties du livre, puis positions du jour, puis 5 problèmes de l'erreur la plus fréquente
  await an.bringToFront();
  await an.click('#pg-session [data-p="session"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 8, 15000), 'séance : 1 sortie du livre + 1 position + 1 finale + 5 problèmes Lichess');
  const first = await an.evaluate(() => ({ t: document.querySelector('#trainer .trn-top b').textContent, it: document.querySelector('#trainer .trn-title').textContent, sub: document.querySelector('#trainer .trn-side .muted').textContent }));
  ok(/Séance du jour/.test(first.t) && /coup 4/.test(first.it) && /4\.a3, hors du livre/.test(first.sub) && /Giuoco Piano/.test(first.sub), 'd\'abord la sortie du livre : la position avant 4.a3', first);
  // un autre coup du livre que la suite proposée : accepté tout de suite
  await an.click('#trainer .cxb .sq[data-s="c2"]'); await an.click('#trainer .cxb .sq[data-s="c3"]'); await an.waitForTimeout(300);
  const alt = await an.evaluate(() => ({ msg: document.querySelector('#trainer .cxb-msg').textContent, dot: document.querySelector('#trainer .tdot').className }));
  ok(/c3 est aussi dans le livre \(la suite proposée : b4\)/.test(alt.msg) && /clean/.test(alt.dot), 'ouverture : 4.c3 (aussi de la théorie) est accepté du premier coup', alt);
  const opCard = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxOpDrill', 'cxOpInfo'], (x) => r({ cards: Object.values(x.cxOpDrill || {}), info: x.cxOpInfo }))));
  ok(opCard.cards.length === 1 && opCard.cards[0].b === 1 && opCard.info && opCard.info.fresh === 0, 'la carte d\'ouverture monte d\'une boîte (revient dans 1 jour)', opCard);
  // les 4 réponses suivantes (solution vue) : 5 réponses aujourd'hui = la journée compte
  // (la finale se joue contre la tablebase : pas de solution à montrer, on abandonne)
  for (let k = 0; k < 4; k++) { await an.click('#trainer [data-t="next"]'); await an.waitForTimeout(250); await an.click('#trainer [data-b="sol"], #trainer [data-b="giveup"]'); await an.waitForTimeout(900); }
  const sk = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxStreak', (x) => r(x.cxStreak))));
  ok(sk && sk.cur === 4 && sk.best === 4 && sk.n === 5, 'série : 5 réponses aujourd\'hui, après 3 jours d\'affilée = 4 jours', sk);
  await an.keyboard.press('Escape'); await an.waitForTimeout(300);
  ok(/🔥 4 jour\(s\) d'affilée/.test(await an.evaluate(() => document.querySelector('#pg-session').innerText)) && /journée comptée/.test(await an.evaluate(() => document.querySelector('#pg-session').innerText)), 'la carte de la séance montre la nouvelle série et la journée comptée');
  // l'icône : rien à faire aujourd'hui = rien ; des positions à revoir = leur nombre ; la case de la séance le cache
  const badge = (want) => until(an, (w) => new Promise((r) => chrome.action.getBadgeText({}, (t) => r(t === w))), 5000, want);
  ok(await badge(''), 'icône : rien à faire aujourd\'hui, rien sur l\'icône');
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ cxDrillInfo: { dues: [Date.now() - 1000], fresh: 2, size: 5, at: Date.now() } }, r)));
  ok(await badge('3'), 'icône : le nombre suit les cartes à revoir (3 positions)');
  await an.click('#pg-badge');
  ok(await badge(''), 'icône : décocher « Afficher le nombre » l\'efface');
  await an.click('#pg-badge');
  ok(await badge('3'), 'icône : recocher le remet');

  /* ---------------- sauvegarde complète et restauration (onglet Historique) */
  await an.click('.tab[data-tab="revues"]');
  ok(await until(an, () => !!document.querySelector('#backup-box #bk-save') && /jamais/.test(document.getElementById('bk-stat').textContent), 5000), 'Historique : la carte « Sauvegarde » (jamais faite)');
  const [dl] = await Promise.all([an.waitForEvent('download'), an.click('#bk-save')]);
  const bkPath = path.join(os.tmpdir(), 'cts-backup-' + Date.now() + '.json'); await dl.saveAs(bkPath);
  const bk = JSON.parse(fs.readFileSync(bkPath, 'utf8'));
  ok(bk.app === 'chess-theme-studio' && bk.local.cxLib.length === 2 && bk.local['cxRev:mv:g2'] && bk.local.cxOpDrill && bk.local.cxStreak.cur === 4 && !Object.keys(bk.local).some((k) => /^cxRep:/.test(k)) && /chess-theme-studio-sauvegarde-\d{4}-\d\d-\d\d\.json/.test(dl.suggestedFilename()),
    'sauvegarde : un fichier avec l\'historique, les cartes, la série et les réglages (sans les résumés recalculables)', { file: dl.suggestedFilename(), keys: Object.keys(bk.local).length });
  ok(await until(an, () => /aujourd'hui/.test(document.getElementById('bk-stat').textContent), 3000), 'dernière sauvegarde : aujourd\'hui');
  // on perd une partie et le pseudo, puis on restaure
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxLib', 'chessAnalysisProfile'], (x) => { chrome.storage.local.remove('cxRev:mv:g2'); chrome.storage.local.set({ cxLib: x.cxLib.filter((e) => e.key !== 'mv:g2'), chessAnalysisProfile: Object.assign({}, x.chessAnalysisProfile, { username: 'quelquun' }) }, r); })));
  an.once('dialog', (d) => d.accept());
  await an.setInputFiles('#bk-file', bkPath); try { fs.unlinkSync(bkPath); } catch (e) { /* déjà parti */ } // lu par la page : on peut l'effacer
  ok(await until(an, () => /Sauvegarde restaurée : 1 partie\(s\) ajoutée\(s\)/.test(document.getElementById('bk-msg').textContent), 8000), 'restauration : la partie perdue revient', await an.evaluate(() => document.getElementById('bk-msg').textContent));
  const after = await an.evaluate(() => new Promise((r) => chrome.storage.local.get(['cxLib', 'cxRev:mv:g2', 'chessAnalysisProfile'], (x) => r({ n: x.cxLib.length, rev: !!x['cxRev:mv:g2'], user: x.chessAnalysisProfile.username }))));
  ok(after.n === 2 && after.rev && after.user === 'LusoWall', 'restauration : historique complet, données de la partie, profil repris', after);

  /* ---------------- revue : PGN annoté, jouer contre le moteur */
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:g1')}`);
  ok(await until(rv, () => !document.getElementById('summaryPane').hidden && !document.getElementById('btn-vs').hidden, 10000), 'revue : bouton « Jouer d\'ici contre le moteur » dans la barre d\'action', await rv.evaluate(() => document.getElementById('btn-vs').textContent));
  const [pd] = await Promise.all([rv.waitForEvent('download'), rv.click('#btn-pgn')]);
  const pgnPath = path.join(os.tmpdir(), 'cts-' + Date.now() + '.pgn'); await pd.saveAs(pgnPath);
  const pgn = fs.readFileSync(pgnPath, 'utf8'); try { fs.unlinkSync(pgnPath); } catch (e) { /* déjà parti */ }
  const flat = pgn.replace(/\s+/g, ' '); // le PGN est coupé à 80 caractères : une phrase peut tomber sur deux lignes
  const chk = new Cc(); let parsed = false; try { chk.loadPgn(pgn); parsed = chk.history().length === DEV.length; } catch (e) { parsed = 'erreur : ' + e.message; }
  ok(/\[White "LusoWall"\]/.test(pgn) && /\[Result "1-0"\]/.test(pgn) && /\[TimeControl "180\+2"\]/.test(pgn) && /5\. Nc3 \$4/.test(flat) && /\[%eval -4\.50\]/.test(flat) && /\[%clk 0:02:28\]/.test(flat) && /\(5\. d3\b/.test(flat) && /Gaffe\. Le meilleur coup était d3/.test(flat) && /1-0\s*$/.test(pgn),
    'PGN annoté : en-têtes, symbole ?? ($4), [%eval], [%clk], la gaffe commentée et le meilleur coup en variante', pgn.split('\n').slice(0, 14).join(' | ').slice(0, 600));
  ok(parsed === true, 'PGN annoté : relu sans erreur par chess.js, tous les coups', parsed);
  ok(/^LusoWall-opp-mv:g1|^LusoWall-oppmvg1/.test(pd.suggestedFilename()) || /\.pgn$/.test(pd.suggestedFilename()), 'PGN : nom du fichier', pd.suggestedFilename());

  await rv.click('#btn-vs');
  ok(await until(rv, () => CXRevDebug.mode() === 'vs' && /À toi \(Blancs\)/.test(document.getElementById('comment').textContent) && document.getElementById('evalbar').classList.contains('off'), 5000), 'contre le moteur : tu as les Blancs (le camp au trait), pas d\'évaluation pendant la partie');
  const lvl = await rv.evaluate(() => document.getElementById('vs-lvl').selectedOptions[0].textContent);
  ok(/≈ 1200/.test(lvl), 'niveau du moteur : le plus proche de ton classement (1210)', lvl);
  await rv.click('#board .sq[data-s="e2"]'); await rv.click('#board .sq[data-s="e4"]');
  ok(await until(rv, () => document.querySelectorAll('#comment .xline .mvs').length === 2 && /À toi/.test(document.getElementById('comment').textContent), 30000), 'le moteur répond à 1.e4', await rv.evaluate(() => document.getElementById('comment').innerText.replace(/\s+/g, ' ').slice(0, 160)));
  await rv.click('#comment [data-act="vsback"]'); await rv.waitForTimeout(200);
  ok(await rv.evaluate(() => document.querySelectorAll('#comment .xline .mvs').length === 0 && CXRevDebug.shown().startsWith('rnbqkbnr/pppppppp')), 'reprendre : ton coup et la réponse du moteur sont annulés');
  await rv.selectOption('#vs-lvl', '8');
  ok(await rv.evaluate(() => localStorage.getItem('cxVsLevel') === '8'), 'niveau choisi : gardé pour la prochaine fois');
  await rv.click('#comment [data-act="vsswap"]');
  ok(await until(rv, () => document.querySelectorAll('#comment .xline .mvs').length === 1 && /À toi \(Noirs\)/.test(document.getElementById('comment').textContent), 30000), 'changer de camp : le moteur joue les Blancs, à toi les Noirs');
  await rv.click('#comment [data-act="vsana"]');
  ok(await until(rv, () => CXRevDebug.mode() === 'explore' && /🧭|Variante|variante/.test(document.getElementById('comment').textContent + document.getElementById('comment').innerHTML), 5000), 'analyser ces coups : la partie jouée devient une exploration (chaque coup est classé)');
  await rv.keyboard.press('Escape');
  ok(await until(rv, () => CXRevDebug.mode() === null, 3000), 'Échap : retour à la partie');

  /* ---------------- flèches : revérifiées 4 coups plus profond (moteur de la revue allumé, profondeur 10 -> 14) */
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings); s.features.autoLichessAnalysis.review.engine = true; chrome.storage.local.set({ chessSettings: s }, r); })));
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:g2')}`);
  ok(await until(rv, () => /profondeur|depth/i.test(document.getElementById('engStatus').textContent) && !/\d+\/\d+/.test(document.getElementById('engStatus').textContent), 120000), 'moteur de la revue : partie mise à niveau (profondeur 10, vérification à 14)', await rv.evaluate(() => document.getElementById('engStatus').textContent));
  await rv.click('.tabb[data-tab="moves"]');
  // exploration depuis la position de départ : la flèche bleue est d'abord à 10, puis revérifiée à 14
  await rv.click('#movelist .mv[data-p="1"]'); await rv.waitForTimeout(200); await rv.click('#c-first'); await rv.waitForTimeout(200);
  await rv.click('#board .sq[data-s="d2"]'); await rv.click('#board .sq[data-s="d4"]');
  ok(await until(rv, () => CXRevDebug.mode() === 'explore' && CXRevDebug.depthOf(CXRevDebug.shown()) >= 14, 60000), 'exploration : le meilleur coup affiché (flèche bleue) est revérifié 4 coups plus profond', await rv.evaluate(() => CXRevDebug.depthOf(CXRevDebug.shown())));
  // un coup « bon » ou « très bien » (non vérifié par la revue) : sa flèche verte est revérifiée quand on s'arrête dessus
  const pick = await rv.evaluate(() => { for (let i = 0; i < 12; i++) if (/^(good|excellent)$/.test(CXRevDebug.cls(i) || '') && CXRevDebug.best(i) && CXRevDebug.engDepth(i) < 14) return i; return -1; });
  if (pick >= 0) {
    await rv.keyboard.press('Escape'); await rv.click(`#movelist .mv[data-p="${pick + 1}"]`);
    ok(await until(rv, (i) => CXRevDebug.engDepth(i) >= 14, 60000, pick), 'flèche verte d\'un coup « bon / très bien » : revérifiée à 14 quand on reste dessus (elle change si le moteur trouve mieux)', { ply: pick, cls: await rv.evaluate((i) => CXRevDebug.cls(i), pick) });
  } else ok(true, 'flèche verte : aucun coup « bon / très bien » non vérifié dans cette partie (rien à revérifier)');

  /* ---------------- blocage après plusieurs défaites d'affilée (et partie en cours signalée au service worker) */
  const localDay = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  await an.evaluate((day) => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => {
    const s = CX.migrate(x.chessSettings); Object.assign(s.features.sessionTracker, { enabled: true, tiltAlert: true, tiltAfter: 3, tiltBlock: true, tiltBlockAfter: 5, tiltBlockMin: 10 });
    chrome.storage.local.set({ chessSettings: s, chessDaily: { date: day, w: 0, l: 4, d: 0, streak: { type: 'l', n: 4 }, ids: [] }, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'zz-pas-de-tel-joueur-cts' }, cxAuto: { on: true, mode: 'play' }, cxAutoState: {} }, r);
  })), localDay());
  const gp = await ctx.newPage(); watch(gp, 'partie');
  await gp.goto('https://www.chess.com/game/live/777');
  ok(await until(an, () => new Promise((r) => chrome.storage.session.get('cxLive', (x) => r(Object.values(x.cxLive || {}).some((t) => t > Date.now())))), 12000), 'partie en cours : signalée au service worker (l\'analyse automatique attend)');
  const why = await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r)));
  ok(why === 'live', 'analyse automatique : refusée pendant une partie en cours', why);
  await gp.evaluate(() => { const d = document.createElement('div'); d.className = 'game-over-modal-shell-content'; d.style.cssText = 'display:block;width:400px;height:200px'; d.textContent = 'Vous avez perdu'; document.body.appendChild(d); }); // comme chess.com : la fenêtre de fin arrive
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('chessTiltBlock', (x) => r(!!x.chessTiltBlock && x.chessTiltBlock.n === 5 && Math.abs(x.chessTiltBlock.until - Date.now() - 600000) < 30000))), 10000), '5e défaite d\'affilée : jeu bloqué 10 minutes');
  // v2.27 : la page de la partie reste visible (on peut la revoir) ; le bandeau de pause montre le compte à rebours, « Revanche » est arrêté
  ok(await until(gp, () => { const p = document.getElementById('cx-tilt-pill'); return !!p && /\d+:\d\d/.test(p.shadowRoot.getElementById('left').textContent) && !document.getElementById('cx-tilt-block'); }, 5000), 'la page de la partie reste visible, avec le bandeau de pause et son compte à rebours');
  await gp.evaluate(() => { const b = document.createElement('button'); b.id = 're-btn'; b.textContent = 'Revanche'; b.onclick = () => { window.__re = 1; }; document.querySelector('.game-over-modal-shell-content').appendChild(b); });
  await gp.click('#re-btn', { force: true }); await gp.waitForTimeout(300);
  ok(await gp.evaluate(() => !window.__re && /Pause : encore/.test(document.body.innerText)), '« Revanche » : arrêté pendant la pause (avec le temps restant)');
  ok(await until(an, () => new Promise((r) => chrome.storage.session.get('cxLive', (x) => r(!Object.values(x.cxLive || {}).some((t) => t > Date.now())))), 8000), 'partie finie : plus signalée en cours');
  await gp.screenshot({ path: path.join(OUT, 'v220-tilt.png') });
  await gp.goto('https://www.chess.com/play/online');
  ok(await until(gp, () => !!document.getElementById('cx-tilt-block'), 6000), 'page de jeu : bloquée aussi');
  await gp.goto('https://www.chess.com/home'); await gp.waitForTimeout(1500);
  ok(await gp.evaluate(() => !document.getElementById('cx-tilt-block')), 'accueil : pas bloqué (on peut lire, analyser…)');
  await gp.goto('https://www.chess.com/play/online'); await until(gp, () => !!document.getElementById('cx-tilt-block'), 6000);
  await an.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings); s.features.sessionTracker.tiltBlock = false; chrome.storage.local.set({ chessSettings: s }, r); })));
  ok(await until(gp, () => !document.getElementById('cx-tilt-block'), 5000), 'décocher « Bloquer le jeu » lève le blocage tout de suite');
  // réglages du Studio : les 3 nombres
  const op = await ctx.newPage(); watch(op, 'studio');
  await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(800);
  const st = await op.evaluate(() => ({ n: document.getElementById('fTiltBlockN').value, m: document.getElementById('fTiltBlockM').value, a: document.getElementById('fTiltN').value, lbl: document.getElementById('fTiltBlock').closest('label').textContent.replace(/\s+/g, ' ') }));
  ok(st.n === '5' && st.m === '10' && st.a === '3' && /Bloquer le jeu après/.test(st.lbl), 'Studio › Outils : alerte (3) et blocage (5 défaites, 10 minutes) réglables séparément', st);

  /* ---------------- analyse automatique : document hors écran, stockage par le service worker */
  await gp.close(); await an.waitForTimeout(500);
  const go2 = await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r)));
  ok(go2 === 'started', 'analyse automatique : « Vérifier maintenant » crée le document hors écran', go2);
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(!!x.cxAutoState && !x.cxAutoState.running && !!x.cxAutoState.done && !!x.cxAutoState.error))), 30000), 'le document lit le profil par le service worker, rend son état (ici : joueur inconnu) et se referme', await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(x.cxAutoState)))));
  ok(await until(an, async () => (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length === 0, 5000), 'plus de document hors écran ensuite (le moteur ne tourne plus)');
  await an.click('.tab[data-tab="ana"]');
  ok(await until(an, () => /Dernière vérification/.test(document.getElementById('au-st').textContent) && document.getElementById('au-on').checked, 5000), 'onglet « Analyse de parties » : la carte d\'analyse automatique et son dernier état', await an.evaluate(() => document.getElementById('auto-card').innerText.replace(/\s+/g, ' ').slice(0, 200)));
  ok(/erreur : Pseudo introuvable/.test(await an.evaluate(() => document.getElementById('au-st').textContent)), 'erreur traduite (pseudo introuvable)');
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ cxAutoState: { running: false, at: Date.now() - 60000, done: Date.now() - 30000, added: 2, total: 5, error: null } }, r)));
  ok(await until(an, () => /2 nouvelle\(s\) partie\(s\) analysée\(s\) · 5 en tout/.test(document.getElementById('au-st').textContent), 5000), 'dernière vérification réussie : nouvelles parties et total', await an.evaluate(() => document.getElementById('au-st').textContent));
  await an.screenshot({ path: path.join(OUT, 'v220-auto.png') });

  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
