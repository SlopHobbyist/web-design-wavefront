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

First pass, Chromium only. The harness, the comparison pages and how to re-run all of this are in `tests/perf/`. Unless a row or column says "minified", a number here is for the full `design_language.css` and `design_language.js`, which is not what the showcase pages link any more: they link the minified files. What is still to do about these findings is in `TODO.md`.

### What the numbers show

1. **The kit loads faster than the JavaScript component frameworks on every measure.** For the same screen on Fast 4G with a 4× slower CPU, main content appears at 716 ms with the full files, against 896 ms for MUI + React and 1096 ms for Vuetify + Vue. It runs 58 ms of script where they run 212 and 225 ms, and holds 1.7 MB of JavaScript heap where they hold 4.8 and 6.6 MB. Interactions paint in 24–40 ms, against 40–72 ms for MUI and 40–64 ms for Vuetify.
2. **With the full files, it is heavier and slower than Bootstrap and Materialize.** The same screen costs 347 KB over the wire with the kit, 201 KB with Bootstrap, 181 KB with Materialize, and 221 KB with MUI. On Slow 4G main content appears at 2.19 s, against 1.74 s for Bootstrap and 1.56 s for Materialize.
3. **The minified files close most of that gap, in time but not in weight.** `design_language.min.js` is 110 KB against 304 KB and `design_language.min.css` is 167 KB against 308 KB. Gzipped, the two together are 59 KB against 153 KB. A page linking them is level with Bootstrap on Fast 4G (604 ms against 628 ms) and ahead of it on Slow 4G (1.65 s against 1.74 s). Materialize stays ahead on both (576 ms and 1.56 s). Each of the sixteen showcase pages is 94 KB lighter with the minified files and shows its main content 60 to 128 ms sooner on Fast 4G; script time and blocking time do not move, since the browser runs the same code either way. The page is still 253 KB, heavier than Bootstrap, Materialize and MUI, because 192 KB of that is fonts. So the README's "loads lighter than using an existing UI framework" holds by weight only against Vuetify, and by speed against everything measured except Materialize. The minified files were checked against the full ones in a browser, on every showcase page: see `tests/minify/verify.mjs`.
4. **Fonts are over half the page weight, and they arrive last.** The comparison screen sends 192 KB of fonts out of 347 KB. The icon font alone is 125 KB, more than the stylesheet or the script. Fonts are only discovered once the stylesheet has been parsed, so on Slow 4G the page first paints at 2.2 s and the fonts land at 4.1 s (5.3 s when the connection stalls, 14 s on 3G). Until then text is in a fallback face and every icon is blank.
5. **Content moves on the forms page when the fonts arrive.** Layout shift there is 0.14 on every throttled profile, over the 0.1 that counts as good. Every other page is under 0.04.
6. **A stored theme choice is applied after first paint on a first visit.** The script is deferred, and it is the script that reads the stored theme, so a cold load paints in the system theme and switches up to 200 ms later. A repeat visit, with the script cached, applies it in time.
7. **Start-up script time is almost all the page's first layout.** `design_language.js` takes 240–470 ms from its first line to the end of `UI.init()` at 4× slowdown. Of that, 160–330 ms is the first style and layout pass, forced when the script first reads geometry, and 30–85 ms is the behaviors' own work. The scrollbar behavior is a flat 22–25 ms of that on every page, whatever is on it. No other behavior is over 13 ms.
8. **The stylesheet costs more to apply than Bootstrap's.** For the same 170-element screen, style and layout take 204 ms with the kit and 117 ms with Bootstrap (Fast 4G, 4× CPU). The minified stylesheet takes 195 ms: it is the rules that cost, not the bytes.
9. **Busy pages block the main thread on a slow phone.** Blocking time on Fast 4G is 190–284 ms on forms, interactions and patterns, and 38–116 ms on the other thirteen pages.
10. **The drawn scrollbars are cheap while scrolling and add work after interactions.** Scrolling costs 1.0 ms of script a frame with them and 0.4 ms without, with no slow frames either way. Toggling the theme or opening the drawer runs 43–90 ms of script with them and 2–8 ms without. That work lands after the frame is painted, so the response is no slower.
11. **A page uses a small part of what it downloads.** On load, a showcase page matches 7–25% of the stylesheet's rules and executes 28–51% of the script. There is currently no way to load less than all of it.

