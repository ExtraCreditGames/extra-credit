// Memory practice: rough lab version of a daily memory exercise. Study five words, take a break,
// then recall them one of three ways, chosen once a day: writing them down, writing them with each
// word's category as a hint, or picking them out of a grid. One exercise per local date.
// Only localStorage is used: today's date, when the words were studied, the chosen way, and the result.
import { BANK, CATEGORIES, CATEGORY } from './words.js?v=2026-12-22';

// 15 minutes (Liz, December 22, 2026): within the range delayed-recall tasks use, and about the
// length of two daily puzzles. Try other gaps with ?delay=<seconds>, for example ?delay=1.
const DEFAULT_DELAY_SECONDS = 15 * 60;
const COUNT = 5;      // words per day (provisional)
const GRID = 25;      // words in the pick-them-out grid (5 by 5 on wide screens)
const KEY = 'memorylab.v1';

const delaySeconds = (() => {
  const v = Number(new URLSearchParams(location.search).get('delay'));
  return Number.isInteger(v) && v > 0 && v <= 86400 ? v : DEFAULT_DELAY_SECONDS;
})();

// ---------- the day's words: a seeded pick, the same for everyone on a given local date ----------
const pad = (n) => String(n).padStart(2, '0');
const localDateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function rng(seed) { // FNV-1a hash of the seed string, then mulberry32
  let a = 2166136261;
  for (const ch of seed) { a ^= ch.charCodeAt(0); a = Math.imul(a, 16777619); }
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(list, r) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// Words that start the same way (cabin, cabinet) are kept apart, so each word is clearly its own.
const close = (a, b) => a.slice(0, 4) === b.slice(0, 4);

function exercise(dateKey) {
  const r = rng(`memory:${dateKey}`);
  // Five words from five different categories.
  const words = [];
  for (const w of shuffle(BANK, r)) {
    if (words.some(x => close(x, w) || CATEGORY[x] === CATEGORY[w])) continue;
    words.push(w); if (words.length === COUNT) break;
  }
  // Other grid words: unrelated (never from a studied word's category), similar length (within one
  // letter of the studied range), and never starting like a studied word or each other.
  const cats = new Set(words.map(w => CATEGORY[w]));
  const lens = words.map(w => w.length), lo = Math.min(...lens) - 1, hi = Math.max(...lens) + 1;
  const others = [];
  for (const w of shuffle(BANK, r)) {
    if (cats.has(CATEGORY[w]) || w.length < lo || w.length > hi || words.some(x => close(x, w)) || others.some(x => close(x, w))) continue;
    others.push(w); if (others.length === GRID - COUNT) break;
  }
  // Hints for "With a hint": the five categories in a shuffled order, never the study order.
  let hints = shuffle(words, rng(`memory-hints:${dateKey}`));
  if (hints.every((w, k) => w === words[k])) hints = [...hints.slice(1), hints[0]];
  return { date: dateKey, words, grid: shuffle([...words, ...others], r), hints: hints.map(w => CATEGORY[w]) };
}

// Forgiving typed recall: case, spaces and punctuation at the ends, and simple plurals.
const clean = (s) => s.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
function forms(typed) {
  const t = clean(typed);
  if (!t) return [];
  const f = [t];
  if (t.endsWith('ies')) f.push(`${t.slice(0, -3)}y`);
  if (t.endsWith('es')) f.push(t.slice(0, -2));
  if (t.endsWith('s')) f.push(t.slice(0, -1));
  return f;
}
const matches = (typed, word) => forms(typed).includes(word);

// Edit distance counting one insertion, deletion, substitution, or swap of two neighboring letters as one step.
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const TYPO_MIN_LENGTH = 5; // shorter words must be spelled exactly

// Checks typed answers against the studied words, in any order; each studied word counts once.
// Exact answers (apart from case, spaces, and simple plurals) are matched first. Then an answer one
// letter off counts for a studied word of five letters or more, but only if that word is the single
// closest unmatched studied word, and the answer is not itself another word from the bank.
// Returns the remembered words in study order, and the typos accepted ({ word: what was typed }).
function check(answers, words) {
  const got = new Set(), typos = {};
  const left = [];
  for (const a of answers) {
    const f = forms(a);
    if (!f.length) continue;
    const exact = words.find(w => f.includes(w));
    if (exact) { got.add(exact); continue; } // a repeat of a matched word counts for nothing else
    if (f.some(x => BANK.includes(x))) continue; // a different real word, not a typo
    left.push([a, f]);
  }
  for (const [a, f] of left) {
    const open = words.filter(w => !got.has(w));
    if (!open.length) break;
    const dist = open.map(w => Math.min(...f.map(x => distance(x, w))));
    const best = Math.min(...dist);
    const closest = open.filter((_, k) => dist[k] === best);
    if (best === 1 && closest.length === 1 && closest[0].length >= TYPO_MIN_LENGTH) {
      got.add(closest[0]); typos[closest[0]] = a.trim();
    }
  }
  return { recalled: words.filter(w => got.has(w)), typos };
}

// ---------- saved progress ----------
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } }
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: the exercise still works until the page closes */ } }
let state = null;

