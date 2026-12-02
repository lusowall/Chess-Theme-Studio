// Affinage : grille plus fine, plafond par coup, traitement des mats, et contrôle sur les vraies évaluations Lichess.
const fs = require('fs'), path = require('path');
const games = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'dataset.json'), 'utf8'));
const evals = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'evals.json'), 'utf8'));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rows = []; for (const g of games) { const ev = evals[g.url]; if (!ev) continue; rows.push({ g, ev, c: 'w', y: g.aw, r: g.wr }); rows.push({ g, ev, c: 'b', y: g.ab, r: g.br }); }
const win = (e, K, M) => (e.mate != null && e.mate !== 0 ? (M == null ? (e.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-K * (e.mate > 0 ? M : -M)))) : 100 / (1 + Math.exp(-K * clamp(e.cp || 0, -1500, 1500))));
const meanLoss = (s, K, M, cap) => { let t = 0, n = 0; for (let i = 0; i + 1 < s.ev.length; i++) { if ((i % 2 === 0 ? 'w' : 'b') !== s.c) continue; const wb = win(s.ev[i], K, M), wa = win(s.ev[i + 1], K, M); t += Math.min(cap, Math.max(0, s.c === 'w' ? wb - wa : wa - wb)); n++; } return t / Math.max(1, n); };
const mae = (f, set) => set.reduce((x, s) => x + Math.abs(f(s) - s.y), 0) / set.length;
const grid = []; for (const K of [0.0015, 0.00175, 0.002, 0.00225, 0.0025, 0.00275, 0.003, 0.00368208]) for (const a of [0.06, 0.07, 0.08, 0.09, 0.095, 0.1, 0.105, 0.11, 0.12, 0.13, 0.14, 0.16]) for (const M of [null, 2000, 1500]) for (const cap of [100, 60, 40, 30, 25]) grid.push({ K, a, M, cap });
const model = (p) => (s) => 100 * Math.exp(-p.a * meanLoss(s, p.K, p.M, p.cap));
const res = grid.map((p) => ({ ...p, e: mae(model(p), rows) })).sort((x, y) => x.e - y.e);
console.log('Top 8 :'); res.slice(0, 8).forEach((r) => console.log(JSON.stringify(r)));
// validation croisée, 6 plis, par partie
const folds = [0, 1, 2, 3, 4, 5].map((k) => rows.filter((s, i) => Math.floor(i / 2) % 6 === k)); let cv = 0;
folds.forEach((test, k) => { const train = folds.filter((_, j) => j !== k).flat(); let b = null; for (const p of grid) { const e = mae(model(p), train); if (!b || e < b.e) b = { ...p, e }; } cv += mae(model(b), test) * test.length; });
console.log('validation croisée fine : écart', (cv / rows.length).toFixed(2));
// sur les vraies évaluations Lichess
const lg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'UgIXtZYh.lichess.json'), 'utf8'));
const lev = [{ cp: 15 }]; let last = { cp: 15 }; lg.analysis.forEach((a) => { if (a.mate != null || a.eval != null) last = a.mate != null ? { mate: a.mate } : { cp: a.eval }; lev.push({ ...last }); });
if (lev.length) lev[lev.length - 1] = { mate: 1 };
for (const p of [{ K: 0.002, a: 0.1, M: null, cap: 100 }, res[0], res[1], res[2]]) console.log('Ta partie, évals Lichess, 51.9/46.1 attendus', JSON.stringify(p), '->', ['w', 'b'].map((c) => model(p)({ ev: lev, c }).toFixed(1)).join(' / '), ' | évals locales ->', ['w', 'b'].map((c) => model(p)(rows.find((s) => /186394337882/.test(s.g.url) && s.c === c)).toFixed(1)).join(' / '));
