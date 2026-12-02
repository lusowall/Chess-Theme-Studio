# Third-party components

The Chess Theme Studio code is MIT-licensed (see `LICENSE`). The components below, bundled in this repository, keep their own licenses.

| Component | Files | License | Source |
| --- | --- | --- | --- |
| **Stockfish.js 19** (lite, single-threaded) — based on Stockfish by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and contributors | `chess-theme-studio/analyse/vendor/stockfish-19-lite-single.js`, `stockfish-19-lite-single.wasm` | GPL-3.0 (full text: `chess-theme-studio/analyse/vendor/STOCKFISH-LICENSE-GPL3.txt`) | https://github.com/nmrugg/stockfish.js — https://github.com/official-stockfish/Stockfish |
| **chess.js** — Jeff Hlywa | `chess-theme-studio/analyse/vendor/chess.js` | BSD-2-Clause (notice in the file header) | https://github.com/jhlywa/chess.js |
| **Opening names** (offline book `review/book.js`, built by `chess-theme-studio-dev/tools/build-book.js`) | `chess-theme-studio/review/book.js`, `chess-theme-studio-dev/fixtures/openings/*.tsv` | CC0-1.0 | https://github.com/lichess-org/chess-openings |
| **Default chess pieces** (SVG) — Colin M.L. Burnett ("cburnett") | `chess-theme-studio/options/defaultPieces.js` | Free licenses, see the original files on Wikimedia Commons (e.g. `Chess_plt45.svg`) | https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces |

Stockfish is a separate program running in a Web Worker and talking to the extension over the UCI protocol. Its GPL-3.0 license applies to those files; their source code is available at the addresses above.

chess.com and Lichess are trademarks of their respective owners; this project is not affiliated with either.
