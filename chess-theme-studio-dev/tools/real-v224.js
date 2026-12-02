// Real check of v2.24 (network): the essential endgames against Lichess's real tablebase (tablebase.lichess.ovh).
// 1) each position of the list: winning (mate / win) or drawn (hold) on the tablebase, enough budget for a perfect mate;
// 2) in the Analysis page: endgames played to the end — tablebase for our moves (or Stockfish beyond 7 pieces),
//    the extension's opponent across the board — with the expected verdict and cxEgDrill card.
// Usage: node tools/real-v224.js [extension folder]
const { launch } = require('../tests/browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const E = require(path.join(EXT, 'analyse', 'endgames.js'));
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tbq(fen) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch('https://tablebase.lichess.ovh/standard?fen=' + encodeURIComponent(fen));
    if (r.status === 429) { await sleep(1500); continue; }
    return r.json();
  }
  throw new Error('tablebase 429');
}

(async () => {
  // ---- 1) the positions
  for (const x of E.LIST) {
    if (E.pieces(x.fen) > 7) { ok(x.id === 'kp-break', `${x.id}: more than 7 pieces (Stockfish plays and judges it)`, E.pieces(x.fen)); continue; }
    const t = await tbq(x.fen), c = E.catOf(t.category), good = (t.moves || []).filter((m) => E.flip(E.catOf(m.category)) === (x.goal === 'hold' ? 'draw' : 'win')).map((m) => m.san);
    ok(c === (x.goal === 'hold' ? 'draw' : 'win'), `${x.id}: ${x.goal === 'hold' ? 'drawn' : 'winning'} on the tablebase, good moves ${good.join(' ')} out of ${(t.moves || []).length}`, { cat: t.category, dtm: t.dtm });
    if (x.goal === 'mate') ok(Math.ceil(Math.abs(t.dtm) / 2) <= x.moves, `${x.id}: perfect mate in ${Math.ceil(Math.abs(t.dtm) / 2)} moves, budget ${x.moves}`);
    await sleep(300);
  }

  // ---- 2) played in the page
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(400);
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'CtsTestUser' }, chessWelcomeSeen: true, cxAuto: { on: false } }, r)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  for (let i = 0; i < 40 && !(await an.$('#pg-eg')); i++) await an.waitForTimeout(250);
  const card = await an.evaluate(() => { const c = document.getElementById('pg-eg'); return c && { n: c.querySelectorAll('.egi').length, groups: c.querySelectorAll('.egg').length, go: (c.querySelector('[data-p="eg"]') || {}).textContent }; });
  ok(card && card.n === E.LIST.length && card.groups === 3, 'Progress without games: the "Essential endgames" card with its 11 endgames in 3 groups', card);
  // the page's Stockfish for our moves beyond 7 pieces
  await an.evaluate(() => { window.__sf = CX.Engine(); return window.__sf.init(); });
  const sfBest = (fen) => an.evaluate(async (f) => (await window.__sf.analyse(f, 18, 1))[0].uci, fen);

  async function playItem(eid, opts) {
    opts = opts || {};
    await an.evaluate((x) => document.querySelector(`#pg-eg [data-p="eg1"][data-id="eg:${x}"]`).click(), eid);
    for (let i = 0; i < 20 && !(await an.$('#trainer:not([hidden]) .trn-board[data-fen]')); i++) await an.waitForTimeout(200);
    const color = E.byId(eid).fen.split(' ')[1]; let n = 0, moves = [];
    for (let guard = 0; guard < 400; guard++) {
      const s = await an.evaluate(() => { const b = document.querySelector('#trainer .trn-board'), m = b && b.querySelector('.cxb-msg'); return { fen: b && b.dataset.fen, busy: !!(b && b.querySelector('.cxb.busy')), cls: m ? m.className : '', txt: m ? m.textContent.trim() : '' }; });
      if (/\b(ok|ko)\b/.test(s.cls)) { const dot = await an.evaluate(() => (document.querySelector('#trainer .tdot.on') || {}).className); return Object.assign(s, { n, moves, dot }); }
      if (s.busy || !s.fen || s.fen.split(' ')[1] !== color) { await an.waitForTimeout(150); continue; }
      let uci;
      if (opts.first && n === 0) uci = opts.first;
      else if (E.pieces(s.fen) > 7) uci = await sfBest(s.fen);
      else { const t = await tbq(s.fen); uci = t.moves[0].uci; }
      moves.push(uci); n++;
      await an.evaluate((u) => { const q = (sq) => document.querySelector(`#trainer .trn-board .sq[data-s="${sq}"]`); q(u.slice(0, 2)).click(); q(u.slice(2, 4)).click(); }, uci);
      await an.waitForTimeout(120);
    }
    return { timeout: true, n, moves };
  }
  const closeTrainer = async () => { await an.evaluate(() => { const c = document.querySelector('#trainer [data-t="close"]'); if (c) c.click(); }); await an.waitForTimeout(400); };
  const cardOf = (eid) => an.evaluate((x) => new Promise((r) => chrome.storage.local.get('cxEgDrill', (o) => r((o.cxEgDrill || {})['eg:' + x] || null))), eid);

  let r = await playItem('mate-2r');
  ok(/mat/i.test(r.txt) && /\bok\b/.test(r.cls) && r.n <= 8 && /clean/.test(r.dot), `Mate with two rooks: mate in ${r.n} moves against the tablebase's defence`, r);
  let c = await cardOf('mate-2r'); ok(c && c.b === 1 && c.ok === 1, 'cxEgDrill card: box 1, solved on the first try', c);
  await an.screenshot({ path: path.join(OUT, 'real-v224-mate.png') }); await closeTrainer();

  r = await playItem('kp-hold');
  ok(/Tenu/.test(r.txt) && /clean/.test(r.dot) && r.n === 10, `King and pawn, defend: held ${r.n} moves (tablebase)`, r);
  await closeTrainer();

  r = await playItem('kp-rook', { first: 'd7d8' }); // Kd8? loses (only Kc8 draws)
  ok(/Perdu/.test(r.txt) && /\bko\b/.test(r.cls) && /shown/.test(r.dot), `Rook pawn, bad first move (Kd8): lost, the tablebase finds the win (${r.n} moves)`, r);
  c = await cardOf('kp-rook'); ok(c && c.b === 1 && c.ok === 0 && c.due - Date.now() < 864e5 + 6e4, 'card: comes back tomorrow', c);
  await closeTrainer();

  r = await playItem('kp-win');
  ok(/promu/.test(r.txt) && /clean/.test(r.dot), `King and pawn, the opposition: pawn promoted in ${r.n} moves, judged winning`, r);
  await closeTrainer();

  r = await playItem('kp-break');
  ok(/promu/.test(r.txt) && /clean/.test(r.dot) && r.moves[0] === 'b5b6', `The breakthrough: ${r.moves.slice(0, 3).join(' ')}… pawn promoted in ${r.n} moves (Stockfish then tablebase)`, r);
  await closeTrainer();

  r = await playItem('r-philidor');
  ok(/Tenu/.test(r.txt) && /clean/.test(r.dot), `Philidor: held ${r.n} moves against the tablebase + Stockfish`, r);
  await closeTrainer();

  const after = await an.evaluate(() => { const c = document.getElementById('pg-eg'); return { tag: c.querySelector('.tag').textContent, states: [...c.querySelectorAll('.egi')].map((b) => b.className.replace('egi ', '')) }; });
  ok(after.states.filter((s) => s === 'wait').length >= 4 && after.states.filter((s) => s === 'new').length <= 7, 'the card follows: endgames solved later, failed tomorrow', after);
  ok(errs.length === 0, 'no page error', errs);
  await an.evaluate(() => window.__sf && window.__sf.close());
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
