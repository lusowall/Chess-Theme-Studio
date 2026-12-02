// v2.22 : historique — pourquoi une cadence est inconnue, la retrouver (chess.com, Lichess), la choisir sur la ligne ou pour toutes
// d'un coup ; arbre d'ouvertures — flèches (épaisseur, couleur, survol), clavier, avis du moteur, « M'entraîner sur cette ligne »
// (tes coups habituels, un autre de tes coups accepté), tes coups à retravailler, ta ligne la plus jouée, vidéos, filtre de cadence.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const END = Math.floor(new Date(2026, 9, 12, 20, 30).getTime() / 1000); // la vraie fin de la partie cc:live/555 (12/10/2026)
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 1000 });
  const asked = [];
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url(); asked.push(u.replace('https://api.chess.com/pub/player/', ''));
    if (/games\/archives$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ archives: ['09', '10', '11'].map((m) => 'https://api.chess.com/pub/player/lusowall/games/2026/' + m) }) });
    if (/games\/2026\/10$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ games: [{ url: 'https://www.chess.com/game/live/555', rules: 'chess', time_class: 'rapid', time_control: '600', end_time: END, white: { username: 'LusoWall', result: 'win' }, black: { username: 'x', result: 'resigned' } }] }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ games: [] }) });
  });
  await ctx.route('https://lichess.org/game/export/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: 'abcdEFGH', speed: 'blitz', clock: { initial: 180, increment: 2 } }) }));
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => new Promise((r) => {
    const e = (key, o) => Object.assign({ key, at: new Date(2026, 10, 2, 18).getTime(), me: 'w', players: { w: { name: 'LusoWall', rating: 1200 }, b: { name: 'adv', rating: 1200 } }, opening: 'Italian Game', winner: 'white', status: 'resign', result: '', local: true, acc: null, sum: null, cc: null, mh: key, n: 30, src: 'review', depth: 14, tc: null, title: '', folder: null }, o);
    const g = (mv, result, color) => ({ opening: 'x', color: color || 'w', result, timeClass: 'blitz', mv });
    chrome.storage.local.set({ chessSettings: CX.migrate(null), chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false },
      cxLib: [e('cc:live/555', { cc: 'live/555' }), e('li:abcdEFGH', { me: 'b', players: { w: { name: 'adv' }, b: { name: 'LusoWall' } } }), e('mv:ordi1'), e('mv:ordi2'), e('cc:live/777', { cc: 'live/777', tc: 'blitz' })],
      chessOpeningsCache: { key: 'chesscom:lusowall', t: Date.now(), elo: 1200, games: [g('e4 e5 Nf3 Nc6 Bc4', 'w'), g('e4 e5 Nf3 Nc6 Bc4', 'w'), g('e4 e5 Nf3 Nc6 Bb5', 'd'), g('e4 c5 Nf3 d6', 'l'), g('e4 c5 Nf3 d6', 'l'), g('e4 c5 Nf3 Nc6', 'l'), g('d4 d5 c4', 'w'), g('d4 Nf6 c4', 'w'), g('e4 e5', 'w', 'b'), g('d4 d5', 'l', 'b')] } }, r);
  }));

  /* ---------------- historique : cadences inconnues */
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#revues`); await an.reload();
  ok(await until(an, () => !!document.querySelector('#tab-revues .tcnote'), 8000), 'historique : une note sur les parties sans cadence');
  const note = await an.evaluate(() => document.querySelector('#tab-revues .tcnote').innerText.replace(/\s+/g, ' '));
  ok(/4 partie\(s\) sans cadence/.test(note) && /contre l'ordinateur/.test(note) && /6 mois/.test(note) && /v2\.17/.test(note), 'elle dit pourquoi (ordinateur, partie ancienne revue depuis sa page, revue d\'avant la v2.17)', note.slice(0, 300));
  const sel = await an.evaluate(() => { const s = document.querySelector('.lrow[data-k="mv:ordi1"] select.tcsel'); return s ? { v: s.value, opts: [...s.options].map((o) => o.textContent.trim()) } : null; });
  ok(sel && sel.v === 'none' && sel.opts.length === 5 && /Inconnue/.test(sel.opts[0]), 'chaque ligne : un menu de cadence (« Inconnue » puis les 4 cadences)', sel);
  await an.selectOption('.lrow[data-k="mv:ordi1"] select.tcsel', 'rapid');
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r(x.cxLib.find((e) => e.key === 'mv:ordi1').tc === 'rapid'))), 4000) && await until(an, () => /3 partie\(s\) sans cadence/.test(document.querySelector('#tab-revues .tcnote').innerText), 4000), 'cadence choisie sur la ligne : gardée, plus que 3 inconnues');
  const before = asked.length;
  await an.click('#tab-revues [data-a="tcfind"]');
  ok(await until(an, () => /2 cadence\(s\) retrouvée\(s\)\. 1 toujours inconnue/.test(document.getElementById('tab-revues').innerText), 15000), '« Retrouver » : 2 cadences trouvées (chess.com, Lichess), 1 reste (partie contre l\'ordinateur)', await an.evaluate(() => (document.querySelector('#tab-revues .tcmsg') || {}).textContent));
  const lib = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r(Object.fromEntries(x.cxLib.map((e) => [e.key, { tc: e.tc, tcs: e.tcs || null, at: e.at }]))))));
  ok(lib['cc:live/555'].tc === 'rapid' && lib['cc:live/555'].tcs === '600' && lib['cc:live/555'].at === END * 1000 && lib['li:abcdEFGH'].tc === 'blitz' && lib['li:abcdEFGH'].tcs === '180+2' && !lib['mv:ordi2'].tc,
    'chess.com : la partie trouvée dans le bon mois (cadence, temps, vraie date) ; Lichess : par l\'export de la partie', lib);
  ok(asked.slice(before).join() === 'lusowall/games/archives,lusowall/games/2026/11,lusowall/games/2026/10', 'les archives du joueur lues une fois, en remontant depuis la date connue (11/2026, puis 10/2026 : trouvée)', asked.slice(before));
  await an.click('#tab-revues [data-hf="t"][data-v="none"]'); await an.waitForTimeout(200);
  ok(await an.evaluate(() => document.querySelectorAll('#tab-revues .lrow').length === 1 && !!document.querySelector('#tab-revues [data-a="tcset"][data-v="blitz"]')), 'filtre « Inconnue » : la partie qui reste, et « Mettre ces parties en : … »');
  await an.click('#tab-revues [data-a="tcset"][data-v="blitz"]');
  ok(await until(an, () => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r(x.cxLib.every((e) => !!e.tc)))), 4000) && await until(an, () => !document.querySelector('#tab-revues .tcnote'), 4000), 'tout mis en Blitz d\'un coup : plus aucune partie sans cadence');

  /* ---------------- arbre d'ouvertures */
  await an.click('.tab[data-tab="open"]');
  ok(await until(an, () => document.querySelectorAll('#o-tree svg.trsvg g.tra[data-m]').length === 2, 8000), 'arbre : une flèche par coup joué ici (1.e4, 1.d4)');
  const arrows = await an.evaluate(() => Object.fromEntries([...document.querySelectorAll('#o-tree g.tra[data-m]')].map((g) => [g.dataset.m, { c: g.querySelector('line').getAttribute('stroke'), w: +g.querySelector('line').getAttribute('stroke-width') }])));
  ok(arrows.e4.c === '#d9a441' && arrows.d4.c === '#3f9b3f' && arrows.e4.w > arrows.d4.w, 'flèches : 1.e4 plus épaisse (plus jouée), orange (42 %) ; 1.d4 verte (100 %)', arrows);
  await an.hover('#o-tree tr[data-m="d4"]');
  ok(await an.evaluate(() => document.querySelector('#o-tree g.tra[data-m="e4"]').getAttribute('opacity') === '0.18' && document.querySelector('#o-tree g.tra[data-m="d4"]').getAttribute('opacity') === '0.95'), 'survol d\'un coup : sa flèche ressort');
  const head = await an.evaluate(() => ({ main: document.querySelector('#o-tree .trml').innerText.replace(/\s+/g, ' '), usual: !!document.querySelector('#o-tree tr[data-m="e4"] .trusual'), sc: document.querySelector('#o-tree tr[data-m="e4"] .trsc').className }));
  ok(/1\.e4 e5 2\.Nf3 Nc6 3\.Bc4/.test(head.main) && head.usual && /mid/.test(head.sc), 'ta ligne la plus jouée d\'ici (1.e4 e5 2.Nf3 Nc6 3.Bc4), ★ ton coup habituel, score en couleur', head);
  const weak = await an.evaluate(() => [...document.querySelectorAll('#o-tree .trsur')].map((x) => x.innerText.replace(/\s+/g, ' ')));
  ok(/Tes coups à retravailler.*1\.e4 c5 2\.Nf3 : 0 % sur 3 parties/.test(weak[0]) && /te gênent.*1\.e4 c5 : 0 % sur 3 parties/.test(weak[1]), 'tes coups à retravailler (2.Nf3 contre la Sicilienne) et les coups adverses qui te gênent', weak);
  await an.mouse.move(5, 5); await an.keyboard.press('ArrowRight');
  ok(await until(an, () => /1\.e4/.test(document.querySelector('#o-tree .trpath').innerText) && /Ce que jouent tes adversaires/.test(document.querySelector('#o-tree .trmoves > b').textContent), 3000), 'clavier → : ton coup habituel (1.e4)');
  ok(await an.evaluate(() => /King's Pawn Game/.test(document.querySelector('#o-tree .trname').textContent) && !!document.querySelector('#o-tree [data-t="vids"]')), 'le nom de l\'ouverture, et un bouton vidéos');
  await an.click('#o-tree [data-t="vids"]');
  ok(await until(an, () => document.getElementById('tr-vids').children.length > 0, 8000), 'vidéos sur l\'ouverture (YouTube)');
  await an.keyboard.press('ArrowLeft');
  ok(await until(an, () => !document.querySelector('#o-tree .trpath .crumb.on') || document.querySelector('#o-tree .trpath .crumb.on').dataset.go === '0' || document.querySelectorAll('#o-tree .trpath .crumb').length === 1, 3000), 'clavier ← : retour au départ');
  await an.click('#o-tree g.tra[data-m="d4"]');
  ok(await until(an, () => /1\.d4/.test(document.querySelector('#o-tree .trpath').innerText), 3000), 'clic sur une flèche : on avance par ce coup');
  await an.click('#o-tree [data-go="0"]');
  // l'avis du moteur, à ton coup : la position et ton coup habituel
  await an.click('#o-tree [data-t="eng"]');
  ok(await until(an, () => /Le moteur : .* meilleur coup/.test((document.querySelector('#o-tree .treng') || {}).textContent || '') && /Ton coup habituel e4/.test(document.querySelector('#o-tree .treng').textContent), 60000), 'l\'avis du moteur : évaluation, meilleur coup (flèche bleue), et ce que vaut ton coup habituel', await an.evaluate(() => (document.querySelector('#o-tree .treng') || {}).textContent));
  ok(await an.evaluate(() => !!document.querySelector('#o-tree g.tra.eng')), 'la flèche bleue du moteur');
  // t'entraîner sur ta ligne : ton coup habituel, la réponse la plus fréquente, et ainsi de suite (3 de tes coups)
  await an.click('#o-tree [data-t="train"]');
  ok(await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length === 1, 5000), 'entraînement : ta ligne depuis le départ', await an.evaluate(() => (document.querySelector('#trainer .trn-title') || {}).textContent));
  await an.click('#trainer .cxb .sq[data-s="d2"]'); await an.click('#trainer .cxb .sq[data-s="d4"]'); await an.waitForTimeout(250);
  ok(/Tu as aussi joué d4 ici \(ton coup habituel : e4\)/.test(await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent)), 'un autre de tes coups (1.d4) : accepté, avec ton coup habituel');
  await an.click('#trainer [data-b="reset"]'); await an.waitForTimeout(150);
  for (const [f, t] of [['e2', 'e4'], ['g1', 'f3'], ['f1', 'c4']]) { await an.click(`#trainer .cxb .sq[data-s="${f}"]`); await an.click(`#trainer .cxb .sq[data-s="${t}"]`); await an.waitForTimeout(700); }
  ok(/résolu/.test(await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent)), 'ta ligne rejouée : 1.e4 (e5) 2.Nf3 (Nc6) 3.Bc4', await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent));
  await an.keyboard.press('Escape'); await an.waitForTimeout(200);
  await an.screenshot({ path: path.join(OUT, 'v222-tree.png') });
  // le filtre de cadence de l'onglet s'applique à l'arbre
  await an.selectOption('#o-tc', 'rapid');
  ok(await until(an, () => !document.querySelector('#o-tree .trtab'), 3000), 'cadence « Rapide » : l\'arbre suit le filtre de l\'onglet (ces parties sont en blitz)');
  await an.selectOption('#o-tc', 'all');

  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
