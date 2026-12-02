// Vérification réelle de la v2.24 (réseau) : les finales essentielles contre la vraie tablebase de Lichess (tablebase.lichess.ovh).
// 1) chaque position de la liste : gagnante (mat / gain) ou nulle (tenir) sur la tablebase, budget suffisant pour un mat parfait ;
// 2) dans la page Analyse : des finales jouées jusqu'au bout — tablebase pour nos coups (ou Stockfish au-delà de 7 pièces),
//    l'adversaire de l'extension en face — avec le verdict et la carte cxEgDrill attendus.
// Usage : node tools/real-v224.js [dossier de l'extension]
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
  // ---- 1) les positions
  for (const x of E.LIST) {
    if (E.pieces(x.fen) > 7) { ok(x.id === 'kp-break', `${x.id} : plus de 7 pièces (Stockfish la joue et la juge)`, E.pieces(x.fen)); continue; }
    const t = await tbq(x.fen), c = E.catOf(t.category), good = (t.moves || []).filter((m) => E.flip(E.catOf(m.category)) === (x.goal === 'hold' ? 'draw' : 'win')).map((m) => m.san);
    ok(c === (x.goal === 'hold' ? 'draw' : 'win'), `${x.id} : ${x.goal === 'hold' ? 'nulle' : 'gagnante'} sur la tablebase, bons coups ${good.join(' ')} sur ${(t.moves || []).length}`, { cat: t.category, dtm: t.dtm });
    if (x.goal === 'mate') ok(Math.ceil(Math.abs(t.dtm) / 2) <= x.moves, `${x.id} : mat parfait en ${Math.ceil(Math.abs(t.dtm) / 2)} coups, budget ${x.moves}`);
    await sleep(300);
  }

  // ---- 2) jouées dans la page
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(400);
  await an.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'CtsTestUser' }, chessWelcomeSeen: true, cxAuto: { on: false } }, r)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  for (let i = 0; i < 40 && !(await an.$('#pg-eg')); i++) await an.waitForTimeout(250);
  const card = await an.evaluate(() => { const c = document.getElementById('pg-eg'); return c && { n: c.querySelectorAll('.egi').length, groups: c.querySelectorAll('.egg').length, go: (c.querySelector('[data-p="eg"]') || {}).textContent }; });
  ok(card && card.n === E.LIST.length && card.groups === 3, 'Progression sans partie : la carte « Finales essentielles » avec ses 11 finales en 3 groupes', card);
  // Stockfish de la page pour nos coups au-delà de 7 pièces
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
  ok(/mat/i.test(r.txt) && /\bok\b/.test(r.cls) && r.n <= 8 && /clean/.test(r.dot), `Mat avec deux tours : mat en ${r.n} coups contre la défense de la tablebase`, r);
  let c = await cardOf('mate-2r'); ok(c && c.b === 1 && c.ok === 1, 'carte cxEgDrill : boîte 1, réussie du premier coup', c);
  await an.screenshot({ path: path.join(OUT, 'real-v224-mate.png') }); await closeTrainer();

  r = await playItem('kp-hold');
  ok(/Tenu/.test(r.txt) && /clean/.test(r.dot) && r.n === 10, `Roi et pion, défendre : tenu ${r.n} coups (tablebase)`, r);
  await closeTrainer();

  r = await playItem('kp-rook', { first: 'd7d8' }); // Rd8 ? perd (seul Rc8 fait nulle)
  ok(/Perdu/.test(r.txt) && /\bko\b/.test(r.cls) && /shown/.test(r.dot), `Pion de la tour, mauvais premier coup (Rd8) : perdu, la tablebase trouve le gain (${r.n} coups)`, r);
  c = await cardOf('kp-rook'); ok(c && c.b === 1 && c.ok === 0 && c.due - Date.now() < 864e5 + 6e4, 'carte : revient demain', c);
  await closeTrainer();

  r = await playItem('kp-win');
  ok(/promu/.test(r.txt) && /clean/.test(r.dot), `Roi et pion, l'opposition : pion promu en ${r.n} coups, jugé gagnant`, r);
  await closeTrainer();

  r = await playItem('kp-break');
  ok(/promu/.test(r.txt) && /clean/.test(r.dot) && r.moves[0] === 'b5b6', `La percée : ${r.moves.slice(0, 3).join(' ')}… pion promu en ${r.n} coups (Stockfish puis tablebase)`, r);
  await closeTrainer();

  r = await playItem('r-philidor');
  ok(/Tenu/.test(r.txt) && /clean/.test(r.dot), `Philidor : tenu ${r.n} coups contre la tablebase + Stockfish`, r);
  await closeTrainer();

  const after = await an.evaluate(() => { const c = document.getElementById('pg-eg'); return { tag: c.querySelector('.tag').textContent, states: [...c.querySelectorAll('.egi')].map((b) => b.className.replace('egi ', '')) }; });
  ok(after.states.filter((s) => s === 'wait').length >= 4 && after.states.filter((s) => s === 'new').length <= 7, 'la carte suit : finales réussies plus tard, ratée demain', after);
  ok(errs.length === 0, 'aucune erreur de page', errs);
  await an.evaluate(() => window.__sf && window.__sf.close());
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
