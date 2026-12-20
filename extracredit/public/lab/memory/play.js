// Memory practice: rough lab version of a daily memory exercise. Study five words, take a break,
// then recall them by picking them out of a grid or writing them down. One exercise per local date.
// Only localStorage is used: today's date, when the words were studied, and the result.
import { BANK } from './words.js?v=2026-12-18';

// Provisional: delayed-recall tasks often use a gap of roughly 20 to 30 minutes (to verify in the
// literature review). Try other gaps with ?delay=<seconds>, for example ?delay=1.
const DEFAULT_DELAY_SECONDS = 20 * 60;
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
// Words that start the same way (baker, bakery) are kept apart, so each word is clearly its own.
const close = (a, b) => a.slice(0, 4) === b.slice(0, 4);

function exercise(dateKey) {
  const r = rng(`memory:${dateKey}`);
  const words = [];
  for (const w of shuffle(BANK, r)) { if (!words.some(x => close(x, w))) words.push(w); if (words.length === COUNT) break; }
  // Other grid words: similar length (within one letter of the studied range), never a studied word.
  const lens = words.map(w => w.length), lo = Math.min(...lens) - 1, hi = Math.max(...lens) + 1;
  const others = [];
  for (const w of shuffle(BANK, r)) {
    if (w.length < lo || w.length > hi || words.some(x => close(x, w)) || others.some(x => close(x, w))) continue;
    others.push(w); if (others.length === GRID - COUNT) break;
  }
  return { date: dateKey, words, grid: shuffle([...words, ...others], r) };
}

// Forgiving typed recall: case, spaces and punctuation at the ends, and simple plurals.
const clean = (s) => s.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
function matches(typed, word) {
  const t = clean(typed);
  if (!t) return false;
  const forms = [t];
  if (t.endsWith('ies')) forms.push(`${t.slice(0, -3)}y`);
  if (t.endsWith('es')) forms.push(t.slice(0, -2));
  if (t.endsWith('s')) forms.push(t.slice(0, -1));
  return forms.includes(word);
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
  screen.replaceChildren(...nodes.filter(n => n != null));
  screen.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}
const list = (items) => items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;

// ---------- screens ----------
function studyScreen(ex) {
  const read = new Set();
  const go = h('button', { class: 'primary', text: 'I’ve got them', disabled: true, onclick: () => {
    state = { date: ex.date, studiedAt: Date.now() };
    save(state);
    route();
  } });
  const buttons = ex.words.map(w => h('button', { 'aria-pressed': 'false', text: w, onclick: (e) => {
    read.add(w); e.currentTarget.setAttribute('aria-pressed', 'true');
    go.disabled = read.size < ex.words.length;
  } }));
  show(
    h('h1', { text: 'Today’s five words' }),
    h('p', { text: 'Read each word, then tap it to mark it as read. Take as long as you like. After a break, you will be asked to recall them.' }),
    h('div', { class: 'study-words', role: 'group', 'aria-label': 'Today’s words' }, buttons),
    go);
}

let timer = null;
function waitScreen(readyAt) {
  // One static line, never a countdown. The time is rounded up to the next whole minute.
  const shown = new Date(Math.ceil(readyAt / 60000) * 60000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  show(
    h('h1', { text: 'Your words are put away.' }),
    h('p', { class: 'ready-at', text: `Your words will be ready at ${shown}.` }),
    h('p', {}, 'Until then, do something else for a while, such as the puzzles at ', h('a', { href: 'https://dailyextra.fun/', text: 'dailyextra.fun' }), '.'),
    h('p', { class: 'muted', text: 'You can close this page and come back later.' }));
  // A single timer opens recall if the page is still open; nothing is redrawn before then.
  clearTimeout(timer);
  timer = setTimeout(route, Math.max(0, readyAt - Date.now()) + 50);
}

function readyScreen(ex) {
  const choice = (title, desc, go) => h('button', { class: 'format', onclick: go }, h('span', { class: 'format-title', text: title }), h('span', { class: 'format-desc', text: desc }));
  show(
    h('h1', { text: 'Your words are ready.' }),
    h('p', { text: 'Choose a way to recall them.' }),
    h('div', { class: 'formats' },
      choice('Pick them out', 'Find your five words among twenty-five.', () => pickScreen(ex)),
      choice('Write them down', 'Type your five words from memory.', () => writeScreen(ex))));
}

function pickScreen(ex) {
  const chosen = new Set();
  const status = h('p', { class: 'muted', 'aria-live': 'polite', text: `0 of ${COUNT} chosen` });
  const check = h('button', { class: 'primary', text: 'Check my words', disabled: true, onclick: () => finish(ex, 'pick', [...chosen]) });
  const buttons = ex.grid.map(w => h('button', { 'aria-pressed': 'false', text: w, onclick: (e) => {
    const b = e.currentTarget;
    if (chosen.has(w)) chosen.delete(w); else chosen.add(w);
    b.setAttribute('aria-pressed', String(chosen.has(w)));
    const full = chosen.size === COUNT;
    for (const o of buttons) if (!chosen.has(o.textContent)) o.disabled = full;
    check.disabled = !full;
    status.textContent = `${chosen.size} of ${COUNT} chosen`;
  } }));
  show(
    h('h1', { text: 'Pick them out' }),
    h('p', { text: 'Choose the five words you studied. Tap a word again to take it back.' }),
    h('div', { class: 'grid', role: 'group', 'aria-label': 'Twenty-five words' }, buttons),
    status, check);
}

function writeScreen(ex) {
  const fields = ex.words.map((_, k) => h('input', { type: 'text', id: `word${k + 1}`, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }));
  const check = h('button', { class: 'primary', text: 'Check my words', onclick: () => finish(ex, 'write', fields.map(f => f.value)) });
  show(
    h('h1', { text: 'Write them down' }),
    h('p', { text: 'Type the five words you studied, in any order.' }),
    h('div', { class: 'write' }, fields.map((f, k) => h('div', { class: 'field' }, h('label', { for: f.id, text: `Word ${k + 1}` }), f))),
    check);
  fields[0].focus();
}

function finish(ex, format, answers) {
  const recalled = format === 'pick'
    ? ex.words.filter(w => answers.includes(w))
    : ex.words.filter(w => answers.some(a => matches(a, w)));
  const extra = format === 'pick' ? answers.filter(a => !ex.words.includes(a)) : [];
  state = { ...state, done: { format, recalled, extra } };
  save(state);
  clearTimeout(timer);
  resultScreen(ex, state.done);
}

function resultScreen(ex, done) {
  show(
    h('h1', { text: `You recalled ${done.recalled.length} of ${COUNT}.` }),
    h('p', { class: 'label', text: 'Your five words' }),
    h('ul', { class: 'result-words' }, ex.words.map(w => {
      const got = done.recalled.includes(w);
      return h('li', { class: got ? 'got' : 'missed' }, h('span', { class: 'w', text: w }), h('span', { class: 'tag', text: got ? 'Recalled' : 'Not recalled' }));
    })),
    done.extra?.length ? h('p', { text: `You also picked ${list(done.extra)}, which ${done.extra.length === 1 ? 'was' : 'were'} not on today’s list.` }) : null,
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
  return Date.now() >= readyAt ? readyScreen(ex) : waitScreen(readyAt);
}
// Coming back to a page left open: check once, without redrawing a screen that hasn't changed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const s = load();
  if (s?.studiedAt && !s.done && screen.querySelector('.ready-at') && Date.now() >= s.studiedAt + delaySeconds * 1000) route();
});

route();
window.memoryLab = { BANK, exercise, matches, today: () => exercise(localDateKey()) };
