/* Le fond du thème actif aussi sur les pages de l'extension (page Analyse, revue, Studio, petite fenêtre), comme sur chess.com :
   image, couleur ou dégradé. Les cartes et l'en-tête gardent leur fond ; sur une image, un voile sombre garde le texte lisible.
   Thème désactivé (interrupteur du Studio) ou sans fond : le fond habituel de la page. Suit les changements tout de suite. */
(function (root) {
  'use strict';
  const CX = root.CX || {};
  const VEIL = 'linear-gradient(rgba(12,11,10,.45),rgba(12,11,10,.45))';
  const url = (u) => 'url(' + JSON.stringify(String(u)) + ')';
  /* le CSS du fond pour ces réglages ('' = rien à changer) */
  function bgCSS(S) {
    const t = S && S.theme; if (!t) return '';
    if (CX.themeOn ? !CX.themeOn(S) : t.enabled === false) return '';
    const bg = t.background || {};
    let html = '';
    if (bg.type === 'image' && bg.imageUrl) html = `background:${VEIL},${url(bg.imageUrl)} center/cover no-repeat fixed #111 !important;`;
    else if (bg.type === 'gradient' && bg.gradient) html = `background:${bg.gradient} fixed !important;`;
    else if (bg.type === 'color' && bg.color) html = `background:${bg.color} !important;`;
    if (!html) return '';
    return `html{${html}min-height:100%}body{background:transparent !important}`;
  }
  CX.pageBgCSS = bgCSS;
  if (typeof document === 'undefined' || !(root.chrome && root.chrome.storage && root.chrome.storage.local)) return;
  const style = document.createElement('style'); style.id = 'cx-page-bg';
  function apply(raw) {
    const S = CX.migrate ? CX.migrate(raw || null) : raw, css = bgCSS(S);
    style.textContent = css;
    document.documentElement.classList.toggle('cx-themed-bg', !!css);
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
  }
  root.chrome.storage.local.get('chessSettings', (r) => apply((r || {}).chessSettings));
  root.chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.chessSettings) apply(ch.chessSettings.newValue); });
})(typeof globalThis !== 'undefined' ? globalThis : this);
