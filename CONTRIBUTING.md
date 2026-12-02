# Contributing to Chess Theme Studio

Thanks for wanting to help! Here is how to propose a change.

## In short

1. **Fork** the repository.
2. Create your branch **from `dev`**: `git checkout -b my-change origin/dev`.
3. Make your changes and run the tests (see below).
4. Open a **pull request to `dev`** (not to `main` or `legit`) explaining what you change and why.
5. The owner reviews it, may ask for changes, then merges it (or not). Changes merged into `dev` reach `main` in a later release.

`main` (the release everyone uses) and `legit` (the Chrome Web Store build) do not take pull requests: only the owner writes to them.

## Project rules

- **Nothing may help during a game in progress.** No suggested move, no evaluation, no live analysis: the analysis tools only appear once the game is over or under review. A change that breaks this will be declined.
- **English and French**: every visible text exists in both languages (`shared/ui-strings.js` for the Studio, `A.extend({ key: { fr, en } })` in the Analysis and review pages).
- **Everything stays on the user's machine**: settings and games live in the browser's local storage, nothing is sent anywhere unless the user asks for it.
- Version numbers, `chess-theme-studio/README.txt` and the release zips are handled by the owner when releasing.

## Running the tests

The tests load the extension in headless Microsoft Edge with Playwright.

```bash
cd chess-theme-studio-dev
npm install
npm test
```

There is one test file per version (`tests/v2xx.js`); add yours for your feature. `npm run build` creates the extension zip locally (on the Desktop, Windows). On GitHub, zips are built automatically.
