/* Sauvegarde complète : tout ce que l'extension garde sur cette machine (réglages, thèmes, historique des revues, cartes à réviser,
   niveau des problèmes, série de jours…) dans un seul fichier JSON, et sa restauration.
   Ces données vivent avec l'identifiant de l'extension : si son dossier est renommé, déplacé ou supprimé, elles ne suivent pas.
   À la restauration, les collections s'additionnent (parties, dossiers, cartes : rien de plus récent n'est perdu) ; le reste
   (réglages, thème, profil, niveau…) reprend la valeur de la sauvegarde. Les résumés du bilan (cxRep:) ne sont pas exportés : ils se recalculent.
   Fonctions pures (merge, summary, check) : utilisables dans Node (tests). */
(function (root) {
  'use strict';
  const APP = 'chess-theme-studio', KIND = 'backup', V = 1;
  const SKIP = /^cxRep:/;                                                    // recalculés à la demande
  const IF_MISSING = ['cxDrillInfo', 'cxOpInfo', 'chessDaily', 'chessQuota', 'chessLichessLog', 'cxAutoState']; // compteurs du jour, états : on garde ceux d'ici
  const newer = (a, b) => ((b && b.last) || 0) > ((a && a.last) || 0);
  const B = {
    APP, V,
    /* le fichier : { app, kind, v, version, at, local: { clé: valeur }, ls: { clé: valeur } (confort des pages : filtres, tailles…) } */
    pack(local, ls, version, now) {
      const out = {}; Object.keys(local || {}).forEach((k) => { if (!SKIP.test(k)) out[k] = local[k]; });
      return { app: APP, kind: KIND, v: V, version: version || '', at: now || Date.now(), local: out, ls: ls || {} };
    },
    /* un fichier de sauvegarde lisible ? -> message d'erreur ou null */
    check(f) {
      if (!f || typeof f !== 'object' || f.app !== APP || f.kind !== KIND) return 'format';
      if (!(f.v >= 1) || f.v > V) return 'version';
      if (!f.local || typeof f.local !== 'object') return 'format';
      return null;
    },
    /* ce que contient une sauvegarde : parties, cartes, date */
    summary(f) {
      const L = f.local || {}, cards = (x) => Object.keys(x || {}).length;
      return { at: f.at || 0, games: Array.isArray(L.cxLib) ? L.cxLib.length : 0, cards: cards(L.cxDrill) + cards(L.cxOpDrill), themes: Array.isArray(L.chessThemes) ? L.chessThemes.length : 0, version: f.version || '' };
    },
    /* cur : le stockage d'ici, bak : celui de la sauvegarde -> { write: ce qu'il faut écrire, added: parties ajoutées, cards: cartes reprises } */
    merge(cur, bak) {
      cur = cur || {}; const write = {}; let added = 0, cards = 0;
      // historique : une partie présente des deux côtés garde l'analyse la plus profonde (ses données lourdes avec elle)
      const fromBak = new Set();
      if (Array.isArray(bak.cxLib)) {
        const idx = Array.isArray(cur.cxLib) ? cur.cxLib.slice() : [], at = new Map(idx.map((e, i) => [e.key, i]));
        bak.cxLib.forEach((e) => {
          if (!e || !e.key) return;
          if (!at.has(e.key)) { at.set(e.key, idx.length); idx.push(e); fromBak.add(e.key); added++; return; }
          const i = at.get(e.key); if ((e.depth || 0) > (idx[i].depth || 0)) { idx[i] = Object.assign({}, e, { title: idx[i].title || e.title || '', folder: idx[i].folder || e.folder || null }); fromBak.add(e.key); }
        });
        write.cxLib = idx.sort((a, b) => (b.at || 0) - (a.at || 0));
      }
      Object.keys(bak).forEach((k) => {
        const b = bak[k], a = cur[k];
        if (k === 'cxLib' || SKIP.test(k)) return;
        if (k.startsWith('cxRev:')) { if (a === undefined || fromBak.has(k.slice(6))) write[k] = b; return; }
        if (k === 'cxLibFolders') { const have = new Set((a || []).map((f) => f.id)); write[k] = (a || []).concat((b || []).filter((f) => f && !have.has(f.id))); return; }
        if (k === 'cxOpMine') { write[k] = Object.assign({}, b || {}, a || {}); return; } // « C'est mon ouverture » : celles d'ici et celles de la sauvegarde
        if (k === 'cxDrill' || k === 'cxOpDrill' || k === 'cxCvDrill' || k === 'cxEgDrill') { // une carte des deux côtés : la dernière révisée (positions, ouvertures, à rejouer, finales)
          const o = Object.assign({}, a || {}); Object.keys(b || {}).forEach((id) => { if (!o[id] || newer(o[id], b[id])) { o[id] = b[id]; cards++; } }); write[k] = o; return;
        }
        if (k === 'cxStreak') { const s = !a || String(b && b.last || '') > String(a.last || '') ? Object.assign({}, b) : Object.assign({}, a); s.best = Math.max((a && a.best) || 0, (b && b.best) || 0); write[k] = s; return; }
        if (IF_MISSING.includes(k)) { if (a === undefined) write[k] = b; return; }
        write[k] = b; // réglages, thèmes, profil, niveau des problèmes, vitesse de la machine…
      });
      return { write, added, cards };
    }
  };
  /* ---- dans une page de l'extension */
  const area = () => root.chrome.storage.local;
  B.collect = async (version) => {
    const local = await new Promise((r) => area().get(null, (x) => r(x || {}))), ls = {};
    try { for (let i = 0; i < root.localStorage.length; i++) { const k = root.localStorage.key(i); if (/^cx/.test(k)) ls[k] = root.localStorage.getItem(k); } } catch (e) { /* pas de stockage de page */ }
    return B.pack(local, ls, version);
  };
  B.restore = async (f) => {
    const err = B.check(f); if (err) throw new Error(err);
    const cur = await new Promise((r) => area().get(null, (x) => r(x || {}))), m = B.merge(cur, f.local);
    m.write.cxBackupAt = Math.max(cur.cxBackupAt || 0, f.at || 0); // la plus récente des sauvegardes connues
    await new Promise((r, j) => area().set(m.write, () => (root.chrome.runtime.lastError ? j(new Error(root.chrome.runtime.lastError.message)) : r())));
    try { Object.keys(f.ls || {}).forEach((k) => { if (/^cx/.test(k) && typeof f.ls[k] === 'string') root.localStorage.setItem(k, f.ls[k]); }); } catch (e) { /* confort seulement */ }
    return m;
  };
  (root.CX = root.CX || {}).Backup = B;
  if (typeof module !== 'undefined' && module.exports) module.exports = B;
})(typeof globalThis !== 'undefined' ? globalThis : this);
