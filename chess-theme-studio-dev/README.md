# Chess Theme Studio — tests et outils

L'extension est dans `../chess-theme-studio` (c'est ce dossier qui est zippé et chargé dans Chrome).
Ici : tout ce qui sert à la vérifier et à la livrer.

```
npm install          # une fois (Playwright ; les tests utilisent Microsoft Edge déjà installé)
npm test             # contrôle statique + tests unitaires + tests de bout en bout
npm run test:review  # la page de revue sur une vraie partie (réseau Lichess réel)
npm run build        # crée chess-theme-studio-vX_Y_Z.zip sur le Bureau, vérifié fichier par fichier
```

- `scripts/lint.js` : syntaxe de tous les scripts, fichiers référencés, identifiants HTML utilisés par le JS, traductions manquantes.
- `tests/unit.js` : règles brillant / super brillant, accord avec un vrai bilan chess.com, précision comparée à chess.com sur 36 parties.
- `tests/e2e.js` : l'extension chargée dans Edge, sur une fausse page chess.com et un faux Lichess qui reprennent la structure et les réponses réelles.
- `tests/review-features.js` : réessayer, expliquer, rejouer mes erreurs, lecture automatique, historique des revues, méthode 100 % locale.
- `tests/extras.js` : bouton 🔬 de la liste de parties chess.com, liens du hub à ton nom, courbe de progression, popup.
- `tests/v215.js` : bibliothèque « Mes revues » (dossiers, renommer, glisser-déposer, bilan), analyse groupée qui reprend les revues, exploration, flèches, coup raté, compteurs Lichess / chess.com, thème des petits échiquiers d'accueil, réglages par défaut.
- `tests/v216.js` : même verdict pour un même coup dans la revue, « réessayer » et l'exploration ; remise à niveau d'une revue trop peu profonde ; problèmes Lichess sur mes erreurs.
- `tests/review.js` : la page de revue sur la partie `UgIXtZYh` (évaluations Lichess réelles), plusieurs tailles d'écran, captures dans `out/`.
- `fixtures/` : un bilan chess.com relevé coup par coup, son analyse Lichess, et 36 parties publiques avec la précision donnée par chess.com et leurs évaluations Stockfish (profondeur 14).
- `tools/` : refaire les évaluations (`eval-games.js`, et `eval-eng.js` : meilleur coup + coup joué dans la même recherche → `fixtures/eng14.json`) et le réglage de la formule de précision (`fit-accuracy.js`).

Pièges connus :
- Garder des chemins courts pour le profil du navigateur de test et pour l'extension : au-delà de 260 caractères, le stockage ou le moteur ne se chargent plus.
- `page.waitForFunction` est bloqué par la politique de sécurité des pages d'extension : interroger avec `page.evaluate` en boucle.
- Les réponses simulées doivent copier une vraie réponse (Lichess a changé l'adresse de ses parties : `lichess.org/game/<id>`).
