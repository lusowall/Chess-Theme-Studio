/* Visite guidée, comme le tutoriel d'un jeu vidéo : la zone expliquée est éclairée (le reste s'assombrit), une bulle animée explique,
   « Suivant » avance. Pages de l'extension (Studio, page Analyse), dans un Shadow DOM.
   CX.Tour.run(steps, opts) — steps : [{ el: sélecteur | () => élément | null (bulle au centre), title, text,
     before?: () => void | Promise (ex. ouvrir un onglet), pad? (marge autour de la zone, px) }]
   opts : { labels: { next, prev, skip, done, step ('{a} / {b}') }, onEnd(done: bool) } ; touches : → Entrée suivant, ← précédent, Échap passer.
   Renvoie { stop() }. Une seule visite à la fois. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  let current = null;
  const CSS = `
:host{all:initial}
.block{position:fixed;inset:0;z-index:1;pointer-events:auto}
.spot{position:fixed;z-index:2;border-radius:12px;pointer-events:none;box-shadow:0 0 0 9999px rgba(10,10,9,.74),0 0 0 3px #81b64c,0 0 28px 6px rgba(129,182,76,.55);
  transition:top .38s cubic-bezier(.2,.8,.3,1),left .38s cubic-bezier(.2,.8,.3,1),width .38s cubic-bezier(.2,.8,.3,1),height .38s cubic-bezier(.2,.8,.3,1)}
.spot.none{box-shadow:0 0 0 9999px rgba(10,10,9,.78)}
.bub{position:fixed;z-index:3;width:min(380px,calc(100vw - 32px));background:#262421;color:#ece9e4;border:2px solid #81b64c;border-radius:16px;padding:16px 18px 14px;
  box-shadow:0 18px 50px rgba(0,0,0,.6);font:16px/1.5 -apple-system,"Segoe UI",Roboto,sans-serif;pointer-events:auto;transition:top .38s cubic-bezier(.2,.8,.3,1),left .38s cubic-bezier(.2,.8,.3,1)}
.bub.pop{animation:pop .42s cubic-bezier(.2,.9,.3,1.25) both}
@keyframes pop{from{opacity:0;transform:translateY(12px) scale(.92)}to{opacity:1;transform:none}}
.bar{height:6px;border-radius:999px;background:#3a3834;overflow:hidden;margin:0 0 12px}.bar i{display:block;height:100%;background:linear-gradient(90deg,#81b64c,#a6d46a);border-radius:999px;transition:width .4s ease}
.head{display:flex;align-items:center;gap:10px;margin-bottom:6px}.mascot{font-size:30px;line-height:1;animation:hop 1.6s ease-in-out infinite}
@keyframes hop{0%,100%{transform:translateY(0) rotate(0)}30%{transform:translateY(-6px) rotate(-6deg)}60%{transform:translateY(0) rotate(4deg)}}
h3{margin:0;font-size:20px;line-height:1.25;color:#fff}p{margin:4px 0 14px;color:#d8d5cf;font-size:16px}
.nav{display:flex;align-items:center;gap:8px}.grow{flex:1}.cnt{font-size:13px;color:#a09d96}
button{font:600 15px -apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;border-radius:10px;border:1px solid #4a4843;background:#312e2b;color:#fff;padding:9px 15px}
button:hover{border-color:#81b64c}button.next{background:#81b64c;border-color:#81b64c;color:#10200a}button.next:hover{background:#96cb5c}
button.skip{background:transparent;border-color:transparent;color:#a09d96;padding:9px 6px}button.skip:hover{color:#fff;border-color:transparent}
button:focus-visible{outline:2px solid #a6d46a;outline-offset:2px}
.arrow{position:absolute;width:16px;height:16px;background:#262421;border:2px solid #81b64c;transform:rotate(45deg)}
.arrow.l{left:-10px;border-right:0;border-top:0}.arrow.r{right:-10px;border-left:0;border-bottom:0}.arrow.t{top:-10px;border-right:0;border-bottom:0}.arrow.b{bottom:-10px;border-left:0;border-top:0}
@media (prefers-reduced-motion:reduce){.spot,.bub{transition:none}.bub.pop,.mascot{animation:none}}`;

  function run(steps, opts) {
    if (current) current.stop(false);
    opts = opts || {};
    const L = Object.assign({ next: 'Suivant →', prev: '← Précédent', skip: 'Passer', done: "C'est parti !", step: '{a} / {b}' }, opts.labels);
    const host = document.createElement('div'); host.id = 'cx-tour';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483600';
    const sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="block"></div><div class="spot none"></div>
      <div class="bub" role="dialog" aria-modal="true"><span class="arrow"></span><div class="bar"><i></i></div>
      <div class="head"><span class="mascot">♟️</span><h3></h3></div><p></p>
      <div class="nav"><button class="skip"></button><span class="grow"></span><span class="cnt"></span><button class="prev"></button><button class="next"></button></div></div>`;
    document.body.appendChild(host);
    const $ = (s) => sh.querySelector(s), spot = $('.spot'), bub = $('.bub'), arrow = $('.arrow');
    let k = 0, target = null, alive = true;
    const elOf = (st) => { try { return typeof st.el === 'function' ? st.el() : st.el ? document.querySelector(st.el) : null; } catch (e) { return null; } };
    function place() {
      if (!alive) return;
      // la taille de la bulle sans son animation d'apparition (une échelle de 0,92 fausserait la place)
      const vw = innerWidth, vh = innerHeight, bw = bub.offsetWidth, bh = bub.offsetHeight, gap = 18;
      arrow.className = 'arrow'; arrow.style.cssText = '';
      if (!target || !target.isConnected || !target.getClientRects().length) {
        spot.classList.add('none'); Object.assign(spot.style, { top: vh / 2 + 'px', left: vw / 2 + 'px', width: '0px', height: '0px' });
        Object.assign(bub.style, { top: Math.max(16, (vh - bh) / 2) + 'px', left: Math.max(16, (vw - bw) / 2) + 'px' });
        arrow.style.display = 'none'; return;
      }
      const pad = steps[k].pad != null ? steps[k].pad : 8, r = target.getBoundingClientRect();
      const x = r.left - pad, y = r.top - pad, w = r.width + 2 * pad, h = r.height + 2 * pad;
      spot.classList.remove('none'); Object.assign(spot.style, { top: y + 'px', left: x + 'px', width: w + 'px', height: h + 'px' });
      // la bulle : à droite si la place y est, sinon en dessous, au-dessus, à gauche ; toujours dans la fenêtre
      const clampY = (t) => Math.min(Math.max(16, t), vh - bh - 16), clampX = (l) => Math.min(Math.max(16, l), vw - bw - 16);
      let top, left, side;
      if (x + w + gap + bw <= vw - 16) { side = 'l'; left = x + w + gap; top = clampY(y + h / 2 - bh / 2); }
      else if (y + h + gap + bh <= vh - 16) { side = 't'; top = y + h + gap; left = clampX(x + w / 2 - bw / 2); }
      else if (y - gap - bh >= 16) { side = 'b'; top = y - gap - bh; left = clampX(x + w / 2 - bw / 2); }
      else if (x - gap - bw >= 16) { side = 'r'; left = x - gap - bw; top = clampY(y + h / 2 - bh / 2); }
      else { side = ''; top = clampY(vh - bh - 16); left = clampX(vw / 2 - bw / 2); }
      Object.assign(bub.style, { top: top + 'px', left: left + 'px' });
      if (!side) { arrow.style.display = 'none'; return; }
      arrow.classList.add(side); arrow.style.display = '';
      if (side === 'l' || side === 'r') arrow.style.top = Math.min(Math.max(14, y + h / 2 - top - 8), bh - 30) + 'px';
      else arrow.style.left = Math.min(Math.max(14, x + w / 2 - left - 8), bw - 30) + 'px';
    }
    async function show(i) {
      if (!alive) return;
      k = Math.max(0, Math.min(steps.length - 1, i));
      const st = steps[k];
      if (st.before) { try { await st.before(); } catch (e) { /* l'étape s'affiche quand même */ } }
      await new Promise((r) => setTimeout(r, st.before ? 120 : 0));
      target = elOf(st);
      if (target && target.scrollIntoView) { const r = target.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 40) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); await new Promise((r2) => setTimeout(r2, 380)); } }
      if (!alive) return;
      $('h3').textContent = st.title || ''; $('p').textContent = st.text || '';
      $('.bar i').style.width = Math.round(100 * (k + 1) / steps.length) + '%';
      $('.cnt').textContent = L.step.replace('{a}', k + 1).replace('{b}', steps.length);
      $('.prev').textContent = L.prev; $('.prev').hidden = k === 0;
      $('.next').textContent = k === steps.length - 1 ? L.done : L.next; $('.skip').textContent = L.skip; $('.skip').hidden = k === steps.length - 1;
      bub.classList.remove('pop'); void bub.offsetWidth; bub.classList.add('pop');
      place(); $('.next').focus({ preventScroll: true });
    }
    function stop(done) {
      if (!alive) return; alive = false;
      removeEventListener('resize', place); removeEventListener('scroll', place, true); removeEventListener('keydown', onKey, true);
      host.remove(); current = null;
      if (opts.onEnd) { try { opts.onEnd(!!done); } catch (e) { /* rien */ } }
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(false); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (k === steps.length - 1) stop(true); else show(k + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); if (k > 0) show(k - 1); }
    }
    $('.next').addEventListener('click', () => { if (k === steps.length - 1) stop(true); else show(k + 1); });
    $('.prev').addEventListener('click', () => show(k - 1));
    $('.skip').addEventListener('click', () => stop(false));
    addEventListener('resize', place); addEventListener('scroll', place, true); addEventListener('keydown', onKey, true);
    current = { stop, step: () => k };
    show(0);
    return current;
  }
  CX.Tour = { run, active: () => !!current, stop: () => current && current.stop(false) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
