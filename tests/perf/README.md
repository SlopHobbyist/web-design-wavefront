# Performance benchmark

Measures how the kit loads and runs in a real browser, and how it compares with other UI frameworks building the same page. Results are summarised in `../../TESTING.md`; the raw numbers behind them are in `results/`.

The harness has no dependencies. It needs Node 22 or newer and Chrome or Edge.

## Running it

From the repository root:

```sh
node tests/perf/bench.mjs sizes                      # file sizes, raw and compressed
node tests/perf/bench.mjs load                       # every showcase page, desktop and Fast 4G
node tests/perf/bench.mjs load --pages index,forms,interactions --profiles slow4g,3g,flaky
node tests/perf/bench.mjs load --preload             # the same pages, with the fonts preloaded
node tests/perf/bench.mjs breakdown                  # where script start-up time goes
node tests/perf/bench.mjs coverage                   # how much of the CSS and JS a page uses
node tests/perf/bench.mjs runtime                    # scrolling and interaction cost
node tests/perf/bench.mjs compare                    # the kit against other frameworks
node tests/perf/bench.mjs serve                      # no measuring: serve the pages, compressed, to another tool

node tests/perf/report.mjs --write                   # regenerate the tables in TESTING.md from results/
```

`compare` needs the other frameworks installed first; see below.

`profile-style.mjs` is not part of the tables. It records a Chrome trace of each page load (desktop viewport, 4× CPU) and splits the main thread's time into style recalculation, layout, script and paint, with the largest single style and layout passes. `--selectors` also ranks the stylesheet's selectors by matching time; recording that slows style down several times over, so read it for which selectors cost the most relative to each other. `--forced` lists the style and layout passes the script asked for by reading a property that needs the page laid out, and the line of the script that read it; run it with `--kit source` so the lines are the readable file's. `--root <dir>` serves the pages from another directory, such as a copy of the repository with one change in it, and `--attr 'data-scrollbar="off"'` adds an attribute to each page's `<html>`:

```sh
node tests/perf/profile-style.mjs --pages index,forms,interactions --selectors
node tests/perf/profile-style.mjs --pages forms,interactions --kit source --forced
```

`compare-layout.mjs` is not a benchmark. It answers the question every change made for speed has to answer first: does each page still lay out as it did? It loads every showcase page from a copy of the repository without the change and from the working tree, and compares every element's class, inline style, box, scroll position and state, then opens and closes each popover, drawer, menu and combobox in turn and compares again. It exits 1 if anything differs. The top of the file says what it cannot see. A node that moves by itself (a spinner, a typing dot, an indeterminate progress bar) can be reported as a difference when the two copies happen to be caught at different moments. So can the number of scrollbars on screen while a popover is open, when the page is still scrolling to what took focus. Run the page again before believing one.

```sh
mkdir ../before && git archive HEAD | tar -x -C ../before
node tests/perf/compare-layout.mjs --before ../before            # every page, at 1350 and 412 px
node tests/perf/compare-layout.mjs --before ../before --pages forms,interactions --rtl
```

To time a change, use the same copy: run its own `tests/perf/bench.mjs` and the working tree's alternately in one session. Numbers from an earlier session drift by tens of milliseconds on the same machine, which is more than most changes are worth.

### Serving the pages to another tool

`serve` leaves the benchmark's server running, for a tool that brings its own browser, such as Lighthouse:

```sh
node tests/perf/bench.mjs serve                      # http://127.0.0.1:5510/, gzip
node tests/perf/bench.mjs serve --port 8080 --compression br
```

It compresses what it sends. A development server usually does not, and an audit run against one mostly measures that: the stylesheet goes over the wire at 174 KB where a host that compresses sends 28 KB, and on a simulated slow connection the first paint waits for all of it. `?kit=source` on a page's address serves it against the full files, as in the benchmark.

### Full files or minified files

The showcase pages link `design_language.min.css` and `design_language.min.js`. Left alone, the benchmark measures them that way. `--kit source` serves the same pages against the full `design_language.css` and `design_language.js`, and `--kit min` against the minified ones whatever the page links. The pages on disk are not changed; the benchmark's server rewrites the two tags as it serves them.

The showcase tables in `TESTING.md` are measured as the pages ship, against the minified files, except coverage, which is run with `--kit source` so that its byte counts are for the readable script. `breakdown` always uses the full script, because that is where its timing hooks go. `compare` always measures the kit both ways.

### Preloading the fonts

The showcase pages do not preload their fonts. `load --preload` has the server add the three tags `../../README.md` documents to each page's `<head>` as it serves it. Run it and a plain `load` one after the other, with `--out` for each, to see what the tags do to a page. Add `--runs`, `--pages` and `--profiles` as usual.

`load` writes `results/load.json` unless told otherwise, and the report reads four differently named files, so pass `--out` for those:

