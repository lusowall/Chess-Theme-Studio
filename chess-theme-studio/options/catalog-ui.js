/* 🗃️ The Library window of the Studio: everything sorted by source, always with its licence. The piece sets shipped with
   the extension (Lichess, ShareChess, RhosGFX), the Chess.com themes (downloaded from chess.com when picked) and the
   themes you archived ("🗄️ Personal").
   Opened from "📚 My themes" (whole themes), the background and board cards (just that part), the "♞ Pieces" card
   (a whole set) and each piece slot (that piece only, or a file from your computer).
   Started by options.js once the page is ready: CXCatalogUI.init(studio), studio = the Studio's small API. */
(function () {
  'use strict';
  const tr = (s, o) => (window.CXU ? CXU.tr(s, o) : s);
  const $ = (id) => document.getElementById(id);
  const PIECES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
  const MINI = [['bR', 'bN', 'bB', 'bQ'], ['bP', 'bP', 'bP', 'bP'], ['wP', 'wP', 'wP', 'wP'], ['wR', 'wN', 'wB', 'wQ']];
  const ORDER = ['chesscom', 'lichess', 'sharechess', 'rhosgfx', 'perso'];
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bgUrl = (e, u) => { e.style.backgroundImage = u ? `url("${String(u).replace(/"/g, '%22')}")` : 'none'; };
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  let ST = null, cat = null, perso = [], dlg = null, obs = null, defBoard = '';
  const st = { mode: 'all', key: null, tab: 'all', q: '', file: null };

  /* ---------- texts */
  const MODE = {
    all: ['Des thèmes et des sets de pièces prêts à l\'emploi', '✓ Appliquer'],
    pieces: ['Choisis un set de pièces (les 12 d\'un coup)', '✓ Prendre ces pièces'],
    piece: ['Choisis une pièce : {p}', '✓ Prendre cette pièce'],
    board: ['Choisis un plateau', '✓ Prendre ce plateau'],
    background: ['Choisis un fond de page', '✓ Prendre ce fond']
  };
  const SRC = {
    chesscom: ['Chess.com', 'Les thèmes des bots et des événements de chess.com (pièces, plateau, fond), © Chess.com. Ils ne sont pas dans l\'extension : les images sont téléchargées depuis chess.com quand tu en prends un, pour ton usage perso.'],
    lichess: ['Lichess', 'Les sets de pièces de Lichess (projet lila), chacun avec sa licence.'],
    sharechess: ['ShareChess', 'Les sets de sharechess.github.io et leurs variantes de couleur, chacun avec sa licence.'],
    rhosgfx: ['RhosGFX', 'Les « Vector Chess Pieces » de RhosGFX (itch.io).'],
    perso: ['🗄️ Perso', 'Tes thèmes archivés depuis 📚 Mes thèmes (bouton 🗄️ d\'une vignette). Ils restent ici, même si tu les supprimes de Mes thèmes.']
  };
  const srcName = (s) => (s === 'perso' ? tr(SRC.perso[0]) : SRC[s][0]);
  const NAMES = { K: 'Roi', Q: 'Dame', R: 'Tour', B: 'Fou', N: 'Cavalier', P: 'Pion' };
  const pieceName = (k) => `${tr(k[0] === 'w' ? 'Blanc' : 'Noir')} · ${tr(NAMES[k[1]])}`;
  const fullName = (item, v) => `${item.name}${v && v.label ? ' ' + v.label : ''}`.trim().slice(0, 40);

  /* ---------- the window */
  function build() {
    dlg = mk('dialog', 'cat-dlg'); dlg.id = 'catDlg';
    dlg.innerHTML = `<div class="cat-in">
      <div class="cat-head">
        <div class="cat-ttl"><h2>${esc(tr('🗃️ Bibliothèque'))}</h2><span class="cat-sub" id="catSub"></span></div>
        <input type="search" id="catQ" placeholder="${esc(tr('🔎 Un nom, un auteur, une licence…'))}">
        <button class="btn small" id="catFile" hidden>${esc(tr('📁 Depuis mon ordi'))}</button>
        <button class="btn small cat-x" id="catClose" title="${esc(tr('Fermer'))}">✕</button>
      </div>
      <nav class="cat-tabs" id="catTabs"></nav>
      <div class="cat-body" id="catBody"></div>
      <div class="cat-foot"><span>${esc(tr('Chaque set garde sa propre licence, écrite sur sa carte. Les thèmes Chess.com (© Chess.com) ne sont pas inclus : ils sont téléchargés depuis chess.com au moment où tu les prends.'))}</span>
        <a href="../library/CREDITS.txt" target="_blank" rel="noopener">${esc(tr('📜 Toutes les licences'))}</a></div>
    </div>`;
    document.body.appendChild(dlg);
    $('catClose').addEventListener('click', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); }); // a click outside the window
    let qT; $('catQ').addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { st.q = $('catQ').value; render(); }, 160); });
    $('catFile').addEventListener('click', () => { const f = st.file; close(); if (f) f(); });
    $('catTabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-t]'); if (!b) return; st.tab = b.dataset.t; render(); $('catBody').scrollTop = 0; });
    $('catBody').addEventListener('click', onCardClick);
    obs = new IntersectionObserver((list) => list.forEach((x) => { if (x.isIntersecting) { obs.unobserve(x.target); draw(x.target); } }), { root: $('catBody'), rootMargin: '400px' });
  }
  const close = () => { if (dlg && dlg.open) dlg.close(); };

  async function open(o) {
    o = o || {};
    st.mode = MODE[o.mode] ? o.mode : 'all'; st.key = o.key || null; st.file = o.file || null; st.tab = 'all'; st.q = '';
    try { cat = cat || await CX.Catalog.load(); } catch (e) { return ST.status(tr('Bibliothèque illisible : {e}', { e: e.message || e }), true); }
    perso = await CX.Catalog.personal();
    $('catSub').textContent = tr(MODE[st.mode][0], { p: st.key ? pieceName(st.key) : '' });
    $('catQ').value = '';
    $('catFile').hidden = !st.file;
    render();
    if (!dlg.open) dlg.showModal();
    $('catBody').scrollTop = 0; $('catQ').focus();
  }

  const items = () => cat.sets.concat(perso);
  function render() {
    const body = $('catBody'), shown = CX.Catalog.filter(items(), st.mode, st.q);
    obs.disconnect(); body.innerHTML = '';
    // tabs: "All" + each source that has something in this mode (Personal: always in "all" mode, to know it exists)
    const count = (s) => shown.filter((x) => x.src === s).length;
    const srcs = ORDER.filter((s) => count(s) || (s === 'perso' && st.mode === 'all'));
    if (st.tab !== 'all' && !srcs.includes(st.tab)) st.tab = 'all';
    $('catTabs').innerHTML = `<button data-t="all" class="${st.tab === 'all' ? 'on' : ''}">${esc(tr('Tout'))} <b>${shown.length}</b></button>`
      + srcs.map((s) => `<button data-t="${s}" class="${st.tab === s ? 'on' : ''}">${esc(srcName(s))} <b>${count(s)}</b></button>`).join('');
    for (const s of st.tab === 'all' ? srcs : [st.tab]) {
      const list = shown.filter((x) => x.src === s);
      const sec = mk('section', 'csec', `<h3>${esc(srcName(s))} <span class="ccount">${list.length}</span></h3><p class="cnote">${esc(tr(SRC[s][1]))}</p>`);
      const g = mk('div', 'cgrid');
      list.forEach((it) => g.appendChild(card(it)));
      if (!list.length) g.innerHTML = `<p class="cempty">${esc(st.q ? tr('Rien ne correspond à ta recherche.') : tr('Rien d\'archivé pour l\'instant. Dans 📚 Mes thèmes, le bouton 🗄️ d\'une vignette range ce thème ici, pour de bon.'))}</p>`;
      sec.appendChild(g); body.appendChild(sec);
    }
    if (!body.children.length) body.innerHTML = `<p class="cempty">${esc(tr('Rien ne correspond à ta recherche.'))}</p>`;
  }

  /* ---------- one card: thumbnail, name, variants, licence, buttons */
  function licence(item) {
    if (item.src === 'perso') return esc(tr('archivé le {d}', { d: new Date(item.created || Date.now()).toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR') }));
    if (item.remote) return `© Chess.com · ${esc(tr('téléchargé depuis chess.com'))}`;
    const lic = item.licenseUrl ? `<a href="${esc(item.licenseUrl)}" target="_blank" rel="noopener">${esc(item.license)}</a>` : esc(item.license);
    return `${esc(tr('par {a}', { a: item.author }))} · 📜 ${lic} · <a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(tr('source'))}</a>`;
  }
  function has(item) {
    const p = CX.Catalog.parts(item);
    return [p.pieces && tr('♞ pièces'), p.board && tr('♟️ plateau'), p.background && tr('🖼️ fond')].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('');
  }
  function card(item) {
    const c = mk('div', 'ccard'); c.dataset.id = item.id;
    c._item = item; c._v = item.variants ? CX.Catalog.variantFor(item, null, st.mode === 'board' || st.mode === 'background' ? st.mode : 'pieces') : null;
    const vars = item.variants && item.variants.length > 1 && st.mode !== 'board' && st.mode !== 'background'
      ? `<div class="cvars">${item.variants.map((v, i) => `<button data-v="${i}" class="${i ? '' : 'on'}">${esc(v.label || tr('Original'))}</button>`).join('')}</div>` : '';
    c.innerHTML = `<div class="cprev cp-${st.mode}"><span class="cload">⏳</span></div>
      <div class="cname" title="${esc(item.name)}">${esc(item.name)}</div>${vars}
      <div class="ccred">${licence(item)}</div>${st.mode === 'all' ? `<div class="chas">${has(item)}</div>` : ''}
      <div class="cerr" hidden></div>
      <div class="cbtns"><button class="btn small primary" data-a="take">${esc(tr(MODE[st.mode][1]))}</button>${st.mode === 'all' ? `<button class="btn small" data-a="add" title="${esc(tr('L\'ajouter à 📚 Mes thèmes (et l\'appliquer)'))}">${esc(tr('➕ Mes thèmes'))}</button>` : ''}${item.src === 'perso' ? `<button class="btn small" data-a="del" title="${esc(tr('Supprimer de la Bibliothèque'))}">🗑</button>` : ''}</div>`;
    obs.observe(c);
    return c;
  }
  /* the thumbnail, once the card is on screen (a .cext is decoded only then) */
  async function draw(c) {
    const box = c.querySelector('.cprev'), v = c._v;
    try {
      const p = await CX.Catalog.preview(c._item, v);
      if (c._v !== v) return; // another variant was chosen meanwhile
      box.innerHTML = '';
      if (st.mode === 'piece') { const i = mk('i', 'cpiece'); bgUrl(i, p.pieces[st.key] || CX_DEFAULT_PIECES[st.key]); box.appendChild(i); } else if (st.mode === 'board') { const i = mk('i', 'cboard'); bgUrl(i, p.boardBackground); box.appendChild(i); } else if (st.mode === 'background') { const i = mk('i', 'cbg'); bgUrl(i, p.background); box.appendChild(i); } else {
        const m = mk('div', 'cmini'), b = mk('div', 'cmb');
        if (p.background) bgUrl(m, p.background);
        bgUrl(b, p.boardBackground || defBoard);
        MINI.forEach((row, r) => row.forEach((k, col) => { const i = mk('i'); i.style.left = col * 25 + '%'; i.style.top = r * 25 + '%'; bgUrl(i, p.pieces[k] || CX_DEFAULT_PIECES[k]); b.appendChild(i); }));
        m.appendChild(b); box.appendChild(m);
      }
    } catch (e) { box.innerHTML = '<span class="cload">⚠</span>'; }
  }

  async function onCardClick(e) {
    const c = e.target.closest('.ccard'), b = e.target.closest('button'); if (!c || !b) return;
    const item = c._item;
    if (b.dataset.v != null) { // another colour variant
      c._v = item.variants[+b.dataset.v];
      c.querySelectorAll('.cvars button').forEach((x) => x.classList.toggle('on', x === b));
      c.querySelector('.cprev').innerHTML = '<span class="cload">⏳</span>'; draw(c); return;
    }
    if (b.dataset.a === 'del') {
      if (!confirm(tr('Supprimer « {name} » de la Bibliothèque ? C\'est définitif (Mes thèmes ne change pas).', { name: item.name }))) return;
      await CX.Catalog.removePersonal(item.id); perso = await CX.Catalog.personal(); render();
      return ST.status(tr('🗑 « {name} » supprimé de la Bibliothèque', { name: item.name }));
    }
    if (b.dataset.a !== 'take' && b.dataset.a !== 'add') return;
    const btns = [...c.querySelectorAll('.cbtns button')], label = b.textContent, err = c.querySelector('.cerr');
    btns.forEach((x) => (x.disabled = true)); b.textContent = '⏳'; err.hidden = true;
    try { await use(item, c._v, b.dataset.a === 'add'); } catch (x) {
      const msg = x && x.download ? tr('Chess.com n\'a pas envoyé les images ({e}). Vérifie ta connexion, ou réessaie plus tard.', { e: x.message }) : tr('Impossible de lire ce set : {e}', { e: (x && x.message) || x });
      err.textContent = msg; err.hidden = false; ST.status(msg, true);
    } finally { btns.forEach((x) => (x.disabled = false)); b.textContent = label; }
  }

  /* ---------- taking something: downloaded / decoded, lightened like an import, then put in the current theme */
  async function use(item, v, add) {
    const what = add ? 'all' : st.mode === 'piece' ? st.key : st.mode;
    const img = await CX.Catalog.images(item, v, what), L = ST.LIM;
    if (img.background) img.background = await ST.optimize(img.background, ...L.bg);
    if (img.boardBackground) img.boardBackground = await ST.optimize(img.boardBackground, ...L.board);
    for (const k of PIECES) if (img.pieces[k]) img.pieces[k] = await ST.optimize(img.pieces[k], ...L.piece);
    const name = fullName(item, v), save = tr(' : pense à 💾 Enregistrer');
    if (add) { ST.addTheme(name, img); close(); return ST.status(tr('✓ « {name} » ajouté à Mes thèmes et appliqué', { name }) + save); }
    if (st.mode === 'background') { ST.applyParts({ background: img.background }); close(); return ST.status(tr('✓ Fond « {name} » appliqué', { name }) + save); }
    if (st.mode === 'board') { ST.applyParts({ boardBackground: img.boardBackground }); close(); return ST.status(tr('✓ Plateau « {name} » appliqué', { name }) + save); }
    if (st.mode === 'piece') { ST.applyParts({ pieces: { [st.key]: img.pieces[st.key] } }); close(); return ST.status(tr('✓ {p} de « {name} » appliqué', { p: pieceName(st.key), name }) + save); }
    if (st.mode === 'pieces') { ST.applyParts({ pieces: img.pieces }); close(); return ST.status(tr('✓ Pièces « {name} » appliquées', { name }) + save); }
    // the whole item: an archived theme exactly as it was; a set or a Chess.com theme: what it has (the rest stays)
    const p = CX.Catalog.parts(item), whole = item.src === 'perso';
    ST.applyParts({ pieces: whole || p.pieces ? img.pieces : undefined, boardBackground: whole || p.board ? img.boardBackground : undefined, background: whole || p.background ? img.background : undefined }, name);
    close(); ST.status(tr('✓ « {name} » appliqué', { name }) + save);
  }

  /* ---------- 🗄️ archive a theme of "📚 My themes" in the Library (Personal): saved right away, it stays there */
  async function archiveTheme(t, current) {
    let name = t.name;
    if (current || !name) { name = prompt(tr('Nom du thème à archiver :'), ST.themeName() || tr('Mon thème')); if (!name || !name.trim()) return; }
    try {
      const old = await CX.Catalog.archivedFrom(t.id);
      if (old && !confirm(tr('« {name} » est déjà dans la Bibliothèque (Perso). Remplacer l\'archive par cette version ?', { name: old.name }))) return;
      const r = await CX.Catalog.archive({ id: t.id, name, background: t.background, boardBackground: t.boardBackground, pieces: t.pieces });
      perso = await CX.Catalog.personal();
      ST.status(tr(r.replaced ? '🗄️ Archive de « {name} » mise à jour (Bibliothèque › Perso)' : '🗄️ « {name} » archivé dans la Bibliothèque (Perso)', { name: r.entry.name }));
    } catch (e) { ST.status(tr('Archivage impossible : {e}', { e: e.message || e }), true); }
  }
  function archiveButton(cardEl, t, current) {
    const box = cardEl.querySelector('.tbtns'); if (!box) return;
    const b = mk('button'); b.dataset.a = 'arch'; b.textContent = '🗄️'; b.title = tr('Archiver dans la Bibliothèque (catégorie Perso) : il y reste pour de bon');
    b.addEventListener('click', (e) => { e.stopPropagation(); archiveTheme(t, current); });
    box.insertBefore(b, box.querySelector('[data-a=del]'));
  }

  /* ---------- the buttons that open the window */
  function button(id, label, title, fn, cls) {
    const b = mk('button', 'btn small cat-open' + (cls ? ' ' + cls : '')); b.id = id; b.type = 'button';
    b.textContent = tr(label); b.title = tr(title); b.addEventListener('click', fn); return b;
  }
  function titleRow(h2, b) { const w = mk('div', 'cat-titlerow'); h2.replaceWith(w); w.appendChild(h2); w.appendChild(b); }
  function inject() {
    const lib = document.querySelector('#libCard .lib-head h2');
    if (lib) titleRow(lib, button('btn-catalog', '🗃️ Bibliothèque', 'Plus de 100 thèmes et sets de pièces prêts, rangés par source, avec leurs licences', () => open({ mode: 'all' }), 'primary'));
    const bg = $('bgType') && $('bgType').closest('label');
    if (bg) bg.after(button('bgCat', '🗃️ Depuis la Bibliothèque', 'Prendre un fond de page dans la Bibliothèque', () => open({ mode: 'background', file: () => $('bgFile').click() })));
    const bo = $('boardMode') && $('boardMode').closest('label');
    if (bo) bo.after(button('boardCat', '🗃️ Depuis la Bibliothèque', 'Prendre un plateau dans la Bibliothèque', () => open({ mode: 'board', file: () => $('boardFile').click() })));
    const pc = $('pieces') && $('pieces').closest('.card'), ph = pc && pc.querySelector('h2');
    if (ph) titleRow(ph, button('piecesCat', '🗃️ Un set complet', 'Prendre les 12 pièces d\'un set de la Bibliothèque', () => open({ mode: 'pieces' })));
    // a piece slot: that piece from the Library (the window also offers a file from your computer)
    if ($('pieces')) $('pieces').addEventListener('click', (e) => {
      const pv = e.target.closest('.pv'); if (!pv) return;
      e.stopPropagation(); // before the slot's own click (the file picker): the Library first
      const slot = pv.closest('.slot');
      open({ mode: 'piece', key: slot.dataset.k, file: () => slot.querySelector('input[type=file]').click() });
    }, true);
    document.querySelectorAll('#pieces .pv').forEach((pv) => (pv.title = tr('Cliquer pour choisir dans la Bibliothèque (ou depuis ton ordi)')));
  }

  window.CXCatalogUI = {
    init(studio) {
      if (ST) return; ST = studio;
      defBoard = CX.boardImageOf({ theme: { board: { mode: 'colors', lightSquareColor: '#ebecd0', darkSquareColor: '#739552' } } });
      build(); inject(); ST.onCard(archiveButton);
    },
    open
  };
})();
