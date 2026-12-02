/* Interactive board: "find the best move". Depends on ChessLib (vendor/chess.js) and, for the default pieces, on CX_DEFAULT_PIECES.
   o: { fen, color (side at the bottom), bestUci, bestSan?, playedUci?, playedSan?, T, light, dark, img? (theme board image), pieces,
         solution?: [uci…] (multi-move puzzle: the opponent's moves play by themselves; a mate on the last move is always good),
         judge?: async (uci) => { ok, msg } (a move other than the solution: the engine says whether it is as good),
         accept?: (uci, step, fen) => { msg } | null (on one of your moves, another move accepted right away, e.g. another book move: solved, the line stops),
         judgeAlt?: async (uci, fen, expected) => { ok, msg } (on one of your moves, otherwise: the engine says whether it is as good; yes = solved, the line stops),
         lastMove?: { from, to } (the move just played), links?: [{ label, url }], onResult?: ({ solved, clean, shown }) => void,
         play?: { goal: 'win' | 'hold' | 'mate', moves, ok?, half?, engine: { move: async (fen) => uci, eval: async (fen) => { cp | mate } (from White's side) },
                  judge?: async (game, pn) => { res: 'clean' | 'solved' | 'fail', txt } | null, done?: (game) => bool }
           (play the position against the engine: your `moves` moves, then the engine judges — win: keep +3, hold: hold at −1.5 or better,
            mate: mate before the end; ok / half: the success thresholds, in centipawns from your side; judge: another judge (the endgame
            tablebase), null = the thresholds; done: goal reached before the end, e.g. pawn promoted) } */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function mount(el, o) {
    const Chess = root.ChessLib.Chess, T = o.T || ((k) => k);
    const flip = o.color === 'b', start = o.fen;
    const seq = o.solution && o.solution.length ? o.solution.slice() : o.bestUci ? [o.bestUci] : [];
    let game = new Chess(start), step = 0, sel = null, hint = null, sol = null, last = o.lastMove || null, bad = null, solved = false, busy = false, msg = '', msgCls = '', wrong = null, wrongT = 0;
    let errors = 0, hinted = false, shown = false, reported = false;
    // the engine is thinking: pend = the move being judged, shown as played (the piece stays on its target square); spin = the spinner's square
    let pend = null, spin = null;
    const P = o.play || null; let pn = 0; // against the engine: your moves played
    const pieceUrl = (p) => { const k = p.color + p.type.toUpperCase(); return (o.pieces && o.pieces[k]) || (root.CX_DEFAULT_PIECES && root.CX_DEFAULT_PIECES[k]) || ''; };
    const light = o.light || '#f0d9b5', dark = o.dark || '#b58863';
    const sanAt = (fen, uci) => { try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch (e) { return uci; } };
    const bestSan = o.bestSan || (seq[0] ? sanAt(start, seq[0]) : '');
    const links = o.links || [{ label: '♟ ' + T('bdLichess'), url: `https://lichess.org/analysis/${start.replace(/ /g, '_')}?color=${flip ? 'black' : 'white'}` }];
    const report = () => { if (reported || !o.onResult) return; reported = true; try { o.onResult({ solved: !shown, clean: !shown && !errors && !hinted, shown }); } catch (e) { /* nothing */ } };

    function legalFrom(s) { return game.moves({ square: s, verbose: true }); }
    function paint() {
      if (!el.isConnected && el._mounted) return;
      el._mounted = true;
      const idle = P ? T('bdPlayGo', { g: T(P.goal === 'hold' ? 'bdGoalHold' : P.goal === 'mate' ? 'bdGoalMate' : 'bdGoalWin'), n: P.moves }) : T(game.turn() === 'w' ? 'bdWhite' : 'bdBlack');
      let h = `<div class="cxb-msg ${msgCls}">${msgCls === 'ko' ? '<span class="xpill">✕</span> ' : ''}${esc(msg || idle)}</div><div class="cxb${o.img ? ' img' : ''}${wrong ? ' wrong' : ''}${busy ? ' busy' : ''}" style="--l:${light};--d:${dark}${o.img ? `;background-image:url('${String(o.img).replace(/'/g, '%27')}')` : ''}">`;
      const targets = sel ? legalFrom(sel).map((m) => m.to) : [];
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const file = flip ? 7 - f : f, rank = flip ? r : 7 - r, s = FILES[file] + (rank + 1);
        const p = (pend ? pend.view : game).get(s), isDark = (file + rank) % 2 === 0;
        const cls = ['sq', isDark ? 'dk' : 'lt'];
        if (s === sel) cls.push('sel'); if (hint === s) cls.push('hint'); if (pend ? s === pend.from || s === pend.to : last && (s === last.from || s === last.to)) cls.push('last');
        if (sol && (s === sol.from || s === sol.to)) cls.push('sol'); if (bad === s) cls.push('bad'); if (targets.includes(s)) cls.push(p ? 'cap' : 'tgt');
        // missed move: the piece goes to the target square, red cross, the board shakes, then it comes back
        const ghost = wrong && wrong.to === s ? `<i class="pc wpc" style="background-image:url('${wrong.url}');--dx:${(FILES.indexOf(wrong.from[0]) - FILES.indexOf(wrong.to[0])) * (flip ? -1 : 1)};--dy:${(+wrong.to[1] - +wrong.from[1]) * (flip ? -1 : 1)}"></i><span class="xbad">✕</span>` : '';
        h += `<div class="${cls.join(' ')}" data-s="${s}">${p ? `<i class="pc${wrong && wrong.from === s ? ' gone' : ''}" style="background-image:url('${pieceUrl(p)}')"></i>` : ''}${ghost}${spin === s ? '<span class="bdg ld"><i class="spinb"></i></span>' : ''}${f === 0 ? `<b class="rk">${rank + 1}</b>` : ''}${r === 7 ? `<b class="fl">${FILES[file]}</b>` : ''}</div>`;
      }
      h += drawSvg() + `</div><div class="cxb-acts">${P ? `<button data-b="giveup"${solved ? ' disabled' : ''}>🏳 ${esc(T('bdGiveUp'))}</button>` : `<button data-b="hint"${solved || busy ? ' disabled' : ''}>💡 ${esc(T('bdHint'))}</button><button data-b="sol"${solved || busy ? ' disabled' : ''}>👁 ${esc(T('bdSol'))}</button>`}<button data-b="reset"${busy ? ' disabled' : ''}>↺ ${esc(T('bdReset'))}</button>
        ${links.map((l) => `<a class="btn" target="_blank" rel="noopener" href="${esc(l.url)}">${esc(l.label)}</a>`).join('')}</div>
        ${o.playedSan ? `<div class="cxb-played">${esc(T('bdPlayed', { m: o.playedSan }))}</div>` : ''}`;
      el.innerHTML = h;
      el.dataset.fen = game.fen(); // the displayed position (read-only: tests, debugging)
    }
    const finish = (text) => { solved = true; sel = hint = null; msg = text; msgCls = 'ok'; report(); };
    function reset() { pn = 0; game = new Chess(start); step = 0; sel = hint = sol = bad = null; pend = spin = null; last = o.lastMove || null; solved = busy = false; msg = msgCls = ''; paint(); }
    const pendOf = (from, to, uci) => { try { const v = new Chess(game.fen()); v.move({ from, to, promotion: uci[4] || undefined }); return { view: v, from, to }; } catch (e) { return null; } };
    function wrongMove(from, to, text) {
      errors++; msg = text; msgCls = 'ko'; bad = to; sel = null;
      const pc = game.get(from); wrong = { from, to, url: pc ? pieceUrl(pc) : '' };
      clearTimeout(wrongT); wrongT = setTimeout(() => { bad = null; wrong = null; if (el.isConnected) paint(); }, 1000);
    }
    /* accepted move: on to the next one of the line (the opponent's reply plays by itself), or it is over */
    function play(uci) { const m = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }); last = { from: m.from, to: m.to }; step++; return m; }
    function accepted(uci, text) {
      sel = hint = null; play(uci);
      if (step >= seq.length) return finish(text || T(seq.length > 1 ? 'bdDone' : 'bdOk', { m: bestSan }));
      msg = T('bdGood'); msgCls = 'ok'; busy = true; paint();
      setTimeout(() => { if (!el.isConnected) return; play(seq[step]); busy = false; if (step >= seq.length) finish(T('bdDone')); else { msg = T('bdNext'); msgCls = ''; } paint(); }, 450);
    }
    /* ---- against the engine: any legal move, the engine replies; after your P.moves moves (or at the end of the game), it judges */
    const s0 = o.color === 'b' ? -1 : 1, cpMine = (e) => (!e ? 0 : e.mate != null && e.mate !== 0 ? (e.mate > 0 ? 1000 : -1000) * s0 : (e.cp || 0) * s0);
    const fmtCp = (cp) => (Math.abs(cp) >= 1000 ? T('bdMate') : (cp > 0 ? '+' : cp < 0 ? '−' : '') + Math.abs(cp / 100).toFixed(1));
    async function endPlay() {
      let res, cp = 0, txt;
      if (game.isCheckmate()) { const mine = game.turn() !== o.color; res = mine ? 'clean' : 'fail'; txt = T(mine ? 'bdPlayMate' : 'bdPlayMated'); }
      else if (game.isDraw()) { res = P.goal === 'hold' ? 'clean' : 'fail'; txt = T(P.goal === 'hold' ? 'bdPlayHeld' : game.isStalemate() ? 'bdPlayStale' : 'bdPlayDraw'); }
      else {
        busy = true; msg = T('bdJudge'); msgCls = ''; paint();
        let v = null;
        if (P.judge) { try { v = await P.judge(game, pn); } catch (e) { v = null; } }
        if (!v) { try { cp = cpMine(await P.engine.eval(game.fen())); } catch (e) { cp = 0; } }
        busy = false; if (!el.isConnected) return;
        if (v) { res = v.res; txt = v.txt; } else {
          const ok = P.ok != null ? P.ok : P.goal === 'hold' ? -150 : 300, half = P.half != null ? P.half : P.goal === 'hold' ? -300 : P.goal === 'mate' ? 600 : 100;
          // mate goal: no mate in time but still winning = almost; otherwise the thresholds (keep the advantage, hold)
          res = P.goal === 'mate' ? (cp >= half ? 'solved' : 'fail') : cp >= ok ? 'clean' : cp >= half ? 'solved' : 'fail';
          txt = T(P.goal === 'mate' && res === 'solved' ? 'bdPlayNoMate' : res === 'clean' ? 'bdPlayWin' : res === 'solved' ? 'bdPlayHalf' : 'bdPlayLost', { e: fmtCp(cp), n: pn });
        }
      }
      if (res === 'fail') shown = true; else if (res === 'solved') errors++;
      solved = true; sel = hint = null; msg = txt; msgCls = res === 'fail' ? 'ko' : 'ok'; report(); paint();
    }
    async function attemptPlay(from, to) {
      const mv = legalFrom(from).find((m) => m.to === to); if (!mv || busy || solved) return;
      sel = hint = null; play(from + to + (mv.promotion ? 'q' : '')); pn++;
      const reached = () => !!(P.done && P.done(game)); // goal reached (pawn promoted, opponent's pawn taken): judged right away
      if (game.isGameOver() || reached()) return endPlay();
      busy = true; msg = T('bdThink'); msgCls = ''; spin = to; paint();
      const fen = game.fen(); let u = null;
      try { u = await P.engine.move(fen); } catch (e) { u = null; }
      if (!el.isConnected || game.fen() !== fen) return; // restarted in the meantime
      busy = false; spin = null;
      if (u) { try { play(u); } catch (e) { /* move refused: judge the position as it is */ } }
      if (!u || game.isGameOver() || pn >= P.moves || reached()) return endPlay();
      msg = T('bdPlayLeft', { n: P.moves - pn }); msgCls = ''; paint();
    }
    async function attempt(from, to) {
      if (P) return attemptPlay(from, to);
      const mv = legalFrom(from).find((m) => m.to === to); if (!mv || busy) return;
      let alt = null;
      const exp = seq[step] || '', uci = from + to + (mv.promotion ? (exp.slice(0, 4) === from + to && exp[4] ? exp[4] : 'q') : '');
      const mates = (() => { const c = new Chess(game.fen()); c.move({ from, to, promotion: uci[4] || undefined }); return c.isCheckmate(); })();
      if (exp && uci.slice(0, 4) === exp.slice(0, 4)) accepted(exp);
      else if (mates && step === seq.length - 1) accepted(uci);   // another mate is just as good (like on Lichess)
      else if (step === 0 && o.playedUci && uci.slice(0, 4) === o.playedUci.slice(0, 4)) wrongMove(from, to, T('bdSame', { m: o.playedSan || '' }));
      else if (o.accept && step % 2 === 0 && (alt = o.accept(uci, step, game.fen()))) { sel = hint = null; play(uci); finish(alt.msg); } // another good move (openings: another book move): solved, the set stops there
      else if (o.judgeAlt && step % 2 === 0) { // an out-of-book move: solved if it is worth the theory for the engine
        busy = true; sel = null; msg = T('bdCheck'); msgCls = ''; pend = pendOf(from, to, uci); spin = to; paint();
        const f0 = game.fen(); let r = null; try { r = await o.judgeAlt(uci, f0, exp); } catch (e) { r = null; }
        if (game.fen() !== f0) return; // restarted in the meantime (reset put everything back)
        busy = false; pend = spin = null; if (!el.isConnected) return;
        if (r && r.ok) { sel = hint = null; play(uci); finish(r.msg || T('bdAlt', { m: sanAt(f0, uci), b: sanAt(f0, exp) })); }
        else wrongMove(from, to, (r && r.msg) || T('bdWrong'));
      } else if (o.judge && seq.length === 1) {
        busy = true; sel = null; msg = T('bdCheck'); msgCls = ''; pend = pendOf(from, to, uci); spin = to; paint();
        const f1 = game.fen(); let r = null; try { r = await o.judge(uci); } catch (e) { r = null; }
        if (game.fen() !== f1) return; // restarted in the meantime
        busy = false; pend = spin = null; if (!el.isConnected) return;
        if (r && r.ok) accepted(uci, r.msg || T('bdAlt', { m: sanAt(start, uci), b: bestSan }));
        else wrongMove(from, to, (r && r.msg) || T('bdWrong'));
      } else wrongMove(from, to, T('bdWrong'));
      paint();
    }
    /* solution: the expected move, then the rest of the line, move by move; at the end, the whole line in notation */
    const solText = () => {
      if (seq.length < 2) return T('bdSolIs', { m: bestSan });
      const c = new Chess(start), out = [];
      for (const u of seq) { let m = null; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }); } catch (e) { m = null; } if (!m) break; const n = c.fen().split(' ')[5]; out.push((m.color === 'w' ? n + '. ' : !out.length ? (n - 1) + '… ' : '') + m.san); }
      return T('bdSolLine', { m: out.join(' ') });
    };
    function showSolution() {
      shown = true; sel = hint = null;
      const run = () => {
        if (!el.isConnected || step >= seq.length) { busy = false; finish(solText()); paint(); return; }
        const m = play(seq[step]); sol = { from: m.from, to: m.to }; busy = step < seq.length; paint();
        if (step < seq.length) setTimeout(run, 650); else { busy = false; finish(solText()); paint(); }
      };
      run();
    }
    /* ---- arrows and circles with right click, like on Lichess and in the review: drag = arrow, click = circle;
       Shift = red, Alt = blue, Ctrl = yellow; the same drawing a second time erases it, a left click erases everything ---- */
    const DRAW_COL = { g: '#15781b', r: '#b52a2a', b: '#1f5bc4', y: '#e68f00' };
    let drawn = { fen: '', arrows: [], circles: [] }, rd = null;
    const sqXY = (s) => [(flip ? 7 - FILES.indexOf(s[0]) : FILES.indexOf(s[0])) + 0.5, (flip ? +s[1] - 1 : 8 - +s[1]) + 0.5];
    function drawSvg() {
      if (drawn.fen !== game.fen()) drawn = { fen: game.fen(), arrows: [], circles: [] }; // new position: the drawings are cleared
      const items = drawn.arrows.slice(); if (rd && rd.to !== rd.from) items.push(Object.assign({ temp: true }, rd));
      let h = drawn.circles.map((c) => { const [x, y] = sqXY(c.sq); return `<circle cx="${x}" cy="${y}" r=".44" fill="none" stroke="${DRAW_COL[c.color]}" stroke-width=".085" opacity=".85"/>`; }).join('');
      items.forEach((a) => {
        const [x1, y1] = sqXY(a.from), [x2, y2] = sqXY(a.to), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, hd = 0.5, bx = x2 - ux * hd, by = y2 - uy * hd, c = DRAW_COL[a.color], op = a.temp ? 0.55 : 0.8;
        h += `<line x1="${x1 + ux * 0.2}" y1="${y1 + uy * 0.2}" x2="${bx}" y2="${by}" stroke="${c}" stroke-width=".22" stroke-linecap="round" opacity="${op}"/><polygon points="${x2},${y2} ${bx - uy * 0.32},${by + ux * 0.32} ${bx + uy * 0.32},${by - ux * 0.32}" fill="${c}" opacity="${op}"/>`;
      });
      return `<svg class="cxdraw" viewBox="0 0 8 8">${h}</svg>`;
    }
    function paintDraw() { const b = el.querySelector('.cxb'), old = b && b.querySelector('svg.cxdraw'); if (old) old.outerHTML = drawSvg(); }
    function clearDraw() { if (drawn.arrows.length + drawn.circles.length) { drawn = { fen: game.fen(), arrows: [], circles: [] }; paintDraw(); } }
    function drawMove(e) { if (!rd) return; const q = sqAt(e.clientX, e.clientY); if (q && q.dataset.s !== rd.to) { rd.to = q.dataset.s; paintDraw(); } }
    function drawUp(e) {
      window.removeEventListener('pointermove', drawMove); window.removeEventListener('pointerup', drawUp);
      const d = rd; rd = null; if (!d) return;
      const q = sqAt(e.clientX, e.clientY), to = q ? q.dataset.s : d.to;
      const list = to === d.from ? drawn.circles : drawn.arrows, same = (x) => (to === d.from ? x.sq === to : x.from === d.from && x.to === to);
      const i = list.findIndex(same), again = i >= 0 && list[i].color === d.color;
      if (i >= 0) list.splice(i, 1);
      if (!again) list.push(to === d.from ? { sq: to, color: d.color } : { from: d.from, to, color: d.color });
      paintDraw();
    }
    el.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.cxb')) e.preventDefault(); }); // right click is for drawing
    el.addEventListener('pointerdown', (e) => {
      const q = e.target.closest ? e.target.closest('.cxb .sq') : null; if (!q) return;
      if (e.button === 2) { e.preventDefault(); rd = { from: q.dataset.s, to: q.dataset.s, color: e.shiftKey ? 'r' : e.altKey ? 'b' : e.ctrlKey || e.metaKey ? 'y' : 'g' }; window.addEventListener('pointermove', drawMove); window.addEventListener('pointerup', drawUp); }
      else if (e.button === 0) clearDraw();
    });
    let suppressClick = false;
    el.onclick = (e) => {
      if (suppressClick) return;   // the "click" that follows a drag and drop is not one
      const b = e.target.closest('[data-b]');
      if (b) {
        if (b.dataset.b === 'reset') return reset();
        if (b.dataset.b === 'giveup' && P && !solved) { shown = true; solved = true; busy = false; sel = hint = null; msg = T('bdPlayGaveUp'); msgCls = 'ko'; report(); return paint(); }
        if (busy) return;
        if (b.dataset.b === 'hint' && seq[step]) { hint = seq[step].slice(0, 2); hinted = true; sel = null; return paint(); }
        if (b.dataset.b === 'sol' && seq[step]) return showSolution();
        return;
      }
      const q = e.target.closest('.sq'); if (!q || solved || busy) return;
      const s = q.dataset.s, p = game.get(s);
      if (sel && sel !== s && legalFrom(sel).some((m) => m.to === s)) return attempt(sel, s);
      if (p && p.color === game.turn()) { sel = sel === s ? null : s; if (msgCls === 'ko') msg = msgCls = ''; hint = null; } else sel = null;
      paint();
    };

    /* ---- drag and drop: grab a piece of the side to move and drop it on its target square (click-click still works) ---- */
    let drag = null;
    const sqAt = (x, y) => { const n = document.elementFromPoint(x, y), q = n && n.closest ? n.closest('.sq') : null; return q && el.contains(q) ? q : null; };
    function dragEnd() {
      window.removeEventListener('pointermove', dragMove); window.removeEventListener('pointerup', dragUp); window.removeEventListener('pointercancel', dragUp);
      if (drag && drag.ghost) drag.ghost.remove();
      el.querySelectorAll('.grabbing,.over').forEach((n) => n.classList.remove('grabbing', 'over'));
      const b = el.querySelector('.cxb'); if (b) b.classList.remove('is-dragging');
    }
    function dragMove(e) {
      if (!drag || e.pointerId !== drag.id || !el.isConnected) return;
      if (!drag.started) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;   // below that: it is a plain click
        drag.started = true; sel = drag.from; hint = null; if (msgCls === 'ko') msg = msgCls = ''; paint();
        const src = el.querySelector('.sq[data-s="' + drag.from + '"]'), pc = src && src.querySelector('.pc');
        if (!src) return dragEnd();
        const size = src.getBoundingClientRect().width, g = document.createElement('div');
        g.className = 'cxb-ghost'; g.style.width = g.style.height = size + 'px'; g.style.backgroundImage = pc ? pc.style.backgroundImage : '';
        document.body.appendChild(g); drag.ghost = g; drag.size = size;
        src.classList.add('grabbing'); el.querySelector('.cxb').classList.add('is-dragging');
      }
      if (drag.ghost) { drag.ghost.style.left = (e.clientX - drag.size / 2) + 'px'; drag.ghost.style.top = (e.clientY - drag.size / 2) + 'px'; }
      el.querySelectorAll('.over').forEach((n) => n.classList.remove('over'));
      const q = sqAt(e.clientX, e.clientY);
      if (q && q.dataset.s !== drag.from && legalFrom(drag.from).some((m) => m.to === q.dataset.s)) q.classList.add('over');
    }
    function dragUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag, q = e.type === 'pointerup' ? sqAt(e.clientX, e.clientY) : null;
      dragEnd(); drag = null;
      if (!d.started) return;   // plain click: handled by onclick
      suppressClick = true; setTimeout(() => { suppressClick = false; }, 60);
      const to = q && q.dataset.s;
      if (to && to !== d.from && legalFrom(d.from).some((m) => m.to === to)) return attempt(d.from, to);
      sel = to === d.from ? d.from : null;   // dropped on its own square: it stays selected; elsewhere: the piece goes back
      paint();
    }
    el.onpointerdown = (e) => {
      if (solved || busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const q = e.target.closest ? e.target.closest('.sq') : null; if (!q) return;
      const p = game.get(q.dataset.s); if (!p || p.color !== game.turn()) return;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) { /* no implicit capture: nothing to do */ }
      drag = { from: q.dataset.s, x: e.clientX, y: e.clientY, id: e.pointerId, started: false, ghost: null, size: 0 };
      window.addEventListener('pointermove', dragMove); window.addEventListener('pointerup', dragUp); window.addEventListener('pointercancel', dragUp);
    };
    paint();
  }
  root.CXBoard = { mount };
})(typeof globalThis !== 'undefined' ? globalThis : this);