```sh
node tests/perf/bench.mjs load --out tests/perf/results/load-all-pages.json
node tests/perf/bench.mjs load --pages index,forms,interactions --profiles slow4g,3g,flaky --out tests/perf/results/load-slow-networks.json

# The full files against the minified files. Run the two one after the other.
node tests/perf/bench.mjs load --profiles fast4g --kit min --out tests/perf/results/load-fast4g-minified.json
node tests/perf/bench.mjs load --profiles fast4g --kit source --out tests/perf/results/load-fast4g-source.json
```

Options shared by every mode:

| Option | Default | Meaning |
| --- | --- | --- |
| `--pages a,b` | all showcase pages | Pages to measure. `forms` and `forms.html` both work; a value with a slash is a path from the repository root. |
| `--profiles a,b` | `desktop,fast4g` | Conditions to measure under (see below). |
| `--runs n` | 5 | Loads per page per profile. The median is reported. |
| `--kit source\|min` | as each page links it | Which of the kit's files the pages are served against. See above. |
| `--browser chrome\|edge\|<path>` | `chrome` | Which Chromium to drive. `CHROME_PATH` and `EDGE_PATH` are honoured. |
| `--compression gzip\|br\|none` | `gzip` | How the built-in server compresses responses. |
| `--out file` | `results/<mode>.json` | Where the JSON goes. |
| `--headed` | off | Show the browser window. |

Run one benchmark at a time, on a machine that is otherwise idle. Two browsers measuring at once measure each other.

## Profiles

| Name | Viewport | CPU | Network |
| --- | --- | --- | --- |
| `desktop` | 1350 × 940 | unthrottled | unthrottled |
| `fast4g` | 412 × 915, mobile | 4× slower | 9 Mbit/s down, 60 ms round trip |
| `slow4g` | 412 × 915, mobile | 4× slower | 1.6 Mbit/s down, 150 ms round trip |
| `3g` | 412 × 915, mobile | 6× slower | 400 kbit/s down, 400 ms round trip |
| `flaky` | 412 × 915, mobile | 4× slower | `slow4g`, plus up to 400 ms of extra delay on every response and a 2.5 s stall halfway through one larger response in four |

The network figures are Chrome DevTools' own presets, so a number from here can be set beside one read off the DevTools Network panel. The stalls in `flaky` come from the benchmark's server and are seeded, so every page and every framework meets the same ones.

## What the columns mean

- **FCP**, first contentful paint: when anything first appears.
- **LCP**, largest contentful paint: when the main content appears.
- **Fonts in**: when the last web font finished loading. Until then text is in a fallback face, and icons that come from a font are blank. The kit's own icons are an SVG sprite and are not counted here.
- **TBT**, total blocking time: how long, after first paint, the page could not respond to input because a task ran longer than 50 ms.
- **CLS**, cumulative layout shift: how much visible content moved after it was first drawn. Under 0.1 is considered good.
- **Script**, **Style+layout**: main-thread time the renderer spent on each during the load.
- **Warm**: a second visit in the same browser profile, with everything in the HTTP cache.
- **To next paint**: from a click to the frame that shows its result, the span Interaction to Next Paint measures. The browser reports it in 8 ms steps and reports nothing under 16 ms.

## The framework comparison

`compare/` holds the same screen built six ways: a top bar, a navigation drawer, three buttons, three cards, a form (two text fields, a select, a checkbox, a switch), tabs, a five-row table, a dialog and a toast.

| Candidate | How it is set up |
| --- | --- |
| Wavefront | The full `design_language.css` and `design_language.js`. |
| Wavefront, minified | The same page linking `design_language.min.css` and `design_language.min.js`, the files `tools/minify.mjs` builds. |
| Bootstrap | The minified stylesheet, the Bootstrap Icons font and the deferred bundle, as its documentation shows. |
| Materialize | The minified stylesheet, the Material Icons font and the minified script with `AutoInit`, as its documentation shows. |
| MUI + React | A Vite production build with path imports, Roboto from `@fontsource`, and icons from `@mui/icons-material`. Rendered in the browser. |
| Vuetify + Vue | A Vite production build with `vite-plugin-vuetify` importing components on demand, Roboto from `@fontsource`, and the Material Design Icons font. Rendered in the browser. |

Every candidate is served from the same origin with the same compression, and none is tuned beyond what its own getting-started guide does. The two Wavefront candidates need no set-up. To set up the others:

```sh
cd tests/perf/compare
npm install
npm run build
```

`node_modules` and the built output are ignored by git.

## Reading the numbers

These are lab measurements. They are good for comparing one row with another and for catching a regression; they are not a prediction of what a particular visitor will see.

- CPU slowdown is relative to the machine running the benchmark. Record the machine alongside the numbers; `results/*.json` does.
- Only Chromium is measured. Firefox and Safari have different font, layout and script engines and need their own pass.
- The server is on the same machine, over HTTP/1.1, without TLS. Connection set-up, which a real visitor pays once per origin, is not in these numbers. Every candidate here uses one origin, so it would add the same amount to each.
- `coverage` loads a page and clicks nothing, so code that only runs on interaction counts as unused.
