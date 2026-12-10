// Parameterised numeric question generators. Pure: randomness comes only from the rng passed in
// (anything with int(n), e.g. createRng(seed) from src/engine/rng.js).
//
// The wording, the lists of compounds and nuclides, and the values to draw from are content: they
// live in content/templates.json (content-sample/templates.json in the public code) and reach the
// browser inside the content bundle. This file only knows the arithmetic for each kind of template.
//
// createTemplates(spec) returns templates whose generate(rng, masses?) gives a question in the
// content schema (docs/architecture.md §7), with id `${templateId}#${variantKey}`. `masses`
// optionally overrides the spec's school Ar values. Text placeholders are written {{name}}, so
// they never clash with the notation's own braces (M_{r}, cm^{3}).

import { molarMass, parseFormula } from '../chem/formula.js';
import { formatNumber } from '../chem/numeric.js';

const pick = (rng, arr) => arr[rng.int(arr.length)];
/** Strip floating-point noise (0.39999999999999997 -> 0.4). */
const clean = (x) => Number(x.toPrecision(12));
/** Display a decimal to n significant figures as plain text (no exponent for school-sized values). */
const sf = (x, n = 3) => formatNumber(x, n);

/** Replace every {{key}} with vars[key]. Unknown keys are left in place so validation can catch them. */
export function fill(text, vars) {
  return String(text ?? '').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

function mr(formula, masses) {
  return Math.round(molarMass(formula, masses) * 10) / 10;
}

function givenFor(formula, masses) {
  const p = parseFormula(formula);
  const given = {};
  for (const el of Object.keys(p.elements)) given[el] = masses[el];
  return given;
}

/** Worked Mr sum, e.g. '40.1 + 12.0 + 3 × 16.0 = 100.1'. */
function mrWorking(formula, masses) {
  const p = parseFormula(formula);
  const terms = Object.entries(p.elements).map(([el, n]) => (n === 1 ? masses[el].toFixed(1) : `${n} × ${masses[el].toFixed(1)}`));
  return `${terms.join(' + ')} = ${mr(formula, masses).toFixed(1)}`;
}

function chargeMarkup(q) {
  if (q === 0) return '';
  const size = Math.abs(q);
  return `^${size === 1 ? '' : size}${q > 0 ? '+' : '-'}`;
}

const noHydrates = (list) => list.filter((x) => !x.formula.includes('·'));

/**
 * The kinds of template. Each returns { variant, answer, vars, fields, textKey? }:
 * `vars` fill the template's text, `fields` are the question fields the arithmetic decides,
 * and `textKey` picks which explanation to use when a kind has more than one.
 */
const KINDS = {
  'relative-formula-mass': {
    run(t, rng, masses) {
      const c = pick(rng, t.list);
      const answer = mr(c.formula, masses);
      return {
        variant: c.formula, answer,
        vars: { name: c.name, formula: c.formula, working: mrWorking(c.formula, masses) },
        fields: { tolerance: { abs: 0.05 }, units: null, given: givenFor(c.formula, masses) },
      };
    },
  },
  'mass-to-moles': {
    run(t, rng, masses) {
      const c = pick(rng, noHydrates(t.list));
      const n = pick(rng, t.values.moles);
      const M = mr(c.formula, masses);
      const massText = sf(n * M, 3);
      const answer = clean(Number(massText) / M);
      return {
        variant: `${c.formula}-${massText}g`, answer,
        vars: { name: c.name, formula: c.formula, mass: massText, working: mrWorking(c.formula, masses), molarMass: M.toFixed(1), answer: sf(answer) },
        fields: { tolerance: { rel: 0.01 }, units: 'mol', sigFigs: { n: 3, mode: 'advise' }, given: givenFor(c.formula, masses) },
      };
    },
  },
  'moles-to-mass': {
    run(t, rng, masses) {
      const c = pick(rng, noHydrates(t.list));
      const n = pick(rng, t.values.moles);
      const nText = sf(n, 3);
      const M = mr(c.formula, masses);
      const answer = clean(n * M);
      return {
        variant: `${c.formula}-${nText}mol`, answer,
        vars: { name: c.name, formula: c.formula, moles: nText, working: mrWorking(c.formula, masses), molarMass: M.toFixed(1), answer: sf(answer) },
        fields: { tolerance: { rel: 0.01 }, units: 'g', sigFigs: { n: 3, mode: 'advise' }, given: givenFor(c.formula, masses) },
      };
    },
  },
  'moles-to-particles': {
    run(t, rng, masses, spec) {
      const sp = pick(rng, t.list);
      const n = pick(rng, t.values.moles);
      const nText = sf(n, 3);
      const answer = clean(n * spec.avogadro);
      return {
        variant: `${sp.formula}-${nText}mol`, answer,
        vars: { name: sp.name, formula: sp.formula, particle: sp.particle, moles: nText, answer: sf(answer) },
        fields: { tolerance: { rel: 0.01 }, units: sp.particle, sigFigs: { n: 3, mode: 'advise' }, given: { 'N_{A}': spec.avogadro } },
      };
    },
  },
  'subatomic': {
    run(t, rng) {
      const nu = pick(rng, t.list);
      const kind = pick(rng, t.values.particles);
      const charge = chargeMarkup(nu.charge);
      const isIon = nu.charge !== 0;
      const counts = { protons: nu.z, neutrons: nu.a - nu.z, electrons: nu.z - nu.charge };
      const answer = counts[kind];
      const size = Math.abs(nu.charge);
      let textKey;
      if (kind !== 'electrons') textKey = kind;
      else if (!isIon) textKey = 'electronsAtom';
      else textKey = nu.charge > 0 ? 'electronsPositiveIon' : 'electronsNegativeIon';
      return {
        variant: `${nu.a}${nu.symbol}${charge}-${kind}`, answer, textKey, ion: isIon,
        vars: {
          particle: kind, nuclide: `[[^{${nu.a}}_{${nu.z}}${nu.symbol}${charge}]]`, z: nu.z, a: nu.a,
          neutrons: nu.a - nu.z, electrons: answer, chargeSize: size,
          charge: `${size === 1 ? '1' : size}${nu.charge > 0 ? '+' : '−'}`, s: size === 1 ? '' : 's',
        },
        fields: { tolerance: { abs: 0 }, units: kind, calculator: false, given: {} },
      };
    },
  },
  'concentration': {
    run(t, rng) {
      const s = pick(rng, t.list);
      const c = pick(rng, t.values.concentrations);
      const v = pick(rng, t.values.volumes);
      const vText = sf(v, 3);
      const dm3 = v / 1000;
      const nText = sf(c * dm3, 3);
      const answer = clean(Number(nText) / dm3);
      return {
        variant: `${s.formula}-${nText}mol-${vText}cm3`, answer,
        vars: { name: s.name, formula: s.formula, moles: nText, volume: vText, volumeDm3: formatNumber(dm3, 3), answer: sf(answer) },
        fields: { tolerance: { rel: 0.01 }, units: 'mol/dm^{3}', sigFigs: { n: 3, mode: 'advise' }, given: {} },
      };
    },
  },
  'percentage-yield': {
    run(t, rng) {
      const p = pick(rng, t.list);
      const theoretical = pick(rng, t.values.theoretical);
      const [lo, hi] = t.values.percentRange;
      const pct = lo + rng.int(hi - lo + 1);
      const actualText = sf((theoretical * pct) / 100, 3);
      const theoText = sf(theoretical, 3);
      const answer = clean((Number(actualText) / theoretical) * 100);
      return {
        variant: `${p.formula}-${actualText}of${theoText}`, answer,
        vars: { name: p.name, formula: p.formula, actual: actualText, theoretical: theoText, answer: sf(answer) },
        fields: { tolerance: { rel: 0.01 }, units: '%', sigFigs: { n: 3, mode: 'advise' }, given: {} },
      };
    },
  },
};

export const TEMPLATE_KINDS = Object.freeze(Object.keys(KINDS));

/**
 * Build the templates described by a spec (the parsed templates.json):
 * { schoolAr, avogadro, lists: { name: [...] }, templates: [{ id, kind, module, topic, objective,
 *   level, list, values, sources, prompt, explanation | explanations, ionWord?, atomWord? }] }.
 * Throws on an unknown kind or list, so a broken spec fails validation and the build.
 */
export function createTemplates(spec) {
  if (!spec || !Array.isArray(spec.templates)) return Object.freeze([]);
  const schoolAr = Object.freeze({ ...(spec.schoolAr || {}) });
  return Object.freeze(spec.templates.map((raw) => {
    const kind = KINDS[raw.kind];
    if (!kind) throw new Error(`template ${raw.id}: unknown kind "${raw.kind}"`);
    const list = spec.lists?.[raw.list];
    if (!Array.isArray(list) || !list.length) throw new Error(`template ${raw.id}: unknown or empty list "${raw.list}"`);
    const t = { ...raw, list, values: raw.values || {} };
    return Object.freeze({
      id: raw.id, kind: raw.kind, module: raw.module, topic: raw.topic, objective: raw.objective, level: raw.level,
      generate(rng, masses = schoolAr) {
        const r = kind.run(t, rng, masses, spec);
        const vars = { ...r.vars };
        if (r.ion !== undefined) vars.what = r.ion ? raw.ionWord : raw.atomWord;
        const explanation = r.textKey ? raw.explanations?.[r.textKey] : raw.explanation;
        return {
          id: `${raw.id}#${r.variant}`,
          v: 1,
          template: raw.id,
          module: raw.module,
          topic: raw.topic,
          objective: raw.objective,
          level: raw.level,
          type: 'numeric',
          calculator: true,
          periodicTable: 'allowed',
          review: 'auto-validated',
          prompt: fill(raw.prompt, vars),
          answer: r.answer,
          ...r.fields,
          explanation: fill(explanation, vars),
          sources: [...(raw.sources || [])],
        };
      },
    });
  }));
}
