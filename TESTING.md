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

The showcase-page tables were measured again on 2026-12-01, against the minified files the pages link, with the SVG icon sprite, the fallback font faces and the cheaper drawn scrollbars (`TODO.md`, parts 2, 3 and 5) in place. Two tables use the full `design_language.js` instead, because they need its names: script start-up and coverage. The table of sources against minified files is from the first pass, with the icon font. The size table and the comparison against other frameworks were measured after the icon font went and before the fallback faces and the scrollbar change: the faces add 0.6 KB to the minified stylesheet after gzip, which the size table includes and the comparison does not.

### What the numbers show

1. **The kit loads faster than the JavaScript component frameworks on every measure.** For the same screen on Fast 4G with a 4× slower CPU, main content appears at 708 ms with the full files, against 920 ms for MUI + React and 1152 ms for Vuetify + Vue. It runs 68 ms of script where they run 240 and 249 ms, and holds 1.7 MB of JavaScript heap where they hold 4.7 and 6.5 MB. Interactions paint in 32–48 ms, against 48–96 ms for MUI and 48–72 ms for Vuetify.
2. **With the full files, it is heavier and slower than Bootstrap and Materialize.** The same screen costs 237 KB over the wire with the kit, 201 KB with Bootstrap, 181 KB with Materialize, and 221 KB with MUI. On Slow 4G main content appears at 2.28 s, against 1.74 s for Bootstrap and 1.56 s for Materialize.
3. **With the minified files it is the lightest of the five, and level with Bootstrap.** `design_language.min.js` is 110 KB against 305 KB and `design_language.min.css` is 174 KB against 319 KB. Gzipped, the two together are 60 KB against 155 KB. The same screen is then 142 KB over the wire, against 181 KB for Materialize, 201 KB for Bootstrap and 221 KB for MUI. It shows its main content level with Bootstrap on Fast 4G (628 ms against 636 ms) and on Slow 4G (1.73 s against 1.74 s). Materialize stays ahead on both (588 ms and 1.56 s). Each of the sixteen showcase pages is 94 KB lighter with the minified files and shows its main content 60 to 128 ms sooner on Fast 4G; script time and blocking time do not move, since the browser runs the same code either way. So the README's "loads lighter than using an existing UI framework" holds by weight against everything measured, as long as the minified files are the ones linked, and by speed against everything except Materialize. The minified files were checked against the full ones in a browser, on every showcase page: see `tests/minify/verify.mjs`.
4. **The icon font was a third of the page weight and the last thing to arrive. It is gone.** The comparison screen sent 192 KB of fonts out of 347 KB, and 125 KB of that was the icon font, more than the stylesheet or the script. A font is only found once the stylesheet has been parsed, so on Slow 4G every icon was blank until 3.3 s with the minified files. Icons are now symbols in a 13.5 KB SVG sprite, and the same screen sends 110 KB less. The old page and the new one were loaded in turn, twice each (`node tests/perf/bench.mjs compare --candidates wavefront,wavefront-min`, on the commit before the change and on the one that made it). On Slow 4G with the minified files the sprite is in at 1.4 s, ahead of the first paint; the last font lands at 2.77 s where it landed at 3.35 s, and the page has finished loading 0.64 s sooner. On Fast 4G the last font lands 80 ms sooner. Style and layout take about 20 ms less at 4× slowdown (190–204 ms against 214–230 ms). What it costs is the first paint on Slow 4G, which comes about 90 ms later (1.76 s against 1.66 s): the sprite is fetched alongside the stylesheet and shares the connection with it, where the icon font waited for the stylesheet to finish. On Fast 4G and on a desktop the first paint moves by 10 ms or less. The longest task at 4× slowdown is also about 5 ms longer (56–65 ms against 51–56 ms), which puts it past 50 ms on every run and is why the tables now show a few milliseconds of blocking time for the kit where they showed none. The two text fonts are what arrives last now: 67 KB, still found only once the stylesheet has been parsed. On the showcase pages the fonts now land at 3.0–3.3 s on Slow 4G, 4.6–4.8 s when the connection stalls and 10.0–10.5 s on 3G, where they landed at 4.1 s, 5.3 s and 14 s with the icon font and the full files.
5. **Content moved when the fonts arrived. It now stays put, or close to it.** The forms page had a layout shift of 0.14 on every throttled profile, over the 0.1 that counts as good. No component was at fault: its first paragraph took three lines in the fallback face and four in Roboto, which pushed everything under it down a line, and Chrome counts a word that jumps from the end of one line to the start of the next as having crossed the whole width. A second page went over the limit at a width the benchmark does not have: surfaces, 0.12 at 768 px. Three changes deal with it. Each web font now has a fallback face sized to match it. Text widths are in `em` rather than `ch`, because a box measured in `ch` is a different width in the fallback face (this was surfaces). And the forms paragraph is a few words shorter: it overflowed its first line by a few pixels, and the matched fallback alone left it at 0.136. On forms it is now 0.001 or less. The figures for all pages are below.
6. **A stored theme choice was applied after first paint on a first visit. A few lines in the page's `<head>` fix it.** The script is deferred, and it is the script that reads the stored theme, so a cold load painted in the system theme and switched up to 200 ms later. A repeat visit, with the script cached, applied it in time. The showcase pages now set the theme from an inline script above the stylesheet (`README.md`, "Theme"). A page without it behaves as before.
7. **Start-up script time is mostly the page's first layout.** `design_language.js` takes 164–324 ms from its first line to the end of `UI.init()` at 4× slowdown. On twelve pages 132–297 ms of that is the first style and layout pass, forced when the script first reads geometry. On the four largest (data, forms, interactions, patterns) the browser has laid the page out before the deferred script runs, so the pass is not in the script's time, which is 83–172 ms. The behaviors' own work is 16–35 ms on most pages and 69–85 ms on forms and interactions, which also spend 57–65 ms re-laying out the page between one behavior and the next. The scrollbar behavior used to be a flat 22–25 ms on every page, whatever was on it, because it read the selectors of all 1500 rules out of the stylesheet; it now asks each element instead, and takes 5–15 ms. Interleaved with the committed version on Fast 4G, that took 16–23 ms of script off the load of each of the four pages timed (index, forms, interactions, patterns), with blocking time and the longest task a little lower and first paint unchanged.
8. **Style and layout cost more than Bootstrap's, and most of it is text, not selectors.** For the same screen, style and layout take 193 ms with the kit and 132 ms with Bootstrap (Fast 4G, 4× CPU), and 190 ms with the minified stylesheet. A trace of a showcase page's load (`tests/perf/profile-style.mjs`, desktop viewport, 4× CPU) puts style recalculation at 31–162 ms and layout at 220–550 ms. Matching selectors is a small part of the style time: 7–34 ms even with Chrome's selector statistics slowing it down, and no selector stands out. Layout is mostly shaping text. The first use of each font face is expensive, in shaping and in loading the file (80–90 ms of `index`'s first 125–175 ms layout), and when the web fonts land every line is shaped again: 76 ms on `index`, about 200 ms on `interactions`. The fallback faces add nothing measurable; without web fonts, layout on `interactions` took 326 ms instead of 523. `TODO.md`, part 6, has the details.
9. **Busy pages block the main thread on a slow phone.** Blocking time on Fast 4G is 124–249 ms on patterns, forms and interactions, and 5–80 ms on the other thirteen pages.
10. **The drawn scrollbars are cheap while scrolling, and now cheap after interactions too.** Scrolling costs 0.8–0.9 ms of script a frame with them and 0.4 ms without, with no slow frames either way. Toggling the theme ran 43–73 ms of script with them, because every color transition on the page was followed as if it could move a bar; it now runs 1–6 ms, the same as without them. Opening the drawer ran 49–90 ms, redrawing every bar on the page for a full second; it now redraws only the drawer's, until its slide ends, and runs 19–22 ms against 5–6 ms without. Either way the work lands after the frame is painted, so the response was never slower.
11. **A page uses a small part of what it downloads.** On load, a showcase page matches 7–25% of the stylesheet's rules and executes 29–51% of the script. There is currently no way to load less than all of it.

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
| `design_language.js` | 305.5 | 79.9 | 65.7 |
| `design_language.min.js` | 109.8 | 31.9 | 27.5 |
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
| accessibility | 185.6 | 108 | 108 | 129 | 99 | 0 | 66 | 0.000 | 108 | 0 |
| buttons | 181.6 | 76 | 76 | 105 | 81 | 0 | 0 | 0.000 | 88 | 0 |
| content | 181.7 | 100 | 100 | 127 | 98 | 0 | 0 | 0.000 | 108 | 0 |
| data | 184.6 | 104 | 104 | 128 | 97 | 0 | 64 | 0.000 | 104 | 0 |
| feedback | 181.5 | 72 | 72 | 93 | 73 | 0 | 0 | 0.000 | 80 | 0 |
| forms | 185.8 | 88 | 88 | 145 | 140 | 0 | 0 | 0.000 | 96 | 0 |
| foundations | 182.7 | 88 | 88 | 117 | 86 | 0 | 0 | 0.000 | 92 | 0 |
| index | 177.4 | 64 | 64 | 81 | 77 | 0 | 0 | 0.005 | 72 | 0 |
| interactions | 192.3 | 100 | 100 | 172 | 166 | 0 | 0 | 0.001 | 132 | 0 |
| layout | 181.3 | 80 | 80 | 100 | 77 | 0 | 0 | 0.000 | 80 | 0 |
| marketing | 182.2 | 92 | 92 | 110 | 103 | 0 | 50 | 0.000 | 88 | 0 |
| media | 181.4 | 96 | 96 | 104 | 100 | 0 | 0 | 0.000 | 88 | 0 |
| navigation | 180.9 | 88 | 88 | 110 | 87 | 0 | 54 | 0.000 | 88 | 0 |
| patterns | 188.4 | 116 | 116 | 145 | 105 | 0 | 72 | 0.000 | 108 | 0 |
| selection | 179.4 | 72 | 72 | 87 | 67 | 0 | 0 | 0.000 | 76 | 0 |
| surfaces | 180.6 | 84 | 84 | 100 | 93 | 0 | 0 | 0.000 | 84 | 0 |

