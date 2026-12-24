# @parasolui/ui

The component kit (shadcn-svelte on Bits UI, adapted) and the desktop shell, as a workspace
package. The catalog, the UI Lab, the UI Canvas and the galleries import it by name; other apps
(the desktop shells, a browser extension) can too, without copying folders.

How the kit plugs into an app (the host, icons, scale): [Plugging in an app](#plugging-in-an-app), below.
The shadcn token bridge: `src/tokens.ts`.
UI rules: [docs/design-rules.md](../../docs/design-rules.md).
**Every export, with its import path: [COMPONENTS.md](./COMPONENTS.md)** (kept complete by
`src/components.test.ts`).

- `src/components/<name>/`: the kit components. Import `@parasolui/ui/<name>` (`@parasolui/ui/button`,
  `* as Select from '@parasolui/ui/select'`). Besides the shadcn set: `tag`, `meter` (Meter, MeterList),
  `media`, `notice`.
- `src/desktop/`: the desktop shell (`@parasolui/ui/desktop`): DesktopShell, Sidebar, SidebarDrawer,
  SplitPane, MasterDetail, ListPane (virtualized past 120 rows), ListRow, ListHeader, ListSearch,
  DataTable, DetailPanel, DetailSection, PageHeader, SearchField, SegmentedControl, EmptyState,
  ShellTooltipHost.
- Helpers the kit and the app share, one entry per capability (`src/entries/` groups the files):
  `icon` (ParasolIcon), `utils` (`cn`, `tv`), `host`, `actions`, `undo`, `shortcut-keys`, `a11y`
  (focus, announce, listbox wiring), `overlay` (portals, menus, Esc layers), `pointer`, `list`
  (row windowing, list fade, list keys), `toolbar`, `drag`, `motion`, `text`, `theme`, `look`,
  `viewport`, `sync`, `persisted`, `delayed-busy`, `tips`, `flags`, `flourish`, `log`, `print`.
- `styles/kit.css` (`@parasolui/ui/styles/kit.css`): the shadcn color mapping and every `[data-slot]`
  rule. Import it after `@parasolui/tokens`' CSS and Tailwind, and add
  `@source` for `src/`. The categorical hues are `@parasolui/tokens/hues.css`
  and the app scrollbars (rule 13) `styles/scrollbars.css`; an app imports both (the extension
  keeps its own scrollbars).

Exports: every entry is named in `package.json` (no `./*`); a file that isn't behind one is private
and can move. The list, and the names each entry exports, are in this package's `ENTRIES.md`
(`node_modules/@parasolui/ui/ENTRIES.md` in an app; each package has one). <!-- ref-ok: a path in an app that installs the kit -->
`apps/catalog/scripts/entries.test.ts` writes it and fails on an import of `@parasolui/…` anywhere in
the repo that isn't an entry.

## Plugging in an app

The kit never imports its host. What it needs from one comes through `setKitHost`
(`@parasolui/ui/host`), called once before anything mounts. Every slot is optional:

| Slot | What it does | Unset |
|---|---|---|
| `os()` | The OS shortcut chips draw for | the browser's platform |
| `floatingRoom(placement)` | Attached to popovers, selects, menus, combobox and tooltips as they open (the extension grows the page popup's iframe) | nothing |
| `dialogRoom()` | Attached to a card dialog's content when `growCard` is on | nothing |
| `dialogLayoutClass` | Extra class on a card dialog's layout box (the popup's scale box) | none |
| `animationDuration(kind)` | 0 turns dialog motion off | the tokens' durations |
| `confirmTooltip(el, text)` | CopyButton's "Copied" tooltip | no tooltip |
| `copyButtons()` | false turns off the copy button on property values (DetailFields) and table cells | on |

An app calls `setKitHost` in its entry module. Tests call `setKitHost` / `resetKitHost` instead
of mocking the app.

**Icons.** ParasolIcon imports `#app-icons`, which the package maps to an empty module. An app aliases
it to its own icon module (in its Vite config), which registers its icons with Iconify. To type `name`, merge into the global
`ParasolIconNames` (a global, because svelte-check sees the package at two paths, through the
node_modules link and through relative imports, and a module augmentation reaches only one):

```ts
declare global {
	interface ParasolIconNames extends Record<MyIconName, true> {}
}
```

With nothing merged, `IconName` is `string`.

**Scale.** `--parasol-ui-scale` (default 1) is the host's UI scale. The 24px hit areas
(`--parasol-button-h-sm`, `--parasol-tab-height`) divide by `min(scale, 1)` so they keep 24px on screen.
Popup-only rules (zooming floating content, stacking over the card dialog, side-panel corners)
are the extension's, in its own `src/styles/shadcn-theme.css`. <!-- ref-ok: the extension's code, not this repo -->

## Rule R7

No test checks this here yet; review does. Nothing in this folder imports `src/`, `@/` or
any other repo path. It imports itself, `@parasolui/tokens`, its peer dependencies (`package.json`) and
`#app-icons`. Something the kit needs from the app goes through `KitHost` or a prop.
