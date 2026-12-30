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

## Stage 3: Slide renderer and text

**What changed**

- `renderSlide(ctx, slideshow, ref, env)` draws every slide, for the preview, the thumbnails and the export. `ref` says which one: a cover variant or a body slide.
- `fitText` finds the largest text size that fits the band and places the lines. Measured are the letters as drawn, with their outline, not only their widths.
- Color, photo, chat and gift slides. Chats are drawn with the existing `renderFrame`, inside the existing phone body from `compose.ts`.
- All measurements are in `web/src/slides/slide-metrics.ts`, with their sources. TikTok's areas are marked "estimate, verify".
- The rule "whole chat, before the QR code part" moved from the player to `wholeChatAt` in `timeline.ts`, so both tools share it.

**Files:** `web/src/slides/{render,text-fit,env,slide-metrics}.ts`, `web/src/engine/{text,compose,images,timeline}.ts` (exports only), `web/src/ui/player.ts`, `web/tests/slides-render.test.ts`, `web/tests/fakeBrowser.ts` (a recording canvas).

**Decisions**

- Words are only broken at the smallest size. If the text is still too tall, the rest is cut off with "…", because text must never leave the band. The check list warns in both cases.
- Lines are balanced to a similar length without adding a line.
- On chat and gift slides the text has a fixed, short band at the top, whatever the preset says, because the phone needs the space below it.
- The phone ends at 88 percent of the height. TikTok's caption then covers the message field, not the last messages.
- A gift screenshot gets no camera cutout, because the cutout could cover a part of the gift.

**Gate:** passed at the third attempt. The first run found a real problem (the text band touched the icon area by a rounding error; the estimate is now 42 instead of 40 percent) and one in the new test helper. The second run failed on the helper again: it compared canvas settings that a command does not use. It now records only what each command uses.

## Stage 4: Fonts and presets

**What changed**

- 11 slide fonts in 13 woff2 files (320 KB together), with their OFL texts, in `web/public/fonts/slides/`. Name, version and licence are in `web/public/fonts/README.md`.
- `SLIDE_FONTS` in `fonts.config.ts` is a list of its own. The iPhone slots are unchanged, and the test "ships system fonts only" still passes as it was.
- `SlideFontManager` loads a font when a preset in use needs it, through the same download and cache code as before. `ready()` waits, and refuses with the font's name when one failed.
- Four built-in presets. Custom presets are saved under `wishbox-studio.presets` and inside the project file.

**Files:** `web/public/fonts/slides/*`, `web/public/fonts/README.md`, `web/src/fonts.config.ts`, `web/src/fonts/{slide-fonts,manager}.ts`, `web/src/slides/{presets,preset-library,defaults,storage}.ts`, `web/tests/slide-fonts.test.ts`.

**Decisions**

- **Font files are the one kind of request after the page has loaded.** The brief asks for no requests after loading, and also for loading a font only when it is used. Both cannot be fully true, so the rule the app already had applies: only its own font files, from its own site, once, then from the cache. Exporting asks for nothing new.
- Slide fonts are registered as "Wishbox TikTok Sans" and so on. Otherwise our Inter would count as installed on the device, and the chat's fallback would change.
- Only weights a font really has can be chosen, because browsers fake missing ones.
- Poppins has no variable file, so it comes in 600, 700 and 800.
- The "Questions" palette is our own. White text has a contrast of 5.0 to 6.7 on its six colors.

**Gate:** passed at the second attempt. In the first run the band test took longer than 5 seconds, because fitting a very long text tried every size in full. `fitText` now rules out sizes that are clearly too large with one measurement (83 ms became 5 ms for a long text). 700 random texts gave the same result with and without this shortcut. The test and its time limit are unchanged.

Sample slides of all presets, kinds and both sizes were also drawn in Chromium and looked at.

## Stage 5: Script paste

**What changed**

- `parseSlideScript`, `applySlideScript` and `toSlideScript` read, apply and write the format of the brief. The example of the brief is a test, word for word.
- A Script panel with line numbers and errors per line. The editor part is shared with the chat's Script panel (`ScriptEditor`).
- "Copy instructions for Claude", with the size and preset of the current slideshow already filled in.
- The playbook's numbers and phrases are in `web/src/slides/rules.ts`. The instructions and the check list both read them.

**Files:** `web/src/slides/{script,rules,claude-instructions}.ts`, `web/src/ui/ScriptEditor.tsx`, `web/src/ui/ScriptPanel.tsx`, `web/src/ui/slides/{SlideshowTool,SlideScriptPanel}.tsx`, `web/src/ui/slides/{context,copy}.ts`, `web/tests/slides-script.test.ts`.

**Decisions**

