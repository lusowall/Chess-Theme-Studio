/* Format .cext = JSON compressé en zlib avec UNIQUEMENT : background, boardBackground et les 12 pions. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  const NAME_TO_KEY = {
    whiteKing: 'wK', whiteQueen: 'wQ', whiteRook: 'wR', whiteBishop: 'wB', whiteKnight: 'wN', whitePawn: 'wP',
    blackKing: 'bK', blackQueen: 'bQ', blackRook: 'bR', blackBishop: 'bB', blackKnight: 'bN', blackPawn: 'bP'
  };
  const KEY_TO_NAME = Object.fromEntries(Object.entries(NAME_TO_KEY).map(([n, k]) => [k, n]));

  async function streamText(bytes, format) {
    const out = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)));
    return out.text();
  }
  async function readText(bytes) {
    if (bytes[0] === 0x7b) return new TextDecoder().decode(bytes);
    for (const fmt of ['deflate', 'gzip', 'deflate-raw']) {
      try { const t = await streamText(bytes, fmt); if (t && t.trim()[0] === '{') return t; } catch (e) { /* suivant */ }
    }
    return new TextDecoder().decode(bytes);
  }
  const okImg = (s) => typeof s === 'string' && /^(data:image\/|https?:\/\/)/i.test(s);

  async function decode(arrayBuffer) {
    const text = await readText(new Uint8Array(arrayBuffer));
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('Fichier .cext illisible'); }
    const res = { background: '', boardBackground: '', pieces: {} };
    CX.PIECE_KEYS.forEach((k) => (res.pieces[k] = ''));

    let legacy = null;
    if (j && j.settings && j.settings.theme) legacy = j.settings.theme; // ancien export v1
    else if (j && j.theme) legacy = j.theme;

    if (legacy) {
      res.background = okImg(legacy.background && legacy.background.imageUrl) ? legacy.background.imageUrl : '';
      res.boardBackground = okImg(legacy.board && legacy.board.boardBgImage) ? legacy.board.boardBgImage : '';
      CX.PIECE_KEYS.forEach((k) => { if (legacy.pieces && okImg(legacy.pieces[k])) res.pieces[k] = legacy.pieces[k]; });
    } else {
      if (okImg(j.background)) res.background = j.background;
      if (okImg(j.boardBackground)) res.boardBackground = j.boardBackground;
      for (const [name, key] of Object.entries(NAME_TO_KEY)) if (okImg(j[name])) res.pieces[key] = j[name];
    }
    if (!res.background && !res.boardBackground && !CX.PIECE_KEYS.some((k) => res.pieces[k])) {
      throw new Error((globalThis.CXU ? CXU.tr : (x) => x)('Aucun fond, plateau ou pion trouvé dans ce fichier'));
    }
    return res;
  }

  function applyToSettings(settings, parsed) {
    const s = CX.clone(settings);
    s.theme.background.imageUrl = parsed.background;
    if (parsed.background) s.theme.background.type = 'image';
    else if (s.theme.background.type === 'image') s.theme.background.type = 'none';
    s.theme.board.boardBgImage = parsed.boardBackground;
    if (parsed.boardBackground) s.theme.board.mode = 'image';
    else if (s.theme.board.mode === 'image') s.theme.board.mode = 'default';
    CX.PIECE_KEYS.forEach((k) => (s.theme.pieces[k] = parsed.pieces[k] || ''));
    return s;
  }

  async function encode(settings) {
    const t = settings.theme;
    const obj = {};
    if (t.background.imageUrl) obj.background = t.background.imageUrl;
    if (t.board.boardBgImage) obj.boardBackground = t.board.boardBgImage;
    CX.PIECE_KEYS.forEach((k) => { if (t.pieces[k]) obj[KEY_TO_NAME[k]] = t.pieces[k]; });
    const sorted = {};
    Object.keys(obj).sort().forEach((k) => (sorted[k] = obj[k]));
    return new Response(new Blob([JSON.stringify(sorted)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
  }

  CX.Cext = { decode, encode, applyToSettings, NAME_TO_KEY, KEY_TO_NAME };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
