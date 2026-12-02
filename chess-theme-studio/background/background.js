// Background service worker
importScripts('../shared/ratingstats.js', '../shared/library.js', '../analyse/drill.js');

// 1er lancement : on demande le pseudo Chess.com et la langue parlée (une seule fois)
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;
  const r = await chrome.storage.local.get(['chessAnalysisProfile', 'chessWelcomeSeen', 'cxTour']);
  // la 1re ouverture du Studio montre la page « 👋 Bienvenue » en tête ; ensuite elle redevient « ℹ️ Info », en bas du menu
  await chrome.storage.local.set({ cxTour: Object.assign({}, r.cxTour, { welcome: 1 }) });
  if (!(r.chessAnalysisProfile && r.chessAnalysisProfile.username) && !r.chessWelcomeSeen) chrome.tabs.create({ url: chrome.runtime.getURL('welcome/welcome.html') });
});

const GAME_ID = /^[A-Za-z0-9]{8}$/;

/* paramètres de la page de revue : sens de l'échiquier, pseudos et classements lus sur chess.com */
function reviewUrl(base, msg) {
  const q = new URLSearchParams(Object.assign({}, base, { o: msg.black ? 'b' : 'w' }));
  ['w', 'b'].forEach((c) => { const p = (msg.players || {})[c] || {}; if (/^[\w-]{2,30}$/.test(p.name || '')) q.set(c + 'n', p.name); if (p.rating > 0 && p.rating < 4000) q.set(c + 'r', p.rating); });
  return chrome.runtime.getURL('review/review.html?' + q);
}

/* cadence, vainqueur et date d'une partie chess.com (son archive publique) : pour ranger la revue dans l'historique, la filtrer par
   cadence et compter les résultats du bilan. Le bouton 🔬 d'une liste les envoie (msg.game) ; depuis la page d'une partie, on les
   cherche dans les 6 derniers mois de l'archive du joueur. La revue les lit au moment de s'enregistrer (cxInfo:<partie>). */
