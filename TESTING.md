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

The showcase-page tables were measured again on 2026-12-01, against the minified files the pages link, with the SVG icon sprite, the fallback font faces, the cheaper drawn scrollbars and the start-up changes (`TODO.md`, parts 2, 3, 5 and 7) in place. Two tables use the full `design_language.js` instead, because they need its names: script start-up and coverage. The table of sources against minified files is from the first pass, with the icon font. The size table and the comparison against other frameworks were measured after the icon font went and before the fallback faces and the scrollbar change: the faces add 0.6 KB to the minified stylesheet after gzip, which the size table includes and the comparison does not.

### What the numbers show

1. **The kit loads faster than the JavaScript component frameworks on every measure.** For the same screen on Fast 4G with a 4× slower CPU, main content appears at 708 ms with the full files, against 920 ms for MUI + React and 1152 ms for Vuetify + Vue. It runs 68 ms of script where they run 240 and 249 ms, and holds 1.7 MB of JavaScript heap where they hold 4.7 and 6.5 MB. Interactions paint in 32–48 ms, against 48–96 ms for MUI and 48–72 ms for Vuetify.
2. **With the full files, it is heavier and slower than Bootstrap and Materialize.** The same screen costs 237 KB over the wire with the kit, 201 KB with Bootstrap, 181 KB with Materialize, and 221 KB with MUI. On Slow 4G main content appears at 2.28 s, against 1.74 s for Bootstrap and 1.56 s for Materialize.
3. **With the minified files it is the lightest of the five, and level with Bootstrap.** `design_language.min.js` is 110 KB against 305 KB and `design_language.min.css` is 174 KB against 319 KB. Gzipped, the two together are 60 KB against 155 KB. The same screen is then 142 KB over the wire, against 181 KB for Materialize, 201 KB for Bootstrap and 221 KB for MUI. It shows its main content level with Bootstrap on Fast 4G (628 ms against 636 ms) and on Slow 4G (1.73 s against 1.74 s). Materialize stays ahead on both (588 ms and 1.56 s). Each of the sixteen showcase pages is 94 KB lighter with the minified files and shows its main content 60 to 128 ms sooner on Fast 4G; script time and blocking time do not move, since the browser runs the same code either way. So the README's "loads lighter than using an existing UI framework" holds by weight against everything measured, as long as the minified files are the ones linked, and by speed against everything except Materialize. The minified files were checked against the full ones in a browser, on every showcase page: see `tests/minify/verify.mjs`.
4. **The icon font was a third of the page weight and the last thing to arrive. It is gone.** The comparison screen sent 192 KB of fonts out of 347 KB, and 125 KB of that was the icon font, more than the stylesheet or the script. A font is only found once the stylesheet has been parsed, so on Slow 4G every icon was blank until 3.3 s with the minified files. Icons are now symbols in a 13.5 KB SVG sprite, and the same screen sends 110 KB less. The old page and the new one were loaded in turn, twice each (`node tests/perf/bench.mjs compare --candidates wavefront,wavefront-min`, on the commit before the change and on the one that made it). On Slow 4G with the minified files the sprite is in at 1.4 s, ahead of the first paint; the last font lands at 2.77 s where it landed at 3.35 s, and the page has finished loading 0.64 s sooner. On Fast 4G the last font lands 80 ms sooner. Style and layout take about 20 ms less at 4× slowdown (190–204 ms against 214–230 ms). What it costs is the first paint on Slow 4G, which comes about 90 ms later (1.76 s against 1.66 s): the sprite is fetched alongside the stylesheet and shares the connection with it, where the icon font waited for the stylesheet to finish. On Fast 4G and on a desktop the first paint moves by 10 ms or less. The longest task at 4× slowdown is also about 5 ms longer (56–65 ms against 51–56 ms), which puts it past 50 ms on every run and is why the tables now show a few milliseconds of blocking time for the kit where they showed none. The two text fonts are what arrives last now: 67 KB, still found only once the stylesheet has been parsed. On the showcase pages the fonts now land at 3.0–3.3 s on Slow 4G, 4.6–4.8 s when the connection stalls and 10.0–10.5 s on 3G, where they landed at 4.1 s, 5.3 s and 14 s with the icon font and the full files.
5. **Content moved when the fonts arrived. It now stays put, or close to it.** The forms page had a layout shift of 0.14 on every throttled profile, over the 0.1 that counts as good. No component was at fault: its first paragraph took three lines in the fallback face and four in Roboto, which pushed everything under it down a line, and Chrome counts a word that jumps from the end of one line to the start of the next as having crossed the whole width. A second page went over the limit at a width the benchmark does not have: surfaces, 0.12 at 768 px. Three changes deal with it. Each web font now has a fallback face sized to match it. Text widths are in `em` rather than `ch`, because a box measured in `ch` is a different width in the fallback face (this was surfaces). And the forms paragraph is a few words shorter: it overflowed its first line by a few pixels, and the matched fallback alone left it at 0.136. On forms it is now 0.001 or less. The figures for all pages are below.
6. **A stored theme choice was applied after first paint on a first visit. A few lines in the page's `<head>` fix it.** The script is deferred, and it is the script that reads the stored theme, so a cold load painted in the system theme and switched up to 200 ms later. A repeat visit, with the script cached, applied it in time. The showcase pages now set the theme from an inline script above the stylesheet (`README.md`, "Theme"). A page without it behaves as before.
7. **Start-up script time is mostly the page's first layout.** On twelve of the pages `design_language.js` takes 181–321 ms from its first line to the end of `UI.init()` at 4× slowdown, and 129–288 ms of that is the page's first style and layout pass, forced when the script first reads geometry. On the four largest (data, forms, interactions, patterns) the browser has usually laid the page out before the deferred script runs, and the script takes 86–111 ms. When it has not, the pass lands in the script and adds 110–160 ms; the interactions row caught that in one of its two sets of loads, which is why its script run is longer than its other columns add up to. What the script does itself is small: 10–20 ms in the behaviors, 5–17 ms laying out what they wrote and 6–12 ms measuring, and on forms and interactions 30–39, 33–42 and 10–16 ms. Those two pages used to spend 69–85 ms in their behaviors and another 57–65 ms laying the page out again between one behavior and the next. Two changes took that away (`TODO.md`, part 7). Measurements at start-up are queued and read together, so the script asks for under 20 style and layout passes during a load, where it asked for about 90 on forms and 150 on interactions. And a picker's panel is built when its popover is first opened; the panels were a third of each of those two pages. The scrollbar behavior used to be a flat 22–25 ms on every page, because it read the selectors of all 1500 rules out of the stylesheet. It now asks each element instead, and does so inside the measuring queue.
8. **Style and layout cost more than Bootstrap's, and most of it is text, not selectors.** For the same screen, style and layout take 193 ms with the kit and 132 ms with Bootstrap (Fast 4G, 4× CPU), and 190 ms with the minified stylesheet. A trace of a showcase page's load (`tests/perf/profile-style.mjs`, desktop viewport, 4× CPU) puts style recalculation at 31–162 ms and layout at 220–550 ms. Matching selectors is a small part of the style time: 7–34 ms even with Chrome's selector statistics slowing it down, and no selector stands out. Layout is mostly shaping text. The first use of each font face is expensive, in shaping and in loading the file (80–90 ms of `index`'s first 125–175 ms layout), and when the web fonts land every line is shaped again: 76 ms on `index`, about 200 ms on `interactions`. The fallback faces add nothing measurable; without web fonts, layout on `interactions` took 326 ms instead of 523. These traces were taken before picker panels were deferred (finding 7); forms and interactions have a third fewer elements to lay out now. `TODO.md`, part 6, has the details.
9. **Busy pages block the main thread on a slow phone. The two busiest do it about 40% less than they did.** Blocking time on Fast 4G is 105–139 ms on forms, patterns and interactions, and 10–87 ms on the other thirteen pages. Forms and interactions were at 207 and 249 ms before the start-up changes in finding 7. Run alternately with the version before them in one session (two rounds, median of 7 each), forms went from 256 and 234 ms to 149 and 139, interactions from 306 and 330 to 186 and 175, and patterns from 164 and 162 to 149 and 145. Index did not move, and first paint stayed within one 8 ms step on all four. The machine was slower that session than when the table was taken, so set each pair beside its own before and not beside the table. What it costs is the first opening of a picker, which now builds its panel: at 4× slowdown that click paints at 64 ms where it painted at 48 for a date picker, and at 40 where it painted at 24 for a time picker. Later openings are as they were.
10. **The drawn scrollbars are cheap while scrolling, and now cheap after interactions too.** Scrolling costs 0.8–0.9 ms of script a frame with them and 0.4 ms without, with no slow frames either way. Toggling the theme ran 43–73 ms of script with them, because every color transition on the page was followed as if it could move a bar; it now runs 1–6 ms, the same as without them. Opening the drawer ran 49–90 ms, redrawing every bar on the page for a full second; it now redraws only the drawer's, until its slide ends, and runs 17–22 ms against 5–6 ms without. Either way the work lands after the frame is painted, so the response was never slower.
11. **A page uses a small part of what it downloads.** On load, a showcase page matches 7–24% of the stylesheet's rules and executes 29–45% of the script. There is currently no way to load less than all of it.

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
| `design_language.css` | 318.8 | 76.0 | 60.5 |
| `design_language.min.css` | 173.5 | 28.3 | 23.2 |
| `design_language.js` | 316.6 | 83.1 | 68.3 |
| `design_language.min.js` | 111.8 | 32.5 | 28.1 |
| `assets/fonts/Roboto.woff2` | 42.1 | – | – |
| `assets/fonts/Sora.woff2` | 24.7 | – | – |
| `assets/fonts/RobotoMono.woff2` | 32.0 | – | – |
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
| accessibility | 186.0 | 92 | 92 | 127 | 118 | 0 | 0 | 0.000 | 100 | 0 |
| buttons | 182.0 | 88 | 88 | 101 | 77 | 0 | 0 | 0.000 | 84 | 0 |
| content | 182.1 | 96 | 96 | 126 | 100 | 0 | 0 | 0.000 | 104 | 0 |
| data | 185.1 | 100 | 100 | 129 | 118 | 0 | 63 | 0.000 | 108 | 0 |
| feedback | 182.0 | 72 | 72 | 94 | 88 | 0 | 0 | 0.000 | 76 | 0 |
| forms | 186.2 | 104 | 104 | 129 | 122 | 0 | 0 | 0.000 | 108 | 0 |
| foundations | 183.2 | 84 | 84 | 116 | 86 | 0 | 0 | 0.000 | 92 | 0 |
| index | 177.9 | 60 | 60 | 80 | 64 | 0 | 0 | 0.005 | 72 | 0 |
| interactions | 192.8 | 120 | 120 | 145 | 108 | 0 | 74 | 0.001 | 112 | 0 |
| layout | 181.7 | 80 | 80 | 102 | 82 | 0 | 0 | 0.000 | 88 | 0 |
| marketing | 182.7 | 84 | 84 | 110 | 82 | 0 | 0 | 0.000 | 92 | 0 |
| media | 181.9 | 96 | 96 | 104 | 100 | 0 | 0 | 0.000 | 88 | 0 |
| navigation | 181.4 | 84 | 84 | 110 | 87 | 0 | 0 | 0.000 | 96 | 0 |
| patterns | 188.9 | 104 | 104 | 145 | 106 | 0 | 0 | 0.000 | 116 | 0 |
| selection | 179.8 | 64 | 64 | 89 | 69 | 0 | 0 | 0.000 | 80 | 0 |
| surfaces | 181.0 | 80 | 80 | 101 | 79 | 0 | 0 | 0.000 | 84 | 0 |

