# Testing

## Devices to test

- Desktop Chromium
- Desktop Firefox
- Desktop Chromium with ublock origin
- Desktop Firefox with ublock origin
- Mobile Chromium, android user agent, various screen sizes
- Mobile Firefox, android user agent, various screen sizes
- Mobile Safari, ios user agent, various screen sizes

- Various common user agents
- Browsers with javascript disabled
- Browsers with noscript
- Mullvad browser
- TOR

- How long loading pages/elements takes at various network speeds and stabilities
- Load times compared to common JS UI frameworks, ours should be lighter and load faster

- Will add a minification build step later, to remove extra bits like comments, need to keep *some* stuff consistant so drop-in replacements on updates work

## Performance Metrics Table

Chromium only. The harness, the comparison pages and how to re-run all of this are in `tests/perf/`. What is still to do about these findings is in `TODO.md`.

The showcase-page tables were measured again on 2026-12-01, against the minified files the pages link, with the SVG icon sprite, the fallback font faces, the cheaper drawn scrollbars, the start-up changes and closed surfaces left out of the page load (`TODO.md`, parts 2, 3, 5, 7 and 8) in place. They were taken at the end of a long session, on a machine that was by then running slower than when the tables before them were taken: the last commit, run again in this session for finding 9, blocked for 144 and 152 ms on forms, where its own table had 105. So a figure here is not to be set beside one from an earlier copy of this file. Findings 9, 10 and 12 give comparisons run alternately in one session. Two tables use the full `design_language.js` instead, because they need its names: script start-up and coverage. The table of sources against minified files is from the first pass, with the icon font. The comparison against other frameworks was measured after the icon font went and before the fallback faces, the scrollbar change and everything since. The size table is current, so it includes the 0.6 KB the faces add to the minified stylesheet after gzip, and the comparison does not.

### What the numbers show

