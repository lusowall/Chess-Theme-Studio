// Contrôle des traductions : toute l'extension en anglais (réglages, page Analyse et ses onglets, Progression remplie, revue et analyse à
// l'aveugle, hub, popup, pause obligatoire), puis les lignes visibles qui ont encore l'air françaises (accents, petits mots).
// Usage : node tools/i18n-scan.js [--fr] [dossier de l'extension]   (--fr : l'interface en français, on cherche l'anglais resté)
const { launch } = require('../tests/browser'); const path = require('path');
const ARGS = process.argv.slice(2), TO_FR = ARGS.includes('--fr'), EXT = path.resolve(ARGS.filter((a) => a !== '--fr')[0] || path.join(__dirname, '..', '..', 'chess-theme-studio'));
const DEV = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'a3', 'Nf6', 'Nc3', 'O-O', 'd3', 'd6'];
const FR = /[éèêàùçôîûœ]|(^|[\s(«])(de|du|des|le|la|les|une?|pour|avec|sans|tes|ton|ta|tu|est|sur|dans|parties?|coups?|aucune?|réglages?|jamais|toujours|encore|ici|voir|plus)(?=[\s).,:;!?»]|$)/i;
// noms propres et mots qui ont des accents en anglais aussi (ouvertures, sites…)
const EN = /(^|[\s(“])(the|and|your|you|with|without|games?|moves?|engine|settings|click|open|show|hide|there|this|from|into|best|missed|blunders?|mistakes?)(?=[\s).,:;!?”]|$)/i;
const OK = /Réti|Grünfeld|Nimzo|Caro-Kann|Sämisch|Göring|Chess Theme Studio|Français|Español|Português|Русский|Türkçe|Deutsch|Italiano|Polski|हिन्दी|Bahasa|LusoWall|opp\d|•/;
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 1000 });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><title>chess.com</title></head><body><p>home</p></body></html>' }));
  await ctx.route('https://lichess.org/api/puzzle/batch/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"puzzles":[]}' }));
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, out = {};
  const scan = async (pg, label, root) => {
    const text = await pg.evaluate((sel) => {
      const parts = [];
      const walk = (n) => { if (!n) return; if (n.shadowRoot) walk(n.shadowRoot); n.childNodes && n.childNodes.forEach(walk); if (n.nodeType === 1 && (n.title || n.placeholder)) parts.push(n.title || n.placeholder); };
      const r = sel ? document.querySelector(sel) : document.body; parts.unshift(r ? r.innerText : ''); walk(r);
      document.querySelectorAll('[id^="cx-"]').forEach((h) => { if (h.shadowRoot) parts.push(h.shadowRoot.textContent || ''); });
      return parts.join('\n');
    }, root || null);
    const bad = [...new Set(text.split(/\n+/).map((x) => x.trim()).filter((x) => x && (TO_FR ? EN : FR).test(x) && !OK.test(x)))];
    if (bad.length) out[label] = bad;
  };
  const an = await ctx.newPage();
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(400);
  await an.evaluate(([dev, now, TO_FR]) => new Promise((r) => {
    const s = CX.migrate(null); s.features.autoLichessAnalysis.review.engine = false; s.features.hub.enabled = true; s.features.hub.ratingCard = false; s.features.sessionTracker.enabled = true; s.features.sessionTracker.tiltBlock = true;
    const lib = [], o = {};
    for (let i = 0; i < 20; i++) {
      const key = 'mv:s' + i, lose = i % 3 === 0;
      lib.push({ key, at: now - i * 36e5, me: 'w', players: { w: { name: 'LusoWall', rating: 1300 }, b: { name: 'opp' + i, rating: 1250 } }, opening: 'Italian Game', winner: lose ? 'black' : 'white', status: 'resign', result: '', local: true, acc: { w: 72, b: 64 }, sum: null, cc: null, mh: CX.Lib.hash(dev) + key, n: dev.length, src: 'bulk', depth: 14, tc: 'rapid', tcs: '600', flag: null, title: '', folder: null });
      o['cxRev:' + key] = { sans: dev, evals: dev.concat(['']).map((_, k) => ({ cp: lose && k >= 9 ? -700 : 20 })), bestUcis: null, vars: null, bookPly: 6, bookExact: true, eng: {}, local: true, depth: 14 };
    }
    chrome.storage.local.set(Object.assign(o, { chessSettings: s, chessAnalysisProfile: { uiLang: TO_FR ? 'fr' : 'en', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false }, cxLib: lib, chessTiltBlock: { until: now + 6e5, n: 5, why: 'loss' } }), r);
  }), [DEV, Date.now(), TO_FR]);
  for (const t of ['open', 'ana', 'revues', 'prog']) {
    await an.goto(`chrome-extension://${id}/analyse/analyse.html#${t}`); await an.reload(); await an.waitForTimeout(t === 'prog' ? 9000 : 1500);
    await an.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); document.querySelectorAll('.psec.shut').forEach((s) => s.classList.remove('shut')); });
    await scan(an, 'analyse #' + t);
  }
  const op = await ctx.newPage(); await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(1200);
  for (const tab of await op.evaluate(() => [...document.querySelectorAll('.nav[data-tab]')].map((b) => b.dataset.tab))) {
    await op.click(`.nav[data-tab="${tab}"]`); await op.waitForTimeout(300); await scan(op, 'options ' + tab, '#' + tab);
  }
  const rv = await ctx.newPage();
  await rv.goto(`chrome-extension://${id}/review/review.html?demo=1`); await rv.waitForTimeout(2500);
  await rv.evaluate(() => { document.querySelector('.tabb[data-tab="summary"]').click(); document.querySelectorAll('details').forEach((d) => { d.open = true; }); }); await rv.waitForTimeout(400); await scan(rv, 'revue (démo)');
  await rv.goto(`chrome-extension://${id}/review/review.html?saved=${encodeURIComponent('mv:s0')}`); await rv.waitForTimeout(2500); await scan(rv, 'revue : question à l\'aveugle');
  await rv.evaluate(() => { const b = document.querySelector('#blindAsk [data-bl="go"]'); if (b) b.click(); }); await rv.waitForTimeout(300);
  for (let k = 0; k < 9; k++) { await rv.keyboard.press('ArrowRight'); await rv.waitForTimeout(40); }
  await scan(rv, 'revue : annotation'); await rv.evaluate(() => { const b = document.querySelector('[data-bl="reveal"]'); if (b) b.click(); }); await rv.waitForTimeout(500);
  await rv.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; })); await scan(rv, 'revue : résultat');
  const pp = await ctx.newPage(); await pp.goto(`chrome-extension://${id}/popup/popup.html`); await pp.waitForTimeout(500); await scan(pp, 'popup');
  const cc = await ctx.newPage(); await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(2500);
  await cc.evaluate(() => { const h = document.getElementById('cx-hub'); if (h) h.shadowRoot.querySelector('[data-act="toggle"]').click(); }); await cc.waitForTimeout(500); await scan(cc, 'chess.com : hub et bandeau de pause');
  await cc.goto('https://www.chess.com/play/online'); await cc.waitForTimeout(2500); await scan(cc, 'chess.com : page de jeu bloquée');
  console.log(JSON.stringify(out, null, 1));
  await ctx.close();
})().catch((e) => { console.error(e); process.exit(1); });
