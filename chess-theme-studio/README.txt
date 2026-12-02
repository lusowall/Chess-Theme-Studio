Chess Theme Studio v2.33.0

INSTALL (Chrome / Edge / Brave):
1. unzip this folder
2. chrome://extensions -> "Developer mode" -> "Load unpacked" -> pick the chess-theme-studio folder
3. reload the chess.com / lichess tabs that are already open

UPDATE: unzip OVER the same chess-theme-studio folder (do not delete or rename it), click "reload" in chrome://extensions, then F5 on your chess.com tabs.
Chrome ties the extension and its settings to the folder path: another folder = another extension, with empty settings.

NEW IN v2.33.0
- 🗃️ The Library: a "🗃️ Library" button next to "📚 My themes" (the former "Theme library") opens a window with more than 100 ready-made themes and piece sets, sorted by source (Chess.com, Lichess, ShareChess, RhosGFX, Personal), each with its author and licence (all of them in library/CREDITS.txt). Search by name, author or licence; colour variants on each card.
- The Chess.com themes (bots and events: pieces, board, background, © Chess.com) are not in the extension: their images are downloaded from chess.com when you take one, for your personal use.
- Take just what you need: "🗃️ From the Library" in the Background and Board cards (e.g. only the Halloween background), "🗃️ A whole set" next to "♞ Pieces" (the 12 pieces), and a click on a piece chooses that piece only (or a file from your computer, as before).
- 🗄️ Archive: each thumbnail of "📚 My themes" has a 🗄️ button that saves the theme in the Library, in the "Personal" category. It stays there for good, even if you delete it from My themes; apply it or add it back from the Library.

NEW IN v2.32.0
- ♟️ The extension's boards also use your theme's board, not only its pieces: daily session and every trainer (positions, openings, endgames, against the engine), opening tree, review puzzles. Image board: the image under the squares; colour board: the theme's colours; "Site's own" or theme switched off: the usual board (before, the small board stayed brown with an image board, and the tree kept the theme's pieces even when switched off).
- The small ↑ button no longer sits on top of the daily session window.

NEW IN v2.31.0
- ⏳ Daily session, positions, openings, endgames: while the engine checks your move, the piece stays on its target square with a small spinner on it, then the result shows (good move: it stays; bad move: it goes back with the red cross). Before, it went back to its start square during the check. Against the engine, the spinner also shows on your piece while it prepares its reply.
- 🖼️ The extension's pages (Analysis page, review, Studio, popup) take your active theme's background, like chess.com: image, colour or gradient. On an image, a light dark veil keeps the text readable; cards keep their own background. Theme switched off ("Theme on" switch) or no background: the usual background. It follows your changes right away, without reloading.