1. **The kit loads faster than the JavaScript component frameworks on every measure.** For the same screen on Fast 4G with a 4× slower CPU, main content appears at 708 ms with the full files, against 920 ms for MUI + React and 1152 ms for Vuetify + Vue. It runs 68 ms of script where they run 240 and 249 ms, and holds 1.7 MB of JavaScript heap where they hold 4.7 and 6.5 MB. Interactions paint in 32–48 ms, against 48–96 ms for MUI and 48–72 ms for Vuetify.
2. **With the full files, it is heavier and slower than Bootstrap and Materialize.** The same screen costs 237 KB over the wire with the kit, 201 KB with Bootstrap, 181 KB with Materialize, and 221 KB with MUI. On Slow 4G main content appears at 2.28 s, against 1.74 s for Bootstrap and 1.56 s for Materialize.
3. **With the minified files it is the lightest of the five, and level with Bootstrap.** `design_language.min.js` is 110 KB against 305 KB and `design_language.min.css` is 174 KB against 319 KB. Gzipped, the two together are 60 KB against 155 KB. The same screen is then 142 KB over the wire, against 181 KB for Materialize, 201 KB for Bootstrap and 221 KB for MUI. It shows its main content level with Bootstrap on Fast 4G (628 ms against 636 ms) and on Slow 4G (1.73 s against 1.74 s). Materialize stays ahead on both (588 ms and 1.56 s). Each of the sixteen showcase pages is 94 KB lighter with the minified files and shows its main content 60 to 128 ms sooner on Fast 4G; script time and blocking time do not move, since the browser runs the same code either way. So the README's "loads lighter than using an existing UI framework" holds by weight against everything measured, as long as the minified files are the ones linked, and by speed against everything except Materialize. The minified files were checked against the full ones in a browser, on every showcase page: see `tests/minify/verify.mjs`.
4. **The icon font was a third of the page weight and the last thing to arrive. It is gone.** The comparison screen sent 192 KB of fonts out of 347 KB, and 125 KB of that was the icon font, more than the stylesheet or the script. A font is only found once the stylesheet has been parsed, so on Slow 4G every icon was blank until 3.3 s with the minified files. Icons are now symbols in a 13.5 KB SVG sprite, and the same screen sends 110 KB less. The old page and the new one were loaded in turn, twice each (`node tests/perf/bench.mjs compare --candidates wavefront,wavefront-min`, on the commit before the change and on the one that made it). On Slow 4G with the minified files the sprite is in at 1.4 s, ahead of the first paint; the last font lands at 2.77 s where it landed at 3.35 s, and the page has finished loading 0.64 s sooner. On Fast 4G the last font lands 80 ms sooner. Style and layout take about 20 ms less at 4× slowdown (190–204 ms against 214–230 ms). What it costs is the first paint on Slow 4G, which comes about 90 ms later (1.76 s against 1.66 s): the sprite is fetched alongside the stylesheet and shares the connection with it, where the icon font waited for the stylesheet to finish. On Fast 4G and on a desktop the first paint moves by 10 ms or less. The longest task at 4× slowdown is also about 5 ms longer (56–65 ms against 51–56 ms), which puts it past 50 ms on every run and is why the tables now show a few milliseconds of blocking time for the kit where they showed none. The two text fonts are what arrives last now: 67 KB, still found only once the stylesheet has been parsed. On the showcase pages the fonts now land at 3.0–3.3 s on Slow 4G, 4.6–4.8 s when the connection stalls and 10.0–10.5 s on 3G, where they landed at 4.1 s, 5.3 s and 14 s with the icon font and the full files.
5. **Content moved when the fonts arrived. It now stays put, or close to it.** The forms page had a layout shift of 0.14 on every throttled profile, over the 0.1 that counts as good. No component was at fault: its first paragraph took three lines in the fallback face and four in Roboto, which pushed everything under it down a line, and Chrome counts a word that jumps from the end of one line to the start of the next as having crossed the whole width. A second page went over the limit at a width the benchmark does not have: surfaces, 0.12 at 768 px. Three changes deal with it. Each web font now has a fallback face sized to match it. Text widths are in `em` rather than `ch`, because a box measured in `ch` is a different width in the fallback face (this was surfaces). And the forms paragraph is a few words shorter: it overflowed its first line by a few pixels, and the matched fallback alone left it at 0.136. On forms it is now 0.001 or less. The figures for all pages are below.
6. **A stored theme choice was applied after first paint on a first visit. A few lines in the page's `<head>` fix it.** The script is deferred, and it is the script that reads the stored theme, so a cold load painted in the system theme and switched up to 200 ms later. A repeat visit, with the script cached, applied it in time. The showcase pages now set the theme from an inline script above the stylesheet (`README.md`, "Theme"). A page without it behaves as before.
7. **What the script does at start-up is small, and the page's first layout is no longer done inside it.** At 4× slowdown the behaviors take 10–23 ms on fourteen of the pages and 37 and 45 ms on forms and interactions. Laying out what they wrote takes 3–16 ms (36 and 47 on those two), and the measuring they leave for the end takes 7–18 ms. The script used to take 181–321 ms from its first line to the end of `UI.init()` on twelve of the pages, because the first thing it measured had the page's first style and layout pass done there and then, 129–288 ms of it. Start-up is now two tasks (`TODO.md`, part 8): every behavior runs in the script's own, and what they left to be measured is read in the next. Where the page has not been laid out by the time the script runs, the browser now does that between the two, and the two tasks together take 34–97 ms on every page. The first of them is not all script. When the parser finishes, in the same task as a deferred script, Chrome styles and lays out what the behaviors wrote, which is why splitting start-up took only 8–18 ms of blocking time off the busiest pages. Forms and interactions used to spend 69–85 ms in their behaviors and another 57–65 ms laying the page out again between one behavior and the next. Two earlier changes took that away (`TODO.md`, part 7). Measurements at start-up are queued and read together, so the script asks for under 20 style and layout passes during a load, where it asked for about 90 on forms and 150 on interactions. And a picker's panel is built when its popover is first opened; the panels were a third of each of those two pages. The scrollbar behavior used to be a flat 22–25 ms on every page, because it read the selectors of all 1500 rules out of the stylesheet. It now asks each element instead, inside the measuring queue, and leaves what is inside a closed drawer, menu or list popup until it opens.
8. **Style and layout cost more than Bootstrap's, and most of it is text, not selectors.** For the same screen, style and layout take 193 ms with the kit and 132 ms with Bootstrap (Fast 4G, 4× CPU), and 190 ms with the minified stylesheet. A trace of a showcase page's load (`tests/perf/profile-style.mjs`, desktop viewport, 4× CPU) puts style recalculation at 31–162 ms and layout at 220–550 ms. Matching selectors is a small part of the style time: 7–34 ms even with Chrome's selector statistics slowing it down, and no selector stands out. Layout is mostly shaping text. The first use of each font face is expensive, in shaping and in loading the file (80–90 ms of `index`'s first 125–175 ms layout), and when the web fonts land every line is shaped again: 76 ms on `index`, about 200 ms on `interactions`. The fallback faces add nothing measurable; without web fonts, layout on `interactions` took 326 ms instead of 523. These traces were taken before picker panels were deferred (finding 7); forms and interactions have a third fewer elements to lay out now. `TODO.md`, part 6, has the details.
9. **Busy pages block the main thread on a slow phone, and less than they did.** Blocking time on Fast 4G is 116–144 ms on forms, patterns and interactions, and 6–90 ms on the other thirteen pages. Two rounds of changes brought it down. Each was timed against the version before it, the two run alternately in one session (two rounds, median of 7 each). Measuring at start-up in one pass, and picker panels built on first open (finding 7), took forms from 256 and 234 ms to 149 and 139, interactions from 306 and 330 to 186 and 175, and patterns from 164 and 162 to 149 and 145. Closed surfaces left out of the page load, and start-up in two tasks (finding 12), then took forms from 144 and 152 ms to 114 and 108, interactions from 188 and 172 to 152 and 143, patterns from 158 and 146 to 131 and 120, and index from 22 and 25 to 5 and 3. First paint stayed within 20 ms on those four both times. The machine was not the same speed from one session to the next, so set each pair beside its own before, and not beside the table or the other round. What the first round costs is the first opening of a picker, which now builds its panel: at 4× slowdown that click paints at 64 ms where it painted at 48 for a date picker, and at 40 where it painted at 24 for a time picker. Later openings are as they were. Most of what is left is the fonts. Each web font that lands has the whole page laid out again, and on the busy pages that is the longest task after the first paint: 160 ms on interactions and 140 on forms in a traced load, where the script's own longest task is now about 100 and 95 ms.
10. **The drawn scrollbars are cheap while scrolling, and now cheap after interactions too.** Scrolling costs 1.0–1.2 ms of script a frame with them and 0.3–0.4 ms without, with no slow frames either way. (The table before this one had 0.8–0.9 with them. Run alternately with the version before finding 12, six rounds over four pages, the two are level at 1.0–1.1 ms, and the figure without them moves between 0.3 and 0.6 from one run to the next.) Toggling the theme ran 43–73 ms of script with them, because every color transition on the page was followed as if it could move a bar; it now runs 2–7 ms, the same as without them. Opening the drawer ran 49–90 ms, redrawing every bar on the page for a full second; it now redraws only the drawer's, until its slide ends, and runs 22–26 ms against 7–9 ms without. Either way the work lands after the frame is painted, so the response was never slower.
11. **A page uses a small part of what it downloads.** On load, a showcase page matches 7–24% of the stylesheet's rules and executes 30–46% of the script. There is currently no way to load less than all of it.
12. **Hidden was not free. What is inside a closed drawer, menu or list popup is now left out of the page load.** These surfaces are hidden with `visibility`, which keeps every box, so the browser styled and laid out their contents at the first layout, again each time a web font landed, and again on every change of theme. On the six pages looked at, 11–25% of the elements were inside something closed, and the navigation drawer, which every page has, cost 10–30 ms of layout over a load at 4× slowdown. `content-visibility: hidden` on the closed state has the browser skip the contents (`TODO.md`, part 8). The script then has each one laid out ahead of time, once the page has loaded, its fonts are in and the browser reports itself idle, so that the first opening does not pay for it instead: the navigation drawer's first opening paints at 40–48 ms on index, where it painted at 40, and inside the spread of the runs on forms, interactions and patterns (six rounds, run alternately). Without that step it painted at 64 ms on index. Timed together with start-up in two tasks, against the version before both, the two run alternately (Fast 4G, 4× CPU, two rounds, median of 7): blocking time on a first visit as in finding 9, with navigation from 62 and 55 ms to 45 and 43 and buttons from 57 and 60 to 47 and 50. On a repeat visit, index went from 31 and 32 ms to 15 and 14, interactions from 222 and 216 to 187 and 204, navigation from 66 and 71 to 54 and 54. The navigation page, which has two drawers and three menus in its markup, paints 55–60 ms sooner (752 and 752 → 696 and 692 ms). Toggling the theme has less to restyle on a page with closed menus and list popups: 271 → 222 ms of style on interactions. One thing lays out differently. A closed menu or list popup no longer adds its height to what the box around it can scroll, which on buttons, at a phone's width, takes away a scrollbar gutter that led to nothing. Firefox and Safari have not been looked at, and this change needs it more than most.
13. **An audit run against a server that does not compress measures the server.** Lighthouse's mobile run gave the home page 85 for performance, with a first paint at 3.2 s and no blocking time, against a development server that sends each file as it is on disk. With the benchmark's Slow 4G, which is the connection Lighthouse simulates, index paints at 3.24 s when nothing is compressed and at 1.75 s with gzip (median of 5), and sends 440 KB where it sends 178 KB. The first paint waits for the whole stylesheet: 175 KB as it is, 28.5 KB gzipped. `node tests/perf/bench.mjs serve` serves the pages compressed, for taking the report again.

