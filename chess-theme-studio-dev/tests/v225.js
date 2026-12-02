// v2.25 : les boutons du bas du hub au choix (de 1 à 4, dans l'ordre voulu : les réglages et les onglets de la page Analyse),
// le récit de la partie replié par défaut (une ligne qu'on déplie, et le choix est gardé).
const { launch } = require('./browser'); const path = require('path'), fs = require('fs'), vm = require('vm');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');

/* ================================================================ sans navigateur */
{
  const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
  ['shared/defaultSettings.js', 'shared/hublinks.js'].forEach((f) => vm.runInContext(read(f), ctx));
  const CX = ctx.CX, of = (foot) => CX.hubFootOf({ foot }).join();
  ok(CX.HUB_FOOT.map((b) => b.id).join() === 'open,ana,revues,prog,studio' && CX.DEFAULT_SETTINGS.features.hub.foot.join() === 'open,revues,prog,studio' && of(undefined) === 'open,revues,prog,studio',
    'choix des boutons du bas : les réglages et les 4 onglets de la page Analyse ; par défaut Ouvertures, Historique, Progression, Réglages');
  ok(of(['prog']) === 'prog' && of(['studio', 'open', 'studio', 'zzz', 'ana']) === 'studio,open,ana' && of(['open', 'ana', 'revues', 'prog', 'studio']) === 'open,ana,revues,prog' && of([]) === 'open,revues,prog,studio' && of('x') === 'open,revues,prog,studio',
    'de 1 à 4 boutons, dans l\'ordre choisi, sans doublon ni bouton inconnu ; aucun = ceux par défaut');
  const raw = CX.hubPanelHTML({ presets: {}, custom: [], foot: ['prog', 'studio', 'ana'] }, { pgn: true }).split('<div class="foot">')[1];
  ok(/^<button class="l" data-act="tab" data-tab="prog">📈 Progression<\/button><button class="l" data-act="studio" data-tab="studio">⚙️ Réglages<\/button><button class="l" data-act="tab" data-tab="ana">🔬 Analyse de parties<\/button><button class="l" data-act="pgn">📋 PGN<\/button><\/div>$/.test(raw),
    'boutons : Progression, Réglages, Analyse de parties, puis « 📋 PGN » quand la copie est possible', raw.slice(0, 400));
}

