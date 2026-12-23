import { expect, test, type Page } from '@playwright/test';
import { gardenUrl } from './page.ts';

const visit = (page: Page) => page.goto(gardenUrl({}, undefined, '/virtues/'));
const tab = (page: Page, name: string) => page.getByRole('tab', { name });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Search virtues' });
const index = (page: Page) => page.getByRole('tabpanel', { name: 'Index of virtues by family' });
const wheel = (page: Page) => page.getByRole('tabpanel', { name: 'Interactive wheel of the virtues' });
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

  test('the arrow keys move between the tabs and change the view', async ({ page }) => {
    await visit(page);
    await tab(page, 'Wheel').press('ArrowRight');
    await expect(tab(page, 'Index')).toBeFocused();
    await expect(index(page)).toBeVisible();
    await tab(page, 'Index').press('ArrowLeft');
    await expect(tab(page, 'Wheel')).toBeFocused();
    await expect(wheel(page)).toBeVisible();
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
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the page opens on the index and never scrolls sideways', async ({ page }) => {
    await visit(page);
    await expect(index(page)).toBeVisible();
    await expect(wheel(page)).toBeHidden();
    for (const [name, shown, hidden] of [['Index', index, wheel], ['Wheel', wheel, index]] as const) {
      await tab(page, name).click();
      await expect(shown(page)).toBeVisible();
      await expect(hidden(page)).toBeHidden();
      const { content, window } = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, window: document.documentElement.clientWidth }));
      expect(content, `with the ${name} tab open the page is as wide as the window (${window}px)`).toBeLessThanOrEqual(window);
    }
  });

  test('a virtue opened from the index moves focus to its dossier, which comes into view', async ({ page }) => {
    await visit(page);
    await index(page).getByRole('button', { name: 'Mercy' }).press('Enter');
    await expect(dossierTitle(page)).toHaveText('Mercy');
    await expect(dossierTitle(page)).toBeFocused();
    await expect(dossierTitle(page)).toBeInViewport({ ratio: 1 });
  });

  test('the button for contested placements is offered only with the wheel', async ({ page }) => {
    await visit(page);
    const contested = page.getByRole('button', { name: 'Show contested placements' });
    await expect(contested).toBeHidden();
    await tab(page, 'Wheel').click();
    await expect(contested).toBeVisible();
  });
});