const CC_DRAW = /^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
/* black : tu avais les Noirs (pour savoir qui a perdu au temps) ; clk : temps restant après chaque demi-coup (pendule du PGN) */
const ccInfoOf = (g, black) => {
  const wr = String((g.white && g.white.result) || ''), br = String((g.black && g.black.result) || ''), mine = black ? br : wr, theirs = black ? wr : br;
  return { tc: CX.Lib.tcOf(g.time_class), w: wr === 'win' ? 'white' : br === 'win' ? 'black' : CC_DRAW.test(wr) || CC_DRAW.test(br) ? 'draw' : null, t: Math.max(0, +g.end_time || 0) * 1000,
    clk: CX.Lib.clocksOf(g.pgn), tcs: CX.Lib.tcParse(g.time_control) ? String(g.time_control) : null, flag: mine === 'timeout' ? 'me' : theirs === 'timeout' ? 'opp' : null };
};
async function gameInfo(msg, cc) {
  if (msg.game && typeof msg.game === 'object') return ccInfoOf(msg.game, !!msg.black);
  const id = cc.split('/')[1], c = msg.black ? 'b' : 'w', name = msg.players && msg.players[c] && msg.players[c].name;
  if (!/^[\w-]{2,30}$/.test(name || '')) return null;
  try {
    const arch = (await (await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`)).json()).archives || [];
    for (const m of arch.slice(-6).reverse()) { // les 6 derniers mois (une partie revue depuis sa page peut être ancienne)
      const g = ((await (await fetch(m)).json()).games || []).find((x) => String(x.url || '').endsWith('/' + id));
      if (g) return ccInfoOf(g, !!msg.black);
    }
  } catch (e) { /* hors ligne ou API indisponible : la revue se fait quand même */ }
  return null;
}

/* clic sur le bouton d'analyse : tout se décide ici (la méthode est lue dans le stockage à chaque clic, la page chess.com n'a rien à savoir) */
async function analyzeGame(msg, sender) {
  const st = (await chrome.storage.local.get('chessSettings')).chessSettings, chosen = st && st.features && st.features.autoLichessAnalysis && st.features.autoLichessAnalysis.method;
  const method = chosen === 'site' || chosen === 'local' ? chosen : 'simple';
  const near = sender.tab ? { index: sender.tab.index + 1, openerTabId: sender.tab.id } : {};
  const sans = msg.pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(Boolean);
  const cc = /^(live|daily)\/\d{4,15}$/.test(msg.cc || '') ? msg.cc : null; // la partie chess.com, pour la retrouver dans l'historique
  const info = method !== 'simple' && cc ? gameInfo(msg, cc) : Promise.resolve(null);
  info.then((x) => x && chrome.storage.session.set({ ['cxInfo:' + cc]: x })).catch(() => {});
  if (method !== 'simple') { // partie déjà analysée (revue ou analyse de parties) : on la rouvre, sans Lichess ni nouveau calcul
    const known = await CX.Lib.find({ cc, mh: CX.Lib.hash(sans) });
    if (known) {
      await chrome.tabs.create({ url: reviewUrl({ saved: known.key }, msg), active: true, ...near });
      // revue d'avant la v2.17 : on complète sa cadence et son résultat
      info.then((x) => { if (x && (!known.tc || (!known.winner && !known.status))) return CX.Lib.update(known.key, Object.assign({ tc: known.tc || x.tc }, !known.winner && !known.status && x.w ? (x.w === 'draw' ? { status: 'draw' } : { winner: x.w }) : {})); }).catch(() => {});
      return { method: 'saved' };
    }
  }
  if (method === 'local') { // revue 100 % locale : rien n'est envoyé à Lichess, Stockfish tourne dans la page de revue
    const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const eco = /^https:\/\/www\.chess\.com\/openings\/[^\s?#]{1,300}$/.test(msg.eco || '') ? msg.eco : ''; // ouverture et fin de théorie selon chess.com
    await chrome.storage.session.set({ ['cxLocal:' + key]: { sans, eco, cc } });
    await chrome.tabs.create({ url: reviewUrl({ local: key }, msg), active: true, ...near });
    return { method };
  }
  const res = await fetch('https://lichess.org/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: 'pgn=' + encodeURIComponent(msg.pgn)
  });
  if (res.status === 429) return { error: 'rate' };
  // on lit le champ id : la forme de l'url a déjà changé chez Lichess (lichess.org/<id> puis lichess.org/game/<id>)
  const data = await res.json().catch(() => null), gid = data && [data.id, String(data.url || '').split('/').pop()].find((x) => GAME_ID.test(x || ''));
  if (!gid) { console.warn('[Chess Theme Studio] réponse inattendue de Lichess :', res.status, data); return { error: 'import', status: res.status }; }
  // /white ou /black directement : /game/<id> seul redirige, perd la couleur et peut déclencher la vérification Cloudflare de Lichess
  const page = /^https:\/\/lichess\.org\//.test(data.url || '') ? data.url : 'https://lichess.org/game/' + gid;
  // le script de lichess.org lit ce repère pour demander l'analyse et orienter le plateau
  const url = `${page}/${msg.black ? 'black' : 'white'}#cc-auto-analyse${msg.black ? '&flip' : ''}`;
  if (method === 'simple') { await chrome.tabs.create({ url, active: true, ...near }); return { method }; }
  // revue style chess.com : page de revue au premier plan + onglet Lichess en arrière-plan (il demande l'analyse)
  try {
    await chrome.tabs.create({ url: reviewUrl(cc ? { id: gid, cc } : { id: gid }, msg), active: true, ...near });
  } catch (e) { // pas de revue possible : au moins Lichess, au premier plan
    await chrome.tabs.create({ url, active: true, ...near });
    return { method: 'simple', fallback: true };
  }
  const lt = await chrome.tabs.create({ url, active: false, ...(sender.tab ? { index: sender.tab.index + 2, openerTabId: sender.tab.id } : {}) });
  await chrome.storage.session.set({ ['cxReviewTab:' + gid]: lt.id });
  return { method };
}

/* ================================================================ nombre à faire sur l'icône : la séance du jour (positions du jour + sorties du livre)
   cxDrillInfo / cxOpInfo sont écrits par la page Analyse et par l'analyse automatique ; cxBadge === false : rien sur l'icône */
async function paintBadge() {
  try {
    const r = await chrome.storage.local.get(['cxDrillInfo', 'cxOpInfo', 'cxBadge']);
    const n = r.cxBadge === false ? 0 : CXDrill.sessionCount(r.cxDrillInfo, r.cxOpInfo, Date.now());
    await chrome.action.setBadgeText({ text: n ? String(n) : '' });
    if (n) await chrome.action.setBadgeBackgroundColor({ color: '#81b64c' });
  } catch (e) { /* pas d'icône (tests) */ }
}
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c.cxDrillInfo || c.cxOpInfo || c.cxBadge)) paintBadge(); });

