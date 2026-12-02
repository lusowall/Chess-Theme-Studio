/* Carte « Sauvegarde » de l'onglet Historique : télécharger toutes ses données dans un fichier, ou les restaurer (shared/backup.js). */
(function () {
  'use strict';
  const A = globalThis.CXA, B = globalThis.CX.Backup, T = A.t;
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const OLD = 14 * 864e5;
  A.extend({
    bkTitle: { fr: '💾 Sauvegarde de toutes tes données', en: '💾 Backup of all your data' },
    bkHint: { fr: 'Tes {n} parties analysées, tes cartes à réviser (positions du jour et ouvertures), ta série, ton niveau de problèmes, tes réglages et tes thèmes, dans un seul fichier. Garde-le en lieu sûr : si le dossier de l\'extension est renommé, déplacé ou supprimé, l\'extension repart de zéro, et ce fichier remet tout en place.', en: 'Your {n} analysed games, your review cards (positions of the day and openings), your streak, your puzzle level, your settings and your themes, in a single file. Keep it somewhere safe: if the extension folder is renamed, moved or deleted, the extension starts from scratch, and this file puts everything back.' },
    bkSave: { fr: '⬇ Télécharger la sauvegarde', en: '⬇ Download the backup' }, bkLoad: { fr: '📂 Restaurer une sauvegarde…', en: '📂 Restore a backup…' },
    bkNever: { fr: 'Dernière sauvegarde : jamais', en: 'Last backup: never' }, bkLast: { fr: 'Dernière sauvegarde : {d} ({a})', en: 'Last backup: {d} ({a})' },
    bkAgo: { fr: 'il y a {n} j', en: '{n} d ago' }, bkToday: { fr: 'aujourd\'hui', en: 'today' }, bkOld: { fr: ' — pense à en refaire une', en: ' — time for a new one' },
    bkSaved: { fr: '✓ Sauvegarde téléchargée ({s}) : {g} parties, {c} cartes.', en: '✓ Backup downloaded ({s}): {g} games, {c} cards.' },
    bkConfirm: { fr: 'Restaurer la sauvegarde du {d} ({g} parties, {c} cartes) ?\n\nTes parties et tes cartes s\'ajoutent à celles d\'ici (rien de plus récent n\'est perdu) ; tes réglages, ton thème et ton profil reprennent ceux de la sauvegarde.', en: 'Restore the backup of {d} ({g} games, {c} cards)?\n\nIts games and cards are added to the ones here (nothing newer is lost); your settings, theme and profile go back to the backup\'s.' },
    bkDone: { fr: '✓ Sauvegarde restaurée : {a} partie(s) ajoutée(s), {c} carte(s) reprise(s). Recharge tes onglets chess.com / Lichess pour retrouver ton thème.', en: '✓ Backup restored: {a} game(s) added, {c} card(s) restored. Reload your chess.com / Lichess tabs to get your theme back.' },
    bkBad: { fr: 'Ce fichier n\'est pas une sauvegarde de Chess Theme Studio.', en: 'This file is not a Chess Theme Studio backup.' },
    bkNewer: { fr: 'Cette sauvegarde vient d\'une version plus récente de l\'extension : mets l\'extension à jour d\'abord.', en: 'This backup comes from a newer version of the extension: update the extension first.' },
    bkFail: { fr: 'La restauration a échoué : {m}', en: 'The restore failed: {m}' }, bkWorking: { fr: '⏳ …', en: '⏳ …' }
  });
  const day = (t) => new Date(t).toLocaleDateString(A.getLang(), { day: '2-digit', month: '2-digit', year: 'numeric' });
  const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko');
  const get = (k) => new Promise((r) => chrome.storage.local.get(k, (x) => r(x || {})));
  let box = null, onRestored = null;
  async function render() {
    if (!box) return;
    const r = await get(['cxLib', 'cxBackupAt']), n = Array.isArray(r.cxLib) ? r.cxLib.length : 0, at = r.cxBackupAt || 0, now = Date.now();
    const ago = at ? (now - at < 864e5 ? T('bkToday') : T('bkAgo', { n: Math.floor((now - at) / 864e5) })) : '';
    box.innerHTML = `<div class="card backup"><h2>${esc(T('bkTitle'))}</h2><p class="hint">${esc(T('bkHint', { n }))}</p>
      <div class="row"><button class="primary" id="bk-save">${esc(T('bkSave'))}</button><button id="bk-load">${esc(T('bkLoad'))}</button><input type="file" id="bk-file" accept=".json,application/json" hidden>
      <span class="bkstat${at && now - at > OLD ? ' old' : ''}" id="bk-stat">${esc(at ? T('bkLast', { d: day(at), a: ago }) + (now - at > OLD ? T('bkOld') : '') : T('bkNever'))}</span></div>
      <div id="bk-msg" class="muted small"></div></div>`;
  }
  const say = (m, bad) => { const e = box && box.querySelector('#bk-msg'); if (e) { e.textContent = m; e.style.color = bad ? '#ff8a80' : '#a6d46a'; } };
  async function save(btn) {
    btn.disabled = true;
    try {
      const f = await B.collect(chrome.runtime.getManifest().version), text = JSON.stringify(f), s = B.summary(f), d = new Date();
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = `chess-theme-studio-sauvegarde-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      await new Promise((r) => chrome.storage.local.set({ cxBackupAt: f.at }, r));
      await render(); say(T('bkSaved', { s: size(text.length), g: s.games, c: s.cards }));
    } catch (e) { say(T('bkFail', { m: e.message || String(e) }), true); }
    btn.disabled = false;
  }
  async function load(file) {
    let f = null;
    try { f = JSON.parse(await file.text()); } catch (e) { return say(T('bkBad'), true); }
    const err = B.check(f); if (err) return say(T(err === 'version' ? 'bkNewer' : 'bkBad'), true);
    const s = B.summary(f);
    if (!window.confirm(T('bkConfirm', { d: day(s.at), g: s.games, c: s.cards }))) return;
    say(T('bkWorking'));
    try { const m = await B.restore(f); await render(); say(T('bkDone', { a: m.added, c: m.cards })); if (onRestored) onRestored(); } catch (e) { say(T('bkFail', { m: e.message || String(e) }), true); }
  }
  globalThis.CXBackupUI = {
    /* el : où dessiner la carte ; restored : appelé après une restauration (pour rafraîchir l'historique) */
    show(el, restored) {
      onRestored = restored || null;
      if (box !== el) {
        box = el;
        el.addEventListener('click', (e) => { if (e.target.id === 'bk-save') save(e.target); else if (e.target.id === 'bk-load') el.querySelector('#bk-file').click(); });
        el.addEventListener('change', (e) => { if (e.target.id === 'bk-file' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; load(f); } });
      }
      return render();
    }
  };
})();
