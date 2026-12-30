# Decisions

Choices the brief left open, or that changed along the way, with one line of reasoning each.

## Changed by the owner

- **60 fps video by default.** Asked for on 2026-12-27. A real iPhone screen recording is 60 fps, so movement looks right. 30 fps stays as an option, and is used by itself only when a browser cannot encode 60.
- **No sound of any kind.** Removed from scope on 2026-12-27. Videos have no audio track, and marketing adds sound in their own editor.

## Name

- **The product is called Wishbox Studio since 2026-12-30.** It has two tools now, and only one of them makes iMessage videos.
- **Stored data keeps the old name.** The localStorage key `imessageinator.project`, the IndexedDB database `imessageinator`, the font cache, `app: 'imessageinator'` in chat files and the `.imessageinator.json` file ending are unchanged, so existing autosaves, loaded fonts and saved files keep opening. A unit test opens files saved by the old version.
- **Chat video opens first,** and the browser remembers the tool used last, so nothing changes for people who only make chat videos.
- **Switching tools during an export asks first,** as leaving the export panel already did.

## Look

- **The canvas is 402 × 874 pt at 3× (1206 × 2622),** the screen of the iPhone 17 Pro, because the reference captures will come from that phone.
- **Every measurement names its source.** Apple's guidelines and published iOS 26 pictures where they exist, `estimate, verify` where they do not, so the team knows what to check first.
- **SF Pro Display stands in for SF Pro Text with extra letter spacing.** Many Windows PCs have only Display installed, and the spacing was fitted to Apple's own pictures.
- **Letters on our own tapbacks are white.** Colored letters on blue are hard to read. Not confirmed on a device.
- **No home indicator in Messages or Safari.** The reference pictures do not show one.
- **Safari uses the Compact layout** with a "◀ Messages" link in the status bar, because that is what iOS 26 shows after opening a link from Messages.
- **A long address in Safari shrinks slightly, then loses its start,** so the brand's domain stays readable.
- **SMS shows no Delivered or Read, and group chats never show Read,** as on an iPhone.
- **The receipt is a setting (Nothing, Delivered, Read)** because senders choose this on a real phone. Delivered is the default.
- **Battery percentage is off by default** and can be switched on, since both are common.
- **The phone body has no logo or buttons.** It is our own simple drawing, not a copy of Apple's artwork.
- **The Live Text button turns blue on long-press,** following Apple's support article for text. A QR code may behave differently, so check it with a recording.

## Timing

- **Speed scales everything,** including typing, pauses and the hold at the end, so 2× always gives half the length.
- **Lengths are rounded up to a multiple of 1/30 second,** which is a whole number of frames at both 60 and 30 fps.
- **Typing rhythm depends on the seed and the text of each message.** Editing one message does not change how the others are typed.
- **A message's time changes the status bar clock from that message on.** That is the only place where a time shows by itself.
- **The ending opens the last QR code message.** If later messages pushed it off the screen, the chat scrolls back to it first.
- **A chat without a QR code ends on its last message** after the hold, so the tool also works for plain chats.
- **The highlight follows the QR code inside an uploaded image.** BirthdayWishBox saves two formats, Classic and Mosaic, and in both the code sits below the middle, under a lid and a bow. The app finds the three corner squares of the code when the image is added. It expects an upright code; when it finds none, it highlights the middle.
- **The QR part keeps its own fixed times** in both modes, because viewers need them to understand what happens.

## Engine and export

- **`renderFrame(ctx, project, t, env)` has one more argument than the brief.** `env` holds the decoded pictures, the text measuring and a cache. The result still depends only on the project and the time.
- **Blur is made by shrinking and enlarging** instead of `ctx.filter`, because Safari does not support canvas filters.
- **The export worker is part of the main script file,** so exporting needs no network request, not even to our own site.
- **The worker measures text before it starts.** If its fonts differ from the page's, the page encodes the video itself, so an export can never switch fonts unnoticed.
- **Bit rate is 18 Mbps at 60 fps and 12 Mbps at 30 fps.** TikTok compresses every upload again, so it should start from a clean picture. Simple pictures use less.
- **Export draws and encodes frame by frame,** not in real time, so a slow computer never drops a frame.

## Editor

