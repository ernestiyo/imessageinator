# Plan

Wishbox Studio is a static, browser-only app with two tools. **Chat video** turns a chat script into a video of an iPhone iMessage conversation, ending with a QR code being opened in Safari. **Slideshow** turns a slide script and pictures into a TikTok photo-mode slideshow.

## Shape of the system

```
project (JSON) ──► compileTimeline(project, layout) ──► Timeline (plain data)
                                                          │
          preview (rAF) ─┐                                ▼
                         ├──► renderFrame(ctx, project, t, env) ──► 1206×2622 canvas
          export worker ─┘                                │
                                                          ▼
                                     composeFrame ──► 1080×1920 (or phone shape) ──► Mediabunny MP4
```

```
slideshow (JSON) ──► renderSlide(ctx, slideshow, slide, env) ──► preview, thumbnails, check list
                          │                    │
                          │                    └──► JPG or PNG ──► ZIP, one folder per cover
                          └── chat slides: renderFrame(copied chat, moment)
```

- One renderer per output: `renderFrame` for the chat, with one timeline, and `renderSlide` for slides. Preview and export share them, so they cannot drift apart.
- The timeline and all randomness are computed once on the main thread and sent to the worker as plain data.
- Every measurement lives in `ios-metrics.ts` or `slide-metrics.ts`, every duration in `timing.ts`, every font in `fonts.config.ts`, every rule of the slideshow playbook in `rules.ts`.
- The two tools share the top bar, undo, storage code and project files, but each has its own project, autosave and picture store. Neither deletes the other's pictures.

| Folder in `web/src` | What it holds |
| --- | --- |
| `engine/` | The chat: metrics, layout, timeline, drawing |
| `slides/` | The slideshow: types, presets, text fitting, drawing, script, check list, storage |
| `model/` | The chat project, undo, IndexedDB and the shelf for pictures |
| `export/` | Video, stills and the slideshow ZIP |
| `fonts/` | Loading of the iPhone slots and the slide fonts |
| `ui/`, `ui/slides/` | The app around both tools with Chat video, and the Slideshow tool |

## Build order

1. Scaffold: Vite, TypeScript, React, lint, tests.
2. Engine: metrics, timing, seeded random numbers, text shaping, conversation layout, timeline compiler.
3. Drawing: status bar, header, bubbles, input bar, keyboard, photo viewer, menu, Safari, phone body.
4. Fonts: config, detection, loading from the device, `.ttc` extraction, IndexedDB.
5. ~~Audio~~ Removed from scope by the owner: videos are silent, and marketing adds sound in their editor.
6. Export: composition, worker, 60 fps H.264 through WebCodecs and Mediabunny, MediaRecorder fallback, PNG.
7. Editor UI: preview, playback, conversation list, phone settings, script, export, compare mode.
8. Storage: autosave, project files, undo.
9. Tests: Vitest for logic, Playwright plus ffprobe for real exports.
10. Docs and deployment: README, DECISIONS, GitHub Actions, VPS snippets.
11. Wishbox Studio and the Slideshow tool. The steps are in [docs/progress/slide-1.md](docs/progress/slide-1.md).

## How each requirement is checked

| Requirement | Check |
| --- | --- |
| Same project gives the same video | Unit test on timelines, e2e test on frame pixels |
| Typing speed, scroll timing, QR part length | Unit tests against `timing.ts` |
| Export is H.264, no audio track, 1080×1920, 60 fps, right length | Playwright export, then ffprobe |
| Works under `/wishbox-studio/` | All e2e tests run against the production build at that path |
| No network after load, except slide fonts from our own site | e2e tests record every request |
| Loads in Chrome, Firefox and Safari's engine | Smoke test in Chromium, Firefox and WebKit |
| Slide text never leaves its band | Unit test over long, short and odd texts, all presets, kinds and sizes |
| Same slideshow gives the same pictures | Unit test on the recorded drawing commands |
| The tools never delete each other's pictures | Unit tests on both autosaves with one database |
| Old chat files and autosaves still open | Unit test with files saved by the version before the rename |
| Slideshow ZIP is complete and 1080×1920 | Playwright export, then every image is decoded |
| Looks like an iPhone | Compare mode against real captures (needs the team's screenshots) |
