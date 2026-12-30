# Font files for the site

Put font files here when the site itself should serve them, then add them to `web/src/fonts.config.ts`. The main README explains each step under "Changing fonts".

- Never put Apple's fonts here (SF Pro, Apple Color Emoji). Their licence does not allow it. Load them from your own device in Phone settings instead.
- Never put any other font without an open licence here, such as Proxima Nova or Canva Sans.
- Git ignores this folder on purpose. Add an open-licensed file with `git add -f web/public/fonts/<file>`.

## Slideshow fonts: `slides/`

Text on slideshow slides uses these fonts. All of them are under the SIL Open Font License 1.1, which allows us to serve them. The files are the unchanged Latin subsets from the npm packages below, taken on 2026-12-30. The licence text of each font lies next to it as `<name>-LICENSE.txt` and must stay there.

| Font | Files | Weights | Package and version | Licence |
| --- | --- | --- | --- | --- |
| TikTok Sans | `tiktok-sans-latin-wght-normal.woff2` | variable, 300 to 900 | `@fontsource-variable/tiktok-sans` 6.0.2 | SIL OFL 1.1 |
| Montserrat | `montserrat-latin-wght-normal.woff2` | variable, 100 to 900 | `@fontsource-variable/montserrat` 6.0.1 | SIL OFL 1.1 |
| Poppins | `poppins-latin-600-normal.woff2`, `poppins-latin-700-normal.woff2`, `poppins-latin-800-normal.woff2` | 600, 700, 800 | `@fontsource/poppins` 6.0.0 | SIL OFL 1.1 |
| Inter | `inter-latin-wght-normal.woff2` | variable, 100 to 900 | `@fontsource-variable/inter` 6.0.1 | SIL OFL 1.1 |
| DM Sans | `dm-sans-latin-wght-normal.woff2` | variable, 100 to 1000 | `@fontsource-variable/dm-sans` 6.0.1 | SIL OFL 1.1 |
| Anton | `anton-latin-400-normal.woff2` | 400 | `@fontsource/anton` 6.0.1 | SIL OFL 1.1 |
| Bebas Neue | `bebas-neue-latin-400-normal.woff2` | 400 | `@fontsource/bebas-neue` 6.0.0 | SIL OFL 1.1 |
| League Spartan | `league-spartan-latin-wght-normal.woff2` | variable, 100 to 900 | `@fontsource-variable/league-spartan` 6.0.1 | SIL OFL 1.1 |
| Playfair Display | `playfair-display-latin-wght-normal.woff2` | variable, 400 to 900 | `@fontsource-variable/playfair-display` 6.0.1 | SIL OFL 1.1 |
| DM Serif Display | `dm-serif-display-latin-400-normal.woff2` | 400 | `@fontsource/dm-serif-display` 6.0.0 | SIL OFL 1.1 |
| Caveat | `caveat-latin-wght-normal.woff2` | variable, 400 to 700 | `@fontsource-variable/caveat` 6.0.1 | SIL OFL 1.1 |

The app keeps a downloaded font in the browser's cache under its address. If you replace a file, give it a new name, or people keep the old one.
