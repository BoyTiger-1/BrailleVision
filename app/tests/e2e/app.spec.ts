import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const audit = async (p: Page) => {
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
};
const sample = async (p: Page, name = 'A letter') => { await p.goto('./#/read'); await p.getByRole('button', { name }).click(); await expect(p.locator('.text p:not(.wait)').first()).toBeVisible({ timeout: 60_000 }); };
const CARD = 'Happy birthday, Maya! You are ten today. Love, Dad';
const card = async (p: Page) => { await p.goto('./#/write'); await p.getByLabel('Type what you want to say').fill(CARD); await p.getByLabel('Cells in a line').fill('20'); await expect(p.getByText('reads back as your words')).toBeVisible({ timeout: 30_000 }); await p.waitForTimeout(400); await p.getByRole('button', { name: 'Punch it by hand' }).click(); };
const PATHS = ['', '#/read', '#/write', '#/learn', '#/punch', '#/read?check=1', '#/library', '#/accuracy', '#/settings'];
const noSideScroll = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const scheme of ['light', 'dark'] as const) test(`no accessibility violations, ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  for (const path of PATHS) { await page.goto('./' + path); await page.waitForTimeout(400); await audit(page); }
  await card(page); await page.waitForTimeout(300); await audit(page);
  await page.goto('./#/read?check=1'); await page.getByRole('button', { name: 'A card with two mistakes' }).click(); await page.locator('.checking h1').waitFor({ timeout: 60_000 }); await page.waitForTimeout(300); await audit(page);
  await page.goto('./#/library'); await page.waitForTimeout(400); await audit(page);
  await sample(page); await audit(page);
  await page.getByRole('link', { name: /Learn to read it yourself/ }).click(); await expect(page.locator('.lesson h2')).toBeVisible(); await page.waitForTimeout(300); await audit(page); await page.goBack();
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
  await expect(page.locator('.text')).toContainText(/P\.S\. (\(check this word\) )?Things to bring: two sandwiches/, { timeout: 60_000 });
});

test('writes a reply and saves a braille file', async ({ page }) => {
  await page.goto('./#/write'); await page.getByLabel('Type what you want to say').fill('Dear Maya, thank you for the map! P.S. It is “great”.');
  await expect(page.getByText('reads back as your words')).toBeVisible({ timeout: 30_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Save for an embosser/ }).click()]);
  expect(d.suggestedFilename()).toMatch(/\.brf$/); const s = await (await d.createReadStream()).toArray().then((b) => Buffer.concat(b).toString()); expect(s).toMatch(/^[\x20-\x5f\r\n]+$/);
});

test('punches a card hole by hole and finds the mistakes in a photo of it', async ({ page }) => {
  await card(page); await expect(page.locator('.coach h2')).toHaveText('Dot 6');
  for (let i = 0; i < 80 && (await page.locator('.punch.done').count()) === 0; i++) await page.keyboard.press('ArrowLeft');
  await expect(page.getByText('Turn it over.')).toBeVisible(); await page.getByRole('link', { name: 'Check it with a photo' }).click();
  await page.locator('input[type=file]').setInputFiles('public/samples/card.jpg');
  await expect(page.locator('.checking h1')).toHaveText('Two cells to fix.', { timeout: 60_000 });
  await expect(page.locator('.fixes')).toContainText('Line 1, cell 3. A cell is missing here. It should be dot 1.'); await expect(page.locator('.fixes')).toContainText('Line 2, cell 8. Press dot 2 flat');
});

test('says so when the photo is of a different page', async ({ page }) => {
  await card(page); await page.goto('./#/read?check=1'); await page.locator('input[type=file]').setInputFiles('public/samples/letter.jpg');
  await expect(page.locator('.checking h1')).toHaveText('This looks like a different page.', { timeout: 60_000 });
});

test('learning a sign lights up words on the page', async ({ page }) => {
  await page.goto('./#/learn'); await expect(page.locator('.can')).toContainText('0 of the 16 words', { timeout: 30_000 });
  for (let i = 0; i < 14; i++) {
    const h = await page.locator('.lesson h2').innerText(); if (h.startsWith('This is')) { await page.getByRole('button', { name: 'Got it' }).click(); await page.waitForTimeout(80); continue; }
    await page.keyboard.press('1'); await page.waitForTimeout(100); const go = page.getByRole('button', { name: 'Go on' }); if (await go.count()) await go.click(); else await page.waitForTimeout(800);
  }
  const before = await page.locator('.can b').innerText(); await page.goto('./#/'); await page.goto('./#/learn'); await expect(page.locator('.can b')).toHaveText(before);
});

test('a link carries the whole page to someone else', async ({ page, browser }) => {
  await page.addInitScript(() => { navigator.clipboard.writeText = async (t) => { (window as unknown as { sent: string }).sent = t; }; });
  await sample(page); await page.getByRole('button', { name: /Send it to someone/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { sent?: string }).sent ?? '')).toContain('#/s/');
  const url = await page.evaluate(() => (window as unknown as { sent: string }).sent), other = await (await browser.newContext()).newPage(); await other.goto(url);
  await expect(other.locator('.said-text')).toContainText('I touched a real meteorite!', { timeout: 60_000 }); await audit(other);
});

test('moving the lamp overhead costs the reader cells', async ({ page }) => {
  await page.goto('./#/read'); const seen = async () => Number(await page.locator('.lampbar b').innerText()); await expect(page.locator('.lampbar b')).toBeVisible({ timeout: 60_000 });
  const side = await seen(); await page.getByLabel(/Lamp position/).fill('0'); await expect.poll(seen, { timeout: 20_000 }).toBeLessThan(side - 8);
});

test('nothing leaves the device', async ({ page }) => {
  const outside: string[] = [], sent: string[] = [];
  page.on('request', (r) => { if (/^(blob|data):/.test(r.url())) return; if (new URL(r.url()).origin !== 'http://localhost:5110') outside.push(r.url()); if (r.method() !== 'GET') sent.push(r.url()); });
  await sample(page); expect(outside).toEqual([]); expect(sent).toEqual([]);
});

test('works with no connection after one visit', async ({ page, context }) => {
  await page.goto('./'); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload();
  await page.goto('./#/read'); await sample(page); await context.setOffline(true);
  await page.goto('./#/library'); await page.reload(); await page.locator('.tile').first().click();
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
  for (const path of PATHS) { await page.goto('./' + path); await page.waitForTimeout(200); expect(await noSideScroll(page), path).toBe(true); }
  await sample(page); expect(await noSideScroll(page)).toBe(true);
});
