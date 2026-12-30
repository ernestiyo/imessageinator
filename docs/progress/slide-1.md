# SLIDE-1 run log

Rename iMessageinator to Wishbox Studio and add a Slideshow tool (MVP).

- Branch: `feat/studio-slideshow`, created from `17fe181` (`fix/qr-highlight`). Nothing is pushed, merged or deployed.
- Gate: `npm run check` (lint, type-check, unit tests, build). It passed on the untouched branch before stage 1.
- Browser tests in this run: the smoke spec and the new slideshow spec, in Chromium only.

## Stage 1: Rename to Wishbox Studio

**What changed**

- The product name in the page title, the top bar, README, PLAN and DECISIONS. `noindex` stays.
- A tool switch in the top bar, "Chat video" and "Slideshow". The browser remembers it; Chat video is the default. Slideshow shows a one-line placeholder until stage 8.
- The base path is `/wishbox-studio/` in the Vite config, the deploy workflow, the Playwright config and the README.
- The packages are called `wishbox-studio-root` and `wishbox-studio`.
- `App.tsx` is now the shell around both tools (top bar, messages, questions). What it did for the chat moved unchanged to `ChatTool.tsx`.

**Files:** `web/index.html`, `web/vite.config.ts`, `web/playwright.config.ts`, `.github/workflows/deploy.yml`, `package.json`, `web/package.json`, `package-lock.json`, `web/src/ui/{App,ChatTool}.tsx`, `web/src/ui/{context,tool}.ts`, `web/src/ui/styles.css`, `web/src/model/defaults.ts`, `web/src/export/encode.ts`, `web/tests/old-projects.test.ts`, `web/tests/fixtures/*`, README, PLAN, DECISIONS.

**Decisions**

- Stored names are unchanged: `imessageinator.project`, the `imessageinator` database, the font cache, `app: 'imessageinator'` and the `.imessageinator.json` ending.
- The two test fixtures are real: a project file and an autosave written by the old build (`17fe181`) before anything was changed.
- The title inside exported MP4 files is also "Wishbox Studio" now. The picture is not affected.

**Existing tests changed, and why**

- `web/e2e/fixture.ts`: looks for the heading "Wishbox Studio", because the heading was renamed.
- `web/tests/project.test.ts`: expects "not a Wishbox Studio chat", because the message named the old product.
- `web/tests/fonts.test.ts` and `fakeBrowser.ts`: the made-up site address uses the new base path.

**Gate:** passed at the first attempt. The smoke spec passed in Chromium. Eight stills of a chat (phone and video view) were compared between the old and the new build: all identical, byte for byte.
