// The Science of You: rough playable version. One round of cards: real studies where you call
// the result (slider or pick one) mixed with quick myth-or-fact cards. Nothing is stored or sent.

// The cards and references are content: they load from cards.json, which the site build
// (extracredit/scripts/build.js) copies from the private content (or the public sample).
// References are APA 7th; each is [plain text, italic part, plain text].
let REFS = {};
let CARDS = [];
let PACKS = []; // [{ id, title }], in order; each card names its pack
let deck = [];  // the cards of the pack being played
let pack = null;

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
const announce = (t) => { const l = $('live'); l.textContent = ''; setTimeout(() => { l.textContent = t; }, 30); };
const doiLink = (ref, text) => h('a', { href: `https://doi.org/${ref.doi}`, text });
const cite = (keys) => h('p', { class: 'src' }, 'Source: ', ...keys.flatMap((k, i) => [i ? '; ' : '', REFS[k].doi ? doiLink(REFS[k], REFS[k].cite) : REFS[k].cite]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let i = 0;
const screen = $('screen');
function show(...nodes) {
  screen.replaceChildren(...nodes.filter(n => n != null)); // replaceChildren would print null as text
  screen.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
}
const setStep = (t) => { $('step').textContent = t; };
const nextButton = () => h('button', { class: 'primary', text: i === deck.length - 1 ? 'See the round' : 'Next card', onclick: () => { i++; render(); } });

// ---------- screens ----------
function intro() {
  setStep('');
  show(
    h('h1', { text: 'The Science of You' }),
    h('p', { class: 'muted', text: 'Guess what real studies found.' }),
    h('div', { class: 'packs' }, offered().map(p =>
      h('button', { class: 'pack', onclick: () => start(p) }, h('span', { class: 'pack-title', text: p.title }), p.hook ? h('span', { class: 'pack-hook', text: p.hook }) : null))));
}
const cardsIn = (p) => CARDS.filter(c => c.pack === p.id);
// A teacher can link to one pack with ?pack=<id>; an unknown id shows them all.
function offered() {
  const want = new URLSearchParams(location.search).get('pack');
  const one = PACKS.filter(p => p.id === want);
  return one.length ? one : PACKS;
}
function start(p) { pack = p; deck = cardsIn(p); i = 0; render(); }

function render() {
  if (i >= deck.length) return end();
  const c = deck[i];
  setStep(`${i + 1} of ${deck.length}`);
  ({ slider, choice: pick, myth })[c.kind](c);
}

const head = (c) => [h('span', { class: 'chip', text: c.topic })];
// A figure stays in view above the question (some questions need it); the full experiment is folded.
const figure = (c) => (c.figure && FIGURES[c.figure.type] ? h('div', { class: 'exp' }, FIGURES[c.figure.type](c.figure)) : null);
// One "Tell me more" fold per card: before answering it holds how the study was done; after answering
// it moves under the takeaway and adds the explanation and the source.
const more = (...kids) => h('details', { class: 'more' }, h('summary', { text: 'Tell me more' }), ...kids);
const setupParas = (c) => (c.setup ?? []).map(t => h('p', { text: t }));
const howTested = (c) => more(...setupParas(c));
// After answering: the result, the one-line takeaway, and "Tell me more".
function ending(c, result, spoken) {
  screen.querySelector(':scope > details.more')?.remove();
  const node = h('div', { class: 'reveal', tabindex: '-1' }, ...result, h('p', { class: 'takeaway', text: c.learned }),
    more(...setupParas(c), h('p', { text: c.explain }), cite(c.src)), nextButton());
  announce(`${spoken} ${c.learned}`);
  // The button just used is removed or disabled, so keep keyboard and screen-reader focus on the result.
  queueMicrotask(() => node.focus({ preventScroll: true }));
  return node;
}

// Drawings for studies that are hard to picture from words alone.
const svg = (tag, attrs = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const FIGURES = {
  // Line-matching cards: one line on the left, labelled lines on the right. Lengths, labels, and
  // wording come from the card: { type: 'lines', label, caption, left, right: [[label, length], ...] }.
  lines(f) {
    const s = svg('svg', { viewBox: '0 0 300 150', role: 'img', class: 'fig', 'aria-label': f.label });
    const card = (x) => s.append(svg('rect', { x, y: 6, width: 132, height: 120, rx: 6, class: 'fig-card' }));
    const line = (x, len) => s.append(svg('line', { x1: x, y1: 108, x2: x, y2: 108 - len, class: 'fig-line' }));
    const label = (x, t) => { const e = svg('text', { x, y: 144, 'text-anchor': 'middle', class: 'fig-label' }); e.textContent = t; s.append(e); };
    card(6); card(162);
    line(72, f.left);
    f.right.forEach(([t, len], k) => { const x = 192 + 36 * k; line(x, len); label(x, t); });
    return h('figure', { class: 'figure' }, s, f.caption ? h('figcaption', { text: f.caption }) : null);
  },
};

function slider(c) {
  const out = h('p', { class: 'guess', 'aria-hidden': 'true', text: '50%' });
  const range = h('input', { type: 'range', min: 0, max: 100, step: 1, value: 50, id: 'guess', 'aria-label': 'Your call, in percent' });
  const paint = () => { out.textContent = `${range.value}%`; range.style.setProperty('--p', `${range.value}%`); range.setAttribute('aria-valuetext', `${range.value}%`); };
  range.addEventListener('input', paint); paint();
  const call = h('button', { class: 'primary', text: 'Check my guess' });
  const box = h('div');
  call.onclick = () => {
    const g = +range.value; range.disabled = true; call.remove();
    const rows = [];
    if (c.usual != null) rows.push([c.usualLabel, c.usualText, c.usual, 'var(--usual)']);
    rows.push(['Your call', `${g}%`, g, 'var(--accent)'], ['What the study found', c.actualText, c.actual, 'var(--game)']);
    const bars = rows.map(([lab, val, w, col]) => { const i_ = h('i', { style: `background:${col}` }); return { el: h('div', { class: 'row' }, h('div', { class: 'lab' }, h('span', { text: lab }), h('span', { text: val })), h('div', { class: 'b' }, i_)), bar: i_, w }; });
    // Just the guess and the answer side by side; no verdict on how close the guess was.
    box.replaceChildren(ending(c, [h('p', { class: 'label', text: 'The result' }), h('div', { class: 'rows' }, bars.map(b => b.el))],
      `Your call: ${g}%. The study found ${c.actualText}.`));
    requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach(b => { b.bar.style.width = `${b.w}%`; })));
  };
  show(...head(c), figure(c), h('p', { class: 'ask', text: c.q }), out, h('label', { class: 'sr-only', for: 'guess', text: 'Your call, in percent' }), range,
    h('div', { class: 'ticks', 'aria-hidden': 'true' }, h('span', { text: 'None' }), h('span', { text: 'Half' }), h('span', { text: 'All' })), call, howTested(c), box);
}

function pick(c) {
  const box = h('div');
  const buttons = c.options.map((t, j) => h('button', { text: t, onclick: () => answer(j) }));
  function answer(j) {
    const ok = j === c.answer;
    buttons.forEach((b, k) => { b.disabled = true; if (k === c.answer) { b.classList.add('right'); b.append(h('span', { class: 'tag', text: '✓ Answer' })); } else if (k === j) b.classList.add('wrong'); });
    const verdict = ok ? 'Correct.' : 'Not quite.';
    box.replaceChildren(ending(c, [h('p', { class: `verdict ${ok ? 'ok' : 'no'}`, text: verdict })], verdict));
  }
  show(...head(c), figure(c), h('p', { class: 'ask', text: c.q }), h('div', { class: 'options' }, buttons), howTested(c), box);
}

function myth(c) {
  const box = h('div');
  const top = h('div', { class: 'card top' }, h('span', { class: 'chip', text: c.topic }), h('p', { class: 'claim', text: c.claim }), h('p', { class: 'label', text: 'Swipe left for myth, right for fact' }));
  const mythB = h('button', { text: '← Myth', onclick: () => answer(false) });
  const factB = h('button', { text: 'Fact →', onclick: () => answer(true) });
  let done = false;
  function answer(said) {
    if (done) return; done = true;
    const ok = said === c.fact;
    [mythB, factB].forEach(b => { b.disabled = true; });
    (c.fact ? factB : mythB).classList.add('right');
    if (!ok) (said ? factB : mythB).classList.add('wrong');
    top.style.transform = `translateX(${said ? 24 : -24}px) rotate(${said ? 3 : -3}deg)`;
    const verdict = `${ok ? 'Correct.' : 'Not quite.'} It’s a ${c.fact ? 'fact' : 'myth'}.`;
    box.replaceChildren(ending(c, [h('p', { class: `verdict ${ok ? 'ok' : 'no'}`, text: verdict })], verdict));
    document.removeEventListener('keydown', keys);
  }
  // swipe: drag the top card left or right
  let x0 = null;
  top.addEventListener('pointerdown', (e) => { if (done) return; x0 = e.clientX; top.setPointerCapture(e.pointerId); top.classList.add('dragging'); });
  top.addEventListener('pointermove', (e) => { if (x0 == null) return; const dx = e.clientX - x0; top.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; });
  const release = (e) => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; top.classList.remove('dragging'); if (Math.abs(dx) > 70) answer(dx > 0); else top.style.transform = ''; };
  top.addEventListener('pointerup', release); top.addEventListener('pointercancel', release);
  const keys = (e) => { if (e.key === 'ArrowLeft') answer(false); if (e.key === 'ArrowRight') answer(true); };
  document.addEventListener('keydown', keys);
  show(h('p', { class: 'label', text: 'Myth or fact?' }), h('div', { class: 'deck' }, h('div', { class: 'card b2' }), h('div', { class: 'card b1' }), top), h('div', { class: 'two' }, mythB, factB), box);
}