### Fonts: layout shift and preloading

Chrome on Windows, 2026-11-30.

**Layout shift when the fonts are late.** `node tests/fonts/shift.mjs` holds the fonts back until a page has been drawn, lets them through, and reads Chrome's layout shift score. All sixteen showcase pages at 360, 375, 390, 412, 430, 768 and 1350 px, 112 in all. "Before" is the same script run on the pages as they were (`--root`).

| | Pages that move (0.001 or more) | Over 0.1 | Worst | Sum of all 112 |
| --- | ---: | ---: | ---: | ---: |
| Before | 38 | 2 | 0.137 | 0.723 |
| Now | 13 | 0 | 0.030 | 0.146 |

What is left is mostly single lines that wrap differently. Two fonts matched in width over a lot of text still differ letter by letter, so a line that only just fits in one may not in the other. The fallback faces are fonts installed on the machine, so these figures say nothing about macOS or Linux, and Android has none of the fonts named.

**Preloading the fonts** brings them in sooner and pushes the first paint back, so the showcase pages do not do it. `node tests/perf/bench.mjs load --pages index,forms,interactions --profiles desktop,fast4g,slow4g`, with and without `--preload`, minified files, median of 5. Each cell is without → with. The raw numbers are in `tests/perf/results/load-fonts-no-preload.json` and `load-fonts-preload.json`.

| Profile | Page | FCP | Fonts in | Warm FCP | CLS |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | index | 68 → 100 | 86 → 77 | 76 → 92 | 0.005 → 0.000 |
| Desktop | forms | 120 → 184 | 179 → 161 | 156 → 148 | 0.000 → 0.000 |
| Desktop | interactions | 140 → 184 | 179 → 158 | 136 → 172 | 0.001 → 0.000 |
| Fast 4G, 4× CPU | index | 624 → 868 | 988 → 854 | 312 → 408 | 0.000 → 0.000 |
| Fast 4G, 4× CPU | forms | 728 → 1180 | 1248 → 1166 | 364 → 540 | 0.001 → 0.000 |
| Fast 4G, 4× CPU | interactions | 832 → 1308 | 1424 → 1336 | 384 → 592 | 0.000 → 0.000 |
| Slow 4G, 4× CPU | index | 1748 → 2196 | 2965 → 2372 | 312 → 404 | 0.000 → 0.000 |
| Slow 4G, 4× CPU | forms | 1868 → 2320 | 3211 → 2453 | 368 → 532 | 0.001 → 0.001 |
| Slow 4G, 4× CPU | interactions | 1956 → 2404 | 3377 → 2577 | 392 → 600 | 0.000 → 0.000 |

