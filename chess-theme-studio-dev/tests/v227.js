// v2.27: your colour in the 🔬 buttons (archive without the username in the address, profile, flipped board), the blind analysis
// result foldable, the mandatory break that holds everywhere but lets you browse (only starting a game is stopped), the themes
// (switch applied right away, new empty theme, SVG images kept as vectors).
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');

const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const PGN = (w, b) => `[Event "Live Chess"]\n[White "${w}"]\n[Black "${b}"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. a3 Nf6 5. Nc3 O-O 6. d3 d6 0-1`;
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><circle cx="22.5" cy="22.5" r="18" fill="#e8c547" stroke="#000"/></svg>');
// a row of the chess.com archive: White first, then Black
const row = (href, w, b) => `<div class="game-history-games-row" style="position:relative;height:60px"><a class="game-history-games-row-link" href="${href}" style="position:absolute;inset:0;z-index:0"></a><div class="game-players-component"><div class="cc-user-username-component">${w}</div><div class="cc-user-username-component">${b}</div></div><div class="game-history-games-actions" style="position:relative;z-index:1"><button>♡</button></div></div>`;
const ARCHIVE = `<!doctype html><html><body><div class="game-history-games-component">${row('/game/live/700000001', 'Opp_White', 'LusoWall')}</div></body></html>`;
// fake home page: buttons that start a game, others not; each click that goes through is recorded
const HOME = `<!doctype html><html><body><nav><a id="navplay" href="/play">Play</a></nav>
  <button id="b-play">Play</button><button id="b-10">Play 10 min</button><a id="b-new" href="/play/online/new?action=createLiveChallenge&base=600">New Game</a><button id="b-re">Rematch</button>
  <a id="b-bots" href="/play/computer">Play Bots</a><a id="b-pz" href="/puzzles">Solve Puzzles</a><button id="b-acc">I Accept</button><a id="b-hub" href="/play">Play</a>
  <script>window.__hit = []; document.querySelectorAll('button, a').forEach((x) => x.addEventListener('click', (e) => { e.preventDefault(); window.__hit.push(x.id); }));</script></body></html>`;
const LIHOME = `<!doctype html><html><body><main class="lobby"><div class="lobby__app"><div class="lpools"><div data-id="1+0" id="pool">1+0</div></div></div><div class="lobby__start"><button class="button config_hook" id="li-new">Create a game</button><button class="button config_ai" id="li-ai">Play with the computer</button></div></main>
  <script>window.__hit = []; document.querySelectorAll('[id]').forEach((x) => x.addEventListener('click', () => window.__hit.push(x.id)));</script></body></html>`;

/* ================================================================ without a browser: the theme's CSS follows the switch */
{
  const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
  ['shared/defaultSettings.js', 'shared/theme.js'].forEach((f) => vm.runInContext(read(f), ctx));
  const CX = ctx.CX, s = CX.migrate(null);
  s.theme.pieces.wK = 'data:image/svg+xml;base64,AAA'; s.theme.board.mode = 'colors'; s.theme.background = { type: 'color', color: '#123456' }; s.theme.animation.blockNative = true;
  const on = CX.buildThemeCSS(s); s.theme.enabled = false; const off = CX.buildThemeCSS(s);
  ok(s.theme.enabled === false && CX.DEFAULT_SETTINGS.theme.enabled === true && /--cx-wk/.test(on) && /#123456/.test(on) && !/--cx-wk/.test(off) && !/#123456/.test(off) && !/wc-chess-board, chess-board, cg-board \{ background-image/.test(off) && CX.themeOn(s) === false,
    'theme off: no background, board or pieces in the site CSS (the rest, like the animations, does not change)', { on: on.length, off: off.length });
}

