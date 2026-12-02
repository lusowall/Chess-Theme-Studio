/* Petit bouton « ↑ » pour revenir en haut des longues pages (Studio, page Analyse) : discret, il n'apparaît qu'après un peu de
   défilement. <script src="…/totop.js" data-side="left|right"> (côté de l'écran ; dans le Studio, à gauche, sous le menu). */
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
@media (prefers-reduced-motion:reduce){#cx-totop{transition:none}}`; // sous les fenêtres (séance du jour…), caché quand l'une est ouverte
  const name = () => { b.title = label(); b.setAttribute('aria-label', b.title); };
  // le nom est relu à chaque apparition : la langue de la page peut se charger après ce script
  const paint = () => { const on = scrollY > 500; if (on && !b.classList.contains('on')) name(); b.classList.toggle('on', on); };
  b.addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); b.blur(); });
  b.addEventListener('mouseenter', name);
  const mount = () => { document.head.appendChild(css); document.body.appendChild(b); name(); paint(); };
  addEventListener('scroll', paint, { passive: true });
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
})();
