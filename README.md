# ♟️ Chess Theme Studio

A Chrome, Edge and Brave extension that makes **chess.com** and **Lichess** look the way you want and helps you improve from your own games.
**Nothing helps you during a game in progress**: the analysis tools only appear once the game is over.

- 🎨 **Themes**: background, board and pieces (PNG, JPG, WebP or SVG images), `.cext` theme files, a 🗃️ Library of 100+ ready-made themes and piece sets (each with its licence), a switch to go back to the original look.
- 🎬 **Animations**: moves, captures, checks, mates, clock; win and loss effects.
- 🔬 **Game review**, free and unlimited, "Game Review" style: Stockfish in your browser (or Lichess), every move rated, mistakes to replay, blind analysis.
- 📈 **Analysis page**: a plan for your level, a daily session, positions to review, essential endgames, your opening tree, the history of your reviews.
- 🧭 **Hub** on chess.com, daily summary and a break after too many losses.
- 🎓 A guided tour on every page. Interface in English and French.

## Install

1. Download `chess-theme-studio-vX_Y_Z.zip` from the [latest release](../../releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `chess-theme-studio` folder.
3. Reload your chess.com / Lichess tabs.

To update: unzip the new release **over the same folder**, then click "reload" in `chrome://extensions` (another folder = another extension, with empty settings). Changes and details: [`chess-theme-studio/README.txt`](chess-theme-studio/README.txt).

The releases are built automatically from `main`. The default branch, `dev`, is the development version.

## Branches

| Branch | Purpose | Who can write |
| --- | --- | --- |
| `dev` (default) | Development. Contributions arrive here through **pull requests**. | The owner; others propose, the owner reviews and merges. |
| `main` | The release everyone uses. Every update publishes a new release with its zip. | Owner only. |
| `legit` | The Chrome Web Store build, with fewer features to fit the stores' and the sites' rules. Every update publishes a Chrome Web Store zip (pre-release). | Owner only. |

## Contributing

Ideas and fixes are welcome: fork, branch from `dev`, open a pull request to `dev`. Everything is explained in [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

[MIT](LICENSE), except the bundled third-party components (Stockfish: GPL-3.0, chess.js: BSD-2-Clause, default pieces by Colin M.L. Burnett, CC0 opening names): see [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
This project is not affiliated with chess.com or Lichess.
