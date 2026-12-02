/* Catalogue des liens du hub (cochés par défaut : ChessCard, le Discord, OpenChess et ChessTempo) + construction du panneau (même code sur le site et dans l'aperçu des options).
   rec : lien conseillé, marqué « Recommandé » dans les options ; price / pnote : son prix (CX.HUB_PRICES) et le détail. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const tr = (s) => (root.CXU ? root.CXU.tr(s) : s);

  CX.HUB_GROUPS = [
    ['openings', '🌳 Arbres et bibliothèques d\'ouvertures'],
    ['train', '🧩 Entraînement'],
    ['analyse', '🔬 Analyse'],
    ['watch', '📺 Regarder'],
    ['profile', '🪪 Profil et stats'],
    ['community', '💬 Communauté'],
    ['custom', '⭐ Mes liens']
  ];
  CX.HUB_PRESETS = [
    { id: 'openingtree', group: 'openings', label: 'Arbre perso (Opening Tree)', url: 'https://www.openingtree.com/', desc: "l'arbre de TES parties chess.com / Lichess", rec: true, price: 'free' },
    { id: 'lichess-explorer', group: 'openings', label: 'Arbre non perso (explorateur Lichess)', url: 'https://lichess.org/analysis#explorer', desc: 'statistiques de millions de parties', price: 'free', pnote: 'gratuit avec un compte Lichess' },
    { id: 'chesscom-openings', group: 'openings', label: "Bibliothèque d'ouvertures chess.com", url: 'https://www.chess.com/openings', desc: 'toutes les ouvertures nommées', price: 'free' },
    { id: 'lichess-openings', group: 'openings', label: "Bibliothèque d'ouvertures Lichess", url: 'https://lichess.org/opening', desc: 'explorateur de noms d\'ouvertures', price: 'free' },
    { id: 'openchess', group: 'openings', label: 'OpenChess (bibliothèque)', url: 'https://www.openchess.app/library', desc: 'apprendre ses ouvertures par répétition espacée', price: 'free', pnote: 'gratuit, sans compte (le compte sert à garder ton répertoire)' },
    { id: 'listudy', group: 'openings', label: 'Listudy', url: 'https://listudy.org/', desc: 'ton répertoire en répétition espacée, gratuit et open source', price: 'free' },
    { id: 'wikibooks-openings', group: 'openings', label: 'Théorie des ouvertures (Wikibooks)', url: 'https://en.wikibooks.org/wiki/Chess_Opening_Theory', desc: 'la théorie coup par coup, libre et gratuite (en anglais)', price: 'free' },
    { id: '365chess', group: 'openings', label: 'Explorateur 365Chess', url: 'https://www.365chess.com/opening.php', desc: 'les coups joués par les maîtres dans chaque position', price: 'enough', pnote: 'explorateur gratuit avec des limites ; illimité et sans pub dès 20 €/an' },
    { id: 'lichess-puzzles', group: 'train', label: 'Problèmes Lichess', url: 'https://lichess.org/training', desc: 'tactiques illimitées et gratuites', price: 'free' },
    { id: 'chesscom-puzzles', group: 'train', label: 'Problèmes chess.com', url: 'https://www.chess.com/puzzles', desc: 'tactiques et Puzzle Rush', price: 'limited', pnote: '3 problèmes notés et 1 Puzzle Rush par jour sans abonnement' },
    { id: 'lichess-practice', group: 'train', label: 'Pratique Lichess', url: 'https://lichess.org/practice', desc: 'mats et finales guidés', price: 'free' },
    { id: 'lichess-study', group: 'train', label: 'Études Lichess', url: 'https://lichess.org/study', desc: 'répertoires et leçons partagés', price: 'free' },
    { id: 'lichess-dashboard', group: 'train', label: 'Mes thèmes faibles (Lichess)', url: 'https://lichess.org/training/dashboard/30', desc: 'tes résultats aux problèmes, thème par thème (compte Lichess)', rec: true, price: 'free', pnote: 'gratuit avec un compte Lichess' },
    { id: 'lichess-storm', group: 'train', label: 'Puzzle Storm (Lichess)', url: 'https://lichess.org/storm', desc: 'un maximum de problèmes en 3 minutes', price: 'free' },
    { id: 'lichess-streak', group: 'train', label: 'Puzzle Streak (Lichess)', url: 'https://lichess.org/streak', desc: 'des problèmes de plus en plus durs, sans droit à l\'erreur', price: 'free' },
    { id: 'lichess-coords', group: 'train', label: 'Coordonnées (Lichess)', url: 'https://lichess.org/training/coordinate', desc: 'lire l\'échiquier plus vite', price: 'free' },
    { id: 'chesstempo', group: 'train', label: 'ChessTempo', url: 'https://chesstempo.com/', desc: 'tactiques et finales classées par difficulté', rec: true, price: 'enough', pnote: 'tactiques illimitées ; finales : 2 par jour sans abonnement' },
    { id: 'chesstactics', group: 'train', label: 'Predator at the Chessboard', url: 'https://www.chesstactics.org/', desc: 'cours de tactique complet et gratuit, motif par motif (en anglais)', price: 'free' },
    { id: 'chesscom-lessons', group: 'train', label: 'Leçons chess.com', url: 'https://www.chess.com/lessons', desc: 'cours vidéo par niveau', price: 'limited', pnote: '1 leçon par jour sans abonnement (hors « Apprendre à jouer »)' },
    { id: 'lichess-analysis', group: 'analyse', label: "Plateau d'analyse Lichess", url: 'https://lichess.org/analysis', desc: 'Stockfish dans le navigateur', price: 'free' },
    { id: 'lichess-paste', group: 'analyse', label: 'Importer un PGN', url: 'https://lichess.org/paste', desc: 'colle une partie pour l\'analyser', price: 'free' },
    { id: 'lichess-tablebase', group: 'analyse', label: 'Tablebase (finales)', url: 'https://lichess.org/tablebase', desc: 'résultat parfait jusqu\'à 7 pièces', price: 'free' },
    { id: 'lichess-editor', group: 'analyse', label: 'Éditeur de position (Lichess)', url: 'https://lichess.org/editor', desc: 'placer les pièces pour étudier une position', price: 'free' },
    { id: 'wintrchess', group: 'analyse', label: 'WintrChess', url: 'https://wintrchess.com/', desc: 'revue de partie gratuite style chess.com, open source', price: 'free' },
    { id: 'chessvision', group: 'analyse', label: 'Chessvision.ai', url: 'https://chessvision.ai/', desc: "scanne une position (photo, livre, vidéo) pour l'analyser", price: 'enough', pnote: 'scans illimités dans l\'extension ; appli mobile et livres limités sans abonnement' },
    { id: 'lichess-broadcast', group: 'watch', label: 'Tournois en direct (Lichess)', url: 'https://lichess.org/broadcast', desc: 'les grands tournois, coup par coup, gratuitement', price: 'free' },
    { id: 'chessgames', group: 'watch', label: 'Chessgames.com', url: 'https://www.chessgames.com/', desc: 'des millions de parties de maîtres, souvent commentées', price: 'enough', pnote: 'parties gratuites ; options en plus avec l\'abonnement' },
    { id: 'chesscom-profile', group: 'profile', label: 'Mon profil chess.com', url: 'https://www.chess.com/member/{user}', desc: 'ton profil public', price: 'free' },
    { id: 'chesscom-stats', group: 'profile', label: 'Mes statistiques chess.com', url: 'https://www.chess.com/member/{user}/stats', desc: 'Elo, records et évolution', price: 'free', pnote: 'statistiques gratuites ; « Insights » réservé aux abonnés' },
    { id: 'chesscom-archive', group: 'profile', label: 'Mes parties chess.com', url: 'https://www.chess.com/games/archive/{user}', desc: 'toutes tes parties, avec le bouton 🔬 de l\'extension', rec: true, price: 'free' },
    { id: 'chesscard', group: 'profile', label: 'ChessCard', url: 'https://lusowall.github.io/chesscard/', desc: 'crée une carte avec tes stats', rec: true, price: 'free' },
    { id: 'chessmonitor', group: 'profile', label: 'ChessMonitor', url: 'https://www.chessmonitor.com/', desc: 'statistiques détaillées de tes parties chess.com et Lichess', price: 'enough', pnote: 'statistiques et explorateur gratuits ; options avancées payantes' },
    { id: 'discord', group: 'community', label: 'Discord', url: 'https://discord.gg/CTRkENTbw', desc: 'rejoindre le serveur Discord (lien d\'invitation)', price: 'free' }
  ];

  /* prix des liens, marqués dans les options : vert gratuit, jaune la version gratuite suffit largement, orange la version gratuite
     est trop limitée (ex. 3 problèmes par jour), rouge payant. pnote : le détail, au survol du badge */
  CX.HUB_PRICES = {
    free: { label: 'Gratuit', tip: 'Entièrement gratuit' },
    enough: { label: 'Gratuit suffisant', tip: 'Version payante en plus, mais la version gratuite suffit largement' },
    limited: { label: 'Gratuit limité', tip: 'Version gratuite très limitée : l\'essentiel est payant' },
    paid: { label: 'Payant', tip: 'Payant' }
  };

  /* boutons du bas du panneau : de 1 à 4, au choix et dans l'ordre (réglage hub.foot) — les réglages (Studio) et les onglets de la
     page Analyse ; le bouton « 📋 PGN » s'y ajoute sur une partie terminée quand la copie du PGN est activée */
  CX.HUB_FOOT = [
    { id: 'open', icon: '♟', label: 'Ouvertures' },
    { id: 'ana', icon: '🔬', label: 'Analyse de parties' },
    { id: 'revues', icon: '🗂', label: 'Historique' },
    { id: 'prog', icon: '📈', label: 'Progression' },
    { id: 'studio', icon: '⚙️', label: 'Réglages' }
  ];
  CX.HUB_FOOT_DEF = ['open', 'revues', 'prog', 'studio'];
  CX.HUB_FOOT_MAX = 4;
  /* les boutons choisis, valides, sans doublon, 4 au plus ; aucun (ou réglage abîmé) = ceux par défaut */
  CX.hubFootOf = function (hub) {
    const ids = CX.HUB_FOOT.map((b) => b.id), f = Array.isArray(hub && hub.foot) ? hub.foot.filter((x, i, a) => ids.includes(x) && a.indexOf(x) === i).slice(0, CX.HUB_FOOT_MAX) : [];
    return f.length ? f : CX.HUB_FOOT_DEF.slice();
  };

  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const okUrl = (u) => /^https?:\/\//i.test(String(u || ''));
  CX.hubOk = okUrl;

  /* {user} dans une adresse = ton pseudo chess.com (page Analyse) ; sans pseudo, le lien n'est pas proposé */
  const withUser = (url, user) => (url.includes('{user}') ? (user ? url.replace('{user}', encodeURIComponent(String(user).toLowerCase())) : null) : url);
  CX.hubUserUrl = withUser;
  /* liens actifs groupés : [{ key, title, links:[{label,url,desc}] }] */
  CX.hubGroups = function (hub, user) {
    const out = [];
    CX.HUB_GROUPS.forEach(([key, title]) => {
      const links = key === 'custom'
        ? (hub.custom || []).filter((c) => c && c.label && okUrl(c.url)).map((c) => ({ label: c.label, url: c.url, desc: '' }))
        : CX.HUB_PRESETS.filter((p) => p.group === key && hub.presets && hub.presets[p.id] && withUser(p.url, user));
      if (links.length) out.push({ key, title: tr(title), links: key === 'custom' ? links : links.map((p) => ({ label: tr(p.label), url: withUser(p.url, user), desc: tr(p.desc || '') })) });
    });
    return out;
  };

  CX.HUB_CSS = `
:host{all:initial}
*{box-sizing:border-box;font-family:-apple-system,"Segoe UI",Roboto,sans-serif}
.pill{display:inline-flex;align-items:center;gap:6px;background:#262421;color:#fff;border:1px solid #81b64c;border-radius:999px;padding:6px 12px;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.45)}
.pill:hover{background:#2f2e2b}
.panel{margin-top:8px;width:310px;max-width:calc(100vw - 32px);background:#262421;color:#e8e6e1;border:1px solid #3d3b37;border-radius:12px;padding:10px;box-shadow:0 10px 34px rgba(0,0,0,.55)}
.panel[hidden]{display:none}
.panel.c2{width:620px}.panel.c3{width:930px}.panel.c2 .cols{column-count:2;column-gap:12px}.panel.c3 .cols{column-count:3;column-gap:12px}
.grp{break-inside:avoid;-webkit-column-break-inside:avoid;display:inline-block;width:100%}.grp .g:first-child{margin-top:2px}
.panel.tall{max-height:calc(100vh - 80px);overflow:auto}
.today{display:flex;flex-direction:column}.panel.c2 .today,.panel.c3 .today{flex-direction:row;gap:8px}.panel.c2 .today .l,.panel.c3 .today .l{flex:1 1 0;width:auto}
.sum{font-size:12.5px;background:#1f1d1b;border:1px solid #3d3b37;border-radius:8px;padding:6px 9px;margin-bottom:8px}
.g{margin:8px 0 4px;font-size:11.5px;color:#a09d96;text-transform:uppercase;letter-spacing:.04em}
a.l,button.l{display:block;width:100%;text-align:left;background:#2f2e2b;color:#fff;text-decoration:none;border:1px solid #3d3b37;border-radius:8px;padding:7px 10px;margin:4px 0;font-size:13px;cursor:pointer}
a.l:hover,button.l:hover{border-color:#81b64c;background:#34332f}
a.l small{display:block;color:#a09d96;font-size:11px;margin-top:1px}
button.l.drill{margin:0 0 6px;border-color:#4f6b37;background:#273021;font-weight:700}button.l.drill b{float:right;background:#81b64c;color:#10200a;border-radius:999px;padding:0 8px}button.l.drill i.stk{font-style:normal;color:#ffd27a;margin-left:6px}
.empty{color:#a09d96;font-size:12.5px;padding:6px 2px}
.foot{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.foot .l{margin:0;text-align:center;flex:1 1 calc(50% - 3px);min-width:0}
@media (prefers-reduced-motion:no-preference){
@keyframes hub-pop{from{opacity:0;transform:translateY(-8px) scale(.95)}to{opacity:1;transform:none}}
@keyframes hub-item{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}
@keyframes hub-ping{0%,100%{box-shadow:0 2px 10px rgba(0,0,0,.45),0 0 0 0 rgba(129,182,76,.5)}50%{box-shadow:0 2px 10px rgba(0,0,0,.45),0 0 0 7px rgba(129,182,76,0)}}
.pill{transition:transform .15s,background .15s;animation:hub-pop .35s ease both,hub-ping 2.2s ease-in-out .4s 3}
.pill:hover{transform:translateY(-1px) scale(1.04)}.pill:active{transform:scale(.96)}
.panel:not([hidden]){animation:hub-pop .22s cubic-bezier(.2,.8,.3,1) both;transform-origin:top right}
.panel:not([hidden]) .sum,.panel:not([hidden]) a.l,.panel:not([hidden]) button.l{animation:hub-item .28s ease both}
.panel a.l:nth-of-type(2),.panel button.l:nth-of-type(2){animation-delay:.04s}.panel a.l:nth-of-type(3),.panel button.l:nth-of-type(3){animation-delay:.08s}.panel a.l:nth-of-type(4){animation-delay:.12s}.panel a.l:nth-of-type(5){animation-delay:.16s}.panel a.l:nth-of-type(n+6){animation-delay:.2s}
a.l,button.l{transition:transform .15s,border-color .15s,background .15s}a.l:hover,button.l:hover{transform:translateX(3px)}
}
`;

  /* HTML du panneau. extra : { summary: 'texte', pgn: true } */
  CX.hubPanelHTML = function (hub, extra) {
    extra = extra || {};
    const gs = CX.hubGroups(hub, extra.user);
    let h = '';
    // en haut, ce qu'il y a à faire aujourd'hui : la séance du jour (sorties du livre + positions du jour, avec la série de jours), puis
    // les positions du jour seules (répétition espacée de tes erreurs, page Analyse) ; les boutons n'apparaissent que s'il y a quelque chose à revoir
    h += '<div class="today">';
    if (extra.session > 0) h += '<button class="l drill" data-act="session">📅 ' + esc(tr('Séance du jour')) + (extra.streak > 0 ? ' <i class="stk" title="' + esc((+extra.streak) + ' ' + tr("jours d'affilée")) + '">🔥 ' + (+extra.streak) + '</i>' : '') + ' <b>' + (+extra.session) + '</b></button>';
    if (extra.drill > 0) h += '<button class="l drill" data-act="drill">🧠 ' + esc(tr('Positions du jour')) + ' <b>' + (+extra.drill) + '</b></button>';
    h += '</div>'; // en colonnes : côte à côte
    if (extra.rating) h += extra.rating;
    if (extra.summary) h += `<div class="sum">${extra.summary}</div>`;
    h += '<div class="cols">' + gs.map((g) => `<div class="grp${g.key === 'custom' ? ' mine' : ''}"><div class="g">${esc(g.title)}</div>${g.links.map((l) => `<a class="l" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}${l.desc ? `<small>${esc(l.desc)}</small>` : ''}</a>`).join('')}</div>`).join('') + '</div>';
    if (!gs.length) h += '<div class="empty">' + tr('Aucun lien coché : ouvre le Studio (onglet Hub) pour en choisir.') + '</div>';
    h += '<div class="foot">' + CX.hubFootOf(hub).map((id) => { const b = CX.HUB_FOOT.find((x) => x.id === id);
      return '<button class="l" data-act="' + (id === 'studio' ? 'studio' : 'tab') + '" data-tab="' + id + '">' + b.icon + ' ' + esc(tr(b.label)) + '</button>'; }).join('')
      + (extra.pgn ? '<button class="l" data-act="pgn">📋 PGN</button>' : '') + '</div>';
    return h;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CX;
})(typeof globalThis !== 'undefined' ? globalThis : this);
