# Composants tiers / Third-party components

Le code de Chess Theme Studio est sous licence MIT (voir `LICENSE`). Les composants suivants, inclus dans le dépôt, gardent leur propre licence.
The Chess Theme Studio code is MIT-licensed (see `LICENSE`). The components below, bundled in this repository, keep their own licenses.

| Composant / Component | Fichiers / Files | Licence / License | Source |
| --- | --- | --- | --- |
| **Stockfish.js 19** (lite, single-threaded) — based on Stockfish by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and contributors | `chess-theme-studio/analyse/vendor/stockfish-19-lite-single.js`, `stockfish-19-lite-single.wasm` | GPL-3.0 (full text: `chess-theme-studio/analyse/vendor/STOCKFISH-LICENSE-GPL3.txt`) | https://github.com/nmrugg/stockfish.js — https://github.com/official-stockfish/Stockfish |
| **chess.js** — Jeff Hlywa | `chess-theme-studio/analyse/vendor/chess.js` | BSD-2-Clause (notice in the file header) | https://github.com/jhlywa/chess.js |
| **Opening names** (offline book `review/book.js`, built by `chess-theme-studio-dev/tools/build-book.js`) | `chess-theme-studio/review/book.js`, `chess-theme-studio-dev/fixtures/openings/*.tsv` | CC0-1.0 | https://github.com/lichess-org/chess-openings |
| **Default chess pieces** (SVG) — Colin M.L. Burnett (“cburnett”) | `chess-theme-studio/options/defaultPieces.js` | Free licenses, see the original files on Wikimedia Commons (e.g. `Chess_plt45.svg`) | https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces |

Stockfish est un programme séparé qui tourne dans un Web Worker et parle à l'extension par le protocole UCI. Sa licence GPL-3.0 s'applique à ces fichiers ; leur code source est disponible aux adresses ci-dessus.
Stockfish is a separate program running in a Web Worker and talking to the extension over the UCI protocol. Its GPL-3.0 license applies to those files; their source code is available at the addresses above.

chess.com et Lichess sont des marques de leurs propriétaires respectifs ; ce projet n'est affilié à aucun des deux.
chess.com and Lichess are trademarks of their respective owners; this project is not affiliated with either.
