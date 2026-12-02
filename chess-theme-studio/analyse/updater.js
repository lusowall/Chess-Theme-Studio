/* Mise à jour de l'historique : lire tes dernières parties (API publiques de chess.com et Lichess), puis analyser celles qui manquent
   (ou qui ont été analysées moins profond) et les ranger dans l'historique (shared/library.js). Utilisé par l'onglet « Analyse de parties »
   (avec sa barre de progression) et par l'analyse automatique (document hors écran, offscreen/offscreen.js).
   Même calcul que la revue (shared/engine.js) : pour chaque position, les 2 meilleurs coups et le coup joué dans la même recherche ;
   puis les coups qui comptent, 4 coups plus profond. Dépend de CXA (lib/core.js), CXReview (review/classify.js), CX.Lib, CX.EnginePool. */
(function (root) {
  'use strict';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const TC_KEYS = ['bullet', 'blitz', 'rapid', 'long'];
  const LI_PERF = { bullet: 'ultraBullet,bullet', blitz: 'blitz', rapid: 'rapid', long: 'classical,correspondence' };
  const KEY_CLS = ['inaccuracy', 'mistake', 'miss', 'blunder', 'brilliant', 'superBrilliant', 'great'];
  const A = () => root.CXA, R = () => root.CXReview, LIB = () => root.CX.Lib;

  /* ---------------- réseau */
  async function fetchRetry(url, opts, tries) {
    tries = tries || 3;
    for (let i = 0; i < tries; i++) {
      const r = await fetch(url, opts);
      if (r.status === 429 && i < tries - 1) { await sleep(2500 * (i + 1)); continue; }
      return r;
    }
  }
  async function fetchJson(url, opts) {
    const r = await fetchRetry(url, opts);
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  /* pendule et fin au temps d'une partie : clk (temps restant après chaque demi-coup), tcs (« 180+2 »), flag ('me' | 'opp') */
  function withClock(n, raw) {
    if (!n) return n;
    if (n.source === 'lichess') {
      n.clk = Array.isArray(raw.clocks) ? raw.clocks.map((c) => c / 100) : null; // un temps par demi-coup (+ celui de la fin)
      n.tcs = raw.clock && raw.clock.initial > 0 ? raw.clock.initial + '+' + (raw.clock.increment || 0) : null;
      n.flag = raw.status === 'outoftime' ? (n.result === 'l' ? 'me' : n.result === 'w' ? 'opp' : null) : null;
    } else {
      const mine = n.color === 'w' ? raw.white : raw.black, theirs = n.color === 'w' ? raw.black : raw.white;
      n.clk = LIB().clocksOf(raw.pgn); n.tcs = raw.time_control || null;
      n.flag = mine && mine.result === 'timeout' ? 'me' : theirs && theirs.result === 'timeout' ? 'opp' : null;
    }
    return n;
  }
  /* tes dernières parties terminées (les plus récentes d'abord). opts : { tc: [cadences] | null, clocks, msg(clé, params) (textes d'erreur) } */
  async function loadGames(platform, user, max, opts, onProgress) {
    opts = opts || {};
    const out = [], tc = opts.tc || null, msg = opts.msg || ((k, p) => k + (p && p.m ? ' ' + p.m : ''));
    if (platform === 'lichess') {
      const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&opening=true&moves=true${opts.clocks === false ? '' : '&clocks=true'}&finished=true${tc ? '&perfType=' + tc.map((k) => LI_PERF[k]).join(',') : ''}`;
      // Lichess ne donne plus les parties d'un joueur sans compte (404 constaté le 04/11/2026, même pour un joueur qui existe) : la session
      // de lichess.org est envoyée ; sans elle, on dit de se connecter plutôt que « pseudo introuvable »
      const r = await fetchRetry(url, { headers: { Accept: 'application/x-ndjson' }, credentials: 'include' });
      if (r.status === 404) { let exists = false; try { exists = (await fetch('https://lichess.org/api/user/' + encodeURIComponent(user))).ok; } catch (e) { exists = false; } throw new Error(msg(exists ? 'eLiLogin' : 'eNotFound')); }
      if (!r.ok) throw new Error(msg('eHttp', { m: r.status }));
      (await r.text()).split('\n').forEach((l) => { if (!l.trim()) return; try { const raw = JSON.parse(l), g = withClock(A().normLichess(raw, user), raw); if (g && (!tc || tc.includes(g.timeClass))) out.push(g); } catch (e) { /* ligne invalide */ } });
      return out;
    }
    let arch;
    try { arch = (await fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`)).archives || []; }
    catch (e) { throw new Error(e.status === 404 ? msg('eNotFound') : msg('eHttp', { m: e.message })); }
    for (let i = arch.length - 1, scanned = 0; i >= 0 && out.length < max && scanned < 400; i--, scanned++) {
      if (onProgress) onProgress(out.length, max);
      let month;
      try { month = await fetchJson(arch[i]); } catch (e) { continue; }
      (month.games || []).slice().reverse().forEach((g) => { if (out.length >= max) return; const n = A().normChessCom(g, user); if (n && (!tc || tc.includes(n.timeClass))) out.push(opts.clocks === false ? n : withClock(n, g)); });
    }
    return out;
  }
  /* cadences choisies : null = toutes ; sinon une liste parmi bullet / blitz / rapid / long */
  const tcFilter = (list) => { const t = (list || TC_KEYS).filter((k) => TC_KEYS.includes(k)); return !t.length || t.length === TC_KEYS.length ? null : t; };

  /* ---------------- une partie */
  const libKeyOf = (g, mh) => (g.source === 'chesscom' ? (LIB().ccOf(g.url) ? 'cc:' + LIB().ccOf(g.url) : 'mv:' + mh) : 'li:' + g.id);
  /* ce que l'API dit de la partie : cadence, vainqueur, date, joueurs, pendule (complète aussi les parties déjà dans l'historique) */
  const gameMeta = (g) => ({ tc: LIB().tcOf(g.timeClass), winner: g.result === 'd' ? null : (g.result === 'w') === (g.color === 'w') ? 'white' : 'black', status: g.result === 'd' ? 'draw' : '', at: g.t || null, players: g.players || null, tcs: g.tcs || null, flag: g.flag || null });
  const clockOf = (g, rp) => (g.clk && g.clk.length >= rp.sans.length ? g.clk.slice(0, rp.sans.length) : null); // un temps par demi-coup, sinon rien
  function fillMissing(e, m) {
    const p = {};
    if (!e.tc && m.tc) p.tc = m.tc;
    if (!e.winner && !e.status && (m.winner || m.status)) { p.winner = m.winner; p.status = m.status; }
    if (!e.players && m.players) p.players = m.players;
    if (!e.tcs && m.tcs) p.tcs = m.tcs;
    if (e.flag == null && m.flag) p.flag = m.flag;
    return Object.keys(p).length ? p : null;
  }
  /* analyse d'une partie : { input, res, op } ou null si annulée. step(clé, p, q, profondeur) : où on en est */
  async function analyseOne(pool, g, rp, D, o) {
    const op = g.eco ? R().openingOf(g.eco) : null, cfg = { superBrilliant: !!o.superOn, mateMax: 12 }, cancelled = o.cancelled || (() => false);
    const a = await pool.analyseGame(rp.fens, rp.ucis, D, (p, q) => o.step && o.step('upPos', p, q, D), cancelled);
    if (cancelled()) return null;
    const input = { sans: rp.sans, evals: a.evals, bestUcis: null, bookPly: op ? Math.min(op.ply, rp.sans.length) : Math.min(g.bookPly || 0, rp.sans.length), bookExact: !!op, eng: a.eng, local: true, depth: D };
    let res = R().classify(input, cfg);
    const DV = Math.min(20, D + 4), key = res.moves.filter((m) => KEY_CLS.includes(m.cls)).map((m) => m.ply);
    if (key.length) {
      const v = await pool.analyseGame(key.map((i) => rp.fens[i]), key.map((i) => rp.ucis[i]), DV, (p, q) => o.step && o.step('upVerif', p, q, DV), cancelled);
      if (cancelled()) return null;
      key.forEach((i, j) => { if (v.eng[j]) { input.eng[i] = v.eng[j]; input.evals[i] = v.evals[j]; } });
      res = R().classify(input, cfg);
    }
    return { input, res, op };
  }
  /* ce que la mise à jour fera de ces parties : reprises, nouvelles, refaites plus profond, et combien de positions à calculer */
  async function planOf(games, D) {
    const idx = await LIB().list(), out = { total: games.length, kept: 0, added: 0, redo: 0, skipped: 0, positions: 0, from: [] };
    games.forEach((g) => {
      const rp = A().replay(g); if (!rp) { out.skipped++; return; }
      const mh = LIB().hash(rp.sans), cc = g.source === 'chesscom' ? LIB().ccOf(g.url) : null, key = libKeyOf(g, mh);
      const known = (cc && idx.find((e) => e.cc === cc)) || idx.find((e) => e.key === key) || idx.find((e) => e.mh === mh);
      if (known && (known.depth || 0) >= D) { out.kept++; return; }
      if (known) { out.redo++; out.from.push(known.depth || 0); } else out.added++;
      out.positions += rp.fens.length;
    });
    return out;
  }
  /* la mise à jour : games (les plus récentes d'abord), profondeur D. o : { pool (CX.EnginePool, fermé ici), superOn, onlyNew (ne refait pas
     plus profond une partie déjà là), cancelled(), onGame(i, n, g), step(clé, p, q, d), tick(rapide) } -> { added, redone, kept, skipped, total, engMs, positions } */
  async function run(games, D, o) {
    const L = LIB(), out = { added: 0, redone: 0, kept: 0, skipped: 0, total: games.length, engMs: 0, positions: 0, keys: [] }, cancelled = o.cancelled || (() => false), pool = o.pool;
    let ready = false;
    try {
      for (let i = 0; i < games.length && !cancelled(); i++) {
        const g = games[i]; if (o.onGame) o.onGame(i, games.length, g);
        const rp = A().replay(g);
        if (!rp) { out.skipped++; if (o.tick) o.tick(true); continue; }
        const mh = L.hash(rp.sans), cc = g.source === 'chesscom' ? L.ccOf(g.url) : null, key = libKeyOf(g, mh), info = gameMeta(g), clk = clockOf(g, rp);
        const known = await L.find({ cc, key, mh });
        if (known && ((known.depth || 0) >= D || o.onlyNew)) { // déjà analysée assez profond : reprise telle quelle (on complète seulement ce qui manque, la pendule comprise)
          const p = fillMissing(known, info) || {};
          if (clk && !known.hasClk && await L.patchData(known.key, { clk })) p.hasClk = true;
          if (Object.keys(p).length) await L.update(known.key, p);
          out.kept++; if (o.tick) o.tick(true); continue;
        }
        if (!ready) { if (o.step) o.step('stEngine'); await pool.init(); ready = true; }
        const t0 = Date.now(), r = await analyseOne(pool, g, rp, D, o);
        if (!r) break;
        out.engMs += Date.now() - t0; out.positions += rp.fens.length;
        const op = r.op;
        await L.save({ key: known ? known.key : key, at: info.at || Date.now(), atGame: !!info.at, me: g.color, players: info.players || (known && known.players) || null, opening: (op && op.name) || g.opening || (known && known.opening) || '',
          winner: info.winner, status: info.status, result: '', local: true, acc: r.res.accuracy, sum: r.res.summary, cc: cc || (known && known.cc) || null, mh, n: rp.sans.length, src: o.src || 'bulk', depth: D, tc: info.tc, tcs: info.tcs, flag: info.flag, hasClk: !!clk },
          { sans: rp.sans, evals: r.input.evals, bestUcis: null, vars: null, bookPly: r.input.bookPly, bookExact: r.input.bookExact, eng: L.compactEng(r.input.eng), local: true, depth: D, clk });
        if (known) out.redone++; else out.added++;
        out.keys.push(known ? known.key : key);
        if (o.tick) o.tick(false);
      }
    } finally { pool.close(); }
    return out;
  }
  /* vitesse de la machine : secondes par position (tous les moteurs ensemble, vérification comprise), gardée dans cxSpeed */
  async function keepSpeed(store, D, secs, positions) {
    if (positions < 60) return; // trop peu pour une mesure fiable
    const s = (await store.get(['cxSpeed'])).cxSpeed || {}, v = secs / positions;
    s[D] = s[D] ? +(0.5 * s[D] + 0.5 * v).toFixed(3) : +v.toFixed(3); await store.set({ cxSpeed: s });
  }
  root.CXUp = { TC_KEYS, KEY_CLS, fetchRetry, fetchJson, withClock, loadGames, tcFilter, libKeyOf, gameMeta, clockOf, fillMissing, analyseOne, planOf, run, keepSpeed };
})(typeof globalThis !== 'undefined' ? globalThis : this);
