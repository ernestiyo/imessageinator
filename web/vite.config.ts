import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const base = process.env.VITE_BASE || '/wishbox-studio/';
// Git Bash on Windows turns a value such as "/" into "C:/Program Files/Git/", which would build a broken site.
if (/^[a-z]:/i.test(base)) {
  throw new Error(`VITE_BASE arrived as "${base}". Git Bash rewrote it. Put MSYS2_ENV_CONV_EXCL=VITE_BASE in front of the command, or use PowerShell.`);
}

export default defineConfig({
  base: base.endsWith('/') ? base : `${base}/`,
  plugins: [react()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