NEW IN v2.30.0
- 📅 Daily session: leaving the book is no longer a card when your move is good. The book only knows named openings (after 1.d4 c6: only 2.c4 and 2.Nf3), so 2.Bf4 (the London) became a "mistake" to review although it is a very good move. Now a "Play the theory" card only appears if your exit move costs something (inaccuracy or worse, according to the review). Cards created by mistake disappear on their own (your games' summaries are recomputed once).
- ✓ "This is my opening" on every opening card: your move is kept and the card never comes back (the backup keeps it too).
- In an opening card, an out-of-book move the engine rates as good as the theory counts as correct.

NEW IN v2.29.0
- ℹ️ "👋 Welcome" is shown at the top of the menu only the first time the Studio opens after installation. After that (and as soon as the guided tour is finished or skipped), the page becomes "ℹ️ Info" again, at the bottom of the menu, and the Studio opens on your last tab again (or the theme).
- 🎓 No more "Start the tour" banner: a simple "🎓 Guided tour" button at the top of the Studio, the Analysis page and the review, with a small green dot until you have opened it once. Calmer Info page and installation page (normal-size buttons).
- 🧭 Hub (Studio): every link category (🌳 Opening trees and libraries, 🧩 Training…) is a foldable panel showing how many links are ticked; everything starts folded and your choice is remembered.
- ↑ A small discreet button to go back to the top of long pages (Studio, Analysis page); it only appears when you scroll down.
- Studio: "⬇ Export .cext" and "Import .cext" are in the Theme tab's library (a .cext only holds the theme); the header keeps the tour, the language, "✓ saved" and "💾 Save", which are useful on every tab.

NEW IN v2.28.0
- 👋 New "Welcome" page, first in the Studio: it is the one that opens after installation (before: the theme, with Info at the very bottom). Seven tiles with a simple title and a short sentence (the look, animations, win and loss, the review, improving, the hub, playing calmly); the details unfold with "Read more", and "Go there →" opens the right tab. Safety, cheating and ban risk are folded at the bottom.
- 🎓 Guided tour, like a video-game tutorial: the explained area lights up, the rest darkens, a bubble explains, "Next" moves on (→ ← and Esc on the keyboard). Offered right after installation, just after the username (or "Later": it stays in "👋 Welcome", "🎓 Guided tour" button). One tour per page: the Studio (the full tour, plus one per tab with the "🎓 Guided tour" button at the top), the Analysis page (one per tab: Openings, Analysis, History, Progress) and the review. The popup also has a "🎓 Guided tour" link.
- 🧭 Hub: a "?" next to each setting explains what it does; hovering a setting lights up its part in the preview; a small screen shows where the button sits; the preview shows the rating card when it is ticked.
- 🔠 Bigger text everywhere (Studio, Analysis page, review, installation page); the Studio's long explanations are folded under "ⓘ Read more".

NEW IN v2.27.0
- ⏸ Forced break (losses or games in a row): it holds everywhere, even if you come back later. A "⏸ Break 9:58" pill shows on every chess.com and Lichess page. You can browse (puzzles, bots, review, analysis, profile…): only the buttons and links that start a game are stopped (Play, New game, New 10 min, Rematch, online play; on Lichess, quick pairing and "Create a game"), with the time left. The "play online" page stays covered. A game already started is never touched.
- 🔬 Analysis button (game list and game page): the review opens on your side. If your username (Analysis page, or one of your other accounts) plays the game, it is your colour; otherwise the page owner's. Before, on a page without your username in the address, it was always White.
- 🎨 Themes: "Theme on" switch, applied right away (off, the site keeps its original look and your theme is not lost); "✨ New empty theme" button; SVG images accepted for the background, board and pieces (kept as vectors, sharp at any size). A saved theme also applies without reloading the tabs.
- 📝 Review: "Your blind analysis" folds like the game story (the score stays on its line).
- Translations checked in French and English (one last Studio message was still in French).

NEW IN v2.26.0
- 🎯 Your plan to improve (at the top of Progress): your level, from your ratings, brought to the chess.com rapid scale (on Lichess, about 400 points more near 1000 and 200 near 2000; blitz is converted too), your bracket (under 500, 500-1000, 1000-1500, 1500-2000, 2000 and up) and its priorities, each with its buttons: Lichess puzzles of the right theme, endgames, positions of the day, book exits… What your games say comes first (the cause of 30% or more of your losses). Level adjustable by hand. Recommended cards are marked "🎯 for your level". Nothing is hidden: everything stays available.
- Clearer Progress page: filters folded on one line, navigation (Your plan · Train · Your report · Your habits · Your openings), foldable sections (your choice is remembered), long explanations folded under "ⓘ How it works", report export in the report's header. Opening principles: the share of your games where you castle before move 10.
- 📝 Blind analysis (review): the first time a game opens, the review offers to label your moves without seeing anything from the engine (blunder, mistake, miss, inaccuracy, great, brilliant; keys 1 to 7), then "👁 Reveal": how many you found, your score out of 100 and the move-by-move detail. You can always skip. Offered by default from 1000 Elo (chess.com rapid), adjustable in the Studio (Analysis button tab, "Recommended" from that level); "Don't ask again" right in the question. Your average score shows in your plan.

NEW IN v2.25.0
- Hub: the bottom buttons can be chosen (Studio, Hub tab, "🔘 Hub bottom buttons" card): 1 to 4 buttons among ⚙️ Settings and the Analysis page tabs (♟ Openings, 🔬 Game analysis, 🗂 History, 📈 Progress), in the order you want (↑ ↓ or drag and drop). Each button opens its tab directly. Default: Openings, History, Progress, Settings. "📋 PGN" is always added on a finished game if PGN copy is enabled.
- 📖 The story of your game (review, Summary tab): folded on one line by default, one click unfolds it; your choice (open or folded) is kept for the next reviews.

NEW IN v2.24.0
- ♚ Essential endgames (Progress): 11 endgames you must know how to play — mate with two rooks, with the queen, with the rook; rule of the square, opposition (winning and defending), rook pawn, the breakthrough; queen against a pawn on the 7th, Lucena, Philidor. You play them against a perfect opponent: the Lichess tablebase (perfect play up to 7 pieces, no account needed), Stockfish beyond that or offline. It also judges the end: mate in time, pawn promoted, draw held. Each endgame comes back with spaced repetition, and the daily session offers one.
- ⚔️ Who you play well against (Progress): your score by rating gap with the opponent (much weaker, weaker, same level, stronger, much stronger), compared with the score Elo predicts, with your accuracy, performance and advice (what the weaker ones cost you, what you take from the stronger ones).
- 📖 The story of your game (review, Summary tab): a few sentences that tell the game — the opening and who left the theory, the first advantage, the turning point, the missed chances, the end and what it hides (comeback, wasted win, loss on time in a better position), your longest think, your time trouble, the accuracy.
- Hub: "📊 Analysis" and "🗂 History" (formerly "My reviews") no longer look like the same page: the open tab is written in the Analysis page header, and your profile folds into one line there ("✎ Edit profile" to open it again).
- Hub links (Studio): a price badge on every link — green free, yellow the free version is largely enough, orange free version too limited (e.g. chess.com puzzles: 3 a day), red paid; details when hovering the badge.
- 🤖 Automatic analysis of your new games: off by default, to tick in "Game analysis".

NEW IN v2.23.0
- Site hub: it no longer scrolls. It takes its height; if it is taller than the window, it switches to 2 columns (twice as wide), then 3 (link groups are never cut). "📅 Daily session" and "🧠 Positions of the day" are at the top of the panel (side by side in columns).

NEW IN v2.22.0
- 🌳 Clearer opening tree, made to learn: arrows on the board for the moves played in each position (thicker = played more; green = you score well, orange = average, red = badly; hover a move to see its arrow, click an arrow to go on), your score in colour, ★ your usual move, the opening name, your most played line from here, ← → on the keyboard.
  To learn: "🧠 Engine's view" (the evaluation, the best move as a blue arrow, and what your usual move is worth: Best, Great… or to review); "🎯 Train this line" (replay your usual moves against the replies you meet most; another move you already played, or a book move, is accepted); "🔧 Your moves to work on" (your moves that score badly) next to the opponent moves that bother you; videos about the opening. The tree follows the tab's time-control filter.
- History, "unknown" time control: the time control comes from the public chess.com (or Lichess) archives. It was missing for a game against the computer (not in the archives), an old game reviewed from its page (the extension only looked at the last 2 months, now 6), or a review from before v2.17. A note explains it; "🔎 Find" looks for it in all your archives (with the real game date); otherwise you pick it on the game's line (the time-control badge is a menu), or for all displayed games at once with the "Unknown" filter.

NEW IN v2.21.0
- 💔 Why you lose (Progress): one cause per loss — on time, winning position thrown away, mistake in time trouble, failed opening, tactical shot, endgame, big blunder, or little by little — in percentages, with the games (🔬 at the decisive move) and the matching training (motif puzzles, time management, book exits, review these moves).
- ♟ Replay against the engine: positions where you were winning (+3) without winning, and those that held before your mistake in a lost game. You play them for 10 moves against the engine at your level, then it judges: keep the advantage, or hold the position. Same boxes as the positions of the day; 2 per daily session.
- 🕐 When do you play best? (Progress): your score by time of day, by day of the week and by the game's rank in your session. If you clearly drop from the Nth game in a row, a button sets an automatic break after N games (Studio › Tools: "Break also after N games in a row").
- 🧩 Missed puzzles: a missed Lichess puzzle (solution shown, or found after a hint) comes back later in your positions of the day.
- 🌳 Your opening tree (Openings tab, after "Load"): your games move by move, what you play and what your opponents play, your score with each move, the book (📖), and the opponent moves that bother you.
- 👥 Several accounts (top of the Analysis page): add other chess.com or Lichess usernames. Their games go into the history and the automatic analysis; an "Account" filter appears in History and Progress. Lichess no longer gives a player's games without being logged in: for a Lichess account, be logged in to lichess.org in this browser.
- Report to share: a tiny "html" button next to the Progress .txt export (a standalone page, to send or print to PDF).

NEW IN v2.20.0
- 📅 Daily session (Progress tab, and a button in the site hub): your book exits, your positions of the day, then 5 Lichess puzzles of your most frequent mistake type, in a single button. Day streak (🔥): a day counts from 5 answers, in any trainer. The number to do today shows on the extension icon (a checkbox hides it).
- 📖 Opening book exits (Progress): each time you left the theory, the position comes back as a card (same boxes as the positions of the day). Find the book move then the follow-up (your usual move if it is in the book); another book move is also accepted. "Your repertoire": per opening and per side, who leaves the book first and your most frequent exit (for example "4.a3 instead of b4 / c3 / O-O").
- 🔁 Repeated mistakes: a position where you went wrong in several games is flagged (×2, ×3…) and comes first in your positions of the day.
- ♟ Play from here against the engine (review): from any position of the game or of a variation, against Stockfish at the chosen level (≈ 800 to ≈ 2300, or maximum; by default the closest to your rating). No evaluation during the game. Take back a move, restart, switch sides; "Analyse these moves" rates the game played like the review.
- ⬇ Annotated PGN (review, Summary tab): symbols (!!, !, ?!, ?, ??), evaluation and clock of every move, the best move and its line as a variation on your mistakes. To import into a Lichess study. Also "📋 Copy the PGN".
- 💾 Backup (History tab): all your data (reviews, cards to review, streak, puzzle level, settings, themes) in a single file, and its restore (games and cards add up, nothing newer is lost). Do it now and then: a renamed or moved extension folder starts from zero.
- 🤖 Automatic analysis (Game analysis tab, to tick): your new finished games are analysed on your machine whenever you are not playing (or only when the computer is idle), at your reviews' depth, and filed in the history; your positions of the day and the icon follow. Never during a game in progress in this browser: the engine stops as soon as a game starts. "▶ Check now" to start right away.
- ⏸ Block after several losses in a row (Studio › Tools, to tick): after N losses in a row (5 by default), the pages to start a game on chess.com and Lichess are covered by a countdown (10 minutes by default). Set separately from the warning (for example: warning at 3, 10-minute block at 5). A game already started is never touched.
- Fix: the best-move arrow could stay on a shallower search (and suggest a move the engine judged bad when looking further). It is now rechecked 4 plies deeper when you stop on a review move or on an explored position, and changes if the engine finds better. "Replay my mistakes" takes the most recent best move, and the review updates when you leave the set.

NEW IN v2.19.0
- Review: "Replay my mistakes", "Lichess puzzles" and the theory are visible in "Summary" as in "Moves".
- "Replay my mistakes" resumes where you were: if you look at another move (or reload the review), the button becomes "▶ Resume my mistakes (4/7)".
- Retry: the move is played on the board right away, with a grey logo while the engine judges. The "retry" engine is ready in advance and computes the 5 best moves of the position while you think: most moves are judged instantly.
- Lichess puzzles on my mistakes: one line per mistake type with the number of times (e.g. "Pieces left hanging ×2") and its moves, a link to the Lichess puzzles of that type, "🎯 5 here" to solve them on the page, and at the top "5 puzzles per mistake type". Same button in Progress.
- 📖 Theory (brown button): who left the theory (you or your opponent) and at which move, and what the theory played next (main line of the Lichess opening book, 3865 named openings, on your machine); click a move = preview. If the book does not know the position, the engine's line.
- Autoplay: the ⏵ button is green (▶ "next move" is grey again) and autoplay stops on the notable moves: great and better, mistakes and worse. ⚙ to choose where it stops.
- Puzzles on the extension's board: arrows and circles with right click, like on Lichess (Shift = red, Alt = blue, Ctrl = yellow; left click to clear).
- Positions of the day: sessions of 5, 10, 15 or 20 positions, picked at random (the ones to review first).
- Progress: "📖 You leave the theory first in X% of your games", and for each opening.

NEW IN v2.18.0
- "🧠 Positions of the day" (Progress tab, and a button in the site hub): your mistakes from the whole history come back as cards to review, 5 a day. Found at first try, a position comes back later and later (1, 3, 7, 14, 30 then 60 days); found after a hint, it goes back down; solution shown, it comes back tomorrow. "Review my mistakes" and "My positions" count too.
- Trend: each weak point says whether it goes down or up compared with your earlier games (for example "↘ 40% less than your previous 20 games"); so do the average accuracy and the mistakes per game.
- Time management (Progress): each game's clock is kept (chess.com and Lichess provide it). Share of your mistakes made in time trouble, one mistake every how many moves with or without time trouble, mistakes played in under 3 s, games lost on time, average time per move by phase, advice, and "🔁 My time-trouble mistakes". Each mistake says how much time you had left.
- Lichess puzzle level: first set from your Elo (from "Very easy" to "Very hard"), then from your last 10 puzzles (8 solved at first try: harder; 3 or fewer: easier). Adjustable by hand; the same level is used for the review's "Lichess puzzles on my mistakes".
- Game analysis: a preview before starting ("✓ 12 already up to date · ＋ 6 new · ↻ 2 to redo · ⏱ about 3 min"). The time is estimated from the speed actually measured on your machine.
- To get the clock of games already in the history: run "Update the history" again, it is added without re-analysing anything.

NEW IN v2.17.0
- Analysis page reorganised into 4 tabs: Openings, Game analysis, History, Progress.
- "Game analysis" now does only one thing: update the history. You choose the number of games, the time controls and the depth (10 to 18, your reviews' depth by default). A game already in the history is reused as is if it was analysed at least as deep; otherwise it is redone at the requested depth, keeping its name and folder. Same computation as the review (best move and played move in the same search, key moves checked 4 plies deeper).
- "History" (formerly "My reviews"): just the list of your analysed games, with no report above. Filters by method (via Lichess / local), depth and time control, and badges on each game (bullet, blitz, rapid, long; Lichess or local; depth). Folders, search, sort, rename, drag and drop: all kept. "📈 Report of these games" opens Progress with the same filters.
- "Progress": the global report, over the number of games you choose (10, 20, 50, 100 or all), filtered by time control, method, minimum depth and folder. The figures follow the filters: accuracy, results, quality of your moves (same rating as the review), game phases, openings, strengths, accuracy curve. The report's mistakes are exactly those of the reviews.
- For each weak point: the Lichess puzzles of the theme, "🎯 10 puzzles to solve here" (on the page's board, the opponent's replies play by themselves), "🔁 My positions" (your own mistakes of that theme) and videos.
- "🔁 Review all my mistakes": every blunder, mistake and missed move of the chosen games, one after another, to find again on the board. Another move just as good according to the engine is accepted; one dot per position (green at first try, orange after a hint, red if the solution was shown), link to the review at that move.
- Each review is filed with the game's time control, result and date (read from the chess.com archive); older reviews are completed when the history is updated.
- Hub: OpenChess (opening library) and ChessTempo ticked by default, and new resources to tick: Listudy, Opening theory (Wikibooks), 365Chess explorer, Predator at the Chessboard (tactics), WintrChess (free review), Chessvision.ai, Chessgames.com, ChessMonitor.

NEW IN v2.16.0
- Fairer and always consistent review: for each position, the engine evaluates the best move AND the played move in the same search, at the same depth. The review, "Retry" and exploration read the same computation: a move judged a "blunder" in the review can no longer become "best move" in exploration. On 36 games rated by chess.com, the displayed accuracy is closer to theirs (2.4 points apart on average) and so are the categories (50 moves out of 75 identical on the reference game, against 41).
- The moves that matter (mistakes, blunders, missed moves, inaccuracies, brilliant, great) are checked 4 plies deeper (18 by default).
- A game analysed too shallowly (for example a fast "Game analysis") is brought up to date as soon as its review opens.
- Replaying the game's move during an exploration brings you back to the game, with the review's verdict.
- Review, Summary tab: "🧩 Lichess puzzles on my mistakes", like the lichess.org button: for each mistake, its theme (hanging piece, fork, pin, mate…) or its game phase, your position on Lichess and Lichess puzzles of the same theme (adjustable number).

NEW IN v2.15.0
- "🗂 My reviews" becomes a library, in the Analysis page ("My reviews" tab, also from the hub and the popup): all your analysed games, filed into your own folders ("＋ Folder" button, "Move to…" menu or drag a game onto a folder), renamable (✎), with search and sort. At the top, the report of all the folder's games: results, average accuracy, and each move category (brilliant, great… blunders), you and your opponents, plus your accuracy curve.
- A game already analysed is never computed again: the 🔬 button (on the game or in your game list) reopens it directly, without Lichess or the engine. Raising the depth in the settings is enough: the review upgrades itself when it opens.
- Analysis page, "Game analysis": the report also counts your good moves (same rating as the review), reuses already analysed games instead of recomputing them, and files each new game in "My reviews", where it reopens as a full review.
- 100% local review: adjustable depth (Analysis button > Review settings), from 10 (≈ 1 s) to 18 (≈ 30 s); 14 by default. The engine uses up to 6 cores.
- Review: play any move on the board to explore another line, like on Lichess or chess.com: each move is judged by the engine, with the best move to play (blue arrow). ← → step through the variation, "↩ Back to the game" or Esc to come back.
- Review: arrows and circles with right click (drag = arrow, click = circle; Shift = red, Alt = blue, Ctrl = yellow; left click to clear).
- Missed move (Retry, Replay my mistakes, and the Analysis page positions): the piece goes to the square, red cross, the board shakes then the piece goes back. Impossible to miss.
- Brilliant moves fixed: parrying a check while leaving a piece that was already attacked is no longer seen as a sacrifice. The 5 "brilliant" moves found in your last 30 games were all this case (e.g. your opponent's 17.Bf3, at +1.5).
- Lichess counter with the real Lichess rules: 40 points a day reset at midnight UTC, 200 points over 8 days, and a game imported from chess.com counts double. chess.com review: reopening the review of a game already reviewed on another day no longer counts.
- The theme also applies to the small boards on chess.com's home pages (recommended activity, daily puzzle).
- Analysis button: in 100% local review it says "🔬 Review" (no longer "Lichess") and no longer shows the Lichess counter.
- Per-piece animations: the setting is called "When it captures" and it really is the capturing piece's effect (king included).
- Hub: Discord server link, "🗂 My reviews" button; ChessCard and the rating card enabled by default. "Recommended" badges on everything worth enabling.

NEW IN v2.14.1
- Review: "🎯 Retry" on every move that was not the best. You replay the position (click or drag and drop), the engine judges your move; hint and solution available.
- "🎯 Replay my mistakes" (Summary tab): all your mistakes of the game, one after another.
- "💬 Explain": why the move is bad (material lost, mate allowed, mate missed), the best line and the line after your move. Click a move of the line = preview on the board (Esc to come back).
- Autoplay of the moves (⏵ or the space bar).
- "🗂 My reviews": the last 40 reviews are kept and reopen instantly, without Lichess or a new computation. Also from the popup.
- New "💻 100% local review" method: the same review without a Lichess account or quota (Stockfish in the browser). The opening and the "Book" moves come from chess.com, as in its review.
- Your game list on chess.com (archive): a 🔬 button on each finished game starts the review without opening the game. A game in progress is never analysed.
- Hub: links with your name (chess.com profile, stats and games), from the Analysis page username.
- Analysis page, History tab: curve of your accuracy, review after review.

NEW IN v2.13.8
- Review: the best-move arrow shows on every move that was not the best (Excellent, Good, Inaccuracy…), with "The best move was …", and no longer only on mistakes. The ➚ button clearly shows whether it is on and remembers your choice.
- Settings: "Recommended" badge on the Lichess analysis button, the extension's review, super brilliant, Lichess analysis tracking and the chess.com free review reminder.
- Hub: 8 more links (your weak themes on Lichess, Puzzle Storm, Puzzle Streak, coordinates, ChessTempo, chess.com lessons, position editor, live tournaments).

NEW IN v2.13.7 — a review closer to chess.com, and nicer
- The review page fits on one screen, like chess.com: board on the left, panel on the right, controls always visible. "Next move" never scrolls the page down any more: only the move list scrolls.
- Summary / Moves tabs, players' usernames and ratings, captured pieces, evaluation next to the comment.
- The same category names as chess.com: Great (!), Book, Best, Excellent, Good, Inaccuracy, Mistake, Miss, Blunder.
- Accuracy and categories calibrated on chess.com: tuned on 36 games analysed by chess.com, average gap under 3 points on accuracy (nearly 7 before, more than 10 under 1000 Elo). chess.com's exact computation is not public: a few moves may differ.
- The local engine now checks every move (about 30 seconds) to really tell Best from Excellent.
- Stricter super brilliant: a real, necessary sacrifice (no other move mates as fast), leading to a forced mate. A plain checkmate never is one.
- "Puzzles from my game" works on games imported from chess.com (before: "this game does not seem to be yours").
- Analysis page: the same accuracy computation as the review, depth levels and tables better presented.
- Settings: the preview board disappears on the tabs where it is useless, the last open tab is remembered, the method choice comes before the placement choice, the hub preview and several alignments are fixed.

FIX v2.13.6: on a logged-in account, the button stuck to chess.com's clickable summary ("6 great moves, 25 best moves…") and looked like three dark boxes. It now sits next to the real "Review" button: the one in the game-over window, then the one in the side column once the window is closed.

FIX v2.13.5: the real cause of "it just opens Lichess": Lichess moved its games to lichess.org/game/<id>. The extension no longer recognised the game id: it therefore opened Lichess alone (up to v2.13.3), then showed "error" (v2.13.4). It now reads the id field returned by Lichess and opens the right address directly. The "Puzzles from my game" button and the Lichess analysis counter, broken by the same change, work again.

FIX v2.13.4: the review page showed "HTTP 404": it read the game at a wrong Lichess address. The button now goes entirely through the background (method read on each click, no more Lichess opened silently if the extension cannot be reached: a message says so). The button shows "🔬 Review" when this method is chosen. The "Review settings" card is always readable. If you are not logged in to Lichess, the review offers the local analysis right away.

FIX v2.13.3: the background answers chess.com's script right away, opens the review page BEFORE the Lichess tab (which stays in the background) and no longer lets the page's script open a duplicate Lichess; if the review cannot open, it opens Lichess in front.

FIX v2.13.2: the analysis method and the review settings apply right away (no need to Save or reload chess.com); the "Review settings" card is no longer greyed out; the button shows "✓ extension review" when the review starts, and opens Lichess alone if the background does not answer.

FIX v2.13.1: the button now reads the chosen method when clicked (before, you had to reload the chess.com page after changing the setting, otherwise it always opened Lichess).

NEW IN v2.13.0 — "Analysis button" tab + chess.com-style review
- New settings tab "🔬 Analysis button" (just before "Tools"): the Lichess button switch, its placement, the Lichess quota and the free review moved there.
- 2 methods to choose from:
    ♞ Simple: sends the game to Lichess and opens the Lichess page (as before).
    🔬 Extension review: also sends it to Lichess (background tab that requests the analysis), but the result comes back to an extension page (review/review.html) that runs its own analysis and shows a review close to chess.com's: brilliant, great, best, excellent, good, book, inaccuracy, mistake, missed chance, blunder, accuracy of both sides, evaluation graph, best-move arrow, key moments.
- "Expected points" computation (win probability 0-100%): loss < 0.4% = best, < 2% excellent, < 5% good, < 10% inaccuracy, < 20% mistake, beyond that blunder. Brilliant = real sacrifice (exchange search) + near-perfect move + position neither already won nor lost afterwards. Great = only good move (checked by local Stockfish, 2 lines). Missed chance = the opponent just went wrong and the move does not punish it. Book = Lichess opening list.
- "⭐ Super brilliant" option: a brilliant move whose sacrifice leads to a FORCED MATE (gold badge).
- If Lichess does not answer (not logged in…), the review page offers a 100% local analysis (Stockfish).
- "Open a demo review" button in the tab: Morphy's Opera Game (1858) with its super brilliant 16.Qb8+!!

NEW IN v2.12.0
- ANALYSIS: LOCAL only (the Lichess analysis did not work: removed, with its relay and the Analysis page's "Lichess analysis quota" card). 4 levels: Fast (depth 8), Normal (11), Slow (14), Push (18, the most accurate and the longest). The chosen level is remembered. Older reports keep their label.
- No more window at the end of the analysis: the report shows directly (Save and .txt buttons in the report).
- "LEARN FROM YOUR MISTAKES": pieces can now be dragged and dropped (mouse and touch), as well as click-click. A piece dropped outside a legal square goes back.
- WIN / LOSS: each now has ITS OWN intensity (Subtle / Normal / Maximum) and ITS OWN custom sound (before: only the win). "Normal" = the previous behaviour. Intensity changes the duration and density of the effects.
- WELCOME PAGE: detects whether the extension is pinned and explains how to pin it (Chrome does not let an extension pin itself). After setup, the button opens the settings page (Theme Studio) instead of the Analysis page.
- Clean-up: 58 translation texts that were no longer used removed, Lichess relay removed from content.js.
- Reminder: the "Lichess analysis quota" card in the settings (Studio) is about the chess.com Lichess BUTTON and stays.

v2.11.0
- ANALYSIS: choice of the TIME CONTROL to analyse (Bullet / Blitz / Rapid / Classical + correspondence, several possible, all ticked = all games). Valid for the Lichess analysis AND the local analysis; the choice is remembered.
- LICHESS ANALYSIS (stuck at "1/10"):
    * a single grouped request to follow all the pending games (before: one request per game every 3 s, with a 429 risk)
    * if Lichess answers 429: a real pause of ~1 min then resume, without counting the pause in the delay
    * delay per game raised from 90 s to 4 min, live status ("n in progress · n queued · waiting for x s")
    * a game already ACCEPTED by Lichess is waited for until the end even if the next ones are refused (quota): before it was dropped
    * if it still gets stuck, the exact reason (HTTP code) is written in the report notes, with a reminder that the local analysis has no limit
- 22 NEW ANIMATIONS, mostly in the poorest categories:
    * loss (+4): fog, black ink dripping, glitching screen, storm + lightning
    * win (+4): northern lights, disco beams, swirling petals, twinkling stars
    * clock (+4): ice, red/blue siren, bomb (tick-tock), electric
    * mate (+4): whirlwind, ice (the king freezes then shatters), ascension (beam of light), earthquake
    * check (+2): warning sign, shock wave over the whole board
    * move (+2): jelly, rocket
    * capture (+2): gold coins, quicksand
- ANIMATED INTERFACE everywhere: Analysis page (tabs, cards, counting KPIs, filling bars, shining progress, opening lines, dialog box), popup (logo, buttons), welcome page, hub (pill + panel + links), Lichess button and stats widget on chess.com. Everything is turned off if "reduce motion" is on in the system.
- New file: shared/fxplus.js (the game effects of v2.11).

v2.10.0
- NEW "Info" TAB in the settings: what the tool does, what is blocked during a game, and what to know about the ban risk (minimal, but "zero consequence" cannot be promised).
- 15 NEW ANIMATIONS: moves (cannonball, comet, somersault, zigzag), captures (black hole, bubble, pixels, ghost), checks (radar, laser), mates (supernova, broken crown, spotlight), clock (glitch, rainbow), + balloons on a win and rain on a loss.
- Animated settings interface (tab switch, cards, buttons; turned off if "reduce motion" is on).
- Clean-up: "tool ideas" and "diagnostics" cards removed, along with the related dead code.
- Fixes: texts that mentioned the "popup" for the day's summary and the PGN copy (they are in the hub), truncated PGN message in the hub, hard-coded untranslated texts (send / error / opponent stats), clear message when Lichess rate-limits requests (429).

v2.9.1
- GLOBAL LANGUAGE: a single language choice for everything (settings page, hub, widgets, popup, analysis).
  Selector at the top of the settings page (and in the Analysis page). English by default.
  French and English are complete everywhere; the other languages fall back to English in the settings / hub / widgets
  (the Analysis page, the popup and the welcome page keep their existing translations).
- ANALYSIS: only 2 buttons
    * Lichess analysis: Lichess servers only, 20 games max (the exact reason for a refusal is shown)
    * Local analysis: up to 5000 games, 2 modes: fast (less deep, depth 8) or deep (more accurate, slower, depth 14)
  A local analysis can be cancelled: the games already done still give a report.
- RATING CARD (username, rating, curve in Rapid / Classical): at the top of the Analysis page (click = Blitz / Bullet),
  and optionally in the site hub (Studio > Hub > "Show my rating card in the hub").
- popup: back to 3 buttons.
- report: interactive board for each mistake (find the best move), "Learn from your mistakes" card.
