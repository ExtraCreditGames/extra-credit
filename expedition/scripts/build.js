// Build: validate the questions (fails on any error), then write the static game into
// ../extracredit/public/expedition/ (or --out DIR): the code, levels.json, and bundle.json (all questions).
// Content: CONTENT=sample uses content-sample/; otherwise content/ if present, else content-sample/.
// Usage: node scripts/build.js [--out DIR]
import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, contentDir } from './content-dir.js';
import { loadAll, CHAPTERS } from './validate-questions.js';

const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(ROOT, '..', 'extracredit', 'public', 'expedition');
const content = contentDir();
const { questions, errors } = loadAll(join(content.dir, 'questions'));
if (errors.length) { for (const m of errors) console.error('ERROR', m); process.exit(1); }
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'content'), { recursive: true });
for (const p of ['index.html', 'styles', 'src']) cpSync(join(ROOT, p), join(OUT, p), { recursive: true });
cpSync(join(content.dir, 'levels.json'), join(OUT, 'content', 'levels.json'));
writeFileSync(join(OUT, 'content', 'bundle.json'), JSON.stringify({ version: 1, chapters: CHAPTERS, questions }) + '\n');
console.log(`built ${OUT} from ${content.name}/ (${content.sample ? 'SAMPLE content' : 'real content'}, ${questions.length} questions)`);
