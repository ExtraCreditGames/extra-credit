// Validate <content>/levels.json. Usage: node scripts/validate-levels.js [--quiet]   (CONTENT=sample checks content-sample/)
// Every rule is here so a bad level can never reach players. Exits 1 on any error.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentDir } from './content-dir.js';
import { tokenize, tryParse, valueOf, equivalent, isLiteral, lettersOf, substitutionSteps } from '../src/expr.js';

export const TYPES = new Set(['sort', 'match', 'build', 'order', 'compute', 'pattern']);
export const FIGURES = { triangles: (n) => 3 * n, 'squares-row': (n) => 3 * n + 1, 'squares-apart': (n) => 4 * n, 'dots-square': (n) => n * n };

const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const parses = (s) => typeof s === 'string' && tryParse(s).ok;
const multisetIncludes = (big, small) => { const m = new Map(); for (const t of big) m.set(t, (m.get(t) || 0) + 1); return small.every(t => { const k = m.get(t) || 0; m.set(t, k - 1); return k > 0; }); };

export function validateLevel(L, chapters) {
  const e = [];
  const err = (m) => e.push(`${L?.id ?? '?'}: ${m}`);
  if (!/^\d-\d{1,2}$/.test(L.id ?? '')) err('id like "2-3"');
  if (!chapters.some(c => c.id === L.chapter) || !L.id?.startsWith(`${L.chapter}-`)) err('chapter must exist and match the id');
  if (!TYPES.has(L.type)) err(`type: ${[...TYPES].join('|')}`);
  if (!str(L.title, 60)) err('title: 1-60 characters');
  if (!str(L.prompt, 300)) err('prompt: 1-300 characters');
  if (!str(L.hint, 240)) err('hint: 1-240 characters (always free)');
  if (!str(L.explain, 600)) err('explain: 1-600 characters (shown after solving)');
  const checks = (expr, list) => (list || []).forEach(({ env, value }) => {
    const v = valueOf(expr, env);
    if (Math.abs(v - value) > 1e-9) err(`"${expr}" with ${JSON.stringify(env)} gives ${v}, not ${value}`);
  });
  switch (L.type) {
    case 'sort': {
      if (!Array.isArray(L.bins) || L.bins.length < 2 || L.bins.length > 3 || !L.bins.every(b => str(b.id, 20) && str(b.label, 40))) err('bins: 2-3 {id, label}');
      if (!Array.isArray(L.items) || L.items.length < 4 || L.items.length > 8) { err('items: 4-8'); break; }
      for (const it of L.items) {
        if (!str(it.text, 40) || !L.bins?.some(b => b.id === it.bin)) err(`item ${JSON.stringify(it)}: text and a valid bin`);
        if (it.bin === 'litterale' && !(parses(it.text) && isLiteral(it.text))) err(`"${it.text}" is not a literal expression`);
        if (it.bin === 'numerique' && !(parses(it.text) && !isLiteral(it.text))) err(`"${it.text}" is not a numeric expression`);
      }
      if (new Set(L.items.map(i => i.text)).size !== L.items.length) err('items must be distinct');
      for (const b of L.bins || []) if (!L.items.some(i => i.bin === b.id)) err(`bin ${b.id} gets no item`);
      break;
    }
    case 'match': {
      if (!Array.isArray(L.pairs) || L.pairs.length < 2 || L.pairs.length > 4) { err('pairs: 2-4'); break; }
      const all = [...L.pairs.map(p => p.expression), ...(L.extras || [])];
      for (const p of L.pairs) { if (!str(p.situation, 200) || !parses(p.expression)) err(`pair ${JSON.stringify(p)}`); else checks(p.expression, p.checks); }
      for (const x of L.extras || []) if (!parses(x)) err(`extra "${x}" does not parse`);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (equivalent(all[i], all[j])) err(`"${all[i]}" and "${all[j]}" are equivalent: ambiguous`);
      if (!L.pairs.every(p => p.checks?.length)) err('each pair needs at least one check {env, value} proving the expression fits the situation');
      break;
    }
    case 'build':
    case 'pattern': {
      if (!parses(L.answer)) { err('answer must parse'); break; }
      if (!Array.isArray(L.tiles) || L.tiles.length < 3 || L.tiles.length > 12) err('tiles: 3-12');
      else {
        for (const t of L.tiles) { try { if (tokenize(t).length !== 1) err(`tile "${t}" must be one token`); } catch { err(`tile "${t}" invalid`); } }
        if (!multisetIncludes(L.tiles, tokenize(L.answer))) err(`tiles can't spell the answer "${L.answer}"`);
      }
      if (L.type === 'build' && !str(L.situation, 300)) err('build: situation text');
      if (L.type === 'build') { if (!L.checks?.length) err('build: at least one check {env, value}'); checks(L.answer, L.checks); }
      if (L.type === 'pattern') {
        const f = FIGURES[L.figure?.kind];
        if (!f) err(`figure.kind: ${Object.keys(FIGURES).join('|')}`);
        else {
          const letter = lettersOf(L.answer)[0];
          for (const n of [1, 2, 3, 4, 10]) if (valueOf(L.answer, { [letter]: n }) !== f(n)) err(`answer gives ${valueOf(L.answer, { [letter]: n })} for figure ${n}, the figure has ${f(n)}`);
          if (!str(L.figure.unit, 30)) err('figure.unit: what is counted, e.g. "côtés"');
        }
      }
      break;
    }
    case 'order': {
      if (!parses(L.expression) || !L.env) { err('order: expression and env'); break; }
      const steps = substitutionSteps(L.expression, L.env);
      if (steps.length < 3 || steps.length > 6) err(`order: ${steps.length} steps; needs 3-6`);
      for (const l of lettersOf(L.expression)) if (!(l in L.env)) err(`env missing ${l}`);
      break;
    }
    case 'compute': {
      if (!parses(L.expression) || !L.env) { err('compute: expression and env'); break; }
      const v = valueOf(L.expression, L.env);
      if (!Array.isArray(L.choices) || L.choices.length < 3 || L.choices.length > 4) { err('choices: 3-4'); break; }
      const values = L.choices.map(c => c.value);
      if (values.filter(x => x === v).length !== 1) err(`exactly one choice must be ${v}`);
      if (new Set(values).size !== values.length) err('choices must be distinct');
      for (const c of L.choices) if (c.value !== v && !str(c.why, 200)) err(`wrong choice ${c.value} needs a why (the mistake behind it)`);
      for (const l of lettersOf(L.expression)) if (!(l in L.env)) err(`env missing ${l}`);
      break;
    }
  }
  return e;
}

export function loadLevels(path = join(contentDir().dir, 'levels.json')) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  const errors = [];
  if (!Array.isArray(data.chapters) || !data.chapters.length) errors.push('chapters missing');
  for (const c of data.chapters || []) if (!Number.isInteger(c.id) || !str(c.title, 60) || !str(c.story, 400)) errors.push(`chapter ${c.id}: id, title, story`);
  const ids = new Set();
  for (const L of data.levels || []) {
    if (ids.has(L.id)) errors.push(`duplicate id ${L.id}`); ids.add(L.id);
    errors.push(...validateLevel(L, data.chapters || []));
  }
  return { data, errors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { data, errors } = loadLevels();
  for (const m of errors) console.error('ERROR', m);
  if (!process.argv.includes('--quiet') || errors.length) {
    const by = {};
    for (const L of data.levels) by[L.chapter] = (by[L.chapter] || '') + L.type[0];
    for (const [c, t] of Object.entries(by)) console.log(`chapitre ${c}: ${t.length} niveaux (${t})`);
    console.log(`${data.levels.length} levels, ${errors.length} errors`);
  }
  process.exit(errors.length ? 1 : 0);
}