### Showcase pages: Mobile, Fast 4G, 4x CPU

| Page | Transfer | FCP | LCP | Fonts in | Load | TBT | Longest task | CLS | Warm LCP | Warm TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 185.6 | 748 | 748 | 1207 | 1053 | 80 | 122 | 0.000 | 420 | 81 |
| buttons | 181.6 | 696 | 696 | 1108 | 996 | 43 | 93 | 0.000 | 344 | 78 |
| content | 181.7 | 792 | 792 | 1213 | 1074 | 65 | 115 | 0.000 | 428 | 75 |
| data | 184.6 | 752 | 752 | 1199 | 1060 | 72 | 120 | 0.000 | 420 | 88 |
| feedback | 181.5 | 668 | 668 | 1050 | 945 | 31 | 78 | 0.000 | 312 | 40 |
| forms | 185.8 | 724 | 724 | 1216 | 1027 | 207 | 156 | 0.001 | 480 | 111 |
| foundations | 182.7 | 748 | 748 | 1182 | 1032 | 73 | 123 | 0.000 | 380 | 84 |
| index | 177.4 | 616 | 616 | 979 | 911 | 5 | 55 | 0.000 | 268 | 19 |
| interactions | 192.3 | 780 | 780 | 1353 | 1111 | 249 | 183 | 0.000 | 364 | 329 |
| layout | 181.3 | 688 | 688 | 1086 | 978 | 37 | 87 | 0.000 | 336 | 49 |
| marketing | 182.2 | 700 | 700 | 1127 | 1010 | 47 | 97 | 0.000 | 364 | 72 |
| media | 181.4 | 688 | 688 | 1072 | 973 | 34 | 84 | 0.000 | 348 | 54 |
| navigation | 180.9 | 716 | 716 | 1110 | 999 | 43 | 93 | 0.000 | 372 | 53 |
| patterns | 188.4 | 796 | 796 | 1308 | 1108 | 124 | 157 | 0.000 | 372 | 203 |
| selection | 179.4 | 664 | 664 | 1026 | 946 | 22 | 72 | 0.000 | 288 | 35 |
| surfaces | 180.6 | 684 | 684 | 1061 | 966 | 30 | 80 | 0.000 | 324 | 45 |

