/* Bouton « Problèmes de ma partie » sur lichess.org : à partir de l'analyse Lichess de la partie, liste mes erreurs
   et propose N problèmes Lichess par erreur (même thème tactique / phase). N est réglable dans le panneau. */
(function () {
  'use strict';
  const A = globalThis.CXA, CX = globalThis.CX;
  if (!A || !A.t || !globalThis.ChessLib || !CX) return;
  const m = /^\/(?:game\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/(white|black))?\/?$/.exec(location.pathname);
  if (!m) return;
  const gid = m[1], T = A.t;
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = (k) => new Promise((r) => chrome.storage.local.get(k, r));
  let S = CX.migrate(null), host = null, root = null;

  async function init() {
    const r = await store(['chessSettings', 'chessAnalysisProfile']);
    S = CX.migrate(r.chessSettings);
    if (!S.features.lichessProblems.enabled) return;
    A.setLang((r.chessAnalysisProfile || {}).uiLang);
    // uniquement sur une page de partie (plateau d'analyse présent)
    for (let i = 0; i < 12 && !document.querySelector('main.analyse, .analyse__board'); i++) await new Promise((res) => setTimeout(res, 500));
    if (!document.querySelector('main.analyse, .analyse__board')) return;
    mount(r.chessAnalysisProfile || {});
  }

  function mount(profile) {
    host = document.createElement('div'); host.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:2147483000;font:14px/1.4 system-ui,sans-serif';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      button,a.b{font:inherit;cursor:pointer;border-radius:8px;border:1px solid #81b64c;background:#262421;color:#fff;padding:8px 12px;text-decoration:none;display:inline-block}
      .p{background:#262421;color:#e8e6e1;border:1px solid #3d3b37;border-radius:12px;padding:12px;margin-bottom:8px;width:min(440px,92vw);max-height:70vh;overflow:auto;box-shadow:0 8px 30px #000a}
      .e{border-top:1px solid #34322e;padding:8px 0}.m{color:#a09d96;font-size:12.5px}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}
      input{width:54px;background:#1f1d1b;color:#fff;border:1px solid #3d3b37;border-radius:6px;padding:4px}
    </style><div id="p" class="p" hidden></div><button id="b">🧩 ${esc(T('lpBtn'))}</button>`;
    document.documentElement.appendChild(host);
    root.getElementById('b').onclick = () => toggle(profile);
  }

  async function toggle(profile) {
    const p = root.getElementById('p');
    if (!p.hidden) { p.hidden = true; return; }
    p.hidden = false; p.innerHTML = `<span class="m">${esc(T('lpLoading'))}</span>`;
    try { await render(p, profile); } catch (e) { p.innerHTML = `<span class="m">${esc(String(e.message || e))}</span>`; }
  }

  const angleOf = (mo) => (mo.motif ? A.THEMES[mo.motif].lichess : mo.phase === 'opening' ? 'opening' : mo.phase === 'endgame' ? 'endgame' : 'middlegame');

  async function render(p, profile) {
    const res = await fetch(`/game/export/${gid}?evals=1&moves=1&opening=1&clocks=0`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const g = await res.json();
    if (!Array.isArray(g.analysis)) { p.innerHTML = `<span class="m">${esc(T('lpNoAnalysis'))}</span>`; return; }
    let user = document.body.dataset.user || profile.username || '';
    // partie importée (depuis chess.com) : aucun joueur n'est nommé, le camp vient de l'adresse de la page
    if (g.players && !(g.players.white && g.players.white.user) && !(g.players.black && g.players.black.user)) { user = user || 'me'; g.players[m[2] === 'black' ? 'black' : 'white'] = Object.assign({}, g.players[m[2] === 'black' ? 'black' : 'white'], { user: { name: user } }); }
    const ng = A.normLichess(g, user);
    if (!ng) { p.innerHTML = `<span class="m">${esc(T('lpNotYours', { u: user || '?' }))}</span>`; return; }
    const rp = A.replay(ng), ev = rp && A.evalsFromLichess(g.analysis, rp);
    if (!ev) { p.innerHTML = `<span class="m">${esc(T('lpNoAnalysis'))}</span>`; return; }
    const rev = A.scoreGame(ng, rp, ev), errs = rev.moments.filter((x) => x.kind === 'mist' || x.kind === 'blund');
    const per = Math.max(1, Math.min(10, +S.features.lichessProblems.perError || 5));
    let h = `<b>🧩 ${esc(T('lpBtn'))}</b><div class="row"><label class="m">${esc(T('lpPer'))} <input id="per" type="number" min="1" max="10" value="${per}"></label></div>`;
    if (!errs.length) { p.innerHTML = h + `<p class="m">${esc(T('lpNone'))}</p>`; bindPer(p, profile); return; }
    // un seul appel par thème : on demande per × (nb d'erreurs de ce thème) problèmes puis on répartit sans doublon
    const need = {}; errs.forEach((x) => { const a = angleOf(x); need[a] = (need[a] || 0) + per; });
    const pool = {};
    await Promise.all(Object.keys(need).map(async (a) => {
      try {
        const r = await fetch(`/api/puzzle/batch/${a}?nb=${Math.min(50, need[a])}&difficulty=normal`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
        pool[a] = r.ok ? ((await r.json()).puzzles || []).map((x) => x.puzzle.id) : [];
      } catch (e) { pool[a] = []; }
    }));
    errs.forEach((x) => {
      const a = angleOf(x), th = x.motif ? T('th.' + x.motif) : T(x.phase === 'opening' ? 'phOpening' : x.phase === 'endgame' ? 'phEnd' : 'phMiddle');
      const ids = (pool[a] || []).splice(0, per), fen = x.fen.replace(/ /g, '_');
      h += `<div class="e"><b>${esc(T('lpLine', { n: x.no, s: x.san, l: (x.loss / 100).toFixed(1), t: th }))}</b>${x.best ? ` <span class="m">(${esc(T('exBest'))} : ${esc(x.best)})</span>` : ''}
        <div class="row"><a class="b" target="_blank" rel="noopener" href="/analysis/${fen}?color=${ng.color === 'w' ? 'white' : 'black'}">♟ ${esc(T('lpMine'))}</a>
        ${ids.length ? ids.map((id, i) => `<a class="b" target="_blank" rel="noopener" href="/training/${id}">${esc(T('lpPuz', { n: i + 1 }))}</a>`).join('') : `<a class="b" target="_blank" rel="noopener" href="/training/${a}">${esc(T('lpFallback'))} →</a>`}</div></div>`;
    });
    p.innerHTML = h; bindPer(p, profile);
  }
  function bindPer(p, profile) {
    const inp = p.querySelector('#per'); if (!inp) return;
    inp.onchange = async () => {
      const r = await store(['chessSettings']); S = CX.migrate(r.chessSettings);
      S.features.lichessProblems.perError = Math.max(1, Math.min(10, +inp.value || 5));
      chrome.storage.local.set({ chessSettings: S }, () => render(p, profile));
    };
  }
  init();
})();
