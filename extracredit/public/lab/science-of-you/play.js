// The Science of You: rough playable version. One round of cards: real studies where you call
// the result (slider or pick one) mixed with quick myth-or-fact cards. Nothing is stored or sent.

// The cards and references are content: they load from cards.json, which the site build
// (extracredit/scripts/build.js) copies from the private content (or the public sample).
// References are APA 7th; each is [plain text, italic part, plain text].
let REFS = {};
let CARDS = [];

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
  screen.replaceChildren(...nodes);
  screen.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
}
const setStep = (t) => { $('step').textContent = t; };
const nextButton = () => h('button', { class: 'primary', text: i === CARDS.length - 1 ? 'See the round' : 'Next card', onclick: () => { i++; render(); } });

// ---------- screens ----------
function intro() {
  setStep('');
  show(
    h('h1', { text: 'The Science of You' }),
    h('p', { class: 'muted', text: 'Each card describes a real study about how people think, feel, sleep, or get along. Guess what the researchers found, then see what actually happened. A few cards ask whether a common belief is true.' }),
    h('p', { class: 'muted', text: `There are ${count(CARDS.length)} cards, and a round takes about ${count(Math.max(1, Math.round(CARDS.length / 2)))} minute${Math.round(CARDS.length / 2) > 1 ? "s" : ""}. Each answer links to the study it’s based on.` }),
    h('button', { class: 'primary', text: 'Start', onclick: () => { i = 0; render(); } }));
}

function render() {
  if (i >= CARDS.length) return end();
  const c = CARDS[i];
  setStep(`${i + 1} of ${CARDS.length}`);
  ({ slider, choice: pick, myth })[c.kind](c);
}

const head = (c) => [h('span', { class: 'chip', text: c.topic })];
const experiment = (c) => {
  const paras = c.setup.map(t => h('p', { text: t }));
  if (c.figure && FIGURES[c.figure.type]) paras.splice(1, 0, FIGURES[c.figure.type](c.figure));
  return h('div', { class: 'exp' }, h('p', { class: 'label', text: 'The experiment' }), ...paras);
};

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
    const off = Math.abs(g - c.actual);
    const beatUsual = c.usual != null && off < Math.abs(c.usual - c.actual);
    let verdict = off <= 5 ? 'Within five points.' : `Off by ${off} points.`;
    if (beatUsual) verdict += ' Closer than the usual guess.';
    const good = off <= 10 || beatUsual;
    box.replaceChildren(h('div', { class: 'reveal' },
      h('p', { class: 'label', text: 'The result' }), h('div', { class: 'rows' }, bars.map(b => b.el)),
      h('p', { class: `verdict ${good ? 'ok' : 'no'}`, text: verdict }),
      h('p', { text: c.explain }), cite(c.src), nextButton()));
    requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach(b => { b.bar.style.width = `${b.w}%`; })));
    announce(`${verdict} The study found ${c.actualText}.`);
  };
  show(...head(c), experiment(c), h('p', { class: 'ask', text: c.ask }), out, h('label', { class: 'sr-only', for: 'guess', text: 'Your call, in percent' }), range,
    h('div', { class: 'ticks', 'aria-hidden': 'true' }, h('span', { text: 'None' }), h('span', { text: 'Half' }), h('span', { text: 'All' })), call, box);
}

function pick(c) {
  const box = h('div');
  const buttons = c.options.map((t, j) => h('button', { text: t, onclick: () => answer(j) }));
  function answer(j) {
    const ok = j === c.answer;
    buttons.forEach((b, k) => { b.disabled = true; if (k === c.answer) { b.classList.add('right'); b.append(h('span', { class: 'tag', text: '✓ Answer' })); } else if (k === j) b.classList.add('wrong'); });
    box.replaceChildren(h('div', { class: 'reveal' }, h('p', { class: `verdict ${ok ? 'ok' : 'no'}`, text: ok ? 'Correct.' : 'Not quite.' }), h('p', { text: c.explain }), cite(c.src), nextButton()));
    announce(`${ok ? 'Correct.' : 'Not quite.'} ${c.explain}`);
  }
  show(...head(c), experiment(c), h('p', { class: 'ask', text: c.ask }), h('div', { class: 'options' }, buttons), box);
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
    box.replaceChildren(h('div', { class: 'reveal' }, h('p', { class: `verdict ${ok ? 'ok' : 'no'}`, text: verdict }), h('p', { text: c.explain }), cite(c.src), nextButton()));
    announce(`${verdict} ${c.explain}`);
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

function end() {
  setStep('Done');
  const used = [...new Set(CARDS.flatMap(c => c.src))].sort((a, b) => REFS[a].r.join('').replace(/& /g, '').localeCompare(REFS[b].r.join('').replace(/& /g, '')));
  show(
    h('h1', { text: 'That’s the round.' }),
    h('p', { class: 'muted', text: 'What the research found:' }),
    h('ol', { class: 'learned' }, CARDS.map((c, k) => h('li', {}, h('span', { class: 'n', text: String(k + 1) }), h('span', { text: c.learned })))),
    h('h2', { text: 'References' }),
    h('ul', { class: 'refs' }, used.map(k => { const r = REFS[k]; return h('li', {}, r.r[0], h('i', { text: r.r[1] }), r.r[2], r.doi ? ' ' : '', r.doi ? doiLink(r, `https://doi.org/${r.doi}`) : ''); })),
    h('div', { class: 'end-actions' }, h('button', { class: 'primary', text: 'Play again', onclick: () => { i = 0; render(); } }), h('a', { href: '/', text: 'Back to Extra Credit Games' })));
  announce('That’s the round.');
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n) => WORDS[n] ?? String(n);

try {
  const res = await fetch('cards.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`cards ${res.status}`);
  ({ refs: REFS, cards: CARDS } = await res.json());
  intro();
} catch (err) {
  console.error(err);
  show(h('p', { text: 'The cards could not be loaded. Please try again later.' }));
}
window.scienceOfYou = { get CARDS() { return CARDS; }, get REFS() { return REFS; } };
