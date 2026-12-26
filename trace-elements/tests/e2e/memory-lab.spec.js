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
  await expect(page.locator('.study-words li')).toHaveCount(5);
  await page.getByRole('button', { name: 'I’ve got them' }).click();
}
// After the delay, choose one of the three ways to recall.
async function choose(page, name) {
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
  await page.getByRole('button', { name }).click();
}
const COUNT_TEXT = /\d+ of \d+|\bscore/i;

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

test('study: five words as plain text, one tip, and a button that works at once', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00');
  await expect(page.locator('#screen h1')).toHaveText('Today’s five words');
  const words = await todayWords(page);
  expect(words).toHaveLength(5);
  await expect(page.locator('.study-words li')).toHaveText(words);
  // No tap-to-acknowledge: the only button on the screen is "I’ve got them", enabled straight away.
  await expect(page.locator('#screen button')).toHaveCount(1);
  await expect(page.locator('.study-words button, [aria-pressed]')).toHaveCount(0);
  await expect(page.locator('#screen')).toContainText('Try picturing each one.');
  const go = page.getByRole('button', { name: 'I’ve got them' });
  await expect(go).toBeEnabled();
  // No timer during study either.
  expect(await page.locator('#screen').innerText()).not.toMatch(/\d+:\d\d|seconds?\b|time left/i);
  await go.click();
  await expect(page.locator('#screen')).toContainText('Your words will be ready at');
});

test('the default delay is 15 minutes', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00');
  expect(await page.evaluate(() => window.memoryLab.DEFAULT_DELAY_SECONDS)).toBe(15 * 60);
});

