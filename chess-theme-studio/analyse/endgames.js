/* Finales essentielles : les positions à savoir jouer, contre un adversaire parfait — la tablebase de Lichess (tablebase.lichess.ovh,
   sans compte, jusqu'à 7 pièces) ou, au-delà et hors ligne, Stockfish à pleine force. La même tablebase juge à la fin.
   Chaque finale : { id, group, fen (ton camp au trait), goal: 'mate' | 'win' | 'hold', moves (tes coups au plus),
   done?: 'promote' | 'capture' (gagné dès que ton pion est promu / le pion adverse est pris) }.
   Positions vérifiées sur la tablebase (05/11/2026) : gagnantes pour mate / win, nulles pour hold, avec souvent un seul bon coup.
   Les cartes de répétition espacée sont dans cxEgDrill (mêmes boîtes que les positions du jour).
   Fonctions pures (catOf, flip, doneOf, verdict, pieces) : utilisables dans Node (tests). */
(function (root) {
  'use strict';
  const LIST = [
    { id: 'mate-2r', group: 'mate', fen: '8/8/8/3k4/8/8/8/R3K2R w - - 0 1', goal: 'mate', moves: 8 },
    { id: 'mate-q', group: 'mate', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', goal: 'mate', moves: 12 },
    { id: 'mate-r', group: 'mate', fen: '8/8/8/4k3/8/8/8/4K2R w - - 0 1', goal: 'mate', moves: 22 },
    { id: 'kp-square', group: 'pawn', fen: '8/8/8/6k1/1P6/8/7K/8 b - - 0 1', goal: 'hold', moves: 8 },
    { id: 'kp-win', group: 'pawn', fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1', goal: 'win', moves: 16, done: 'promote' },
    { id: 'kp-hold', group: 'pawn', fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', goal: 'hold', moves: 10 },
    { id: 'kp-rook', group: 'pawn', fen: '8/3k4/1K6/P7/8/8/8/8 b - - 0 1', goal: 'hold', moves: 8 },
    { id: 'kp-break', group: 'pawn', fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', goal: 'win', moves: 8, done: 'promote' },
    { id: 'q-pawn7', group: 'major', fen: '8/8/8/8/8/2Q5/3pk3/7K w - - 0 1', goal: 'win', moves: 15, done: 'capture' },
    { id: 'r-lucena', group: 'major', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', goal: 'win', moves: 12, done: 'promote' },
    { id: 'r-philidor', group: 'major', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', goal: 'hold', moves: 10 }
  ];
  const GROUPS = ['mate', 'pawn', 'major'];

  /* catégorie de la tablebase (vue du camp au trait) → win | draw | loss ; cursed-win / blessed-loss = nulle (règle des 50 coups) */
  const WIN = ['win', 'syzygy-win', 'maybe-win'], LOSS = ['loss', 'syzygy-loss', 'maybe-loss'];
  const catOf = (c) => (!c || c === 'unknown' ? null : WIN.includes(c) ? 'win' : LOSS.includes(c) ? 'loss' : 'draw');
  const flip = (c) => (c === 'win' ? 'loss' : c === 'loss' ? 'win' : c);
  const board = (fen) => String(fen).split(' ')[0];
  const count = (fen, ch) => board(fen).split('').filter((x) => x === ch).length;
  const pieces = (fen) => board(fen).replace(/[^a-zA-Z]/g, '').length;
  /* objectif atteint : une dame de plus qu'au départ (promotion), ou plus aucun pion ni dame adverses (pion pris) */
  function doneOf(item, fen, color) {
    if (item.done === 'promote') { const q = color === 'b' ? 'q' : 'Q'; return count(fen, q) > count(item.fen, q); }
    if (item.done === 'capture') return !(color === 'b' ? ['P', 'Q'] : ['p', 'q']).some((c) => count(fen, c));
    return false;
  }
  /* verdict d'après la tablebase vue de TON camp, quand le budget est épuisé ou l'objectif atteint : { res, key } (null : pas de tablebase) */
  function verdict(goal, cat, done) {
    if (!cat) return null;
    if (goal === 'hold') return cat === 'loss' ? { res: 'fail', key: 'egLost' } : { res: 'clean', key: 'egHeld' };
    if (cat !== 'win') return { res: 'fail', key: cat === 'draw' ? 'egDrawn' : 'egLost' };
    if (goal === 'mate') return { res: 'solved', key: 'egNoMate' };
    return done ? { res: 'clean', key: 'egWon' } : { res: 'solved', key: 'egNotYet' };
  }

  /* tablebase : une requête par position (gardée en mémoire) ; null au-delà de 7 pièces, hors ligne ou en cas d'erreur */
  const cache = new Map();
  async function tb(fen) {
    if (pieces(fen) > 7) return null;
    const k = String(fen).split(' ').slice(0, 4).join(' ');
    if (cache.has(k)) return cache.get(k);
    for (let i = 0; i < 3; i++) { // trop de requêtes d'un coup (429) : on attend un peu et on réessaie
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(() => ctl && ctl.abort(), 6000);
      try {
        const r = await fetch('https://tablebase.lichess.ovh/standard?fen=' + encodeURIComponent(fen), ctl ? { signal: ctl.signal } : {});
        if (r.status === 429) { await new Promise((x) => setTimeout(x, 1200 * (i + 1))); continue; }
        if (!r.ok) return null;
        const j = await r.json(); if (!j || !catOf(j.category)) return null;
        cache.set(k, j); return j;
      } catch (e) { return null; } finally { clearTimeout(t); }
    }
    return null;
  }

  /* l'adversaire. run(fn) : file d'attente du moteur d'analyse (pleine force) ; fn reçoit le moteur (CX.Engine).
     Tablebase : il gagne au plus vite, résiste le plus longtemps ; dans une position nulle, parmi les coups qui gardent la nulle,
     celui que Stockfish préfère (le plus gênant pour toi). Sinon Stockfish seul. */
  function engineFor(run) {
    const sf = (fen, only) => run(async (e) => { const l = (await e.analyse(fen, 16, 1, only))[0]; return (l && l.uci) || null; });
    return {
      async move(fen) {
        const t = await tb(fen), c = t && catOf(t.category);
        if (c && t.moves && t.moves.length) {
          if (c !== 'draw') return t.moves[0].uci;
          const draws = t.moves.filter((m) => catOf(m.category) === 'draw').map((m) => m.uci);
          let u = null; if (draws.length > 1) { try { u = await sf(fen, draws.join(' ')); } catch (e) { u = null; } }
          return u && draws.includes(u) ? u : draws[0] || t.moves[0].uci;
        }
        return sf(fen);
      },
      eval: (fen) => run(async (e) => { const l = (await e.analyse(fen, 14, 1))[0]; return l ? (l.mate != null ? { mate: l.mate } : { cp: l.cp || 0 }) : { cp: 0 }; })
    };
  }
  /* le juge du plateau (board.js, play.judge) : la tablebase, vue de ton camp ; null = pas de tablebase, le moteur juge avec les seuils */
  function judgeFor(item, color, T) {
    return async (game, pn) => {
      const fen = game.fen(), t = await tb(fen); let c = t && catOf(t.category);
      if (!c) return null;
      if (game.turn() !== color) c = flip(c);
      const v = verdict(item.goal, c, doneOf(item, fen, color));
      return v && { res: v.res, txt: T(v.key + (v.key === 'egWon' ? '_' + (item.done || 'mate') : ''), { n: pn }) };
    };
  }
  /* seuils du moteur quand la tablebase manque (plus de 7 pièces, hors ligne), en centipions de ton côté */
  const THRESH = { mate: { half: 500 }, win: { ok: 400, half: 150 }, hold: { ok: -100, half: -250 } };
  /* les options du mode jeu de CXBoard pour une finale */
  function playOf(item, run, T) {
    const color = item.fen.split(' ')[1];
    return Object.assign({ goal: item.goal, moves: item.moves, engine: engineFor(run), judge: judgeFor(item, color, T), done: item.done ? (g) => doneOf(item, g.fen(), color) : null }, THRESH[item.goal]);
  }

  if (root.CXA) root.CXA.extend({
    egTitle: { fr: '♚ Finales essentielles', en: '♚ Essential endgames' },
    egSub: { fr: 'Les finales à savoir jouer, contre un adversaire parfait : la tablebase de Lichess (Stockfish au-delà de 7 pièces ou hors ligne). Chaque finale revient en répétition espacée, comme tes positions du jour.', en: 'The endgames you must know, against a perfect opponent: the Lichess tablebase (Stockfish beyond 7 pieces or offline). Each endgame comes back with spaced repetition, like your daily positions.' },
    egTag: { fr: '{a} / {n} apprises', en: '{a} / {n} learned' }, egGo: { fr: 'S\'entraîner ({n})', en: 'Train ({n})' }, egSet: { fr: 'Finales essentielles', en: 'Essential endgames' },
    egPlay: { fr: 'Jouer cette finale', en: 'Play this endgame' }, egUpToDate: { fr: '✓ Tout est à jour : prochaine finale dans {d}.', en: '✓ All up to date: next endgame in {d}.' },
    egSt_new: { fr: 'nouvelle', en: 'new' }, egSt_due: { fr: 'à revoir', en: 'to review' }, egSt_learned: { fr: 'apprise', en: 'learned' }, egSt_wait: { fr: '{d}', en: '{d}' },
    egG_mate: { fr: 'Mats de base', en: 'Basic mates' }, egG_pawn: { fr: 'Finales de pions', en: 'Pawn endgames' }, egG_major: { fr: 'Dame et tour', en: 'Queen and rook' },
    egGoal_mate: { fr: 'Mate en {n} coups au plus', en: 'Mate in {n} moves at most' }, egGoal_win: { fr: 'Gagne en {n} coups au plus', en: 'Win in {n} moves at most' }, egGoal_hold: { fr: 'Tiens la nulle pendant {n} coups', en: 'Hold the draw for {n} moves' },
    egHeld: { fr: '✓ Tenu : toujours nulle après tes {n} coups (tablebase).', en: '✓ Held: still a draw after your {n} moves (tablebase).' },
    egLost: { fr: 'Perdu : la tablebase trouve le gain. Rejoue-la, la solution est dans la consigne.', en: 'Lost: the tablebase finds the win. Play it again, the hint shows the way.' },
    egDrawn: { fr: 'Raté : la position est devenue nulle (tablebase).', en: 'Missed: the position became a draw (tablebase).' },
    egNoMate: { fr: 'Pas encore mat après tes {n} coups : c\'est toujours gagnant (tablebase), mais il faut mater plus vite.', en: 'No mate yet after your {n} moves: still winning (tablebase), but you need to mate faster.' },
    egNotYet: { fr: 'Presque : toujours gagnant après tes {n} coups (tablebase), mais l\'objectif n\'est pas atteint.', en: 'Almost: still winning after your {n} moves (tablebase), but the goal is not reached.' },
    egWon_promote: { fr: '✓ Gagné : pion promu, la position est gagnante (tablebase).', en: '✓ Won: pawn promoted, the position is winning (tablebase).' },
    egWon_capture: { fr: '✓ Gagné : le pion est tombé, la position est gagnante (tablebase).', en: '✓ Won: the pawn fell, the position is winning (tablebase).' },
    egWon_mate: { fr: '✓ Gagné (tablebase).', en: '✓ Won (tablebase).' },
    seEg: { fr: '{n} finale', en: '{n} endgame' },
    'egN_mate-2r': { fr: 'Mat avec deux tours (l\'escalier)', en: 'Mate with two rooks (the ladder)' },
    'egT_mate-2r': { fr: 'Les tours avancent l\'une après l\'autre : l\'une coupe une rangée, l\'autre donne échec, jusqu\'au bord. Ton roi n\'a pas besoin de bouger.', en: 'The rooks step up one after the other: one cuts off a rank, the other checks, up to the edge. Your king does not need to move.' },
    'egN_mate-q': { fr: 'Mat avec la dame', en: 'Mate with the queen' },
    'egT_mate-q': { fr: 'La dame se place à un saut de cavalier du roi et rétrécit sa boîte ; ton roi vient aider pour le mat. Attention au pat : laisse-lui toujours une case.', en: 'The queen stays a knight\'s jump from the king and shrinks its box; your king comes to help with the mate. Beware of stalemate: always leave it a square.' },
    'egN_mate-r': { fr: 'Mat avec la tour', en: 'Mate with the rook' },
    'egT_mate-r': { fr: 'La tour coupe le roi ; ton roi se met face au roi adverse (opposition), puis échec : la boîte rétrécit d\'une rangée à chaque fois. Un coup d\'attente de la tour garde l\'opposition.', en: 'The rook cuts off the king; your king faces the enemy king (opposition), then check: the box shrinks by one rank each time. A waiting rook move keeps the opposition.' },
    'egN_kp-square': { fr: 'La règle du carré', en: 'The rule of the square' },
    'egT_kp-square': { fr: 'Tu as les Noirs. Trace le carré du pion jusqu\'à sa case de promotion : si ton roi entre dedans, il le rattrape.', en: 'You have Black. Draw the square from the pawn to its promotion square: if your king steps inside, it catches the pawn.' },
    'egN_kp-win': { fr: 'Roi et pion : l\'opposition', en: 'King and pawn: the opposition' },
    'egT_kp-win': { fr: 'Ton roi passe devant le pion et gagne l\'opposition (rois face à face, une case entre eux) ; le petit coup de pion sert à la reprendre. Mène le pion à dame.', en: 'Your king goes in front of the pawn and wins the opposition (kings face to face, one square between); the small pawn move regains it. Bring the pawn home.' },
    'egN_kp-hold': { fr: 'Roi et pion : défendre', en: 'King and pawn: defend' },
    'egT_kp-hold': { fr: 'Tu as les Noirs. Reste devant le pion et prends l\'opposition chaque fois que le roi blanc avance ; recule tout droit.', en: 'You have Black. Stay in front of the pawn and take the opposition each time the white king steps up; retreat straight back.' },
    'egN_kp-rook': { fr: 'Le pion de la tour', en: 'The rook pawn' },
    'egT_kp-rook': { fr: 'Tu as les Noirs. Contre un pion de la tour, ton roi dans le coin fait nulle : un seul coup y mène.', en: 'You have Black. Against a rook pawn, your king in the corner draws: only one move gets there.' },
    'egN_kp-break': { fr: 'La percée', en: 'The breakthrough' },
    'egT_kp-break': { fr: 'Trois pions contre trois, rois loin : sacrifie un pion pour en faire passer un autre. Commence par celui du milieu.', en: 'Three pawns against three, kings far away: sacrifice a pawn to push another one through. Start with the middle one.' },
    'egN_q-pawn7': { fr: 'Dame contre pion au 7e', en: 'Queen against a pawn on the 7th' },
    'egT_q-pawn7': { fr: 'Échecs et clouages pour forcer le roi devant son pion ; chaque fois qu\'il bloque la case, ton roi fait un pas. Ne prends pas le pion s\'il est défendu.', en: 'Checks and pins to force the king in front of its pawn; each time it blocks the square, your king takes a step. Do not take the pawn while it is defended.' },
    'egN_r-lucena': { fr: 'Lucena : construire un pont', en: 'Lucena: building a bridge' },
    'egT_r-lucena': { fr: 'Échec pour éloigner le roi adverse, tour sur la 4e rangée (le pont), puis ton roi sort et la tour coupe les échecs.', en: 'Check to push the enemy king away, rook to the 4th rank (the bridge), then your king steps out and the rook blocks the checks.' },
    'egN_r-philidor': { fr: 'Philidor : la 3e rangée', en: 'Philidor: the third rank' },
    'egT_r-philidor': { fr: 'Tu as les Noirs. Ta tour garde ta 3e rangée (la 6e) tant que le pion n\'avance pas ; dès qu\'il avance, échecs par derrière.', en: 'You have Black. Your rook guards your third rank (the 6th) while the pawn stays back; as soon as it advances, check from behind.' }
  });

  const E = { LIST, GROUPS, THRESH, catOf, flip, doneOf, verdict, pieces, tb, engineFor, judgeFor, playOf, idOf: (x) => 'eg:' + x.id, byId: (id) => LIST.find((x) => 'eg:' + x.id === id || x.id === id) || null };
  root.CXEnd = E;
  if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof globalThis !== 'undefined' ? globalThis : this);
