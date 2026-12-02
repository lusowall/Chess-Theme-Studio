/* Popup : 3 boutons, dans la langue choisie. */
(function () {
  'use strict';
  const A = globalThis.CXA, T = A.t, $ = (id) => document.getElementById(id);
  A.extend({ popReviews: { fr: 'Historique', en: 'History' }, popTour: { fr: 'Visite guidée', en: 'Guided tour' } }); // même nom que l'onglet de la page Analyse qu'il ouvre
  chrome.storage.local.get('chessAnalysisProfile', (r) => {
    A.setLang(((r || {}).chessAnalysisProfile || {}).uiLang);
    document.documentElement.lang = A.getLang();
    $('t-reload').textContent = T('popReload'); $('t-analyse').textContent = T('title'); $('t-studio').textContent = T('popStudio'); $('t-reviews').textContent = T('popReviews'); $('t-tour').textContent = T('popTour');
  });
  $('btn-reload').addEventListener('click', async () => { const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); if (tab) chrome.tabs.reload(tab.id); window.close(); });
  $('btn-analyse').addEventListener('click', () => { chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html') }); window.close(); });
  $('btn-reviews').addEventListener('click', () => { chrome.tabs.create({ url: chrome.runtime.getURL('analyse/analyse.html#revues') }); window.close(); });
  $('btn-options').addEventListener('click', () => { chrome.runtime.openOptionsPage(); window.close(); });
  $('btn-tour').addEventListener('click', (e) => { e.preventDefault(); chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#tour') }); window.close(); });
})();
