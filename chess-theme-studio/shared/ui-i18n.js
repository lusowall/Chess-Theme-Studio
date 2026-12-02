/* Langue globale de l'extension (réglages, hub, widgets, popup). Source unique : chessAnalysisProfile.uiLang (modifiable partout).
   Dictionnaires : CXU.HTML (pages HTML, clés data-i18n) et CXU.EN (textes JS : clé = texte français). Langues sans dictionnaire -> anglais. */
(function (root) {
  'use strict';
  const U = (root.CXU = root.CXU || {});
  U.LANGS = ['fr', 'en', 'es', 'ru', 'pt', 'de', 'tr', 'it', 'pl', 'hi', 'id'];
  U.NAMES = { fr: 'Français', en: 'English', es: 'Español', ru: 'Русский', pt: 'Português', de: 'Deutsch', tr: 'Türkçe', it: 'Italiano', pl: 'Polski', hi: 'हिन्दी', id: 'Bahasa Indonesia' };
  U.lang = 'en';
  U.HTML = U.HTML || { fr: {}, en: {} }; U.HT = U.HT || {}; U.EN = U.EN || {};
  U.setLang = (l) => { U.lang = U.LANGS.includes(l) ? l : 'en'; };
  U.tr = (fr, p) => {
    let s = U.lang === 'fr' ? fr : (U.EN[fr] != null ? U.EN[fr] : fr);
    if (p) s = s.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? p[k] : m));
    return s;
  };
  U.apply = (el) => {
    const D = U.HTML[U.lang === 'fr' ? 'fr' : 'en'] || {};
    el.querySelectorAll('[data-i18n]').forEach((n) => { const k = n.getAttribute('data-i18n'), v = D[k]; if (v == null) return; if (U.HT[k] === 't') n.textContent = v; else n.innerHTML = v; });
    ['title', 'placeholder', 'aria-label'].forEach((a) => el.querySelectorAll('[data-i18n-' + a + ']').forEach((n) => { const v = D[n.getAttribute('data-i18n-' + a)]; if (v != null) n.setAttribute(a, v); }));
  };
  /* lit la langue dans le stockage (async) et la garde à jour si elle change dans un autre onglet */
  let watching = false;
  U.load = () => new Promise((res) => {
    try {
      chrome.storage.local.get('chessAnalysisProfile', (r) => { U.setLang(((r || {}).chessAnalysisProfile || {}).uiLang); res(U.lang); });
      if (!watching) { watching = true; chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.chessAnalysisProfile) U.setLang((ch.chessAnalysisProfile.newValue || {}).uiLang); }); }
    } catch (e) { res(U.lang); }
  });
  U.save = (lang) => new Promise((res) => chrome.storage.local.get('chessAnalysisProfile', (r) => {
    chrome.storage.local.set({ chessAnalysisProfile: Object.assign({}, (r || {}).chessAnalysisProfile, { uiLang: lang }) }, res);
  }));
  if (typeof chrome !== 'undefined' && chrome.storage && !U.noAutoload) U.load();
})(typeof globalThis !== 'undefined' ? globalThis : this);
