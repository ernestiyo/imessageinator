import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { slideshowFileName } from '../src/export/name';
import { closeDb, dbAll, dbPut } from '../src/model/db';
import { sampleProject } from '../src/model/defaults';
import type { Asset, Project } from '../src/model/types';
import { makeSlide, normalizeSlideshow, picturesOf, sampleSlideshow } from '../src/slides/defaults';
import { SlideshowStore } from '../src/slides/store';
import type { SlideshowProject } from '../src/slides/types';

const asset = (id: string): Asset => ({ id, name: `${id}.png`, mime: 'image/png', dataUrl: `data:image/png;base64,${id}`, w: 1, h: 1, code: null });
const ids = async (store: 'assets' | 'slideAssets') => (await dbAll<Asset>(store)).map((a) => a.id).sort();

/** A chat with one photo, as the Chat video tool holds it. */
function chatWith(photo: string): Project {
  const p = sampleProject();
  p.messages[0] = { ...p.messages[0]!, kind: 'photo', photo };
  return { ...p, assets: { [photo]: asset(photo) } };
}
function slideshowWith(photo: string, chat: Project | null = null): SlideshowProject {
  return {
    ...sampleSlideshow(),
    slides: [makeSlide({ id: 's1', picture: photo, text: 'one' }), makeSlide({ id: 's2', kind: 'chat', chat })],
    assets: { [photo]: asset(photo) },
  };
}

/** Each load is like opening the page again: the modules start from nothing, the browser's storage stays. */
async function openPage() {
  vi.resetModules();
  const chat = await import('../src/model/storage');
  const slides = await import('../src/slides/storage');
  return { ...chat, ...slides };
}

beforeEach(async () => {
  await closeDb();
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
  await new Promise((resolve) => { const r = indexedDB.deleteDatabase('imessageinator'); r.onsuccess = resolve; r.onblocked = resolve; });
});

describe('the pictures of the two tools', () => {
  it('survive every save of the other tool', async () => {
    const app = await openPage();
    await app.autosave(chatWith('chat1'));
    await app.autosaveSlideshow(slideshowWith('slide1'));
    expect([await ids('assets'), await ids('slideAssets')]).toEqual([['chat1'], ['slide1']]);

    // The chat swaps its photo, then drops it. Its own old photos go, the slideshow's stay.
    await app.autosave(chatWith('chat2'));
    expect([await ids('assets'), await ids('slideAssets')]).toEqual([['chat2'], ['slide1']]);
    await app.autosave(sampleProject());
    expect([await ids('assets'), await ids('slideAssets')]).toEqual([[], ['slide1']]);

    // And the other way round.
    await app.autosave(chatWith('chat3'));
    await app.autosaveSlideshow(slideshowWith('slide2'));
    expect([await ids('assets'), await ids('slideAssets')]).toEqual([['chat3'], ['slide2']]);
    await app.autosaveSlideshow(sampleSlideshow());
    expect([await ids('assets'), await ids('slideAssets')]).toEqual([['chat3'], []]);
  });
  it('survive when the page is opened again before the other tool saves', async () => {
    const first = await openPage();
    await first.autosave(chatWith('chat1'));
    await first.autosaveSlideshow(slideshowWith('slide1'));
    const second = await openPage();
    await second.loadAutosave();
    await second.loadSlideshow();
    await second.autosave(sampleProject());
    expect([await ids('assets'), await ids('slideAssets')]).toEqual([[], ['slide1']]);
    expect(picturesOf((await second.loadSlideshow())!)).toEqual({ slide1: asset('slide1') });
  });
  it('are kept twice when a chat is copied into a slide, so the chat can change', async () => {
    const app = await openPage();
    await app.autosave(chatWith('chat1'));
    await app.autosaveSlideshow(slideshowWith('slide1', chatWith('chat1')));
    expect([await ids('assets'), await ids('slideAssets')]).toEqual([['chat1'], ['chat1', 'slide1']]);
    await app.autosave(sampleProject());
    expect(await ids('slideAssets')).toEqual(['chat1', 'slide1']);
    expect((await app.loadSlideshow())!.slides[1]!.chat!.assets.chat1).toEqual(asset('chat1'));
  });
});

