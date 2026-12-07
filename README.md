# <img src="docs/logo.svg" alt="Platinum UI logo: a striped peach" width="48" align="middle"> Platinum UI

Mac OS 8 (Platinum) style interface components for web pages, in the spirit of Bootstrap: classes in your HTML and nothing to build. No dependencies; it also works from `file://`.

## Live demo

The repository is published as a static site with GitHub Pages, so anyone can try it without downloading anything:

- Landing page: `https://rafaga.github.io/platinum-ui/`
- Documentation: `https://rafaga.github.io/platinum-ui/docs/`
- Desktop demo: `https://rafaga.github.io/platinum-ui/examples/all.html`

To enable it, open **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in `.github/workflows/pages.yml` then deploys on every push to `main`.

## Installation

Copy the `dist` folder into your project:

```html
<link rel="stylesheet" href="dist/platinum.css">
<script src="dist/platinum.js" defer></script>
```

- `<body class="pt">`: regular page, with scrolling.
- `<body class="pt-desktop">`: desktop with draggable windows and no page scrolling.
- With no class on `body`, individual components work inside a page that has other styles.

**Optimized build:** for production use `dist/platinum.min.css` and `dist/platinum.min.js` instead (same behavior and identical rendering). They are minified and embed ChicagoFLF as WOFF2: about 40 KB + 13 KB gzipped, against 44 KB + 18 KB for the readable files.

```html
<link rel="stylesheet" href="dist/platinum.min.css">
<script src="dist/platinum.min.js" defer></script>
```

They were generated from the readable files with esbuild (JS) and lightningcss (CSS), swapping the embedded font for its WOFF2 version; the readable files remain the source of truth.

Example: `examples/all.html` (every component on one desktop, driven from the menu bar). Documentation with copyable examples: `docs/index.html`.

## Classes