// ---------- tiny DOM helpers (text always via textContent) ----------
const $ = (id) => document.getElementById(id);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const screen = $('screen');
function show(...nodes) {
  screen.replaceChildren(...nodes.flat().filter(n => n != null));
  screen.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

// ---------- screens ----------
function studyScreen(ex) {
  const go = h('button', { class: 'primary', text: 'I’ve got them', onclick: () => {
    state = { date: ex.date, studiedAt: Date.now() };
    save(state);
    route();
  } });
  show(
    h('h1', { text: 'Today’s five words' }),
    h('p', { text: 'Take as long as you like. After a break, you will be asked to recall them.' }),
    h('ul', { class: 'study-words', 'aria-label': 'Today’s words' }, ex.words.map(w => h('li', { text: w }))),
    h('p', { class: 'tip', text: 'Try picturing each one.' }),
    go);
}

let timer = null;
function waitScreen(readyAt) {
  // One static line, never a countdown. The time is rounded up to the next whole minute.
  const shown = new Date(Math.ceil(readyAt / 60000) * 60000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  show(
    h('h1', { text: 'Your words are put away.' }),
    h('p', { class: 'ready-at', text: `Your words will be ready at ${shown}.` }),
    h('p', {}, 'Until then, do something else for a while, such as today’s puzzles at ', h('a', { href: 'https://dailyextra.fun/', text: 'dailyextra.fun' }), '.'),
    h('p', { class: 'muted', text: 'You can close this page and come back later.' }));
  // A single timer opens recall if the page is still open; nothing is redrawn before then.
  clearTimeout(timer);
  timer = setTimeout(route, Math.max(0, readyAt - Date.now()) + 50);
}

const FORMATS = {
  write: { title: 'Write them down', desc: 'Type your five words from memory.' },
  hint: { title: 'With a hint', desc: 'Type your five words. Each box shows what kind of thing one of them is.' },
  pick: { title: 'Pick them out', desc: 'Find your five words among twenty-five.' },
};
function formatScreen(ex, format) {
  if (format === 'pick') return pickScreen(ex);
  return typedScreen(ex, format);
}
function readyScreen(ex) {
  // One way a day: once chosen, it is saved, and the other two are not offered again that day.
  const choose = (format) => { state = { ...state, format }; save(state); formatScreen(ex, format); };
  show(
    h('h1', { text: 'Your words are ready.' }),
    h('p', { text: 'Choose one way to recall them. The other two will not be available today.' }),
    h('div', { class: 'formats' }, ['write', 'hint', 'pick'].map(f => h('button', { class: 'format', onclick: () => choose(f) },
      h('span', { class: 'format-title', text: FORMATS[f].title }), h('span', { class: 'format-desc', text: FORMATS[f].desc })))));
}

function pickScreen(ex) {
  const chosen = new Set();
  const status = h('p', { class: 'muted', 'aria-live': 'polite', text: '' });
  const check = h('button', { class: 'primary', text: 'Check my words', disabled: true, onclick: () => finish(ex, 'pick', [...chosen]) });
  const buttons = ex.grid.map(w => h('button', { 'aria-pressed': 'false', text: w, onclick: (e) => {
    const b = e.currentTarget;
    if (chosen.has(w)) chosen.delete(w); else chosen.add(w);
    b.setAttribute('aria-pressed', String(chosen.has(w)));
    const full = chosen.size === COUNT;
    for (const o of buttons) if (!chosen.has(o.textContent)) o.disabled = full;
    check.disabled = !full;
    status.textContent = full ? 'Five words chosen.' : '';
  } }));
  show(
    h('h1', { text: 'Pick them out' }),
    h('p', { text: 'Choose the five words you studied. Tap a word again to take it back.' }),
    h('div', { class: 'grid', role: 'group', 'aria-label': 'Twenty-five words' }, buttons),
    status, check);
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);
function typedScreen(ex, format) {
  const labels = format === 'hint' ? ex.hints.map(cap) : ex.words.map((_, k) => `Word ${k + 1}`);
  const fields = labels.map((_, k) => h('input', { type: 'text', id: `${format}${k + 1}`, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }));
  const go = h('button', { class: 'primary', text: 'Check my words', onclick: () => finish(ex, format, fields.map(f => f.value)) });
  show(
    h('h1', { text: FORMATS[format].title }),
    h('p', { text: format === 'hint'
      ? 'Each box shows what kind of thing one of your words is. Type the five words you studied; any word can go in any box.'
      : 'Type the five words you studied, in any order.' }),
    h('p', { class: 'muted', text: 'Small typos are fine.' }),
    h('div', { class: 'write' }, fields.map((f, k) => h('div', { class: 'field' }, h('label', { for: f.id, text: labels[k] }), f))),
    go);
  fields[0].focus();
}

function finish(ex, format, answers) {
  const { recalled, typos } = format === 'pick' ? { recalled: ex.words.filter(w => answers.includes(w)), typos: {} } : check(answers, ex.words);
  const extra = format === 'pick' ? answers.filter(a => !ex.words.includes(a)) : [];
  state = { ...state, done: { format, recalled, typos, extra } };
  save(state);
  clearTimeout(timer);
  resultScreen(ex, state.done);
}

// The words, each marked Remembered or Missed, with no count. A typo that was accepted is shown
// next to the correct spelling ("elephnat → elephant").
function resultScreen(ex, done) {
  const typos = done.typos || {};
  show(
    h('h1', { text: 'Today’s words' }),
    h('ul', { class: 'result-words' }, ex.words.map(w => {
      const got = done.recalled.includes(w);
      return h('li', { class: got ? 'got' : 'missed' },
        h('span', { class: 'w' }, typos[w] ? [h('span', { class: 'typed', text: typos[w] }), ' → '] : null, w),
        h('span', { class: 'tag', text: got ? 'Remembered' : 'Missed' }));
    })),
    done.extra?.length ? [h('h2', { text: 'Picked but not studied' }), h('ul', { class: 'extra-words' }, done.extra.map(w => h('li', { text: w })))] : null,
    // An exercise begun yesterday and finished after midnight: today's words are already waiting.
    h('p', { class: 'muted', text: ex.date === localDateKey() ? 'New words come at midnight.' : 'Today’s new words are ready the next time you open this page.' }));
}

// ---------- which screen ----------
function route() {
  clearTimeout(timer);
  const today = localDateKey();
  state = load();
  // An exercise studied yesterday (say, just before midnight) can still be finished; anything older is dropped.
  const yesterday = localDateKey(new Date(Date.now() - 86400000));
  if (state && !(state.date === today || (state.date === yesterday && !state.done))) state = null;
  if (!state?.studiedAt) return studyScreen(exercise(today));
  const ex = exercise(state.date);
  if (state.done) return resultScreen(ex, state.done);
  const readyAt = state.studiedAt + delaySeconds * 1000;
  if (Date.now() < readyAt) return waitScreen(readyAt);
  // A way already chosen today opens straight away; the others are not offered again.
  return FORMATS[state.format] ? formatScreen(ex, state.format) : readyScreen(ex);
}
// Coming back to a page left open: check once, without redrawing a screen that hasn't changed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const s = load();
  if (s?.studiedAt && !s.done && screen.querySelector('.ready-at') && Date.now() >= s.studiedAt + delaySeconds * 1000) route();
});

route();
window.memoryLab = { BANK, CATEGORIES, CATEGORY, DEFAULT_DELAY_SECONDS, exercise, matches, check, today: () => exercise(localDateKey()) };
