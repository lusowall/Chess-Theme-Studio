// Background service worker
importScripts('../shared/ratingstats.js', '../shared/library.js', '../analyse/drill.js');

// first launch: ask for the Chess.com username and the spoken language (only once)
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;
  const r = await chrome.storage.local.get(['chessAnalysisProfile', 'chessWelcomeSeen', 'cxTour']);
  // the first opening of the Studio shows the "👋 Welcome" page at the top; afterwards it becomes "ℹ️ Info" again, at the bottom of the menu
  await chrome.storage.local.set({ cxTour: Object.assign({}, r.cxTour, { welcome: 1 }) });
  if (!(r.chessAnalysisProfile && r.chessAnalysisProfile.username) && !r.chessWelcomeSeen) chrome.tabs.create({ url: chrome.runtime.getURL('welcome/welcome.html') });
});

const GAME_ID = /^[A-Za-z0-9]{8}$/;

/* review page parameters: board orientation, usernames and ratings read on chess.com */
function reviewUrl(base, msg) {
  const q = new URLSearchParams(Object.assign({}, base, { o: msg.black ? 'b' : 'w' }));
  ['w', 'b'].forEach((c) => { const p = (msg.players || {})[c] || {}; if (/^[\w-]{2,30}$/.test(p.name || '')) q.set(c + 'n', p.name); if (p.rating > 0 && p.rating < 4000) q.set(c + 'r', p.rating); });
  return chrome.runtime.getURL('review/review.html?' + q);
}

/* time control, winner and date of a chess.com game (its public archive): to file the review in the history, filter it by
   time control and count the report's results. A list's 🔬 button sends them (msg.game); from a game's page, they are
   looked up in the last 6 months of the player's archive. The review reads them when it saves (cxInfo:<game>). */
const CC_DRAW = /^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
/* black: you had Black (to know who lost on time); clk: time left after each ply (PGN clock) */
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
    for (const m of arch.slice(-6).reverse()) { // the last 6 months (a game reviewed from its page can be old)
      const g = ((await (await fetch(m)).json()).games || []).find((x) => String(x.url || '').endsWith('/' + id));
      if (g) return ccInfoOf(g, !!msg.black);
    }
  } catch (e) { /* offline or API unavailable: the review still runs */ }
  return null;
}

