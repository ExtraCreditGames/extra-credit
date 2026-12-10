# Cellitaire — developer notes

The game is one self-contained HTML file. It is **generated**, so don't edit the output by hand. Edit the sources here and rebuild:

```
python3 dev/build.py
```

## Files
- `template.html` — the game (HTML/CSS/JS). The build injects the questions at `/*__QUESTIONS__*/[]` and the Cell Atlas pages at `/*__ATLAS__*/[]`.
- `build.py` — validates every question and Atlas page, then writes the game. It refuses to build if anything is invalid.
- `test_build.py` — checks for the build (see Testing).
- `content-sample/` — a small sample bank, written for this repo and never used on cellitaire.com:
  - `questions/*.json` — sample questions. Every `*.json` file in this folder is included.
  - `atlas.json` — sample Cell Atlas pages.
- `content/` — the real questions and Atlas pages, in the same layout. They belong to Extra Credit Games and are not in the public repo.

## Which content the build uses
`CONTENT=sample python3 dev/build.py` always uses `content-sample/`. Otherwise the build uses `content/` when it exists, and `content-sample/` when it doesn't. The build prints which one it used.

## Build outputs
- `cellitaire.html` (repo root) — the offline game.
- `site/index.html` — the game served at cellitaire.com.
- `site/cellitaire.html` — the same file, offered as a download at https://cellitaire.com/cellitaire.html.
- `site/_headers` — tells Cloudflare to serve `/cellitaire.html` as a download.

None of these are committed. Deploys always rebuild with the real content.

## Question format
Every question: `id` (unique, never reuse, since progress is tracked by id), `type`, `topic`, `level` (1 warm-up, 2 core, 3 stretch), `prompt`, `explanation`. Optional `enabled: false` hides it.

| type | extra fields |
|---|---|
| `mc` | `choices` (4 distinct), `key` (0–3) |
| `riddle` | same as mc; `prompt` is 3 clues separated by `\n`, easiest last |
| `tf` | `answer`: `true` = fact, `false` = myth |
| `order` | `steps`: 3–6 strings **in the correct order** (the game shuffles them) |
| `spot` | `cell`: `animal`/`plant`; `target`: nucleus, nucleolus, rough-er, smooth-er, golgi, mitochondrion, membrane, ribosome, vesicle, lysosome (animal only), wall / chloroplast / vacuole (plant only) |

## Cell Atlas format
`atlas.json` is a list of pages. Each page has `topic` (matches the questions' `topic`), `art` (one of the pictures in the template's `ART` map: nucleus, ribosome, er, golgi, mitochondrion, chloroplast, membrane, cytoskeleton, lysosome, plantanimal, teamwork), `name`, `tag`, `role`, and `fact` (unlocked when the topic is mastered).

A question topic with no Atlas page still works; it just has no page to unlock.

## Testing
```
python3 -m unittest discover -s dev -p 'test_*.py'
```
The build tests use the sample content and write to a temp folder. The real-content test runs only when `content/` exists.

In the browser console, `cellitaireSelfTest()` runs the card-rule and bank checks, and `cellitairePreview('s-mito-2')` opens a question by id.

## Deploying to cellitaire.com
Only the `site/` folder is deployed (never `dev/`).

```
python3 dev/build.py
npx wrangler deploy
```
