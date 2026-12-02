/* Loads the chosen language (shared storage), translates the page, fills the language selector, then starts options.js. */
(function () {
  'use strict';
  const U = globalThis.CXU;
  U.load().then(() => {
    document.documentElement.lang = U.lang;
    U.apply(document);
    document.querySelector('.ver').textContent = 'v' + chrome.runtime.getManifest().version;
    const sel = document.getElementById('uiLang');
    sel.innerHTML = U.LANGS.map((l) => `<option value="${l}">${U.NAMES[l]}</option>`).join('');
    sel.value = U.lang;
    sel.addEventListener('change', async () => { await U.save(sel.value); location.reload(); });
    const s = document.createElement('script'); s.src = 'options.js'; document.body.appendChild(s);
  });
})();
