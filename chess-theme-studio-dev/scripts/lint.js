const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio'));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
const fl = walk(R), js = fl.filter((f) => f.endsWith('.js'));
const read = (f) => fs.readFileSync(f, 'utf8');
let bad = 0;
for (const f of js) { try { new vm.Script(read(f), { filename: f }); } catch (e) { console.log('SYNTAX', f, e.message); bad++; } }
console.log('syntax errors', bad);
const m = JSON.parse(read(path.join(R, 'manifest.json')));
for (const c of m.content_scripts) for (const j of c.js) if (!fs.existsSync(path.join(R, j))) console.log('MISSING', j);
for (const h of fl.filter((f) => f.endsWith('.html'))) for (const x of read(h).matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|png))"/g)) if (!fs.existsSync(path.join(path.dirname(h), x[1]))) console.log('MISSING ref', h, x[1]);
const idsOf = (s) => new Set([...s.matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]));
const oIds = idsOf(read(path.join(R, 'options/options.html'))), oj = read(path.join(R, 'options/options.js'));
const need = new Set([...oj.matchAll(/\$\('([\w-]+)'\)/g), ...oj.matchAll(/bind\('([\w-]+)'/g)].map((x) => x[1]));
console.log('options ids missing', [...need].filter((x) => !oIds.has(x)));
const rIds = idsOf(read(path.join(R, 'review/review.html'))), rj = read(path.join(R, 'review/review.js'));
console.log('review ids missing', [...new Set([...rj.matchAll(/\$\('([\w-]+)'\)/g)].map((x) => x[1]))].filter((x) => !rIds.has(x)));
const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['shared/ui-i18n.js', 'shared/ui-strings.js', 'analyse/lib/i18n.js', 'analyse/lib/i18n-extra.js', 'review/review-i18n.js']) vm.runInContext(read(path.join(R, f)), ctx);
const EN = ctx.CXU.EN, miss = new Set();
for (const f of js) for (const x of read(f).matchAll(/CXU\.tr\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
  const k = x[2].replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');
  if (EN[k] == null) miss.add(path.basename(f) + ': ' + k.slice(0, 80));
}
console.log('CXU.EN missing', [...miss]);
const D = ctx.CXU.HTML, hk = new Set();
for (const h of fl.filter((f) => f.endsWith('.html'))) for (const x of read(h).matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) hk.add(x[1]);
console.log('HTML keys', hk.size, 'missing fr', [...hk].filter((k) => D.fr[k] == null), 'missing en', [...hk].filter((k) => D.en[k] == null));
const A = ctx.CXA; A.setLang('en');
const PAGES = ['shared/tours.js', 'welcome/welcome.js', 'review/review.js', 'analyse/analyse.js', 'analyse/revues.js', 'analyse/progression.js', 'analyse/trainer.js', 'analyse/drill.js', 'analyse/backup-ui.js', 'analyse/tree.js', 'shared/puzzles.js', 'analyse/board.js', 'analyse/endgames.js', 'review/story.js', 'review/blind.js', 'content/lichess-problems.js', 'popup/popup.js', 'welcome/welcome.js', 'analyse/lib/core.js'];
// textes ajoutés par les pages elles-mêmes (A.extend) : la page Analyse charge revues.js avant analyse.js, les deux partagent leurs textes
const added = new Set(PAGES.flatMap((file) => [...read(path.join(R, file)).matchAll(/A\.extend\(\{([\s\S]*?)\}\);/g)].flatMap((b) => [...b[1].matchAll(/(\w+):\s*\{\s*fr:/g)].map((x) => x[1]))));
for (const file of PAGES) {
  const src = read(path.join(R, file));
  const miss2 = [...new Set([...src.matchAll(/\bT\('([\w.]+)'/g)].map((x) => x[1]))].filter((k) => A.t(k) === k && !added.has(k));
  if (miss2.length) console.log('T missing', file, miss2);
}
for (const k of ['o309', 'o302']) console.log(k, 'fr:', D.fr[k], '| en:', D.en[k]);
console.log('rvNoStart:', A.t('rvNoStart'));
