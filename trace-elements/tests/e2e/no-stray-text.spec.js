// Sweep: no screen in Trace Elements ever shows "null", "undefined", "NaN" or "[object …]".
// A MutationObserver records every piece of text that appears, even briefly, while the test
// tours the game: winning, losing, every dialog, every notebook tab and chapter, every element
// in the periodic table, a study session, and questions of every type answered right and wrong.
import { test, expect } from '@playwright/test';
import { fresh, setClassic, startGame, revealAllSafe, aHazard, tile, answerAnything, openQuestion } from './helpers.js';

const BAD = /\bnull\b|\bundefined\b|\bNaN\b|\[object /;

async function watch(page) {
  await page.addInitScript((src) => {
    const bad = new RegExp(src);
    window.__stray = [];
    const scan = (node) => {
      if (!node) return;
      if (node.nodeType === 3) { if (bad.test(node.data)) window.__stray.push(node.data.slice(0, 120)); return; }
      if (node.nodeType === 1) {
        for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const v = node.getAttribute(a); if (v && bad.test(v)) window.__stray.push(`${a}=${v.slice(0, 120)}`); }
        node.childNodes.forEach(scan);
      }
    };
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') scan(m.target);
        else if (m.type === 'attributes') scan(m.target);
        else m.addedNodes.forEach(scan);
      }
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder', 'alt'] });
    document.addEventListener('DOMContentLoaded', () => scan(document.body));
  }, BAD.source);
}
const stray = (page) => page.evaluate(() => window.__stray);

test('the game, results and dialogs never show null/undefined/NaN', async ({ page }) => {
  test.setTimeout(90_000);
  await watch(page);
  await fresh(page);
  await setClassic(page);
  // win
  await startGame(page);
  await revealAllSafe(page);
  await expect(page.locator('#result')).toBeVisible();
  await page.locator('#result').getByRole('button', { name: 'New sample' }).click();
  // lose, then retry
  await startGame(page);
  await tile(page, await aHazard(page)).click();
  await expect(page.locator('#result-title')).toHaveText('Experiment terminated');
  await page.locator('#result').getByRole('button', { name: 'Retry this sample' }).click();
  // every menu dialog
  for (const name of ['New sample', 'Settings', 'Help', 'About']) {
    await page.locator('.menubar').getByRole('button', { name }).click();
    const d = page.locator('dialog[open]');
    await expect(d).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
  }
  expect(await stray(page)).toEqual([]);
});

test('every notebook tab, chapter and periodic-table element is free of null/undefined/NaN', async ({ page }) => {
  test.setTimeout(120_000);
  await watch(page);
  await fresh(page);
  // a little history so progress, review and mastery views have numbers to show
  for (let i = 0; i < 4; i++) { await page.locator('#ask-question').click(); await answerAnything(page); }
  await page.locator('.menubar').getByRole('button', { name: 'Lab Notebook' }).click();
  const nb = page.locator('#notebook');
  for (const tab of await nb.getByRole('tab').all()) {
    await tab.click();
    if ((await tab.textContent()) === 'Chapters') {
      for (const ch of await nb.locator('.notebook-nav button:not([disabled])').all()) await ch.click();
    }
    if ((await tab.textContent()) === 'Periodic table') {
      for (const el of await nb.locator('.el').all()) await el.click();
    }
  }
  expect(await stray(page)).toEqual([]);
});

test('a study session and its summary are free of null/undefined/NaN', async ({ page }) => {
  await watch(page);
  await fresh(page);
  await page.locator('#study-open').click();
  await page.getByLabel('Questions').selectOption('5');
  await page.getByRole('button', { name: 'Start session' }).click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#question')).toBeVisible(); await answerAnything(page); }
  await expect(page.locator('#study-title')).toHaveText('Session summary');
  expect(await stray(page)).toEqual([]);
});

test('questions of every type, answered wrong and right, are free of null/undefined/NaN', async ({ page }) => {
  test.setTimeout(90_000);
  await watch(page);
  await fresh(page);
  const ids = await page.evaluate(async () => {
    const b = await (await fetch('content/bundle.json')).json();
    const byType = {};
    for (const q of b.questions) (byType[q.type] ||= []).push(q.id);
    return Object.values(byType).flatMap(list => list.slice(0, 3));
  });
  for (const id of ids) {
    await openQuestion(page, id);
    const d = page.locator('#question');
    // check with nothing filled in (format feedback), then with something
    await d.getByRole('button', { name: 'Check answer' }).click();
    if (await d.getByRole('button', { name: 'Check answer' }).isVisible()) await answerAnything(page);
    else await d.getByRole('button', { name: 'Back to the sample' }).click();
    await expect(d).toBeHidden();
  }
  expect(await stray(page)).toEqual([]);
});
