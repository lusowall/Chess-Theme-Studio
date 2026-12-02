// v2.29: "👋 Welcome" only on the 1st opening after installation, then "ℹ️ Info" at the bottom of the menu (right away if the
// tour is finished); no more "Start the tour" banner (a green dot on "🎓 Guided tour"); hub links in foldable
// panels; a discreet ↑ button to go back up; .cext export and import in the Theme tab; plainer installation and Info page.
const { launch } = require('./browser'); const path = require('path'), fs = require('fs');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, extra) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(150); } return false; };
const tour = (pg) => pg.evaluate(() => { const h = document.getElementById('cx-tour'); if (!h) return null; const r = h.shadowRoot; return { title: r.querySelector('h3').textContent, cnt: r.querySelector('.cnt').textContent }; });
const tNext = (pg) => pg.evaluate(() => document.getElementById('cx-tour').shadowRoot.querySelector('.next').click());
const store = (pg, k) => pg.evaluate((key) => new Promise((r) => chrome.storage.local.get(key, (x) => r(x[key]))), k);
const navState = (pg) => pg.evaluate(() => { const navs = [...document.querySelectorAll('.nav')], i = navs.findIndex((n) => n.dataset.tab === 'tab-info');
  return { pos: i, n: navs.length, label: navs[i].textContent.trim(), active: (document.querySelector('.tab.active') || {}).id, title: document.getElementById('infoTitle').textContent, dot: document.getElementById('btn-tour-tab').classList.contains('new') }; });