test('locked: words gone, one static ready time, nothing on the page changes while waiting', async ({ page }) => {
  await open(page, '2026-12-18T15:20:30');
  const words = await todayWords(page);
  await study(page);
  const text = await page.locator('#screen').innerText();
  for (const w of words) expect(text).not.toContain(w);
  // 15:20:30 + 15 minutes = 15:35:30, so the shown time rounds up to the next whole minute.
  expect(text).toContain('Your words will be ready at 3:36 PM.');
  expect(text).toMatch(/do something else.*today’s puzzles/i);
  expect(text).not.toMatch(/\d+:\d\d:\d\d|remaining|left|seconds?\b|countdown/i);
  await expect(page.getByRole('link', { name: /dailyextra\.fun/ })).toHaveAttribute('href', 'https://dailyextra.fun/');
  await expect(page.getByRole('button', { name: /Pick them out|Write them down|With a hint/ })).toHaveCount(0);
  // Watch the whole page for five minutes of waiting: nothing may change.
  await page.evaluate(() => {
    window.__changes = 0;
    new MutationObserver(list => { window.__changes += list.length; }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  await page.clock.runFor(5 * 60_000);
  expect(await page.evaluate(() => window.__changes)).toBe(0);
  // Leaving and coming back keeps the wait.
  await page.reload();
  await expect(page.locator('#screen')).toContainText('Your words will be ready at 3:36 PM.');
  // Still waiting at 15:34:30 (14 minutes in).
  await page.clock.fastForward(9 * 60_000);
  await expect(page.locator('#screen')).toContainText('Your words will be ready at 3:36 PM.');
  // Once the delay has passed, recall opens by itself (one timer, no ticking).
  await page.clock.fastForward(2 * 60_000);
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
  // Three ways, in this order, with no tiers or difficulty words.
  await expect(page.locator('.formats .format-title')).toHaveText(['Write them down', 'With a hint', 'Pick them out']);
});

test('coming back after the delay opens recall straight away', async ({ page }) => {
  await open(page, '2026-12-18T10:00:00');
  await study(page);
  await page.clock.setFixedTime(at('2026-12-18T10:15:30'));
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
  await choose(page, /Pick them out/);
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
  const items = page.locator('.result-words li');
  await expect(items).toHaveCount(5);
  for (const [k, w] of words.entries()) {
    await expect(items.nth(k)).toContainText(w);
    await expect(items.nth(k).locator('.tag')).toHaveText(k < 3 ? 'Remembered' : 'Missed');
  }
  // Words picked that weren't studied, under a plain heading.
  await expect(page.locator('#screen h2')).toHaveText('Picked but not studied');
  await expect(page.locator('.extra-words li')).toHaveText(wrong);
  await expect(page.locator('#screen')).toContainText('New words come at midnight.');
  await expect(page.locator('footer')).toContainText('A daily memory exercise for practice, not a medical test.');
  expect(await page.locator('body').innerText()).not.toMatch(COUNT_TEXT);
});

test('Write them down: case, extra spaces, simple plurals, and order do not matter; each word counts once', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const words = await todayWords(page);
  await study(page);
  await page.clock.fastForward(1500);
  await choose(page, /Write them down/);
  await expect(page.locator('#screen')).toContainText('Small typos are fine.');
  const fields = page.locator('.write input');
  await expect(fields).toHaveCount(5);
  for (let k = 0; k < 5; k++) await expect(page.getByLabel(`Word ${k + 1}`)).toBeVisible();
  await fields.nth(0).fill(`  ${words[4].toUpperCase()}  `);
  await fields.nth(1).fill(`${words[1]}s`);
  await fields.nth(2).fill(`${words[1]}`); // the same word again counts once
  await fields.nth(3).fill('zzzz');
  await page.getByRole('button', { name: 'Check my words' }).click();
  const tags = page.locator('.result-words .tag');
  await expect(tags).toHaveText(words.map((_, k) => (k === 1 || k === 4 ? 'Remembered' : 'Missed')));
  await expect(page.locator('#screen h2')).toHaveCount(0);
  await expect(page.locator('#screen')).toContainText('New words come at midnight.');
  expect(await page.locator('body').innerText()).not.toMatch(COUNT_TEXT);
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

test('typos: one wrong letter in words of five letters or more, only when it points to one word', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00');
  const r = await page.evaluate(() => {
    const c = (answers, words) => { const x = window.memoryLab.check(answers, words); return { got: x.recalled, typos: x.typos }; };
    const W = ['elephant', 'piano', 'frog', 'tulip', 'canoe'];
    return {
      swap: c(['elephnat'], W),          // adjacent swap
      sub: c(['piana'], W),              // one wrong letter
      del: c(['tlip'], W),               // one letter missing
      ins: c(['canooe'], W),             // one letter extra
      plural: c(['elephnats'], W),       // a typo and a plural
      two: c(['elefent'], W),            // two letters off: not accepted
      short: c(['frg', 'forg', 'frogg'], W), // four-letter words must be exact
      shortExact: c([' FROGS '], W),
      once: c(['piano', 'piana', 'pianp'], W), // each word counts once
      // A second "grape" is an exact studied word, so it is not read as a typo for "grace".
      exactFirst: c(['grape', 'grape'], ['grape', 'grace', 'frog', 'piano', 'tulip']),
      // "grade" is one letter from both "grape" and "grace": not accepted.
      tie: c(['grade'], ['grape', 'grace', 'frog', 'piano', 'tulip']),
      // Once "grape" is matched exactly, "grade" points only to "grace".
      tieResolved: c(['grape', 'grade'], ['grape', 'grace', 'frog', 'piano', 'tulip']),
      // Closest to a four-letter word and a longer one at once: not accepted.
      mixedTie: c(['cake'], ['bake', 'caked', 'piano', 'tulip', 'canoe']),
      // A different word from the bank is a wrong word, not a typo ("mitten" for "kitten", "house" for "horse").
      otherWord: c(['mitten', 'house'], ['kitten', 'horse', 'piano', 'tulip', 'canoe']),
    };
  });
  expect(r.swap).toEqual({ got: ['elephant'], typos: { elephant: 'elephnat' } });
  expect(r.sub).toEqual({ got: ['piano'], typos: { piano: 'piana' } });
  expect(r.del).toEqual({ got: ['tulip'], typos: { tulip: 'tlip' } });
  expect(r.ins).toEqual({ got: ['canoe'], typos: { canoe: 'canooe' } });
  expect(r.plural).toEqual({ got: ['elephant'], typos: { elephant: 'elephnats' } });
  expect(r.two).toEqual({ got: [], typos: {} });
  expect(r.short).toEqual({ got: [], typos: {} });
  expect(r.shortExact).toEqual({ got: ['frog'], typos: {} });
  expect(r.once).toEqual({ got: ['piano'], typos: {} });
  expect(r.exactFirst).toEqual({ got: ['grape'], typos: {} });
  expect(r.tie).toEqual({ got: [], typos: {} });
  expect(r.tieResolved).toEqual({ got: ['grape', 'grace'], typos: { grace: 'grade' } });
  expect(r.mixedTie).toEqual({ got: [], typos: {} });
  expect(r.otherWord).toEqual({ got: [], typos: {} });
});

test('a typo on screen: accepted, with what was typed next to the correct spelling', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const words = await todayWords(page);
  const long = words.find(w => w.length >= 5 && w[1] !== w[2]);
  const typo = long.slice(0, 1) + long[2] + long[1] + long.slice(3); // swap the second and third letters
  const short = words.find(w => w.length === 4 && w[1] !== w[2]);
  await study(page);
  await page.clock.fastForward(1500);
  await choose(page, /Write them down/);
  const fields = page.locator('.write input');
  await fields.nth(0).fill(typo);
  if (short) await fields.nth(1).fill(short.slice(0, 1) + short[2] + short[1] + short[3]);
  await page.getByRole('button', { name: 'Check my words' }).click();
  const item = page.locator('.result-words li', { hasText: long });
  await expect(item.locator('.tag')).toHaveText('Remembered');
  await expect(item).toContainText(`${typo} → ${long}`);
  if (short) await expect(page.locator('.result-words li', { hasText: short }).locator('.tag')).toHaveText('Missed');
});

test('With a hint: five boxes labeled with the words’ categories, shuffled; answers count in any box', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const { words, cats } = await page.evaluate(() => {
    const L = window.memoryLab, ex = L.today();
    return { words: ex.words, cats: ex.words.map(w => L.CATEGORY[w]) };
  });
  await study(page);
  await page.clock.fastForward(1500);
  await choose(page, /With a hint/);
  await expect(page.locator('#screen h1')).toHaveText('With a hint');
  await expect(page.locator('#screen')).toContainText('Small typos are fine.');
  const fields = page.locator('.write input');
  await expect(fields).toHaveCount(5);
  const cap = (c) => c[0].toUpperCase() + c.slice(1);
  const labels = (await page.locator('.write label').allInnerTexts()).map(t => t.trim());
  expect([...labels].sort()).toEqual(cats.map(cap).sort());
  expect(labels).not.toEqual(cats.map(cap)); // not in study order
  for (const l of labels) await expect(page.getByLabel(l, { exact: true })).toBeVisible();
  // Type every word into the "wrong" box: they still count.
  for (let k = 0; k < 5; k++) {
    const w = words[(k + 1) % 5];
    await page.getByLabel(labels[k], { exact: true }).fill(w);
  }
  await page.getByRole('button', { name: 'Check my words' }).click();
  await expect(page.locator('.result-words .tag')).toHaveText(Array(5).fill('Remembered'));
  expect(await page.locator('body').innerText()).not.toMatch(COUNT_TEXT);
});

test('one way per day: after choosing, the others are gone, even after a reload', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  await study(page);
  await page.clock.fastForward(1500);
  await choose(page, /With a hint/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('memorylab.v1')));
  expect(saved.format).toBe('hint');
  await page.reload();
  await expect(page.locator('#screen h1')).toHaveText('With a hint');
  await expect(page.getByRole('button', { name: /Write them down|Pick them out/ })).toHaveCount(0);
  await expect(page.locator('.grid')).toHaveCount(0);
  // Same for the grid: once chosen, typed recall is not offered.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await study(page);
  await page.clock.fastForward(1500);
  await choose(page, /Pick them out/);
  await page.reload();
  await expect(page.locator('#screen h1')).toHaveText('Pick them out');
  await expect(page.getByRole('button', { name: /Write them down|With a hint/ })).toHaveCount(0);
  await expect(page.locator('.write input')).toHaveCount(0);
});

