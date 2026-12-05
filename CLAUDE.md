# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## About This Project

Personal site for Chris Wallace (designer and founder, now building Homebase Assistant). The public site is a single standalone page, `index.html`, served through Jekyll 4.3. The Tailwind CSS v3 and GSAP pipeline described below belongs to the previous multi-page site and is no longer used by the page.

## Development Commands

```bash
# Full dev server (Jekyll + CSS watch + browser-sync in parallel)
npm start

# Individual tasks
npm run jekyll:serve    # Jekyll only (incremental, watch mode)
npm run css:build       # Build Tailwind CSS (all entry points)
npm run css:watch       # Watch CSS changes with nodemon
npm run js:minify       # Concatenate and minify JS (runs build-minify.js)

# Production build
npm run jekyll:build    # JS minify → Jekyll build → CSS minify
```

## Architecture

### CSS Pipeline

Tailwind processes multiple entry point CSS files into root-level output files:

| Source | Output |
|--------|--------|
| `assets/css/main.css` | `assets/main.css` |
| `assets/css/legendary.css` | `assets/legendary.css` |
| `assets/css/interactive.css` | `assets/interactive.css` |
| `assets/css/content-preloader.css` | `assets/content-preloader.css` |

`assets/css/main.css` imports component CSS files and uses CSS layers (`reset, base, tokens, components, utilities, overrides`). Design tokens (CSS custom properties) live in `assets/css/tokens.css`. Tailwind config is in `tailwind.config.js` with fluid-tailwind for responsive clamps and a custom color system.

### JavaScript Pipeline

`build-minify.js` uses terser to:
- Concatenate `navigation.js`, `homepage.js`, `video-player.js`, `animations.js`, `card-flip.js`, `simple-card.js`, `image-lazyloader.js`, `zoomable.js` → `assets/js/concatenated.min.js`
- Minify individual files: `fxhash.js`, `interplay-page.js`, `toc-toggle.js`

In production (`jekyll.environment == 'production'`), `_includes/scripts.md` loads only `concatenated.min.js`. In development, individual source files are loaded. This conditional is set in `_includes/scripts.md`.

### Jekyll Structure

