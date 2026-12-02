/* « Historique » (page Analyse) : la liste des parties analysées, rangées par dossiers, filtrées par méthode (via Lichess / en local),
   profondeur et cadence. Une ligne = une partie, un clic = sa revue (rien n'est recalculé). Le bilan de ces parties est dans « Progression ».
   Les données viennent de CX.Lib (shared/library.js), les catégories de CXReview (review/classify.js). */
(function () {
  'use strict';
  const A = globalThis.CXA, R = globalThis.CXReview, L = globalThis.CX.Lib, T = A.t;
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PAGE = 60;
  const loadF = () => { try { return JSON.parse(localStorage.getItem('cxHistF') || '{}') || {}; } catch (e) { return {}; } };
  // ft : cadences choisies (plusieurs à la fois, aucune = toutes ; 'none' = cadence inconnue)
  const ftList = (x) => (Array.isArray(x) ? x : x && x !== 'all' ? [x] : []);
  const st = Object.assign({ box: null, folder: 'all', q: '', sort: 'new', shown: PAGE, idx: [], folders: [], editing: null, superOn: false, fm: 'all', fd: 'all', ft: [], fa: 'all' }, (({ fm, fd, ft, fa }) => ({ fm: fm || 'all', fd: fd || 'all', ft: ftList(ft), fa: fa || 'all' }))(loadF()));
  const keepF = () => { try { localStorage.setItem('cxHistF', JSON.stringify({ fm: st.fm, fd: st.fd, ft: st.ft, fa: st.fa })); } catch (e) { /* simple confort */ } };

  A.extend({
    tRev: { fr: 'Historique', en: 'History' },
    libAll: { fr: 'Tout', en: 'All' },
    libNew: { fr: '＋ Dossier', en: '＋ Folder' },
    libNewName: { fr: 'Nom du nouveau dossier :', en: 'Name of the new folder:' },
    libRenameF: { fr: 'Nouveau nom du dossier :', en: 'New folder name:' },
    libDelF: { fr: 'Supprimer le dossier « {f} » ? Ses parties restent dans « Tout ».', en: 'Delete the folder “{f}”? Its games stay in “All”.' },
    libRenameFT: { fr: 'Renommer le dossier', en: 'Rename the folder' },
    libDelFT: { fr: 'Supprimer le dossier (les parties restent dans « Tout »)', en: 'Delete the folder (the games stay in “All”)' },
    libSearch: { fr: 'Chercher un joueur, une ouverture, un nom…', en: 'Search a player, an opening, a name…' },
    libSortNew: { fr: 'Plus récentes', en: 'Newest' }, libSortOld: { fr: 'Plus anciennes', en: 'Oldest' },
    libSortAcc: { fr: 'Meilleure précision', en: 'Best accuracy' }, libSortLow: { fr: 'Moins bonne précision', en: 'Lowest accuracy' },
    libMove: { fr: '📁 Ranger dans…', en: '📁 Move to…' }, libNoFolder: { fr: 'Tout (aucun dossier)', en: 'All (no folder)' }, libNewOpt: { fr: '＋ Nouveau dossier…', en: '＋ New folder…' },
    libRename: { fr: 'Renommer la partie', en: 'Rename the game' }, libDel: { fr: 'Supprimer la revue', en: 'Delete the review' },
    libDelQ: { fr: 'Supprimer la revue « {t} » ?', en: 'Delete the review “{t}”?' },
    libOpen: { fr: 'Ouvrir la revue', en: 'Open the review' },
    libEmpty: { fr: 'Aucune partie analysée pour l\'instant : lance une revue avec le bouton 🔬 sur chess.com, ou mets l\'historique à jour dans l\'onglet « Analyse de parties ».', en: 'No game analysed yet: start a review with the 🔬 button on chess.com, or update the history in the “Game analysis” tab.' },
    libEmptyF: { fr: 'Ce dossier est vide : glisse une partie sur son nom, ou utilise « 📁 Ranger dans… ».', en: 'This folder is empty: drag a game onto its name, or use “📁 Move to…”.' },
    libNoMatch: { fr: 'Aucune partie ne correspond à la recherche ou aux filtres.', en: 'No game matches the search or the filters.' },
    libMore: { fr: 'Afficher {n} de plus', en: 'Show {n} more' },
    libHint: { fr: 'Clic sur une partie = sa revue s\'ouvre tout de suite (rien n\'est recalculé). Glisse une partie sur un dossier pour l\'y ranger · ✎ renomme · 🗑 supprime.', en: 'Click a game = its review opens right away (nothing is recomputed). Drag a game onto a folder to file it · ✎ renames · 🗑 deletes.' },
    libDepth: { fr: 'prof. {d}', en: 'depth {d}' },
    hfMethod: { fr: 'Analyse', en: 'Analysis' }, hfDepth: { fr: 'Profondeur', en: 'Depth' }, hfTc: { fr: 'Cadence', en: 'Time control' },
    hfAll: { fr: 'Toutes', en: 'All' }, hfNoTc: { fr: 'Inconnue', en: 'Unknown' },
    tcNoteN: { fr: '❔ {n} partie(s) sans cadence.', en: '❔ {n} game(s) without a time control.' },
    tcWhy: { fr: 'La cadence vient des archives publiques de chess.com (ou de Lichess) : elle manque pour une partie contre l\'ordinateur (pas dans les archives), une partie de plus de 6 mois revue depuis sa page, ou une revue d\'avant la v2.17. « Retrouver » la cherche dans toutes tes archives ; sinon, choisis-la sur la ligne de la partie.', en: 'The time control comes from chess.com\'s (or Lichess\'s) public archives: it is missing for a game against the computer (not in the archives), a game over 6 months old reviewed from its page, or a review made before v2.17. “Find” looks for it in all your archives; otherwise pick it on the game\'s row.' },
    tcFind: { fr: '🔎 Retrouver chez chess.com / Lichess', en: '🔎 Find on chess.com / Lichess' }, tcFinding: { fr: '🔎 Recherche… {a}/{b}', en: '🔎 Searching… {a}/{b}' },
    tcFound: { fr: '✓ {n} cadence(s) retrouvée(s). {m} toujours inconnue(s) (souvent des parties contre l\'ordinateur) : choisis-les sur la ligne de la partie.', en: '✓ {n} time control(s) found. {m} still unknown (often games against the computer): pick them on the game\'s row.' },
    tcFoundAll: { fr: '✓ {n} cadence(s) retrouvée(s).', en: '✓ {n} time control(s) found.' },
    tcSetAll: { fr: 'Mettre ces {n} parties en :', en: 'Set these {n} games to:' }, tcPickT: { fr: 'Cadence de la partie : clique pour la changer', en: 'Time control of the game: click to change it' },
    mLichess: { fr: 'via Lichess', en: 'via Lichess' }, mLocalB: { fr: 'en local', en: 'local' },
    mLichessT: { fr: 'Analysée par le serveur Lichess, puis complétée par le moteur de l\'extension', en: 'Analysed by the Lichess server, then completed by the extension\'s engine' },
    mLocalT: { fr: 'Analysée sur ta machine par Stockfish (moteur de l\'extension)', en: 'Analysed on your machine by Stockfish (the extension\'s engine)' },
    dT: { fr: 'Profondeur du moteur : plus c\'est profond, plus le verdict est sûr', en: 'Engine depth: the deeper, the more reliable the verdict' },
    tc_bullet: { fr: 'Bullet', en: 'Bullet' }, tc_blitz: { fr: 'Blitz', en: 'Blitz' }, tc_rapid: { fr: 'Rapide', en: 'Rapid' }, tc_long: { fr: 'Longue', en: 'Classical / daily' },
    hCount: { fr: '{n} parties', en: '{n} games' }, hCountOf: { fr: '{n} sur {t} parties', en: '{n} of {t} games' },
    hToProg: { fr: '📈 Bilan de ces parties', en: '📈 Report of these games' },
    hReset: { fr: 'Effacer les filtres', en: 'Clear the filters' },
    bgYou: { fr: 'Toi', en: 'You' }, bgOpp: { fr: 'Adversaires', en: 'Opponents' }
  });

  /* ---------------- pastilles : cadence, méthode, profondeur (partagées avec « Progression ») */
  const SVG = (p) => `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">${p}</svg>`;
  const ICON = {
    bullet: SVG('<path fill="currentColor" d="M14.6 3.4c1.9-1.9 5-1.9 6 0 1.9 1 1.9 4.1 0 6L13 17.2 6.8 11z"/><path fill="currentColor" d="M5.4 12.4l6.2 6.2-2.3 2.3-6.2-6.2z"/>'),
    blitz: SVG('<path fill="currentColor" d="M13.5 2L4 14h6.2l-1.2 8L19 9.6h-6.3z"/>'),
    rapid: SVG('<circle cx="12" cy="13.5" r="7.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 13.5V9.4M9.5 2.5h5M18.6 6.4l1.6-1.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
    long: SVG('<circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
    none: SVG('<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="3 3"/>'),
    local: SVG('<rect x="6" y="6" width="12" height="12" rx="2.4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9.5 2.5v3M14.5 2.5v3M9.5 18.5v3M14.5 18.5v3M2.5 9.5h3M2.5 14.5h3M18.5 9.5h3M18.5 14.5h3" stroke="currentColor" stroke-width="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1" fill="currentColor"/>'),
    lichess: SVG('<path fill="currentColor" d="M9.2 2.6c3.5-.6 8.3 1.2 10.6 5.8 1.7 3.4 1.5 8.1-.5 12.6H8.5c-.1-2.1.8-3.6 2.3-4.9 1.4-1.2 2.2-2.4 2-4.2-1.3 1.1-2.8 1.5-4.4 1.4-1.4.7-2.4 1.7-3.4 1.9-1.4.2-2.6-1.1-2.3-2.3.4-1.7 2.7-3 3.9-5.3.4-.8.4-1.9 0-2.9 1 .2 1.8.7 2.4 1.4z"/>'),
    depth: SVG('<path fill="currentColor" d="M12 2.5l9.5 5L12 12.5l-9.5-5z"/><path d="M2.5 12l9.5 5 9.5-5M2.5 16.5l9.5 5 9.5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>')
  };
  const tcBadge = (tc) => `<span class="bdg tc-${tc || 'none'}" title="${esc(T('hfTc'))}">${ICON[tc || 'none']}${esc(tc ? T('tc_' + tc) : T('hfNoTc'))}</span>`;
  const methodBadge = (m) => `<span class="bdg m-${m}" title="${esc(T(m === 'local' ? 'mLocalT' : 'mLichessT'))}">${ICON[m]}${esc(T(m === 'local' ? 'mLocalB' : 'mLichess'))}</span>`;
  const depthBadge = (d) => (d ? `<span class="bdg dp d${Math.min(18, Math.max(8, Math.round(d / 2) * 2))}" title="${esc(T('dT'))}">${ICON.depth}${esc(T('libDepth', { d }))}</span>` : '');
  const badges = (e) => tcBadge(e.tc) + methodBadge(L.methodOf(e)) + depthBadge(e.depth);
  const tcSelect = (e) => `<select class="bdg tcsel tc-${e.tc || 'none'}" data-a="tc" title="${esc(T('tcPickT'))}">${(e.tc ? [] : ['none']).concat(L.TCS).map((t) => `<option value="${t}"${(e.tc || 'none') === t ? ' selected' : ''}>${ICON[t]} ${esc(t === 'none' ? T('hfNoTc') : T('tc_' + t))}</option>`).join('')}</select>`;

  const name = (e, c) => (e.players && e.players[c] && e.players[c].name) || (c === e.me ? T('bgYou') : T('bgOpp'));
  const titleOf = (e) => e.title || `${name(e, 'w')} – ${name(e, 'b')}`;
  const resultOf = (e) => (e.winner ? (e.winner === (e.me === 'b' ? 'black' : 'white') ? 'w' : 'l') : /draw|stalemate|repetition|insufficient|agreed|50move|timevsinsufficient/.test(e.status || '') ? 'd' : null);
  const myAcc = (e) => (e.acc && e.acc[e.me || 'w'] != null ? +e.acc[e.me || 'w'] : null);
  const reviewUrl = (e, ply) => '../review/review.html?saved=' + encodeURIComponent(e.key) + (ply ? '&p=' + ply : '');
  const shortDate = (t) => new Date(t).toLocaleDateString(A.getLang(), { day: '2-digit', month: '2-digit', year: '2-digit' });
  const opponent = (e) => name(e, e.me === 'b' ? 'w' : 'b');

  /* revues d'avant la v2.15 : leur bilan par catégorie est calculé une fois, puis gardé. Une partie à la fois, la page reste utilisable */
  async function ensureSums() {
    const todo = st.idx.filter((x) => !x.sum);
    for (let i = 0; i < todo.length; i++) {
      const e = todo[i], d = await L.get(e.key); if (!d) continue;
      try {
        const r = R.classify({ sans: d.data.sans, evals: d.data.evals, bestUcis: d.data.bestUcis, bookPly: d.data.bookPly, bookExact: d.data.bookExact, eng: d.data.eng || {} }, { superBrilliant: st.superOn, mateMax: 12 });
        e.sum = r.summary; if (!e.acc) e.acc = r.accuracy;
        await L.update(e.key, { sum: e.sum, acc: e.acc });
      } catch (err) { /* partie illisible : elle reste sans bilan */ }
      if (i % 4 === 3) { render(); await new Promise((res) => setTimeout(res, 30)); }
    }
  }
  /* filtres : dossier + recherche, puis méthode / profondeur / cadence (skip : le groupe dont on compte les choix) */
  const inFolder = (e) => st.folder === 'all' || e.folder === st.folder;
  function matches(e, skip) {
    if (skip !== 'm' && st.fm !== 'all' && L.methodOf(e) !== st.fm) return false;
    if (skip !== 'd' && st.fd !== 'all' && String(e.depth || '') !== String(st.fd)) return false;
    if (skip !== 't' && st.ft.length && !st.ft.includes(e.tc || 'none')) return false;
    if (skip !== 'a' && st.fa !== 'all' && L.acctOf(e) !== st.fa) return false;
    return true;
  }
  function searched() {
    const q = st.q.trim().toLowerCase();
    return st.idx.filter((e) => inFolder(e) && (!q || [titleOf(e), e.opening, name(e, 'w'), name(e, 'b')].join(' ').toLowerCase().includes(q)));
  }
  function visible() {
    let list = searched().filter((e) => matches(e));
    const acc = (e) => (myAcc(e) == null ? -1 : myAcc(e));
    if (st.sort === 'new') list = list.slice().sort((a, b) => b.at - a.at); // date de la partie (quand on la connaît) ou de la revue
    else if (st.sort === 'old') list = list.slice().sort((a, b) => a.at - b.at);
    else if (st.sort === 'acc') list = list.slice().sort((a, b) => acc(b) - acc(a));
    else if (st.sort === 'low') list = list.slice().sort((a, b) => (acc(a) < 0 ? 999 : acc(a)) - (acc(b) < 0 ? 999 : acc(b)));
    return list;
  }

  /* ---------------- dossiers, filtres + liste */
  function foldersHtml() {
    const count = (id) => st.idx.filter((e) => id === 'all' || e.folder === id).length;
    const chip = (id, label, extra) => `<button class="fchip${st.folder === id ? ' on' : ''}" data-f="${esc(id)}">${label} <span class="fn">${count(id)}</span></button>${extra || ''}`;
    const tools = st.folder !== 'all' ? `<span class="ftools"><button class="mini" data-fa="ren" title="${esc(T('libRenameFT'))}">✎</button><button class="mini" data-fa="del" title="${esc(T('libDelFT'))}">🗑</button></span>` : '';
    return `<div class="folders">${chip('all', '🗂 ' + esc(T('libAll')))}${st.folders.map((f) => chip(f.id, '📁 ' + esc(f.name))).join('')}<button class="fchip add" data-fa="new">${esc(T('libNew'))}</button>${tools}</div>`;
  }
  function filtersHtml(base) {
    const count = (skip, test) => base.filter((e) => matches(e, skip) && test(e)).length;
    const opt = (g, v, cur, label, n) => `<button class="hchip${String(cur) === String(v) ? ' on' : ''}" data-hf="${g}" data-v="${esc(v)}"${n === 0 && String(cur) !== String(v) ? ' disabled' : ''}>${label}${n != null ? ` <span class="fn">${n}</span>` : ''}</button>`;
    const methods = ['lichess', 'local'].map((m) => opt('m', m, st.fm, ICON[m] + esc(T(m === 'local' ? 'mLocalB' : 'mLichess')), count('m', (e) => L.methodOf(e) === m))).join('');
    const ds = [...new Set(base.map((e) => e.depth).filter(Boolean))].sort((a, b) => a - b);
    const depths = ds.map((d) => opt('d', d, st.fd, ICON.depth + esc(String(d)), count('d', (e) => e.depth === d))).join('');
    const tcOpt = (t) => { const on = st.ft.includes(t), n = count('t', (e) => (e.tc || 'none') === t); return `<button class="hchip${on ? ' on' : ''}" data-hf="t" data-v="${t}"${n === 0 && !on ? ' disabled' : ''}>${ICON[t]}${esc(t === 'none' ? T('hfNoTc') : T('tc_' + t))} <span class="fn">${n}</span></button>`; };
    const tcs = L.TCS.concat(base.some((e) => !e.tc) ? ['none'] : []).map(tcOpt).join('');
    const group = (g, label, cur, body) => `<div class="hf"><span class="hfl">${esc(label)}</span>${opt(g, 'all', cur, esc(T('hfAll')))}${body}</div>`;
    const tcGroup = `<div class="hf"><span class="hfl">${esc(T('hfTc'))}</span><button class="hchip${st.ft.length ? '' : ' on'}" data-hf="t" data-v="all">${esc(T('hfAll'))}</button>${tcs}</div>`;
    const acs = [...new Set(base.map((e) => L.acctOf(e)))].sort(), accts = acs.map((a) => opt('a', a, st.fa, esc(a.replace(/^chesscom:/, '♟ ').replace(/^lichess:/, '♞ ')), count('a', (e) => L.acctOf(e) === a))).join('');
    return `<div class="hfilters">${group('m', T('hfMethod'), st.fm, methods)}${ds.length ? group('d', T('hfDepth'), st.fd, depths) : ''}${tcGroup}${acs.length > 1 ? group('a', T('hfAcct'), st.fa, accts) : ''}</div>`;
  }
  function rowHtml(e) {
    const r = resultOf(e), acc = myAcc(e);
    const s = e.sum && e.sum[e.me || 'w'], ic = (k) => (s && s[k] ? `<span class="lb" title="${esc(T('cl_' + k))}">${R.icon(k, 16)}<b>${s[k]}</b></span>` : '');
    const tags = [shortDate(e.at), e.winner === 'white' ? '1-0' : e.winner === 'black' ? '0-1' : r === 'd' ? '½-½' : '', e.opening].filter(Boolean);
    const opts = `<option value="">${esc(T('libMove'))}</option><option value="-">${esc(T('libNoFolder'))}</option>${st.folders.map((f) => `<option value="${esc(f.id)}"${e.folder === f.id ? ' disabled' : ''}>📁 ${esc(f.name)}</option>`).join('')}<option value="+">${esc(T('libNewOpt'))}</option>`;
    const title = st.editing === e.key ? `<input class="lren" value="${esc(titleOf(e))}" maxlength="80" data-k="${esc(e.key)}">` : `<a class="lt" href="${reviewUrl(e)}" target="_blank" title="${esc(T('libOpen'))}">${esc(titleOf(e))}</a>`;
    return `<div class="lrow res-${r || 'n'}" draggable="true" data-k="${esc(e.key)}"><span class="lres"></span><div class="lmain">${title}<span class="muted">${esc(tags.join(' · '))}</span><span class="lbdg">${tcSelect(e)}${methodBadge(L.methodOf(e))}${depthBadge(e.depth)}</span></div>
      <span class="lbadges">${ic('superBrilliant')}${ic('brilliant')}${ic('great')}${ic('mistake')}${ic('miss')}${ic('blunder')}</span><b class="lacc">${acc == null ? '–' : acc.toFixed(1) + ' %'}</b>
      <span class="lacts"><button class="mini" data-a="ren" title="${esc(T('libRename'))}">✎</button><select class="lmv" data-a="mv">${opts}</select><button class="mini" data-a="del" title="${esc(T('libDel'))}">🗑</button></span></div>`;
  }
  /* parties sans cadence : pourquoi, la chercher dans les archives, ou la mettre à la main (toutes celles affichées d'un coup) */
  function tcNoteHtml(list) {
    const unk = st.idx.filter((e) => !e.tc).length, only = st.ft.length === 1 && st.ft[0] === 'none';
    if (!unk) return st.tcMsg ? `<p class="good tcmsg">${esc(st.tcMsg)}</p>` : '';
    return `<div class="tcnote"><b>${esc(T('tcNoteN', { n: unk }))}</b> <span class="muted">${esc(T('tcWhy'))}</span><div class="row"><button class="mini2" data-a="tcfind">${esc(T('tcFind'))}</button>`
      + (only && list.length ? `<span class="muted">${esc(T('tcSetAll', { n: list.length }))}</span>${L.TCS.map((t) => `<button class="hchip" data-a="tcset" data-v="${t}">${ICON[t]}${esc(T('tc_' + t))}</button>`).join('')}` : '')
      + `<span class="muted small tcmsg" id="tc-msg">${esc(st.tcMsg || '')}</span></div></div>`;
  }
  /* la cadence (et la vraie date) d'une partie dans les archives publiques : chess.com (tous les mois du joueur, en remontant depuis
     la date connue), Lichess (l'export de la partie). Les parties contre l'ordinateur n'y sont pas : à mettre à la main. */
  async function findTcs(btn) {
    const UP = globalThis.CXUp, list = st.idx.filter((e) => !e.tc), arch = new Map(), months = new Map(); let found = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i]; btn.textContent = T('tcFinding', { a: i + 1, b: list.length });
      try {
        if (/^li:/.test(e.key)) {
          const g = await UP.fetchJson('https://lichess.org/game/export/' + encodeURIComponent(e.key.slice(3)), { headers: { Accept: 'application/json' } }), tc = L.tcOf(g.speed);
          if (tc) { await L.update(e.key, { tc, tcs: e.tcs || (g.clock ? g.clock.initial + '+' + g.clock.increment : null) }); found++; }
          continue;
        }
        const cc = e.cc || (/^cc:(.+)$/.exec(e.key) || [])[1], who = String(((e.players || {})[e.me || 'w'] || {}).name || '').toLowerCase();
        if (!cc || !who) continue;
        if (!arch.has(who)) arch.set(who, (await UP.fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(who)}/games/archives`)).archives || []);
        const a = arch.get(who), id = cc.split('/')[1], d = new Date(e.at || Date.now()), ym = d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0');
        let k = a.findIndex((u) => u.endsWith(ym)); if (k < 0) k = a.length - 1;
        let g = null;
        for (let j = Math.min(a.length - 1, k + 1); j >= 0 && j >= k - 36 && !g; j--) { // le mois d'après (fuseau), puis jusqu'à 3 ans avant
          if (!months.has(a[j])) months.set(a[j], (await UP.fetchJson(a[j])).games || []);
          g = months.get(a[j]).find((x) => String(x.url || '').endsWith('/' + id));
        }
        if (!g) continue;
        const p = { tc: L.tcOf(g.time_class) }; if (!p.tc) continue;
        if (L.tcParse(g.time_control) && !e.tcs) p.tcs = String(g.time_control);
        if (g.end_time) p.at = g.end_time * 1000; // la vraie date de la partie (une revue gardait parfois la sienne)
        await L.update(e.key, p); found++;
      } catch (err) { /* hors ligne ou API indisponible : la suivante */ }
    }
    const left = list.length - found; st.tcMsg = left ? T('tcFound', { n: found, m: left }) : T('tcFoundAll', { n: found });
    await reload();
  }
  function render() {
    if (!st.box) return;
    const base = searched(), list = visible(), shown = list.slice(0, st.shown), filtered = st.fm !== 'all' || st.fd !== 'all' || st.ft.length > 0 || st.fa !== 'all';
    const empty = !st.idx.length ? T('libEmpty') : !list.length ? (st.q || filtered ? T('libNoMatch') : T('libEmptyF')) : '';
    const total = st.idx.filter(inFolder).length;
    st.box.innerHTML = `<div class="card libtop">${foldersHtml()}
      <div class="row libbar"><input type="text" id="lib-q" placeholder="${esc(T('libSearch'))}" value="${esc(st.q)}"><select id="lib-sort">${[['new', 'libSortNew'], ['old', 'libSortOld'], ['acc', 'libSortAcc'], ['low', 'libSortLow']].map(([v, k]) => `<option value="${v}"${st.sort === v ? ' selected' : ''}>${esc(T(k))}</option>`).join('')}</select></div>
      ${st.idx.length ? filtersHtml(base) : ''}${tcNoteHtml(list)}
      ${st.idx.length ? `<div class="row hsum"><span class="muted" id="h-count">${esc(list.length === total ? T('hCount', { n: list.length }) : T('hCountOf', { n: list.length, t: total }))}</span>${filtered ? `<button class="ghost mini2" data-a="clearf">${esc(T('hReset'))}</button>` : ''}<div class="grow"></div>${list.length ? `<button class="ghost" data-a="toprog">${esc(T('hToProg'))}</button>` : ''}</div>` : ''}</div>`
      + `<div class="card lib"><div class="llist">${empty ? `<p class="empty">${esc(empty)}</p>` : shown.map(rowHtml).join('')}</div>
      ${list.length > shown.length ? `<button class="more" data-a="more">${esc(T('libMore', { n: Math.min(PAGE, list.length - shown.length) }))}</button>` : ''}
      <p class="hint">${esc(T('libHint'))}</p></div>`;
    const inp = st.box.querySelector('.lren'); if (inp) { inp.focus(); inp.select(); }
  }
  async function reload() { st.idx = await L.list(); st.folders = await L.folders(); if (st.folder !== 'all' && !st.folders.some((f) => f.id === st.folder)) st.folder = 'all'; render(); }
  async function newFolder() {
    const n = (prompt(T('libNewName')) || '').trim().slice(0, 40); if (!n) return null;
    const f = { id: 'f' + Date.now().toString(36), name: n }; st.folders.push(f); await L.setFolders(st.folders); return f;
  }
  async function moveTo(key, folder) { await L.update(key, { folder: folder || null }); await reload(); }

  function wire(box) {
    box.addEventListener('click', async (ev) => {
      const t = ev.target;
      const f = t.closest('[data-f]'); if (f) { st.folder = f.dataset.f; st.shown = PAGE; render(); return; }
      const hf = t.closest('[data-hf]');
      if (hf) {
        const v = hf.dataset.v;
        if (hf.dataset.hf === 't') st.ft = v === 'all' ? [] : st.ft.includes(v) ? st.ft.filter((x) => x !== v) : st.ft.concat(v); // plusieurs cadences à la fois
        else st['f' + hf.dataset.hf] = v;
        st.shown = PAGE; keepF(); render(); return;
      }
      const fa = t.closest('[data-fa]');
      if (fa) {
        if (fa.dataset.fa === 'new') { const nf = await newFolder(); if (nf) { st.folder = nf.id; render(); } }
        else if (fa.dataset.fa === 'ren') { const cur = st.folders.find((x) => x.id === st.folder); const n = cur && (prompt(T('libRenameF'), cur.name) || '').trim().slice(0, 40); if (n) { cur.name = n; await L.setFolders(st.folders); render(); } }
        else if (fa.dataset.fa === 'del') { const cur = st.folders.find((x) => x.id === st.folder); if (cur && confirm(T('libDelF', { f: cur.name }))) { await L.removeFolder(cur.id); st.folder = 'all'; await reload(); } }
        return;
      }
      const a = t.closest('[data-a]'); if (!a || a.tagName === 'SELECT') return;
      if (a.dataset.a === 'more') { st.shown += PAGE; render(); return; }
      if (a.dataset.a === 'tcfind') { a.disabled = true; await findTcs(a); return; }
      if (a.dataset.a === 'tcset') { // toutes les parties affichées (filtre « Inconnue ») dans cette cadence
        const v = a.dataset.v, m = {}; if (!L.TCS.includes(v)) return; visible().forEach((e) => { m[e.key] = { tc: v }; });
        await L.updateMany(m); st.ft = []; keepF(); await reload(); return;
      }
      if (a.dataset.a === 'clearf') { st.fm = st.fd = st.fa = 'all'; st.ft = []; keepF(); render(); return; }
      if (a.dataset.a === 'toprog') { // le bilan de ce qui est affiché : mêmes filtres dans « Progression »
        if (globalThis.CXProg) globalThis.CXProg.preset({ n: 0, m: st.fm, d: st.fd === 'all' ? 0 : +st.fd, tc: st.ft.filter((x) => x !== 'none'), folder: st.folder });
        location.hash = '#prog'; return;
      }
      const key = t.closest('[data-k]') && t.closest('[data-k]').dataset.k; if (!key) return;
      const e = st.idx.find((x) => x.key === key);
      if (a.dataset.a === 'ren') { st.editing = key; render(); }
      else if (a.dataset.a === 'del' && e && confirm(T('libDelQ', { t: titleOf(e) }))) { await L.remove(key); await reload(); }
    });
    box.addEventListener('change', async (ev) => {
      const s = ev.target;
      if (s.id === 'lib-sort') { st.sort = s.value; render(); return; }
      if (s.matches('.tcsel')) { const key = s.closest('[data-k]').dataset.k; if (L.TCS.includes(s.value)) { await L.update(key, { tc: s.value }); st.tcMsg = ''; await reload(); } return; }
      if (!s.matches('.lmv')) return;
      const key = s.closest('[data-k]').dataset.k, v = s.value; if (!v) return;
      if (v === '+') { const nf = await newFolder(); if (nf) await moveTo(key, nf.id); else render(); }
      else await moveTo(key, v === '-' ? null : v);
    });
    box.addEventListener('input', (ev) => { if (ev.target.id !== 'lib-q') return; st.q = ev.target.value; st.shown = PAGE; const pos = ev.target.selectionStart; render(); const q = st.box.querySelector('#lib-q'); q.focus(); q.setSelectionRange(pos, pos); });
    // renommer une partie : Entrée garde, Échap annule
    const commit = async (inp, keep) => { if (st.editing !== inp.dataset.k) return; const key = st.editing; st.editing = null; if (keep) await L.update(key, { title: inp.value.trim().slice(0, 80) }); await reload(); };
    box.addEventListener('keydown', (ev) => { if (!ev.target.matches('.lren')) return; if (ev.key === 'Enter') commit(ev.target, true); else if (ev.key === 'Escape') commit(ev.target, false); });
    box.addEventListener('focusout', (ev) => { if (ev.target.matches('.lren')) commit(ev.target, true); });
    // glisser une partie sur un dossier (ou sur « Tout » pour la sortir de son dossier)
    box.addEventListener('dragstart', (ev) => { const r = ev.target.closest && ev.target.closest('.lrow'); if (!r) return; ev.dataTransfer.setData('text/x-cx-review', r.dataset.k); ev.dataTransfer.effectAllowed = 'move'; r.classList.add('drag'); });
    box.addEventListener('dragend', () => box.querySelectorAll('.drag,.over').forEach((x) => x.classList.remove('drag', 'over')));
    box.addEventListener('dragover', (ev) => { const c = ev.target.closest && ev.target.closest('[data-f]'); if (!c || !ev.dataTransfer.types.includes('text/x-cx-review')) return; ev.preventDefault(); box.querySelectorAll('.over').forEach((x) => x !== c && x.classList.remove('over')); c.classList.add('over'); });
    box.addEventListener('dragleave', (ev) => { const c = ev.target.closest && ev.target.closest('[data-f]'); if (c && !c.contains(ev.relatedTarget)) c.classList.remove('over'); });
    box.addEventListener('drop', async (ev) => { const c = ev.target.closest && ev.target.closest('[data-f]'), key = ev.dataTransfer.getData('text/x-cx-review'); if (!c || !key) return; ev.preventDefault(); await moveTo(key, c.dataset.f === 'all' ? null : c.dataset.f); });
  }

  /* outils partagés avec « Progression » */
  globalThis.CXHist = { name, titleOf, resultOf, myAcc, reviewUrl, shortDate, opponent, badges, tcBadge, methodBadge, depthBadge, ICON, ensureSums: () => ensureSums() };
  globalThis.CXRevues = {
    /* affiche l'historique dans box ; superOn : la revue affiche les super brillants */
    async show(box, opts) {
      if (st.box !== box) { st.box = box; wire(box); }
      st.superOn = !!(opts && opts.superBrilliant);
      await reload(); await ensureSums(); render();
    },
    refresh: () => (st.box ? reload() : Promise.resolve())
  };
})();
