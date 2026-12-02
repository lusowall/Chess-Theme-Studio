/* Plateau interactif : « trouve le meilleur coup ». Dépend de ChessLib (vendor/chess.js) et, pour les pièces par défaut, de CX_DEFAULT_PIECES.
   o : { fen, color (camp en bas), bestUci, bestSan?, playedUci?, playedSan?, T, light, dark, img? (image du plateau du thème), pieces,
         solution?: [uci…] (problème en plusieurs coups : les coups de l'adversaire se jouent tout seuls ; un mat au dernier coup est toujours bon),
         judge?: async (uci) => { ok, msg } (un autre coup que la solution : le moteur dit s'il est aussi bon),
         accept?: (uci, step, fen) => { msg } | null (à un de tes coups, un autre coup accepté tout de suite, ex. un autre coup du livre : réussi, la suite s'arrête),
         judgeAlt?: async (uci, fen, expected) => { ok, msg } (à un de tes coups, sinon : le moteur dit s'il est aussi bon ; oui = réussi, la suite s'arrête),
         lastMove?: { from, to } (le coup qui vient d'être joué), links?: [{ label, url }], onResult?: ({ solved, clean, shown }) => void,
         play?: { goal: 'win' | 'hold' | 'mate', moves, ok?, half?, engine: { move: async (fen) => uci, eval: async (fen) => { cp | mate } (vue des Blancs) },
                  judge?: async (game, pn) => { res: 'clean' | 'solved' | 'fail', txt } | null, done?: (game) => bool }
           (jouer la position contre le moteur : tes `moves` coups, puis le moteur juge — win : garder +3, hold : tenir à −1,5 ou mieux,
            mate : mater avant la fin ; ok / half : les seuils de réussite, en centipions de ton côté ; judge : un autre juge (la tablebase des
            finales), null = les seuils ; done : objectif atteint avant la fin, ex. pion promu) } */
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
    // le moteur réfléchit : pend = le coup que le moteur juge, montré joué (la pièce reste sur sa case d'arrivée) ; spin = la case du sablier
    let pend = null, spin = null;
    const P = o.play || null; let pn = 0; // contre le moteur : tes coups joués
    const pieceUrl = (p) => { const k = p.color + p.type.toUpperCase(); return (o.pieces && o.pieces[k]) || (root.CX_DEFAULT_PIECES && root.CX_DEFAULT_PIECES[k]) || ''; };
    const light = o.light || '#f0d9b5', dark = o.dark || '#b58863';
    const sanAt = (fen, uci) => { try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch (e) { return uci; } };
    const bestSan = o.bestSan || (seq[0] ? sanAt(start, seq[0]) : '');
    const links = o.links || [{ label: '♟ ' + T('bdLichess'), url: `https://lichess.org/analysis/${start.replace(/ /g, '_')}?color=${flip ? 'black' : 'white'}` }];
    const report = () => { if (reported || !o.onResult) return; reported = true; try { o.onResult({ solved: !shown, clean: !shown && !errors && !hinted, shown }); } catch (e) { /* rien */ } };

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
        // coup raté : la pièce va sur la case visée, croix rouge, l'échiquier tremble, puis elle revient
        const ghost = wrong && wrong.to === s ? `<i class="pc wpc" style="background-image:url('${wrong.url}');--dx:${(FILES.indexOf(wrong.from[0]) - FILES.indexOf(wrong.to[0])) * (flip ? -1 : 1)};--dy:${(+wrong.to[1] - +wrong.from[1]) * (flip ? -1 : 1)}"></i><span class="xbad">✕</span>` : '';
        h += `<div class="${cls.join(' ')}" data-s="${s}">${p ? `<i class="pc${wrong && wrong.from === s ? ' gone' : ''}" style="background-image:url('${pieceUrl(p)}')"></i>` : ''}${ghost}${spin === s ? '<span class="bdg ld"><i class="spinb"></i></span>' : ''}${f === 0 ? `<b class="rk">${rank + 1}</b>` : ''}${r === 7 ? `<b class="fl">${FILES[file]}</b>` : ''}</div>`;
      }
      h += drawSvg() + `</div><div class="cxb-acts">${P ? `<button data-b="giveup"${solved ? ' disabled' : ''}>🏳 ${esc(T('bdGiveUp'))}</button>` : `<button data-b="hint"${solved || busy ? ' disabled' : ''}>💡 ${esc(T('bdHint'))}</button><button data-b="sol"${solved || busy ? ' disabled' : ''}>👁 ${esc(T('bdSol'))}</button>`}<button data-b="reset"${busy ? ' disabled' : ''}>↺ ${esc(T('bdReset'))}</button>
        ${links.map((l) => `<a class="btn" target="_blank" rel="noopener" href="${esc(l.url)}">${esc(l.label)}</a>`).join('')}</div>
        ${o.playedSan ? `<div class="cxb-played">${esc(T('bdPlayed', { m: o.playedSan }))}</div>` : ''}`;
      el.innerHTML = h;
      el.dataset.fen = game.fen(); // la position affichée (lecture seule : tests, débogage)
    }
    const finish = (text) => { solved = true; sel = hint = null; msg = text; msgCls = 'ok'; report(); };
    function reset() { pn = 0; game = new Chess(start); step = 0; sel = hint = sol = bad = null; pend = spin = null; last = o.lastMove || null; solved = busy = false; msg = msgCls = ''; paint(); }
    const pendOf = (from, to, uci) => { try { const v = new Chess(game.fen()); v.move({ from, to, promotion: uci[4] || undefined }); return { view: v, from, to }; } catch (e) { return null; } };
    function wrongMove(from, to, text) {
      errors++; msg = text; msgCls = 'ko'; bad = to; sel = null;
      const pc = game.get(from); wrong = { from, to, url: pc ? pieceUrl(pc) : '' };
      clearTimeout(wrongT); wrongT = setTimeout(() => { bad = null; wrong = null; if (el.isConnected) paint(); }, 1000);
    }
    /* coup accepté : au suivant de la suite (la réponse de l'adversaire se joue toute seule), ou c'est fini */
    function play(uci) { const m = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }); last = { from: m.from, to: m.to }; step++; return m; }
    function accepted(uci, text) {
      sel = hint = null; play(uci);
      if (step >= seq.length) return finish(text || T(seq.length > 1 ? 'bdDone' : 'bdOk', { m: bestSan }));
      msg = T('bdGood'); msgCls = 'ok'; busy = true; paint();
      setTimeout(() => { if (!el.isConnected) return; play(seq[step]); busy = false; if (step >= seq.length) finish(T('bdDone')); else { msg = T('bdNext'); msgCls = ''; } paint(); }, 450);
    }
    /* ---- contre le moteur : n'importe quel coup légal, le moteur répond ; après tes P.moves coups (ou à la fin de la partie), il juge */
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
          // mater : pas de mat à temps, mais encore gagnant = presque ; sinon les seuils (garder l'avantage, tenir)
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
      const reached = () => !!(P.done && P.done(game)); // objectif atteint (pion promu, pion adverse pris) : jugé tout de suite
      if (game.isGameOver() || reached()) return endPlay();
      busy = true; msg = T('bdThink'); msgCls = ''; spin = to; paint();
      const fen = game.fen(); let u = null;
      try { u = await P.engine.move(fen); } catch (e) { u = null; }
      if (!el.isConnected || game.fen() !== fen) return; // recommencé entre-temps
      busy = false; spin = null;
      if (u) { try { play(u); } catch (e) { /* coup refusé : on juge la position telle quelle */ } }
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
      else if (mates && step === seq.length - 1) accepted(uci);   // un autre mat est aussi bon (comme sur Lichess)
      else if (step === 0 && o.playedUci && uci.slice(0, 4) === o.playedUci.slice(0, 4)) wrongMove(from, to, T('bdSame', { m: o.playedSan || '' }));
      else if (o.accept && step % 2 === 0 && (alt = o.accept(uci, step, game.fen()))) { sel = hint = null; play(uci); finish(alt.msg); } // un autre bon coup (ouvertures : un autre coup du livre) : réussi, la série s'arrête là
      else if (o.judgeAlt && step % 2 === 0) { // un coup hors du livre : réussi s'il vaut la théorie pour le moteur
        busy = true; sel = null; msg = T('bdCheck'); msgCls = ''; pend = pendOf(from, to, uci); spin = to; paint();
        const f0 = game.fen(); let r = null; try { r = await o.judgeAlt(uci, f0, exp); } catch (e) { r = null; }
        if (game.fen() !== f0) return; // recommencé entre-temps (reset a tout remis)
        busy = false; pend = spin = null; if (!el.isConnected) return;
        if (r && r.ok) { sel = hint = null; play(uci); finish(r.msg || T('bdAlt', { m: sanAt(f0, uci), b: sanAt(f0, exp) })); }
        else wrongMove(from, to, (r && r.msg) || T('bdWrong'));
      } else if (o.judge && seq.length === 1) {
        busy = true; sel = null; msg = T('bdCheck'); msgCls = ''; pend = pendOf(from, to, uci); spin = to; paint();
        const f1 = game.fen(); let r = null; try { r = await o.judge(uci); } catch (e) { r = null; }
        if (game.fen() !== f1) return; // recommencé entre-temps
        busy = false; pend = spin = null; if (!el.isConnected) return;
        if (r && r.ok) accepted(uci, r.msg || T('bdAlt', { m: sanAt(start, uci), b: bestSan }));
        else wrongMove(from, to, (r && r.msg) || T('bdWrong'));
      } else wrongMove(from, to, T('bdWrong'));
      paint();
    }
    /* solution : le coup attendu, puis le reste de la suite, coup par coup ; à la fin, toute la suite en notation */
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
    /* ---- flèches et cercles au clic droit, comme sur Lichess et dans la revue : glisser = flèche, clic = cercle ;
       Maj = rouge, Alt = bleu, Ctrl = jaune ; le même dessin une 2e fois l'efface, un clic gauche efface tout ---- */
    const DRAW_COL = { g: '#15781b', r: '#b52a2a', b: '#1f5bc4', y: '#e68f00' };
    let drawn = { fen: '', arrows: [], circles: [] }, rd = null;
    const sqXY = (s) => [(flip ? 7 - FILES.indexOf(s[0]) : FILES.indexOf(s[0])) + 0.5, (flip ? +s[1] - 1 : 8 - +s[1]) + 0.5];
    function drawSvg() {
      if (drawn.fen !== game.fen()) drawn = { fen: game.fen(), arrows: [], circles: [] }; // nouvelle position : les dessins s'effacent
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
    el.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.cxb')) e.preventDefault(); }); // le clic droit sert à dessiner
    el.addEventListener('pointerdown', (e) => {
      const q = e.target.closest ? e.target.closest('.cxb .sq') : null; if (!q) return;
      if (e.button === 2) { e.preventDefault(); rd = { from: q.dataset.s, to: q.dataset.s, color: e.shiftKey ? 'r' : e.altKey ? 'b' : e.ctrlKey || e.metaKey ? 'y' : 'g' }; window.addEventListener('pointermove', drawMove); window.addEventListener('pointerup', drawUp); }
      else if (e.button === 0) clearDraw();
    });
    let suppressClick = false;
    el.onclick = (e) => {
      if (suppressClick) return;   // le « clic » qui suit un glisser-déposer n'en est pas un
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

    /* ---- glisser-déposer : on attrape une pièce du camp qui joue et on la lâche sur sa case d'arrivée (le clic-clic marche toujours) ---- */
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
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;   // en dessous : c'est un simple clic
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
      if (!d.started) return;   // simple clic : géré par onclick
      suppressClick = true; setTimeout(() => { suppressClick = false; }, 60);
      const to = q && q.dataset.s;
      if (to && to !== d.from && legalFrom(d.from).some((m) => m.to === to)) return attempt(d.from, to);
      sel = to === d.from ? d.from : null;   // lâchée sur sa case : elle reste sélectionnée ; ailleurs : la pièce revient
      paint();
    }
    el.onpointerdown = (e) => {
      if (solved || busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const q = e.target.closest ? e.target.closest('.sq') : null; if (!q) return;
      const p = game.get(q.dataset.s); if (!p || p.color !== game.turn()) return;
      try { e.target.releasePointerCapture(e.pointerId); } catch (err) { /* pas de capture implicite : rien à faire */ }
      drag = { from: q.dataset.s, x: e.clientX, y: e.clientY, id: e.pointerId, started: false, ghost: null, size: 0 };
      window.addEventListener('pointermove', dragMove); window.addEventListener('pointerup', dragUp); window.addEventListener('pointercancel', dragUp);
    };
    paint();
  }
  root.CXBoard = { mount };
})(typeof globalThis !== 'undefined' ? globalThis : this);
