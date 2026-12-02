/* History update: read your latest games (chess.com and Lichess public APIs), then analyse the missing ones
   (or those analysed less deeply) and file them in the history (shared/library.js). Used by the "Game analysis" tab
   (with its progress bar) and by the automatic analysis (offscreen document, offscreen/offscreen.js).
   Same computation as the review (shared/engine.js): for each position, the 2 best moves and the played move in the same search;
   then the moves that matter, 4 plies deeper. Depends on CXA (lib/core.js), CXReview (review/classify.js), CX.Lib, CX.EnginePool. */
(function (root) {
  'use strict';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const TC_KEYS = ['bullet', 'blitz', 'rapid', 'long'];
  const LI_PERF = { bullet: 'ultraBullet,bullet', blitz: 'blitz', rapid: 'rapid', long: 'classical,correspondence' };
  const KEY_CLS = ['inaccuracy', 'mistake', 'miss', 'blunder', 'brilliant', 'superBrilliant', 'great'];
  const A = () => root.CXA, R = () => root.CXReview, LIB = () => root.CX.Lib;

  /* ---------------- network */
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
  /* clock and time loss of a game: clk (time left after each ply), tcs ("180+2"), flag ('me' | 'opp') */
  function withClock(n, raw) {
    if (!n) return n;
    if (n.source === 'lichess') {
      n.clk = Array.isArray(raw.clocks) ? raw.clocks.map((c) => c / 100) : null; // one time per ply (+ the final one)
      n.tcs = raw.clock && raw.clock.initial > 0 ? raw.clock.initial + '+' + (raw.clock.increment || 0) : null;
      n.flag = raw.status === 'outoftime' ? (n.result === 'l' ? 'me' : n.result === 'w' ? 'opp' : null) : null;
    } else {
      const mine = n.color === 'w' ? raw.white : raw.black, theirs = n.color === 'w' ? raw.black : raw.white;
      n.clk = LIB().clocksOf(raw.pgn); n.tcs = raw.time_control || null;
      n.flag = mine && mine.result === 'timeout' ? 'me' : theirs && theirs.result === 'timeout' ? 'opp' : null;
    }
    return n;
  }
  /* your latest finished games (most recent first). opts: { tc: [time controls] | null, clocks, msg(key, params) (error texts) } */
  async function loadGames(platform, user, max, opts, onProgress) {
    opts = opts || {};
    const out = [], tc = opts.tc || null, msg = opts.msg || ((k, p) => k + (p && p.m ? ' ' + p.m : ''));
    if (platform === 'lichess') {
      const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&opening=true&moves=true${opts.clocks === false ? '' : '&clocks=true'}&finished=true${tc ? '&perfType=' + tc.map((k) => LI_PERF[k]).join(',') : ''}`;
      // Lichess no longer gives a player's games without an account (404 seen on 04/11/2026, even for an existing player): the lichess.org
      // session is sent; without it, we say to log in rather than "username not found"
      const r = await fetchRetry(url, { headers: { Accept: 'application/x-ndjson' }, credentials: 'include' });
      if (r.status === 404) { let exists = false; try { exists = (await fetch('https://lichess.org/api/user/' + encodeURIComponent(user))).ok; } catch (e) { exists = false; } throw new Error(msg(exists ? 'eLiLogin' : 'eNotFound')); }
      if (!r.ok) throw new Error(msg('eHttp', { m: r.status }));
      (await r.text()).split('\n').forEach((l) => { if (!l.trim()) return; try { const raw = JSON.parse(l), g = withClock(A().normLichess(raw, user), raw); if (g && (!tc || tc.includes(g.timeClass))) out.push(g); } catch (e) { /* invalid line */ } });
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
  /* chosen time controls: null = all; otherwise a list among bullet / blitz / rapid / long */
  const tcFilter = (list) => { const t = (list || TC_KEYS).filter((k) => TC_KEYS.includes(k)); return !t.length || t.length === TC_KEYS.length ? null : t; };

  /* ---------------- one game */
  const libKeyOf = (g, mh) => (g.source === 'chesscom' ? (LIB().ccOf(g.url) ? 'cc:' + LIB().ccOf(g.url) : 'mv:' + mh) : 'li:' + g.id);
  /* what the API says about the game: time control, winner, date, players, clock (also completes the games already in the history) */
  const gameMeta = (g) => ({ tc: LIB().tcOf(g.timeClass), winner: g.result === 'd' ? null : (g.result === 'w') === (g.color === 'w') ? 'white' : 'black', status: g.result === 'd' ? 'draw' : '', at: g.t || null, players: g.players || null, tcs: g.tcs || null, flag: g.flag || null });
  const clockOf = (g, rp) => (g.clk && g.clk.length >= rp.sans.length ? g.clk.slice(0, rp.sans.length) : null); // one time per ply, otherwise nothing
  function fillMissing(e, m) {
    const p = {};
    if (!e.tc && m.tc) p.tc = m.tc;
    if (!e.winner && !e.status && (m.winner || m.status)) { p.winner = m.winner; p.status = m.status; }
    if (!e.players && m.players) p.players = m.players;
    if (!e.tcs && m.tcs) p.tcs = m.tcs;
    if (e.flag == null && m.flag) p.flag = m.flag;
    return Object.keys(p).length ? p : null;
  }
  /* analysis of a game: { input, res, op } or null if cancelled. step(key, p, q, depth): where we are */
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
  /* what the update will do with these games: reused, new, redone deeper, and how many positions to compute */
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
  /* the update: games (most recent first), depth D. o: { pool (CX.EnginePool, closed here), superOn, onlyNew (does not redo
     deeper a game already there), cancelled(), onGame(i, n, g), step(key, p, q, d), tick(fast) } -> { added, redone, kept, skipped, total, engMs, positions } */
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
        if (known && ((known.depth || 0) >= D || o.onlyNew)) { // already analysed deep enough: reused as is (only what is missing is completed, the clock included)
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
  /* machine speed: seconds per position (all engines together, checking included), kept in cxSpeed */
  async function keepSpeed(store, D, secs, positions) {
    if (positions < 60) return; // too few for a reliable measurement
    const s = (await store.get(['cxSpeed'])).cxSpeed || {}, v = secs / positions;
    s[D] = s[D] ? +(0.5 * s[D] + 0.5 * v).toFixed(3) : +v.toFixed(3); await store.set({ cxSpeed: s });
  }
  root.CXUp = { TC_KEYS, KEY_CLS, fetchRetry, fetchJson, withClock, loadGames, tcFilter, libKeyOf, gameMeta, clockOf, fillMissing, analyseOne, planOf, run, keepSpeed };
})(typeof globalThis !== 'undefined' ? globalThis : this);
