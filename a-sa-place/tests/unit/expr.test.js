import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tokenize, parse, valueOf, equivalent, isLiteral, lettersOf, format, substitutionSteps, tryParse } from '../../src/expr.js';
import { loadLevels, validateLevel } from '../../scripts/validate-levels.js';

test('tokens: worksheet notation, plus * - / typed on a keyboard; x is a letter, never "times"', () => {
  assert.deepEqual(tokenize('2 × n² + 4'), ['2', '×', 'n', '²', '+', '4']);
  assert.deepEqual(tokenize('(b+2)*3-x/2'), ['(', 'b', '+', '2', ')', '×', '3', '−', 'x', '÷', '2']);
  assert.deepEqual(tokenize('1,5 × a'), ['1.5', '×', 'a']);
  assert.throws(() => tokenize('n = 3'));
});

test('parse: rejects what the worksheet would not write', () => {
  for (const bad of ['4 n', '× 3', '(2 + n', '2 + ) n', '', 'n n', '3 +']) assert.equal(tryParse(bad).ok, false, bad);
  assert.equal(tryParse('4 × a + b').ok, true);
});

test('values follow the priorities (parentheses, powers, × ÷, + −)', () => {
  assert.equal(valueOf('2 × n² + 4', { n: 3 }), 22);
  assert.equal(valueOf('5 × x + 2', { x: 4 }), 22);
  assert.equal(valueOf('3 + a²', { a: 5 }), 28);
  assert.equal(valueOf('(b + 2) × 3', { b: 4 }), 18);
  assert.equal(valueOf('4 × n + 3', { n: 12 }), 51);
  assert.equal(valueOf('12 − 6 ÷ 3 × 2'), 8);
  assert.equal(valueOf('(2 × 3)²'), 36);
  assert.ok(Number.isNaN(valueOf('n + 1', {})));
  assert.ok(Number.isNaN(valueOf('4 ÷ (n − 2)', { n: 2 })));
});

test('equivalent: same letters and same values everywhere', () => {
  assert.ok(equivalent('4 × n + 3', '3 + n × 4'));
  assert.ok(equivalent('3 × n', 'n + n + n'));
  assert.ok(equivalent('n²', 'n × n'));
  assert.ok(equivalent('(n + 2) × 3', '3 × n + 6'));
  assert.ok(!equivalent('(n + 2) × 3', 'n + 2 × 3'));
  assert.ok(!equivalent('4 × n + 3', '4 × x + 3'), 'different letter');
  assert.ok(!equivalent('2 × n', 'n²'), 'equal at n = 0 and 2 only');
  assert.ok(!equivalent('n + 1', 'n +'));
});

test('literal or numeric, letters, tidy formatting', () => {
  assert.ok(isLiteral('n + 4')); assert.ok(!isLiteral('7 + 4'));
  assert.deepEqual(lettersOf('4 × a + b + a'), ['a', 'b']);
  assert.equal(format('2×n²+4'), '2 × n² + 4');
  assert.equal(format('(b+2)×3'), '(b + 2) × 3');
});

test('substitution steps: the worksheet example, line by line', () => {
  assert.deepEqual(substitutionSteps('2 × n² + 4', { n: 3 }), ['2 × 3² + 4', '2 × 9 + 4', '18 + 4', '22']);
  assert.deepEqual(substitutionSteps('(b + 2) × 3', { b: 4 }), ['(4 + 2) × 3', '6 × 3', '18']);
  assert.deepEqual(substitutionSteps('3 + a²', { a: 5 }), ['3 + 5²', '3 + 25', '28']);
  const s = substitutionSteps('12 ÷ (n − 1) + n × n', { n: 4 });
  assert.equal(s[0], '12 ÷ (4 − 1) + 4 × 4');
  assert.equal(s[s.length - 1], '20');
  for (const line of s) assert.equal(valueOf(line), 20, line);
});

const ch = [{ id: 1, title: 't', story: 's' }];
const base = { id: '1-1', chapter: 1, title: 'T', prompt: 'P', hint: 'H', explain: 'E' };
test('level rules catch broken levels', () => {
  assert.deepEqual(validateLevel({ ...base, type: 'build', situation: 'S', tiles: ['4', '×', 'n', '+', '3'], answer: '4 × n + 3', checks: [{ env: { n: 12 }, value: 51 }] }, ch), []);
  assert.ok(validateLevel({ ...base, type: 'build', situation: 'S', tiles: ['4', '×', 'n', '+', '3'], answer: '4 × n + 3', checks: [{ env: { n: 12 }, value: 50 }] }, ch).length, 'wrong check');
  assert.ok(validateLevel({ ...base, type: 'build', situation: 'S', tiles: ['4', '×', 'n'], answer: '4 × n + 3', checks: [{ env: { n: 1 }, value: 7 }] }, ch).length, 'missing tiles');
  assert.ok(validateLevel({ ...base, type: 'match', pairs: [{ situation: 'a', expression: '3 × n', checks: [{ env: { n: 1 }, value: 3 }] }, { situation: 'b', expression: 'n + n + n', checks: [{ env: { n: 1 }, value: 3 }] }] }, ch).some(e => /equivalent/.test(e)));
  assert.ok(validateLevel({ ...base, type: 'pattern', figure: { kind: 'squares-row', unit: 'allumettes' }, tiles: ['3', '×', 'n'], answer: '3 × n' }, ch).length, 'pattern mismatch');
  assert.ok(validateLevel({ ...base, type: 'compute', expression: 'n + 1', env: { n: 2 }, choices: [{ value: 3 }, { value: 4 }, { value: 5, why: 'x' }] }, ch).some(e => /why/.test(e)));
  assert.ok(validateLevel({ ...base, type: 'sort', bins: [{ id: 'litterale', label: 'L' }, { id: 'numerique', label: 'N' }], items: [{ text: '7 + 4', bin: 'litterale' }, { text: 'n', bin: 'litterale' }, { text: '2', bin: 'numerique' }, { text: '3 × 3', bin: 'numerique' }] }, ch).some(e => /not a literal/.test(e)));
});

// Every level set present is checked: the real content/ (private) when it exists, and the public content-sample/.
for (const dir of ['content', 'content-sample']) {
  const url = new URL(`../../${dir}/levels.json`, import.meta.url);
  test(`${dir}: every level is valid, every chapter has levels, and every level type appears`, { skip: !existsSync(url) && `no ${dir}/` }, () => {
    const { data, errors } = loadLevels(fileURLToPath(url));
    assert.deepEqual(errors, []);
    if (dir === 'content') assert.ok(data.levels.length >= 24, `${data.levels.length} levels`);
    for (const c of data.chapters) assert.ok(data.levels.some(L => L.chapter === c.id), `chapter ${c.id} empty`);
    for (const t of ['sort', 'match', 'build', 'order', 'compute', 'pattern']) assert.ok(data.levels.some(L => L.type === t), `no ${t} level`);
  });
}
