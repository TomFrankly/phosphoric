# tokens/

DTCG JSON token files, the source of truth. `npm run tokens:build` turns them into `../generated/`.

- `resolver.json`: the sets (primitive) and the `theme` modifier (one semantic file per theme).
- `primitive/color.json`: grays (`gray.*`, CSS `--color-parasol-gray-*`), the accent blue (`blue.*`,
  `--color-parasol-accent-*`) and the swatch palette, light and dark (`swatch.<light|dark>.<hue>.<role>`,
  `--parasol-swatch-*`). Theme-independent; code doesn't read them.
- `semantic/color.light.json`, `semantic/color.dark.json`: the same tokens in each theme. Text roles
  (`text.*`, `--muted-foreground` …) with their contrast floors in `$extensions["com.parasolui"].contrast`,
  fills, `ring`, borders, surfaces, menu, dialog, control, button and accent colors, tag hues, option chips
  (`tag.option.*`) and highlights (`--color-highlight-*`). CSS names are today's (`--color-parasol-bg-0`, `--foreground`), set by each group's
  `css` prefix.
- `tone.*` (`--parasol-tone-*`), `code.*` and `editor.*` hold the quiet fills, hairlines, code-block and block-editor colors the popup used to take from `--color-mode-*` and per-theme hex (t111), at the old values. `component/shadow.json` holds the component-tier shadows (`--parasol-shadow-part-*`).
- `semantic/shape.json` is the shape layer (`--parasol-shape-*`, `--parasol-font-theme`): outline widths, hard offset shadows, press motion, soft-shadow share, icon stroke and the theme font, all "nothing" by default. A shaped theme overrides them in `semantic/shape.<id>.json` (its third resolver context file) and must pass the theme check; see docs/pro-themes.md.
- `semantic/tact.json` is tactility's slots (`--parasol-tact-*`, read by `packages/ui/styles/tact.css`). A theme replaces any slot whole in `semantic/tact.<id>.json`, listed after its shape file (or elevation file); see docs/pro-themes.md "Tactility skins".
- `aliases.json`: every older color name, mapped to a token. A plain entry becomes
  `var(--token)`; a `mode` entry is written on `.light-mode` / `.dark-mode`, as those names are today.

The color tokens were checked against the values the stylesheets gave before the move, in light and
dark, in the project they came from. `build/golden-size.test.ts` still checks the size, space,
radius, type, shadow and elevation tokens that way (`build/size.golden.json`).

- `primitive/motion.json`, `semantic/motion.json`: the duration ladder, curves, springs and reduced
  motion (t022, from docs/design-motion-audit.md).
