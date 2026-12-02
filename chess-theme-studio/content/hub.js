/* Hub affiché directement sur chess.com (option) : liens utiles, résumé du jour, copie du PGN, accès au Studio.
   Dans un Shadow DOM (aucune interférence avec les styles du site). Jamais visible pendant une partie en cours. */
(function () {
  'use strict';
  const CX = (globalThis.CX = globalThis.CX || {});
  const onChessCom = location.hostname.endsWith('chess.com');
  let getSettings = () => CX.DEFAULT_SETTINGS, host = null, shadow = null, open = false, lastSummary = '', lastRating = '', hubUser = '', drill = 0, session = 0, streak = 0;
  /* positions du jour à revoir (écrit par la page Analyse) : celles dont la date est passée + les jamais vues, autant qu'une séance (5 à 20) ;
     la séance du jour y ajoute les sorties du livre à revoir ; la série de jours vient de cxStreak (analyse/drill.js) */
  const DR = () => globalThis.CXDrill;
  const hubKind = {};

  const POS = {
    'top-right': { css: 'top:12px;right:16px', cls: 'tr' }, 'top-left': { css: 'top:12px;left:16px', cls: 'tl' },
    'bottom-right': { css: 'bottom:16px;right:16px', cls: 'br' }, 'bottom-left': { css: 'bottom:16px;left:16px', cls: 'bl' }
  };
  const localDate = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };

  function render() {
    const s = getSettings(), hub = s.features.hub, pos = POS[hub.position] || POS['top-right'];
    host.style.cssText = `position:fixed;z-index:2147483000;${pos.css}`;
    const draw = (summary, rating) => {
      lastSummary = summary || ''; if (rating !== undefined) lastRating = rating; else rating = lastRating;
      const bottom = pos.cls[0] === 'b', right = pos.cls[1] === 'r';
      shadow.innerHTML = `<style>${CX.HUB_CSS}${globalThis.CXR ? CXR.CSS : ''}
        .rc{margin-bottom:8px}.wrap{display:flex;flex-direction:${bottom ? 'column-reverse' : 'column'};align-items:${right ? 'flex-end' : 'flex-start'}}
        .wrap .panel{${bottom ? 'margin-bottom:8px;margin-top:0' : ''}}</style>
        <div class="wrap"><button class="pill" data-act="toggle" title="Hub Chess Theme Studio">♟ Hub</button>
        <div class="panel" ${open ? '' : 'hidden'}>${CX.hubPanelHTML(hub, { summary, rating, pgn: !!s.features.pgnCopy.enabled, user: hubUser, drill, session, streak })}</div></div>`;
      if (open) fit();
    };
    if (!hub.ratingCard) lastRating = '';
    draw('');
    try {
      chrome.storage.local.get(['cxDrillInfo', 'cxOpInfo', 'cxStreak'], (r) => {
        const D = DR(); if (!D || !r) return;
        const now = Date.now(), n = D.todayOf(r.cxDrillInfo, now), se = D.sessionCount(r.cxDrillInfo, r.cxOpInfo, now), sk = D.streakView(r.cxStreak, now).cur;
        if (n !== drill || se !== session || sk !== streak) { drill = n; session = se; streak = sk; draw(lastSummary); }
      });
    } catch (err) { /* contexte invalidé */ }
    if (hub.ratingCard && globalThis.CXR && typeof chrome !== 'undefined' && chrome.runtime) {   // carte Elo (option) : les données viennent du service worker
      const ask = (kind) => { try { chrome.runtime.sendMessage({ type: 'CX_RATING', kind }, (res) => { if (chrome.runtime.lastError || !res || !res.data) return; draw(lastSummary, CXR.card(res, CXU.tr('Cliquer pour changer de cadence'))); }); } catch (err) { /* contexte invalidé */ } };
      ask(); hubKind.ask = ask;
    }
    // résumé du jour (si l'option est cochée)
    if (s.features.sessionTracker.enabled && typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.get(['chessDaily'], (r) => {
        const q = r.chessDaily;
        if (q && q.date === localDate() && q.w + q.l + q.d > 0) draw(CXU.tr("Aujourd'hui : <b style=\"color:#81b64c\">{w}V</b> · {d}N · <b style=\"color:#e07070\">{l}D</b>", { w: q.w, d: q.d, l: q.l }));
      });
    }
  }

  /* le panneau ne défile jamais : s'il dépasse la fenêtre, il passe sur 2 colonnes (deux fois plus large), puis 3 ;
     en tout dernier recours (fenêtre minuscule), il défile */
  function fit() {
    const p = shadow && shadow.querySelector('.panel'); if (!p || p.hidden) return;
    // la hauteur sans transformation (l'animation d'ouverture la réduit un instant) ; la place entre le bouton et le bord de la fenêtre
    const pill = shadow.querySelector('.pill').getBoundingClientRect(), below = !/bottom/.test(host.style.cssText);
    const avail = below ? window.innerHeight - pill.bottom - 16 : pill.top - 16, out = () => p.offsetHeight > avail;
    p.classList.remove('c2', 'c3', 'tall');
    if (out()) p.classList.add('c2');
    if (out()) { p.classList.remove('c2'); p.classList.add('c3'); }
    if (out()) p.classList.add('tall');
  }
  function build() {
    host = document.createElement('div'); host.id = 'cx-hub';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'toggle') { open = !open; render(); }
      else if (act === 'rc-next') { try { chrome.runtime.sendMessage({ type: 'CX_RATING_NEXT' }, () => hubKind.ask && hubKind.ask()); } catch (err) { /* contexte invalidé */ } }
      else if (act === 'analyse') { try { chrome.runtime.sendMessage({ type: 'CX_OPEN_ANALYSE' }); } catch (err) { /* contexte invalidé */ } }
      else if (act === 'tab') { try { chrome.runtime.sendMessage({ type: 'CX_OPEN_TAB', tab: b.dataset.tab }); } catch (err) { /* contexte invalidé */ } } // boutons du bas : un onglet de la page Analyse
      else if (act === 'drill') { try { chrome.runtime.sendMessage({ type: 'CX_OPEN_DRILL' }); } catch (err) { /* contexte invalidé */ } }
      else if (act === 'session') { try { chrome.runtime.sendMessage({ type: 'CX_OPEN_SESSION' }); } catch (err) { /* contexte invalidé */ } }
      else if (act === 'reviews') { try { chrome.runtime.sendMessage({ type: 'CX_OPEN_REVIEWS' }); } catch (err) { /* contexte invalidé */ } }
      else if (act === 'studio') { try { chrome.runtime.sendMessage({ type: 'CX_OPEN_OPTIONS' }); } catch (err) { /* contexte invalidé */ } }
      else if (act === 'pgn') {
        const r = CX.getPgnResult ? CX.getPgnResult() : { ok: false, reason: CXU.tr('indisponible') };
        const old = b.textContent;
        if (r.ok) { try { await navigator.clipboard.writeText(r.pgn); b.textContent = CXU.tr('✓ copié'); } catch (err) { b.textContent = CXU.tr('✗ copie refusée'); } }
        else b.textContent = '🔒 ' + r.reason;
        setTimeout(() => { b.textContent = old; }, 2200);
      }
    });
    // un clic en dehors referme le panneau
    document.addEventListener('click', (e) => { if (open && !e.composedPath().includes(host)) { open = false; render(); } }, true);
    document.body.appendChild(host);
    window.addEventListener('resize', () => { if (open) fit(); });
    render();
  }

  CX.hub = {
    init(getter) {
      getSettings = getter;
      // pseudo chess.com (page Analyse) pour les liens « à ton nom »
      try {
        const take = (p) => { hubUser = (p && p.platform !== 'lichess' && p.username) || ''; if (host && host.style.display !== 'none') render(); };
        chrome.storage.local.get('chessAnalysisProfile', (r) => take(r.chessAnalysisProfile));
        chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.chessAnalysisProfile) take(c.chessAnalysisProfile.newValue); });
      } catch (e) { /* hors extension */ }
    },
    /* ctx.visible : false pendant une partie en cours */
    sync(ctx) {
      const on = onChessCom && getSettings().features.hub.enabled && ctx.visible && document.body;
      if (!on) { if (host) host.style.display = 'none'; return; }
      if (!host) build(); else if (host.style.display === 'none') { host.style.display = ''; render(); }
    }
  };
})();
