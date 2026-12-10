// Build: validate content (fails on any error), then copy the static app into ../extracredit/public/trace-elements/.
// It also runs the extracredit.games site build (../extracredit/scripts/build.js), so one command
// prepares both. Content: content/ when it exists, else content-sample/; CONTENT=sample forces the sample.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './content-dir.js';

const OUT = join(ROOT, '..', 'extracredit', 'public', 'trace-elements');
const SITE_BUILD = join(ROOT, '..', 'extracredit', 'scripts', 'build.js');

execFileSync(process.execPath, [join(ROOT, 'scripts/validate-content.js'), '--quiet'], { stdio: 'inherit' });

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'content'), { recursive: true });
for (const p of ['index.html', 'manifest.webmanifest', 'styles', 'src', 'assets']) {
  if (existsSync(join(ROOT, p))) cpSync(join(ROOT, p), join(OUT, p), { recursive: true });
}
cpSync(join(ROOT, 'build/bundle.json'), join(OUT, 'content/bundle.json'));
console.log(`built ${OUT}`);

if (existsSync(SITE_BUILD)) execFileSync(process.execPath, [SITE_BUILD], { stdio: 'inherit' });
