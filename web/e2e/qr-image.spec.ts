import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { BASE } from '../playwright.config';
import type { Box, Project } from '../src/model/types';
import { classicCard, mosaicCard, type Card } from '../tests/cards';
import { fixture, openApp, watch } from './fixture';

const LINK = 'https://birthdaywishbox.com/g/demo';

/** The card as an image file, drawn by the browser itself. */
async function fileOf(page: Page, { w, h, rects }: Card, type: 'image/png' | 'image/jpeg'): Promise<Buffer> {
  const url = await page.evaluate(({ w, h, rects, type }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = canvas.getContext('2d')!;
    if (type === 'image/jpeg') { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); }
    for (const [x, y, rw, rh, color] of rects) { ctx.fillStyle = color; ctx.fillRect(x, y, rw, rh); }
    return canvas.toDataURL(type, 0.7);
  }, { w, h, rects, type });
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}
async function savedProject(page: Page): Promise<Project> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save project' }).click();
  return JSON.parse(readFileSync(await (await download).path(), 'utf8')) as Project;
}
function expectCode(project: Project, code: Box): void {
  const found = Object.values(project.assets)[0]!.code!;
  // JPEG may move an edge by a pixel.
  for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(found[k] - code[k]), k).toBeLessThan(0.004);
}

for (const [name, card] of Object.entries({ Classic: classicCard(LINK), Mosaic: mosaicCard(LINK) })) {
  for (const type of ['image/png', 'image/jpeg'] as const) {
    test(`finds the code in a ${name} ${type.slice(6)}, also in a project saved before`, async ({ page }) => {
      const seen = watch(page, BASE);
      await openApp(page, fixture('type'));
      await page.locator('.message-toggle').last().click();
      await page.getByRole('radio', { name: 'Use my image' }).check();
      await page.locator('.photo-pick input[type=file]').setInputFiles({ name: 'card', mimeType: type, buffer: await fileOf(page, card, type) });
      await expect(page.locator('.photo-pick img')).toBeVisible();
      const project = await savedProject(page);
      expectCode(project, card.code);

      for (const asset of Object.values(project.assets)) delete asset.code;
      await openApp(page, project);
      expectCode(await savedProject(page), card.code);
      expect(seen.problems).toEqual([]);
    });
  }
}