On Slow 4G the first paint comes about 450 ms later and the fonts 590–800 ms sooner. On Fast 4G it comes 240–480 ms later for fonts only 80–130 ms sooner. There is almost no layout shift left for the tags to remove. Blocking time falls with them on Fast 4G, but that is not a saving: it only counts what happens after first paint, and the work has moved ahead of it.

Why it costs what it does, from one-off variants of these pages that are not in the repository, timed before the `ch` widths were changed:

- On Slow 4G it is the connection. About 100 KB of fonts share it with the stylesheet, which the first paint waits for. The delay stayed about the same (420–450 ms) with the tags at the end of `<body>` and with the script taken out.
- On Fast 4G most of it is not the download. A visit with everything cached is also later (the warm column). In a trace of a page with the tags in `<head>`, Chrome drew nothing until the deferred script had run, where without them it drew first. Taking the script out removed most of the delay on `index` (250 ms down to 40) and about half on `interactions` (550 ms down to 260).
- Tags at the end of `<body>` cut the Fast 4G delay to 60–90 ms, but the page was then drawn before the fonts were in, so text changed face again, which is what the tags were there to prevent.
- Preloading only Roboto and Sora cost as much as all three on Fast 4G, and about two thirds as much on Slow 4G (300 ms against 440 on `index`). `fetchpriority="low"` made no difference.

All of this is over HTTP/1.1. A host that speaks HTTP/2 or HTTP/3 and sends the stylesheet first might not pay the Slow 4G cost. That has not been measured, and Chrome's network throttling would not show it.

**Static instances in place of the variable fonts** (2026-12-03, part 9 of `TODO.md`). The first time a font instance (a family at one weight, size and style) draws a glyph, Chrome on Windows spends about 35 µs on it, 40–50 µs for a variable font, and nothing after. A page uses 12 to 28 instances, so that is most of the first layout and of the task that runs when a web font lands. One file per weight takes a fifth to a quarter off. `node tests/perf/bench.mjs load --pages index,forms,interactions,navigation --profiles fast4g --runs 7`, the last commit against the change, alternately, two rounds; each cell is before → after, round one and round two.

| Page | Cold layout ms | Cold TBT | Warm layout ms | Warm TBT | Cold fonts in | Requests | KB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| index | 201, 199 → 177, 172 | 1, 0 → 0, 0 | 202, 194 → 93, 88 | 10, 6 → 0, 0 | 947, 957 → 1171, 1154 | 7 → 10 | 179 → 185 |
| forms | 382, 384 → 452, 351 | 89, 85 → 103, 54 | 303, 293 → 304, 244 | 129, 81 → 131, 52 | 1162, 1172 → 1235, 1149 | 7 → 10 | 187 → 203 |
| interactions | 520, 406 → 475, 374 | 171, 116 → 155, 93 | 476, 384 → 368, 310 | 223, 185 → 60, 143 | 1414, 1276 → 1391, 1271 | 7 → 11 | 194 → 222 |
| navigation | 297, 295 → 260, 259 | 37, 35 → 15, 10 | 304, 283 → 249, 249 | 51, 44 → 0, 0 | 1098, 1066 → 1029, 1025 | 7 → 9 | 182 → 176 |

"Fonts in" on `index` reads later because a weight used only inside the closed drawer is now a file of its own, fetched when the idle-time layout reaches it; the fonts of the visible text landed when they did before. First paint is within 20 ms either way except one `forms` round (728 → 784; the other 732 → 720).

### Not measured yet

- Firefox and Safari. Nothing here says anything about either.
- The fallback font faces anywhere but Windows.
- A real phone. The mobile rows are a desktop CPU slowed down.
- HTTPS and HTTP/2, and a real network rather than a simulated one.
- Every browser and configuration in the list at the top of this file other than desktop Chromium.

### Tables

<!-- perf:start (generated by tests/perf/report.mjs; edits here are overwritten) -->

Measured 2026-12-01 with Chrome 158.0.8127.37 on AMD Ryzen AI 9 HX 370 w/ Radeon 890M (24 threads), gzip compression, median of 5 runs. Times are milliseconds, sizes are KB (1024 bytes) as sent over the wire. How to reproduce, and what each column means: `tests/perf/README.md`.

### What the kit ships

A page links either the two full files or the two `.min` files, never both.

| File | Raw | gzip | brotli |
| --- | ---: | ---: | ---: |
| `design_language.css` | 331.0 | 77.7 | 61.6 |
| `design_language.min.css` | 175.9 | 28.5 | 23.3 |
| `design_language.js` | 325.4 | 85.9 | 70.6 |
| `design_language.min.js` | 113.4 | 33.0 | 28.5 |
| `assets/fonts/Roboto-400.woff2` | 21.4 | – | – |
| `assets/fonts/Roboto-500.woff2` | 21.6 | – | – |
| `assets/fonts/Roboto-600.woff2` | 21.7 | – | – |
| `assets/fonts/Roboto-700.woff2` | 21.7 | – | – |
| `assets/fonts/Sora-400.woff2` | 14.4 | – | – |
| `assets/fonts/Sora-500.woff2` | 14.7 | – | – |
| `assets/fonts/Sora-600.woff2` | 14.7 | – | – |
| `assets/fonts/Sora-700.woff2` | 14.8 | – | – |
| `assets/fonts/RobotoMono-400.woff2` | 12.4 | – | – |
| `assets/fonts/RobotoMono-500.woff2` | 12.7 | – | – |
| `assets/icons.svg` | 43.2 | 13.5 | 11.6 |

