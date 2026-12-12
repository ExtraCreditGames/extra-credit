// À sa place: a calm tidying puzzle game about expressions littérales (5e).
// Screens: the house (chapters and levels) and a level. Every action works by tap or keyboard.
import { $, h, announce, fr } from './dom.js';
import { tokenize, tryParse, equivalent, valueOf, lettersOf, format, substitutionSteps } from './expr.js';
import { drawFigure } from './figure.js';

const SAVE_KEY = 'asaplace.save';
const storage = (() => { try { localStorage.setItem('asaplace.t', '1'); localStorage.removeItem('asaplace.t'); return localStorage; } catch { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; } })();
let DATA = null;
let save = load();
const screen = () => $('screen');

function load() {
  try { const s = JSON.parse(storage.getItem(SAVE_KEY) || 'null'); if (s && Array.isArray(s.done)) return { version: 1, done: s.done.filter(x => typeof x === 'string' && /^\d-\d{1,2}$/.test(x)) }; } catch {}
  return { version: 1, done: [] };
}
const persist = () => { try { storage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} };
const isDone = (id) => save.done.includes(id);
const levelsOf = (c) => DATA.levels.filter(L => L.chapter === c);
const nextUnsolved = () => DATA.levels.find(L => !isDone(L.id));
/** A small, stable tilt for things lying on the table (−4°..4°), so placing them straightens them. */
const tilt = (key) => { let x = 0; for (const c of key) x = (x * 31 + c.charCodeAt(0)) % 997; return ((x % 9) - 4) * 0.9; };
const shuffled = (arr, key) => { const a = arr.slice(); let seed = [...key].reduce((s, c) => (s * 33 + c.charCodeAt(0)) >>> 0, 5381); for (let i = a.length - 1; i > 0; i--) { seed = (seed * 1103515245 + 12345) >>> 0; const j = seed % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } if (a.length > 1 && a.every((x, i) => x === arr[i])) a.push(a.shift()); return a; };

/* ---------------- the house ---------------- */

