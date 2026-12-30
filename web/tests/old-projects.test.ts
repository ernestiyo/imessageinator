import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDb } from '../src/model/db';
import { loadAutosave, projectFromFile, projectToFile } from '../src/model/storage';
import type { Asset, Project } from '../src/model/types';

/**
 * Both files were saved by the app when it was still called iMessageinator (commit 17fe181), through its own
 * Save project button and its own autosave. They must keep opening, whatever the product is called.
 */
const read = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const file = read('chat-before-wishbox-studio.imessageinator.json');
const autosaved = read('chat-autosave-before-wishbox-studio.json');
const photos = Object.values((JSON.parse(file) as Project).assets);

/** A database as the old version of the app left it: version 1, with the two stores it knew. */
const oldDatabase = (assets: Asset[]) => new Promise<void>((resolve, reject) => {
  const request = indexedDB.open('imessageinator', 1);
  request.onupgradeneeded = () => {
    for (const store of ['fonts', 'assets']) request.result.createObjectStore(store, { keyPath: 'id' });
    for (const asset of assets) request.transaction!.objectStore('assets').put(asset);
  };
  request.onsuccess = () => { request.result.close(); resolve(); };
  request.onerror = () => reject(request.error);
});

beforeEach(async () => {
  await closeDb();
  await new Promise((resolve) => { indexedDB.deleteDatabase('imessageinator').onsuccess = resolve; });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('chats saved before the app became Wishbox Studio', () => {
  it('open from a project file, with every message and photo', async () => {
    const project = await projectFromFile(new Blob([file]));
    expect(project).toEqual(JSON.parse(file));
    expect(project.messages.map((m) => m.text || m.kind)).toEqual(['are you home?', 'Yes why 🎂', 'photo', 'qr']);
    expect(project.assets[project.messages[2]!.photo!]!.dataUrl).toMatch(/^data:image\/png;base64,/);
  });
  it('are saved again under the same name for the app, so older copies of the app can open them', async () => {
    const saved = JSON.parse(await projectToFile(await projectFromFile(new Blob([file]))).text()) as Project;
    expect(saved.app).toBe('imessageinator');
    expect(saved.version).toBe(1);
  });
  it('come back from the autosave of this browser', async () => {
    await oldDatabase(photos);
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'imessageinator.project' ? autosaved : null) });
    expect(await loadAutosave()).toEqual(JSON.parse(file));
  });
});
