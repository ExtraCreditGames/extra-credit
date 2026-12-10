# Extra Credit Games

The code behind [extracredit.games](https://extracredit.games/) and [cellitaire.com](https://cellitaire.com/): free learning games for curious students, in English and French.

| Folder | What it is |
|---|---|
| `extracredit/` | The extracredit.games site: home, about, support, the French pages, and The Science of You (`extracredit/public/lab/science-of-you/`) |
| `dev/` | Cellitaire, a solitaire game with cell biology (built into one file by `dev/build.py`) |
| `trace-elements/` | Trace Elements, a grid puzzle with chemistry practice |
| `expedition/` | Expédition, a French-language puzzle game |
| `a-sa-place/` | À sa place, a French-language logic game |

This repository is here so you can check what the games do. They run entirely in your browser. There are no accounts, ads, cookies, or tracking, and nothing you type or choose is sent anywhere. Progress is kept only on your own device.

## What's here, and what isn't
- **Here:** the code that runs and builds the games, and their tests.
- **Not here:** the real questions, levels, and other game content. They belong to Extra Credit Games. Each game has a small sample set, written only for this repository, so the code runs and the tests pass.

## Running it
You need Node 22 or later and Python 3.
- **Cellitaire:** `python3 -m unittest discover -s dev -p 'test_*.py'`, then `python3 dev/build.py`.
- **Expédition and À sa place:** in each folder, `npm ci`, then `npm run check`.
- **Trace Elements and the extracredit.games pages:** build Expédition and À sa place first (the site tests visit them), then in `trace-elements/`, `npm ci` and `npm run check`. Its build also prepares The Science of You.

Every folder is covered by the `LICENSE` at the root of this repository.

## Licence
The code is public under the [PolyForm Noncommercial License 1.0.0](LICENSE): you're free to use, change, and share it for any noncommercial purpose, including in schools. Commercial use needs a separate licence from Liz Sweigart.

Teachers, students, and families can use the games freely, in class and at home. The questions, puzzles, and art belong to Extra Credit Games and may not be copied or republished. The name "Extra Credit Games" and its logos aren't covered by the licence either.

This repository is a published copy of the code, updated automatically, so it doesn't accept changes. To report a security problem, use GitHub's private vulnerability reporting on this repository. For anything else, write to feedback@extracredit.games.
