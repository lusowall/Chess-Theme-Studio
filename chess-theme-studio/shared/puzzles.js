/* Lichess puzzles, for the Analysis page and the review: the level (Lichess's difficulty parameter, from your Elo then your
   last 10 puzzles) and loading a series of puzzles on a theme, ready for the trainer (analyse/trainer.js).
   Storage: cxPuzLevel = { d: 0..4, auto, hist: [1 = solved on the first try, 0 otherwise], fresh?: not yet set from the Elo };
   cxPzSaved = { 'pz:<Lichess id>': { pid, fen, color, lastMove, solution, rating, theme, at } }: the failed puzzles, which come back in the
   positions of the day (their spaced repetition card is in cxDrill, like those of your mistakes). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  /* median rating measured on Lichess (anonymous visitor, 30 puzzles per level, 2026-11-04) */
  const DIFFS = ['easiest', 'easier', 'normal', 'harder', 'hardest'], DIFF_ELO = [920, 1030, 1340, 1730, 1970], KEY = 'cxPuzLevel';
  const levelOfElo = (elo) => (elo < 900 ? 0 : elo < 1200 ? 1 : elo < 1600 ? 2 : elo < 1900 ? 3 : 4); // a bit above your Elo
  const st = () => root.chrome && root.chrome.storage && root.chrome.storage.local;
  const get = () => new Promise((r) => { const s = st(); if (!s) return r(null); s.get(KEY, (x) => r(x && x[KEY])); });
  const set = (v) => new Promise((r) => { const s = st(); if (!s) return r(); s.set({ [KEY]: v }, r); });
  const ok = (v) => v && Number.isInteger(v.d) && DIFFS[v.d];
  /* level names (Analysis page and review) */
  if (root.CXA) root.CXA.extend({
    lv_easiest: { fr: 'Très facile', en: 'Easiest' }, lv_easier: { fr: 'Facile', en: 'Easier' }, lv_normal: { fr: 'Normal', en: 'Normal' }, lv_harder: { fr: 'Difficile', en: 'Harder' }, lv_hardest: { fr: 'Très difficile', en: 'Hardest' }
  });
  CX.Puz = {
    DIFFS, DIFF_ELO, levelOfElo, KEY,
    /* the saved level; without a setting: from the given Elo (otherwise "normal", set later when the Elo is known) */
    async level(elo) {
      let v = await get();
      if (ok(v) && !(v.fresh && elo)) return v;
      v = ok(v) ? Object.assign(v, { d: levelOfElo(elo) }) : { d: elo ? levelOfElo(elo) : 2, auto: true, hist: [] };
      if (elo) delete v.fresh; else v.fresh = true;
      await set(v); return v;
    },
    save: set,
    /* result of a puzzle's first try: at the 10th, 8 or more solved -> harder, 3 or fewer -> easier */
    async result(clean) {
      const g = await get(), v = ok(g) ? g : { d: 2, auto: true, hist: [] };
      v.hist = (v.hist || []).concat(clean ? 1 : 0).slice(-10); delete v.fresh;
      let change = null;
      if (v.auto && v.hist.length >= 10) {
        const a = v.hist.reduce((x, y) => x + y, 0), b = v.hist.length;
        if (a >= 8 && v.d < DIFFS.length - 1) { v.d++; v.hist = []; change = { up: true, a, b }; }
        else if (a <= 3 && v.d > 0) { v.d--; v.hist = []; change = { up: false, a, b }; }
      }
      await set(v); return { level: v, change };
    },
    /* a failed puzzle (solution seen, or found after a hint): kept to come back in the positions of the day, with its card.
       state: the cards already loaded by the page (cxDrill, the page saves them); without state, the card is written here. -> id or null */
    async keep(item, res, state) {
      const D = root.CXDrill, s = st(); if (!D || !s || !item || !item.pid || item.again || res === 'clean') return null;
      const id = 'pz:' + item.pid, now = Date.now(), r = await new Promise((ok) => s.get(['cxPzSaved', D.KEY], ok)), saved = r.cxPzSaved || {};
      if (!saved[id]) saved[id] = { pid: item.pid, fen: item.fen, color: item.color, lastMove: item.lastMove || null, solution: item.solution, rating: item.rating || null, theme: item.theme || null, at: now };
      const cards = state || r[D.KEY] || {}; cards[id] = D.next(cards[id], res, now);
      await new Promise((ok) => s.set(state ? { cxPzSaved: saved } : { cxPzSaved: saved, [D.KEY]: cards }, ok));
      return id;
    },
    async saved() { const s = st(); if (!s) return {}; return new Promise((ok) => s.get('cxPzSaved', (x) => ok((x && x.cxPzSaved) || {}))); },
    /* n Lichess puzzles of the theme `angle` at the given level; title(k): the title of each puzzle. Trainer items. */
    async fetchItems(angle, n, d, title, T) {
      const r = await fetch(`https://lichess.org/api/puzzle/batch/${encodeURIComponent(angle)}?nb=${n}&difficulty=${DIFFS[d] || 'normal'}`, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const C = root.ChessLib.Chess;
      return ((await r.json()).puzzles || []).map((p, k) => {
        try {
          const c = new C(); let last = null;
          String(p.game.pgn || '').split(' ').filter(Boolean).forEach((s) => { last = c.move(s); });
          if (!Array.isArray(p.puzzle.solution) || !p.puzzle.solution.length) return null;
          return { puzzle: true, pid: p.puzzle.id, rating: p.puzzle.rating, theme: angle, fen: c.fen(), color: c.turn(), lastMove: last ? { from: last.from, to: last.to } : null, solution: p.puzzle.solution, title: title(k), sub: T('trRating', { r: p.puzzle.rating }), links: [{ label: T('trOnLichess'), url: 'https://lichess.org/training/' + p.puzzle.id }] };
        } catch (e) { return null; }
      }).filter(Boolean);
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX.Puz;
})(typeof globalThis !== 'undefined' ? globalThis : this);
