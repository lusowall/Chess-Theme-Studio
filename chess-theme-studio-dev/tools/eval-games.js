// Analyse les parties du jeu de données avec le Stockfish de l'extension (profondeur 14, dans Edge) et écrit les évaluations, vues des Blancs.
const { launch } = require('../tests/browser'); const path = require('path'), fs = require('fs');
const os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), DEPTH = +process.argv[3] || 14, WORKERS = +process.argv[4] || 3;
const DS = path.join(__dirname, '..', 'fixtures', 'dataset.json'), OUT = path.join(__dirname, '..', 'fixtures', 'evals.json');
(async () => {
  const games = JSON.parse(fs.readFileSync(DS, 'utf8'));
  const done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cts-'));
  const ctx = await launch(EXT, { width: 1200, height: 800 });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const p = await ctx.newPage(); await p.goto(`chrome-extension://${id}/review/review.html?demo=1`); await p.waitForTimeout(800);
  await p.evaluate(async ({ WORKERS }) => {
    const mk = () => new Promise((res, rej) => {
      const w = new Worker(chrome.runtime.getURL('analyse/vendor/stockfish-19-lite-single.js')); let waiter = null, last = null;
      w.onerror = (e) => rej(new Error(e.message || 'worker'));
      w.onmessage = (e) => { const l = String(e.data); if (l.startsWith('info') && / score /.test(l) && !/lowerbound|upperbound/.test(l)) { const s = /score (cp|mate) (-?\d+)/.exec(l); if (s) last = s; } if (waiter && waiter.re.test(l)) { const f = waiter; waiter = null; f.res(l); } };
      const wait = (re) => new Promise((r) => { waiter = { re, res: r }; });
      const go = async () => { let q = wait(/^uciok/); w.postMessage('uci'); await q; w.postMessage('setoption name Threads value 1'); w.postMessage('setoption name Hash value 32'); q = wait(/^readyok/); w.postMessage('isready'); await q; res({ async ev(fen, depth) { last = null; const q2 = wait(/^bestmove/); w.postMessage('position fen ' + fen); w.postMessage('go depth ' + depth); await q2; const f = fen.split(' ')[1] === 'b' ? -1 : 1; if (!last) return { cp: 0 }; return last[1] === 'cp' ? { cp: f * +last[2] } : { mate: f * +last[2] }; } }); };
      go();
    });
    window.__pool = []; for (let i = 0; i < WORKERS; i++) window.__pool.push(await mk());
    window.__evalGame = async (sans, depth) => {
      const C = globalThis.ChessLib.Chess, c = new C(), fens = [c.fen()]; for (const s of sans) { c.move(s); fens.push(c.fen()); }
      const out = new Array(fens.length); let next = 0;
      await Promise.all(window.__pool.map(async (w) => { while (next < fens.length) { const i = next++; const g = new C(fens[i]); out[i] = g.isCheckmate() ? { mate: g.turn() === 'w' ? -1 : 1, terminal: true } : g.isDraw() ? { cp: 0, terminal: true } : await w.ev(fens[i], depth); } }));
      return out;
    };
  }, { WORKERS });
  const t0 = Date.now(); let k = 0;
  for (const g of games) {
    k++; if (done[g.url]) continue;
    try { done[g.url] = await p.evaluate(({ sans, depth }) => window.__evalGame(sans, depth), { sans: g.sans, depth: DEPTH }); } catch (e) { console.log('échec', g.url, String(e).slice(0, 120)); continue; }
    fs.writeFileSync(OUT, JSON.stringify(done));
    console.log(`${k}/${games.length} ${g.url.split('/').pop()} ${g.n} coups, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  await ctx.close();
  console.log('terminé', Object.keys(done).length, 'parties');
})().catch((e) => { console.error(String(e).slice(0, 600)); process.exit(1); });
