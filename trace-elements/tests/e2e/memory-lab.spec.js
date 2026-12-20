// Memory practice (lab, unlisted): extracredit.games/lab/memory/. Study five words, wait, then recall them.
// Everything here is public: the word bank lives in the page files, so these tests need no private content.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const axe = async (page) => (await new AxeBuilder({ page })
  .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze())
  .violations.map(v => `${v.id}: ${v.help} e.g. ${v.nodes[0]?.target}`);

const URL_ = '/lab/memory/';
// A fixed zone, so "local date" and the shown ready time are the same everywhere the tests run.
test.use({ timezoneId: 'America/New_York', locale: 'en-US' });
const at = (s) => new Date(`${s}-05:00`); // New York in December

async function open(page, time, query = '') {
  await page.clock.install({ time: at(time) });
  await page.goto(URL_ + query);
  await expect(page.locator('#screen h1')).toBeVisible();
}
const todayWords = (page) => page.evaluate(() => window.memoryLab.today().words);

async function study(page) {
  const words = page.locator('.study-words button');
  await expect(words).toHaveCount(5);
  for (const w of await words.all()) await w.click();
  await page.getByRole('button', { name: 'I’ve got them' }).click();
}

// Words the player never studied, from the grid.
const others = async (page, studied) => (await page.locator('.grid button').allInnerTexts()).map(t => t.trim()).filter(t => !studied.includes(t));

test('unlisted, noindex, strict CSP, no outside requests, and a link home', async ({ page }) => {
  const errors = [], outside = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1')) outside.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('a[href*="lab/memory"]')).toHaveCount(0);
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('meta[http-equiv=Content-Security-Policy]')).toHaveAttribute('content', /default-src 'self'; script-src 'self'/);
  await expect(page.locator('footer a[href="/"]')).toHaveCount(1);
  for (const src of await page.locator('script[src], link[rel=stylesheet]').evaluateAll(els => els.map(e => e.getAttribute('src') || e.getAttribute('href')))) {
    expect(src).toMatch(/\?v=\d{4}-\d{2}-\d{2}/);
  }
  await study(page);
  await page.clock.fastForward(2000);
  await page.getByRole('button', { name: /Pick them out/ }).click();
  await page.locator('.grid button').first().click();
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).toBe('');
});

test('study: five words, each marked read with a tap; the button unlocks after all five', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00');
  await expect(page.locator('#screen h1')).toHaveText('Today’s five words');
  const words = await todayWords(page);
  expect(words).toHaveLength(5);
  await expect(page.locator('.study-words button')).toHaveText(words);
  const go = page.getByRole('button', { name: 'I’ve got them' });
  for (const [k, b] of (await page.locator('.study-words button').all()).entries()) {
    await expect(go).toBeDisabled();
    await expect(b).toHaveAttribute('aria-pressed', 'false');
    await b.click();
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    if (k === 0) { await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true'); } // a second tap keeps it read
  }
  await expect(go).toBeEnabled();
  // No timer during study either.
  expect(await page.locator('#screen').innerText()).not.toMatch(/\d+:\d\d|seconds?\b|time left/i);
});

