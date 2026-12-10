// After the browser tests, rebuild with the default content (content/ when it exists), so a sample
// build is never left in ../extracredit/public where a deploy could pick it up.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export default function globalTeardown() {
  const build = fileURLToPath(new URL('../../scripts/build.js', import.meta.url));
  const env = { ...process.env };
  delete env.CONTENT;
  execFileSync(process.execPath, [build], { stdio: 'inherit', env });
}
