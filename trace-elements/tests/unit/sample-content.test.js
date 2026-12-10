// The public sample bank (content-sample/) must pass the same validation as the real one, and
// cover everything the browser tests reach: every question type, every MVP module, and notebooks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAll } from '../../scripts/validate-content.js';
import { SAMPLE_DIR } from '../../scripts/content-dir.js';

const r = validateAll({ dir: SAMPLE_DIR });

test('the sample bank passes validation with no warnings', () => {
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('the sample bank covers every question type, module, and notebook chapter', () => {
  const types = new Set(r.questions.map(({ q }) => q.type));
  for (const t of ['mc', 'multi', 'tf', 'numeric', 'balance', 'order']) assert.ok(types.has(t), t);
  for (const m of r.modules.filter(m => m.mvp)) {
    assert.ok(r.questions.some(({ q }) => q.module === m.id), `${m.id} has no questions`);
    assert.ok(r.notebook[m.id], `${m.id} has no notebook chapter`);
  }
  assert.ok(r.elements.elements.some(e => e.symbol === 'Na'));
});

test('sample items are marked as sample ids', () => {
  for (const { q } of r.questions) assert.match(q.id, /^[a-z]+-s\d+$/, q.id);
});
