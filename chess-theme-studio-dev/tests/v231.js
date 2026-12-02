// v2.31: the hourglass of the small board (the piece stays in place during the computation); the active theme's background on the extension pages too (Analysis page, review, Studio, small window): image (with a
// dark veil for readability), colour or gradient; theme off or without a background: the usual background; follows changes live.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
// a light and busy image: the hardest case for readability
const IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='900'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#ffb347'/><stop offset='.5' stop-color='#ff5e62'/><stop offset='1' stop-color='#6a82fb'/></linearGradient></defs><rect width='1600' height='900' fill='url(#g)'/><circle cx='420' cy='300' r='240' fill='#fff' fill-opacity='.4'/><circle cx='1250' cy='650' r='300' fill='#fff' fill-opacity='.3'/></svg>");

/* ================================================================ without a browser */
{
  const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
  ['shared/defaultSettings.js', 'shared/pagebg.js'].forEach((f) => vm.runInContext(read(f), ctx));
  const CX = ctx.CX, mk = (bg, on) => { const s = CX.migrate(null); Object.assign(s.theme.background, bg); if (on === false) s.theme.enabled = false; return s; };
  const img = CX.pageBgCSS(mk({ type: 'image', imageUrl: IMG })), col = CX.pageBgCSS(mk({ type: 'color', color: '#123456' })), gr = CX.pageBgCSS(mk({ type: 'gradient', gradient: 'linear-gradient(90deg, #111, #333)' }));
  ok(/url\("data:image\/svg/.test(img) && /rgba\(12,11,10,\.45\)/.test(img) && /fixed/.test(img) && /body\{background:transparent/.test(img) && /#123456/.test(col) && /linear-gradient\(90deg/.test(gr)
    && CX.pageBgCSS(mk({ type: 'none' })) === '' && CX.pageBgCSS(mk({ type: 'image', imageUrl: IMG }, false)) === '',
    'the page background: image (with a veil), colour, gradient; nothing without a background or with the theme off', { img: img.slice(0, 90), col, gr: gr.slice(0, 60) });
}

/* ================================================================ in Edge */
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, base = `chrome-extension://${id}/`, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  for (const p of ctx.pages()) if (/welcome\.html/.test(p.url())) await p.close();
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(base + 'analyse/analyse.html'); await an.waitForTimeout(300);
  const setBg = (bg, on) => an.evaluate(([b, o]) => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { const s = CX.migrate(x.chessSettings || null); Object.assign(s.theme.background, b); s.theme.enabled = o !== false; chrome.storage.local.set({ chessSettings: s }, r); })), [bg, on]);
  await an.evaluate(() => new Promise((r) => chrome.storage.local.clear(() => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false }, cxTour: { analyse: 1, studio: 1, review: 1 } }, r))));
  const look = (pg) => pg.evaluate(() => { const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body); return { img: h.backgroundImage.slice(0, 60), col: h.backgroundColor, body: b.backgroundColor, cls: document.documentElement.classList.contains('cx-themed-bg') }; });
  await an.reload(); await an.waitForTimeout(800);
  const d0 = await look(an);
  ok(!d0.cls && d0.img === 'none' && d0.body === 'rgb(27, 26, 24)', 'no background in the theme: the Analysis page keeps its usual background', d0);
  await setBg({ type: 'image', imageUrl: IMG });
  ok(await until(an, () => document.documentElement.classList.contains('cx-themed-bg'), 3000), 'the theme takes an image: the Analysis page takes it right away, without reloading');
  const d1 = await look(an);
  ok(/linear-gradient/.test(d1.img) && /url\("data:image\/svg/.test(await an.evaluate(() => getComputedStyle(document.documentElement).backgroundImage)) && d1.body === 'rgba(0, 0, 0, 0)',
    "Analysis page: the theme's image as background (dark veil on top), the cards keep theirs", d1);
  await an.goto(base + 'analyse/analyse.html#prog'); await until(an, () => !!document.getElementById('pg-plan'), 10000); await an.waitForTimeout(800);
  await an.screenshot({ path: path.join(OUT, 'v231-analyse.png') });
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(base + 'review/review.html?demo=1'); await until(rv, () => !document.getElementById('tabs').hidden, 15000); await rv.waitForTimeout(1200);
  const r1 = await look(rv);
  ok(r1.cls && /url\("data:image\/svg/.test(await rv.evaluate(() => getComputedStyle(document.documentElement).backgroundImage)), 'review: the same background', r1);
  await rv.screenshot({ path: path.join(OUT, 'v231-revue.png') });
  const st = await ctx.newPage(); watch(st, 'studio');
  await st.goto(base + 'options/options.html'); await st.waitForTimeout(1300);
  ok((await look(st)).cls, 'Studio: the same background');
  await st.screenshot({ path: path.join(OUT, 'v231-studio.png') });
  const pp = await ctx.newPage(); watch(pp, 'popup'); await pp.goto(base + 'popup/popup.html'); await pp.waitForTimeout(600);
  ok((await look(pp)).cls, 'small window: the same background'); await pp.close();
  // the "Theme on" switch off: the usual background everywhere, live
  await st.evaluate(() => document.querySelector('.nav[data-tab="tab-theme"]').click());
  await st.click('#libCard .switch'); await st.waitForTimeout(600);
  const off = await look(an), offRv = await look(rv);
  ok(!off.cls && off.img === 'none' && !offRv.cls, 'theme off in the Studio: the Analysis page and the review get their background back, without reloading', { off, offRv });
  await st.click('#libCard .switch'); await st.waitForTimeout(600);
  await setBg({ type: 'color', color: '#123456' });
  await an.waitForTimeout(400);
  ok((await look(an)).col === 'rgb(18, 52, 86)', 'a colour background: the same colour on the page', await look(an));

  /* ---------------- the small training board: while the engine judges your move, the piece stays on its destination square with
     an hourglass, then the result (before: it went back to its starting square during the computation) */
  const spin = await an.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    const at = (el, sq) => { const q = el.querySelector(`.sq[data-s="${sq}"]`); return { pc: !!(q && q.querySelector('.pc:not(.wpc)')), ld: !!(q && q.querySelector('.bdg.ld')) }; };
    const click = (el, sq) => el.querySelector(`.sq[data-s="${sq}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const FEN = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    for (const [name, opts] of [['judge-ok', { bestUci: 'c2c3', judge: async () => { await sleep(700); return { ok: true }; } }],
      ['judge-ko', { bestUci: 'c2c3', judge: async () => { await sleep(700); return { ok: false }; } }],
      ['judgeAlt-ko', { solution: ['c2c3', 'g8f6', 'd2d4'], judgeAlt: async () => { await sleep(700); return { ok: false }; } }]]) {
      const el = document.createElement('div'); el.style.width = '400px'; document.body.appendChild(el);
      CXBoard.mount(el, Object.assign({ T: CXA.t, fen: FEN, color: 'w' }, opts));
      click(el, 'h2'); click(el, 'h3'); await sleep(250);
      const during = { h2: at(el, 'h2'), h3: at(el, 'h3'), msg: el.querySelector('.cxb-msg').textContent };
      await sleep(800); const right = { h2: at(el, 'h2'), h3: at(el, 'h3') };
      await sleep(1300); const later = { h2: at(el, 'h2'), h3: at(el, 'h3') };
      out[name] = { during, right, later }; el.remove();
    }
    // against the engine: the hourglass on your piece while it prepares its reply
    const el = document.createElement('div'); el.style.width = '400px'; document.body.appendChild(el);
    CXBoard.mount(el, { T: CXA.t, fen: FEN, color: 'w', play: { goal: 'hold', moves: 2, engine: { move: async () => { await sleep(700); return 'g8f6'; }, eval: async () => ({ cp: 0 }) } } });
    click(el, 'd2'); click(el, 'd3'); await sleep(250);
    out.play = { d3: at(el, 'd3'), after: null }; await sleep(900); out.play.after = at(el, 'd3'); el.remove();
    return out;
  });
  const J = spin['judge-ok'], K = spin['judge-ko'], A = spin['judgeAlt-ko'];
  ok(J.during.h3.pc && J.during.h3.ld && !J.during.h2.pc && /moteur/.test(J.during.msg) && J.right.h3.pc && !J.right.h3.ld,
    'move judged by the engine: the piece stays on its destination square with an hourglass, then stays (good move)', J);
  ok(K.during.h3.pc && K.during.h3.ld && !K.during.h2.pc && K.later.h2.pc && !K.later.h3.pc && !K.later.h3.ld,
    'bad move: the piece waits on its square with the hourglass, then goes back (red cross)', K);
  ok(A.during.h3.pc && A.during.h3.ld && A.later.h2.pc, 'opening card, off-book move: the same', A);
  ok(spin.play.d3.pc && spin.play.d3.ld && !spin.play.after.ld, 'against the engine: the hourglass on your piece while it thinks', spin.play);

  ok(!errs.length, 'no script error in the pages', errs);
  await ctx.close();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
