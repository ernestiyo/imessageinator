import { dbAll, dbDelete, dbPut } from './db';
import type { Asset } from './types';

type Assets = Record<string, Asset>;

/** The same pictures without their bytes, small enough for localStorage. */
export const withoutData = (assets: Assets): Assets =>
  Object.fromEntries(Object.entries(assets).map(([id, a]) => [id, { ...a, dataUrl: '' }]));

/**
 * The pictures of one tool's autosave, in a store of their own. It deletes only what it has put or loaded itself, and only
 * from its own store, so saving a chat can never remove the pictures of a slideshow, or the other way round.
 */
export class AssetShelf {
  private readonly saved = new Set<string>();
  private readonly store: 'assets' | 'slideAssets';
  constructor(store: 'assets' | 'slideAssets') { this.store = store; }

  async put(assets: Asset[]): Promise<void> {
    for (const asset of assets) {
      if (!this.saved.has(asset.id)) { await dbPut(this.store, asset); this.saved.add(asset.id); }
    }
  }
  async keepOnly(used: Set<string>): Promise<void> {
    for (const id of [...this.saved]) if (!used.has(id)) { await dbDelete(this.store, id); this.saved.delete(id); }
  }
  async load(): Promise<{ fill(assets: Assets): Assets }> {
    const stored = await dbAll<Asset>(this.store).catch(() => []);
    stored.forEach((a) => this.saved.add(a.id));
    const byId = new Map(stored.map((a) => [a.id, a]));
    /** Puts the bytes back. A picture that is gone is left out. */
    return { fill: (assets) => Object.fromEntries(Object.keys(assets).flatMap((id) => { const a = byId.get(id); return a ? [[id, a]] : []; })) };
  }
}
