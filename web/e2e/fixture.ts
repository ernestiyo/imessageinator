import { expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Project } from '../src/model/types';

export const RESULTS = fileURLToPath(new URL('../test-results/', import.meta.url));
mkdirSync(RESULTS, { recursive: true });

/** A short chat with every kind of step, so the export test stays quick. */
export function fixture(mode: 'type' | 'scroll', speed = 2): Project {
  const message = (id: string, patch: object) => ({
    id, from: 'maya', kind: 'text', text: '', photo: null, qrLink: '', qrSource: 'generated', time: '', dateLine: { on: false, text: '' },
    pauseAfter: 0, typing: { mode: 'fixed', seconds: 0.6 }, reaction: null, ...patch,
  });
  return {
    app: 'imessageinator', version: 1, seed: 7, appearance: 'light', service: 'imessage',
    group: { on: false, name: 'Crew', avatar: null }, participants: [{ id: 'maya', name: 'Maya', avatar: null }],
    messages: [
      message('m1', { text: 'are you home?', dateLine: { on: true, text: 'Today 9:41 AM' } }),
      message('m2', { from: 'me', text: 'Yes why' }),
      ...(mode === 'scroll' ? Array.from({ length: 8 }, (_, i) => message(`f${i}`, { from: i % 2 ? 'me' : 'maya', text: `One more line of the chat, number ${i + 1}` })) : []),
      message('m3', { kind: 'qr', qrLink: 'https://birthdaywishbox.com/g/demo', time: '9:42' }),
    ],
    phone: {
      unread: 3, textSize: 'Large', bold: false, background: null, frame: 'none', receipt: 'delivered', showTaps: true,
      status: { time: '9:41', wifi: true, charging: false, battery: 82, showPercent: false, signal: 4 },
    },
    playback: { mode, speed },
    export: { size: '9:16', fps: 60, title: '', fill: { kind: 'color', color: '#14102B' }, endScreen: 'safari', endHold: 0.5 },
    assets: {},
  } as Project;
}

/** Fails the test on any page error, and on any request to another place than this site. */
export function watch(page: Page, origin: string): { problems: string[]; requests: string[] } {
  const seen = { problems: [] as string[], requests: [] as string[] };
  page.on('pageerror', (e) => seen.problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') seen.problems.push(`console: ${m.text()}`); });
  page.on('request', (r) => {
    const url = r.url();
    if (/^(data|blob):/.test(url)) return;
    seen.requests.push(url);
    if (!url.startsWith(origin)) seen.problems.push(`request to another site: ${url}`);
  });
  return seen;
}

export async function openApp(page: Page, project?: Project, query = '?skip-font-check'): Promise<void> {
  await page.goto(`./${query}`);
  await expect(page.getByRole('heading', { name: 'Wishbox Studio' })).toBeVisible();
  if (project) {
    await page.locator('input[type=file][accept*=json]').setInputFiles({ name: 'fixture.imessageinator.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
    await expect(page.getByText(/^Opened fixture/)).toBeVisible();
  }
}

/** Length of the video in seconds, read from the position slider. */
export const durationOf = async (page: Page): Promise<number> => Number(await page.getByLabel('Position').getAttribute('max'));
export async function seek(page: Page, t: number): Promise<void> {
  await page.getByLabel('Position').evaluate((el, value) => { (el as HTMLInputElement).value = value; el.dispatchEvent(new Event('input', { bubbles: true })); }, String(t));
}