test('finished: the result stays for the day, with no way to play again; new words the next day', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00', '?delay=1');
  const first = await todayWords(page);
  await study(page);
  await page.clock.fastForward(1500);
  await choose(page, /Write them down/);
  await page.locator('.write input').first().fill(first[0]);
  await page.getByRole('button', { name: 'Check my words' }).click();
  const tags = first.map((_, k) => (k === 0 ? 'Remembered' : 'Missed'));
  await expect(page.locator('.result-words .tag')).toHaveText(tags);
  await expect(page.getByRole('button')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.result-words .tag')).toHaveText(tags);
  expect(await page.locator('body').innerText()).not.toMatch(COUNT_TEXT);
  await page.clock.setFixedTime(at('2026-12-19T00:01:00'));
  await page.reload();
  await expect(page.locator('#screen h1')).toHaveText('Today’s five words');
  const next = await todayWords(page);
  expect(next).not.toEqual(first);
});

test('the same five words all day, and different words on other days', async ({ page }) => {
  await open(page, '2026-12-18T00:05:00');
  const morning = await page.locator('.study-words li').allInnerTexts();
  for (const t of ['2026-12-18T12:00:00', '2026-12-18T23:55:00']) {
    await page.clock.setFixedTime(at(t));
    await page.reload();
    await expect(page.locator('.study-words li')).toHaveText(morning);
  }
  const days = await page.evaluate(() => Array.from({ length: 31 }, (_, d) =>
    window.memoryLab.exercise(`2027-01-${String(d + 1).padStart(2, '0')}`).words.join(',')));
  expect(new Set(days).size).toBe(31);
});

