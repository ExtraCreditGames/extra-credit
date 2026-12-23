// Phones keep :hover on whatever was last tapped. When a new question appears, the answer under the
// finger looks highlighted, which reads as a hint (and is often wrong). Hover styles must apply only
// to a real mouse: every :hover rule in a game's styles sits inside @media (hover: hover) and (pointer: fine).
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const FILES = [
  '../../../dev/template.html',
  '../../../expedition/styles/expedition.css',
  '../../../extracredit/public/lab/science-of-you/play.css',
  '../../../extracredit/public/lab/memory/play.css',
];
const MOUSE = /^@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/;

// Returns the selectors with :hover that are not inside a mouse-only media block.
function unguardedHover(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = [];
  const stack = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      const prelude = css.slice(start, i).trim();
      if (prelude.includes(':hover') && !stack.some(p => MOUSE.test(p))) bad.push(prelude);
      stack.push(prelude);
      start = i + 1;
    } else if (css[i] === '}') { stack.pop(); start = i + 1; }
    else if (css[i] === ';' ) start = i + 1;
  }
  return bad;
}

test('hover styles apply only to a mouse, so a tap never highlights the next answer', () => {
  for (const f of FILES) {
    let text = readFileSync(new URL(f, import.meta.url), 'utf8');
    if (f.endsWith('.html')) text = [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
    expect(unguardedHover(text), f).toEqual([]);
  }
});

test('the hover check itself catches an unguarded rule and allows a guarded one', () => {
  expect(unguardedHover('button:hover{color:red}')).toEqual(['button:hover']);
  expect(unguardedHover('@media (hover: hover) and (pointer: fine) { button:hover { color: red } }')).toEqual([]);
  expect(unguardedHover('@media (prefers-reduced-motion: reduce) { button:hover { transform: none } }')).toEqual(['button:hover']);
});