- **Panels instead of pop-up windows** for settings, script, export and compare, so the preview stays visible while you change things.
- **Photos are kept in IndexedDB, the chat in localStorage.** localStorage holds only about 5 MB, which one photo can fill.
- **Photos are scaled to at most 2000 pixels** per side. That is sharper than the phone screen and keeps project files small.
- **New chat asks first and can also be undone.** Opening a project or applying a script only needs undo.
- **Applying a script keeps photos** that were already added, matched in order, because text cannot carry them.
- **The first screen shows the whole chat instead of an empty phone.** Play starts from the beginning.
- **Each font slot can hold several files,** one per weight, because SF Pro comes as separate files.
- **BirthdayWishBox colors, system font, own simple components.** It belongs to the brand, but as an internal tool it does not need the product's component library or web fonts.

## Slideshow

**Data**

- **The slideshow has its own project, autosave, undo and picture store.** Each autosave deletes pictures its project no longer uses, so a shared store would let one tool delete the other's.
- **A copied chat is a snapshot with its own pictures.** Changing or clearing the chat never changes a finished slide.
- **A slideshow file holds the custom presets this slideshow uses or has used,** not every preset in the browser, so sending a file does not send other work.
- **Slideshow saves wait for each other.** Many large pictures make a save slow, and an older one must not land last.

**Drawing**

- **Text never leaves its band.** It gets smaller, then long words are broken, then the end is cut off with "…". The check list says so.
- **Lines get a similar length,** without adding a line, because one word alone on the last line looks like a mistake.
- **Chat and gift slides have a fixed, short text band,** whatever the preset says, because the phone needs the space.
- **The phone ends at 88 percent of the height,** so TikTok's caption covers the message field and not the last messages.
- **A gift screenshot gets no camera cutout,** because it could hide a part of the gift.
- **A chat slide shows the whole chat, before the QR code is tapped,** the same moment the Chat video tool opens with.
- **TikTok's areas are estimates** (`estimate, verify`), until someone measures them on a real post.

**Fonts and presets**

- **Slide fonts are the one kind of request after the page has loaded.** They come from our own site, only when a preset needs them, and then from the browser's cache. The other choices were to load all 320 KB for everyone, or to break the rule without saying so.
- **Slide fonts have names of their own, such as "Wishbox Inter",** so they never count as a font of the iPhone slots and never change a chat.
- **Only weights a font really has can be chosen,** because browsers fake the missing ones.
- **Our own presets cannot be changed, only duplicated,** so the same name looks the same for everyone.
- **The colors of "Questions" are our own choice.** White text has a contrast of at least 5.0 on each of them.

**Script and check list**

- **`--- cover color` is the only addition to the format of the brief.** Without it, a cover of another kind than the preset's would change when the script is applied again.
- **Pictures stay with the slides of the same kind, matched in order,** separately for covers and the rest, as in the chat script.
- **The rules of the playbook are in one file, `rules.ts`.** The check list and the instructions for Claude both read it, so they cannot disagree.
- **The check list warns and never blocks,** because the team decides. Photo credits and TikTok's setting for commercial content are reminders, not warnings.
- **50 words are counted as one viewer reads them:** the longest cover and the slides, not all covers together.
- **Saying that the app is ours counts on a cover only when every cover says it,** because each cover becomes its own post.
- **Empty photo, gift and chat slides are in the check list too.** The brief did not ask for it, but they would be exported empty.

**Export and editor**

- **Every folder in the ZIP is a complete post** with its own `caption.txt`, so it can be uploaded without looking anywhere else.
- **JPG at quality 92 percent by default.** TikTok compresses every picture again, so PNG only makes the files larger.
- **An export refuses to start with a missing slide font or picture** instead of using another font without saying so.
- **Drag to reorder is for mouse and pen.** On a touch screen the same movement scrolls, so there are buttons for it.
- **Slides cannot be dragged between covers and the rest,** and the last cover cannot be deleted, because a post always has one first slide.

## Tools

- **TypeScript 6, not 7,** because the current typescript-eslint supports versions below 6.1.
- **One bundle without code splitting.** It is about 940 KB (285 KB compressed). After loading, only the slide fonts are left to fetch, when a slideshow uses them.
- **`fflate` writes the ZIP** (MIT). It is small, about 13 KB of the bundle (5 KB compressed), and has no dependencies of its own.
- **The tests use Inter** from `@expo-google-fonts/inter` (SIL OFL 1.1), a development dependency that is not part of the site.
- **The site asks search engines not to list it** (`noindex`), because it is an internal tool. Anyone with the address can still open it.
- **The deploy workflow runs `npm run check`, not the browser tests.** They need the browsers and several minutes, so run `npm run e2e` before larger changes.
