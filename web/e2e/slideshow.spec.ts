import { expect, test, type Locator, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE } from '../playwright.config';
import { openApp, RESULTS, watch } from './fixture';

test.describe.configure({ timeout: 60_000 });
test.use({ actionTimeout: 10_000 });

const SCRIPT = `size: 9:16
preset: his-birthday
caption: the small stuff hits hardest
tags: #boyfriendbirthday #birthdayideas
--- cover
4 birthday gifts for him that aren't cologne
--- cover color
What he asked for vs what he got
--- photo
1. A playlist, one song per month
credit: Drawn by this test
--- color
2. Dinner where you first met
--- chat
3. A chat he will not forget
--- gift app
4. A gift on his phone. I made it!
--- color
Which one would make him cry?
--- photo
Save this for the week before`;

/** A picture drawn by the test itself, so no photo is needed. */
async function drawing(page: Page, name: string, w: number, h: number) {
  const data = await page.evaluate(({ w, h }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = canvas.getContext('2d')!;
    const shade = ctx.createLinearGradient(0, 0, w, h);
    shade.addColorStop(0, '#FFE3B3'); shade.addColorStop(0.5, '#E98F6B'); shade.addColorStop(1, '#4F7CA3');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `hsl(${i * 37} 60% 60%)`;
      ctx.beginPath(); ctx.arc((i * 211) % w, (i * 137) % h, 30 + (i % 6) * 14, 0, 7); ctx.fill();
    }
    return canvas.toDataURL('image/png').split(',')[1]!;
  }, { w, h });
  return { name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

/** Size and number of colors of an image file, decoded by the browser. */
const inspect = (page: Page, jpg: Uint8Array) => page.evaluate(async (data) => {
  const image = Object.assign(new Image(), { src: `data:image/jpeg;base64,${data}` });
  await image.decode();
  const ctx = new OffscreenCanvas(image.naturalWidth, image.naturalHeight).getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.naturalWidth, image.naturalHeight).data;
  const colors = new Set<number>();
  for (let i = 0; i < pixels.length; i += 4 * 97) colors.add((pixels[i]! << 16) | (pixels[i + 1]! << 8) | pixels[i + 2]!);
  return { w: image.naturalWidth, h: image.naturalHeight, colors: colors.size };
}, Buffer.from(jpg).toString('base64'));

const thumbs = (page: Page): Locator => page.locator('.thumb');
const current = (page: Page): Locator => page.locator('.thumb[aria-current]');
const tab = (page: Page, name: string): Locator => page.getByRole('navigation', { name: 'Slideshow panels' }).getByRole('button', { name });

async function openSlideshow(page: Page): Promise<void> {
  await openApp(page);
  await page.getByRole('radio', { name: 'Slideshow' }).check();
  await expect(tab(page, 'Slides')).toBeVisible();
}

test('a pasted script and pictures become a ZIP with one folder per cover', async ({ page }) => {
  const seen = watch(page, BASE);
  await openSlideshow(page);
  await tab(page, 'Script').click();
  await page.locator('.panel textarea').fill(SCRIPT);
  await page.getByRole('button', { name: 'Replace slideshow' }).click();
  await expect(thumbs(page)).toHaveCount(8);

  // Pictures for the photo slides and the gift, and the open chat for the chat slide.
  const photo = await drawing(page, 'photo.png', 1500, 1100);
  const screenshot = await drawing(page, 'gift.png', 603, 1311);
  for (const at of [0, 2, 5, 7]) {
    await thumbs(page).nth(at).click();
    await page.locator('.photo-pick input[type=file]').setInputFiles(at === 5 ? screenshot : photo);
    await expect(page.locator('.photo-pick img')).toBeVisible();
  }
  await thumbs(page).nth(4).click();
  await page.getByRole('button', { name: 'Use the current chat' }).click();
  await expect(page.getByLabel(/^Moment/)).toBeVisible();
  await expect(page.locator('.slide-note')).toHaveCount(0);

  await tab(page, 'Export').click();
  await page.waitForLoadState('networkidle');
  const before = seen.requests.length;
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Export ZIP' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.zip$/);
  expect(seen.requests.slice(before), 'exporting asks for nothing').toEqual([]);

  const files = unzipSync(readFileSync(await file.path()));
  const pictures = ['01', '02', '03', '04', '05', '06', '07'].map((n) => `${n}.jpg`);
  expect(Object.keys(files).sort()).toEqual(['hook-a', 'hook-b'].flatMap((folder) => [...pictures, 'caption.txt'].map((name) => `${folder}/${name}`)));
  for (const folder of ['hook-a', 'hook-b']) {
    for (const name of pictures) {
      const { w, h, colors } = await inspect(page, files[`${folder}/${name}`]!);
      expect([w, h], `${folder}/${name}`).toEqual([1080, 1920]);
      expect(colors, `${folder}/${name} is not empty`).toBeGreaterThan(10);
    }
    const caption = new TextDecoder().decode(files[`${folder}/caption.txt`]);
    expect(caption).toContain('the small stuff hits hardest');
    expect(caption).toContain('#boyfriendbirthday #birthdayideas');
  }
  const same = (name: string) => Buffer.from(files[`hook-a/${name}`]!).equals(Buffer.from(files[`hook-b/${name}`]!));
  expect(pictures.map(same), 'only the cover differs').toEqual([false, true, true, true, true, true, true]);

  for (const [kind, name] of [['photo', '02'], ['color', '03'], ['chat', '04'], ['gift', '05']]) writeFileSync(join(RESULTS, `slide-${kind}.jpg`), files[`hook-a/${name}.jpg`]!);
  expect(seen.problems).toEqual([]);
});

test('slides can be added, moved and deleted on a small screen, and come back after a reload', async ({ page }) => {
  const seen = watch(page, BASE);
  await page.setViewportSize({ width: 375, height: 667 });
  await openSlideshow(page);
  const start = await thumbs(page).count();

  await thumbs(page).nth(0).click();
  await page.keyboard.press('ArrowRight');
  await expect(thumbs(page).nth(1)).toHaveAttribute('aria-current', 'true');
  await page.locator('.panel textarea').focus();
  await page.keyboard.press('ArrowRight');
  await expect(thumbs(page).nth(1), 'a text field keeps its arrow keys').toHaveAttribute('aria-current', 'true');

  await page.getByRole('button', { name: 'Add slide' }).click();
  await page.locator('.panel textarea').fill('A brand new slide');
  await expect(current(page)).toHaveAccessibleName('Slide 2: A brand new slide');
  await page.getByRole('button', { name: 'Move slide 2 right' }).click();
  await expect(current(page)).toHaveAccessibleName('Slide 3: A brand new slide');
  await page.getByRole('button', { name: 'Duplicate slide 3' }).click();
  await expect(thumbs(page)).toHaveCount(start + 2);
  await page.getByRole('button', { name: 'Delete slide 4' }).click();
  await expect(thumbs(page)).toHaveCount(start + 1);

  for (const name of ['Script', 'Style', 'Check', 'Export', 'Slides']) {
    await tab(page, name).click();
    await expect(page.locator('.panel h2')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no sideways scrolling in ${name}`).toBeLessThanOrEqual(0);
  }

  await expect.poll(() => page.evaluate(() => localStorage.getItem('wishbox-studio.slideshow') ?? '')).toContain('A brand new slide');
  await page.reload();
  await expect(thumbs(page)).toHaveCount(start + 1);
  expect(seen.problems).toEqual([]);
});
