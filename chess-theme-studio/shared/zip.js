/* Mini écrivain de ZIP (méthode "stockée", sans compression) + conversion data-URL -> octets.
   Sert à "décompiler" un .cext : fond, plateau et pions en fichiers image séparés. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  const T = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  /* files : [{ name, data: Uint8Array }] -> Blob .zip */
  function create(files) {
    const enc = new TextEncoder(), now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(lh, name, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(ch, name);
      offset += 30 + name.length + size;
    }
    const cdSize = central.reduce((a, p) => a + (p.byteLength != null ? p.byteLength : p.length), 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif' };
  /* "data:image/png;base64,...." (ou svg encodé) -> { bytes, ext } */
  function dataUrlToFile(url) {
    const m = /^data:([^;,]+)((?:;[^,]*)?),(.*)$/s.exec(url || '');
    if (!m) return null;
    const mime = m[1].toLowerCase(), isB64 = /;base64/i.test(m[2]), body = m[3];
    let bytes;
    if (isB64) { const bin = atob(body); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); }
    else bytes = new TextEncoder().encode(decodeURIComponent(body));
    return { bytes, ext: EXT[mime] || 'bin' };
  }

  const NAMES = {
    wK: 'blanc-roi', wQ: 'blanc-dame', wR: 'blanc-tour', wB: 'blanc-fou', wN: 'blanc-cavalier', wP: 'blanc-pion',
    bK: 'noir-roi', bQ: 'noir-dame', bR: 'noir-tour', bB: 'noir-fou', bN: 'noir-cavalier', bP: 'noir-pion'
  };
  /* thème { background, boardBackground, pieces:{wK..} } -> fichiers [{name, data}] (fond.png, plateau.jpg, pieces/blanc-roi.png …) */
  function themeToFiles(t) {
    const files = [];
    const add = (path, url) => { const f = dataUrlToFile(url); if (f) files.push({ name: `${path}.${f.ext}`, data: f.bytes }); };
    add('fond', t.background); add('plateau', t.boardBackground);
    Object.keys(NAMES).forEach((k) => add('pieces/' + NAMES[k], t.pieces && t.pieces[k]));
    return files;
  }

  CX.Zip = { create, crc32, dataUrlToFile, themeToFiles };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