- `_layouts/`: `home.md`, `page.md`, `post.md`, `normal.md`, `full-width.md`, `greensock.md`, `interplay.md`, `naked.md`, `default.md`, `compress.html`
- `_includes/`: `head.md` (meta, CSS, CDN scripts), `header.md`, `footer.md`, `scripts.md` (JS loading)
- `index.html`: The whole public site. A standalone page (inline CSS, JS and fonts, no front matter; the 3D Woodie viewer and the Interplay renderer are the two scripts it loads from files), so Jekyll copies it as-is and the layouts, includes and asset pipeline below are not used by it. Edit `index.html` directly; it is the source. **The page is a desktop.** Nothing is tied to the scroll: the desktop itself never scrolls (`.js body` is fixed), and each window scrolls like any page. There are three parts. (1) **The menu bar** (`.bar`): the pixel mascot's menu (About, Restart), the name, an Open menu with a link to each window, a Window menu (Tidy windows, Close all windows; hidden on a small screen), a Contact link and a clock. Every menu item does something: do not add items that do nothing. Menus are buttons with `aria-expanded`; with one down the pointer pulls the next down, the arrow keys move through a list, Escape closes. (2) **The windows** (`.win` sections inside `main.desk`), one for each part of the story: `#readme` (the opening statement, the three questions with links to their windows, the process, the principles), `#terminal`, `#work` (Lift UX, 10up, UltraDAO, Roblox, with plates of the real work), `#art` (Interplay), `#woodies`, `#homebase`, `#now` (what is being built now) and `#mail` (the closing question and the email link). A window is closed until it is opened from the shelf, a menu, a link in another window (any `a[href="#id"]`), or the address (`#woodies`); the old page's chapter anchors still work (`ALIAS`, and an id inside a window opens that window and scrolls to it, as `#liftux` does). `open`, `close`, `setFront`, `fit`, `zoom`, `tidy` and `start` in the script are the whole window manager; `hooks.open` and `hooks.close` let a window start and stop what it runs. On a wide screen a window is small and sized by what is in it: as wide as its `data-w` (px, 300 to 580) and as tall as its contents, up to `data-max` (px) or the desktop's own height, after which it scrolls. It opens `data-dx` and `data-dy` px from the middle of the desktop, so the windows stay together in the middle of a large screen instead of spreading to its edges. Keep new windows this small; do not size them from the screen. It is dragged by its title bar (pointer capture, `transform` while it moves), comes forward when pressed, and has a close box and a zoom box. The window in front has six blue rules along its title bar (`.is-front`) and its name inverted on the shelf. A window opens from and closes into its thing on the shelf with a few stepped outline rectangles drawn on `#zoom` (`zoomLines`), as a desktop of the 1980s did; reduced motion leaves them out. On a small screen (`small`: under 900px wide or 520px tall) every window is the whole screen between the bar and the shelf, only the one in front is shown, and there is no dragging or zooming. On load the Read Me opens, with the terminal beside it where there is room; an address that names a window opens that one instead. Without the script (or if the script throws: it removes `.js`), every window is open, one under the other, and the page reads top to bottom. (3) **The shelf** (`.dock`): the dock. Each window's launcher is a thing you once put in a machine, drawn in CSS from three `<i>` boxes with the same dark outline and flat colour (`.obj--disk35` a 3.5 inch disk for Read Me, `--disk525` a 5.25 inch disk for the terminal, `--cd` for Work, `--photo` an instant photo of the Interplay piece, `--vhs` for Woodies, `--card` a time card for Homebase, `--cart` a game cartridge for Now, `--mail` a letter). They are links (`href="#id"`), a yellow lamp under one shows its window is open, and on a small screen all eight share the width of the screen (`--cell`, `--obj`): a ninth would need the sizes reworked. **Colour and type.** Two inks do almost everything: the page's blue (`--signal`, the desktop and the ink on a window) and white (`--surface`), with `--deep` for outlines and the hard, unblurred shadows and `--live` (yellow) for the one live mark (what is open, the focus ring, the film's start key). Windows are white with blue text; three have a dark page of their own through `data-tone` (`night` for Woodies, `paper` for Art, `crt` for the terminal). There is no radius. One font for the whole page, embedded as base64: Geist Pixel (SIL OFL), a grotesque drawn on a pixel grid, at one weight. The running text, headings, menu bar, title bars, shelf, buttons and labels are all in it (`--ui`; `--font` is the same face). Do not add a second typeface. The terminal's screen is the one exception, and it is not a font: its letters are dots the script draws on a canvas. There is one text size for nearly everything in a window (`--body-size`: 15px on a wide screen, 17px on a small one, where a window is the whole screen): the running text, section headings, project names. Only a window's first heading is larger, and only a little (`--display-size`: 20px, 22px on a small screen). Headings are told apart by the space above them and, for a window's first, that small step in size: do not add more sizes. Redaction 50, the pixel serif the page used before, and Geist, tried for the running text, are no longer on the page. Hover styles sit in one `@media (hover: hover) and (pointer: fine)` block. **The sky** (`#sky`, the `sky` object) is the desktop's picture: slow clouds in tones of the page's own blue, drawn by a WebGL fragment shader on a coarse grid of square cells and scaled up without smoothing, on a ladder of six blues through a 4×4 ordered dither. The shader draws on a canvas that is never on the page and each picture is copied to the 2D canvas inside `#sky`: keep the WebGL canvas off the page. It can thin its clouds behind rectangles (`sky.set`), which the desktop does not use. It draws 15 times a second, stops while the tab is hidden, holds still for reduced motion or where WebGL is slow, and without WebGL the desktop stays flat blue. **The terminal** (`term`) is the home computer of 1983 that used to stand beside the opening lines, now a window: a canvas of 20 letters by 12 lines (`FONT`, five dots by seven, one base-32 digit to the row), every third canvas row left dark. It comes on when its window opens, starts up, and types HELLO and RUN itself (RUN draws the mascot a row at a time). What it does is a queue of steps, and the reader's keys join the same queue: they type on their own keyboard while the window has the focus, or press one of the keys under the screen (`.term-keys`, each has the machine type its command, so the terminal works on a phone). Its screen is in the page's own colours, not phosphor green: white letters on the page's blue at night (`--tube`), with the cursor and the pictures in the live yellow, and its keys and drive lamps under the screen are drawn like the rest of the desktop (white, blue outline, yellow lamp). `TUBES` holds the sets of screen colours (`ink` for letters, `hot` for the cursor and pictures) and COLOR steps through them: NIGHT (the default), PAPER (blue on white), AMBER and GREEN (the tube of 1983). HELP lists the commands, APPS lists the windows, `OPEN <NAME>` opens one (`NAMES`). WOODIES is in no list: it brings a real Woodie sticker up from the second drive as Atkinson-dithered dots (`dither`), a different one each time. Each printed line is also written to `#term-log` for a screen reader. Closing the window switches it off. The CSS 3D model of the machine (`#iie`) is gone: it is in the git history before this change if it is wanted again. **Films** (`.film`): the script gives each the page's own controls in place of the browser's (play and pause, a groove to scrub along, the time, and a sound key only where the film has sound). `data-auto` plays, silent, while on screen until the reader touches a control; `data-once` does not loop; `data-manual` (Woodies: Origin, 22 MB, with sound) waits for its large yellow key and nothing of it is fetched before. Everything that should run only while seen (films, the 3D model) goes through one IntersectionObserver (`watched`): a closed window's parts are never seen, so closing a window stops them. **The Woodies window** is kept to three things, one for each statement: the five stickers, the film, and a real 3D Woodie on a canvas. The wall of generative Woodies (`assets/images/woodies/sheet.webp`) and the six loops cut from the film (`assets/video/woodies/`) were taken out because the window had too much going on; their files are still in the repo. Do not add more to this window. The 3D Woodie is on a canvas (`assets/js/woodie-viewer.js`; the page loads `assets/js/woodie-viewer.min.js`, which `build-3d.mjs` makes: run `node build-3d.mjs` after editing the viewer) that a sideways drag turns, with a still (`assets/images/work/woodie-3d.webp`) where it cannot load. **The Art window** draws one fixed Interplay piece live with the real renderer (`assets/js/interplay.js`, a public copy of the `chriswallace/interplay` repo's `art/interplay.js`, changed only so the drawing can run a step at a time: `Interplay.renderSteps`). It is fetched when the window first opens, plays once over `DRAW_MS`, then the exact finished render settles over it; "Draw it again" replays it; reduced motion shows the finished piece at once; where the renderer cannot run, `assets/images/interplay/interplay-3384.webp` shows. **The mascot** (`#pal`, a 22×15 canvas in the menu bar) blinks, glances around, follows the pointer and changes expression with the window in front (`MOODS`, keyed by window id). Pictures inside windows are plain `<img loading="lazy">`: a closed window is `display: none`, so nothing in it loads until it opens. On X's in-app browser on an iPhone the root gets `.in-x`, which sets `--foot` so the shelf clears X's own bar. The scroll-driven story, its line drawings (`DRAW.*`), the chapter ticks, the year-2000 film player and the smoothed wheel were removed in this change. `assets/images/share.png` is the 1200×630 social sharing image. The favicon is the pixel mascot on the page's blue: `favicon.ico` (16, 32, 48), `assets/images/favicon.svg`, `assets/images/favicon.png` (192) and `assets/images/apple-touch-icon.png` (180)
- `404.html`: Standalone page that sends any unknown URL to the homepage
- `vercel.json`: Permanent redirects from the old page URLs (`/bio`, `/portfolio/*`, `/articles/*`, `/art/*`, etc.) to `/`, and a cache header for `/assets/` pictures, films, models and scripts (a day, then a week of serving the old copy while fetching the new). The files are not fingerprinted, so a replaced file can take up to a day to reach a returning visitor: rename a file if a change must show at once
- `_site/`: Jekyll build output (do not edit directly)

### Cache Busting

The `version` field in `_config.yml` is appended as a query param (`?v={{ site.version }}`) to CSS and JS `<link>`/`<script>` tags. Bump this when deploying changes that require cache invalidation.

### External Dependencies (CDN)

Loaded in `_includes/head.md`:
- GSAP 3.12.2 + ScrollTrigger
- Lenis 1.3.17 (smooth scroll)
- Splitting.js (text animation)

### Web Components

`simple-card` is a custom web component defined in `assets/js/simple-card.js`, loaded via the webcomponents polyfill.