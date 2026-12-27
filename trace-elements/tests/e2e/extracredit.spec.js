// extracredit.games umbrella site (served from ../extracredit/public by the Playwright web server).
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const axe = async (page) => (await new AxeBuilder({ page })
  .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze())
  .violations.map(v => `${v.id}: ${v.help} e.g. ${v.nodes[0]?.target}`);

test('home: tagline, the English study games, and links', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Extra Credit Games');
  await expect(page.locator('.lede')).toHaveText('Free games for curious students.');
  expect(await page.locator('body').innerText()).not.toContain('Free, forever');
  await expect(page.locator('.study-lede')).toHaveText('Classic games with quick study questions between moves.');
  // English track only, grouped by stage; empty stages are hidden
  await expect(page.locator('.stage h3')).toHaveText(['High school · Grades 9–12 (ages 14–18)']);
  await expect(page.getByText(/Middle school/)).toHaveCount(0);
  await expect(page.locator('.game')).toHaveCount(2);
  await expect(page.getByRole('link', { name: /Trace Elements/ })).toHaveAttribute('href', '/trace-elements/');
  await expect(page.getByRole('link', { name: /Cellitaire/ }).first()).toHaveAttribute('href', 'https://cellitaire.com/');
  await expect(page.locator('a.game[href="/expedition/"], a.game[href="/a-sa-place/"]')).toHaveCount(0);
  await expect(page.locator('.other-track a')).toHaveAttribute('href', '/fr/#study');
  for (const href of ['/about/#how', '/about/#teachers', '/about/#story']) {
    await expect(page.locator(`a[href="${href}"]`)).toHaveCount(1);
  }
  for (const badge of ['No ads', 'No paywall', 'No accounts', 'Progress stays on your device']) {
    await expect(page.getByText(badge, { exact: true })).toBeVisible();
  }
});

test('home: adult links line up', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.startsWith('mobile'), 'columns stack on phones');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const ys = await page.locator('.adults a').evaluateAll(as => as.map(a => a.getBoundingClientRect().y));
  expect(ys).toHaveLength(3);
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2);
});

test('home: phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const xs = await page.locator('.games a').evaluateAll(as => as.map(a => Math.round(a.getBoundingClientRect().x)));
  expect(xs[0]).toBe(xs[1]);
  const top = await page.locator('.daily-top').boundingBox();
  expect(top.x + top.width).toBeLessThanOrEqual(375);
});

test('home: axe light and dark', async ({ page }) => {
  await page.goto('/');
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await axe(page)).toEqual([]);
});

test('about: sections and anchors', async ({ page }) => {
  await page.goto('/about/');
  for (const id of ['how', 'teachers', 'story', 'privacy', 'questions', 'feedback', 'code']) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
  }
  await expect(page.getByText(/Cellitaire started when my daughter’s friend asked/)).toBeVisible();
  await expect(page.getByText(/https:\/\/extracredit\.games\/trace-elements\/\?topics=/)).toBeVisible();
  await expect(page.locator('a[href="/about/trace-elements/"]')).toHaveCount(1);
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
});

test('about: axe light and dark', async ({ page }) => {
  await page.goto('/about/');
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await axe(page)).toEqual([]);
});

test('about: claims are attributed to the right game', async ({ page }) => {
  await page.goto('/about/');
  const items = await page.locator('#how li, #how p').allInnerTexts();
  const free = items.find(t => /always open to read/i.test(t));
  expect(free).toBeTruthy();
  expect(free).not.toMatch(/Cell Atlas[^.]*always open|always open[^.]*Cell Atlas/); // Cellitaire's Atlas unlocks as you play
  const off = items.find(t => /turn questions/i.test(t));
  expect(off).toMatch(/Trace Elements/);                  // only Trace Elements can turn questions off / ask any time
  const why = items.find(t => /wrong options/i.test(t));
  expect(why).toMatch(/Trace Elements/);                  // per-option feedback is Trace Elements'
});

// Text drawn straight on the graph paper: axe can't judge contrast over a background image,
// so compute it against both the paper and the grid-line colour, in both colour schemes.
for (const scheme of ['light', 'dark']) {
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/', '/support/', '/fr/soutenir/', '/research/', '/fr/recherche/']) {
    test(`contrast on graph paper: ${path} ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(path);
      const failures = await page.evaluate(() => {
        const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
        const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
        const probe = (v) => { const d = document.createElement('div'); d.style.color = `var(${v})`; document.body.append(d); const c = rgb(getComputedStyle(d).color); d.remove(); return c; };
        const backs = [probe('--paper'), probe('--grid')];
        const sel = '.lang a, .lang span, .daily-top a, h1, h1 sup, .lede, main > h2, .more, .more a, .signoff, .adults h3, .adults p, .adults a, footer, footer a, article h2, article p, article li, article a';
        const out = [];
        for (const el of document.querySelectorAll(sel)) {
          if (el.closest('.game, table, .example, .promises, .give')) continue; // own solid backgrounds: axe checks these
          const cs = getComputedStyle(el);
          const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
          const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
          const worst = Math.min(...backs.map(b => ratio(rgb(cs.color), b)));
          if (worst < need) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${worst.toFixed(2)} < ${need}`);
        }
        return out;
      });
      expect(failures).toEqual([]);
    });
  }
}

test('about: precise wording', async ({ page }) => {
  await page.goto('/about/');
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/daily streaks/);                  // Cellitaire has a 3-in-a-row bonus
  expect(text).not.toMatch(/"Report a problem" link/);        // it's a fold-out option, not a link
  expect(text).toMatch(/In Trace Elements[^.]*balanced equations/); // the detailed checks are Trace Elements'
});

test('about: its own share preview and dark toolbar colour', async ({ page }) => {
  for (const path of ['/', '/about/']) {
    await page.goto(path);
    await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute('content', '#15181b');
  }
  await page.goto('/about/');
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'About Extra Credit Games');
  await expect(page.locator('meta[property="og:description"]')).not.toHaveAttribute('content', 'Classic games with quick study questions between moves.');
});

