# Expédition SVT

A block-pushing puzzle adventure with French SVT questions for **cinquième** (cycle 4): nutrition des animaux, nutrition des végétaux, alimentation humaine, effort physique, séismes, volcans, and *la dynamique des fluides sur Terre* (météo et climat, vents, courants océaniques). Part of [Extra Credit](https://extracredit.games/). Played at **extracredit.games/expedition/**.

- 6 regions (one per chapter), 7 rooms each, played in order as one journey.
- Region 7, *L’océan et le ciel* (chapter 7), sits beside the journey and is open from the start; its progress is kept separately (`save.open`).
- Push every block onto a circle to open the exit. Undo and restart are free; hints (play the next moves up to the next push) cost one.
- A checkpoint question after each new room (three at the end of a region). A correct answer earns a hint; a wrong one earns none. Missed questions come back (Leitner boxes).
- The Carnet shows progress per chapter and offers 5-question reviews of chapters already reached.
- Plain ES modules, no runtime dependencies. Progress stays in `localStorage` (`expedition.save`).

## Content
The real questions and levels are in `content/`, which is private and not in the public repository. `content-sample/` has the same format with a small set of sample questions written for this repository (never used on the site) and a sample set of rooms, so the game builds and every test runs. The real questions were written with AI help and checked by automated tests; they have not yet been reviewed by a teacher.

- `<content>/questions/ch<N>-*.json`: questions (qcm, vrai/faux, ordre, raisonnement « Je vois que… Or je sais que… Donc… »), some with a graph, table, or document. The schema and every rule are enforced by `scripts/validate-questions.js`.
- `<content>/levels.json`: the rooms. Each room's "Objectif" is the fewest-push solver's move count (`src/engine/solver.js`); at or under it earns 3 stars. The unit tests check that every room is solvable at its par.

The build uses `content/` when it exists and `content-sample/` otherwise; `CONTENT=sample` forces the sample. It prints which one it used.

## Commands
```
npm test            # unit tests: engine, solver, every level solvable, question rules, learning, save
npm run validate    # check the questions
npm run build       # validate, then write the game into ../extracredit/public/expedition/
npm run e2e         # Playwright on the sample content (built into .e2e/): Chrome, Safari, Android, iPhone, axe
```

## Licence
The code is public under the PolyForm Noncommercial License 1.0.0: free for noncommercial use, including in schools. Teachers, students, and families can use these games freely, in class and at home. The questions, puzzles, and art belong to Extra Credit Games and may not be copied or republished.