### Not measured yet

- Firefox and Safari. Nothing here says anything about either.
- A real phone. The mobile rows are a desktop CPU slowed down.
- HTTPS and HTTP/2, and a real network rather than a simulated one.
- Every browser and configuration in the list at the top of this file other than desktop Chromium.

### Tables

<!-- perf:start (generated by tests/perf/report.mjs; edits here are overwritten) -->

Measured 2026-11-30 with Chrome 158.0.8127.37 on AMD Ryzen AI 9 HX 370 w/ Radeon 890M (24 threads), gzip compression, median of 5 runs. Times are milliseconds, sizes are KB (1024 bytes) as sent over the wire. How to reproduce, and what each column means: `tests/perf/README.md`.

### What the kit ships

A page links either the two full files or the two `.min` files, never both.

| File | Raw | gzip | brotli |
| --- | ---: | ---: | ---: |
| `design_language.css` | 308.1 | 73.4 | 58.5 |
| `design_language.min.css` | 166.9 | 27.0 | 22.3 |
| `design_language.js` | 304.3 | 79.3 | 65.2 |
| `design_language.min.js` | 109.8 | 31.7 | 27.3 |
| `assets/fonts/Roboto.woff2` | 42.1 | – | – |
| `assets/fonts/Sora.woff2` | 24.7 | – | – |
| `assets/fonts/RobotoMono.woff2` | 32.0 | – | – |
| `assets/fonts/MaterialIcons.woff2` | 125.3 | – | – |

### Against other frameworks: what is sent

The same screen (top bar, drawer, buttons, cards, a form, tabs, a table, a dialog, a toast) built with each, set up as its own documentation says to. Cold cache.

| Candidate | Requests | Total | CSS | JS | Fonts | Uncompressed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 6 | 347.1 | 73.4 | 79.3 | 192.2 | 813.5 |
| Wavefront, minified | 6 | 253.1 | 27.0 | 31.7 | 192.2 | 477.7 |
| Bootstrap 5.3.9 | 5 | 200.8 | 43.6 | 23.4 | 130.9 | 532.0 |
| Materialize 2.4.0 | 4 | 180.9 | 19.9 | 33.1 | 125.3 | 391.6 |
| MUI 9.6.0 + React 19.3.1 | 5 | 220.6 | 21.1 | 156.2 | 43.1 | 600.3 |
| Vuetify 4.3.5 + Vue 3.5.46 | 7 | 710.6 | 121.2 | 130.6 | 458.5 | 1560.2 |

### Against other frameworks: Desktop, unthrottled

| Candidate | FCP | LCP | Fonts in | TBT | Longest task | Script | Style+layout | CLS | Heap MB | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 76 | 76 | 82 | 0 | 0 | 13 | 42 | 0.000 | 1.6 | 64 |
| Wavefront, minified | 60 | 60 | 77 | 0 | 0 | 13 | 42 | 0.000 | 1.6 | 64 |
| Bootstrap 5.3.9 | 64 | 64 | 57 | 0 | 0 | 4 | 26 | 0.000 | 1.5 | 68 |
| Materialize 2.4.0 | 64 | 64 | 52 | 0 | 0 | 5 | 28 | 0.042 | 1.5 | 56 |
| MUI 9.6.0 + React 19.3.1 | 100 | 100 | 98 | 0 | 0 | 44 | 29 | 0.000 | 4.7 | 104 |
| Vuetify 4.3.5 + Vue 3.5.46 | 128 | 128 | 138 | 0 | 80 | 48 | 40 | 0.000 | 6.5 | 128 |

