/* Outils annexes (inchangés fonctionnellement) : bouton Chess.com -> analyse Lichess + widget stats adversaire.
   Les deux lisent les réglages en direct : on peut les activer/désactiver sans recharger la page. */
(function () {
  'use strict';
  const CX = (globalThis.CX = globalThis.CX || {});
  const onChessCom = location.hostname.endsWith('chess.com');
  const onLichess = location.hostname.endsWith('lichess.org');
  let getSettings = () => CX.DEFAULT_SETTINGS;

  // =========================================================================
  // 3. MODULE: CHESS.COM -> LICHESS AUTO-ANALYSIS
  // =========================================================================
  function initAutoLichessModule() {
    const lichessOn = () => !!getSettings().features?.autoLichessAnalysis?.enabled;

    const HASH = 'cc-auto-analyse'; 
    const FLIP = 'flip'; 

    // LICHESS SIDE
    if (onLichess) { 
      const gameIdOfPage = () => (/^\/(?:game\/)?([A-Za-z0-9]{8})/.exec(location.pathname) || [])[1]; // lichess.org/game/<id>, ou /<id> pour l'ancienne forme
      // compteur d'analyses demandées (limites de Lichess) : un clic sur « Demander une analyse informatique », une seule fois par partie.
      // Lichess compte 1 pour ta propre partie et 2 pour toute autre (une partie importée depuis chess.com n'a pas de joueur Lichess)
      const lq = getSettings().features?.autoLichessAnalysis?.lichessQuota;
      if (lq && lq.enabled) {
        const countAnalysis = () => {
          const id = gameIdOfPage();
          if (!id || !(typeof chrome !== 'undefined' && chrome.storage)) return;
          const me = ((document.body && document.body.dataset.user) || '').toLowerCase();
          const mine = !!me && [...document.querySelectorAll('.game__meta__players a[href^="/@/"], .ruser a[href^="/@/"]')].some((a) => (a.getAttribute('href').split('/')[2] || '').toLowerCase() === me);
          chrome.storage.local.get(['chessLichessLog'], (r) => {
            const now = Date.now(), log = CX.lichessLogPrune(r.chessLichessLog, now);
            if (log.some((e) => e.id === id)) return;
            log.push({ id, t: now, c: mine ? 1 : 2 });
            chrome.storage.local.set({ chessLichessLog: log });
          });
        };
        document.addEventListener('click', (e) => {
          const t = e.target.closest && e.target.closest('button, a, input[type=submit]');
          if (t && (t.closest('form[action*="request-analysis"]') || /analyse informatique|computer analysis/i.test(t.textContent || ''))) countAnalysis();
        }, true);
      }
      if (!lichessOn() || !location.hash.includes(HASH)) return; 
      const wantBlack = location.hash.includes(FLIP); 

      let aTries = 0; 
      const aTimer = setInterval(() => { 
        aTries++; 
        const form = document.querySelector('form[action*="request-analysis"]');
        if (form) {
          // pas connecté + onglet en arrière-plan : la question « se connecter ? » de Lichess resterait invisible, on prévient la page de revue
          if (form.classList.contains('must-login') && document.hidden) {
            try { chrome.runtime.sendMessage({ type: 'CX_REVIEW_NEED_LOGIN', id: gameIdOfPage() }); } catch (e) { /* contexte invalidé */ }
            return aDone();
          }
          const b = form.querySelector('button, input[type=submit]');
          if (b) b.click(); 
          else if (form.requestSubmit) form.requestSubmit(); 
          else form.submit(); 
          return aDone(); 
        } 
        const btn = [...document.querySelectorAll('button, a')].find((el) => 
          /analyse informatique|computer analysis/i.test(el.textContent || '') 
        ); 
        if (btn) { 
          btn.click(); 
          return aDone(); 
        } 
        if (aTries > 40) clearInterval(aTimer); // le repère reste dans l'adresse : après une vérification Cloudflare, la page se recharge et la demande repart
      }, 500); 

      function aDone() { 
        clearInterval(aTimer); 
        history.replaceState(null, '', location.pathname + location.search); 
      } 

      function flipBoard() { 
        const sels = ['.analyse__controls .flip', 'button.flip', '[data-act="flip"]']; 
        for (const s of sels) { 
          const el = document.querySelector(s); 
          if (el) { el.click(); return; } 
        } 
        document.dispatchEvent(new KeyboardEvent('keydown', { 
          key: 'f', code: 'KeyF', keyCode: 70, which: 70, bubbles: true, 
        })); 
      } 

      let flips = 0; 
      const oTimer = setInterval(() => { 
        const wrap = document.querySelector('.cg-wrap'); 
        if (!wrap) return; 
        const isBlack = wrap.classList.contains('orientation-black'); 
        if (isBlack === wantBlack) { clearInterval(oTimer); return; } 
        if (flips >= 3) { clearInterval(oTimer); return; } 
        flips++; 
        flipBoard(); 
      }, 900); 
      setTimeout(() => clearInterval(oTimer), 25000); 
      return; 
    } 

    if (!onChessCom) return; 

    // CHESS.COM SIDE
    const FR_MAP = { R: 'K', D: 'Q', T: 'R', F: 'B', C: 'N' }; 
    function sanRe(letters) { 
      return new RegExp( 
        '^([' + letters + ']?[a-h]?[1-8]?x?[a-h][1-8](=[' + letters + '])?|O-O(-O)?)[+#]?$' 
      ); 
    } 
    const RE_FR = sanRe('RDTFC'); 
    const RE_EN = sanRe('KQRBN'); 

    function playedBlack() { 
      const board = 
        document.querySelector('wc-chess-board') || 
        document.querySelector('chess-board') || 
        document.querySelector('[class*="board"][class*="flipped"]') || 
        document.querySelector('.board'); 
      return !!board && board.classList.contains('flipped'); 
    } 

    /* tes pseudos chess.com (page Analyse : ton pseudo et tes autres comptes chess.com), pour savoir de quel côté tu étais */
    let MINE = [];
    const takeMine = (p) => { p = p || {}; MINE = [p.platform !== 'lichess' ? p.username : ''].concat((p.accounts || []).filter((a) => a && a.platform !== 'lichess').map((a) => a.username)).filter(Boolean).map((x) => String(x).trim().toLowerCase()); };
    try {
      chrome.storage.local.get('chessAnalysisProfile', (r) => takeMine(r && r.chessAnalysisProfile));
      chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.chessAnalysisProfile) takeMine(c.chessAnalysisProfile.newValue); });
    } catch (e) { /* hors extension */ }
    CX.myNames = () => MINE.slice();
    /* ta couleur sur la page d'une partie : celle de la barre qui porte ton pseudo (l'échiquier peut être retourné), sinon celle du bas */
    function iPlayBlack() {
      const flipped = playedBlack();
      const bars = [...document.querySelectorAll('.player-tagline')].filter((b) => b.getBoundingClientRect().width > 0).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      if (bars.length >= 2 && MINE.length) {
        const nm = (b) => ((b.querySelector('.cc-user-username-component') || {}).textContent || '').trim().toLowerCase();
        if (MINE.includes(nm(bars[bars.length - 1]))) return flipped; // tu es en bas : la couleur du bas
        if (MINE.includes(nm(bars[0]))) return !flipped; // tu es en haut : l'autre couleur
      }
      return flipped;
    }
    CX.iPlayBlack = iPlayBlack;

    const SELECTORS = [ 
      '.main-line-ply .node-highlight-content', 
      '.node-highlight-content', 
      '.main-line-ply', 
      '[data-ply] .node-highlight-content', 
      'wc-move-list .node', 
      'wc-simple-move-list .node', 
      '.node', 
    ]; 

    function cleanText(el) { 
      let txt = el.textContent.trim().replace(/\s+/g, ''); 
      const fig = el.querySelector && el.querySelector('[data-figurine]'); 
      if (fig) { 
        const p = fig.getAttribute('data-figurine'); 
        if (p && !txt.startsWith(p)) txt = p + txt; 
      } 
      return txt.replace(/^\d+\.+/, ''); 
    } 

    function detectAndGetMoves() { 
      for (const sel of SELECTORS) { 
        const els = [...document.querySelectorAll(sel)]; 
        if (!els.length) continue; 
        const texts = els.map(cleanText); 
        const fr = texts.filter((t) => RE_FR.test(t)); 
        const en = texts.filter((t) => RE_EN.test(t)); 
        const useFr = fr.length > en.length; 
        const moves = useFr ? fr : en; 
        if (moves.length >= 2 && moves.length >= els.length * 0.6) { 
          return { moves, fr: useFr }; 
        } 
      } 
      return { moves: [], fr: false }; 
    } 

    function buildPgn() { 
      const { moves, fr } = detectAndGetMoves(); 
      if (!moves.length) return null; 
      const conv = fr 
        ? moves.map((m) => m.replace(/[RDTFC]/g, (c) => FR_MAP[c] || c)) 
        : moves; 
      let pgn = ''; 
      for (let i = 0; i < conv.length; i++) { 
        if (i % 2 === 0) pgn += i / 2 + 1 + '. '; 
        pgn += conv[i] + ' '; 
      } 
      return pgn.trim(); 
    } 
    CX.buildPgn = buildPgn; // exposé pour le bouton « copier le PGN » du popup

    /* pseudos et classements affichés autour de l'échiquier, pour la page de revue */
    function playersOnPage() {
      const bars = [...document.querySelectorAll('.player-tagline')].filter((b) => b.getBoundingClientRect().width > 0).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      if (bars.length < 2) return null;
      const info = (b) => ({ name: ((b.querySelector('.cc-user-username-component') || {}).textContent || '').trim(), rating: +(/\d{3,4}/.exec((b.querySelector('.rating-score-rating, [class*="user-rating"]') || {}).textContent || '') || [0])[0] });
      const top = info(bars[0]), bottom = info(bars[bars.length - 1]);
      return playedBlack() ? { w: top, b: bottom } : { w: bottom, b: top };
    }
    /* adresse de l'ouverture affichée par chess.com (son nom + la fin de la théorie), pour la revue locale */
    const ecoOnPage = () => { const a = document.querySelector('.eco-opening-component a[href*="/openings/"]'); return a ? a.href : ''; };
    /* « live/123 » d'après l'adresse (partie, revue ou analyse chess.com) : sert à retrouver une partie déjà analysée dans « Mes revues » */
    const ccOf = (path) => { const m = /\/(live|daily)\/(\d{4,15})/.exec(path || ''); return m ? m[1] + '/' + m[2] : ''; };
    const doneText = (r) => (r.method === 'saved' ? CXU.tr('✓ revue déjà faite : rouverte') : r.method === 'site' ? CXU.tr('✓ revue de l\'extension') : r.method === 'local' ? CXU.tr('✓ revue locale') : '✓');

    function sendToLichess(pgn, setStatus, done) { 
      setStatus(CXU.tr('envoi…'));
      // le service worker fait tout (import, méthode choisie, onglets). S'il est injoignable, on le dit au lieu d'ouvrir Lichess en silence : ce cas arrive quand l'extension a été rechargée sans recharger cet onglet
      const unreachable = () => { done(); setStatus(CXU.tr("Extension injoignable : recharge-la (chrome://extensions) puis recharge cette page")); };
      try {
        chrome.runtime.sendMessage({ type: 'CX_ANALYZE', pgn, black: iPlayBlack(), players: playersOnPage(), eco: ecoOnPage(), cc: ccOf(location.pathname) }, (r) => {
          if (chrome.runtime.lastError || !r) return unreachable();
          done();
          if (r.error === 'rate') setStatus(CXU.tr('Lichess limite les requêtes : réessaie dans une minute'), true);
          else if (r.error) setStatus(r.error === 'network' ? CXU.tr('erreur réseau') : CXU.tr('Lichess a refusé la partie (HTTP {n})', { n: r.status }), true);
          else setStatus(doneText(r), true);
        });
      } catch (e) { unreachable(); }
    }

    /* ---------- liste de parties chess.com (archive) : un bouton 🔬 par partie, pour lancer la revue sans ouvrir la partie ---------- */
    const monthCache = {};
    const getJ = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
    // l'API publique ne liste que les parties terminées : une partie en cours n'est jamais trouvée (anti-triche)
    async function findGame(url, owner) {
      const arch = (await getJ(`https://api.chess.com/pub/player/${encodeURIComponent(owner.toLowerCase())}/games/archives`)).archives || [];
      for (const m of arch.slice(-24).reverse()) {
        if (!monthCache[m]) monthCache[m] = (await getJ(m)).games || [];
        const g = monthCache[m].find((x) => x.url === url);
        if (g) return g;
      }
      return null;
    }
    /* le propriétaire de la page (l'archive ou le profil de quelqu'un), d'après l'adresse */
    const pageOwner = () => ((/^\/(?:games\/archive|member)\/([\w-]+)/i.exec(location.pathname) || [])[1] || '').toLowerCase();
    /* ton côté dans une partie de l'archive : toi si l'un de tes pseudos y joue, sinon le propriétaire de la page, sinon les Blancs.
       Avant, sans pseudo dans l'adresse, le « propriétaire » était le 1er joueur de la ligne : toujours les Blancs */
    function whoIn(g, owner, mine) {
      const w = String((g.white && g.white.username) || '').toLowerCase(), b = String((g.black && g.black.username) || '').toLowerCase();
      const who = mine.includes(b) ? b : mine.includes(w) ? w : owner && (owner === w || owner === b) ? owner : w;
      return { who, black: !!who && who === b };
    }
    CX.whoIn = whoIn;
    const sansOfPgn = (pgn) => (String(pgn).split(/\r?\n\r?\n/)[1] || '').replace(/\{[^}]*\}/g, ' ').replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, '').trim().split(/\s+/).filter(Boolean);
    function rowButton(row) {
      const link = row.querySelector('a[href*="/game/live/"], a[href*="/game/daily/"]'); if (!link) return;
      const url = new URL(link.getAttribute('href'), location.origin); url.search = ''; url.hash = '';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cx-row-review'; b.textContent = '🔬'; b.title = btnTitle();
      const done = (ok, msg) => { b.textContent = ok ? '✓' : '⚠'; b.title = msg; setTimeout(() => { b.textContent = '🔬'; b.title = btnTitle(); delete b.dataset.busy; }, 4000); };
      b.addEventListener('click', async (e) => {
        e.preventDefault(); e.stopPropagation(); if (b.dataset.busy) return; b.dataset.busy = '1'; b.textContent = '⏳';
        try {
          // la partie se cherche dans l'archive d'un de ses joueurs : toi s'il y joue, le propriétaire de la page, sinon les joueurs de la ligne
          const owner = pageOwner(), names = [...row.querySelectorAll('.cc-user-username-component')].map((x) => x.textContent.trim().toLowerCase()).filter(Boolean);
          const cands = [...new Set(MINE.filter((x) => names.includes(x)).concat([owner], names))].filter(Boolean).slice(0, 3);
          let g = null; for (const o of cands) { g = await findGame(url.href, o).catch(() => null); if (g) break; }
          if (!g || !g.pgn) return done(false, CXU.tr("Partie introuvable (une partie en cours n'est jamais analysée)"));
          const sans = sansOfPgn(g.pgn), pgn = sans.map((s, i) => (i % 2 === 0 ? (i / 2 + 1) + '. ' : '') + s).join(' ');
          const black = whoIn(g, owner, MINE).black;
          // cadence, résultat et date : la revue est rangée et filtrée avec dans l'historique
          const game = { time_class: g.time_class || '', time_control: g.time_control || '', end_time: g.end_time || 0, pgn: g.pgn || '', white: { result: g.white.result || '' }, black: { result: g.black.result || '' } }; // + la pendule (PGN)
          chrome.runtime.sendMessage({ type: 'CX_ANALYZE', pgn, black, players: { w: { name: g.white.username, rating: g.white.rating }, b: { name: g.black.username, rating: g.black.rating } }, eco: g.eco || '', cc: ccOf(url.pathname), game }, (r) => {
            if (chrome.runtime.lastError || !r) return done(false, CXU.tr('Extension injoignable : recharge-la (chrome://extensions) puis recharge cette page'));
            if (r.error) return done(false, r.error === 'rate' ? CXU.tr('Lichess limite les requêtes : réessaie dans une minute') : r.error === 'network' ? CXU.tr('erreur réseau') : CXU.tr('Lichess a refusé la partie (HTTP {n})', { n: r.status }));
            done(true, doneText(r));
          });
        } catch (err) { done(false, CXU.tr('erreur réseau')); }
      });
      (row.querySelector('.game-history-games-actions') || row).prepend(b);
    }
    function syncList() {
      const rows = document.querySelectorAll('.game-history-games-row');
      if (!lichessOn()) { document.querySelectorAll('.cx-row-review').forEach((x) => x.remove()); return; }
      if (!rows.length) return;
      ensureStyle();
      rows.forEach((row) => { if (!row.querySelector('.cx-row-review')) rowButton(row); });
    }

    // ---------- bouton d'analyse chess.com : repérage ----------
    const norm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const HREF_REVIEW = /\/analysis\/game\/|game-report|\/game\/review|tab=review/;
    const sigOf = (el) => el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).trim().replace(/\s+/g, '.');
    // un élément qui ressemble au bouton "Game Review / Analyse" de chess.com (indépendant de la langue grâce à l'URL)
    function isReviewLike(el) {
      if (el.id === 'lichess-analyse-btn' || el.dataset.cxLichess) return 0;
      if (el.dataset.cxAnalysis) return 3; // déjà suivi par nous (peut être caché ou réduit de moitié)
      if (el.closest('#sb, nav, header, footer, [data-cx-lichess]')) return 0;
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.height < 28) return 0;
      const href = el.getAttribute('href') || '';
      const dc = (el.getAttribute('data-cy') || '') + ' ' + (el.getAttribute('data-test') || '') + ' ' + (el.getAttribute('data-tooltip') || '');
      const t = norm(el.textContent);
      if (t.includes('lichess')) return 0;
      // le résumé cliquable de chess.com (« 6 excellents coups, 25 meilleurs coups… ») mène aussi à la revue, mais ce n'est pas un bouton
      if (/tally/i.test(sigOf(el)) || t.length > 30 || /^[\d ]+$/.test(t)) return 0;
      if (HREF_REVIEW.test(href)) return 3;
      if (/review|analysis/i.test(dc)) return 2;
      if (t.length < 30 && /(game review|review|revue|bilan|analys)/.test(t)) return 1;
      return 0;
    }
    window.__cxIsReviewLike = isReviewLike;
    function analysisButtons() {
      return [...document.querySelectorAll('a, button, [role="button"]')]
        .map((el) => ({ el, sc: isReviewLike(el) })).filter((x) => x.sc)
        .map((x) => { const r = x.el.getBoundingClientRect(); x.area = r.width * r.height; x.modal = x.el.closest('[class*="game-over"]') ? 1 : 0; return x; })
        .sort((a, b) => b.sc - a.sc || b.modal - a.modal || b.area - a.area) // d'abord la fenêtre de fin de partie ; une fois fermée, le bouton de la colonne prend le relais
        .map((x) => x.el);
    }

    // le bouton montre ce qu'il va vraiment faire : revue de l'extension (avec Lichess ou 100 % locale) ou Lichess
    const method = () => getSettings().features?.autoLichessAnalysis?.method;
    const isLocal = () => method() === 'local', isReview = () => method() === 'site' || isLocal();
    const btnTitle = () => (isLocal() ? CXU.tr("Ouvrir la revue locale de l'extension") : isReview() ? CXU.tr("Ouvrir la revue de l'extension") : CXU.tr('Analyser sur Lichess'));

    // ---------- quota d'analyses chess.com du jour ----------
    let quotaUsed = 0;
    const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
    function loadQuota() {
      try {
        chrome.storage.local.get(['chessQuota'], (r) => { const q = r.chessQuota; quotaUsed = q && q.date === today() ? q.ids.length : 0; });
      } catch (e) { /* hors extension */ }
    }
    try { chrome.storage.onChanged.addListener((c) => { if (c.chessQuota) loadQuota(); }); } catch (e) { /* ignore */ }
    loadQuota();

    // analyses demandées sur Lichess (journal écrit côté lichess.org)
    let lichessLog = [];
    try {
      chrome.storage.local.get(['chessLichessLog'], (r) => { lichessLog = r.chessLichessLog || []; if (lastCtx) sync(lastCtx); });
      chrome.storage.onChanged.addListener((c) => { if (c.chessLichessLog) { lichessLog = c.chessLichessLog.newValue || []; if (lastCtx) sync(lastCtx); } });
    } catch (e) { /* hors extension */ }
    function lqInfo() {
      const lq = getSettings().features?.autoLichessAnalysis?.lichessQuota;
      if (!lq || !lq.enabled || isLocal()) return null; // revue 100 % locale : Lichess n'est pas utilisé, son compteur n'a rien à faire sur le bouton
      // jour UTC et semaine de 8 jours, comme Lichess ; la semaine compte toujours, même quand on ne l'affiche pas
      const u = CX.lichessUsage(lichessLog, lq), w = lq.weekly || {};
      let level = null;
      if (lq.colorMode === 'levels') level = u.hit ? 'red' : u.day >= lq.orangeAt ? 'orange' : 'green';
      else if (u.hit) level = lq.limitStyle === 'gray' ? 'gray' : 'red';
      let text = lq.showCount ? `${u.day}/${u.cap}` : '';
      if (w.enabled && (!w.onlyNearEnd || u.weekLimit - u.week <= w.nearEnd)) text += (text ? ' · ' : '') + `${CXU.tr('sem.')} ${u.week}/${u.weekLimit}`;
      return { day: u.day, week: u.week, level, text, lq };
    }
    function exhausted() {
      const q = getSettings().features?.autoLichessAnalysis?.quota;
      return !!(q && q.enabled && quotaUsed >= q.perDay);
    }

    // ---------- bouton flottant + clone intégré ----------
    let btnEl = null, statusEl = null, triggerFn = null;
    let applied = { mode: null, cand: null, clone: null, obs: null };

    function addButton() {
      if (btnEl) return;
      if (!document.body) return;

      const status = document.createElement('div');
      status.id = 'lichess-analyse-status';
      Object.assign(status.style, {
        position: 'fixed', bottom: '62px', right: '78px', zIndex: '2147483647',
        padding: '4px 8px', background: 'rgba(0,0,0,.8)', color: '#fff',
        borderRadius: '4px', fontFamily: 'sans-serif', fontSize: '12px',
        whiteSpace: 'nowrap', pointerEvents: 'none', opacity: '0', display: 'none',
        transition: 'opacity .15s'
      });

      let hideTimer;
      function setStatus(text, autoHide) {
        clearTimeout(hideTimer);
        status.textContent = text || '';
        status.style.opacity = text ? '1' : '0';
        status.style.display = text ? 'block' : 'none';
        if (autoHide) hideTimer = setTimeout(() => setStatus(''), 3000);
      }

      const btn = document.createElement('button');
      btn.id = 'lichess-analyse-btn';
      btn.textContent = '♞';
      btn.title = btnTitle();
      Object.assign(btn.style, {
        position: 'fixed', bottom: '50px', right: '20px', zIndex: '2147483647',
        width: '48px', height: '48px', background: '#629924', color: '#fff',
        border: 'none', borderRadius: '50%', cursor: 'pointer', fontSize: '24px',
        lineHeight: '1', display: 'none', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(0,0,0,.4)', transition: 'opacity .15s'
      });

      let busy = false;
      function setBusy(b) { busy = b; btn.style.opacity = b ? '0.5' : '1'; btn.style.cursor = b ? 'default' : 'pointer'; }
      triggerFn = () => {
        if (busy) return;
        const pgn = buildPgn();
        if (!pgn) { setStatus(CXU.tr('aucun coup trouvé'), true); return; }
        setBusy(true);
        sendToLichess(pgn, setStatus, () => setBusy(false));
      };
      btn.addEventListener('click', triggerFn);
      document.body.appendChild(status);
      document.body.appendChild(btn);
      btnEl = btn; statusEl = status;
    }

    /* ---- style : feuille CSS à nous (un reset du style inline par le site ne l'annule pas) ---- */
    function ensureStyle() {
      if (document.getElementById('cx-lichess-style')) return;
      const st = document.createElement('style');
      st.id = 'cx-lichess-style';
      st.textContent = [
        '[data-cx-analysis="replace"]{display:none !important}',
        '[data-cx-lichess="below"]{display:block !important;width:100% !important;box-sizing:border-box !important;margin-top:8px !important;cursor:pointer !important}',
        '[data-cx-col]{display:flex !important;flex-direction:column !important;gap:8px !important}',
        '[data-cx-col]>[data-cx-lichess="below"]{margin-top:0 !important}',
        '@media (prefers-reduced-motion:no-preference){@keyframes cx-in{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}[data-cx-lichess]{animation:cx-in .35s ease both;transition:transform .15s,filter .15s}[data-cx-lichess]:hover{transform:translateY(-1px);filter:brightness(1.08)}}',
        '[data-cx-lq="green"]{background:#5d9948 !important;border-color:#3f6d2f !important;color:#fff !important}',
        '[data-cx-lq="orange"]{background:#e8912d !important;border-color:#a8641a !important;color:#fff !important}',
        '[data-cx-lq="red"]{background:#c0392b !important;border-color:#7f2218 !important;color:#fff !important}',
        '[data-cx-lq="gray"]{filter:grayscale(1) !important;opacity:.55 !important}',
        '[data-cx-lq]:not([data-cx-lq="gray"]) *{background:transparent !important;color:#fff !important}',
        // "côte à côte" : le conteneur du bouton passe en rangée ; tous ses autres enfants gardent leur ligne complète
        '[data-cx-row]{display:flex !important;flex-direction:row !important;flex-wrap:wrap !important;gap:8px !important;align-items:stretch !important;grid-template-columns:none !important}',
        '[data-cx-row]>*{flex:1 1 100% !important}',
        '[data-cx-row]>[data-cx-analysis="beside"],[data-cx-row]>[data-cx-lichess="beside"],[data-cx-wrap]>[data-cx-analysis="beside"],[data-cx-wrap]>[data-cx-lichess="beside"]{flex:1 1 calc(50% - 4px) !important;width:auto !important;max-width:calc(50% - 4px) !important;min-width:0 !important;margin-left:0 !important;margin-right:0 !important;box-sizing:border-box !important;position:static !important;transform:none !important;float:none !important}',
        '[data-cx-wrap]{display:flex !important;flex-direction:row !important;gap:8px !important;width:100% !important;align-items:stretch !important}',
        '[data-cx-analysis="beside"],[data-cx-lichess="beside"]{cursor:pointer !important}',
        '[data-cx-lichess="replace"]{cursor:pointer !important}',
        '[data-cx-lichess][data-cx-hl]{box-shadow:0 0 0 2px #81b64c !important}',
        '[data-cx-quota="red"]{background:#c0392b !important;background-image:none !important;border-color:#7f2218 !important;color:#fff !important;box-shadow:none !important}',
        '[data-cx-quota="red"] *{background:transparent !important;color:#fff !important}',
        '[data-cx-quota="gray"]{filter:grayscale(1) !important;opacity:.5 !important}',
        '.cx-row-review{position:relative;z-index:2;width:30px;height:30px;margin-right:4px;border-radius:8px;border:1px solid #81b64c;background:#262421;color:#fff;font-size:15px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;vertical-align:middle}',
        '.cx-row-review:hover{background:#2f3d24}'
      ].join('\n');
      (document.head || document.documentElement).appendChild(st);
    }

    function setAttr(el, k, v) {
      if (!el) return;
      if (v == null) { if (el.hasAttribute(k)) el.removeAttribute(k); }
      else if (el.getAttribute(k) !== v) el.setAttribute(k, v);
    }

    function makeClone(cand, label) {
      const c = cand.cloneNode(true);
      [c, ...c.querySelectorAll('*')].forEach((e) => { [...e.attributes].forEach((a) => { if (a.name.startsWith('data-cx')) e.removeAttribute(a.name); }); });
      c.removeAttribute('href'); c.removeAttribute('id'); c.removeAttribute('data-cy'); c.removeAttribute('style');
      c.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
      c.querySelectorAll('svg, img, i, [class*="icon"]').forEach((e) => e.remove());
      const leaves = [...c.querySelectorAll('*')].filter((e) => !e.children.length && /\S/.test(e.textContent));
      const leaf = leaves[leaves.length - 1] || c;
      leaves.forEach((e) => { if (e !== leaf) e.remove(); }); // une seule étiquette, jamais de compteur hérité du bouton copié
      leaf.textContent = '♞ ' + label;
      c._cxLeaf = leaf; c._cxBase = label;
      c.title = btnTitle();
      c.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (triggerFn) triggerFn(); }, true);
      return c;
    }

    /* pose / remet tous les attributs (appelé aussi par l'observateur dédié si le site retouche le bouton) */
    function applyAttrs() {
      const { mode, cand, clone } = applied;
      if (!cand) return;
      if (clone && !clone.isConnected && cand.parentNode) {
        if (mode === 'replace') cand.parentNode.insertBefore(clone, cand); else cand.parentNode.insertBefore(clone, cand.nextSibling);
      }
      if (mode === 'beside' && cand.parentElement && !applied.wrap) setAttr(cand.parentElement, 'data-cx-row', '1');
      const cfg = getSettings().features?.autoLichessAnalysis || {};
      const q = cfg.quota || {};
      const used = exhausted();
      const tip = CXU.tr("chess.com : {u}/{p} analyse(s) utilisée(s) aujourd'hui", { u: quotaUsed, p: q.perDay });
      const untouched = mode === 'below'; // en dessous : le bouton de chess.com n'est PAS modifié
      setAttr(cand, 'data-cx-analysis', mode === 'floating' || untouched ? null : mode);
      setAttr(cand, 'data-cx-quota', used && mode !== 'replace' && !untouched ? (q.style === 'gray' ? 'gray' : 'red') : null);
      if (used && mode !== 'replace' && !untouched) cand.title = tip;
      const li = lqInfo();
      if (clone) {
        setAttr(clone, 'data-cx-lichess', mode);
        setAttr(clone, 'data-cx-lq', li && li.level);
        if (clone._cxLeaf) { const t = (isReview() ? '🔬 ' + CXU.tr('Revue') : '♞ ' + clone._cxBase) + (li && li.text ? ' · ' + li.text : ''); if (clone._cxLeaf.textContent !== t) clone._cxLeaf.textContent = t; }
        setAttr(clone, 'data-cx-hl', used ? '1' : null);
        clone.title = used ? btnTitle() + ' — ' + tip : btnTitle();
      }
    }

    function restorePlacement() {
      if (applied.obs) applied.obs.disconnect();
      clearTimeout(applied.verifyT);
      if (applied.wrap) { // on remet le bouton du site à sa place d'origine
        if (applied.cand && applied.wrap.parentNode) applied.wrap.parentNode.insertBefore(applied.cand, applied.wrap);
        applied.wrap.remove();
      }
      if (applied.row) { applied.row.removeAttribute('data-cx-row'); applied.row.removeAttribute('data-cx-col'); }
      if (applied.clone) applied.clone.remove();
      if (applied.cand) ['data-cx-analysis', 'data-cx-quota'].forEach((k) => applied.cand.removeAttribute(k));
      applied = { mode: null, cand: null, clone: null, obs: null, wrap: null, row: null, verifyT: 0 };
    }

    function track(cand, mode) {
      restorePlacement();
      const clone = mode === 'floating' ? null : makeClone(cand, mode === 'beside' ? 'Lichess' : 'Analyse Lichess');
      applied = { mode, cand, clone, obs: null, wrap: null, row: cand.parentElement, verifyT: 0 };
      applyAttrs();
      // si le site retouche le bouton (style, classe, attributs) ou son parent, on remet notre style tout de suite
      const obs = new MutationObserver(() => { if (!cand.isConnected) { if (lastCtx) sync(lastCtx); return; } applyAttrs(); }); // bouton remplacé par le site : on retrouve le nouveau tout de suite
      obs.observe(cand, { attributes: true, attributeFilter: ['style', 'class', 'data-cx-analysis', 'data-cx-quota'] });
      if (cand.parentNode) obs.observe(cand.parentNode, { childList: true });
      if (cand.parentElement) obs.observe(cand.parentElement, { attributes: true, attributeFilter: ['style', 'class', 'data-cx-row'] });
      applied.obs = obs;
      if (mode === 'beside') applied.verifyT = setTimeout(verifyBeside, 250);
      if (mode === 'below') applied.verifyT = setTimeout(verifyBelow, 250);
    }

    /* "en dessous" : si le site met les boutons côte à côte, on passe SON conteneur en colonne (le bouton lui-même reste intact) */
    function verifyBelow() {
      const { cand, clone, mode } = applied;
      if (mode !== 'below' || !cand || !clone || !cand.isConnected || !clone.isConnected) return;
      const a = cand.getBoundingClientRect(), b = clone.getBoundingClientRect();
      if (b.top >= a.bottom - 4) return;
      if (cand.parentElement) { cand.parentElement.setAttribute('data-cx-col', '1'); applied.row = cand.parentElement; }
    }

    /* contrôle réel de la géométrie : si les deux boutons ne sont pas sur la même ligne (mise en page du site imprévue), on les enveloppe dans un conteneur à nous */
    function verifyBeside() {
      const { cand, clone, mode } = applied;
      if (mode !== 'beside' || !cand || !clone || !cand.isConnected || !clone.isConnected || applied.wrap) return;
      const a = cand.getBoundingClientRect(), b = clone.getBoundingClientRect();
      const sameRow = Math.abs(a.top - b.top) < Math.max(10, a.height * 0.4);
      const rightOf = b.left >= a.right - 2;
      if (sameRow && rightOf) return;
      const wrap = document.createElement('div');
      wrap.setAttribute('data-cx-wrap', '1');
      cand.parentNode.insertBefore(wrap, cand);
      wrap.appendChild(cand); wrap.appendChild(clone);
      if (applied.row) applied.row.removeAttribute('data-cx-row');
      applied.wrap = wrap;
      applyAttrs();
    }

    function showRound(canShow, used, tip) {
      if (!btnEl) return;
      const li = lqInfo();
      const COL = { green: '#5d9948', orange: '#e8912d', red: '#c0392b', gray: '#777' };
      btnEl.style.background = li && li.level ? COL[li.level] : '#629924';
      btnEl.style.opacity = li && li.level === 'gray' ? '.55' : '1';
      if (btnEl.firstChild) btnEl.firstChild.nodeValue = isReview() ? '🔬' : '♞';
      let badge = btnEl.querySelector('#cx-lq-badge');
      if (li && li.text) {
        if (!badge) { badge = document.createElement('span'); badge.id = 'cx-lq-badge'; badge.style.cssText = 'position:absolute;top:-8px;right:-8px;background:#1b1a18;color:#fff;border:1px solid #81b64c;border-radius:999px;padding:1px 6px;font:700 10px/14px sans-serif;white-space:nowrap'; btnEl.appendChild(badge); }
        badge.textContent = li.text;
      } else if (badge) badge.remove();
      btnEl.style.display = canShow ? 'flex' : 'none';
      btnEl.style.boxShadow = used ? '0 0 0 3px #e74c3c, 0 2px 8px rgba(0,0,0,.4)' : '0 2px 8px rgba(0,0,0,.4)';
      btnEl.title = used ? btnTitle() + ' — ' + tip : btnTitle();
    }

    /* appelé par content.js quand la page change (aucun timer ici) ; ctx.canShow = partie terminée / page de revue */
    let lastCtx = null;
    function sync(ctx) {
      lastCtx = ctx;
      if (!lichessOn() || !ctx.canShow) { restorePlacement(); if (btnEl) btnEl.style.display = 'none'; return; }
      ensureStyle();
      addButton();
      const cfg = getSettings().features?.autoLichessAnalysis || {};
      const mode = cfg.mode || 'floating';
      const q = cfg.quota || {};
      const used = exhausted();
      const tip = CXU.tr("chess.com : {u}/{p} analyse(s) utilisée(s) aujourd'hui", { u: quotaUsed, p: q.perDay });

      // on garde le bouton déjà suivi tant qu'il est dans la page (même caché / réduit) : sinon va-et-vient entre les deux boutons
      let cand = applied.cand && applied.cand.isConnected ? applied.cand : analysisButtons()[0];
      if (!cand) { restorePlacement(); showRound(true, used, tip); return; } // pas de bouton chess.com : le rond prend le relais
      if (applied.cand !== cand || applied.mode !== mode) track(cand, mode); else applyAttrs();
      showRound(mode === 'floating', used, tip); // en mode rond : bouton rond + bouton chess.com éventuellement coloré
    }
    return { sync, syncList };
  }

  // =========================================================================
  // 4. MODULE: OPPONENT STATS WIDGET
  // =========================================================================
  function initOpponentStatsModule() {
    if (!onChessCom) return;

    const POS_KEY = 'chessWidgetPos'; 

    const style = document.createElement('style'); 
    style.innerHTML = ` 
        @media (prefers-reduced-motion: no-preference) { @keyframes cx-w-in { from { opacity: 0; transform: translateX(-16px) scale(.94); } to { opacity: 1; transform: none; } } #custom-chess-widget { animation: cx-w-in .45s cubic-bezier(.2,.8,.3,1) both; } #chess-widget-btn { transition: transform .15s, border-color .15s; } #chess-widget-btn:hover { transform: translateY(-1px) scale(1.05); border-color: #81b64c; } } 
        #custom-chess-widget { 
            position: fixed; top: 70px; left: 20px; z-index: 999999; 
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; 
        } 
        #chess-widget-bar { display: flex; gap: 6px; align-items: center; } 
        #chess-widget-btn { 
            width: 44px; height: 44px; flex-shrink: 0; 
            background-color: #312e2b; border: 2px solid #423f3c; border-radius: 8px; 
            color: #81b64c; font-size: 22px; 
            display: flex; justify-content: center; align-items: center; 
            box-shadow: 0 4px 6px rgba(0,0,0,0.3); cursor: pointer; user-select: none; 
        } 
        #chess-widget-headline { 
            height: 44px; display: flex; align-items: center; padding: 0 12px; 
            background-color: #262421; border: 2px solid #423f3c; border-radius: 8px; 
            color: #81b64c; font-size: 13px; font-weight: bold; white-space: nowrap; 
            box-shadow: 0 4px 6px rgba(0,0,0,0.3); cursor: pointer; user-select: none; 
        } 
        #chess-widget-headline.empty { color: #777; font-weight: normal; } 
        #chess-widget-headline .wr { color: #c3c3c2; margin-left: 4px; } 
        #custom-chess-widget.unlocked #chess-widget-btn { 
            cursor: grab; border-color: #81b64c; box-shadow: 0 0 0 2px rgba(129,182,76,0.45); 
        } 
        #chess-widget-panel { 
            display: none; margin-top: 10px; width: 280px; 
            background-color: #262421; border: 1px solid #423f3c; border-radius: 8px; 
            box-shadow: 0 8px 15px rgba(0,0,0,0.5); padding: 15px; color: #c3c3c2; 
        } 
        #chess-widget-panel-header { 
            display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; 
        } 
        #chess-widget-panel-header span { color: #fff; font-size: 13px; font-weight: bold; } 
        #chess-widget-pin { 
            width: 28px; height: 28px; 
            background-color: #312e2b; border: 1px solid #423f3c; border-radius: 6px; 
            color: #c3c3c2; font-size: 14px; 
            display: flex; justify-content: center; align-items: center; 
            cursor: pointer; user-select: none; 
        } 
        #custom-chess-widget.unlocked #chess-widget-pin { color: #81b64c; border-color: #81b64c; } 
        .player-stat-card { 
            background-color: #312e2b; padding: 10px; border-radius: 6px; border-left: 3px solid #cc6666; 
        } 
        .player-name { 
            font-weight: bold; color: #fff; font-size: 14px; margin-bottom: 8px; 
            border-bottom: 1px solid #423f3c; padding-bottom: 4px; 
            display: flex; align-items: center; flex-wrap: wrap; gap: 4px; 
        } 
        .title-badge { background: #7c2929; color: #fff; font-size: 10px; font-weight: bold; padding: 1px 4px; border-radius: 3px; } 
        .ban-banner { background: #5a1f1f; color: #ff9b9b; font-size: 12px; font-weight: bold; padding: 6px 8px; border-radius: 4px; margin-bottom: 8px; text-align: center; } 
        .stat-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; } 
        .stat-row .muted { opacity: 0.55; font-weight: normal; } 
    `; 
    document.head.appendChild(style); 

    const widgetContainer = document.createElement('div'); 
    widgetContainer.id = 'custom-chess-widget'; 

    const bar = document.createElement('div'); 
    bar.id = 'chess-widget-bar'; 

    const toggleBtn = document.createElement('button'); 
    toggleBtn.id = 'chess-widget-btn'; 
    toggleBtn.innerHTML = '📊'; 

    const headline = document.createElement('div'); 
    headline.id = 'chess-widget-headline'; 
    headline.classList.add('empty'); 
    headline.innerHTML = '…'; 

    bar.appendChild(toggleBtn); 
    bar.appendChild(headline); 

    const panel = document.createElement('div'); 
    panel.id = 'chess-widget-panel'; 

    const panelHeader = document.createElement('div'); 
    panelHeader.id = 'chess-widget-panel-header'; 
    const headerTitle = document.createElement('span'); 
    headerTitle.textContent = CXU.tr('Stats adversaire'); 
    const pinBtn = document.createElement('button'); 
    pinBtn.id = 'chess-widget-pin'; 
    pinBtn.innerHTML = '📌'; 
    pinBtn.title = CXU.tr('Cliquer pour déplacer le widget'); 
    panelHeader.appendChild(headerTitle); 
    panelHeader.appendChild(pinBtn); 

    const contentDiv = document.createElement('div'); 
    panel.appendChild(panelHeader); 
    panel.appendChild(contentDiv); 

    widgetContainer.appendChild(bar); 
    widgetContainer.appendChild(panel); 
    document.body.appendChild(widgetContainer); 

    function extractUsername(el) { 
        if (!el) return null; 
        const href = el.getAttribute && el.getAttribute('href'); 
        if (href && href.includes('/member/')) return href.split('/member/')[1].split(/[/?#]/)[0].toLowerCase(); 
        const data = el.getAttribute && el.getAttribute('data-username');
        if (data) return data.trim().toLowerCase();
        const txt = (el.textContent || '').trim();
        return /^[A-Za-z0-9_-]{2,30}$/.test(txt) ? txt.toLowerCase() : null; // un pseudo chess.com : jamais de HTML dans le widget
    } 

    function findUsernameEl(zone) { 
        // le premier élément qui donne vraiment un pseudo : pas le bloc entier (trop large, le widget se placerait loin du nom)
        return [...zone.querySelectorAll('a[href*="/member/"], [data-username], [class*="username"], [class*="tagline"]')].find((el) => extractUsername(el)) || null; 
    } 

    function getOpponentEl() { 
        const zones = ['.player-top', '.board-layout-top', '.board-layout-player-top', 
                       '.player-component.player-top', '[class*="player-top"]']; 
        for (const z of zones) { 
            const zone = document.querySelector(z); 
            if (zone) { const el = findUsernameEl(zone); if (el) return el; } 
        } 
        const candidates = [...document.querySelectorAll( 
            'a[href*="/member/"], [data-username], [class*="username"], [class*="tagline"]' 
        )].filter(el => extractUsername(el) && 
            !el.closest('header, nav, [class*="nav-"], [class*="header-"], [class*="sidebar"]')); 
        candidates.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top); 
        return candidates[0] || null; 
    } 

    function applyPos(left, top) { 
        const w = widgetContainer.offsetWidth || 90, h = widgetContainer.offsetHeight || 44; 
        left = Math.max(0, Math.min(left, window.innerWidth - w)); 
        top = Math.max(0, Math.min(top, window.innerHeight - h)); 
        widgetContainer.style.left = left + 'px'; 
        widgetContainer.style.top = top + 'px'; 
    } 

    function placeBesideOpponent() { 
        const el = getOpponentEl(); 
        if (el) { const r = el.getBoundingClientRect(); applyPos(r.right + 12, r.top - 6); return true; } 
        return false; 
    } 

    function loadSavedPos() { 
        const saved = localStorage.getItem(POS_KEY); 
        if (!saved) return false; 
        try { const { left, top } = JSON.parse(saved); applyPos(left, top); return true; } catch (e) { return false; } 
    } 

    function savePos() { 
        localStorage.setItem(POS_KEY, JSON.stringify({ 
            left: parseInt(widgetContainer.style.left, 10) || 20, 
            top: parseInt(widgetContainer.style.top, 10) || 70 
        })); 
    } 

    function initPosition(attempt = 0) { 
        if (loadSavedPos()) return; 
        if (placeBesideOpponent()) return; 
        if (attempt < 20) setTimeout(() => initPosition(attempt + 1), 500); 
        else applyPos(20, 70); 
    } 

    window.addEventListener('resize', () => applyPos( 
        parseInt(widgetContainer.style.left, 10) || 20, parseInt(widgetContainer.style.top, 10) || 70)); 

    let unlocked = false, isDragging = false, moved = false, offsetX = 0, offsetY = 0; 
    pinBtn.addEventListener('click', (e) => { 
        e.stopPropagation(); 
        unlocked = !unlocked; 
        widgetContainer.classList.toggle('unlocked', unlocked); 
        pinBtn.innerHTML = unlocked ? '✋' : '📌'; 
        pinBtn.title = unlocked ? CXU.tr('Cliquer pour fixer la position') : CXU.tr('Cliquer pour déplacer le widget'); 
        if (!unlocked) savePos(); 
    }); 

    toggleBtn.addEventListener('mousedown', (e) => { 
        if (!unlocked) return; 
        isDragging = true; moved = false; 
        const r = widgetContainer.getBoundingClientRect(); 
        offsetX = e.clientX - r.left; offsetY = e.clientY - r.top; 
        e.preventDefault(); 
    }); 

    document.addEventListener('mousemove', (e) => { 
        if (!isDragging) return; 
        moved = true; applyPos(e.clientX - offsetX, e.clientY - offsetY); 
    }); 

    document.addEventListener('mouseup', () => { if (isDragging) { isDragging = false; savePos(); } }); 

    function flagEmoji(code) { 
        if (!code || code.length !== 2) return ''; 
        return code.toUpperCase().replace(/./g, c => String.fromCodePoint(127397 + c.charCodeAt(0))); 
    } 

    function statusLabel(s) { 
        if (!s) return null; 
        if (s.startsWith('closed:fair_play') || s.startsWith('closed:abuse')) return { txt: CXU.tr('⛔ Compte fermé (fair play)'), ban: true }; 
        if (s.startsWith('closed')) return { txt: CXU.tr('🚫 Compte fermé'), ban: true }; 
        if (['premium', 'gold', 'platinum', 'diamond'].includes(s)) return { txt: '⭐ Premium', ban: false }; 
        if (s === 'staff') return { txt: '🛠️ Staff Chess.com', ban: false }; 
        if (s === 'mod') return { txt: CXU.tr('🛡️ Modérateur'), ban: false }; 
        return null; 
    } 

    function relTime(ts) { 
        if (!ts) return null; 
        const d = Date.now() / 1000 - ts; 
        if (d < 180) return CXU.tr('en ligne'); 
        if (d < 3600) return CXU.tr('il y a {n} min', { n: Math.round(d / 60) }); 
        if (d < 86400) return CXU.tr('il y a {n} h', { n: Math.round(d / 3600) }); 
        return CXU.tr('il y a {n} j', { n: Math.round(d / 86400) }); 
    } 

    function row(label, value) { return `<div class="stat-row"><span>${label}</span><strong>${value}</strong></div>`; } 

    async function fetchStats(username) { 
        try { 
            const [profRes, statsRes] = await Promise.all([ 
                fetch(`https://api.chess.com/pub/player/${username}`), 
                fetch(`https://api.chess.com/pub/player/${username}/stats`) 
            ]); 
            const profile = await profRes.json(); 
            if (!profRes.ok || profile.code === 0 || profile.title === 'BOT') return { bot: true }; // les bots n'ont pas de profil joueur
            const data = await statsRes.json(); 

            let w = 0, l = 0, d = 0, eloMax = 0; 
            for (const f of [data.chess_rapid, data.chess_blitz, data.chess_bullet]) { 
                if (!f) continue; 
                if (f.record) { w += f.record.win || 0; l += f.record.loss || 0; d += f.record.draw || 0; } 
                if (f.best?.rating) eloMax = Math.max(eloMax, f.best.rating); 
            } 
            const totalGames = w + l + d; 
            const winrate = totalGames > 0 ? Math.round((w / totalGames) * 100) + '%' : 'N/A'; 
            if (!eloMax) eloMax = data.chess_rapid?.last?.rating || data.chess_blitz?.last?.rating || 0; 

            const countryCode = profile.country ? profile.country.split('/').pop() : ''; 

            return { 
                title: profile.title || '', streamer: !!profile.is_streamer, 
                flag: flagEmoji(countryCode), countryCode, 
                status: profile.status || '', league: profile.league || '', 
                followers: profile.followers ?? null, lastOnline: profile.last_online || null, 
                joinedYear: profile.joined ? new Date(profile.joined * 1000).getFullYear() : null, 
                rapid: data.chess_rapid?.last?.rating || CXU.tr('Non classé'), rapidBest: data.chess_rapid?.best?.rating || null, 
                blitz: data.chess_blitz?.last?.rating || CXU.tr('Non classé'), blitzBest: data.chess_blitz?.best?.rating || null, 
                bullet: data.chess_bullet?.last?.rating || null, 
                daily: data.chess_daily?.last?.rating || null, 
                tactics: data.tactics?.highest?.rating || 'N/A', 
                puzzleRush: data.puzzle_rush?.best?.score || null, 
                eloMax, winrate, totalGames, rec: { w, l, d } 
            }; 
        } catch (e) { return null; } 
    } 

    function renderCard(username, s) { 
        const titleBadge = s.title ? `<span class="title-badge">${s.title}</span>` : ''; 
        const streamer = s.streamer ? '🔴' : ''; 
        const st = statusLabel(s.status); 
        const banner = (st && st.ban) ? `<div class="ban-banner">${st.txt}</div>` : ''; 
        const online = relTime(s.lastOnline); 
        const age = s.joinedYear ? `${s.joinedYear} <span class="muted">${CXU.tr('({n} ans)', { n: new Date().getFullYear() - s.joinedYear })}</span>` : CXU.tr('Inconnu'); 

        let rows = ''; 
        rows += row(CXU.tr('Membre depuis'), age); 
        if (s.countryCode) rows += row(CXU.tr('Pays'), `${s.flag} ${s.countryCode}`); 
        rows += row(CXU.tr('Rapide'), `${s.rapid}${s.rapidBest ? ` <span class="muted">(max ${s.rapidBest})</span>` : ''}`); 
        rows += row('Blitz', `${s.blitz}${s.blitzBest ? ` <span class="muted">(max ${s.blitzBest})</span>` : ''}`); 
        if (s.bullet) rows += row('Bullet', s.bullet); 
        if (s.daily) rows += row('Daily', s.daily); 
        rows += row(CXU.tr('Tactiques'), s.tactics); 
        if (s.puzzleRush) rows += row('Puzzle Rush', s.puzzleRush); 
        if (s.totalGames > 0) { 
            rows += row(CXU.tr('Bilan'), `<span style="color:#81b64c">${CXU.tr('{n}V', { n: s.rec.w })}</span> / <span style="color:#cc6666">${CXU.tr('{n}D', { n: s.rec.l })}</span> / ${CXU.tr('{n}N', { n: s.rec.d })}`); 
            rows += row('Winrate', s.winrate); 
            rows += row(CXU.tr('Parties'), s.totalGames.toLocaleString(CXU.lang === 'fr' ? 'fr-FR' : 'en-US')); 
        } 
        if (s.league) rows += row('League', s.league); 
        if (s.followers != null) rows += row('Followers', s.followers.toLocaleString(CXU.lang === 'fr' ? 'fr-FR' : 'en-US')); 
        if (st && !st.ban) rows += row(CXU.tr('Statut'), st.txt); 
        if (online) rows += row(CXU.tr('Vu'), online); 

        return `<div class="player-stat-card"> 
            <div class="player-name">${streamer} ${titleBadge} ${username}</div> 
            ${banner}${rows} 
        </div>`; 
    } 

    let currentUsername = null, currentStats = null, fetching = false; 

    function setHeadline(s) { 
        if (s) { 
            headline.classList.remove('empty'); 
            headline.innerHTML = `🏆 ${s.eloMax || '?'} <span class="wr">· ${s.winrate} WR</span>`; 
        } else { 
            headline.classList.add('empty'); 
            headline.innerHTML = '…'; 
        } 
    } 

    async function refresh() { 
        if (fetching) return; 
        const el = getOpponentEl(); 
        const u = el ? extractUsername(el) : null; 
        if (!u) { currentUsername = null; currentStats = null; setHeadline(null); updateVis(); return; } 
        if (botUsers.has(u)) { currentUsername = null; updateVis(); return; } 
        if (u === currentUsername && currentStats) return; 
        fetching = true; 
        currentUsername = u; updateVis(); 
        const s = await fetchStats(u); 
        fetching = false; 
        if (s && s.bot) { botUsers.add(u); currentUsername = null; currentStats = null; updateVis(); return; } 
        currentStats = s; 
        setHeadline(s); 
        if (panel.style.display === 'block') { 
            contentDiv.innerHTML = s ? renderCard(u, s) : CXU.tr('Erreur de récupération.'); 
        } 
    } 
    widgetContainer.style.display = 'none';
    let positioned = false, wantVisible = false;
    const botUsers = new Set();
    const botPage = () => /^\/(play|game)\/computer/.test(location.pathname); // parties contre un bot : jamais de widget
    // visible seulement si on est sur une partie / une revue ET qu'un adversaire est détecté (pas de widget vide sur le lobby)
    const updateVis = () => { widgetContainer.style.display = wantVisible && currentUsername ? '' : 'none'; };
    /* appelé par content.js (aucun timer) : chaque page de partie (en cours ou finie) et de revue, si l'option est cochée */
    function sync(ctx) {
      wantVisible = !!(getSettings().features?.opponentStatsWidget?.enabled && ctx.canShowWidget && !botPage());
      if (!wantVisible) { updateVis(); return; }
      if (!positioned) { positioned = true; initPosition(); }
      refresh();
      updateVis();
    }

    async function openPanel() { 
        panel.style.display = 'block'; 
        if (currentStats) { contentDiv.innerHTML = renderCard(currentUsername, currentStats); return; } 
        contentDiv.innerHTML = CXU.tr("Recherche de l'adversaire..."); 
        await refresh(); 
        if (currentStats) contentDiv.innerHTML = renderCard(currentUsername, currentStats); 
        else contentDiv.innerHTML = currentUsername ? CXU.tr('Erreur de récupération.') : CXU.tr('Adversaire non trouvé.'); 
    } 

    function togglePanel() { 
        if (moved) { moved = false; return; } 
        if (unlocked) return; 
        if (panel.style.display === 'block') { panel.style.display = 'none'; return; } 
        openPanel(); 
    } 

    toggleBtn.addEventListener('click', togglePanel); 
    headline.addEventListener('click', togglePanel); 
    return { sync };
  }

  CX.initModules = function (settingsGetter) {
    getSettings = settingsGetter;
    const mods = [];
    const go = () => {
      const a = initAutoLichessModule(); if (a) mods.push(a);
      const b = initOpponentStatsModule(); if (b) mods.push(b);
    };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go, { once: true });
    CX.modules = { sync: (ctx) => mods.forEach((m) => m.sync(ctx)), syncList: () => mods.forEach((m) => m.syncList && m.syncList()) };
  };
})();
