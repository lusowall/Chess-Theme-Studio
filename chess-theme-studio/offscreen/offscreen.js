/* Automatic analysis (offscreen document, created by the service worker when you are not playing): your latest finished games
   (chess.com or Lichess public APIs, the time controls ticked in the Analysis page), those not yet in the history
   are analysed on your machine at your reviews' depth, then the hub and icon cards are updated.
   The service worker closes this document as soon as a game starts in the browser: the engine never runs during a game.
   Address parameters: n (games looked at), e (engines). */
(function () {
  'use strict';
  const CX = globalThis.CX, UP = globalThis.CXUp, TR = globalThis.CXTrain, S0 = CX.storeOverride;
  const q = new URLSearchParams(location.search), N = Math.max(1, Math.min(50, +q.get('n') || 10)), E = Math.max(1, Math.min(6, +q.get('e') || 1));
  const done = (state) => { try { chrome.runtime.sendMessage({ type: 'CX_AUTO_DONE', state }); } catch (e) { /* the service worker will close the document */ } };
  (async () => {
    const state = { at: Date.now(), added: 0, kept: 0, error: null, games: 0 };
    try {
      const r = await S0.get(['chessAnalysisProfile', 'chessSettings']), profile = r.chessAnalysisProfile || {}, S = CX.migrate(r.chessSettings || null);
      if (!profile.username) throw new Error('nouser');
      const rv = (S.features.autoLichessAnalysis || {}).review || {}, D = CX.LOCAL_DEPTHS.includes(+profile.depth) ? +profile.depth : CX.localDepth(rv), superOn = !!rv.superBrilliant;
      // errors: "key:value" (eNotFound, eHttp:500…), translated by the Analysis page
      let games = []; // all your accounts (the main one + those added in the Analysis page), most recent first
      let err = null, okN = 0; // an account that cannot be found does not block the others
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