function renderHouse() {
  const next = nextUnsolved();
  const total = DATA.levels.length, done = DATA.levels.filter(L => isDone(L.id)).length;
  const parts = [
    h('h1', { text: 'À sa place' }),
    h('p', { class: 'lede', text: 'Une vieille maison à ranger, pièce par pièce. Dans chaque tiroir, chaque expression a sa place : à toi de la trouver. Pas de chrono, et tu peux demander un indice quand tu veux.' }),
    h('p', {}, next ? h('button', { type: 'button', class: 'primary', id: 'continue', onclick: () => openLevel(next.id), text: done ? `Continuer : ${next.title}` : 'Commencer le rangement' }) : h('span', { class: 'all-done', text: 'Toute la maison est rangée.' }),
      ' ', h('span', { class: 'count', text: `${done} ${done > 1 ? 'tiroirs rangés' : 'tiroir rangé'} sur ${total}` })),
  ];
  for (const c of DATA.chapters) {
    const ls = levelsOf(c.id);
    parts.push(h('section', { class: 'room', 'aria-labelledby': `room-${c.id}` },
      h('h2', { id: `room-${c.id}`, text: `${c.id}. ${c.title}` }),
      h('p', { class: 'story', text: c.story }),
      h('ol', { class: 'drawers' }, ...ls.map((L, k) => h('li', {}, h('button', {
        type: 'button', class: `drawer${isDone(L.id) ? ' done' : ''}`, onclick: () => openLevel(L.id),
      }, h('span', { class: 'num', text: String(k + 1) }), h('span', { class: 'name', text: L.title }), isDone(L.id) ? h('span', { class: 'tick', 'aria-hidden': 'true', text: '✓' }) : null, isDone(L.id) ? h('span', { class: 'sr-only', text: ', rangé' }) : null))))));
  }
  parts.push(h('section', { class: 'room about', 'aria-labelledby': 'about-h' }, h('h2', { id: 'about-h', text: 'À propos' }),
    h('p', { class: 'story', text: 'À sa place a été créé pour les élèves de 5e, d’après le programme de mathématiques : produire et utiliser une expression littérale (calcul littéral). Les casse-tête sont les maths elles-mêmes : trier, associer, construire et calculer des expressions.' }),
    h('p', { class: 'story' }, 'Il fait partie d’', h('a', { href: 'https://extracredit.games/fr/', text: 'Extra Credit Games' }), ', des jeux gratuits pour réviser.'),
    h('p', { class: 'story' }, 'La conception du jeu s’appuie sur des ', h('a', { href: 'https://extracredit.games/fr/recherche/', text: 'travaux de recherche publiés' }), '.'),
    h('p', { class: 'story', text: 'Les casse-tête ont été écrits avec l’aide d’une IA et vérifiés par des tests automatiques, mais pas encore relus par un professeur. Si une réponse ne correspond pas à ton cours, c’est ton professeur qui a raison.' }),
    h('p', { class: 'story', text: 'Sans pub, sans compte et sans suivi : ta progression reste dans ton navigateur, et rien de ce que tu fais dans le jeu ne nous est envoyé. Comme pour tout site web, notre hébergeur (Cloudflare) voit des informations de connexion, comme l’adresse IP, pour afficher les pages.' }),
    h('p', { class: 'story', text: 'Effacer l’historique ou les données du navigateur efface aussi ta progression et tes réglages dans ce jeu, et les explications du début réapparaissent.' }),
    h('p', { class: 'story' }, 'Une erreur, une idée ? Demande à un adulte de nous écrire à ', h('a', { href: 'mailto:feedback@extracredit.games', text: 'feedback@extracredit.games' }), '.'),
    h('p', { class: 'story' }, 'Le code du jeu est public ', h('a', { href: 'https://github.com/ExtraCreditGames/extra-credit', text: 'sur GitHub' }), ', sous la licence PolyForm Noncommercial 1.0.0 : autorisé pour tout usage non commercial, y compris à l’école. Les enseignants, les élèves et les familles peuvent utiliser ces jeux librement, en classe et à la maison. Les questions, les puzzles et les illustrations appartiennent à Extra Credit Games et ne peuvent pas être copiés ni republiés.')));
  parts.push(h('section', { class: 'room' }, h('h2', { text: 'Recommencer' }),
    h('p', { class: 'story', text: 'Efface ta progression sur cet appareil.' }),
    h('button', { type: 'button', id: 'reset', onclick: resetAll, text: 'Tout effacer' })));
  screen().replaceChildren(...parts);
}

function resetAll() {
  const b = $('reset');
  if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Vraiment tout effacer ?'; return; }
  save = { version: 1, done: [] }; persist(); renderHouse(); $('screen').focus();
}

/* ---------------- a level ---------------- */

let cur = null; // { L, ...type state }

function openLevel(id) {
  const L = DATA.levels.find(x => x.id === id);
  if (!L) return renderHouse();
  cur = { L, solved: isDone(L.id) && false, hint: false, msg: '', state: initState(L) };
  location.hash = `#${L.id}`;
  renderLevel();
  $('screen').focus();
}

function initState(L) {
  switch (L.type) {
    case 'sort': return { place: Object.fromEntries(L.items.map((_, i) => [i, null])), picked: null, order: shuffled(L.items.map((_, i) => i), L.id) };
    case 'match': {
      const cards = shuffled([...L.pairs.map(p => p.expression), ...(L.extras || [])], L.id);
      return { cards, slot: L.pairs.map(() => null), picked: null };
    }
    case 'build': case 'pattern': return { tiles: shuffled(L.tiles.map((t, i) => ({ t, i })), L.id), line: [] };
    case 'order': { const steps = substitutionSteps(L.expression, L.env); return { steps, pool: shuffled(steps.map((_, i) => i), L.id), line: [] }; }
    case 'compute': return { tried: [] };
  }
}

const chapterOf = (L) => DATA.chapters.find(c => c.id === L.chapter);
const envText = (env) => Object.entries(env).map(([k, v]) => `${k} = ${String(v).replace('.', ',')}`).join(' et ');

