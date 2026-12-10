// Which content the build and checks use. CONTENT=sample forces content-sample/ (the public sample);
// otherwise content/ (the real, private content) if it exists, else content-sample/.
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function contentDir() {
  const real = join(ROOT, 'content');
  if (process.env.CONTENT !== 'sample' && existsSync(real)) return { dir: real, name: 'content', sample: false };
  return { dir: join(ROOT, 'content-sample'), name: 'content-sample', sample: true };
}