### Showcase pages: slow and unstable networks

| Conditions | Page | FCP | LCP | Fonts in | Load | TBT | CLS | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile, Slow 4G, 4x CPU | index | 1748 | 1748 | 2956 | 2891 | 5 | 0.000 | 272 |
| Mobile, Slow 4G, 4x CPU | forms | 1844 | 1844 | 3165 | 2987 | 210 | 0.001 | 340 |
| Mobile, Slow 4G, 4x CPU | interactions | 1908 | 1908 | 3283 | 3080 | 245 | 0.000 | 364 |
| Mobile, 3G, 6x CPU | index | 5792 | 5792 | 9969 | 9860 | 70 | 0.000 | 432 |
| Mobile, 3G, 6x CPU | forms | 5960 | 5960 | 10322 | 10024 | 374 | 0.001 | 340 |
| Mobile, 3G, 6x CPU | interactions | 6084 | 6084 | 10508 | 10143 | 497 | 0.000 | 472 |
| Mobile, Slow 4G + stalls, 4x CPU | index | 1684 | 1684 | 4604 | 4581 | 6 | 0.000 | 280 |
| Mobile, Slow 4G + stalls, 4x CPU | forms | 1792 | 1792 | 4687 | 4650 | 194 | 0.001 | 344 |
| Mobile, Slow 4G + stalls, 4x CPU | interactions | 1852 | 1852 | 4791 | 4742 | 242 | 0.000 | 368 |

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
| index | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 0.89 | 0.42 |
| forms | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 0.87 | 0.49 |
| interactions | drawn scrollbars on | 2 | 8.4 | 8.5 | 0 | 0.93 | 0.54 |
| patterns | drawn scrollbars on | 4 | 8.4 | 8.5 | 0 | 0.81 | 0.78 |
| index | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.39 | 0.05 |
| forms | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.45 | 0.22 |
| interactions | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.37 | 0.21 |
| patterns | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.36 | 0.44 |

