import { test, expect, type Page } from '@playwright/test';

const add = (page: Page) => page.locator('.purchase-block .add-button');
const viewBag = (page: Page) => page.locator('.add-confirmation').getByRole('button', { name: 'View bag' });
// Each collection card links to its product page as "Shop Arc, Over-ear headphones, $249".
const shopCard = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^Shop ${name},`) });
const shot = (page: Page, finish: string) => page.locator(`.stage .stage__shot[src^="/cut/arc-${finish}"]`);
// The finish radios are visually hidden inside styled labels, so pick a finish the way a person does: by its label.
const chooseFinish = async (page: Page, name: string) => {
  await page.locator('label.finish-option').filter({ has: page.getByRole('radio', { name, exact: true }) }).click();
  await expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
};

test('the opening hero never holds navigation hostage while its product image loads', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/cut/arc-*.webp', async route => { await gate; await route.continue(); });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const hero = page.getByRole('region', { name: 'Introducing Arc' });
  await expect(hero.getByRole('link', { name: 'Shop the look' })).toBeVisible();
  // The hero shows Graphite first; its image is still held back by the route.
  const heroShot = hero.locator('.hero__shot[data-active=true]');
  await expect(heroShot).toHaveAttribute('alt', 'Sona Arc headphones in Graphite');
  expect(await heroShot.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(0);
  // Trying another finish works before any imagery arrives.
  await hero.getByRole('button', { name: 'Fig' }).click();
  await expect(hero.getByRole('button', { name: 'Fig' })).toHaveAttribute('aria-pressed', 'true');
  await expect(hero.locator('.hero__shot[data-active=true]')).toHaveAttribute('alt', 'Sona Arc headphones in Fig');
  await page.waitForTimeout(650);
  release();
  await expect.poll(() => hero.locator('.hero__shot[data-active=true]').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await hero.getByRole('link', { name: 'Shop the look' }).click();
  await expect(page).toHaveURL(/\/products\/arc\?finish=fig$/);
  await expect(add(page)).toBeEnabled();
});

test('a delayed finish image never blocks choosing and immediately adding that finish', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/cut/arc-fig*.webp', async route => { await gate; await route.continue(); });
  await page.goto('/products/arc?finish=pearl', { waitUntil: 'domcontentloaded' });
  await expect(shot(page, 'pearl')).toHaveAttribute('data-active', 'true');
  await chooseFinish(page, 'Fig');
  await expect(shot(page, 'fig')).toHaveAttribute('data-active', 'true');
  await expect(shot(page, 'pearl')).toHaveAttribute('data-active', 'false');
  await expect(page.locator('.stage figcaption')).toContainText('Arc / Fig');
  await add(page).click();
  await expect(page.locator('.add-confirmation')).toContainText('Arc in Fig added.');
  release();
  await expect.poll(() => shot(page, 'fig').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.stage').getByRole('status')).toHaveCount(0);
  await viewBag(page).click();
  await expect(page.locator('.cart-lines')).toContainText('Fig');
});

test('rapid finish interruptions and cart input stay live during animation', async ({ page }) => {
  await page.goto('/products/arc?finish=pearl');
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.stage img')].every(image => image.complete && image.naturalWidth));
  await page.evaluate(async () => {
    for (const finish of ['fig', 'graphite', 'pearl', 'graphite', 'fig']) {
      document.querySelector<HTMLInputElement>(`input[value=${finish}]`)!.click();
      await new Promise(requestAnimationFrame);
    }
    document.querySelector<HTMLButtonElement>('.purchase-block .add-button')!.click();
  });
  await expect(page.getByRole('radio', { name: 'Fig', exact: true })).toBeChecked();
  await expect(page.locator('.add-confirmation')).toContainText('Arc in Fig added.');
  await viewBag(page).click();
  const changedDuringEntry = await page.evaluate(() => {
    const dialog = document.querySelector('dialog')!;
    const running = dialog.getAnimations().some(animation => animation.playState === 'running');
    dialog.querySelector<HTMLButtonElement>('[aria-label="Increase Arc Fig quantity"]')!.click();
    return running;
  });
  expect(changedDuringEntry).toBe(true);
  await expect(page.locator('.subtotal')).toContainText('$498');
  await page.keyboard.press('Escape');
  await viewBag(page).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('.subtotal')).toContainText('$498');
});

test('changing reduced-motion preferences never replays a completed route transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await shopCard(page, 'Arc').click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Scroll reveals that already settled under reduced motion must not play late.
  expect(await page.evaluate(() => document.getAnimations().some(animation => animation.id === 'sona-editorial-reveal' && animation.playState === 'running'))).toBe(false);
  await chooseFinish(page, 'Fig');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The finish crossfade is a short CSS transition that was already in flight when the preference flipped.
  // It may finish, but nothing may keep looping or start again under reduced motion.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running').length), { timeout: 2000 }).toBe(0);
});

test('dragging out of the desktop cart does not dismiss it; a deliberate backdrop click does', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Phone cart covers the viewport.');
  await page.goto('/products/arc?cart=open');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(600);
  const rect = (await dialog.boundingBox())!;
  await page.mouse.move(rect.x + 60, rect.y + 150);
  await page.mouse.down();
  await page.mouse.move(rect.x - 40, rect.y + 150);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.click(rect.x - 40, rect.y + 150);
  await expect(dialog).not.toBeVisible();
});