### Against other frameworks: Mobile, Fast 4G, 4x CPU

| Candidate | FCP | LCP | Fonts in | TBT | Longest task | Script | Style+layout | CLS | Heap MB | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 716 | 716 | 1102 | 0 | 0 | 58 | 204 | 0.000 | 1.7 | 272 |
| Wavefront, minified | 604 | 604 | 990 | 0 | 0 | 56 | 195 | 0.000 | 1.6 | 264 |
| Bootstrap 5.3.9 | 628 | 628 | 950 | 0 | 0 | 19 | 117 | 0.000 | 1.5 | 236 |
| Materialize 2.4.0 | 576 | 576 | 900 | 0 | 0 | 19 | 123 | 0.000 | 1.5 | 220 |
| MUI 9.6.0 + React 19.3.1 | 896 | 896 | 1144 | 0 | 240 | 212 | 138 | 0.188 | 4.8 | 396 |
| Vuetify 4.3.5 + Vue 3.5.46 | 1096 | 1096 | 1744 | 0 | 360 | 225 | 195 | 0.000 | 6.6 | 572 |

### Against other frameworks: Mobile, Slow 4G, 4x CPU

| Candidate | FCP | LCP | Fonts in | TBT | Longest task | Script | Style+layout | CLS | Heap MB | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wavefront | 2192 | 2192 | 3873 | 0 | 0 | 58 | 201 | 0.000 | 1.7 | 272 |
| Wavefront, minified | 1652 | 1652 | 3333 | 0 | 0 | 55 | 199 | 0.000 | 1.7 | 272 |
| Bootstrap 5.3.9 | 1744 | 1744 | 3097 | 0 | 0 | 19 | 117 | 0.000 | 1.5 | 240 |
| Materialize 2.4.0 | 1560 | 1560 | 2860 | 0 | 0 | 20 | 125 | 0.177 | 1.5 | 212 |
| MUI 9.6.0 + React 19.3.1 | 2520 | 2520 | 3360 | 0 | 243 | 210 | 141 | 0.188 | 4.7 | 380 |
| Vuetify 4.3.5 + Vue 3.5.46 | 3040 | 3040 | 6250 | 0 | 358 | 223 | 204 | 0.000 | 6.5 | 556 |

### Against other frameworks: interactions (Desktop viewport, 4x CPU)

Click to the next painted frame.

| Candidate | Open dialog | Close dialog (Escape) | Open drawer |
| --- | ---: | ---: | ---: |
| Wavefront | 40 | 24 | 32 |
| Wavefront, minified | 40 | 24 | 24 |
| Bootstrap 5.3.9 | 24 | 32 | 24 |
| Materialize 2.4.0 | 32 | 32 | 32 |
| MUI 9.6.0 + React 19.3.1 | 72 | 40 | 72 |
| Vuetify 4.3.5 + Vue 3.5.46 | 64 | 56 | 40 |

### Showcase pages: Desktop, unthrottled

