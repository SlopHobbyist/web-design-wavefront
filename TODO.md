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
- [x] The showcase tables in `TESTING.md` were measured again against the minified files on 2026-12-01 (about 27 minutes of machine time).
- [ ] The 15% of the script the check never runs. `node tests/minify/verify.mjs --coverage` gives the figure; a coverage report by function would say which behaviors those are.

Noticed while building the check, not caused by minifying: `navigation.html` does not always lay out the same way twice (run `verify.mjs` a few times and it reports nodes "set aside as not the same from one load to the next"). With the full files only, a `.container.section` comes out with side margins of 0 on one load and 50px on another, and two `.tabs-indicator` bars are a pixel wider or narrower. `data.html` and `media.html` each have one node that does the same. My guess is that something is measured before the page has finished settling; I have not traced it. Since part 7 the tab indicators are measured again when the fonts land, which should settle those two. The page still needs two or three looks to pass `verify.mjs` at a phone's width, as it does with the script from before part 7, and once it failed all three on a hidden scrollbar whose stored position was a pixel apart. Loaded and left alone it comes out the same every time (nine loads at 390 px and nine at 1350), so what varies comes from the steps `verify.mjs` takes it through.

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
- [ ] The first paint on Slow 4G is about 90 ms later than it was (1.76 s against 1.66 s on the comparison page, minified files). The sprite is fetched alongside the stylesheet and shares the connection with it; the icon font waited until the stylesheet was in. Nothing moves on Fast 4G or a desktop. The benchmark's server speaks HTTP/1.1, and whether HTTP/2, which can put the stylesheet first, takes this away is not measured. Part 3 did not settle it. It did show the same effect at a larger size when the fonts are preloaded beside the stylesheet.
- [x] The showcase tables in `TESTING.md` were measured again with the sprite on 2026-12-01.

What is not the same as it was:

- A sortable column header is 1.3px narrower. The arrow was a letter of the icon font, so the header's letter-spacing followed it, and nothing follows a mask. At a phone's width that is enough to wrap one name in the orders table on `data.html`, which makes that page 19px taller there.
- The two code samples under Labelling on `accessibility.html` are two lines longer each, because the new markup does not fit their columns on one line. The note above the icons on `foundations.html` runs to a second line.
- An icon is drawn as a shape now and not as text, and a browser smooths the two differently. In forced colors, white on black, the thin ones (a tick, a cross) come out a little lighter than they did.
- The arrows the stylesheet draws can sit a pixel higher or lower than the glyphs did, depending on where the box lands on the page.

Noticed, not changed: the placeholder icon in the first hero on `marketing.html` sits in the top left corner of its box, though the box asks for it to be centered. `.ratio > *` pins every child to the box's corners, so there is nothing left to center. It did the same as a font glyph.

## 3. Load fonts earlier, and stop the page moving when they arrive

Status: the page no longer moves enough to matter, in Chrome on Windows. Fonts are not loaded earlier: preloading them was measured and left off the showcase pages. Other browsers and systems are still to be checked.

- Why: the browser only finds out about the fonts once it has parsed the stylesheet, so they are the last thing to load. On Slow 4G the page paints at 2.2 s and the fonts land at 4.1 s. When they do, the forms page shifts: layout shift is 0.14 there, over the 0.1 that counts as good.

Done:

- [x] Fallback metrics. Each web font has a fallback face matched to it with `size-adjust`, `ascent-override`, `descent-override` and `line-gap-override`: Arial (or Liberation Sans, Arimo) for Roboto and Sora, with a rule for each weight; Consolas, or Menlo, Courier New and others of that width, for Roboto Mono. Line height and baseline match exactly. A sample sentence comes within 1.4% of the same width. Each is limited to the characters its web font has, so other scripts and symbols are drawn as before.
- [x] `tools/font-fallbacks.mjs` works the numbers out from the font files and the showcase pages' text. `--check` says whether the stylesheet still agrees with it.
- [x] Found what moved on the forms page. It was not a component: the first paragraph took three lines in the fallback and four in Roboto. The matched fallback alone does not fix a line that overflows by a few pixels, so the paragraph is also a few words shorter. That fixes this page; any line that only just fits can still do the same.
- [x] Found a second page over 0.1, at a width the benchmark does not have (surfaces, 0.12 at 768 px). `--size-readable` and the other text widths were in `ch`, which changes with the font. They are now in `em`, at what `ch` came to in the web font. The one visible difference once fonts are in: `.readable` on medium-weight text, such as a subtitle, is 1% narrower than it was (about 6 px).
- [x] `tests/fonts/shift.mjs` measures the shift on every page at seven widths. No page is over 0.1; the worst is 0.030, where it was 0.137. `TESTING.md` has the table.
- [x] Preload: the three lines are documented in `README.md`, as optional, with what they cost. `bench.mjs load --preload` measures it.

