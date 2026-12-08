(async () => {   // started by boot.js once the language is loaded (the DOM is already ready)
  const CX = window.CX;
  const $ = (id) => document.getElementById(id);
  let S = CX.migrate(null);
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  /* ---------- tabs ---------- */
  const NO_BOARD_TABS = ['tab-abtn', 'tab-tools', 'tab-hub', 'tab-info']; // no board to preview on these tabs: the space goes to the settings
  function openTab(id, auto) { // auto: opened by the page itself (not remembered as the "last tab")
    const b = document.querySelector(`.nav[data-tab="${id}"]`); if (!b) return;
    document.querySelectorAll('.nav').forEach((x) => x.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    $(id).classList.add('active');
    document.querySelector('.layout').classList.toggle('wide', NO_BOARD_TABS.includes(id));
    if (!auto) try { localStorage.setItem('cxOptionsTab', id); } catch (e) { /* convenience only */ }
  }
  document.querySelectorAll('.nav').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
  // from the installation page (#bienvenue, #tour): the Info page; otherwise the last open tab, or the theme
  let lastTab = null; try { lastTab = localStorage.getItem('cxOptionsTab'); } catch (e) { /* default tab */ }
  const hashInfo = /^#(bienvenue|welcome|info|tour)$/.test(location.hash);
  openTab(hashInfo ? 'tab-info' : lastTab && document.querySelector(`.nav[data-tab="${lastTab}"]`) ? lastTab : 'tab-theme', true);
  /* first opening after installation: the page at the top of the menu, as "👋 Welcome"; afterwards (or as soon as the tour is finished) "ℹ️ Info", at the bottom */
  function welcomeMode(on) {
    const nav = document.querySelector('.nav[data-tab="tab-info"]'), side = nav.parentNode, title = $('infoTitle');
    if (on) side.prepend(nav); else side.appendChild(nav);
    nav.setAttribute('data-i18n', on ? 'o379' : 'o237'); title.setAttribute('data-i18n', on ? 'o342' : 'o380');
    CXU.apply(side); CXU.apply(title.parentNode);
  }
  const markTour = (o) => { if (hasChrome) chrome.storage.local.get('cxTour', (r) => chrome.storage.local.set({ cxTour: Object.assign({}, r && r.cxTour, o) })); };

  /* ---------- status + manual saving ---------- */
  let stT, savedJSON = '', dirtyT;
  let L = [];            // theme library (working copy)
  let savedLibJSON = '[]', libDirty = false;
  function status(msg, err) {
    const el = $('status');
    el.textContent = msg; el.className = 'status on' + (err ? ' err' : '');
    clearTimeout(stT); stT = setTimeout(() => (el.className = 'status'), 3500);
  }
  function updateDirty() {
    const d = libDirty || JSON.stringify(S) !== savedJSON;
    $('dirty').className = 'dirty ' + (d ? 'mod' : 'ok');
    $('dirty').textContent = d ? CXU.tr('● modifications non enregistrées') : CXU.tr('✓ à jour');
    $('btn-save').disabled = !d; $('btn-revert').hidden = !d;
    return d;
  }
  const isDirty = () => libDirty || JSON.stringify(S) !== savedJSON;
  function save() {
    const snapshot = JSON.stringify(S);
    const libSnapshot = JSON.stringify(L);
    const done = (err) => {
      if (err) return status(CXU.tr('Erreur de sauvegarde : ') + err, true);
      savedJSON = snapshot; savedLibJSON = libSnapshot; libDirty = false; updateDirty();
      $('reloadBanner').hidden = false; status(CXU.tr('✓ enregistré'));
    };
    if (hasChrome) chrome.storage.local.set({ chessSettings: S, chessThemes: L }, () => done(chrome.runtime.lastError && chrome.runtime.lastError.message));
    else { try { localStorage.setItem('chessSettings', snapshot); localStorage.setItem('chessThemes', libSnapshot); done(); } catch (e) { done(CXU.tr('trop gros pour localStorage')); } }
  }
  function changed() { renderPreview(); clearTimeout(dirtyT); dirtyT = setTimeout(updateDirty, 120); }
  $('btn-reset-none').addEventListener('click', () => {
    if (!confirm(CXU.tr('Remettre toutes les animations, la célébration et la défaite sur « Aucune » ?\n(ton thème et tes outils ne changent pas)'))) return;
    const D = CX.clone(CX.DEFAULT_SETTINGS.theme);
    S.theme.animation = D.animation; S.theme.celebration = D.celebration; S.theme.defeat = D.defeat; S.theme.clock = D.clock;
    syncForm(); changed(); status(CXU.tr('Tout est remis sur « Aucune » (pense à enregistrer)'));
  });
  $('btn-save').addEventListener('click', save);
  $('btn-revert').addEventListener('click', () => { S = CX.migrate(JSON.parse(savedJSON)); L = JSON.parse(savedLibJSON); libDirty = false; syncForm(); renderLibrary(); renderPreview(); updateDirty(); applyAnalysisNow(); status(CXU.tr('modifications annulées')); });
  $('btn-banner-close').addEventListener('click', () => ($('reloadBanner').hidden = true));
  $('btn-reload-tabs').addEventListener('click', () => {
    if (!hasChrome || !chrome.tabs) return;
    if (!confirm(CXU.tr('Recharger tous tes onglets chess.com / lichess ?\n(Une partie en cours reprend après le rechargement, mais tu perds quelques secondes.)'))) return;
    chrome.tabs.query({ url: ['https://*.chess.com/*', 'https://*.lichess.org/*'] }, (tabs) => { tabs.forEach((t) => chrome.tabs.reload(t.id)); status(CXU.tr('🔄 {n} onglet(s) rechargé(s)', { n: tabs.length })); });
  });
  window.addEventListener('beforeunload', (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- images: reading + lightening ---------- */
  const readFile = (f) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(f); });
  const loadImg = (u) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u; });
  async function optimize(url, max, jpeg) {
    if (!url || !url.startsWith('data:image/')) return url;
    // SVG: kept as is (sharp at any size, often light); beyond 1.5 MB, it becomes a PNG (max size if the SVG gives none)
    const svg = url.startsWith('data:image/svg+xml');
    if (svg && url.length <= 1.5e6) return url;
    try {
      const img = await loadImg(url), w = img.naturalWidth || max, h = img.naturalHeight || max;
      const sc = Math.min(1, max / Math.max(w, h));
      if (!svg && sc === 1 && (!jpeg || url.startsWith('data:image/jpeg'))) return url;
      const c = document.createElement('canvas');
      c.width = Math.round(w * sc); c.height = Math.round(h * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL(jpeg && !svg ? 'image/jpeg' : 'image/png', 0.9);
    } catch (e) { return url; }
  }
  const LIM = { bg: [1920, true], board: [1024, true], piece: [256, false] };

  /* ---------- UI <-> settings ---------- */
  const bgT = S.theme.background, bo = S.theme.board;
  function bind(id, get, set, ev) {
    const el = $(id);
    el.addEventListener(ev || (el.type === 'checkbox' ? 'change' : 'input'), () => { set(el.type === 'checkbox' ? el.checked : el.value); changed(); refreshUI(); });
  }
  function refreshUI() {
    const t = S.theme;
    document.querySelectorAll('.f').forEach((e) => (e.style.display = e.classList.contains('f-' + t.background.type) ? '' : 'none'));
    document.querySelectorAll('.g').forEach((e) => (e.style.display = e.classList.contains('g-' + t.board.mode) ? '' : 'none'));
    $('bgThumb').style.backgroundImage = t.background.imageUrl ? `url("${t.background.imageUrl}")` : 'none';
    $('boardThumb').style.backgroundImage = t.board.boardBgImage ? `url("${t.board.boardBgImage}")` : 'none';
    $('durVal').textContent = t.animation.durationMs;
    $('ppTable').classList.toggle('off', !t.animation.perPiece.enabled);
    renderMock(); renderHub();
    CX.PIECE_KEYS.forEach((k) => {
      const pv = document.querySelector(`.slot[data-k="${k}"] .pv`);
      if (pv) pv.style.backgroundImage = `url("${t.pieces[k] || CX_DEFAULT_PIECES[k]}")`;
    });
  }
  function syncForm() {
    const t = S.theme, a = t.animation, c = t.celebration;
    $('bgType').value = t.background.type; $('bgColor').value = t.background.color; $('bgGradient').value = t.background.gradient;
    $('boardMode').value = t.board.mode; $('lightColor').value = t.board.lightSquareColor; $('darkColor').value = t.board.darkSquareColor;
    $('borderWidth').value = t.board.borderWidth; $('borderColor').value = t.board.borderColor;
    $('moveStyle').value = a.moveStyle; $('animDuration').value = a.durationMs;
    $('trail').checked = a.trail; $('landing').checked = a.landingPulse; $('captureStyle').value = a.captureStyle; $('shake').checked = a.captureShake;
    $('checkStyle').value = a.check.style; $('mateStyle').value = a.mate.style; $('winnerJump').checked = a.mate.winnerJump; $('loserSlump').checked = a.mate.loserSlump;
    $('blockNative').checked = a.blockNative; $('ppEnabled').checked = a.perPiece.enabled;
    ['p', 'n', 'b', 'r', 'q', 'k'].forEach((l) => { $('pp-' + l + '-move').value = a.perPiece[l].move; $('pp-' + l + '-capture').value = a.perPiece[l].capture; });
    $('cConfetti').checked = c.confetti; $('cFireworks').checked = c.fireworks; $('cGold').checked = c.goldRain;
    $('cRays').checked = c.rays; $('cShock').checked = c.shockwave; $('cBalloons').checked = !!c.balloons; $('cAurora').checked = !!c.aurora; $('cDisco').checked = !!c.disco; $('cPetals').checked = !!c.petals; $('cSparkle').checked = !!c.sparkle; $('cSound').checked = c.soundEnabled; $('intensity').value = String(c.intensity);
    const d = t.defeat;
    $('dVignette').checked = d.vignette; $('dAshes').checked = d.ashes; $('dCracks').checked = d.cracks; $('dRain').checked = !!d.rain; $('dFog').checked = !!d.fog; $('dInk').checked = !!d.ink; $('dGlitch').checked = !!d.glitch; $('dStorm').checked = !!d.storm; $('dSound').checked = d.sound; $('dIntensity').value = String(d.intensity || 2);
    const L = S.features.autoLichessAnalysis;
    document.querySelectorAll('input[name=lmode]').forEach((r) => (r.checked = r.value === L.mode));
    $('qEnabled').checked = L.quota.enabled; $('qStyle').value = L.quota.style;
    $('fLichess').checked = S.features.autoLichessAnalysis.enabled;
    document.querySelectorAll('input[name=amethod]').forEach((r) => (r.checked = r.value === (L.method || 'simple')));
    paintBlindOpt();
    const RVc = L.review || {}; $('rvSuper').checked = !!RVc.superBrilliant; $('rvEngine').checked = RVc.engine !== false; $('rvClose').checked = RVc.closeTab !== false; $('rvDepth').value = String(CX.localDepth(RVc));
    $('clockStyle').value = t.clock.style; $('clockThreshold').value = String(t.clock.threshold); $('clockScope').value = t.clock.scope; $('clockBar').checked = t.clock.bar; $('clockTick').checked = t.clock.tick;
    const LQ = S.features.autoLichessAnalysis.lichessQuota;
    $('lqEnabled').checked = LQ.enabled; $('lqDaily').value = LQ.dailyLimit; $('lqOrange').value = LQ.orangeAt; $('lqMode').value = LQ.colorMode; $('lqStyle').value = LQ.limitStyle;
    $('lqShow').checked = LQ.showCount; $('lqWeek').checked = LQ.weekly.enabled; $('lqWeekLimit').value = LQ.weekly.limit; $('lqNear').checked = LQ.weekly.onlyNearEnd; $('lqNearN').value = LQ.weekly.nearEnd;
    paintThemeOn();
    $('hubEnabled').checked = S.features.hub.enabled; $('hubRating').checked = !!S.features.hub.ratingCard; $('hubPos').value = S.features.hub.position; renderFoot();
    $('fSession').checked = S.features.sessionTracker.enabled; $('fTilt').checked = S.features.sessionTracker.tiltAlert; $('fTiltN').value = S.features.sessionTracker.tiltAfter; $('fTiltBlock').checked = !!S.features.sessionTracker.tiltBlock; $('fTiltBlockN').value = S.features.sessionTracker.tiltBlockAfter; $('fTiltBlockM').value = S.features.sessionTracker.tiltBlockMin; $('fSessLim').value = S.features.sessionTracker.sessionLimit || 0; $('fPgn').checked = S.features.pgnCopy.enabled; $('fStats').checked = S.features.opponentStatsWidget.enabled;
    refreshUI();
  }

  /* ---------- style lists (a single source for every menu) ---------- */
  const NONE = ['none', CXU.tr('Aucune')];
  const MOVES_L = [NONE, ['arc', CXU.tr('Arc (saut, le cavalier saute haut)')], ['glide', CXU.tr('Glissade fluide')], ['spring', CXU.tr("Ressort (rebond à l'arrivée)")], ['snap', CXU.tr('Éclair (très rapide)')],
    ['bounce', CXU.tr('Rebonds (comme une balle)')], ['spin', CXU.tr('Vrille (tourne sur elle-même)')], ['teleport', CXU.tr('Téléportation')], ['drop', CXU.tr('Chute du ciel')], ['swing', CXU.tr('Balancier (ondule)')],
    ['cannon', CXU.tr('Boulet de canon (recul puis tir)')], ['comet', CXU.tr('Comète (traînée enflammée)')], ['flip', CXU.tr("Salto (pirouette en l'air)")], ['zigzag', CXU.tr('Zigzag (esquive)')],
    ['jelly', CXU.tr("Gélatine (s'étire puis rebondit)")], ['rocket', CXU.tr('Fusée (accélère, traînée de feu)')]];
  const CAPS_L = [NONE, ['slice', CXU.tr('Coupée en deux (coup de lame)')], ['shatter', CXU.tr('Brisée en morceaux')], ['burst', CXU.tr("Explosion d'étincelles")], ['dissolve', CXU.tr("Poussière (s'envole)")],
    ['fire', CXU.tr('Brûlée vive')], ['launch', CXU.tr('Propulsée dans les airs')], ['squash', CXU.tr('Écrasée comme une crêpe')], ['freeze', CXU.tr('Gelée puis brisée')], ['lightning', CXU.tr('Foudroyée')],
    ['blackhole', CXU.tr('Trou noir (aspirée)')], ['bubble', CXU.tr('Bulle (éclate)')], ['pixel', CXU.tr('Pixels (se désintègre en blocs)')], ['ghost', CXU.tr("Fantôme (s'élève)")],
    ['coins', CXU.tr("Pièces d'or (se transforme et éclate)")], ['sink', CXU.tr("Sables mouvants (s'enfonce)")]];
  const CHECKS_L = [NONE, ['glow', CXU.tr('Halo rouge + ondes')], ['tremble', CXU.tr('Roi qui tremble fort')], ['lightning', CXU.tr('Éclair qui frappe le roi')], ['alarm', CXU.tr('Alarme (bords rouges + « ! »)')],
    ['pulse', CXU.tr('Battement de cœur')], ['siren', CXU.tr('Gyrophare rouge / bleu')], ['flames', CXU.tr('Flammes')], ['target', CXU.tr('Viseur qui se verrouille')], ['radar', CXU.tr('Radar (ondes sonar)')], ['laser', CXU.tr('Laser en croix')],
    ['warning', CXU.tr('Panneau ⚠ au-dessus du roi')], ['shockwave', CXU.tr('Onde de choc sur tout le plateau')]];
  const MATES_L = [NONE, ['topple', CXU.tr('Choc + roi couché')], ['explosion', CXU.tr('Le roi explose en morceaux')], ['lightning', CXU.tr('Foudre + roi couché')], ['ghost', CXU.tr('Le roi devient un fantôme')], ['meteor', CXU.tr('Météore sur le roi')], ['supernova', CXU.tr('Supernova (flash géant)')], ['crown', CXU.tr('Couronne brisée')], ['spotlight', CXU.tr('Projecteur (spot sur le roi)')],
    ['vortex', CXU.tr('Tourbillon (le roi est aspiré)')], ['freeze', CXU.tr('Glace (le roi gèle puis éclate)')], ['ascend', CXU.tr('Ascension (faisceau de lumière)')], ['earthquake', CXU.tr('Séisme (plateau qui tremble + fissures)')]];
  const fill = (id, list) => { const el = $(id); list.forEach(([v, t]) => el.add(new Option(t, v))); };
  const CLOCKS_L = [NONE, ['glow', CXU.tr('Halo qui grandit et vire au rouge')], ['pulse', CXU.tr('Battement de cœur de plus en plus rapide')], ['shake', CXU.tr('Tremblement')], ['neon', CXU.tr('Néon qui clignote')], ['flames', CXU.tr('Flammes')], ['glitch', CXU.tr('Glitch (clignote en rouge)')], ['rainbow', CXU.tr('Arc-en-ciel')],
    ['ice', CXU.tr('Glace (givre et frissons)')], ['siren', CXU.tr('Sirène rouge / bleu')], ['bomb', CXU.tr('Bombe (tic-tac)')], ['electric', CXU.tr('Électrique (arcs et crépitements)')]];
  fill('clockStyle', CLOCKS_L);
  fill('moveStyle', MOVES_L); fill('captureStyle', CAPS_L); fill('checkStyle', CHECKS_L); fill('mateStyle', MATES_L);

  const T = () => S.theme;
  bind('bgType', 0, (v) => (T().background.type = v)); bind('bgColor', 0, (v) => (T().background.color = v)); bind('bgGradient', 0, (v) => (T().background.gradient = v));
  bind('boardMode', 0, (v) => (T().board.mode = v)); bind('lightColor', 0, (v) => (T().board.lightSquareColor = v)); bind('darkColor', 0, (v) => (T().board.darkSquareColor = v));
  bind('borderWidth', 0, (v) => (T().board.borderWidth = Math.max(0, Math.min(20, +v || 0)))); bind('borderColor', 0, (v) => (T().board.borderColor = v));
  bind('moveStyle', 0, (v) => (T().animation.moveStyle = v));
  bind('animDuration', 0, (v) => (T().animation.durationMs = +v)); bind('trail', 0, (v) => (T().animation.trail = v));
  bind('landing', 0, (v) => (T().animation.landingPulse = v)); bind('captureStyle', 0, (v) => (T().animation.captureStyle = v)); bind('shake', 0, (v) => (T().animation.captureShake = v));
  bind('checkStyle', 0, (v) => (T().animation.check.style = v)); bind('mateStyle', 0, (v) => (T().animation.mate.style = v));
  bind('winnerJump', 0, (v) => (T().animation.mate.winnerJump = v)); bind('loserSlump', 0, (v) => (T().animation.mate.loserSlump = v));
  bind('blockNative', 0, (v) => (T().animation.blockNative = v)); bind('ppEnabled', 0, (v) => (T().animation.perPiece.enabled = v));
  bind('cConfetti', 0, (v) => (T().celebration.confetti = v)); bind('cFireworks', 0, (v) => (T().celebration.fireworks = v));
  bind('cGold', 0, (v) => (T().celebration.goldRain = v)); bind('cRays', 0, (v) => (T().celebration.rays = v)); bind('cShock', 0, (v) => (T().celebration.shockwave = v)); bind('cBalloons', 0, (v) => (T().celebration.balloons = v));
  bind('cAurora', 0, (v) => (T().celebration.aurora = v)); bind('cDisco', 0, (v) => (T().celebration.disco = v)); bind('cPetals', 0, (v) => (T().celebration.petals = v)); bind('cSparkle', 0, (v) => (T().celebration.sparkle = v));
  bind('cSound', 0, (v) => (T().celebration.soundEnabled = v)); bind('intensity', 0, (v) => (T().celebration.intensity = +v));
  bind('dVignette', 0, (v) => (T().defeat.vignette = v)); bind('dAshes', 0, (v) => (T().defeat.ashes = v));
  bind('dCracks', 0, (v) => (T().defeat.cracks = v)); bind('dRain', 0, (v) => (T().defeat.rain = v));
  bind('dFog', 0, (v) => (T().defeat.fog = v)); bind('dInk', 0, (v) => (T().defeat.ink = v)); bind('dGlitch', 0, (v) => (T().defeat.glitch = v)); bind('dStorm', 0, (v) => (T().defeat.storm = v)); bind('dSound', 0, (v) => (T().defeat.sound = v)); bind('dIntensity', 0, (v) => (T().defeat.intensity = +v));
  bind('fSession', 0, (v) => (S.features.sessionTracker.enabled = v)); bind('fTilt', 0, (v) => (S.features.sessionTracker.tiltAlert = v));
  bind('fTiltN', 0, (v) => (S.features.sessionTracker.tiltAfter = Math.max(2, Math.min(10, +v || 3))));
  bind('fTiltBlock', 0, (v) => (S.features.sessionTracker.tiltBlock = v));
  bind('fTiltBlockN', 0, (v) => (S.features.sessionTracker.tiltBlockAfter = Math.max(2, Math.min(20, +v || 5))));
  bind('fTiltBlockM', 0, (v) => (S.features.sessionTracker.tiltBlockMin = Math.max(1, Math.min(240, +v || 10))));
  bind('fSessLim', 0, (v) => (S.features.sessionTracker.sessionLimit = Math.max(0, Math.min(30, Math.round(+v) || 0)))); bind('fPgn', 0, (v) => (S.features.pgnCopy.enabled = v));
  $('btn-reset-day').addEventListener('click', () => { if (hasChrome) chrome.storage.local.remove('chessDaily'); status(CXU.tr('Résumé du jour remis à 0')); });
  bind('fLichess', 0, (v) => (S.features.autoLichessAnalysis.enabled = v)); bind('fStats', 0, (v) => (S.features.opponentStatsWidget.enabled = v));

  bind('qEnabled', 0, (v) => (S.features.autoLichessAnalysis.quota.enabled = v)); bind('qStyle', 0, (v) => (S.features.autoLichessAnalysis.quota.style = v));
  document.querySelectorAll('input[name=lmode]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { S.features.autoLichessAnalysis.mode = r.value; changed(); refreshUI(); } }));

  // "Analysis button" tab: simple method (Lichess) or extension review (chess.com style)
  const RV = () => (S.features.autoLichessAnalysis.review = S.features.autoLichessAnalysis.review || { superBrilliant: false, engine: true, closeTab: true });
  // the method and the review settings apply RIGHT AWAY (no "Save" nor reload): only these values are rewritten in storage
  /* blind analysis (review): offered by default from CX.Level.BLIND_MIN while the setting is not chosen (blindAsk null);
     your level comes from your history (median of your ratings, chess.com rapid scale) */
  let optLevel = null;
  function paintBlindOpt() {
    const v = (S.features.autoLichessAnalysis.review || {}).blindAsk, reco = (optLevel || 0) >= CX.Level.BLIND_MIN;
    $('rvBlind').checked = v === true || (v == null && reco); $('rvBlindRec').hidden = !reco;
  }
  if (hasChrome) chrome.storage.local.get('cxLib', (r) => { optLevel = CX.Level.fromEntries((r && r.cxLib) || [], 20); paintBlindOpt(); });
  function applyAnalysisNow() {
    const a = S.features.autoLichessAnalysis, method = a.method, review = Object.assign({}, a.review);
    // already applied: these values no longer count as "unsaved changes"
    const saved = JSON.parse(savedJSON), sa = saved.features.autoLichessAnalysis;
    sa.method = method; sa.review = review; savedJSON = JSON.stringify(saved);
    if (!hasChrome) return;
    chrome.storage.local.get('chessSettings', (r) => {
      const st = CX.migrate(r && r.chessSettings);
      st.features.autoLichessAnalysis.method = method; st.features.autoLichessAnalysis.review = review;
      chrome.storage.local.set({ chessSettings: st });
    });
  }
  document.querySelectorAll('input[name=amethod]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { S.features.autoLichessAnalysis.method = r.value; applyAnalysisNow(); changed(); refreshUI(); } }));
  bind('rvBlind', 0, (v) => { RV().blindAsk = v; applyAnalysisNow(); }); // chosen: no longer follows the level
  bind('rvSuper', 0, (v) => { RV().superBrilliant = v; applyAnalysisNow(); }); bind('rvEngine', 0, (v) => { RV().engine = v; applyAnalysisNow(); }); bind('rvClose', 0, (v) => { RV().closeTab = v; applyAnalysisNow(); }); bind('rvDepth', 0, (v) => { RV().localDepth = +v; applyAnalysisNow(); });
  if (window.CXA && window.CXReview) { // category legend (same badges as the review page)
    CXA.setLang(CXU.lang);
    $('rvLegend').innerHTML = CXReview.CLASSES.map((k) => `<div class="it">${CXReview.icon(k, 22)}<div><b style="color:${CXReview.COLORS[k]}">${CXA.t('cl_' + k)}</b><div class="hint">${CXA.t('cd_' + k)}</div></div></div>`).join('');
  }
  $('btn-rv-demo').addEventListener('click', () => { const u = 'review/review.html?demo=1'; if (hasChrome && chrome.tabs) chrome.tabs.create({ url: chrome.runtime.getURL(u) }); else window.open('../' + u, '_blank'); });

  // per-piece settings table
  const PP = [['p', CXU.tr('♙ Pion')], ['n', CXU.tr('♘ Cavalier')], ['b', CXU.tr('♗ Fou')], ['r', CXU.tr('♖ Tour')], ['q', CXU.tr('♕ Dame')], ['k', CXU.tr('♔ Roi')]];
  const INH = ['inherit', CXU.tr('Comme le réglage global')];
  const MOVES = [INH, ...MOVES_L];
  const CAPS = [INH, ...CAPS_L];
  const tbl = $('ppTable');
  tbl.innerHTML = `<span class="h"></span><span class="h">${CXU.tr('Mouvement')}</span><span class="h">${CXU.tr('Quand elle prend')}</span>`;
  PP.forEach(([l, name]) => {
    const mk = (kind, opts) => { const sel = document.createElement('select'); sel.id = `pp-${l}-${kind}`; opts.forEach(([v, t]) => sel.add(new Option(t, v))); sel.addEventListener('change', () => { T().animation.perPiece[l][kind] = sel.value; changed(); }); return sel; };
    const lab = document.createElement('span'); lab.textContent = name;
    tbl.append(lab, mk('move', MOVES), mk('capture', CAPS)); // the king captures too: it has its own capture effect
  });

  const num = (v, a, b, d) => Math.max(a, Math.min(b, Math.round(+v) || d));
  bind('clockStyle', 0, (v) => (T().clock.style = v)); bind('clockThreshold', 0, (v) => (T().clock.threshold = +v)); bind('clockScope', 0, (v) => (T().clock.scope = v));
  bind('clockBar', 0, (v) => (T().clock.bar = v)); bind('clockTick', 0, (v) => (T().clock.tick = v));
  const LQ = () => S.features.autoLichessAnalysis.lichessQuota;
  bind('lqEnabled', 0, (v) => (LQ().enabled = v)); bind('lqDaily', 0, (v) => (LQ().dailyLimit = num(v, 1, 999, 40))); bind('lqOrange', 0, (v) => (LQ().orangeAt = num(v, 1, 999, 20)));
  bind('lqMode', 0, (v) => (LQ().colorMode = v)); bind('lqStyle', 0, (v) => (LQ().limitStyle = v)); bind('lqShow', 0, (v) => (LQ().showCount = v));
  bind('lqWeek', 0, (v) => (LQ().weekly.enabled = v)); bind('lqWeekLimit', 0, (v) => (LQ().weekly.limit = num(v, 1, 9999, 200)));
  bind('lqNear', 0, (v) => (LQ().weekly.onlyNearEnd = v)); bind('lqNearN', 0, (v) => (LQ().weekly.nearEnd = num(v, 1, 999, 50)));
  $('lqSim').addEventListener('input', renderMock);
  $('lqReset').addEventListener('click', () => { if (hasChrome) chrome.storage.local.remove('chessLichessLog'); lqLog = []; $('lqSim').value = 0; loadUsed(); renderMock(); status(CXU.tr('Compteur Lichess remis à 0')); });
  bind('hubEnabled', 0, (v) => (S.features.hub.enabled = v)); bind('hubRating', 0, (v) => { S.features.hub.ratingCard = v; renderHub(); }); bind('hubPos', 0, (v) => { S.features.hub.position = v; paintMini(); });

  /* ---------- clock: mock-up + time-trouble simulation (same code as on the site) ---------- */
  let clockTimer = null;
  function setMockClock(sec) {
    const el = $('mockClock'); sec = Math.max(0, sec);
    el.firstElementChild.textContent = sec < 10 ? `0:0${sec.toFixed(1)}` : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    $('clockVal').textContent = Math.round(sec); $('clockSlider').value = Math.min(60, Math.round(sec));
    CX.Clock.update(el, sec, T().clock, true);
  }
  function playClock() {
    clearInterval(clockTimer);
    let sec = Math.min(60, T().clock.threshold + 4);
    clockTimer = setInterval(() => { sec -= 0.5; setMockClock(sec); if (sec <= 0) clearInterval(clockTimer); }, 100);
  }
  $('clockSlider').addEventListener('input', (e) => { clearInterval(clockTimer); setMockClock(+e.target.value); });
  $('pv-clock').addEventListener('click', playClock);
  $('clockStyle').addEventListener('change', () => { if ($('clockStyle').value !== 'none') setTimeout(playClock, 200); else setMockClock(+$('clockSlider').value); });
  ['clockThreshold', 'clockScope', 'clockBar', 'clockTick'].forEach((id) => $(id).addEventListener('change', () => setTimeout(() => setMockClock(+$('clockSlider').value), 30)));

  /* ---------- hub: tickable links, custom links, preview ---------- */
  let hubUser = '';
  /* price badge of a link (free, free is enough, limited free, paid); the details on hover */
  const priceBadge = (p) => { const k = CX.HUB_PRICES[p.price]; if (!k) return ''; const tip = CXU.tr(p.pnote || k.tip);
    return ` <span class="price p-${p.price}" title="${esc(tip)}">${esc(CXU.tr(k.label))}</span>`; };
  function renderHub() {
    const H = S.features.hub, box = $('hubPresets');
    if (!box.dataset.built) { // built once, then only the checkboxes
      const lg = document.createElement('div'); lg.className = 'plegend';
      lg.innerHTML = Object.keys(CX.HUB_PRICES).map((k) => `<span><span class="price p-${k}">${esc(CXU.tr(CX.HUB_PRICES[k].label))}</span> ${esc(CXU.tr(CX.HUB_PRICES[k].tip))}</span>`).join('');
      box.appendChild(lg);
      // each category folds (all folded at first, the choice is kept): the list fits on one screen
      const openG = (() => { try { return JSON.parse(localStorage.getItem('cxHubGroups') || '{}') || {}; } catch (e) { return {}; } })();
      CX.HUB_GROUPS.filter(([k]) => k !== 'custom').forEach(([k, title]) => {
        const g = document.createElement('details'); g.className = 'hgrp'; g.dataset.g = k; g.open = !!openG[k];
        g.innerHTML = `<summary><span class="hgt">${esc(CXU.tr(title))}</span><span class="hgn" title="${esc(CXU.tr('liens cochés'))}"></span></summary>`;
        g.addEventListener('toggle', () => { openG[k] = g.open; try { localStorage.setItem('cxHubGroups', JSON.stringify(openG)); } catch (e) { /* simple confort */ } });
        CX.HUB_PRESETS.filter((p) => p.group === k).forEach((p) => {
          const row = document.createElement('label'); row.className = 'hlink chk';
          row.innerHTML = `<input type="checkbox" data-id="${p.id}"><span class="t"><b>${esc(CXU.tr(p.label))}${p.rec ? ` <span class="rec">${esc(CXU.tr('Recommandé'))}</span>` : ''}${priceBadge(p)}</b><small>${esc(CXU.tr(p.desc))} — ${esc(CX.hubUserUrl(p.url, hubUser) || p.url.replace('{user}', CXU.tr('ton-pseudo')))}</small></span>`;
          row.querySelector('input').addEventListener('change', (e) => { S.features.hub.presets[p.id] = e.target.checked; changed(); renderHub(); });
          g.appendChild(row);
        });
        box.appendChild(g);
      });
      box.dataset.built = '1';
    }
    box.querySelectorAll('input[data-id]').forEach((i) => (i.checked = !!H.presets[i.dataset.id]));
    box.querySelectorAll('details.hgrp').forEach((g) => { const all = g.querySelectorAll('input[data-id]'), n = [...all].filter((i) => i.checked).length, c = g.querySelector('.hgn');
      c.textContent = n + ' / ' + all.length; c.classList.toggle('on', n > 0); });
    const cu = $('hubCustom'); cu.innerHTML = '';
    if (!H.custom.length) cu.innerHTML = CXU.tr('<p class="hint" style="margin-top:0">Aucun lien perso pour l\'instant.</p>');
    H.custom.forEach((c, idx) => {
      const d = document.createElement('div'); d.className = 'hcustom';
      d.innerHTML = `<span class="t"><b>${esc(c.label)}</b><small>${esc(c.url)}</small></span><button class="btn small" title="${CXU.tr('Supprimer')}">🗑</button>`;
      d.querySelector('button').addEventListener('click', () => { S.features.hub.custom.splice(idx, 1); changed(); renderHub(); });
      cu.appendChild(d);
    });
    // preview: same code as on the site
    const pv = $('hubPreview');
    pv.style.backgroundImage = S.theme.background.type === 'image' && S.theme.background.imageUrl ? `url("${S.theme.background.imageUrl}")` : 'none';
    const root = pv.shadowRoot || pv.attachShadow({ mode: 'open' });
    const demoRc = H.ratingCard && globalThis.CXR ? CXR.card({ kind: 'rapid', data: { name: hubUser || CXU.tr('Toi'), kinds: { rapid: { cur: 1325, pts: [1236, 1251, 1270, 1262, 1290, 1308, 1325] } } } }, '') : '';
    root.innerHTML = `<style>${CX.HUB_CSS}${globalThis.CXR ? CXR.CSS : ''}.rc{margin-bottom:8px}.panel{display:block !important;margin-top:0;width:100%;max-width:340px}.cxhl{outline:3px solid #a6d46a !important;outline-offset:3px;border-radius:9px;box-shadow:0 0 18px rgba(166,212,106,.55) !important;transition:outline-color .2s}</style><div class="panel">${CX.hubPanelHTML(H, { rating: demoRc, user: hubUser, summary: CXU.tr("Aujourd'hui : <b style=\"color:#81b64c\">{w}V</b> · {d}N · <b style=\"color:#e07070\">{l}D</b>", { w: 2, d: 1, l: 1 }), pgn: S.features.pgnCopy.enabled })}</div>`;
  }
  /* hub bottom buttons: 1 to 4, chosen and in order (S.features.hub.foot); ↑ ↓ or drag and drop */
  function renderFoot() {
    const on = CX.hubFootOf(S.features.hub), all = on.concat(CX.HUB_FOOT.map((b) => b.id).filter((id) => !on.includes(id))), max = CX.HUB_FOOT_MAX;
    $('hubFoot').innerHTML = all.map((id) => {
      const b = CX.HUB_FOOT.find((x) => x.id === id), k = on.indexOf(id), ck = k >= 0, lock = ck ? on.length === 1 : on.length >= max;
      return `<div class="hfoot${ck ? ' on' : ''}" data-id="${id}"${ck ? ' draggable="true"' : ''}><label class="chk"><input type="checkbox" data-fid="${id}"${ck ? ' checked' : ''}${lock ? ' disabled' : ''} title="${esc(CXU.tr(ck ? 'Au moins un bouton' : '4 boutons au plus'))}"> `
        + `${ck ? `<b class="num">${k + 1}</b>` : ''}<span>${b.icon} ${esc(CXU.tr(b.label))}</span></label>`
        + (ck ? `<button class="btn small" data-fmv="-1" data-id="${id}"${k === 0 ? ' disabled' : ''} title="${esc(CXU.tr('Monter'))}">↑</button><button class="btn small" data-fmv="1" data-id="${id}"${k === on.length - 1 ? ' disabled' : ''} title="${esc(CXU.tr('Descendre'))}">↓</button>` : '') + '</div>';
    }).join('') + `<p class="hint" id="hubFootN">${esc(CXU.tr('{n} bouton(s) sur 4', { n: on.length }))}</p>`;
  }
  const setFoot = (on) => { S.features.hub.foot = on; changed(); renderFoot(); renderHub(); };
  $('hubFoot').addEventListener('change', (e) => {
    const id = e.target.dataset.fid; if (!id) return;
    const on = CX.hubFootOf(S.features.hub).filter((x) => x !== id);
    if (e.target.checked) on.push(id);
    if (!on.length || on.length > CX.HUB_FOOT_MAX) return renderFoot(); // from 1 to 4 buttons
    setFoot(on);
  });
  $('hubFoot').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fmv]'); if (!b) return;
    const on = CX.hubFootOf(S.features.hub), i = on.indexOf(b.dataset.id), j = i + +b.dataset.fmv;
    if (i < 0 || j < 0 || j >= on.length) return;
    [on[i], on[j]] = [on[j], on[i]]; setFoot(on);
  });
  let footDrag = null;
  $('hubFoot').addEventListener('dragstart', (e) => { const r = e.target.closest && e.target.closest('.hfoot.on'); if (!r) return; footDrag = r.dataset.id; r.classList.add('drag'); try { e.dataTransfer.setData('text/plain', footDrag); e.dataTransfer.effectAllowed = 'move'; } catch (err) { /* simple confort */ } });
  $('hubFoot').addEventListener('dragover', (e) => { const r = e.target.closest && e.target.closest('.hfoot.on'); if (!footDrag || !r) return; e.preventDefault(); document.querySelectorAll('#hubFoot .over').forEach((x) => x.classList.remove('over')); r.classList.add('over'); });
  $('hubFoot').addEventListener('dragend', () => { footDrag = null; document.querySelectorAll('#hubFoot .drag, #hubFoot .over').forEach((x) => x.classList.remove('drag', 'over')); });
  $('hubFoot').addEventListener('drop', (e) => {
    const r = e.target.closest && e.target.closest('.hfoot.on'); if (!footDrag || !r) return; e.preventDefault();
    const on = CX.hubFootOf(S.features.hub), from = on.indexOf(footDrag), to = on.indexOf(r.dataset.id); footDrag = null;
    if (from < 0 || to < 0 || from === to) return renderFoot();
    on.splice(to, 0, on.splice(from, 1)[0]); setFoot(on); // dropped on a button: it takes its place
  });
  $('hubCAdd').addEventListener('click', () => {
    const label = $('hubCName').value.trim(), url = $('hubCUrl').value.trim();
    if (!label) return status(CXU.tr('Donne un nom au lien'), true);
    if (!CX.hubOk(url)) return status(CXU.tr("L'adresse doit commencer par http:// ou https://"), true);
    S.features.hub.custom.push({ label: label.slice(0, 30), url }); $('hubCName').value = ''; $('hubCUrl').value = ''; changed(); renderHub();
  });

  /* ---------- unpack a .cext into a ZIP ---------- */
  function downloadZip(theme, name) {
    const files = CX.Zip.themeToFiles(theme);
    if (!files.length) return status(CXU.tr('Aucune image à exporter dans ce thème'), true);
    const a = document.createElement('a'); a.href = URL.createObjectURL(CX.Zip.create(files));
    a.download = (name || 'theme').toLowerCase().replace(/[^a-z0-9_-]+/g, '-') + '-images.zip';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    status(CXU.tr('✓ ZIP de {n} image(s) téléchargé', { n: files.length }));
  }
  $('input-unpack').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { downloadZip(await CX.Cext.decode(await f.arrayBuffer()), f.name.replace(/\.(cext|json)$/i, '')); } catch (err) { status(err.message || 'Fichier invalide', true); }
  });

  async function pickImage(inputId, max, jpeg, apply) {
    const f = $(inputId).files[0]; if (!f) return;
    try { apply(await optimize(await readFile(f), max, jpeg)); S.activeThemeId = null; renderLibrary(); changed(); refreshUI(); } catch (e) { status(CXU.tr('Image illisible'), true); }
    $(inputId).value = '';
  }
  $('bgFile').addEventListener('change', () => pickImage('bgFile', ...LIM.bg, (u) => { T().background.imageUrl = u; T().background.type = 'image'; $('bgType').value = 'image'; }));
  $('boardFile').addEventListener('change', () => pickImage('boardFile', ...LIM.board, (u) => { T().board.boardBgImage = u; T().board.mode = 'image'; $('boardMode').value = 'image'; }));
  $('bgClear').addEventListener('click', () => { T().background.imageUrl = ''; S.activeThemeId = null; renderLibrary(); changed(); refreshUI(); });
  $('boardClear').addEventListener('click', () => { T().board.boardBgImage = ''; S.activeThemeId = null; renderLibrary(); changed(); refreshUI(); });
  $('soundFile').addEventListener('change', async () => { const f = $('soundFile').files[0]; if (f) { T().celebration.soundUrl = await readFile(f); changed(); status(CXU.tr('Son chargé (pense à enregistrer)')); } });
  $('soundClear').addEventListener('click', () => { T().celebration.soundUrl = ''; $('soundFile').value = ''; changed(); });
  $('dSoundFile').addEventListener('change', async () => { const f = $('dSoundFile').files[0]; if (f) { T().defeat.soundUrl = await readFile(f); changed(); status(CXU.tr('Son chargé (pense à enregistrer)')); } });
  $('dSoundClear').addEventListener('click', () => { T().defeat.soundUrl = ''; $('dSoundFile').value = ''; changed(); });

  // 12 piece slots
  const NAMES = { K: CXU.tr('Roi'), Q: CXU.tr('Dame'), R: CXU.tr('Tour'), B: CXU.tr('Fou'), N: CXU.tr('Cavalier'), P: CXU.tr('Pion') };
  CX.PIECE_KEYS.forEach((k) => {
    const d = document.createElement('div'); d.className = 'slot'; d.dataset.k = k;
    d.innerHTML = `<button class="x" title="${CXU.tr('Remettre celui du site')}">✕</button><div class="pv" title="${CXU.tr('Cliquer pour changer')}"></div>${CXU.tr(k[0] === 'w' ? 'Blanc' : 'Noir')} · ${NAMES[k[1]]}<input type="file" accept="image/*,.svg">`;
    const inp = d.querySelector('input');
    d.querySelector('.pv').addEventListener('click', () => inp.click());
    inp.addEventListener('change', async () => { const f = inp.files[0]; if (!f) return; T().pieces[k] = await optimize(await readFile(f), ...LIM.piece); S.activeThemeId = null; renderLibrary(); changed(); refreshUI(); });
    d.querySelector('.x').addEventListener('click', () => { T().pieces[k] = ''; S.activeThemeId = null; renderLibrary(); changed(); refreshUI(); });
    $('pieces').appendChild(d);
  });

  /* ---------- import / export .cext ---------- */
  /* ---------- theme library ---------- */
  const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const hasImages = (t) => !!(t.background.imageUrl || t.board.boardBgImage || CX.PIECE_KEYS.some((k) => t.pieces[k]));
  const themeOf = (name, parsed) => ({ id: uid(), name, created: Date.now(), background: parsed.background || '', boardBackground: parsed.boardBackground || '', pieces: Object.assign({}, parsed.pieces) });
  function applyThemeEntry(t) {
    S = CX.Cext.applyToSettings(S, { background: t.background, boardBackground: t.boardBackground, pieces: t.pieces });
    S.activeThemeId = t.id; S.activeThemeName = t.name;
    syncForm(); renderLibrary(); changed();
  }
  const touchLib = () => { libDirty = true; renderLibrary(); changed(); };
  const cardHooks = []; // (card, theme, current) -> extra buttons on the thumbnails (the Library's 🗄️)

  async function importFiles(files) {
    let last = null, n = 0;
    for (const file of files) {
      try {
        const parsed = await CX.Cext.decode(await file.arrayBuffer());
        parsed.background = await optimize(parsed.background, ...LIM.bg);
        parsed.boardBackground = await optimize(parsed.boardBackground, ...LIM.board);
        for (const k of CX.PIECE_KEYS) parsed.pieces[k] = await optimize(parsed.pieces[k], ...LIM.piece);
        last = themeOf(file.name.replace(/\.(cext|json)$/i, ''), parsed); L.push(last); n++;
      } catch (e) { status(`${file.name} : ${e.message || 'fichier invalide'}`, true); }
    }
    if (last) { libDirty = true; applyThemeEntry(last); status(n > 1 ? CXU.tr('✓ {n} thèmes ajoutés (le dernier est appliqué)', { n }) : CXU.tr('✓ « {name} » ajouté à Mes thèmes et appliqué', { name: last.name })); }
  }
  $('input-import').addEventListener('change', (e) => { if (e.target.files.length) importFiles([...e.target.files]); e.target.value = ''; });

  /* 4×4 mini board: corner of the theme's board + 16 pieces of the theme (or the originals) */
  const MINI = [['bR', 'bN', 'bB', 'bQ'], ['bP', 'bP', 'bP', 'bP'], ['wP', 'wP', 'wP', 'wP'], ['wR', 'wN', 'wB', 'wQ']];
  const defaultBoardUrl = () => CX.boardImageOf({ theme: { board: { mode: 'colors', lightSquareColor: '#ebecd0', darkSquareColor: '#739552' } } });
  function miniHTML(t) {
    const bg = t.boardBackground || defaultBoardUrl();
    let pcs = '';
    MINI.forEach((row, r) => row.forEach((k, c) => { pcs += `<i style="left:${c * 25}%;top:${r * 25}%;background-image:url(&quot;${t.pieces[k] || CX_DEFAULT_PIECES[k]}&quot;)"></i>`; }));
    const page = t.background ? `background-image:url(&quot;${t.background}&quot;)` : '';
    return `<div class="mini" style="${page}"><div class="mb" style="background-image:url(&quot;${bg}&quot;)">${pcs}</div></div>`;
  }
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function renderLibrary() {
    const g = $('libGrid'); g.innerHTML = '';
    // current theme not yet in the library (old imports, images added by hand…)
    if (!S.activeThemeId && hasImages(S.theme)) {
      const cur = { background: S.theme.background.imageUrl, boardBackground: S.theme.board.boardBgImage, pieces: S.theme.pieces };
      const d = document.createElement('div'); d.className = 'tcard current active';
      d.innerHTML = `<span class="badge">${CXU.tr('actuel')}</span>${miniHTML(cur)}<div class="tname">${CXU.tr('Thème actuel')}</div><div class="tbtns"><button data-a="addcur" title="${CXU.tr('Ajouter à Mes thèmes')}">${CXU.tr('💾 Ajouter')}</button></div>`;
      d.querySelector('[data-a=addcur]').addEventListener('click', (e) => { e.stopPropagation(); addCurrent(); });
      cardHooks.forEach((h) => h(d, cur, true));
      g.appendChild(d);
    }
    L.forEach((t) => {
      const d = document.createElement('div'); d.className = 'tcard' + (S.activeThemeId === t.id ? ' active' : ''); d.dataset.id = t.id;
      d.innerHTML = `${S.activeThemeId === t.id ? CXU.tr('<span class="badge">appliqué</span>') : ''}${miniHTML(t)}<div class="tname" title="${esc(t.name)}">${esc(t.name)}</div>
        <div class="tbtns"><button data-a="ren" title="${CXU.tr('Renommer')}">✎</button><button data-a="exp" title="${CXU.tr('Exporter en .cext')}">⬇</button><button data-a="zip" title="${CXU.tr('Exporter les images en ZIP')}">🗜️</button><button data-a="del" class="del" title="${CXU.tr('Supprimer')}">🗑</button></div>`;
      d.addEventListener('click', () => applyThemeEntry(t));
      d.querySelector('[data-a=ren]').addEventListener('click', (e) => { e.stopPropagation(); const n = prompt(CXU.tr('Nom du thème :'), t.name); if (n && n.trim()) { t.name = n.trim().slice(0, 40); if (S.activeThemeId === t.id) S.activeThemeName = t.name; touchLib(); } });
      d.querySelector('[data-a=del]').addEventListener('click', (e) => { e.stopPropagation(); if (!confirm(CXU.tr('Supprimer le thème « {name} » de Mes thèmes ?', { name: t.name }))) return; L = L.filter((x) => x.id !== t.id); if (S.activeThemeId === t.id) S.activeThemeId = null; touchLib(); });
      d.querySelector('[data-a=exp]').addEventListener('click', (e) => { e.stopPropagation(); exportTheme({ theme: { background: { imageUrl: t.background }, board: { boardBgImage: t.boardBackground }, pieces: t.pieces } }, t.name); });
      d.querySelector('[data-a=zip]').addEventListener('click', (e) => { e.stopPropagation(); downloadZip(t, t.name); });
      cardHooks.forEach((h) => h(d, t, false));
      g.appendChild(d);
    });
    if (!g.children.length) g.innerHTML = CXU.tr('<p class="hint" style="grid-column:1/-1">Aucun thème pour l\'instant : prends-en un dans la 🗃️ Bibliothèque, ou importe un fichier .cext.</p>');
  }
  function addCurrent() {
    if (!hasImages(S.theme)) return status(CXU.tr('Rien à ajouter : le thème actuel n\'a aucune image'), true);
    const n = prompt(CXU.tr('Nom du nouveau thème :'), S.activeThemeName || CXU.tr('Mon thème')); if (!n || !n.trim()) return;
    const t = themeOf(n.trim().slice(0, 40), { background: S.theme.background.imageUrl, boardBackground: S.theme.board.boardBgImage, pieces: S.theme.pieces });
    L.push(t); S.activeThemeId = t.id; S.activeThemeName = t.name; libDirty = true; renderLibrary(); changed(); status(CXU.tr('✓ « {name} » ajouté à Mes thèmes', { name: t.name }));
  }
  $('btn-lib-addcurrent').addEventListener('click', addCurrent);
  /* new empty theme: the site's background, board and pieces, to fill in and then add to the library */
  $('btn-lib-new').addEventListener('click', () => {
    if (hasImages(S.theme) && !S.activeThemeId && !confirm(CXU.tr('Le thème actuel n\'est pas dans Mes thèmes : il sera remplacé par un thème vide. Continuer ?'))) return;
    const n = prompt(CXU.tr('Nom du nouveau thème :'), CXU.tr('Nouveau thème')); if (n === null) return;
    const D = CX.clone(CX.DEFAULT_SETTINGS.theme);
    S.theme.background = D.background; S.theme.board = D.board; S.theme.pieces = D.pieces; S.theme.enabled = true;
    S.activeThemeId = null; S.activeThemeName = (n || '').trim().slice(0, 40) || CXU.tr('Nouveau thème');
    syncForm(); renderLibrary(); changed();
    status(CXU.tr('✨ Thème vide « {name} » : choisis un fond, un plateau et des pièces (PNG, JPG, WebP ou SVG), puis « 💾 Ajouter le thème actuel ».', { name: S.activeThemeName }));
  });
  /* the switch: applied right away (saved alone, without the rest of the pending changes); the site follows without reloading */
  function paintThemeOn() { const on = S.theme.enabled !== false; $('themeOn').checked = on; $('themeOffHint').hidden = on; $('libCard').classList.toggle('off', !on); }
  $('themeOn').addEventListener('change', () => {
    const on = $('themeOn').checked; S.theme.enabled = on; paintThemeOn(); renderPreview();
    const saved = JSON.parse(savedJSON); saved.theme.enabled = on; savedJSON = JSON.stringify(saved); updateDirty();
    if (hasChrome) chrome.storage.local.get('chessSettings', (r) => { const st = CX.migrate(r && r.chessSettings); st.theme.enabled = on; chrome.storage.local.set({ chessSettings: st }); });
    status(on ? CXU.tr('✓ Thème activé') : CXU.tr('Thème désactivé : le site garde son apparence d\'origine'));
  });

  async function exportTheme(settingsLike, name) {
    const blob = new Blob([await CX.Cext.encode(settingsLike)], { type: 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (name || 'mon-theme').toLowerCase().replace(/[^a-z0-9_-]+/g, '-') + '.cext';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    status(CXU.tr('✓ exporté'));
  }
  $('btn-export').addEventListener('click', () => {
    if (!hasImages(S.theme)) return status(CXU.tr('Rien à exporter (aucune image)'), true);
    exportTheme(S, S.activeThemeName);
  });
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  document.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]); });

  /* ---------- preview: real board (same DOM as chess.com) + real engine ---------- */
  const board = $('pboard');
  const css = document.createElement('style'); document.head.appendChild(css);
  const baseCss = document.createElement('style');
  const defaultBoard = (() => { // chess.com green for the preview when "site's own"
    const s = { theme: { board: { mode: 'colors', lightSquareColor: '#ebecd0', darkSquareColor: '#739552' } } };
    return CX.boardImageOf(s);
  })();
  let sq = '';
  for (let x = 1; x <= 8; x++) for (let y = 1; y <= 8; y++) sq += `.square-${x}${y}{transform:translate(${(x - 1) * 100}%,${(8 - y) * 100}%)}`;
  let pc = '';
  CX.PIECE_KEYS.forEach((k) => (pc += `.piece.${k[0].toLowerCase()}${k[1].toLowerCase()}{background-image:url("${CX_DEFAULT_PIECES[k]}")}`));
  baseCss.textContent = `#pboard{background-image:url("${defaultBoard}")}${sq}${pc}`;
  document.head.insertBefore(baseCss, css);

  function renderPreview() {
    css.textContent = CX.buildThemeCSS(S, { page: false });
    const st = $('stage').style, b = S.theme.enabled === false ? { type: 'none' } : S.theme.background; // theme switched off: the preview too
    st.backgroundImage = b.type === 'image' && b.imageUrl ? `url("${b.imageUrl}")` : b.type === 'gradient' ? b.gradient : 'none';
    st.backgroundColor = b.type === 'color' ? b.color : '#312e2b';
  }

  const START = { a: 'RP....pr', b: 'NP....pn', c: 'BP....pb', d: 'QP....pq', e: 'KP....pk', f: 'BP....pb', g: 'NP....pn', h: 'RP....pr' };
  let at = {}, step = 0;
  const SCRIPT = [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5'], ['d8', 'd5'], ['b1', 'c3'], ['d5', 'a5'], ['g1', 'f3'], ['c8', 'g4'], ['f1', 'e2'], ['g4', 'f3'], ['e2', 'f3'], ['b8', 'c6'], ['f3', 'c6'], ['b7', 'c6']];
  const xy = (s) => (s.charCodeAt(0) - 96) + '' + s[1];
  const fxOf = () => CX.FX.boards.get(board);
  const userColor = () => (board.classList.contains('flipped') ? 'b' : 'w');
  function place(sqn, code) {
    const el = document.createElement('div');
    el.className = `piece ${code} square-${xy(sqn)}`;
    board.appendChild(el); at[sqn] = el;
  }
  function loadPos(map) { // map: { e4: 'wp', ... } — replaces the position without triggering an animation
    board.querySelectorAll('.piece').forEach((e) => e.remove()); at = {};
    for (const k in map) place(k, map[k]);
    if (fxOf()) fxOf().snapshot();
  }
  function reset() {
    const m = {};
    for (const f in START) START[f].split('').forEach((ch, i) => { if (ch !== '.') m[f + (i + 1)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); });
    loadPos(m); step = 0;
  }
  function doMove(a, b) {
    const el = at[a]; if (!el) return;
    if (at[b]) at[b].remove();
    el.className = el.className.replace(/square-\d\d/, 'square-' + xy(b));
    at[b] = el; delete at[a];
  }
  function next() { if (step >= SCRIPT.length) reset(); const [a, b] = SCRIPT[step++]; doMove(a, b); }
  const demo = (map, mv, wait) => { board.classList.remove('flipped'); loadPos(map); setTimeout(() => doMove(mv[0], mv[1]), wait || 450); };
  $('p-next').addEventListener('click', next);
  $('p-reset').addEventListener('click', reset);
  $('p-flip').addEventListener('click', () => board.classList.toggle('flipped'));
  $('p-cap').addEventListener('click', () => demo({ e4: 'wp', d5: 'bp', e1: 'wk', e8: 'bk', c3: 'wn', d8: 'bq', c4: 'wb', f7: 'bp', g8: 'bn', a2: 'wp', a7: 'bp' }, ['e4', 'd5']));
  $('p-check').addEventListener('click', () => demo({ e1: 'wk', d1: 'wq', e8: 'bk', a7: 'bp', b7: 'bp', c7: 'bp', d7: 'bp', e7: 'bp', g7: 'bp', h7: 'bp', a2: 'wp', b2: 'wp', c2: 'wp', d2: 'wp', f2: 'wp', g2: 'wp', h2: 'wp' }, ['d1', 'h5']));
  $('p-matew').addEventListener('click', () => demo({ g1: 'wk', a1: 'wr', g8: 'bk', f7: 'bp', g7: 'bp', h7: 'bp', f2: 'wp', g2: 'wp', h2: 'wp', c4: 'wn' }, ['a1', 'a8']));
  $('p-matel').addEventListener('click', () => demo({ g1: 'wk', f2: 'wp', g2: 'wp', h2: 'wp', a8: 'br', g8: 'bk', f7: 'bp', g7: 'bp', h7: 'bp', c4: 'wn' }, ['a8', 'a1']));
  /* ---- targeted demos: a specific piece that moves / gets captured (for the menus and the per-piece setting) ---- */
  const MV = { p: ['e2', 'wp', 'e4'], n: ['c3', 'wn', 'd5'], b: ['c1', 'wb', 'f4'], r: ['h1', 'wr', 'h5'], q: ['d1', 'wq', 'g4'], k: ['e1', null, 'e2'] };
  function demoMove(letter) {
    const [from, code, to] = MV[letter] || MV.n;
    const base = { e1: 'wk', e8: 'bk', a2: 'wp', h7: 'bp' };
    if (code) base[from] = code;
    demo(base, [from, to], 350);
  }
  function demoCapture(letter) {
    const L2 = letter === 'k' ? 'q' : letter;
    demo({ e1: 'wk', e8: 'bk', e4: 'wp', d5: 'b' + L2, a2: 'wp', h7: 'bp' }, ['e4', 'd5'], 350);
  }
  const clickDemo = (id) => $(id).click();
  const playLater = (fn) => setTimeout(fn, 220);
  $('pv-move').addEventListener('click', () => demoMove('n'));
  $('pv-capture').addEventListener('click', () => demoCapture('n'));
  $('pv-check').addEventListener('click', () => clickDemo('p-check'));
  $('pv-mate').addEventListener('click', () => clickDemo('p-matew'));
  // a menu change plays right away on the preview
  [['moveStyle', 'pv-move'], ['captureStyle', 'pv-capture'], ['checkStyle', 'pv-check'], ['mateStyle', 'pv-mate']].forEach(([sel, btn]) =>
    $(sel).addEventListener('change', () => { if ($(sel).value !== 'none') playLater(() => clickDemo(btn)); }));
  $('winnerJump').addEventListener('change', (e) => { if (e.target.checked) playLater(() => clickDemo('p-matew')); });
  $('loserSlump').addEventListener('change', (e) => { if (e.target.checked) playLater(() => clickDemo('p-matew')); });
  // per-piece setting: the demo plays with THIS piece
  PP.forEach(([l]) => {
    $('pp-' + l + '-move').addEventListener('change', () => playLater(() => demoMove(l)));
    $('pp-' + l + '-capture').addEventListener('change', () => playLater(() => demoCapture(l)));
  });

  const win = () => CX.FX.celebrate(S, { board, userColor: userColor() });
  const lose = () => CX.FX.defeat(S, { board, userColor: userColor() });
  $('p-win').addEventListener('click', win); $('btn-celeb').addEventListener('click', win);
  $('p-lose').addEventListener('click', lose); $('btn-defeat').addEventListener('click', lose);

  /* ---------- mock-up of the Lichess button (Tools tab) + counter ---------- */
  let simExhausted = false, usedToday = 0, lqLog = [];
  const lqCfg = () => S.features.autoLichessAnalysis.lichessQuota;
  function lqState() { // day / week (real, or simulated by the slider: n points today) -> { day, week, level, text }
    const c = lqCfg(), w = c.weekly, sim = +$('lqSim').value > 0;
    const u = CX.lichessUsage(sim ? Array.from({ length: +$('lqSim').value }, () => ({ t: Date.now(), c: 1 })) : lqLog, c);
    let level = null;
    if (c.enabled) { if (c.colorMode === 'levels') level = u.hit ? 'red' : u.day >= c.orangeAt ? 'orange' : 'green'; else if (u.hit) level = c.limitStyle === 'gray' ? 'gray' : 'red'; }
    let text = c.enabled && c.showCount ? `${u.day}/${u.cap}` : '';
    if (c.enabled && w.enabled && (!w.onlyNearEnd || u.weekLimit - u.week <= w.nearEnd)) text += (text ? ' · ' : '') + `${CXU.tr('sem.')} ${u.week}/${u.weekLimit}`;
    return { day: u.day, week: u.week, level, text, sim };
  }
  function renderMock() {
    const Lc = S.features.autoLichessAnalysis, q = Lc.quota;
    const ex = simExhausted || (q.enabled && usedToday >= 1);
    const cls = ex && q.enabled ? (q.style === 'gray' ? ' gray' : ' red') : '';
    const loc = Lc.method === 'local', st = lqState(), lc = st.level && !loc ? ' lq-' + st.level : ''; // 100% local review: no Lichess counter on the button
    if (loc) st.text = '';
    const sfx = st.text ? ' · ' + st.text : '';
    const hl = ex && q.enabled ? ' hl' : '';
    const mode = Lc.mode, site = Lc.method === 'site' || Lc.method === 'local', rvLabel = '🔬 ' + CXU.tr('Revue'); // the extension review, with Lichess or 100% local
    let h = CXU.tr('<div class="mock-head">Vous avez gagné !</div>');
    if (mode === 'floating') h += `<div class="cc-row block"><div class="cc-btn${cls}">Game Review</div></div><div class="cc-fab${lc}${ex && q.enabled ? ' ring' : ''}" title="Bouton rond Lichess">${site ? '🔬' : '♞'}${st.text ? `<small>${st.text}</small>` : ''}</div>`;
    else if (mode === 'replace') h += `<div class="cc-row block"><div class="cc-btn lichess${lc}${hl}">${site ? rvLabel : '♞ Analyse Lichess'}${sfx}</div></div>`;
    else if (mode === 'below') h += `<div class="cc-row block"><div class="cc-btn">Game Review</div><div class="cc-btn lichess${lc}${hl}" style="margin-top:8px">${site ? rvLabel : '♞ Analyse Lichess'}${sfx}</div></div>`;
    else h += `<div class="cc-row"><div class="cc-btn half${cls}">Game Review</div><div class="cc-btn half lichess${lc}${hl}">${site ? rvLabel : '♞ Lichess'}${sfx}</div></div>`;
    if (ex && q.enabled) h += `<div class="cc-note">${CXU.tr('chess.com : bilan gratuit du jour utilisé')}${mode === 'replace' ? CXU.tr(' (le bouton chess.com est caché)') : mode === 'below' ? CXU.tr(' (bouton chess.com non modifié : repère sur le bouton Lichess)') : ''}</div>`;
    $('mockBody').innerHTML = h;
    $('lqSimV').textContent = st.sim ? CXU.tr('{n} points', { n: $('lqSim').value }) : CXU.tr('désactivé');
  }
  const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  function loadUsed() {
    if (!hasChrome) return;
    chrome.storage.local.get(['chessQuota', 'chessQuotaLog', 'chessLichessLog'], (r) => {
      const q = r.chessQuota; usedToday = q && q.date === todayKey() ? q.ids.length : 0; $('qUsed').textContent = usedToday;
      const lg = r.chessQuotaLog;
      $('qLog').textContent = lg ? (() => { const m = Math.round((Date.now() - lg.t) / 60000); return `${m < 1 ? CXU.tr("à l'instant") : m < 60 ? CXU.tr('il y a {n} min', { n: m }) : CXU.tr('il y a {n} h', { n: Math.round(m / 60) })} — ${lg.reason}`; })() : CXU.tr("jamais (rien détecté pour l'instant)");
      lqLog = r.chessLichessLog || [];
      const u = CX.lichessUsage(lqLog, lqCfg());
      $('lqDay').textContent = u.day + '/' + u.cap; $('lqWk').textContent = u.week + '/' + u.weekLimit;
      $('lqNext').textContent = CXU.tr('remise à zéro à {h}', { h: new Date(u.resetAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      renderMock();
    });
  }
  if (hasChrome) chrome.storage.onChanged.addListener((c) => { if (c.chessQuota || c.chessQuotaLog || c.chessLichessLog) loadUsed(); });
  const editQuota = (fn) => {
    if (!hasChrome) return;
    chrome.storage.local.get(['chessQuota'], (r) => {
      let q = r.chessQuota; if (!q || q.date !== todayKey()) q = { date: todayKey(), ids: [] };
      fn(q); chrome.storage.local.set({ chessQuota: q });
    });
  };
  $('qReset').addEventListener('click', () => { if (hasChrome) chrome.storage.local.set({ chessQuota: { date: todayKey(), ids: [] } }); simExhausted = false; usedToday = 0; $('qUsed').textContent = 0; renderMock(); });
  $('qSim').addEventListener('click', () => { simExhausted = !simExhausted; $('qSim').textContent = simExhausted ? CXU.tr('👁️ Arrêter la simulation') : CXU.tr('👁️ Simuler « utilisé »'); renderMock(); });

  /* ---------- "👋 Welcome" page: the tiles lead to the tabs; the Analysis page; the guided tour ---------- */
  const openAnalyse = () => { if (hasChrome && chrome.tabs) chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html') }); else window.open('../analyse/analyse.html'); };
  document.querySelectorAll('.feat [data-go]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.go === 'analyse') return openAnalyse(); openTab(b.dataset.go); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  $('btn-open-analyse').addEventListener('click', openAnalyse);
  const goTab = (id) => () => { openTab(id, true); window.scrollTo(0, 0); };
  function startTour() {
    if (!CX.Tour) return;
    const st = (el, title, text, before) => ({ el, title: CXU.tr(title), text: CXU.tr(text), before });
    CX.Tour.run([
      st(null, '👋 Bienvenue !', 'Chess Theme Studio rend chess.com et Lichess plus beaux et t\'aide à progresser, sans jamais t\'aider pendant une partie. Je te montre l\'essentiel en une minute.', goTab('tab-info')),
      st('.nav[data-tab="tab-theme"]', '🎨 Ton thème', 'Ici, tu changes le fond, le plateau et les pièces de chess.com et Lichess.', goTab('tab-theme')),
      st('#libCard .lib-actions', 'Des thèmes prêts, ou le tien', 'Importe un thème .cext, pars d\'un thème vide, et allume ou éteins ton thème d\'un clic.', goTab('tab-theme')),
      st('.preview', '👁 L\'aperçu', 'Tout ce que tu changes se voit ici tout de suite, avant d\'enregistrer. Les boutons dessous jouent un coup, une prise, un mat…'),
      st('#btn-save', '💾 Enregistrer', 'Ce bouton s\'allume quand tu as changé quelque chose : clique dessus pour garder tes réglages.'),
      st('.nav[data-tab="tab-anim"]', '🎬 Animations', 'Des coups, des prises, des échecs et des mats animés.', goTab('tab-anim')),
      st('.nav[data-tab="tab-celeb"]', '🏆 Victoire et défaite', 'Des confettis quand tu gagnes, un effet quand tu perds.', goTab('tab-celeb')),
      st('.nav[data-tab="tab-abtn"]', '🔬 Revois tes parties', 'Une revue complète de tes parties chess.com, gratuite et illimitée, avec un bouton sur chess.com.', goTab('tab-abtn')),
      st('.nav[data-tab="tab-tools"]', '⚙️ Outils', 'Ton résumé du jour, et une pause après trop de défaites d\'affilée, si tu veux.', goTab('tab-tools')),
      st('.nav[data-tab="tab-hub"]', '🧭 Le hub', 'Un bouton « ♟ Hub » sur chess.com : tes liens, ta séance du jour, ton Elo. Chaque réglage a son « ? ».', goTab('tab-hub')),
      st('#btn-open-analyse', '📈 Progresser', 'La page Analyse : ton plan selon ton niveau, ta séance du jour, tes erreurs en exercices. Elle a aussi sa visite guidée.', goTab('tab-info')),
      st('#btn-tour-tab', '🎓 Une aide par onglet', 'Sur chaque onglet, ce bouton explique ce que tu as sous les yeux.'),
      // the last step shows the page in its final place: "ℹ️ Info", at the bottom of the menu
      st(() => document.querySelector('.nav[data-tab="tab-info"]'), '🏁 C\'est parti !', 'La visite guidée reste ici, dans « ℹ️ Info », en bas du menu. Bonnes parties !', () => { welcomeMode(false); goTab('tab-info')(); })
    ], { labels: { next: CXU.tr('Suivant →'), prev: CXU.tr('← Précédent'), skip: CXU.tr('Passer'), done: CXU.tr('C\'est parti !') },
      // finished or skipped: the page becomes "ℹ️ Info" again; finished ("Let's go!"): off to the theme
      onEnd: (done) => { welcomeMode(false); $('btn-tour-tab').classList.remove('new'); markTour({ studio: Date.now(), welcome: 0 }); if (done) openTab('tab-theme'); } });
  }
  $('btn-tour').addEventListener('click', startTour);
  /* one tour per tab: the header's "🎓 Guided tour" button explains the open tab (on "👋 Welcome": the full tour) */
  const cardOf = (id) => () => { const e = $(id); return e && e.closest('.card'); };
  const TAB_TOURS = {
    'tab-theme': [['#libCard .switch', '🔌 Thème activé', 'Allume ou éteins ton thème d\'un clic. Éteint, chess.com et Lichess gardent leur look d\'origine.'],
      ['#libGrid', '📚 Tes thèmes', 'Clique sur une vignette pour appliquer ce thème ; ✎ renomme, ⬇ exporte, 🗄️ archive dans la Bibliothèque, 🗑 supprime.'],
      ['#btn-catalog', '🗃️ La Bibliothèque', 'Plus de 100 thèmes et sets de pièces prêts, rangés par source, chacun avec sa licence. Les boutons 🗃️ des cartes Fond, Plateau et Pions y prennent juste ce qu\'il faut, et un clic sur une pièce choisit cette pièce.'],
      ['#btn-lib-new', '✨ Un thème à toi', 'Pars d\'un thème vide, puis choisis ton fond, ton plateau et tes pièces juste en dessous.'],
      [cardOf('bgType'), '🖼️ Le fond', 'Une couleur, un dégradé ou une image (PNG, JPG, WebP, SVG) derrière le site.'],
      [cardOf('boardMode'), '♟️ Le plateau', 'Les couleurs des cases ou une image de plateau, avec un contour si tu veux.'],
      [cardOf('pieces'), '♞ Les pièces', 'Une image par pièce. Une case vide garde le dessin du site.'],
      ['.preview', '👁 L\'aperçu', 'Tout ce que tu changes se voit ici tout de suite, avant d\'enregistrer. Les boutons dessous jouent un coup, une prise, un mat…'],
      ['#btn-save', '💾 Enregistrer', 'Ce bouton s\'allume quand tu as changé quelque chose : clique dessus pour garder tes réglages.']],
    'tab-anim': [['#tab-anim .card.intro', '🎬 Tes animations', 'Tout est sur « Aucune » au départ : rien ne change tant que tu ne choisis pas.'],
      [cardOf('moveStyle'), '🏃 Un menu par moment', 'Un coup, une prise, un échec, un mat, l\'horloge : choisis un style dans chaque menu.'],
      ['#pv-move', '▶ Essaie', 'Chaque ▶ joue l\'animation sur l\'aperçu à droite.'],
      [cardOf('ppEnabled'), '🎛️ Pièce par pièce', 'Un style différent pour chaque type de pièce, si tu veux.']],
    'tab-celeb': [[cardOf('cConfetti'), '🏆 Quand tu gagnes', 'Coche les effets que tu veux : confettis, feux d\'artifice, ballons… Rien de coché, rien ne se passe.'],
      ['#btn-celeb', '▶ Essaie', 'Le bouton joue tes effets sur l\'aperçu.'],
      [cardOf('dVignette'), '💀 Quand tu perds', 'Des effets plus sobres, ou rien du tout.'],
      ['#tab-celeb .card:last-child', '⏱ Quand ?', 'Seulement à la fin d\'une partie que tu regardes, jamais sur une partie déjà finie que tu revois.']],
    'tab-abtn': [[cardOf('fLichess'), '🐴 Le bouton d\'analyse', 'À la fin d\'une partie chess.com, un bouton envoie ta partie à l\'analyse, gratuitement et sans limite.'],
      [() => { const e = document.querySelector('input[name=amethod]'); return e && e.closest('.card'); }, '🔬 Ce qu\'il fait', 'Ouvrir Lichess, ou la revue de l\'extension (comme celle de chess.com), même 100 % sur ta machine.'],
      ['#mockPanel', '📍 Où il apparaît', 'Choisis sa place : la maquette montre le panneau de fin de partie de chess.com.'],
      ['#rvCard h2', '⚙️ Ta revue', 'La profondeur, l\'analyse à l\'aveugle, les coups « super brillants »… et une revue de démonstration pour tout voir.'],
      [cardOf('qEnabled'), '🚦 Le bilan gratuit de chess.com', 'Chess.com offre un bilan par jour : l\'extension grise son bouton quand il est utilisé.']],
    'tab-tools': [[cardOf('fStats'), '📊 Ton adversaire', 'Un petit widget avec ses infos publiques (Elo, ancienneté, résultats) à côté de son pseudo.'],
      [cardOf('fSession'), '📈 Ta journée', 'Tes victoires, nulles et défaites du jour, et une alerte après plusieurs défaites d\'affilée.'],
      [() => $('fTiltBlock').closest('label'), '⏸ La pause', 'Elle bloque seulement le lancement de nouvelles parties : tu peux continuer à naviguer, et une partie commencée n\'est jamais touchée.'],
      [cardOf('fPgn'), '📋 Copier le PGN', 'Un bouton dans la petite fenêtre de l\'extension copie les coups d\'une partie terminée.']],
    'tab-hub': [[cardOf('hubEnabled'), '🧭 Ton hub', 'Le bouton « ♟ Hub » sur chess.com. Chaque « ? » explique son réglage.'],
      ['#hubMini', '📍 Sa place', 'Le petit écran montre dans quel coin sera le bouton.'],
      ['#hubPresets', '🔗 Tes liens', 'Coche les sites à garder sous la main ; le badge dit s\'ils sont gratuits ou payants.'],
      ['#hubFoot', '🔘 Les boutons du bas', 'De 1 à 4 gros boutons, vers tes réglages ou la page Analyse.'],
      ['#hubPreview', '👁️ L\'aperçu', 'Le panneau tel qu\'il s\'ouvrira. Survole un réglage : sa partie s\'éclaire.']]
  };
  const shown = (e) => !!(e && e.getClientRects().length && e.getBoundingClientRect().height > 4);
  function tabTour(id) {
    if (!CX.Tour || CX.Tour.active()) return;
    if (id === 'tab-info' || !TAB_TOURS[id]) return startTour();
    window.scrollTo(0, 0);
    const steps = TAB_TOURS[id].concat([['#btn-tour-tab', '🎓 Quand tu veux', 'Ce bouton explique l\'onglet ouvert. La grande visite est dans « ℹ️ Info ».']])
      .map(([el, t, x]) => ({ el, title: CXU.tr(t), text: CXU.tr(x) }))
      .filter((s) => shown(typeof s.el === 'function' ? s.el() : document.querySelector(s.el)));
    CX.Tour.run(steps, { labels: { next: CXU.tr('Suivant →'), prev: CXU.tr('← Précédent'), skip: CXU.tr('Passer'), done: CXU.tr('C\'est parti !') } });
  }
  $('btn-tour-tab').addEventListener('click', () => { $('btn-tour-tab').classList.remove('new'); markTour({ btn: Date.now() }); const a = document.querySelector('.tab.active'); tabTour(a ? a.id : 'tab-info'); });
  /* hub: "?" opens the setting's help; hovering a setting lights up its part in the preview; the small screen shows the position */
  document.querySelectorAll('.qm[data-help]').forEach((q) => { q.title = CXU.tr('Afficher l\'aide'); q.addEventListener('click', (e) => { e.preventDefault(); const h = $(q.dataset.help); h.hidden = !h.hidden; q.classList.toggle('on', !h.hidden); }); });
  const hubLight = (sel, on) => { const r = $('hubPreview').shadowRoot; if (!r || !sel || sel === 'pill') return; r.querySelectorAll(sel).forEach((x) => x.classList.toggle('cxhl', on)); };
  document.querySelectorAll('#tab-hub [data-hubhl]').forEach((el) => { ['mouseenter', 'focusin'].forEach((t) => el.addEventListener(t, () => hubLight(el.dataset.hubhl, true))); ['mouseleave', 'focusout'].forEach((t) => el.addEventListener(t, () => hubLight(el.dataset.hubhl, false))); });
  const paintMini = () => { $('hubMini').className = 'miniscreen ' + (S.features.hub.position || 'top-right'); };
  /* the long explanations, folded under "ⓘ Read more": titles and settings first */
  document.querySelectorAll('.tab:not(#tab-info) .card p.hint').forEach((p) => {
    if (p.id || p.closest('details') || p.textContent.trim().length < 170) return;
    const d = document.createElement('details'); d.className = 'hintd'; d.innerHTML = '<summary></summary>'; d.firstChild.textContent = CXU.tr('ⓘ En savoir plus'); p.replaceWith(d); d.appendChild(p);
  });

  /* ---------- chargement ---------- */
  if (hasChrome) {
    const res = await new Promise((ok) => chrome.storage.local.get(['chessSettings', 'chessThemes', 'chessAnalysisProfile'], ok));
    S = CX.migrate(res.chessSettings); L = Array.isArray(res.chessThemes) ? res.chessThemes : [];
    hubUser = (res.chessAnalysisProfile && res.chessAnalysisProfile.platform !== 'lichess' && res.chessAnalysisProfile.username) || '';
  } else {
    try { S = CX.migrate(JSON.parse(localStorage.getItem('chessSettings'))); L = JSON.parse(localStorage.getItem('chessThemes')) || []; } catch (e) { /* default */ }
  }
  CX.FX.attach(() => S, { live: () => true, force: true });
  savedJSON = JSON.stringify(S); savedLibJSON = JSON.stringify(L);
  syncForm(); renderLibrary(); reset(); renderPreview(); loadUsed(); updateDirty(); setMockClock(30); paintMini();
  /* the 🗃️ Library window (options/catalog-ui.js): it reads, lightens and puts its images through this small API */
  if (window.CXCatalogUI) window.CXCatalogUI.init({
    get S() { return S; }, optimize, LIM, status,
    themeName: () => S.activeThemeName || '',
    /* p: { background?, boardBackground?, pieces? } (data: URLs, '' = the site's); what is not given stays as it is */
    applyParts(p, name) {
      const t = S.theme;
      if (p.background !== undefined) { t.background.imageUrl = p.background || ''; if (p.background) t.background.type = 'image'; else if (t.background.type === 'image') t.background.type = 'none'; }
      if (p.boardBackground !== undefined) { t.board.boardBgImage = p.boardBackground || ''; if (p.boardBackground) t.board.mode = 'image'; else if (t.board.mode === 'image') t.board.mode = 'default'; }
      if (p.pieces) CX.PIECE_KEYS.forEach((k) => { if (p.pieces[k] !== undefined) t.pieces[k] = p.pieces[k] || ''; });
      S.activeThemeId = null; if (name) S.activeThemeName = name;
      syncForm(); renderLibrary(); changed();
    },
    addTheme(name, parsed) { const t = themeOf(String(name).slice(0, 40), parsed); L.push(t); libDirty = true; applyThemeEntry(t); return t; },
    onCard(fn) { cardHooks.push(fn); renderLibrary(); }
  });
  if (location.hash === '#tour') { history.replaceState(null, '', location.pathname + '#bienvenue'); setTimeout(startTour, 400); } // from the installation page
  if (hasChrome) chrome.storage.local.get('cxTour', (r) => {
    const t = (r && r.cxTour) || {};
    if (t.welcome) { // set at installation; seen once, it is over (the next opening shows "ℹ️ Info")
      welcomeMode(true); if (!hashInfo && !lastTab) openTab('tab-info', true);
      chrome.storage.local.set({ cxTour: Object.assign({}, t, { welcome: 0 }) });
    }
    $('btn-tour-tab').classList.toggle('new', !(t.studio || t.btn)); // a small green dot until the tour has been opened once
  });
})();
