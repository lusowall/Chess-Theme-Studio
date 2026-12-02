/* 1st launch: Chess.com username + spoken language (English by default). */
(function () {
  'use strict';
  const A = globalThis.CXA, T = A.t, $ = (id) => document.getElementById(id);
  const store = { get: (k) => new Promise((r) => chrome.storage.local.get(k, r)), set: (o) => new Promise((r) => chrome.storage.local.set(o, r)) };
  const say = (m, bad) => { $('msg').textContent = m || ''; $('msg').className = 'msg' + (bad ? ' err' : ''); };
  A.extend({
    wlTourT: { fr: 'Visite guidée (1 min)', en: 'Guided tour (1 min)' },
    wlTour: { fr: 'En 1 minute, je te montre tout ce que fait l\'extension, comme le tutoriel d\'un jeu.', en: 'In 1 minute, I show you everything the extension does, like a game tutorial.' },
    wlTourGo: { fr: 'Commencer la visite', en: 'Start the tour' }, wlTourNo: { fr: 'Plus tard', en: 'Later' },
    wlTourNote: { fr: 'Tu la retrouves à tout moment avec le bouton « 🎓 Visite guidée », en haut du Studio.', en: 'You can find it any time with the “🎓 Guided tour” button at the top of the Studio.' }
  });
  // the tour (or "Later"): this tab becomes the Studio, on its "👋 Welcome" page (then "ℹ️ Info")
  const toStudio = (hash) => { location.href = chrome.runtime.getURL('options/options.html' + hash); };
  // the tour is offered: the account buttons ("Start" / "Later") fade out so as not to duplicate the tour's own;
  // they come back if the username is edited again
  const showTour = () => { $('after').hidden = false; $('go').parentNode.hidden = true; $('open').focus(); };

  function paint() {
    document.documentElement.lang = A.getLang();
    $('t-title').textContent = T('wlTitle'); $('t-sub').textContent = T('wlSub'); $('t-lang').textContent = T('wlLang'); $('t-langhint').textContent = T('wlLangHint');
    $('t-user').textContent = T('wlUser'); $('go').textContent = T('wlGo'); $('skip').textContent = T('wlSkip'); $('open').textContent = T('wlTourGo'); $('later').textContent = T('wlTourNo'); $('t-tourT').textContent = T('wlTourT'); $('t-tour').textContent = T('wlTour'); $('t-tourNote').textContent = T('wlTourNote'); $('t-pin').textContent = T('wlPinTitle'); $('t-pinhow').textContent = T('wlPinHow'); $('t-pinok').textContent = T('wlPinned');
    document.title = 'Chess Theme Studio';
  }
  async function init() {
    const r = await store.get(['chessAnalysisProfile']), prof = r.chessAnalysisProfile || {};
    $('lang').innerHTML = A.UI_LANGS.map((l) => `<option value="${l}">${A.LANG_NAMES[l]}</option>`).join('');
    $('lang').value = A.UI_LANGS.includes(prof.uiLang) ? prof.uiLang : 'en';   // English by default
    A.setLang($('lang').value); $('user').value = prof.username || ''; paint();
    $('lang').addEventListener('change', () => { A.setLang($('lang').value); paint(); });
    $('user').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('go').click(); });
    $('user').addEventListener('input', () => { $('go').parentNode.hidden = false; });
    // without an account ("Skip") or after saving it: the guided tour is offered
    $('skip').addEventListener('click', async () => {
      // no account, but the language chosen here applies to everything else (Studio, guided tour…)
      const old = (await store.get(['chessAnalysisProfile'])).chessAnalysisProfile || {}, lang = $('lang').value;
      await store.set({ chessWelcomeSeen: true, chessAnalysisProfile: Object.assign({}, old, { uiLang: lang, langPref: lang }) }); say(''); showTour();
    });
    $('open').addEventListener('click', () => toStudio('#tour'));
    $('later').addEventListener('click', async () => { const r = await store.get(['cxTour']); await store.set({ cxTour: Object.assign({}, r.cxTour, { studio: Date.now() }) }); toStudio('#bienvenue'); });
    $('go').addEventListener('click', async () => {
      const u = $('user').value.trim(); if (!u) return say(T('wlNeed'), true);
      $('go').disabled = true; say(T('wlChecking'));
      let country = null, name = u;
      try {
        const res = await fetch('https://api.chess.com/pub/player/' + encodeURIComponent(u.toLowerCase()));
        if (res.status === 404) { say(T('wlNotFound'), true); $('go').disabled = false; return; }
        if (res.ok) { const d = await res.json(); name = d.username || u; country = d.country ? String(d.country).split('/').pop() : null; }
      } catch (e) { /* offline: save anyway */ }
      const old = (await store.get(['chessAnalysisProfile'])).chessAnalysisProfile || {};
      const lang = $('lang').value;
      await store.set({ chessAnalysisProfile: Object.assign({ rapidN: 10 }, old, { platform: 'chesscom', username: name, uiLang: lang, langPref: lang, country }), chessWelcomeSeen: true, chessProfileCache: null });
      say(T('wlDone')); showTour(); $('go').disabled = false;
    });
  }
  /* Chrome does not let an extension pin itself: we detect whether it is done and explain otherwise */
  async function watchPin() {
    if (!(chrome.action && chrome.action.getUserSettings)) return;
    let timer = null;
    const check = async () => {
      try {
        const on = !!(await chrome.action.getUserSettings()).isOnToolbar;
        $('pin').hidden = false; $('pin').classList.toggle('done', on); $('t-pin').hidden = on; $('t-pinhow').hidden = on; $('t-pinok').hidden = !on;
        if (on && timer) { clearInterval(timer); timer = null; }
      } catch (e) { $('pin').hidden = true; if (timer) { clearInterval(timer); timer = null; } }
    };
    await check(); timer = setInterval(check, 1500);
  }
  init(); watchPin();
})();
