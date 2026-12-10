// The content bundle's version comes from its content, so building the same content gives the same file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const bundlePath = join(ROOT, 'build', 'bundle.json');
const writeBundle = () => {
  execFileSync(process.execPath, [join(ROOT, 'scripts', 'validate-content.js'), '--quiet'], { stdio: 'pipe' });
  return readFileSync(bundlePath, 'utf8');
};

test('bundle version is a content hash, stable across builds', () => {
  const first = writeBundle();
  const second = writeBundle();
  assert.equal(first, second);
  const { version, ...rest } = JSON.parse(first);
  assert.match(version, /^[0-9a-f]{12}$/);
  assert.equal(version, createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 12));
});
