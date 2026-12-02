// v2.32 : les échiquiers des pages de l'extension prennent le plateau du thème actif (image ou couleurs des cases), pas seulement ses
// pièces : séance du jour et entraînements (petit plateau), arbre d'ouvertures, problèmes de la revue. Thème éteint : le plateau habituel.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
// un plateau en image (violet et bleu, facile à reconnaître) et une pièce du thème
const BOARD = 'data:image/svg+xml;base64,' + Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'><rect width='8' height='8' fill='#c8a2ff'/><rect width='4' height='4' fill='#3a4fd0'/></svg>").toString('base64');
const WK = 'data:image/svg+xml;base64,' + Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 45 45'><circle cx='22.5' cy='22.5' r='18' fill='#e8c547'/></svg>").toString('base64');

/* ================================================================ sans navigateur */
{
  const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(read('shared/defaultSettings.js'), ctx);
  const CX = ctx.CX, mk = (board, on) => { const s = CX.migrate(null); Object.assign(s.theme.board, board); s.theme.pieces.wK = WK; if (on === false) s.theme.enabled = false; return s; };
  const img = CX.boardLook(mk({ mode: 'image', boardBgImage: BOARD })), col = CX.boardLook(mk({ mode: 'colors', lightSquareColor: '#aabbcc', darkSquareColor: '#334455' })), def = CX.boardLook(mk({ mode: 'default' })), off = CX.boardLook(mk({ mode: 'image', boardBgImage: BOARD }, false));
  ok(img.img === BOARD && img.light === null && img.pieces.wK === WK && col.img === null && col.light === '#aabbcc' && col.dark === '#334455' && def.img === null && def.light === null && def.pieces.wK === WK
    && off.img === null && off.light === null && off.pieces === null, 'le plateau du thème : image, couleurs, celui de la page (mode « du site ») ; rien du tout quand le thème est éteint', { img: [!!img.img, img.light], col, def: [def.img, def.light], off });
}

/* ================================================================ dans Edge */
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, base = `chrome-extension://${id}/`, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  for (const p of ctx.pages()) if (/welcome\.html/.test(p.url())) await p.close();
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(base + 'analyse/analyse.html'); await an.waitForTimeout(300);
  const seed = (board, on) => an.evaluate(([b, o, wk]) => new Promise((r) => {
    const s = CX.migrate(null); Object.assign(s.theme.board, b); s.theme.pieces.wK = wk; s.theme.enabled = o !== false;
    const g = (mv, result) => ({ opening: 'x', color: 'w', result, timeClass: 'blitz', mv });
    chrome.storage.local.clear(() => chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false }, cxTour: { analyse: 1 },
      chessOpeningsCache: { key: 'chesscom:lusowall', t: Date.now(), games: [g('e4 e5 Nf3 Nc6 Bc4', 'w'), g('e4 c5 Nf3 d6', 'l'), g('d4 d5 c4', 'w')], elo: 1200 } }, r));
  }), [board, on, WK]);
  // la séance du jour (une finale est toujours là) : le petit plateau du dresseur
  const session = async () => {
    await an.goto(base + 'analyse/analyse.html#prog'); await an.reload();
    await until(an, () => !!document.querySelector('#pg-session [data-p="session"]'), 15000);
    await an.click('#pg-session [data-p="session"]');
    await until(an, () => !document.getElementById('trainer').hidden && !!document.querySelector('#trainer .cxb .sq'), 15000);
    const r = await an.evaluate(() => { const b = document.querySelector('#trainer .cxb'), lt = b.querySelector('.sq.lt'), cs = getComputedStyle(b);
      const wk = [...b.querySelectorAll('.pc')].map((p) => p.style.backgroundImage).find((u) => /e8c547|ZThjNTQ3|data:image\/svg\+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCA0NSA0NSc/.test(u));
      return { img: b.classList.contains('img'), bg: cs.backgroundImage.slice(0, 40), lt: getComputedStyle(lt).backgroundColor, l: b.style.getPropertyValue('--l') }; });
    await an.click('#trainer [data-t="close"]'); await an.waitForTimeout(200);
    return r;
  };
  await seed({ mode: 'image', boardBgImage: BOARD });
  const s1 = await session();
  ok(s1.img && /data:image\/svg/.test(s1.bg) && s1.lt === 'rgba(0, 0, 0, 0)', 'séance du jour : le plateau en image du thème sous les cases (avant : le plateau marron par défaut)', s1);
  await an.goto(base + 'analyse/analyse.html#prog'); await an.reload();
  await until(an, () => !!document.querySelector('#pg-session [data-p="session"]'), 15000);
  await an.click('#pg-session [data-p="session"]'); await until(an, () => !!document.querySelector('#trainer .cxb .sq'), 15000);
  await an.waitForTimeout(500); await an.screenshot({ path: path.join(OUT, 'v232-seance.png') });
  ok(await an.evaluate(() => { const b = document.getElementById('cx-totop'); return !b || getComputedStyle(b).display === 'none'; }), 'le petit bouton ↑ ne passe pas par-dessus la fenêtre de la séance');
  await an.click('#trainer [data-t="close"]');
  // l'arbre d'ouvertures (onglet Ouvertures)
  await an.goto(base + 'analyse/analyse.html#open'); await an.reload();
  await until(an, () => !!document.querySelector('#o-tree .cxb.trb'), 10000);
  const t1 = await an.evaluate(() => { const b = document.querySelector('#o-tree .cxb.trb'); return { img: b.classList.contains('img'), bg: getComputedStyle(b).backgroundImage.slice(0, 40), lt: getComputedStyle(b.querySelector('.sq.lt')).backgroundColor }; });
  ok(t1.img && /data:image\/svg/.test(t1.bg) && t1.lt === 'rgba(0, 0, 0, 0)', 'arbre d\'ouvertures : le même plateau', t1);
  await seed({ mode: 'colors', lightSquareColor: '#aabbcc', darkSquareColor: '#334455' });
  const s2 = await session();
  ok(!s2.img && s2.bg === 'none' && s2.lt === 'rgb(170, 187, 204)', 'plateau en couleurs : les cases du thème', s2);
  await seed({ mode: 'default', lightSquareColor: '#aabbcc', darkSquareColor: '#334455' });
  const s3 = await session();
  ok(!s3.img && s3.lt === 'rgb(240, 217, 181)', 'mode « celui du site » : le plateau habituel de la page (avant : les couleurs du thème quand même)', s3);
  await seed({ mode: 'image', boardBgImage: BOARD }, false);
  const s4 = await session();
  ok(!s4.img && s4.lt === 'rgb(240, 217, 181)', 'thème éteint : le plateau habituel', s4);
  await an.goto(base + 'analyse/analyse.html#open'); await an.reload(); await until(an, () => !!document.querySelector('#o-tree .cxb.trb'), 10000);
  const t2 = await an.evaluate(() => { const b = document.querySelector('#o-tree .cxb.trb'), pcs = [...b.querySelectorAll('.pc')].map((p) => p.style.backgroundImage); return { img: b.classList.contains('img'), lt: getComputedStyle(b.querySelector('.sq.lt')).backgroundColor, themedKing: pcs.some((u) => /viewBox='0 0 45 45'|PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCA0NSA0NSc/.test(u)) }; });
  ok(!t2.img && t2.lt === 'rgb(240, 217, 181)' && !t2.themedKing, 'thème éteint : l\'arbre d\'ouvertures reprend aussi ses pièces et son plateau (avant : les pièces du thème restaient)', t2);

  ok(!errs.length, 'aucune erreur de script dans les pages', errs);
  await ctx.close();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