### Against other frameworks: what is sent

The same screen (top bar, drawer, buttons, cards, a form, tabs, a table, a dialog, a toast) built with each, set up as its own documentation says to. Cold cache. "Other" is what is neither the page, a stylesheet, a script nor a font: for the kit, its icon sprite.

| Candidate | Requests | Total | CSS | JS | Fonts | Other | Uncompressed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 6 | 237.3 | 74.8 | 79.9 | 66.8 | 13.5 | 736.3 |
| Wavefront, minified | 6 | 142.1 | 27.7 | 31.9 | 66.8 | 13.5 | 397.4 |
| Bootstrap 5.3.9 | 5 | 200.8 | 43.6 | 23.4 | 130.9 | 0.0 | 532.0 |
| Materialize 2.4.0 | 4 | 181.0 | 19.9 | 33.1 | 125.3 | 0.0 | 391.7 |
| MUI 9.6.0 + React 19.3.1 | 5 | 220.6 | 21.1 | 156.2 | 43.1 | 0.0 | 600.3 |
| Vuetify 4.3.5 + Vue 3.5.46 | 7 | 710.6 | 121.2 | 130.6 | 458.5 | 0.0 | 1560.2 |

### Against other frameworks: Desktop, unthrottled

| Candidate | FCP | LCP | Fonts in | TBT | Longest task | Script | Style+layout | CLS | Heap MB | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 60 | 60 | 85 | 0 | 0 | 14 | 38 | 0.000 | 1.6 | 72 |
| Wavefront, minified | 64 | 64 | 77 | 0 | 0 | 13 | 37 | 0.000 | 1.6 | 68 |
| Bootstrap 5.3.9 | 68 | 68 | 61 | 0 | 0 | 5 | 27 | 0.000 | 1.5 | 68 |
| Materialize 2.4.0 | 64 | 64 | 57 | 0 | 0 | 5 | 29 | 0.043 | 1.5 | 64 |
| MUI 9.6.0 + React 19.3.1 | 104 | 104 | 104 | 0 | 0 | 46 | 30 | 0.000 | 4.7 | 108 |
| Vuetify 4.3.5 + Vue 3.5.46 | 136 | 136 | 147 | 0 | 83 | 52 | 44 | 0.000 | 6.5 | 140 |

### Against other frameworks: Mobile, Fast 4G, 4x CPU

| Candidate | FCP | LCP | Fonts in | TBT | Longest task | Script | Style+layout | CLS | Heap MB | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 708 | 708 | 1025 | 11 | 58 | 68 | 193 | 0.000 | 1.7 | 280 |
| Wavefront, minified | 628 | 628 | 927 | 8 | 57 | 61 | 190 | 0.000 | 1.7 | 268 |
| Bootstrap 5.3.9 | 636 | 636 | 974 | 0 | 0 | 22 | 132 | 0.000 | 1.5 | 252 |
| Materialize 2.4.0 | 588 | 588 | 904 | 0 | 0 | 21 | 133 | 0.000 | 1.5 | 216 |
| MUI 9.6.0 + React 19.3.1 | 920 | 920 | 1175 | 0 | 277 | 240 | 156 | 0.188 | 4.7 | 424 |
| Vuetify 4.3.5 + Vue 3.5.46 | 1152 | 1152 | 1786 | 0 | 396 | 249 | 215 | 0.000 | 6.5 | 608 |

### Against other frameworks: Mobile, Slow 4G, 4x CPU

| Candidate | FCP | LCP | Fonts in | TBT | Longest task | Script | Style+layout | CLS | Heap MB | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 2280 | 2280 | 3294 | 10 | 57 | 67 | 195 | 0.000 | 1.7 | 288 |
| Wavefront, minified | 1732 | 1732 | 2758 | 6 | 56 | 65 | 193 | 0.000 | 1.7 | 284 |
| Bootstrap 5.3.9 | 1744 | 1744 | 3103 | 0 | 0 | 21 | 131 | 0.000 | 1.5 | 256 |
| Materialize 2.4.0 | 1560 | 1560 | 2857 | 0 | 0 | 21 | 134 | 0.177 | 1.5 | 220 |
| MUI 9.6.0 + React 19.3.1 | 2552 | 2552 | 3381 | 0 | 271 | 236 | 161 | 0.188 | 4.6 | 428 |
| Vuetify 4.3.5 + Vue 3.5.46 | 3084 | 3084 | 6274 | 0 | 400 | 252 | 222 | 0.000 | 6.5 | 612 |

### Against other frameworks: interactions (Desktop viewport, 4x CPU)

Click to the next painted frame.

