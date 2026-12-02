/* Stockfish dans un Worker (pages de l'extension), partagé par la revue et l'analyse de parties : le même calcul partout.
   Pour une position : les 2 meilleures lignes, et le coup joué dans la même recherche (searchmoves s'il n'est pas dans les 2 lignes).
   La perte d'un coup se lit donc directement (meilleur coup − coup joué), à une seule profondeur. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const URL = () => root.chrome.runtime.getURL('analyse/vendor/stockfish-19-lite-single.js');

  CX.Engine = function () {
    const w = new Worker(URL());
    let waiter = null, lines = {}, mpv = 1, strength = 's20';
    const send = (s) => w.postMessage(s);
    const wait = (re) => new Promise((res) => { waiter = { re, res }; });
    w.onmessage = (e) => {
      const l = String(e.data);
      if (l.startsWith('info') && / score /.test(l) && / pv /.test(l) && !/lowerbound|upperbound/.test(l)) {
        const mp = /multipv (\d+)/.exec(l), sc = /score (cp|mate) (-?\d+)/.exec(l), pv = / pv (.+)$/.exec(l);
        if (sc && pv) { const ucis = pv[1].trim().split(/\s+/).slice(0, 10); lines[mp ? +mp[1] : 1] = { cp: sc[1] === 'cp' ? +sc[2] : null, mate: sc[1] === 'mate' ? +sc[2] : null, uci: ucis[0], pv: ucis }; }
      }
      if (waiter && waiter.re.test(l)) { const f = waiter; waiter = null; f.res(l); }
    };
    return {
      async init() {
        const bad = new Promise((_, rej) => { w.onerror = (e) => rej(new Error(e.message || 'worker')); });
        await Promise.race([(async () => { let p = wait(/^uciok/); send('uci'); await p; send('setoption name Threads value 1'); send('setoption name Hash value 32'); p = wait(/^readyok/); send('isready'); await p; })(), bad, sleep(20000).then(() => { throw new Error('timeout'); })]);
      },
      /* lignes triées, évaluations vues des Blancs : [{ cp|mate, uci, pv }] ; only = n'examiner que ce coup (searchmoves) */
      async analyse(fen, depth, k, only) {
        if (k !== mpv) { mpv = k; send('setoption name MultiPV value ' + k); }
        lines = {}; const p = wait(/^bestmove/); send('position fen ' + fen); send('go depth ' + depth + (only ? ' searchmoves ' + only : '')); await p;
        const f = fen.split(' ')[1] === 'b' ? -1 : 1;
        return Object.keys(lines).map(Number).sort((a, b) => a - b).map((i) => ({ cp: lines[i].cp == null ? null : f * lines[i].cp, mate: lines[i].mate == null ? null : f * lines[i].mate, uci: lines[i].uci, pv: lines[i].pv }));
      },
      /* jouer contre toi : le coup du moteur à un niveau donné. lvl : { elo } (UCI_Elo, 1320 à 3190) ou { skill } (Skill Level 0 à 20),
         avec { depth } ou { movetime } (ms). Un moteur à part : ses réglages de force ne touchent pas les calculs de la revue. */
      async play(fen, lvl) {
        const want = lvl.elo ? 'e' + lvl.elo : 's' + (lvl.skill == null ? 20 : lvl.skill);
        if (want !== strength) {
          strength = want;
          if (lvl.elo) { send('setoption name UCI_LimitStrength value true'); send('setoption name UCI_Elo value ' + lvl.elo); }
          else { send('setoption name UCI_LimitStrength value false'); send('setoption name Skill Level value ' + (lvl.skill == null ? 20 : lvl.skill)); }
        }
        if (mpv !== 1) { mpv = 1; send('setoption name MultiPV value 1'); }
        lines = {}; const p = wait(/^bestmove/); send('position fen ' + fen); send('go ' + (lvl.movetime ? 'movetime ' + lvl.movetime : 'depth ' + (lvl.depth || 10)));
        const m = /^bestmove (\S+)/.exec(await p); return m && m[1] !== '(none)' ? m[1] : null;
      },
      close() { w.terminate(); }
    };
  };
  const evOf = (l) => (l.mate != null ? { mate: l.mate } : { cp: l.cp });
  /* lignes vues du camp au trait (ep : points attendus, via CXReview.ep) avec l'évaluation vue des Blancs */
  CX.linesFor = (lines, color) => lines.map((l) => ({ uci: l.uci, ep: root.CXReview.ep(evOf(l), color), cp: l.cp, mate: l.mate, pv: l.pv }));
  CX.evalOfLine = (l) => (l.mate != null ? { mate: l.mate } : { cp: l.cp || 0 });
  /* jouer contre le moteur (revue, cartes « convertir / tenir ») : niveaux approximatifs, Skill Level en dessous de 1320, UCI_Elo au-dessus ;
     e = 0 : sa pleine force. Le niveau choisi est gardé (cxVsLevel, stockage des pages) ; sinon le plus proche de ton classement. */
  CX.VS_LEVELS = [{ e: 800, skill: 0, depth: 1 }, { e: 1000, skill: 3, depth: 2 }, { e: 1200, skill: 6, depth: 4 }, { e: 1400, elo: 1400, movetime: 400 }, { e: 1600, elo: 1600, movetime: 400 },
    { e: 1800, elo: 1800, movetime: 500 }, { e: 2000, elo: 2000, movetime: 500 }, { e: 2300, elo: 2300, movetime: 600 }, { e: 0, skill: 20, movetime: 1000 }];
  CX.vsLevelFor = (rating) => { const r = rating || 1200; let k = 0; CX.VS_LEVELS.forEach((x, i) => { if (x.e && Math.abs(x.e - r) < Math.abs(CX.VS_LEVELS[k].e - r)) k = i; }); return k; };
  CX.vsLevel = (rating) => { let v = null; try { v = root.localStorage.getItem('cxVsLevel'); } catch (e) { v = null; } return v != null && CX.VS_LEVELS[+v] ? +v : CX.vsLevelFor(rating); };
  CX.workerCount = () => Math.max(1, Math.min(6, Math.floor((root.navigator.hardwareConcurrency || 4) / 2))); // la moitié des cœurs, 6 au plus

  /* plusieurs moteurs, gardés d'une partie à l'autre (analyse de plusieurs parties) */
  CX.EnginePool = function (n) {
    const pool = [];
    return {
      async init() { for (let i = 0; i < (n || CX.workerCount()); i++) { const e = CX.Engine(); pool.push(e); await e.init(); } },
      /* une partie : fens (n+1 positions) et ucis (n coups) -> { evals[n+1], eng{ i: { depth, lines, played } } } ; même calcul que la revue */
      async analyseGame(fens, ucis, depth, onPos, cancelled) {
        const N = fens.length, evals = Array.from({ length: N }, () => ({ cp: 0 })), eng = {};
        let next = 0, done = 0;
        await Promise.all(pool.map(async (e) => {
          while (next < N && !(cancelled && cancelled())) {
            const i = next++, fen = fens[i], color = fen.split(' ')[1], lines = CX.linesFor(await e.analyse(fen, depth, 2), color);
            if (lines[0]) evals[i] = CX.evalOfLine(lines[0]);
            const uci = ucis[i];
            if (uci && lines.length) {
              let pl = lines.find((x) => x.uci === uci);
              if (!pl) { const r = CX.linesFor(await e.analyse(fen, depth, 1, uci), color)[0]; pl = r ? Object.assign({}, r, { uci }) : null; }
              eng[i] = { depth, lines, played: pl ? { uci, ep: pl.ep, cp: pl.cp == null ? null : pl.cp, mate: pl.mate == null ? null : pl.mate } : null };
            }
            if (onPos) onPos(++done, N);
          }
        }));
        return { evals, eng };
      },
      close() { pool.forEach((e) => e.close()); pool.length = 0; }
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
