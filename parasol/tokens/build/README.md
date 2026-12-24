# build/

The generator: reads DTCG 2025.10 JSON from `../tokens/` and writes `../generated/`. Isomorphic TS,
imports only files in this package (rule R1), so the UI Canvas can run it in the browser.

```
npm run tokens:build                       # ../tokens → ../generated
npm run tokens:build -- --in <dir> --out <dir>
npm run tokens:build -- --check            # writes nothing, exits 1 when the output is stale
```

`cli.mjs` is the only file that touches the disk (and R1's one named exception: it may import
`node:*` and esbuild, and nothing imports it).

## Input

A token tree is a folder with:

- `resolver.json`, after the DTCG resolver module: `sets` (files for every theme), one `theme`
  modifier whose `contexts` are the themes (one file per theme for the themed tiers), and
  `resolutionOrder` (later wins). A set named `primitive`, `semantic` or `component` is that tier;
  the modifier is `semantic` unless `$extensions["com.parasolui"].tier` says otherwise.
- the token files it names (`{ "$ref": "semantic/color.light.json" }`);
- `aliases.json` (optional): `{ "--old-name": "token.path" }`, or
  `{ "token": "token.path", "scope": "mode" }` for the `--color-mode-*` layer.

Our `$extensions["com.parasolui"]` keys: `css` (the custom property on a token, or a prefix on a
group; `--` drops the group name), `native` (key in native.ts, or `false`), `spring`
(`{ stiffness, damping, mass? }` on a cubicBezier token, whose `$value` is the fallback),
`reducedMotion: "keep"` (on a duration). Anything else goes to tokens.ts as `meta`.

`__fixtures__/basic/` is a small complete example; `__fixtures__/basic.expected/` is its output.

## Output

| File | What |
|---|---|
| `tokens.css` | `:root` (theme-independent), `:root, .light-mode` (light), `:root:where(.dark, .dark-mode), :root.parasol-dark, .ui-lab-dark` (dark); springs under `@supports (linear())`; a `prefers-reduced-motion` block |
| `aliases.css` | older names: `var(--token)` where the token is declared; `mode` aliases as values on `.light-mode` / `.dark-mode` |
| `tokens.ts` | `tokens` (path → name, css, type, tier, themed, values per theme, cssValues (the `var()` text), aliasOf, file/files (the source JSON that declares it), spring, meta), `tokenList`, `tokenFile(path, theme)`, `themes`, `aliases` |
| `native.ts` | `light`, `dark` (by `native` key), `motion` (duration ms, easing arrays, springs), `reducedMotion`, `theme` |
| `index.ts` | `export * from './tokens'` (the `@parasolui/tokens` entry) |

## API (`build/index.ts`)

- `buildTokens({ resolver, files, aliases }, options?)` → `{ set, files }`: the whole pipeline,
  `files` keyed by output name. `resolverFiles(resolver)` lists the files to load first.
- Steps: `parseTokens(doc, { source, tier })`, `combineThemes(resolver, files)`,
  `resolveRefs(defs)`, `resolveTokens(resolver, files)` → `TokenSet`.
- Emitters: `emitCss(set)`, `emitAliasesCss(set, parseAliases(doc))`, `emitTs(set, aliases)`,
  `emitNative(set)`, `emitIndex()`; `cssValue(set, token, theme)` for one declaration.
- Values: `cssOf(type, value)`, `nativeOf(type, value)`.
- Springs: `springToLinear(spring)`, `springSettleMs(spring)`, `springAt(spring, t)`, `toSpring`.
- Options: `selectors` (base / themes / modes), `refs: 'var' | 'resolve'`, `strictTiers`,
  `themeModifier`, `springTolerance`, `remPx`. Errors are `TokenError`, naming token and file.
