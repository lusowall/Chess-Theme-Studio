// Vérification sur les vrais sites (aucune réponse simulée) : deux vrais comptes, leurs vraies parties analysées, puis la Progression
// (pourquoi tu perds, quand tu joues le mieux, à rejouer, filtre « Compte »), l'arbre d'ouvertures sur les vraies parties, et
// l'analyse automatique sur les deux comptes (une seule partie nouvelle, du 2e compte).
// node tools/real-v221.js <pseudo chess.com> <plateforme:pseudo du 2e compte> (par ex. chesscom:DanielNaroditsky ;
// Lichess ne donne plus les parties d'un joueur sans être connecté, ce que ce navigateur de test n'est pas)
const { launch } = require('../tests/browser');
const path = require('path');
const EXT = path.resolve(path.join(__dirname, '..', '..', 'chess-theme-studio')), OUT = path.join(__dirname, '..', 'out');
const CC = process.argv[2] || 'hikaru', [P2, U2] = (process.argv[3] || 'chesscom:DanielNaroditsky').split(':');
const until = async (pg, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await pg.waitForTimeout(400); } return false; };
const txt = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ') : null; }, sel);
(async () => {
  const ctx = await launch(EXT, { width: 1450, height: 950 });
  const errs = [], id = new URL(ctx.serviceWorkers()[0].url()).host;
  const an = await ctx.newPage(); an.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await an.goto(`chrome-extension://${id}/analyse/analyse.html`); await an.waitForTimeout(500);
  await an.evaluate(([cc, p2, u2]) => new Promise((r) => chrome.storage.local.set({ chessAnalysisProfile: { uiLang: 'fr', platform: 'chesscom', username: cc, accounts: [{ platform: p2, username: u2 }] }, chessWelcomeSeen: true, cxAuto: { on: false } }, r)), [CC, P2, U2]);
  // ---- mise à jour : 6 parties de chaque compte, profondeur 10
  await an.goto(`chrome-extension://${id}/analyse/analyse.html#ana`); await an.reload(); await an.waitForTimeout(800);
  await an.fill('#a-n', '6'); await an.selectOption('#a-depth', '10');
  console.log('aperçu', await until(an, () => /Sur tes 12 dernières/.test(document.getElementById('a-preview').textContent), 60000), await txt(an, '#a-preview'));
  await an.click('#a-go');
  await until(an, () => !!document.querySelector('#a-result .updone') || !document.getElementById('a-error').hidden, 900000);
  console.log('mise à jour', await txt(an, '#a-result') || await txt(an, '#a-error'));
  const keys = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => r((x.cxLib || []).map((e) => e.key)))));
  const byAcct = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxLib', (x) => { const c = {}; (x.cxLib || []).forEach((e) => { const a = CX.Lib.acctOf(e); c[a] = (c[a] || 0) + 1; }); r(c); })));
  console.log('historique', keys.length, 'parties, par compte :', JSON.stringify(byAcct));
  // ---- Progression (les 20 dernières par défaut)
  await an.click('.tab[data-tab="prog"]');
  await until(an, () => !!document.querySelector('#pg-when') || !!document.querySelector('.card.empty'), 120000);
  console.log('pourquoi tu perds :', (await txt(an, '#pg-loss') || '(aucune défaite)').slice(0, 600));
  console.log('quand tu joues le mieux :', (await txt(an, '#pg-when') || '').slice(0, 500));
  console.log('filtre Compte :', await an.evaluate(() => [...document.querySelectorAll('[data-pf="acct"]')].map((b) => b.textContent.trim())));
  const second = await an.evaluate(() => [...document.querySelectorAll('[data-pf="acct"]')].map((b) => b.dataset.v)[2]);
  if (second) { await an.click(`[data-pf="acct"][data-v="${second}"]`); await an.waitForTimeout(1500); console.log('Progression du 2e compte :', await txt(an, '#pg-scope')); await an.click('[data-pf="acct"][data-v="all"]'); await an.waitForTimeout(1500); }
  await an.screenshot({ path: path.join(OUT, 'real-v221-prog.png'), fullPage: true });
  // ---- arbre d'ouvertures : 200 vraies parties du compte principal
  await an.click('.tab[data-tab="open"]'); await an.selectOption('#o-count', '200'); await an.click('#o-load');
  await until(an, () => document.querySelectorAll('#o-tree .trtab tr[data-m]').length > 0, 180000);
  console.log('arbre (Blancs) :', await an.evaluate(() => [...document.querySelectorAll('#o-tree .trtab tr[data-m]')].slice(0, 4).map((t) => t.innerText.replace(/\s+/g, ' '))));
  console.log('coups qui gênent :', (await txt(an, '#o-tree .trsur') || '').slice(0, 300));
  // ---- analyse automatique sur les deux comptes : tout est connu sauf une partie du 2e compte pas encore analysée
  const games = await an.evaluate(async () => { const out = []; for (const a of CX.Lib.accountsOf((await new Promise((r) => chrome.storage.local.get('chessAnalysisProfile', r))).chessAnalysisProfile)) out.push(...(await CXUp.loadGames(a.platform, a.username, 10, { tc: null }))); return out; });
  const ccId = (u) => { const m = /\/game\/(live|daily)\/(\d+)/.exec(u || ''); return m ? m[1] + '/' + m[2] : null; };
  const keyOf = (g) => (g.source === 'lichess' ? 'li:' + g.id : 'cc:' + ccId(g.url));
  const have = new Set(keys), mine2 = games.filter((g) => String(((g.players || {})[g.color] || {}).name || '').toLowerCase() === U2.toLowerCase() && !have.has(keyOf(g)));
  console.log('parties lues pour l\'analyse automatique', games.length, '· du 2e compte, pas encore analysées', mine2.length);
  if (mine2.length) {
    const target = keyOf(mine2[0]);
    await an.evaluate(([gs, keep]) => new Promise((r) => chrome.storage.local.get(['cxLib', 'chessAnalysisProfile'], (x) => {
      const idx = x.cxLib || [], known = new Set(idx.map((e) => e.key));
      gs.forEach((g) => { const rp = CXA.replay(g), mh = rp ? CX.Lib.hash(rp.sans) : 'x' + g.id, key = CXUp.libKeyOf(g, mh); if (key === keep || known.has(key)) return; idx.push({ key, at: g.t, me: g.color, players: g.players, opening: g.opening || '', cc: CX.Lib.ccOf(g.url), mh, n: rp ? rp.sans.length : 0, depth: 99, src: 'bulk', tc: CX.Lib.tcOf(g.timeClass), local: true, title: '', folder: null }); known.add(key); });
      chrome.storage.local.set({ cxLib: idx, cxAutoState: {}, chessAnalysisProfile: Object.assign({}, x.chessAnalysisProfile, { depth: 10 }) }, r);
    })), [games, target]);
    const t0 = Date.now();
    console.log('« vérifier maintenant » :', await an.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'CX_AUTO_NOW' }, r))));
    await until(an, () => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(!!x.cxAutoState && !!x.cxAutoState.done && !x.cxAutoState.running))), 300000);
    const st = await an.evaluate(() => new Promise((r) => chrome.storage.local.get('cxAutoState', (x) => r(x.cxAutoState))));
    console.log('analyse automatique en', Math.round((Date.now() - t0) / 1000), 's :', JSON.stringify({ added: st.added, kept: st.kept, games: st.games, keys: st.keys, error: st.error }), '· attendu', target);
  }
  console.log('erreurs de page', errs);
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