function renderLevel(focus) {
  const { L } = cur;
  const ls = levelsOf(L.chapter), k = ls.indexOf(L);
  const body = h('div', { class: `level ${L.type}` });
  const parts = [
    h('p', { class: 'where' }, h('button', { type: 'button', class: 'link', onclick: () => { location.hash = ''; renderHouse(); $('screen').focus(); }, text: '← La maison' }), ` · ${chapterOf(L).title} · tiroir ${k + 1} sur ${ls.length}`),
    h('h1', { text: L.title }),
    h('p', { class: 'prompt', text: L.prompt }),
    body,
  ];
  ({ sort: drawSort, match: drawMatch, build: drawBuild, pattern: drawBuild, order: drawOrder, compute: drawCompute })[L.type](L, body);
  parts.push(h('p', { class: `status${cur.solved ? ' good' : ''}`, id: 'status', role: 'status', text: cur.msg }));
  if (!cur.solved) {
    parts.push(h('div', { class: 'row' },
      L.type === 'compute' ? null : h('button', { type: 'button', class: 'primary', id: 'check', onclick: check, text: 'Vérifier' }),
      h('button', { type: 'button', id: 'hint', disabled: cur.hint, onclick: () => { cur.hint = true; renderLevel('#hint-text'); announce(L.hint); }, text: cur.hint ? 'Indice affiché' : 'Un indice' })));
    if (cur.hint) parts.push(h('p', { class: 'hint', id: 'hint-text', tabindex: '-1' }, h('b', { text: 'Indice : ' }), L.hint));
  } else {
    parts.push(solvedPanel(L));
  }
  screen().replaceChildren(...parts.filter(Boolean));
  if (focus) screen().querySelector(focus)?.focus();
}

function solvedPanel(L) {
  const next = levelsOf(L.chapter)[levelsOf(L.chapter).indexOf(L) + 1] || DATA.levels[DATA.levels.indexOf(L) + 1];
  const steps = L.type === 'order' || L.type === 'compute' ? substitutionSteps(L.expression, L.env) : null;
  return h('section', { class: 'solved', 'aria-labelledby': 'solved-h' },
    h('h2', { id: 'solved-h', tabindex: '-1', text: 'Rangé.' }),
    steps ? h('p', { class: 'steps', text: steps.join('  =  ') }) : null,
    h('p', { text: L.explain }),
    h('div', { class: 'row' },
      next ? h('button', { type: 'button', class: 'primary', id: 'next', onclick: () => openLevel(next.id), text: next.chapter === L.chapter ? 'Tiroir suivant' : `Pièce suivante : ${chapterOf(next).title}` }) : null,
      h('button', { type: 'button', id: 'home', onclick: () => { location.hash = ''; renderHouse(); $('screen').focus(); }, text: 'La maison' })));
}

function solved(extra = '') {
  cur.solved = true; cur.msg = extra;
  if (!isDone(cur.L.id)) { save.done.push(cur.L.id); persist(); }
  renderLevel('#solved-h');
  announce(`Rangé. ${cur.L.explain}`);
}

function say(msg, focus) { cur.msg = msg; renderLevel(focus); announce(msg); }

/* ---- sort: put each card in its box ---- */
function drawSort(L, body) {
  const s = cur.state;
  const card = (i, inBox) => h('button', {
    type: 'button', class: `card${s.picked === i ? ' picked' : ''}${inBox ? ' placed' : ''}`, 'data-i': i, disabled: cur.solved,
    style: inBox ? null : { transform: `rotate(${tilt(L.id + i)}deg)` },
    'aria-pressed': s.picked === i ? 'true' : 'false',
    'aria-label': `${L.items[i].text}${inBox ? `, dans « ${L.bins.find(b => b.id === s.place[i]).label} »` : ''}`,
    onclick: () => { if (inBox) { s.place[i] = null; s.picked = null; cur.msg = ''; renderLevel('#pile .card'); } else { s.picked = s.picked === i ? null : i; cur.msg = s.picked === null ? '' : `« ${L.items[i].text} » : choisis sa boîte.`; renderLevel(`.card[data-i="${i}"]`); } },
  }, fr(L.items[i].text));
  body.append(
    h('div', { class: 'pile', id: 'pile', role: 'group', 'aria-label': 'Sur la table' }, ...s.order.filter(i => s.place[i] === null).map(i => card(i, false))),
    h('div', { class: 'boxes' }, ...L.bins.map(b => h('div', { class: 'box' },
      h('button', { type: 'button', class: 'box-label', 'data-bin': b.id, disabled: cur.solved, onclick: () => putInBox(b.id), 'aria-label': s.picked === null ? `Boîte « ${b.label} »` : `Ranger dans « ${b.label} »`, text: b.label }),
      h('div', { class: 'box-in', role: 'group', 'aria-label': `Dans « ${b.label} »` }, ...s.order.filter(i => s.place[i] === b.id).map(i => card(i, true)))))));
}
function putInBox(bin) {
  const s = cur.state;
  if (s.picked === null) { const first = s.order.find(i => s.place[i] === null); if (first === undefined) return; s.picked = first; }
  s.place[s.picked] = bin; s.picked = null; cur.msg = '';
  renderLevel(screen().querySelector('#pile .card') ? '#pile .card' : '#check');
}