// With two packs, offer the other one; with more, go back to the choice.
function otherPack() {
  if (PACKS.length < 2) return [];
  if (PACKS.length === 2) { const o = PACKS.find(p => p !== pack); return [h('button', { class: 'primary', text: 'Play the other pack', onclick: () => start(o) })]; }
  return [h('button', { class: 'primary', text: 'Choose another pack', onclick: intro })];
}

function end() {
  setStep('Done');
  const used = [...new Set(deck.flatMap(c => c.src))].sort((a, b) => REFS[a].r.join('').replace(/& /g, '').localeCompare(REFS[b].r.join('').replace(/& /g, '')));
  show(
    h('h1', { text: 'That’s the round.' }),
    h('p', { class: 'muted', text: 'What the research found:' }),
    h('ol', { class: 'learned' }, deck.map((c, k) => h('li', {}, h('span', { class: 'n', text: String(k + 1) }), h('span', { text: c.learned })))),
    h('h2', { text: 'The Research' }),
    h('ul', { class: 'refs' }, used.map(k => { const r = REFS[k]; return h('li', {}, r.r[0], h('i', { text: r.r[1] }), r.r[2], r.doi ? ' ' : '', r.doi ? doiLink(r, `https://doi.org/${r.doi}`) : ''); })),
    h('div', { class: 'end-actions' }, ...otherPack(), h('button', { class: PACKS.length > 1 ? null : 'primary', text: 'Play again', onclick: () => start(pack) })));
  announce('That’s the round.');
}


try {
  const res = await fetch('cards.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`cards ${res.status}`);
  ({ refs: REFS, cards: CARDS, packs: PACKS = [] } = await res.json());
  // Content without packs plays as a single pack.
  if (!PACKS.length) { PACKS = [{ id: 'all', title: 'Start' }]; CARDS.forEach(c => { c.pack = 'all'; }); }
  intro();
} catch (err) {
  console.error(err);
  show(h('p', { text: 'The cards could not be loaded. Please try again later.' }));
}
window.scienceOfYou = { get CARDS() { return CARDS; }, get REFS() { return REFS; }, get PACKS() { return PACKS; } };
