// Review page on your real game (real Lichess evaluations), several screen sizes.
const { chromium } = require('playwright'); const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out'), TAG = path.join(OUT, 'review');
fs.mkdirSync(OUT, { recursive: true });
const CC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.chesscom.json'), 'utf8'));
const short = (s, n = 300) => String(s).replace(/\s+/g, ' ').slice(0, n);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cts-'));
  const ctx = await launch(EXT, { width: 1488, height: 812 });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const o = await ctx.newPage(); await o.goto(`chrome-extension://${id}/options/options.html`); await o.waitForTimeout(500);
  await o.evaluate(() => new Promise((r) => chrome.storage.local.get('chessAnalysisProfile', (x) => chrome.storage.local.set({ chessAnalysisProfile: Object.assign({}, x.chessAnalysisProfile, { uiLang: 'fr' }), chessWelcomeSeen: true }, r))));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(short(e.message))); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + short(m.text())); });
  const t0 = Date.now();
  await p.goto(`chrome-extension://${id}/review/review.html?id=UgIXtZYh&o=w&wn=LusoWall&wr=794&bn=ali8-10&br=747`);
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn)) return true; await p.waitForTimeout(250); } return false; };
  console.log('summary displayed:', await until(() => !document.getElementById('summaryPane').hidden, 20000), Date.now() - t0, 'ms');
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${TAG}-bilan.png` });
  // scrolling: 40 next moves with the keyboard, 20 with the button
  await p.mouse.move(5, 5);
  const m0 = await p.evaluate(() => ({ win: window.scrollY, doc: document.documentElement.scrollHeight, view: innerHeight, tab: document.querySelector('.tabb.on').dataset.tab }));
  let maxY = 0, scrolled = 0, prevS = 0;
  for (let i = 0; i < 40; i++) { await p.keyboard.press('ArrowRight'); const s = await p.evaluate(() => [window.scrollY, document.getElementById('panes').scrollTop]); maxY = Math.max(maxY, s[0]); if (s[1] !== prevS) scrolled++; prevS = s[1]; }
  for (let i = 0; i < 20; i++) { await p.click('#c-next'); const s = await p.evaluate(() => [window.scrollY, document.getElementById('panes').scrollTop]); maxY = Math.max(maxY, s[0]); }
  const vis = await p.evaluate(() => { const on = document.querySelector('#movelist .mv.on'), r = on.getBoundingClientRect(), b = document.getElementById('panes').getBoundingClientRect(), bd = document.getElementById('board').getBoundingClientRect(); return { cur: on.dataset.p, moveVisible: r.top >= b.top && r.bottom <= b.bottom, boardTop: bd.top | 0, boardBottom: bd.bottom | 0, view: innerHeight, tab: document.querySelector('.tabb.on').dataset.tab }; });
  console.log('before', JSON.stringify(m0), ' | page moved at most by', maxY, 'px | panel scrolled', scrolled, 'times |', JSON.stringify(vis));
  await p.screenshot({ path: `${TAG}-moves.png` });
  // local engine: waiting for the end
  const eng = await until(() => /coups clés vérifiés à \d+$/.test(document.getElementById('engStatus').textContent), 200000);
  console.log('local engine finished:', eng, Math.round((Date.now() - t0) / 1000), 's |', await p.evaluate(() => document.getElementById('engStatus').textContent));
  await p.click('.tabb[data-tab="summary"]'); await p.waitForTimeout(400);
  const sum = await p.evaluate(() => [...document.querySelectorAll('#summary .rw')].map((r) => { const k = r.children; return `${k[0].textContent}:${k[1].textContent}/${k[3].textContent}`; }).join(' ') + ' | accuracy ' + [...document.querySelectorAll('#summary .accv')].map((v) => v.textContent).join('/'));
  console.log('final review :', sum);
  console.log('chess.com    : Brilliant:0/0 Great:1/2 Book:3/2 Best:11/7 Excellent:9/6 Good:0/3 Inaccuracy:3/2 Mistake:2/9 Miss:8/2 Blunder:1/4 | accuracy 51.9/46.1');
  const cls = await p.evaluate(() => [...document.querySelectorAll('#movelist .mv')].length);
  await p.screenshot({ path: `${TAG}-final.png` });
  for (const [w, h, name] of [[1920, 1080, 'fhd'], [1280, 680, 'small'], [1366, 600, 'short'], [420, 800, 'phone']]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350);
    const r = await p.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), bd = q('#board'), ct = q('.controls'), pn = q('#panes'), de = document.documentElement; return { board: [bd.left | 0, bd.top | 0, bd.width | 0, bd.height | 0], ctrlBottom: ct.bottom | 0, panes: [pn.width | 0, pn.height | 0], view: [innerWidth, innerHeight], docH: de.scrollHeight, docW: de.scrollWidth }; });
    console.log(name.padEnd(6), JSON.stringify(r));
    await p.screenshot({ path: `${TAG}-${name}.png` });
  }
  console.log('errors:', errs.length ? errs : 'none');
  await ctx.close();
})().catch((e) => { console.error(short(e, 900)); process.exit(1); });