test('about: phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/about/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('privacy wording: no tracking, hosting and visit counts are disclosed, no absolute claims', async ({ page }) => {
  for (const path of ['/', '/about/']) {
    await page.goto(path);
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/No data collected|no analytics/i);   // we do count visits
  }
  await page.goto('/about/');
  const privacy = await page.locator('#privacy').innerText();
  expect(privacy).toMatch(/no tracking/i);
  expect(privacy).toMatch(/Cloudflare.*IP addresses/);
  expect(privacy).toMatch(/how many times pages are visited/);
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/', '/trace-elements/']) {
    await page.goto(path);
    expect(await page.content(), path).not.toMatch(/personal data|donnée personnelle|never collect personal|Nothing a student types/i);
  }
});

test('feedback: About EN/FR offer the private email, not GitHub; footers link there', async ({ page }) => {
  for (const [path, home, label] of [['/about/', '/', 'Feedback'], ['/fr/a-propos/', '/fr/', 'Remarques']]) {
    await page.goto(path);
    const fb = page.locator('#feedback');
    await expect(fb.locator('a[href="mailto:feedback@extracredit.games"]')).toHaveCount(1);
    await expect(fb.locator('a[href*="github.com"]')).toHaveCount(0);
    await page.goto(home);
    await expect(page.locator('footer').getByRole('link', { name: label })).toHaveAttribute('href', `${path}#feedback`);
  }
});

test('home EN/FR: no sideways scrolling on a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ['/', '/fr/']) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});

test('home: each stage’s tiles sit side by side on a laptop', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.startsWith('mobile'), 'tiles stack on phones');
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const path of ['/', '/fr/']) {
    await page.goto(path);
    const ys = await page.locator('.game').evaluateAll(as => as.map(a => Math.round(a.getBoundingClientRect().y)));
    expect(ys, path).toHaveLength(2); expect(ys[0], path).toBe(ys[1]);
  }
});

test('about: covers Expédition SVT accurately', async ({ page }) => {
  await page.goto('/about/');
  const how = await page.locator('#how').innerText();
  expect(how).toMatch(/Expédition SVT/);
  expect(how).not.toMatch(/^Students choose how often questions appear/m);
  await expect(page.locator('#teachers')).toContainText('Expédition SVT');
  await expect(page.locator('#teachers')).toContainText('cinquième');
  await expect(page.locator('#story')).toContainText('Expédition SVT');
  await expect(page.locator('meta[name="description"]')).not.toHaveAttribute('content', /\(none\)/);
});

// ---------- French pages ----------
const PAIRS = [['/', '/fr/'], ['/about/', '/fr/a-propos/'], ['/support/', '/fr/soutenir/']];

test('language switch links each page to its counterpart, both ways', async ({ page }) => {
  for (const [en, fr] of PAIRS) {
    await page.goto(en);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.lang a[hreflang="fr"]')).toHaveAttribute('href', fr);
    await expect(page.locator('.lang [aria-current="page"]')).toHaveText('English');
    await page.goto(fr);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('.lang a[hreflang="en"]')).toHaveAttribute('href', en);
    await expect(page.locator('.lang [aria-current="page"]')).toHaveText('Français');
    for (const path of [en, fr]) {
      await page.goto(path);
      await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', `https://extracredit.games${en}`);
      await expect(page.locator('link[rel="alternate"][hreflang="fr"]')).toHaveAttribute('href', `https://extracredit.games${fr}`);
      await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute('href', `https://extracredit.games${en}`);
    }
  }
});

test('fr home: French tagline, the French track only, a link to the English games', async ({ page }) => {
  await page.goto('/fr/');
  await expect(page.locator('.lede')).toHaveText('Des jeux gratuits pour les élèves curieux.');
  await expect(page.locator('.stage h3')).toHaveText(['Collège · de la 6e à la 3e (11 à 15 ans)']);
  await expect(page.getByText(/Lycée/)).toHaveCount(0);
  await expect(page.locator('.game')).toHaveCount(2);
  await expect(page.locator('a.game[href="/expedition/"]')).toBeVisible();
  await expect(page.locator('a.game[href="/a-sa-place/"]')).toBeVisible();
  await expect(page.locator('a.game[href="/trace-elements/"], a.game[href="https://cellitaire.com/"]')).toHaveCount(0);
  await expect(page.locator('.other-track a')).toHaveAttribute('href', '/#study');
  await expect(page.locator('.other-track')).toContainText(/en anglais/i);
  await expect(page.locator('.daily-top')).toContainText('en anglais');
  for (const id of ['how', 'teachers', 'story']) await expect(page.locator(`a[href="/fr/a-propos/#${id}"]`)).toHaveCount(1);
  for (const badge of ['Sans pub', 'Sans abonnement', 'Sans compte', 'Progression gardée sur l’appareil']) await expect(page.getByText(badge, { exact: true })).toBeVisible();
});

test('fr about: the same sections, in the same order, as the English page', async ({ page }) => {
  const ids = async (path) => { await page.goto(path); return page.locator('article section').evaluateAll(ss => ss.map(s => s.id)); };
  const en = await ids('/about/');
  expect(en.length).toBeGreaterThanOrEqual(6);
  expect(await ids('/fr/a-propos/')).toEqual(en);
  const count = async (path, sel) => { await page.goto(path); return page.locator(sel).count(); };
  for (const sel of ['article li', 'article table tr', 'article a']) expect(await count('/fr/a-propos/', sel), sel).toBe(await count('/about/', sel));
});

test('fr about: privacy, AI note and back link in French', async ({ page }) => {
  await page.goto('/fr/a-propos/');
  const privacy = await page.locator('#privacy').innerText();
  expect(privacy).toMatch(/pas de suivi/);
  expect(privacy).toMatch(/Cloudflare.*adresse IP/);
  expect(privacy).toMatch(/combien de fois les pages sont visitées/);
  await expect(page.locator('#questions')).toContainText('écrites avec l’aide d’outils d’IA');
  await expect(page.locator('a[href="/fr/"]').first()).toBeVisible();
  expect(await page.locator('main').innerText()).not.toMatch(/ [:;!?»]/); // French spacing uses narrow no-break spaces
});

test('fr pages: axe light and dark, and phone layout', async ({ page }) => {
  for (const path of ['/fr/', '/fr/a-propos/']) {
    await page.goto(path);
    expect(await axe(page), path).toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await axe(page), `${path} dark`).toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(375);
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

test('fr home: adult links line up', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.startsWith('mobile'), 'columns stack on phones');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/fr/');
  const ys = await page.locator('.adults a').evaluateAll(as => as.map(a => a.getBoundingClientRect().y));
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2);
});

