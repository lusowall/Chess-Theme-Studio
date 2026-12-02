/* Horloge stylisée : effets qui s'intensifient en zeitnot. Pilotée par 3 attributs posés sur l'élément de l'horloge :
   data-cx-clock (style), data-cx-level (1..4) et la variable CSS --cx-i (0 = seuil atteint … 1 = temps écoulé). Le rendu est du CSS pur. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});

  function parse(text) { // "9:55", "0:09.8", "1:02:03" -> secondes
    const m = /(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d))?/.exec(String(text || ''));
    if (!m) return null;
    return (m[1] ? +m[1] * 3600 : 0) + +m[2] * 60 + +m[3] + (m[4] ? +m[4] / 10 : 0);
  }

  CX.buildClockCSS = function (c) {
    if (!c || c.style === 'none') return '';
    return `
[data-cx-clock]{--cx-c:hsl(calc(60 - var(--cx-i,0)*60) 95% 52%);transition:box-shadow .25s,color .25s}
[data-cx-clock="glow"]{box-shadow:0 0 calc(6px + var(--cx-i,0)*26px) calc(var(--cx-i,0)*6px) var(--cx-c) !important;border-radius:4px}
[data-cx-clock="pulse"]{animation:cx-pulse calc(1.1s - var(--cx-i,0)*.8s) ease-in-out infinite !important;box-shadow:0 0 14px var(--cx-c) !important;border-radius:4px}
@keyframes cx-pulse{0%,100%{transform:scale(1)}15%{transform:scale(calc(1.05 + var(--cx-i,0)*.1))}30%{transform:scale(1)}45%{transform:scale(calc(1.04 + var(--cx-i,0)*.08))}}
[data-cx-clock="shake"]{animation:cx-shake calc(.5s - var(--cx-i,0)*.34s) linear infinite !important;color:var(--cx-c) !important;border-radius:4px}
@keyframes cx-shake{0%,100%{transform:translate(0,0)}25%{transform:translate(calc(var(--cx-i,0)*-3px),calc(var(--cx-i,0)*1px))}50%{transform:translate(calc(var(--cx-i,0)*3px),calc(var(--cx-i,0)*-1px))}75%{transform:translate(calc(var(--cx-i,0)*-2px),calc(var(--cx-i,0)*-2px))}}
[data-cx-clock="neon"]{color:var(--cx-c) !important;text-shadow:0 0 calc(4px + var(--cx-i,0)*12px) var(--cx-c),0 0 calc(var(--cx-i,0)*32px) var(--cx-c) !important}
[data-cx-clock="neon"][data-cx-level="4"]{animation:cx-flicker .18s steps(2) infinite !important}
@keyframes cx-flicker{0%{opacity:1}50%{opacity:.55}100%{opacity:1}}
[data-cx-clock="flames"]{animation:cx-flame calc(.55s - var(--cx-i,0)*.3s) ease-in-out infinite alternate !important;border-radius:4px}
@keyframes cx-flame{0%{box-shadow:0 -3px 8px #ffb03a,0 -8px 14px #ff6a1f,0 -14px 22px rgba(255,60,0,.55)}100%{box-shadow:0 -6px 10px #ffd23f,0 -13px 20px #ff4d1f,0 -22px 32px rgba(255,40,0,.65)}}
[data-cx-clock="glitch"]{animation:cx-glitch calc(1s - var(--cx-i,0)*.7s) steps(1) infinite !important;color:var(--cx-c) !important}
@keyframes cx-glitch{0%,100%{transform:translate(0);text-shadow:none}10%{transform:translate(-2px,1px);text-shadow:2px 0 #f0f,-2px 0 #0ff}20%{transform:translate(2px,-1px);text-shadow:-2px 0 #f0f,2px 0 #0ff}30%{transform:translate(0);text-shadow:none}60%{transform:translate(1px,2px) skewX(6deg);text-shadow:3px 0 #f00,-3px 0 #0ff}70%{transform:translate(0);text-shadow:none}}
[data-cx-clock="rainbow"]{animation:cx-rainbow calc(2.2s - var(--cx-i,0)*1.5s) linear infinite !important;border-radius:4px}
@keyframes cx-rainbow{0%,100%{box-shadow:0 0 14px 2px #ff3b3b;color:#ff3b3b}17%{box-shadow:0 0 14px 2px #ffb13b;color:#ffb13b}33%{box-shadow:0 0 14px 2px #f4ff3b;color:#f4ff3b}50%{box-shadow:0 0 14px 2px #3bff7a;color:#3bff7a}67%{box-shadow:0 0 14px 2px #3bb8ff;color:#3bb8ff}83%{box-shadow:0 0 14px 2px #b03bff;color:#b03bff}}
[data-cx-clock="ice"]{color:hsl(190 90% calc(92% - var(--cx-i,0)*28%)) !important;text-shadow:0 0 calc(3px + var(--cx-i,0)*10px) #7fd8ff,0 0 calc(var(--cx-i,0)*24px) #3aaeff !important;box-shadow:inset 0 0 calc(var(--cx-i,0)*18px) rgba(170,230,255,.75),0 0 calc(var(--cx-i,0)*16px) rgba(110,200,255,.6) !important;border-radius:4px;animation:cx-shiver calc(1.4s - var(--cx-i,0)*1s) ease-in-out infinite !important}
@keyframes cx-shiver{0%,100%{transform:translateX(0)}25%{transform:translateX(calc(var(--cx-i,0)*-1.6px))}75%{transform:translateX(calc(var(--cx-i,0)*1.6px))}}
[data-cx-clock="siren"]{animation:cx-siren calc(.9s - var(--cx-i,0)*.65s) steps(1) infinite !important;border-radius:4px}
@keyframes cx-siren{0%,100%{box-shadow:-8px 0 16px 2px #ff1f3d,8px 0 16px 2px transparent}50%{box-shadow:-8px 0 16px 2px transparent,8px 0 16px 2px #1f6bff}}
[data-cx-clock="bomb"]{animation:cx-bomb calc(1s - var(--cx-i,0)*.7s) ease-in-out infinite !important;border-radius:4px;box-shadow:0 0 calc(4px + var(--cx-i,0)*14px) rgba(255,40,40,.8) !important}
[data-cx-clock="bomb"][data-cx-level="4"]{animation-duration:.2s !important}
@keyframes cx-bomb{0%,100%{transform:rotate(-1.5deg) scale(1);color:#ff4040}50%{transform:rotate(1.5deg) scale(calc(1.03 + var(--cx-i,0)*.07));color:#fff}}
[data-cx-clock="electric"]{color:#e8fbff !important;animation:cx-electric calc(.8s - var(--cx-i,0)*.55s) steps(1) infinite !important;border-radius:4px}
@keyframes cx-electric{0%{text-shadow:0 0 6px #4df,0 0 14px #08f;box-shadow:0 0 8px #4df;transform:translate(0)}12%{text-shadow:0 0 16px #fff,0 0 30px #4df;box-shadow:0 0 22px #fff,0 0 36px #4df;transform:translate(1px,-1px)}24%{text-shadow:0 0 4px #4df;box-shadow:0 0 4px #4df;transform:translate(0)}38%{text-shadow:0 0 14px #fff,0 0 26px #0af;box-shadow:0 0 18px #bdf,0 0 30px #08f;transform:translate(-1px,1px)}52%{text-shadow:0 0 8px #4df;box-shadow:0 0 10px #4df;transform:translate(0)}68%{text-shadow:0 0 18px #fff,0 0 34px #4df;box-shadow:0 0 26px #fff,0 0 40px #4df;transform:translate(1px,0)}84%{text-shadow:0 0 6px #4df;box-shadow:0 0 6px #4df;transform:translate(0)}}
${c.bar ? `[data-cx-clock]{background-image:linear-gradient(var(--cx-c),var(--cx-c)) !important;background-repeat:no-repeat !important;background-position:left bottom !important;background-size:calc((1 - var(--cx-i,0))*100%) 4px !important}` : ''}
`;
  };

  let audio = null;
  function tick() {
    try {
      const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
      audio = audio || new AC();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'square'; o.frequency.value = 1400; g.gain.setValueAtTime(0.04, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.05);
      o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.06);
    } catch (e) { /* audio bloqué */ }
  }

  /* applique l'état de zeitnot à un élément d'horloge. sec : secondes restantes, active : l'horloge tourne-t-elle ? */
  function update(el, sec, cfg, active) {
    if (sec == null || !active || sec > cfg.threshold) {
      ['data-cx-clock', 'data-cx-level'].forEach((a) => el.removeAttribute(a));
      el.style.removeProperty('--cx-i'); el._cxLast = null; return;
    }
    const i = Math.max(0, Math.min(1, 1 - sec / cfg.threshold));
    const level = i < 0.34 ? 1 : i < 0.67 ? 2 : sec > 3 ? 3 : 4;
    el.setAttribute('data-cx-clock', cfg.style); el.setAttribute('data-cx-level', String(level));
    el.style.setProperty('--cx-i', i.toFixed(3));
    if (cfg.tick && sec <= 10 && Math.floor(sec) !== el._cxLast) { el._cxLast = Math.floor(sec); tick(); }
  }

  /* chess.com : .clock-component ; "mienne" = .clock-bottom ; active = .clock-player-turn (si aucune horloge ne porte cette classe, on les considère toutes actives) */
  function pick(cfg) {
    const all = [...document.querySelectorAll('.clock-component')];
    if (cfg.scope === 'both') return all;
    const mine = all.filter((e) => e.classList.contains('clock-bottom')), opp = all.filter((e) => e.classList.contains('clock-top'));
    if (cfg.scope === 'opponent') return opp.length ? opp : all;
    return mine.length ? mine : all;
  }
  const watched = new WeakSet();
  function scan(getSettings) {
    const cfg = getSettings().theme.clock;
    if (!cfg || cfg.style === 'none') return;
    const all = [...document.querySelectorAll('.clock-component')];
    const anyTurn = all.some((e) => e.classList.contains('clock-player-turn'));
    pick(cfg).forEach((el) => {
      const run = () => update(el, parse(el.textContent), getSettings().theme.clock, !anyTurn || el.classList.contains('clock-player-turn'));
      if (!watched.has(el)) {
        watched.add(el);
        new MutationObserver(run).observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
      }
      run();
    });
  }

  CX.Clock = { parse, update, scan, tick };
  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