| Candidate | Open dialog | Close dialog (Escape) | Open drawer |
| --- | ---: | ---: | ---: |
| Wavefront | 40 | 32 | 32 |
| Wavefront, minified | 48 | 32 | 32 |
| Bootstrap 5.3.9 | 32 | 16 | 24 |
| Materialize 2.4.0 | 32 | 16 | 24 |
| MUI 9.6.0 + React 19.3.1 | 96 | 48 | 80 |
| Vuetify 4.3.5 + Vue 3.5.46 | 72 | 64 | 48 |

### Showcase pages: Desktop, unthrottled

| Page | Transfer | FCP | LCP | Fonts in | Load | TBT | Longest task | CLS | Warm LCP | Warm TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 215.3 | 88 | 88 | 112 | 112 | 0 | 0 | 0.000 | 116 | 0 |
| buttons | 211.3 | 84 | 84 | 89 | 89 | 0 | 0 | 0.000 | 104 | 0 |
| content | 211.4 | 100 | 100 | 116 | 116 | 0 | 0 | 0.000 | 100 | 0 |
| data | 216.1 | 96 | 96 | 114 | 114 | 0 | 0 | 0.000 | 116 | 0 |
| feedback | 198.3 | 76 | 76 | 82 | 82 | 0 | 0 | 0.000 | 92 | 0 |
| forms | 202.5 | 112 | 112 | 113 | 118 | 0 | 0 | 0.000 | 112 | 0 |
| foundations | 214.5 | 104 | 104 | 103 | 102 | 0 | 0 | 0.000 | 100 | 0 |
| index | 185.2 | 60 | 60 | 66 | 66 | 0 | 0 | 0.005 | 76 | 0 |
| interactions | 222.0 | 96 | 96 | 132 | 130 | 0 | 0 | 0.001 | 128 | 0 |
| layout | 189.0 | 88 | 88 | 88 | 87 | 0 | 0 | 0.000 | 92 | 0 |
| marketing | 191.7 | 104 | 104 | 100 | 96 | 0 | 0 | 0.000 | 112 | 0 |
| media | 211.2 | 104 | 104 | 94 | 92 | 0 | 0 | 0.000 | 104 | 0 |
| navigation | 175.6 | 84 | 84 | 85 | 84 | 0 | 0 | 0.000 | 92 | 0 |
| patterns | 219.9 | 112 | 112 | 129 | 127 | 0 | 64 | 0.000 | 128 | 0 |
| selection | 188.8 | 72 | 72 | 75 | 75 | 0 | 0 | 0.000 | 88 | 0 |
| surfaces | 190.0 | 84 | 84 | 86 | 70 | 0 | 0 | 0.000 | 96 | 0 |

### Showcase pages: Mobile, Fast 4G, 4x CPU

| Page | Transfer | FCP | LCP | Fonts in | Load | TBT | Longest task | CLS | Warm LCP | Warm TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 215.3 | 748 | 748 | 1213 | 1193 | 37 | 87 | 0.000 | 496 | 0 |
| buttons | 211.3 | 704 | 704 | 1162 | 1148 | 0 | 0 | 0.000 | 280 | 0 |
| content | 211.4 | 784 | 784 | 1236 | 1226 | 0 | 0 | 0.000 | 352 | 0 |
| data | 216.1 | 748 | 748 | 1205 | 1186 | 51 | 101 | 0.000 | 504 | 0 |
| feedback | 198.3 | 656 | 656 | 1022 | 946 | 1 | 51 | 0.000 | 372 | 0 |
| forms | 202.5 | 704 | 704 | 1130 | 1014 | 52 | 140 | 0.001 | 344 | 47 |
| foundations | 214.5 | 732 | 732 | 1195 | 1172 | 0 | 0 | 0.000 | 288 | 0 |
| index | 185.2 | 616 | 616 | 1161 | 893 | 0 | 0 | 0.000 | 204 | 0 |
| interactions | 222.0 | 796 | 796 | 1259 | 1224 | 84 | 109 | 0.000 | 364 | 138 |
| layout | 189.0 | 700 | 700 | 1040 | 975 | 13 | 63 | 0.000 | 388 | 0 |
| marketing | 191.7 | 716 | 716 | 1109 | 1022 | 21 | 71 | 0.000 | 268 | 0 |
| media | 211.2 | 704 | 704 | 1145 | 1135 | 8 | 58 | 0.000 | 288 | 0 |
| navigation | 175.6 | 656 | 656 | 1005 | 930 | 9 | 59 | 0.000 | 368 | 0 |
| patterns | 219.9 | 800 | 800 | 1277 | 1250 | 80 | 130 | 0.000 | 404 | 119 |
| selection | 188.8 | 644 | 644 | 998 | 936 | 2 | 52 | 0.000 | 220 | 0 |
| surfaces | 175.3 | 700 | 700 | 1018 | 977 | 2 | 52 | 0.000 | 392 | 0 |

### Showcase pages: slow and unstable networks