### Showcase pages: Mobile, Fast 4G, 4x CPU

| Page | Transfer | FCP | LCP | Fonts in | Load | TBT | Longest task | CLS | Warm LCP | Warm TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 186.0 | 760 | 760 | 1215 | 1058 | 87 | 127 | 0.000 | 420 | 82 |
| buttons | 182.0 | 684 | 684 | 1121 | 992 | 45 | 95 | 0.000 | 352 | 75 |
| content | 182.1 | 800 | 800 | 1241 | 1096 | 66 | 116 | 0.000 | 428 | 78 |
| data | 185.1 | 772 | 772 | 1230 | 1073 | 75 | 121 | 0.000 | 428 | 92 |
| feedback | 182.0 | 656 | 656 | 1056 | 956 | 28 | 78 | 0.000 | 304 | 39 |
| forms | 186.2 | 720 | 720 | 1163 | 1010 | 105 | 133 | 0.001 | 428 | 105 |
| foundations | 183.2 | 760 | 760 | 1198 | 1059 | 73 | 123 | 0.000 | 388 | 90 |
| index | 177.9 | 632 | 632 | 985 | 928 | 10 | 60 | 0.000 | 276 | 20 |
| interactions | 192.8 | 812 | 812 | 1335 | 1140 | 139 | 144 | 0.000 | 372 | 223 |
| layout | 181.7 | 704 | 704 | 1099 | 989 | 42 | 92 | 0.000 | 328 | 52 |
| marketing | 182.7 | 728 | 728 | 1142 | 1024 | 50 | 100 | 0.000 | 364 | 72 |
| media | 181.9 | 688 | 688 | 1071 | 971 | 35 | 85 | 0.000 | 360 | 53 |
| navigation | 181.4 | 712 | 712 | 1114 | 993 | 44 | 94 | 0.000 | 368 | 52 |
| patterns | 188.9 | 800 | 800 | 1315 | 1110 | 116 | 157 | 0.000 | 384 | 178 |
| selection | 179.8 | 652 | 652 | 1039 | 950 | 27 | 77 | 0.000 | 292 | 38 |
| surfaces | 181.0 | 672 | 672 | 1061 | 963 | 31 | 81 | 0.000 | 328 | 45 |

