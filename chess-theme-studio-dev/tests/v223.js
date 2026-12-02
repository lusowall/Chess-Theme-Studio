// v2.23 : le hub du site ne défile plus — il prend sa hauteur, passe sur 2 puis 3 colonnes s'il dépasse la fenêtre (les groupes de
// liens ne se coupent pas) ; la séance du jour et les positions du jour sont en haut du panneau.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 1000 });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><title>chess.com</title></head><body><p>accueil</p></body></html>' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(400);
  await an.evaluate(() => new Promise((r) => {
    const s = CX.migrate(null); s.features.hub.enabled = true; s.features.hub.ratingCard = false; s.features.sessionTracker.enabled = true;
    Object.keys(s.features.hub.presets || {}).forEach((k) => { s.features.hub.presets[k] = true; }); // tous les liens : un panneau long
    chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false },
      cxDrillInfo: { dues: [Date.now() - 1000], fresh: 4, size: 5, at: Date.now() }, cxOpInfo: { dues: [], fresh: 1, size: 5, at: Date.now() } }, r);
  }));
  const cc = await ctx.newPage(); cc.on('pageerror', (e) => errs.push('chess.com: ' + String(e.message).slice(0, 200)));
  const panel = () => cc.evaluate(() => { const sh = document.getElementById('cx-hub').shadowRoot, p = sh.querySelector('.panel'), r = p.getBoundingClientRect(); return { cls: p.className, w: Math.round(r.width), h: p.offsetHeight, scroll: p.scrollHeight > p.clientHeight + 1, top: Math.round(r.top), bottom: Math.round(r.top + p.offsetHeight), vh: innerHeight, first: [...p.querySelectorAll('.today > [data-act]')].map((x) => x.dataset.act).concat([p.firstElementChild.className]).slice(0, 3), links: sh.querySelectorAll('a.l').length, groups: sh.querySelectorAll('.grp').length }; });
  const openHub = async () => { await cc.evaluate(() => document.getElementById('cx-hub').shadowRoot.querySelector('[data-act="toggle"]').click()); await cc.waitForTimeout(600); };
  for (const [w, h, want] of [[1400, 1000, 'grande'], [1400, 520, 'petite']]) {
    await cc.setViewportSize({ width: w, height: h });
    await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(1800); await openHub();
    const p = await panel();
    ok(!p.scroll && p.bottom <= p.vh - 8 && p.top >= 0, `fenêtre ${want} (${h} px) : le panneau tient sans défiler`, p);
    if (want === 'grande') ok(!/c2|c3/.test(p.cls) && p.w <= 320, 'grande fenêtre : une colonne', p.cls);
    else ok(/c2|c3/.test(p.cls) && p.w > 600, 'petite fenêtre : sur plusieurs colonnes, plus large', { cls: p.cls, w: p.w });
    ok(p.first[0] === 'session' && p.first[1] === 'drill' && p.first[2] === 'today', 'en haut du panneau : « Séance du jour » puis « Positions du jour »', p.first);
    await cc.screenshot({ path: path.join(OUT, `v223-hub-${want}.png`) });
  }
  // les groupes de liens ne sont jamais coupés entre deux colonnes
  const cut = await cc.evaluate(() => [...document.getElementById('cx-hub').shadowRoot.querySelectorAll('.grp')].filter((g) => g.getClientRects().length > 1).length);
  ok(cut === 0, 'aucun groupe de liens coupé entre deux colonnes', cut);
  // agrandir la fenêtre : le panneau revient sur une colonne
  await cc.setViewportSize({ width: 1400, height: 1000 }); await cc.waitForTimeout(400);
  ok(!/c2|c3/.test((await panel()).cls), 'fenêtre agrandie : retour sur une colonne');
  ok(errs.length === 0, 'aucune erreur de page', errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  await ctx.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
