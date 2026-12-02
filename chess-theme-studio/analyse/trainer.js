/* Entraîneur : une série de positions à résoudre l'une après l'autre (10 problèmes Lichess d'un thème, ou toutes mes erreurs),
   sur le plateau interactif (board.js). Une pastille par position : verte = trouvé du premier coup, orange = trouvé après une aide
   ou une erreur, rouge = solution vue. items : options de CXBoard.mount + { title, sub? }. */
(function (root) {
  'use strict';
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* textes de l'entraîneur et du plateau (page Analyse et revue) */
  if (root.CXA) root.CXA.extend({
   trOnLichess: { fr: '♞ Sur Lichess', en: '♞ On Lichess' },
    trRating: { fr: 'Problème Lichess · classement {r}', en: 'Lichess puzzle · rating {r}' },
    trPrev: { fr: 'Précédent', en: 'Previous' }, trNext: { fr: 'Suivant', en: 'Next' }, trEnd: { fr: 'Terminer', en: 'Finish' }, trClose: { fr: 'Fermer', en: 'Close' },
    trScore: { fr: '{a} trouvé(s) du premier coup · {b} avec une aide ou un essai raté · {c} solution(s) vue(s) — sur {n}', en: '{a} found at first try · {b} with a hint or a failed try · {c} solution(s) shown — out of {n}' },
    trDone: { fr: 'Série terminée', en: 'Set finished' }, trAgain: { fr: 'Recommencer', en: 'Start again' },
    trMine: { fr: 'C\'est mon ouverture', en: 'This is my opening' },
    trMineHint: { fr: 'Ton coup n\'est pas une erreur : cette carte ne reviendra plus.', en: 'Your move is not a mistake: this card will not come back.' },
    bdDone: { fr: '✓ Problème résolu !', en: '✓ Puzzle solved!' }, bdGood: { fr: '✓ Bien vu ! L\'adversaire répond…', en: '✓ Good! The opponent replies…' },
    bdNext: { fr: 'À toi : continue', en: 'Your turn: keep going' }, bdCheck: { fr: 'Le moteur vérifie ce coup…', en: 'The engine is checking this move…' },
    bdAlt: { fr: '✓ {m} est aussi bon (le moteur préférait {b})', en: '✓ {m} is just as good (the engine preferred {b})' },
    bdSolLine: { fr: 'Solution : {m}', en: 'Solution: {m}' },
    // contre le moteur (cartes « convertir / tenir »)
    bdPlayGo: { fr: 'À toi : {g} ({n} coups contre le moteur)', en: 'Your move: {g} ({n} moves against the engine)' },
    bdGoalWin: { fr: 'garde l\'avantage', en: 'keep the advantage' }, bdGoalHold: { fr: 'tiens la position', en: 'hold the position' },
    bdGoalMate: { fr: 'mate', en: 'checkmate' }, bdPlayStale: { fr: 'Pat : la partie est nulle. Laisse toujours une case au roi adverse.', en: 'Stalemate: the game is a draw. Always leave the enemy king a square.' },
    bdPlayNoMate: { fr: 'Pas encore mat après tes {n} coups : la position reste gagnante ({e}), mais il faut mater plus vite.', en: 'No mate yet after your {n} moves: still winning ({e}), but you need to mate faster.' },
    bdThink: { fr: 'Le moteur réfléchit…', en: 'The engine is thinking…' }, bdPlayLeft: { fr: 'À toi : encore {n} coup(s)', en: 'Your move: {n} more' },
    bdJudge: { fr: 'Le moteur juge la position…', en: 'The engine is judging the position…' }, bdMate: { fr: 'mat', en: 'mate' },
    bdPlayWin: { fr: '✓ Réussi : {e} après tes {n} coups', en: '✓ Done: {e} after your {n} moves' }, bdPlayHalf: { fr: 'Presque : {e} après tes {n} coups', en: 'Almost: {e} after your {n} moves' },
    bdPlayLost: { fr: 'Raté : {e} après tes {n} coups', en: 'Missed: {e} after your {n} moves' },
    bdPlayHeld: { fr: '✓ Nulle : tu as tenu la position.', en: '✓ Draw: you held the position.' },
    bdPlayMate: { fr: '✓ Échec et mat !', en: '✓ Checkmate!' }, bdPlayMated: { fr: 'Échec et mat : le moteur gagne.', en: 'Checkmate: the engine wins.' }, bdPlayDraw: { fr: 'Nulle.', en: 'Draw.' },
    bdGiveUp: { fr: 'Abandonner', en: 'Give up' }, bdPlayGaveUp: { fr: 'Abandon : la position revient demain.', en: 'Given up: the position comes back tomorrow.' }
  });
  /* box : où dessiner ; o : { T, title, light, dark, pieces, onClose, onItemResult(item, 'clean' | 'solved' | 'shown'),
     onMine(item) : « C'est mon ouverture » sur une carte qui le permet (item.mine) : elle est retirée, on passe à la suivante } */
  function open(box, items, o) {
    const T = o.T, res = items.map(() => null), reported = new Set();
    let k = 0;
    const count = (v) => res.filter((x) => x === v).length;
    const dots = () => items.map((_, j) => `<button class="tdot ${res[j] || ''}${j === k ? ' on' : ''}" data-t="go" data-i="${j}" title="${j + 1}"></button>`).join('');
    const score = () => T('trScore', { a: count('clean'), b: count('solved'), c: count('shown'), n: items.length });
    function paintDots() { const d = box.querySelector('.tdots'); if (d) d.innerHTML = dots(); const s = box.querySelector('.trn-score'); if (s) s.textContent = score(); }
    function show(i) {
      k = Math.max(0, Math.min(items.length - 1, i));
      const it = items[k], last = k === items.length - 1;
      box.innerHTML = `<div class="trn"><div class="trn-top"><b>${esc(o.title)}</b><span class="tag">${k + 1} / ${items.length}</span><div class="grow"></div><button class="mini" data-t="close" title="${esc(T('trClose'))}">✕</button></div>
        <div class="tdots">${dots()}</div>
        <div class="trn-body"><div class="trn-board"></div><div class="trn-side"><div class="trn-title">${esc(it.title)}</div>${it.sub ? `<div class="muted">${esc(it.sub)}</div>` : ''}
          <div class="trn-nav"><button data-t="prev"${k ? '' : ' disabled'}>← ${esc(T('trPrev'))}</button><button class="primary" data-t="next">${esc(last ? T('trEnd') : T('trNext'))} →</button></div>
          <div class="trn-score muted">${esc(score())}</div>${it.mine && o.onMine ? `<div class="trn-mine"><button data-t="mine">✓ ${esc(T('trMine'))}</button><small class="muted">${esc(T('trMineHint'))}</small></div>` : ''}</div></div></div>`;
      const at = k;
      root.CXBoard.mount(box.querySelector('.trn-board'), Object.assign({}, it, { T, light: o.light, dark: o.dark, img: o.img, pieces: o.pieces, onResult: (r) => {
        if (res[at]) return; // seul le premier essai compte (répétition espacée, niveau des problèmes)
        res[at] = r.clean ? 'clean' : r.solved ? 'solved' : 'shown'; paintDots();
        if (o.onItemResult && !reported.has(at)) { reported.add(at); try { o.onItemResult(items[at], res[at]); } catch (e) { /* le suivi ne doit jamais bloquer l'entraîneur */ } } // « Recommencer » ne recompte pas
      } }));
    }
    function end() {
      box.innerHTML = `<div class="trn trn-end"><div class="trn-top"><b>${esc(o.title)}</b><div class="grow"></div><button class="mini" data-t="close" title="${esc(T('trClose'))}">✕</button></div>
        <div class="tdots">${dots()}</div><h3>🏁 ${esc(T('trDone'))}</h3><p>${esc(score())}</p>
        <div class="row"><button class="primary" data-t="again">↺ ${esc(T('trAgain'))}</button><button data-t="close">${esc(T('trClose'))}</button></div></div>`;
    }
    box.onclick = (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      const a = b.dataset.t;
      if (a === 'close') { box.onclick = null; box.innerHTML = ''; if (o.onClose) o.onClose(); }
      else if (a === 'prev') show(k - 1);
      else if (a === 'next') { if (k === items.length - 1) end(); else show(k + 1); }
      else if (a === 'go') show(+b.dataset.i);
      else if (a === 'again') { res.fill(null); show(0); }
      else if (a === 'mine') { // la carte s'en va (pastille bleue, ni réussie ni ratée), on passe à la suivante
        const at = k; res[at] = 'mine'; reported.add(at); paintDots();
        try { o.onMine(items[at]); } catch (err) { /* le suivi ne doit jamais bloquer l'entraîneur */ }
        if (k === items.length - 1) end(); else show(k + 1);
      }
    };
    show(0);
  }
  root.CXTrainer = { open };
})(typeof globalThis !== 'undefined' ? globalThis : this);
