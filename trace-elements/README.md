# Trace Elements 🧪

**Think before you react.** A grid of number clues with a little chemistry: the sister game to
[Cellitaire](https://cellitaire.com/). Free, ad-free, no accounts, no tracking.

Status: **0.1.0 preview**.

## Quick start (developers)

Requirements: Node 22+, Python 3 (only for the static file server).

```sh
cd trace-elements
npm install            # dev-only: Playwright + axe for end-to-end tests
npm test               # unit + content tests (node --test, no dependencies)
npm run build          # validate content, then copy the app to ../extracredit/public/trace-elements/
npm run serve          # http://127.0.0.1:8766/trace-elements/
npm run e2e            # Playwright: Chrome, Safari, Android & iPhone emulation, axe scans
```

The app is plain ES modules with **no runtime dependencies and no bundler**. Open the served
URL; edit files under `src/` or `styles/` and run `npm run build` again.

### Content and sample content
The questions, templates, notebook, curriculum, and references are content. The real bank lives in
`content/`, which is private. `content-sample/` has the same format with a small sample bank written
only so the code runs and its tests pass. Builds use `content/` when it exists, otherwise
`content-sample/`; `CONTENT=sample` forces the sample, and every build prints which one it used.
The browser tests always build with the sample first, then rebuild with the default content when
they finish. The bundle is written to `build/bundle.json` (not committed).

The build also runs `../extracredit/scripts/build.js`, which copies The Science of You's cards
into `../extracredit/public/lab/science-of-you/cards.json` with the same content rule.

Developer console hooks: `traceElementsDev.preview('bond-s02')` opens any question;
`traceElementsDev.game` / `.save` show state.

## Deploying

Trace Elements is served at **extracredit.games/trace-elements/** by the `extracredit` Cloudflare Worker
(static assets from `../extracredit/public`). Cellitaire stays on cellitaire.com with its own Worker.

```sh
cd trace-elements && npm run build      # validates content, builds the app into ../extracredit/public/
cd ../extracredit && npx wrangler deploy
```

Rollback: `npx wrangler deployments list`, then `npx wrangler rollback <version-id>` (from `extracredit/`).
Cloudflare serves assets with revalidation, so a new deploy reaches players on their next load.

## Architecture

Read [docs/architecture.md](docs/architecture.md) (module contracts) and
[docs/adr-001-foundations.md](docs/adr-001-foundations.md) (why things are the way they are).

```
src/engine     Grid rules (pure reducer, seeded RNG)               ← no DOM, no storage, no chemistry
src/solver     deductive solver + no-guess generator (+ Web Worker)
src/chem       formula/equation parsing, balancing, numbers, calculator, notation rendering
src/learning   spaced repetition, mastery, selection, rewards, answer checking, template kinds  ← game-agnostic
src/persistence  save schema, validation, migrations, export/import, localStorage adapter
src/meta       achievements, instrument descriptions, teacher share links
src/ui         DOM: board, question dialog, notebook, periodic table, settings, app wiring
content/       curriculum, questions, templates, notebook pages, references, PubChem element data (private)
content-sample/  a small sample bank in the same format (public)
scripts/       validate-content (+ audit), build, build-elements, build-sprites, build-images
```

### The no-guess solver
`src/solver/solver.js` deduces safe tiles and hazards **from the player's view only**, using:
single-clue rules, subset rules between overlapping clues, the global hazard count, and a
bounded exhaustive search over frontier groups (≤ 24 unknown tiles, step-capped; larger groups are
checked in local windows). `canSolve()` simulates a player from the first click; a board is labelled
no-guess only if it reaches a full win. Generation retries and locally repairs layouts within an
attempt cap and a time budget, runs in a Web Worker, and never relabels an unproven board.
Measured: 100% success for all three presets; Advanced p95 ≈ 30 ms.

### The learning engine
Leitner boxes counted in questions answered (`intervals: [2, 5, 12, 30, 70, 150]`), with day gates for
the top boxes (1, 3 and 7 days) so mastery needs recall after a real gap. A correct answer straight
after seeing the explanation only moves an item from box 0 to 1. Wrong answers earn nothing and lose nothing,
and questions have no skip button (owner decision): students answer, guessing if unsure, and see the explanation.
Generated variants share one record per template, so mastery generalises across variants. All tunable
numbers live in `src/learning/config.js`.

## Documentation
- [Guide for teachers](https://extracredit.games/about/trace-elements/) — coverage, class links, what mastery means
- [Student guide](docs/student-guide.md)
- [Privacy](docs/privacy.md) · [Licensing and attribution](docs/licensing.md)

## Feedback
Corrections and ideas: email feedback@extracredit.games. Never mark content as reviewed by a
scientist or educator unless that person actually reviewed it (record it in `content/reviews.json`).

## License
The code is public under the PolyForm Noncommercial License 1.0.0: free for noncommercial use,
including in schools. The questions, puzzles, and art belong to Extra Credit Games and may not be
copied or republished. See [docs/licensing.md](docs/licensing.md).
