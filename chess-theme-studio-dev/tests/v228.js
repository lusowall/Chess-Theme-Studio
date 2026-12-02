// v2.28 (mis à jour en v2.29 : plus de bandeau, « 👋 Bienvenue » seulement à la 1re ouverture) : l'« emballage » (retour du testeur) — la page « 👋 Bienvenue » d'abord (tuiles courtes, détails repliés), une visite guidée
// façon tutoriel de jeu vidéo (proposée dès l'écran du compte à l'installation, puis une par onglet du Studio, une par onglet de la page
// Analyse, une pour la revue), une aide « ? » pour chaque réglage du hub (l'aperçu s'éclaire), du texte plus grand partout.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };

// l'état de la visite en cours : titre, compteur, bulle (dans la fenêtre ?), zone éclairée
const tour = (pg) => pg.evaluate(() => {
  const h = document.getElementById('cx-tour'); if (!h) return null;
  const r = h.shadowRoot, b = r.querySelector('.bub').getBoundingClientRect(), sp = r.querySelector('.spot');
  return { title: r.querySelector('h3').textContent, text: r.querySelector('p').textContent, cnt: r.querySelector('.cnt').textContent, next: r.querySelector('.next').textContent,
    skip: r.querySelector('.skip').textContent, none: sp.classList.contains('none'), spot: (({ left, top, width, height }) => ({ left, top, width, height }))(sp.getBoundingClientRect()),
    inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, bub: [b.left, b.top, b.right, b.bottom].map(Math.round).concat([innerWidth, innerHeight]) };
});
const tNext = (pg) => pg.evaluate(() => document.getElementById('cx-tour').shadowRoot.querySelector('.next').click());
const offerOf = (pg) => pg.evaluate(() => { const h = document.getElementById('cx-tour-offer'); if (!h) return null; const r = h.shadowRoot; return { title: r.querySelector('b').textContent, text: r.querySelector('p').textContent, go: r.querySelector('.go').textContent, no: r.querySelector('.no').textContent, note: r.querySelector('small').textContent }; });
// toute la visite, étape par étape : les titres, la bulle toujours dans la fenêtre, la zone éclairée sur sa cible
async function walk(pg, wait) {
  const seen = []; let st = await tour(pg), guard = 0;
  while (st && guard++ < 30) {
    await pg.waitForTimeout(wait || 700); st = await tour(pg); if (!st) break;
    seen.push({ title: st.title, cnt: st.cnt, inside: st.inside, none: st.none, w: Math.round(st.spot.width), bub: st.bub });
    const last = /^(\d+) \/ \1$/.test(st.cnt); await tNext(pg); if (last) { await pg.waitForTimeout(300); break; }
  }
  return { seen, closed: !(await tour(pg)) };
}
const store = (pg, k) => pg.evaluate((key) => new Promise((r) => chrome.storage.local.get(key, (x) => r(x[key]))), k);

