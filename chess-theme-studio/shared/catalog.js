/* 🗃️ The Library: the piece sets shipped with the extension (library/pieces/<source>/*.cext, each with its own licence,
   listed in library/catalog.json), the Chess.com themes (links only: their images are downloaded from chess.com when
   the user picks one) and the themes the user archived ("Personal", kept in chrome.storage.local).
   Usable in the extension pages and in Node (tests: the pure functions). */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const KEY = 'cxCatalogPersonal';
  const PIECES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
  const hasChrome = () => typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.getURL);
  const urlOf = (p) => (hasChrome() ? chrome.runtime.getURL(p) : '../' + p);
  const blank = () => ({ background: '', boardBackground: '', pieces: Object.fromEntries(PIECES.map((k) => [k, ''])) });

  /* ---------- the catalog file (loaded once) */
  let cat = null;
  function load() {
    if (!cat) {
      cat = fetch(urlOf('library/catalog.json')).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
      cat.catch(() => { cat = null; });
    }
    return cat;
  }

  /* ---------- Chess.com themes: image links (files wp.png … bk.png, a few pieces from another folder) */
  function remoteUrls(item) {
    const r = item.remote || {}, pieces = {};
    PIECES.forEach((k) => { const c = k[0] + k[1].toLowerCase(); pieces[k] = `${(r.overrides && r.overrides[c]) || r.pieces}${c}.png`; });
    return { pieces, board: r.board || '', background: r.background || '' };
  }
  /* smaller board for the thumbnails (chess.com serves the same board in several sizes) */
  const smallBoard = (u) => String(u || '').replace(/\/200\.(png|jpg)$/, '/80.$1');

  /* ---------- what an item has: the pieces, a board, a page background */
  function parts(item) {
    if (item.src === 'perso') return { pieces: PIECES.some((k) => item.pieces && item.pieces[k]), board: !!item.boardBackground, background: !!item.background };
    if (item.remote) return { pieces: !!item.remote.pieces, board: !!item.remote.board, background: !!item.remote.background };
    const v = item.variants || [];
    return { pieces: v.length > 0, board: v.some((x) => x.board), background: v.some((x) => x.background) };
  }
  /* the window's modes: what is being chosen */
  const MODES = { all: () => true, pieces: (p) => p.pieces, piece: (p) => p.pieces, board: (p) => p.board, background: (p) => p.background };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function filter(items, mode, query) {
    const fit = MODES[mode] || MODES.all, q = norm(query).trim();
    return items.filter((it) => fit(parts(it)) && (!q || norm([it.name, it.author, it.license, ...(it.variants || []).map((v) => v.label)].join(' ')).includes(q)));
  }
  /* the variant to use: the chosen one, or the first one that has what is asked (a board, a background) */
  function variantFor(item, variant, what) {
    const v = item.variants || [];
    if (what === 'board' && !(variant && variant.board)) return v.find((x) => x.board) || variant || v[0];
    if (what === 'background' && !(variant && variant.background)) return v.find((x) => x.background) || variant || v[0];
    return variant || v[0];
  }

  /* ---------- images, as data: URLs: { background, boardBackground, pieces: { wK … bP } } ('' = nothing) */
  const cache = new Map();
  function cext(file) { // a .cext of the library, decoded once
    if (!cache.has(file)) {
      const p = fetch(urlOf('library/' + file)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then((b) => CX.Cext.decode(b));
      p.catch(() => cache.delete(file));
      cache.set(file, p);
    }
    return cache.get(file);
  }
  const toDataUrl = (blob) => new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => ko(fr.error); fr.readAsDataURL(blob); });
  async function download(url) { // a Chess.com image -> data: URL (an error page is not an image: refused)
    const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const b = await r.blob();
    if (!r.ok || !/^image\/(png|jpeg|webp|gif)$/.test(b.type)) { const e = new Error(`HTTP ${r.status}`); e.download = true; throw e; }
    return toDataUrl(b);
  }
  /* what: 'all' | 'pieces' | 'board' | 'background' | one piece ('wN'). Only what is asked is read or downloaded. */
  async function images(item, variant, what) {
    const out = blank(), want = (x) => what === 'all' || what === x, piece = (k) => want('pieces') || what === k;
    if (item.src === 'perso') {
      if (want('background')) out.background = item.background || '';
      if (want('board')) out.boardBackground = item.boardBackground || '';
      PIECES.forEach((k) => { if (piece(k)) out.pieces[k] = (item.pieces && item.pieces[k]) || ''; });
    } else if (item.remote) {
      const u = remoteUrls(item), jobs = [];
      if (want('background') && u.background) jobs.push(download(u.background).then((d) => (out.background = d)));
      if (want('board') && u.board) jobs.push(download(u.board).then((d) => (out.boardBackground = d)));
      PIECES.forEach((k) => { if (piece(k)) jobs.push(download(u.pieces[k]).then((d) => (out.pieces[k] = d))); });
      await Promise.all(jobs);
    } else {
      const p = await cext(variantFor(item, variant, what).file);
      if (want('background')) out.background = p.background || '';
      if (want('board')) out.boardBackground = p.boardBackground || '';
      PIECES.forEach((k) => { if (piece(k)) out.pieces[k] = p.pieces[k] || ''; });
    }
    return out;
  }
  /* for the thumbnails: links (Chess.com) or the decoded .cext; nothing is downloaded by the extension itself */
  async function preview(item, variant) {
    if (item.src === 'perso') return { background: item.background || '', boardBackground: item.boardBackground || '', pieces: Object.assign(blank().pieces, item.pieces) };
    if (item.remote) { const u = remoteUrls(item); return { background: u.background, boardBackground: smallBoard(u.board), pieces: u.pieces }; }
    const p = await cext((variant || item.variants[0]).file);
    return { background: p.background || '', boardBackground: p.boardBackground || '', pieces: Object.assign(blank().pieces, p.pieces) };
  }

  /* ---------- "Personal": the archived themes (they stay until deleted from the Library) */
  const store = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;
  function personal() {
    return new Promise((ok) => { const s = store(); if (!s) return ok([]); s.get(KEY, (r) => ok(Array.isArray(r && r[KEY]) ? r[KEY] : [])); });
  }
  function savePersonal(list) {
    return new Promise((ok, ko) => {
      const s = store(); if (!s) return ko(new Error('no storage'));
      s.set({ [KEY]: list }, () => { const e = chrome.runtime && chrome.runtime.lastError; if (e) ko(new Error(e.message)); else ok(list); });
    });
  }
  const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  /* t: { id?, name, background, boardBackground, pieces }. A theme already archived (same id) is replaced by this version. */
  async function archive(t) {
    const list = await personal();
    const entry = { id: newId(), src: 'perso', name: String(t.name || '').trim().slice(0, 40) || 'Perso', created: Date.now(), from: t.id || null,
      background: t.background || '', boardBackground: t.boardBackground || '', pieces: Object.assign(blank().pieces, t.pieces) };
    const i = entry.from ? list.findIndex((x) => x.from === entry.from) : -1;
    if (i >= 0) { entry.id = list[i].id; list[i] = entry; } else list.push(entry);
    await savePersonal(list);
    return { entry, replaced: i >= 0 };
  }
  const archivedFrom = async (id) => (id ? (await personal()).find((x) => x.from === id) || null : null);
  async function removePersonal(id) { await savePersonal((await personal()).filter((x) => x.id !== id)); }

  CX.Catalog = { KEY, load, remoteUrls, smallBoard, parts, filter, variantFor, images, preview, personal, archive, archivedFrom, removePersonal };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
