// Livre d'ouvertures de la revue : les 3865 ouvertures nommées de Lichess (lichess-org/chess-openings, domaine public, CC0),
// copiées dans fixtures/openings/*.tsv. Pour chaque position (clé = empreinte de la FEN sans les compteurs) : les coups de la
// théorie, avec le nombre d'ouvertures nommées qui passent par ce coup (sert à choisir la ligne principale), et le nom de la
// position quand elle en a un. Sortie : ../chess-theme-studio/review/book.js (CX_BOOK, aucun réseau dans l'extension).
// node tools/build-book.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const EXT = path.join(__dirname, '..', '..', 'chess-theme-studio'), SRC = path.join(__dirname, '..', 'fixtures', 'openings');
const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(EXT, 'analyse/vendor/chess.js'), 'utf8') + ';globalThis.ChessLib=ChessLib;', ctx);
vm.runInContext(fs.readFileSync(path.join(EXT, 'review/bookkey.js'), 'utf8'), ctx);
const C = ctx.ChessLib.Chess, key = ctx.CXBookKey;
const names = [], nameIdx = new Map(), pos = new Map(); // clé -> { n: index du nom, m: Map(uci -> poids) }
const at = (k) => { if (!pos.has(k)) pos.set(k, { n: -1, m: new Map() }); return pos.get(k); };
let lines = 0, bad = 0;
for (const f of ['a', 'b', 'c', 'd', 'e']) {
  const rows = fs.readFileSync(path.join(SRC, f + '.tsv'), 'utf8').trim().split('\n').slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t'); if (!pgn) continue;
    const c = new C(), sans = pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(Boolean), path2 = [];
    let ok = true;
    for (const s of sans) { const k = key(c.fen()); let m; try { m = c.move(s); } catch (e) { m = null; } if (!m) { ok = false; break; } path2.push([k, m.from + m.to + (m.promotion || '')]); }
    if (!ok) { bad++; continue; }
    lines++;
    path2.forEach(([k, uci]) => { const p = at(k); p.m.set(uci, (p.m.get(uci) || 0) + 1); });
    const end = at(key(c.fen()));
    if (!nameIdx.has(name)) { nameIdx.set(name, names.length); names.push(name); }
    if (end.n < 0) end.n = nameIdx.get(name); // la première ouverture nommée qui arrive ici donne son nom à la position
    end.eco = end.eco || eco;
  }
}
// format compact : "clé": "nom|uci:poids,uci:poids" (nom = index, vide si la position n'a pas de nom)
const out = {};
pos.forEach((p, k) => { out[k] = (p.n >= 0 ? p.n : '') + '|' + [...p.m].sort((a, b) => b[1] - a[1]).map(([u, w]) => u + ':' + w).join(','); });
const js = `/* Livre d'ouvertures (généré par chess-theme-studio-dev/tools/build-book.js, ne pas modifier) : les ${lines} ouvertures nommées de Lichess
   (github.com/lichess-org/chess-openings, domaine public CC0). Clé : CXBookKey(fen) ; valeur : "nom|uci:poids,…" (poids = ouvertures nommées par ce coup). */
globalThis.CX_BOOK = { names: ${JSON.stringify(names)}, pos: ${JSON.stringify(out)} };
`;
fs.writeFileSync(path.join(EXT, 'review', 'book.js'), js);
console.log('ouvertures', lines, 'illisibles', bad, 'positions', pos.size, 'noms', names.length, 'taille', Math.round(js.length / 1024) + ' Ko');
