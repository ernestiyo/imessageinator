import { createContext, use, useSyncExternalStore } from 'react';
import type { FontManager } from '../fonts/manager';
import type { ProjectStore } from '../model/store';
import type { Project } from '../model/types';
import type { Player } from './player';

export type Panel = 'chat' | 'phone' | 'script' | 'export' | 'compare';
export interface ConfirmOptions { title: string; body: string; action: string; destructive?: boolean }

export interface App {
  store: ProjectStore;
  player: Player;
  fonts: FontManager;
  openPanel(panel: Panel, section?: string): void;
  confirm(options: ConfirmOptions): Promise<boolean>;
  toast(message: string, tone?: 'info' | 'error'): void;
  /** True while a video is being made, so leaving the export panel asks first. */
  exportingRef: { current: boolean };
  /** Automated tests run without Apple fonts and skip the warning. */
  skipFontCheck: boolean;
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
  const { fonts } = useApp();
  useSyncExternalStore(fonts.subscribe, fonts.snapshot);
  return fonts;
};

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function formatTime(seconds: number): string {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
}
