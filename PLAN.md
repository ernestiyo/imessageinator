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

- One renderer, one timeline. Preview and export share both, so they cannot drift apart.
- The timeline and all randomness are computed once on the main thread and sent to the worker as plain data.
- Every measurement lives in `ios-metrics.ts`, every duration in `timing.ts`, every font in `fonts.config.ts`.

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

## How each requirement is checked

| Requirement | Check |
| --- | --- |
| Same project gives the same video | Unit test on timelines, e2e test on frame pixels |
| Typing speed, scroll timing, QR part length | Unit tests against `timing.ts` |
| Export is H.264, no audio track, 1080×1920, 60 fps, right length | Playwright export, then ffprobe |
| Works under `/wishbox-studio/` | All e2e tests run against the production build at that path |
| No network after load | e2e test records every request |
| Loads in Chrome, Firefox and Safari's engine | Smoke test in Chromium, Firefox and WebKit |
| Looks like an iPhone | Compare mode against real captures (needs the team's screenshots) |
