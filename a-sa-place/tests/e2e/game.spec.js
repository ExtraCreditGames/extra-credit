import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// These tests run on the public sample content (content-sample/), built into .e2e/ by playwright.config.js.

const axe = async (page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze())
  .violations.map(v => `${v.id}: ${v.help} e.g. ${v.nodes[0]?.target}`);

async function fresh(page) { await page.goto('./'); await page.evaluate(() => localStorage.clear()); await page.reload(); await expect(page.locator('h1')).toHaveText('À sa place'); }
const level = (page, id) => page.evaluate((id) => window.aSaPlace.data.levels.find(L => L.id === id), id);
async function go(page, id) { await page.goto(`./#${id}`); await expect(page.locator('.level')).toBeVisible(); }

/** Solve the open level the way a player would: tap things into place, then check. */
async function solveOpen(page) {
  const { L, state } = await page.evaluate(() => ({ L: window.aSaPlace.cur.L, state: window.aSaPlace.cur.state }));
  if (L.type === 'sort') {
    for (const [i, it] of L.items.entries()) {
      await page.locator(`#pile .card[data-i="${i}"]`).click();
      await page.locator(`.box-label[data-bin="${it.bin}"]`).click();
    }
  } else if (L.type === 'match') {
    for (const [k, p] of L.pairs.entries()) {
      await page.locator(`.tray .card[data-i="${state.cards.indexOf(p.expression)}"]`).click();
      await page.locator(`.slot[data-k="${k}"]`).click();
    }
  } else if (L.type === 'build' || L.type === 'pattern') {
    const used = new Set();
    const tokens = await page.evaluate((a) => window.aSaPlace.tokens(a), L.answer);
    for (const t of tokens) { const i = L.tiles.findIndex((x, j) => x === t && !used.has(j)); used.add(i); await page.locator(`.tiles .tile[data-i="${i}"]`).click(); }
  } else if (L.type === 'order') {
    for (let i = 0; i < state.steps.length; i++) await page.locator(`.pool .step[data-i="${i}"]`).click();
  } else if (L.type === 'compute') {
    const v = await page.evaluate(() => window.aSaPlace.answer());
    await page.locator(`.choice[data-v="${v}"]`).click();
    return;
  }
  await page.getByRole('button', { name: 'Vérifier' }).click();
}

test('every level can be solved through the screen, and progress is saved', async ({ page }) => {
  test.setTimeout(120_000);
  await fresh(page);
  const ids = await page.evaluate(() => window.aSaPlace.data.levels.map(L => L.id));
  for (const id of ids) {
    await go(page, id);
    await solveOpen(page);
    await expect(page.locator('#solved-h'), id).toHaveText('Rangé.');
  }
  await page.goto('./'); await page.reload();
  await expect(page.locator('.count')).toHaveText(`${ids.length} tiroirs rangés sur ${ids.length}`);
  await expect(page.locator('.all-done')).toBeVisible();
});

test('start: the first drawer, a misplaced card goes back to the table, no penalty', async ({ page }) => {
  await fresh(page);
  await page.getByRole('button', { name: 'Commencer le rangement' }).click();
  const L = await level(page, '1-1');
  await expect(page.locator('h1')).toHaveText(L.title);
  // put every card in the wrong box
  for (const [i, it] of L.items.entries()) {
    await page.locator(`#pile .card[data-i="${i}"]`).click();
    await page.locator(`.box-label[data-bin="${it.bin === 'litterale' ? 'numerique' : 'litterale'}"]`).click();
  }
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.locator('#status')).toContainText('revenues sur la table');
  await expect(page.locator('#pile .card')).toHaveCount(L.items.length);
  await solveOpen(page);
  await expect(page.locator('#solved-h')).toBeFocused();
  await expect(page.locator('.solved')).toContainText(L.explain.slice(0, 20));
  await page.getByRole('button', { name: 'Tiroir suivant' }).click();
  await expect(page.locator('h1')).toHaveText((await level(page, '1-2')).title);
});

test('build: an unfinished expression and a wrong one get specific, kind feedback', async ({ page }) => {
  await fresh(page); await go(page, '2-1');
  const L = await level(page, '2-1');
  const tap = async (t) => page.locator('.tiles .tile', { hasText: new RegExp(`^${t.replace(/[+×()]/g, '\\$&')}$`) }).first().click();
  await tap('2'); await tap('×');
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.locator('#status')).toContainText('ne se lit pas encore');
  await tap('j'); await tap('−'); await tap('5');
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.locator('#status')).toContainText(`donne ${L.checks[0].value}`);
  await page.getByRole('button', { name: 'Tout retirer' }).click();
  await expect(page.locator('.line .tile')).toHaveCount(0);
  // an equivalent order is accepted: 5 + j × 2
  for (const t of ['5', '+', 'j', '×', '2']) await tap(t);
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.locator('#solved-h')).toHaveText('Rangé.');
});