### Showcase pages: slow and unstable networks

| Conditions | Page | FCP | LCP | Fonts in | Load | TBT | CLS | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile, Slow 4G, 4x CPU | index | 1748 | 1748 | 2955 | 2892 | 6 | 0.000 | 272 |
| Mobile, Slow 4G, 4x CPU | forms | 1848 | 1848 | 3134 | 2990 | 109 | 0.001 | 344 |
| Mobile, Slow 4G, 4x CPU | interactions | 1932 | 1932 | 3269 | 3093 | 137 | 0.000 | 376 |
| Mobile, 3G, 6x CPU | index | 5776 | 5776 | 9961 | 9844 | 73 | 0.000 | 448 |
| Mobile, 3G, 6x CPU | forms | 5948 | 5948 | 10270 | 10025 | 245 | 0.001 | 340 |
| Mobile, 3G, 6x CPU | interactions | 6076 | 6076 | 10438 | 10149 | 306 | 0.000 | 480 |
| Mobile, Slow 4G + stalls, 4x CPU | index | 1680 | 1680 | 4562 | 4539 | 4 | 0.000 | 280 |
| Mobile, Slow 4G + stalls, 4x CPU | forms | 1808 | 1808 | 4691 | 4659 | 102 | 0.001 | 352 |
| Mobile, Slow 4G + stalls, 4x CPU | interactions | 1876 | 1876 | 4767 | 4725 | 140 | 0.000 | 368 |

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
| index | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 0.82 | 0.38 |
| forms | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 0.94 | 0.52 |
| interactions | drawn scrollbars on | 2 | 8.4 | 8.5 | 0 | 0.90 | 0.52 |
| patterns | drawn scrollbars on | 4 | 8.4 | 8.5 | 0 | 0.90 | 0.84 |
| index | drawn scrollbars off | 0 | 8.4 | 8.5 | 1 | 0.39 | 0.06 |
| forms | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.39 | 0.23 |
| interactions | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.37 | 0.22 |
| patterns | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.36 | 0.48 |