/* ---- match: put each expression under its situation ---- */
function drawMatch(L, body) {
  const s = cur.state;
  const used = new Set(s.slot.filter(x => x !== null));
  body.append(
    h('ol', { class: 'situations' }, ...L.pairs.map((p, k) => h('li', {},
      h('p', { class: 'situation', text: p.situation }),
      h('button', { type: 'button', class: `slot${s.slot[k] !== null ? ' filled' : ''}`, 'data-k': k, disabled: cur.solved,
        'aria-label': s.slot[k] !== null ? `Expression placée : ${s.cards[s.slot[k]]}. Appuie pour la retirer.` : `Place vide pour la situation ${k + 1}`,
        onclick: () => {
          if (s.slot[k] !== null && s.picked === null) { s.slot[k] = null; cur.msg = ''; return renderLevel(`.slot[data-k="${k}"]`); }
          if (s.picked === null) return;
          if (s.slot[k] !== null) used.delete(s.slot[k]);
          s.slot[k] = s.picked; s.picked = null; cur.msg = ''; renderLevel(screen().querySelector('.tray .card') ? '.tray .card' : '#check');
        } }, s.slot[k] !== null ? fr(s.cards[s.slot[k]]) : '…')))),
    h('div', { class: 'tray', role: 'group', 'aria-label': 'Les expressions' },
      ...s.cards.map((c, i) => used.has(i) ? null : h('button', { type: 'button', class: `card${s.picked === i ? ' picked' : ''}`, 'data-i': i, disabled: cur.solved, style: { transform: `rotate(${tilt(L.id + c)}deg)` }, 'aria-pressed': s.picked === i ? 'true' : 'false',
        onclick: () => { s.picked = s.picked === i ? null : i; cur.msg = s.picked === null ? '' : `« ${c} » : choisis sa situation.`; renderLevel(`.card[data-i="${i}"]`); } }, fr(c))).filter(Boolean)));
}

/* ---- build / pattern: line up tiles into an expression ---- */
function drawBuild(L, body) {
  const s = cur.state;
  if (L.type === 'build') body.append(h('p', { class: 'situation', text: L.situation }));
  else body.append(drawFigure(L.figure));
  const inLine = new Set(s.line);
  body.append(
    h('div', { class: 'line', role: 'group', 'aria-label': `Ton expression : ${s.line.length ? format(s.line.map(i => L.tiles[i])) : 'vide'}` },
      ...(s.line.length ? s.line.map((i, k) => h('button', { type: 'button', class: 'tile placed', 'data-k': k, disabled: cur.solved, 'aria-label': `${spoken(L.tiles[i])}, position ${k + 1}. Appuie pour la retirer.`, onclick: () => { s.line.splice(k, 1); cur.msg = ''; renderLevel(s.line.length ? `.line .tile[data-k="${Math.min(k, s.line.length - 1)}"]` : '.tiles .tile'); } }, L.tiles[i])) : [h('span', { class: 'empty', text: 'Touche les tuiles pour écrire l’expression.' })])),
    h('div', { class: 'tiles', role: 'group', 'aria-label': 'Tuiles' },
      ...s.tiles.map(({ t, i }) => inLine.has(i) ? null : h('button', { type: 'button', class: 'tile', 'data-i': i, disabled: cur.solved, style: { transform: `rotate(${tilt(L.id + i)}deg)` }, 'aria-label': spoken(t), onclick: () => { s.line.push(i); cur.msg = ''; renderLevel(screen().querySelector(`.tiles .tile:not([data-i="${i}"])`) ? '.tiles .tile' : '#check'); } }, t)).filter(Boolean)),
    h('div', { class: 'row small' }, h('button', { type: 'button', id: 'clear', disabled: cur.solved || !s.line.length, onclick: () => { s.line = []; cur.msg = ''; renderLevel('.tiles .tile'); }, text: 'Tout retirer' })));
}
const SPOKEN = { '×': 'fois', '÷': 'divisé par', '+': 'plus', '−': 'moins', '(': 'parenthèse ouvrante', ')': 'parenthèse fermante', '²': 'au carré', '³': 'au cube' };
const spoken = (t) => SPOKEN[t] ?? t;

