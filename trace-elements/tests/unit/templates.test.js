// The template code is tested on the sample templates (always present) and, in the studio repo,
// on the real ones too. Answers are recomputed from each variant's id, which the code (not the
// wording) decides, so these tests hold for any wording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createTemplates, fill, TEMPLATE_KINDS } from '../../src/learning/templates.js';
import { createRng } from '../../src/engine/rng.js';
import { parseFormula } from '../../src/chem/formula.js';
import { checkAnswer } from '../../src/learning/check.js';
import { formatNumber } from '../../src/chem/numeric.js';

const readJson = (url) => JSON.parse(readFileSync(url, 'utf8'));
const DIRS = [new URL('../../content-sample/', import.meta.url), new URL('../../content/', import.meta.url)]
  .filter((d) => existsSync(new URL('templates.json', d)));

/** Accepted school Ar values (1 d.p., as printed on school data sheets). */
const ACCEPTED_AR = { H: 1.0, He: 4.0, Li: 6.9, C: 12.0, N: 14.0, O: 16.0, F: 19.0, Ne: 20.2, Na: 23.0, Mg: 24.3, Al: 27.0, S: 32.1, Cl: 35.5, K: 39.1, Ca: 40.1, Fe: 55.8, Cu: 63.5, Zn: 65.4 };

/** Independent Mr: sum the given masses (no parser reuse for the arithmetic beyond atom counts). */
function independentMr(formula, ar) {
  const p = parseFormula(formula);
  let total = 0;
  for (const [el, n] of Object.entries(p.elements)) total += ar[el] * n;
  return Math.round(total * 10) / 10;
}

test('fill replaces {{name}} placeholders and leaves notation braces alone', () => {
  assert.equal(fill('M_{r} of {{name}} in cm^{3}', { name: 'water' }), 'M_{r} of water in cm^{3}');
  assert.equal(fill('{{missing}}', {}), '{{missing}}');
});

test('a spec with an unknown kind or list is rejected', () => {
  assert.throws(() => createTemplates({ lists: { a: [{}] }, templates: [{ id: 'x', kind: 'nope', list: 'a' }] }), /unknown kind/);
  assert.throws(() => createTemplates({ lists: {}, templates: [{ id: 'x', kind: 'subatomic', list: 'a' }] }), /list/);
  assert.deepEqual(createTemplates(undefined), []);
});

