import { expect, test, type Locator, type Page } from '@playwright/test';
import { gardenUrl } from './page.ts';

const visit = (page: Page) => page.goto(gardenUrl({}, undefined, '/virtues/'));
const tab = (page: Page, name: string) => page.getByRole('tab', { name });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Search virtues' });
const index = (page: Page) => page.getByRole('tabpanel', { name: 'Index of virtues by family' });
const wheel = (page: Page) => page.getByRole('tabpanel', { name: 'Interactive wheel of the virtues' });
const crystal = (page: Page) => page.getByRole('tabpanel', { name: 'Interactive crystal of the virtues' });
const dossierTitle = (page: Page) => page.locator('#dossier').getByRole('heading');

test.describe('in a 1440 px window', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the wheel's labels are at least 11 px, and the dossier stands beside it", async ({ page }) => {
    await visit(page);
    const sizes = await wheel(page).getByRole('button').locator('text').evaluateAll((labels) =>
      labels.map((label) => {
        const onScreen = (label as SVGTextElement).getScreenCTM()!;
        return { label: label.textContent, px: parseFloat(getComputedStyle(label).fontSize) * Math.hypot(onScreen.a, onScreen.b) };
      }),
    );
    expect(sizes.length, 'the wheel has labels').toBeGreaterThan(70);
    expect(sizes.filter(({ px }) => px < 11), 'labels under 11 px').toEqual([]);
    const [drawing, dossier] = [await wheel(page).boundingBox(), await page.locator('#dossier').boundingBox()];
    expect(dossier!.x, 'the dossier starts right of the wheel').toBeGreaterThanOrEqual(drawing!.x + drawing!.width);
  });

  test('a search finds a virtue by another of its names, holds when the tab changes, and Enter opens the match', async ({ page }) => {
    await visit(page);
    await search(page).fill('compassion');
    await tab(page, 'Index').click();
    await expect(search(page)).toHaveValue('compassion');
    await expect(index(page).getByRole('button'), 'the index shows the match alone').toHaveText([/^Mercy/]);
    await tab(page, 'Wheel').click();
    const strength = (name: string) => wheel(page).getByRole('button', { name }).evaluate((node) => Number(getComputedStyle(node).opacity));
    expect(await strength('Mercy'), 'the match keeps its full strength on the wheel').toBe(1);
    expect(await strength('Patience'), 'a virtue that does not match is dimmed').toBeLessThan(0.5);
    await search(page).press('Enter');
    await expect(dossierTitle(page)).toHaveText('Mercy');
  });

  test('a search that finds nothing says so, and stops saying so when it is cleared', async ({ page }) => {
    await visit(page);
    const message = page.getByText('No virtue matches “zeal for golf”.');
    await search(page).fill('zeal for golf');
    await expect(message).toBeVisible();
    await search(page).fill('');
    await expect(message).toHaveCount(0);
  });

  test('"See also" moves focus to the new dossier\'s heading and shows its top', async ({ page }) => {
    await visit(page);
    const link = page.locator('#dossier').getByRole('button', { name: 'Mercy' });
    await link.click();
    await expect(dossierTitle(page)).toHaveText('Mercy');
    await expect(dossierTitle(page)).toBeFocused();
    await expect(dossierTitle(page)).toBeInViewport({ ratio: 1 });
  });

  test('a virtue on the wheel opens with a click or with Enter', async ({ page }) => {
    await visit(page);
    await wheel(page).getByRole('button', { name: 'Patience' }).click();
    await expect(dossierTitle(page)).toHaveText('Patience');
    await wheel(page).getByRole('button', { name: 'Humility' }).press('Enter');
    await expect(dossierTitle(page)).toHaveText('Humility');
  });

  test('a virtue picked on the wheel stays at full strength with what it is linked to, the rest steps back, and Escape or a click beside it undoes that', async ({ page }) => {
    await visit(page);
    const virtue = (name: string) => wheel(page).getByRole('button', { name: new RegExp(`^${name} —`) });
    const strength = (name: string) => virtue(name).evaluate((node) => Number(getComputedStyle(node).opacity));
    expect(await strength('Foresight'), 'nothing steps back when the page opens on love').toBe(1);
    for (const undo of [() => page.keyboard.press('Escape'), () => wheel(page).getByRole('group', { name: 'Interactive wheel' }).click({ position: { x: 5, y: 5 } })]) {
      await virtue('Patience').click();
      await expect.poll(() => strength('Foresight'), 'a virtue with no link to patience').toBeLessThan(1);
      const linked = await page.locator('#dossier [data-go]').allTextContents();
      expect(linked.length, 'Patience has links').toBeGreaterThan(0);
      for (const name of ['Patience', 'Courage', 'Love', ...linked]) expect(await strength(name), name).toBe(1);
      await expect(page.locator('#rota .path'), 'the light runs from love to courage, and on to patience').toHaveCount(2);
      await undo();
      await expect(dossierTitle(page)).toHaveText('Love');
      await expect(page.locator('#rota .path')).toHaveCount(0);
      await expect.poll(() => strength('Foresight')).toBe(1);
    }
  });

  for (const width of [1440, 390]) {
    test(`Escape lets go of a picked virtue from its dossier too, and moves focus back to the virtue, at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await visit(page);
      await tab(page, 'Wheel').click();
      await wheel(page).getByRole('button', { name: /^Patience —/ }).press('Enter');
      const link = page.locator('#dossier [data-go]').first();
      const name = await link.textContent();
      await link.press('Enter');
      await expect(dossierTitle(page)).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dossierTitle(page)).toHaveText('Love');
      await expect(wheel(page).getByRole('button', { name: new RegExp(`^${name} —`) })).toBeFocused();
    });
  }

  test("a search that does not match the picked virtue hides the light that runs to it", async ({ page }) => {
    await visit(page);
    await wheel(page).getByRole('button', { name: /^Patience —/ }).click();
    const light = page.locator('#rota .path').first();
    for (const [query, shown] of [['', true], ['foresight', false], ['patience', true], ['foresight', false], ['', true]] as const) {
      await search(page).fill(query);
      await expect(light, `the search is “${query}”`).toBeVisible({ visible: shown });
    }
  });

  test('a virtue that stepped back, or that a search dimmed, returns to full strength while the keyboard is on it', async ({ page }) => {
    const other = wheel(page).getByRole('button', { name: /^Foresight —/ });
    for (const fade of [() => wheel(page).getByRole('button', { name: /^Patience —/ }).press('Enter'), () => search(page).fill('patience')]) {
      await visit(page);
      await fade();
      await expect(other).not.toHaveCSS('opacity', '1');
      await other.focus();
      await expect(other).toHaveCSS('opacity', '1');
    }
  });

  test('the headings and the gold rules show in a browser that has no color-mix()', async ({ page }) => {
    await page.route('**/*.css', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll('color-mix(', 'no-such-mix(') });
    });
    await visit(page);
    await expect(page.locator('html')).toHaveClass(/lamplit/);
    for (const heading of await page.locator('h1, h2').all()) await expect(heading).not.toHaveCSS('-webkit-text-fill-color', 'rgba(0, 0, 0, 0)');
    for (const [box, rule] of [['header.hero', '::before'], ['header.hero', '::after'], ['.eyebrow', '::after'], ['blockquote', '::before']] as const) {
      const colour = await page.locator(box).first().evaluate((node, pseudo) => getComputedStyle(node, pseudo).backgroundColor, rule);
      expect(colour, `${box}${rule}`).not.toBe('rgba(0, 0, 0, 0)');
    }
  });

  test('the title and the drawings catch the light near the pointer, and keep still when motion is reduced', async ({ page }) => {
    const pictures = async (box: Locator) => {
      const seen: string[] = [];
      for (const x of [300, 1300]) {
        await page.mouse.move(x, 250);
        let settled = '';
        await expect.poll(async () => { const last = settled; settled = (await box.screenshot()).toString('base64'); return settled === last; }, 'the light settles').toBe(true);
        seen.push(settled);
      }
      return seen;
    };
    for (const box of [page.getByRole('heading', { level: 1 }), page.getByRole('img', { name: /rosette/ })]) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await visit(page);
      const [far, near] = await pictures(box);
      expect(near === far, 'the picture is the same wherever the pointer is').toBe(false);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const [still, same] = await pictures(box);
      expect(same === still, 'the picture is the same wherever the pointer is').toBe(true);
    }
  });

  test('a closed author card opens from any part of it, down to its foot', async ({ page }) => {
    await visit(page);
    const card = page.locator('main').getByRole('group').filter({ hasText: /^\s*Thomas Aquinas/ });
    const { width, height } = (await card.boundingBox())!;
    await card.click({ position: { x: width / 2, y: height - 5 } });
    await expect(card).toHaveAttribute('open');
  });

  test('the headings print in ink', async ({ page }) => {
    await visit(page);
    await page.emulateMedia({ media: 'print' });
    for (const heading of await page.locator('h1, h2').all()) await expect(heading).not.toHaveCSS('-webkit-text-fill-color', 'rgba(0, 0, 0, 0)');
  });

  test('the arrow keys move between the tabs and change the view', async ({ page }) => {
    await visit(page);
    for (const [from, key, to, shown] of [
      ['Wheel', 'ArrowRight', 'Crystal', crystal],
      ['Crystal', 'ArrowRight', 'Index', index],
      ['Index', 'ArrowRight', 'Wheel', wheel],
      ['Wheel', 'ArrowLeft', 'Index', index],
    ] as const) {
      await tab(page, from).press(key);
      await expect(tab(page, to)).toBeFocused();
      await expect(shown(page)).toBeVisible();
    }
  });

  test('the wheel and the crystal each explain the dashed line and the diamond, and the index shows neither key', async ({ page }) => {
    await visit(page);
    const explained = page.getByRole('listitem').filter({ hasText: /^(A dashed line|A diamond)/, visible: true });
    const place = page.getByText('In each quarter');
    await expect(explained).toHaveCount(2);
    await expect(place).toBeVisible();
    await tab(page, 'Crystal').click();
    await expect(explained).toHaveCount(2);
    await expect(place).toBeHidden();
    await tab(page, 'Index').click();
    await expect(explained).toHaveCount(0);
  });

  test('"Show contested placements" draws every contested link, and hides them again', async ({ page }) => {
    await visit(page);
    const contested = page.getByRole('button', { name: 'Show contested placements' });
    const drawn = () => wheel(page).locator('.xlink').evaluateAll((links) => links.filter((link) => Number(getComputedStyle(link).opacity) > 0.5).length);
    const all = await wheel(page).locator('.xlink').count();
    expect(all, 'the wheel has contested links').toBeGreaterThan(0);
    await contested.click();
    await expect.poll(drawn).toBe(all);
    await contested.click();
    await expect.poll(drawn).toBeLessThan(all);
  });

  test('"See also" lists a link on both virtues, whichever of them names it', async ({ page }) => {
    await visit(page);
    await search(page).fill('patience');
    await search(page).press('Enter');
    const linked = await page.locator('#dossier [data-go]').allTextContents();
    expect(linked.length, 'Patience has links').toBeGreaterThan(0);
    for (const name of linked) {
      await search(page).fill(name);
      await search(page).press('Enter');
      await expect(dossierTitle(page)).toHaveText(name);
      await expect(page.locator('#dossier').getByRole('button', { name: 'Patience', exact: true })).toHaveCount(1);
    }
  });

  test('the crystal opens on the six pairs, and a virtue picked on it opens its dossier and keeps only what it links to bright', async ({ page }) => {
    await visit(page);
    await tab(page, 'Crystal').click();
    await expect(page.locator('#dossier').getByRole('button')).toHaveCount(6);
    await crystal(page).getByRole('button', { name: 'Love', exact: true }).press('Enter');
    await expect(dossierTitle(page)).toHaveText('Love');
    const linked = await page.locator('#dossier [data-go]').allTextContents();
    const bright = () => crystal(page).locator('.cnode:not(.dim)').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')!));
    await expect.poll(bright, 'a virtue with no link to love is dim').not.toContain('Foresight');
    expect(await bright(), 'every virtue the dossier lists is bright').toEqual(expect.arrayContaining(linked));
    await page.keyboard.press('Escape');
    await expect(page.locator('#dossier').getByRole('button')).toHaveCount(6);
  });

  test('a virtue stays picked from the wheel to the crystal and back', async ({ page }) => {
    await visit(page);
    await wheel(page).getByRole('button', { name: 'Patience' }).click();
    await tab(page, 'Crystal').click();
    await expect(dossierTitle(page)).toHaveText('Patience');
    await page.locator('#dossier').getByRole('button', { name: 'Endurance' }).click();
    await expect(dossierTitle(page)).toHaveText('Endurance');
    await tab(page, 'Wheel').click();
    await expect(dossierTitle(page)).toHaveText('Endurance');
    await expect(wheel(page).locator('.sel')).toHaveAccessibleName(/^Endurance/);
  });

  test('the crystal opens on the last choice: a searched virtue, love itself, or a newer search', async ({ page }) => {
    await visit(page);
    await search(page).fill('compassion');
    await search(page).press('Enter');
    await tab(page, 'Crystal').click();
    await expect(dossierTitle(page), 'the virtue found by the search').toHaveText('Mercy');
    await tab(page, 'Wheel').click();
    await search(page).fill('');
    await wheel(page).getByRole('button', { name: /^Love —/ }).click();
    await tab(page, 'Crystal').click();
    await expect(dossierTitle(page), 'love, picked by hand').toHaveText('Love');
    await tab(page, 'Wheel').click();
    await search(page).fill('patience');
    await tab(page, 'Crystal').click();
    await expect(page.locator('#dossier').getByRole('button'), 'a search typed since shows its matches').toHaveCount(6);
    await tab(page, 'Crystal').click();
    await expect(page.locator('#dossier').getByRole('button'), 'a second click on the open tab changes nothing').toHaveCount(6);
  });

  test("Tab reaches the search's match on the crystal, not the virtue picked before it", async ({ page }) => {
    await visit(page);
    await tab(page, 'Crystal').click();
    await search(page).fill('patience');
    await search(page).press('Enter');
    await expect(dossierTitle(page)).toHaveText('Patience');
    await search(page).fill('compassion');
    const stop = crystal(page).locator('.cnode[tabindex="0"]');
    await expect(stop).toHaveAccessibleName('Mercy');
    await stop.press('Enter');
    await expect(dossierTitle(page)).toHaveText('Mercy');
  });

  test('a click on a dot picks its virtue, and Reset clears the pick and the search', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await visit(page);
    await tab(page, 'Crystal').click();
    const dot = (await crystal(page).getByRole('button', { name: 'Love', exact: true }).locator('i').boundingBox())!;
    await page.mouse.click(dot.x + dot.width / 2, dot.y + dot.height / 2);
    await expect(dossierTitle(page)).toHaveText('Love');
    await search(page).fill('patience');
    await search(page).press('Enter');
    await expect(dossierTitle(page)).toHaveText('Patience');
    await crystal(page).getByRole('button', { name: 'Reset' }).click();
    await expect(search(page)).toHaveValue('');
    await expect(page.locator('#dossier').getByRole('button')).toHaveCount(6);
  });

  test('"Show contested placements" changes the picture of the crystal, and changes it back', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await visit(page);
    await tab(page, 'Crystal').click();
    const contested = page.getByRole('button', { name: 'Show contested placements' });
    const picture = async () => (await crystal(page).locator('.lines').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL()));
    let plain = '';
    await expect.poll(async () => { const last = plain; plain = await picture(); return plain === last; }, 'the picture settles').toBe(true);
    await contested.click();
    await expect.poll(picture).not.toBe(plain);
    await contested.click();
    await expect.poll(picture).toBe(plain);
  });

  test('Page Down goes through every virtue on the crystal, and an arrow key moves to another', async ({ page }) => {
    await visit(page);
    await tab(page, 'Crystal').click();
    const love = crystal(page).getByRole('button', { name: 'Love', exact: true });
    const focused = () => page.evaluate(() => document.activeElement!.getAttribute('aria-label')!);
    await love.focus();
    await page.keyboard.press('ArrowRight');
    await expect(love).not.toBeFocused();
    await love.focus();
    const all = await crystal(page).locator('.cnode').count();
    const reached = new Set<string>();
    for (let i = 0; i < all; i++) {
      await page.keyboard.press('PageDown');
      reached.add(await focused());
    }
    expect(reached.size).toBe(all);
    await expect(love, 'and comes back to where it began').toBeFocused();
  });

  test('Turn starts the crystal even while the pointer rests on the button', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await visit(page);
    await tab(page, 'Crystal').click();
    const wisdom = crystal(page).getByRole('button', { name: 'Wisdom', exact: true });
    const place = () => wisdom.evaluate((node) => node.style.transform);
    await crystal(page).getByRole('button', { name: 'Turn' }).click();
    const start = await place();
    await expect.poll(place).not.toBe(start);
  });

  test('the crystal lets go of a drag that ends outside it', async ({ page }) => {
    await visit(page);
    await tab(page, 'Crystal').click();
    const box = (await crystal(page).locator('#crystal').boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 1, y);
    await page.mouse.down();
    await page.mouse.move(box.x - 30, y);
    await page.mouse.up();
    await page.mouse.move(box.x + 60, y, { steps: 5 });
    await expect(crystal(page).locator('#crystal')).not.toHaveClass(/held/);
  });

  test('a pair of families lists its links, and "All pairs" goes back', async ({ page }) => {
    await visit(page);
    await tab(page, 'Crystal').click();
    const first = page.locator('#dossier').getByRole('button').first();
    const links = Number((await first.textContent())!.match(/(\d+) links/)![1]);
    await first.click();
    await expect(page.locator('#dossier .crosslink')).toHaveCount(links);
    await page.getByRole('button', { name: 'All pairs' }).click();
    await expect(page.locator('#dossier').getByRole('button')).toHaveCount(6);
  });
});

test.describe('in a 1280 px window, where the dossier stands below the crystal', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('a link in the dossier, a pair and "All pairs" each leave the new dossier\'s top in view with the focus', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); /* scrolls at once, so a look cannot come before the scroll */
    await visit(page);
    await tab(page, 'Crystal').click();
    const dossier = page.locator('#dossier');
    await dossier.getByRole('button', { name: 'Temperance and Justice' }).or(dossier.getByRole('button', { name: 'Justice and Temperance' })).click();
    await expect(dossierTitle(page)).toBeFocused();
    await expect(dossierTitle(page)).toBeInViewport({ ratio: 1 });
    await dossier.locator('[data-go]').last().click();
    await expect(dossierTitle(page)).toBeFocused();
    await expect(dossierTitle(page)).toBeInViewport({ ratio: 1 });
    await crystal(page).getByRole('button', { name: 'Love', exact: true }).press('Escape');
    const first = dossier.getByRole('button').first();
    await first.click();
    await page.getByRole('button', { name: 'All pairs' }).click();
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport({ ratio: 1 });
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the page opens on the index and never scrolls sideways', async ({ page }) => {
    await visit(page);
    await expect(index(page)).toBeVisible();
    await expect(wheel(page)).toBeHidden();
    for (const [name, shown, hidden] of [['Crystal', crystal, index], ['Index', index, crystal], ['Wheel', wheel, index]] as const) {
      await tab(page, name).click();
      await expect(shown(page)).toBeVisible();
      await expect(hidden(page)).toBeHidden();
      const { content, window } = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, window: document.documentElement.clientWidth }));
      expect(content, `with the ${name} tab open the page is as wide as the window (${window}px)`).toBeLessThanOrEqual(window);
    }
  });

  test('the wheel opens with love in the middle of its box', async ({ page }) => {
    await visit(page);
    await tab(page, 'Wheel').click();
    const [box, love] = [await wheel(page).locator('.wheelcard').boundingBox(), await wheel(page).getByRole('button', { name: /^Love —/ }).boundingBox()];
    expect(Math.abs(love!.x + love!.width / 2 - (box!.x + box!.width / 2)), 'px from the middle').toBeLessThan(5);
  });

  test('a virtue opened from the index moves focus to its dossier, which comes into view', async ({ page }) => {
    await visit(page);
    await index(page).getByRole('button', { name: 'Mercy' }).press('Enter');
    await expect(dossierTitle(page)).toHaveText('Mercy');
    await expect(dossierTitle(page)).toBeFocused();
    await expect(dossierTitle(page)).toBeInViewport({ ratio: 1 });
  });

  test('the button for contested placements is offered with the wheel and the crystal, not the index', async ({ page }) => {
    await visit(page);
    const contested = page.getByRole('button', { name: 'Show contested placements' });
    await expect(contested).toBeHidden();
    for (const name of ['Wheel', 'Crystal']) {
      await tab(page, name).click();
      await expect(contested).toBeVisible();
    }
  });
});