test('pattern: a wrong expression is checked against an actual figure', async ({ page }) => {
  await fresh(page); await go(page, '2-2');
  for (const t of ['4', '×', 'n']) await page.locator('.tiles .tile', { hasText: new RegExp(`^${t}$`) }).first().click();
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.locator('#status')).toContainText('Pour la figure 2, ton expression donne 8');
  await expect(page.locator('#status')).toContainText('cure-dents');
  await expect(page.locator('svg.figure')).toHaveAttribute('aria-label', /figure 3/);
});

test('order: lines placed wrong go back, the right start stays', async ({ page }) => {
  await fresh(page); await go(page, '2-3');
  const steps = await page.evaluate(() => window.aSaPlace.cur.state.steps);
  await page.locator('.pool .step[data-i="0"]').click();
  for (let i = steps.length - 1; i >= 1; i--) await page.locator(`.pool .step[data-i="${i}"]`).click();
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.locator('#status')).toContainText('priorité');
  await expect(page.locator('.ladder .step')).toHaveCount(1);
});

test('compute: a typical mistake is explained, then the right value solves it', async ({ page }) => {
  await fresh(page); await go(page, '3-3');
  const L = await level(page, '3-3');
  const wrong = L.choices.find(c => c.why);
  await page.locator(`.choice[data-v="${wrong.value}"]`).click();
  await expect(page.locator('#status')).toContainText(wrong.why.slice(0, 15).replace(/'/g, '’'));
  await expect(page.locator(`.choice[data-v="${wrong.value}"]`)).toBeDisabled();
  await solveOpen(page);
  await expect(page.locator('.steps')).toContainText('10 − 3²');
});

test('hints are free and change nothing', async ({ page }) => {
  await fresh(page); await go(page, '3-1');
  await page.getByRole('button', { name: 'Un indice' }).click();
  await expect(page.locator('#hint-text')).toBeVisible();
  await solveOpen(page);
  await expect(page.locator('#solved-h')).toHaveText('Rangé.');
});

test('keyboard only: Tab and Enter solve a sorting drawer', async ({ page }) => {
  await fresh(page); await go(page, '1-1');
  const L = await level(page, '1-1');
  for (const [i, it] of L.items.entries()) {
    await page.locator(`#pile .card[data-i="${i}"]`).focus(); await page.keyboard.press('Enter');
    await page.locator(`.box-label[data-bin="${it.bin}"]`).focus(); await page.keyboard.press('Enter');
  }
  await page.locator('#check').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#solved-h')).toBeFocused();
});

test('reset asks twice before erasing', async ({ page }) => {
  await fresh(page); await go(page, '1-3'); await solveOpen(page);
  await page.goto('./'); await expect(page.locator('.count')).toContainText('1 tiroir rangé');
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await expect(page.locator('#reset')).toHaveText('Vraiment tout effacer ?');
  await page.locator('#reset').click();
  await expect(page.locator('.count')).toContainText('0 tiroir rangé');
});

for (const scheme of ['light', 'dark']) {
  test(`accessibility (axe), ${scheme}: house and one level of each kind, before and after solving`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await fresh(page);
    expect(await axe(page), 'house').toEqual([]);
    for (const id of ['1-1', '1-2', '2-1', '2-2', '2-3', '1-3']) {
      await go(page, id); expect(await axe(page), id).toEqual([]);
      await solveOpen(page); expect(await axe(page), `${id} solved`).toEqual([]);
    }
  });
}

test('phone: nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await fresh(page);
  for (const id of ['', '1-2', '2-1', '2-2', '2-3', '3-1', '3-3']) {
    await page.goto(`./${id ? `#${id}` : ''}`); await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), id || 'house').toBeLessThanOrEqual(360);
  }
});

test('privacy: no requests to other sites; the footer links back to Extra Credit in French', async ({ page }) => {
  const outside = [];
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1')) outside.push(r.url()); });
  await fresh(page); await go(page, '3-2');
  expect(outside).toEqual([]);
  await expect(page.locator('.foot a').first()).toHaveAttribute('href', 'https://extracredit.games/fr/');
  await expect(page.locator('.foot')).toContainText('Progression gardée sur l’appareil');
  await expect(page.locator('.foot a').last()).toHaveAttribute('href', 'https://extracredit.games/fr/a-propos/#feedback');
});

test('À propos links to the research behind the games', async ({ page }) => {
  await fresh(page);
  await expect(page.locator('section.about a', { hasText: 'travaux de recherche publiés' })).toHaveAttribute('href', 'https://extracredit.games/fr/recherche/');
});

test('À propos says clearing browser data clears progress too', async ({ page }) => {
  await fresh(page);
  await expect(page.locator('section.about')).toContainText('Effacer l’historique ou les données du navigateur efface aussi ta progression et tes réglages dans ce jeu, et les explications du début réapparaissent.');
});
