import { describe, expect, it, vi } from 'vitest';
import { outputSize, placePhone } from '../src/engine/compose';
import { approximateShaper } from '../src/engine/text';
import { fileName } from '../src/export/name';
import { blankProject, domainOf, endingQr, normalizeProject, sampleProject } from '../src/model/defaults';
import { projectFromFile, projectToFile, pruneAssets } from '../src/model/storage';
import { ProjectStore } from '../src/model/store';
import type { Asset, Project } from '../src/model/types';
import { chat, QR } from './helpers';

const asset = (id: string): Asset => ({ id, name: `${id}.png`, mime: 'image/png', dataUrl: 'data:image/png;base64,AAAA', w: 1, h: 1 });

describe('project files', () => {
  it('open again exactly as saved, photos included', async () => {
    const p: Project = { ...sampleProject(), assets: { a1: asset('a1') } };
    p.messages[0] = { ...p.messages[0]!, kind: 'photo', photo: 'a1' };
    expect(await projectFromFile(projectToFile(p))).toEqual(p);
  });
  it('leave out photos nothing uses', () => {
    const p: Project = { ...sampleProject(), assets: { a1: asset('a1'), a2: asset('a2') } };
    p.phone.background = 'a2';
    expect(Object.keys(pruneAssets(p).assets)).toEqual(['a2']);
  });
  it('get defaults for anything missing', () => {
    const p = normalizeProject({ app: 'imessageinator', messages: [{ text: 'hi', from: 'nobody' }] });
    expect(p.messages[0]).toMatchObject({ kind: 'text', text: 'hi', from: p.participants[0]!.id });
    expect(p.export.fps).toBe(60);
  });
  it('are refused with a clear message when they are something else', async () => {
    await expect(projectFromFile(new Blob(['nope']))).rejects.toThrow('not valid JSON');
    await expect(projectFromFile(new Blob(['{"a":1}']))).rejects.toThrow('not an iMessageinator project');
    expect(() => normalizeProject({ app: 'imessageinator', version: 9, messages: [] })).toThrow('newer version');
  });
});

describe('sample chat', () => {
  it('ends with a QR message', () => {
    const p = sampleProject();
    expect(p.messages.at(-1)!.kind).toBe('qr');
    expect(endingQr(p)?.id).toBe(p.messages.at(-1)!.id);
    expect(p.export.fps).toBe(60);
  });
});

describe('undo', () => {
  const name = (p: Project) => p.participants[0]!.name;
  const rename = (s: ProjectStore, value: string, key = '') => s.update((p) => ({ ...p, participants: [{ ...p.participants[0]!, name: value }] }), key);
  it('goes back and forward', () => {
    const s = new ProjectStore(blankProject());
    rename(s, 'A');
    rename(s, 'B');
    s.undo();
    expect(name(s.project)).toBe('A');
    s.undo();
    expect(name(s.project)).toBe('Maya');
    s.redo();
    s.redo();
    expect(name(s.project)).toBe('B');
    expect(s.canRedo).toBe(false);
  });
  it('takes quick typing in one field as one step', () => {
    vi.useFakeTimers();
    const s = new ProjectStore(blankProject());
    for (const v of ['S', 'Sa', 'Sam']) { rename(s, v, 'name'); vi.advanceTimersByTime(200); }
    vi.advanceTimersByTime(2000);
    rename(s, 'Sammy', 'name');
    s.undo();
    expect(name(s.project)).toBe('Sam');
    s.undo();
    expect(name(s.project)).toBe('Maya');
    vi.useRealTimers();
  });
});

describe('export', () => {
  it('names the file after the contact and the minute', () => {
    const at = new Date(2026, 11, 7, 9, 5);
    const p = chat(['hi']);
    expect(fileName(p, 'mp4', at)).toBe('imessage-maya-20261207-0905.mp4');
    p.participants[0]!.name = 'Ana María / 2';
    expect(fileName(p, 'mp4', at)).toBe('imessage-ana-maria-2-20261207-0905.mp4');
    p.participants[0]!.name = '🎂';
    expect(fileName(p, 'mp4', at)).toBe('imessage-chat-20261207-0905.mp4');
  });
  it('has the right sizes, always even', () => {
    const p = chat([QR]);
    expect(outputSize(p)).toEqual({ w: 1080, h: 1920 });
    for (const frame of ['none', 'body'] as const) {
      const size = outputSize({ ...p, phone: { ...p.phone, frame }, export: { ...p.export, size: 'original' } });
      expect(size.w).toBe(1080);
      expect(size.h % 2).toBe(0);
      expect(size.h).toBeGreaterThan(2000);
    }
  });
  it('makes the phone smaller for a title and keeps it inside', () => {
    const p = chat([QR]);
    const size = { w: 1080, h: 1920 };
    const plain = placePhone(p, size, approximateShaper());
    const titled = placePhone({ ...p, export: { ...p.export, title: 'She did not expect this present' } }, size, approximateShaper());
    expect(titled.k).toBeLessThan(plain.k);
    expect(titled.y).toBeGreaterThan(plain.y);
  });
  it('reads the domain Safari shows', () => {
    expect(['https://www.example.com/x', 'example.com/y', 'http://a.b.example.org', ''].map(domainOf)).toEqual(['example.com', 'example.com', 'a.b.example.org', '']);
  });
});
