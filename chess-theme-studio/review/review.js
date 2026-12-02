/* Page de revue « à la chess.com » : reçoit l'analyse de Lichess (ou lance Stockfish en local), reclasse chaque coup
   (brillant, excellent, théorique, meilleur, très bien, bon, imprécision, erreur, manqué, gaffe) et affiche le tout.
   En plus : réessayer un coup raté, expliquer une erreur, lecture automatique, historique des revues, jouer une position contre le
   moteur, PGN annoté. Les flèches du meilleur coup sont revérifiées 4 coups plus profond quand on s'arrête sur un coup ou une position. */
(function () {
  'use strict';
  const A = globalThis.CXA, R = globalThis.CXReview, CX = globalThis.CX, Chess = globalThis.ChessLib.Chess;
  const T = A.t, $ = (id) => document.getElementById(id);
  const FILES = 'abcdefgh', START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const params = new URLSearchParams(location.search);
  const gameId = (params.get('id') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12), isDemo = params.get('demo') === '1';
  const localKey = (params.get('local') || '').replace(/[^\w-]/g, '').slice(0, 40), savedKey = (params.get('saved') || '').slice(0, 60), wantHistory = params.get('history') === '1';
  const me = params.get('o') === 'b' ? 'b' : 'w';
  const PLAYERS = { w: { name: params.get('wn') || '', rating: +params.get('wr') || 0 }, b: { name: params.get('bn') || '', rating: +params.get('br') || 0 } };
  const ccParam = /^(live|daily)\/\d{4,15}$/.test(params.get('cc') || '') ? params.get('cc') : null; // partie chess.com d'origine (bibliothèque)
  // ce que chess.com dit de la partie (cadence, vainqueur, date) : pour ranger la revue dans l'historique et le filtrer
  const INFO = { tc: CX.Lib.tcOf(params.get('tc')), w: /^(white|black|draw)$/.test(params.get('gw') || '') ? params.get('gw') : null, t: Math.max(0, Math.min(4e12, +params.get('gt') || 0)) };
  const startPly = Math.max(0, Math.min(1000, Math.round(+params.get('p') || 0))); // ouvrir la revue sur ce coup (depuis la page Analyse)

  let S = CX.migrate(null), G = null, RES = null, input = null, cur = 0, flip = me === 'b', showArrow = (() => { try { return localStorage.getItem('cxArrow') !== '0'; } catch (e) { return true; } })(), ready = false, localRunning = false, pollStop = false, gen = 0, tab = 'moves', accShown = false;
  let mode = null, retry = null, preview = null, explainOn = false, explainTok = 0, autoT = 0, saveKey = gameId ? 'li:' + gameId : '', meColor = me;
  let blind = null, blindAsked = false, BLIND_ST = {}, libLevel = null, openedSrc = null; // analyse à l'aveugle : { labels, pending } ; cxBlind ; ton niveau d'après l'historique ; d'où vient la revue rouverte (null : analysée ici)
  let explore = null, xsel = null, theoryOn = false, THEORY = null, THEORY_E = null, THEORY_AT = null; // exploration libre : { base (coup de la partie d'où l'on part), line: [coups joués], idx (coups affichés) }
  const EXPL = {};
  const reviewCfg = () => Object.assign({ superBrilliant: false, engine: true, closeTab: true }, (S.features.autoLichessAnalysis || {}).review);
  const MV = () => (RES ? RES.moves : G.rp);
  const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];
  const NOTABLE = ['superBrilliant', 'brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  const PLAYED_BEST = ['best', 'book', 'brilliant', 'superBrilliant', 'great', 'forced']; // le coup joué était le bon : pas de flèche
  const playerName = (c) => (G.players && G.players[c] && G.players[c].name) || (c === meColor ? T('rvYou') : T('rvOpp'));
  const improvable = (m) => m && m.bestUci && !PLAYED_BEST.includes(m.cls); // un meilleur coup existait : flèche, réessayer, expliquer

  /* ------------------------------------------------------------ utilitaires */
  function replay(sans) {
    const c = new Chess(), out = [];
    for (const s of sans) {
      let m; try { m = c.move(s); } catch (e) { m = null; }
      if (!m) throw new Error('coup illégal : ' + s);
      out.push({ san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to: m.to, color: m.color, fenAfter: c.fen() });
    }
    return out;
  }
  const sanOf = (fen, uci) => { try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch (e) { return uci; } };
  /* suite de coups (UCI ou SAN) jouée depuis fen : [{ san, no, color, fen, from, to }] */
  function lineFrom(fen, moves, max) {
    const c = new Chess(fen), out = [];
    for (const mv of (moves || []).slice(0, max || 8)) {
      let m; try { m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv) ? c.move({ from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] }) : c.move(mv); } catch (e) { m = null; }
      if (!m) break;
      const parts = c.fen().split(' ');
      out.push({ san: m.san, color: m.color, no: m.color === 'w' ? +parts[5] : +parts[5] - 1, fen: c.fen(), from: m.from, to: m.to });
    }
    return out;
  }
  function fmtEval(e) {
    if (!e) return '–';
    if (e.terminal) return e.mate != null ? '#' : '½';
    if (e.mate != null && e.mate !== 0) return (e.mate > 0 ? '+' : '−') + 'M' + Math.abs(e.mate);
    const v = (e.cp || 0) / 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  }
  function fenGrid(fen) {
    const map = {}; fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { map[FILES[f] + (8 - r)] = { color: ch === ch.toUpperCase() ? 'w' : 'b', type: ch.toLowerCase() }; f++; } } });
    return map;
  }
  const pieceUrl = (p) => { const k = p.color + p.type.toUpperCase(); return (CX.themeOn(S) && S.theme && S.theme.pieces && S.theme.pieces[k]) || (globalThis.CX_DEFAULT_PIECES && CX_DEFAULT_PIECES[k]) || ''; };
  function countUp(el, to) {
    if (to == null) { el.textContent = '–'; return; }
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { el.textContent = to.toFixed(1); return; }
    const t0 = performance.now(), D = 700;
    (function f(t) { const k = Math.min(1, (t - t0) / D); el.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(1); if (k < 1) requestAnimationFrame(f); })(t0);
  }
  const baseFen = (p) => (p === 0 ? START : G.rp[p - 1].fenAfter);
  const xFen = () => (explore.idx ? explore.line[explore.idx - 1].fen : baseFen(explore.base));
  const shownFen = () => (mode === 'retry' ? retry.game.fen() : mode === 'preview' ? preview.fen : mode === 'explore' ? xFen() : mode === 'vs' ? vs.game.fen() : baseFen(cur));

  /* ------------------------------------------------------------ rendu */
  function arrowSvg(uci, color) {
    const c = (s) => [(flip ? 7 - FILES.indexOf(s[0]) : FILES.indexOf(s[0])) + .5, (flip ? +s[1] - 1 : 8 - +s[1]) + .5];
    const [x1, y1] = c(uci.slice(0, 2)), [x2, y2] = c(uci.slice(2, 4)), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, hd = .42, bx = x2 - ux * hd, by = y2 - uy * hd;
    return `<svg class="arrow" viewBox="0 0 8 8"><line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width=".2" stroke-linecap="round" opacity=".9"/><polygon points="${x2},${y2} ${bx - uy * .22},${by + ux * .22} ${bx + uy * .22},${by - ux * .22}" fill="${color}" opacity=".9"/></svg>`;
  }
  function renderBoard() {
    const fen = shownFen(), grid = fenGrid(fen);
    let last = null, col = '#f7ec5a', badge = null, arrowUci = null, arrowCol = '#81b64c';
    if (mode === 'retry') {
      if (retry.last) { last = retry.last; col = retry.checking ? '#8a8780' : R.COLORS[retry.solvedCls || 'best']; badge = retry.checking ? 'loading' : retry.solvedCls; }
      else if (retry.i) { last = MV()[retry.i - 1]; if (RES) col = R.COLORS[last.cls]; }
      if (retry.showBest) arrowUci = retryBest();
    } else if (mode === 'preview') {
      last = preview.last; col = '#5c8bb0';
    } else if (mode === 'vs') {
      last = vs.last; col = '#d9a441'; // contre le moteur : ni classe, ni flèche, ni évaluation
    } else if (mode === 'explore') {
      const x = explore.idx ? explore.line[explore.idx - 1] : null;
      if (x) { last = x; col = x.cls ? R.COLORS[x.cls] : '#5c8bb0'; badge = x.cls || null; }
      const nx = bestNow(fen); if (showArrow && nx) { arrowUci = nx; arrowCol = '#4a8fe0'; } // le meilleur coup à jouer maintenant, en bleu
    } else if (cur) {
      last = MV()[cur - 1];
      if (RES && !blind) { col = R.COLORS[last.cls]; badge = last.cls; if (showArrow && improvable(last)) arrowUci = last.bestUci; }
    }
    const selSq = mode === 'retry' ? retry.sel : xsel, selGame = selSq ? (mode === 'retry' ? retry.game : new Chess(fen)) : null;
    const targets = selGame ? selGame.moves({ square: selSq, verbose: true }).map((m) => m.to) : [];
    const wrong = mode === 'retry' && retry.wrong;
    const th = (CX.themeOn(S) && S.theme && S.theme.board) || {}, useColors = th.mode === 'colors', useImg = th.mode === 'image' && th.boardBgImage;
    const l = useColors ? th.lightSquareColor : '#ebecd0', d = useColors ? th.darkSquareColor : '#739552';
    const playable = mode === 'retry' ? !retry.done : !!G && mode !== 'preview';
    let h = `<div class="bd${useImg ? ' img' : ''}${playable ? ' play' : ''}${wrong ? ' wrong' : ''}" style="--l:${l};--d:${d};${useImg ? `background-image:url('${th.boardBgImage}')` : ''}">`;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const file = flip ? 7 - f : f, rank = flip ? r : 7 - r, sq = FILES[file] + (rank + 1), dark = (file + rank) % 2 === 0, p = grid[sq];
      const isTo = last && last.to === sq, isFrom = last && last.from === sq, cls = ['sq', dark ? 'dk' : 'lt'];
      if (selSq === sq) cls.push('sel'); if (targets.includes(sq)) cls.push(p ? 'cap' : 'tgt');
      if (mode === 'retry') { if (retry.hint === sq) cls.push('hint'); if (retry.bad === sq) cls.push('bad'); }
      // mauvais coup (réessayer) : la pièce part sur la case visée, marquée d'une croix rouge, puis revient
      const ghost = wrong && wrong.to === sq ? `<i class="pc wpc" style="background-image:url('${wrong.url}');--dx:${(FILES.indexOf(wrong.from[0]) - FILES.indexOf(wrong.to[0])) * (flip ? -1 : 1)};--dy:${(+wrong.to[1] - +wrong.from[1]) * (flip ? -1 : 1)}"></i><span class="xbad">✕</span>` : '';
      h += `<div class="${cls.join(' ')}" data-s="${sq}">${isTo || isFrom ? `<i class="tint" style="--c:${col}"></i>` : ''}`
        + (p ? `<i class="pc${wrong && wrong.from === sq ? ' gone' : ''}" style="background-image:url('${pieceUrl(p)}')"></i>` : '') + ghost
        + (f === 0 ? `<b class="co rk">${rank + 1}</b>` : '') + (r === 7 ? `<b class="co fl">${FILES[file]}</b>` : '')
        + (isTo && badge ? (badge === 'loading' ? '<span class="bdg ld"><i class="spinb"></i></span>' : `<span class="bdg">${R.icon(badge, '100%')}</span>`) : '') + '</div>';
    }
    $('board').innerHTML = h + (arrowUci ? arrowSvg(arrowUci, arrowCol) : '') + drawSvg() + '</div>';
    // barre d'évaluation
    const e = mode === 'vs' || blind ? null : mode === 'explore' ? xEval() : RES ? RES.evals[cur] : null, ep = e ? R.ep(e, 'w') : .5, bar = $('evalbar');
    bar.classList.toggle('off', mode === 'vs' || !!blind);
    $('evalFill').style.height = (ep * 100).toFixed(1) + '%';
    bar.classList.toggle('flip', flip);
    const whiteEnd = ep >= .5;
    bar.classList.toggle('blk', !whiteEnd);
    const sp = $('evalTxt'); sp.textContent = e ? fmtEval(e) : '';
    const atBottom = flip ? !whiteEnd : whiteEnd; // le chiffre se place du côté du camp qui est mieux
    sp.style.bottom = atBottom ? '3px' : 'auto'; sp.style.top = atBottom ? 'auto' : '3px';
    renderBars(); renderComment(); renderExplain(); markMoveList(); if (RES && !blind) renderGraph();
    deepenShown();
  }
  const PIECES_START = { q: 1, r: 2, b: 2, n: 2, p: 8 }, PIECE_VALUE = { q: 9, r: 5, b: 3, n: 3, p: 1 };
  const balanceOf = (fen, color) => { let s = 0; for (const ch of fen.split(' ')[0]) if (/[a-z]/i.test(ch)) s += ((ch === ch.toUpperCase()) === (color === 'w') ? 1 : -1) * (PIECE_VALUE[ch.toLowerCase()] || 0); return s; };
  /* pièces prises par chaque camp + avantage matériel, d'après la position affichée */
  function material(fen) {
    const left = { w: {}, b: {} }, out = { w: '', b: '' }; let diff = 0;
    for (const ch of fen.split(' ')[0]) if (/[a-z]/i.test(ch)) { const side = left[ch === ch.toUpperCase() ? 'w' : 'b'], t = ch.toLowerCase(); side[t] = (side[t] || 0) + 1; }
    for (const t of Object.keys(PIECES_START)) {
      diff += PIECE_VALUE[t] * ((left.w[t] || 0) - (left.b[t] || 0));
      [['w', 'b'], ['b', 'w']].forEach(([c, opp]) => { for (let i = (left[opp][t] || 0); i < PIECES_START[t]; i++) out[c] += `<i class="cp" style="background-image:url('${pieceUrl({ color: opp, type: t })}')"></i>`; });
    }
    if (diff > 0) out.w += `<span class="df">+${diff}</span>`; else if (diff < 0) out.b += `<span class="df">+${-diff}</span>`;
    return out;
  }
  function renderBars() {
    const mat = material(shownFen()), rating = (c) => (G.players && G.players[c] && G.players[c].rating ? `<span class="rt muted">${G.players[c].rating}</span>` : '');
    const who = (c) => `<span class="dot ${c}" title="${esc(T(c === 'w' ? 'white' : 'black'))}"></span><span class="nm">${esc(playerName(c))}</span>${rating(c)}<span class="cap">${mat[c]}</span>`;
    const acc = (c) => (RES && !blind && RES.accuracy[c] != null ? `<span class="acc" title="${esc(T('rvAcc'))}">${RES.accuracy[c].toFixed(1)}</span>` : '');
    const bottom = flip ? 'b' : 'w', top = bottom === 'w' ? 'b' : 'w';
    $('pbarTop').innerHTML = who(top) + acc(top); $('pbarBot').innerHTML = who(bottom) + acc(bottom);
  }
  /* la flèche verte vient du calcul de la revue ; pour les coups que la revue ne vérifie pas (bon, très bien…) ou pas encore, une vérification
     4 coups plus profond quand tu restes sur le coup : si le moteur trouve mieux, la flèche et la classe changent */
  const DEEP = new Set(); let deepT = 0;
  function deepenShown() {
    clearTimeout(deepT);
    if (mode || blind || !RES || !cur || isDemo || autoT || !reviewCfg().engine) return;
    const i = cur - 1, m = RES.moves[i]; if (!improvable(m) || DEEP.has(i)) return;
    const DV = Math.min(20, reviewDepth() + 4), e = input.eng && input.eng[i]; if (((e && e.depth) || 0) >= DV) return;
    deepT = setTimeout(() => {
      if (cur - 1 !== i || mode) return;
      DEEP.add(i);
      withEngine((en) => analysePly(i, DV, en)).then(() => { refresh(); saveReview(); }, () => DEEP.delete(i));
    }, 500);
  }
  function renderComment() {
    const el = $('comment'); el.classList.remove('super', 'try', 'ko');
    if (mode === 'retry') return renderRetryComment(el);
    if (mode === 'explore') return renderExploreComment(el);
    if (mode === 'vs') return renderVsComment(el);
    if (blind) return renderBlindComment(el);
    if (cur === 0) { el.style.setProperty('--c', '#555'); el.innerHTML = `<div class="c-main"><div class="t">${esc(T('rvStart'))}</div><div class="s">${esc(T('rvKeys'))}</div></div>`; return; }
    const m = MV()[cur - 1];
    if (!RES) { el.style.setProperty('--c', '#555'); el.innerHTML = `<div class="c-main"><div class="t">${esc(m.san)}</div></div>`; return; }
    const cls = m.cls, sub = [];
    if (improvable(m)) sub.push(T('rvBestWas', { m: sanOf(m.fenBefore, m.bestUci) }));
    if ((cls === 'brilliant' || cls === 'superBrilliant') && m.sacNet != null) sub.push(T('rvSacrifice', { n: Math.round(-m.sacNet) }));
    if (cls === 'great' && m.gap) sub.push(T('rvOnlyMove', { n: Math.round(m.gap * 100) }));
    const th = theoryExit(); if (th && th.ply === cur - 1) sub.push(T(th.mine ? 'rvThMine' : 'rvThOpp') + (th.line.ucis.length ? ' · ' + T('rvThSug', { m: sanOf(m.fenBefore, th.line.ucis[0]) }) : ''));
    el.style.setProperty('--c', R.COLORS[cls]);
    if (cls === 'superBrilliant') el.classList.add('super');
    const chip = `<span class="evchip ${R.ep(m.evalAfter, 'w') >= .5 ? 'w' : 'b'}">${esc(fmtEval(m.evalAfter))}</span>`;
    const acts = improvable(m) ? `<div class="c-acts"><button class="sbtn" data-act="retry">${esc(T('rvTry'))}</button><button class="sbtn${explainOn ? ' on' : ''}" data-act="explain">${esc(T('rvExplain'))}</button></div>` : '';
    el.innerHTML = `${R.icon(cls, 32)}<div class="c-main"><div class="t">${esc(T('ct_' + cls, { m: m.san, mate: T('rvMateIn', { n: m.mateIn || '' }) }))}</div>${sub.length ? `<div class="s">${esc(sub.join(' · '))}</div>` : ''}${acts}</div>${chip}`;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }
  function renderMoveList() {
    const mv = MV(); let h = '<div class="ml">';
    for (let i = 0; i < mv.length; i += 2) {
      h += `<span class="no">${i / 2 + 1}.</span>`;
      for (const k of [i, i + 1]) {
        if (!mv[k]) { h += '<span></span>'; continue; }
        const cls = RES && !blind ? mv[k].cls : null, ic = cls && NOTABLE.includes(cls) ? R.icon(cls, 15) : '', yl = blind && blind.labels[k];
        h += `<button class="mv" data-p="${k + 1}" ${cls && NOTABLE.includes(cls) ? `style="color:${R.COLORS[cls]}"` : ''}>${ic}<span>${esc(mv[k].san)}</span>${yl ? `<i class="bll">${BL.GLYPH[yl]}</i>` : ''}</button>`;
      }
    }
    $('movelist').innerHTML = h + '</div>';
  }
  function markMoveList() {
    document.querySelectorAll('#movelist .mv').forEach((b) => b.classList.toggle('on', +b.dataset.p === cur));
    // on fait défiler le panneau, jamais la page : scrollIntoView déplacerait aussi la fenêtre, loin du plateau
    const on = document.querySelector('#movelist .mv.on'); if (!on || !on.offsetParent) return;
    const box = $('panes'), r = on.getBoundingClientRect(), br = box.getBoundingClientRect();
    if (r.top < br.top + 6) box.scrollTop -= br.top + 6 - r.top; else if (r.bottom > br.bottom - 6) box.scrollTop += r.bottom - br.bottom + 6;
  }
  const myMistakes = () => (RES ? RES.moves.filter((m) => m.color === meColor && BAD.includes(m.cls) && m.bestUci).map((m) => m.ply) : []);
  function renderSummary() {
    const sm = RES.summary, o = reviewCfg(), rows = R.CLASSES.filter((k) => k !== 'forced' && (k !== 'superBrilliant' || o.superBrilliant || isDemo));
    const head = (c) => `<div class="hd" title="${esc(T(c === 'w' ? 'white' : 'black'))}"><span class="dot ${c}"></span><span class="nm">${esc(playerName(c))}</span></div>`;
    const acc = (c) => `<div class="accv ${c === meColor ? 'me' : ''}" data-acc="${RES.accuracy[c] == null ? '' : RES.accuracy[c]}">–</div>`;
    let h = `<div class="sumgrid"><div></div>${head('w')}<div></div>${head('b')}<div class="lb2 accl">${esc(T('rvAcc'))}</div>${acc('w')}<div></div>${acc('b')}`;
    rows.forEach((k) => {
      const a = sm.w[k], b = sm.b[k], col = R.COLORS[k], num = (n) => `<div class="n ${n ? '' : 'z'}"${n ? ` style="color:${col}"` : ''}>${n}</div>`;
      h += `<div class="rw" title="${esc(T('cd_' + k))}"><div class="lb2">${esc(T('cl_' + k))}</div>${num(a)}<div class="ic">${R.icon(k, 20)}</div>${num(b)}</div>`;
    });
    $('summary').innerHTML = h + '</div>';
    // le chiffre ne s'anime qu'à la première apparition, pas à chaque mise à jour du moteur local
    document.querySelectorAll('#summary .accv').forEach((v) => { const to = v.dataset.acc === '' ? null : +v.dataset.acc; if (accShown) v.textContent = to == null ? '–' : to.toFixed(1); else countUp(v, to); });
    accShown = true;
  }
  /* barre d'action (au-dessus des onglets) : rejouer / reprendre mes erreurs, problèmes Lichess, sortie de la théorie */
  function renderActs() {
    const bar = $('actbar'); if (!RES || isDemo) { bar.hidden = true; return; }
    const n = myMistakes().length, pb = $('btn-practice'), pr = practiceState();
    pb.hidden = !n; pb.classList.toggle('resume', !!pr); pb.textContent = pr ? T('rvPracticeResume', { a: pr.k + 1, b: pr.list.length }) : T('rvPractice', { n });
    const pz = $('btn-puzzles'); pz.hidden = !myErrors().length; pz.textContent = T('rvPuzBtn');
    const th = theoryExit(), tb = $('btn-theory'); tb.hidden = !th;
    if (th) tb.textContent = T(th.mine ? 'rvThBtnMine' : 'rvThBtnOpp', { m: (Math.floor(th.ply / 2) + 1) + (th.m.color === 'w' ? '.' : '…') + th.m.san });
    const vb = $('btn-vs'); vb.hidden = false; vb.textContent = T('rvVsBtn'); // jouer la position affichée contre le moteur
    bar.hidden = pb.hidden && pz.hidden && tb.hidden && vb.hidden;
  }
  function renderGraph() {
    const n = G.rp.length, W = 600, H = 90, ev = RES.evals, X = (i) => (i / (n || 1) * W).toFixed(1), Y = (i) => ((1 - R.ep(ev[i], 'w')) * H).toFixed(1);
    let pts = ''; for (let i = 0; i <= n; i++) pts += `${X(i)},${Y(i)} `;
    let dots = ''; RES.moves.forEach((m, i) => { if (['superBrilliant', 'brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(m.cls)) dots += `<circle cx="${X(i + 1)}" cy="${Y(i + 1)}" r="4" fill="${R.COLORS[m.cls]}" stroke="#1a1a20" stroke-width="1.5"><title>${Math.floor(m.ply / 2) + 1}${m.color === 'w' ? '.' : '…'} ${esc(m.san)} · ${esc(T('cl_' + m.cls))}</title></circle>`; });
    $('graphCard').hidden = false;
    $('graph').innerHTML = `<svg viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#3b3935"/><polygon points="0,${H} ${pts}${W},${H}" fill="#f1f0ec"/><line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#8a8780" stroke-width="1" stroke-dasharray="4 4"/>${dots}<line x1="${X(cur)}" y1="0" x2="${X(cur)}" y2="${H}" stroke="#81b64c" stroke-width="2"/></svg>`;
    $('graph').firstChild.addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * n)); });
  }
  function renderMoments() {
    const list = RES.moves.filter((m) => ['superBrilliant', 'brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(m.cls)).slice(0, 16);
    document.querySelector('.momtitle').hidden = !list.length;
    $('moments').innerHTML = list.map((m) => `<button class="chip" data-p="${m.ply + 1}">${R.icon(m.cls, 18)}<span>${Math.floor(m.ply / 2) + 1}${m.color === 'w' ? '.' : '…'} ${esc(m.san)}</span></button>`).join('');
  }
  /* « Le récit de ta partie » (story.js), en tête du bilan : ouverture, théorie, avantage, tournant, fin, pendule, précision.
     Replié par défaut (une ligne) ; ouvert ou fermé, ton choix est gardé (localStorage cxStoryOpen) */
  const storyOpen = () => { try { return localStorage.getItem('cxStoryOpen') === '1'; } catch (e) { return false; } };
  function renderStory() {
    const box = $('story'); if (!box) return;
    if (!RES || !G || !globalThis.CXStory) { box.hidden = true; return; }
    let lines = [];
    try {
      const clk = (input && input.clk) || (Array.isArray(INFO.clk) && INFO.clk.length >= G.sans.length ? INFO.clk : null);
      lines = globalThis.CXStory.build({ me: meColor, moves: RES.moves, ep: (e) => R.ep(e, meColor), fmt: fmtEval, opening: G.opening || '', theory: theoryExit(),
        winner: INFO.w === 'white' || INFO.w === 'black' ? INFO.w : G.winner || null, status: INFO.w === 'draw' ? 'draw' : G.status || '', flag: INFO.flag || G.flag || null,
        clk, tc: CX.Lib.tcParse(G.tcs || INFO.tcs), acc: RES.accuracy }, T);
    } catch (e) { lines = []; } // le récit ne doit jamais empêcher la revue de s'afficher
    box.hidden = !lines.length;
    box.innerHTML = lines.length ? `<details class="stdet"${storyOpen() ? ' open' : ''}><summary class="sttl">${esc(T('stTitle'))}</summary><p>${lines.map(esc).join(' ')}</p></details>` : '';
    const d = box.querySelector('details');
    if (d) d.addEventListener('toggle', () => { try { localStorage.setItem('cxStoryOpen', d.open ? '1' : '0'); } catch (e) { /* simple confort */ } });
  }
  function renderAll() {
    // 1re fois que les résultats sont prêts : proposer l'analyse à l'aveugle, sinon la partie compte comme vue (on ne la reproposera pas)
    if (RES && !blindAsked && !mode) {
      blindAsked = true;
      if (blindWanted()) { blind = { labels: {}, pending: true }; $('blindNever').checked = false; $('blindAsk').hidden = false; }
      else if (saveKey && !isDemo && !BLIND_ST[saveKey]) blindMark({ st: 'seen', at: Date.now() });
    }
    if (blind) return renderBlind();
    renderSummary(); renderBlindRes(); renderStory(); renderActs(); renderMoments(); renderMoveList(); renderBoard(); $('tabs').hidden = false; setTab(tab);
  }
  /* ------------------------------------------------------------ analyse à l'aveugle (blind.js) : tu notes tes coups sans rien voir du
     moteur, puis tu révèles. Proposée à la 1re ouverture d'une partie : réglage review.blindAsk = oui / non / d'office (null) à partir de
     CX.Level.BLIND_MIN (1000, échelle chess.com rapide). cxBlind = { clé: { st: 'seen' | 'done', at, note, hit, n, fa, labels } } */
  const BL = globalThis.CXBlind;
  const mvLabel = (m) => `${Math.floor(m.ply / 2) + 1}${m.color === 'w' ? '.' : '…'}${m.san}`;
  function myLevel() {
    const r = myRating(), Lv = CX.Level; if (!Lv) return null;
    return (r ? Lv.toCc(r, G && G.cc ? 'chesscom' : gameId ? 'lichess' : 'chesscom', INFO.tc || (G && G.tc)) : null) || libLevel;
  }
  function blindWanted() {
    if (isDemo || !saveKey || !RES || !BL || !hasChrome || BLIND_ST[saveKey]) return false; // déjà vue, ou déjà annotée
    // rouverte depuis l'historique : seulement une partie analysée en arrière-plan et jamais ouverte (analyse de parties, analyse automatique) ;
    // une revue déjà affichée (src 'review', ou d'avant la v2.26 sans marque « vue ») ne repose pas la question
    if (openedSrc && !['bulk', 'auto'].includes(openedSrc)) return false;
    if (!RES.moves.some((m) => BL.counts(m, meColor))) return false;
    const v = reviewCfg().blindAsk;
    return v === true || (v == null && (myLevel() || 0) >= CX.Level.BLIND_MIN);
  }
  function blindMark(rec) {
    BLIND_ST[saveKey] = rec; if (!hasChrome) return;
    chrome.storage.local.get('cxBlind', (x) => {
      const o = (x && x.cxBlind) || {}; o[saveKey] = rec;
      const ks = Object.keys(o); if (ks.length > 600) ks.sort((a, b) => (o[a].at || 0) - (o[b].at || 0)).slice(0, ks.length - 600).forEach((k) => { delete o[k]; }); // les 600 dernières
      chrome.storage.local.set({ cxBlind: o });
    });
  }
  function renderBlind() {
    document.body.classList.add('blind');
    ['summaryPane', 'graphCard', 'actbar', 'puzzles', 'explain'].forEach((id) => { $(id).hidden = true; });
    $('tabs').hidden = false; renderMoveList(); setTab('moves'); renderBoard();
  }
  function renderBlindComment(el) {
    el.style.setProperty('--c', '#5c8bb0');
    const m = cur ? MV()[cur - 1] : null, mineN = RES.moves.filter((x) => BL.counts(x, meColor)).length, lab = Object.keys(blind.labels).length;
    let s, chips = '';
    if (!m) s = T('blStart');
    else if (m.color !== meColor) s = T('blOpp', { m: mvLabel(m) });
    else if (!BL.counts(m, meColor)) s = T('blBook', { m: mvLabel(m) });
    else {
      const on = blind.labels[m.ply] || 'ok'; s = T('blYour', { m: mvLabel(m) });
      chips = `<div class="blchips">${BL.LABELS.map((l, i) => `<button class="blc bl-${l}${on === l ? ' on' : ''}" data-bl="lab" data-l="${l}" title="${i + 1}">${BL.GLYPH[l]} ${esc(T('bl_' + l))}</button>`).join('')}</div>`;
    }
    el.innerHTML = `<div class="c-main"><div class="t">${esc(T('blTitle'))}</div><div class="s">${esc(s)}</div>${chips}<div class="s">${esc(T('blCount', { a: lab, b: mineN }))}</div>`
      + `<div class="c-acts"><button class="sbtn primary" data-bl="reveal">${esc(T('blReveal'))}</button><button class="sbtn" data-bl="skip">${esc(T('blGiveUp'))}</button></div></div>`;
  }
  function blindLeave() { blind = null; document.body.classList.remove('blind'); accShown = false; tab = 'summary'; renderAll(); $('panes').scrollTop = 0; }
  async function blindNever() { // « Ne plus me le proposer » : le réglage du Studio, tout de suite
    if (!$('blindNever').checked || !hasChrome) return;
    const r = await new Promise((x) => chrome.storage.local.get('chessSettings', x)), s2 = CX.migrate(r.chessSettings);
    s2.features.autoLichessAnalysis.review.blindAsk = false; S.features.autoLichessAnalysis.review.blindAsk = false;
    chrome.storage.local.set({ chessSettings: s2 });
  }
  function blindAction(a, l) {
    if (a === 'go' && blind) { $('blindAsk').hidden = true; blindNever(); blind.pending = false; go(0); return renderBlind(); }
    if (a === 'skip') { $('blindAsk').hidden = true; blindNever(); blindMark({ st: 'seen', at: Date.now() }); return blindLeave(); }
    if (!blind || blind.pending) return;
    if (a === 'lab' && cur) {
      const m = MV()[cur - 1]; if (!BL.counts(m, meColor) || !BL.LABELS.includes(l)) return;
      if (l === 'ok') delete blind.labels[m.ply]; else blind.labels[m.ply] = l;
      renderMoveList(); renderComment(); markMoveList(); return;
    }
    if (a === 'reveal') { // la note : tes étiquettes contre le classement du moteur
      const r = BL.score(RES.moves, blind.labels, meColor);
      blindMark({ st: 'done', at: Date.now(), note: r.note, hit: r.hit, n: r.n, fa: r.fa, labels: Object.assign({}, blind.labels) });
      blindJust = true; blindLeave(); // juste révélé : le résultat s'ouvre une fois
    }
  }
  /* le résultat, en tête du bilan (recalculé avec le classement du moment : la revue peut encore s'affiner). Repliable comme le récit :
     replié, la note reste sur sa ligne ; ouvert ou fermé, ton choix est gardé (localStorage cxBlindOpen), sauf juste après « Révéler » (ouvert) */
  let blindJust = false;
  const blindOpen = () => { try { return localStorage.getItem('cxBlindOpen') === '1'; } catch (e) { return false; } };
  function renderBlindRes() {
    const box = $('blindRes'), rec = saveKey && BLIND_ST[saveKey]; if (!box) return;
    if (!RES || !BL || !rec || rec.st !== 'done') { box.hidden = true; return; }
    const r = BL.score(RES.moves, rec.labels || {}, meColor), num = (x) => String(x).replace('.', A.getLang() === 'fr' ? ',' : '.');
    const lbl = (k) => BL.GLYPH[k] + ' ' + T('bl_' + k);
    const open = blindJust || blindOpen(); blindJust = false;
    box.hidden = false;
    box.innerHTML = `<details class="bldet"${open ? ' open' : ''}><summary class="sttl">${esc(T('blResT'))} <b class="blsum">${r.note}/100</b></summary>`
      + `<div class="blscore"><b>${r.note}</b><small>/100</small> <span>${esc(r.n ? T('blRes', { a: num(r.hit), b: r.n }) : T('blNone'))}${r.fa ? ' · ' + esc(T('blFa', { n: r.fa })) : ''}</span></div>`
      + `<div class="blrows">${r.rows.map((x) => `<button class="blrow ${x.pts === 1 ? 'ok' : x.pts > 0 ? 'half' : 'ko'}" data-p="${x.ply + 1}">${esc(T('blRow', { m: mvLabel(x), y: lbl(x.you), e: lbl(x.eng) }))}</button>`).join('')}</div>`
      + `<p class="muted small">${esc(T('blHow'))}</p></details>`;
    const d = box.querySelector('details');
    d.addEventListener('toggle', () => { try { localStorage.setItem('cxBlindOpen', d.open ? '1' : '0'); } catch (e) { /* simple confort */ } });
  }
  function setTab(t) {
    tab = t; document.querySelectorAll('.tabb').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    $('summaryPane').hidden = t !== 'summary' || !RES; $('movelist').hidden = t !== 'moves';
    if (t === 'moves') markMoveList(); else $('panes').scrollTop = 0;
  }
  /* step = navigation coup par coup : on affiche la liste pour voir où on en est */
  function go(p, step, fromAuto) {
    if (!G) return;
    if (!fromAuto) stopAuto();
    if (mode === 'retry') leaveRetry();
    if (mode === 'vs') leaveVs();
    mode = null; retry = null; preview = null; explore = null; xsel = null; vs = null;
    cur = Math.max(0, Math.min(G.rp.length, p));
    if (step && RES && tab !== 'moves') setTab('moves');
    if (resDirty && RES) recompute(); else renderBoard();
  }

  /* ------------------------------------------------------------ lecture automatique */
  /* arrêts : par défaut sur « Excellent » et mieux (excellent, brillant, super brillant) et sur « Erreur » et pire (erreur, manqué, gaffe) */
  const STOP_DEF = ['superBrilliant', 'brilliant', 'great', 'mistake', 'miss', 'blunder'];
  let STOPS = (() => { try { const v = JSON.parse(localStorage.getItem('cxAutoStop')); return Array.isArray(v) ? v : STOP_DEF.slice(); } catch (e) { return STOP_DEF.slice(); } })();
  function stopAuto() { if (!autoT) return; clearInterval(autoT); autoT = 0; paintPlay(); }
  function toggleAuto() {
    if (autoT) return stopAuto();
    if (!G) return;
    if (cur >= G.rp.length) go(0, true);
    autoT = setInterval(() => {
      if (cur >= G.rp.length) return stopAuto();
      go(cur + 1, true, true);
      const m = RES && RES.moves[cur - 1]; if (m && STOPS.includes(m.cls)) stopAuto(); // pause sur ce coup : ⏵ pour continuer
    }, 1100);
    paintPlay();
  }
  function renderStops() {
    $('stops').innerHTML = `<div class="st-head">${esc(T('rvStopsHead'))}</div><div class="st-list">${R.CLASSES.filter((k) => k !== 'forced' && k !== 'book').map((k) => `<label class="st-item"><input type="checkbox" value="${k}"${STOPS.includes(k) ? ' checked' : ''}>${R.icon(k, 16)}<span style="color:${R.COLORS[k]}">${esc(T('cl_' + k))}</span></label>`).join('')}</div>`
      + `<div class="st-foot"><button class="sbtn" data-st="def">${esc(T('rvStopsDef'))}</button><span class="muted small">${esc(T('rvStopsHint'))}</span></div>`;
  }
  function keepStops() { try { localStorage.setItem('cxAutoStop', JSON.stringify(STOPS)); } catch (e) { /* simple confort */ } }
  function paintPlay() { const b = $('c-play'); b.classList.toggle('on', !!autoT); b.textContent = autoT ? '⏸' : '⏵'; }

  /* ------------------------------------------------------------ moteur local (Stockfish WASM) : shared/engine.js, le même que l'analyse de parties */
  const Engine = CX.Engine, linesFor = CX.linesFor;
  /* moteur à la demande (réessayer, expliquer, explorer) : une file d'attente, un seul calcul à la fois */
  let TE = null, teQueue = Promise.resolve();
  function withEngine(fn) {
    const run = teQueue.then(async () => { if (!TE) { const e = Engine(); await e.init(); TE = e; } return fn(TE); });
    teQueue = run.catch(() => {});
    return run;
  }
  const reviewDepth = () => CX.localDepth(reviewCfg());

  /* ------------------------------------------------------------ analyse des positions : UNE source pour la revue, « réessayer » et l'exploration
     Pour une position, les 2 meilleurs coups et le coup à juger sont évalués DANS LA MÊME RECHERCHE, à la même profondeur
     (searchmoves pour un coup hors des 2 lignes). La perte d'un coup = meilleur coup − ce coup, lus ensemble : rien ne compare
     deux calculs différents ou deux profondeurs différentes, donc un même coup reçoit le même verdict partout. */
  const PA = new Map(); // fen -> { depth, lines: [{ uci, ep, cp, mate, pv }], moves: { uci: { ep, cp, mate } } }
  const turnOf = (fen) => fen.split(' ')[1];
  function rememberEng(fen, e) { // données déjà calculées (revue enregistrée) -> PA
    if (!e || !e.lines || !e.lines.length) return;
    const have = PA.get(fen), depth = e.depth || 0; if (have && have.depth > depth) return;
    const moves = {}; if (e.played && e.played.uci) moves[e.played.uci] = { ep: e.played.ep, cp: e.played.cp, mate: e.played.mate };
    PA.set(fen, { depth, lines: e.lines, moves });
  }
  async function posLines(fen, depth, eng) {
    const have = PA.get(fen); if (have && have.depth >= depth && have.lines.length) return have;
    const run = async (en) => { const v = { depth, lines: linesFor(await en.analyse(fen, depth, 2), turnOf(fen)), moves: {} }; if (v.lines.length) PA.set(fen, v); return v; };
    return eng ? run(eng) : withEngine(run);
  }
  /* valeur d'un coup dans la position fen, à la profondeur de cette position : { best, ep, cp, mate } (ep du camp qui joue) */
  async function moveValue(fen, uci, depth, eng) {
    const pa = await posLines(fen, depth, eng), best = pa.lines[0] || null, known = pa.lines.find((x) => x.uci === uci) || pa.moves[uci];
    if (known) return { best, ep: known.ep, cp: known.cp, mate: known.mate };
    const run = async (en) => { const v = linesFor(await en.analyse(fen, pa.depth, 1, uci), turnOf(fen))[0]; if (v) pa.moves[uci] = { ep: v.ep, cp: v.cp, mate: v.mate }; return v; };
    const v = eng ? await run(eng) : await withEngine(run);
    return v ? { best, ep: v.ep, cp: v.cp, mate: v.mate } : { best, ep: best ? best.ep : 0.5, cp: null, mate: null };
  }
  /* ce que la classification lit pour le coup joué depuis fen : les lignes, le coup joué, la profondeur */
  function engOf(fen, uci) {
    const pa = PA.get(fen); if (!pa || !pa.lines.length) return null;
    const l = pa.lines.find((x) => x.uci === uci) || pa.moves[uci];
    return { lines: pa.lines, played: l ? { uci, ep: l.ep, cp: l.cp == null ? null : l.cp, mate: l.mate == null ? null : l.mate } : null, depth: pa.depth };
  }
  const evalOfLine = CX.evalOfLine;
  /* une position de la partie (i = demi-coup) : 2 lignes + le coup joué ; l'évaluation affichée vient du même calcul que le verdict */
  async function analysePly(i, depth, eng) {
    const fen = baseFen(i), uci = G.rp[i] && G.rp[i].uci, pa = await posLines(fen, depth, eng);
    if (uci) { await moveValue(fen, uci, depth, eng); input.eng[i] = engOf(fen, uci); }
    if (pa.lines[0]) input.evals[i] = evalOfLine(pa.lines[0]);
  }
  /* plusieurs positions avec plusieurs moteurs (la moitié des cœurs, 6 au plus) ; onProg(fait, total) */
  async function pooled(list, depth, onProg) {
    const k = Math.max(1, Math.min(CX.workerCount(), list.length)), pool = [], my = gen;
    let next = 0, done = 0;
    try {
      for (let j = 0; j < k; j++) { const e = Engine(); pool.push(e); await e.init(); }
      await Promise.all(pool.map(async (e) => { while (next < list.length && my === gen) { const i = list[next++]; await analysePly(i, depth, e); onProg(++done, list.length); } }));
    } finally { pool.forEach((p) => p.close()); }
  }

  /* chaque coup au même calcul que l'exploration, à la profondeur de la revue (ce qui manque ou a été calculé moins profond :
     analyse de Lichess, ancienne revue, analyse groupée rapide), puis une vérification plus profonde des coups qui comptent */
  async function refine() {
    const status = (t) => { $('engStatus').textContent = t || ''; };
    if (isDemo) return;
    if (!reviewCfg().engine) { status(T('rvEngineOff')); return; }
    const my = ++gen, D = reviewDepth(), DV = Math.min(20, D + 4);
    try {
      const todo = R.engineCandidates(RES, input).filter((i) => { const e = input.eng[i]; return !(e && e.played && (e.depth || 0) >= D); });
      if (todo.length) {
        status(T('rvEngProg', { a: 0, b: todo.length, d: D }));
        await pooled(todo, D, (a, b) => { if (my !== gen) return; status(T('rvEngProg', { a, b, d: D })); if (a % 16 === 0) refresh(); if (a % 16 === 0) saveReview(); }); // gardé au fil de l'eau
        if (my !== gen) return;
        input.depth = Math.max(input.depth || 0, D);
        refresh();
      }
      // vérification : erreurs, gaffes, coups manqués, imprécisions, brillants et excellents, 4 coups plus profond
      const key = RES.moves.filter((m) => KEY_CLS.includes(m.cls) && !((input.eng[m.ply] && input.eng[m.ply].depth) >= DV)).map((m) => m.ply);
      if (key.length) {
        await pooled(key, DV, (a, b) => { if (my === gen) status(T('rvVerifProg', { a, b, d: DV })); });
        if (my !== gen) return;
        refresh();
      }
      const nv = RES.moves.filter((m) => input.eng[m.ply] && input.eng[m.ply].depth >= DV).length;
      status(T('rvEngDoneD', { d: Math.max(D, input.depth || 0), n: nv, v: DV }));
      saveReview();
    } catch (e) { status(T('rvEngFail')); }
  }
  const KEY_CLS = ['inaccuracy', 'mistake', 'miss', 'blunder', 'brilliant', 'superBrilliant', 'great'];
  /* la revue a changé (moteur plus profond) : on la recalcule, sauf pendant « Rejouer mes erreurs » (en sortant, alors : go et quitter) */
  let resDirty = false;
  function refresh() { if (mode === 'retry') { resDirty = true; return; } resDirty = false; recompute(); }
  function recompute() { resDirty = false; const o = reviewCfg(); RES = R.classify(input, { superBrilliant: o.superBrilliant || isDemo, mateMax: 12 }); THEORY_AT = null; if (!practice) loadPractice(); renderAll(); }

  /* ------------------------------------------------------------ réessayer le coup */
  /* la série « Rejouer mes erreurs » en cours : { list (demi-coups), k (la position où tu en es) } ; gardée pour cette revue (onglet) */
  let practice = null;
  const pKey = () => 'cxPractice:' + (saveKey || gameId || 'demo');
  function savePractice() { try { if (practice) sessionStorage.setItem(pKey(), JSON.stringify(practice)); else sessionStorage.removeItem(pKey()); } catch (e) { /* simple confort */ } renderActs(); }
  function loadPractice() { try { const v = JSON.parse(sessionStorage.getItem(pKey()) || 'null'); practice = v && Array.isArray(v.list) && v.list.length && v.k >= 0 ? v : null; } catch (e) { practice = null; } }
  /* la liste peut changer quand le moteur met la revue à niveau : on garde les erreurs qui en sont encore */
  function practiceState() {
    if (!practice) return null;
    const errs = myMistakes(), before = practice.list[practice.k];
    practice.list = practice.list.filter((p) => errs.includes(p));
    const k = practice.list.indexOf(before); if (k >= 0) practice.k = k;
    if (!practice.list.length || practice.k >= practice.list.length) { practice = null; try { sessionStorage.removeItem(pKey()); } catch (e) { /* rien */ } }
    return practice;
  }
  /* on quitte « réessayer » (bouton, Échap, navigation) : la série reprendra à la position suivante si celle-ci est faite */
  function leaveRetry() {
    if (!retry || !retry.list || !practice) return;
    practice.k = retry.done ? retry.k + 1 : retry.k;
    if (practice.k >= practice.list.length) practice = null;
    savePractice();
  }
  let TR = null, trP = null; // moteur réservé à « réessayer » : il répond tout de suite, sans attendre l'exploration ou l'explication
  const retryEngine = () => trP || (trP = (async () => { const e = Engine(); await e.init(); TR = e; return e; })().catch((err) => { trP = null; throw err; }));
  /* pendant que tu réfléchis : les 5 meilleurs coups de la position, à la même profondeur (un coup parmi eux est jugé instantanément) */
  function prefetch(fen) {
    const pa = PA.get(fen); if (!pa || pa.pre) return; pa.pre = true;
    withEngine(async (en) => { const ls = linesFor(await en.analyse(fen, pa.depth, 5), turnOf(fen)); ls.forEach((l) => { if (!pa.lines.some((x) => x.uci === l.uci) && !pa.moves[l.uci]) pa.moves[l.uci] = { ep: l.ep, cp: l.cp, mate: l.mate }; }); }).catch(() => {});
  }
  /* le meilleur coup de la position à retrouver : le calcul le plus profond fait jusqu'ici (la vérification a pu en trouver un meilleur) */
  const retryBest = () => { const m = retry.m, pa = PA.get(m.fenBefore), top = pa && pa.lines[0]; return top && top.uci !== m.uci && (pa.depth || 0) >= (m.depth || 0) ? top.uci : m.bestUci; };
  function startRetry(i, list) {
    const m = RES && RES.moves[i]; if (!improvable(m)) return;
    stopAuto(); preview = null;
    if (mode === 'retry' && retry && retry.i !== i) leaveRetry();
    if (list) { practice = { list, k: Math.max(0, list.indexOf(i)) }; savePractice(); }
    retryEngine().catch(() => {}); prefetch(m.fenBefore);
    cur = i; mode = 'retry';
    retry = { i, m, list: list || null, k: list ? list.indexOf(i) : -1, game: new Chess(m.fenBefore), sel: null, hint: null, bad: null, last: null, msg: '', msgCls: '', solvedCls: null, showBest: false, done: false, busy: false };
    if (tab !== 'moves') setTab('moves');
    renderBoard();
  }
  function renderRetryComment(el) {
    const m = retry.m, side = T(m.color === 'w' ? 'white' : 'black'), best = sanOf(m.fenBefore, retryBest());
    const more = retry.list && retry.k < retry.list.length - 1;
    el.classList.add('try'); el.classList.toggle('ko', !!retry.wrong); el.style.setProperty('--c', retry.wrong ? '#e0473a' : '#5c8bb0');
    const head = (retry.list ? `${T('rvTryCount', { a: retry.k + 1, b: retry.list.length })} · ` : '') + T('rvTryFind', { c: side, m: m.san });
    const acts = retry.done
      ? (more ? `<button class="sbtn main" data-act="next">${esc(T('rvTryNext'))}</button>` : '') + `<button class="sbtn" data-act="quit">${esc(T(retry.list && !more ? 'rvTryEnd' : 'rvTryQuit'))}</button>`
      : `<button class="sbtn" data-act="hint">${esc(T('rvTryHint'))}</button><button class="sbtn" data-act="sol">${esc(T('rvTrySol'))}</button><button class="sbtn" data-act="quit">${esc(T('rvTryQuit'))}</button>`;
    el.innerHTML = `<span class="tryic">${retry.wrong ? '<span class="xpill">✕</span>' : '🎯'}</span><div class="c-main"><div class="t">${esc(head)}</div><div class="s ${retry.msgCls}">${esc(retry.msg || T('rvTryHow'))}${retry.done && retry.showBest ? ' · ' + esc(T('rvBestWas', { m: best })) : ''}</div><div class="c-acts">${acts}</div></div>`;
  }
  async function attempt(from, to) {
    const m = retry.m, mv = retry.game.moves({ square: from, verbose: true }).find((x) => x.to === to); if (!mv) return;
    const bu = retryBest(), promo = mv.promotion ? (bu.slice(0, 4) === from + to && bu[4] ? bu[4] : 'q') : '';
    const uci = from + to + promo, san = sanOf(m.fenBefore, uci);
    const win = (cls, msg) => { retry.game.move({ from, to, promotion: promo || undefined }); retry.last = { from, to }; retry.sel = retry.hint = null; retry.done = true; retry.solvedCls = cls; retry.msg = msg; retry.msgCls = 'ok'; };
    // raté : la pièce va sur la case visée, croix rouge, l'échiquier tremble, puis elle revient (bien visible, même en jouant vite)
    const lose = (msg) => {
      const pc = retry.game.get(from), r = retry;
      retry.bad = to; retry.wrong = { from, to, url: pc ? pieceUrl(pc) : '' }; retry.sel = null; retry.msg = msg; retry.msgCls = 'ko';
      clearTimeout(r.wrongT); r.wrongT = setTimeout(() => { if (retry === r) { retry.bad = null; retry.wrong = null; renderBoard(); } }, 1000);
    };
    if (uci.slice(0, 4) === bu.slice(0, 4)) win('best', T('rvTryBest', { m: san }));
    else if (uci.slice(0, 4) === m.uci.slice(0, 4)) lose(T('rvTrySame'));
    else {
      // un autre coup peut être aussi bon : même calcul que la revue et l'exploration (même position, même profondeur, même recherche)
      const r = retry, quick = PA.get(m.fenBefore), hit = quick && (quick.lines.find((l) => l.uci === uci) || quick.moves[uci]);
      // le moteur doit calculer : le coup est joué tout de suite sur l'échiquier, avec un logo gris de chargement
      if (!hit) { retry.busy = true; retry.sel = null; retry.msg = T('rvTryCheck'); retry.msgCls = ''; retry.game.move({ from, to, promotion: promo || undefined }); retry.last = { from, to }; retry.checking = true; renderBoard(); }
      let v = null; try { v = hit ? await moveValue(m.fenBefore, uci, depthAt(m.fenBefore)) : await moveValue(m.fenBefore, uci, depthAt(m.fenBefore), await retryEngine()); } catch (e) { v = null; }
      if (retry !== r) return; // on a quitté entre-temps
      retry.busy = false;
      if (retry.checking) { retry.game.undo(); retry.checking = false; retry.last = null; }
      const loss = v && v.best ? Math.max(0, v.best.ep - v.ep) : 1;
      if (v && v.best && v.best.uci === uci) win('best', T('rvTryBest', { m: san }));
      else if (loss <= R.THRESH.excellent) { win('excellent', T('rvTryAlt', { m: san, b: sanOf(m.fenBefore, (v && v.best && v.best.uci) || bu) })); retry.showBest = true; }
      else lose(T('rvTryKo', { n: Math.max(1, Math.round(loss * 100)) }));
    }
    renderBoard();
  }
  function retryAction(act) {
    if (!retry) return;
    const m = retry.m;
    const bu = retryBest();
    if (act === 'hint') { retry.hint = bu.slice(0, 2); retry.sel = null; }
    else if (act === 'sol') { retry.game = new Chess(m.fenBefore); retry.game.move({ from: bu.slice(0, 2), to: bu.slice(2, 4), promotion: bu[4] }); retry.last = { from: bu.slice(0, 2), to: bu.slice(2, 4) }; retry.sel = retry.hint = null; retry.done = true; retry.solvedCls = 'best'; retry.msg = T('rvTrySolIs', { m: sanOf(m.fenBefore, bu) }); retry.msgCls = 'ok'; }
    else if (act === 'next' && retry.list) { const list = retry.list, k = retry.k + 1; if (practice) { practice.k = k; savePractice(); } retry = null; return startRetry(list[k], list); }
    else if (act === 'quit') { leaveRetry(); mode = null; cur = retry.i + 1; retry = null; if (resDirty) return recompute(); }
    renderBoard();
  }
  /* ------------------------------------------------------------ jouer sur l'échiquier : clic-clic ou glisser-déposer
     « réessayer » : le coup est jugé ; sinon : exploration libre à partir de la position affichée (comme sur Lichess ou chess.com) */
  const moveGame = () => (mode === 'retry' ? (retry.done || retry.busy ? null : retry.game) : mode === 'vs' ? (vs.think || vs.over || vs.game.turn() !== vs.color ? null : vs.game) : G && mode !== 'preview' ? new Chess(shownFen()) : null);
  /* série reprise après rechargement de la revue : startRetry crée une nouvelle série, on garde donc la position où tu en étais */
  function playOn(from, to) { if (mode === 'retry') attempt(from, to); else if (mode === 'vs') vsMove(from, to); else { xsel = null; exploreMove(from, to); } }
  function squareClick(sq) {
    if (blind) return; // à l'aveugle : pas d'exploration (le moteur répondrait)
    const g = moveGame(); if (!g) return;
    const sel = mode === 'retry' ? retry.sel : xsel, p = g.get(sq);
    if (sel && sel !== sq && g.moves({ square: sel, verbose: true }).some((m) => m.to === sq)) { playOn(sel, sq); return; }
    const next = p && p.color === g.turn() && sel !== sq ? sq : null;
    if (mode === 'retry') { retry.sel = next; retry.hint = null; } else xsel = next;
    renderBoard();
  }
  let drag = null;
  const sqAt = (x, y) => { const n = document.elementFromPoint(x, y), q = n && n.closest ? n.closest('#board .sq') : null; return q ? q.dataset.s : null; };
  function dragMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return; // en dessous : simple clic
      const src = document.querySelector(`#board .sq[data-s="${drag.from}"] .pc`); if (!src) return;
      const size = src.getBoundingClientRect().width, g = document.createElement('div');
      g.className = 'dragpiece'; g.style.width = g.style.height = size + 'px'; g.style.backgroundImage = src.style.backgroundImage;
      document.body.appendChild(g); drag.ghost = g; drag.size = size; src.style.opacity = '.25';
      if (mode === 'retry') { retry.sel = drag.from; retry.hint = null; } else xsel = drag.from;
    }
    drag.ghost.style.left = (e.clientX - drag.size / 2) + 'px'; drag.ghost.style.top = (e.clientY - drag.size / 2) + 'px';
  }
  function dragUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    window.removeEventListener('pointermove', dragMove); window.removeEventListener('pointerup', dragUp); window.removeEventListener('pointercancel', dragUp);
    if (!d.ghost) return; // simple clic : géré par le clic
    d.ghost.remove(); d.dragged = true; suppressClick = Date.now();
    const to = e.type === 'pointerup' ? sqAt(e.clientX, e.clientY) : null;
    if (to && to !== d.from && d.game.moves({ square: d.from, verbose: true }).some((m) => m.to === to)) playOn(d.from, to);
    else { const keep = to === d.from ? d.from : null; if (mode === 'retry') { if (retry) retry.sel = keep; } else xsel = keep; renderBoard(); }
  }
  let suppressClick = 0;

  /* ------------------------------------------------------------ exploration libre (variantes) : même calcul que la revue (voir PA) */
  const bestNow = (fen) => { const pa = PA.get(fen); return pa && pa.lines[0] ? pa.lines[0].uci : null; }; // flèche bleue
  const xEval = () => { const x = explore.idx ? explore.line[explore.idx - 1] : null, pa = PA.get(xFen()); return x ? x.ev : pa && pa.lines[0] ? evalOfLine(pa.lines[0]) : (RES ? RES.evals[explore.base] : null); };
  /* profondeur d'une position : celle de la revue, ou plus si la revue l'a vérifiée plus profond (même verdict que la revue) */
  const depthAt = (fen) => Math.max(reviewDepth(), (PA.get(fen) || {}).depth || 0);
  function showBestNow(fen) {
    if (new Chess(fen).isGameOver()) return;
    const here = () => mode === 'explore' && xFen() === fen, DV = Math.min(20, reviewDepth() + 4);
    posLines(fen, depthAt(fen)).then(() => { if (!here()) return null; renderBoard(); return withEngine((en) => (here() ? posLines(fen, DV, en) : null)); })
      .then((v) => { if (v && here()) renderBoard(); }, () => {});
  }
  const needBest = (fen) => { const pa = PA.get(fen); return !pa || !pa.lines.length || (pa.depth || 0) < Math.min(20, reviewDepth() + 4); };
  function exploreMove(from, to) {
    const fen = shownFen(), c = new Chess(fen), mv = c.moves({ square: from, verbose: true }).find((m) => m.to === to); if (!mv) return;
    const uci = from + to + (mv.promotion ? 'q' : '');
    // le coup de la partie depuis une position de la partie (au début d'une exploration aussi) : on reprend simplement la partie
    const base = mode === 'explore' ? (explore.idx === 0 ? explore.base : -1) : cur;
    if (base >= 0 && base < G.rp.length && G.rp[base].uci === uci) { go(base + 1); return; }
    const m = c.move({ from, to, promotion: mv.promotion ? 'q' : undefined }), parts = c.fen().split(' ');
    if (mode !== 'explore') { stopAuto(); preview = null; mode = 'explore'; explore = { base: cur, line: [], idx: 0 }; }
    explore.line = explore.line.slice(0, explore.idx);
    const x = { uci, san: m.san, from, to, color: m.color, no: m.color === 'w' ? +parts[5] : +parts[5] - 1, fen: c.fen(), prevFen: fen, ev: null, cls: null, best: null, prevBest: null };
    explore.line.push(x); explore.idx = explore.line.length;
    renderBoard(); judge(x);
  }
  /* classe du coup exploré : la même règle que la revue, sur le même calcul (meilleur coup et ce coup dans une seule recherche) */
  async function judge(x) {
    try {
      const v = await moveValue(x.prevFen, x.uci, depthAt(x.prevFen)), loss = v.best ? Math.max(0, v.best.ep - v.ep) : 0;
      x.ev = v.mate != null ? { mate: v.mate } : { cp: v.cp || 0 }; x.prevBest = v.best && v.best.uci; x.loss = loss;
      x.cls = R.classOfLoss(loss, !v.best || v.best.uci === x.uci || new Chess(x.fen).isCheckmate());
    } catch (e) { x.cls = null; }
    if (mode === 'explore' && explore.line.includes(x)) { renderBoard(); showBestNow(x.fen); }
  }
  function xGo(i) {
    explore.idx = Math.max(0, Math.min(explore.line.length, i)); xsel = null;
    renderBoard(); if (needBest(xFen())) showBestNow(xFen());
  }
  function exitExplore() { if (mode === 'explore') go(explore.base); }
  function renderExploreComment(el) {
    const x = explore.idx ? explore.line[explore.idx - 1] : null, fen = xFen(), nx = bestNow(fen), ev = xEval();
    el.classList.add('try'); el.style.setProperty('--c', x && x.cls ? R.COLORS[x.cls] : '#4a8fe0');
    const line = explore.line.map((y, k) => `${y.color === 'w' ? `<span class="no">${y.no}.</span>` : k === 0 ? `<span class="no">${y.no}…</span>` : ''}<button class="mvx${k + 1 === explore.idx ? ' on' : ''}" data-xi="${k + 1}">${esc(y.san)}</button>`).join(' ');
    const head = !x ? T('rvXStart') : x.cls ? T('ct_' + x.cls, { m: x.san, mate: '' }) : T('rvXCheck', { m: x.san });
    const sub = [];
    if (x && x.cls && x.prevBest && x.prevBest !== x.uci) sub.push(T('rvBestWas', { m: sanOf(x.prevFen, x.prevBest) }));
    if (nx) sub.push(T('rvXNext', { m: sanOf(fen, nx) }));
    const chip = ev ? `<span class="evchip ${R.ep(ev, 'w') >= .5 ? 'w' : 'b'}">${esc(fmtEval(ev))}</span>` : '';
    el.innerHTML = `${x && x.cls ? R.icon(x.cls, 32) : '<span class="tryic">🧭</span>'}<div class="c-main"><div class="t">${esc(head)}</div>${sub.length ? `<div class="s">${esc(sub.join(' · '))}</div>` : ''}<div class="xline"><span class="xtag">${esc(T('rvXTag'))}</span> ${line}</div><div class="c-acts"><button class="sbtn main" data-act="xback">${esc(T('rvXBack'))}</button></div></div>${chip}`;
  }

  /* ------------------------------------------------------------ flèches et cercles (clic droit, comme sur Lichess) */
  // clic droit glissé = flèche, clic droit sur une case = cercle ; Maj = rouge, Alt = bleu, Ctrl = jaune ; un clic gauche efface
  const DRAW_COL = { g: '#15781b', r: '#b52a2a', b: '#1f5bc4', y: '#e68f00' };
  let drawn = { fen: '', arrows: [], circles: [] }, rdrag = null;
  const hasDrawing = () => drawn.arrows.length + drawn.circles.length > 0;
  const sqXY = (s) => [(flip ? 7 - FILES.indexOf(s[0]) : FILES.indexOf(s[0])) + .5, (flip ? +s[1] - 1 : 8 - +s[1]) + .5];
  function drawSvg() {
    if (drawn.fen !== shownFen()) drawn = { fen: shownFen(), arrows: [], circles: [] }; // nouvelle position : les dessins s'effacent
    const items = drawn.arrows.slice(); if (rdrag && rdrag.to !== rdrag.from) items.push(Object.assign({ temp: true }, rdrag));
    let h = drawn.circles.map((c) => { const [x, y] = sqXY(c.sq); return `<circle cx="${x}" cy="${y}" r=".44" fill="none" stroke="${DRAW_COL[c.color]}" stroke-width=".085" opacity=".85"/>`; }).join('');
    items.forEach((a) => {
      const [x1, y1] = sqXY(a.from), [x2, y2] = sqXY(a.to), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, hd = .5, bx = x2 - ux * hd, by = y2 - uy * hd, c = DRAW_COL[a.color], op = a.temp ? .55 : .8;
      h += `<line x1="${x1 + ux * .2}" y1="${y1 + uy * .2}" x2="${bx}" y2="${by}" stroke="${c}" stroke-width=".22" stroke-linecap="round" opacity="${op}"/><polygon points="${x2},${y2} ${bx - uy * .32},${by + ux * .32} ${bx + uy * .32},${by - ux * .32}" fill="${c}" opacity="${op}"/>`;
    });
    return `<svg class="draw" viewBox="0 0 8 8">${h}</svg>`;
  }
  function paintDraw() { const old = document.querySelector('#board svg.draw'); if (old) old.outerHTML = drawSvg(); }
  function clearDraw() { if (!hasDrawing()) return; drawn = { fen: shownFen(), arrows: [], circles: [] }; paintDraw(); }
  function arrowMove(e) { if (!rdrag) return; const s = sqAt(e.clientX, e.clientY); if (s && s !== rdrag.to) { rdrag.to = s; paintDraw(); } }
  function arrowUp(e) {
    window.removeEventListener('pointermove', arrowMove); window.removeEventListener('pointerup', arrowUp);
    const d = rdrag; rdrag = null; if (!d) return;
    const to = sqAt(e.clientX, e.clientY) || d.to;
    if (drawn.fen !== shownFen()) drawn = { fen: shownFen(), arrows: [], circles: [] };
    const list = to === d.from ? drawn.circles : drawn.arrows, same = (x) => (to === d.from ? x.sq === to : x.from === d.from && x.to === to);
    const i = list.findIndex(same), again = i >= 0 && list[i].color === d.color;
    if (i >= 0) list.splice(i, 1);
    if (!again) list.push(to === d.from ? { sq: to, color: d.color } : { from: d.from, to, color: d.color }); // le même dessin une 2e fois l'efface
    paintDraw();
  }
  function startDraw(e) {
    const q = e.target.closest('.sq'); if (!q) return;
    e.preventDefault();
    rdrag = { from: q.dataset.s, to: q.dataset.s, color: e.shiftKey ? 'r' : e.altKey ? 'b' : e.ctrlKey || e.metaKey ? 'y' : 'g' };
    window.addEventListener('pointermove', arrowMove); window.addEventListener('pointerup', arrowUp);
  }

  /* ------------------------------------------------------------ expliquer une erreur */
  async function computeExplain(i) {
    if (EXPL[i]) return EXPL[i];
    const m = RES.moves[i], e1 = input.eng[i] && input.eng[i].lines && input.eng[i].lines[0], e2 = input.eng[i + 1] && input.eng[i + 1].lines && input.eng[i + 1].lines[0];
    let bestPv = e1 && e1.pv && e1.pv.length > 1 ? e1.pv : input.vars && input.vars[i] ? input.vars[i].split(' ') : null;
    let replyPv = e2 && e2.pv && e2.pv.length ? e2.pv : null;
    if (!bestPv || !replyPv) {
      await withEngine(async (eng) => {
        if (!bestPv) { const r = await eng.analyse(m.fenBefore, 14, 1); bestPv = r[0] && r[0].pv; }
        if (!replyPv && !new Chess(m.fenAfter).isGameOver()) { const r = await eng.analyse(m.fenAfter, 14, 1); replyPv = r[0] && r[0].pv; }
      });
    }
    const best = lineFrom(m.fenBefore, bestPv, 8), reply = lineFrom(m.fenAfter, replyPv, 8);
    // ce qui se passe vraiment : matériel perdu, mat, ou simple recul
    const before = balanceOf(m.fenAfter, m.color), lows = reply.slice(0, 6).map((x) => balanceOf(x.fen, m.color));
    const lost = lows.length ? before - lows[lows.length - 1] : 0, mateAgainst = m.evalAfter && m.evalAfter.mate != null && (m.evalAfter.mate > 0) !== (m.color === 'w');
    const mateMissed = m.evalBefore && m.evalBefore.mate != null && (m.evalBefore.mate > 0) === (m.color === 'w') && !(m.evalAfter && m.evalAfter.mate != null && (m.evalAfter.mate > 0) === (m.color === 'w'));
    const verdict = mateAgainst ? T('rvExpMate', { n: Math.abs(m.evalAfter.mate) }) : mateMissed ? T('rvExpMissMate', { n: Math.abs(m.evalBefore.mate) }) : lost >= 2 ? T('rvExpLoses', { n: lost }) : T('rvExpWorse', { a: fmtEval(m.evalBefore), b: fmtEval(m.evalAfter) });
    return (EXPL[i] = { best, reply, verdict });
  }
  function lineHtml(line, key) {
    return line.map((x, k) => `${x.color === 'w' ? `<span class="no">${x.no}.</span>` : k === 0 ? `<span class="no">${x.no}…</span>` : ''}<button class="mvx" data-pv="${key}:${k}">${esc(x.san)}</button>`).join(' ');
  }
  function renderExplain() {
    if (mode === 'vs') { $('explain').hidden = true; return; }
    const box = $('explain'), m = cur && RES && mode !== 'retry' ? RES.moves[cur - 1] : null;
    const th = theoryOn && m ? theoryExit() : null;
    if (th && th.ply === cur - 1) { if (mode !== 'preview') renderTheory(box, th); return; }
    if (!explainOn || !m || !improvable(m) || blind) { if (mode !== 'preview') box.hidden = true; return; }
    if (mode === 'preview') return;
    box.hidden = false;
    const i = cur - 1, tok = ++explainTok, ex = EXPL[i];
    if (!ex) {
      box.innerHTML = `<div class="muted small">${esc(T('rvExpLoading'))}</div>`;
      computeExplain(i).then(() => { if (tok === explainTok) renderExplain(); }).catch(() => { if (tok === explainTok) box.innerHTML = `<div class="muted small">${esc(T('rvEngFail'))}</div>`; });
      return;
    }
    box.innerHTML = `<div class="exv">${esc(ex.verdict)}</div>`
      + (ex.best.length ? `<div class="exl"><span class="exk">${esc(T('rvExpBest'))} <i>${esc(fmtEval(m.evalBefore))}</i></span><span class="line">${lineHtml(ex.best, 'b')}</span></div>` : '')
      + (ex.reply.length ? `<div class="exl"><span class="exk">${esc(T('rvExpAfter', { m: m.san }))} <i>${esc(fmtEval(m.evalAfter))}</i></span><span class="line">${lineHtml(ex.reply, 'r')}</span></div>` : '')
      + `<div class="muted small exh">${esc(T('rvExpClick'))}</div>`;
  }
  function showPreview(key) {
    const [which, k] = key.split(':'), ex = which === 't' || which === 'e' ? {} : EXPL[cur - 1]; if (!ex) return;
    const line = which === 't' ? THEORY : which === 'e' ? THEORY_E : which === 'b' ? ex.best : ex.reply, x = line && line[+k]; if (!x) return;
    stopAuto(); mode = 'preview'; preview = { fen: x.fen, last: { from: x.from, to: x.to } };
    document.querySelectorAll('#explain .mvx').forEach((b) => b.classList.toggle('on', b.dataset.pv === key));
    renderBoard();
  }

  /* ------------------------------------------------------------ problèmes Lichess sur mes erreurs (le même bouton que sur lichess.org)
     Pour chaque erreur : le thème tactique en jeu (ce que l'adversaire peut faire après mon coup, sinon ce que je ratais),
     ou à défaut la phase de jeu, puis des problèmes Lichess de ce thème. */
  const LI = 'https://lichess.org';
  const myErrors = () => (RES ? RES.moves.filter((m) => m.color === meColor && ['mistake', 'miss', 'blunder'].includes(m.cls)) : []);
  function themeOf(m) {
    const e1 = input.eng[m.ply + 1], reply = (e1 && e1.lines && e1.lines[0] && e1.lines[0].uci) || (input.bestUcis && input.bestUcis[m.ply + 1]) || null;
    let mo = null;
    try {
      const allowed = reply ? A.motifOfMove(m.fenAfter, reply) : A.staticBestMotif(m.fenAfter), missed = m.bestUci ? A.motifOfMove(m.fenBefore, m.bestUci) : null;
      mo = allowed && allowed !== 'tactic' ? allowed : missed && missed !== 'tactic' ? missed : null;
    } catch (e) { mo = null; }
    const ph = A.phaseOf(m.fenBefore, m.ply);
    return mo ? { angle: A.THEMES[mo].lichess, label: T('th.' + mo) } : { angle: ph, label: T(ph === 'opening' ? 'phOpening' : ph === 'endgame' ? 'phEnd' : 'phMiddle') };
  }
  /* mes erreurs regroupées par type (thème tactique, sinon phase de jeu) : une ligne par type, avec ses coups */
  function errorGroups() {
    const groups = new Map();
    myErrors().forEach((m) => { const t = themeOf(m), g = groups.get(t.angle) || { angle: t.angle, label: t.label, moves: [] }; g.moves.push(m); groups.set(t.angle, g); });
    return [...groups.values()].sort((a, b) => b.moves.length - a.moves.length || a.moves[0].ply - b.moves[0].ply);
  }
  const myRating = () => (G && G.players && G.players[meColor] && G.players[meColor].rating) || null;
  let GROUPS = [];
  async function renderPuzzles() {
    const box = $('puzzles'), lvl = hasChrome ? await CX.Puz.level(myRating()) : { d: 2 };
    GROUPS = errorGroups();
    const head = `<div class="pz-head"><b>🧩 ${esc(T('rvPuzTitle'))}</b><span class="muted small">${esc(T('rvPuzLevel', { l: T('lv_' + CX.Puz.DIFFS[lvl.d]), r: CX.Puz.DIFF_ELO[lvl.d] }))}</span></div><p class="muted small">${esc(T('rvPuzHint2'))}</p>`;
    if (!GROUPS.length) { box.innerHTML = head + `<p class="muted">${esc(T('rvPuzNone'))}</p>`; return; }
    const moveBtn = (m) => `<button class="mvx" data-p="${m.ply + 1}" title="${esc(T('cl_' + m.cls))}">${Math.floor(m.ply / 2) + 1}${m.color === 'w' ? '.' : '…'} ${esc(m.san)}</button>`;
    box.innerHTML = head + `<button class="sbtn main pz-all" data-pz="all">${esc(T('rvPuzAll5', { n: GROUPS.length * 5 }))}</button>`
      + GROUPS.map((g, i) => `<div class="pz-item"><div class="pz-row"><b>${esc(g.label)}</b> <span class="pz-n">${esc(T('rvPuzTimes', { n: g.moves.length }))}</span> <span class="pz-moves">${g.moves.map(moveBtn).join(' ')}</span></div>`
        + `<div class="pz-links"><a class="sbtn" target="_blank" rel="noopener" href="${LI}/training/${encodeURIComponent(g.angle)}">${esc(T('rvPuzOnLi'))}</a><button class="sbtn main" data-pz="${i}">${esc(T('rvPuz5'))}</button></div></div>`).join('');
  }
  /* problèmes Lichess ici, sur l'échiquier de l'entraîneur : 5 du type choisi, ou 5 par type d'erreur rencontré */
  async function puzzlesHere(which, btn) {
    const groups = which === 'all' ? GROUPS : [GROUPS[+which]].filter(Boolean); if (!groups.length) return;
    const txt = btn.textContent; btn.disabled = true; btn.textContent = T('rvPuzLoading');
    try {
      const lvl = await CX.Puz.level(myRating());
      const sets = await Promise.all(groups.map((g) => CX.Puz.fetchItems(g.angle, 5, lvl.d, (k) => `${g.label} · ${k + 1}/5`, T).catch(() => [])));
      const items = [].concat(...sets); if (!items.length) throw new Error('vide');
      openTrainer(items, which === 'all' ? T('rvPuzSetAll', { n: items.length }) : T('rvPuzSet', { t: groups[0].label }));
    } catch (e) { btn.textContent = T('rvPuzFail'); setTimeout(() => { btn.textContent = txt; }, 3000); btn.disabled = false; return; }
    btn.disabled = false; btn.textContent = txt;
  }
  function openTrainer(items, title) {
    const wrap = $('trainer'), box = $('trainer-box'), look = CX.boardLook(S);
    wrap.hidden = false; document.body.classList.add('modal-open'); stopAuto();
    globalThis.CXTrainer.open(box, items, { T, title, light: look.light || '#ebecd0', dark: look.dark || '#739552', img: look.img, pieces: look.pieces,
      onItemResult: (it, res) => { if (it.puzzle && hasChrome) { CX.Puz.result(res === 'clean').then(() => { if (!$('puzzles').hidden) renderPuzzles(); }); CX.Puz.keep(it, res); } },
      onClose: () => { wrap.hidden = true; document.body.classList.remove('modal-open'); } });
  }
  function closeTrainer() { const c = $('trainer-box').querySelector('[data-t="close"]'); if (c) c.click(); else { $('trainer').hidden = true; document.body.classList.remove('modal-open'); } }

  /* ------------------------------------------------------------ théorie : qui sort du livre d'ouvertures, et la suite du livre (review/book.js) */
  /* la ligne principale du livre depuis fen : à chaque coup, celui par lequel passent le plus d'ouvertures nommées (sauf `avoid` au 1er coup) */
  const bookLine = (fen, avoid, max) => globalThis.CXBook.line(fen, avoid, max);
  /* le coup qui suit le dernier coup « Théorique » de la revue (le même classement que la liste des coups) ; mine : c'est toi */
  function theoryExit() {
    if (!RES) return null;
    if (THEORY_AT !== null) return THEORY_AT || null;
    let last = -1; RES.moves.forEach((m, i) => { if (m.cls === 'book') last = i; });
    const m = last >= 0 ? RES.moves[last + 1] : null;
    THEORY_AT = m ? { ply: last + 1, m, mine: m.color === meColor, line: bookLine(m.fenBefore, m.uci, 12) } : false;
    return THEORY_AT || null;
  }
  function renderTheory(box, th) {
    box.hidden = false; THEORY = lineFrom(th.m.fenBefore, th.line.ucis, 12);
    const no = Math.floor(th.ply / 2) + 1, mv = (th.m.color === 'w' ? no + '.' : no + '…') + th.m.san;
    // le livre (ouvertures nommées) ne connaît pas toujours la position : on montre alors la suite du moteur, en le disant
    const pa = !THEORY.length ? PA.get(th.m.fenBefore) : null, top = pa && pa.lines[0];
    THEORY_E = top && top.pv && top.pv.length ? lineFrom(th.m.fenBefore, top.pv, 8) : [];
    box.innerHTML = `<div class="exv thv">📖 ${esc(T(th.mine ? 'rvThYou' : 'rvThThey', { m: mv }))}</div>`
      + (THEORY.length ? `<div class="exl"><span class="exk">${esc(T('rvThLine'))}</span><span class="line">${lineHtml(THEORY, 't')}</span></div>${th.line.name ? `<div class="muted small thn">${esc(th.line.name)}</div>` : ''}`
        : `<div class="muted small">${esc(T('rvThNone'))}</div>` + (THEORY_E.length ? `<div class="exl"><span class="exk">${esc(T('rvThEngine'))}</span><span class="line">${lineHtml(THEORY_E, 'e')}</span></div>` : ''))
      + `<div class="muted small exh">${esc(T('rvThSrc'))}</div>`;
  }

  /* ------------------------------------------------------------ jouer la position contre le moteur (niveau réglable)
     Un moteur à part (shared/engine.js, play) : ses réglages de force ne touchent pas la revue. Pas d'évaluation ni de flèche pendant
     la partie ; « Analyser ces coups » la transforme en exploration (chaque coup reçoit sa classe, comme dans la revue). */
  const VS = CX.VS_LEVELS; // shared/engine.js : les mêmes niveaux que les cartes « convertir / tenir » de la page Analyse
  let vs = null, veP = null, veQ = Promise.resolve();
  const vsEngine = () => veP || (veP = (async () => { const e = Engine(); await e.init(); return e; })().catch((err) => { veP = null; throw err; }));
  const vsPlay = (fen, lvl) => { const run = veQ.then(async () => (await vsEngine()).play(fen, lvl)); veQ = run.catch(() => {}); return run; };
  /* le niveau choisi la dernière fois, sinon le plus proche de ton classement dans cette partie */
  const vsLevel = () => CX.vsLevel(myRating());
  function startVs() {
    const fen = shownFen(), g = new Chess(fen); if (g.isGameOver()) return;
    stopAuto(); if (mode === 'retry') leaveRetry();
    const base = mode === 'explore' ? explore.base : cur, pre = mode === 'explore' ? explore.line.slice(0, explore.idx) : [];
    preview = null; retry = null; xsel = null; explainOn = false; theoryOn = false;
    vs = { start: fen, color: g.turn(), game: g, moves: [], last: null, think: false, over: null, err: false, lvl: vsLevel(), flipWas: flip, base, pre };
    mode = 'vs'; flip = vs.color === 'b'; vsEngine().catch(() => {});
    if (tab !== 'moves') setTab('moves');
    renderBoard();
  }
  function leaveVs() { if (!vs) return; flip = vs.flipWas; vs = null; }
  function exitVs() { if (mode !== 'vs') return; const b = vs.base; leaveVs(); mode = null; go(b); }
  const vsSide = (c) => T(c === 'w' ? 'white' : 'black');
  function vsPush(m, prevFen) {
    const fen = vs.game.fen(), parts = fen.split(' ');
    vs.moves.push({ uci: m.from + m.to + (m.promotion || ''), san: m.san, from: m.from, to: m.to, color: m.color, no: m.color === 'w' ? +parts[5] : +parts[5] - 1, fen, prevFen, ev: null, cls: null, best: null, prevBest: null });
    vs.last = { from: m.from, to: m.to };
  }
  function vsCheckOver() {
    const g = vs.game; vs.over = null;
    if (g.isCheckmate()) vs.over = { win: g.turn() === vs.color ? 'eng' : 'me' };
    else if (g.isStalemate()) vs.over = { why: 'rvVsStale' };
    else if (g.isInsufficientMaterial()) vs.over = { why: 'rvVsMat' };
    else if (g.isThreefoldRepetition()) vs.over = { why: 'rvVsRep' };
    else if (g.isDraw()) vs.over = { why: 'rvVsFifty' };
    return !!vs.over;
  }
  function vsMove(from, to) {
    const g = vs.game, mv = g.moves({ square: from, verbose: true }).find((x) => x.to === to);
    if (!mv || vs.think || vs.over || g.turn() !== vs.color) return;
    const prev = g.fen(), m = g.move({ from, to, promotion: mv.promotion ? 'q' : undefined }); xsel = null; vs.err = false;
    vsPush(m, prev);
    if (vsCheckOver()) renderBoard(); else vsReply();
  }
  async function vsReply() {
    const v = vs, fen = v.game.fen(), t0 = Date.now(); v.think = true; renderBoard();
    let uci = null; try { uci = await vsPlay(fen, VS[v.lvl]); } catch (e) { uci = null; }
    await sleep(Math.max(0, 450 - (Date.now() - t0))); // un temps de réflexion visible, même au niveau le plus bas
    if (vs !== v || v.game.fen() !== fen) return;      // quitté entre-temps
    v.think = false;
    let m = null; if (uci) { try { m = v.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }); } catch (e) { m = null; } }
    if (!m) { v.err = true; renderBoard(); return; }
    vsPush(m, fen); vsCheckOver(); renderBoard();
  }
  function vsAction(a) {
    const v = vs; if (!v) return;
    if (a === 'vsquit') return exitVs();
    if (a === 'vsana') {
      const line = v.pre.concat(v.moves), base = v.base; leaveVs(); mode = 'explore'; explore = { base, line, idx: line.length }; xsel = null;
      renderBoard(); v.moves.forEach((x) => judge(x)); if (needBest(xFen())) showBestNow(xFen()); return;
    }
    if (v.think) return;
    if (a === 'vsback') { // ton dernier coup et la réponse du moteur
      do { v.game.undo(); v.moves.pop(); } while (v.moves.length && v.game.turn() !== v.color);
      const l = v.moves[v.moves.length - 1]; v.last = l ? { from: l.from, to: l.to } : null; v.over = null; v.err = false;
      if (v.game.turn() !== v.color) return vsReply();
    } else if (a === 'vsnew') { v.game = new Chess(v.start); v.moves = []; v.last = null; v.over = null; v.err = false; if (v.game.turn() !== v.color) return vsReply(); }
    else if (a === 'vsswap') { v.color = v.color === 'w' ? 'b' : 'w'; flip = v.color === 'b'; if (!v.over && v.game.turn() !== v.color) return vsReply(); }
    else if (a === 'vsretry') { v.err = false; if (v.game.turn() !== v.color) return vsReply(); }
    renderBoard();
  }
  function renderVsComment(el) {
    const v = vs, ov = v.over;
    el.classList.add('try'); el.style.setProperty('--c', ov ? (ov.win === 'me' ? '#81b64c' : ov.win === 'eng' ? '#e0473a' : '#a09d96') : '#d9a441');
    const head = ov ? (ov.win === 'me' ? T('rvVsWin') : ov.win === 'eng' ? T('rvVsLose') : T('rvVsDraw', { w: T(ov.why) })) : v.err ? T('rvVsErr') : v.think ? T('rvVsThink') : T('rvVsYour', { c: vsSide(v.color) });
    const line = v.moves.map((y, k) => `${y.color === 'w' ? `<span class="no">${y.no}.</span>` : k === 0 ? `<span class="no">${y.no}…</span>` : ''}<span class="mvs">${esc(y.san)}</span>`).join(' ');
    const lv = `<label class="vslvl">${esc(T('rvVsLevel'))} <select id="vs-lvl">${VS.map((x, i) => `<option value="${i}"${i === v.lvl ? ' selected' : ''}>${esc(x.e ? T('rvVsL', { e: x.e }) : T('rvVsMax'))}</option>`).join('')}</select> <span class="muted small">${esc(T('rvVsLHint'))}</span></label>`;
    const dis = v.think ? ' disabled' : '';
    el.innerHTML = `<span class="tryic">${v.think ? '<i class="spinb"></i>' : ov ? (ov.win === 'me' ? '🏆' : ov.win === 'eng' ? '♚' : '½') : '♟'}</span><div class="c-main"><div class="t">${esc(head)}</div>`
      + `<div class="s">${esc(T('rvVsStart', { c: vsSide(v.color) }))}</div>${lv}`
      + (line ? `<div class="xline"><span class="xtag vs">${esc(T('rvVsTag'))}</span> ${line}</div>` : '')
      + `<div class="c-acts"><button class="sbtn" data-act="vsback"${dis || (v.moves.length ? '' : ' disabled')}>${esc(T('rvVsBack'))}</button><button class="sbtn" data-act="vsnew"${dis}>${esc(T('rvVsNew'))}</button><button class="sbtn" data-act="vsswap"${dis}>${esc(T('rvVsSwap'))}</button>`
      + (v.err ? '<button class="sbtn main" data-act="vsretry">↻</button>' : '')
      + (v.moves.length ? `<button class="sbtn${ov ? ' main' : ''}" data-act="vsana">${esc(T('rvVsAna'))}</button>` : '') + `<button class="sbtn" data-act="vsquit">${esc(T('rvVsQuit'))}</button></div></div>`;
  }

  /* ------------------------------------------------------------ PGN annoté de la revue : en-têtes, symboles ($1 ! … $4 ??), [%eval] et [%clk]
     (le format que lit Lichess), la classe du coup en commentaire, et le meilleur coup avec sa suite en variante sur tes imprécisions et erreurs */
  const NAG = { superBrilliant: '$3', brilliant: '$3', great: '$1', inaccuracy: '$6', mistake: '$2', miss: '$2', blunder: '$4' };
  const pgnDate = (t) => { const d = new Date(t); return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); };
  const pgnEval = (e) => (!e || e.terminal ? '' : e.mate != null && e.mate !== 0 ? '#' + e.mate : ((e.cp || 0) / 100).toFixed(2));
  const pgnClk = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const pgnQ = (s) => String(s == null ? '' : s).replace(/["\\]/g, '');
  const pgnC = (s) => String(s).replace(/[{}]/g, '');
  function pgnText() {
    const res = G.winner === 'white' ? '1-0' : G.winner === 'black' ? '0-1' : /draw|stalemate|repetition|agreed|insufficient|50move/.test(G.status || '') ? '1/2-1/2' : '*';
    const P = G.players || PLAYERS, name = (c) => pgnQ((P[c] && P[c].name) || (c === meColor ? T('rvYou') : T('rvOpp'))), elo = (c) => (P[c] && P[c].rating > 0 ? P[c].rating : null);
    const at = G.at || INFO.t || null, tcs = G.tcs || INFO.tcs || null, clk = (input && input.clk) || (Array.isArray(INFO.clk) ? INFO.clk : null);
    const hd = [['Event', G.cc ? 'chess.com' : gameId ? 'Lichess' : '?'], ['Site', G.cc ? 'https://www.chess.com/game/' + G.cc : gameId ? 'https://lichess.org/' + gameId : '?'], ['Date', at ? pgnDate(at) : '????.??.??'], ['White', name('w')], ['Black', name('b')], ['Result', res]];
    if (elo('w')) hd.push(['WhiteElo', elo('w')]); if (elo('b')) hd.push(['BlackElo', elo('b')]);
    if (tcs) hd.push(['TimeControl', tcs]); if (G.opening) hd.push(['Opening', pgnQ(G.opening)]);
    hd.push(['Annotator', 'Chess Theme Studio']);
    const acc = (c) => (RES && RES.accuracy[c] != null ? (+RES.accuracy[c]).toFixed(1) + ' %' : '–'), toks = [];
    if (RES) toks.push('{ ' + pgnC(T('rvAcc') + ' : ' + name('w') + ' ' + acc('w') + ' · ' + name('b') + ' ' + acc('b')) + ' }');
    MV().forEach((m, i) => {
      const no = Math.floor(i / 2) + 1, prev = toks[toks.length - 1] || '';
      if (i % 2 === 0) toks.push(no + '.'); else if (i === 0 || /[})]$/.test(prev)) toks.push(no + '...');
      toks.push(m.san + (RES && NAG[m.cls] ? ' ' + NAG[m.cls] : ''));
      const c = [], ev = RES ? pgnEval(RES.evals[i + 1]) : '';
      if (ev) c.push('[%eval ' + ev + ']');
      if (clk && clk[i] != null) c.push('[%clk ' + pgnClk(clk[i]) + ']');
      if (RES && NOTABLE.includes(m.cls)) c.push(pgnC(T('cl_' + m.cls) + (improvable(m) ? '. ' + T('rvBestWas', { m: sanOf(m.fenBefore, m.bestUci) }) : '')));
      if (c.length) toks.push('{ ' + c.join(' ') + ' }');
      if (RES && BAD.includes(m.cls) && m.bestUci) {
        const e = input && input.eng && input.eng[i], top = e && e.lines && e.lines[0], pv = top && top.uci === m.bestUci && top.pv && top.pv.length ? top.pv : [m.bestUci];
        const ln = lineFrom(m.fenBefore, pv, 6);
        if (ln.length) toks.push('(' + ln.map((x, k) => (x.color === 'w' ? x.no + '. ' : k === 0 ? x.no + '... ' : '') + x.san).join(' ') + ')');
      }
    });
    toks.push(res);
    const rows = []; let row = '';
    toks.join(' ').split(' ').forEach((w) => { if (row && row.length + 1 + w.length > 80) { rows.push(row); row = w; } else row = row ? row + ' ' + w : w; });
    if (row) rows.push(row);
    return hd.map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + rows.join('\n') + '\n';
  }
  function pgnFile() {
    const P = G.players || PLAYERS, at = G.at || INFO.t || Date.now(), d = new Date(at);
    const n = (c) => ((P[c] && P[c].name) || (c === 'w' ? 'blancs' : 'noirs')).replace(/[^\w-]+/g, '');
    return `${n('w')}-${n('b')}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.pgn`;
  }
  function pgnSay(m) { const e = $('pgn-msg'); e.textContent = m; clearTimeout(pgnSay.t); pgnSay.t = setTimeout(() => { e.textContent = ''; }, 3000); }

  /* ------------------------------------------------------------ « Mes revues » : la bibliothèque partagée avec la page Analyse */
  const LIB = CX.Lib, compactEng = LIB.compactEng;
  /* infos de chess.com arrivées après l'ouverture de la revue (l'API publique a répondu en retard) : le service worker les a gardées */
  async function lateInfo() {
    if (INFO.tc || !G.cc || !hasChrome || !chrome.storage.session) return;
    try { const k = 'cxInfo:' + G.cc, x = (await chrome.storage.session.get(k))[k]; if (x) Object.assign(INFO, { tc: LIB.tcOf(x.tc), w: x.w || null, t: +x.t || 0, clk: Array.isArray(x.clk) ? x.clk : null, tcs: x.tcs || null, flag: x.flag || null }); } catch (e) { /* rien de plus à savoir */ }
  }
  async function saveReview() {
    if (!hasChrome || isDemo || !saveKey || !input || !RES) return;
    try {
      await lateInfo();
      const winner = INFO.w === 'white' || INFO.w === 'black' ? INFO.w : G.winner || null, status = INFO.w === 'draw' ? 'draw' : G.status || '';
      // pendule de la partie (temps restant après chaque demi-coup) : gestion du temps dans la Progression
      const clk = Array.isArray(INFO.clk) && INFO.clk.length >= G.sans.length ? INFO.clk.slice(0, G.sans.length) : input.clk || null;
      await LIB.save({ key: saveKey, id: gameId || null, local: !!input.local, at: INFO.t || Date.now(), atGame: !!INFO.t, me: meColor, players: G.players, opening: G.opening || '', winner, status, result: G.result || '', acc: RES.accuracy, sum: RES.summary, cc: G.cc || null, mh: LIB.hash(G.sans), n: G.sans.length, src: 'review', depth: input.depth || null, tc: INFO.tc || G.tc || null, tcs: INFO.tcs || G.tcs || null, flag: INFO.flag || G.flag || null, hasClk: !!clk },
        { sans: G.sans, evals: input.evals, bestUcis: input.bestUcis || null, vars: input.vars || null, bookPly: input.bookPly || 0, bookExact: !!input.bookExact, eng: compactEng(input.eng), local: !!input.local, depth: input.depth || null, clk });
    } catch (e) { /* plus de place : la revue reste affichée, simplement pas gardée */ }
  }
  /* e = { meta, data } (CX.Lib.get) */
  function openSaved(e) {
    const m = e.meta, d = e.data;
    saveKey = m.key; meColor = m.me || meColor; flip = meColor === 'b'; openedSrc = m.src || 'review';
    G = { sans: d.sans, rp: replay(d.sans), players: m.players || PLAYERS, bookPly: d.bookPly || 0, bookExact: !!d.bookExact, opening: m.opening || '', winner: m.winner || null, status: m.status || '', result: m.result || '', cc: m.cc || null, title: m.title || '', tc: m.tc || null, tcs: m.tcs || null, flag: m.flag || null, at: m.at || null };
    input = { sans: d.sans, evals: d.evals, bestUcis: d.bestUcis || null, vars: d.vars || null, bookPly: d.bookPly || 0, bookExact: !!d.bookExact, eng: d.eng || {}, local: !!(m.local || d.local), depth: d.depth || m.depth || null, clk: d.clk || null };
    Object.keys(input.eng).forEach((k) => rememberEng(baseFen(+k), input.eng[k])); // réessayer et explorer reprennent ces calculs
    ready = true; pollStop = true; $('wait').hidden = true; tab = startPly ? 'moves' : 'summary';
    // déjà analysée : rien n'est recalculé, sauf ce qui l'a été moins profond que le réglage (refine met la revue à niveau)
    showHeader(); recompute(); go(Math.min(startPly, G.rp.length)); refine();
  }
  const titleOf = (e) => e.title || `${(e.players && e.players.w && e.players.w.name) || T(e.me === 'w' ? 'rvYou' : 'rvOpp')} – ${(e.players && e.players.b && e.players.b.name) || T(e.me === 'b' ? 'rvYou' : 'rvOpp')}`;
  async function renderHistory() {
    const list = hasChrome ? await LIB.list() : [], box = $('history');
    box.innerHTML = (list.length ? list.slice(0, 12).map((e) => {
      const acc = e.acc && e.acc[e.me] != null ? `${(+e.acc[e.me]).toFixed(1)} %` : '–', when = new Date(e.at).toLocaleDateString(A.getLang(), { day: '2-digit', month: '2-digit' });
      const res = e.winner === 'white' ? '1-0' : e.winner === 'black' ? '0-1' : /draw|stalemate/.test(e.status || '') ? '½-½' : '';
      return `<div class="hrow${e.key === saveKey ? ' on' : ''}"><a class="hlink" href="review.html?saved=${encodeURIComponent(e.key)}"><b>${esc(titleOf(e))}</b><span class="muted">${esc(when)}${res ? ' · ' + res : ''}${e.local ? ' · ' + esc(T('rvLocalTag')) : ''}${e.opening ? ' · ' + esc(e.opening) : ''}</span></a><span class="hacc">${acc}</span><button class="hdel" data-del="${esc(e.key)}" title="${esc(T('rvDelete'))}">🗑</button></div>`;
    }).join('') : `<div class="hempty">${esc(T('rvNoHistory'))}</div>`) + `<a class="hall" href="../analyse/analyse.html#revues" target="_blank">📚 ${esc(T('rvLibAll', { n: list.length }))}</a>`;
  }
  async function toggleHistory(force) {
    const box = $('history'), open = force != null ? force : box.hidden;
    if (open) await renderHistory();
    box.hidden = !open; $('btn-history').classList.toggle('on', open);
  }

  /* ------------------------------------------------------------ analyse locale (méthode 100 % locale, ou secours sans Lichess) */
  async function runLocal(depth) {
    if (localRunning) return; localRunning = true; pollStop = true; gen++;
    $('wait').hidden = false; $('btn-local').disabled = true; $('noStart').hidden = true; $('localRow').hidden = true;
    const N = G.rp.length + 1;
    const prog = (a) => { $('waitTitle').textContent = T('rvLocalProg', { a, b: N }); $('waitFill').style.width = (100 * a / N) + '%'; $('waitProg').textContent = T('rvDepthOf', { d: depth }); $('waitSub').textContent = ''; };
    prog(0);
    // chaque position : 2 lignes + le coup joué, dans la même recherche (voir analysePly) ; l'ancienne analyse éventuelle est remplacée
    const keep = input; PA.clear();
    input = { sans: G.sans, evals: Array.from({ length: N }, () => ({ cp: 0 })), bestUcis: null, bookPly: G.bookPly, bookExact: !!G.bookExact, eng: {}, local: true, depth };
    try { await pooled([...Array(N).keys()], depth, (a) => prog(a)); } catch (e) { input = keep; localRunning = false; $('waitTitle').textContent = T('rvEngFail'); return; }
    ready = true; localRunning = false; $('wait').hidden = true; tab = 'summary'; recompute(); saveReview(); refine(); closeLichessTab();
  }

  /* ------------------------------------------------------------ Lichess : lecture de la partie + attente de l'analyse */
  const API = 'https://lichess.org/game/export/', QS = '?moves=true&opening=true&evals=true&accuracy=false&tags=false&clocks=false&literate=false&pgnInJson=false';
  async function fetchGame() {
    const r = await fetch(API + gameId + QS, { headers: { Accept: 'application/json' } });
    if (r.status === 429) { const e = new Error('429'); e.code = 429; throw e; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  /* juste après l'import, Lichess peut ne pas encore connaître la partie (ou limiter les requêtes) : on réessaie avant d'abandonner */
  async function fetchGameRetry() {
    for (let i = 0; ; i++) {
      try { return await fetchGame(); } catch (e) { if (i >= 3) throw e; await sleep(e.code === 429 ? 60000 : 1500 * (i + 1)); }
    }
  }
  const closeLichessTab = () => { if (hasChrome && gameId && reviewCfg().closeTab) chrome.runtime.sendMessage({ type: 'CX_REVIEW_DONE', id: gameId }); };
  function setGame(g) {
    const sans = (g.moves || '').split(' ').filter(Boolean);
    const lichessName = (c) => (g.players && g.players[c] && g.players[c].user && g.players[c].user.name) || '';
    const players = { w: { name: PLAYERS.w.name || lichessName('white'), rating: PLAYERS.w.rating }, b: { name: PLAYERS.b.name || lichessName('black'), rating: PLAYERS.b.rating } };
    G = { sans, rp: replay(sans), players, bookPly: g.opening && g.opening.ply ? g.opening.ply : 0, opening: g.opening && g.opening.name || '', winner: g.winner || null, status: g.status || '', cc: ccParam };
  }
  function showHeader() {
    const res = G.winner === 'white' ? T('rvWhiteWins') : G.winner === 'black' ? T('rvBlackWins') : /draw|stalemate/.test(G.status) ? T('rvDraw') : '';
    $('openingName').textContent = [G.opening, G.result || res].filter(Boolean).join(' · ');
    if (G.players && G.players.w.name && G.players.b.name) document.title = `${G.players.w.name} – ${G.players.b.name} · ${T('rvTitle')}`;
    if (gameId) { const a = $('lichessLink'); a.hidden = false; a.href = 'https://lichess.org/game/' + gameId + '/' + (meColor === 'b' ? 'black' : 'white'); }
  }
  function showWait(a, n) {
    $('wait').hidden = false; $('waitTitle').textContent = T('rvWaitTitle'); $('waitSub').textContent = T('rvWaitSub');
    $('waitProg').textContent = a ? T('rvWaitProg', { a, b: n }) : T('rvWaitStart'); $('waitFill').style.width = (n ? 100 * a / n : 0) + '%';
  }
  function showNoStart() { $('noStart').hidden = false; $('noStart').textContent = T('rvNoStart'); $('localRow').hidden = false; }
  async function poll() {
    const t0 = Date.now(), n = G.sans.length; let lastN = -1, lastChange = Date.now();
    showWait(0, n);
    while (!ready && !pollStop) {
      try {
        const g = await fetchGame(), a = g.analysis || [];
        if (pollStop) return;
        if (a.length !== lastN) { lastN = a.length; lastChange = Date.now(); }
        showWait(a.length, n);
        // Lichess peut omettre les derniers coups : analyse stable pendant 9 s (il manque 1 coup) ou 60 s (il en manque plus) = terminée
        const stable = Date.now() - lastChange;
        if (a.length >= n || (a.length >= n - 1 && a.length > 0 && stable > 9000) || (a.length > 0 && stable > 60000)) {
          input = { sans: G.sans, evals: R.evalsFromLichess(a, n), bestUcis: R.bestFromLichess(a, n), vars: a.slice(0, n).map((x) => (x && x.variation) || null), bookPly: G.bookPly, eng: {} };
          ready = true; $('wait').hidden = true; tab = 'summary'; recompute(); saveReview(); refine(); closeLichessTab();
          return;
        }
      } catch (e) { if (e.code === 429) { await sleep(60000); continue; } }
      const waited = Date.now() - t0;
      if (waited > 40000 && lastN <= 0) showNoStart();
      if (waited > 15 * 60000) { showNoStart(); return; }
      await sleep(4000); // Lichess demande de ne pas enchaîner les requêtes
    }
  }

  /* ------------------------------------------------------------ démarrage */
  function fatal(msg, info) { $('fatal').hidden = false; $('fatal').classList.toggle('info', !!info); $('fatal').textContent = msg; $('layout').hidden = true; }
  async function boot() {
    const st = hasChrome ? await new Promise((r) => chrome.storage.local.get(['chessSettings', 'chessAnalysisProfile', 'cxBlind'], r)) : {};
    BLIND_ST = (st && st.cxBlind) || {};
    A.setLang(((st || {}).chessAnalysisProfile || {}).uiLang); document.documentElement.lang = A.getLang();
    S = CX.migrate((st || {}).chessSettings || null);
    document.querySelectorAll('[data-i]').forEach((n) => { n.textContent = T(n.dataset.i); });
    document.querySelectorAll('[data-i-title]').forEach((n) => { n.title = T(n.dataset.iTitle); });
    $('btn-studio').addEventListener('click', () => { if (hasChrome) chrome.runtime.openOptionsPage(); });
    $('btn-history').addEventListener('click', (e) => { e.stopPropagation(); toggleHistory(); });
    $('history').addEventListener('click', async (e) => { const d = e.target.closest('[data-del]'); if (!d) return; e.preventDefault(); e.stopPropagation(); await LIB.remove(d.dataset.del); renderHistory(); });
    // en exploration, ← → parcourent la variante (← au début revient à la partie)
    const back = () => (mode === 'explore' ? (explore.idx > 0 ? xGo(explore.idx - 1) : exitExplore()) : go(cur - 1, true));
    const fwd = () => (mode === 'explore' ? xGo(explore.idx + 1) : go(cur + 1, true));
    $('c-first').onclick = () => go(0, true); $('c-prev').onclick = back; $('c-next').onclick = fwd; $('c-last').onclick = () => go(1e9, true);
    $('c-play').onclick = () => toggleAuto();
    $('btn-practice').onclick = () => { const pr = practiceState(); if (pr) return startRetry(pr.list[pr.k], pr.list); const list = myMistakes(); if (list.length) startRetry(list[0], list); };
    $('btn-puzzles').onclick = () => { const b = $('puzzles'); b.hidden = !b.hidden; $('btn-puzzles').classList.toggle('on', !b.hidden); if (!b.hidden) renderPuzzles(); };
    $('btn-vs').onclick = () => startVs();
    document.addEventListener('change', (e) => { if (e.target.id === 'vs-lvl' && vs) { vs.lvl = +e.target.value; try { localStorage.setItem('cxVsLevel', String(vs.lvl)); } catch (err) { /* simple confort */ } } });
    $('btn-pgn').onclick = () => { const url = URL.createObjectURL(new Blob([pgnText()], { type: 'application/x-chess-pgn' })), a = document.createElement('a'); a.href = url; a.download = pgnFile(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); pgnSay(T('rvPgnSaved')); };
    $('btn-pgn-copy').onclick = async () => { try { await navigator.clipboard.writeText(pgnText()); pgnSay(T('rvPgnCopied')); } catch (e) { pgnSay(T('rvPgnFail')); } };
    $('btn-theory').onclick = () => { const th = theoryExit(); if (!th) return; theoryOn = true; explainOn = false; go(th.ply + 1); if (tab !== 'moves') setTab('moves'); };
    $('puzzles').addEventListener('click', (e) => { const b = e.target.closest('[data-pz]'); if (b) puzzlesHere(b.dataset.pz, b); });
    $('c-stops').onclick = (e) => { e.stopPropagation(); const s = $('stops'); s.hidden = !s.hidden; $('c-stops').classList.toggle('on', !s.hidden); if (!s.hidden) renderStops(); };
    $('stops').addEventListener('change', () => { STOPS = [...document.querySelectorAll('#stops input:checked')].map((i) => i.value); keepStops(); });
    $('stops').addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('[data-st="def"]')) { STOPS = STOP_DEF.slice(); keepStops(); renderStops(); } });
    $('trainer').addEventListener('click', (e) => { if (e.target.id === 'trainer') closeTrainer(); });
    document.querySelectorAll('.tabb').forEach((b) => { b.onclick = () => setTab(b.dataset.tab); });
    $('c-flip').onclick = () => { flip = !flip; renderBoard(); };
    $('c-arrow').checked = showArrow;
    $('c-arrow').onchange = (e) => { showArrow = e.target.checked; try { localStorage.setItem('cxArrow', showArrow ? '1' : '0'); } catch (err) { /* simple confort */ } renderBoard(); };
    $('localDepth').value = String(CX.localDepth(reviewCfg()));
    $('btn-local').onclick = () => runLocal(+$('localDepth').value);
    document.addEventListener('click', (e) => {
      if (!$('history').hidden && !e.target.closest('#history, #btn-history')) toggleHistory(false);
      if (!$('stops').hidden && !e.target.closest('#stops, #c-stops')) { $('stops').hidden = true; $('c-stops').classList.remove('on'); }
      if (e.target.closest('#trainer')) return; // l'entraîneur gère ses propres clics
      const bl = e.target.closest('[data-bl]'); if (bl) { blindAction(bl.dataset.bl, bl.dataset.l); return; } // analyse à l'aveugle
      const act = e.target.closest('[data-act]');
      if (act) { const a = act.dataset.act; if (a.startsWith('vs')) vsAction(a); else if (a === 'retry') startRetry(cur - 1); else if (a === 'explain') { explainOn = !explainOn; theoryOn = false; if (mode === 'preview') { mode = null; preview = null; } renderBoard(); } else if (a === 'xback') exitExplore(); else retryAction(a); return; }
      const xi = e.target.closest('[data-xi]'); if (xi && mode === 'explore') { xGo(+xi.dataset.xi); return; }
      const pv = e.target.closest('[data-pv]'); if (pv) { showPreview(pv.dataset.pv); return; }
      const sq = e.target.closest('#board .sq'); if (sq) { if (Date.now() - suppressClick > 80) squareClick(sq.dataset.s); return; }
      const b = e.target.closest('[data-p]'); if (b) go(+b.dataset.p);
    });
    $('board').addEventListener('contextmenu', (e) => e.preventDefault()); // le clic droit sert à dessiner
    $('board').addEventListener('pointerdown', (e) => {
      if (e.button === 2) return startDraw(e);
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (blind) return;
      clearDraw();
      const g = moveGame(), q = e.target.closest('.sq'); if (!g || !q) return;
      const p = g.get(q.dataset.s); if (!p || p.color !== g.turn()) return;
      drag = { from: q.dataset.s, x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null, size: 0, game: g };
      window.addEventListener('pointermove', dragMove); window.addEventListener('pointerup', dragUp); window.addEventListener('pointercancel', dragUp);
    });
    document.addEventListener('keydown', (e) => {
      if (!$('trainer').hidden) { if (e.key === 'Escape') closeTrainer(); return; } // l'entraîneur est ouvert : les flèches ne bougent pas la partie dessous
      if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+F reste la recherche du navigateur
      if (mode === 'vs') { if (e.key === 'Escape') exitVs(); else if (e.key === 'f' || e.key === 'F') $('c-flip').click(); return; } // contre le moteur : les flèches ne quittent pas la partie
      if (e.key === 'Escape') { if (!$('history').hidden) toggleHistory(false); else if (mode === 'retry') retryAction('quit'); else if (mode === 'explore') exitExplore(); else if (mode === 'preview') { mode = null; preview = null; renderBoard(); } return; }
      if (blind && !blind.pending && /^[1-7]$/.test(e.key)) { blindAction('lab', BL.LABELS[+e.key - 1]); e.preventDefault(); return; } // noter le coup : 1 à 7
      if (e.key === ' ' && e.target.tagName !== 'BUTTON') { toggleAuto(); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft') { back(); e.preventDefault(); } else if (e.key === 'ArrowRight') { fwd(); e.preventDefault(); }
      else if (e.key === 'Home') { go(0, true); e.preventDefault(); } else if (e.key === 'End') { go(1e9, true); e.preventDefault(); } else if (e.key === 'f' || e.key === 'F') $('c-flip').click();
    });
    if (isDemo) {
      const D = globalThis.CX_REVIEW_DEMO; if (!D) return fatal(T('rvNoGame'));
      $('demoTag').hidden = false; $('btn-history').hidden = true;
      G = { sans: D.sans, rp: replay(D.sans), bookPly: D.bookPly, opening: D.opening, winner: 'white', status: 'mate', players: { w: { name: D.white }, b: { name: D.black } }, result: D.result };
      const eng = {}; Object.keys(D.eng || {}).forEach((k) => { eng[k] = { lines: D.eng[k] }; });
      input = { sans: D.sans, evals: D.evals, bookPly: D.bookPly, eng }; ready = true;
      tab = 'summary'; showHeader(); recompute(); go(31); // on arrive sur le super brillant : 16.Qb8+
      return;
    }
    // revue déjà faite : affichage immédiat, sans attendre Lichess ni le moteur
    const lib = hasChrome ? await LIB.list() : [];
    libLevel = CX.Level ? CX.Level.fromEntries(lib, 20) : null;
    const reopen = async (key) => { const e = key && await LIB.get(key); if (e) openSaved(e); return !!e; };
    if (savedKey) { if (await reopen(savedKey)) { if (wantHistory) toggleHistory(true); return; } return fatal(T('rvNoHistory'), true); }
    if (wantHistory) { if (lib.length && await reopen(lib[0].key)) { toggleHistory(true); return; } return fatal(T('rvNoHistory'), true); }
    if (localKey) {
      const k = 'cxLocal:' + localKey, s = hasChrome && chrome.storage.session ? (await chrome.storage.session.get(k))[k] : null;
      if (!s || !Array.isArray(s.sans)) return fatal(T('rvNoGame'));
      if (s.info) Object.assign(INFO, { tc: LIB.tcOf(s.info.tc), w: /^(white|black|draw)$/.test(s.info.w || '') ? s.info.w : null, t: +s.info.t || 0, clk: Array.isArray(s.info.clk) ? s.info.clk : null, tcs: s.info.tcs || null, flag: s.info.flag || null });
      const mh = LIB.hash(s.sans), known = await LIB.find({ cc: s.cc, mh });
      if (known && await reopen(known.key)) return; // partie déjà analysée : on la rouvre telle quelle
      saveKey = s.cc ? 'cc:' + s.cc : 'mv:' + mh;
      const rp = replay(s.sans), last = new Chess(rp.length ? rp[rp.length - 1].fenAfter : START), op = R.openingOf(s.eco);
      G = { sans: s.sans, rp, players: { w: { name: PLAYERS.w.name, rating: PLAYERS.w.rating }, b: { name: PLAYERS.b.name, rating: PLAYERS.b.rating } }, bookPly: op ? Math.min(op.ply, s.sans.length) : 0, bookExact: true, opening: op ? op.name : '', winner: last.isCheckmate() ? (last.turn() === 'w' ? 'black' : 'white') : null, status: last.isCheckmate() ? 'mate' : last.isDraw() ? 'draw' : '', cc: s.cc || null };
      showHeader(); renderMoveList(); renderBoard(); go(0);
      runLocal(CX.localDepth(reviewCfg()));
      return;
    }
    if (!gameId) return fatal(T('rvNoGame'));
    { const known = await LIB.find({ key: saveKey, cc: ccParam }); if (known && await reopen(known.key)) { closeLichessTab(); return; } }
    // onglet Lichess en arrière-plan : pas connecté = aucune analyse à attendre, on propose l'analyse locale tout de suite
    if (hasChrome) chrome.runtime.onMessage.addListener((m) => { if (m && m.type === 'CX_REVIEW_NEED_LOGIN' && m.id === gameId && G && !ready && !localRunning) showNoStart(); });
    showWait(0, 0);
    try { setGame(await fetchGameRetry()); } catch (e) { return fatal(T('rvLoadErr', { m: e.message })); }
    showHeader(); renderMoveList(); renderBoard(); go(0);
    poll();
  }
  // lecture seule, pour les tests : profondeur du calcul d'une position, classe et profondeur d'un coup de la revue
  globalThis.CXRevDebug = { depthOf: (fen) => (PA.get(fen) || {}).depth || 0, shown: () => shownFen(), mode: () => mode, cls: (i) => (RES && RES.moves[i] ? RES.moves[i].cls : null), best: (i) => (RES && RES.moves[i] ? RES.moves[i].bestUci : null), engDepth: (i) => (input && input.eng && input.eng[i] ? input.eng[i].depth || 0 : 0) };
  boot().catch((e) => fatal(String(e && e.message || e)));
})();