Decided against, for now:

- [ ] Preload on the showcase pages. It was the plan, and it makes the first paint 240–480 ms later on both phone profiles, to bring the fonts in 80–130 ms sooner on Fast 4G and 590–800 ms sooner on Slow 4G, with next to no layout shift left to remove. `TESTING.md`, "Fonts: layout shift and preloading", has the figures and what is known about why. To add it anyway, paste the lines from `README.md` after the stylesheet link in each page.

Open:

- [ ] Time preloading on a host that speaks HTTP/2 or HTTP/3 and sends the stylesheet first, over a real or shaped connection. It could change the answer on slow networks. Chrome's own throttling would not show it.
- [ ] If preloading is ever wanted by default, look at the script first. Much of the cost on Fast 4G is the script's start-up landing ahead of the first paint, and that is mostly the page's first layout (`TESTING.md`, finding 7).
- [ ] Android has none of the fonts named, so Sora headings still fall back to the system's Roboto at its own width. A rule built on `local('Roboto')` might cover it, if Chrome and Firefox there resolve that name. It needs a device to check.
- [ ] The fallback faces have only been seen on Windows. Check them on macOS, iOS and Linux, and that Firefox and Safari treat the four descriptors the same way. Check which of them Safari honors at all.
- [x] The showcase tables in `TESTING.md` were measured again with the fallback faces on 2026-12-01. The comparison against other frameworks was not; the minified stylesheet is 0.6 KB larger after gzip than it was there.

Noticed, not changed: the search box in the table toolbar on `data.html` still moves about 16 px sideways when the fonts arrive. An `<input>` takes its natural width from the font's metrics. It is too small an area to register in layout shift.

## 4. Apply a stored theme before first paint

Status: done in Chromium. Firefox and Safari are still to be checked by hand.

- Why: the script is deferred, and it is the script that reads the stored theme. On a first visit the page paints in the system theme and switches up to 200 ms later.
- Fix: a few lines of inline script for the `<head>` that set `data-theme` from storage before anything is drawn. Document it as an optional snippet, since the kit cannot inline anything into a page on its own, and add it to the showcase pages.

Done:

- [x] A one-line inline script in the `<head>` of all sixteen showcase pages, above the stylesheet's link. Below the link it would wait for the stylesheet and hold up the parser.
- [x] `README.md`, "Theme", documents it as optional, with where it goes and what a Content Security Policy needs. The page shell sample on the overview page has it too.
- [x] Checked in Chrome on all sixteen pages, with the kit's script held back until the page had painted. With a stored choice opposite to the system theme (both ways round), the page used to be drawn in the system theme and then switch. It is now drawn in the stored one. With nothing stored, or with storage that throws, it follows the system as before, with no errors. The check was a one-off and is not in the repository.
- [x] Timed `index`, `forms` and `interactions` with and without it (`bench.mjs load`, desktop, Fast 4G and Slow 4G, median of 5, nothing stored). Median first paint moved by 16 ms or less either way, and the ranges of the runs overlap. Each page is 0.2 KB more over the wire.

Open:

- [ ] Check it in Firefox and Safari.
- [ ] The key, `design-language-theme`, is now written out in each page, in `README.md` and in the shell sample, as well as in the script. Renaming it means changing all of them.

Noticed, not changed: the theme button's icon is whatever the markup says (a moon) until the script runs, so in the dark theme it still changes to a sun after the first paint.

## 5. Drawn scrollbars: start-up and interaction cost

Status: done in Chromium. Firefox and Safari are still to be checked by hand.

- Why: the scrollbar behavior was the largest single cost of start-up, a flat 22–26 ms at 4× CPU on every page, and toggling the theme or opening the drawer ran 45–90 ms of script that only existed because of it (`TESTING.md`, findings 7 and 10).
- Must hold: every page claims the same scrollers and draws the same bars, in the same places, as before.

Done:

