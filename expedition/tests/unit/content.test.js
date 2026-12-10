import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { loadAll, validateQuestion } from '../../scripts/validate-questions.js';
import { parseLevel, move, isWon } from '../../src/engine/puzzle.js';
import { solve } from '../../src/engine/solver.js';
import { contentDir, ROOT } from '../../scripts/content-dir.js';

// Uses the same content as the build: content/ (real, private) when present, else content-sample/.
// The level checks run on every level set present (real and sample). Checks of the real bank itself
// live in a private test file next to the real content.
const content = contentDir();
const levelSets = [...new Set([content.dir, join(ROOT, 'content-sample')])]
  .filter(d => existsSync(join(d, 'levels.json')))
  .map(d => ({ name: basename(d), levels: JSON.parse(readFileSync(join(d, 'levels.json'), 'utf8')).levels }));

test('question bank: no validation errors, every chapter has questions', () => {
  const { questions, errors } = loadAll();
  assert.deepEqual(errors, []);
  for (let c = 1; c <= 7; c++) assert.ok(questions.some(q => q.chapter === c), `chapter ${c}`);
});

test('sample bank: every type and every figure kind appears (the browser tests need them)', () => {
  const { questions, errors } = loadAll(join(ROOT, 'content-sample', 'questions'));
  assert.deepEqual(errors, []);
  for (const t of ['qcm', 'vf', 'ordre', 'raisonnement']) assert.ok(questions.some(q => q.type === t), `no ${t}`);
  for (const k of ['line', 'bar', 'table', 'doc']) assert.ok(questions.some(q => q.figure?.kind === k), `no ${k} figure`);
});

test('question bank: correct answers are spread across positions', () => {
  const { questions } = loadAll();
  const pos = [0, 0, 0, 0];
  for (const q of questions) if (Number.isInteger(q.answer)) pos[q.answer]++;
  const total = pos.reduce((a, b) => a + b);
  for (const n of pos) assert.ok(n / total > 0.15, `positions ${pos}`);
});

test('validator rejects malformed questions', () => {
  const ok = { id: 'c1-999', chapter: 1, level: 1, type: 'qcm', skill: 'connaissance', prompt: 'P ?', choices: ['a', 'b', 'c', 'd'], answer: 0, explanation: 'E.' };
  assert.deepEqual(validateQuestion(ok, 't'), []);
  assert.ok(validateQuestion({ ...ok, id: 'c2-999' }, 't').length);
  assert.ok(validateQuestion({ ...ok, choices: ['a', 'a', 'c', 'd'] }, 't').length);
  assert.ok(validateQuestion({ ...ok, answer: 4 }, 't').length);
  assert.ok(validateQuestion({ ...ok, type: 'raisonnement' }, 't').some(e => /vois/.test(e)));
  assert.ok(validateQuestion({ ...ok, type: 'ordre', steps: ['a', 'b'] }, 't').length);
  assert.ok(validateQuestion({ ...ok, choices: ['a', 'b', 'c', 'Toutes les réponses'] }, 't').length);
  assert.ok(validateQuestion({ ...ok, figure: { kind: 'line', title: 't', x: { label: 'x' }, y: { label: 'y' }, points: [[0, 1]] } }, 't').length);
});

for (const { name, levels } of levelSets) {
  test(`${name} levels: 49 rooms (journey 1-6, open region 7), 7 per region in order, all distinct`, () => {
    assert.equal(levels.length, 49);
    for (let r = 1; r <= 7; r++) assert.equal(levels.filter(l => l.region === r).length, 7);
    levels.forEach((l, i) => { assert.equal(l.region, Math.floor(i / 7) + 1, `room ${i} region`); assert.equal(l.index, i % 7, `room ${i} index`); });
    assert.equal(new Set(levels.map(l => l.rows.join('/'))).size, 49);
  });

  test(`${name} levels: the open region starts easy and gets harder`, () => {
    const r7 = levels.filter(l => l.region === 7).map(l => l.par.pushes);
    assert.ok(r7[0] <= 6, `first room ${r7[0]} pushes`);
    for (let k = 1; k < r7.length; k++) assert.ok(r7[k] >= r7[k - 1], `room ${k + 1}`);
  });

  test(`${name} levels: every room is solvable and its par replays to a win`, () => {
    for (const [i, l] of levels.entries()) {
      const { board, state } = parseLevel(l.rows);
      const sol = solve(board, state);
      assert.ok(sol && !sol.unknown, `room ${i} unsolvable`);
      assert.equal(sol.pushes, l.par.pushes, `room ${i} pushes`);
      assert.equal(sol.moves.length, l.par.moves, `room ${i} par moves`);
      let s = state; for (const d of sol.moves) s = move(board, s, d);
      assert.ok(isWon(board, s), `room ${i} replay`);
    }
  });

  test(`${name} levels: difficulty never drops sharply from one region to the next`, () => {
    const avg = (r) => { const ls = levels.filter(l => l.region === r); return ls.reduce((a, l) => a + l.par.pushes, 0) / ls.length; };
    for (let r = 2; r <= 6; r++) assert.ok(avg(r) >= avg(r - 1) - 0.5, `region ${r}`);
  });
}
