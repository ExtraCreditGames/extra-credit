// Build: validate the levels (fails on any error), then write the game into ../extracredit/public/a-sa-place/ (or --out DIR).
// Content: CONTENT=sample uses content-sample/; otherwise content/ if present, else content-sample/.
// Usage: node scripts/build.js [--out DIR]
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, contentDir } from './content-dir.js';
import { loadLevels } from './validate-levels.js';

const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(ROOT, '..', 'extracredit', 'public', 'a-sa-place');
const content = contentDir();
const { data, errors } = loadLevels(join(content.dir, 'levels.json'));
if (errors.length) { for (const m of errors) console.error('ERROR', m); process.exit(1); }
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'content'), { recursive: true });
for (const p of ['index.html', 'styles', 'src']) cpSync(join(ROOT, p), join(OUT, p), { recursive: true });
cpSync(join(content.dir, 'levels.json'), join(OUT, 'content', 'levels.json'));
console.log(`built ${OUT} from ${content.name}/ (${content.sample ? 'SAMPLE content' : 'real content'}, ${data.levels.length} levels)`);
