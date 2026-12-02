/* Chargé UNE fois au chargement de la page. Les réglages sont lus une seule fois : pour appliquer un changement, recharger la page.
   Aucun setInterval : un seul observateur de DOM, limité à un passage toutes les ~0,7 s, qui s'endort (sortie immédiate) hors des pages de jeu. */
(function () {
  'use strict';
  const CX = globalThis.CX;
  let settings = CX.migrate(null);
  const onChessCom = location.hostname.endsWith('chess.com');
  const onLichess = location.hostname.endsWith('lichess.org');

  /* ---------------- thème : fond / plateau / pions (appliqué une fois) ---------------- */
  const STYLE_ID = 'chess-custom-theme-style';
  function applyTheme() {
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = CX.buildThemeCSS(settings);
  }

  /* ---------------- pages concernées ---------------- */
  const GAME_PATH = /^\/(play|game|live|daily|member\/[^/]+\/live)(\/|$)/;
  const REVIEW_PATH = /^\/(analysis\/game|game-report)\//;
  const relevant = () => onLichess || GAME_PATH.test(location.pathname) || REVIEW_PATH.test(location.pathname);
  const livePath = () => onLichess || GAME_PATH.test(location.pathname);

  /* ---------------- fin de partie : victoire / défaite ----------------
     - échec et mat : géré par boardfx.js dès le coup
     - abandon / temps : apparition du message de fin
     - JAMAIS sur une partie déjà terminée à l'ouverture (il faut avoir vu la partie "en cours" avant). */
  const OVER_SEL = onLichess ? '.rcontrols .result-wrap, .result-wrap' : '[class*="game-over"]';
  const YOU_WON = /(you won|you win|you've won|vous avez gagné|vous gagnez|victoire|victory|ganaste|has ganado|du hast gewonnen|hai vinto|você venceu|вы выиграли)/i;
  const YOU_LOST = /(you lost|vous avez perdu|défaite|defeat|perdiste|has perdido|verloren|hai perso|você perdeu|вы проиграли)/i;
  const SOMEONE_WON = /(\bwon\b|gagné|gewinnt|ganó|vinto|venceu|выиграл)/i;

  // "en direct" = le plateau est là depuis plus de 4,5 s SANS que la partie soit déjà terminée à l'ouverture (calculé à l'instant, donc indépendant du rythme des mutations de la page)
  let href = location.href, firstBoardAt = 0, oldGameSeen = false, wasOver = false, overSince = 0, lastFinishedAt = 0;
  const LIVE_AFTER = 4500;
  const isLive = () => livePath() && !!firstBoardAt && !oldGameSeen && Date.now() - firstBoardAt > LIVE_AFTER && (!wasOver || Date.now() - overSince < 4000);
  const currentBoard = () => document.querySelector('wc-chess-board, chess-board, .cg-wrap');
  const userColorOf = (b) => (b && (b.classList.contains('flipped') || b.classList.contains('orientation-black')) ? 'b' : 'w');

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  };
  const RESULT_ANY = /(vous avez gagné|you won|you win|victoire|victory|vous avez perdu|you lost|défaite|defeat|\bwon\b|gagné|nulle|\bdraw|égalité|abandon|resign|temps écoulé|time|échec et mat|checkmate|stalemate|\bpat\b|aborted|annulée)/i;
  const NEW_GAME_BTN = /^(revanche|rematch|nouvelle partie|new game|new \d+ ?min|nouveau défi)/i;
  const resultEls = () => [...document.querySelectorAll(OVER_SEL)].filter(visible);
  const overText = () => resultEls().map((e) => (e.textContent || '').trim().slice(0, 160)).join(' | ').slice(0, 600);

  /* "partie terminée" : plusieurs signaux, tous basés sur ce qui est VISIBLE (la simple présence d'un élément "game-over" caché ne compte pas) :
     1) un message de résultat visible  2) le bouton de revue (lien /analysis/game/…, n'existe qu'après la partie)  3) boutons Revanche / Nouvelle partie */
  function finishedSignal() {
    if (resultEls().some((e) => RESULT_ANY.test((e.textContent || '').slice(0, 300)))) return true;
    if (!onChessCom) return false;
    // un bouton déjà pris en charge par nous (caché en mode "remplace") compte comme présent
    return [...document.querySelectorAll('a[href*="/analysis/game/"], a[href*="game-report"]')]
      .some((a) => !a.dataset.cxLichess && !a.closest('#sb, nav, header, footer') && (a.dataset.cxAnalysis || (visible(a) && a.getBoundingClientRect().width > 40)))
      || [...document.querySelectorAll('button, a')].some((b) => NEW_GAME_BTN.test((b.textContent || '').trim()) && visible(b));
  }
  function isFinished() {
    const raw = finishedSignal();
    const now = Date.now();
    if (raw) lastFinishedAt = now;
    return raw || now - lastFinishedAt < 3000; // petite inertie : pas de clignotement des outils
  }

  const DRAW = /(nulle|\bdraw|égalité|tablas|remis|pareggio|empate|ничья|stalemate|\bpat\b)/i;
  function classify(t) {
    const lost = YOU_LOST.test(t) || (SOMEONE_WON.test(t) && !YOU_WON.test(t));
    if (YOU_WON.test(t) && !YOU_LOST.test(t)) return 'w';
    if (lost) return 'l';
    if (DRAW.test(t)) return 'd';
    return null;
  }

  /* résumé du jour (option) : V / N / D, série en cours, alerte "petite pause ?" après N défaites d'affilée */
  function toast(msg) {
    const d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;left:20px;bottom:24px;z-index:2147483647;max-width:320px;padding:12px 16px;background:#262421;color:#fff;border:1px solid #81b64c;border-radius:10px;font:14px/1.4 sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5);cursor:pointer;';
    d.title = CXU.tr('Cliquer pour fermer');
    d.addEventListener('click', () => d.remove());
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 12000);
  }
  function recordResult(kind) {
    const cfg = settings.features.sessionTracker;
    if (!cfg || !(cfg.enabled || cfg.tiltBlock || cfg.sessionLimit > 0) || !kind || !(typeof chrome !== 'undefined' && chrome.storage)) return; // les blocages comptent aussi les parties
    const gid = (/\/(?:live|daily)\/(\d+)/.exec(location.pathname) || [])[1] || location.href;
    chrome.storage.local.get(['chessDaily'], (r) => {
      let q = r.chessDaily;
      if (!q || q.date !== localDate()) q = { date: localDate(), w: 0, l: 0, d: 0, streak: { type: null, n: 0 }, ids: [] };
      if (q.ids.includes(gid)) return;
      q.ids.push(gid); q[kind]++;
      q.streak = q.streak.type === kind ? { type: kind, n: q.streak.n + 1 } : { type: kind, n: 1 };
      // session : parties à moins de 45 min d'écart ; pause après N parties d'affilée (option, réglée aussi depuis la Progression)
      const now = Date.now(); q.sess = q.sessAt && now - q.sessAt <= 45 * 60000 ? (q.sess || 0) + 1 : 1; q.sessAt = now;
      chrome.storage.local.set({ chessDaily: q }); // le résumé du jour, avec la session (enregistré après l'avoir comptée)
      const blockNow = kind === 'l' && cfg.tiltBlock && q.streak.n >= (cfg.tiltBlockAfter || 5), sessNow = cfg.sessionLimit > 0 && q.sess >= cfg.sessionLimit;
      if (blockNow || sessNow) { const until = now + Math.max(1, cfg.tiltBlockMin || 10) * 60000; tiltBlock = blockNow ? { until, n: q.streak.n, why: 'loss' } : { until, n: q.sess, why: 'session' }; if (sessNow) q.sess = 0; chrome.storage.local.set({ chessTiltBlock: tiltBlock, chessDaily: q }); syncBlock(); }
      else if (kind === 'l' && cfg.tiltAlert && q.streak.n >= (cfg.tiltAfter || 3)) toast(CXU.tr("😮‍💨 {n} défaites d'affilée aujourd'hui ({w}V {d}N {l}D). Une petite pause peut aider.", { n: q.streak.n, w: q.w, d: q.d, l: q.l }));
    });
  }

  /* ---------------- pause obligatoire (défaites d'affilée, ou parties d'affilée) : tu peux naviguer partout, mais pas lancer de partie.
     Un bandeau le rappelle sur toutes les pages (même en revenant plus tard) ; les boutons et liens qui lancent une partie sont arrêtés
     (Jouer, Nouvelle partie, Nouvelle 10 min, Revanche, liens vers le jeu en ligne ; sur Lichess, la partie rapide et « Créer une partie ») ;
     les pages qui ne servent qu'à lancer une partie (chess.com : jouer en ligne, tournois) restent recouvertes. Bots, problèmes, revue,
     analyse : libres. Une partie déjà commencée n'est jamais touchée. chessTiltBlock = { until, n, why } (stockage local) */
  let tiltBlock = null, blockHost = null, blockTimer = 0, pillHost = null;
  // pages qui ne servent qu'à lancer une partie (filet de sécurité si un bouton n'a pas été reconnu)
  const playPage = () => (onLichess ? /^\/setup(\/|$)/.test(location.pathname) : /^\/play\/(online|arena|tournaments?|daily|live)(\/|$)/.test(location.pathname));
  const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const blockOn = () => {
    const cfg = settings && settings.features && settings.features.sessionTracker;
    return !!(cfg && tiltBlock && tiltBlock.until > Date.now() && (tiltBlock.why === 'session' ? cfg.sessionLimit > 0 : cfg.tiltBlock));
  };
  const playingNow = () => (onLichess ? lichessLive() : !!currentBoard() && isLive() && !isFinished());
  /* ce qui lance une partie : un lien vers le jeu en ligne, ou un bouton « Jouer / Nouvelle partie / Revanche… » (anglais, français) ;
     pas la navigation du site (menu, barre latérale), ni les bots, problèmes, leçons, revues, analyses */
  const START_TXT = /^(play|play now|play online|start|start game|new game|new \d+\s*min|play \d+\s*min|rematch|jouer|jouer maintenant|jouer en ligne|commencer|commencer la partie|nouvelle partie|nouvelle \d+\s*min|jouer \d+\s*min|revanche)\b/i;
  const SAFE_TXT = /bot|computer|ordinateur|puzzle|probl[eè]me|lesson|le[cç]on|review|revue|bilan|analy|coach|friend list/i;
  const START_HREF = /^\/(play\/(online|live|daily|arena|tournaments?|friend|custom|variants?)|game\/new|live\/new)(\/|$|\?)|[?&]action=create/i;
  function isStart(el) {
    if (!el || !el.closest || el.closest('[id^="cx-"]')) return false;
    if (onLichess) return !!el.closest('.lpools [data-id], .lobby__start button:not(.config_ai), .lobby__start .button:not(.config_ai), .follow-up .rematch, button.rematch, a.fbt.new-opponent');
    // un vrai lien est une navigation (libre), sauf s'il mène au jeu en ligne ; le texte ne compte que pour les boutons
    const a = el.closest('a[href]'), h = a ? a.getAttribute('href') || '' : '';
    if (a && !/^(#|javascript:)/i.test(h)) { try { const u = new URL(h, location.href); return u.host === location.host && START_HREF.test(u.pathname + u.search) && !/computer|bot/i.test(u.pathname); } catch (e) { return false; } }
    const b = el.closest('button, [role="button"], a');
    if (!b || b.closest('nav, header, footer, #sb, [class*="sidebar"], [class*="nav-"]')) return false;
    const t = (b.innerText || b.textContent || '').trim().replace(/\s+/g, ' ');
    return t.length > 0 && t.length <= 32 && START_TXT.test(t) && !SAFE_TXT.test(t);
  }
  function guardStart(e) {
    if (!tiltBlock || !blockOn() || playingNow() || !isStart(e.target)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'click') toast(CXU.tr('⏸ Pause : encore {t} avant de pouvoir lancer une partie. Tu peux naviguer sur le site.', { t: fmtLeft(tiltBlock.until - Date.now()) }));
  }
  function hideBlock() { if (blockHost) { blockHost.remove(); blockHost = null; } }
  function hidePill() { if (pillHost) { pillHost.remove(); pillHost = null; } }
  const whyText = () => (tiltBlock.why === 'session' ? CXU.tr("{n} parties d'affilée : tu as choisi de faire une pause avant de rejouer.", { n: tiltBlock.n || '' }) : CXU.tr("{n} défaites d'affilée : tu as choisi de faire une pause avant de rejouer.", { n: tiltBlock.n || '' }));
  function syncBlock() {
    const on = blockOn(), playing = on && playingNow();
    if (!syncBlock.guard) { syncBlock.guard = true; ['click', 'pointerdown', 'mousedown'].forEach((t) => document.addEventListener(t, guardStart, true)); }
    if (!on || !document.body) {
      const ended = (blockHost || pillHost) && tiltBlock && tiltBlock.until <= Date.now();
      hideBlock(); hidePill(); clearInterval(blockTimer); blockTimer = 0;
      if (ended) toast(CXU.tr('✓ Pause terminée : bonne partie !'));
      return;
    }
    if (!blockTimer) blockTimer = setInterval(() => { if (!tiltBlock || tiltBlock.until <= Date.now()) return syncBlock(); const t = fmtLeft(tiltBlock.until - Date.now()); [blockHost, pillHost].forEach((h) => { const l = h && h.shadowRoot.getElementById('left'); if (l) l.textContent = t; }); }, 1000);
    // le bandeau, partout (sauf pendant une partie déjà commencée : on ne la gêne pas)
    if (playing) hidePill();
    else if (!pillHost) {
      pillHost = document.createElement('div'); pillHost.id = 'cx-tilt-pill';
      pillHost.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483645';
      const sp = pillHost.attachShadow({ mode: 'open' });
      sp.innerHTML = `<style>.p{display:flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;background:#262421;border:1px solid #81b64c;color:#eee;font:600 13px system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.45);cursor:default}
        .p b{color:#a6d46a;font-variant-numeric:tabular-nums}.p small{color:#a09d96;font-weight:400}</style>
        <div class="p" title="${whyText().replace(/"/g, '&quot;')}">⏸ ${CXU.tr('Pause')} <b id="left">${fmtLeft(tiltBlock.until - Date.now())}</b> <small>${CXU.tr('pas de nouvelle partie, le reste du site est libre')}</small></div>`;
      document.body.appendChild(pillHost);
    }
    // les pages qui ne servent qu'à lancer une partie : recouvertes
    if (!playPage() || playing) { hideBlock(); return; }
    if (blockHost) return;
    blockHost = document.createElement('div'); blockHost.id = 'cx-tilt-block';
    blockHost.style.cssText = 'position:fixed;inset:0;z-index:2147483646';
    const sh = blockHost.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>.bg{position:fixed;inset:0;background:rgba(18,17,15,.94);display:flex;align-items:center;justify-content:center;font:15px/1.5 system-ui,sans-serif;color:#eee}
      .box{max-width:440px;padding:28px 30px;border-radius:16px;background:#262421;border:1px solid #81b64c;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.6)}
      h2{margin:0 0 6px;font-size:22px}.left{font-size:46px;font-weight:800;color:#a6d46a;margin:10px 0;font-variant-numeric:tabular-nums}
      p{margin:6px 0;color:#d6d3cc}small{color:#8a8780}button{margin:14px 4px 0;padding:9px 16px;border-radius:9px;border:1px solid #4f6b37;background:#273021;color:#eee;font:600 14px system-ui,sans-serif;cursor:pointer}</style>
      <div class="bg"><div class="box"><h2>${CXU.tr('⏸ Pause obligatoire')}</h2><p>${whyText()}</p>
      <p>${CXU.tr('Tu pourras rejouer dans')}</p><div class="left" id="left">${fmtLeft(tiltBlock.until - Date.now())}</div>
      <p>${CXU.tr("Profites-en : lève-toi, bois un verre d'eau, puis regarde tes erreurs dans la revue. Les parties en tilt se perdent.")}</p>
      <button id="ana">${CXU.tr('📊 Revoir mes parties')}</button><button id="back">${CXU.tr('← Revenir en arrière')}</button><p><small>${CXU.tr('Le reste du site reste ouvert (problèmes, bots, revue, analyse). Pour arrêter ce blocage : Studio › Outils (décoche le blocage, ou mets 0 partie d\'affilée).')}</small></p></div></div>`;
    sh.getElementById('ana').addEventListener('click', () => { try { chrome.runtime.sendMessage({ type: 'CX_OPEN_ANALYSE' }); } catch (e) { /* extension rechargée */ } });
    sh.getElementById('back').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = '/'; });
    // rien ne passe dessous : ni clic, ni raccourci clavier du site
    if (!syncBlock.keys) { syncBlock.keys = true; ['keydown', 'keypress', 'keyup'].forEach((t) => window.addEventListener(t, (e) => { if (blockHost) { e.stopImmediatePropagation(); e.preventDefault(); } }, true)); }
    document.body.appendChild(blockHost);
  }

  function handleResult() {
    const t = overText();
    const board = currentBoard();
    const userColor = userColorOf(board);
    const kind = classify(t);
    recordResult(kind);
    if (Date.now() - CX.FX.lastResultAt < 25000) return; // effets déjà joués par la détection de mat
    if (kind === 'w') CX.FX.celebrate(settings, { board, userColor });
    else if (kind === 'l') CX.FX.defeat(settings, { board, userColor });
  }

  /* ---------------- compteur d'analyses chess.com du jour ---------------- */
  const localDate = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  function markReviewUsed(id, reason) {
    if (!id || !(typeof chrome !== 'undefined' && chrome.storage)) return;
    chrome.storage.local.get(['chessQuota', 'chessReviewSeen'], (r) => {
      const wall = /^paywall-/.test(id), seen = r.chessReviewSeen || {};
      if (!wall && !CX.reviewCounts(seen, id)) return; // bilan d'une partie déjà revue un autre jour : chess.com ne le compte pas
      let q = r.chessQuota;
      if (!q || q.date !== localDate()) q = { date: localDate(), ids: [] };
      if (q.ids.includes(id)) return;
      q.ids.push(id);
      if (!wall) { seen[id] = localDate(); const ks = Object.keys(seen); ks.slice(0, Math.max(0, ks.length - 400)).forEach((k) => delete seen[k]); }
      // le journal permet de vérifier dans les options que la détection fonctionne chez toi
      chrome.storage.local.set({ chessQuota: q, chessReviewSeen: seen, chessQuotaLog: { t: Date.now(), id, reason: reason || '?', path: location.pathname } });
    });
  }
  function trackReviewUrl() {
    if (!onChessCom) return;
    const m = /\/(?:analysis\/game|game-report)\/(live|daily)\/(\d+)/.exec(location.pathname);
    if (m && (/tab=review/.test(location.search) || location.pathname.startsWith('/game-report'))) markReviewUsed(m[2], CXU.tr('ouverture de la page de bilan'));
  }
  // clic sur un bouton de revue (compte dès le clic, même si l'URL de revue change)
  if (onChessCom) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a, button, [role="button"]');
      if (!a || a.dataset.cxLichess) return;
      const h = a.getAttribute('href') || '';
      if (/tab=review|game-report/.test(h) || (window.__cxIsReviewLike && window.__cxIsReviewLike(a) >= 2)) lastReviewClickAt = Date.now();
      const review = /tab=review|game-report/.test(h) || (window.__cxIsReviewLike && window.__cxIsReviewLike(a) >= 2 && /review/i.test(h + (a.getAttribute('data-cy') || '') + (a.textContent || '')));
      if (!review) return;
      const m = /\/(live|daily)\/(\d+)/.exec(h) || /\/(live|daily)\/(\d+)/.exec(location.pathname);
      if (m) markReviewUsed(m[2], CXU.tr('clic sur le bouton de bilan'));
    }, true);
  }

  /* chess.com affiche un écran "limite atteinte / Diamond" quand le bilan gratuit du jour est déjà utilisé : on le détecte pour marquer la limite
     comme atteinte, même si notre compteur ne l'avait pas vue (autre appareil, autre navigateur…) */
  let lastReviewClickAt = 0, paywallMarked = '';
  const P_REVIEW = /(review|bilan|revue)/i;
  const P_LIMIT = /(used|utilis[eé]|limit|gratuit|free|daily|quotidien|journali|per day|par jour|diamond|diamant|platinum|platine|upgrade|passer|mettre à niveau|unlock|d[eé]bloquer)/i;
  function checkPaywall() {
    if (!onChessCom || paywallMarked === localDate()) return;
    if (!(REVIEW_PATH.test(location.pathname) || Date.now() - lastReviewClickAt < 20000)) return;
    const hit = [...document.querySelectorAll('[role="dialog"], [class*="modal"], [class*="paywall"], [class*="upsell"], [class*="upgrade"]')].some((el) => {
      if (el.closest('[data-cx-lichess]') || !visible(el)) return false;
      const t = (el.textContent || '').trim();
      return t.length > 0 && t.length < 600 && P_REVIEW.test(t) && P_LIMIT.test(t);
    });
    if (hit) { paywallMarked = localDate(); markReviewUsed('paywall-' + paywallMarked, CXU.tr('écran « limite atteinte » de chess.com')); }
  }

  /* ---------------- partie en cours : le service worker n'analyse rien tant qu'elle dure (analyse automatique de tes parties terminées)
     chess.com : le plateau d'une partie qui tourne ; Lichess : une partie dont une pendule tourne. Redit toutes les 20 s, « fini » tout de suite. */
  let liveSaid = null, liveAt = 0; // null : rien dit encore (une page qui s'ouvre dit tout de suite si une partie y tourne, ou non)
  function reportLive(on) {
    const now = Date.now();
    if (on === liveSaid && (!on || now - liveAt < 20000)) return;
    liveSaid = on; liveAt = now;
    try { chrome.runtime.sendMessage({ type: 'CX_LIVE', on }, () => void chrome.runtime.lastError); } catch (e) { /* extension rechargée */ }
  }
  const lichessLive = () => onLichess && !!document.querySelector('.rclock.running') && !document.querySelector('.result-wrap');

  /* ---------------- un passage (appelé par l'observateur, jamais par un timer) ---------------- */
  function run() {
    if (location.href !== href) { href = location.href; firstBoardAt = 0; oldGameSeen = false; lastFinishedAt = 0; wasOver = isFinished(); overSince = wasOver ? Date.now() : 0; trackReviewUrl(); }
    if (tiltBlock) syncBlock();
    // hub : visible partout sauf sur une page de partie en cours
    if (CX.hub && onChessCom) CX.hub.sync({ visible: !GAME_PATH.test(location.pathname) || isFinished() });
    if (CX.modules && CX.modules.syncList && onChessCom) CX.modules.syncList(); // listes de parties terminées (archive) : bouton 🔬
    if (!relevant()) { reportLive(false); return; }
    checkPaywall();
    if (CX.Clock) CX.Clock.scan(() => settings); // horloge : effets de zeitnot (si activés)

    CX.FX.attach(() => settings, { live: isLive }); // repère un éventuel nouveau plateau
    const board = currentBoard();
    const over = isFinished();

    if (!board) { firstBoardAt = 0; oldGameSeen = false; wasOver = false; }
    else {
      const now = Date.now();
      if (!firstBoardAt) firstBoardAt = now;
      if (over && !wasOver) { // la partie vient d'apparaître comme terminée
        overSince = now;
        if (livePath() && now - firstBoardAt > LIVE_AFTER) setTimeout(handleResult, 250); // on a vu la partie tourner : vraie fin de partie
        else oldGameSeen = true;                                                             // terminée dès l'ouverture : partie déjà jouée, aucun effet
      }
      if (!over && wasOver) { firstBoardAt = now; oldGameSeen = false; } // nouvelle partie sur la même page
      wasOver = over;
    }

    reportLive(onLichess ? lichessLive() : !!board && isLive() && !over);

    // bouton Lichess : revue, ou partie terminée (anti-triche). Widget stats : toute page de partie (en cours ou finie) et de revue.
    if (CX.modules && onChessCom) {
      const review = REVIEW_PATH.test(location.pathname), game = GAME_PATH.test(location.pathname);
      CX.modules.sync({ canShow: review || (game && over), canShowWidget: (review || game) && !!board });
    }
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; run(); }, 700);
  }

  /* PGN de la partie : uniquement une partie terminée ou une revue (anti-triche) */
  function pgnResult() {
    if (!settings.features.pgnCopy.enabled) return { ok: false, reason: CXU.tr("Option « Copier le PGN » décochée.") };
    const okPage = REVIEW_PATH.test(location.pathname) || (GAME_PATH.test(location.pathname) && isFinished());
    if (!okPage) return { ok: false, reason: CXU.tr('Disponible seulement quand la partie est terminée (ou en revue).') };
    const mv = CX.buildPgn ? CX.buildPgn() : null;
    if (!mv) return { ok: false, reason: CXU.tr('Aucun coup trouvé sur cette page.') };
    const d = new Date(), pad = (n) => String(n).padStart(2, '0');
    return { ok: true, pgn: `[Event "Partie chess.com"]\n[Site "chess.com"]\n[Date "${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}"]\n\n${mv} *` };
  }
  CX.getPgnResult = pgnResult;

  /* ---------------- démarrage : une seule fois ---------------- */
  function start() {
    applyTheme();
    CX.initModules(() => settings);
    CX.hub.init(() => settings);
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    if (window.navigation && window.navigation.addEventListener) window.navigation.addEventListener('navigatesuccess', schedule);
    schedule();
    trackReviewUrl();
  }
  const boot = () => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, { once: true }) : start());

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['chessSettings'], (res) => {
      settings = CX.migrate(res.chessSettings);
      applyTheme(); // le plus tôt possible : pas de flash du thème d'origine
      boot();
    });
    chrome.storage.local.get(['chessTiltBlock'], (r) => { tiltBlock = (r && r.chessTiltBlock) || null; if (tiltBlock) schedule(); });
    // seule exception à « lu une fois » : le bouton d'analyse suit la méthode choisie sans recharger la page
    chrome.storage.onChanged.addListener((c, area) => {
      if (area === 'local' && c.chessTiltBlock) { tiltBlock = c.chessTiltBlock.newValue || null; if (document.body) syncBlock(); }
      if (area !== 'local' || !c.chessSettings || !c.chessSettings.newValue) return;
      const nx = CX.migrate(c.chessSettings.newValue).features;
      settings.features.autoLichessAnalysis = nx.autoLichessAnalysis; settings.features.sessionTracker = nx.sessionTracker; // décocher le blocage le lève tout de suite
      const th = CX.migrate(c.chessSettings.newValue).theme; if (JSON.stringify(th) !== JSON.stringify(settings.theme)) { settings.theme = th; applyTheme(); } // le thème enregistré (interrupteur compris) : tout de suite
      if (document.body) syncBlock();
      schedule();
    });
  } else {
    boot();
  }
})();
