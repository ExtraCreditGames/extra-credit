// Draw the first three figures of a pattern as inline SVG (no images, no external files).
import { h } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const S = 26; // unit size

const DESCRIBE = {
  triangles: (n) => `${n} triangle${n > 1 ? 's' : ''} séparé${n > 1 ? 's' : ''}`,
  'squares-row': (n) => `${n} carré${n > 1 ? 's' : ''} collé${n > 1 ? 's' : ''} en ligne, fait${n > 1 ? 's' : ''} d’allumettes`,
  'squares-apart': (n) => `${n} carré${n > 1 ? 's' : ''} séparé${n > 1 ? 's' : ''}`,
  'dots-square': (n) => `un carré de ${n} point${n > 1 ? 's' : ''} sur ${n}`,
};

function shape(kind, n) {
  const g = el('g', {});
  const line = (x1, y1, x2, y2) => g.append(el('line', { x1, y1, x2, y2, class: 'stick' }));
  let w = 0, hgt = S;
  if (kind === 'triangles') {
    for (let k = 0; k < n; k++) { const x = k * (S + 6); g.append(el('polygon', { points: `${x},${S} ${x + S / 2},0 ${x + S},${S}`, class: 'shape' })); }
    w = n * (S + 6) - 6;
  } else if (kind === 'squares-row') {
    for (let k = 0; k <= n; k++) line(k * S, 0, k * S, S);
    for (let k = 0; k < n; k++) { line(k * S, 0, (k + 1) * S, 0); line(k * S, S, (k + 1) * S, S); }
    w = n * S;
  } else if (kind === 'squares-apart') {
    for (let k = 0; k < n; k++) g.append(el('rect', { x: k * (S + 6), y: 0, width: S, height: S, class: 'shape' }));
    w = n * (S + 6) - 6;
  } else if (kind === 'dots-square') {
    const d = 12;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) g.append(el('circle', { cx: c * d + 4, cy: r * d + 4, r: 3.5, class: 'dot' }));
    w = n * d; hgt = n * d;
  }
  return { g, w, h: hgt };
}

export function drawFigure(fig) {
  const figs = [1, 2, 3].map(n => ({ n, ...shape(fig.kind, n) }));
  const gap = 40, pad = 8;
  const height = Math.max(...figs.map(f => f.h)) + 30;
  let x = pad + 22;
  const svg = el('svg', { class: 'figure', role: 'img', 'aria-label': `Figures 1 à 3 : ${figs.map(f => `figure ${f.n}, ${DESCRIBE[fig.kind](f.n)}`).join(' ; ')}.` });
  for (const f of figs) {
    f.g.setAttribute('transform', `translate(${x},${pad})`);
    svg.append(f.g);
    const label = el('text', { x: x + f.w / 2, y: height - 2, 'text-anchor': 'middle', class: 'label' });
    label.textContent = `Figure ${f.n}`;
    svg.append(label);
    x += f.w + gap;
  }
  const dots = el('text', { x: x - gap / 2 + 4, y: pad + 18, class: 'label' }); dots.textContent = '…'; svg.append(dots);
  svg.setAttribute('viewBox', `0 0 ${x + 10} ${height + pad}`);
  svg.setAttribute('width', String(Math.round((x + 10) * 1.5)));
  return h('figure', { class: 'figure-wrap' }, svg, h('figcaption', { text: `Au rang n, combien ${/^[aeiouyéèêh]/i.test(fig.unit) ? 'd’' : 'de '}${fig.unit} ? Écris l’expression.` }));
}
