// Which content a build uses. CONTENT=sample forces content-sample/ (the public sample bank);
// otherwise content/ (the real, private bank) when it exists, else content-sample/.
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const REAL_DIR = join(ROOT, 'content');
export const SAMPLE_DIR = join(ROOT, 'content-sample');

export function contentDir(env = process.env) {
  if (env.CONTENT === 'sample') return SAMPLE_DIR;
  return existsSync(REAL_DIR) ? REAL_DIR : SAMPLE_DIR;
}

export const isSample = (dir) => dir === SAMPLE_DIR;