- [x] Scrollers are found by asking each element for its computed overflow, not by reading the selectors out of the stylesheets. Reading them cost 21–25 ms, nearly all of it the browser building a style object for each of some 1500 rules; asking every element costs 3 ms on `index` and about 14 ms on `interactions`. After start-up only what changes is asked again: markup the `MutationObserver` sees added. The `load` event and the fonts landing re-measure the bars and no longer search for scrollers, since neither adds one. Bars going in and out of the page no longer set off a rescan of their own.
- [x] A transition of a color (`color`, `background-color`, border colors, `box-shadow` and the like) is no longer followed frame by frame. Switching the theme starts one on most of the page, `<body>` included, so every bar on the page was redrawn for a second.
- [x] A transform, fade or clip transition redraws only the bars of the scrollers inside the element doing it. Other transitions, and every keyframe animation, still redraw every bar.
- [x] Following stops 50 ms after the last running transition ends. It used to run for the full second whatever happened: a 240 ms drawer slide was followed for 1000 ms.
- [x] Checked against the committed script on all sixteen pages at 1350 and 412 px, after load and with the drawer open: the same elements claimed, and every bar's class, host, position, size, thumb and clip identical. Markup added after load (a scroller, a textarea, a nested horizontal scroller) is claimed, and released when removed, as before. `tests/minify/verify.mjs` passes.
- [x] Measured, HEAD against the change, run alternately in one session (Fast 4G, 4× CPU, median of 7, two rounds each). Script during load: `index` 73 → 50 ms, `forms` 115 → 96, `interactions` 140 → 123, `patterns` 96 → 80. Total blocking time and the longest task fall a little with it; first paint, style and layout do not move. After a click, at 4× CPU: theme toggle 50–70 → 5–7 ms of script (the same as with drawn scrollbars off), drawer 56–79 → 21–25 ms.

Open:

- [ ] Check in Firefox and Safari.
- [ ] `UI.refreshScrollbars()` is now the only way an element already on the page is found after it becomes a scroller by a class or a style added to it. Nothing in the kit does that; the selectors that scroll are all component classes the markup arrives with. Before, it was found by chance at the next rescan.
- [ ] Drawer open still runs about 15 ms more script than with drawn scrollbars off. Most of what is left is `checkVisibility()` in `painted()`, once per frame per scroller in the drawer.

Noticed, not changed: opening a drawer or sheet spends 50–60 ms at 4× CPU in `focusableIn()`, called by `trapFocus()`. It is not script: `trapFocus()` has just made the rest of the page `inert`, and the first `offsetWidth` read pays for the whole page's style and layout. Without the trap it would be paid on the next frame instead, so it may not be worth anything; it has not been tried.

## 6. Where style and layout time goes

Status: looked into, nothing changed. Finding 8 in `TESTING.md` read as the stylesheet's rules being slow to apply. They are not, and most of the time is text.

- Selector matching is small. With Chrome's selector statistics on, matching takes 7 ms on `index`, 25 on `forms` and 34 on `interactions` at 4× CPU, inflated by the statistics themselves, against 220–550 ms of layout. No one selector stands out; the most expensive is the long `:where(.card, .demo-stage, …)` list at about 10% of matching.
- Layout is mostly text shaping, and much of that is the first use of each font. In a trace of `index`, 80–90 ms of the first 125–175 ms layout is shaping 36 runs of text, and another 22–30 ms is loading five system font files. A single paragraph in Arial on an empty page costs 8 ms of shaping and 6 ms of font loading at 4× CPU, so this is a cost of using a font at all, which any page pays.
- When the web fonts land, every line is shaped again: 76 ms on `index`, about 200 ms on `interactions`. That is what `font-display: swap` costs, after first paint.
- The fallback faces cost nothing measurable. Without them, layout took as long; without the web fonts it took 37% less (`interactions`, 523 → 326 ms).

`tests/perf/profile-style.mjs` does the measuring (`tests/perf/README.md`).

Open:

- [x] Re-layout between behaviors at start-up. Done in part 7.
- [ ] Fewer weights, or fewer families, would shape less on first use and on the swap. That is a design decision, not a performance one.

## 7. Start-up on pages with many components

Status: done in Chromium. Firefox and Safari are still to be checked by hand.

- Why: `forms` and `interactions` blocked the main thread for 230–330 ms on a slow phone, twice what any other page did (`TESTING.md`, finding 9). Two things were behind it. The script asked the browser to lay the page out again and again while it started up: about 90 style and layout passes on `forms` and 150 on `interactions`, where one or two would do. And a third of each page was picker panels inside popovers nobody had opened: 324 of 1071 elements on `forms`, 681 of 2053 on `interactions`.
- Must hold: every page lays out as it did, and every popover opens where it did, the size it was, showing what it showed.

Done:

