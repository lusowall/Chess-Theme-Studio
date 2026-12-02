/* Small "↑" button to go back to the top of long pages (Studio, Analysis page): discreet, it only appears after a bit of
   scrolling. <script src="…/totop.js" data-side="left|right"> (side of the screen; in the Studio, on the left, under the menu). */
(function () {
  'use strict';
  const me = document.currentScript, side = me && me.dataset.side === 'left' ? 'left' : 'right';
  const A = globalThis.CXA, U = globalThis.CXU;
  if (A && A.extend) A.extend({ toTop: { fr: 'Revenir en haut', en: 'Back to top' } });
  const label = () => (U && U.tr ? U.tr('Revenir en haut') : A ? A.t('toTop') : '↑');
  const b = document.createElement('button'); b.id = 'cx-totop'; b.type = 'button'; b.textContent = '↑';
  const css = document.createElement('style');
  css.textContent = `#cx-totop{position:fixed;${side}:22px;bottom:22px;z-index:30;width:42px;height:42px;border-radius:50%;border:1px solid #4a4843;background:rgba(38,36,33,.92);
  color:#d6d3cc;font:700 18px/1 -apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35);opacity:0;transform:translateY(8px);pointer-events:none;
  transition:opacity .2s,transform .2s,border-color .15s,color .15s}
#cx-totop.on{opacity:.8;transform:none;pointer-events:auto}#cx-totop:hover,#cx-totop:focus-visible{opacity:1;border-color:#81b64c;color:#fff;outline:none}
body.modal-open #cx-totop{display:none}
@media (prefers-reduced-motion:reduce){#cx-totop{transition:none}}`; // under the windows (daily session…), hidden when one is open
  const name = () => { b.title = label(); b.setAttribute('aria-label', b.title); };
  // the name is read again at each appearance: the page language may load after this script
  const paint = () => { const on = scrollY > 500; if (on && !b.classList.contains('on')) name(); b.classList.toggle('on', on); };
  b.addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); b.blur(); });
  b.addEventListener('mouseenter', name);
  const mount = () => { document.head.appendChild(css); document.body.appendChild(b); name(); paint(); };
  addEventListener('scroll', paint, { passive: true });
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
})();