### Interactions on showcase pages (Desktop viewport, 4x CPU)

| Page | Variant | Interaction | To next paint | Script | Style |
| --- | ---: | ---: | ---: | ---: | ---: |
| index | drawn scrollbars on | Toggle theme | 48 | 5 | 112 |
| index | drawn scrollbars on | Toggle theme back | 32 | 2 | 109 |
| index | drawn scrollbars on | Open drawer | 40 | 17 | 34 |
| forms | drawn scrollbars on | Toggle theme | 104 | 5 | 208 |
| forms | drawn scrollbars on | Toggle theme back | 56 | 2 | 188 |
| forms | drawn scrollbars on | Open drawer | 64 | 19 | 51 |
| interactions | drawn scrollbars on | Toggle theme | 104 | 5 | 229 |
| interactions | drawn scrollbars on | Toggle theme back | 80 | 3 | 223 |
| interactions | drawn scrollbars on | Open drawer | 72 | 22 | 63 |
| patterns | drawn scrollbars on | Toggle theme | 96 | 5 | 211 |
| patterns | drawn scrollbars on | Toggle theme back | 80 | 2 | 205 |
| patterns | drawn scrollbars on | Open drawer | 88 | 21 | 76 |
| index | drawn scrollbars off | Toggle theme | 32 | 4 | 93 |
| index | drawn scrollbars off | Toggle theme back | 32 | 1 | 108 |
| index | drawn scrollbars off | Open drawer | 32 | 5 | 33 |
| forms | drawn scrollbars off | Toggle theme | 88 | 5 | 196 |
| forms | drawn scrollbars off | Toggle theme back | 56 | 2 | 169 |
| forms | drawn scrollbars off | Open drawer | 56 | 6 | 49 |
| interactions | drawn scrollbars off | Toggle theme | 88 | 5 | 224 |
| interactions | drawn scrollbars off | Toggle theme back | 80 | 2 | 203 |
| interactions | drawn scrollbars off | Open drawer | 72 | 6 | 61 |
| patterns | drawn scrollbars off | Toggle theme | 104 | 5 | 216 |
| patterns | drawn scrollbars off | Toggle theme back | 72 | 2 | 218 |
| patterns | drawn scrollbars off | Open drawer | 80 | 6 | 67 |

