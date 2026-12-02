/* Analyse automatique (document hors écran, créé par le service worker quand tu ne joues pas) : tes dernières parties terminées
   (API publiques de chess.com ou Lichess, les cadences cochées dans la page Analyse), celles qui ne sont pas encore dans l'historique
   sont analysées sur ta machine à la profondeur de tes revues, puis les cartes du hub et de l'icône sont mises à jour.
   Le service worker referme ce document dès qu'une partie commence dans le navigateur : le moteur ne tourne jamais pendant une partie.
   Paramètres de l'adresse : n (parties regardées), e (moteurs). */
(function () {
  'use strict';
  const CX = globalThis.CX, UP = globalThis.CXUp, TR = globalThis.CXTrain, S0 = CX.storeOverride;
  const q = new URLSearchParams(location.search), N = Math.max(1, Math.min(50, +q.get('n') || 10)), E = Math.max(1, Math.min(6, +q.get('e') || 1));
  const done = (state) => { try { chrome.runtime.sendMessage({ type: 'CX_AUTO_DONE', state }); } catch (e) { /* le service worker refermera le document */ } };
  (async () => {
    const state = { at: Date.now(), added: 0, kept: 0, error: null, games: 0 };
    try {
      const r = await S0.get(['chessAnalysisProfile', 'chessSettings']), profile = r.chessAnalysisProfile || {}, S = CX.migrate(r.chessSettings || null);
      if (!profile.username) throw new Error('nouser');
      const rv = (S.features.autoLichessAnalysis || {}).review || {}, D = CX.LOCAL_DEPTHS.includes(+profile.depth) ? +profile.depth : CX.localDepth(rv), superOn = !!rv.superBrilliant;
      // erreurs : « clé:valeur » (eNotFound, eHttp:500…), traduites par la page Analyse
      let games = []; // tous tes comptes (le principal + ceux ajoutés dans la page Analyse), les plus récentes d'abord
      let err = null, okN = 0; // un compte introuvable ne bloque pas les autres
      for (const a of CX.Lib.accountsOf(profile)) { try { games = games.concat(await UP.loadGames(a.platform, a.username, N, { tc: UP.tcFilter(profile.tc), msg: (k, p) => k + (p && p.m != null ? ':' + p.m : '') })); okN++; } catch (e) { err = err || e; } }
      if (!okN && err) throw err;
      games.sort((x, y) => (y.t || 0) - (x.t || 0));
      state.games = games.length; state.depth = D;
      const out = await UP.run(games, D, { pool: CX.EnginePool(E), superOn, onlyNew: true, src: 'auto' });
      state.added = out.added; state.kept = out.kept; state.keys = out.keys;
      if (out.added) { const n = await TR.refreshInfos({ superOn }); state.positions = n.positions; state.openings = n.openings; }
    } catch (e) { state.error = String((e && e.message) || e).slice(0, 200); }
    state.done = Date.now();
    done(state);
  })();
})();
