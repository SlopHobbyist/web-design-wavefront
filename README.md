# Wavefront UI and Component Kit

## About

Wavefront is a UI kit for websites. Think "Material 2 but good".

The goal was to make UI guidelines that feel like well designed flat sites from around 2016 to 2019.

It loads lighter than using an existing UI framework.

Web applications made with proper components and guidelines completely remove the "vibe-coded" feel that modern interface design is moving towards.

Plop a `./vendored/web-design-wavefront` folder into your UI project and completely clean up your projects visually.

## Beta

While I already use this for many of my projects, it is largely untested and shouldn't be used at scale. Cleaning up the implementation and proper performance testing needs to be done at some point, I just haven't gotten around to it yet.

Major breaking changes are likely to happen until I make a proper release.

See `./TESTING.md` for current progress.

## Minified files

`design_language.min.css` and `design_language.min.js` are the stylesheet and the script with the comments and white space taken out and, in the script, private names shortened. Link those two in a project, and read and edit the full files.

```html
<link rel="stylesheet" href="vendored/web-design-wavefront/design_language.min.css">
<script src="vendored/web-design-wavefront/design_language.min.js" defer></script>
```

They are drop-in replacements. The file names are the same on every release, and class names, custom properties, `data-*` attributes and `window.UI` are spelled the same as in the full files, so switching between the two is a change to those two tags and nothing else.

Each has a source map beside it (`design_language.min.css.map`, `design_language.min.js.map`), so a browser's developer tools show the full file while the page runs the minified one. A browser only fetches a map when its developer tools are open. The maps point at the full files by name, so keep the full files in the vendored folder for them to work.

### Working on the kit

The showcase pages in this repository link the minified files too, so an edit to `design_language.css` or `design_language.js` shows up only once they are rebuilt.

```sh
npm ci --prefix tools            # once: installs the two minifiers
node tools/minify.mjs --watch    # rebuild on every save, while working
node tools/minify.mjs            # or rebuild once
node tests/minify/verify.mjs     # do the minified files behave the same? needs Chrome or Edge; about ten minutes, or --quick
node tests/startup/settle.mjs    # after a change to how the script starts up: is everything still measured? under a minute
```

A pre-commit hook refuses a commit whose minified files or maps were not built from the sources being committed with them. It takes well under a second and needs nothing installed but Node. Turn it on once per clone:

```sh
git config core.hooksPath tools/hooks
```

Using the kit needs none of this. The tooling is only for building it.

## Theme

A page follows the system's light or dark setting until the visitor picks a theme with a `data-theme-toggle` button. The script remembers the choice, but it is deferred, so on its own it can apply the choice only after the page may already have been drawn: someone who picked the theme their system is not set to sees a flash of the other one.

### Applying a stored theme before first paint (optional)

Put this in a page's `<head>`, **above** the stylesheet's link:

```html
<script>try{const theme=localStorage.getItem('design-language-theme');if(theme)document.documentElement.setAttribute('data-theme',theme)}catch(e){}</script>
```

It has to be inline, which is why the kit cannot do this for you. A script in a file of its own would be one more request for the first paint to wait on. Below the stylesheet's link, an inline script waits for the stylesheet to arrive and holds up the rest of the page while it does.

`design-language-theme` is the key the script stores the choice under. The theme button's icon is not part of this: it is whatever the markup says until the script runs.

A site with a Content Security Policy that does not allow inline scripts has to allow this one, by its hash or with a nonce. A hash covers the exact text between the tags, so it changes if the line is edited or reformatted.

## Fonts

The kit's three web fonts are in `assets/fonts`, and the stylesheet declares them. Linking the stylesheet is all a page has to do.

Until a web font arrives, its text is set in a font already on the machine (Arial for Roboto and Sora; Consolas, Menlo, Courier New or the like for Roboto Mono), resized to take up the same room. Lines mostly wrap where they will wrap, and the page mostly stays still when the web font takes over. This is automatic: each of `--font-sans`, `--font-display` and `--font-mono` names its stand-in straight after the web font. If you set one of those yourself and keep the kit's web font in it, keep the stand-in too.

