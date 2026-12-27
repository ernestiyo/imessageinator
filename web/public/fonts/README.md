# Font files for the site

Put font files here when the site itself should serve them, then add them to `web/src/fonts.config.ts`. The main README explains each step under "Changing fonts".

- Never put Apple's fonts here (SF Pro, Apple Color Emoji). Their licence does not allow it. Load them from your own device in Phone settings instead.
- Git ignores this folder on purpose. Add an open-licensed file with `git add -f web/public/fonts/<file>`.
