// Vrais problèmes Lichess (aucune réponse simulée) : un point faible « fourchettes » est créé dans l'historique, puis
// « 🎯 10 problèmes » charge 10 vrais problèmes de ce thème ; pour chacun, la solution doit se jouer jusqu'au bout sur l'échiquier.
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(250); } return false; };
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host;
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(() => new Promise((r) => {
    const B = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6'], z = () => Object.fromEntries(CXReview.CLASSES.map((k) => [k, 0]));
    const P0 = () => ({ moves: 0, inacc: 0, mist: 0, miss: 0, blund: 0, loss: 0 });
    const fen6 = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', fen8 = 'r1bqkb1r/ppp2ppp/2n2n2/3pp1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 5';
    const mo = (ply, san, uci, fen, best, bestUci) => ({ ply, no: Math.floor(ply / 2) + 1, san, uci, best, bestUci, kind: 'mist', cls: 'mistake', phase: 'opening', loss: 120, ep: 0.12, motif: 'fork', how: 'missed', fen, prev: null, lines: [{ uci: bestUci, ep: 0.55 }], depth: 10 });
    const m = { key: 'li:Bbbbbbbb', at: Date.now(), me: 'w', players: { w: { name: 'moi', rating: 1500 }, b: { name: 'adv', rating: 1500 } }, opening: 'Two Knights', winner: 'black', status: '', result: '', local: false, acc: { w: 70, b: 65 }, sum: { w: Object.assign(z(), { mistake: 2 }), b: z() }, cc: null, mh: CX.Lib.hash(B), n: B.length, src: 'review', depth: 14, tc: 'rapid', title: '', folder: null };
    const rep = { v: CXA.REP_V, color: 'w', plies: B.length, acpl: 40, accuracy: 70, eval20: 10, phases: { opening: Object.assign(P0(), { moves: 6, mist: 2, loss: 240 }), middlegame: P0(), endgame: P0() }, moments: [mo(6, 'Ng5', 'f3g5', fen6, 'd4', 'd2d4'), mo(8, 'exd5', 'e4d5', fen8, 'Bxd5', 'c4d5')], endgame: null };
    chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: '' }, chessWelcomeSeen: true, cxLib: [m], ['cxRev:' + m.key]: { sans: B, evals: B.concat(['']).map(() => ({ cp: 20 })), eng: {}, depth: 14 }, ['cxRep:' + m.key]: rep }, r);
  }));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#prog`); await an.reload();
  await until(an, () => !!document.querySelector('#tab-prog [data-p="puz10"]'), 20000);
  await an.click('#tab-prog [data-p="puz10"]');
  const open = await until(an, () => !document.getElementById('trainer').hidden && document.querySelectorAll('#trainer .tdot').length > 0, 20000);
  const n = await an.evaluate(() => document.querySelectorAll('#trainer .tdot').length);
  console.log('entraîneur ouvert', open, 'problèmes', n);
  const out = [];
  for (let k = 0; k < n; k++) {
    const before = await an.evaluate(() => ({ title: document.querySelector('#trainer .trn-title').textContent, sub: document.querySelector('#trainer .trn-side .muted').textContent, msg: document.querySelector('#trainer .cxb-msg').textContent, link: (document.querySelector('#trainer .cxb-acts a') || {}).href }));
    await an.click('#trainer [data-b="sol"]');
    const ok = await until(an, () => /Solution|Meilleur coup/.test(document.querySelector('#trainer .cxb-msg').textContent) && !document.querySelector('#trainer .cxb.busy'), 30000);
    const after = await an.evaluate(() => document.querySelector('#trainer .cxb-msg').textContent);
    out.push({ k: k + 1, ok, sub: before.sub, toMove: before.msg, link: before.link, solution: after });
    if (k === 0) await an.screenshot({ path: path.join(OUT, 'real-puzzle-1.png') });
    await an.click('#trainer [data-t="next"]'); await an.waitForTimeout(300);
  }
  console.log(JSON.stringify(out, null, 1));
  console.log('fin de série', await an.evaluate(() => (document.querySelector('#trainer .trn-end p') || {}).textContent));
  console.log('erreurs de page', errs);
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
