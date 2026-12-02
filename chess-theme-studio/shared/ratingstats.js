/* Carte Elo : pseudo, elo actuel et courbe d'évolution (cadence « classique » = Rapid sur Chess.com, Classical sur Lichess).
   Utilisée par la page Analyse, le hub du site (via le service worker) et ce même fichier chargé dans le service worker. */
(function (root) {
  'use strict';
  const R = (root.CXR = root.CXR || {});
  const getJ = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  R.KINDS = { chesscom: ['rapid', 'blitz', 'bullet'], lichess: ['classical', 'rapid', 'blitz', 'bullet'] };
  R.LABEL = { rapid: 'Rapid', blitz: 'Blitz', bullet: 'Bullet', classical: 'Classical' };
  const MAXPTS = 60, TTL = 30 * 60 * 1000;
  const thin = (pts) => { if (pts.length <= MAXPTS) return pts; const o = []; for (let i = 0; i < MAXPTS; i++) o.push(pts[Math.round(i * (pts.length - 1) / (MAXPTS - 1))]); return o; };

  R.loadChessCom = async function (u) {
    const base = 'https://api.chess.com/pub/player/' + encodeURIComponent(u.toLowerCase());
    const [st, arch] = await Promise.all([getJ(base + '/stats'), getJ(base + '/games/archives').catch(() => ({ archives: [] }))]);
    const out = { name: u, kinds: {} };
    R.KINDS.chesscom.forEach((k) => { const s = st['chess_' + k]; out.kinds[k] = { cur: s && s.last ? s.last.rating : null, pts: [] }; });
    const months = await Promise.all((arch.archives || []).slice(-4).map((m) => getJ(m).catch(() => ({ games: [] }))));
    const me = u.toLowerCase(), rows = { rapid: [], blitz: [], bullet: [] };
    months.forEach((m) => (m.games || []).forEach((g) => {
      if (g.rules !== 'chess' || !rows[g.time_class] || !g.white || !g.black) return;
      const side = String(g.white.username).toLowerCase() === me ? g.white : String(g.black.username).toLowerCase() === me ? g.black : null;
      if (side && side.rating) rows[g.time_class].push([g.end_time, side.rating]);
    }));
    Object.keys(rows).forEach((k) => { rows[k].sort((a, b) => a[0] - b[0]); out.kinds[k].pts = thin(rows[k].map((r) => r[1])); if (out.kinds[k].cur) out.kinds[k].pts.push(out.kinds[k].cur); });
    return out;
  };
  R.loadLichess = async function (u) {
    const [info, hist] = await Promise.all([getJ('https://lichess.org/api/user/' + encodeURIComponent(u)), getJ('https://lichess.org/api/user/' + encodeURIComponent(u) + '/rating-history').catch(() => [])]);
    const out = { name: info.username || u, kinds: {} };
    R.KINDS.lichess.forEach((k) => { const h = hist.find((x) => String(x.name).toLowerCase() === k); out.kinds[k] = { cur: info.perfs && info.perfs[k] ? info.perfs[k].rating : null, pts: h ? thin(h.points.map((p) => p[3])) : [] }; });
    return out;
  };
  /* avec cache (30 min) dans chrome.storage.local ; renvoie { data, kind, platform } */
  R.get = async function (force) {
    const r = await new Promise((res) => chrome.storage.local.get(['chessAnalysisProfile', 'chessProfileCache', 'chessPopupKind'], res));
    const prof = r.chessAnalysisProfile || {}; if (!prof.username) return null;
    const platform = prof.platform === 'lichess' ? 'lichess' : 'chesscom', key = platform + ':' + prof.username.toLowerCase(), list = R.KINDS[platform];
    const kind = list.includes(r.chessPopupKind) ? r.chessPopupKind : list[0], c = r.chessProfileCache;
    if (!force && c && c.key === key && c.data && Date.now() - c.t < TTL) return { data: c.data, kind, platform, fresh: true };
    try {
      const data = platform === 'lichess' ? await R.loadLichess(prof.username) : await R.loadChessCom(prof.username);
      chrome.storage.local.set({ chessProfileCache: { key, t: Date.now(), data } });
      return { data, kind, platform };
    } catch (e) { return c && c.key === key && c.data ? { data: c.data, kind, platform, stale: true } : { error: String(e.message || e), platform, kind }; }
  };
  R.next = (platform, kind) => { const l = R.KINDS[platform]; return l[(l.indexOf(kind) + 1) % l.length]; };

  R.spark = function (pts, w, h) {
    if (!pts || pts.length < 2) return '';
    const lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts), span = Math.max(1, hi - lo), pad = 4;
    const xy = pts.map((v, i) => [pad + (w - 2 * pad) * i / (pts.length - 1), h - pad - (h - 2 * pad) * (v - lo) / span]);
    const line = xy.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '), last = xy[xy.length - 1];
    return `<svg class="rc-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="M${xy[0][0].toFixed(1)},${h} L${line.replace(/ /g, ' L')} L${last[0].toFixed(1)},${h} Z" fill="rgba(129,182,76,.15)"/><polyline points="${line}" fill="none" stroke="#81b64c" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.6" fill="#81b64c"/></svg>`;
  };
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  R.card = function (res, tip) {
    if (!res || !res.data) return `<div class="rc rc-msg">${esc((res && res.error) ? '…' : '')}</div>`;
    const k = res.data.kinds[res.kind] || { cur: null, pts: [] }, pts = k.pts || [];
    let d = '';
    if (pts.length >= 2) { const diff = pts[pts.length - 1] - pts[0]; d = `<span class="rc-d ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '▲ +' + diff : diff < 0 ? '▼ ' + diff : '='}</span>`; }
    return `<div class="rc" data-act="rc-next" title="${esc(tip || '')}"><div class="rc-id"><div class="rc-name">${esc(res.data.name)}</div><div class="rc-elo"><b>${k.cur != null ? k.cur : '–'}</b><span>${R.LABEL[res.kind]}</span>${d}</div></div>${R.spark(pts, 92, 36)}</div>`;
  };
  R.CSS = `.rc{display:flex;align-items:center;gap:10px;cursor:pointer;padding:4px 10px;border:1px solid #3d3b37;border-radius:10px;background:#1f1d1b;color:#e8e6e1;font-family:inherit}
.rc:hover{border-color:#81b64c}.rc-name{font-size:13px;font-weight:700;max-width:140px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rc-elo{display:flex;align-items:baseline;gap:6px;font-size:11.5px;color:#a09d96}.rc-elo b{font-size:19px;color:#81b64c;line-height:1.1}
.rc-d.up{color:#81b64c}.rc-d.down{color:#e07070}.rc-msg{color:#a09d96;font-size:12px;cursor:default}`;
})(typeof globalThis !== 'undefined' ? globalThis : this);
