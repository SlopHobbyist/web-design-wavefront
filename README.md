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
```

A pre-commit hook refuses a commit whose minified files or maps were not built from the sources being committed with them. It takes well under a second and needs nothing installed but Node. Turn it on once per clone:

```sh
git config core.hooksPath tools/hooks
```

Using the kit needs none of this. The tooling is only for building it.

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