/* ---- order: put the calculation lines in order ---- */
function drawOrder(L, body) {
  const s = cur.state;
  const inLine = new Set(s.line);
  body.append(
    h('p', { class: 'situation' }, 'Calcule ', h('b', { text: format(L.expression) }), ` pour ${envText(L.env)}.`),
    h('ol', { class: 'ladder', 'aria-label': 'Ton calcul, dans l’ordre' }, ...s.steps.map((_, k) => h('li', {},
      s.line[k] !== undefined
        ? h('button', { type: 'button', class: 'step placed', 'data-k': k, disabled: cur.solved, 'aria-label': `${k + 1} : ${s.steps[s.line[k]]}. Appuie pour la retirer.`, onclick: () => { s.line.splice(k); cur.msg = ''; renderLevel('.pool .step'); } }, (k ? '= ' : '') + s.steps[s.line[k]])
        : h('span', { class: 'empty', text: k ? '= …' : '…' })))),
    h('div', { class: 'pool', role: 'group', 'aria-label': 'Les lignes du calcul' },
      ...s.pool.map(i => inLine.has(i) ? null : h('button', { type: 'button', class: 'step', 'data-i': i, disabled: cur.solved, style: { transform: `rotate(${tilt(L.id + i)}deg)` }, onclick: () => { s.line.push(i); cur.msg = ''; renderLevel(screen().querySelector(`.pool .step:not([data-i="${i}"])`) ? '.pool .step' : '#check'); } }, s.steps[i])).filter(Boolean)));
}

/* ---- compute: choose the value ---- */
function drawCompute(L, body) {
  const s = cur.state;
  body.append(
    h('p', { class: 'situation' }, 'Que vaut ', h('b', { text: format(L.expression) }), ` pour ${envText(L.env)} ?`),
    h('div', { class: 'choices', role: 'group', 'aria-label': 'Réponses' }, ...L.choices.map(c => {
      const wrong = s.tried.includes(c.value);
      return h('button', { type: 'button', class: `choice${wrong ? ' wrong' : ''}`, 'data-v': c.value, disabled: cur.solved || wrong, 'aria-label': `${c.value}${wrong ? ', pas celle-ci' : ''}`, onclick: () => pickValue(c) }, String(c.value).replace('.', ','));
    })));
}
function pickValue(c) {
  const v = valueOf(cur.L.expression, cur.L.env);
  if (c.value === v) return solved();
  cur.state.tried.push(c.value);
  say(`Pas tout à fait : ${c.why}`, '.choice:not(.wrong)');
}

/* ---------------- checking ---------------- */

