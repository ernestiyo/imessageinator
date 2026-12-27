import { expect, test } from '@playwright/test';
import ffprobe from '@ffprobe-installer/ffprobe';
import { execFileSync } from 'node:child_process';
import { chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE } from '../playwright.config';
import { compileTimeline } from '../src/engine/timeline';
import { durationOf, fixture, openApp, RESULTS, seek, watch } from './fixture';

for (const mode of ['type', 'scroll'] as const) {
  test(`exports a 60 fps H.264 video in ${mode} mode`, async ({ page }) => {
    const seen = watch(page, BASE);
    await openApp(page, fixture(mode));
    const duration = await durationOf(page);
    // Same length as the engine computes on its own; text widths differ, so only Type & send is exact.
    if (mode === 'type') expect(duration).toBeCloseTo(compileTimeline(fixture(mode)).duration, 6);

    await page.getByRole('button', { name: 'Export video' }).click();
    await expect(page.locator('.specs')).toContainText('1080 × 1920, 60 fps');
    const before = seen.requests.length;
    const download = page.waitForEvent('download', { timeout: 100_000 });
    await page.getByRole('button', { name: 'Export MP4' }).click();
    await expect(page.getByLabel('Export progress')).toBeVisible();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^imessage-maya-\d{8}-\d{4}\.mp4$/);
    const path = join(RESULTS, `export-${mode}.mp4`);
    await file.saveAs(path);
    await expect(page.getByText(/^Saved imessage-maya/)).toBeVisible();

    if (process.platform !== 'win32') chmodSync(ffprobe.path, 0o755);
    const info = JSON.parse(execFileSync(ffprobe.path, ['-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', path]).toString()) as {
      streams: { codec_type: string; codec_name: string; width: number; height: number; avg_frame_rate: string; nb_read_packets: string; duration: string }[];
    };
    expect(info.streams.map((s) => s.codec_type), 'video only, no audio track').toEqual(['video']);
    const video = info.streams[0]!;
    expect(video).toMatchObject({ codec_name: 'h264', width: 1080, height: 1920, avg_frame_rate: '60/1' });
    expect(Number(video.nb_read_packets), 'no frame is dropped').toBe(Math.round(duration * 60));
    expect(Math.abs(Number(video.duration) - duration)).toBeLessThanOrEqual(1 / 60);

    expect(seen.requests.slice(before), 'exporting makes no request').toEqual([]);
    expect(seen.problems).toEqual([]);
  });
}

test('without a worker canvas, encodes on the page', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'OffscreenCanvas', { value: undefined }); });
  const seen = watch(page, BASE);
  const project = fixture('type');
  project.messages = project.messages.slice(0, 1);
  await openApp(page, project);
  await page.getByRole('button', { name: 'Export video' }).click();
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Export MP4' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.mp4$/);
  expect(seen.problems).toEqual([]);
});

test('without WebCodecs, records in real time and says so first', async ({ page }) => {
  await page.addInitScript(() => { Reflect.deleteProperty(window, 'VideoEncoder'); });
  const seen = watch(page, BASE);
  await openApp(page, fixture('type'));
  await page.getByRole('button', { name: 'Export video' }).click();
  await expect(page.getByText('plays in real time and may drop frames')).toBeVisible();
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Export MP4' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.(mp4|webm)$/);
  expect(readFileSync(await file.path()).length).toBeGreaterThan(20_000);
  expect(seen.problems).toEqual([]);
});

test('stops an export on Cancel', async ({ page }) => {
  await openApp(page, fixture('type', 0.5));
  await page.getByRole('button', { name: 'Export video' }).click();
  await page.getByRole('button', { name: 'Export MP4' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Export MP4' })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('saves stills of the key moments', async ({ page }) => {
  const project = fixture('type', 1);
  await openApp(page, project);
  const tl = compileTimeline(project);
  const qr = tl.qr!;
  const moments = {
    'first-frame': 0,
    'mid-typing': tl.sessions[0]!.strokes[4]!.t + 0.03,
    'typing-indicator': tl.steps.find((s) => s.cause === 'typing')!.t + 0.4,
    'qr-menu': qr.menuTapAt - 0.1,
    'end-screen': tl.baseDuration - 0.05,
  };
  const sizes = new Set<number>();
  for (const [name, t] of Object.entries(moments)) {
    await seek(page, t);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PNG' }).click();
    const file = await download;
    const path = join(RESULTS, `still-${name}.png`);
    await file.saveAs(path);
    const png = readFileSync(path);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], 'full iPhone resolution').toEqual([1206, 2622]);
    sizes.add(png.length);
  }
  // The same moment is the same picture, bit for bit, also after showing other moments.
  await seek(page, moments['mid-typing']);
  const again = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  expect(readFileSync(await (await again).path()).equals(readFileSync(join(RESULTS, 'still-mid-typing.png')))).toBe(true);
  expect(sizes.size, 'every still is a different picture').toBe(5);
});
