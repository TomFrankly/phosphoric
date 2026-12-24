# @parasolui/tokens

Parasol UI's design tokens, platform-free. Web apps, the UI Canvas and React Native apps all import
from here.

- `tokens/`: the source of truth, DTCG JSON.
- `build/`: our small isomorphic TS generator that turns `tokens/` into `generated/`.
- `generated/`: the output. Don't edit by hand.
  - `index.ts` (`@parasolui/tokens`): typed token values for TS.
  - `native.ts` (`@parasolui/tokens/native`): the React Native theme.
  - `tokens.css` (`@parasolui/tokens/css`): CSS custom properties, every theme.
  - `base.css` (`@parasolui/tokens/base.css`): Light's and Dark's tokens and hues, the rules every theme
    shares, and the `--parasol-theme-files` marker that turns on loading the rest. `themes/<id>.css`
    (`@parasolui/tokens/themes/<id>.css`): each other theme's tokens and hues, fetched when it is shown
    (`theme-sheets.ts` lists their addresses). `theme-boot.json`: each theme's classes and page colors,
    for the boot script in `@parasolui/ui/theme-boot`.
  - `effects.ts` / `effects.css` (`@parasolui/tokens/effects`, `@parasolui/tokens/effects.css`): the theme
    effects registry and its rules, from `tokens/effects.json` (the header of `build/effects.ts` says how an effect is made).

Rule R1 (no test checks it here yet; review does): nothing in this folder imports anything
outside it. No DOM globals, no Svelte, no Node built-ins, nothing from `src/` or `@/`.

Resolved through the `@parasolui/tokens` alias in `tsconfig.json` and the Vite configs.