| Page | Transfer | FCP | LCP | Fonts in | Load | TBT | Longest task | CLS | Warm LCP | Warm TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 389.6 | 120 | 120 | 149 | 132 | 0 | 77 | 0.004 | 96 | 0 |
| buttons | 385.6 | 104 | 104 | 126 | 117 | 0 | 59 | 0.013 | 88 | 0 |
| content | 385.7 | 128 | 128 | 151 | 140 | 0 | 66 | 0.002 | 108 | 0 |
| data | 388.7 | 104 | 104 | 154 | 142 | 0 | 0 | 0.031 | 100 | 0 |
| feedback | 385.6 | 112 | 112 | 119 | 95 | 0 | 0 | 0.000 | 76 | 0 |
| forms | 389.8 | 124 | 124 | 187 | 179 | 0 | 50 | 0.000 | 168 | 0 |
| foundations | 386.7 | 96 | 96 | 141 | 133 | 0 | 0 | 0.000 | 100 | 0 |
| index | 381.4 | 84 | 84 | 104 | 90 | 0 | 0 | 0.023 | 76 | 0 |
| interactions | 396.2 | 108 | 108 | 193 | 177 | 0 | 0 | 0.022 | 144 | 0 |
| layout | 385.3 | 116 | 116 | 134 | 116 | 0 | 54 | 0.001 | 84 | 0 |
| marketing | 386.2 | 96 | 96 | 133 | 119 | 0 | 0 | 0.000 | 92 | 0 |
| media | 385.5 | 100 | 100 | 125 | 118 | 0 | 60 | 0.000 | 104 | 0 |
| navigation | 384.9 | 96 | 96 | 127 | 121 | 0 | 0 | 0.000 | 88 | 0 |
| patterns | 392.4 | 128 | 128 | 173 | 161 | 0 | 78 | 0.001 | 128 | 0 |
| selection | 383.5 | 92 | 92 | 106 | 103 | 0 | 0 | 0.000 | 88 | 0 |
| surfaces | 384.6 | 88 | 88 | 122 | 114 | 0 | 0 | 0.011 | 80 | 0 |

### Showcase pages: Mobile, Fast 4G, 4x CPU

| Page | Transfer | FCP | LCP | Fonts in | Load | TBT | Longest task | CLS | Warm LCP | Warm TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 389.6 | 880 | 880 | 1412 | 1381 | 116 | 138 | 0.000 | 528 | 129 |
| buttons | 385.6 | 816 | 816 | 1307 | 1269 | 64 | 104 | 0.000 | 428 | 94 |
| content | 385.7 | 896 | 896 | 1393 | 1374 | 94 | 135 | 0.000 | 548 | 133 |
| data | 388.7 | 880 | 880 | 1400 | 1351 | 103 | 132 | 0.000 | 564 | 136 |
| feedback | 385.6 | 792 | 792 | 1224 | 1189 | 48 | 85 | 0.000 | 364 | 70 |
| forms | 389.8 | 824 | 824 | 1366 | 1315 | 210 | 158 | 0.138 | 632 | 169 |
| foundations | 386.7 | 872 | 872 | 1381 | 1357 | 86 | 133 | 0.000 | 496 | 123 |
| index | 381.4 | 712 | 712 | 1144 | 1127 | 42 | 83 | 0.000 | 316 | 25 |
| interactions | 396.2 | 904 | 904 | 1535 | 1480 | 284 | 213 | 0.000 | 724 | 306 |
| layout | 385.3 | 788 | 788 | 1251 | 1224 | 51 | 93 | 0.000 | 396 | 82 |
| marketing | 386.2 | 844 | 844 | 1332 | 1297 | 67 | 109 | 0.000 | 460 | 125 |
| media | 385.5 | 800 | 800 | 1268 | 1237 | 64 | 95 | 0.000 | 424 | 93 |
| navigation | 384.9 | 824 | 824 | 1292 | 1254 | 66 | 103 | 0.000 | 436 | 106 |
| patterns | 392.4 | 912 | 912 | 1508 | 1461 | 190 | 199 | 0.000 | 620 | 200 |
| selection | 383.5 | 748 | 748 | 1183 | 1168 | 38 | 79 | 0.000 | 320 | 45 |
| surfaces | 384.6 | 796 | 796 | 1250 | 1219 | 54 | 87 | 0.000 | 404 | 82 |

### Showcase pages: slow and unstable networks

