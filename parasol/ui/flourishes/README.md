# flourishes/

Polish pieces from the polish gallery (`design/polish-gallery`), one registry for all
three kinds. The catalog lists each one under Flourishes (`apps/catalog/scripts/build-data.mjs`)
with a live example in `apps/catalog/src/examples/flourish/<id>.svelte`.
A layer the **user** turns up or down on a theme (glow, CRT) isn't a flourish but a theme effect:
`packages/tokens/build/effects.ts` says how one is made.

- `<id>.json`: one per piece, checked by `src/flourish/registry.test.ts`:
  - `id` (the file name), `name`, `number` (the polish gallery's; unique, except a piece split
    into its look and its behavior, which share the number and `from`: `focus-ring` and
    `focus-glide` are #40), `from` (`polish-gallery:<category>/<id>`), `what`;
  - `kind`: `token-preset` (`tokens`: token path → value, `{path}` for another token), `css`
    (`css`: a file next to it) or `behaviour` (`code`: the file that does it);
  - `applies`: the Parasol UI parts it changes, by their names in `COMPONENTS.md` (or a kit export,
    an HTML element, a class or a `[data-…]` selector), never an app's own screens; `ios` (its
    counterpart in the app); `default` (on or off).
- `proposed: true` marks a piece that is planned but not written: the entry has its kind, `what`,
  `applies` and `ios`, and `default` stays `false`, but no `tokens`, `css` or `code`. The
  catalog shows it as "Proposed". Writing it removes `proposed` and adds what its kind needs.

## How a piece is on

- **css**: `<id>.css` holds its rules nested inside
  `:where(:root:not([data-parasol-flourish-off~='<id>'])) { … }` (`@property` and `@keyframes` stay
  outside). `:where` adds no specificity. Not `@scope`: WebKit finds an element's scope again for
  every rule it tries, so a long page takes much longer to restyle. `../styles/flourishes.css`
  imports every piece that is on into `@layer flourish` (declared in `parasol.css`, after
  Tailwind's layers), so every app on the kit gets it.
- **token-preset**: its values are the token sources themselves (`packages/tokens/tokens`), so the
  CSS, TS and native outputs all carry them. A preset may have a `css` file too, for the kit
  wiring that reads its tokens; that file is imported like a css piece.
- **behavior**: `flag('<id>')` from `src/flourish/flag.svelte.ts` around the code, or no flag at
  all once it is simply how the kit works (`enter-exit`, `focus-return`). Dev builds and tests
  read the defaults from these files through `@parasolui/ui/vite` (`__PARASOL_FLOURISH_DEFAULTS__`).
- `setFlourishFlags({ '<id>': false })` turns a piece off for the page while a host previews it:
  a behavior's `flag()` reads false, and a css piece's id goes into `<html data-parasol-flourish-off>`,
  which its `:where` leaves out. The catalog's examples use it for their on/off switch.

To turn a css piece on: set `"default": true` and add its line to `styles/flourishes.css`. To turn
a token preset on: put its values in the token sources, run `npm run tokens:build`, set `"default":
true`, and import its css if it has one. The registry test fails if these disagree.