describe('the slideshow autosave', () => {
  it('brings everything back, with only small text in localStorage', async () => {
    const app = await openPage();
    const p = slideshowWith('slide1', chatWith('chat1'));
    await app.autosaveSlideshow(p);
    expect(localStorage.getItem('wishbox-studio.slideshow')).not.toContain('base64');
    expect(await (await openPage()).loadSlideshow()).toEqual(p);
  });
  it('ends with the last change when saves overlap', async () => {
    const app = await openPage();
    await Promise.all([app.autosaveSlideshow(slideshowWith('slide1')), app.autosaveSlideshow(slideshowWith('slide2'))]);
    expect(await ids('slideAssets')).toEqual(['slide2']);
    expect(Object.keys((await app.loadSlideshow())!.assets)).toEqual(['slide2']);
  });
  it('adds its store to a database from before, and keeps what was in it', async () => {
    await new Promise<void>((resolve) => {
      const request = indexedDB.open('imessageinator', 1);
      request.onupgradeneeded = () => {
        for (const store of ['fonts', 'assets']) request.result.createObjectStore(store, { keyPath: 'id' }).put({ id: `old-${store}` });
      };
      request.onsuccess = () => { request.result.close(); resolve(); };
    });
    expect((await dbAll<Asset>('assets')).map((a) => a.id)).toEqual(['old-assets']);
    expect((await dbAll<Asset>('fonts')).map((a) => a.id)).toEqual(['old-fonts']);
    await dbPut('slideAssets', asset('new'));
    expect(await ids('slideAssets')).toEqual(['new']);
  });
});

describe('slideshow files', () => {
  it('open again exactly as saved, with pictures and copied chats', async () => {
    const app = await openPage();
    const p = slideshowWith('slide1', chatWith('chat1'));
    expect(await app.openStudioFile(app.slideshowToFile(p))).toEqual({ tool: 'slideshow', project: p });
  });
  it('are told apart from chats, and from anything else', async () => {
    const app = await openPage();
    const chat = chatWith('chat1');
    expect(await app.openStudioFile(app.projectToFile(chat))).toEqual({ tool: 'chat', project: chat });
    await expect(app.openStudioFile(new Blob(['{"app":"other"}']))).rejects.toThrow('not a Wishbox Studio project');
    await expect(app.openStudioFile(new Blob(['nope']))).rejects.toThrow('not valid JSON');
    expect(() => normalizeSlideshow({ app: 'wishbox-slideshow', version: 2, slides: [] })).toThrow('newer version');
  });
  it('leave out pictures nothing uses', async () => {
    const app = await openPage();
    const p = slideshowWith('slide1');
    const saved = JSON.parse(await app.slideshowToFile({ ...p, assets: { ...p.assets, spare: asset('spare') } }).text()) as SlideshowProject;
    expect(Object.keys(saved.assets)).toEqual(['slide1']);
  });
  it('get defaults for anything missing or out of range', () => {
    const p = normalizeSlideshow({ app: 'wishbox-slideshow', size: '1:1', slides: [{ kind: 'poem', view: { zoom: 99 }, color: -1, chat: { app: 'other' } }] });
    expect(p).toMatchObject({ size: '9:16', output: { format: 'jpg', quality: 0.92 } });
    expect(p.covers).toHaveLength(1);
    expect(p.slides[0]).toMatchObject({ kind: 'photo', text: '', color: null, chat: null, view: { x: 0, y: 0, zoom: 4 } });
  });
  it('are named after the first words of the first cover', () => {
    const at = new Date(2026, 11, 7, 9, 5);
    const p = sampleSlideshow();
    p.covers[0]!.text = '5 birthday gifts for him\nthat aren’t cologne';
    expect(slideshowFileName(p, 'zip', '', at)).toBe('slideshow-5-birthday-gifts-for-him-that-20261207-0905.zip');
    expect(slideshowFileName(p, 'jpg', '02', at)).toBe('slideshow-5-birthday-gifts-for-him-that-02-20261207-0905.jpg');
    p.covers[0]!.text = '🎂';
    expect(slideshowFileName(p, 'zip', '', at)).toBe('slideshow-untitled-20261207-0905.zip');
  });
});

describe('slideshow undo', () => {
  it('takes a picture and its place on the slide back in one step', () => {
    const store = new SlideshowStore(slideshowWith('slide1'));
    store.picture('s1', asset('new'));
    expect(store.project.slides[0]!.picture).toBe('new');
    store.undo();
    expect(store.project.slides[0]!.picture).toBe('slide1');
    expect(Object.keys(store.project.assets)).toEqual(['slide1']);
  });
});