| Conditions | Page | FCP | LCP | Fonts in | Load | TBT | CLS | Warm LCP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile, Slow 4G, 4x CPU | index | 2212 | 2212 | 4104 | 4076 | 35 | 0.003 | 372 |
| Mobile, Slow 4G, 4x CPU | forms | 2344 | 2344 | 4243 | 4196 | 269 | 0.140 | 428 |
| Mobile, Slow 4G, 4x CPU | interactions | 2392 | 2392 | 4308 | 4243 | 351 | 0.000 | 496 |
| Mobile, 3G, 6x CPU | index | 7460 | 7460 | 14151 | 14106 | 126 | 0.003 | 612 |
| Mobile, 3G, 6x CPU | forms | 7680 | 7680 | 14411 | 14336 | 638 | 0.140 | 584 |
| Mobile, 3G, 6x CPU | interactions | 7832 | 7832 | 14617 | 14498 | 826 | 0.000 | 648 |
| Mobile, Slow 4G + stalls, 4x CPU | index | 2180 | 2180 | 5422 | 5395 | 83 | 0.000 | 384 |
| Mobile, Slow 4G + stalls, 4x CPU | forms | 2332 | 2332 | 5261 | 5224 | 293 | 0.140 | 416 |
| Mobile, Slow 4G + stalls, 4x CPU | interactions | 2416 | 2416 | 5380 | 5307 | 350 | 0.001 | 484 |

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
| index | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 0.92 | 0.43 |
| forms | drawn scrollbars on | 1 | 8.4 | 8.5 | 0 | 0.94 | 0.56 |
| interactions | drawn scrollbars on | 2 | 8.4 | 8.5 | 0 | 1.05 | 0.61 |
| patterns | drawn scrollbars on | 4 | 8.4 | 16.8 | 0 | 1.10 | 0.93 |
| index | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.40 | 0.06 |
| forms | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.38 | 0.22 |
| interactions | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.37 | 0.23 |
| patterns | drawn scrollbars off | 0 | 8.4 | 8.5 | 0 | 0.38 | 0.47 |

### Interactions on showcase pages (Desktop viewport, 4x CPU)

| Page | Variant | Interaction | To next paint | Script | Style |
| --- | ---: | ---: | ---: | ---: | ---: |
| index | drawn scrollbars on | Toggle theme | 40 | 73 | 108 |
| index | drawn scrollbars on | Toggle theme back | 32 | 43 | 107 |
| index | drawn scrollbars on | Open drawer | 32 | 49 | 37 |
| forms | drawn scrollbars on | Toggle theme | 120 | 78 | 210 |
| forms | drawn scrollbars on | Toggle theme back | 96 | 58 | 214 |
| forms | drawn scrollbars on | Open drawer | 88 | 78 | 69 |
| interactions | drawn scrollbars on | Toggle theme | 136 | 82 | 240 |
| interactions | drawn scrollbars on | Toggle theme back | 136 | 71 | 275 |
| interactions | drawn scrollbars on | Open drawer | 112 | 90 | 86 |
| patterns | drawn scrollbars on | Toggle theme | 112 | 73 | 239 |
| patterns | drawn scrollbars on | Toggle theme back | 104 | 65 | 257 |
| patterns | drawn scrollbars on | Open drawer | 88 | 87 | 92 |
| index | drawn scrollbars off | Toggle theme | 40 | 5 | 97 |
| index | drawn scrollbars off | Toggle theme back | 24 | 2 | 107 |
| index | drawn scrollbars off | Open drawer | 32 | 5 | 35 |
| forms | drawn scrollbars off | Toggle theme | 104 | 6 | 221 |
| forms | drawn scrollbars off | Toggle theme back | 88 | 4 | 216 |
| forms | drawn scrollbars off | Open drawer | 80 | 7 | 72 |
| interactions | drawn scrollbars off | Toggle theme | 136 | 8 | 237 |
| interactions | drawn scrollbars off | Toggle theme back | 144 | 6 | 274 |
| interactions | drawn scrollbars off | Open drawer | 112 | 8 | 96 |
| patterns | drawn scrollbars off | Toggle theme | 104 | 7 | 217 |
| patterns | drawn scrollbars off | Toggle theme back | 104 | 4 | 265 |
| patterns | drawn scrollbars off | Open drawer | 96 | 8 | 84 |

### Script start-up (Desktop viewport, 4x CPU)

"Script run" is the top of `design_language.js` to the end of `UI.init()`. "First layout" is the page's first style and layout pass, which the script forces by reading geometry. "Behaviors" is what is left when each behavior is charged only for its own work.