Two things can still make a page move. A line that only just fits can wrap differently in the two fonts, because they match in width over a stretch of text, not letter for letter. And a width in `ch` changes with the font it is measured in, so wrap your own text to a width in `em` or to `var(--size-readable)`. On Android, which has none of the stand-ins, text falls back to the system fonts as before.

### Preloading (optional)

A browser only learns of the fonts once it has read the stylesheet. These lines in a page's `<head>`, after the stylesheet's, have it ask for them at once:

```html
<link rel="preload" href="vendored/web-design-wavefront/assets/fonts/Roboto.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="vendored/web-design-wavefront/assets/fonts/Sora.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="vendored/web-design-wavefront/assets/fonts/RobotoMono.woff2" as="font" type="font/woff2" crossorigin>
```

**Measure before you keep them.** They trade a later first paint for earlier fonts, and on the showcase pages that was a bad trade. On a simulated phone, the page first appeared 0.24 to 0.48 seconds later. The fonts arrived 0.1 seconds sooner on Fast 4G and 0.6 to 0.8 seconds sooner on Slow 4G. On an unthrottled desktop the page appeared 30 to 65 ms later. There was hardly any movement left for them to prevent. That is why the showcase pages leave them out. They may be worth it for a page where text in the right face matters more than text early, or one that still moves without them. This was measured in Chrome over HTTP/1.1 only; `TESTING.md` has the figures.

If you use them, list only the fonts the page draws on its first screen, point each `href` at the same file the stylesheet loads, and keep `crossorigin`, even though the fonts are on your own site. Without it the browser downloads each font twice.

### Changing a font

The stand-ins' measurements are worked out from the font files. After replacing a file in `assets/fonts`, run `node tools/font-fallbacks.mjs` and paste what it prints over the rules in `design_language.css`, then run `node tests/fonts/shift.mjs` to see how far each showcase page moves when its fonts arrive late. Both need Chrome or Edge; the first also needs Arial, Consolas and Courier New, which in practice means Windows.

## Icons

Icons are symbols in one SVG sprite, `assets/icons.svg`, which holds the icons the kit uses and no others. A page draws one by name:

```html
<svg class="icon" aria-hidden="true"><use href="vendored/web-design-wavefront/assets/icons.svg#check"/></svg>
```

A browser only follows that link to the page's own origin, and Chrome does not follow it at all from a page opened straight off the disk. So serve the folder to look at the showcase pages (`python -m http.server`, or anything like it); opened as files they work, with no icons.

The icons are placeholder art. `ICONS.txt` has the rest: sizing and labeling, building icons from a script, and how to add or remove one. `node tools/icons.mjs` checks the sprite against what the pages ask for.

## License

- This repository and most contained code is licensed under GNU GPLv3. See `./LICENSE.txt` for more info.
- Font and icon licenses:
  - **Sora** (`Sora.woff2`): Copyright 2019 The Sora Project Authors. Licensed under SIL Open Font License 1.1. See `./assets/fonts/Sora-OFL.txt`.
  - **Roboto** (`Roboto.woff2`): Copyright 2011 The Roboto Project Authors. Licensed under SIL Open Font License 1.1. See `./assets/fonts/Roboto-OFL.txt`.
  - **Roboto Mono** (`RobotoMono.woff2`): Copyright 2015 The Roboto Mono Project Authors. Licensed under SIL Open Font License 1.1. See `./assets/fonts/RobotoMono-OFL.txt`.
  - **Material Icons** (`assets/icons.svg`, and the few outlines in `design_language.css` that `ICONS.txt` lists): Copyright Google. Licensed under Apache License 2.0. See `./assets/icons-LICENSE.txt`.
