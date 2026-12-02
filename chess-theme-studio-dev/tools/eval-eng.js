// Pour chaque position des 36 parties du jeu de données : les 2 meilleures lignes ET le coup joué, dans la même recherche
// (go depth N, puis searchmoves si le coup joué n'est pas dans les 2 lignes), avec le Stockfish de l'extension dans Edge.
// Sortie : fixtures/eng<profondeur>.json = { url: [ { lines: [{ uci, cp, mate }], played: { uci, cp, mate } } , ... ] } (vu des Blancs)
const { launch } = require('../tests/browser'); const path = require('path'), fs = require('fs'), os = require('os');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), DEPTH = +process.argv[3] || 14;
const WORKERS = +process.argv[4] || 6, DS = path.join(__dirname, '..', 'fixtures', 'dataset.json'), OUT = path.join(__dirname, '..', 'fixtures', `eng${DEPTH}.json`);
(async () => {
  const games = JSON.parse(fs.readFileSync(DS, 'utf8')), done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const ctx = await launch(EXT);
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }); const id = new URL(sw.url()).host;
  const p = await ctx.newPage(); await p.goto(`chrome-extension://${id}/review/review.html?demo=1`); await p.waitForTimeout(800);
  await p.evaluate(async (W) => {
    const mk = () => new Promise((res) => {
      const w = new Worker(chrome.runtime.getURL('analyse/vendor/stockfish-19-lite-single.js')); let waiter = null, lines = {};
      w.onmessage = (e) => {
        const l = String(e.data);
        if (l.startsWith('info') && / score /.test(l) && / pv /.test(l) && !/lowerbound|upperbound/.test(l)) { const mp = /multipv (\d+)/.exec(l), sc = /score (cp|mate) (-?\d+)/.exec(l), pv = / pv (\S+)/.exec(l); if (sc && pv) lines[mp ? +mp[1] : 1] = { cp: sc[1] === 'cp' ? +sc[2] : null, mate: sc[1] === 'mate' ? +sc[2] : null, uci: pv[1] }; }
        if (waiter && waiter.re.test(l)) { const f = waiter; waiter = null; f.res(l); }
      };
      const wait = (re) => new Promise((r) => { waiter = { re, res: r }; });
      let mpv = 0;
      const go = async (fen, depth, k, only) => {
        if (k !== mpv) { mpv = k; w.postMessage('setoption name MultiPV value ' + k); }
        lines = {}; const q = wait(/^bestmove/); w.postMessage('position fen ' + fen); w.postMessage('go depth ' + depth + (only ? ' searchmoves ' + only : '')); await q;
        const f = fen.split(' ')[1] === 'b' ? -1 : 1;
        return Object.keys(lines).map(Number).sort((a, b) => a - b).map((i) => ({ uci: lines[i].uci, cp: lines[i].cp == null ? null : f * lines[i].cp, mate: lines[i].mate == null ? null : f * lines[i].mate }));
      };
      (async () => { let q = wait(/^uciok/); w.postMessage('uci'); await q; w.postMessage('setoption name Threads value 1'); w.postMessage('setoption name Hash value 32'); q = wait(/^readyok/); w.postMessage('isready'); await q; res({ go }); })();
    });
    window.__pool = []; for (let i = 0; i < W; i++) window.__pool.push(await mk());
    window.__engGame = async (sans, depth) => {
      const C = globalThis.ChessLib.Chess, c = new C(), fens = [c.fen()], ucis = [];
      for (const s of sans) { const m = c.move(s); ucis.push(m.from + m.to + (m.promotion || '')); fens.push(c.fen()); }
      const out = new Array(sans.length); let next = 0;
      await Promise.all(window.__pool.map(async (e) => {
        while (next < sans.length) {
          const i = next++, lines = await e.go(fens[i], depth, 2);
          let played = lines.find((l) => l.uci === ucis[i]);
          if (!played) { const r = await e.go(fens[i], depth, 1, ucis[i]); played = r[0] ? Object.assign({}, r[0], { uci: ucis[i] }) : null; }
          out[i] = { lines, played };
        }
      }));
      return out;
    };
  }, WORKERS);
  const t0 = Date.now(); let k = 0;
  for (const g of games) {
    k++; if (done[g.url]) continue;
    try { done[g.url] = await p.evaluate(({ sans, depth }) => window.__engGame(sans, depth), { sans: g.sans, depth: DEPTH }); } catch (e) { console.log('échec', g.url, String(e).slice(0, 120)); continue; }
    fs.writeFileSync(OUT, JSON.stringify(done));
    console.log(`${k}/${games.length} ${g.url.split('/').pop()} ${g.n} coups, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  await ctx.close();
  console.log('terminé', Object.keys(done).length, 'parties ->', path.basename(OUT));
})().catch((e) => { console.error(String(e).slice(0, 600)); process.exit(1); });