test('locked: words gone, one static ready time, nothing on the page changes while waiting', async ({ page }) => {
  await open(page, '2026-12-18T15:20:30');
  const words = await todayWords(page);
  await study(page);
  const text = await page.locator('#screen').innerText();
  for (const w of words) expect(text).not.toContain(w);
  // 15:20:30 + 20 minutes = 15:40:30, so the shown time rounds up to the next whole minute.
  expect(text).toContain('Your words will be ready at 3:41 PM.');
  expect(text).not.toMatch(/\d+:\d\d:\d\d|remaining|left|seconds?\b|countdown/i);
  await expect(page.getByRole('link', { name: /dailyextra\.fun/ })).toHaveAttribute('href', 'https://dailyextra.fun/');
  await expect(page.getByRole('button', { name: /Pick them out|Write them down/ })).toHaveCount(0);
  // Watch the whole page for five minutes of waiting: nothing may change.
  await page.evaluate(() => {
    window.__changes = 0;
    new MutationObserver(list => { window.__changes += list.length; }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  await page.clock.runFor(5 * 60_000);
  expect(await page.evaluate(() => window.__changes)).toBe(0);
  // Leaving and coming back keeps the wait.
  await page.reload();
  await expect(page.locator('#screen')).toContainText('Your words will be ready at 3:41 PM.');
  // Once the delay has passed, recall opens by itself (one timer, no ticking).
  await page.clock.fastForward(16 * 60_000);
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
  await expect(page.getByRole('button', { name: /Pick them out/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Write them down/ })).toBeVisible();
});

test('coming back after the delay opens recall straight away', async ({ page }) => {
  await open(page, '2026-12-18T10:00:00');
  await study(page);
  await page.clock.setFixedTime(at('2026-12-18T10:25:00'));
  await page.reload();
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
});

test('?delay=1 shortens the wait to one second', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  await study(page);
  await expect(page.locator('#screen')).toContainText('Your words will be ready at');
  await page.clock.fastForward(1500);
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
});

test('Pick them out: 25 different words including the five; choose five, then see which you had', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const words = await todayWords(page);
  await study(page);
  await page.clock.fastForward(1500);
  await page.getByRole('button', { name: /Pick them out/ }).click();
  const grid = page.locator('.grid button');
  await expect(grid).toHaveCount(25);
  const all = (await grid.allInnerTexts()).map(t => t.trim());
  expect(new Set(all).size).toBe(25);
  for (const w of words) expect(all).toContain(w);
  const check = page.getByRole('button', { name: 'Check my words' });
  await expect(check).toBeDisabled();
  const wrong = (await others(page, words)).slice(0, 2);
  for (const t of [...words.slice(0, 3), ...wrong]) await page.locator('.grid button', { hasText: new RegExp(`^${t}$`) }).click();
  await expect(page.locator('.grid button[aria-pressed=true]')).toHaveCount(5);
  // A sixth choice is not allowed until one is taken back.
  const sixth = page.locator('.grid button', { hasText: new RegExp(`^${words[3]}$`) });
  await expect(sixth).toBeDisabled();
  await expect(check).toBeEnabled();
  await check.click();
  await expect(page.locator('#screen h1')).toHaveText('You recalled 3 of 5.');
  await expect(page.locator('.result-words li')).toHaveCount(5);
  for (const w of words) await expect(page.locator('.result-words')).toContainText(w);
  await expect(page.locator('#screen')).toContainText('New words come at midnight.');
});

test('Write them down: case, extra spaces, simple plurals, and order do not matter; each word counts once', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const words = await todayWords(page);
  await study(page);
  await page.clock.fastForward(1500);
  await page.getByRole('button', { name: /Write them down/ }).click();
  const fields = page.locator('.write input');
  await expect(fields).toHaveCount(5);
  for (let k = 0; k < 5; k++) await expect(page.getByLabel(`Word ${k + 1}`)).toBeVisible();
  await fields.nth(0).fill(`  ${words[4].toUpperCase()}  `);
  await fields.nth(1).fill(`${words[1]}s`);
  await fields.nth(2).fill(`${words[1]}`); // the same word again counts once
  await fields.nth(3).fill('zzzz');
  await page.getByRole('button', { name: 'Check my words' }).click();
  await expect(page.locator('#screen h1')).toHaveText('You recalled 2 of 5.');
  await expect(page.locator('#screen')).toContainText('New words come at midnight.');
});

test('the typed-recall matcher', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00');
  const r = await page.evaluate(() => {
    const m = window.memoryLab.matches;
    return [m('apple', 'apple'), m(' Apple ', 'apple'), m('apples', 'apple'), m('boxes', 'box'), m('berries', 'berry'),
      m('glasses', 'glass'), m('aple', 'apple'), m('', 'apple'), m('pineapple', 'apple'), m('app le', 'apple')];
  });
  expect(r).toEqual([true, true, true, true, true, true, false, false, false, false]);
});

