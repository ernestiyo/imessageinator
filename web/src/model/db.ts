/**
 * Small IndexedDB stores on this device: loaded font files, the photos of the autosaved chat, and the pictures of the
 * autosaved slideshow. Each autosave deletes what it no longer uses from its own store, so the two never share one.
 */
const STORES = ['fonts', 'assets', 'slideAssets'] as const;
export type StoreName = (typeof STORES)[number];

/** The app's first name. Renaming it would lose everything people have saved. */
const NAME = 'imessageinator';
/** 1: fonts and assets. 2: slideAssets added. */
const VERSION = 2;
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      for (const store of STORES) {
        if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    request.onerror = () => { opening = null; reject(request.error ?? new Error('IndexedDB could not be opened.')); };
  });
  return opening;
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = work(tx.objectStore(store));
    // Wait for the transaction, so a full disk is reported instead of lost.
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? new Error('Saving to this browser failed.'));
    tx.onerror = () => reject(tx.error ?? new Error('Saving to this browser failed.'));
  });
}

export const dbAll = <T>(store: StoreName): Promise<T[]> => run(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
export const dbPut = (store: StoreName, value: { id: string }): Promise<unknown> => run(store, 'readwrite', (s) => s.put(value));
export const dbDelete = (store: StoreName, id: string): Promise<unknown> => run(store, 'readwrite', (s) => s.delete(id));
export async function closeDb(): Promise<void> {
  if (opening) (await opening).close();
  opening = null;
}
