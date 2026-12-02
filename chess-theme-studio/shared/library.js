/* Review history: every analysed game (review via Lichess, local review, game analysis on the Analysis page) is kept here,
   to reopen it without recomputing anything and to take stock (Progress tab).
   Storage (chrome.storage.local, unlimited):
   - cxLib: light index, most recent first: { key, at, me, players, opening, winner, status, result, local, acc, sum, cc, mh, n, src, depth, tc, title, folder }
     local: analysed on your machine (otherwise: via Lichess); depth: local engine depth; tc: time control (bullet, blitz, rapid, long)
     tcs: numeric time control ("180+2"); flag: 'me' | 'opp' when the game ended on time
   - cxRev:<key>: the heavy data (moves, evaluations, engine lines; clk: time left after each half-move)
   - cxRep:<key>: the game's summary for the overview (phases, mistakes and their themes), computed once on demand
   - cxLibFolders: personal folders [{ id, name }]
   Keys: cc:<live|daily>/<id> (chess.com game), li:<id> (Lichess game), mv:<moves fingerprint> (otherwise). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const IDX = 'cxLib', DATA = 'cxRev:', REP = 'cxRep:', FOLD = 'cxLibFolders', OLD = 'cxReviews', MAX = 1000;
  const st = () => CX.storeOverride || root.chrome.storage.local; // storeOverride: offscreen document (automatic analysis), which goes through the service worker
  const get = (k) => new Promise((r) => st().get(k, (x) => r(x || {})));
  const set = (o) => new Promise((r) => st().set(o, r));
  const del = (k) => new Promise((r) => st().remove(k, r));

  /* moves fingerprint (32-bit FNV-1a): the same game has the same fingerprint, whatever method analysed it */
  /* a game's account: "chesscom:username" or "lichess:username" (username in lower case; several accounts in one history) */
  const acctOf = (e) => (String((e && e.key) || '').startsWith('li:') ? 'lichess' : 'chesscom') + ':' + String((e && e.players && e.players[e.me || 'w'] && e.players[e.me || 'w'].name) || '').toLowerCase();
  /* your accounts: the main one (profile) and the added ones (profile.accounts), without duplicates */
  const accountsOf = (p) => { const out = [], seen = new Set(); [{ platform: p && p.platform, username: p && p.username }].concat((p && p.accounts) || []).forEach((a) => { const u = String((a && a.username) || '').trim(), pl = a && a.platform === 'lichess' ? 'lichess' : 'chesscom', k = pl + ':' + u.toLowerCase(); if (!u || seen.has(k)) return; seen.add(k); out.push({ platform: pl, username: u, id: k }); }); return out; };
  const hash = (sans) => { let h = 0x811c9dc5; const s = (sans || []).join(' '); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36) + '.' + (sans || []).length; };
  /* chess.com game "live/123" from an address */
  const ccOf = (url) => { const m = /\/game\/(live|daily)\/(\d{4,15})/.exec(url || ''); return m ? m[1] + '/' + m[2] : null; };
  /* time control: chess.com's (time_class) or Lichess's (speed) -> bullet | blitz | rapid | long */
  const TCS = ['bullet', 'blitz', 'rapid', 'long'];
  const TC_OF = { bullet: 'bullet', ultraBullet: 'bullet', blitz: 'blitz', rapid: 'rapid', daily: 'long', classical: 'long', correspondence: 'long', long: 'long' };
  const tcOf = (x) => TC_OF[x] || null;
  /* clock: time left (in seconds) after each half-move, read from a chess.com PGN ({[%clk 0:02:58.6]}) */
  const clocksOf = (pgn) => { const out = [...String(pgn || '').matchAll(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => Math.round((+m[1] * 3600 + +m[2] * 60 + +m[3]) * 10) / 10); return out.length ? out : null; };
  /* numeric time control: "180+2" (chess.com, Lichess) -> { base, inc } in seconds; correspondence game ("1/86400"): null */
  const tcParse = (x) => { const m = /^(\d+)(?:\+(\d+))?$/.exec(String(x || '')); return m && +m[1] > 0 ? { base: +m[1], inc: +(m[2] || 0) } : null; };
  /* engine lines kept with the game: 4 decimals, 8 moves of variation */
  const r4 = (x) => +(+x).toFixed(4), nul = (x) => (x == null ? null : x);
  const compactEng = (eng) => {
    const o = {};
    Object.keys(eng || {}).forEach((k) => {
      const v = eng[k]; if (!v || !v.lines) return;
      o[k] = { depth: v.depth || 0, lines: v.lines.map((l) => ({ uci: l.uci, ep: r4(l.ep), cp: nul(l.cp), mate: nul(l.mate), pv: (l.pv || []).slice(0, 8) })), played: v.played ? { uci: v.played.uci, ep: r4(v.played.ep), cp: nul(v.played.cp), mate: nul(v.played.mate) } : null };
    });
    return o;
  };

  let migrating = null;
  /* v2.14: a single cxReviews array (40 reviews) -> separate index + data */
  function migrate() {
    if (!migrating) migrating = (async () => {
      const r = await get([OLD, IDX]), old = r[OLD];
      if (!Array.isArray(old) || !old.length) { if (old) await del(OLD); return; }
      const idx = Array.isArray(r[IDX]) ? r[IDX] : [], out = {};
      old.slice().reverse().forEach((e) => {
        if (!e || !e.key || !Array.isArray(e.sans) || idx.some((x) => x.key === e.key)) return;
        idx.unshift({ key: e.key, at: e.at || Date.now(), me: e.me || 'w', players: e.players || null, opening: e.opening || '', winner: e.winner || null, status: e.status || '', result: e.result || '', local: !!e.local, acc: e.acc || null, sum: null, cc: null, mh: hash(e.sans), n: e.sans.length, src: 'review', depth: null, tc: null, title: '', folder: null });
        out[DATA + e.key] = { sans: e.sans, evals: e.evals, bestUcis: e.bestUcis || null, vars: e.vars || null, bookPly: e.bookPly || 0, bookExact: !!e.bookExact, eng: e.eng || {} };
      });
      out[IDX] = idx; await set(out); await del(OLD);
    })();
    return migrating;
  }
  async function list() { await migrate(); const r = await get(IDX); return Array.isArray(r[IDX]) ? r[IDX] : []; }
  async function writeIdx(idx) { await set({ [IDX]: idx }); }

  CX.Lib = {
    hash, ccOf, MAX, TCS, tcOf, compactEng, clocksOf, tcParse, acctOf, accountsOf,
    list,
    /* analysed on your machine, or via Lichess (the Lichess server's analysis, completed by the local engine) */
    methodOf: (e) => (e && e.local ? 'local' : 'lichess'),
    /* { meta, data } or null */
    async get(key) { const idx = await list(), meta = idx.find((e) => e.key === key); if (!meta) return null; const r = await get(DATA + key); return r[DATA + key] ? { meta, data: r[DATA + key] } : null; },
    /* an already analysed game: same chess.com game, or same moves */
    async find(q) { const idx = await list(); return (q.cc && idx.find((e) => e.cc === q.cc)) || (q.key && idx.find((e) => e.key === q.key)) || (q.mh && idx.find((e) => e.mh === q.mh)) || null; },
    /* adds or updates (keeps the name, the folder and the date; meta.atGame: at is the game's date, it replaces the review's);
       the most recent goes to the top. This game's overview summary must be redone (the analysis changed). */
    async save(meta, data) {
      const idx = await list(), i = idx.findIndex((e) => e.key === meta.key), prev = i >= 0 ? idx[i] : null;
      const m = Object.assign({ title: '', folder: null, tc: null }, prev, meta, prev ? { at: meta.atGame ? meta.at : prev.at || meta.at, title: prev.title || '', folder: prev.folder || null, tc: meta.tc || prev.tc || null } : {});
      delete m.atGame;
      if (i >= 0) idx.splice(i, 1);
      idx.unshift(m);
      const drop = [];
      while (idx.length > MAX) { // too many games: first forget the oldest ones you have neither renamed nor filed
        let k = -1; for (let j = idx.length - 1; j >= 0 && k < 0; j--) if (!idx[j].folder && !idx[j].title) k = j;
        drop.push(idx.splice(k < 0 ? idx.length - 1 : k, 1)[0].key);
      }
      await set({ [IDX]: idx, [DATA + m.key]: data });
      await del([REP + m.key].concat(drop.flatMap((k) => [DATA + k, REP + k])));
      return m;
    },
    async update(key, patch) { const idx = await list(), e = idx.find((x) => x.key === key); if (!e) return null; Object.assign(e, patch); await writeIdx(idx); return e; },
    /* completes a game's heavy data (the clock of an already analysed game…); its overview summary must be redone */
    async patchData(key, patch) { const r = await get(DATA + key), d = r[DATA + key]; if (!d) return false; Object.assign(d, patch); await set({ [DATA + key]: d }); await del(REP + key); return true; },
    /* several updates in one write: { key: patch } */
    async updateMany(map) { const idx = await list(); let n = 0; idx.forEach((e) => { if (map[e.key]) { Object.assign(e, map[e.key]); n++; } }); if (n) await writeIdx(idx); return n; },
    async remove(keys) { keys = [].concat(keys); const idx = (await list()).filter((e) => !keys.includes(e.key)); await writeIdx(idx); await del(keys.flatMap((k) => [DATA + k, REP + k])); },
    /* overview summaries: { key: rep } for the requested games (missing = to compute) */
    async reps(keys) { const r = await get(keys.map((k) => REP + k)), out = {}; keys.forEach((k) => { if (r[REP + k]) out[k] = r[REP + k]; }); return out; },
    async setReps(map) { const o = {}; Object.keys(map).forEach((k) => { o[REP + k] = map[k]; }); if (Object.keys(o).length) await set(o); },
    async folders() { const r = await get(FOLD); return Array.isArray(r[FOLD]) ? r[FOLD] : []; },
    async setFolders(list) { await set({ [FOLD]: list }); },
    /* deletes a folder: its games go back to "All" */
    async removeFolder(id) {
      await set({ [FOLD]: (await CX.Lib.folders()).filter((f) => f.id !== id) });
      const idx = await list(); idx.forEach((e) => { if (e.folder === id) e.folder = null; }); await writeIdx(idx);
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