### Interactions on showcase pages (Desktop viewport, 4x CPU)

| Page | Variant | Interaction | To next paint | Script | Style |
| --- | ---: | ---: | ---: | ---: | ---: |
| index | drawn scrollbars on | Toggle theme | 48 | 4 | 116 |
| index | drawn scrollbars on | Toggle theme back | 32 | 1 | 111 |
| index | drawn scrollbars on | Open drawer | 40 | 19 | 35 |
| forms | drawn scrollbars on | Toggle theme | 112 | 4 | 215 |
| forms | drawn scrollbars on | Toggle theme back | 80 | 3 | 200 |
| forms | drawn scrollbars on | Open drawer | 72 | 19 | 60 |
| interactions | drawn scrollbars on | Toggle theme | 136 | 5 | 262 |
| interactions | drawn scrollbars on | Toggle theme back | 112 | 3 | 244 |
| interactions | drawn scrollbars on | Open drawer | 88 | 22 | 75 |
| patterns | drawn scrollbars on | Toggle theme | 112 | 6 | 229 |
| patterns | drawn scrollbars on | Toggle theme back | 80 | 2 | 217 |
| patterns | drawn scrollbars on | Open drawer | 72 | 20 | 72 |
| index | drawn scrollbars off | Toggle theme | 32 | 4 | 90 |
| index | drawn scrollbars off | Toggle theme back | 32 | 2 | 108 |
| index | drawn scrollbars off | Open drawer | 32 | 5 | 30 |
| forms | drawn scrollbars off | Toggle theme | 104 | 5 | 213 |
| forms | drawn scrollbars off | Toggle theme back | 80 | 3 | 205 |
| forms | drawn scrollbars off | Open drawer | 72 | 6 | 64 |
| interactions | drawn scrollbars off | Toggle theme | 128 | 6 | 266 |
| interactions | drawn scrollbars off | Toggle theme back | 112 | 3 | 243 |
| interactions | drawn scrollbars off | Open drawer | 96 | 6 | 77 |
| patterns | drawn scrollbars off | Toggle theme | 104 | 4 | 227 |
| patterns | drawn scrollbars off | Toggle theme back | 80 | 2 | 221 |
| patterns | drawn scrollbars off | Open drawer | 72 | 5 | 68 |