test('finished: the result stays for the day, with no way to play again; new words the next day', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const first = await todayWords(page);
  await study(page);
  await page.clock.fastForward(1500);
  await page.getByRole('button', { name: /Write them down/ }).click();
  await page.locator('.write input').first().fill(first[0]);
  await page.getByRole('button', { name: 'Check my words' }).click();
  await expect(page.locator('#screen h1')).toHaveText('You recalled 1 of 5.');
  await expect(page.getByRole('button')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#screen h1')).toHaveText('You recalled 1 of 5.');
  await page.clock.setFixedTime(at('2026-12-19T00:01:00'));
  await page.reload();
  await expect(page.locator('#screen h1')).toHaveText('Today’s five words');
  const next = await todayWords(page);
  expect(next).not.toEqual(first);
});

test('the same five words all day, and different words on other days', async ({ page }) => {
  await open(page, '2026-12-18T00:05:00');
  const morning = await page.locator('.study-words button').allInnerTexts();
  for (const t of ['2026-12-18T12:00:00', '2026-12-18T23:55:00']) {
    await page.clock.setFixedTime(at(t));
    await page.reload();
    await expect(page.locator('.study-words button')).toHaveText(morning);
  }
  const days = await page.evaluate(() => Array.from({ length: 31 }, (_, d) =>
    window.memoryLab.exercise(`2027-01-${String(d + 1).padStart(2, '0')}`).words.join(',')));
  expect(new Set(days).size).toBe(31);
});

test('an exercise studied before midnight can still be finished after it', async ({ page }) => {
  await open(page, '2026-12-18T23:49:30');
  const words = await todayWords(page);
  await study(page);
  await expect(page.locator('#screen')).toContainText('Your words will be ready at 12:10 AM.');
  await page.clock.setFixedTime(at('2026-12-19T00:15:00'));
  await page.reload();
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
  await page.getByRole('button', { name: /Pick them out/ }).click();
  for (const w of words) await expect(page.locator('.grid')).toContainText(w);
});

test('word bank and distractors', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00');
  const { bank, days } = await page.evaluate(() => {
    const L = window.memoryLab, days = [];
    for (let d = 0; d < 120; d++) {
      const key = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);
      days.push(L.exercise(key));
    }
    return { bank: L.BANK, days };
  });
  expect(bank.length).toBeGreaterThanOrEqual(250);
  expect(new Set(bank).size).toBe(bank.length);
  for (const w of bank) expect(w).toMatch(/^[a-z]{4,8}$/);
  for (const { words, grid } of days) {
    expect(new Set(words).size).toBe(5);
    expect(grid).toHaveLength(25);
    expect(new Set(grid).size).toBe(25);
    for (const w of words) expect(grid).toContain(w);
    const lens = words.map(w => w.length);
    for (const g of grid.filter(g => !words.includes(g))) {
      expect(bank).toContain(g);
      expect(g.length).toBeGreaterThanOrEqual(Math.min(...lens) - 1);
      expect(g.length).toBeLessThanOrEqual(Math.max(...lens) + 1);
    }
  }
});

test('stores only today’s exercise in one localStorage entry', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  await study(page);
  const saved = await page.evaluate(() => ({ keys: Object.keys(localStorage), value: JSON.parse(localStorage.getItem('memorylab.v1')) }));
  expect(saved.keys).toEqual(['memorylab.v1']);
  expect(Object.keys(saved.value).sort()).toEqual(['date', 'studiedAt']);
  expect(saved.value.date).toBe('2026-12-18');
});

