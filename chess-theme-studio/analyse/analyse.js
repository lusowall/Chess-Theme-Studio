/* Page Analyse & statistiques : ouvertures, analyse de parties (met l'historique à jour), historique (revues.js), progression (progression.js).
   Interface en 11 langues (lib/i18n.js). */
(function () {
  'use strict';
  const CX = globalThis.CX, A = globalThis.CXA, T = A.t;
  const $ = (id) => document.getElementById(id);
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = { get: (k) => new Promise((r) => chrome.storage.local.get(k, r)), set: (o) => new Promise((r) => chrome.storage.local.set(o, r)) };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let S = CX.migrate(null);
  let profile = { platform: 'chesscom', username: '', langPref: 'auto', uiLang: 'en', country: null, depth: null, tc: ['bullet', 'blitz', 'rapid', 'long'] };
  let running = null, openGames = [], openElo = null;

  const toast = (msg) => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3200); };
  const say = (id, msg, bad) => { const e = $(id); e.textContent = msg || ''; e.style.color = bad ? '#ff8a80' : '#81b64c'; };
  const LN = (l) => A.LANG_NAMES[l] || l;

  A.extend({
    upTitle: { fr: 'Mettre l\'historique à jour', en: 'Update the history' },
    upSub: { fr: 'Analyse tes dernières parties sur ta machine (Stockfish, aucune limite) et les range dans l\'historique. Le bilan de tes parties est dans « Progression ».', en: 'Analyses your latest games on your machine (Stockfish, no limit) and files them in the history. The report of your games is in “Progress”.' },
    upN: { fr: 'Nombre de parties', en: 'Number of games' }, upDepth: { fr: 'Profondeur', en: 'Depth' },
    upGo: { fr: '🔄 Mettre à jour l\'historique', en: '🔄 Update the history' },
    upRule: { fr: 'Une partie déjà dans l\'historique est reprise telle quelle si elle a été analysée au moins aussi profond. Sinon elle est refaite à la profondeur demandée (son nom et son dossier sont gardés). Même calcul que la revue : les coups qui comptent sont vérifiés 4 coups plus profond.', en: 'A game already in the history is reused as is if it was analysed at least as deep. Otherwise it is redone at the requested depth (its name and folder are kept). Same computation as the review: the moves that matter are checked 4 plies deeper.' },
    upDepthRec: { fr: '{d} = la profondeur de tes revues (réglage du Studio)', en: '{d} = the depth of your reviews (Studio setting)' },
    upProg: { fr: '{n} parties · profondeur {d}', en: '{n} games · depth {d}' },
    upPos: { fr: 'Partie {a}/{b} · {o} · positions {p}/{q}', en: 'Game {a}/{b} · {o} · positions {p}/{q}' },
    upVerif: { fr: 'Partie {a}/{b} · {o} · vérification {p}/{q} (profondeur {d})', en: 'Game {a}/{b} · {o} · checking {p}/{q} (depth {d})' },
    upDone: { fr: '✓ Historique à jour', en: '✓ History up to date' }, upPartial: { fr: 'Mise à jour interrompue', en: 'Update interrupted' },
    upAdded: { fr: '{n} nouvelle(s)', en: '{n} new' }, upRedone: { fr: '{n} refaite(s) plus profond', en: '{n} redone deeper' },
    upKept: { fr: '{n} déjà à jour', en: '{n} already up to date' }, upSkipped: { fr: '{n} ignorée(s) (trop courte ou illisible)', en: '{n} skipped (too short or unreadable)' },
    upToHist: { fr: '🗂 Voir l\'historique', en: '🗂 See the history' }, upToProg: { fr: '📈 Bilan de ces parties', en: '📈 Report of these games' },
    upHint: { fr: 'Tu peux annuler à tout moment : les parties déjà analysées restent dans l\'historique.', en: 'You can cancel at any time: the games already analysed stay in the history.' },
    pvLoading: { fr: 'Aperçu : je regarde tes dernières parties…', en: 'Preview: looking at your latest games…' },
    pvWhat: { fr: 'Sur tes {n} dernières parties ({c})', en: 'Of your last {n} games ({c})' }, pvAllTc: { fr: 'toutes cadences', en: 'all time controls' },
    pvKept: { fr: '✓ {n} déjà à jour', en: '✓ {n} already up to date' }, pvAdded: { fr: '＋ {n} nouvelle(s)', en: '＋ {n} new' },
    pvRedo: { fr: '↻ {n} à refaire (prof. {a} → {d})', en: '↻ {n} to redo (depth {a} → {d})' },
    pvTime: { fr: 'environ {t}', en: 'about {t}' }, pvSec: { fr: 'moins d\'une minute', en: 'under a minute' }, pvMin: { fr: '{m} min', en: '{m} min' }, pvHour: { fr: '{h} h {m}', en: '{h} h {m}' },
    pvNothing: { fr: 'Tout est déjà à jour à la profondeur {d} : rien à calculer.', en: 'Everything is already up to date at depth {d}: nothing to compute.' },
    recommended: { fr: 'Recommandé', en: 'Recommended' }
  });

  function applyI18n() {
    document.documentElement.lang = A.getLang();
    document.querySelectorAll('[data-i]').forEach((e) => { e.textContent = T(e.dataset.i); });
    document.querySelectorAll('[data-ph]').forEach((e) => { e.placeholder = T(e.dataset.ph); });
    document.title = 'Chess Theme Studio — ' + T('title');
  }

  /* ================================================================ réseau : analyse/updater.js (le même code que l'analyse automatique) */
  const UP = globalThis.CXUp, fetchJson = UP.fetchJson, TC_KEYS = UP.TC_KEYS;
  /* cadences : null = toutes ; sinon liste parmi bullet / blitz / rapid / long (= classique + correspondance) */
  const tcFilter = () => UP.tcFilter(profile.tc);
  const loadGames = (platform, user, max, opts, onProgress) => UP.loadGames(platform, user, max, Object.assign({ msg: T }, opts), onProgress);
  /* tous tes comptes (le principal + ceux ajoutés) : les n dernières parties de chacun, les plus récentes d'abord */
  const accounts = () => CX.Lib.accountsOf(profile);
  // un compte introuvable (ou un site qui ne répond pas) ne bloque pas les autres : erreur seulement si aucun compte ne répond
  async function loadAllGames(n, opts, onProgress) {
    let out = [], err = null, okN = 0;
    for (const a of accounts()) { try { out = out.concat(await loadGames(a.platform, a.username, n, opts, onProgress)); okN++; } catch (e) { err = err || new Error(a.username + ' : ' + e.message); } }
    if (!okN && err) throw err;
    return out.sort((x, y) => (y.t || 0) - (x.t || 0));
  }
  async function fetchCountry(platform, user) {
    try {
      if (platform === 'lichess') { const u = await fetchJson('https://lichess.org/api/user/' + encodeURIComponent(user)); return (u.profile && u.profile.country) || null; }
      const u = await fetchJson('https://api.chess.com/pub/player/' + encodeURIComponent(user.toLowerCase()));
      return u.country ? String(u.country).split('/').pop() : null;
    } catch (e) { return null; }
  }

  /* ================================================================ profil / langues */
  const reviewDepth = () => CX.localDepth((S.features.autoLichessAnalysis || {}).review);
  function fillSelects() {
    const ui = $('p-ui'), vl = $('p-lang');
    ui.innerHTML = A.UI_LANGS.map((l) => `<option value="${l}">${LN(l)}</option>`).join('');
    vl.innerHTML = `<option value="auto">${esc(T('auto'))}</option>` + A.LANGS.map((l) => `<option value="${l}">${LN(l)}</option>`).join('');
    const rd = reviewDepth();
    $('a-depth').innerHTML = CX.LOCAL_DEPTHS.map((d) => `<option value="${d}">${esc(T('rvD' + d))}${d === rd ? ' ✓' : ''}</option>`).join('');
    $('a-depth-hint').textContent = T('upDepthRec', { d: rd });
  }
  async function loadAll() {
    const r = await store.get(['chessSettings', 'chessAnalysisProfile']);
    S = CX.migrate(r.chessSettings);
    if (r.chessAnalysisProfile) profile = Object.assign(profile, r.chessAnalysisProfile);
    if (!A.UI_LANGS.includes(profile.uiLang)) profile.uiLang = 'en';   // défaut : anglais
    A.setLang(profile.uiLang); applyI18n(); fillSelects();
    $('p-platform').value = profile.platform; $('p-user').value = profile.username; $('p-lang').value = profile.langPref; $('p-ui').value = profile.uiLang;
    profile.tc = Array.isArray(profile.tc) && profile.tc.some((k) => TC_KEYS.includes(k)) ? profile.tc.filter((k) => TC_KEYS.includes(k)) : TC_KEYS.slice();
    $('a-depth').value = String(CX.LOCAL_DEPTHS.includes(+profile.depth) ? +profile.depth : reviewDepth());
    paintTc(); renderAccts(); paintProfile(); loadCachedOpenings();
  }
  function paintTc() { document.querySelectorAll('#tc-chips input').forEach((i) => { i.checked = profile.tc.includes(i.value); i.closest('.chip').classList.toggle('on', i.checked); }); $('tc-all').disabled = profile.tc.length === TC_KEYS.length; }
  async function saveTc() { await store.set({ chessAnalysisProfile: profile }); paintTc(); schedulePreview(); }
  document.querySelectorAll('#tc-chips input').forEach((i) => i.addEventListener('change', () => {
    const on = [...document.querySelectorAll('#tc-chips input')].filter((x) => x.checked).map((x) => x.value);
    profile.tc = on.length ? on : [i.value];   // au moins une cadence reste cochée
    saveTc();
  }));
  $('tc-all').addEventListener('click', () => { profile.tc = TC_KEYS.slice(); saveTc(); });
  $('a-depth').addEventListener('change', async () => { profile.depth = +$('a-depth').value; await store.set({ chessAnalysisProfile: profile }); });
  $('p-save').addEventListener('click', async () => {
    const u = $('p-user').value.trim();
    if (!u) return say('p-msg', T('pNeed'), true);
    const uiChanged = $('p-ui').value !== profile.uiLang;
    profile = Object.assign(profile, { platform: $('p-platform').value, username: u, langPref: $('p-lang').value, uiLang: $('p-ui').value, country: null });
    await store.set({ chessAnalysisProfile: profile });
    profile.country = await fetchCountry(profile.platform, u);
    await store.set({ chessAnalysisProfile: profile });
    if (uiChanged) return location.reload();
    pv.games = null; schedulePreview();
    say('p-msg', T('pSaved') + (profile.country ? ' (' + profile.country + ')' : '')); profOpen = false; paintProfile(); loadCachedOpenings(); renderRating(true); // enregistré : le profil se replie
  });
  /* autres comptes : leurs parties vont aussi dans l'historique, la Progression (filtre « Compte ») et l'analyse automatique */
  A.extend({
    acTitle: { fr: 'Autres comptes', en: 'Other accounts' }, acAdd: { fr: '+ Ajouter le compte', en: '+ Add the account' }, acPh: { fr: 'autre pseudo', en: 'other username' }, acDel: { fr: 'Retirer ce compte', en: 'Remove this account' },
    acHint: { fr: 'Ses parties vont aussi dans l\'historique, la Progression (filtre « Compte ») et l\'analyse automatique ; « Nombre de parties » compte pour chaque compte.', en: 'Its games also go into the history, Progress (“Account” filter) and the automatic analysis; “Number of games” counts for each account.' },
    acBad: { fr: 'Pseudo invalide (2 à 30 lettres, chiffres, - ou _).', en: 'Invalid username (2 to 30 letters, digits, - or _).' }, hfAcct: { fr: 'Compte', en: 'Account' },
    pEdit: { fr: '✎ Modifier le profil', en: '✎ Edit profile' }, pFold: { fr: '▲ Réduire', en: '▲ Collapse' }, pMore: { fr: '+ {n} compte(s)', en: '+ {n} account(s)' },
    eLiLogin: { fr: "Lichess ne donne plus les parties d'un joueur sans être connecté : connecte-toi sur lichess.org dans ce navigateur, puis réessaie.", en: "Lichess no longer gives a player's games without being logged in: log in to lichess.org in this browser, then try again." }
  });
  /* profil replié sur une ligne dès que le pseudo est connu (« ✎ Modifier le profil » le rouvre) : le haut de la page n'est plus
     le même formulaire pour tous les onglets, l'onglet ouvert depuis le hub se voit tout de suite */
  let profOpen = false;
  function paintProfile() {
    const has = !!profile.username, mini = has && !profOpen, ex = (profile.accounts || []).length;
    $('profile').classList.toggle('mini', mini);
    $('p-mini').innerHTML = has ? `<span>👤 <b>${esc(profile.username)}</b> · ${profile.platform === 'lichess' ? 'Lichess' : 'Chess.com'}</span>`
      + (ex ? `<span class="pm-acc">${esc(T('pMore', { n: ex }))}</span>` : '') + `<button id="p-edit" class="ghost">${esc(T('pEdit'))}</button>` : '';
    $('p-fold').hidden = !has; $('p-fold').textContent = T('pFold');
  }
  $('p-mini').addEventListener('click', (e) => { if (e.target.id === 'p-edit') { profOpen = true; paintProfile(); $('p-user').focus(); } });
  $('p-fold').addEventListener('click', () => { profOpen = false; paintProfile(); });
  function renderAccts() {
    const box = $('p-accts'); if (!box) return;
    const ex = profile.accounts || [];
    box.innerHTML = `<span class="hfl">${esc(T('acTitle'))}</span>${ex.map((a, i) => `<span class="acct">${a.platform === 'lichess' ? '♞ Lichess' : '♟ Chess.com'} · <b>${esc(a.username)}</b><button class="mini" data-acdel="${i}" title="${esc(T('acDel'))}">✕</button></span>`).join('')}`
      + `<select id="pa-plat"><option value="chesscom">Chess.com</option><option value="lichess">Lichess</option></select><input id="pa-user" type="text" placeholder="${esc(T('acPh'))}" autocomplete="off" spellcheck="false"><button id="pa-add">${esc(T('acAdd'))}</button><small class="muted">${esc(T('acHint'))}</small>`;
  }
  $('p-accts').addEventListener('click', async (e) => {
    const d = e.target.closest('[data-acdel]');
    if (d) { profile.accounts = (profile.accounts || []).filter((_, i) => i !== +d.dataset.acdel); }
    else if (e.target.id === 'pa-add') {
      const u = $('pa-user').value.trim(); if (!/^[\w-]{2,30}$/.test(u)) { say('p-msg', T('acBad'), true); return; }
      profile.accounts = (profile.accounts || []).concat({ platform: $('pa-plat').value === 'lichess' ? 'lichess' : 'chesscom', username: u });
    } else return;
    await store.set({ chessAnalysisProfile: profile }); renderAccts(); paintProfile(); pv.games = null; schedulePreview();
  });
  const needUser = () => { if (!profile.username) { profOpen = true; paintProfile(); say('p-msg', T('pNeed'), true); $('p-user').focus(); return false; } return true; };

  /* ================================================================ onglets */
  const TABS = ['open', 'ana', 'revues', 'prog'];
  const superOn = () => !!(S.features.autoLichessAnalysis.review || {}).superBrilliant;
  const progCtx = { get S() { return S; }, get profile() { return profile; }, get superOn() { return superOn(); }, fillVideos: (...a) => fillVideos(...a), toast };
  function showTab(t) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    TABS.forEach((k) => { $('tab-' + k).hidden = k !== t; });
    if (t === 'revues') { globalThis.CXRevues.show($('revues-box'), { superBrilliant: superOn() }); globalThis.CXBackupUI.show($('backup-box'), () => { globalThis.CXRevues.refresh(); loadAll(); }); }
    if (t === 'prog') globalThis.CXProg.show($('tab-prog'), progCtx);
    if (t === 'ana') schedulePreview();
    const b = document.querySelector('.tab[data-tab="' + t + '"]'), name = b ? b.textContent.trim() : '';
    $('h-tab').textContent = name ? '› ' + name : '';
    document.title = 'Chess Theme Studio — ' + (b ? b.querySelector('span').textContent : T('title'));
    history.replaceState(null, '', '#' + t);
  }
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('btn-studio').addEventListener('click', () => chrome.runtime.openOptionsPage());

  /* ================================================================ vidéos (langue du pays, niveau selon l'elo ; anglais si rien) */
  const ytCache = new Map();
  async function ytFetch(q) {
    if (ytCache.has(q)) return ytCache.get(q);
    let v = [];
    try {
      const r = await fetch('https://www.youtube.com/results?sp=EgIQAQ%253D%253D&search_query=' + encodeURIComponent(q), { credentials: 'include' });
      if (r.ok) v = A.parseYouTube(await r.text()).slice(0, 3);
    } catch (e) { /* bloqué (consentement…) : on retombe sur les liens */ }
    if (v.length) ytCache.set(q, v);
    return v;
  }
  async function fillVideos(box, themeKey, opening, elo, country) {
    if (!box) return;
    box.innerHTML = `<span class="muted">${esc(T('vSearching'))}</span>`;
    const lang = A.pickLang(country, navigator.language, profile.langPref), q1 = A.ytQuery(themeKey, lang, elo, opening), qE = A.ytQuery(themeKey, 'en', elo, opening);
    let vids = await ytFetch(q1), used = lang;
    if (!vids.length && lang !== 'en') { vids = await ytFetch(qE); used = 'en'; }
    if (vids.length) {
      box.innerHTML = vids.map((v) => `<a class="vid" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${esc(v.id)}">▶ ${esc(v.title)}<small>${esc(v.channel)}${v.length ? ' · ' + esc(v.length) : ''}</small></a>`).join('') +
        `<span class="muted">${esc(T('vInfo', { l: LN(used), e: elo || '?' }))}${used === 'en' && lang !== 'en' ? ' · ' + esc(T('vNoLang', { l: LN(lang) })) : ''}</span>`;
    } else {
      box.innerHTML = `<a class="vid" target="_blank" rel="noopener" href="${esc(A.ytSearchUrl(q1))}">▶ ${esc(T('vSearchIn', { l: LN(lang) }))}<small>${esc(q1)}</small></a>` +
        (lang !== 'en' ? `<a class="vid" target="_blank" rel="noopener" href="${esc(A.ytSearchUrl(qE))}">▶ ${esc(T('vSearchIn', { l: 'English' }))}<small>${esc(qE)}</small></a>` : '') + `<span class="muted">${esc(T('vNoPrev'))}</span>`;
    }
  }

  /* ================================================================ ouvertures (clic sur une variante : vidéos + livres) */
  const cacheKey = () => profile.platform + ':' + profile.username.toLowerCase();
  function renderOpenings() {
    // l'arbre d'ouvertures, sous le tableau : les parties de la cadence choisie, avec les vidéos de la page
    if (globalThis.CXTree) { const tcF = $('o-tc').value; globalThis.CXTree.show($('o-tree'), tcF === 'all' ? openGames : openGames.filter((g) => g.timeClass === tcF), S, { fillVideos, elo: openElo, country: profile.country }); }
    const ag = A.aggregateOpenings(openGames, { color: $('o-color').value, timeClass: $('o-tc').value });
    if (!ag.rows.length) {
      $('o-result').innerHTML = `<div class="card empty">${esc(openGames.length ? T('oNoRows', { min: ag.min, h: ag.hidden }) : T('oEmpty'))}</div>`; return;
    }
    const rows = ag.rows.map((r, i) => `<tr data-o="${i}"><td>▸ ${esc(r.name)}</td><td class="num">${r.games}</td><td class="num wp">${r.wp}%</td><td class="num">${r.dp}%</td><td class="num lp">${r.lp}%</td>
      <td><div class="stack" title="${r.w}/${r.d}/${r.l}"><i class="sw" style="width:${r.wp}%"></i><i class="sd" style="width:${r.dp}%"></i><i class="sl" style="width:${r.lp}%"></i></div></td></tr>`).join('');
    $('o-result').innerHTML = `<div class="card"><h2>${esc(T('oTitle'))} <span class="tag">${esc(T('oKnown', { n: ag.total }))}</span></h2>
      <table><thead><tr><th>${esc(T('thVar'))}</th><th class="num">${esc(T('thGames'))}</th><th class="num">${esc(T('thWin'))}</th><th class="num">${esc(T('thDraw'))}</th><th class="num">${esc(T('thLoss'))}</th><th></th></tr></thead><tbody id="o-body">${rows}</tbody></table>
      <p class="hint">${esc(T('oFoot', { min: ag.min, h: ag.hidden }))}</p></div>`;
    $('o-body').onclick = (e) => {
      const tr = e.target.closest('tr[data-o]'); if (!tr) return;
      const next = tr.nextElementSibling;
      if (next && next.classList.contains('det')) { next.remove(); tr.firstChild.textContent = tr.firstChild.textContent.replace('▾', '▸'); return; }
      const r = ag.rows[+tr.dataset.o]; tr.firstChild.textContent = tr.firstChild.textContent.replace('▸', '▾');
      const det = document.createElement('tr'); det.className = 'det';
      const lang = A.pickLang(profile.country, navigator.language, profile.langPref);
      det.innerHTML = `<td colspan="6"><b>▶ ${esc(T('oVids'))}</b><div class="vids" id="ov-${tr.dataset.o}"></div><b style="display:block;margin-top:10px">📚 ${esc(T('oBooks'))}</b>
        <div class="acts" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">${A.bookLinks(r.name, lang, profile.country, openElo).map((b) => `<a class="btn" target="_blank" rel="noopener" href="${esc(b.url)}">${esc(b.label)}</a>`).join('')}</div><span class="muted">${esc(T('oBookNote'))}</span></td>`;
      tr.after(det); fillVideos($('ov-' + tr.dataset.o), 'opening', r.name, openElo, profile.country);
    };
  }
  async function loadCachedOpenings() {
    if (!profile.username) return renderOpenings();
    const c = (await store.get(['chessOpeningsCache'])).chessOpeningsCache;
    const ok = c && c.key === cacheKey();
    openGames = ok ? c.games : []; openElo = ok ? c.elo || null : null;
    if (ok) say('o-status', T('oCached', { d: new Date(c.t).toLocaleString(), n: c.games.length }));
    renderOpenings();
  }
  $('o-load').addEventListener('click', async () => {
    if (!needUser()) return;
    const btn = $('o-load'); btn.disabled = true; say('o-status', T('oLoadingN', { a: 0, b: $('o-count').value }));
    try {
      const games = await loadGames(profile.platform, profile.username, +$('o-count').value, { clocks: false }, (a, b) => say('o-status', T('oLoadingN', { a, b })));
      openGames = games.map((g) => ({ opening: g.opening, color: g.color, result: g.result, timeClass: g.timeClass, mv: globalThis.CXTree.firstMoves(g) })); // mv : premiers coups (arbre)
      const rs = games.map((g) => g.rating).filter(Boolean).sort((a, b) => a - b); openElo = rs.length ? rs[Math.floor(rs.length / 2)] : null;
      await store.set({ chessOpeningsCache: { key: cacheKey(), t: Date.now(), games: openGames, elo: openElo } });
      say('o-status', T('oLoaded', { n: games.length }));
    } catch (e) { say('o-status', e.message, true); }
    btn.disabled = false; renderOpenings();
  });
  ['o-color', 'o-tc'].forEach((id) => $(id).addEventListener('change', renderOpenings));

  /* ================================================================ barre de progression */
  let pg = null;
  const fmtDur = (ms) => { const s = Math.round(ms / 1000); if (s < 10) return T('durLess'); if (s < 60) return T('durS', { n: s }); return T('durM', { m: Math.floor(s / 60), s: String(s % 60).padStart(2, '0') }); };
  function pgStart(title, total) {
    pg = { total, done: 0, base: 0, t0: Date.now(), ticker: setInterval(pgPaint, 1000) };
    $('progress').hidden = false; $('pg-title').textContent = title; $('pg-cancel').disabled = false; $('a-error').hidden = true; $('a-result').innerHTML = ''; pgPaint();
  }
  function pgPaint() {
    if (!pg) return;
    $('pg-count').textContent = T('pgCount', { a: pg.done, b: pg.total });
    $('pg-fill').style.width = (pg.total ? 100 * pg.done / pg.total : 0) + '%';
    if (pg.done >= pg.total) $('pg-eta').textContent = T('pgDone');
    else if (pg.done - pg.base < 1) $('pg-eta').textContent = T('pgEst');
    else $('pg-eta').textContent = T('pgLeft', { t: fmtDur((Date.now() - pg.t0) / (pg.done - pg.base) * (pg.total - pg.done)) });
  }
  const pgStep = (t) => { $('pg-step').textContent = t || ''; };
  const pgTick = (fast) => { pg.done++; if (fast) pg.base++; pgPaint(); }; // une partie déjà à jour ne compte pas dans l'estimation du temps
  function pgStop() { if (pg) { clearInterval(pg.ticker); pgPaint(); } }
  $('pg-cancel').addEventListener('click', () => { if (running) { running.cancelled = true; $('pg-cancel').disabled = true; pgStep(T('stCancel')); } });
  const showError = (m) => { $('a-error').textContent = m; $('a-error').hidden = false; };
  const cancelled = () => !!(running && running.cancelled);

  /* ================================================================ analyse de parties : met l'historique à jour
     Une partie déjà dans l'historique est reprise telle quelle si elle a été analysée au moins aussi profond ; sinon elle est refaite
     à la profondeur demandée (même clé : son nom et son dossier sont gardés). Même calcul que la revue (shared/engine.js) : pour chaque
     position, les 2 meilleurs coups et le coup joué dans la même recherche ; puis les coups qui comptent, 4 coups plus profond. */
  const LIB = CX.Lib;
  /* vitesse de ta machine : secondes par position (tous les moteurs ensemble, vérification comprise), mesurée à chaque mise à jour.
     Avant la première mesure : valeurs relevées sur 16 cœurs (6 moteurs), ramenées au nombre de moteurs de cette machine. */
  const SPEED0 = { 10: 0.21, 12: 0.36, 14: 0.6, 16: 1, 18: 1.75 };
  async function speedOf(D) { const s = (await store.get(['cxSpeed'])).cxSpeed || {}; return s[D] || (SPEED0[D] || 0.6) * 6 / CX.workerCount(); }
  const planOf = (games, D) => UP.planOf(games, D);
  async function updateHistory(n, D, pre) {
    pgStart(T('upProg', { n, d: D }), n); pgStep(T('stFetch'));
    let games = pre || await loadAllGames(n, { tc: tcFilter() }, (a, b) => pgStep(T('stFetchN', { a, b })));
    if (!games.length) throw new Error(T('eNoGames'));
    games = games.slice(0, n * accounts().length); pg.total = games.length; pgPaint(); // n par compte
    let gi = 0, gop = '';
    const out = await UP.run(games, D, { pool: CX.EnginePool(), superOn: superOn(), cancelled,
      onGame: (i, b, g) => { gi = i; gop = g.opening || T('unkOpening'); pgStep(T('stGame', { a: i + 1, b, o: gop })); },
      step: (k, p, q, d) => pgStep(k === 'stEngine' ? T('stEngine') : T(k, { a: gi + 1, b: games.length, o: gop, p, q, d })),
      tick: (fast) => pgTick(fast) });
    await UP.keepSpeed(store, D, out.engMs / 1000, out.positions);
    return out;
  }
  function renderUpdate(out, D, stopped) {
    const pill = (k, n, cls) => (n ? `<span class="upill ${cls}">${esc(T(k, { n }))}</span>` : '');
    $('a-result').innerHTML = `<div class="card updone"><h2>${esc(stopped ? T('upPartial') : T('upDone'))} <span class="tag">${esc(T('upProg', { n: out.total, d: D }))}</span></h2>
      <div class="upills">${pill('upAdded', out.added, 'add')}${pill('upRedone', out.redone, 'redo')}${pill('upKept', out.kept, 'kept')}${pill('upSkipped', out.skipped, 'skip')}</div>
      <div class="row"><button data-go="revues">${esc(T('upToHist'))}</button><button class="primary" data-go="prog">${esc(T('upToProg'))}</button></div></div>`;
    $('a-result').onclick = (e) => {
      const b = e.target.closest('[data-go]'); if (!b) return;
      if (b.dataset.go === 'prog') { const t = tcFilter(); globalThis.CXProg.preset({ n: Math.max(10, out.added + out.redone + out.kept), tc: t || [] }); }
      showTab(b.dataset.go);
    };
  }
  /* ---------------- aperçu : ce que la mise à jour va faire, avant de la lancer (la liste des parties est gardée 3 min) */
  const nGames = () => Math.max(1, Math.min(5000, Math.round(+$('a-n').value) || 20)), depthWanted = () => +$('a-depth').value || reviewDepth();
  const pvKey = (n) => [accounts().map((a) => a.id).join(','), n, (tcFilter() || []).join(',')].join('|');
  let pv = { key: '', at: 0, games: null }, pvT = 0, pvTok = 0;
  const pvFresh = (n) => pv.games && pv.key === pvKey(n) && Date.now() - pv.at < 180000;
  const fmtLong = (s) => (s < 45 ? T('pvSec') : s < 3600 ? T('pvMin', { m: Math.max(1, Math.round(s / 60)) }) : T('pvHour', { h: Math.floor(s / 3600), m: String(Math.round((s % 3600) / 60)).padStart(2, '0') }));
  function schedulePreview() { clearTimeout(pvT); pvT = setTimeout(preview, 600); }
  async function preview() {
    const box = $('a-preview'); if (!box || running) return;
    if (!profile.username) { box.innerHTML = ''; return; }
    const tok = ++pvTok, n = nGames(), D = depthWanted();
    box.innerHTML = `<span class="muted">🔎 ${esc(T('pvLoading'))}</span>`;
    try {
      if (!pvFresh(n)) { const games = await loadAllGames(n, { tc: tcFilter() }); if (tok !== pvTok) return; pv = { key: pvKey(n), at: Date.now(), games: games.slice(0, n * accounts().length) }; }
      const p = await planOf(pv.games, D), secs = p.positions * await speedOf(D); if (tok !== pvTok) return;
      const t = tcFilter(), what = T('pvWhat', { n: p.total, c: t ? t.map((k) => T(k)).join(' · ') : T('pvAllTc') });
      const pill = (k, v, cls, extra) => (v ? `<span class="upill ${cls}">${esc(T(k, Object.assign({ n: v }, extra)))}</span>` : '');
      const from = p.from.length ? Math.min(...p.from) : 0;
      box.innerHTML = `<div class="pvline"><b>🔎 ${esc(what)}</b>${p.positions ? `<span class="muted">⏱ ${esc(secs < 45 ? T('pvSec') : T('pvTime', { t: fmtLong(secs) }))}</span>` : ''}</div>`
        + (p.positions ? `<div class="upills">${pill('pvKept', p.kept, 'kept')}${pill('pvAdded', p.added, 'add')}${pill('pvRedo', p.redo, 'redo', { a: from, d: D })}${pill('upSkipped', p.skipped, 'skip')}</div>`
          : `<p class="good">✓ ${esc(T('pvNothing', { d: D }))}</p>`);
      box.dataset.n = String(p.positions);
    } catch (e) { if (tok === pvTok) box.innerHTML = `<span class="muted">${esc(e.message || String(e))}</span>`; }
  }
  ['a-n', 'a-depth'].forEach((id) => $(id).addEventListener(id === 'a-n' ? 'input' : 'change', schedulePreview));
  async function start() {
    if (running || !needUser()) return;
    running = { cancelled: false };
    const btn = $('a-go'); btn.disabled = true;
    const n = nGames(), D = depthWanted();
    try {
      const out = await updateHistory(n, D, pvFresh(n) ? pv.games : null);
      pgStop(); pgStep(cancelled() ? T('stCancelled') : '');
      if (!out.added && !out.redone && !out.kept) showError(T('eNone')); else renderUpdate(out, D, cancelled());
      if (globalThis.CXRevues) globalThis.CXRevues.refresh();
    } catch (e) { pgStop(); showError(e.message || String(e)); }
    running = null; btn.disabled = false; preview();
  }
  $('a-go').addEventListener('click', start);

  /* ================================================================ analyse automatique (service worker + document hors écran offscreen/)
     réglage cxAuto = { on, mode: 'play' | 'idle' } ; état cxAutoState (écrit par le service worker) */
  A.extend({
    auTitle: { fr: '🤖 Analyse automatique de tes nouvelles parties', en: '🤖 Automatic analysis of your new games' },
    auOn: { fr: 'Analyser automatiquement mes parties terminées', en: 'Automatically analyse my finished games' },
    auModePlay: { fr: 'dès que je ne joue pas', en: 'as soon as I am not playing' }, auModeIdle: { fr: 'seulement quand l\'ordinateur est inactif', en: 'only when the computer is idle' },
    auNow: { fr: '▶ Vérifier maintenant', en: '▶ Check now' }, auStop: { fr: '■ Arrêter', en: '■ Stop' },
    auHint: { fr: 'Tes {n} dernières parties des cadences cochées ci-dessus, sur ta machine, à la profondeur {d} : celles qui ne sont pas encore dans l\'historique sont analysées et rangées, puis tes positions du jour, tes sorties du livre et l\'icône sont mises à jour. Un seul moteur (la moitié des cœurs quand l\'ordinateur est inactif), une vérification au plus toutes les 5 minutes, et une minute après chaque partie. Jamais pendant une partie en cours dans ce navigateur : le moteur s\'arrête dès qu\'une partie commence.', en: 'Your last {n} games of the time controls ticked above, on your machine, at depth {d}: those not yet in the history are analysed and filed, then your positions of the day, book exits and the icon are updated. A single engine (half the cores when the computer is idle), at most one check every 5 minutes, and one a minute after each game. Never during a game in progress in this browser: the engine stops as soon as a game starts.' },
    auNever: { fr: 'Pas encore de vérification.', en: 'No check yet.' }, auRunning: { fr: '⏳ Analyse en cours (commencée {t})…', en: '⏳ Analysing (started {t})…' },
    auLast: { fr: 'Dernière vérification : {t} · {a}', en: 'Last check: {t} · {a}' },
    auAdded: { fr: '{n} nouvelle(s) partie(s) analysée(s)', en: '{n} new game(s) analysed' }, auNone: { fr: 'rien de nouveau', en: 'nothing new' },
    auTotal: { fr: '{n} en tout', en: '{n} in total' }, auStopped: { fr: 'arrêtée : une partie a commencé', en: 'stopped: a game started' },
    auStoppedUser: { fr: 'arrêtée', en: 'stopped' }, auErr: { fr: 'erreur : {m}', en: 'error: {m}' }, auNoUser: { fr: 'renseigne ton pseudo en haut de la page', en: 'enter your username at the top of the page' },
    auWhy_live: { fr: 'Une partie est en cours : l\'analyse attendra la fin.', en: 'A game is in progress: the analysis will wait for the end.' },
    auWhy_running: { fr: 'Déjà en cours.', en: 'Already running.' }, auWhy_nouser: { fr: 'Renseigne d\'abord ton pseudo en haut de la page.', en: 'Enter your username at the top of the page first.' },
    auNowT: { fr: 'à l\'instant', en: 'just now' }, auMin: { fr: 'il y a {n} min', en: '{n} min ago' }, auHour: { fr: 'il y a {n} h', en: '{n} h ago' }
  });
  const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? T('auNowT') : s < 3600 ? T('auMin', { n: Math.round(s / 60) }) : s < 86400 ? T('auHour', { n: Math.round(s / 3600) }) : new Date(t).toLocaleString(A.getLang()); };
  let autoWas = null;
  async function renderAuto(why) {
    const box = $('auto-card'); if (!box) return;
    const r = await store.get(['cxAuto', 'cxAutoState']), cfg = Object.assign({ on: false, mode: 'play' }, r.cxAuto), s = r.cxAutoState || {};
    let stat;
    if (s.running) stat = T('auRunning', { t: ago(s.at) });
    else if (!s.done) stat = T('auNever');
    else {
      // erreur « clé:valeur » (eNotFound, eHttp:500…) : le message de la page, traduit
      const ek = String(s.error || '').split(':'), err = T(ek[0], { m: ek.slice(1).join(':') });
      const a = s.error ? (s.error === 'nouser' ? T('auNoUser') : T('auErr', { m: err })) : s.stopped === 'live' ? T('auStopped') : s.stopped ? T('auStoppedUser') : s.added ? T('auAdded', { n: s.added }) : T('auNone');
      stat = T('auLast', { t: ago(s.done), a }) + (s.total ? ' · ' + T('auTotal', { n: s.total }) : '');
    }
    box.innerHTML = `<h2>${esc(T('auTitle'))}</h2><div class="row"><label class="check"><input type="checkbox" id="au-on"${cfg.on ? ' checked' : ''}> ${esc(T('auOn'))}</label>`
      + `<select id="au-mode"${cfg.on ? '' : ' disabled'}><option value="play"${cfg.mode !== 'idle' ? ' selected' : ''}>${esc(T('auModePlay'))}</option><option value="idle"${cfg.mode === 'idle' ? ' selected' : ''}>${esc(T('auModeIdle'))}</option></select>`
      + `<div class="grow"></div>${s.running ? `<button id="au-stop">${esc(T('auStop'))}</button>` : `<button id="au-now">${esc(T('auNow'))}</button>`}</div>`
      + `<p class="autost muted" id="au-st">${esc(why ? T('auWhy_' + why) : stat)}</p><p class="hint">${esc(T('auHint', { n: 10, d: depthWanted() }))}</p>`;
    // une analyse automatique vient de finir avec de nouvelles parties : l'historique et l'aperçu les montrent
    if (autoWas && !s.running && s.added && globalThis.CXRevues) { globalThis.CXRevues.refresh(); schedulePreview(); }
    autoWas = !!s.running;
  }
  $('auto-card').addEventListener('change', async (e) => {
    if (e.target.id !== 'au-on' && e.target.id !== 'au-mode') return;
    await store.set({ cxAuto: { on: $('au-on').checked, mode: $('au-mode').value } }); renderAuto();
  });
  $('auto-card').addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'au-now') { t.disabled = true; chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, (r) => { void chrome.runtime.lastError; renderAuto(/^(live|running|nouser)$/.test(r || '') ? r : null); }); }
    if (t.id === 'au-stop') chrome.runtime.sendMessage({ type: 'CX_AUTO_STOP' }, () => { void chrome.runtime.lastError; renderAuto(); });
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c.cxAutoState || c.cxAuto)) renderAuto(); });

  /* ================================================================ carte Elo (pseudo, elo, courbe) : clic = change de cadence */
  async function renderRating(force) {
    const box = $('rating-card'); if (!box) return;
    if (!profile.username) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="rc rc-msg">${esc(T('popLoading'))}</div>`;
    const res = await CXR.get(force);
    box.innerHTML = res && res.data ? CXR.card(res, T('popSwitch') + ' · ' + T('popLast', { n: (res.data.kinds[res.kind].pts || []).length })) : `<div class="rc rc-msg">${esc(T('popUnavail'))}</div>`;
  }
  $('rating-card').addEventListener('click', async (e) => {
    if (!e.target.closest('[data-act=rc-next]')) return;
    const res = await CXR.get(); if (!res || !res.platform) return;
    await store.set({ chessPopupKind: CXR.next(res.platform, res.kind) }); renderRating();
  });
  /* l'entraîneur s'ouvre par-dessus la page : Échap ou un clic à côté le ferme */
  $('trainer').addEventListener('click', (e) => { if (e.target.id === 'trainer') { const c = $('trainer-box').querySelector('[data-t="close"]'); if (c) c.click(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('trainer').hidden) { const c = $('trainer-box').querySelector('[data-t="close"]'); if (c) c.click(); } });
  // #hist : ancien onglet des bilans ; #drill : les positions du jour, #session : la séance du jour (boutons du hub), dans la Progression
  const tabOf = (h) => {
    const t = (h || '').slice(1);
    if (t === 'drill') { globalThis.CXProg.wantDrill(); return 'prog'; }
    if (t === 'session') { globalThis.CXProg.wantSession(); return 'prog'; }
    return t === 'hist' ? 'revues' : t;
  };
  // l'onglet demandé (#revues depuis « Historique » du hub…) s'ouvre d'abord, même si une partie du chargement échoue
  loadAll().catch((e) => console.error('[CTS] profil', e)).then(() => { const t = tabOf(location.hash); showTab(TABS.includes(t) ? t : 'open'); renderRating(); renderAuto(); });
  window.addEventListener('hashchange', () => { const t = tabOf(location.hash); if (TABS.includes(t)) showTab(t); });
})();