| Conditions | Page | FCP | LCP | Fonts in | Load | TBT | CLS | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile, Slow 4G, 4x CPU | index | 1736 | 1736 | 3559 | 2801 | 0 | 0.000 | 212 |
| Mobile, Slow 4G, 4x CPU | forms | 1856 | 1856 | 3204 | 3166 | 49 | 0.001 | 344 |
| Mobile, Slow 4G, 4x CPU | interactions | 1904 | 1904 | 3589 | 3560 | 70 | 0.000 | 364 |
| Mobile, 3G, 6x CPU | index | 5768 | 5768 | 12094 | 9557 | 0 | 0.000 | 304 |
| Mobile, 3G, 6x CPU | forms | 5980 | 5980 | 10517 | 10410 | 159 | 0.001 | 328 |
| Mobile, 3G, 6x CPU | interactions | 6084 | 6084 | 11968 | 11914 | 195 | 0.000 | 432 |
| Mobile, Slow 4G + stalls, 4x CPU | index | 1668 | 1668 | 5308 | 4512 | 0 | 0.000 | 212 |
| Mobile, Slow 4G + stalls, 4x CPU | forms | 1772 | 1772 | 4710 | 4680 | 59 | 0.001 | 352 |
| Mobile, Slow 4G + stalls, 4x CPU | interactions | 1852 | 1852 | 4819 | 4769 | 73 | 0.000 | 348 |

### Showcase pages, sources against minified files: Mobile, Fast 4G, 4x CPU

"min" is the same page linking `design_language.min.css` and `design_language.min.js`.

| Page | Transfer | Transfer, min | FCP | FCP, min | LCP | LCP, min | TBT | TBT, min | Script | Script, min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 389.6 | 295.5 | 860 | 756 | 860 | 756 | 127 | 113 | 81 | 75 |
| buttons | 385.6 | 291.5 | 820 | 736 | 820 | 736 | 63 | 66 | 66 | 65 |
| content | 385.7 | 291.6 | 904 | 812 | 904 | 812 | 97 | 79 | 62 | 63 |
| data | 388.7 | 294.6 | 896 | 772 | 896 | 772 | 120 | 112 | 80 | 75 |
| feedback | 385.6 | 291.5 | 784 | 676 | 784 | 676 | 54 | 48 | 69 | 69 |
| forms | 389.8 | 295.7 | 828 | 728 | 828 | 728 | 223 | 207 | 101 | 96 |
| foundations | 386.7 | 292.7 | 892 | 764 | 892 | 764 | 89 | 69 | 61 | 60 |
| index | 381.4 | 287.3 | 720 | 628 | 720 | 628 | 51 | 43 | 62 | 61 |
| interactions | 396.2 | 302.2 | 916 | 820 | 916 | 820 | 287 | 265 | 117 | 114 |
| layout | 385.3 | 291.2 | 788 | 704 | 788 | 704 | 55 | 53 | 65 | 65 |
| marketing | 386.2 | 292.2 | 852 | 748 | 852 | 748 | 62 | 71 | 62 | 62 |
| media | 385.5 | 291.4 | 816 | 708 | 816 | 708 | 60 | 49 | 67 | 65 |
| navigation | 384.9 | 290.8 | 824 | 764 | 824 | 764 | 67 | 71 | 70 | 65 |
| patterns | 392.4 | 298.4 | 924 | 812 | 924 | 812 | 204 | 182 | 89 | 90 |
| selection | 383.5 | 289.4 | 760 | 656 | 760 | 656 | 37 | 32 | 60 | 58 |
| surfaces | 384.6 | 290.5 | 812 | 688 | 812 | 688 | 56 | 51 | 63 | 61 |

### Scrolling (Desktop viewport, 4x CPU)

The page scrolled top to bottom, one step per frame. "Drawn scrollbars off" is the same page with `data-scrollbar="off"` on `<html>`.

| Page | Variant | Scrollbars | Frame median | Frame p95 | Frames over 25 ms (of 180) | Script per frame | Style+layout per frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| index | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 1.07 | 0.50 |
| forms | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 1.04 | 0.55 |
| interactions | drawn scrollbars on | 2 | 8.4 | 8.5 | 0 | 1.04 | 0.64 |
| patterns | drawn scrollbars on | 4 | 8.4 | 16.8 | 1 | 1.20 | 1.01 |
| index | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.27 | 0.05 |
| forms | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.34 | 0.21 |
| interactions | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.34 | 0.23 |
| patterns | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.39 | 0.54 |

### Interactions on showcase pages (Desktop viewport, 4x CPU)

| Page | Variant | Interaction | To next paint | Script | Style |
| --- | ---: | ---: | ---: | ---: | ---: |
| index | drawn scrollbars on | Toggle theme | 40 | 6 | 113 |
| index | drawn scrollbars on | Toggle theme back | 24 | 2 | 114 |
| index | drawn scrollbars on | Open drawer | 48 | 22 | 46 |
| forms | drawn scrollbars on | Toggle theme | 104 | 5 | 213 |
| forms | drawn scrollbars on | Toggle theme back | 64 | 2 | 179 |
| forms | drawn scrollbars on | Open drawer | 80 | 22 | 65 |
| interactions | drawn scrollbars on | Toggle theme | 104 | 7 | 248 |
| interactions | drawn scrollbars on | Toggle theme back | 96 | 4 | 238 |
| interactions | drawn scrollbars on | Open drawer | 112 | 26 | 86 |
| patterns | drawn scrollbars on | Toggle theme | 112 | 6 | 250 |
| patterns | drawn scrollbars on | Toggle theme back | 88 | 3 | 226 |
| patterns | drawn scrollbars on | Open drawer | 104 | 24 | 92 |
| index | drawn scrollbars off | Toggle theme | 40 | 5 | 107 |
| index | drawn scrollbars off | Toggle theme back | 32 | 2 | 123 |
| index | drawn scrollbars off | Open drawer | 40 | 9 | 37 |
| forms | drawn scrollbars off | Toggle theme | 104 | 5 | 203 |
| forms | drawn scrollbars off | Toggle theme back | 72 | 2 | 210 |
| forms | drawn scrollbars off | Open drawer | 88 | 8 | 67 |
| interactions | drawn scrollbars off | Toggle theme | 128 | 5 | 267 |
| interactions | drawn scrollbars off | Toggle theme back | 96 | 2 | 219 |
| interactions | drawn scrollbars off | Open drawer | 104 | 8 | 77 |
| patterns | drawn scrollbars off | Toggle theme | 112 | 5 | 240 |
| patterns | drawn scrollbars off | Toggle theme back | 88 | 3 | 237 |
| patterns | drawn scrollbars off | Open drawer | 96 | 7 | 90 |

