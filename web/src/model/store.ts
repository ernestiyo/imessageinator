import type { Asset, Message, Project } from './types';

const LIMIT = 80;

/** A project with undo. Quick edits to the same field count as one step. */
export class UndoStore<P extends object> {
  private past: P[] = [];
  private future: P[] = [];
  private last: { key: string; at: number } | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(public project: P) {}

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  snapshot = (): P => this.project;
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }

  update(change: (p: P) => P, mergeKey = ''): void {
    const next = change(this.project);
    if (next === this.project) return;
    const now = Date.now();
    const merge = mergeKey !== '' && this.last?.key === mergeKey && now - this.last.at < 900;
    if (!merge) this.past = [...this.past.slice(-LIMIT + 1), this.project];
    this.last = { key: mergeKey, at: now };
    this.future = [];
    this.set(next);
  }
  undo(): void {
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push(this.project);
    this.last = null;
    this.set(previous);
  }
  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.project);
    this.last = null;
    this.set(next);
  }
  /** Replaces the project without an undo step, for loading at start. */
  reset(project: P): void {
    this.past = [];
    this.future = [];
    this.set(project);
  }

  private set(project: P): void {
    this.project = project;
    this.listeners.forEach((fn) => fn());
  }
}

/** The project of the Chat video tool. */
export class ProjectStore extends UndoStore<Project> {
  message(id: string, patch: Partial<Message>, field = ''): void {
    this.update((p) => ({ ...p, messages: p.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) }), field ? `${id}:${field}` : '');
  }
  withAsset(asset: Asset, change: (p: Project) => Project): void {
    this.update((p) => change({ ...p, assets: { ...p.assets, [asset.id]: asset } }));
  }
}