| Class | Component |
|---|---|
| `pt-container`, `pt-grid`, `pt-stack`, `pt-row`, `pt-pad`, `pt-end` | Layout |
| `pt-window`, `pt-titlebar`, `pt-window-body` | Window (`pt-utility` for palettes, `is-dialog` for modeless dialogs) |
| `pt-button` (`is-default`), `pt-bevel` (`is-medium`, `is-large`), `pt-segmented`, `pt-toggles`, `pt-bevel-menu` (`is-right`) | Buttons |
| `pt-check`, `pt-radio`, `pt-field`, `pt-group` (`is-secondary`), `pt-separator` | Forms |
| `pt-menubar`, `pt-menu`, `pt-submenu`, `pt-popup`, `pt-menu-list`, `pt-context` | Menus |
| `pt-logo` (on the first menu's button) | The library's peach in place of the Apple menu; change it with `--pt-logo` |
| `pt-tabs`, `pt-list`, `pt-listbox` (`is-icons`), `pt-split`, `pt-disclosure`, `pt-table` (`is-sortable`), `pt-scroller` | Content |
| `pt-dialog` (`is-movable`), `pt-dialog-title`, `pt-alert-body`, `pt-alert-icon`, `pt-dialog-actions` | Dialogs |
| `--pt-content-width` (in `style`) | Width of the content region of a `pt-dialog` or `pt-window is-dialog`, measured as in figure 3-12 of the guidelines; use it instead of `width` |
| `pt-progress`, `pt-slider` (`is-vertical`, `is-plain`, `is-up`), `pt-ticks`, `pt-stepper`, `pt-date`, `pt-time`, `pt-spinner` | Controls |
| `pt-header` (`is-list`), `pt-table is-outline`, `pt-frame`, `pt-modeless-frame` | Headers, outline lists and frames |
| `pt-form`, `pt-buttons`, `pt-choices`, `pt-toolbar`, `pt-text`, `pt-small`, `pt-notice` | Measurements and text from the guidelines |
| `pt-labeled`, `pt-grow` | Control with a label underneath (inside `pt-toolbar`); content that fills the window height |
| `pt-bevel-slider`, `pt-shortcut`, `pt-controlstrip`, `pt-utility is-side` / `is-titled`, `pt-pager` | Pop-up slider, shortcuts, control strip, palettes, utility window with pages (`data-page`) |
| `data-visible="3"` on `pt-controlstrip` | Modules visible at once; the arrows scroll the rest |
| `pt-icon`, `pt-finder`, `pt-files`, `pt-palette`, `pt-wells`, `pt-clock`, `pt-switcher` | Desktop |

## Attributes

| Attribute | Effect |
|---|---|
| `data-close`, `data-shade`, `data-zoom` | Window boxes (`="false"` removes them on a desktop) |
| `data-resize` | Resizable window (desktop only) |
| `data-label-open` (on a disclosure `summary`) | Label shown while the triangle is open, e.g. "Hide Item Information" |
| `data-zoom="vertical\|horizontal"` | One-way zoom |
| `data-pt-panes="id"` | List, pop-up menu or button group that shows the chosen `data-pane` child |
| `data-live` | The slider changes while dragging (emits `input`). Without it a ghost indicator is shown and the value changes on release |
| `data-set-accent` / `data-pt-accent` | Accent color: `blue`, `green`, `red`, `gold`, `gray` |
| `data-set-highlight` / `data-pt-highlight` | Highlight color of selected text and rows: `yellow`, `green`, `blue`, `pink`, `lavender`, `gray` |
| `data-shortcut="Control+KeyE"` | Menu shortcut (`KeyboardEvent.code` values) |
| `data-level`, `data-folder` | Rows of an `is-outline` table |
| `data-drop` | Picture frame that accepts dragging |
| `data-cancel` | Button that answers to Escape and ⌘. in a dialog |
| `data-label-alt` | Alternate label of a `data-pt-toggle` button |
| `data-pt-sound`, `data-pt-dblclick="false"` (on `<html>`) | Turns sounds on; removes collapsing on double-click |
| `data-pt-zoomrects="false"` (on `<html>`) | Turns off the classic zoom-rectangle animation when windows open, close or zoom (also off with `prefers-reduced-motion`) |
| `data-value`, `data-readonly` | Initial value and read-only mode on `pt-date` and `pt-time` |
| `data-mixed` | Mixed state on checkboxes and radios |
| `data-hold` | On `pt-bevel-menu`: click triggers, press and hold opens the menu |
| `data-title` | Tab inside `pt-tabs` |
| `data-pt-open="id"` | Opens a dialog or shows a window |
| `data-pt-toggle="id"` | Shows or hides an element |
| `data-action="id"` | In menus: opens that dialog or window. `balloons` turns on the balloons |
| `data-key="Digit1"` | Alt+key shortcut (`KeyboardEvent.code` value) |
| `data-context="id"` | Context menu |
| `data-help="text"` | Help balloon |
| `data-open="id"` | What a `pt-icon` opens |
| `data-kind` | `folder`, `doc`, `disk` on icons; `stop`, `caution`, `note` on alerts |

## JavaScript

```js
document.addEventListener("pt-select", (event) => console.log(event.detail)); // menu choice
Platinum.open("my-dialog");       // dialog or window
Platinum.init(container);         // after inserting new markup
document.addEventListener("pt-change", (event) => console.log(event.detail)); // list, date or time
```

Icons and elements with a context menu also emit `pt-context-open` and `pt-context-command`.

## Customizing

```css
:root { --pt-accent: #600; --pt-pattern: none; }
```

## Backgrounds

`dist/patterns` includes 28 original seamless tiles: `lavender` (the default, already embedded in `platinum.css`), `pink`, `green`, `amber`, `blue`, `gray`, `paper`, `dots`, `tartan`, `stars`, `bubbles`, `weave`, `waves`, `grid`, `turquoise`, `coral`, `violet`, `sand`, `plum`, `olive`, `stripes`, `brick`, `checker`, `diamonds`, `zigzag`, `granite`, `linen` and `scales`.
To use another one:

```css
:root { --pt-pattern: url("patterns/pink.png"); }
```

They were generated for this library and are not copies of any existing set of patterns.

## Scope compared with the guidelines

- Fonts are Virtue or Chicago (ChicagoFLF) and Geneva 9.1, not Charcoal.
- Alert and desktop icons are original drawings; no Apple logo is included.
- Guidelines that depend on each application (which commands each menu holds, saving and reverting settings, the 400×300 maximum size of a panel) are left to your code.

## Browser support

Developed and tested in Chromium and Firefox. Other browsers like Safari should work but have not been fully verified; bug reports are welcome.

## Fonts

The UI font is **Virtue** (© 1999 Marty P. Pfeiffer, Scooter Graphics) if `dist/virtue.ttf` exists or it is installed on the computer.
That file is not covered by this library's license and its distribution terms are not stated. Without Virtue, ChicagoFLF is used. It is embedded in `platinum.css`, is in the public domain (`dist/FONT-README.txt`) and also covers the symbols Virtue lacks.

The small font (`--pt-small-font`) is **Geneva 9.1** by Kelsey Higham (`dist/geneva-9-1.otf.woff2`), a clone of [Geneva 9](https://fontstruct.com/fontstructions/show/349277).
It is published under the SIL Open Font License 1.1, not the library's MIT license: see `dist/GENEVA-NOTICE.txt`, and include the full license text if you redistribute the font.
It is a bitmap font: it looks sharp at `16px` or its multiples.
The bold (`dist/geneva-9-1-bold.otf.woff2`) is a derivative of that font in which each pixel is repeated once to the right, plus one extra pixel of letter spacing. It keeps the same license (OFL 1.1).

## License

Code and original artwork: MIT (see `LICENSE`). Fonts keep their own licenses, listed above.

"Mac OS" and "Apple" are trademarks of Apple Inc. This is an independent project, not affiliated with or endorsed by Apple; the interface is a visual homage based on the publicly available *Mac OS 8 Human Interface Guidelines*. "Platinum" is used here only as the common name of that visual style. Apple retains the rights to its original interface design and marks, so review this before using the library commercially.