test('plain wording on every screen', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const texts = [await page.locator('body').innerText()];
  await study(page);
  texts.push(await page.locator('body').innerText());
  await page.clock.fastForward(1500);
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
  texts.push(await page.locator('body').innerText());
  await page.getByRole('button', { name: /Pick them out/ }).click();
  texts.push(await page.locator('body').innerText());
  for (const t of texts) {
    expect(t).not.toMatch(/\bfree\b|improv|boost|sharpen|brain training|\bscore|streak|great job|well done|nice work|amazing|\beasy\b|\bmedium\b|\bhard\b|play again|don.t worry/i);
  }
  expect(texts.join('\n')).toMatch(/not a medical test/i);
});

for (const scheme of ['light', 'dark']) {
  test(`axe clean on every screen (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, '2026-12-18T09:00:00', '?delay=1');
    expect(await axe(page), 'study').toEqual([]);
    await study(page);
    expect(await axe(page), 'waiting').toEqual([]);
    await page.clock.fastForward(1500);
    await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
    expect(await axe(page), 'ready').toEqual([]);
    await page.getByRole('button', { name: /Pick them out/ }).click();
    await page.locator('.grid button').first().click();
    expect(await axe(page), 'grid').toEqual([]);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await study(page);
    await page.clock.fastForward(1500);
    await page.getByRole('button', { name: /Write them down/ }).click();
    expect(await axe(page), 'write').toEqual([]);
    await page.getByRole('button', { name: 'Check my words' }).click();
    expect(await axe(page), 'result').toEqual([]);
  });
}

test('320px phone: no sideways scrolling on any screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const fits = async (what) => expect(await page.evaluate(() => document.documentElement.scrollWidth), what).toBeLessThanOrEqual(320);
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  await fits('study');
  await study(page);
  await fits('waiting');
  await page.clock.fastForward(1500);
  await fits('ready');
  await page.getByRole('button', { name: /Pick them out/ }).click();
  await fits('grid');
  const words = await todayWords(page);
  for (const w of words) await page.locator('.grid button', { hasText: new RegExp(`^${w}$`) }).click();
  await page.getByRole('button', { name: 'Check my words' }).click();
  await fits('result');
});

// Press Tab until the target has focus (bounded), then press a key on it. Safari on a Mac tabs only
// to form fields unless Option is held, so WebKit uses Option+Tab, as a Safari keyboard user would.
let TAB = 'Tab';
async function tabTo(page, locator, key = 'Enter') {
  for (let n = 0; n < 60; n++) {
    if (await locator.evaluate(el => el === document.activeElement)) { await page.keyboard.press(key); return; }
    await page.keyboard.press(TAB);
  }
  throw new Error('could not reach the element with Tab');
}

test('keyboard only: study, wait, pick, and write', async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name.startsWith('mobile'), 'phones have no Tab key');
  TAB = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const words = await todayWords(page);
  for (const b of await page.locator('.study-words button').all()) await tabTo(page, b, 'Space');
  await tabTo(page, page.getByRole('button', { name: 'I’ve got them' }));
  await page.clock.fastForward(1500);
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
  await tabTo(page, page.getByRole('button', { name: /Pick them out/ }));
  for (const w of words) await tabTo(page, page.locator('.grid button', { hasText: new RegExp(`^${w}$`) }));
  await tabTo(page, page.getByRole('button', { name: 'Check my words' }));
  await expect(page.locator('#screen h1')).toHaveText('You recalled 5 of 5.');
  // Typed recall from the keyboard, on a fresh exercise.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  for (const b of await page.locator('.study-words button').all()) await tabTo(page, b);
  await tabTo(page, page.getByRole('button', { name: 'I’ve got them' }));
  await page.clock.fastForward(1500);
  await tabTo(page, page.getByRole('button', { name: /Write them down/ }));
  for (const w of words) { await page.keyboard.type(w); await page.keyboard.press('Tab'); } // text fields: plain Tab
  await tabTo(page, page.getByRole('button', { name: 'Check my words' }));
  await expect(page.locator('#screen h1')).toHaveText('You recalled 5 of 5.');
});
