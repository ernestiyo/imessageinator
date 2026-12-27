import { expect, test } from '@playwright/test';
import { BASE } from '../playwright.config';
import { durationOf, fixture, openApp, seek, watch } from './fixture';

/** Runs in Chromium, Firefox, WebKit, and in phone-sized Safari and Chrome. */
test('loads under the sub-path, plays, and makes no request after loading', async ({ page }) => {
  const seen = watch(page, BASE);
  await openApp(page, fixture('type'));
  await page.waitForLoadState('networkidle');
  const loaded = seen.requests.length;

  const canvas = page.locator('.preview canvas');
  const colors = () => canvas.evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    const set = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 97) set.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
    return set.size;
  });
  const duration = await durationOf(page);
  for (const share of [0.1, 0.35, 0.7, 0.85, 0.99]) {
    await seek(page, duration * share);
    await page.waitForTimeout(80);
    expect(await colors(), `picture at ${share}`).toBeGreaterThan(5);
  }
  await seek(page, 0);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => Number(await page.getByLabel('Position').inputValue()), { timeout: 15_000 }).toBeGreaterThan(0.5);
  await page.getByRole('button', { name: 'Pause' }).click();

  for (const panel of ['Phone settings', 'Compare', 'Export video']) {
    await page.getByRole('button', { name: panel }).click();
    await expect(page.locator('.panel h2')).toBeVisible();
  }
  // Every browser must offer some way to export, or say plainly that it cannot.
  await expect(page.locator('.specs')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'no sideways scrolling').toBeLessThanOrEqual(0);

  expect(seen.requests.slice(loaded)).toEqual([]);
  expect(seen.problems).toEqual([]);
});
