# Contribuer à Chess Theme Studio

Merci de vouloir aider ! Voici comment proposer une modification.

## En bref

1. **Fork** le dépôt.
2. Crée ta branche **depuis `dev`** : `git checkout -b ma-modif origin/dev`.
3. Fais tes changements, lance les tests (voir plus bas).
4. Ouvre une **pull request vers `dev`** (pas vers `main` ni `legit`) et explique ce que tu changes et pourquoi.
5. Le propriétaire relit, demande éventuellement des retouches, puis accepte (ou non) la modification. Les nouveautés acceptées dans `dev` passent ensuite dans `main` lors d'une prochaine version.

`main` (la version de tout le monde) et `legit` (la version du Chrome Web Store) ne reçoivent pas de pull request directe : seul le propriétaire y écrit.

## Les règles du projet

- **Rien ne doit aider pendant une partie en cours.** Pas de coup suggéré, pas d'évaluation, pas d'analyse en direct : les outils d'analyse n'apparaissent qu'une fois la partie terminée ou en revue. Une proposition qui enfreint ça sera refusée.
- **Français et anglais** : chaque texte visible existe dans les deux langues (`shared/ui-strings.js` pour le Studio, `A.extend({ clé: { fr, en } })` dans les pages Analyse et revue).
- **Tout reste sur la machine** : les réglages et les parties sont dans le stockage local du navigateur, rien n'est envoyé ailleurs sans que l'utilisateur le demande.
- Les numéros de version, le `LISEZMOI.txt` et les zips sont gérés par le propriétaire au moment d'une version.

## Lancer les tests

Les tests ouvrent l'extension dans Microsoft Edge (sans fenêtre) avec Playwright.

```bash
cd chess-theme-studio-dev
npm install
npm test
```

Un fichier de test par version (`tests/v2xx.js`) ; ajoute le tien pour ta fonction. `npm run build` fabrique le zip de l'extension (sur le Bureau, Windows).

---

## English

1. Fork the repository and create your branch **from `dev`**.
2. Run the tests (`cd chess-theme-studio-dev && npm install && npm test`; they drive the extension in headless Microsoft Edge with Playwright).
3. Open a **pull request to `dev`** explaining what and why. The owner reviews and merges (or not); accepted changes reach `main` in a later release. `main` and `legit` (Chrome Web Store build) are owner-only.

Project rules: nothing may help during a game in progress; every visible text exists in French and English; everything stays on the user's machine.