- [x] Measurements at start-up are queued and read together. A behavior that needs a size or a position hands over a function that reads and one that writes what was read (`measured()` in the script). `UI.init()` runs every behavior first, then the queue: all the reads, then all the writes. The queue has stages, for a measurement that depends on another: content is sized first (auto-growing textareas, tab indicators, the time columns' scroll position, the editor's toolbar state, the color panel's palette), popovers are placed from where that leaves their anchors, and the scrollbars are found last. Outside `UI.init()` the two halves run on the spot, as before.
- [x] Popovers placed together (at start-up, on `load`, when the fonts land, on resize) are measured from one layout. Each used to be measured twice on its own; the second measurement is now only taken for a popover that flipped sides.
- [x] A picker's panel is built when its popover is first about to open: the calendar, the time columns, the month and week grids, the color panel, and both halves of the date and time picker. The field's value is still set at start-up. A panel that is not in a popover, or whose popover is open in the markup, is built at start-up as before. `drawWhenShown()` in the script does it; popovers fire a new event for it, `ui:beforeopen`, before they are measured.
- [x] Every tab list's indicator is re-measured from one layout, on the frame after start-up and on resize, and now also when the web fonts land. It did not follow the fonts before, and could sit a pixel or two off until the next resize.
- [x] `tests/perf/profile-style.mjs --forced` lists the style and layout passes the script asks for and the line that asked. It is how the passes above were found and counted.
- [x] `tests/perf/compare-layout.mjs` loads every page from a copy of the repository without a change and from the working tree, and says whether they lay out the same. It is the check below, kept.
- [x] Checked against the committed script on all sixteen pages at 1350 and 412 px, and four of them right-to-left: every element outside a closed popover has the same class, inline style, box, scroll position and state. Each popover was then opened and closed in turn. Open, each has the same placement, size, contents, focus and scroll positions, and the same bars are drawn. Afterwards the whole page, closed popovers included, matches element for element. What differs is the number in the ids the color panel gives its sliders, which now count from a lower start. `tests/minify/verify.mjs` passes.
- [x] Measured, HEAD against the change, run alternately in one session (Fast 4G, 4× CPU, minified files, median of 7, two rounds each). Total blocking time: `forms` 256 and 234 → 149 and 139 ms, `interactions` 306 and 330 → 186 and 175, `patterns` 164 and 162 → 149 and 145, `index` unchanged. Script during load: `forms` 107 and 99 → 81 and 80 ms, `interactions` 126 and 127 → 98 and 93. Style and layout: `forms` about 100 ms less, `interactions` about 85. First paint is within one 8 ms step of where it was on all four. On a repeat visit `forms` finishes loading 117 ms sooner and `interactions` 94 ms. The queue on its own, before the panels were deferred, took 24 ms of blocking time off `forms` and 37 ms off `interactions`; the panels are the larger part.

What is not the same as it was:

- A closed picker's panel is empty until the picker has been opened once. A page's own script that reached into one before then finds nothing there.
- The first time a picker opens it builds its panel, so that click paints later than it did: at 4× CPU, 48 → 64 ms for a date picker and 24 → 40 ms for a time picker. Later opens are as they were.
- Toggling the theme has fewer elements to restyle on pages with pickers: on `interactions`, 160 → 112 ms to the next paint at 4× CPU with two of its pickers opened.

Open:

- [ ] Check in Firefox and Safari.
- [ ] The scrollbars still measure one scroller at a time: each one that needs a gutter writes its padding and the next one's read lays the page out again. It is 1–2 ms a scroller at 4× CPU, a frame after start-up. Doing it in stages means sorting nested scrollers by depth, since an outer gutter narrows what is inside it. Counted again in part 8: 3 ms on `index`, 8 on `interactions` and `patterns`, of which staging would save about half. It is the part of the script with a browser bug in its history (`reserve()` in the script), and that is not worth risking for 4 ms.
- [x] Menus, comboboxes and the command palette keep their markup in the page while closed, because a page writes it there. Part 8 has the browser skip it for menus and comboboxes. A closed palette is not laid out as it is.

## 8. What a closed surface costs, and start-up in two tasks

Status: done in Chromium. Firefox and Safari are still to be checked by hand, and this part needs that more than most: see "Open".

- Why: after part 7 every page was still laying out things nobody could see. A closed drawer, menu or combobox popup is hidden with `visibility`, which keeps every box, so the browser styled and laid out the contents at the first layout, again when each web font landed, and again on every change of theme. On the six pages measured, 11–25% of the elements were inside something closed. The navigation drawer, sixteen links on every page, cost 10–30 ms of layout over a load at 4× CPU by itself. And the script's start-up was still one task of 60–150 ms on a slow phone.
- Must hold: every page lays out as it did, and every drawer, menu and combobox opens as it did. One thing does not, on purpose: the first item under "What is not the same".

Done:

- [x] A closed drawer, menu or combobox popup has its contents skipped: `content-visibility: hidden` on the closed state. It changes on the same clock as `visibility` does, at once on opening and after the transition on closing, which takes `transition-behavior: allow-discrete`. Both are asked for in `@supports`, so a browser without either keeps the rules it had. The drawer's reduced-motion rule got the same addition.
- [x] What was skipped is laid out ahead of time, in moments the browser calls idle, once the page has loaded and its fonts are in (`layOutClosedSurfaces()` in the script). Skipping alone put each surface's first layout on the click that opened it: the navigation drawer's first opening painted 8–24 ms later at 4× CPU (`index` 40 → 64 ms, `forms` 72 → 80 and 96). With this it is level or one 8 ms step later: 40 → 40–48 ms on `index`, and inside the spread of the runs on `forms`, `interactions` and `patterns` (72–104 ms before and 72–96 after on `forms`; the last commit against the change, alternately, six rounds). A browser without `requestIdleCallback` goes without.
- [x] The scrollbar behavior's search for scrollers leaves the inside of a closed drawer, menu or combobox popup alone, and goes through it when the surface opens, before the frame that shows it. Asked for the style of something it is not rendering, the browser works it out one element at a time, and the search asks every element: with the stylesheet change alone, the measuring at start-up went from 6 to 11 ms on `index` and from 12 to 27 on `navigation` (4× CPU). It is back at 7 and 11. A scroller found as its surface opens gets its gutter on that first frame, so a combobox's list does not move over a frame after it appears.
- [x] The scrollbar behavior does not ask a scroller that is not being rendered what overflows either; the browser would lay its contents out to answer. That is for one added to a closed surface later, or sitting under `display: none`. It is measured on the frame it is first rendered.
- [x] Start-up is two tasks. The script's own first `UI.init()` runs the behaviors in the script's task and reads what they left to be measured in the next (`startUp()` in the script). Anything that measures in between has the queue read first: a click that opens a popover, typing in an auto-growing textarea, a page's own `UI.init()` or `UI.refreshScrollbars()`. `UI.init()` called by a page is still one piece.
- [x] `tests/startup/settle.mjs` checks that: in the gap every behavior has run and nothing is measured, and each of those four things has everything measured before it returns. Full and minified script.
- [x] `tests/perf/compare-layout.mjs` now opens and closes every drawer, menu and combobox as well as every popover, and compares each while open.
- [x] `node tests/perf/bench.mjs serve` leaves the benchmark's server running for a tool with its own browser. See "Noticed" for why.
- [x] Checked against the last commit on all sixteen pages at 1350 and 412 px, and four of them right-to-left. Every element outside a closed surface has the same class, inline style, box, scroll position and state. Every drawer, menu and combobox, opened, has the same size and position, the same contents in the same places, the same focus and the same bars. Opening and closing were also followed step by step, with and without reduced motion: the contents are there on the first frame of opening and stay to the end of the closing transition. Besides the toolbar under "What is not the same", the comparison flagged only what moves by itself or is not on show: two spinners and a typing dot caught at different moments, a hidden scrollbar's stored position a pixel apart, and twice the number of scrollbars on screen while a popover was open, on a page still scrolling to what had taken focus. Neither of those two came back when the page was compared again, five times between them. `tests/minify/verify.mjs` and `tests/startup/settle.mjs` pass.
- [x] Measured, the last commit against the change, run alternately in one session (Fast 4G, 4× CPU, minified files, median of 7, two rounds each). Total blocking time on a first visit: `index` 22 and 25 → 5 and 3 ms, `forms` 144 and 152 → 114 and 108, `interactions` 188 and 172 → 152 and 143, `patterns` 158 and 146 → 131 and 120, `navigation` 62 and 55 → 45 and 43, `buttons` 57 and 60 → 47 and 50. On a repeat visit: `index` 31 and 32 → 15 and 14, `forms` 184 and 190 → 176 and 174, `interactions` 222 and 216 → 187 and 204, `patterns` 228 and 236 → 194 and 217, `navigation` 66 and 71 → 54 and 54, `buttons` 94 and 95 → 78 and 79. The longest task on a repeat visit falls by 40–65 ms on `index`, `navigation` and `buttons`. `navigation`, which has two drawers and three menus in its markup, paints 55–60 ms sooner on a first visit (752 and 752 → 696 and 692 ms) and 40–50 ms sooner on a repeat one. First paint on the other five is within 20 ms either way, and layout shift is unchanged everywhere. Four more pages were run the same way against an earlier state of the change, without the idle-time layout: `accessibility` 115 and 109 → 88 and 82 ms, `content` 76 and 86 → 77 and 71, `data` 92 and 105 → 80 and 81, `foundations` 89 and 92 → 84 and 81. Start-up in two tasks alone, before the stylesheet change, took 8–18 ms of blocking time off `forms`, `interactions` and `patterns`; the rest is the closed surfaces.

What is not the same as it was:

- A closed menu or combobox popup no longer adds its height to what the box around it can scroll. It did, invisibly. One place on the showcase shows it: on `buttons.html` at a phone's width, the box around the overflowing toolbar had a scrollbar's gutter that led to nothing but its closed menu. The gutter is gone and the toolbar is 10px wider. It comes back while the menu is open, as before.
- What measuring writes comes a task after the behaviors: an auto-growing textarea's height, a popover's side, the scrollbars and their gutters. In Chrome a page's own `DOMContentLoaded` listener runs between the two. It finds every behavior run and every listener bound, in the order it always did. It does not yet find a scroller claimed or a textarea sized, unless it asks for something that measures.
- On a repeat visit the browser may draw one frame between the two tasks. A first visit has always drawn the page before the script ran at all, so this is nothing a first visit did not show.
- The navigation drawer's first opening is level or one 8 ms step later at 4× CPU: 40 → 40–48 ms on `index`. The drawer is searched for scrollers as it opens, where that used to happen at start-up.
- A scroller inside a closed drawer, menu or combobox popup gets its gutter on the frame the surface first opens, not at start-up.
- A page's own script that measures something inside a closed drawer, menu or combobox popup still gets the right answer, and has the browser lay those contents out to give it.
- Toggling the theme has less to restyle where a page holds closed menus and comboboxes: on `interactions`, 281 and 300 → 229 and 227 ms of style at 4× CPU. The other three pages measured move by 10 ms or less.

Open:

- [ ] Check in Firefox and Safari. Current versions of both should pass the `@supports` test and so get the new rules, and neither has been looked at. What to look for: a drawer, a menu and a combobox each open with their contents in place, and keep them until they have finished closing. If a browser switches `content-visibility` at the start of the closing transition instead of the end, the surface closes empty, which is ugly and harmless. If one fails to bring the contents back on opening, the rules have to go for that browser.
- [ ] Popovers are not done. `placePopover()` measures a popover before it opens, and a skipped popover has no size to measure; it would need its contents back for the measuring, and the popovers placed at start-up, on load and on resize left alone while closed. Since part 7 most of what was in a closed popover is not built until it opens, so there is less to gain: 64 elements on `interactions`, 20 on `forms`.
- [ ] Sheets are not done. A closed sheet is only moved off the edge of the window, so its contents are laid out and painted there. It would want the same `visibility` rule a drawer has first.
- [ ] The first of the two tasks is still 95–100 ms on `forms` and `interactions` on a slow phone. It is not all script: when the parser finishes, in the same task as a deferred script, Chrome styles and lays out what the behaviors wrote (25–35 ms on those two pages). Running the behaviors in a later task as well would take that out of it, about 40 ms of blocking time on each. It would also run a page's `DOMContentLoaded` listeners before the behaviors, where they have always run after, so a page that reads a behavior's markup there, or counts on its own click listener coming second, would break. Not done for that reason.
- [x] What is left of blocking time on a first visit is the fonts (taken up in part 9, which found what the cost is and took a fifth of it off). Each web font that lands has the page laid out again, in tasks of 65 and 160 ms on `interactions`, 45 and 140 on `forms` and about 50 on `index` (one load each, traced), where the script's own longest task is now about 100, 95 and 35 ms. On Android, where Roboto is the system font, `src: local('Roboto'), url(...)` would skip both the download and the larger of those. It needs a device to check which Roboto `local()` finds there and whether its weights match.

Noticed, not changed:

- The Lighthouse report for the home page (mobile, performance 85, first paint 3.2 s) was taken against a development server that does not compress. That is what it measured. With the benchmark's Slow 4G, which is the connection Lighthouse simulates, `index` paints at 3.24 s when nothing is compressed and at 1.75 s with gzip, and sends 440 KB against 178 KB. `bench.mjs serve` is there so the report can be taken again against a server that compresses.
- A menu opened with a click did not move focus to its first item, though the script asked for it. The menu was still `visibility: hidden` at that moment, because its rule transitioned `visibility` in both directions, and an element that is not visible cannot take focus. It was so before this part. Fixed since: an open menu leaves `visibility` out of its transition, and closing it with Escape or by choosing an item returns focus to its trigger.
- With reduced motion on, opening the navigation drawer leaves focus outside it; without it, focus moves in. Seen in Chrome while following the drawer open and closed, and not traced. It was so before this part.

## 9. Fonts: what a font costs on arrival, and static instances

Status: done in Chromium on Windows. Firefox, Safari and Android are still to be checked by hand.

- Why: after part 8 the biggest tasks left on a first visit were the ones that run when a web font lands, 65 and 160 ms on `interactions` at 4× CPU, and the first layout itself was 113 ms on `index` for 162 boxes. A steady-state re-layout of the whole of `interactions`, with every word shaped again, is 9 ms unthrottled (about 37 at 4×), so most of both tasks was something a layout does only once.
- Must hold: every page lays out as it did, and text looks as it did.

What it turned out to be:

- The browser pays once for each glyph the first time a font instance draws it, where an instance is a family at one weight, one size and one style. On this machine it is about 35 µs a glyph for the static web fonts, 40–50 µs for the variable ones and for Arial, and nothing the second time: 94 distinct glyphs at a size not seen before cost 3 ms in Roboto, 4 to 5 in the variable Roboto, 0.1 when the same 94 are drawn again at that size, and the same 3 ms when 470 characters use those 94 glyphs. So a layout's first-time cost is (instances × distinct glyphs each), not boxes or characters. A showcase page uses 12 (`index`) to 28 (`patterns`) instances with visible text, `interactions` 21, and the fallback stage before the fonts arrive uses about as many of Arial and Consolas. At 4× CPU that is what the 113 and 218 ms first layouts are, and again what the arrival tasks are.
- It is keyed by the whole font description. Two weights that resolve to the same Arial file at the same size still pay twice (measured), so merging the fallback faces for 400 and 500, and for 600 and 700, into one rule each changed nothing (`index` 114 → 115 and 123 ms, `interactions` 223 → 212 and 214, alternately, two rounds). The fallback faces are not at fault and were left as they were.
- Nothing in CSS changes the rate. `text-rendering` in all three values, `font-kerning: none`, `font-variant-ligatures: none`, `font-synthesis: none`, `font-optical-sizing: none`, `font-feature-settings: "kern" 0` and `letter-spacing` all measured the same.
- An instance of a variable font costs 20–25% more a glyph than a static one, consistently (Roboto 400: 3.4–4.1 ms against 2.9–3.1 for the 94; Roboto 600: 3.7–5.2 against 3.3).

Done:

- [x] The three variable fonts are replaced by static instances, one file per weight within the ranges the stylesheet already declared: Sora and Roboto at 400, 500, 600 and 700, Roboto Mono at 400 and 500. Built from the same files with fontTools 4.69 (`fontTools.varLib.instancer.instantiateVariableFont(font, {'wght': w}, updateFontNames=False)`, saved with `flavor = 'woff2'`; fontTools and brotli in a throwaway venv, nothing of it in the repository), so every advance and so every line break is the same; `tests/perf/compare-layout.mjs` is the check. Roboto's hinting instructions are kept, Sora and Roboto Mono have none. Sizes: Roboto 21.4–21.7 KB each, Sora 14.4–14.8, Roboto Mono 12.4–12.7.
- [x] A page downloads only the weights it sets. `index` fetches six files (Sora 600, Roboto 400/500/600, Roboto Mono 400/500) for 107 KB where it fetched three for 101; `interactions` seven for 129 KB; `navigation` five for 95. The weight tokens `--weight-light` to `--weight-bold` are all among the files.
- [x] Measured, the last commit against the change, alternately in one session (`bench.mjs load`, Fast 4G, 4× CPU, minified files, median of 7, two rounds). Layout time over the load, cold: `index` 201 and 199 → 177 and 172 ms, `forms` 382 and 384 → 452 and 351, `interactions` 520 and 406 → 475 and 374, `navigation` 297 and 295 → 260 and 259. Blocking time, cold: `index` 1 and 0 → 0 and 0, `forms` 89 and 85 → 103 and 54, `interactions` 171 and 116 → 155 and 93, `navigation` 37 and 35 → 15 and 10. Warm: layout `index` 202 and 194 → 93 and 88, `forms` 303 and 293 → 304 and 244, `interactions` 476 and 384 → 368 and 310, `navigation` 304 and 283 → 249 and 249; blocking time `index` 10 and 6 → 0 and 0, `forms` 129 and 81 → 131 and 52, `interactions` 223 and 185 → 60 and 143, `navigation` 51 and 44 → 0 and 0. First paint cold is within 20 ms either way on every page except one `forms` round (728 → 784; the other 732 → 720). In traces, the task that runs when Roboto lands fell from 155–160 to 134–138 ms on `interactions` (layout 144–148 → 109–110) and from 131–136 to 101–119 on `forms`.
- [x] Checked against the last commit on all sixteen pages at 1350 and 412 px with `tests/perf/compare-layout.mjs`, every drawer, menu, combobox and popover opened. Everything is in the same place to within a tenth of a pixel: on six pages a few dozen boxes are 0.1 px off in one coordinate (a logo in the wall on `marketing`, table cells on `accessibility`, a handful on `interactions`, `forms`, `patterns` and `feedback`), because the instancer rounds each interpolated advance to a whole font unit where the variable font kept the fraction. Nothing wraps differently. `tests/fonts/shift.mjs` reads as before: 14 of 112 page-and-width pairs move at all, none over 0.1, worst 0.030. `tests/minify/verify.mjs` passes.
- [x] `tools/font-fallbacks.mjs` reads the 400 file of each family for the characters (every weight has the same ones) and still agrees with the stylesheet (`--check`). `bench.mjs sizes`, the preload tags `bench.mjs load --preload` adds, `README.md` and `USAGE.md` name the new files.

What is not the same as it was:

- A weight between two of the files is drawn in the nearer file, where the variable font drew it exactly: 450 is now 400 (the CSS matching rule prefers the lighter of two for weights under 500), 550 is 600. Nothing in the kit or the showcase sets one. Italic was always synthesized and still is.
- The fonts arrive as five to seven files in place of three, and the smaller Roboto Mono file tends to land first, so on a first visit there can be one more layout task (43 ms on `interactions` at 4× CPU, 25 on `forms`) before the one Roboto triggers. The sum is still lower.
- A weight set only inside a closed drawer, menu or combobox popup (Roboto 500 on `index`, Roboto Mono 500 on `index` and `interactions`) is only downloaded when part 8's idle-time layout reaches it, 300–400 ms after the others. `bench.mjs load` reports "fonts in" as the last font to finish, so that column reads 200 ms later on `index` (947 and 957 → 1171 and 1154 ms) while every visible font landed when it did before. A drawer opened within that window would show its text in the fallback until the file arrives. On slow connections the window is longer and the figure moves more: against the committed `TESTING.md` tables (one session each, not alternated), "fonts in" on `index` reads 2959 → 3559 ms on Slow 4G and 9976 → 12094 on 3G, and `interactions`, which now fetches seven files for 28 KB more, 10486 → 11968 on 3G, where the fonts of its visible text are themselves later by the extra bytes. On 3G that is the trade: less blocking time (`forms` 239 → 159 ms, `interactions` 310 → 195) for fonts that land later.
- A page using all four Roboto weights sends up to 28 KB more than before; one using two of them sends less.
- A few dozen boxes across six pages sit 0.1 px from where they were, from the rounding above. No line breaks differently.
- The benchmark's warm first paint on `navigation` reads 60 ms later in both rounds (316 and 312 → 372 and 380) and 55 ms sooner on `index` (260 and 260 → 208 and 204). Traces of a warm `navigation` visit on both versions show the same tasks at the same times, with the first layout 10–13 ms against 18–20, so this has not been explained.

Open:

- [ ] Check in Firefox and Safari that each weight is drawn from its own file and nothing is synthesized, and on macOS, iOS and Android that the per-weight files do not change the fallback stage. Android has Roboto installed as static weights, so part 3's `local('Roboto')` idea now maps file for file.
- [ ] Preloading is worth measuring again. Part 3 found it cost 450 ms of first paint on Slow 4G because about 100 KB of fonts shared the connection with the stylesheet; the fonts a first screen needs are now Roboto 400 and Sora 600, 36 KB. The Fast 4G cost was mostly the script's start-up landing ahead of the first paint, which this does not change. `bench.mjs load --preload` now adds Roboto 400, Sora 600 and Roboto Mono 400.
- [ ] The rest of the arrival cost is the per-glyph work itself, and only two things would remove it: fonts that are there for the first layout (preload, with its cost above) or `content-visibility: auto` on the sections below the first screen, which would keep the browser from touching the instances and glyphs only they use until they scroll near. The second changes the page's scroll height until each section has been drawn once, which is a visible change on a showcase, and was not done. Fewer distinct sizes would help a little: inline code at `.875em` makes a Roboto Mono instance for every size of text it sits in (10.5, 11.375 and 13.125 px on `interactions`), three instances for one face.
- [ ] `tests/perf/compare/` was not re-run; the comparison tables in `TESTING.md` still have the variable fonts' bytes.

Noticed, not changed:

- `forms.html` lays the whole document out once before its stylesheet has arrived, in user-agent styles, and throws it away: 1379 boxes, 157 ms at 4× CPU, about 40 unthrottled. It is the `<select multiple size="5">` with `<option selected>` in the "Selects" section. When a listbox finishes parsing with a selected option, Chrome scrolls it to that option, which needs layout. Taking out either the `selected` attributes or `multiple size` removes it; no other page has it. It runs while the page is waiting for the stylesheet, so it has not cost first paint in the measurements, and the markup is the right markup for the demo, so it stays. Worth knowing for any page with a listbox on a slow connection.
- The per-glyph figures are Chrome on Windows, where glyph metrics come from DirectWrite. Android and Linux Chrome use FreeType and will have their own rate, and the variable fonts' extra cost there is the interpolation of each glyph; static instances should help at least as much.
