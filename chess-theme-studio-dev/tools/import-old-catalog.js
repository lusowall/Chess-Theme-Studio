// Builds chess-theme-studio/library/ (the "🗃️ Library" of the Studio) from the old "Chess.com Custom Pieces" extension (1.3.0):
// - the .cext piece sets it shipped, with their author and licence (sets whose licence is "Not stated" are left out);
// - the list of the Chess.com event themes: links only, the images are downloaded from chess.com when the user picks one.
// Writes library/catalog.json, library/CREDITS.txt and library/pieces/<source>/*.cext. Every .cext is checked first.
// Usage: node tools/import-old-catalog.js <old extension folder> [extension folder]
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [, , OLD, EXT = path.join(__dirname, '..', '..', 'chess-theme-studio')] = process.argv;
if (!OLD) { console.log('usage: node tools/import-old-catalog.js <old extension folder> [extension folder]'); process.exit(1); }
const read = (f) => JSON.parse(fs.readFileSync(path.join(OLD, f), 'utf8'));
const LIB = path.join(EXT, 'library');
const NAMES = ['whiteKing', 'whiteQueen', 'whiteRook', 'whiteBishop', 'whiteKnight', 'whitePawn', 'blackKing', 'blackQueen', 'blackRook', 'blackBishop', 'blackKnight', 'blackPawn'];

const SOURCES = {
  chesscom: { name: 'Chess.com', url: 'https://www.chess.com', remote: true },
  lichess: { name: 'Lichess', url: 'https://github.com/lichess-org/lila' },
  sharechess: { name: 'ShareChess', url: 'https://sharechess.github.io' },
  rhosgfx: { name: 'RhosGFX', url: 'https://rhosgfx.itch.io/vector-chess-pieces' }
};
const FOLDER_TO_SOURCE = { 'lichess-pieces': 'lichess', 'sharechess-pieces': 'sharechess', 'rhosgfx-vector-chess-pieces': 'rhosgfx' };

/* a .cext of the library: zlib JSON with the 12 pieces (+ maybe a board and a background) as data:image URLs,
   nothing else (no link that would load something from elsewhere) */
const IMG = /^data:image\/(svg\+xml|png|webp|jpeg)[;,]/;
function check(file) {
  const buf = fs.readFileSync(file);
  const j = JSON.parse(zlib.inflateSync(buf).toString('utf8'));
  const missing = NAMES.filter((n) => typeof j[n] !== 'string' || !IMG.test(j[n]));
  const extra = Object.keys(j).filter((k) => !NAMES.includes(k) && !((k === 'boardBackground' || k === 'background') && IMG.test(j[k])));
  if (missing.length || extra.length) throw new Error(`${path.basename(file)}: missing ${missing.join(',') || '-'} / unexpected ${extra.join(',') || '-'}`);
  return { size: buf.length, board: !!j.boardBackground, background: !!j.background };
}

fs.rmSync(path.join(LIB, 'pieces'), { recursive: true, force: true });
const sets = [], skipped = [];
let bytes = 0, files = 0;
for (const s of read('sets.json')) {
  if (!s.license || /not stated/i.test(s.license)) { skipped.push(`${s.name} (licence: ${s.license || 'none'})`); continue; }
  const src = FOLDER_TO_SOURCE[s.variants[0].file.split('/')[0]];
  if (!src) throw new Error('unknown folder: ' + s.variants[0].file);
  const variants = s.variants.map((v) => {
    const name = path.basename(v.file), rel = `pieces/${src}/${name}`;
    const c = check(path.join(OLD, v.file)); bytes += c.size;
    fs.mkdirSync(path.join(LIB, 'pieces', src), { recursive: true });
    fs.copyFileSync(path.join(OLD, v.file), path.join(LIB, rel)); files++;
    const out = { label: v.label || '', file: rel };
    if (c.board) out.board = true; // this .cext also has a board image (Lichess "Horsey")
    if (c.background) out.background = true;
    return out;
  });
  sets.push({ id: s.id, src, name: s.name, author: s.author, license: s.license, licenseUrl: s.licenseUrl || null, url: s.source, variants });
}
for (const c of read('chesscom-sets.json')) {
  const remote = { pieces: c.base, board: c.board };
  if (c.overrides) remote.overrides = c.overrides;
  if (c.background) remote.background = c.background;
  sets.push({ id: c.id, src: 'chesscom', name: c.name, author: 'Chess.com', license: '© Chess.com', licenseUrl: null, url: 'https://www.chess.com', remote });
}
const bySrc = (a, b) => Object.keys(SOURCES).indexOf(a.src) - Object.keys(SOURCES).indexOf(b.src) || a.name.localeCompare(b.name, 'en');
sets.sort(bySrc);

// one set per line: readable diffs
const json = '{\n"version": 1,\n"sources": ' + JSON.stringify(SOURCES) + ',\n"sets": [\n' + sets.map((s) => JSON.stringify(s)).join(',\n') + '\n]\n}\n';
fs.writeFileSync(path.join(LIB, 'catalog.json'), json);

/* CREDITS.txt: every set with its author, licence and source */
const lines = ['Chess Theme Studio: library credits', '===================================', '',
  'The piece sets below keep their own licence (it is not the MIT licence of the extension).',
  'Colour variants share the licence of their set.', ''];
for (const src of Object.keys(SOURCES).filter((k) => k !== 'chesscom')) {
  const title = `${SOURCES[src].name} (${SOURCES[src].url})`;
  lines.push(title, '-'.repeat(title.length), '');
  for (const s of sets.filter((x) => x.src === src)) {
    lines.push(s.name, `  Author: ${s.author}`, `  Licence: ${s.license}${s.licenseUrl ? ` (${s.licenseUrl})` : ''}`, `  Source: ${s.url}`);
    if (s.variants.length > 1) lines.push(`  Variants: ${s.variants.map((v) => v.label || 'original').join(', ')}`);
    lines.push('');
  }
}
const cc = sets.filter((x) => x.src === 'chesscom');
lines.push('Chess.com themes', '----------------', '',
  'These themes are Chess.com\'s own art (bots and events), © Chess.com. They are NOT part of the extension:',
  'the library only lists their links, and the images are downloaded from chess.com when you pick one,',
  'for your personal use, like chess.com shows them on its own pages.', '', ...cc.map((s) => '  ' + s.name), '');
fs.writeFileSync(path.join(LIB, 'CREDITS.txt'), lines.join('\n'));

const count = (src) => sets.filter((s) => s.src === src).length;
console.log('sets', sets.length, Object.keys(SOURCES).map((k) => `${k} ${count(k)}`).join(', '));
console.log('files', files, '|', (bytes / 1048576).toFixed(1), 'MB');
console.log('left out (licence not stated):', skipped.join(', ') || 'none');
