# To do

Performance work that came out of the first benchmark pass, in order of payoff. The measurements behind each item are in `TESTING.md`; the numbers quoted here are from that pass (Chromium, 2026-11-30).

## 1. Minification step

Status: done in Chromium. Firefox and Safari are still to be checked by hand.

Ship `design_language.min.css` and `design_language.min.js` beside the sources, built by a script, so a project that vendors the kit can link the small files without a build step of its own.

- Why: the full stylesheet and script are 153 KB gzipped together. Minified they are 59 KB, which takes the comparison page from behind Bootstrap to level with it on Fast 4G and ahead of it on Slow 4G.
- Must hold: the minified files are drop-in. Same file names on every release, same class names, custom properties, `data-*` attributes and `window.UI` surface as the sources.

Done:

- [x] `tools/minify.mjs` builds both files and a source map for each. `--watch` rebuilds on save, and `--check` says whether they are up to date.
- [x] The showcase pages, and the page shell sample on the overview page, link the minified files.
- [x] A pre-commit hook (`tools/hooks/pre-commit`) refuses a commit whose minified files or maps were not built from the staged sources. It is on in this clone; a new clone needs `git config core.hooksPath tools/hooks` once.
- [x] `tests/minify/verify.mjs` compares the full and the minified files in a browser: the parsed stylesheet, `window.UI`, the source maps, and every showcase page through up to 42 states each (theme, drawer, keyboard, scrolling, dialogs, sheets, menus, popovers, pickers, form widgets, dragging, a resize), at a desktop width, a phone's width and right-to-left. Those steps run 85% of the script.
- [x] The benchmark can serve the pages against either set of files (`--kit source`, `--kit min`).

Open:

- [ ] Check the minified files in Firefox and Safari, now that the showcase links them.
- [ ] The showcase tables in `TESTING.md` were measured against the full files. Re-measure them against the minified files, which is what the pages link now (about 40 minutes of machine time: `load`, the slow-network `load`, `runtime`, `coverage`).
- [ ] The 15% of the script the check never runs. `node tests/minify/verify.mjs --coverage` gives the figure; a coverage report by function would say which behaviors those are.

Noticed while building the check, not caused by minifying: `navigation.html` does not always lay out the same way twice (run `verify.mjs` a few times and it reports nodes "set aside as not the same from one load to the next"). With the full files only, a `.container.section` comes out with side margins of 0 on one load and 50px on another, and two `.tabs-indicator` bars are a pixel wider or narrower. `data.html` and `media.html` each have one node that does the same. My guess is that something is measured before the page has finished settling; I have not traced it.

## 2. Subset or replace the icon font

`assets/fonts/MaterialIcons.woff2` is 125 KB, more than the stylesheet or the script, and `ICONS.txt` already calls it a placeholder.

- Why: fonts are 192 KB of the 347 KB the comparison page sends, and the icon font is two thirds of that. Every icon is blank until it arrives: 4.1 s on Slow 4G, 14 s on 3G.
- Options: cut the font down to the glyphs the kit uses, or replace it with something that does not need a font at all (an SVG sprite, or inline SVG).

## 3. Load fonts earlier, and stop the page moving when they arrive

- Why: the browser only finds out about the fonts once it has parsed the stylesheet, so they are the last thing to load. On Slow 4G the page paints at 2.2 s and the fonts land at 4.1 s. When they do, the forms page shifts: layout shift is 0.14 there, over the 0.1 that counts as good.
- Preload: document a `<link rel="preload" as="font" type="font/woff2" crossorigin>` line for each face a page uses, and add it to the showcase pages.
- Fallback metrics: give each face a fallback `@font-face` with `size-adjust`, `ascent-override` and `descent-override` matched to it, so text set in the fallback takes up the same room.
- Find what moves on the forms page specifically. The shift is ten times larger there than on any other page, so it is probably one component and not the fonts in general.

## 4. Apply a stored theme before first paint

- Why: the script is deferred, and it is the script that reads the stored theme. On a first visit the page paints in the system theme and switches up to 200 ms later.
- Fix: a few lines of inline script for the `<head>` that set `data-theme` from storage before anything is drawn. Document it as an optional snippet, since the kit cannot inline anything into a page on its own, and add it to the showcase pages.