(async () => {
  const ctx = await launch(EXT, { width: 1400, height: 950 });
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ archives: [], games: [] }) }));
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body>page</body></html>' }));
  const id = new URL(ctx.serviceWorkers()[0].url()).host, base = `chrome-extension://${id}/`, errs = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  let installTab = false;
  for (let i = 0; i < 20 && !installTab; i++) { installTab = ctx.pages().some((p) => /welcome\.html/.test(p.url())); if (!installTab) await new Promise((r) => setTimeout(r, 150)); }
  for (const p of ctx.pages()) if (/welcome\.html/.test(p.url())) await p.close();
  const an = await ctx.newPage(); watch(an, 'analyse');
  await an.goto(base + 'analyse/analyse.html'); await an.waitForTimeout(400);
  const fresh = await store(an, 'cxTour');
  ok(installTab && fresh && fresh.welcome === 1, 'at installation: the welcome page opens and the Studio\'s 1st opening is marked "Welcome"', fresh);
  const PROF = { uiLang: 'fr', platform: 'chesscom', username: 'LusoWall' };
  const reset = (x) => an.evaluate((o) => new Promise((r) => { localStorage.clear(); chrome.storage.local.clear(() => chrome.storage.local.set(o, r)); }), Object.assign({ chessAnalysisProfile: PROF, chessWelcomeSeen: true, cxAuto: { on: false } }, x));

  /* ================================================================ 1st opening: "👋 Welcome"; once the tour is finished, "ℹ️ Info" right away */
  await reset({ cxTour: { welcome: 1 } });
  const st = await ctx.newPage(); watch(st, 'studio');
  await st.goto(base + 'options/options.html'); await st.waitForTimeout(1300);
  const n0 = await navState(st);
  ok(n0.pos === 0 && n0.label === '👋 Bienvenue' && n0.active === 'tab-info' && n0.title === '👋 Bienvenue dans Chess Theme Studio' && n0.dot && (await store(st, 'cxTour')).welcome === 0,
    '1st opening after installation: "👋 Welcome" on top and shown (seen: next time it will be "ℹ️ Info")', n0);
  const hero = await st.evaluate(() => { const b = document.getElementById('btn-tour'), cs = getComputedStyle(b); return { txt: b.textContent, fs: parseFloat(cs.fontSize), anim: cs.animationName, h: Math.round(b.getBoundingClientRect().height) }; });
  ok(hero.txt === '🎓 Visite guidée · 1 min' && hero.fs <= 16 && hero.anim === 'none' && hero.h <= 46, 'Info page: a normal-sized "Guided tour" button, without a blinking halo', hero);
  await st.screenshot({ path: path.join(OUT, 'v229-bienvenue.png') });
  await st.click('#btn-tour'); await st.waitForTimeout(700);
  let last = null, guard = 0;
  while (guard++ < 20) { const t = await tour(st); if (!t) break; if (/^(\d+) \/ \1$/.test(t.cnt)) { await st.waitForTimeout(700); last = Object.assign({ step: t.title }, await navState(st)); await tNext(st); break; } await tNext(st); await st.waitForTimeout(650); }
  await st.waitForTimeout(500);
  const n1 = await navState(st), ct = await store(st, 'cxTour'), lastTab = await st.evaluate(() => localStorage.getItem('cxOptionsTab'));
  ok(last && last.step === '🏁 C\'est parti !' && last.pos === last.n - 1 && last.label === 'ℹ️ Info',
    'last step of the tour: the page has already become "ℹ️ Info" again, at the bottom of the menu, and the bubble shows it', last);
  ok(!(await tour(st)) && n1.pos === n1.n - 1 && n1.label === 'ℹ️ Info' && n1.active === 'tab-theme' && n1.title === 'ℹ️ Chess Theme Studio, en bref' && !n1.dot && ct.studio > 0 && lastTab === 'tab-theme',
    '"Let\'s go!": off to the theme; "ℹ️ Info" stays at the bottom, the green dot disappears', { n1, ct, lastTab });
  await st.reload(); await st.waitForTimeout(1300);
  const n2 = await navState(st);
  ok(n2.pos === n2.n - 1 && n2.label === 'ℹ️ Info' && n2.active === 'tab-theme' && !n2.dot, 'reopened: "ℹ️ Info" at the bottom, the Studio on the theme', n2);

  // skipping the tour (Esc): it becomes "ℹ️ Info" right away too
  await reset({ cxTour: { welcome: 1 } });
  await st.reload(); await st.waitForTimeout(1300);
  await st.click('#btn-tour'); await st.waitForTimeout(700); await tNext(st); await st.waitForTimeout(700);
  await st.keyboard.press('Escape'); await st.waitForTimeout(400);
  const n3 = await navState(st);
  ok(!(await tour(st)) && n3.pos === n3.n - 1 && n3.label === 'ℹ️ Info' && (await store(st, 'cxTour')).studio > 0, 'tour skipped: "ℹ️ Info" at the bottom right away', n3);
  // an update (not an installation): "ℹ️ Info" at the bottom, the theme, a green dot on the button as long as it has never been used
  await reset({});
  await st.reload(); await st.waitForTimeout(1300);
  const n4 = await navState(st);
  ok(n4.pos === n4.n - 1 && n4.label === 'ℹ️ Info' && n4.active === 'tab-theme' && n4.dot && !(await st.evaluate(() => !!document.getElementById('cx-tour-offer'))),
    'update: nothing new in the menu, no banner; just a green dot on "🎓 Guided tour"', n4);
  await st.click('#btn-tour-tab'); await st.waitForTimeout(600); await st.keyboard.press('Escape'); await st.waitForTimeout(300);
  await st.reload(); await st.waitForTimeout(1300);
  ok(!(await navState(st)).dot, 'the button opened once: no more green dot');

  /* ================================================================ header: "✓ up to date" and "Save"; the .cext in the Theme tab */
  const head = await st.evaluate(() => ({ header: [...document.querySelectorAll('header .actions > *')].map((e) => e.id || e.className), inLib: ['btn-export', 'input-import'].every((i) => document.getElementById(i) && document.getElementById(i).closest('#libCard')),
    importLabel: !!document.querySelector('#libCard label[for="input-import"]'), headerCext: [...document.querySelectorAll('header')].some((h) => /cext/.test(h.textContent)) }));
  ok(head.inLib && head.importLabel && !head.headerCext && head.header.includes('dirty') && head.header.includes('btn-save') && head.header.includes('btn-revert') && !head.header.includes('btn-export'),
    'header: "✓ up to date", "Cancel" and "💾 Save" (useful everywhere); "Export" and "Import .cext" are in the theme library', head);
  // a .cext imported from the library still works (the field just moved)
  const fileIn = await st.$('#input-import');
  ok(!!fileIn && await st.evaluate(() => !!document.getElementById('btn-export').offsetParent), 'the "Export .cext" button is visible in the Theme tab');

  /* ================================================================ hub: foldable link categories (the choice is kept) */
  await st.evaluate(() => document.querySelector('.nav[data-tab="tab-hub"]').click()); await st.waitForTimeout(300);
  const g0 = await st.evaluate(() => { const gs = [...document.querySelectorAll('#hubPresets details.hgrp')];
    return { n: gs.length, open: gs.filter((g) => g.open).length, titles: gs.map((g) => g.querySelector('summary .hgt').textContent), counts: gs.map((g) => g.querySelector('.hgn').textContent),
      on: gs.map((g) => g.querySelector('.hgn').classList.contains('on')), links: document.querySelectorAll('#hubPresets .hlink').length, hidden: [...document.querySelectorAll('#hubPresets .hlink')].filter((l) => !l.checkVisibility()).length,
      height: document.documentElement.scrollHeight }; });
  ok(g0.n === 6 && g0.open === 0 && g0.titles[0] === '🌳 Arbres et bibliothèques d\'ouvertures' && g0.counts.every((c) => /^\d+ \/ \d+$/.test(c)) && g0.on.every((o, i) => o === !/^0 /.test(g0.counts[i])) && g0.hidden === g0.links && g0.height < 2600,
    'hub: 6 folded categories (title + ticked links, e.g. "1 / 8"); the page is no longer 4 screens long', g0);
  await st.evaluate(() => document.querySelector('#hubPresets details.hgrp[data-g="train"] summary').click()); await st.waitForTimeout(200);
  await st.evaluate(() => document.querySelector('#hubPresets details.hgrp[data-g="train"] input[data-id="lichess-puzzles"]').click()); await st.waitForTimeout(200);
  const c1 = await st.evaluate(() => document.querySelector('#hubPresets details.hgrp[data-g="train"] .hgn').textContent);
  await st.screenshot({ path: path.join(OUT, 'v229-hub.png') });
  await st.evaluate(() => document.getElementById('btn-save').click()); await st.waitForTimeout(400);
  await st.reload(); await st.waitForTimeout(1300);
  const g1 = await st.evaluate(() => [...document.querySelectorAll('#hubPresets details.hgrp')].filter((g) => g.open).map((g) => g.dataset.g));
  ok(/^\d+ \/ \d+$/.test(c1) && +c1.split(' ')[0] >= 1 && g1.join() === 'train', 'ticking a link updates the count; the open category stays open after a reload', { c1, g1 });

  /* ================================================================ discreet ↑ button */
  const top0 = await st.evaluate(() => { const b = document.getElementById('cx-totop'); return { there: !!b, on: b.classList.contains('on'), op: getComputedStyle(b).opacity }; });
  await st.evaluate(() => window.scrollTo(0, 1600)); await st.waitForTimeout(400);
  const top1 = await st.evaluate(() => { const b = document.getElementById('cx-totop'), r = b.getBoundingClientRect(); return { on: b.classList.contains('on'), x: Math.round(r.left), w: Math.round(r.width), bottom: Math.round(innerHeight - r.bottom), title: b.title }; });
  await st.click('#cx-totop'); await st.waitForTimeout(1100);
  const top2 = await st.evaluate(() => ({ y: Math.round(scrollY), on: document.getElementById('cx-totop').classList.contains('on') }));
  ok(top0.there && !top0.on && +top0.op === 0 && top1.on && top1.x < 60 && top1.w <= 44 && top1.title === 'Revenir en haut' && top2.y === 0 && !top2.on,
    'Studio: a small ↑ button appears at the bottom left when scrolling down, and brings you back to the top', { top0, top1, top2 });
  await st.close();

  const ap = await ctx.newPage(); watch(ap, 'analyse2');
  await ap.goto(base + 'analyse/analyse.html#prog'); await until(ap, () => !!document.getElementById('pg-plan'), 8000); await ap.waitForTimeout(600);
  await ap.evaluate(() => window.scrollTo(0, 1500)); await ap.waitForTimeout(400);
  const at1 = await ap.evaluate(() => { const b = document.getElementById('cx-totop'), r = b.getBoundingClientRect(); return { on: b.classList.contains('on'), right: Math.round(innerWidth - r.right), title: b.title, offer: !!document.getElementById('cx-tour-offer') }; });
  await ap.click('#cx-totop'); await ap.waitForTimeout(1100);
  ok(at1.on && at1.right < 60 && at1.title === 'Revenir en haut' && !at1.offer && await ap.evaluate(() => scrollY === 0), 'Analysis page: the same ↑ button, at the bottom right; no banner', at1);
  await ap.close();

  /* ================================================================ installation: a plain box */
  await reset({});
  const wl = await ctx.newPage(); watch(wl, 'welcome');
  await wl.goto(base + 'welcome/welcome.html'); await wl.waitForTimeout(400);
  await wl.selectOption('#lang', 'fr'); await wl.click('#skip'); await wl.waitForTimeout(700);
  const w = await wl.evaluate(() => { const box = document.getElementById('after'), go = document.getElementById('open'), cs = getComputedStyle(box);
    return { go: go.textContent, goW: Math.round(go.getBoundingClientRect().width), boxW: Math.round(box.getBoundingClientRect().width), border: cs.borderTopWidth, bounce: !!box.querySelector('.m'), title: document.getElementById('t-tourT').textContent }; });
  ok(w.go === 'Commencer la visite' && w.goW < w.boxW * 0.6 && w.border === '1px' && !w.bounce && w.title === 'Visite guidée (1 min)', 'installation: the tour offered in a discreet box, normal-sized buttons', w);
  await wl.screenshot({ path: path.join(OUT, 'v229-install.png') });
  await wl.close();

  ok(!errs.length, 'no script error in the pages', errs);
  await ctx.close();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
