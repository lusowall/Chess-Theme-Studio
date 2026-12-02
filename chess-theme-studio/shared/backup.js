/* Full backup: everything the extension keeps on this machine (settings, themes, review history, cards to review,
   puzzle level, day streak…) in a single JSON file, and its restore.
   This data lives with the extension's id: if its folder is renamed, moved or deleted, it does not follow.
   On restore, collections add up (games, folders, cards: nothing newer is lost); the rest
   (settings, theme, profile, level…) takes the backup's value. The report summaries (cxRep:) are not exported: they are recomputed.
   Pure functions (merge, summary, check): usable in Node (tests). */
(function (root) {
  'use strict';
  const APP = 'chess-theme-studio', KIND = 'backup', V = 1;
  const SKIP = /^cxRep:/;                                                    // recomputed on demand
  const IF_MISSING = ['cxDrillInfo', 'cxOpInfo', 'chessDaily', 'chessQuota', 'chessLichessLog', 'cxAutoState']; // day counters, states: keep the ones from here
  const newer = (a, b) => ((b && b.last) || 0) > ((a && a.last) || 0);
  const B = {
    APP, V,
    /* the file: { app, kind, v, version, at, local: { key: value }, ls: { key: value } (page conveniences: filters, sizes…) } */
    pack(local, ls, version, now) {
      const out = {}; Object.keys(local || {}).forEach((k) => { if (!SKIP.test(k)) out[k] = local[k]; });
      return { app: APP, kind: KIND, v: V, version: version || '', at: now || Date.now(), local: out, ls: ls || {} };
    },
    /* a readable backup file? -> error message or null */
    check(f) {
      if (!f || typeof f !== 'object' || f.app !== APP || f.kind !== KIND) return 'format';
      if (!(f.v >= 1) || f.v > V) return 'version';
      if (!f.local || typeof f.local !== 'object') return 'format';
      return null;
    },
    /* what a backup contains: games, cards, date */
    summary(f) {
      const L = f.local || {}, cards = (x) => Object.keys(x || {}).length;
      return { at: f.at || 0, games: Array.isArray(L.cxLib) ? L.cxLib.length : 0, cards: cards(L.cxDrill) + cards(L.cxOpDrill), themes: Array.isArray(L.chessThemes) ? L.chessThemes.length : 0, version: f.version || '' };
    },
    /* cur: the storage here, bak: the backup's -> { write: what to write, added: games added, cards: cards taken } */
    merge(cur, bak) {
      cur = cur || {}; const write = {}; let added = 0, cards = 0;
      // history: a game present on both sides keeps the deepest analysis (with its heavy data)
      const fromBak = new Set();
      if (Array.isArray(bak.cxLib)) {
        const idx = Array.isArray(cur.cxLib) ? cur.cxLib.slice() : [], at = new Map(idx.map((e, i) => [e.key, i]));
        bak.cxLib.forEach((e) => {
          if (!e || !e.key) return;
          if (!at.has(e.key)) { at.set(e.key, idx.length); idx.push(e); fromBak.add(e.key); added++; return; }
          const i = at.get(e.key); if ((e.depth || 0) > (idx[i].depth || 0)) { idx[i] = Object.assign({}, e, { title: idx[i].title || e.title || '', folder: idx[i].folder || e.folder || null }); fromBak.add(e.key); }
        });
        write.cxLib = idx.sort((a, b) => (b.at || 0) - (a.at || 0));
      }
      Object.keys(bak).forEach((k) => {
        const b = bak[k], a = cur[k];
        if (k === 'cxLib' || SKIP.test(k)) return;
        if (k.startsWith('cxRev:')) { if (a === undefined || fromBak.has(k.slice(6))) write[k] = b; return; }
        if (k === 'cxLibFolders') { const have = new Set((a || []).map((f) => f.id)); write[k] = (a || []).concat((b || []).filter((f) => f && !have.has(f.id))); return; }
        if (k === 'cxOpMine') { write[k] = Object.assign({}, b || {}, a || {}); return; } // "This is my opening": the ones from here and the ones from the backup
        if (k === 'cxDrill' || k === 'cxOpDrill' || k === 'cxCvDrill' || k === 'cxEgDrill') { // a card on both sides: the last reviewed (positions, openings, replays, endgames)
          const o = Object.assign({}, a || {}); Object.keys(b || {}).forEach((id) => { if (!o[id] || newer(o[id], b[id])) { o[id] = b[id]; cards++; } }); write[k] = o; return;
        }
        if (k === 'cxStreak') { const s = !a || String(b && b.last || '') > String(a.last || '') ? Object.assign({}, b) : Object.assign({}, a); s.best = Math.max((a && a.best) || 0, (b && b.best) || 0); write[k] = s; return; }
        if (IF_MISSING.includes(k)) { if (a === undefined) write[k] = b; return; }
        write[k] = b; // settings, themes, profile, puzzle level, machine speed…
      });
      return { write, added, cards };
    }
  };
  /* ---- in an extension page */
  const area = () => root.chrome.storage.local;
  B.collect = async (version) => {
    const local = await new Promise((r) => area().get(null, (x) => r(x || {}))), ls = {};
    try { for (let i = 0; i < root.localStorage.length; i++) { const k = root.localStorage.key(i); if (/^cx/.test(k)) ls[k] = root.localStorage.getItem(k); } } catch (e) { /* no page storage */ }
    return B.pack(local, ls, version);
  };
  B.restore = async (f) => {
    const err = B.check(f); if (err) throw new Error(err);
    const cur = await new Promise((r) => area().get(null, (x) => r(x || {}))), m = B.merge(cur, f.local);
    m.write.cxBackupAt = Math.max(cur.cxBackupAt || 0, f.at || 0); // the most recent of the known backups
    await new Promise((r, j) => area().set(m.write, () => (root.chrome.runtime.lastError ? j(new Error(root.chrome.runtime.lastError.message)) : r())));
    try { Object.keys(f.ls || {}).forEach((k) => { if (/^cx/.test(k) && typeof f.ls[k] === 'string') root.localStorage.setItem(k, f.ls[k]); }); } catch (e) { /* convenience only */ }
    return m;
  };
  (root.CX = root.CX || {}).Backup = B;
  if (typeof module !== 'undefined' && module.exports) module.exports = B;
})(typeof globalThis !== 'undefined' ? globalThis : this);
