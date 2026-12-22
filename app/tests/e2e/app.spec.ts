import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const audit = async (p: Page) => {
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
};
const sample = async (p: Page, name = 'A letter') => { await p.goto('./#/read'); await p.getByRole('button', { name }).click(); await expect(p.locator('.text p:not(.wait)').first()).toBeVisible({ timeout: 60_000 }); };
const noSideScroll = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const scheme of ['light', 'dark'] as const) test(`no accessibility violations, ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  for (const path of ['', '#/read', '#/write', '#/library', '#/accuracy', '#/settings']) { await page.goto('./' + path); await page.waitForTimeout(400); await audit(page); }
  await sample(page); await audit(page);
  await page.getByText('More', { exact: true }).click(); await page.getByRole('button', { name: 'Go through every word' }).click(); await page.waitForTimeout(300); await audit(page);
});

test('reads a letter, fixes a word with the keyboard alone, and keeps the change', async ({ page }) => {
  await page.goto('./#/read');
  const press = async (name: string | RegExp) => { for (let i = 0; i < 60; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => document.activeElement?.textContent ?? '').then((t) => (typeof name === 'string' ? t.startsWith(name) : name.test(t)))) return; } throw new Error(`Tab never reached ${name}`); };
  await page.waitForSelector('.samples'); await press('A letter'); await page.keyboard.press('Enter');
  await expect(page.locator('.text')).toContainText('I touched a real meteorite!', { timeout: 60_000 });
  await press('More'); await page.keyboard.press('Enter'); await press('Go through every word'); await page.keyboard.press('Enter');
  await expect(page.locator('#insp-h')).toBeFocused(); await expect(page.locator('#insp-h')).toHaveText(/Word 1 of 36: Dear/);
  // first cell is the capital sign, second is D (145). Adding dot 2 and removing dot 1 makes it J.
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('2'); await page.keyboard.press('1');
  await expect(page.locator('#insp-h')).not.toHaveText(/Dear/); const changed = (await page.locator('#insp-h').innerText()).split(':').pop()!.trim();
  await page.keyboard.press('Escape'); await expect(page.locator('.inspector')).toHaveCount(0);
  await page.reload(); await expect(page.locator('.text')).toContainText(changed);
});

test('reads the other side of the sheet from the same photo', async ({ page }) => {
  await sample(page); await page.getByRole('group', { name: 'Side of the sheet' }).getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.text')).toContainText('P.S. Things to bring', { timeout: 60_000 });
});

test('writes a reply and saves a braille file', async ({ page }) => {
  await page.goto('./#/write'); await page.getByLabel('Your words').fill('Dear Maya, thank you for the map! P.S. It is “great”.');
  await expect(page.getByText('it matches your words')).toBeVisible({ timeout: 30_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Save for an embosser/ }).click()]);
  expect(d.suggestedFilename()).toMatch(/\.brf$/); const s = await (await d.createReadStream()).toArray().then((b) => Buffer.concat(b).toString()); expect(s).toMatch(/^[\x20-\x5f\r\n]+$/);
});

test('nothing leaves the device', async ({ page }) => {
  const outside: string[] = [], sent: string[] = [];
  page.on('request', (r) => { if (/^(blob|data):/.test(r.url())) return; if (new URL(r.url()).origin !== 'http://localhost:5110') outside.push(r.url()); if (r.method() !== 'GET') sent.push(r.url()); });
  await sample(page); expect(outside).toEqual([]); expect(sent).toEqual([]);
});

test('works with no connection after one visit', async ({ page, context }) => {
  await page.goto('./'); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload();
  await page.goto('./#/read'); await sample(page); await context.setOffline(true);
  await page.goto('./#/library'); await page.reload(); await page.locator('.shelf a').first().click();
  await expect(page.locator('.text')).toContainText('meteorite', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Read again' }).click(); await expect(page.locator('.text')).toContainText('meteorite', { timeout: 60_000 });
});

test('a picture with no braille gets a useful answer', async ({ page }) => {
  await page.goto('./#/read'); const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 700; const x = c.getContext('2d')!; x.fillStyle = '#ddd'; x.fillRect(0, 0, 900, 700); return c.toDataURL('image/png').split(',')[1]; });
  await page.locator('input[type=file]').setInputFiles({ name: 'wall.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByRole('alert')).toContainText('No braille found', { timeout: 60_000 });
});

for (const width of [360, 390, 768, 1920]) test(`no sideways scrolling at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  for (const path of ['', '#/read', '#/write', '#/library', '#/accuracy', '#/settings']) { await page.goto('./' + path); await page.waitForTimeout(200); expect(await noSideScroll(page), path).toBe(true); }
  await sample(page); expect(await noSideScroll(page)).toBe(true);
});