/* ================================================================ analyse automatique de tes parties terminées
   Réglage cxAuto = { on (non par défaut : à cocher dans « Analyse de parties »), mode: 'play' (dès que tu ne joues pas) | 'idle' (seulement quand l'ordinateur est inactif) } ;
   état cxAutoState = { running, at, done, added, total, error, stopped } (affiché dans la page Analyse).
   Le travail se fait dans un document hors écran (offscreen/offscreen.html : Stockfish dans un Worker). Une partie en cours dans ce
   navigateur (chess.com, Lichess : le script de la page le redit toutes les 20 s) referme ce document tout de suite et empêche d'en
   relancer un : le moteur ne tourne jamais pendant une partie. */
const OFF = 'offscreen/offscreen.html', AUTO_N = 10, AUTO_GAP = 5 * 60000, AUTO_MAX = 30 * 60000;
const autoCfg = async () => Object.assign({ on: false, mode: 'play' }, (await chrome.storage.local.get('cxAuto')).cxAuto);
const autoState = async () => (await chrome.storage.local.get('cxAutoState')).cxAutoState || {};
const liveTabs = async () => (await chrome.storage.session.get('cxLive')).cxLive || {};
async function liveNow() { const r = await liveTabs(), now = Date.now(); return Object.keys(r).some((k) => r[k] > now); }
async function hasDoc() { try { return (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0; } catch (e) { return false; } }
const fromOffscreen = (sender) => !!sender && !sender.tab && String(sender.url || '').startsWith(chrome.runtime.getURL(OFF));
async function stopAuto(why) {
  if (!(await hasDoc())) return false;
  try { await chrome.offscreen.closeDocument(); } catch (e) { /* déjà fermé */ }
  const s = await autoState();
  await chrome.storage.local.set({ cxAutoState: Object.assign({}, s, { running: false, stopped: why || 'stop', done: Date.now() }) });
  return true;
}
let starting = null;
/* force : bouton « Vérifier maintenant » (même désactivée, même juste après une vérification) ; jamais pendant une partie */
function maybeRun(force) {
  if (starting) return starting;
  starting = (async () => {
    const cfg = await autoCfg();
    if (!cfg.on && !force) return 'off';
    if (await liveNow()) return 'live';
    const s = await autoState();
    if (await hasDoc()) { if (s.running && Date.now() - (s.at || 0) > AUTO_MAX) await stopAuto('timeout'); else return 'running'; }
    const prof = (await chrome.storage.local.get('chessAnalysisProfile')).chessAnalysisProfile;
    if (!prof || !prof.username) return 'nouser';
    let engines = 1;
    if (cfg.mode === 'idle') {
      const q = await chrome.idle.queryState(120);
      if (q === 'active' && !force) return 'active';
      if (q !== 'active') engines = Math.max(1, Math.min(6, Math.floor((navigator.hardwareConcurrency || 4) / 2))); // personne devant l'écran : la moitié des cœurs
    }
    if (!force && s.done && Date.now() - s.done < AUTO_GAP) return 'recent';
    await chrome.storage.local.set({ cxAutoState: { running: true, at: Date.now(), total: s.total || 0, last: s.done ? { done: s.done, added: s.added || 0 } : null } });
    await chrome.offscreen.createDocument({ url: `${OFF}?n=${AUTO_N}&e=${engines}`, reasons: ['WORKERS'], justification: 'Stockfish (WebAssembly, dans un Worker) analyse tes parties terminées.' });
    return 'started';
  })().catch((e) => 'error: ' + e.message).finally(() => { starting = null; });
  return starting;
}
/* une partie en cours dans un onglet (on) ou plus (off) ; la fin d'une partie : une vérification une minute plus tard (le temps qu'elle arrive dans l'API) */
async function setLive(tabId, on) {
  const r = await liveTabs(), had = r[tabId] != null;
  if (on) r[tabId] = Date.now() + 60000; else if (had) delete r[tabId]; else return;
  await chrome.storage.session.set({ cxLive: r });
  if (on) { await stopAuto('live'); return; }
  if (!(await liveNow())) chrome.alarms.create('cxAutoSoon', { delayInMinutes: 1 });
}
chrome.tabs.onRemoved.addListener((id) => { setLive(id, false).catch(() => {}); });
function setupTimers() {
  chrome.alarms.create('cxAutoTick', { periodInMinutes: 30 });
  try { chrome.idle.setDetectionInterval(120); } catch (e) { /* rien */ }
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'cxAutoTick') { paintBadge(); maybeRun(false); } // les cartes arrivent à leur date avec le temps
  if (a.name === 'cxAutoSoon') maybeRun(false);
});
chrome.idle.onStateChanged.addListener(async (q) => {
  const cfg = await autoCfg(); if (!cfg.on || cfg.mode !== 'idle') return;
  if (q === 'active') stopAuto('active'); else maybeRun(false);
});
chrome.runtime.onStartup.addListener(async () => {
  setupTimers(); paintBadge();
  const s = await autoState(); if (s.running && !(await hasDoc())) await chrome.storage.local.set({ cxAutoState: Object.assign({}, s, { running: false }) });
  chrome.alarms.create('cxAutoSoon', { delayInMinutes: 2 });
});
chrome.runtime.onInstalled.addListener(() => { setupTimers(); paintBadge(); });

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return;
  // document hors écran (analyse automatique) : il lit et écrit le stockage par ici
  if (msg.type === 'CX_STORE' && fromOffscreen(sender)) {
    const st = chrome.storage.local, op = msg.op;
    (op === 'get' ? st.get(msg.arg) : op === 'set' ? st.set(msg.arg).then(() => true) : op === 'remove' ? st.remove(msg.arg).then(() => true) : Promise.resolve(null)).then(reply, () => reply(null));
    return true;
  }
  if (msg.type === 'CX_AUTO_DONE' && fromOffscreen(sender)) {
    autoState().then((s) => { const x = Object.assign({}, msg.state, { running: false, total: (s.total || 0) + ((msg.state && msg.state.added) || 0) }); return chrome.storage.local.set({ cxAutoState: x }); })
      .then(() => chrome.offscreen.closeDocument()).catch(() => {});
    return;
  }
  if (msg.type === 'CX_LIVE' && sender.tab) { setLive(sender.tab.id, !!msg.on).catch(() => {}); return; } // partie en cours (script de chess.com / Lichess)
  if (msg.type === 'CX_AUTO_NOW') { maybeRun(true).then(reply); return true; }            // bouton « Vérifier maintenant » de la page Analyse
  if (msg.type === 'CX_AUTO_STOP') { stopAuto('user').then(reply); return true; }
  if (msg.type === 'CX_OPEN_SESSION') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#session') }); // hub : « Séance du jour »
  if (msg.type === 'CX_OPEN_OPTIONS') chrome.runtime.openOptionsPage();
  if (msg.type === 'CX_ANALYZE' && typeof msg.pgn === 'string') {
    analyzeGame(msg, sender).then(reply).catch(() => reply({ error: 'network' }));
    return true;
  }
  // la revue est prête : on referme l'onglet Lichess ouvert pour elle (si l'option est cochée côté page)
  if (msg.type === 'CX_REVIEW_DONE' && GAME_ID.test(String(msg.id || ''))) {
    const key = 'cxReviewTab:' + msg.id;
    chrome.storage.session.get(key).then((r) => {
      if (r[key] != null) chrome.tabs.remove(r[key], () => void chrome.runtime.lastError);
      return chrome.storage.session.remove(key);
    });
    return;
  }
  if (msg.type === 'CX_OPEN_ANALYSE') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html') });
  if (msg.type === 'CX_OPEN_DRILL') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#drill') }); // hub : « Positions du jour »
  if (msg.type === 'CX_OPEN_TAB' && ['open', 'ana', 'revues', 'prog'].includes(msg.tab)) chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#' + msg.tab) }); // hub : boutons du bas
  if (msg.type === 'CX_OPEN_REVIEWS') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#revues') }); // « Mes revues » : la bibliothèque de la page Analyse
  // carte Elo du hub : le service worker fait les appels API (pas de souci de CORS depuis la page) et met en cache
  if (msg.type === 'CX_RATING') { CXR.get().then(reply).catch(() => reply(null)); return true; }
  if (msg.type === 'CX_RATING_NEXT') {
    CXR.get().then((res) => { if (res && res.platform) return chrome.storage.local.set({ chessPopupKind: CXR.next(res.platform, res.kind) }); }).then(() => reply(true)).catch(() => reply(false));
    return true;
  }
});
