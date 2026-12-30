/** The two tools of Wishbox Studio. The last one used is remembered in this browser. */
export type Tool = 'chat' | 'slideshow';

const KEY = 'wishbox-studio.tool';

export function savedTool(): Tool {
  try { return localStorage.getItem(KEY) === 'slideshow' ? 'slideshow' : 'chat'; } catch { return 'chat'; }
}
export function rememberTool(tool: Tool): void {
  try { localStorage.setItem(KEY, tool); } catch { /* Only a convenience: without storage the app opens with Chat video. */ }
}
