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

Status: done in Chromium. Firefox and Safari are still to be checked by hand.

The icon font is gone. Icons are symbols in an SVG sprite, `assets/icons.svg`, which holds the 177 icons the kit draws and none of the two thousand it does not: 43 KB, 14 KB gzipped, where the font was 125 KB and could not be compressed.

- Why: fonts were 192 KB of the 347 KB the comparison page sent, and the icon font was two thirds of that. Every icon was blank until it arrived: 4.1 s on Slow 4G, 14 s on 3G.
- Must hold: every icon looks as it did, and nothing around it moves.
- This changes the markup, so it breaks pages already built on the kit. `<span class="icon">check</span>` is now `<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#check"/></svg>`. `ICONS.txt` describes the new form.

Done:

- [x] `assets/icons.svg`: one `<symbol>` per icon, drawn from Material Icons' source paths. Each was rasterized beside the font's glyph and kept only if it covered the same pixels; the five that did not are the font's own outlines. `ICONS.txt` says which.
- [x] All sixteen showcase pages, the benchmark's comparison page and the code samples on the pages use the new markup.
- [x] The script builds its own icons from the sprite, and swaps a symbol where it used to swap a ligature name (theme toggle, `data-icon-toggle`, ratings, steppers, password rules). `UI.icon()` and `UI.setIcon()` do the same for a page's own script.
- [x] The icons the stylesheet draws on pseudo-elements, in six places, cannot reach a sprite. They carry their outline as a mask or a background image.
- [x] `tools/icons.mjs` lists the icons pages ask for that the sprite lacks, and the symbols nothing asks for; `--prune` takes the latter out.
- [x] The Materialize page in the benchmark, which borrowed the kit's icon font, has its own copy.
- [x] Measured. The comparison page sends 110 KB less: 142 KB with the minified files, which is less than Bootstrap, Materialize or MUI send for the same screen. On Slow 4G the icons are in at 1.4 s, ahead of the first paint, where they were blank until 3.3 s, and the page finishes loading 0.64 s sooner. `TESTING.md`, finding 4, has the rest.
- [x] Checked in Chrome by loading every page before and after the change and comparing the two a screenful at a time: dark and light themes, right-to-left, forced colors and a phone's width. Every page is the same height as it was, bar the three below, and the icons differ only in how their edges are smoothed. A second check drove each place where the script builds or swaps an icon.

Open:

- [ ] Check the sprite in Firefox and Safari.
- [ ] A page opened straight from disk shows no icons in Chrome, which will not load a sprite over `file://`. The font did load that way. The showcase has to be served to be looked at now; `README.md` says so. If opening the pages as files matters, the way back is to inline the sprite into each page, which costs 14 KB a page and wants a build step.
- [ ] The first paint on Slow 4G is about 90 ms later than it was (1.76 s against 1.66 s on the comparison page, minified files). The sprite is fetched alongside the stylesheet and shares the connection with it; the icon font waited until the stylesheet was in. Nothing moves on Fast 4G or a desktop. The benchmark's server speaks HTTP/1.1, and whether HTTP/2, which can put the stylesheet first, takes this away is not measured. It belongs with part 3, which is about the order things load in.
- [ ] The showcase tables in `TESTING.md` were measured with the icon font. Only the size table and the comparison against other frameworks have been measured again.

What is not the same as it was:

- A sortable column header is 1.3px narrower. The arrow was a letter of the icon font, so the header's letter-spacing followed it, and nothing follows a mask. At a phone's width that is enough to wrap one name in the orders table on `data.html`, which makes that page 19px taller there.
- The two code samples under Labelling on `accessibility.html` are two lines longer each, because the new markup does not fit their columns on one line. The note above the icons on `foundations.html` runs to a second line.
- An icon is drawn as a shape now and not as text, and a browser smooths the two differently. In forced colors, white on black, the thin ones (a tick, a cross) come out a little lighter than they did.
- The arrows the stylesheet draws can sit a pixel higher or lower than the glyphs did, depending on where the box lands on the page.

Noticed, not changed: the placeholder icon in the first hero on `marketing.html` sits in the top left corner of its box, though the box asks for it to be centered. `.ratio > *` pins every child to the box's corners, so there is nothing left to center. It did the same as a font glyph.

## 3. Load fonts earlier, and stop the page moving when they arrive

- Why: the browser only finds out about the fonts once it has parsed the stylesheet, so they are the last thing to load. On Slow 4G the page paints at 2.2 s and the fonts land at 4.1 s. When they do, the forms page shifts: layout shift is 0.14 there, over the 0.1 that counts as good.
- Preload: document a `<link rel="preload" as="font" type="font/woff2" crossorigin>` line for each face a page uses, and add it to the showcase pages.
- Fallback metrics: give each face a fallback `@font-face` with `size-adjust`, `ascent-override` and `descent-override` matched to it, so text set in the fallback takes up the same room.
- Find what moves on the forms page specifically. The shift is ten times larger there than on any other page, so it is probably one component and not the fonts in general.

## 4. Apply a stored theme before first paint

- Why: the script is deferred, and it is the script that reads the stored theme. On a first visit the page paints in the system theme and switches up to 200 ms later.
- Fix: a few lines of inline script for the `<head>` that set `data-theme` from storage before anything is drawn. Document it as an optional snippet, since the kit cannot inline anything into a page on its own, and add it to the showcase pages.