### Script start-up (Desktop viewport, 4x CPU)

"Script run" is the top of `design_language.js` to the end of `UI.init()`. "First layout" is the page's first style and layout pass, which the script forces by reading geometry. "Behaviors" is what is left when each behavior is charged only for its own work.

| Page | DOM nodes | Script run | First layout | Re-layout between behaviors | Behaviors | Slowest behaviors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 782 | 302 | 245 | 14 | 26 | scrollbar 8, siteNav 4, datepicker 4, popover 3 |
| buttons | 533 | 226 | 191 | 6 | 18 | scrollbar 6, siteNav 4, toolbar 1, picker 1 |
| content | 425 | 324 | 297 | 6 | 16 | scrollbar 6, siteNav 4, scrollSpy 1, picker 1 |
| data | 1068 | 83 | 36 | 11 | 27 | scrollbar 11, siteNav 4, virtualList 2, scrollSpy 1 |
| feedback | 478 | 207 | 165 | 8 | 23 | scrollbar 12, siteNav 3, dialog 1, picker 1 |
| forms | 1082 | 172 | 41 | 65 | 69 | timepicker 12, scrollbar 8, picker 8, popover 5 |
| foundations | 571 | 268 | 235 | 5 | 16 | scrollbar 5, siteNav 4, scrollSpy 1, picker 1 |
| index | 297 | 176 | 132 | 14 | 19 | scrollbar 5, siteNav 4, siteIndex 4, picker 1 |
| interactions | 2064 | 164 | 14 | 57 | 85 | scrollbar 15, timepicker 13, colorpicker 11, popover 8 |
| layout | 522 | 225 | 194 | 6 | 17 | scrollbar 7, siteNav 4, scrollSpy 1, picker 1 |
| marketing | 596 | 259 | 216 | 6 | 18 | scrollbar 8, siteNav 4, picker 1, scrollSpy 1 |
| media | 448 | 226 | 183 | 9 | 20 | scrollbar 7, siteNav 4, lightbox 2, carousel 1 |
| navigation | 605 | 251 | 210 | 7 | 23 | scrollbar 8, tabs 5, siteNav 4, picker 1 |
| patterns | 1206 | 102 | 52 | 13 | 35 | scrollbar 10, siteNav 4, datepicker 3, popover 2 |
| selection | 445 | 189 | 143 | 5 | 17 | scrollbar 6, siteNav 4, scrollSpy 1, picker 1 |
| surfaces | 458 | 218 | 186 | 6 | 19 | scrollbar 9, siteNav 4, scrollSpy 1, picker 1 |

### How much of the kit a page uses on load

Nothing is clicked, so code that only runs on interaction counts as unused.

| Page | JS executed | CSS rules matched |
| --- | ---: | ---: |
| accessibility | 32% of 307.8 KB | 175 of 1496 (12%) |
| buttons | 30% of 307.8 KB | 170 of 1496 (11%) |
| content | 28% of 307.8 KB | 158 of 1496 (11%) |
| data | 31% of 307.8 KB | 266 of 1496 (18%) |
| feedback | 29% of 307.8 KB | 191 of 1496 (13%) |
| forms | 50% of 307.8 KB | 271 of 1496 (18%) |
| foundations | 29% of 307.8 KB | 156 of 1496 (10%) |
| index | 28% of 307.8 KB | 102 of 1496 (7%) |
| interactions | 51% of 307.8 KB | 320 of 1496 (21%) |
| layout | 29% of 307.8 KB | 167 of 1496 (11%) |
| marketing | 28% of 307.8 KB | 207 of 1496 (14%) |
| media | 30% of 307.8 KB | 175 of 1496 (12%) |
| navigation | 30% of 307.8 KB | 202 of 1496 (14%) |
| patterns | 36% of 307.8 KB | 374 of 1496 (25%) |
| selection | 29% of 307.8 KB | 158 of 1496 (11%) |
| surfaces | 29% of 307.8 KB | 189 of 1496 (13%) |

Across all 16 pages together: 63% of the script executed and 1041 of 1496 style rules (70%) matched something.

<!-- perf:end -->