/* ================================================================ dans Edge */
(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 1000 });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><title>chess.com</title></head><body><p>accueil</p></body></html>' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  const op = await ctx.newPage(); watch(op, 'options');
  await op.goto(`chrome-extension://${id}/analyse/analyse.html`); await op.waitForTimeout(400);
  await op.evaluate(() => new Promise((r) => { const s = CX.migrate(null); s.features.hub.enabled = true; s.features.hub.ratingCard = false; delete s.features.hub.foot;
    chrome.storage.local.set({ chessSettings: s, chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' }, chessWelcomeSeen: true, cxAuto: { on: false } }, r); }));

  /* ---------------- Studio : la carte « Boutons du bas du hub » */
  await op.goto(`chrome-extension://${id}/options/options.html`); await op.waitForTimeout(1200);
  await op.click('.nav[data-tab="tab-hub"]'); await op.waitForTimeout(300);
  await op.evaluate(() => document.getElementById('hubFoot').scrollIntoView());
  const rows =() => op.evaluate(() => [...document.querySelectorAll('#hubFoot .hfoot')].map((r) => { const i = r.querySelector('input'); return (i.checked ? '+' : '-') + r.dataset.id + (i.disabled ? '!' : ''); }).join(' '));
  // le Studio s'enregistre avec « 💾 Enregistrer » (comme tous ses réglages) : on enregistre, puis on lit le réglage
  const saved = async () => { if (await op.evaluate(() => !document.getElementById('btn-save').disabled)) { await op.click('#btn-save'); await op.waitForTimeout(250); } return op.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => r(((x.chessSettings || {}).features.hub.foot || []).join())))); };
  const prev = () => op.evaluate(() => [...document.getElementById('hubPreview').shadowRoot.querySelectorAll('.foot [data-tab]')].map((b) => b.dataset.tab).join());
  const r0 = await rows();
  ok(r0 === '+open +revues +prog +studio -ana!' && await op.evaluate(() => /4 bouton\(s\) sur 4/.test(document.getElementById('hubFootN').textContent) && document.querySelectorAll('#hubFoot .num').length === 4),
    'par défaut : 4 boutons cochés et numérotés, le 5e grisé (4 au plus)', r0);
  await op.click('#hubFoot input[data-fid="prog"]'); await op.waitForTimeout(300);
  ok(await rows() === '+open +revues +studio -ana -prog' && await saved() === 'open,revues,studio' && await prev() === 'open,revues,studio', 'décocher Progression : 3 boutons, enregistré, l\'aperçu suit', await rows());
  await op.click('#hubFoot input[data-fid="ana"]'); await op.waitForTimeout(300);
  ok(await saved() === 'open,revues,studio,ana', 'cocher Analyse de parties : ajouté à la fin', await saved());
  await op.click('#hubFoot [data-fmv="-1"][data-id="ana"]'); await op.waitForTimeout(300);
  ok(await saved() === 'open,revues,ana,studio' && await rows() === '+open +revues +ana +studio -prog!', '↑ : Analyse de parties monte d\'un cran', await rows());
  await op.click('#hubFoot [data-fmv="1"][data-id="open"]'); await op.waitForTimeout(300);
  ok(await saved() === 'revues,open,ana,studio', '↓ : Ouvertures descend d\'un cran', await saved());
  // glisser-déposer : Réglages déposé sur Historique (le 1er) prend sa place
  await op.evaluate(() => {
    const row = (k) => document.querySelector(`#hubFoot .hfoot[data-id="${k}"]`), dt = new DataTransfer();
    row('studio').dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    row('revues').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    row('revues').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await op.waitForTimeout(300);
  ok(await saved() === 'studio,revues,open,ana' && await prev() === 'studio,revues,open,ana', 'glisser-déposer : Réglages passe en premier (aperçu compris)', await saved());
  for (const k of ['revues', 'open', 'ana']) { await op.click(`#hubFoot input[data-fid="${k}"]`); await op.waitForTimeout(250); }
  ok(await rows() === '+studio! -open -ana -revues -prog' && await saved() === 'studio' && await prev() === 'studio', 'un seul bouton : sa case est grisée (au moins 1)', await rows());
  await op.screenshot({ path: path.join(OUT, 'v225-options.png') });
  for (const k of ['prog', 'ana', 'open']) { await op.click(`#hubFoot input[data-fid="${k}"]`); await op.waitForTimeout(250); }
  ok(await saved() === 'studio,prog,ana,open' && await rows() === '+studio +prog +ana +open -revues!', 'on revient à 4 boutons : le 5e se grise de nouveau', await rows());

  /* ---------------- le hub du site : les boutons choisis, chacun vers son onglet */
  const cc = await ctx.newPage(); watch(cc, 'chess.com');
  await cc.goto('https://www.chess.com/home'); await cc.waitForTimeout(1800);
  const openHub = () => cc.evaluate(() => { const sh = document.getElementById('cx-hub').shadowRoot, p = sh.querySelector('.panel'); if (!p || !p.offsetHeight) sh.querySelector('[data-act="toggle"]').click(); });
  await openHub(); await cc.waitForTimeout(500);
  const foot = await cc.evaluate(() => [...document.getElementById('cx-hub').shadowRoot.querySelectorAll('.foot .l')].map((b) => b.textContent.trim()));
  ok(foot.join('|') === '⚙️ Réglages|📈 Progression|🔬 Analyse de parties|♟ Ouvertures', 'hub : les 4 boutons choisis, dans l\'ordre choisi', foot);
  const goTab = async (tab) => {
    await openHub(); await cc.waitForTimeout(400);
    const wait = ctx.waitForEvent('page');
    await cc.evaluate((t) => document.getElementById('cx-hub').shadowRoot.querySelector(`.foot [data-tab="${t}"]`).click(), tab);
    const p = await wait; await p.waitForTimeout(1300);
    const r = await p.evaluate(() => ({ url: location.pathname.split('/').slice(-2).join('/') + location.hash, shown: [...document.querySelectorAll('.pane')].filter((x) => !x.hidden).map((x) => x.id).join(), h: (document.getElementById('h-tab') || {}).textContent || '' }));
    await p.close(); return r;
  };
  const tProg = await goTab('prog'), tAna = await goTab('ana'), tOpen = await goTab('open');
  await op.close(); // « Réglages » ouvre le Studio (ou revient sur celui qui est déjà ouvert) : on ferme d'abord le nôtre
  const tSet = await goTab('studio');
  ok(tProg.shown === 'tab-prog' && tAna.shown === 'tab-ana' && tOpen.shown === 'tab-open' && /› 🔬 Analyse de parties/.test(tAna.h), 'chaque bouton ouvre son onglet de la page Analyse', { tProg, tAna, tOpen });
  ok(/options\/options\.html/.test(tSet.url), '« ⚙️ Réglages » ouvre le Studio', tSet);
  const ex = await ctx.newPage(); await ex.goto(`chrome-extension://${id}/analyse/analyse.html`); await ex.waitForTimeout(300);
  await ex.evaluate(() => new Promise((r) => chrome.storage.local.get('chessSettings', (x) => { x.chessSettings.features.hub.foot = ['revues']; chrome.storage.local.set({ chessSettings: x.chessSettings }, r); })));
  await cc.reload(); await cc.waitForTimeout(1500); await openHub(); await cc.waitForTimeout(500);
  const one = await cc.evaluate(() => { const b = [...document.getElementById('cx-hub').shadowRoot.querySelectorAll('.foot .l')]; return b.map((x) => x.textContent.trim() + ':' + Math.round(x.getBoundingClientRect().width)); });
  ok(one.length === 1 && /^🗂 Historique:2\d\d$/.test(one[0]), 'un seul bouton : il prend toute la largeur du pied', one);
  await cc.screenshot({ path: path.join(OUT, 'v225-hub.png') });

  /* ---------------- le récit de la partie : replié, se déplie, le choix est gardé */
  const rv = await ctx.newPage(); watch(rv, 'revue');
  await rv.goto(`chrome-extension://${id}/review/review.html?demo=1`); await rv.waitForTimeout(2500);
  await rv.evaluate(() => { const b = document.querySelector('.tabb[data-tab="summary"]'); if (b) b.click(); }); await rv.waitForTimeout(500);
  const st = () => rv.evaluate(() => { const s = document.getElementById('story'), d = s && s.querySelector('details'), p = d && d.querySelector('p'); return { shown: !!s && !s.hidden, open: !!(d && d.open), h: s ? s.offsetHeight : 0, p: p ? p.offsetHeight : -1, vis: p ? p.checkVisibility() : null, title: d ? d.querySelector('summary').textContent : '', txt: p ? p.textContent : '' }; });
  const s0 = await st();
  ok(s0.shown && !s0.open && s0.vis === false && s0.h < 50 && s0.title === '📖 Le récit de ta partie' && /Tu as gagné par échec et mat/.test(s0.txt), 'récit replié par défaut : une ligne « 📖 Le récit de ta partie » (le texte est prêt dessous)', s0);
  await rv.click('#story summary'); await rv.waitForTimeout(300);
  const s1 = await st();
  ok(s1.open && s1.vis === true && s1.h > 80 && await rv.evaluate(() => localStorage.getItem('cxStoryOpen') === '1'), 'un clic le déplie, et le choix est gardé', s1);
  await rv.reload(); await rv.waitForTimeout(2500); await rv.evaluate(() => { const b = document.querySelector('.tabb[data-tab="summary"]'); if (b) b.click(); }); await rv.waitForTimeout(500);
  ok((await st()).open, 'revue suivante : le récit s\'ouvre déplié');
  await rv.screenshot({ path: path.join(OUT, 'v225-story.png') });
  await rv.click('#story summary'); await rv.waitForTimeout(300);
  ok(!(await st()).open && await rv.evaluate(() => localStorage.getItem('cxStoryOpen') === '0'), 'replié de nouveau : gardé replié');

  ok(errs.length === 0, 'aucune erreur de page', errs);
  await ctx.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