for (const dir of DIRS) {
  const label = dir.pathname.split('/').filter(Boolean).pop();
  const spec = readJson(new URL('templates.json', dir));
  const TEMPLATES = createTemplates(spec);
  const REF_IDS = new Set(readJson(new URL('references.json', dir)).references.map((r) => r.id));
  const byKind = (kind) => TEMPLATES.filter((t) => t.kind === kind);
  const samples = (t, count = 60, seed = 1) => { const rng = createRng(seed); return Array.from({ length: count }, () => t.generate(rng)); };
  const variant = (q) => q.id.split('#')[1];

  test(`${label}: school Ar values and lists`, () => {
    for (const [el, v] of Object.entries(spec.schoolAr)) assert.equal(v, ACCEPTED_AR[el], `Ar of ${el}`);
    assert.equal(spec.avogadro, 6.022e23);
    for (const c of spec.lists.compounds) {
      const p = parseFormula(c.formula);
      assert.ok(p.ok, c.formula);
      for (const el of Object.keys(p.elements)) assert.ok(el in spec.schoolAr, `${c.formula} uses ${el}`);
    }
    for (const n of spec.lists.nuclides) assert.ok(n.a >= n.z && n.z > 0);
  });

  test(`${label}: every kind has a template with metadata`, () => {
    for (const kind of TEMPLATE_KINDS) assert.ok(byKind(kind).length, `${label} has no ${kind} template`);
    for (const t of TEMPLATES) {
      for (const k of ['id', 'module', 'topic', 'objective']) assert.equal(typeof t[k], 'string');
      assert.ok([1, 2, 3, 4].includes(t.level));
      assert.equal(typeof t.generate, 'function');
    }
  });

  test(`${label}: every generated question follows the schema`, () => {
    for (const t of TEMPLATES) {
      for (const q of samples(t)) {
        assert.ok(q.id.startsWith(`${t.id}#`), q.id);
        assert.equal(q.type, 'numeric');
        assert.equal(q.review, 'auto-validated');
        assert.equal(q.v, 1);
        assert.equal(q.module, t.module);
        assert.equal(q.objective, t.objective);
        assert.equal(typeof q.prompt, 'string');
        assert.equal(typeof q.explanation, 'string');
        assert.ok(q.explanation.length > 20);
        assert.doesNotMatch(q.prompt + q.explanation, /\{\{\w*\}\}/, q.id);
        assert.ok(Number.isFinite(q.answer));
        assert.ok(q.answer > 0);
        assert.ok(q.tolerance && (typeof q.tolerance.rel === 'number' || typeof q.tolerance.abs === 'number'));
        assert.ok(q.units === null || typeof q.units === 'string');
        assert.equal(typeof q.given, 'object');
        assert.ok(Array.isArray(q.sources) && q.sources.length >= 1);
        for (const s of q.sources) assert.ok(REF_IDS.has(s), `unknown source ${s}`);
        if (q.sigFigs) assert.ok(['advise', 'require'].includes(q.sigFigs.mode));
        // The worked answer (in the explanation's style) is accepted by the checker.
        const typed = q.sigFigs ? formatNumber(q.answer, q.sigFigs.n).replace(/\{|\}/g, '') : String(q.answer);
        const res = checkAnswer(q, typed);
        assert.equal(res.correct, true, `${q.id}: ${typed} -> ${res.feedback.join(' ')}`);
        assert.deepEqual(res.feedback, ['Correct.'], q.id);
      }
    }
  });

  test(`${label}: determinism: same seed -> same questions; ids identify variants`, () => {
    for (const t of TEMPLATES) {
      assert.deepEqual(samples(t, 20, 42), samples(t, 20, 42), t.id);
      const seen = new Map();
      for (const q of samples(t, 80, 7)) {
        if (seen.has(q.id)) assert.deepEqual(q, seen.get(q.id), `id ${q.id} reused for a different question`);
        seen.set(q.id, q);
      }
      assert.ok(seen.size >= 5, `${t.id} has variety`);
    }
  });

  test(`${label}: relative formula mass: answers recomputed, Ar values given`, () => {
    for (const t of byKind('relative-formula-mass')) {
      for (const q of samples(t, 80)) {
        const formula = variant(q);
        const p = parseFormula(formula);
        assert.deepEqual(Object.keys(q.given).sort(), Object.keys(p.elements).sort());
        for (const [el, v] of Object.entries(q.given)) assert.equal(v, ACCEPTED_AR[el]);
        assert.equal(q.answer, independentMr(formula, ACCEPTED_AR));
        assert.ok(q.prompt.includes(`[[${formula}]]`));
        assert.ok(q.tolerance.abs <= 0.05); // answers are exact to 0.1
        assert.equal(checkAnswer(q, (q.answer + 0.1).toFixed(1)).correct, false);
      }
      // spot check against hand calculation
      const list = spec.lists[spec.templates.find((x) => x.id === t.id).list];
      const i = list.findIndex((c) => c.formula === 'CaCO3');
      if (i >= 0) assert.equal(t.generate({ int: (n) => i % n }).answer, 100.1);
    }
  });

  test(`${label}: mass -> moles and moles -> mass: answers recomputed`, () => {
    for (const t of byKind('mass-to-moles')) {
      for (const q of samples(t, 60)) {
        const [, formula, mass] = /^(.+)-([\d.]+)g$/.exec(variant(q));
        const M = independentMr(formula, q.given);
        assert.ok(Math.abs(q.answer - Number(mass) / M) < 1e-9, q.id);
        assert.ok(q.answer >= 0.01 && q.answer <= 5, q.id);
        assert.equal(q.units, 'mol');
        assert.ok(!formula.includes('·'), 'hydrates are left out of mass calculations');
        // stated mass has at most 3 s.f. of precision, so a 1% tolerance is fair
        assert.ok(q.tolerance.rel >= 0.005 && q.tolerance.rel <= 0.02);
      }
    }
    for (const t of byKind('moles-to-mass')) {
      for (const q of samples(t, 60)) {
        const [, formula, n] = /^(.+)-([\d.]+)mol$/.exec(variant(q));
        const M = independentMr(formula, q.given);
        assert.ok(Math.abs(q.answer - Number(n) * M) < 1e-9, q.id);
        assert.equal(q.units, 'g');
      }
    }
  });

  test(`${label}: moles -> particles uses the given Avogadro constant`, () => {
    for (const t of byKind('moles-to-particles')) {
      for (const q of samples(t, 40)) {
        assert.equal(q.given['N_{A}'], 6.022e23);
        const n = Number(/-([\d.]+)mol$/.exec(variant(q))[1]);
        assert.ok(Math.abs(q.answer / (n * 6.022e23) - 1) < 1e-12);
        assert.ok(['molecules', 'atoms'].includes(q.units));
        assert.equal(checkAnswer(q, `${(q.answer / 1e23).toFixed(2)} × 10^23`).correct, true);
      }
    }
  });

  test(`${label}: protons / neutrons / electrons`, () => {
    for (const t of byKind('subatomic')) {
      for (const q of samples(t, 80)) {
        const [, a, symbol, chargeText, kind] = /^(\d+)([A-Z][a-z]?)(\^\d*[+-])?-(\w+)$/.exec(variant(q));
        const nu = spec.lists.nuclides.find((x) => x.symbol === symbol);
        const charge = chargeText ? (Number(chargeText.slice(1, -1)) || 1) * (chargeText.endsWith('-') ? -1 : 1) : 0;
        assert.ok(spec.lists.nuclides.some((x) => x.symbol === symbol && x.a === Number(a) && x.charge === charge), q.id);
        const z = nu.z;
        const expected = { protons: z, neutrons: Number(a) - z, electrons: z - charge }[kind];
        assert.equal(q.answer, expected, q.id);
        assert.ok(Number.isInteger(q.answer));
        assert.deepEqual(q.tolerance, { abs: 0 });
        assert.equal(q.units, kind);
        assert.ok(q.prompt.includes(`[[^{${a}}_{${z}}${symbol}${chargeText ?? ''}]]`), q.prompt);
      }
    }
  });

  test(`${label}: concentration: cm^3 converted to dm^3, realistic values`, () => {
    for (const t of byKind('concentration')) {
      for (const q of samples(t, 60)) {
        const [, n, v] = /-([\d.]+)mol-([\d.]+)cm3$/.exec(variant(q)).map(Number);
        assert.ok(Math.abs(q.answer - n / (v / 1000)) < 1e-9, q.id);
        assert.ok(q.answer > 0 && q.answer <= 2.0 + 1e-9, `${q.id} concentration ${q.answer}`);
        assert.equal(q.units, 'mol/dm^{3}');
        // forgetting to convert cm^3 is caught with a power-of-ten hint
        const wrong = checkAnswer(q, String(n / v));
        assert.equal(wrong.correct, false);
        assert.ok(wrong.feedback.some((f) => /power of ten/.test(f)));
      }
    }
  });

  test(`${label}: percentage yield`, () => {
    for (const t of byKind('percentage-yield')) {
      for (const q of samples(t, 60)) {
        const [, actual, expected] = /-([\d.]+)of([\d.]+)$/.exec(variant(q)).map(Number);
        assert.ok(actual < expected);
        assert.ok(Math.abs(q.answer - (actual / expected) * 100) < 1e-9);
        assert.ok(q.answer >= 50 && q.answer <= 100);
        assert.equal(q.units, '%');
      }
    }
  });
}

test('templates do not use Math.random or Date', () => {
  const src = readFileSync(new URL('../../src/learning/templates.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|Date\.now|new Date/.test(src));
});