### Script start-up (Desktop viewport, 4x CPU)

"Script run" is the script's start-up as it ships, which is two tasks added together: the top of `design_language.js` to its last line, by which every behavior has run, and then the reading of what they left to be measured. The other columns are from loads where that reading is done on the spot, so that each part is charged for its own work. "First layout" is the page's first style and layout pass, which the script forces by reading geometry. "Layout of what behaviors wrote" is laying out the markup and attributes the behaviors add. "Measuring" is the queue of measurements they leave for the end: its reads, its writes, a layout between its stages, and the scrollbars' search for scrollers. "Behaviors" is what is left when each behavior is charged only for its own work.

| Page | DOM nodes | Script run | First layout | Layout of what behaviors wrote | Measuring | Behaviors | Slowest behaviors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 782 | 50 | 275 | 16 | 12 | 18 | siteNav 5, datepicker 4, popover 1, picker 1 |
| buttons | 533 | 41 | 202 | 6 | 8 | 14 | siteNav 5, toolbar 1, scrollSpy 1, picker 1 |
| content | 425 | 36 | 319 | 4 | 8 | 11 | siteNav 4, scrollSpy 1, picker 1, pager 1 |
| data | 1068 | 97 | 39 | 10 | 14 | 17 | siteNav 4, virtualList 3, scrollSpy 1, radial 1 |
| feedback | 478 | 44 | 181 | 7 | 14 | 12 | siteNav 4, dialog 1, scrollSpy 1, picker 1 |
| forms | 772 | 66 | 67 | 36 | 13 | 37 | picker 9, siteNav 3, fileField 3, datetimepicker 2 |
| foundations | 571 | 35 | 263 | 3 | 8 | 12 | siteNav 5, scrollSpy 1, picker 1, dialog 1 |
| index | 297 | 37 | 134 | 15 | 7 | 15 | siteIndex 5, siteNav 5, picker 1, pager 0 |
| interactions | 1431 | 79 | 150 | 47 | 18 | 45 | picker 8, siteNav 5, datepicker 3, combobox 3 |
| layout | 522 | 36 | 218 | 5 | 9 | 11 | siteNav 5, scrollSpy 1, picker 1, theme 1 |
| marketing | 596 | 38 | 49 | 4 | 9 | 12 | siteNav 5, scrollSpy 1, picker 1, pager 1 |
| media | 448 | 46 | 47 | 7 | 9 | 15 | siteNav 5, lightbox 2, carousel 1, scrollSpy 1 |
| navigation | 605 | 46 | 20 | 10 | 11 | 15 | siteNav 5, tabs 2, menu 1, stepper 1 |
| patterns | 1151 | 53 | 78 | 10 | 14 | 23 | siteNav 4, combobox 3, board 1, popover 1 |
| selection | 445 | 34 | 161 | 4 | 8 | 10 | siteNav 4, scrollSpy 1, picker 1, stickyBar 1 |
| surfaces | 458 | 39 | 19 | 4 | 11 | 10 | siteNav 4, scrollSpy 1, picker 1, theme 1 |

### How much of the kit a page uses on load

Nothing is clicked, so code that only runs on interaction counts as unused.

| Page | JS executed | CSS rules matched |
| --- | ---: | ---: |
| accessibility | 34% of 325.2 KB | 177 of 1500 (12%) |
| buttons | 32% of 325.2 KB | 174 of 1500 (12%) |
| content | 31% of 325.2 KB | 160 of 1500 (11%) |
| data | 33% of 325.2 KB | 268 of 1500 (18%) |
| feedback | 31% of 325.2 KB | 193 of 1500 (13%) |
| forms | 46% of 325.2 KB | 232 of 1500 (15%) |
| foundations | 31% of 325.2 KB | 158 of 1500 (11%) |
| index | 30% of 325.2 KB | 104 of 1500 (7%) |
| interactions | 47% of 325.2 KB | 287 of 1500 (19%) |
| layout | 31% of 325.2 KB | 169 of 1500 (11%) |
| marketing | 31% of 325.2 KB | 209 of 1500 (14%) |
| media | 32% of 325.2 KB | 177 of 1500 (12%) |
| navigation | 32% of 325.2 KB | 206 of 1500 (14%) |
| patterns | 37% of 325.2 KB | 368 of 1500 (25%) |
| selection | 31% of 325.2 KB | 160 of 1500 (11%) |
| surfaces | 31% of 325.2 KB | 191 of 1500 (13%) |

Across all 16 pages together: 59% of the script executed and 1011 of 1500 style rules (67%) matched something.

<!-- perf:end -->

