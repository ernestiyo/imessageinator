# Wishbox Studio

An internal tool for the BirthdayWishBox marketing team, with two tools. Switch between them in the top bar.

- **Chat video** turns a short chat into a vertical video of an iPhone iMessage conversation, seen from the recipient's side: the chat plays, someone sends a photo of a QR code, we tap it, long-press the code, tap **Open in Safari**, and the video ends while the page loads.
- **Slideshow** turns a short script and a few pictures into a TikTok photo-mode slideshow: a set of still images, ready to upload to TikTok or Postiz.

Everything happens in your browser. There is no account, no server and no tracking. Photos, chats and fonts stay on your device.

- Videos are MP4 (H.264), 1080 × 1920, 60 fps, without sound. Add music in TikTok or your video editor.
- Slideshows are a ZIP with JPG or PNG images, 1080 × 1920 (9:16) or 1080 × 1350 (4:5), and the caption as a text file.
- [PLAN.md](PLAN.md) explains how the code is put together, [DECISIONS.md](DECISIONS.md) why it is the way it is.

## Make a video

1. Open the app and choose **Chat video**. It starts with a sample chat that ends in a QR code message.
2. If a yellow bar says fonts are missing, press **Load fonts** (see [Getting the iPhone look](#getting-the-iphone-look)).
3. Edit the messages on the right. Ctrl or ⌘ + Enter adds the next one. **Script** lets you paste a whole chat at once.
4. Open the QR code message and enter the gift link.
5. Choose **Type & send** or **Scroll through**, and a speed.
6. Press **Export video**, then **Export MP4**.

The chat is saved in this browser as you work. **Save project** writes a file you can send to a colleague, with the photos inside.

### Script format

```
--- Today 9:41 AM
Maya: are you home yet?? [typing 3s]
Me: just walked in [react ❤️]
Maya: sending it now [pause 2s] [time 9:42]
Maya: [photo]
Maya: [qr https://birthdaywishbox.com/g/demo]
```

`Me` or `You` is our side, any other name is the other person. Two or more names make a group chat. `[no typing]` hides the typing dots. Write `\n` for a line break inside a message.

## Make a slideshow

1. Open the app and choose **Slideshow**. It starts with a sample.
2. Open **Script** and press **Copy instructions for Claude**. Paste them into Claude, fill in the topic, and paste the answer back into **Script**. You can also write the script yourself. Then press **Replace slideshow**.
3. Click a slide on the left and add its picture in **Slides**. Drag the picture in the preview to move it. Use photos from Pexels, Unsplash or our own, never from Pinterest, and note who made them.
4. For a chat slide, make the chat in **Chat video** first, then press **Use the current chat**. The slide keeps a copy.
5. Choose the size and look in **Style**. To change one of our presets, press **Duplicate and edit**.
6. Read **Check**. It compares the slideshow with our playbook. You can export either way.
7. Open **Export** and press **Export ZIP**.

The ZIP has one folder per cover: `hook-a`, `hook-b` and so on. Each folder is one complete post, with that cover as `01.jpg`, the same slides after it, and `caption.txt`. So you can post the same slideshow with different first slides and see which one works best.

**Show TikTok's areas** marks where TikTok puts its own buttons and text. The left and right arrow keys move between slides. The slideshow is saved in this browser as you work, separately from the chat, and **Save project** writes it to a file with its pictures.

### Slideshow script format

```
size: 9:16
preset: his-birthday
caption: the small stuff hits hardest, save this for his birthday week
tags: #boyfriendbirthday #birthdayideas #giftsforhim
--- cover
4 birthday gifts for him that aren't cologne
--- cover
What he asked for vs what he got
--- photo
1. A playlist, one song per month
credit: Jane Doe, Pexels
--- gift app
4. A gift on his phone. I made it!
--- color
Which one would make him cry?
```

| Line | Meaning |
| --- | --- |
| `size:` | `9:16` or `4:5` |
| `preset:` | `his-birthday`, `bestie`, `questions`, `plain`, or the name of your own preset |
| `caption:`, `tags:` | The text and hashtags of the post |
| `--- cover` | One version of the first slide. All covers share the slides below them. Add a kind to change it: `--- cover color` |
| `--- photo`, `--- color`, `--- chat`, `--- gift` | The other slides, in order. `gift` shows a phone screenshot inside a phone |
| `app` after the kind | This slide shows BirthdayWishBox, so the post must say that it is ours |
| `credit:` | Who made the photo. It is not shown on the slide |

Every other line is the text of the slide above it, and each line stays a line. Applying a script keeps the pictures and chats you already added, matched in order.

## Getting the iPhone look

An iPhone draws text with **SF Pro Text** (under 20 pt), **SF Pro Display** (20 pt and up) and **Apple Color Emoji**. Apple's licence does not allow us to put these files in this repository or on the website, so each person uses the copies on their own device.

- **On a Mac, iPhone or iPad** nothing needs to be done. The fonts are part of the system.
- **On Windows, Linux or Android** open **Phone settings**, **Fonts**, and load the files you are licensed to use, one slot at a time. For Text and Display, load Regular, Medium, Semibold and Bold. The app keeps them in this browser only. It never uploads them and never puts them in a project file.

Without them the video still exports, after a warning, but text and emoji will not match an iPhone.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm ci
npm run dev
```

Open the address it prints, `http://localhost:5173/wishbox-studio/`.

| Command | What it does |
| --- | --- |
| `npm run check` | Lint, type-check, unit tests and production build. Run it before every push |
| `npm run build` | Writes the site to `web/dist` |
| `npm run preview` | Serves `web/dist` under `/wishbox-studio/`, like GitHub Pages |
| `npm run e2e` | Real exports checked with ffprobe, plus a smoke test in Chromium, Firefox and WebKit. Run `npx playwright install` once first |

`npx playwright test slideshow --project=chromium` in `web/` runs only the slideshow test.

The browser tests save videos and stills in `web/test-results/`. They open the app with `?skip-font-check`, which hides the font warning.

## Put it online

### Option 1: GitHub Pages

The workflow in `.github/workflows/deploy.yml` checks, builds and publishes on every push to `main`. It needs one setting, once:

1. On GitHub, open the repository, then **Settings**, **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main`, or start the workflow by hand under **Actions**.

The site appears at `https://ernestiyo.github.io/wishbox-studio/`.

> **Rename the repository first.** This app used to be called iMessageinator, and GitHub Pages serves a site under the name of its repository. Before you merge this version into `main`, rename the repository to `wishbox-studio` by hand: on GitHub, open **Settings**, **General**, **Repository name**. Until then the published page stays blank, because it looks for its files under `/wishbox-studio/`.
>
> The old address `https://ernestiyo.github.io/imessageinator/` stops working after the rename. GitHub does not redirect it, so send the team the new one. Chats and fonts saved in a browser stay available, because both addresses belong to `ernestiyo.github.io`.

If you ever choose another name, change `VITE_BASE` in the workflow to `/new-name/`.

### Option 2: your own server

Use a subdomain of its own, with HTTPS. Browsers only allow video export on HTTPS (or `localhost`). These steps add one new site and one new folder. They do not touch anything that already runs on the server.

1. Build for the root of a domain:

   ```
   VITE_BASE=/ npm run build
   ```

   In PowerShell: `$env:VITE_BASE='/'; npm run build; Remove-Item Env:VITE_BASE`

   In Git Bash on Windows: `MSYS2_ENV_CONV_EXCL=VITE_BASE VITE_BASE=/ npm run build`

2. Copy the contents of `web/dist` to a new folder on the server, for example `/var/www/wishbox-studio`.
3. Point a new subdomain at the server, then add **one** of the configurations below. Replace `chat.example.com`.

**nginx**, as a new file such as `/etc/nginx/sites-available/wishbox-studio`:

```nginx
server {
    listen 80;
    server_name chat.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name chat.example.com;
    ssl_certificate     /etc/letsencrypt/live/chat.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/chat.example.com/privkey.pem;

    root /var/www/wishbox-studio;
    index index.html;
    gzip on;
    gzip_types text/css application/javascript text/javascript;

    # File names in /assets/ change with their content, so they can be kept for a year.
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }
    # index.html must be fresh, or people keep the old version.
    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ =404;
    }
}
```

Get the certificate first (for example with `certbot certonly`), enable the site, run `nginx -t`, and reload nginx only if the test passes.

**Caddy**, as a new block in the Caddyfile. Caddy gets the certificate by itself:

```caddy
chat.example.com {
    root * /var/www/wishbox-studio
    encode gzip
    @assets path /assets/*
    @rest not path /assets/*
    header @assets Cache-Control "public, max-age=31536000, immutable"
    header @rest Cache-Control "no-cache"
    file_server
}
```

Run `caddy validate` before `caddy reload`.

To update the site later, build again and replace the contents of the folder.

## Changing fonts

There are two ways, and they can be combined:

- **For yourself:** load a file in **Phone settings**, **Fonts**. It wins over everything else, on this device only.
- **For everyone who opens the site:** put the file in the repository and name it in `web/src/fonts.config.ts`, the only file that names fonts. Do this only with fonts whose licence allows it. Never do it with Apple's fonts.

### Worked example: serve Inter to everyone

Inter is open licensed (SIL OFL 1.1) and is already installed with `npm ci`, because the tests use it.

1. Copy the files into `web/public/fonts/`:

   ```
   cp node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf web/public/fonts/
   cp node_modules/@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf web/public/fonts/
   ```

2. In `web/src/fonts.config.ts`, add one source per file to each slot that should use it, here `text` and `display`:

   ```ts
   sources: [
     { type: 'system', family: 'SF Pro Text', tracking: 'hig' },
     { type: 'system', family: '-apple-system', appleOnly: true, tracking: 'hig' },
     { type: 'system', family: 'system-ui', appleOnly: true, tracking: 'hig' },
     { type: 'file', url: 'fonts/Inter_400Regular.ttf', family: 'Inter Site', weight: '400', style: 'normal' },
     { type: 'file', url: 'fonts/Inter_600SemiBold.ttf', family: 'Inter Site', weight: '600', style: 'normal' },
   ],
   ```

   - Order matters. The first source that works is used, so devices with SF Pro still use SF Pro. Move Inter to the top to use it everywhere.
   - `url` has no leading slash, so it also works under `/wishbox-studio/`.
   - Files with the same `family` belong together. Use `weight: '100 900'` for a variable font.
   - `tracking` is letter spacing. `'hig'` and `'display'` are for SF Pro only. Leave it out for other fonts.

3. Run `npm run dev` and check the result:
   - The yellow bar no longer lists the slot. **Phone settings**, **Fonts** shows **From this site** and the name.
   - Use **Compare** with an iPhone screenshot. The bar only checks that a font you named was found, not that it looks like an iPhone.

4. Run `npm run check`. One unit test, "ships system fonts only", now fails on purpose, so that no font gets published by accident. Change that test to list your font.
5. Git ignores the fonts folder for the same reason. Add the files, commit, and push to deploy:

   ```
   git add -f web/public/fonts/Inter_400Regular.ttf web/public/fonts/Inter_600SemiBold.ttf
   ```

   On your own server, build and copy `web/dist` again.

### The Emoji slot

Emoji fonts store their pictures in different formats, and no browser draws them all. The app draws a test emoji with your file. If the browser cannot draw it, the app says so and keeps the device's emoji.

| Format in the file | Chrome, Edge | Safari | Firefox |
| --- | --- | --- | --- |
| sbix (Apple Color Emoji) | Yes | Yes | No |
| CBDT/CBLC (Noto Color Emoji, bitmap version) | Yes | No | No |
| COLR version 0 (Twemoji, older Segoe UI Emoji) | Yes | Yes | Yes |
| COLR version 1 (Noto Color Emoji, vector version) | Yes | No | Yes |
| SVG in OpenType | No | Yes | Yes |

Source: MDN browser compatibility data, December 2026.

Emoji fonts are large, from about 1 MB to well over 100 MB. When the site serves one, every visitor downloads it once. The app shows the progress and then keeps the file in the browser's cache. GitHub refuses any file over 100 MB, so a file of that size can only go on your own server or be loaded per device.

## Making it match a real iPhone

The measurements in `web/src/engine/ios-metrics.ts` come from Apple's guidelines and from published iOS 26 pictures. Each one names its source. Values marked `estimate, verify` are best guesses and need real captures.

Take these on an **iPhone 17 Pro with iOS 27**, once in light and once in dark mode, with Display Zoom set to standard and the text size at its default. Save them in `web/reference/`. Git ignores that folder, so private chats are never committed.

- [ ] One-to-one chat: header, date line, a run of received and sent messages of different lengths, one long message that wraps, messages of 1, 2 and 3 emoji, a photo, a tapback, and "Read" under the last sent message
- [ ] The same chat with the keyboard open and text in the field, so the send button shows
- [ ] Screen recording: typing and sending a message, then receiving one with the typing dots
- [ ] Group chat: the header, and a received message with the sender's name
- [ ] Screen recording: tapping a photo of a QR code in Messages, the photo viewer, long-pressing the code, the menu, tapping "Open in Safari", and Safari loading
- [ ] Status bar while charging, and with a low battery

Then open **Compare**, load a capture, and rebuild the same chat. **Show the difference** turns everything that matches black. Correct the value in `ios-metrics.ts` (sizes, colors) or `timing.ts` (movement), and replace `estimate, verify` with the name of the capture.

## Known limits

- **TikTok's areas are estimates.** The check list and the preview use them to warn about text under TikTok's buttons and caption. They are marked `estimate, verify` in `web/src/slides/slide-metrics.ts` and need a real screenshot.
- **Slide fonts cover the Latin alphabet.** Other letters, and all emoji, use the fonts of your device, so they can look different on another computer.
- **The look is not yet checked against a real iPhone.** Until the captures above exist, the values marked `estimate, verify` are guesses. The least certain are the QR long-press menu, tapback colors, the Safari loading bar and the exact feel of the animations.
- **Fonts decide the result.** Without Apple's fonts the video does not match an iPhone.
- **Export speed** depends on the device. On a PC with built-in graphics, a 32-second video took about 40 seconds. Slow devices take longer but never lose a frame. Choose 30 fps to go faster.
- **Browsers without an H.264 encoder** (such as Firefox for Android) record the video while it plays. That takes as long as the video, can drop frames, and may give a WebM file. The app says so before it starts. Chrome, Edge or Safari give the best result.
- **The keyboard is US English.** The three word suggestions come from a short built-in list, not from Apple's prediction.
- **Message effects, stickers, link previews, replies and voice messages** are not drawn. A link in a text message shows as plain text.
- **The last QR code message** is the one the ending opens.
- **Clearing this site's data in the browser** also deletes the saved chat and the loaded fonts. Use **Save project** for anything you want to keep.