(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url(), cors = { 'access-control-allow-origin': '*' };
    if (/\/pub\/player\/[^/]+$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ username: 'LusoWall', country: 'https://api.chess.com/pub/country/FR' }) });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ archives: [], games: [] }) });
  });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body>page</body></html>' }));
  await ctx.route('https://lichess.org/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body>lichess</body></html>' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, base = `chrome-extension://${id}/`, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  for (const p of ctx.pages()) if (/welcome\.html/.test(p.url())) await p.close(); // la page ouverte à l'installation
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(base + 'analyse/analyse.html'); await an.waitForTimeout(300);
  const reset = (x) => an.evaluate((o) => new Promise((r) => { localStorage.clear(); chrome.storage.local.clear(() => chrome.storage.local.set(o || {}, r)); }), x || null);

  /* ================================================================ installation : le compte, puis la visite proposée (ou « Plus tard ») */
  await reset();
  const wl = await ctx.newPage(); watch(wl, 'welcome');
  await wl.goto(base + 'welcome/welcome.html'); await wl.waitForTimeout(500);
  await wl.selectOption('#lang', 'fr'); await wl.waitForTimeout(150);
  const w0 = await wl.evaluate(() => ({ after: document.getElementById('after').hidden, fs: parseFloat(getComputedStyle(document.body).fontSize), h1: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize) }));
  await wl.click('#skip'); await wl.waitForTimeout(400);
  const w1 = await wl.evaluate(() => ({ after: !document.getElementById('after').hidden, accountRow: !document.getElementById('go').parentNode.hidden, title: document.getElementById('t-tourT').textContent, go: document.getElementById('open').textContent, later: document.getElementById('later').textContent, note: document.getElementById('t-tourNote').textContent }));
  ok(w0.after && w0.fs >= 17 && w0.h1 >= 24 && w1.after && !w1.accountRow && /visite guidée/i.test(w1.title) && w1.go === 'Commencer la visite' && w1.later === 'Plus tard' && /🎓 Visite guidée/.test(w1.note) && /Studio/.test(w1.note),
    'installation : « Passer » le compte propose quand même la visite, avec « Plus tard » et le rappel du bouton 🎓 du Studio (texte plus grand)', { w0, w1 });
  ok((await store(wl, 'chessAnalysisProfile') || {}).uiLang === 'fr', 'sans compte, la langue choisie est gardée pour le reste (Studio, visite)', await store(wl, 'chessAnalysisProfile'));
  await wl.screenshot({ path: path.join(OUT, 'v228-install.png') });
  await wl.click('#later');
  const landed = await until(wl, () => /options\.html#bienvenue$/.test(location.href) && document.querySelector('.tab.active') && document.querySelector('.tab.active').id === 'tab-info', 6000);
  await wl.waitForTimeout(1500);
  ok(landed && !(await offerOf(wl)) && !(await tour(wl)) && (await store(wl, 'cxTour') || {}).studio > 0,
    '« Plus tard » : l\'onglet devient le Studio, sur la page « 👋 Bienvenue », sans redemander la visite', { landed, url: wl.url() });
  await wl.close();

  await reset();
  const wl2 = await ctx.newPage(); watch(wl2, 'welcome2');
  await wl2.goto(base + 'welcome/welcome.html'); await wl2.waitForTimeout(400);
  await wl2.selectOption('#lang', 'fr'); await wl2.fill('#user', 'lusowall'); await wl2.click('#go');
  const saved = await until(wl2, () => !document.getElementById('after').hidden, 5000);
  const prof = await store(wl2, 'chessAnalysisProfile');
  await wl2.click('#open');
  const started = await until(wl2, () => /options\.html#bienvenue$/.test(location.href) && !!document.getElementById('cx-tour'), 6000);
  await wl2.waitForTimeout(700);
  const t0 = await tour(wl2);
  ok(saved && prof && prof.username === 'LusoWall' && started && t0 && t0.title === '👋 Bienvenue !' && t0.none && t0.inside && /^1 \/ \d+$/.test(t0.cnt) && t0.next === 'Suivant →' && t0.skip === 'Passer',
    'compte enregistré puis « 🎓 Lancer la visite » : le Studio s\'ouvre et la visite démarre (bulle au centre, en français)', { saved, prof: prof && prof.username, t0 });
  await wl2.screenshot({ path: path.join(OUT, 'v228-tour-start.png') });
  const full = await walk(wl2, 900);
  const titles = full.seen.map((x) => x.title);
  ok(full.closed && full.seen.length === 13 && full.seen.every((x) => x.inside) && titles[1] === '🎨 Ton thème' && titles.includes('🧭 Le hub') && titles.includes('🎓 Une aide par onglet') && titles[12] === '🏁 C\'est parti !'
    && full.seen.slice(1).every((x) => !x.none && x.w > 10) && (await store(wl2, 'cxTour') || {}).studio > 0,
    'la grande visite du Studio : 13 étapes, chaque zone éclairée, la bulle toujours dans la fenêtre, puis « vue »', { titles, bad: full.seen.filter((x) => !x.inside || (x.none && x.title !== '👋 Bienvenue !')) });
  await wl2.close();

  /* ================================================================ le Studio : « 👋 Bienvenue » d'abord, tuiles, détails repliés, texte plus grand */
  await reset({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxTour: { welcome: 1 } });
  const st = await ctx.newPage(); watch(st, 'studio');
  await st.goto(base + 'options/options.html'); await st.waitForTimeout(1200);
  const s0 = await st.evaluate(() => {
    const navs = [...document.querySelectorAll('.nav')], fs = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
    const feats = [...document.querySelectorAll('#tab-info .feat')];
    return { first: navs[0].dataset.tab, firstTxt: navs[0].textContent.trim(), active: document.querySelector('.tab.active').id, title: document.querySelector('#tab-info .wtitle').textContent,
      feats: feats.length, closed: feats.every((f) => !f.querySelector('details.more').open), gos: feats.map((f) => f.querySelector('[data-go]').dataset.go),
      sums: feats.map((f) => f.querySelector('.fsum').textContent.length), safety: [...document.querySelectorAll('#tab-info details.more.big')].map((d) => d.open),
      body: fs('body'), h2: fs('#tab-hub .card h2'), hint: fs('#tab-abtn .hint'), chk: fs('#tab-tools label.chk'), nav: fs('.nav'),
      folded: [...document.querySelectorAll('#tab-abtn details.hintd')].length, longOut: [...document.querySelectorAll('.tab:not(#tab-info) .card p.hint')].filter((p) => !p.closest('details') && p.textContent.trim().length >= 170).length,
      shortIn: !!document.querySelector('[data-i18n="o302"]').closest('details') };
  });
  ok(s0.first === 'tab-info' && s0.firstTxt === '👋 Bienvenue' && s0.active === 'tab-info' && /Bienvenue dans Chess Theme Studio/.test(s0.title),
    'Studio ouvert pour la 1re fois après l\'installation : la page « 👋 Bienvenue » est en premier et s\'affiche d\'abord', s0);
  ok(s0.feats === 7 && s0.closed && s0.gos.join() === 'tab-theme,tab-anim,tab-celeb,tab-abtn,analyse,tab-hub,tab-tools' && s0.sums.every((n) => n < 90) && s0.safety.length === 3 && s0.safety.every((o) => !o),
    '7 tuiles : un titre simple, une phrase courte, le détail sous « En savoir plus » ; sécurité, triche et ban repliés', s0);
  ok(s0.body >= 15.5 && s0.h2 >= 18 && s0.hint >= 14 && s0.chk >= 15.5 && s0.nav >= 16, 'texte plus grand partout dans le Studio (avant : 14 px, aides 12,5 px)', s0);
  ok(s0.folded >= 3 && s0.longOut === 0 && !s0.shortIn, 'les longues explications sont rangées sous « ⓘ En savoir plus », les courtes restent visibles', s0);
  const dot0 = await st.evaluate(() => document.getElementById('btn-tour-tab').classList.contains('new'));
  ok(dot0 && !(await offerOf(st)), 'pas de bandeau « Lancer la visite » : un petit point vert sur « 🎓 Visite guidée »', { dot0 });
  await st.screenshot({ path: path.join(OUT, 'v228-bienvenue.png') });
  await st.reload(); await st.waitForTimeout(1500);
  const s1 = await st.evaluate(() => { const navs = [...document.querySelectorAll('.nav')]; return { last: navs[navs.length - 1].dataset.tab, lastTxt: navs[navs.length - 1].textContent.trim(), active: document.querySelector('.tab.active').id, title: document.querySelector('#tab-info .wtitle').textContent }; });
  ok(s1.last === 'tab-info' && s1.lastTxt === 'ℹ️ Info' && s1.active === 'tab-theme' && s1.title === 'ℹ️ Chess Theme Studio, en bref' && !(await offerOf(st)),
    'ouvert une 2e fois : la page redevient « ℹ️ Info », en bas du menu, et le Studio s\'ouvre sur le thème', s1);
  await st.evaluate(() => document.querySelector('.nav[data-tab="tab-info"]').click()); await st.waitForTimeout(200);
  await st.evaluate(() => { const d = document.querySelector('#tab-info .feat details.more'); d.open = true; });
  const more = await st.evaluate(() => { const d = document.querySelector('#tab-info .feat details.more p'); return d.checkVisibility() && d.textContent.length > 100; });
  await st.evaluate(() => document.querySelector('#tab-info .feat [data-go="tab-hub"]').click()); await st.waitForTimeout(300);
  ok(more && await st.evaluate(() => document.querySelector('.tab.active').id === 'tab-hub' && document.querySelector('.nav.active').dataset.tab === 'tab-hub'),
    '« En savoir plus » déplie le détail ; « Y aller → » ouvre l\'onglet de la tuile');

  /* ---------------- hub : un « ? » par réglage, l'aperçu qui s'éclaire, le petit écran, la carte Elo d'exemple */
  const h0 = await st.evaluate(async () => {
    const qs = [...document.querySelectorAll('#tab-hub .qm')], help = document.getElementById('hh-foot');
    const before = help.hidden; document.querySelector('.qm[data-help="hh-foot"]').click(); const shownNow = !help.hidden && help.checkVisibility();
    document.querySelector('.qm[data-help="hh-foot"]').click();
    const card = document.querySelector('#tab-hub [data-hubhl=".foot"]'), root = document.getElementById('hubPreview').shadowRoot;
    card.dispatchEvent(new MouseEvent('mouseenter')); const lit = !!root.querySelector('.foot.cxhl');
    card.dispatchEvent(new MouseEvent('mouseleave')); const unlit = !root.querySelector('.cxhl');
    const pos = document.getElementById('hubPos'); pos.value = 'bottom-left'; pos.dispatchEvent(new Event('input', { bubbles: true }));
    const mini = document.getElementById('hubMini').className;
    const rc = document.getElementById('hubRating'); rc.checked = true; rc.dispatchEvent(new Event('change', { bubbles: true }));
    const withRc = !!document.getElementById('hubPreview').shadowRoot.querySelector('.rc');
    rc.checked = false; rc.dispatchEvent(new Event('change', { bubbles: true }));
    const noRc = !document.getElementById('hubPreview').shadowRoot.querySelector('.rc');
    return { n: qs.length, helps: qs.map((q) => document.getElementById(q.dataset.help).textContent.length), before, shownNow, after: help.hidden, lit, unlit, mini, withRc, noRc };
  });
  ok(h0.n === 7 && h0.helps.every((n) => n > 40) && h0.before && h0.shownNow && h0.after, 'hub : un « ? » pour chaque réglage (7), qui ouvre et referme son aide', h0);
  ok(h0.lit && h0.unlit, 'survoler un réglage éclaire sa partie dans l\'aperçu du hub (ici les boutons du bas)', h0);
  ok(/miniscreen bottom-left/.test(h0.mini) && h0.withRc && h0.noRc, 'le petit écran montre la place du bouton ; la carte Elo d\'exemple suit sa case', h0);
  await st.fill('#hubCName', 'Mon club'); await st.fill('#hubCUrl', 'https://example.org/club'); await st.click('#hubCAdd'); await st.waitForTimeout(300);
  const mine = await st.evaluate(() => { const c = document.querySelector('#tab-hub [data-hubhl=".grp.mine"]'), r = document.getElementById('hubPreview').shadowRoot; c.dispatchEvent(new MouseEvent('mouseenter'));
    const lit = [...r.querySelectorAll('.cxhl')].map((x) => x.textContent.slice(0, 40)); c.dispatchEvent(new MouseEvent('mouseleave')); return lit; });
  const widths = [];
  for (const t of ['tab-info', 'tab-theme', 'tab-hub', 'tab-anim']) { await st.evaluate((x) => document.querySelector('.nav[data-tab="' + x + '"]').click(), t); widths.push(await st.evaluate(() => Math.round(document.querySelector('.side').getBoundingClientRect().width))); }
  await st.evaluate(() => document.querySelector('.nav[data-tab="tab-hub"]').click());
  ok(mine.length === 1 && /Mon club/.test(mine[0]) && widths.every((w) => w === widths[0]), '« ⭐ Mes liens » éclaire ton groupe à toi ; la colonne de gauche garde sa largeur d\'un onglet à l\'autre', { mine, widths });
  await st.evaluate(() => { document.querySelector('.qm[data-help="hh-links"]').click(); document.querySelector('#tab-hub [data-hubhl=".cols"]').dispatchEvent(new MouseEvent('mouseenter')); });
  await st.screenshot({ path: path.join(OUT, 'v228-hub.png'), fullPage: true });

  /* ---------------- une visite par onglet (bouton « 🎓 Visite guidée » de l'en-tête) */
  const per = {};
  for (const tab of ['tab-theme', 'tab-anim', 'tab-celeb', 'tab-abtn', 'tab-tools', 'tab-hub']) {
    await st.evaluate((t) => document.querySelector('.nav[data-tab="' + t + '"]').click(), tab); await st.waitForTimeout(250);
    await st.click('#btn-tour-tab'); await st.waitForTimeout(800);
    const r = await walk(st, 650);
    per[tab] = { n: r.seen.length, first: r.seen[0] && r.seen[0].title, last: r.seen.length && r.seen[r.seen.length - 1].title, lit: r.seen.every((x) => !x.none && x.w > 10), inside: r.seen.every((x) => x.inside), closed: r.closed, out: r.seen.filter((x) => !x.inside).map((x) => x.title + ' ' + x.bub.join(',')) };
  }
  ok(Object.values(per).every((p) => p.n >= 4 && p.lit && p.inside && p.closed && p.last === '🎓 Quand tu veux') && per['tab-theme'].first === '🔌 Thème activé' && per['tab-hub'].first === '🧭 Ton hub' && per['tab-anim'].first === '🎬 Tes animations',
    'chaque onglet du Studio a sa visite (4 à 9 étapes), chaque étape éclaire sa zone', per);
  await st.evaluate(() => document.querySelector('.nav[data-tab="tab-info"]').click()); await st.click('#btn-tour-tab'); await st.waitForTimeout(700);
  const big = await tour(st);
  await st.keyboard.press('ArrowRight'); await st.waitForTimeout(800); const k1 = await tour(st);
  await st.keyboard.press('ArrowLeft'); await st.waitForTimeout(700); const k0 = await tour(st);
  await st.keyboard.press('Escape'); await st.waitForTimeout(300);
  ok(big && big.title === '👋 Bienvenue !' && k1 && k1.title === '🎨 Ton thème' && k0 && k0.title === '👋 Bienvenue !' && !(await tour(st)),
    'sur « ℹ️ Info », le bouton lance la grande visite ; → ← au clavier, Échap pour sortir', { big: big && big.title, k1: k1 && k1.title, k0: k0 && k0.title });

  /* ---------------- en anglais */
  await st.evaluate(() => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'en', platform: 'chesscom', username: 'LusoWall' } }, r)));
  await st.reload(); await st.waitForTimeout(1200);
  const en = await st.evaluate(() => ({ nav: document.querySelector('.nav[data-tab="tab-info"]').textContent.trim(), title: document.querySelector('#tab-info .wtitle').textContent, go: document.querySelector('.feat [data-go]').textContent, more: document.querySelector('.feat summary').textContent, btn: document.getElementById('btn-tour-tab').textContent, help: document.getElementById('hh-site').textContent }));
  await st.evaluate(() => document.querySelector('.nav[data-tab="tab-hub"]').click()); await st.click('#btn-tour-tab'); await st.waitForTimeout(700);
  const enT = await tour(st); await st.keyboard.press('Escape');
  ok(en.nav === 'ℹ️ Info' && en.title === 'ℹ️ Chess Theme Studio at a glance' && en.go === 'Go there →' && en.more === 'Read more' && en.btn === '🎓 Guided tour' && /^The hub is/.test(en.help)
    && enT && enT.title === '🧭 Your hub' && enT.next === 'Next →' && enT.skip === 'Skip', 'tout est traduit en anglais (page, aides du hub, visite)', { en, enT });
  await st.close();

  /* ================================================================ page Analyse : proposée à la 1re visite, une visite par onglet */
  await reset({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false } });
  const ap = await ctx.newPage(); watch(ap, 'analyse2');
  await ap.goto(base + 'analyse/analyse.html');
  const offered = await until(ap, () => document.getElementById('btn-tour').classList.contains('new'), 8000);
  await ap.waitForTimeout(1500); const oa = await offerOf(ap);
  const a0 = await ap.evaluate(() => ({ btn: document.getElementById('btn-tour').textContent.trim(), body: parseFloat(getComputedStyle(document.body).fontSize), hint: parseFloat(getComputedStyle(document.querySelector('.hint')).fontSize), tab: parseFloat(getComputedStyle(document.querySelector('.tabs .tab')).fontSize) }));
  ok(offered && !oa && a0.btn === '🎓 Visite guidée' && a0.body >= 15.5 && a0.hint >= 14 && a0.tab >= 16,
    'page Analyse : bouton « 🎓 Visite guidée » avec un point vert la 1re fois (pas de bandeau), texte plus grand', { oa, a0 });
  await ap.click('#btn-tour'); await ap.waitForTimeout(900);
  const at = await walk(ap, 800), atT = at.seen.map((x) => x.title);
  ok(at.closed && atT[0] === '📊 La page Analyse' && atT[1] === '🗂 Quatre onglets' && atT.includes('👤 Ton profil') && atT.includes('♟ Tes ouvertures') && atT[atT.length - 1] === '🏁 À toi !' && at.seen.every((x) => x.inside)
    && (await store(ap, 'cxTour') || {}).analyse > 0, 'la visite présente la page (onglets, profil), puis l\'onglet ouvert', atT);
  const tabsTxt = await ap.evaluate(() => 0); void tabsTxt;
  await ap.evaluate(() => document.querySelector('.tabs .tab[data-tab="prog"]').click());
  await until(ap, () => !!document.getElementById('pg-plan'), 8000);
  await ap.click('#btn-tour'); await ap.waitForTimeout(900);
  const pt = await walk(ap, 800), ptT = pt.seen.map((x) => x.title);
  ok(pt.closed && ptT[0] === '⚙️ Quelles parties ?' && ptT.includes('🎯 Ton plan') && ptT.includes('📅 Ta séance du jour') && ptT.includes('♔ Les finales') && !ptT.includes('📊 La page Analyse') && pt.seen.every((x) => x.inside && (!x.none || /À toi/.test(x.title))),
    'onglet Progression : sa visite à lui (filtres, plan, séance du jour, finales…), sans repasser par la présentation', ptT);
  await ap.screenshot({ path: path.join(OUT, 'v228-ana.png') });
  await ap.evaluate(() => document.querySelector('.tabs .tab[data-tab="revues"]').click()); await ap.waitForTimeout(900);
  await ap.click('#btn-tour'); await ap.waitForTimeout(900);
  const rt = await tour(ap); await ap.keyboard.press('Escape');
  await ap.evaluate(() => document.querySelector('.tabs .tab[data-tab="ana"]').click()); await ap.waitForTimeout(900);
  await ap.click('#btn-tour'); await ap.waitForTimeout(900);
  const nt = await tour(ap); await ap.keyboard.press('Escape');
  ok(rt && rt.title === '📁 Dossiers et filtres' && nt && nt.title === '⏱️ Les cadences', 'Historique et Analyse ont aussi leur visite', { rt: rt && rt.title, nt: nt && nt.title });
  await ap.reload(); await ap.waitForTimeout(2500);
  ok(!(await offerOf(ap)) && !(await ap.evaluate(() => document.getElementById('btn-tour').classList.contains('new'))), 'visite faite : plus de point vert');

  const pp = await ctx.newPage(); watch(pp, 'popup'); await pp.goto(base + 'popup/popup.html'); await pp.waitForTimeout(500);
  ok(await pp.evaluate(() => document.getElementById('btn-tour').textContent.trim() === '🎓 Visite guidée'), 'la petite fenêtre de l\'extension a aussi son lien « 🎓 Visite guidée »'); await pp.close();

  /* ================================================================ revue : proposée après le chargement, puis le bouton 🎓 */
  await reset({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false } });
  const rv = await ctx.newPage(); watch(rv, 'review');
  await rv.goto(base + 'review/review.html?demo=1');
  const rDot = await until(rv, () => document.getElementById('btn-tour').classList.contains('new') && !document.getElementById('tabs').hidden, 15000);
  await rv.waitForTimeout(1000); const ro = await offerOf(rv);
  ok(rDot && !ro && await rv.evaluate(() => document.getElementById('btn-tour').textContent.trim() === '🎓 Visite guidée' && parseFloat(getComputedStyle(document.body).fontSize) >= 15),
    'revue : bouton 🎓 dans l\'en-tête avec un point vert la 1re fois, rien par-dessus la revue', { ro });
  await rv.click('#btn-tour'); await rv.waitForTimeout(800);
  await rv.screenshot({ path: path.join(OUT, 'v228-review-tour.png') });
  const vt = await walk(rv, 800), vtT = vt.seen.map((x) => x.title);
  ok(vt.closed && vtT[0] === '🔬 Ta revue' && ['♟ L\'échiquier', '📏 La barre d\'évaluation', '💬 Le commentaire', '📋 Résumé et coups', '⏯ Les commandes'].every((t) => vtT.includes(t)) && vt.seen.every((x) => x.inside)
    && (await store(rv, 'cxTour') || {}).review > 0, 'la visite de la revue : échiquier, barre, commentaire, résumé, commandes…', vtT);
  // les flèches du clavier pilotent la visite, pas la partie derrière
  const cur0 = await rv.evaluate(() => document.querySelector('#movelist .cur, #movelist .on, #movelist [aria-current]') ? document.querySelector('#movelist .cur, #movelist .on, #movelist [aria-current]').textContent : '');
  await rv.click('#btn-tour'); await rv.waitForTimeout(700);
  await rv.keyboard.press('ArrowRight'); await rv.waitForTimeout(700); const v1 = await tour(rv);
  await rv.keyboard.press('Escape'); await rv.waitForTimeout(300);
  const cur1 = await rv.evaluate(() => document.querySelector('#movelist .cur, #movelist .on, #movelist [aria-current]') ? document.querySelector('#movelist .cur, #movelist .on, #movelist [aria-current]').textContent : '');
  ok(v1 && v1.title === '♟ L\'échiquier' && cur0 === cur1 && !(await tour(rv)), 'pendant la visite, → avance la visite (la partie ne bouge pas) ; Échap la ferme', { v1: v1 && v1.title, cur0, cur1 });

  ok(!errs.length, 'aucune erreur de script dans les pages', errs);
  await ctx.close();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
