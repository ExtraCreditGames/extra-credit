# À sa place

A calm tidying puzzle game in French for **cinquième** maths: *produire et utiliser une expression littérale* (calcul littéral, objectif 1). Part of [Extra Credit](https://extracredit.games/). Played at **extracredit.games/a-sa-place/**.

Made for a classmate of the Expédition SVT player who likes calm arranging games. There are no separate quiz questions: the puzzles are the maths. An old house is tidied room by room; each drawer is one puzzle:
- **sort**: expression littérale or numérique (and by number of letters)
- **match**: situations or calculation programmes ↔ their expressions
- **build**: line up tiles into an expression; any equivalent expression is accepted (`3 + n × 4` = `4 × n + 3`)
- **pattern**: find the expression for figure n (triangles, matchstick squares, dot squares); wrong answers are checked against an actual figure
- **order**: put the lines of a substitution calculation in order (the game computes the lines itself)
- **compute**: pick the value; each wrong choice is a typical mistake, explained

The levels are grouped into rooms, all open (a "Continuer" button suggests the next one). Hints are free, there is no timer or score, and misplaced things simply go back to the table. Progress is a list of solved drawers in `localStorage` (`asaplace.save`).

## Content
The real levels are in `content/levels.json`, which is private and not in the public repository. `content-sample/levels.json` has the same format with a few sample levels written for this repository (never used on the site), one or more of each kind, so the game builds and every test runs. The real levels were written with AI help from a class worksheet and checked by the scripts below; they have not been reviewed by a teacher.

The build uses `content/` when it exists and `content-sample/` otherwise; `CONTENT=sample` forces the sample. It prints which one it used.

## Commands
```
npm test           # expression engine, level rules, every level set present
npm run validate   # check the levels
npm run build      # validate, then write the game into ../extracredit/public/a-sa-place/
npm run e2e        # Playwright on the sample levels (built into .e2e/): every level through the screen, feedback, keyboard, axe, phones
```

## Code
- `src/expr.js`: tokenizer, parser and evaluator for the worksheet's notation (numbers, single letters, + − × ÷, parentheses, ²/³); equivalence by evaluating at many values; the step-by-step substitution lines. No `eval`.
- `src/app.js`: the house and the six level types; every action is a button (tap or keyboard).
- `src/figure.js`: the pattern figures as inline SVG with a spoken description.
- `scripts/validate-levels.js`: every level rule (answers spell from their tiles, situations are proven by numeric checks, matches are unambiguous, patterns agree with the figures at every rank, each wrong value has its explanation).

## Licence
The code is public under the PolyForm Noncommercial License 1.0.0: free for noncommercial use, including in schools. Teachers, students, and families can use these games freely, in class and at home. The questions, puzzles, and art belong to Extra Credit Games and may not be copied or republished.