- `--- cover` takes the kind the preset uses for covers: a photo, or a color for "Questions". A cover of another kind is written as `--- cover color`. This is the only addition to the format, and without it the round trip would lose the kind.
- Pictures are matched per kind, as in the chat script, and separately for covers and body. Pan, zoom, credit, color and chat moment stay with their picture. A `credit:` line in the script wins.
- A text line that looks like part of the format (`---`, `credit:`) is written with a backslash in front.
- A code block around a pasted answer is ignored, because Claude often adds one.
- Pinterest, invented quotes and ad language are ruled out in the instructions too.

**Gate:** passed at the first attempt.

## Stage 6: Checks

**What changed**

- `checkSlideshow` compares a slideshow with the playbook. It gets the text layout from the renderer, so it judges what is really drawn.
- A Check panel, updated with every edit. Each line names the slides it is about, and a click opens them. The tab shows the number of warnings.
- `SlideView` holds the decoded pictures and measured fonts for preview, check list and export. It only works while the Slideshow tool is open.

**Files:** `web/src/slides/{checks,names,render}.ts`, `web/src/ui/slides/{CheckPanel,SlideshowTool}.tsx`, `web/src/ui/slides/{context,view}.ts`, `web/src/main.tsx`, `web/src/ui/App.tsx`, `web/src/ui/styles.css`, `web/tests/slides-checks.test.ts`.

**Decisions**

- The cover is slide 1, so "slide 5" is the file `05.jpg`.
- The 50 words count one cover (the longest) and the body, because that is what one viewer reads.
- Two covers may share a picture: they are never in the same post. The same file added twice counts as the same picture.
- A disclosure on a cover only counts when every cover has one. Otherwise a post with another cover would miss it.
- Two checks were added to the list of the brief: a slide without a picture, and a chat slide without a chat. Both would export an empty slide.
- Credits and TikTok's commercial content setting are shown as reminders, not as warnings.

**Gate:** passed at the second attempt. In the first run one new test used a text that was too short to reach the icon area. The code was right, the test text was corrected.

## Stage 7: Export

**What changed**

- "Export ZIP": `hook-a`, `hook-b` and so on, each with `01.jpg` (that cover), the body, and `caption.txt`. Pictures have the exact size of the project.
- "Download this slide", and "Copy caption" for the caption with its hashtags.
- JPG at quality 0.92 by default, adjustable, or PNG.
- An export waits for its fonts and pictures. It stops with a clear message when one of them cannot be loaded.

**Files:** `web/src/export/{slides,index}.ts`, `web/src/slides/env.ts`, `web/src/ui/slides/{SlideExportPanel,SlideshowTool}.tsx`, `web/tests/slides-export.test.ts`, `web/package.json`, `package-lock.json`.

**Decisions**

- `caption.txt` is in every folder, so each folder is one complete post.
- The body is drawn once and used in every folder.
- Pictures are stored in the ZIP without compressing them again. They would hardly get smaller.
- A chat slide on a device without Apple's fonts asks before exporting, as the Chat video tool does.
- "Copy caption" never copies the disclosure reminder.

**Gate:** passed at the first attempt.

## Stage 8: Slideshow editor

**What changed**

- Left: the selected slide, previous and next, a switch that shows TikTok's areas, and a strip of all slides. Covers come first and are marked. Slides can be added, duplicated, deleted and moved, with buttons or by dragging.
- Right: the panels Slides, Script, Style, Check and Export.
- Slides: kind, text with a word count, picture, zoom and position, shade, credit, chat with its moment, background color, and the "Shows BirthdayWishBox" switch. A picture can also be dragged in the preview.
- Style: size and preset. Our own presets stay as they are. A duplicate can be changed completely, and deleted.
- The left and right arrow keys move between slides, except in a field, slider or radio button.
- A notice with "Try again" when a slide font could not be loaded.

**Files:** `web/src/ui/slides/{SlideStage,Strip,SlidesPanel,StylePanel,SlideshowTool,SlideExportPanel}.tsx`, `web/src/ui/slides/{context,view}.ts`, `web/src/slides/render.ts`, `web/src/ui/styles.css`.

**Decisions**

- Dragging works with a mouse or pen. On a touch screen a drag scrolls the strip and the page, so slides are moved with the arrow buttons and pictures with the sliders.
- A slide can be dragged within the covers or within the body, not from one to the other.
- The last cover cannot be deleted. A slideshow always has a first slide.
- "New slideshow" asks first, keeps size and style, and can be undone.
- Changes to the slides during an export do not change that export. Leaving the Export panel asks first, as in Chat video.

**Checked by hand in Chromium** at 1280 x 800 and 375 x 667: adding a picture, dragging it, arrow keys, add, duplicate, move, delete, drag to reorder, all panels, an edited preset after a reload, undo, and the question when leaving a running export. No panel scrolls sideways.

**Gate:** passed at the first attempt.
