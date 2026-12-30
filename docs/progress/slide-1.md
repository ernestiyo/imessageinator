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

## Stage 2: Slideshow model and storage

**What changed**

- `web/src/slides/` holds the slideshow's types, defaults, presets (only "Plain" so far), measurements, store and storage.
- Undo and redo are one shared class now, `UndoStore`. `ProjectStore` and `SlideshowStore` build on it.
- The database `imessageinator` is at version 2, with a new store `slideAssets`. Fonts and chat photos in a version 1 database stay.
- `AssetShelf` holds the "save new, delete unused" logic that the chat autosave had. Each tool has its own shelf on its own store.
- Autosave under `wishbox-studio.slideshow`. Pictures inside copied chats are stored in `slideAssets` too.
- Open project, Save project, Undo and Redo work on the tool that is open. A file of the other tool asks, then switches.

**Files:** `web/src/slides/{types,defaults,presets,slide-metrics,store,storage}.ts`, `web/src/model/{db,storage,store,shelf}.ts`, `web/src/export/{name,index}.ts`, `web/src/fonts.config.ts`, `web/src/main.tsx`, `web/src/ui/App.tsx`, `web/tests/slides-storage.test.ts`.

**Decisions**

- A slideshow file holds the custom presets the slideshow uses or has used, not the whole collection of the browser.
- Slideshow saves wait for each other. A slideshow can hold many large pictures, so two saves can overlap, and an older one must not land last.
- A tab that still runs the old version of the app cannot open the version 2 database. It says that it cannot save, and works again after a reload.

**Gate:** passed at the first attempt. As a check of the test itself, pointing the slideshow at the chat's store made the storage tests fail, as they should.
