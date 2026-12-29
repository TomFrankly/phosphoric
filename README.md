# Phosphoric

A Markdown editor inside a CRT. The curved glass, glow, scan lines and fading phosphor are drawn with WebGL, and behind them is a real rich-text editor: [Parasol UI](https://github.com/TomFrankly/parasolui)'s, built on ProseMirror.

![Phosphoric with a page open on an amber screen](docs/amber.jpg)

| Green snow | Deep blue |
| --- | --- |
| ![A green screen with static](docs/green.jpg) | ![A screen lit bright blue behind white text](docs/blue.jpg) |
| **Color** | **Settings, with an office ceiling in the glass** |
| ![The color tube](docs/color.jpg) | ![The settings over a page, with an office ceiling reflected](docs/settings.jpg) |

## What it does

- **Editing:** a slash menu, a formatting bar, drag handles, tables, footnotes, code blocks, find and replace, undo, and Markdown shortcuts and paste.
- **Pages:** kept as Markdown in your browser's storage. Clearing your browsing data deletes them, so copy out what you want to keep.
- **The monitor:** amber, green, blue, white and color phosphors, and knobs for brightness, glow, trail, scan lines, curve, room light and volume. It also switches off, which silences everything.
- **Effects:** a lit background, snow, jitter, flicker and a rolling band, each from none to too much.
- **Reflections:** a window, blinds, an office ceiling, a lamp, or nothing, as strong as you like.
- **Looks:** seven presets to start from, such as Green snow and Deep blue.
- **Typefaces:** DEC VT320 and VT220, IBM 3270, the IBM PC's VGA and MDA, Departure Mono and IBM Plex Mono, or any font installed on your computer. If that font has Powerline symbols, they work.
- **Scrolling by line:** everything but pictures is a whole number of rows tall, so the page moves a row at a time, as a terminal's does. Smooth scrolling is a setting.
- **Key sounds:** recordings of an IBM buckling-spring keyboard, Cherry MX Blue and Cherry MX Brown. Off until you turn them on.
- **Case sounds:** the power switch, the tube coming on and going off, and the phosphor buttons, all from recordings. Settings has their volume.
- **Ambiance:** the hum of the office lights and of the monitor, each with its own volume. Also off until you turn it on.
- **In Notion:** runs as a custom block that opens and edits your Notion pages. See [how to set it up](docs/notion.md).

| Key | Does |
| --- | --- |
| F1 | Commands |
| F2 | Show or hide pages |
| F3 | New page |
| F4 | Markdown source |
| F8 | Next phosphor |
| F9 | Key sounds on or off |
| F10 | Settings |

On a Mac, hold `fn` for these, or click them at the bottom of the screen.

## Run it

You need Node 24 or later.

```sh
npm install
npm run dev
```

Then open http://localhost:5433.

```sh
npm run check      # types
npm test           # unit tests
npm run build
npm run test:e2e   # the build in a browser; run `npx playwright install chromium` once first
```

## How it works

Browsers can't yet draw live HTML into WebGL without an experimental feature, so Phosphoric does it in three steps:

1. **The editor is ordinary HTML** in a same-origin frame laid over the glass, fully transparent. The browser still handles typing, selection, the clipboard, spelling and screen readers.
2. **A painter** (`src/screen/painter.ts`) reads where the browser put each box, line of text and icon, and draws them to a canvas. It only runs when something changes.
3. **The tube** (`src/tube/`) puts that canvas through its shaders: phosphor persistence, two sizes of glow, then the glass and case.

Curved glass moves what you see away from where it really is. To correct for that, the frame shifts under the pointer by exactly the difference (`src/tube/geometry.ts`), so clicks and selections land on what you see.

The painter draws what this app's styles use, not all of CSS. If you add a style with gradients, shadows or `::before` content, teach the painter to draw it.

### Storing pages somewhere else

`PageStore` in `src/screen/pages.ts` is the only thing that knows where pages live. Write another one and pass it to `Screen.svelte` as `store`.

The build also runs in a sandbox with no frames, workers or inline scripts allowed, which is what a Notion custom block gets. `e2e/` tests that.

The store for Notion is in `notion/block/`: `notion-pages.ts` is the store itself, `texts.ts` saves and joins pages' text, and `notion-text.ts` reads and writes Notion's Markdown. To work on it:

```sh
npm run notion:install    # Notion's SDK and tools
npm run notion:dev        # the block on made-up pages, at http://localhost:5436
npm run notion:check
npm run notion:build && npm run notion:test:e2e
```

The last one also runs it in Notion's own dev shell.

### The copy of Parasol UI

`parasol/` holds the kit's packages from the commit in `parasol/kit-commit.txt`. To take a newer kit, clone it beside this repo and run `npm run kit:sync -- ../parasolui`.

## License

MIT. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
