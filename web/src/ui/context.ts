import { createContext, use, useSyncExternalStore } from 'react';
import type { FontManager } from '../fonts/manager';
import type { ProjectStore } from '../model/store';
import type { Project } from '../model/types';
import type { Player } from './player';
import type { Tool } from './tool';

export type Panel = 'chat' | 'phone' | 'script' | 'export' | 'compare';
export interface ConfirmOptions { title: string; body: string; action: string; destructive?: boolean }

/** What both tools share. */
export interface Shell {
  tool: Tool;
  /** Asks first when an export is running. Returns false when the user stays. */
  openTool(tool: Tool): Promise<boolean>;
  fonts: FontManager;
  confirm(options: ConfirmOptions): Promise<boolean>;
  toast(message: string, tone?: 'info' | 'error'): void;
  /** True while an export is running, so leaving it asks first. */
  exportingRef: { current: boolean };
  /** Automated tests run without Apple fonts and skip the warning. */
  skipFontCheck: boolean;
}

export const ShellContext = createContext<Shell | null>(null);
export function useShell(): Shell {
  const shell = use(ShellContext);
  if (!shell) throw new Error('ShellContext is missing');
  return shell;
}

/** The Chat video tool. */
export interface App extends Shell {
  store: ProjectStore;
  player: Player;
  openPanel(panel: Panel, section?: string): void;
}

export const AppContext = createContext<App | null>(null);
export function useApp(): App {
  const app = use(AppContext);
  if (!app) throw new Error('AppContext is missing');
  return app;
}
export const useProject = (): Project => {
  const { store } = useApp();
  return useSyncExternalStore(store.subscribe, store.snapshot);
};
export const usePlayer = (): Player => {
  const { player } = useApp();
  useSyncExternalStore(player.subscribe, player.snapshot);
  return player;
};
/** Re-renders when the fonts change. */
export const useFontStatus = (): FontManager => {
  const { fonts } = useShell();
  useSyncExternalStore(fonts.subscribe, fonts.snapshot);
  return fonts;
};

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function formatTime(seconds: number): string {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
}