test('about: wording fixes (one "and", three games checked)', async ({ page }) => {
  await page.goto('/about/');
  await expect(page.locator('meta[name="description"]')).not.toHaveAttribute('content', /and and/);
  await expect(page.locator('#questions')).not.toContainText('Both games');
});

test('language switch: the language being shown is underlined, the other is not', async ({ page }) => {
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/', '/support/', '/fr/soutenir/']) {
    await page.goto(path);
    const border = (sel) => page.locator(sel).evaluate(el => parseFloat(getComputedStyle(el).borderBottomWidth) + (getComputedStyle(el).textDecorationLine.includes('underline') ? 1 : 0));
    expect(await border('.lang [aria-current="page"]'), path).toBeGreaterThan(0);
    expect(await border('.lang a'), path).toBe(0);
  }
});

test('no "wrong answers never cost anything" phrasing on any page', async ({ page }) => {
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/', '/support/', '/fr/soutenir/']) {
    await page.goto(path);
    expect(await page.locator('body').innerText(), path).not.toMatch(/never cost|ne coûte jamais|ne te coûte/i);
  }
});

test('no "rewards" wording; wrong answers are described as not counting against the score', async ({ page }) => {
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/', '/support/', '/fr/soutenir/']) {
    await page.goto(path);
    expect(await page.locator('body').innerText(), path).not.toMatch(/reward|récompense/i);
  }
  await page.goto('/about/');
  await expect(page.locator('#how')).toContainText("Wrong answers don't count against a player's score.");
  await page.goto('/fr/a-propos/');
  await expect(page.locator('#how')).toContainText('Les mauvaises réponses ne font pas baisser le score.');
});

test('every site page uses the star logo as its icon, and the icon files load', async ({ page, request }) => {
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/', '/support/', '/fr/soutenir/']) {
    await page.goto(path);
    const hrefs = await page.locator('link[rel~="icon"], link[rel="apple-touch-icon"]').evaluateAll(ls => ls.map(l => l.getAttribute('href')));
    expect(hrefs, path).toEqual(['/favicon.ico', '/icons/icon-192.png', '/icons/apple-touch-icon.png']);
  }
  for (const f of ['/favicon.ico', '/icons/icon-192.png', '/icons/apple-touch-icon.png']) {
    const r = await request.get(f);
    expect(r.status(), f).toBe(200);
    expect((await r.body()).length, f).toBeGreaterThan(1000);
  }
});

test('home pages: the star badge sits beside the title, decorative, and fits a phone', async ({ page }) => {
  for (const path of ['/', '/fr/']) {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    const img = page.locator('.brand img');
    await expect(img).toHaveAttribute('alt', '');
    await expect(page.locator('.brand h1')).toHaveText('Extra Credit Games');
    expect(await img.evaluate(i => i.complete && i.naturalWidth > 100), path).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    const [b, l] = await Promise.all([page.locator('.brand').boundingBox(), page.locator('.lang').boundingBox()]);
    expect(b.y >= l.y + l.height || b.x + b.width <= l.x, `${path}: title clear of the language switch`).toBe(true);
  }
});

test('shared links show the Extra Credit card (Trace Elements keeps its own), and the file is a real 1200×630 image', async ({ page, request }) => {
  const card = 'https://extracredit.games/og-card.jpg';
  for (const path of ['/', '/about/', '/support/', '/fr/', '/fr/a-propos/', '/fr/soutenir/', '/expedition/', '/a-sa-place/']) {
    await page.goto(path);
    await expect(page.locator('meta[property="og:image"]'), path).toHaveAttribute('content', card);
    await expect(page.locator('meta[name="twitter:card"]'), path).toHaveAttribute('content', 'summary_large_image');
    await expect(page.locator('meta[property="og:image:alt"]'), path).toHaveAttribute('content', /Extra Credit/);
  }
  const r = await request.get('/og-card.jpg');
  expect(r.status()).toBe(200);
  const b = await r.body();
  expect(b.length).toBeLessThan(200_000);
  expect([b[0], b[1]]).toEqual([0xff, 0xd8]);
});

test('each game footer links home with the star badge', async ({ page }) => {
  for (const path of ['/trace-elements/', '/expedition/', '/a-sa-place/']) {
    await page.goto(path);
    const img = page.locator('img.ec-badge');
    await expect(img, path).toHaveCount(1);
    await expect(img).toHaveAttribute('alt', '');
    await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth > 0), { message: path }).toBe(true);
    expect(await img.evaluate(i => i.closest('a')?.getAttribute('href')), path).toMatch(/^(\/|\.\.\/|https:\/\/extracredit\.games\/(fr\/)?)$/);
  }
});

const KOFI = 'https://ko-fi.com/extracreditgames';

test('support pages: plain Ko-fi link, no scripts, no prices, same sections in English and French', async ({ page }) => {
  const shape = async (path) => {
    await page.goto(path);
    await expect(page.locator('a.give')).toHaveAttribute('href', KOFI);
    expect(await page.locator('script, iframe').count(), path).toBe(0);
    const text = await page.locator('main').innerText();
    expect(text, path).not.toMatch(/[$€£]\s?\d|\d\s?[$€£]/);
    return { ids: await page.locator('article section').evaluateAll(s => s.map(x => x.id)), li: await page.locator('article li').count(), a: await page.locator('article a').count() };
  };
  const en = await shape('/support/');
  expect(en.ids).toEqual(['give', 'commission', 'privacy']);
  expect(await shape('/fr/soutenir/')).toEqual(en);
  await page.goto('/support/');
  await expect(page.locator('#privacy')).toContainText('never sees your card details');
  await expect(page.locator('#give')).toContainText('Giving doesn\'t unlock anything');
});