/* ================================================================ in Edge */
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  await ctx.route('https://www.chess.com/**', (r) => {
    const u = new URL(r.request().url()), p = u.pathname;
    const body = /^\/games\/archive/.test(p) || /^\/member\//.test(p) ? ARCHIVE : /^\/home/.test(p) ? HOME : /^\/play\/online/.test(p) ? '<!doctype html><html><body><button id="seek">Play</button></body></html>' : '<!doctype html><html><body><p>page</p></body></html>';
    r.fulfill({ status: 200, contentType: 'text/html', body });
  });
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: new URL(r.request().url()).pathname === '/' ? LIHOME : '<!doctype html><html><body><p>lichess</p></body></html>' }));
  const apiCalls = [];
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url(), cors = { 'access-control-allow-origin': '*' }; apiCalls.push(u.replace('https://api.chess.com/pub/player/', ''));
    if (/\/games\/archives$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ archives: [u.replace(/archives$/, '2026/11')] }) });
    const g = { url: 'https://www.chess.com/game/live/700000001', pgn: PGN('Opp_White', 'LusoWall'), time_class: 'blitz', time_control: '180', end_time: 1793600000, white: { username: 'Opp_White', rating: 1350, result: 'resigned' }, black: { username: 'LusoWall', rating: 1310, result: 'win' } };
    return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ games: /lusowall\/games\/2026\/11$/i.test(u) ? [g] : [] }) });
  });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(400);
  const setup = (extra) => an.evaluate((x) => new Promise((r) => {
    const s = CX.migrate(null); const a = s.features.autoLichessAnalysis; a.enabled = true; a.method = 'local'; a.review.engine = false;
    s.features.sessionTracker.enabled = true; s.features.sessionTracker.tiltBlock = true; s.features.hub.enabled = false;
    if (x && x.pieces) s.theme.pieces.wK = x.pieces;
    chrome.storage.local.clear(() => chrome.storage.local.set(Object.assign({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false } }, (x && x.store) || {}), r));
  }), extra || null);
  await setup();

  /* ---------------- 🔬 of the list: your colour, even without your username in the address */
  const cc = await ctx.newPage(); watch(cc, 'chess.com');
  const reviewOf = async (pageUrl) => {
    await cc.goto(pageUrl); await cc.waitForTimeout(2000);
    const n0 = ctx.pages().length; await cc.click('.cx-row-review');
    let rv = null; for (let i = 0; i < 40 && !rv; i++) { await cc.waitForTimeout(250); rv = ctx.pages().slice(n0 - 1).find((x) => /review\.html\?local=/.test(x.url())); }
    const q = rv ? new URL(rv.url()).searchParams : null; if (rv) await rv.close();
    return q && { o: q.get('o'), wn: q.get('wn'), bn: q.get('bn') };
  };
  const r1 = await reviewOf('https://www.chess.com/games/archive?gameOwner=my_game');
  ok(r1 && r1.o === 'b' && r1.wn === 'Opp_White' && r1.bn === 'LusoWall' && apiCalls.some((x) => /^lusowall\/games\/archives$/i.test(x)),
    'archive without the username in the address: you had Black, the review opens on your side (before: always White)', { r1, api: apiCalls.slice(0, 3) });
  await cc.waitForTimeout(4200);
  const r2 = await reviewOf('https://www.chess.com/member/lusowall');
  ok(r2 && r2.o === 'b', 'profile page: on your side too', r2);

  /* ---------------- the break: browse, do not start a game */
  await setup({ store: { chessTiltBlock: { until: Date.now() + 10 * 60000, n: 5, why: 'loss' } } });
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(2200);
  const pill = await cc.evaluate(() => { const h = document.getElementById('cx-tilt-pill'); return h ? h.shadowRoot.textContent.replace(/\s+/g, ' ') : null; });
  ok(pill && /Pause 9:5\d|Pause 10:00/.test(pill) && /pas de nouvelle partie, le reste du site est libre/.test(pill) && !(await cc.$('#cx-tilt-block')), 'home page: a "⏸ Pause 9:58" banner (the page stays usable, no big cover)', pill);
  for (const b of ['b-play', 'b-10', 'b-new', 'b-re', 'b-bots', 'b-pz', 'navplay', 'b-acc', 'b-hub']) await cc.click('#' + b, { force: true });
  const hits = await cc.evaluate(() => window.__hit.join());
  ok(hits === 'b-bots,b-pz,navplay,b-acc,b-hub', 'stopped: the "Play", "Play 10 min", "Rematch" buttons and the "New Game" link to online play; free: bots, puzzles, site menu, other buttons, a "Play" link to the choices page', hits);
  ok(await until(cc, () => /Pause : encore \d+:\d\d avant de pouvoir lancer une partie/.test(document.body.innerText), 2000), 'a stopped click says so (time left)');
  await cc.goto('https://www.chess.com/play/online'); await cc.waitForTimeout(1800);
  const cover = await cc.evaluate(() => { const h = document.getElementById('cx-tilt-block'); return h ? { t: h.shadowRoot.textContent.replace(/\s+/g, ' '), back: !!h.shadowRoot.getElementById('back') } : null; });
  ok(cover && /Pause obligatoire/.test(cover.t) && /5 défaites d'affilée/.test(cover.t) && cover.back && /Le reste du site reste ouvert/.test(cover.t), 'the "play online" page stays covered, with "← Go back"', cover && cover.t.slice(0, 160));
  await cc.goto('https://www.chess.com/puzzles'); await cc.waitForTimeout(1500);
  ok(await cc.evaluate(() => !document.getElementById('cx-tilt-block') && !!document.getElementById('cx-tilt-pill')), 'puzzles: no cover, just the banner');
  // Lichess: quick pairing and "Create a game" stopped, the computer free
  const li = await ctx.newPage(); watch(li, 'lichess');
  await li.goto('https://lichess.org/'); await li.waitForTimeout(2000);
  for (const b of ['pool', 'li-new', 'li-ai']) await li.click('#' + b, { force: true });
  ok(await li.evaluate(() => window.__hit.join() === 'li-ai' && !!document.getElementById('cx-tilt-pill') && !document.getElementById('cx-tilt-block')), 'Lichess: quick pairing and "Create a game" stopped, the computer free, the home page stays visible', await li.evaluate(() => window.__hit.join()));
  await li.close();
  // the end of the break
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessTiltBlock: { until: Date.now() + 2500, n: 5, why: 'loss' } }, r)));
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(1500);
  ok(await until(cc, () => !document.getElementById('cx-tilt-pill') && /Pause terminée/.test(document.body.innerText), 6000), 'end of the break: the banner goes away, "✓ Break over: have a good game!"');
  await cc.click('#b-play'); ok(await cc.evaluate(() => window.__hit.includes('b-play')), 'after the break, "Play" goes through again');

  /* ---------------- themes: switch, new empty theme, SVG */
  await setup({ pieces: 'data:image/svg+xml;base64,' + SVG.toString('base64') });
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(1500);
  const css = () => cc.evaluate(() => (document.getElementById('chess-custom-theme-style') || {}).textContent || '');
  ok(/--cx-wk/.test(await css()), "chess.com: the theme's pieces are applied");
  const op = await ctx.newPage(); watch(op, 'options');
  await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(1200);
  await op.evaluate(() => document.querySelector('.nav[data-tab="tab-theme"]').click()); // since v2.28, the Studio opens on "👋 Welcome"
  ok(await op.evaluate(() => document.getElementById('themeOn').checked && document.getElementById('themeOffHint').hidden), 'Studio: the "Theme on" switch is on');
  await op.click('label.switch'); await op.waitForTimeout(500);
  const offState = await op.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => r({ saved: x.chessSettings.theme.enabled, hint: !document.getElementById('themeOffHint').hidden, dirty: !document.getElementById('btn-save').disabled }))));
  ok(offState.saved === false && offState.hint && !offState.dirty, 'off: saved right away (no need to "Save"), the explanation appears', offState);
  ok(await until(cc, () => !/--cx-wk/.test((document.getElementById('chess-custom-theme-style') || {}).textContent || ''), 4000), 'chess.com, without reloading: the original pieces come back');
  await op.click('label.switch'); await op.waitForTimeout(500);
  ok(await until(cc, () => /--cx-wk/.test((document.getElementById('chess-custom-theme-style') || {}).textContent || ''), 4000), 'back on: the theme returns, without reloading');
  // new empty theme
  const dialogs = []; op.on('dialog', (d) => { dialogs.push(d.type()); d.type() === 'prompt' ? d.accept('Mon vide') : d.accept(); });
  await op.click('#btn-lib-new'); await op.waitForTimeout(500);
  const st = await op.evaluate(() => document.getElementById('status') ? document.getElementById('status').textContent : document.body.innerText.slice(0, 400));
  ok(dialogs.join() === 'confirm,prompt' && /Thème vide « Mon vide »/.test(st), '"✨ New empty theme": warns (current theme not in the library), asks for a name, then says so', { dialogs, st: st.slice(0, 160) });
  await op.click('#btn-save'); await op.waitForTimeout(500);
  const blank = await op.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const t = x.chessSettings.theme; r({ wK: t.pieces.wK, bg: t.background.type, board: t.board.mode, name: x.chessSettings.activeThemeName, on: t.enabled }); })));
  ok(blank.wK === '' && blank.bg === 'none' && blank.board === 'default' && blank.name === 'Mon vide' && blank.on === true, 'saved: an empty theme (the site\'s background, board and pieces) named "Mon vide"', blank);
  // SVG: a piece and the background
  await op.setInputFiles('#pieces .slot[data-k="wK"] input', { name: 'roi.svg', mimeType: 'image/svg+xml', buffer: SVG }); await op.waitForTimeout(500);
  await op.setInputFiles('#bgFile', { name: 'fond.svg', mimeType: 'image/svg+xml', buffer: SVG }); await op.waitForTimeout(500);
  ok(await op.evaluate(() => document.getElementById('bgFile').accept.includes('.svg') && document.querySelector('#pieces .slot input').accept.includes('.svg')), 'the image fields also offer .svg');
  await op.click('#btn-save'); await op.waitForTimeout(500);
  const svg = await op.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const t = x.chessSettings.theme; r({ wK: t.pieces.wK.slice(0, 26), bg: t.background.imageUrl.slice(0, 26), type: t.background.type }); })));
  ok(svg.wK === 'data:image/svg+xml;base64,' && svg.bg === 'data:image/svg+xml;base64,' && svg.type === 'image', 'piece and background in SVG: kept as vectors (sharp at any size)', svg);
  await op.screenshot({ path: path.join(OUT, 'v227-themes.png') });

  /* ---------------- the blind analysis result: foldable like the story */
  await an.evaluate(([dev, now]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false;
    const key = 'mv:bl1', lib = [{ key, at: now, me: 'w', players: { w: { name: 'LusoWall', rating: 1310 }, b: { name: 'opp', rating: 1300 } }, opening: 'Italian Game', winner: 'black', status: 'resign', result: '', local: true, acc: null, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'bulk', depth: 14, tc: 'rapid', tcs: '600', flag: null, title: '', folder: null }];
    chrome.storage.local.set({ chessSettings: s, cxLib: lib, cxBlind: {}, ['cxRev:' + key]: { sans: dev, evals: dev.concat(['']).map((_, k) => ({ cp: k >= 9 ? -700 : 20 })), bestUcis: null, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14 } }, r);
  }), [DEV, Date.now()]);
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:bl1')}`);
  ok(await until(rv, () => !document.getElementById('blindAsk').hidden, 15000), 'review: the blind analysis question');
  await rv.click('#blindAsk [data-bl="go"]'); for (let k = 0; k < 9; k++) { await rv.keyboard.press('ArrowRight'); await rv.waitForTimeout(50); }
  await rv.keyboard.press('7'); await rv.click('#comment [data-bl="reveal"]'); await rv.waitForTimeout(500);
  const res1 = await rv.evaluate(() => { const d = document.querySelector('#blindRes details'); return d && { open: d.open, sum: d.querySelector('summary').textContent.replace(/\s+/g, ' ').trim() }; });
  ok(res1 && res1.open && /Ton analyse à l'aveugle 100\/100/.test(res1.sum), 'right after "Reveal": the result is unfolded (the score on its row too)', res1);
  await rv.click('#blindRes summary'); await rv.waitForTimeout(200);
  ok(await rv.evaluate(() => !document.querySelector('#blindRes details').open && localStorage.getItem('cxBlindOpen') === '0' && getComputedStyle(document.querySelector('#blindRes .blsum')).display !== 'none'), 'a click folds it (the score stays visible), the choice is kept');
  await rv.reload(); await rv.waitForTimeout(2500);
  ok(await rv.evaluate(() => { const d = document.querySelector('#blindRes details'); return d && !d.open && /100\/100/.test(d.querySelector('.blsum').textContent); }), 'review reopened: the result stays folded, with its score');
  await rv.screenshot({ path: path.join(OUT, 'v227-blindres.png') });

  ok(errs.length === 0, 'no page error', errs);
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