### Script start-up (Desktop viewport, 4x CPU)

"Script run" is the top of `design_language.js` to the end of `UI.init()`. "First layout" is the page's first style and layout pass, which the script forces by reading geometry. "Layout of what behaviors wrote" is laying out the markup and attributes the behaviors add. "Measuring" is the queue of measurements they leave for the end: its reads, its writes, a layout between its stages, and the scrollbars' search for scrollers. "Behaviors" is what is left when each behavior is charged only for its own work.

| Page | DOM nodes | Script run | First layout | Layout of what behaviors wrote | Measuring | Behaviors | Slowest behaviors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 782 | 293 | 243 | 17 | 9 | 16 | datepicker 4, siteNav 4, popover 1, picker 1 |
| buttons | 533 | 232 | 183 | 7 | 7 | 12 | siteNav 4, toolbar 1, picker 1, scrollSpy 1 |
| content | 425 | 321 | 288 | 5 | 7 | 10 | siteNav 4, scrollSpy 1, picker 1, pager 1 |
| data | 1068 | 86 | 38 | 11 | 11 | 16 | siteNav 4, virtualList 2, radial 1, scrollSpy 1 |
| feedback | 478 | 197 | 163 | 8 | 11 | 13 | siteNav 4, dialog 1, scrollSpy 1, picker 1 |
| forms | 772 | 111 | 35 | 33 | 10 | 30 | picker 7, siteNav 4, fileField 2, popover 2 |
| foundations | 571 | 273 | 239 | 5 | 6 | 11 | siteNav 4, scrollSpy 1, picker 1, pager 1 |
| index | 297 | 181 | 129 | 14 | 6 | 14 | siteNav 4, siteIndex 4, picker 1, stickyBar 0 |
| interactions | 1431 | 224 | 15 | 42 | 16 | 39 | picker 6, siteNav 4, datepicker 3, combobox 2 |
| layout | 522 | 230 | 196 | 6 | 7 | 11 | siteNav 4, scrollSpy 1, picker 1, pager 1 |
| marketing | 596 | 256 | 232 | 7 | 9 | 11 | siteNav 4, picker 1, scrollSpy 1, pager 1 |
| media | 448 | 223 | 180 | 8 | 7 | 13 | siteNav 4, lightbox 2, carousel 1, picker 1 |
| navigation | 605 | 256 | 212 | 9 | 9 | 12 | siteNav 3, tabs 1, scrollSpy 1, picker 1 |
| patterns | 1151 | 98 | 53 | 10 | 12 | 20 | siteNav 4, combobox 2, datepicker 1, popover 1 |
| selection | 445 | 183 | 153 | 6 | 7 | 11 | siteNav 4, scrollSpy 1, picker 1, pager 1 |
| surfaces | 458 | 232 | 180 | 6 | 10 | 10 | siteNav 4, scrollSpy 1, picker 1, sheet 1 |

### How much of the kit a page uses on load

Nothing is clicked, so code that only runs on interaction counts as unused.

| Page | JS executed | CSS rules matched |
| --- | ---: | ---: |
| accessibility | 33% of 316.4 KB | 175 of 1496 (12%) |
| buttons | 31% of 316.4 KB | 170 of 1496 (11%) |
| content | 29% of 316.4 KB | 158 of 1496 (11%) |
| data | 32% of 316.4 KB | 266 of 1496 (18%) |
| feedback | 30% of 316.4 KB | 191 of 1496 (13%) |
| forms | 45% of 316.4 KB | 228 of 1496 (15%) |
| foundations | 29% of 316.4 KB | 156 of 1496 (10%) |
| index | 29% of 316.4 KB | 102 of 1496 (7%) |
| interactions | 45% of 316.4 KB | 280 of 1496 (19%) |
| layout | 29% of 316.4 KB | 167 of 1496 (11%) |
| marketing | 29% of 316.4 KB | 207 of 1496 (14%) |
| media | 31% of 316.4 KB | 175 of 1496 (12%) |
| navigation | 31% of 316.4 KB | 202 of 1496 (14%) |
| patterns | 36% of 316.4 KB | 363 of 1496 (24%) |
| selection | 30% of 316.4 KB | 158 of 1496 (11%) |
| surfaces | 29% of 316.4 KB | 189 of 1496 (13%) |

Across all 16 pages together: 58% of the script executed and 1004 of 1496 style rules (67%) matched something.

<!-- perf:end -->

