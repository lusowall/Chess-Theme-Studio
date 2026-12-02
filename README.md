# ♟️ Chess Theme Studio

Extension pour Chrome, Edge et Brave qui rend **chess.com** et **Lichess** plus beaux et t'aide à progresser à partir de tes propres parties.
**Rien ne t'aide pendant une partie en cours** : les outils d'analyse n'apparaissent qu'une fois la partie finie.

- 🎨 **Thèmes** : fond, plateau et pièces (images PNG, JPG, WebP ou SVG), fichiers `.cext`, interrupteur pour revenir au look d'origine.
- 🎬 **Animations** : coups, prises, échecs, mats, horloge ; effets de victoire et de défaite.
- 🔬 **Revue de partie** gratuite et illimitée, style « Game Review » : Stockfish dans ton navigateur (ou Lichess), classement de chaque coup, erreurs à rejouer, analyse à l'aveugle.
- 📈 **Page Analyse** : ton plan selon ton niveau, séance du jour, positions à réviser, finales essentielles, arbre de tes ouvertures, historique de tes revues.
- 🧭 **Hub** sur chess.com, résumé du jour et pause après trop de défaites.
- 🎓 Visite guidée sur chaque page. Interface en français et en anglais.

## Installer

1. Télécharge le dépôt (**Code → Download ZIP**) et dézippe-le.
2. Ouvre `chrome://extensions`, active le **Mode développeur**, clique **Charger l'extension non empaquetée** et choisis le dossier `chess-theme-studio`.
3. Recharge tes onglets chess.com / Lichess.

Pour mettre à jour : remplace le contenu du **même** dossier, puis clique « recharger » dans `chrome://extensions` (un autre dossier = une autre extension, avec des réglages vides). Détails et nouveautés : [`chess-theme-studio/LISEZMOI.txt`](chess-theme-studio/LISEZMOI.txt).

## Les branches

| Branche | Rôle | Qui peut y écrire |
| --- | --- | --- |
| `main` | La version utilisée par tout le monde. | Seulement le propriétaire. |
| `dev` | Le développement. Les propositions arrivent ici par **pull request**. | Le propriétaire ; les autres proposent, le propriétaire accepte. |
| `legit` | La version publiée sur le Chrome Web Store, avec moins de fonctions pour respecter les règles des boutiques et des sites. | Seulement le propriétaire. |

## Contribuer

Les idées et corrections sont bienvenues : fork, branche depuis `dev`, pull request vers `dev`. Tout est expliqué dans [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence

[MIT](LICENSE), sauf les composants tiers inclus (Stockfish : GPL-3.0, chess.js : BSD-2-Clause, pièces par défaut de Colin M.L. Burnett, noms d'ouvertures CC0) : voir [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
Ce projet n'est affilié ni à chess.com ni à Lichess.

---

### English

Chess Theme Studio is a Chrome / Edge / Brave extension that themes **chess.com** and **Lichess** (background, board, pieces, animations, win and loss effects) and helps you improve from your own games: free unlimited game reviews with Stockfish in your browser, a training plan for your level, a daily session, essential endgames and an opening tree. **Nothing helps you during a game in progress.** The interface is in French and English.

- **Install**: download the repository, open `chrome://extensions`, enable Developer mode, *Load unpacked*, pick the `chess-theme-studio` folder.
- **Branches**: `main` is the release everyone uses; `dev` is where contributions land through pull requests (the owner reviews and merges); `legit` is the reduced Chrome Web Store build. Only the owner pushes to `main` and `legit`.
- **Contributing**: fork, branch from `dev`, open a pull request to `dev`. See [`CONTRIBUTING.md`](CONTRIBUTING.md).
- **License**: [MIT](LICENSE), except bundled third-party components ([`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)). Not affiliated with chess.com or Lichess.
