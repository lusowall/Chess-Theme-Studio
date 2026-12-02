# Chess Theme Studio — tests and tools

The extension lives in `../chess-theme-studio` (that folder is what gets zipped and loaded in Chrome).
This folder holds everything used to check and ship it.

```
npm install          # once (Playwright; the tests use the Microsoft Edge already installed)
npm test             # static checks + unit tests + end-to-end tests, one file per version
npm run test:review  # the review page on a real game (real Lichess network)
npm run build        # creates chess-theme-studio-vX_Y_Z.zip on the Desktop (Windows), checked file by file
```

On GitHub the zip is built automatically (`.github/workflows/zip.yml`): a release for every update of `main`, a Chrome Web Store zip for `legit`, a test zip for `dev`.

- `scripts/lint.js`: syntax of every script, referenced files, HTML ids used by the JS, missing translations.
- `tests/unit.js`: brilliant / super brilliant rules, agreement with a real chess.com review, accuracy compared with chess.com on 36 games.
- `tests/e2e.js`: the extension loaded in Edge, on a fake chess.com page and a fake Lichess that copy the real structure and responses.
- `tests/review-features.js`: retry, explain, replay my mistakes, autoplay, review history, 100% local method.
- `tests/extras.js`: 🔬 button in the chess.com game list, hub links with your username, progress curve, popup.
- `tests/v215.js` … `tests/v232.js`: one file per version, testing what that version added or fixed (the first lines of each file sum it up).
- `tests/review.js`: the review page on game `UgIXtZYh` (real Lichess evaluations), several screen sizes, screenshots in `out/`.
- `tests/browser.js`: launches headless Edge with the extension (remote debugging port + `connectOverCDP`), and really closes it afterwards (Edge relaunches itself, so its processes and temporary profile are cleaned up).
- `fixtures/`: a chess.com review read move by move, its Lichess analysis, 36 public games with the accuracy given by chess.com and their Stockfish evaluations (depth 14), and the opening-name tables (`openings/`).
- `tools/`: redo the evaluations (`eval-games.js`, and `eval-eng.js`: best move + played move in the same search → `fixtures/eng14.json`), tune the accuracy formula (`fit-accuracy.js`), rebuild the opening book (`build-book.js`), check the translations (`i18n-scan.js`), and the `real-*.js` checks against the real sites.

Known pitfalls:
- Keep short paths for the test browser profile and for the extension: beyond 260 characters, storage or the engine no longer load.
- `page.waitForFunction` is blocked by the extension pages' security policy: poll with `page.evaluate` in a loop.
- Mocked responses must copy a real response (Lichess moved its games to `lichess.org/game/<id>`).
- A test that downloads a file must delete it afterwards (it lands in the system temp folder).
