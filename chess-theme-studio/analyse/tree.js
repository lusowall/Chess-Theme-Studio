/* « Ton arbre d'ouvertures » (onglet Ouvertures de la page Analyse) : tes parties chargées, coup par coup.
   Voir : à chaque position, ce que tu joues (ou ce que jouent tes adversaires), combien de fois, ton score avec chaque coup, les coups du
   livre (review/book.js) ; des flèches sur l'échiquier (épaisseur = fréquence, couleur = ton score) ; ta ligne la plus jouée.
   Apprendre : l'avis du moteur sur la position et sur ton coup habituel ; « M'entraîner sur cette ligne » (rejouer tes coups habituels
   contre les réponses que tu rencontres le plus, dans l'entraîneur) ; tes coups à retravailler et les coups adverses qui te gênent ;
   des vidéos sur l'ouverture. Données : les parties de l'onglet (chessOpeningsCache), avec leurs 24 premiers demi-coups (mv). */
(function () {
  'use strict';
  const A = globalThis.CXA, T = A.t, BK = globalThis.CXBook, R = globalThis.CXReview, CX = globalThis.CX;
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FILES = 'abcdefgh', MAXP = 24, DEPTH = 14;
  A.extend({
    trTitle2: { fr: '🌳 Ton arbre d\'ouvertures', en: '🌳 Your opening tree' }, trWhite: { fr: '♔ Avec les Blancs', en: '♔ As White' }, trBlack: { fr: '♚ Avec les Noirs', en: '♚ As Black' },
    trHint: { fr: 'Tes parties chargées ci-dessus, coup par coup : clique un coup (ou une flèche) pour avancer, ← → au clavier. Flèches : plus épaisse = plus jouée ; verte = tu y marques bien, rouge = mal. 📖 : coup du livre ; ★ : ton coup habituel.', en: 'Your games loaded above, move by move: click a move (or an arrow) to go deeper, ← → on the keyboard. Arrows: thicker = played more; green = you score well, red = badly. 📖: book move; ★: your usual move.' },
    trStart: { fr: 'Départ', en: 'Start' }, trBack: { fr: '↶ Retour', en: '↶ Back' }, trGames: { fr: '{n} partie(s) ici · ton score {s}', en: '{n} game(s) here · your score {s}' },
    trYouPlay: { fr: 'Ce que tu joues', en: 'What you play' }, trTheyPlay: { fr: 'Ce que jouent tes adversaires', en: 'What your opponents play' },
    thMove: { fr: 'Coup', en: 'Move' }, thScore: { fr: 'Ton score', en: 'Your score' },
    trNoMore: { fr: 'Plus de coups connus ici (tes parties s\'arrêtent, ou au-delà de 12 coups).', en: 'No more known moves here (your games stop, or beyond move 12).' },
    trHurts: { fr: '⚠ te gêne', en: '⚠ troubles you' }, trWeak: { fr: '⚠ à revoir', en: '⚠ to review' }, trUsual: { fr: '★ ton coup', en: '★ your move' },
    trSurTitle: { fr: '⚠ Les coups adverses qui te gênent', en: '⚠ The opponent moves that trouble you' }, trWeakTitle: { fr: '🔧 Tes coups à retravailler', en: '🔧 Your moves to rework' },
    trSurNone: { fr: 'Aucun coup adverse ne te gêne nettement (au moins 3 parties, score sous 40 %).', en: 'No opponent move clearly troubles you (at least 3 games, score under 40%).' },
    trWeakNone: { fr: 'Aucun de tes coups ne marche nettement mal (au moins 3 parties, score sous 40 %).', en: 'None of your moves clearly works badly (at least 3 games, score under 40%).' },
    trSur: { fr: '{l} : {s} sur {n} parties', en: '{l}: {s} over {n} games' }, trLichess: { fr: '♟ Analyser sur Lichess', en: '♟ Analyse on Lichess' },
    trMain: { fr: 'Ta ligne la plus jouée d\'ici :', en: 'Your most played line from here:' },
    trEngine: { fr: '🧠 L\'avis du moteur', en: '🧠 The engine\'s view' }, trEngWait: { fr: '🧠 Le moteur réfléchit…', en: '🧠 The engine is thinking…' },
    trEngSays: { fr: 'Le moteur : {e} · meilleur coup {m} (flèche bleue)', en: 'The engine: {e} · best move {m} (blue arrow)' },
    trEngYou: { fr: 'Ton coup habituel {m} : {c} ({e})', en: 'Your usual move {m}: {c} ({e})' }, trEngFail: { fr: 'Le moteur ne répond pas.', en: 'The engine is not answering.' },
    trEngBest: { fr: 'le meilleur coup selon le moteur', en: 'the engine\'s best move' },
    trTrain: { fr: '🎯 M\'entraîner sur cette ligne', en: '🎯 Train on this line' }, trTrainSet: { fr: '🎯 Ton répertoire : {l}', en: '🎯 Your repertoire: {l}' },
    trTrainNone: { fr: 'Pas assez de parties ici pour un entraînement (au moins 2 parties avec la même suite).', en: 'Not enough games here for training (at least 2 games with the same follow-up).' },
    trItem: { fr: 'Ta ligne : {l}', en: 'Your line: {l}' }, trItemSub: { fr: 'Joue ton coup habituel ({m} fois sur {n}), puis la suite. Un autre coup que tu as déjà joué ici, ou un coup du livre, est accepté.', en: 'Play your usual move ({m} times out of {n}), then the follow-up. Another move you already played here, or a book move, is accepted.' },
    trAlso: { fr: '✓ Tu as aussi joué {m} ici (ton coup habituel : {b})', en: '✓ You also played {m} here (your usual move: {b})' }, trBookToo: { fr: '✓ {m} est dans le livre (ton coup habituel : {b})', en: '✓ {m} is in the book (your usual move: {b})' },
    trVids: { fr: '▶ Vidéos : {o}', en: '▶ Videos: {o}' },
    trReload: { fr: 'Recharge tes parties (bouton ci-dessus) pour voir ton arbre : il lui faut leurs premiers coups.', en: 'Reload your games (button above) to see your tree: it needs their first moves.' },
    trEmpty: { fr: 'Charge tes parties ci-dessus pour voir ton arbre.', en: 'Load your games above to see your tree.' }
  });
  const st = { box: null, games: [], color: 'w', line: [], S: null, hooks: {}, hover: null, eng: {}, engine: null, engQ: Promise.resolve() };
  try { const v = JSON.parse(localStorage.getItem('cxTreeAt') || 'null'); if (v && /^[wb]$/.test(v.c)) { st.color = v.c; st.line = Array.isArray(v.l) ? v.l.slice(0, MAXP) : []; } } catch (e) { /* simple confort */ }
  const keep = () => { try { localStorage.setItem('cxTreeAt', JSON.stringify({ c: st.color, l: st.line })); } catch (e) { /* simple confort */ } };
  const pct = (x) => Math.round(100 * x) + ' %';
  const moveNo = (i) => (Math.floor(i / 2) + 1) + (i % 2 === 0 ? '.' : '…');
  const scoreCls = (x) => (x >= 0.6 ? 'good' : x >= 0.4 ? 'mid' : 'bad');
  const ARROW = { good: '#3f9b3f', mid: '#d9a441', bad: '#c0453f' };
  /* les premiers coups d'une partie (24 demi-coups), en SAN : à garder avec la partie (onglet Ouvertures) */
  function firstMoves(g) {
    const sans = g.sans || String(g.pgn || '').replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\$\d+/g, ' ')
      .replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter((x) => x && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(x));
    return sans.slice(0, MAXP).join(' ');
  }
  const mine = (i) => (i % 2 === 0) === (st.color === 'w'); // le demi-coup i est-il à toi ?
  function gamesAt(line) { return st.games.filter((g) => g.color === st.color && line.every((m, i) => g.mvA[i] === m)); }
  function rowsAt(line) {
    const map = new Map(), gs = gamesAt(line);
    gs.forEach((g) => { const nx = g.mvA[line.length]; if (!nx) return; const x = map.get(nx) || { san: nx, n: 0, w: 0, d: 0, l: 0 }; x.n++; x[g.result] = (x[g.result] || 0) + 1; map.set(nx, x); });
    const sc = (x) => (x.w + x.d / 2) / x.n;
    return { n: gs.length, score: gs.length ? gs.reduce((s, g) => s + (g.result === 'w' ? 1 : g.result === 'd' ? 0.5 : 0), 0) / gs.length : 0, rows: [...map.values()].map((x) => Object.assign(x, { score: sc(x) })).sort((a, b) => b.n - a.n) };
  }
  function play(line) { const c = new globalThis.ChessLib.Chess(); let last = null; for (const s of line) { try { last = c.move(s); } catch (e) { break; } } return { c, last }; }
  const sanToMove = (fen, san) => { try { return new globalThis.ChessLib.Chess(fen).move(san); } catch (e) { return null; } };
  /* parcours de l'arbre (au moins 3 parties) : les coups adverses qui te gênent, et tes coups qui marchent mal */
  function walkTree() {
    const sur = [], weak = [];
    const walk = (line) => {
      if (line.length >= MAXP) return;
      rowsAt(line).rows.forEach((x) => {
        const next = line.concat(x.san);
        if (x.n >= 3 && x.score < 0.4) (mine(line.length) ? weak : sur).push({ line: next, n: x.n, score: x.score });
        if (x.n >= 3) walk(next);
      });
    };
    walk([]);
    const by = (a, b) => (0.5 - b.score) * b.n - (0.5 - a.score) * a.n;
    return { sur: sur.sort(by).slice(0, 5), weak: weak.sort(by).slice(0, 5) };
  }
  const lineText = (line, from) => line.map((m, k) => { const i = (from || 0) + k; return (i % 2 === 0 ? moveNo(i) : k === 0 ? moveNo(i) : '') + m; }).join(' ');
  /* ta ligne la plus jouée d'ici (au moins 2 parties à chaque coup) */
  function mainLine(line, max) { const out = []; let cur = line.slice(); for (let k = 0; k < (max || 8); k++) { const top = rowsAt(cur).rows[0]; if (!top || top.n < 2) break; out.push(top.san); cur = cur.concat(top.san); } return out; }
  /* le nom de l'ouverture à cet endroit : le plus profond que le livre donne le long de la ligne */
  function openingName(line) { if (!BK) return null; const c = new globalThis.ChessLib.Chess(); let name = null; const b0 = BK.at(c.fen()); if (b0 && b0.name) name = b0.name; for (const s of line) { try { c.move(s); } catch (e) { break; } const b = BK.at(c.fen()); if (b && b.name) name = b.name; } return name; }

  /* ---------------- l'échiquier, avec les flèches des coups d'ici */
  function boardHtml(c, last, rows, total) {
    const look = globalThis.CX.boardLook(st.S), pieces = look.pieces, flip = st.color === 'b';
    const url = (p) => { const k = p.color + p.type.toUpperCase(); return (pieces && pieces[k]) || (globalThis.CX_DEFAULT_PIECES && globalThis.CX_DEFAULT_PIECES[k]) || ''; };
    let h = `<div class="cxb trb${look.img ? ' img' : ''}" style="--l:${look.light || '#f0d9b5'};--d:${look.dark || '#b58863'}${look.img ? `;background-image:url('${String(look.img).replace(/'/g, '%27')}')` : ''}">`;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const file = flip ? 7 - f : f, rank = flip ? r : 7 - r, s = FILES[file] + (rank + 1), p = c.get(s);
      h += `<div class="sq ${(file + rank) % 2 === 0 ? 'dk' : 'lt'}${last && (s === last.from || s === last.to) ? ' last' : ''}">${p ? `<i class="pc" style="background-image:url('${url(p)}')"></i>` : ''}${f === 0 ? `<b class="rk">${rank + 1}</b>` : ''}${r === 7 ? `<b class="fl">${FILES[file]}</b>` : ''}</div>`;
    }
    const xy = (sq) => [(flip ? 7 - FILES.indexOf(sq[0]) : FILES.indexOf(sq[0])) + 0.5, (flip ? +sq[1] - 1 : 8 - +sq[1]) + 0.5];
    const arrow = (from, to, color, w, op, san) => {
      const [x1, y1] = xy(from), [x2, y2] = xy(to), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, hd = 0.28 + w, bx = x2 - ux * hd, by = y2 - uy * hd;
      return `<g class="tra${san ? '' : ' eng'}"${san ? ` data-m="${esc(san)}"` : ''} opacity="${op}"><line x1="${x1 + ux * 0.18}" y1="${y1 + uy * 0.18}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/><polygon points="${x2},${y2} ${bx - uy * (w + 0.1)},${by + ux * (w + 0.1)} ${bx + uy * (w + 0.1)},${by - ux * (w + 0.1)}" fill="${color}"/></g>`;
    };
    let svg = '';
    rows.slice(0, 5).reverse().forEach((x) => { // les plus jouées par-dessus
      const m = sanToMove(c.fen(), x.san); if (!m) return;
      const share = x.n / Math.max(1, total), w = 0.09 + 0.2 * share, on = st.hover == null || st.hover === x.san;
      svg += arrow(m.from, m.to, ARROW[scoreCls(x.score)], w, on ? (st.hover === x.san ? 0.95 : 0.78) : 0.18, x.san);
    });
    const e = st.eng[c.fen()];
    // le meilleur coup du moteur, en bleu (plus fin quand c'est déjà un de ces coups : sa flèche reste visible dessous)
    if (e && e.best) { const onRow = rows.slice(0, 5).some((x) => { const m = sanToMove(c.fen(), x.san); return m && m.from + m.to === e.best.slice(0, 4); }); svg += arrow(e.best.slice(0, 2), e.best.slice(2, 4), '#4a8fe0', onRow ? 0.06 : 0.13, 0.9, null); }
    return h + `<svg class="trsvg" viewBox="0 0 8 8">${svg}</svg></div>`;
  }

  /* ---------------- le moteur : l'évaluation de la position et la valeur de ton coup habituel (même recherche, comme la revue) */
  const withEngine = (fn) => { const run = st.engQ.then(async () => { if (!st.engine) { const e = CX.Engine(); await e.init(); st.engine = e; } return fn(st.engine); }); st.engQ = run.catch(() => {}); return run; };
  async function engineView(fen, usualUci) {
    if (st.eng[fen] && st.eng[fen].done) return st.eng[fen];
    const turn = fen.split(' ')[1];
    const v = await withEngine(async (e) => {
      const lines = CX.linesFor(await e.analyse(fen, DEPTH, 3), turn), best = lines[0];
      let you = usualUci ? lines.find((l) => l.uci === usualUci) : null;
      if (usualUci && !you) you = CX.linesFor(await e.analyse(fen, DEPTH, 1, usualUci), turn)[0] || null;
      return { best: best && best.uci, bestEv: best ? CX.evalOfLine(best) : null, bestEp: best ? best.ep : null, you: you ? { uci: usualUci, ep: you.ep, ev: CX.evalOfLine(you) } : null, done: true };
    });
    st.eng[fen] = v; return v;
  }
  const fmtEv = (e) => { if (!e) return '–'; const s = st.color === 'w' ? 1 : -1; if (e.mate != null && e.mate !== 0) return (e.mate * s > 0 ? '+' : '−') + 'M' + Math.abs(e.mate); const v = s * (e.cp || 0) / 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1); };
  function engineHtml(c, rows, you) {
    const e = st.eng[c.fen()];
    if (!e) return `<button class="mini2" data-t="eng">${esc(T('trEngine'))}</button>`;
    if (e.wait) return `<span class="muted small">${esc(T('trEngWait'))}</span>`;
    if (e.fail) return `<span class="muted small">${esc(T('trEngFail'))}</span>`;
    const bestSan = e.best ? (sanToMove(c.fen(), e.best) || {}).san : '–';
    let h = `<div class="treng"><b>${esc(T('trEngSays', { e: fmtEv(e.bestEv), m: bestSan || '–' }))}</b>`;
    if (you && e.you && e.bestEp != null) {
      const loss = Math.max(0, e.bestEp - e.you.ep), cls = R.classOfLoss(loss, e.best === e.you.uci);
      h += `<div>${R.icon(cls, 16)} ${esc(T('trEngYou', { m: you.san, c: T('cl_' + cls), e: fmtEv(e.you.ev) }))}</div>`;
    }
    return h + '</div>';
  }

  /* ---------------- t'entraîner sur ta ligne : tes coups habituels contre les réponses que tu rencontres le plus */
  function trainItems() {
    const here = st.line.slice(), starts = [];
    if (mine(here.length)) starts.push(here);
    else rowsAt(here).rows.filter((x) => x.n >= 2).slice(0, 3).forEach((x) => starts.push(here.concat(x.san)));
    return starts.map((start) => {
      const sol = [], { c } = play(start), fen0 = c.fen(); let cur = start.slice(), mineN = 0;
      while (cur.length < MAXP && mineN < 3) {
        const top = rowsAt(cur).rows[0]; if (!top || top.n < 2) break;
        const m = sanToMove(play(cur).c.fen(), top.san); if (!m) break;
        if (mine(cur.length)) mineN++;
        sol.push(m.from + m.to + (m.promotion || '')); cur = cur.concat(top.san);
      }
      if (sol.length % 2 === 0) sol.pop(); // la suite finit sur ton coup
      if (!sol.length) return null;
      const at = rowsAt(start), top = at.rows[0], last = start.length ? play(start).last : null;
      return { fen: fen0, color: st.color, solution: sol, lastMove: last ? { from: last.from, to: last.to } : null,
        title: T('trItem', { l: start.length ? lineText(start) : T('trStart') }), sub: T('trItemSub', { m: top.n, n: at.n }),
        // un autre coup que tu as déjà joué à cet endroit, ou un coup du livre : accepté
        accept: (uci, step, fen) => {
          const lineAt = start.concat(lineSans(fen0, sol.slice(0, step))), seen = rowsAt(lineAt).rows.find((x) => { const mm = sanToMove(fen, x.san); return mm && mm.from + mm.to + (mm.promotion || '') === uci; });
          const usual = rowsAt(lineAt).rows[0], b = BK && BK.at(fen), san = (sanToMove(fen, uci) || {}).san || uci;
          if (seen) return { msg: T('trAlso', { m: san, b: usual ? usual.san : '' }) };
          if (b && b.moves.some((x) => x.uci === uci)) return { msg: T('trBookToo', { m: san, b: usual ? usual.san : '' }) };
          return null;
        },
        links: [{ label: T('trLichess'), url: `https://lichess.org/analysis/${fen0.replace(/ /g, '_')}?color=${st.color === 'b' ? 'black' : 'white'}` }] };
    }).filter(Boolean);
  }
  function lineSans(fen, ucis) { const c = new globalThis.ChessLib.Chess(fen), out = []; for (const u of ucis) { let m = null; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { m = null; } if (!m) break; out.push(m.san); } return out; }
  function openTrainer(items) {
    const wrap = document.getElementById('trainer'), box = document.getElementById('trainer-box'), look = globalThis.CX.boardLook(st.S);
    if (!wrap || !box || !items.length || !globalThis.CXTrainer) return;
    wrap.hidden = false; document.body.classList.add('modal-open');
    globalThis.CXTrainer.open(box, items, { T, title: T('trTrainSet', { l: st.line.length ? lineText(st.line) : T('trStart') }), light: look.light, dark: look.dark, img: look.img, pieces: look.pieces,
      onItemResult: () => { if (globalThis.CXDrill && globalThis.CXDrill.hit) globalThis.CXDrill.hit(); }, // compte pour la série de jours
      onClose: () => { wrap.hidden = true; document.body.classList.remove('modal-open'); } });
  }

  function render() {
    if (!st.box) return;
    const head = `<div class="row"><h2>${esc(T('trTitle2'))}</h2><div class="grow"></div><div class="seg"><button data-tc="w" class="${st.color === 'w' ? 'on' : ''}">${esc(T('trWhite'))}</button><button data-tc="b" class="${st.color === 'b' ? 'on' : ''}">${esc(T('trBlack'))}</button></div></div>`;
    if (!st.games.length) { st.box.innerHTML = `<div class="card tree">${head}<p class="hint">${esc(T(st.noMoves ? 'trReload' : 'trEmpty'))}</p></div>`; return; }
    if (!gamesAt(st.line).length) st.line = []; // ligne gardée d'une autre fois, absente de ces parties
    const { c, last } = play(st.line), at = rowsAt(st.line), you = mine(st.line.length), book = BK ? BK.at(c.fen()) : null, name = openingName(st.line);
    const usual = you ? at.rows[0] || null : null, crumbs = [`<button class="crumb" data-go="0">${esc(T('trStart'))}</button>`].concat(st.line.map((m, i) => `<button class="crumb${i === st.line.length - 1 ? ' on' : ''}" data-go="${i + 1}">${esc(moveNo(i) + m)}</button>`)).join('<span class="sep">›</span>');
    const inBook = (san) => { if (!book) return null; try { const d = new globalThis.ChessLib.Chess(c.fen()), m = d.move(san), u = m.from + m.to + (m.promotion || ''); if (!book.moves.some((x) => x.uci === u)) return null; const nb = BK.at(d.fen()); return (nb && nb.name) || ''; } catch (e) { return null; } };
    const ev = st.eng[c.fen()], isBest = (san) => { if (!ev || !ev.best) return false; const m = sanToMove(c.fen(), san); return !!m && m.from + m.to + (m.promotion || '') === ev.best; };
    const rows = at.rows.map((x, k) => {
      const bk = inBook(x.san), bad = x.n >= 3 && x.score < 0.4, share = x.n / Math.max(1, at.n);
      return `<tr data-m="${esc(x.san)}"${bad ? ' class="hurt"' : ''}><td><b>${esc(moveNo(st.line.length) + x.san)}</b>${you && k === 0 && x.n >= 2 ? ` <span class="trusual">${esc(T('trUsual'))}</span>` : ''}${isBest(x.san) ? ` <span class="treb" title="${esc(T('trEngBest'))}">🧠</span>` : ''}</td>`
        + `<td class="num">${x.n}<i class="trshare"><i style="width:${Math.round(100 * share)}%"></i></i></td><td class="num"><span class="trsc ${scoreCls(x.score)}">${pct(x.score)}</span></td>`
        + `<td><div class="stack" title="${x.w} / ${x.d} / ${x.l}"><i class="sw" style="width:${100 * x.w / x.n}%"></i><i class="sd" style="width:${100 * x.d / x.n}%"></i><i class="sl" style="width:${100 * x.l / x.n}%"></i></div></td>`
        + `<td class="small">${bk != null ? '📖 ' + esc(bk) : ''}${bad ? ` <b class="hurtb">${esc(T(you ? 'trWeak' : 'trHurts'))}</b>` : ''}</td></tr>`;
    }).join('');
    const ml = mainLine(st.line, 8), tw = walkTree(), lst = (list) => list.map((x) => `<button class="mini sur" data-line="${esc(x.line.join(' '))}">${esc(T('trSur', { l: lineText(x.line), s: pct(x.score), n: x.n }))}</button>`).join('');
    st.box.innerHTML = `<div class="card tree">${head}<p class="hint">${esc(T('trHint'))}</p>`
      + `<div class="trpath"><button class="mini" data-t="back"${st.line.length ? '' : ' disabled'}>${esc(T('trBack'))}</button>${crumbs}</div>`
      + `<div class="trbody"><div class="trboard">${boardHtml(c, last, at.rows, at.n)}`
      + `<div class="tracts">${engineHtml(c, at.rows, usual)}<button class="mini2" data-t="train">${esc(T('trTrain'))}</button>${name && st.hooks.fillVideos ? `<button class="mini2" data-t="vids">${esc(T('trVids', { o: name }))}</button>` : ''}<a class="btn" target="_blank" rel="noopener" href="https://lichess.org/analysis/${c.fen().replace(/ /g, '_')}?color=${st.color === 'b' ? 'black' : 'white'}">${esc(T('trLichess'))}</a></div><div class="vids" id="tr-vids"></div></div>`
      + `<div class="trmoves"><div class="trhead">${name ? `<b class="trname">📖 ${esc(name)}</b>` : ''}<span class="muted small">${esc(T('trGames', { n: at.n, s: pct(at.score) }))}</span></div>`
      + `<b>${esc(T(you ? 'trYouPlay' : 'trTheyPlay'))}</b>`
      + (rows ? `<table class="trtab"><thead><tr><th>${esc(T('thMove'))}</th><th class="num">${esc(T('thGames'))}</th><th class="num">${esc(T('thScore'))}</th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="muted">${esc(T('trNoMore'))}</p>`)
      + (ml.length ? `<p class="trml"><span class="muted small">${esc(T('trMain'))}</span> <button class="mini sur" data-line="${esc(st.line.concat(ml).join(' '))}">${esc(lineText(ml, st.line.length))}</button></p>` : '')
      + `<div class="trtrain" id="tr-train"></div></div></div>`
      + `<div class="trsur"><b>${esc(T('trWeakTitle'))}</b>${tw.weak.length ? lst(tw.weak) : `<p class="muted small">${esc(T('trWeakNone'))}</p>`}</div>`
      + `<div class="trsur"><b>${esc(T('trSurTitle'))}</b>${tw.sur.length ? lst(tw.sur) : `<p class="muted small">${esc(T('trSurNone'))}</p>`}</div></div>`;
  }
  const go = (line) => { st.line = line.slice(0, MAXP); st.hover = null; keep(); render(); };
  function wire(box) {
    box.addEventListener('click', async (e) => {
      const tc = e.target.closest('[data-tc]'); if (tc) { st.color = tc.dataset.tc; go([]); return; }
      const g = e.target.closest('[data-go]'); if (g) { go(st.line.slice(0, +g.dataset.go)); return; }
      const sur = e.target.closest('[data-line]'); if (sur) { go(sur.dataset.line.split(' ').filter(Boolean)); return; }
      const a = e.target.closest('g.tra[data-m], tr[data-m]'); if (a) { go(st.line.concat(a.dataset.m)); return; }
      const t = e.target.closest('[data-t]'); if (!t) return;
      if (t.dataset.t === 'back') go(st.line.slice(0, -1));
      else if (t.dataset.t === 'eng') {
        const { c } = play(st.line), fen = c.fen(), at = rowsAt(st.line), usual = mine(st.line.length) ? at.rows[0] : null, um = usual ? sanToMove(fen, usual.san) : null;
        st.eng[fen] = { wait: true }; render();
        try { await engineView(fen, um ? um.from + um.to + (um.promotion || '') : null); } catch (err) { st.eng[fen] = { fail: true }; }
        render();
      } else if (t.dataset.t === 'train') {
        const items = trainItems(); if (items.length) openTrainer(items); else { const b = box.querySelector('#tr-train'); if (b) b.innerHTML = `<p class="muted small">${esc(T('trTrainNone'))}</p>`; }
      } else if (t.dataset.t === 'vids') { const name = openingName(st.line); if (name && st.hooks.fillVideos) st.hooks.fillVideos(box.querySelector('#tr-vids'), 'opening', name, st.hooks.elo, st.hooks.country); }
    });
    // survol d'un coup : sa flèche ressort sur l'échiquier
    box.addEventListener('mouseover', (e) => { const r = e.target.closest('tr[data-m], g.tra[data-m]'), v = r ? r.dataset.m : null; if (v === st.hover) return; st.hover = v; const svg = box.querySelector('.trsvg'); if (svg) svg.querySelectorAll('g.tra[data-m]').forEach((x) => { x.setAttribute('opacity', v == null ? '0.78' : x.dataset.m === v ? '0.95' : '0.18'); }); });
  }
  /* clavier (onglet Ouvertures affiché, rien d'autre au premier plan) : ← retour, → ton coup / leur coup le plus joué, Début */
  document.addEventListener('keydown', (e) => {
    if (!st.box || !st.games.length || (e.target.closest && e.target.closest('input, select, textarea')) || e.ctrlKey || e.metaKey || e.altKey) return;
    const pane = st.box.closest('.pane'); if ((pane && pane.hidden) || !document.getElementById('trainer') || !document.getElementById('trainer').hidden) return;
    if (e.key === 'ArrowLeft' && st.line.length) { go(st.line.slice(0, -1)); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { const top = rowsAt(st.line).rows[0]; if (top) { go(st.line.concat(top.san)); e.preventDefault(); } }
    else if (e.key === 'Home' && st.line.length) { go([]); e.preventDefault(); }
  });
  globalThis.CXTree = {
    firstMoves,
    /* box : où dessiner ; games : les parties de l'onglet ({ color, result, mv }) ; S : réglages (couleurs, pièces du thème) ;
       hooks : { fillVideos, elo, country } (vidéos de la page Analyse) */
    show(box, games, S, hooks) {
      if (st.box !== box) { st.box = box; wire(box); }
      st.S = S; st.hooks = hooks || {}; st.noMoves = games.length > 0 && !games.some((g) => g.mv);
      st.games = games.filter((g) => g.mv && /^[wdl]$/.test(g.result || '')).map((g) => Object.assign({}, g, { mvA: g.mv.split(' ') }));
      render();
    }
  };
})();
