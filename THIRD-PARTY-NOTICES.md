# Third-party components

The Chess Theme Studio code is MIT-licensed (see `LICENSE`). The components below, bundled in this repository, keep their own licenses.

| Component | Files | License | Source |
| --- | --- | --- | --- |
| **Stockfish.js 19** (lite, single-threaded) — based on Stockfish by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and contributors | `chess-theme-studio/analyse/vendor/stockfish-19-lite-single.js`, `stockfish-19-lite-single.wasm` | GPL-3.0 (full text: `chess-theme-studio/analyse/vendor/STOCKFISH-LICENSE-GPL3.txt`) | https://github.com/nmrugg/stockfish.js — https://github.com/official-stockfish/Stockfish |
| **chess.js** — Jeff Hlywa | `chess-theme-studio/analyse/vendor/chess.js` | BSD-2-Clause (notice in the file header) | https://github.com/jhlywa/chess.js |
| **Opening names** (offline book `review/book.js`, built by `chess-theme-studio-dev/tools/build-book.js`) | `chess-theme-studio/review/book.js`, `chess-theme-studio-dev/fixtures/openings/*.tsv` | CC0-1.0 | https://github.com/lichess-org/chess-openings |
| **Default chess pieces** (SVG) — Colin M.L. Burnett ("cburnett") | `chess-theme-studio/options/defaultPieces.js` | Free licenses, see the original files on Wikimedia Commons (e.g. `Chess_plt45.svg`) | https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces |
| **Piece sets of the 🗃️ Library** (44 authors: Lichess sets, ShareChess sets, RhosGFX "Vector Chess Pieces") | `chess-theme-studio/library/pieces/**/*.cext` (listed in `chess-theme-studio/library/catalog.json`) | Each set keeps its own license: CC BY / BY-SA / BY-NC-SA, CC0, MIT, Apache-2.0, GPL / AGPL, freeware… The author, license and source of every set are in `chess-theme-studio/library/CREDITS.txt` and on its card in the Library. Sets without a stated license are not included. | https://github.com/lichess-org/lila, https://sharechess.github.io, https://rhosgfx.itch.io/vector-chess-pieces |
| **Chess.com themes** (bots and events) | none: `library/catalog.json` only lists their links | © Chess.com. Not distributed: the images are downloaded from chess.com by the user's browser when the user picks one. | https://www.chess.com |

Stockfish is a separate program running in a Web Worker and talking to the extension over the UCI protocol. Its GPL-3.0 license applies to those files; their source code is available at the addresses above.

chess.com and Lichess are trademarks of their respective owners; this project is not affiliated with either.
