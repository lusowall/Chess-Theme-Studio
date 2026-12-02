// Browser-free tests: classification rules, agreement with a real chess.com Game Review, accuracy compared with chess.com.
const fs = require('fs'), path = require('path'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), FIX = path.join(__dirname, '..', 'fixtures');
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8'), fixture = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const load = (files) => { const ctx = {}; ctx.globalThis = ctx; ctx.console = console; vm.createContext(ctx); files.forEach((f) => vm.runInContext(read(f), ctx)); return ctx; };

/* ---------------------------------------------------------------- brilliant / super brilliant */
const ctx = load(['analyse/vendor/chess.js', 'review/classify.js', 'review/demo.js']);
const R = ctx.CXReview, opt = { superBrilliant: true, mateMax: 12 };
function classOne(fen, san, evBefore, evAfter, eng) { // a single move, from a given position
  const Lib = ctx.ChessLib, Orig = Lib.Chess;
  class Fen extends Orig { constructor(f) { super(f || fen); } }
  ctx.ChessLib = { Chess: Fen };
  try { return R.classify({ sans: [san], evals: [evBefore, evAfter], bookPly: 0, eng: eng ? { 0: { lines: eng } } : {} }, opt).moves[0]; } finally { ctx.ChessLib = Lib; }
}
const QB8 = '3r2k1/5ppp/8/8/8/8/5PPP/1Q1R2K1 w - - 0 1', BXF7 = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1';
ok(classOne('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'Rd8#', { mate: 1 }, { mate: 1 }).cls === 'best', 'mating right away = best, never super brilliant');
ok(classOne('7k/8/5K2/8/8/8/8/6R1 w - - 0 1', 'Kf7', { mate: 3 }, { mate: 2 }).cls === 'best', 'forced mate without a sacrifice = best');
ok(classOne(QB8, 'Qb8', { mate: 3 }, { mate: 2 }).cls === 'superBrilliant', 'real queen sacrifice leading to mate = super brilliant');
ok(classOne(QB8, 'Qb8', { mate: 3 }, { mate: 2 }, [{ uci: 'b1b8', ep: 1, mate: 2 }, { uci: 'd1d8', ep: 1, mate: 2 }]).cls !== 'superBrilliant', 'super brilliant refused if another move mates just as fast');
ok(classOne(BXF7, 'Bxf7+', { cp: 10 }, { cp: 20 }).cls === 'brilliant', 'sound sacrifice in a balanced position = brilliant');
ok(classOne(BXF7, 'Bxf7+', { cp: 900 }, { cp: 900 }).cls !== 'brilliant', 'no brilliant when already clearly winning');
ok(classOne(BXF7, 'Bxf7+', { cp: 10 }, { cp: -250 }).cls !== 'brilliant', 'no brilliant for a losing sacrifice');
ok(classOne('rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2', 'dxc4', { cp: 20 }, { cp: 20 }).cls !== 'brilliant', 'a pawn given away is not enough');
// check parries found in real games: the piece left en prise already was, it is not a sacrifice (they all came out "brilliant")
const PARRIES = [['B1b2rk1/p1p2ppp/1p3q2/4n3/8/2Qp4/PP1PNKPP/R1B4R w - - 1 17', 'a8f3'], ['r1bk2nr/pppp1Qpp/8/2b5/2B1qP2/2P3P1/PPK1N2P/R1B3NR w - - 0 16', 'c4d3'], ['r3kbnr/ppp1pppp/8/3Q4/8/4B3/PPn2PPP/RN2KB1R w KQkq - 0 8', 'e1e2'], ['2k2Q2/2p3Bp/2p5/8/1P6/8/1rPK2P1/q7 b - - 0 27', 'c8b7'], ['r1b1kb2/1pp2p1Q/1n3pp1/p2p4/P2Pq3/1P4P1/2P2P1P/RN2KBNR w KQq - 1 13', 'f1e2']];
ok(PARRIES.every(([f, u]) => R.sacrificeNet(f, u) > -2), 'parrying a check while leaving an already attacked piece: not a sacrifice', PARRIES.map(([f, u]) => R.sacrificeNet(f, u)));
ok(R.sacrificeNet(BXF7, 'c4f7') <= -2, 'a real sacrifice stays a sacrifice', R.sacrificeNet(BXF7, 'c4f7'));
const D = ctx.CX_REVIEW_DEMO, eng = {}; Object.keys(D.eng || {}).forEach((k) => { eng[k] = { lines: D.eng[k] }; });
const opera = R.classify({ sans: D.sans, evals: D.evals, bookPly: D.bookPly, eng }, opt), qb8 = opera.moves[30];
ok(qb8.san === 'Qb8+' && qb8.cls === 'superBrilliant' && qb8.mateIn === 2, "Morphy's Opera Game: 16.Qb8+ super brilliant, mate in 2", { san: qb8.san, cls: qb8.cls, mateIn: qb8.mateIn });
ok(!R.classify({ sans: D.sans, evals: D.evals, bookPly: D.bookPly, eng }, { superBrilliant: false, mateMax: 12 }).moves.some((m) => m.cls === 'superBrilliant'), 'option off: no super brilliant');

/* ---------------------------------------------------------------- agreement with the chess.com Game Review taken from the real page */
const lg = fixture('UgIXtZYh.lichess.json'), cc = fixture('UgIXtZYh.chesscom.json'), sans = lg.moves.split(' '), n = sans.length;
const res = R.classify({ sans, evals: R.evalsFromLichess(lg.analysis, n), bestUcis: R.bestFromLichess(lg.analysis, n), bookPly: lg.opening.ply, eng: {} }, opt);
const fam = (x) => (['best', 'excellent', 'great', 'brilliant', 'superBrilliant', 'book', 'good'].includes(x) ? 'ok' : x === 'inaccuracy' ? 'inacc' : 'bad');
const same = res.moves.filter((m, i) => m.cls === cc[i].cls).length, near = res.moves.filter((m, i) => fam(m.cls) === fam(cc[i].cls)).length;
ok(same >= 45, 'same category as chess.com on at least 45 moves out of 75', `${same}/${n}`);
ok(near >= 62, 'same family as chess.com on at least 62 moves out of 75', `${near}/${n}`);
ok(Math.abs(res.accuracy.w - 51.9) <= 4 && Math.abs(res.accuracy.b - 46.1) <= 4, 'accuracy within 4 points of chess.com (51.9 / 46.1)', res.accuracy);
const s = res.summary.w;
ok(s.blunder === 1 && s.mistake === 2 && s.miss === 8, 'White: blunders, mistakes and misses identical to chess.com (1, 2, 8)', { blunder: s.blunder, mistake: s.mistake, miss: s.miss });

/* ---------------------------------------------------------------- opening from the chess.com address (real addresses from the public API) */
const O = (slug) => R.openingOf('https://www.chess.com/openings/' + slug), london = O('Queens-Pawn-Opening-Accelerated-London-System-2...e6-3.e3');
ok(london && london.name === "Queen's Pawn Opening Accelerated London System" && london.ply === 5, 'chess.com opening: name and end of theory (3.e3 = 5th half-move)', london);
const plies = [['Giuoco-Piano-Game-4.O-O-Nf6', 8], ['Pirc-Defense-Classical-Variation-4...Bg7-5.Bc4-O-O-6.O-O', 11], ['Scandinavian-Defense-Mieses-Kotrc-Main-Line...6.Nf3-Nf6-7.O-O-e6', 14], ['Van-t-Kruijs-Opening-1...d5', 2], ['Italian-Game', 0]];
ok(plies.every(([slug, p]) => O(slug).ply === p), 'chess.com opening: castling, "..." and name only', plies.map(([slug]) => O(slug).ply));
ok(R.openingOf(undefined) === null && R.openingOf('https://www.chess.com/openings/') === null, 'without an address: no opening');
const ccBook = R.classify({ sans, evals: R.evalsFromLichess(lg.analysis, n), bestUcis: R.bestFromLichess(lg.analysis, n), bookPly: london.ply, bookExact: true, eng: {} }, opt);
ok(ccBook.moves.every((m, i) => (m.cls === 'book') === (cc[i].cls === 'book')), 'theory from the chess.com address: exactly the "Book" moves of its Game Review', ccBook.moves.filter((m) => m.cls === 'book').length);

/* ---------------------------------------------------------------- counters (Lichess and chess.com rules), library, theme, v2.15 settings */
const Q = load(['shared/quota.js']).CX, now = Date.UTC(2026, 10, 3, 23, 30), H = 36e5, DAY = 864e5;
const u1 = Q.lichessUsage([{ t: now - H, c: 2 }, { t: now - 2 * H, c: 2 }, { t: now - 23 * H - 1, c: 1 }, { t: now - 7 * DAY, c: 2 }, { t: now - 8 * DAY, c: 2 }], { dailyLimit: 40, weekly: { limit: 200 } }, now);
ok(u1.day === 5 && u1.week === 7 && u1.cap === 40, 'Lichess: UTC day, week = today + 7 days, imported game = 2 points', u1);
const u2 = Q.lichessUsage(Array.from({ length: 67 }, (_, i) => ({ t: now - (i % 7 + 1) * DAY, c: 2 })), { dailyLimit: 40, weekly: { limit: 200 } }, now);
ok(u2.cap === 26 && !u2.hit, "Lichess: beyond 2/3 of the week, the day's limit drops to 26", u2);
ok(new Date(u1.resetAt).getUTCHours() === 0 && u1.resetAt > now, 'Lichess: reset at midnight UTC');
ok(!Q.reviewCounts({ 555: Q.localDay(now - DAY) }, '555', now) && Q.reviewCounts({ 555: Q.localDay(now) }, '555', now) && Q.reviewCounts({}, '556', now), 'chess.com: reopening the Game Review of a game reviewed on another day does not count');
const LB = load(['shared/library.js']).CX.Lib;
ok(LB.hash(['e4', 'e5']) === LB.hash(['e4', 'e5']) && LB.hash(['e4', 'e5']) !== LB.hash(['e4', 'e6']) && LB.ccOf('https://www.chess.com/game/live/186394337882?username=x') === 'live/186394337882' && LB.ccOf('/analysis/game/daily/12345678') === 'daily/12345678' && LB.ccOf('https://lichess.org/abc') === null, 'library: moves fingerprint and chess.com game recognised');
const SX = load(['shared/defaultSettings.js', 'shared/theme.js', 'shared/clock.js']).CX, th = SX.migrate(null);
ok(th.features.hub.ratingCard === true && th.features.hub.presets.chesscard && th.features.hub.presets.discord && th.features.autoLichessAnalysis.review.localDepth === 14, 'v2.15 default settings: Elo card, ChessCard, Discord, depth 14');
const old = SX.migrate({ version: '2.14.1', features: { hub: { enabled: true, ratingCard: false, presets: { chesscard: false } } } });
ok(old.features.hub.ratingCard === true && old.features.hub.presets.chesscard === false && old.features.hub.presets.discord === true, 'update: Elo card turned on once, an unticked link stays unticked', old.features.hub);
ok(SX.migrate({ version: '2.15.0', features: { hub: { ratingCard: false } } }).features.hub.ratingCard === false, 'after v2.15: the unticked Elo card stays unticked');
th.theme.board.mode = 'colors'; th.theme.pieces.bP = 'data:image/png;base64,AAAA';
const css = SX.buildThemeCSS(th);
ok(/img\.game-preview-lazy-board \{ content: url\("data:image\/svg/.test(css) && /img\.game-preview-lazy-piece\[src\*="\/bp\.png"\] \{ content: var\(--cx-bp\)/.test(css) && !/\/wk\.png/.test(css), "theme: chess.com's small home boards (custom board + pieces only)");

/* ---------------------------------------------------------------- accuracy over 36 games analysed by chess.com */
const games = fixture('dataset.json'), evals = fixture('evals.json');
let errReview = 0, errCore = 0, k = 0;
const core = load(['analyse/vendor/chess.js', 'analyse/lib/i18n.js', 'analyse/lib/core.js']).CXA;
for (const g of games) {
  const ev = evals[g.url]; if (!ev) continue;
  const r = R.classify({ sans: g.sans, evals: ev, bookPly: 0, eng: {} }, opt);
  for (const color of ['w', 'b']) {
    const y = color === 'w' ? g.aw : g.ab;
    errReview += Math.abs(r.accuracy[color] - y);
    const ng = { id: g.url, source: 'chesscom', color, result: 'd', sans: g.sans, timeClass: g.time };
    errCore += Math.abs(core.scoreGame(ng, core.replay(ng), ev).accuracy - y); k++;
  }
}
ok(k === 72, '72 sides evaluated', k);
// same search (best move and played move evaluated together, depth 14): the review's method since v2.16
const ENG = fixture('eng14.json'), evOf = (l) => (l.mate != null ? { mate: l.mate } : { cp: l.cp || 0 });
const sameInput = (g) => {
  const c = new ctx.ChessLib.Chess(), ev = [], en = {};
  g.sans.forEach((san, i) => { const color = c.turn(), d = ENG[g.url][i]; ev.push(d.lines[0] ? evOf(d.lines[0]) : { cp: 0 }); en[i] = { depth: 14, lines: d.lines.map((l) => ({ uci: l.uci, ep: R.ep(evOf(l), color) })), played: d.played ? { uci: d.played.uci, ep: R.ep(evOf(d.played), color) } : null }; c.move(san); });
  ev.push({ cp: 0 }); return { sans: g.sans, evals: ev, bookPly: 0, eng: en };
};
let errSame = 0, ks = 0;
for (const g of games) { if (!ENG[g.url]) continue; const r = R.classify(sameInput(g), opt); for (const color of ['w', 'b']) { errSame += Math.abs(r.accuracy[color] - (color === 'w' ? g.aw : g.ab)); ks++; } }
ok(ks === 72 && errSame / ks <= 2.5, 'same search: average gap with chess.com ≤ 2.5 points (2 searches: 2.43)', +(errSame / ks).toFixed(2));
const refG = games.find((g) => /186394337882/.test(g.url)), refR = R.classify(Object.assign(sameInput(refG), { bookPly: 5, bookExact: true }), opt);
const sameCls = refR.moves.filter((m, i) => m.cls === cc[i].cls).length;
ok(sameCls >= 48 && refR.moves.every((m) => m.same || m.cls === 'book' || m.legal === 1), "same search: chess.com's category on at least 48 moves out of 75", `${sameCls}/75`);
ok(errReview / k <= 3.2, 'review: average gap with chess.com ≤ 3.2 points', +(errReview / k).toFixed(2));
ok(errCore / k <= 3.2, 'Analysis page: average gap with chess.com ≤ 3.2 points', +(errCore / k).toFixed(2));

/* ---------------------------------------------------------------- v2.17: overview (Progress) based on the review's classification */
const refIn = Object.assign(sameInput(refG), { bookPly: 5, bookExact: true }), refEntry = { key: 'cc:live/186394337882', me: 'w', opening: 'London' };
const rep = core.scoreFromReview(refEntry, refIn, refR), mine = refR.moves.filter((m) => m.color === 'w');
const errs = mine.filter((m) => ['blunder', 'mistake', 'miss'].includes(m.cls));
ok(rep.v === core.REP_V && rep.moments.length === errs.length && rep.moments.every((x, i) => x.ply === errs[i].ply && x.cls === errs[i].cls), "overview: exactly the review's blunders, mistakes and misses", { bilan: rep.moments.map((x) => x.ply), revue: errs.map((m) => m.ply) });
const phSum = ['opening', 'middlegame', 'endgame'].reduce((t, p) => t + rep.phases[p].moves, 0), cnt = (c) => ['opening', 'middlegame', 'endgame'].reduce((t, p) => t + rep.phases[p][c], 0);
ok(phSum === mine.length && cnt('blund') === refR.summary.w.blunder && cnt('mist') === refR.summary.w.mistake && cnt('miss') === refR.summary.w.miss && cnt('inacc') === refR.summary.w.inaccuracy, 'overview: each move counted once, review categories per phase', { coups: phSum, phases: rep.phases });
ok(rep.accuracy === refR.accuracy.w && rep.moments.every((x) => x.fen && x.bestUci && Array.isArray(x.lines) && x.lines.length && x.depth === 14), 'overview: same accuracy as the review, each mistake with its position, the right move and the engine lines', rep.accuracy);
const bil = core.buildBilan([Object.assign({}, rep, { id: 'vs ali8-10', label: 'vs ali8-10', key: refEntry.key, result: 'w' }), Object.assign({}, rep, { id: 'bis', label: 'bis', key: 'k2', result: 'l' })], { username: 'x', platform: 'chesscom' });
ok(bil.phases.middlegame.miss === 2 * rep.phases.middlegame.miss && bil.mistakes.every((m) => m.key && m.ply != null && m.game) && bil.totals.w === 1 && bil.totals.l === 1, 'overview of several games: misses counted, each mistake knows where to reopen', bil.mistakes.slice(0, 2).map((m) => [m.game, m.key, m.ply]));
ok(LB.tcOf('daily') === 'long' && LB.tcOf('classical') === 'long' && LB.tcOf('ultraBullet') === 'bullet' && LB.tcOf('blitz') === 'blitz' && LB.tcOf('other') === null && LB.methodOf({ local: true }) === 'local' && LB.methodOf({}) === 'lichess', 'history: time controls reduced to 4 (bullet, blitz, rapid, long), method via Lichess / local');
const ce = LB.compactEng({ 3: { depth: 14, lines: [{ uci: 'e2e4', ep: 0.512345678, cp: 20, mate: null, pv: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1'.split(' ') }], played: { uci: 'd2d4', ep: 0.5, cp: 10 } } });
ok(ce[3].lines[0].ep === 0.5123 && ce[3].lines[0].pv.length === 8 && ce[3].played.mate === null, 'engine lines kept compact (4 decimals, 8 moves)', ce[3]);
const HB = load(['shared/hublinks.js']).CX, pre = (id) => HB.HUB_PRESETS.find((p) => p.id === id);
ok(pre('openchess') && pre('openchess').url === 'https://www.openchess.app/library' && pre('chesstempo') && th.features.hub.presets.openchess && th.features.hub.presets.chesstempo && ['listudy', 'chesstactics', 'wintrchess', 'chessmonitor'].every(pre), 'hub: OpenChess and ChessTempo ticked by default, niche resources in the catalogue');
ok(SX.migrate({ version: '2.16.0', features: { hub: { presets: { chesstempo: false, chesscard: true } } } }).features.hub.presets.chesstempo === false && SX.migrate({ version: '2.16.0', features: { hub: { presets: { chesscard: true } } } }).features.hub.presets.openchess === true, 'update: an unticked link stays unticked, OpenChess shows up for the others');

/* ---------------------------------------------------------------- v2.18: clock, time management, positions of the day */
ok(JSON.stringify(LB.clocksOf('1. d4 {[%clk 0:03:00]} 1... d5 {[%clk 0:02:59.6]} 2. c4 {[%clk 1:00:01]}')) === '[180,179.6,3601]' && LB.clocksOf('1. e4 e5') === null, 'clock read from the chess.com PGN (time left after each half-move)');
ok(JSON.stringify(LB.tcParse('180+2')) === '{"base":180,"inc":2}' && JSON.stringify(LB.tcParse('600')) === '{"base":600,"inc":0}' && LB.tcParse('1/86400') === null && LB.tcParse('') === null, 'numeric time control: 180+2, 600; correspondence ignored');
const clk = refG.sans.map((_, i) => Math.max(1, Math.round((180 - 2.6 * i) * 10) / 10)); // White drops under 27 s (15% of 3 min) at the 60th half-move
const repT = core.scoreFromReview(Object.assign({}, refEntry, { tcs: '180' }), Object.assign({}, refIn, { clk }), refR), tm = repT.time;
const ttPlies = repT.moments.filter((x) => x.tt).map((x) => x.ply);
ok(tm && tm.n === mine.length && tm.err === errs.length && tm.ttErr === 2 && JSON.stringify(ttPlies) === '[62,70]' && tm.inTT === 8 && tm.tt === 27, 'time management: moves played, mistakes, time trouble (under 15% of the time) from the clock', { n: tm && tm.n, err: tm && tm.err, ttErr: tm && tm.ttErr, ttPlies, inTT: tm && tm.inTT });
ok(repT.moments.every((x) => x.left === clk[x.ply] && Math.abs(x.spent - (clk[x.ply - 2] - clk[x.ply])) < 0.05) && tm.fast === 0, 'each mistake knows the time left and the time spent on the move', repT.moments.slice(0, 2).map((x) => [x.left, x.spent]));
const ts = core.timeStats([Object.assign({}, repT, { flag: 'me' }), Object.assign({}, repT), Object.assign({}, rep)]);
ok(ts.games === 2 && ts.flagged === 1 && Math.abs(ts.ttShare - 0.2) < 1e-9 && Math.abs(ts.rateTT - 0.25) < 1e-9 && ts.avg.middlegame > 4 && ts.avg.middlegame < 5.2, 'time management over several games: share of mistakes in time trouble, games lost on time', { games: ts.games, ttShare: ts.ttShare, rateTT: ts.rateTT, flagged: ts.flagged });
ok(core.scoreFromReview(refEntry, refIn, refR).time === null, 'without a clock: no time management (nothing made up)');
const DRL = load(['analyse/drill.js']).CXDrill, now0 = Date.UTC(2026, 10, 4, 12); // DAY: already defined above (864e5)
const c1 = DRL.next(undefined, 'clean', now0), c2 = DRL.next({ b: 3, n: 4, ok: 3 }, 'clean', now0), c3 = DRL.next({ b: 3, n: 4, ok: 3 }, 'solved', now0), c4 = DRL.next({ b: 5, n: 9, ok: 8 }, 'shown', now0);
ok(c1.b === 1 && c1.due === now0 + DAY && c2.b === 4 && c2.due === now0 + 14 * DAY && c2.ok === 4 && c3.b === 2 && c3.due === now0 + 3 * DAY && c4.b === 1 && c4.due === now0 + DAY && c4.n === 10, 'spaced repetition: found = later (1, 3, 7, 14… days), with a hint = one box down, solution seen = tomorrow', { c1: c1.b, c2: c2.b, c3: c3.b, c4: c4.b });
const poolD = [{ id: 'a', at: 5, loss: 100 }, { id: 'b', at: 4, loss: 300 }, { id: 'c', at: 3, loss: 50 }, { id: 'd', at: 9, loss: 10 }, { id: 'e', at: 9, loss: 500 }, { id: 'f', at: 1, loss: 900 }, { id: 'g', at: 2, loss: 1 }];
const stD = { a: { b: 2, due: now0 - 2 * DAY }, b: { b: 1, due: now0 - 5 * DAY }, c: { b: 4, due: now0 + 3 * DAY } };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; // fixed random draw for the test
const sesD = DRL.session(poolD, stD, now0, 5, rnd).map((p) => p.id), cntD = DRL.counts(poolD, stD, now0), freshIds = ['d', 'e', 'f', 'g'];
const ses10 = DRL.session(poolD, stD, now0, 10, rnd).map((p) => p.id).sort().join(), many = DRL.session(poolD, Object.fromEntries(poolD.map((p, i) => [p.id, { b: 1, due: now0 - (i + 1) * DAY }])), now0, 5, rnd).map((p) => p.id).sort().join();
ok(sesD.length === 5 && sesD.includes('a') && sesD.includes('b') && sesD.filter((x) => freshIds.includes(x)).length === 3 && cntD.due === 2 && cntD.fresh === 4 && cntD.learned === 1, 'daily session: the positions to review first, topped up at random with new ones', { sesD, cntD });
ok(ses10 === 'a,b,d,e,f,g' && many === 'c,d,e,f,g' && DRL.sizeOf(15) === 15 && DRL.sizeOf(7) === 5, 'session of 5, 10, 15 or 20; too many positions to review: the most overdue go first', { ses10, many });
const orders = new Set(Array.from({ length: 6 }, () => DRL.session(poolD, {}, now0, 5, rnd).map((p) => p.id).join()));
ok(orders.size > 1, 'drawn at random: not always the same ones, nor in the same order', [...orders]);
ok(DRL.todayOf({ dues: [now0 - 1, now0 - 2, now0 + DAY], fresh: 10 }, now0) === 5 && DRL.todayOf({ dues: [now0 - 1, now0 + DAY], fresh: 1 }, now0) === 2 && DRL.todayOf(null, now0) === 0 && DRL.todayOf({ dues: [], fresh: 30, size: 15 }, now0) === 15, 'hub: number of positions of the day (at most the size of a session)');

/* ---------------------------------------------------------------- v2.19: leaving the theory, opening book */
ok(rep.book && rep.book.ply === 5 && rep.book.mine === false && refR.moves[4].cls === 'book' && refR.moves[5].cls !== 'book', 'leaving the theory: the move after the last book move (3…, the opponent)', rep.book);
const BK = load(['review/bookkey.js', 'review/book.js']), START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', bk = BK.CX_BOOK.pos[BK.CXBookKey(START_FEN)];
ok(bk && bk[0] === '|' && /e2e4:\d+/.test(bk) && /d2d4:\d+/.test(bk), 'opening book: the theory moves from the starting position', (bk || '').slice(0, 60));
ok(BK.CXBookKey(START_FEN) === BK.CXBookKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 3 9') && BK.CXBookKey(START_FEN) !== BK.CXBookKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1'), 'book: the key ignores the move counters, not the side to move');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