/* click on the analysis button: everything is decided here (the method is read from storage at each click, the chess.com page needs to know nothing) */
async function analyzeGame(msg, sender) {
  const st = (await chrome.storage.local.get('chessSettings')).chessSettings, chosen = st && st.features && st.features.autoLichessAnalysis && st.features.autoLichessAnalysis.method;
  const method = chosen === 'site' || chosen === 'local' ? chosen : 'simple';
  const near = sender.tab ? { index: sender.tab.index + 1, openerTabId: sender.tab.id } : {};
  const sans = msg.pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(Boolean);
  const cc = /^(live|daily)\/\d{4,15}$/.test(msg.cc || '') ? msg.cc : null; // the chess.com game, to find it in the history
  const info = method !== 'simple' && cc ? gameInfo(msg, cc) : Promise.resolve(null);
  info.then((x) => x && chrome.storage.session.set({ ['cxInfo:' + cc]: x })).catch(() => {});
  if (method !== 'simple') { // game already analysed (review or game analysis): it is reopened, without Lichess or a new computation
    const known = await CX.Lib.find({ cc, mh: CX.Lib.hash(sans) });
    if (known) {
      await chrome.tabs.create({ url: reviewUrl({ saved: known.key }, msg), active: true, ...near });
      // review from before v2.17: its time control and result are completed
      info.then((x) => { if (x && (!known.tc || (!known.winner && !known.status))) return CX.Lib.update(known.key, Object.assign({ tc: known.tc || x.tc }, !known.winner && !known.status && x.w ? (x.w === 'draw' ? { status: 'draw' } : { winner: x.w }) : {})); }).catch(() => {});
      return { method: 'saved' };
    }
  }
  if (method === 'local') { // 100% local review: nothing is sent to Lichess, Stockfish runs in the review page
    const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const eco = /^https:\/\/www\.chess\.com\/openings\/[^\s?#]{1,300}$/.test(msg.eco || '') ? msg.eco : ''; // opening and end of theory according to chess.com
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
  // read the id field: the url shape already changed at Lichess (lichess.org/<id> then lichess.org/game/<id>)
  const data = await res.json().catch(() => null), gid = data && [data.id, String(data.url || '').split('/').pop()].find((x) => GAME_ID.test(x || ''));
  if (!gid) { console.warn('[Chess Theme Studio] réponse inattendue de Lichess :', res.status, data); return { error: 'import', status: res.status }; }
  // /white or /black directly: /game/<id> alone redirects, loses the colour and can trigger Lichess's Cloudflare check
  const page = /^https:\/\/lichess\.org\//.test(data.url || '') ? data.url : 'https://lichess.org/game/' + gid;
  // the lichess.org script reads this marker to request the analysis and orient the board
  const url = `${page}/${msg.black ? 'black' : 'white'}#cc-auto-analyse${msg.black ? '&flip' : ''}`;
  if (method === 'simple') { await chrome.tabs.create({ url, active: true, ...near }); return { method }; }
  // chess.com-style review: review page in front + Lichess tab in the background (it requests the analysis)
  try {
    await chrome.tabs.create({ url: reviewUrl(cc ? { id: gid, cc } : { id: gid }, msg), active: true, ...near });
  } catch (e) { // no review possible: at least Lichess, in front
    await chrome.tabs.create({ url, active: true, ...near });
    return { method: 'simple', fallback: true };
  }
  const lt = await chrome.tabs.create({ url, active: false, ...(sender.tab ? { index: sender.tab.index + 2, openerTabId: sender.tab.id } : {}) });
  await chrome.storage.session.set({ ['cxReviewTab:' + gid]: lt.id });
  return { method };
}

/* ================================================================ number to do on the icon: the daily session (positions of the day + book exits)
   cxDrillInfo / cxOpInfo are written by the Analysis page and by the automatic analysis; cxBadge === false: nothing on the icon */
async function paintBadge() {
  try {
    const r = await chrome.storage.local.get(['cxDrillInfo', 'cxOpInfo', 'cxBadge']);
    const n = r.cxBadge === false ? 0 : CXDrill.sessionCount(r.cxDrillInfo, r.cxOpInfo, Date.now());
    await chrome.action.setBadgeText({ text: n ? String(n) : '' });
    if (n) await chrome.action.setBadgeBackgroundColor({ color: '#81b64c' });
  } catch (e) { /* no icon (tests) */ }
}
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c.cxDrillInfo || c.cxOpInfo || c.cxBadge)) paintBadge(); });

/* ================================================================ automatic analysis of your finished games
   Setting cxAuto = { on (off by default: to tick in "Game analysis"), mode: 'play' (whenever you are not playing) | 'idle' (only when the computer is idle) };
   state cxAutoState = { running, at, done, added, total, error, stopped } (shown in the Analysis page).
   The work happens in an offscreen document (offscreen/offscreen.html: Stockfish in a Worker). A game in progress in this
   browser (chess.com, Lichess: the page's script says it again every 20 s) closes that document right away and prevents
   starting another one: the engine never runs during a game. */