| Page | DOM nodes | Script run | First layout | Re-layout between behaviors | Behaviors | Slowest behaviors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| accessibility | 740 | 371 | 280 | 23 | 41 | scrollbar 24, datepicker 4, popover 3, siteNav 1 |
| buttons | 452 | 286 | 222 | 15 | 33 | scrollbar 23, siteNav 1, toolbar 1, scrollSpy 1 |
| content | 395 | 366 | 320 | 10 | 29 | scrollbar 22, siteNav 1, scrollSpy 1, picker 1 |
| data | 1006 | 356 | 294 | 15 | 36 | scrollbar 24, virtualList 3, radial 1, siteNav 1 |
| feedback | 440 | 264 | 206 | 13 | 34 | scrollbar 25, siteNav 1, progressRing 1, dialog 1 |
| forms | 1005 | 412 | 255 | 67 | 80 | scrollbar 24, timepicker 11, picker 7, popover 4 |
| foundations | 518 | 339 | 287 | 9 | 29 | scrollbar 22, siteNav 1, scrollSpy 1, picker 1 |
| index | 240 | 239 | 163 | 30 | 31 | scrollbar 24, siteNav 1, siteIndex 1, picker 1 |
| interactions | 1896 | 473 | 328 | 67 | 86 | scrollbar 25, timepicker 12, colorpicker 8, popover 7 |
| layout | 499 | 278 | 210 | 15 | 32 | scrollbar 24, siteNav 1, scrollSpy 1, picker 1 |
| marketing | 534 | 319 | 263 | 12 | 30 | scrollbar 23, siteNav 1, picker 1, scrollSpy 1 |
| media | 412 | 282 | 218 | 16 | 34 | scrollbar 23, lightbox 2, carousel 1, siteNav 1 |
| navigation | 528 | 313 | 250 | 12 | 37 | scrollbar 23, tabs 5, siteNav 1, picker 1 |
| patterns | 1132 | 413 | 325 | 18 | 45 | scrollbar 24, datepicker 3, popover 2, autosize 2 |
| selection | 419 | 241 | 186 | 9 | 29 | scrollbar 22, siteNav 1, picker 1, scrollSpy 1 |
| surfaces | 415 | 270 | 214 | 14 | 30 | scrollbar 22, siteNav 1, picker 1, scrollSpy 1 |

### How much of the kit a page uses on load

Nothing is clicked, so code that only runs on interaction counts as unused.

| Page | JS executed | CSS rules matched |
| --- | ---: | ---: |
| accessibility | 31% of 304.1 KB | 169 of 1488 (11%) |
| buttons | 30% of 304.1 KB | 165 of 1488 (11%) |
| content | 28% of 304.1 KB | 155 of 1488 (10%) |
| data | 31% of 304.1 KB | 265 of 1488 (18%) |
| feedback | 29% of 304.1 KB | 174 of 1488 (12%) |
| forms | 51% of 304.1 KB | 268 of 1488 (18%) |
| foundations | 28% of 304.1 KB | 153 of 1488 (10%) |
| index | 28% of 304.1 KB | 100 of 1488 (7%) |
| interactions | 50% of 304.1 KB | 302 of 1488 (20%) |
| layout | 28% of 304.1 KB | 164 of 1488 (11%) |
| marketing | 28% of 304.1 KB | 203 of 1488 (14%) |
| media | 30% of 304.1 KB | 161 of 1488 (11%) |
| navigation | 30% of 304.1 KB | 198 of 1488 (13%) |
| patterns | 36% of 304.1 KB | 366 of 1488 (25%) |
| selection | 28% of 304.1 KB | 155 of 1488 (10%) |
| surfaces | 28% of 304.1 KB | 186 of 1488 (13%) |

Across all 16 pages together: 63% of the script executed and 1006 of 1488 style rules (68%) matched something.

<!-- perf:end -->

