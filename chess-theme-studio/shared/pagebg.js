/* The active theme's background on the extension pages too (Analysis page, review, Studio, small window), as on chess.com:
   image, colour or gradient. Cards and the header keep their background; on an image, a dark veil keeps the text readable.
   Theme off (Studio switch) or without a background: the page's usual background. Follows changes right away. */
(function (root) {
  'use strict';
  const CX = root.CX || {};
  const VEIL = 'linear-gradient(rgba(12,11,10,.45),rgba(12,11,10,.45))';
  const url = (u) => 'url(' + JSON.stringify(String(u)) + ')';
  /* the background CSS for these settings ('' = nothing to change) */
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
