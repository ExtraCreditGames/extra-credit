// Browser tests always run on the sample content (content-sample/), so they pass the same way in
// the public code and in the studio repo. Build the site with it before the tests start.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export default function globalSetup() {
  const build = fileURLToPath(new URL('../../scripts/build.js', import.meta.url));
  execFileSync(process.execPath, [build], { stdio: 'inherit', env: { ...process.env, CONTENT: 'sample' } });
}