test('an exercise studied before midnight can still be finished after it', async ({ page }) => {
  await open(page, '2026-12-18T23:49:30');
  const words = await todayWords(page);
  await study(page);
  await expect(page.locator('#screen')).toContainText('Your words will be ready at 12:05 AM.');
  await page.clock.setFixedTime(at('2026-12-19T00:10:00'));
  await page.reload();
  await choose(page, /Pick them out/);
  for (const w of words) await expect(page.locator('.grid')).toContainText(w);
});

test('word bank: every word has a category; five categories a day; decoys outside them', async ({ page }) => {
  await open(page, '2026-12-18T09:00:00');
  const { bank, cat, cats, days } = await page.evaluate(() => {
    const L = window.memoryLab, days = [];
    for (let d = 0; d < 400; d++) {
      const key = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);
      days.push(L.exercise(key));
    }
    return { bank: L.BANK, cat: L.CATEGORY, cats: Object.keys(L.CATEGORIES), days };
  });
  expect(bank.length).toBeGreaterThanOrEqual(200);
  expect(cats.length).toBeGreaterThanOrEqual(15);
  expect(new Set(bank).size).toBe(bank.length);
  // No word from a clinical memory test's own list (Memory Alteration Test; the six Mini-Cog versions).
  const clinical = ['cherry', 'axe', 'elephant', 'piano', 'green', 'hammer', 'yellow',
    'banana', 'sunrise', 'chair', 'leader', 'season', 'table', 'village', 'kitchen', 'baby', 'river',
    'nation', 'finger', 'captain', 'garden', 'picture', 'daughter', 'heaven', 'mountain'];
  expect(bank.filter(w => clinical.includes(w))).toEqual([]);
  for (const w of bank) {
    expect(w).toMatch(/^[a-z]{4,8}$/);
    expect(cats).toContain(cat[w]);
  }
  // Categories are short plain noun phrases that read well after "Hint:".
  for (const c of cats) expect(c).toMatch(/^(a|an|something) [a-z ]+$/);
  // Words dropped on purpose: different in US and UK English, or tied to one era.
  for (const w of ['pram', 'torch', 'eraser', 'rubber', 'cassette', 'truck', 'sweater', 'cookie', 'wrench', 'sled'])
    expect(bank).not.toContain(w);
  // Plain checks, gathered into one list (thousands of separate expect() calls would be slow).
  const problems = [];
  const fail = (day, msg) => problems.push(`${day.date}: ${msg}`);
  for (const day of days) {
    const { words, grid } = day;
    if (new Set(words).size !== 5) fail(day, 'not five different words');
    if (new Set(words.map(w => cat[w])).size !== 5) fail(day, 'targets share a category');
    if (grid.length !== 25 || new Set(grid).size !== 25) fail(day, 'grid is not 25 different words');
    for (const w of words) if (!grid.includes(w)) fail(day, `${w} missing from the grid`);
    const lens = words.map(w => w.length), targetCats = words.map(w => cat[w]);
    for (const g of grid.filter(g => !words.includes(g))) {
      if (!bank.includes(g)) fail(day, `${g} not in the bank`);
      if (targetCats.includes(cat[g])) fail(day, `decoy ${g} is in a target's category (${cat[g]})`);
      if (g.length < Math.min(...lens) - 1 || g.length > Math.max(...lens) + 1) fail(day, `decoy ${g} has an odd length`);
    }
    for (const [i, a] of grid.entries()) for (const b of grid.slice(i + 1)) if (a.slice(0, 4) === b.slice(0, 4)) fail(day, `${a} and ${b} start the same`);
  }
  expect(problems).toEqual([]);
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

test('plain wording on every screen, and no counts or scores', async ({ page }) => {
  const texts = [];
  const words = [];
  for (const format of [/Write them down/, /With a hint/, /Pick them out/]) {
    await page.goto('about:blank');
    await page.context().clearCookies();
    await open(page, '2026-12-18T09:00:00', '?delay=1');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    if (!words.length) words.push(...await todayWords(page));
    texts.push(await page.locator('body').innerText());
    await study(page);
    texts.push(await page.locator('body').innerText());
    await page.clock.fastForward(1500);
    await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
    texts.push(await page.locator('body').innerText());
    await page.getByRole('button', { name: format }).click();
    texts.push(await page.locator('body').innerText());
    if (format.source.includes('Pick')) {
      for (const w of words.slice(0, 2)) await page.locator('.grid button', { hasText: new RegExp(`^${w}$`) }).click();
      texts.push(await page.locator('body').innerText());
      for (const w of words.slice(2)) await page.locator('.grid button', { hasText: new RegExp(`^${w}$`) }).click();
    } else {
      await page.locator('.write input').first().fill(words[0]);
    }
    await page.getByRole('button', { name: 'Check my words' }).click();
    await expect(page.locator('.result-words li')).toHaveCount(5);
    texts.push(await page.locator('body').innerText());
  }
  for (const t of texts) {
    expect(t).not.toMatch(/\bfree\b|improv|boost|sharpen|brain training|\bscore|streak|great job|well done|nice work|amazing|\beasy\b|\bmedium\b|\bhard\b|\blevel\b|play again|don.t worry|recalled \d|\d+ of \d+/i);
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
    for (const b of (await page.locator('.grid button:not([aria-pressed=true])').all()).slice(0, 4)) await b.click();
    await page.getByRole('button', { name: 'Check my words' }).click();
    expect(await axe(page), 'grid result').toEqual([]);
    for (const [name, format] of [['write', /Write them down/], ['hint', /With a hint/]]) {
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await study(page);
      await page.clock.fastForward(1500);
      await page.getByRole('button', { name: format }).click();
      expect(await axe(page), name).toEqual([]);
      const words = await todayWords(page);
      const long = words.find(w => w.length >= 5);
      await page.locator('.write input').first().fill(long.slice(0, -1));
      await page.getByRole('button', { name: 'Check my words' }).click();
      expect(await axe(page), `${name} result`).toEqual([]);
    }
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
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await study(page);
  await page.clock.fastForward(1500);
  await page.getByRole('button', { name: /With a hint/ }).click();
  await fits('hint');
  const long = [...words].sort((a, b) => b.length - a.length)[0];
  await page.locator('.write input').first().fill(long.slice(0, -1));
  await page.getByRole('button', { name: 'Check my words' }).click();
  await fits('typo result');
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
  await tabTo(page, page.getByRole('button', { name: 'I’ve got them' }), 'Space');
  await page.clock.fastForward(1500);
  await expect(page.locator('#screen h1')).toHaveText('Your words are ready.');
  await tabTo(page, page.getByRole('button', { name: /Pick them out/ }));
  for (const w of words) await tabTo(page, page.locator('.grid button', { hasText: new RegExp(`^${w}$`) }));
  await tabTo(page, page.getByRole('button', { name: 'Check my words' }));
  await expect(page.locator('.result-words .tag')).toHaveText(Array(5).fill('Remembered'));
  // Typed recall from the keyboard, on a fresh exercise.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await tabTo(page, page.getByRole('button', { name: 'I’ve got them' }));
  await page.clock.fastForward(1500);
  await tabTo(page, page.getByRole('button', { name: /Write them down/ }));
  for (const w of words) { await page.keyboard.type(w); await page.keyboard.press('Tab'); } // text fields: plain Tab
  await tabTo(page, page.getByRole('button', { name: 'Check my words' }));
  await expect(page.locator('.result-words .tag')).toHaveText(Array(5).fill('Remembered'));
  // With a hint, from the keyboard.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await tabTo(page, page.getByRole('button', { name: 'I’ve got them' }));
  await page.clock.fastForward(1500);
  await tabTo(page, page.getByRole('button', { name: /With a hint/ }));
  for (const w of words) { await page.keyboard.type(w); await page.keyboard.press('Tab'); }
  await tabTo(page, page.getByRole('button', { name: 'Check my words' }));
  await expect(page.locator('.result-words .tag')).toHaveText(Array(5).fill('Remembered'));
});