const OFF = 'offscreen/offscreen.html', AUTO_N = 10, AUTO_GAP = 5 * 60000, AUTO_MAX = 30 * 60000;
const autoCfg = async () => Object.assign({ on: false, mode: 'play' }, (await chrome.storage.local.get('cxAuto')).cxAuto);
const autoState = async () => (await chrome.storage.local.get('cxAutoState')).cxAutoState || {};
const liveTabs = async () => (await chrome.storage.session.get('cxLive')).cxLive || {};
async function liveNow() { const r = await liveTabs(), now = Date.now(); return Object.keys(r).some((k) => r[k] > now); }
async function hasDoc() { try { return (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0; } catch (e) { return false; } }
const fromOffscreen = (sender) => !!sender && !sender.tab && String(sender.url || '').startsWith(chrome.runtime.getURL(OFF));
async function stopAuto(why) {
  if (!(await hasDoc())) return false;
  try { await chrome.offscreen.closeDocument(); } catch (e) { /* already closed */ }
  const s = await autoState();
  await chrome.storage.local.set({ cxAutoState: Object.assign({}, s, { running: false, stopped: why || 'stop', done: Date.now() }) });
  return true;
}
let starting = null;
/* force: "Check now" button (even when disabled, even right after a check); never during a game */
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
      if (q !== 'active') engines = Math.max(1, Math.min(6, Math.floor((navigator.hardwareConcurrency || 4) / 2))); // nobody in front of the screen: half of the cores
    }
    if (!force && s.done && Date.now() - s.done < AUTO_GAP) return 'recent';
    await chrome.storage.local.set({ cxAutoState: { running: true, at: Date.now(), total: s.total || 0, last: s.done ? { done: s.done, added: s.added || 0 } : null } });
    await chrome.offscreen.createDocument({ url: `${OFF}?n=${AUTO_N}&e=${engines}`, reasons: ['WORKERS'], justification: 'Stockfish (WebAssembly, dans un Worker) analyse tes parties terminées.' });
    return 'started';
  })().catch((e) => 'error: ' + e.message).finally(() => { starting = null; });
  return starting;
}
/* a game in progress in a tab (on) or not any more (off); the end of a game: a check one minute later (the time it takes to reach the API) */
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
  try { chrome.idle.setDetectionInterval(120); } catch (e) { /* nothing */ }
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'cxAutoTick') { paintBadge(); maybeRun(false); } // the cards reach their date over time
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
  // offscreen document (automatic analysis): it reads and writes storage through here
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
  if (msg.type === 'CX_LIVE' && sender.tab) { setLive(sender.tab.id, !!msg.on).catch(() => {}); return; } // ongoing game (chess.com / Lichess script)
  if (msg.type === 'CX_AUTO_NOW') { maybeRun(true).then(reply); return true; }            // Analysis page "Check now" button
  if (msg.type === 'CX_AUTO_STOP') { stopAuto('user').then(reply); return true; }
  if (msg.type === 'CX_OPEN_SESSION') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#session') }); // hub: "Daily session"
  if (msg.type === 'CX_OPEN_OPTIONS') chrome.runtime.openOptionsPage();
  if (msg.type === 'CX_ANALYZE' && typeof msg.pgn === 'string') {
    analyzeGame(msg, sender).then(reply).catch(() => reply({ error: 'network' }));
    return true;
  }
  // the review is ready: close the Lichess tab opened for it (if the option is ticked on the page side)
  if (msg.type === 'CX_REVIEW_DONE' && GAME_ID.test(String(msg.id || ''))) {
    const key = 'cxReviewTab:' + msg.id;
    chrome.storage.session.get(key).then((r) => {
      if (r[key] != null) chrome.tabs.remove(r[key], () => void chrome.runtime.lastError);
      return chrome.storage.session.remove(key);
    });
    return;
  }
  if (msg.type === 'CX_OPEN_ANALYSE') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html') });
  if (msg.type === 'CX_OPEN_DRILL') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#drill') }); // hub: "Positions of the day"
  if (msg.type === 'CX_OPEN_TAB' && ['open', 'ana', 'revues', 'prog'].includes(msg.tab)) chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#' + msg.tab) }); // hub: bottom buttons
  if (msg.type === 'CX_OPEN_REVIEWS') chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#revues') }); // "My reviews": the Analysis page library
  // hub rating card: the service worker makes the API calls (no CORS issue from the page) and caches them
  if (msg.type === 'CX_RATING') { CXR.get().then(reply).catch(() => reply(null)); return true; }
  if (msg.type === 'CX_RATING_NEXT') {
    CXR.get().then((res) => { if (res && res.platform) return chrome.storage.local.set({ chessPopupKind: CXR.next(res.platform, res.kind) }); }).then(() => reply(true)).catch(() => reply(false));
    return true;
  }
});
