// extracredit.games site build: copies The Science of You's cards into the page folder.
// Content: content/ when it exists, else content-sample/; CONTENT=sample forces the sample.
// Writes public/lab/science-of-you/cards.json (a build output, not committed).
import { existsSync, copyFileSync, readFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REAL = join(ROOT, 'content');
const SAMPLE = join(ROOT, 'content-sample');
const dir = process.env.CONTENT === 'sample' || !existsSync(REAL) ? SAMPLE : REAL;

const src = join(dir, 'science-of-you.json');
const data = JSON.parse(readFileSync(src, 'utf8'));
if (!Array.isArray(data.cards) || !data.cards.length) throw new Error(`${src}: no cards`);
for (const c of data.cards) for (const k of c.src) if (!data.refs[k]) throw new Error(`${src}: unknown reference ${k}`);
const out = join(ROOT, 'public', 'lab', 'science-of-you', 'cards.json');
copyFileSync(src, out);
console.log(`extracredit: content ${relative(ROOT, dir)}/${dir === SAMPLE ? ' (SAMPLE content, not for deploying)' : ''}; wrote ${relative(ROOT, out)} (${data.cards.length} cards)`);
