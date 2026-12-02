// v2.33: the 🗃️ Library. Piece sets shipped with their licence (sets without a stated licence left out), Chess.com themes
// as links only (downloaded when taken: chess.com is simulated here), the window opened from "📚 My themes", the background,
// board and pieces cards and each piece slot; 🗄️ archiving a theme in "Personal", where it stays.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm'), zlib = require('zlib');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio'));
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const NAMES = ['whiteKing', 'whiteQueen', 'whiteRook', 'whiteBishop', 'whiteKnight', 'whitePawn', 'blackKing', 'blackQueen', 'blackRook', 'blackBishop', 'blackKnight', 'blackPawn'];

/* a small plain PNG (what chess.com sends, simulated) */
function png(w, h, rgb) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => rgb).flat())]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}

/* ================================================================ without a browser */
const cat = JSON.parse(read('library/catalog.json'));
{
  const by = (s) => cat.sets.filter((x) => x.src === s).length;
  ok(cat.sets.length === 103 && by('chesscom') === 32 && by('lichess') === 28 && by('sharechess') === 38 && by('rhosgfx') === 5, 'catalog: 103 entries (Chess.com 32, Lichess 28, ShareChess 38, RhosGFX 5)', { n: cat.sets.length });
  const local = cat.sets.filter((x) => x.src !== 'chesscom');
  const noLic = local.filter((x) => !x.license || /not stated/i.test(x.license) || !x.author || !/^https:\/\//.test(x.url));
  ok(!noLic.length && !cat.sets.some((x) => /^(governor|riohacha)$/.test(x.id)), 'every shipped set has an author, a licence and a source (Governor and Riohacha, without a stated licence, are left out)', noLic.map((x) => x.id));
  let files = 0, bad = [];
  for (const s of local) for (const v of s.variants) {
    files++;
    try { const j = JSON.parse(zlib.inflateSync(fs.readFileSync(path.join(EXT, 'library', v.file))).toString()); if (!NAMES.every((n) => /^data:image\//.test(j[n]))) bad.push(v.file); } catch (e) { bad.push(v.file + ' ' + e.message); }
  }
  ok(files === 186 && !bad.length, '186 .cext files, each with its 12 pieces as images', { files, bad: bad.slice(0, 3) });
  const credits = read('library/CREDITS.txt');
  ok(local.every((x) => credits.includes(x.name) && credits.includes(x.license)) && /not part of the extension|NOT part of the extension/.test(credits), 'library/CREDITS.txt: every set with its licence, and the Chess.com note');
  const CCHOST = /^https:\/\/(assets-themes\.chess\.com|images\.chesscomfiles\.com)\//, perms = JSON.parse(read('manifest.json')).host_permissions;
  ok(cat.sets.filter((x) => x.src === 'chesscom').every((x) => CCHOST.test(x.remote.pieces) && (!x.remote.board || CCHOST.test(x.remote.board)) && (!x.remote.background || CCHOST.test(x.remote.background)) && !x.variants)
    && perms.includes('https://*.chess.com/*') && perms.includes('https://images.chesscomfiles.com/*'), 'Chess.com themes: links only (nothing of chess.com is in the extension), on two chess.com hosts the extension may read');

  const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(read('shared/catalog.js'), ctx);
  const C = ctx.CX.Catalog, ody = cat.sets.find((x) => x.name === 'Odyssey'), u = C.remoteUrls(ody);
  ok(u.pieces.wN === 'https://assets-themes.chess.com/image/lugel/300/wn.png' && u.pieces.wK === ody.remote.pieces + 'wk.png' && u.board === ody.remote.board, 'Chess.com links: wp.png … bk.png, with the few pieces taken from another folder (Odyssey knights)', u.pieces.wN);
  const n = (mode, q) => C.filter(cat.sets, mode, q).length;
  const bgN = cat.sets.filter((x) => x.remote && x.remote.background).length, boN = cat.sets.filter((x) => x.remote && x.remote.board).length + 1;
  ok(n('pieces') === 103 && n('board') === boN && boN > 25 && n('background') === bgN && bgN > 20, 'modes: every set for pieces, the boards (Chess.com + Lichess Horsey), the Chess.com backgrounds', { board: n('board'), background: bgN });
  const hal = C.filter(cat.sets, 'all', 'halloween').map((x) => x.name);
  ok(hal.includes('Halloween') && hal.includes('Condal') && n('all', 'CC BY-NC-SA') >= 10 && n('all', 'zzz') === 0, 'search: a name, a colour variant (Condal Halloween) or a licence', hal);

  const U = {}; U.globalThis = U; vm.createContext(U);
  for (const f of ['shared/ui-i18n.js', 'shared/ui-strings.js']) vm.runInContext(read(f), U);
  const src = read('options/catalog-ui.js'), un = (x) => x.replace(/\\(['"\\])/g, '$1'), lits = new Set();
  for (const m of src.matchAll(/\btr\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) lits.add(un(m[2]));
  for (const m of src.matchAll(/\[\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*\]/g)) { lits.add(un(m[1])); lits.add(un(m[2])); }
  const miss = [...lits].filter((k) => U.CXU.EN[k] == null && !/^(Chess\.com|Lichess|ShareChess|RhosGFX)$/.test(k));
  ok(lits.size > 50 && !miss.length, 'every text of the Library window has its English', miss);
  ok(U.CXU.HTML.fr.o14 === '📚 Mes thèmes' && U.CXU.HTML.en.o14 === '📚 My themes', '"📚 Theme library" becomes "📚 My themes" (the Library is the big collection)');
}

/* ================================================================ in Edge */
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  let ccHits = 0, ccFail = false;
  const chesscom = (r) => {
    ccHits++;
    if (ccFail) return r.fulfill({ status: 403, contentType: 'text/html', body: '<html>Just a moment...</html>' });
    const u = r.request().url();
    r.fulfill({ status: 200, contentType: 'image/png', body: /background/.test(u) ? png(64, 40, [200, 90, 20]) : /\/(200|80)\.(png|jpg)$/.test(u) ? png(32, 32, [120, 40, 160]) : png(24, 24, [30, 30, 30]) });
  };
  await ctx.route('https://assets-themes.chess.com/**', chesscom);
  await ctx.route('https://images.chesscomfiles.com/**', chesscom);
  const seen = (sel) => op.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); return !!e; }, sel); // thumbnails are drawn once on screen
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, base = `chrome-extension://${id}/`, errs = [];
  for (const p of ctx.pages()) if (/welcome\.html/.test(p.url())) await p.close();
  const op = await ctx.newPage();
  op.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  op.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Mon archive' : undefined));
  await op.goto(base + 'options/options.html');
  await op.evaluate(() => new Promise((r) => chrome.storage.local.clear(() => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxTour: { studio: 1, btn: 1 }, cxOptionsTab: 'tab-theme',
    chessThemes: [{ id: 'tperso', name: 'Mon perso', created: 1, background: '', boardBackground: '', pieces: { wK: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="gold"/></svg>') } }] }, r))));
  await op.reload(); await op.waitForTimeout(700);
  await op.click('.nav[data-tab="tab-theme"]');

  const head = await op.evaluate(() => { const r = document.querySelector('#libCard .cat-titlerow'); return r && { h2: r.querySelector('h2').textContent, btn: r.querySelector('#btn-catalog') && r.querySelector('#btn-catalog').textContent, bg: !!document.getElementById('bgCat'), board: !!document.getElementById('boardCat'), set: !!document.getElementById('piecesCat') }; });
  ok(head && head.h2 === '📚 Mes thèmes' && head.btn === '🗃️ Bibliothèque' && head.bg && head.board && head.set, 'the "🗃️ Bibliothèque" button right next to "📚 Mes thèmes", and one in the Background, Board and Pieces cards', head);

  // the whole Library
  await op.click('#btn-catalog');
  ok(await until(op, () => document.getElementById('catDlg').open && document.querySelectorAll('#catBody .ccard').length > 100, 8000), 'the window opens with everything');
  const all = await op.evaluate(() => ({ tabs: [...document.querySelectorAll('#catTabs button')].map((b) => b.textContent.trim()), secs: [...document.querySelectorAll('#catBody .csec h3')].map((h) => h.textContent.trim()),
    noLic: [...document.querySelectorAll('#catBody .ccard')].filter((c) => !/📜|© Chess\.com|archivé/.test(c.querySelector('.ccred').textContent)).length, foot: document.querySelector('.cat-foot a').getAttribute('href') }));
  ok(all.tabs.join('|') === 'Tout 103|Chess.com 32|Lichess 28|ShareChess 38|RhosGFX 5|🗄️ Perso 0' && all.secs.length === 5 &&!all.noLic && all.foot === '../library/CREDITS.txt', 'sorted by source, every card with its licence (or © Chess.com), a link to all the licences', all);
  const lazy = await op.evaluate(() => !document.querySelector('#catBody .ccard[data-id="xkcd"] .cmb'));
  await seen('#catBody .ccard[data-id="anarcandy"]');
  ok(lazy && await until(op, () => { const c = document.querySelector('#catBody .ccard[data-id="anarcandy"] .cmb i'); return !!c && /data:image\/svg/.test(c.style.backgroundImage); }, 8000), 'thumbnails: a set\'s .cext is read only when its card shows (Anarcandy)');
  await op.fill('#catQ', 'merida'); await op.waitForTimeout(400);
  ok(await op.evaluate(() => [...document.querySelectorAll('#catBody .ccard')].map((c) => c.dataset.id).join(',') === 'merida'), 'search "merida": just the Merida set');
  await op.click('#catBody .ccard[data-id="merida"] [data-a=take]');
  ok(await until(op, () => !document.getElementById('catDlg').open && /data:image\/svg/.test(document.querySelector('.slot[data-k="bQ"] .pv').style.backgroundImage), 6000), '"✓ Appliquer" on Merida: its 12 pieces in the theme, the window closes');
  await op.waitForTimeout(300);
  const dirty1 = await op.evaluate(() => ({ d: document.getElementById('dirty').textContent, name: document.getElementById('status').textContent }));
  ok(/non enregistr/.test(dirty1.d) && /Merida/.test(dirty1.name), 'not saved yet ("💾 Enregistrer" lights up), the status names the set', dirty1);

  // one piece: click on the white knight's slot
  const before = await op.evaluate(() => Object.fromEntries([...document.querySelectorAll('.slot')].map((s) => [s.dataset.k, s.querySelector('.pv').style.backgroundImage.length])));
  await op.click('.slot[data-k="wN"] .pv');
  ok(await until(op, () => document.getElementById('catDlg').open && /Cavalier/.test(document.getElementById('catSub').textContent) && !document.getElementById('catFile').hidden && !!document.querySelector('#catBody .cp-piece'), 6000), 'a click on a piece: the Library for that piece only (Blanc · Cavalier), with "📁 Depuis mon ordi"');
  await seen('#catBody .ccard[data-id="cburnett"]');
  ok(await until(op, () => { const i = document.querySelector('#catBody .ccard[data-id="cburnett"] .cpiece'); return !!i && /data:image/.test(i.style.backgroundImage); }, 8000), 'each card shows that piece of its set');
  await op.click('#catBody .ccard[data-id="cburnett"] [data-a=take]');
  ok(await until(op, () => !document.getElementById('catDlg').open, 6000), 'piece taken');
  const after = await op.evaluate(() => Object.fromEntries([...document.querySelectorAll('.slot')].map((s) => [s.dataset.k, s.querySelector('.pv').style.backgroundImage.length])));
  ok(after.wN !== before.wN && Object.keys(before).filter((k) => k !== 'wN').every((k) => after[k] === before[k]), 'only the white knight changed', { wN: [before.wN, after.wN] });

  // the background: Chess.com Halloween (downloaded when taken)
  await op.click('#bgCat');
  ok(await until(op, () => document.getElementById('catDlg').open && !!document.querySelector('#catBody .cp-background'), 6000), '"🗃️ Depuis la Bibliothèque" (background): only what has a page background');
  const bgTabs = await op.evaluate(() => [...document.querySelectorAll('#catTabs button')].map((b) => b.textContent.trim()).join('|'));
  ok(/^Tout \d+\|Chess\.com \d+$/.test(bgTabs), 'background mode: Chess.com backgrounds only', bgTabs);
  const hal = await op.evaluate(() => [...document.querySelectorAll('#catBody .ccard')].find((c) => c.querySelector('.cname').textContent === 'Halloween').dataset.id);
  const hits0 = ccHits;
  await op.click(`#catBody .ccard[data-id="${hal}"] [data-a=take]`);
  ok(await until(op, () => !document.getElementById('catDlg').open && document.getElementById('bgType').value === 'image' && /data:image\/jpeg/.test(document.getElementById('bgThumb').style.backgroundImage), 8000), 'Halloween\'s background downloaded, lightened (JPEG) and set as the page background', { requests: ccHits - hits0 });

  // the board: the same theme's board
  await op.click('#boardCat');
  await until(op, () => document.getElementById('catDlg').open && !!document.querySelector('#catBody .cp-board'), 6000);
  const boTabs = await op.evaluate(() => [...document.querySelectorAll('#catTabs button')].map((b) => b.textContent.trim()).join('|'));
  const ccBoards = cat.sets.filter((x) => x.remote && x.remote.board).length;
  ok(boTabs === `Tout ${ccBoards + 1}|Chess.com ${ccBoards}|Lichess 1`, 'board mode: the Chess.com boards and Lichess Horsey', boTabs);
  await op.click(`#catBody .ccard[data-id="${hal}"] [data-a=take]`);
  ok(await until(op, () => !document.getElementById('catDlg').open && document.getElementById('boardMode').value === 'image' && /data:image\/jpeg/.test(document.getElementById('boardThumb').style.backgroundImage), 8000), 'Halloween\'s board in the Board card');

  // a whole set of pieces from Chess.com; chess.com refusing: a clear message, the window stays
  await op.click('#piecesCat');
  await until(op, () => document.getElementById('catDlg').open && /set de pièces/.test(document.getElementById('catSub').textContent), 6000);
  ccFail = true;
  await op.click(`#catBody .ccard[data-id="${hal}"] [data-a=take]`);
  ok(await until(op, () => { const e = document.querySelector(`#catBody .ccard[data-id="${document.querySelector('#catBody .ccard').dataset.id}"]`); return document.getElementById('catDlg').open && [...document.querySelectorAll('#catBody .cerr')].some((x) => !x.hidden && /Chess\.com n'a pas envoyé/.test(x.textContent)); }, 8000), 'chess.com refuses (403 page): a clear message on the card, nothing changes');
  ccFail = false;
  await op.click(`#catBody .ccard[data-id="${hal}"] [data-a=take]`);
  ok(await until(op, () => !document.getElementById('catDlg').open && /data:image\/png/.test(document.querySelector('.slot[data-k="wK"] .pv').style.backgroundImage) && /data:image\/png/.test(document.querySelector('.slot[data-k="bP"] .pv').style.backgroundImage), 8000), '"🗃️ Un set complet": the 12 Chess.com pieces');

  // "➕ Mes thèmes" adds and applies
  const n0 = await op.evaluate(() => document.querySelectorAll('#libGrid .tcard[data-id]').length);
  await op.click('#btn-catalog');
  await until(op, () => document.getElementById('catDlg').open, 4000);
  await op.click('#catTabs button[data-t="rhosgfx"]');
  await op.click('#catBody .ccard [data-a=add]');
  ok(await until(op, (n) => !document.getElementById('catDlg').open && document.querySelectorAll('#libGrid .tcard[data-id]').length === n + 1 && !!document.querySelector('#libGrid .tcard.active[data-id]'), 6000, n0), '"➕ Mes thèmes": the set becomes a theme of My themes, applied');

  // 🗄️ archive "Mon perso" in the Library (Personal)
  await op.click('#libGrid .tcard[data-id="tperso"] [data-a=arch]');
  ok(await until(op, () => new Promise((r) => chrome.storage.local.get('cxCatalogPersonal', (x) => r(Array.isArray(x.cxCatalogPersonal) && x.cxCatalogPersonal.length === 1 && x.cxCatalogPersonal[0].name === 'Mon perso' && x.cxCatalogPersonal[0].from === 'tperso'))), 5000), '🗄️ on a thumbnail: the theme is archived right away (Personal), without "Enregistrer"');
  await op.click('#libGrid .tcard[data-id="tperso"] [data-a=arch]'); await op.waitForTimeout(500); // again: same archive, replaced (confirmed)
  ok(await op.evaluate(() => new Promise((r) => chrome.storage.local.get('cxCatalogPersonal', (x) => r(x.cxCatalogPersonal.length === 1)))), 'archiving it again replaces its archive (no duplicate)');
  await op.click('#libGrid .tcard[data-id="tperso"] [data-a=del]'); await op.waitForTimeout(300);
  await op.click('#btn-catalog'); await until(op, () => document.getElementById('catDlg').open, 4000);
  await op.click('#catTabs button[data-t="perso"]');
  ok(await until(op, () => document.querySelectorAll('#catBody .ccard').length === 1 && document.querySelector('#catBody .ccard .cname').textContent === 'Mon perso', 4000), 'deleted from My themes, it is still in the Library › Perso');
  await op.click('#catBody .ccard [data-a=add]');
  ok(await until(op, () => !document.getElementById('catDlg').open && [...document.querySelectorAll('#libGrid .tname')].some((t) => t.textContent === 'Mon perso'), 6000), 'and comes back into My themes from there');
  await op.click('#btn-catalog'); await until(op, () => document.getElementById('catDlg').open, 4000);
  await op.click('#catTabs button[data-t="perso"]'); await op.click('#catBody .ccard [data-a=del]');
  ok(await until(op, () => new Promise((r) => chrome.storage.local.get('cxCatalogPersonal', (x) => r(x.cxCatalogPersonal.length === 0))), 4000), '🗑 in the Library deletes the archive (after a confirmation)');
  await op.keyboard.press('Escape');

  // saved like the rest: "Mon perso" (back from the Library, applied) and the RhosGFX set in My themes
  await op.click('#btn-save');
  const saved = await op.evaluate(() => new Promise((r) => chrome.storage.local.get(['chessSettings', 'chessThemes'], (x) => r({ name: x.chessSettings.activeThemeName, wK: x.chessSettings.theme.pieces.wK.slice(0, 26), themes: x.chessThemes.map((t) => t.name) }))));
  ok(saved.name === 'Mon perso' && saved.wK === 'data:image/svg+xml;base64,' && saved.themes.length === 2 && saved.themes.includes('Mon perso'), '"💾 Enregistrer" keeps it all', saved);

  // English
  await op.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'en', platform: 'chesscom', username: 'LusoWall' } }, r)));
  await op.reload(); await op.waitForTimeout(700);
  await op.click('#btn-catalog'); await until(op, () => document.getElementById('catDlg').open, 4000);
  const en = await op.evaluate(() => ({ t: document.querySelector('#libCard h2').textContent, b: document.getElementById('btn-catalog').textContent, tab: document.querySelector('#catTabs button').textContent.trim(), take: document.querySelector('#catBody .ccard [data-a=take]').textContent, cred: [...document.querySelectorAll('#catBody .ccred')].find((c) => /📜/.test(c.textContent)).textContent }));
  ok(en.t === '📚 My themes' && en.b === '🗃️ Library' && /^All /.test(en.tab) && en.take === '✓ Apply' && /^by /.test(en.cred), 'in English too', en);

  ok(!errs.length, 'no script error in the Studio', errs);
  await ctx.close();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
