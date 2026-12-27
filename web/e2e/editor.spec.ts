import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fixture, openApp } from './fixture';

const inter = createRequire(import.meta.url).resolve('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf');
const summaries = (page: Page) => page.locator('.message .summary').allInnerTexts();

test('first visit shows a chat that ends in a QR message', async ({ page }) => {
  await openApp(page);
  expect((await summaries(page)).at(-1)).toContain('QR code');
});

test('edits, reorders, duplicates, deletes and undoes', async ({ page }) => {
  await openApp(page, fixture('type'));
  expect(await summaries(page)).toEqual(['are you home?', 'Yes why', 'QR code · birthdaywishbox.com']);
  await page.getByRole('button', { name: /^2 You/ }).click();
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('No, why?');
  await page.keyboard.press('Control+Enter');
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('new one');
  expect(await summaries(page)).toEqual(['are you home?', 'No, why?', 'QR code · birthdaywishbox.com', 'new one']);
  await page.getByRole('button', { name: 'Move message 4 up' }).click();
  await page.getByRole('button', { name: 'Duplicate message 1' }).click();
  await page.getByRole('button', { name: 'Delete message 3' }).click();
  expect(await summaries(page)).toEqual(['are you home?', 'are you home?', 'new one', 'QR code · birthdaywishbox.com']);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await summaries(page)).toHaveLength(5);
});

test('reorders by dragging', async ({ page }) => {
  await openApp(page, fixture('type'));
  const from = (await page.locator('.grip').nth(0).boundingBox())!;
  const to = (await page.locator('.message').nth(2).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, to.y + to.height - 4, { steps: 8 });
  await page.mouse.up();
  expect(await summaries(page)).toEqual(['Yes why', 'QR code · birthdaywishbox.com', 'are you home?']);
});

test('keeps the chat after a reload', async ({ page }) => {
  await openApp(page, fixture('type'));
  await page.getByLabel('Contact name').fill('Sam');
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByLabel('Contact name')).toHaveValue('Sam');
  expect(await summaries(page)).toHaveLength(3);
});

test('says so when the chat cannot be saved', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await openApp(page, fixture('type'));
  await expect(page.getByText('This browser could not save the chat')).toBeVisible();
});

test('downloads the phone with its body when that is on', async ({ page }) => {
  const project = fixture('type');
  project.phone.frame = 'body';
  await openApp(page, project);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  const png = readFileSync(await (await download).path());
  expect(png.readUInt32BE(16)).toBeGreaterThan(1206);
  expect(png.readUInt32BE(20)).toBeGreaterThan(2622);
});

test('replaces the conversation from a script, with errors per line and undo', async ({ page }) => {
  await openApp(page, fixture('type'));
  await page.getByRole('button', { name: 'Script' }).click();
  const box = page.getByLabel('Script', { exact: true });
  await expect(box).toHaveValue(/Maya: are you home\?/);
  await box.fill('Maya: hi\nno colon');
  await expect(page.getByText('Line 2:')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replace conversation' })).toBeDisabled();
  await box.fill('Maya: hi\nMe: hello [react 🎉]');
  await page.getByRole('button', { name: 'Replace conversation' }).click();
  expect(await summaries(page)).toEqual(['hi', 'hello']);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await summaries(page)).toHaveLength(3);
});

test('asks before a new chat', async ({ page }) => {
  await openApp(page, fixture('type'));
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  expect(await summaries(page)).toHaveLength(3);
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('button', { name: 'Start new chat' }).click();
  expect(await summaries(page)).toEqual(['Empty message']);
});

test('adds senders in a group chat', async ({ page }) => {
  await openApp(page, fixture('type'));
  await page.getByRole('button', { name: 'Group chat' }).click();
  await expect(page.getByLabel('Group name')).toBeVisible();
  await page.getByRole('button', { name: /^1 Maya/ }).click();
  await page.getByLabel('Sender').selectOption({ label: 'Leo' });
  await expect(page.locator('.message .chip').first()).toHaveText('Leo');
});

test('warns about missing fonts and loads one from the device', async ({ page }) => {
  await openApp(page, undefined, '');
  const banner = page.locator('.banner');
  await expect(banner).toContainText('Missing on this device');
  await page.getByRole('button', { name: 'Export video' }).click();
  await page.getByRole('button', { name: 'Export MP4' }).click();
  await expect(page.getByRole('dialog')).toContainText('will not match an iPhone');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Export MP4' })).toBeVisible();
  await page.getByRole('button', { name: 'Load fonts' }).click();

  const text = page.locator('.font-slot').first();
  await expect(text).toContainText('Missing');
  await text.locator('input[type=file]').setInputFiles({ name: 'Inter_400Regular.ttf', mimeType: 'font/ttf', buffer: readFileSync(inter) });
  await expect(text).toContainText('Loaded file');
  await expect(banner).not.toContainText('SF Pro Text');
  await page.reload();
  await page.getByRole('button', { name: 'Load fonts' }).click();
  await expect(text).toContainText('Inter_400Regular.ttf');
  await text.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Remove font' }).click();
  await expect(text).toContainText('Missing');
});

test('lays a reference screenshot over the preview', async ({ page }) => {
  await openApp(page, fixture('type'));
  await page.getByRole('button', { name: 'Compare' }).click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.locator('.panel input[type=file]').setInputFiles({ name: 'ref.png', mimeType: 'image/png', buffer: png });
  const overlay = page.getByAltText('Reference screenshot');
  await expect(overlay).toHaveCSS('opacity', '0.5');
  await page.getByRole('switch', { name: /Show the difference/ }).check();
  await expect(overlay).toHaveCSS('mix-blend-mode', 'difference');
  const [a, b] = [await overlay.boundingBox(), await page.locator('.preview canvas').boundingBox()];
  expect(Math.abs(a!.width - b!.width) + Math.abs(a!.x - b!.x) + Math.abs(a!.y - b!.y)).toBeLessThan(2);
});