test('support pages: axe light and dark, phone layout', async ({ page }) => {
  for (const path of ['/support/', '/fr/soutenir/']) {
    await page.goto(path);
    expect(await axe(page), path).toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await axe(page), `${path} dark`).toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(375);
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

test('support is linked quietly from the home and About pages, and never from inside a game', async ({ page }) => {
  for (const [path, target] of [['/', '/support/'], ['/about/', '/support/'], ['/fr/', '/fr/soutenir/'], ['/fr/a-propos/', '/fr/soutenir/']]) {
    await page.goto(path);
    expect(await page.locator(`a[href="${target}"]`).count(), path).toBe(1);
    expect(await page.locator(`a[href^="${KOFI}"]`).count(), path).toBe(0);
  }
  await page.goto('/about/');
  await expect(page.locator('#privacy')).toContainText('Ko-fi');
  await page.goto('/fr/a-propos/');
  await expect(page.locator('#privacy')).toContainText('Ko-fi');
  for (const path of ['/trace-elements/', '/expedition/']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const html = await page.content();
    expect(html, path).not.toMatch(/ko-fi|strike\.me|bitcoin|\/support\/|soutenir|donat|coup de pouce/i);
  }
});

test('support pages: a plain Lightning address and Strike link for bitcoin tips, in English and French', async ({ page }) => {
  for (const path of ['/support/', '/fr/soutenir/']) {
    await page.goto(path);
    await expect(page.locator('.addr', { hasText: 'ecgames@strike.me' }), path).toHaveCount(1);
    await expect(page.locator('a[href="https://strike.me/@ecgames"]'), path).toHaveCount(1);
    await expect(page.locator('#privacy'), path).toContainText('Strike');
    expect(await page.locator('script[src*="strike"]').count(), path).toBe(0);
  }
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/']) {
    await page.goto(path);
    expect(await page.locator('a[href*="strike.me"]').count(), path).toBe(0);
  }
});

test('home pages: a line at the top points to The Daily Extra; old /daily links forward there', async ({ page, request }) => {
  for (const [path, text] of [['/', 'Looking for The Daily Extra? →'], ['/fr/', 'Vous cherchez The Daily Extra\u202f? (en anglais) →']]) {
    for (const width of [320, 375, 1024]) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(path);
      const link = page.locator('.daily-top a');
      await expect(link, path).toHaveCount(1);
      await expect(link).toHaveText(text);
      await expect(link).toHaveAttribute('href', 'https://dailyextra.fun/');
      await expect(page.locator('a[href="https://dailyextra.fun/"]'), `${path}: one link, not two`).toHaveCount(1);
      await expect(page.locator('.daily-strip')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} ${width}`).toBeLessThanOrEqual(width);
      const [d, b, l] = await Promise.all(['.daily-top', '.brand', '.lang'].map(s => page.locator(s).boundingBox()));
      expect(d.y + d.height <= b.y, `${path} ${width}: above the title`).toBe(true);
      const apart = d.y >= l.y + l.height || l.y >= d.y + d.height || d.x + d.width <= l.x || l.x + l.width <= d.x;
      expect(apart, `${path} ${width}: clear of the language switch`).toBe(true);
    }
    expect(await page.locator('a[href^="/daily"], script[src^="/daily"]').count(), path).toBe(0);
    await expect(page.locator('body')).not.toContainText('A Little Extra');
  }
  for (const path of ['/about/', '/fr/a-propos/']) { await page.goto(path); await expect(page.locator('#story a[href="https://dailyextra.fun/"]')).toHaveCount(1); }
  const redirects = await (await request.get('/_redirects')).text();
  expect(redirects).toContain('/daily https://dailyextra.fun/ 301');
  expect(redirects).toContain('/daily/* https://dailyextra.fun/:splat 301');
  expect((await request.get('/daily/')).status(), 'the old copy is gone').toBe(404);
});

test('the business is called Extra Credit Games everywhere, and the support page uses one font', async ({ page }) => {
  for (const path of ['/', '/about/', '/support/', '/fr/', '/fr/a-propos/', '/fr/soutenir/', '/expedition/', '/a-sa-place/']) {
    await page.goto(path);
    const text = await page.evaluate(() => document.title + ' ' + document.body.innerText + ' ' + [...document.querySelectorAll('meta[content]')].map(m => m.content).join(' '));
    expect(text.match(/Extra Credit(?! Games)/g), path).toBeNull();
  }
  for (const path of ['/support/', '/fr/soutenir/']) {
    await page.goto(path);
    const fonts = await page.evaluate(() => new Set([...document.querySelectorAll('main *')].map(e => getComputedStyle(e).fontFamily)).size);
    expect(fonts, path).toBe(1);
  }
});

test('about pages describe À sa place in both languages', async ({ page }) => {
  await page.goto('/about/');
  await expect(page.locator('#teachers')).toContainText('À sa place is in French, for cinquième maths');
  await expect(page.locator('#story')).toContainText('Expédition SVT and À sa place');
  await page.goto('/fr/a-propos/');
  await expect(page.locator('#teachers')).toContainText('produire et utiliser une expression littérale');
  await expect(page.locator('#story')).toContainText('Expédition SVT et À sa place');
});

test('The Science of You (rough version): unlisted, plays through every card, cites every answer, accessible', async ({ page }) => {
  const errors = [], outside = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1')) outside.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('a[href*="science-of-you"]')).toHaveCount(0);
  await page.goto('/lab/science-of-you/');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
  // The cards load from cards.json (sample cards in CI). Play every pack from the start screen.
  await expect(page.locator('#screen .packs button').first()).toBeVisible();
  const packs = await page.evaluate(() => window.scienceOfYou.PACKS);
  expect(packs.length).toBeGreaterThan(1);
  for (const pack of packs) {
  await page.goto('/lab/science-of-you/');
  await page.getByRole('button', { name: new RegExp(pack.title) }).click();
  const cards = (await page.evaluate(() => window.scienceOfYou.CARDS)).filter(c => c.pack === pack.id);
  expect(cards.length).toBeGreaterThan(0);
  for (const c of cards) {
    if (c.figure) await expect(page.locator('.exp svg[role=img]')).toHaveAttribute('aria-label', c.figure.label);
    expect((await page.locator('#screen').innerText()).trim().split(/\s+/).length, c.learned).toBeLessThanOrEqual(40);
    expect(await page.locator('#screen').innerText(), c.learned).not.toMatch(/null|undefined/);
    if (c.kind === 'slider') { await page.locator('#guess').fill('30'); await page.getByRole('button', { name: 'Check my guess' }).click(); }
    else if (c.kind === 'choice') await page.locator('.options button').first().click();
    else await page.getByRole('button', { name: /Myth/ }).click();
    if (c.kind === 'slider') await expect(page.locator('.reveal .verdict')).toHaveCount(0);
    else await expect(page.locator('.reveal .verdict')).toBeVisible();
    await expect(page.locator('.reveal .takeaway')).toHaveText(c.learned);
    await expect(page.locator('details.more')).toHaveCount(1);
    await page.locator('.reveal details.more summary').click();
    await expect(page.locator('.reveal details.more .src')).toContainText(/\(\d{4}\)/);
    expect(await axe(page)).toEqual([]);
    await page.locator('.reveal button.primary').click();
  }
  await expect(page.getByRole('heading', { name: 'That’s the round.' })).toBeVisible();
  await expect(page.locator('.refs li')).toHaveCount(new Set(cards.flatMap(c => c.src)).size);
  for (const a of await page.locator('.refs a').all()) expect(await a.getAttribute('href')).toMatch(/^https:\/\/doi\.org\/10\./);
  }
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test('The Science of You slider shows the guess and the answer, with no verdict on closeness', async ({ page }) => {
  await page.route('**/lab/science-of-you/cards.json', route => route.fulfill({ json: {
    refs: { t: { cite: 'Test (2000)', doi: null, r: ['Test. ', 'Title', '.'] } },
    cards: [{ kind: 'slider', topic: 'Test', learned: 'Test.', q: 'What share?', setup: ['One.', 'Two.'], ask: 'What share?', actual: 25, actualText: 'about 1 in 4', usual: 50, usualText: 'about half', usualLabel: 'What people guessed', explain: 'Because.', src: ['t'] }],
  } }));
  await page.goto('/lab/science-of-you/');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.locator('#guess').fill('25');
  await page.getByRole('button', { name: 'Check my guess' }).click();
  await expect(page.locator('.reveal .row .lab')).toHaveText(['What people guessedabout half', 'Your call25%', 'What the study foundabout 1 in 4']);
  await expect(page.locator('.reveal .verdict')).toHaveCount(0);
  await expect(page.locator('.reveal')).not.toContainText(/within|off by|points|closer/i);
  await expect(page.locator('#live')).toHaveText('Your call: 25%. The study found about 1 in 4. Test.');
});

// The real content is private: the public repo has only content-sample. Check whichever folders are here.
async function scienceOfYouContent() {
  const { readFileSync, existsSync } = await import('node:fs');
  return ['content', 'content-sample']
    .map(dir => ({ dir, url: new URL(`../../../extracredit/${dir}/science-of-you.json`, import.meta.url) }))
    .filter(({ url }) => existsSync(url))
    .map(({ dir, url }) => ({ dir, text: readFileSync(url, 'utf8') }));
}

test('The Science of You cards use American English', async () => {
  const found = await scienceOfYouContent();
  expect(found.length).toBeGreaterThan(0);
  for (const { dir, text } of found) expect(text, dir).not.toMatch(/\bmaths\b/i);
});

test('The Science of You study cards have a short question of at most 25 words', async () => {
  for (const { dir, text } of await scienceOfYouContent()) {
    const data = JSON.parse(text);
    for (const c of data.cards.filter(c => c.kind !== 'myth')) {
      expect(typeof c.q, `${dir}: ${c.learned}`).toBe('string');
      expect(c.q.trim().split(/\s+/).length, `${dir}: ${c.q}`).toBeLessThanOrEqual(25);
    }
  }
});

test('The Science of You opens each card with a short question; one Tell me more fold holds the details', async ({ page }) => {
  const figure = { type: 'lines', label: 'Test figure.', caption: 'Test caption.', left: 50, right: [['X', 30], ['Y', 50], ['Z', 70]] };
  await page.route('**/lab/science-of-you/cards.json', route => route.fulfill({ json: {
    refs: { t: { cite: 'Test (2000)', doi: null, r: ['Test. ', 'Title', '.'] } },
    cards: [
      { kind: 'slider', topic: 'Alpha', learned: 'Slider takeaway.', q: 'Students did a thing in a room. What share of them noticed it?', setup: ['A long experiment description goes here with many words.', 'Second sentence of the experiment.'], ask: 'Old ask.', actual: 25, actualText: 'about 1 in 4', usual: 50, usualText: 'about half', usualLabel: 'What people guessed', explain: 'Slider explanation.', src: ['t'] },
      { kind: 'choice', topic: 'Beta', learned: 'Choice takeaway.', q: 'Which line matched?', setup: ['Setup one.', 'Setup two.'], figure, ask: 'Old ask.', options: ['A', 'B', 'C'], answer: 0, explain: 'Choice explanation.', src: ['t'] },
      { kind: 'myth', topic: 'Gamma', learned: 'Myth takeaway.', claim: 'A claim.', fact: false, explain: 'Myth explanation.', src: ['t'] },
    ],
  } }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/lab/science-of-you/');
  const intro = page.locator('#screen p.muted');
  await expect(intro).toHaveCount(1);
  expect((await intro.innerText()).trim().split(/\s+/).length).toBeLessThanOrEqual(25);
  await page.getByRole('button', { name: 'Start' }).click();
  const words = async () => (await page.locator('#screen').innerText()).trim().split(/\s+/).length;
  const checkEnding = async (learned, explain, setup) => {
    await expect(page.locator('.reveal .takeaway')).toHaveText(learned);
    await expect(page.locator('details.more')).toHaveCount(1);
    const why = page.locator('.reveal .takeaway + details.more');
    await expect(why.locator('summary')).toHaveText('Tell me more');
    await expect(why).not.toHaveAttribute('open', '');
    await expect(why.locator('.src')).toBeHidden();
    await expect(page.locator('#live')).toContainText(learned);
    await why.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(why.getByText(explain)).toBeVisible();
    await expect(why.locator('.src')).toBeVisible();
    if (setup) await expect(why.getByText(setup)).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.locator('.reveal button.primary').click();
  };
  // Slider: question first, experiment folded.
  await expect(page.locator('p.ask')).toHaveText('Students did a thing in a room. What share of them noticed it?');
  await expect(page.locator('details.more')).toHaveCount(1);
  await expect(page.locator('details.more summary')).toHaveText('Tell me more');
  await expect(page.locator('details.more')).not.toHaveAttribute('open', '');
  await expect(page.locator('details.more').getByText('Slider explanation.')).toHaveCount(0);
  await expect(page.getByText('A long experiment description')).toBeHidden();
  expect(await words()).toBeLessThanOrEqual(40);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await axe(page)).toEqual([]);
  await page.locator('details.more summary').click();
  await expect(page.getByText('A long experiment description')).toBeVisible();
  await page.getByRole('button', { name: 'Check my guess' }).click();
  await checkEnding('Slider takeaway.', 'Slider explanation.', 'A long experiment description goes here with many words.');
  // Choice with a figure: the figure stays visible outside the fold.
  await expect(page.locator('p.ask')).toHaveText('Which line matched?');
  await expect(page.locator('.exp svg[role=img]')).toBeVisible();
  await expect(page.locator('details.more svg')).toHaveCount(0);
  await page.locator('.options button').first().click();
  await checkEnding('Choice takeaway.', 'Choice explanation.');
  // Myth: same ending.
  await page.getByRole('button', { name: /Myth/ }).click();
  await checkEnding('Myth takeaway.', 'Myth explanation.');
});

test('The Science of You keeps keyboard focus on the result after answering, with one Tell me more fold under the takeaway', async ({ page }) => {
  await page.route('**/lab/science-of-you/cards.json', route => route.fulfill({ json: {
    refs: { t: { cite: 'Test (2000)', doi: null, r: ['Test. ', 'Title', '.'] } },
    cards: [
      { kind: 'slider', topic: 'A', learned: 'One.', q: 'What share?', setup: ['S.'], actual: 25, actualText: '25%', explain: 'E.', src: ['t'] },
      { kind: 'choice', topic: 'B', learned: 'Two.', q: 'Which?', setup: ['S.'], options: ['A', 'B'], answer: 0, explain: 'E.', src: ['t'] },
      { kind: 'myth', topic: 'C', learned: 'Three.', claim: 'C.', fact: false, explain: 'E.', src: ['t'] },
    ],
  } }));
  await page.goto('/lab/science-of-you/');
  await page.getByRole('button', { name: 'Start' }).click();
  const check = async () => {
    expect(await page.evaluate(() => !!document.activeElement?.closest('.reveal'))).toBe(true);
    await expect(page.locator('details.more')).toHaveCount(1);
    await expect(page.locator('.reveal .takeaway + details.more')).toHaveCount(1);
    await page.locator('.reveal button.primary').click();
  };
  await page.getByRole('button', { name: 'Check my guess' }).focus();
  await page.keyboard.press('Enter');
  await check();
  await page.locator('.options button').first().focus();
  await page.keyboard.press('Enter');
  await check();
  await page.getByRole('button', { name: /Myth/ }).focus();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => !!document.activeElement?.closest('.reveal'))).toBe(true);
});

test('The Science of You comes in packs: pick one, play only its cards, then the other pack is offered', async ({ page }) => {
  const card = (pack, n) => ({ kind: 'myth', topic: 'T', pack, learned: `${pack} takeaway ${n}.`, claim: `${pack} claim ${n}.`, fact: true, explain: 'E.', src: [pack] });
  await page.route('**/lab/science-of-you/cards.json', route => route.fulfill({ json: {
    refs: { a: { cite: 'A (2000)', doi: null, r: ['A. ', 'Title', '.'] }, b: { cite: 'B (2001)', doi: null, r: ['B. ', 'Title', '.'] } },
    packs: [{ id: 'a', title: 'First pack', hook: 'Is the first one true?' }, { id: 'b', title: 'Second pack', hook: 'What about the second?' }],
    cards: [card('a', 1), card('b', 1), card('a', 2)],
  } }));
  await page.goto('/lab/science-of-you/');
  await expect(page.locator('#screen p.muted')).toHaveText('Guess what real studies found.');
  await expect(page.locator('.packs button .pack-title')).toHaveText(['First pack', 'Second pack']);
  await expect(page.locator('.packs button .pack-hook')).toHaveText(['Is the first one true?', 'What about the second?']);
  await expect(page.locator('.packs')).not.toContainText(/card/);
  await expect(page.locator('.packs button.primary')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^First pack\s+Is the first one true\?$/ })).toHaveCount(1);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /First pack/ }).click();
  await expect(page.locator('#step')).toHaveText('1 of 2');
  await expect(page.locator('.claim')).toHaveText('a claim 1.');
  for (let k = 0; k < 2; k++) { await page.getByRole('button', { name: /Fact/ }).click(); await page.locator('.reveal button.primary').click(); }
  await expect(page.locator('.learned li')).toHaveText(['1a takeaway 1.', '2a takeaway 2.']);
  await expect(page.getByRole('heading', { name: 'The Research' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'References' })).toHaveCount(0);
  await expect(page.locator('.refs li')).toHaveCount(1);
  // The footer already links home, so the end screen doesn't repeat it.
  await expect(page.locator('a[href="/"]')).toHaveCount(1);
  // With two packs, neither end button is a solid black one: the round is over, nothing is pushed.
  await expect(page.locator('.end-actions button')).toHaveText(['Play the other pack', 'Play again']);
  await expect(page.locator('.end-actions button.primary')).toHaveCount(0);
  await page.getByRole('button', { name: 'Play the other pack' }).click();
  await expect(page.locator('#step')).toHaveText('1 of 1');
  await expect(page.locator('.claim')).toHaveText('b claim 1.');
  // A teacher's link to one pack shows only that pack.
  await page.goto('/lab/science-of-you/?pack=b');
  await expect(page.locator('.packs button')).toHaveText([/Second pack/]);
  await page.goto('/lab/science-of-you/?pack=nope');
  await expect(page.locator('.packs button')).toHaveCount(2);
});

test('The Science of You content: every card belongs to a pack, and the real packs have five cards each', async () => {
  for (const { dir, text } of await scienceOfYouContent()) {
    const data = JSON.parse(text);
    const ids = data.packs.map(p => p.id);
    expect(ids.length, dir).toBeGreaterThan(1);
    for (const c of data.cards) expect(ids, `${dir}: ${c.learned}`).toContain(c.pack);
    for (const p of data.packs) expect(typeof p.hook, `${dir}: ${p.id} hook`).toBe('string');
    for (const id of ids) expect(data.cards.filter(c => c.pack === id).length, `${dir}: ${id}`).toBeGreaterThan(0);
    if (dir === 'content') expect(ids.map(id => data.cards.filter(c => c.pack === id).length)).toEqual([5, 5]);
    // "Other people" read as vague on the card label; the real cards name the topic plainly.
    if (dir === 'content') for (const c of data.cards) expect(c.topic, c.learned).not.toBe('Other people');
  }
});

test('The Science of You draws a line-matching figure from the card data', async ({ page }) => {
  const figure = { type: 'lines', label: 'Test figure: three lines, X, Y, and Z.', caption: 'Test caption.', left: 50, right: [['X', 30], ['Y', 50], ['Z', 70]] };
  await page.route('**/lab/science-of-you/cards.json', route => route.fulfill({ json: {
    refs: { t: { cite: 'Test (2000)', doi: null, r: ['Test. ', 'Title', '.'] } },
    cards: [{ kind: 'choice', topic: 'Test', learned: 'Test.', setup: ['One.', 'Two.'], figure, ask: 'Which?', options: ['A', 'B', 'C'], answer: 0, explain: 'Because.', src: ['t'] }],
  } }));
  await page.goto('/lab/science-of-you/');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.exp svg[role=img]')).toHaveAttribute('aria-label', figure.label);
  await expect(page.locator('.exp svg line')).toHaveCount(4);
  await expect(page.locator('.exp figcaption')).toHaveText('Test caption.');
  expect(await axe(page)).toEqual([]);
});

test('the Trace Elements guide for teachers: linked from both About pages, accessible, no GitHub', async ({ page }) => {
  for (const path of ['/about/', '/fr/a-propos/']) {
    await page.goto(path);
    await expect(page.locator('#teachers a[href="/about/trace-elements/"]'), path).toHaveCount(1);
  }
  await page.goto('/about/trace-elements/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  for (const id of ['coverage', 'learning', 'class-link', 'mastery', 'privacy', 'reports', 'limits']) await expect(page.locator(`#${id}`)).toHaveCount(1);
  await expect(page.locator('#reports a[href="mailto:feedback@extracredit.games"]')).toHaveCount(1);
  expect(await page.locator('a[href*="github.com"]').count()).toBe(0);
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/never cost|reward|No data collected|open source/i);
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await axe(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/about/trace-elements/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('code you can check: footers and About pages link the public code, with the new licence and no CC BY-NC-SA', async ({ page }) => {
  const REPO = 'https://github.com/ExtraCreditGames/extra-credit';
  for (const [path, label] of [['/', 'Our code'], ['/fr/', 'Notre code']]) {
    await page.goto(path);
    await expect(page.locator('footer').getByRole('link', { name: label })).toHaveAttribute('href', REPO);
  }
  for (const path of ['/about/', '/fr/a-propos/']) {
    await page.goto(path);
    await expect(page.locator(`#code a[href="${REPO}"]`), path).toHaveCount(1);
    await expect(page.locator('#code'), path).toContainText('PolyForm Noncommercial');
  }
  for (const path of ['/', '/about/', '/support/', '/fr/', '/fr/a-propos/', '/fr/soutenir/', '/about/trace-elements/', '/trace-elements/']) {
    await page.goto(path);
    const html = await page.content();
    expect(html, path).not.toMatch(/CC BY-NC-SA|creativecommons\.org\/licenses\/by-nc-sa|open[- ]source|NotThatKindOfDrLiz/i);
  }
});

test('the game formerly called ChemSweeper: old links redirect, and no page names Minesweeper', async ({ page }) => {
  const { readFileSync } = await import('node:fs');
  const redirects = readFileSync(new URL('../../../extracredit/public/_redirects', import.meta.url), 'utf8');
  expect(redirects).toMatch(/^\/chemsweeper \/trace-elements\/ 301$/m);
  expect(redirects).toMatch(/^\/chemsweeper\/\* \/trace-elements\/:splat 301$/m);
  for (const path of ['/', '/about/', '/fr/', '/fr/a-propos/', '/trace-elements/']) {
    await page.goto(path);
    const html = await page.content();
    expect(html, path).not.toMatch(/mine ?sweeper|démineur|chemsweeper/i);
  }
});

// The research page: every section and reference, checked against docs/research-page-notes.md (private).
const RESEARCH_ANCHORS = ['retrieval', 'spacing', 'feedback', 'misconceptions', 'mistakes', 'choice', 'hints', 'vocabulary', 'touch', 'plain'];
const RESEARCH_DOIS = [
  '10.1111/j.1467-9280.2006.01693.x', '10.3102/0034654316689306', '10.1037/0033-2909.132.3.354', '10.1177/2372732215624708',
  '10.3102/003465430298487', '10.1037/a0031026', '10.1002/(SICI)1098-2736(199803)35:3<265::AID-TEA3>3.0.CO;2-P', '10.3102/0034654317726529',
  '10.1037/a0015729', '10.1146/annurev-psych-010416-044022', '10.1037/0033-2909.134.2.270', '10.1111/j.1469-7610.1976.tb00381.x',
  '10.1007/s40593-015-0089-1', '10.1002/rrq.163', '10.3389/fpsyg.2019.03087', '10.1007/978-3-540-73279-2_104', '10.1145/3025453.3025603',
  '10.1016/j.ijmedinf.2010.05.001',
].map(d => `https://doi.org/${d}`);
const RESEARCH_GAMES = {
  retrieval: ['Cellitaire', 'Trace Elements', 'Expédition SVT', 'By Definition'],
  spacing: ['Cellitaire', 'Trace Elements', 'Expédition SVT'],
  feedback: ['Cellitaire', 'Trace Elements', 'Expédition SVT', 'À sa place'],
  misconceptions: ['Trace Elements', 'Expédition SVT', 'À sa place'],
  mistakes: ['Trace Elements', 'Expédition SVT', 'By Definition'],
  choice: ['Cellitaire', 'Trace Elements'],
  hints: ['Six of One'],
  vocabulary: ['By Definition'],
  touch: ['By Definition'],
  plain: ['By Definition', 'Six of One', 'Make It Count'],
};
const researchLinks = (page) => page.locator('ol.refs a').evaluateAll(as => as.map(a => a.getAttribute('href')));

test('research: intro, sections, games, and references', async ({ page }) => {
  await page.goto('/research/');
  await expect(page.locator('main')).toContainText('The development of Extra Credit Games and The Daily Extra is informed by published research.');
  await expect(page.locator('body')).not.toContainText(/science-backed|research-based/i);
  expect(await page.locator('article section[id]').evaluateAll(s => s.map(x => x.id))).toEqual(RESEARCH_ANCHORS);
  for (const id of RESEARCH_ANCHORS) {
    await expect(page.locator(`section#${id} h2`)).toHaveCount(1);
    expect(await page.locator(`section#${id} ul.labels li`).allInnerTexts(), id).toEqual(RESEARCH_GAMES[id]);
  }
  for (const li of await page.locator('ol.refs li').all()) await expect(li.locator('a[href^="https://doi.org/"]')).toHaveCount(1);
  expect((await researchLinks(page)).sort()).toEqual([...RESEARCH_DOIS].sort());
});

test('research: axe light and dark', async ({ page }) => {
  await page.goto('/research/');
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await axe(page)).toEqual([]);
});

test('research: no sideways scrolling on a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/research/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('recherche: same sections, games, and references as the English page', async ({ page }) => {
  await page.goto('/fr/recherche/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('main')).toContainText('Le développement d’Extra Credit Games et de The Daily Extra s’appuie sur des travaux de recherche publiés.');
  expect(await page.locator('article section[id]').evaluateAll(s => s.map(x => x.id))).toEqual(RESEARCH_ANCHORS);
  for (const id of RESEARCH_ANCHORS) expect(await page.locator(`section#${id} ul.labels li`).allInnerTexts(), id).toEqual(RESEARCH_GAMES[id]);
  expect((await researchLinks(page)).sort()).toEqual([...RESEARCH_DOIS].sort());
  await expect(page.locator('nav.lang a[hreflang="en"]')).toHaveAttribute('href', '/research/');
  await page.goto('/research/');
  await expect(page.locator('nav.lang a[hreflang="fr"]')).toHaveAttribute('href', '/fr/recherche/');
});

test('recherche: axe light and dark, and no sideways scrolling on a 320px phone', async ({ page }) => {
  await page.goto('/fr/recherche/');
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await axe(page)).toEqual([]);
  await page.setViewportSize({ width: 320, height: 568 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('research links: home footers and the Trace Elements About page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('footer').getByRole('link', { name: 'Research' })).toHaveAttribute('href', '/research/');
  await page.goto('/fr/');
  await expect(page.locator('footer').getByRole('link', { name: 'Recherche' })).toHaveAttribute('href', '/fr/recherche/');
  await page.goto('/about/trace-elements/');
  await expect(page.locator('#learning a', { hasText: 'published research' })).toHaveAttribute('href', '/research/');
});

test('research: summaries claim only what the games and papers support', async ({ page }) => {
  for (const path of ['/research/', '/fr/recherche/']) {
    await page.goto(path);
    const text = await page.locator('article').innerText();
    expect(text, path).not.toMatch(/no points or progress|ni points ni progression/);   // mastery can drop after a miss
    expect(text, path).not.toMatch(/show the answer and the reason|donnent la réponse et la raison/); // À sa place lets you retry
    expect(text, path).not.toMatch(/Help works best|fonctionne le mieux/);               // the cited papers don't say "best"
  }
});

test('research: the page names itself in a heading, and its lists stay lists for screen readers', async ({ page }) => {
  for (const [path, name] of [['/research/', 'The research behind the games'], ['/fr/recherche/', 'La recherche derrière les jeux']]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 2, name })).toHaveCount(1);
    expect(await page.locator('ul.labels:not([role="list"]), ol.refs:not([role="list"])').count(), path).toBe(0);
  }
  await page.goto('/fr/recherche/');
  await expect(page.locator('#misconceptions')).toContainText('si sa réponse est juste');
});

test('research: the tap-target entry does not claim the game meets a study’s numbers', async ({ page }) => {
  for (const path of ['/research/', '/fr/recherche/']) {
    await page.goto(path);
    expect(await page.locator('#touch').innerText(), path).not.toMatch(/\bmm\b|farther apart|plus espacés/);
  }
});

test('about: help and notes are never described as "free" (that sounds like pricing)', async ({ page }) => {
  for (const path of ['/about/', '/fr/a-propos/', '/about/trace-elements/']) {
    await page.goto(path);
    expect(await page.locator('article').innerText(), path).not.toMatch(/always free|toujours gratuite/i);
  }
});

test('privacy EN/FR: clearing browser data clears progress too', async ({ page }) => {
  await page.goto('/about/');
  await expect(page.locator('#privacy')).toContainText('Clearing your browser’s history or site data also clears your progress and settings in these games, and the How to play instructions will show again.');
  await page.goto('/fr/a-propos/');
  await expect(page.locator('#privacy')).toContainText('Effacer l’historique ou les données du navigateur efface aussi votre progression et vos réglages dans ces jeux, et les explications du début réapparaissent.');
});

test('research, support, and updates pages (EN/FR): a back-to-top button appears after scrolling, with no script', async ({ page }) => {
  const pages = [['/research/', 'Back to top'], ['/updates/', 'Back to top'], ['/support/', 'Back to top'], ['/fr/recherche/', 'Retour en haut'], ['/fr/nouveautes/', 'Retour en haut'], ['/fr/soutenir/', 'Retour en haut']];
  await page.setViewportSize({ width: 390, height: 600 });
  for (const [path, name] of pages) {
    await page.goto(path);
    const up = page.locator('a.to-top');
    await expect(up, path).toHaveCount(1);
    await expect(up, path).toBeHidden();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect(up, path).toBeVisible();
    await expect(up, path).toHaveAccessibleName(name);
    await expect(up, path).toHaveAttribute('href', '#top');
    const b = await up.boundingBox();
    expect(b.width, path).toBeGreaterThanOrEqual(44);
    expect(b.x + b.width, path).toBeGreaterThan(390 - 40);
    expect(b.y + b.height, path).toBeGreaterThan(600 - 60);
    const lastText = await page.evaluate(() => { const els = [...document.querySelectorAll('main p, main li')].filter(e => !e.closest('.to-top')); return els.at(-1).getBoundingClientRect().bottom; });
    expect(lastText, `${path}: button clears the last line`).toBeLessThanOrEqual(b.y);
    expect(await page.locator('script').count(), path).toBe(0);
    expect(await axe(page), path).toEqual([]);
    await up.click();
    await expect.poll(() => page.evaluate(() => scrollY), path).toBeLessThan(5);
  }
});