function check() {
  const { L, state: s } = cur;
  if (L.type === 'sort') {
    if (Object.values(s.place).some(x => x === null)) return say('Range d’abord toutes les cartes.', '#check');
    const wrong = L.items.map((it, i) => (s.place[i] !== it.bin ? i : -1)).filter(i => i >= 0);
    if (!wrong.length) return solved();
    wrong.forEach(i => { s.place[i] = null; });
    return say(wrong.length === 1 ? 'Une carte n’était pas à sa place : elle est revenue sur la table.' : `${wrong.length} cartes n’étaient pas à leur place : elles sont revenues sur la table.`, '#pile .card');
  }
  if (L.type === 'match') {
    if (s.slot.some(x => x === null)) return say('Place une expression sous chaque situation.', '#check');
    const wrong = L.pairs.map((p, k) => (s.cards[s.slot[k]] !== p.expression ? k : -1)).filter(k => k >= 0);
    if (!wrong.length) return solved();
    const first = L.pairs[wrong[0]], given = s.cards[s.slot[wrong[0]]];
    const c = first.checks[0];
    const gv = tryParse(given).ok ? valueOf(given, c.env) : NaN;
    wrong.forEach(k => { s.slot[k] = null; });
    return say(`${wrong.length === 1 ? 'Une expression n’était pas à sa place : elle est revenue' : `${wrong.length} expressions n’étaient pas à leur place : elles sont revenues`}. Par exemple, avec ${envText(c.env)}, « ${given} » donne ${fmtNum(gv)}, alors que la situation ${wrong[0] + 1} donne ${fmtNum(c.value)}.`, '.tray .card');
  }
  if (L.type === 'build' || L.type === 'pattern') {
    const toks = s.line.map(i => L.tiles[i]);
    if (!toks.length) return say('Touche des tuiles pour écrire ton expression.', '.tiles .tile');
    const p = tryParse(toks);
    if (!p.ok) return say(`Cette expression ne se lit pas encore : ${p.message}.`, '#check');
    const want = L.answer;
    const letters = lettersOf(want), got = lettersOf(toks.join(' '));
    if (got.join() !== letters.join()) return say(letters.length ? `L’expression doit utiliser ${letters.length > 1 ? 'les lettres' : 'la lettre'} ${letters.join(' et ')}.` : 'Il ne faut pas de lettre ici.', '#check');
    if (equivalent(toks, want)) return solved();
    if (L.type === 'pattern') {
      const l = letters[0];
      const n = [1, 2, 3, 4].find(n => valueOf(toks.join(' '), { [l]: n }) !== valueOf(want, { [l]: n })) ?? 3;
      return say(`Pour la figure ${n}, ton expression donne ${fmtNum(valueOf(toks.join(' '), { [l]: n }))} ; la figure a ${fmtNum(valueOf(want, { [l]: n }))} ${L.figure.unit}.`, '#check');
    }
    const c = L.checks[0];
    return say(`Presque. Avec ${envText(c.env)}, ton expression donne ${fmtNum(valueOf(toks.join(' '), c.env))}, mais la situation donne ${fmtNum(c.value)}.`, '#check');
  }
  if (L.type === 'order') {
    if (s.line.length < s.steps.length) return say('Place toutes les lignes du calcul.', '#check');
    const bad = s.line.findIndex((i, k) => i !== k);
    if (bad < 0) return solved();
    s.line.splice(bad);
    return say(bad === 0 ? 'On commence par remplacer la lettre par sa valeur.' : `${bad > 1 ? `Les ${bad} premières lignes sont bien placées` : 'La première ligne est bien placée'}. La suite est revenue : quelle opération a la priorité ?`, '.pool .step');
  }
}
const fmtNum = (v) => (Number.isFinite(v) ? String(Math.round(v * 1000) / 1000).replace('.', ',') : 'un calcul impossible');

/* ---------------- boot ---------------- */

async function boot() {
  DATA = await fetch('content/levels.json').then(r => r.json());
  const fromHash = decodeURIComponent(location.hash.slice(1));
  if (DATA.levels.some(L => L.id === fromHash)) openLevel(fromHash); else renderHouse();
  window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (!id) { if (cur) { cur = null; renderHouse(); } } else if (id !== cur?.L.id) openLevel(id); });
  window.aSaPlace = { get save() { return save; }, get data() { return DATA; }, get cur() { return cur; }, tokens: (s) => tokenize(s), answer: () => valueOf(cur.L.expression, cur.L.env) }; // used by the tests
}
boot().catch(err => { screen().replaceChildren(h('p', { text: 'Le jeu n’a pas pu se charger. Recharge la page.' })); console.error(err); });
