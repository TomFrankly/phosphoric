/**
 * The design rules a script can check in source code (docs/design-rules.md), as lints over one
 * file's text. No folder names are built in: what is scanned, which files are an app's own code
 * and whether the repo uses the kit all come from the caller (run.mjs reads them from parasol-check.json).
 *
 * Nothing here touches the disk, so the catalog can list the lints too. `LINTS` says what each
 * one is; `analyze(rel, text, options)` returns every finding in a file as
 * `{ lint, line, what }`. A baseline (run.mjs) decides which of them fail a run.
 *
 * Escapes written in the code being checked, each with a reason after the colon:
 *   focus-ok:      outline-none, hover-reveal, focus-halo (in the rule or tag, or the lines above)
 *   button-ok:     raw-button
 *   img-ok:        raw-img (in the tag, or the three lines above it)
 *   menu-ok:       own-menu-row (in the tag, or the three lines above it)
 *   choice-ok:     single-choice-menu (in the tag, or the three lines above it)
 *   link-ok:       unguarded-link (on the tag or line, or the three lines above)
 *   small-text-ok: min-text-size (on the line, or the three lines above)
 *   ellipsis-ok:   placeholder-ellipsis (in the tag, or the three lines above it)
 *   label-ok:      label-now (on the line, or the three lines above)
 *   name-ok:       label-standard (on the line, or the three lines above)
 *   spelling-ok:   us-spelling (on the line, or the three lines above)
 *   field-ok:      field-height (on the line or the selector's, or the three lines above)
 *   edge-ok:       sidebar-icon-column (in the rule, or the three lines above it)
 *   width-ok:      menu-width (in the tag, or the three lines above it)
 *   layout-ok:     layout-transition (on the line, or the three lines above): a window column
 *                  whose contents keep their final size (rule 12's one exception)
 *   palette-data:  color-literal (in a file's first five lines: the whole file is data colours)
 */

import { lockedRoot, toolbarFit } from './layout.mjs'
import { labelNow, labelStandard } from './labels.mjs'
import { usSpelling } from './spelling.mjs'
import { thinFields } from './fields.mjs'

/**
 * @typedef {{ kit?: boolean, isApp?: (rel: string) => boolean, isTokens?: (rel: string) => boolean, scrollbarsStyled?: boolean, inputsEllipsis?: boolean, repo?: string }} Options
 *   kit: the repo builds on @parasolui/ui, so the lints that name its parts and tokens apply.
 *   isApp: is this file an app's own code (not the kit's)? Rule 59 and raw-button look only there.
 *   isTokens: is this file where colours are defined? Colour literals are not counted there.
 *   scrollbarsStyled: does the repo style its scrollbars anywhere (see stylesScrollbars)? false
 *     flags every scroller in a file that doesn't style them itself; left out, the lint is skipped.
 *   inputsEllipsis: does the repo give every input `text-overflow: ellipsis` in one base rule, or
 *     load the kit's (see stylesInputEllipsis)? true skips placeholder-ellipsis; left out, each
 *     file is checked on its own.
 */

/**
 * Every lint. `rule`: its number in docs/design-rules.md. `level`: `error` fails a run, `warn` is
 * listed. `kit`: only for a repo that builds on @parasolui/ui. `diff`: only in a `--changed` run.
 * `fix`: what to do instead, in any repo; `kitFix`: the same with the kit's own parts.
 */
export const LINTS = [
	{ id: 'no-dashed-borders', rule: 1, level: 'error', title: 'No dashed or dotted borders', fix: 'Use a solid hairline or a fill.' },
	{ id: 'text-roles', rule: 2, level: 'error', kit: true, title: 'Text color comes from a text role', fix: 'Use text-foreground / text-muted-foreground / text-subtle-foreground / text-primary-text.' },
	{ id: 'hardcoded-text-color', rule: 2, level: 'error', kit: true, title: 'No hard-coded text colors', fix: 'Use a text role (docs/design-tokens.md).' },
	{ id: 'hover-text-edge', rule: 6, level: 'error', title: 'Hover never draws an edge in the text color', fix: 'Show hover with a fill (--parasol-tint-hover, or a mix of the text color into the background) and keep the resting edge; a field\'s hover edge is --input-hover.' },
	{ id: 'hover-over-selected', rule: 6, level: 'error', title: 'Hover never repaints a selected row', fix: 'Write :hover:not([data-selected]) (or your selected state) so the selected fill stays under the pointer.' },
	{ id: 'layout-transition', rule: 12, level: 'error', title: 'No transitions on layout', fix: 'Animate transform, opacity or clip-path, and name the properties (no `transition: all`, no svelte `slide`). A window column whose contents keep their final size (a sidebar, a docked pane) may ease the room it takes, with a `layout-ok: <reason>` comment.', kitFix: 'Use reveal / disclose / slidePill from @parasolui/ui/motion, and name the properties you transition.' },
	{ id: 'no-scrollbar-track', rule: 13, level: 'error', title: 'Scrollbars have no track', fix: 'Drop scrollbar-width: thin and scrollbar-color (they make Chrome draw its classic scrollbar); style ::-webkit-scrollbar instead.', kitFix: 'Drop scrollbar-width / scrollbar-color; the kit styles scrollbars.' },
	{ id: 'unstyled-scrollbar', rule: 13, level: 'error', title: 'Scrollers get the styled scrollbar', fix: "Nothing styles ::-webkit-scrollbar, so the browser draws its classic scrollbar, track and all. Style it once for the whole app: copy @parasolui/ui/styles/scrollbars.css (a thin thumb on a transparent track), or link it.", kitFix: "Import @parasolui/ui/styles/parasol.css or parasol-one-theme.css (or scrollbars.css after kit.css); it styles every scroller." },
	{ id: 'shortcut-keys', rule: 16, level: 'error', kit: true, title: 'Shortcuts are one chip per key', fix: 'Render ShortcutKeys (@parasolui/ui), not a hand-made <kbd>.' },
	{ id: 'pointer-intent', rule: 21, level: 'error', title: 'A list row follows the pointer only when it moves', fix: 'Set the active row from pointermove, after the pointer has really moved; mouseenter and pointerenter also fire when a list opens or scrolls under a still pointer.', kitFix: 'Use pointerIntent({ onhover }) from @parasolui/ui on the list.' },
	{ id: 'native-tooltip', rule: 23, level: 'error', title: 'No native title tooltips', fix: 'Use the project\'s tooltip component, not a `title` attribute (keep an aria-label for the name).', kitFix: 'Use {@attach shellTooltip(…)} from @parasolui/ui/desktop.' },
	{ id: 'hover-reveal', rule: 24, level: 'error', title: 'What hover reveals, focus reveals', fix: 'Pair the hover reveal with group-focus-within / :focus-within, or say why not in a `focus-ok: <reason>` comment.' },
	{ id: 'outline-none', rule: 24, level: 'error', title: 'No outline: none without another focus ring', fix: 'Keep a visible focus ring: style :focus-visible instead of removing the outline, or say how focus shows in a `focus-ok: <reason>` comment.', kitFix: 'Use .parasol-focus / .parasol-focus-inset, or explain with a `focus-ok: <reason>` comment.' },
	{ id: 'focus-halo', rule: 24, level: 'warn', kit: true, title: 'One focus ring, not two', fix: 'The kit draws focus with the outline; a box-shadow or ring-* halo beside it makes a second ring. Use the one ring (.parasol-focus, the --parasol-focus-ring-* tokens).' },
	{ id: 'field-ring', rule: 24, level: 'error', kit: true, title: 'A text field\'s ring follows the keyboard', fix: "Wrap the field in .parasol-focus-within, or gate the rule with :root[data-focus-source='keyboard']." },
	{ id: 'icon-button-name', rule: 24, level: 'warn', title: 'An icon-only button has a name', fix: 'Add aria-label (a tooltip only shows on hover).' },
	{ id: 'no-dead-key-handler', rule: 24, level: 'error', title: 'No empty key handlers', fix: 'Use a <button>, or handle Enter and Space; `onkeydown={() => null}` only silences the a11y lint.' },
	{ id: 'search-clear', rule: 9, level: 'warn', title: 'A search field has a clear button', fix: 'Show a × once the field has text (a type="button" named "Clear search" that keeps focus in the field) and clear on Escape; or say why not in a `clear-ok: <reason>` comment.', kitFix: 'Use ListSearch or SearchField from @parasolui/ui/desktop; they clear with × and Escape.' },
	{ id: 'placeholder-ellipsis', rule: 77, level: 'warn', title: 'A placeholder that doesn\'t fit ends in "…"', fix: 'Give the input `text-overflow: ellipsis` (Tailwind `truncate` or `text-ellipsis`), or once for every input in the app\'s base CSS: `input { text-overflow: ellipsis }`. A deliberate exception gets an `ellipsis-ok: <reason>` comment.', kitFix: 'Import @parasolui/ui/styles/parasol.css (or kit.css); it ends every input\'s overflowing placeholder in "…". Or use the kit Input.' },
	{ id: 'bare-search-placeholder', rule: 43, level: 'warn', title: 'A search placeholder names what it searches', fix: 'Say what is searched: "Search fonts", "Find a property". Never a bare "Search".' },
	{ id: 'listbox-button', rule: 26, level: 'error', title: 'A listbox holds only options', fix: 'Move the button outside the role="listbox".' },
	{ id: 'virtualize', rule: 39, level: 'warn', kit: true, title: 'Long lists are virtualized', fix: 'Past 120 rows use ListPane or @parasolui/ui/list.' },
	{ id: 'app-raw-value', rule: 59, level: 'error', kit: true, title: 'App CSS uses the tokens', fix: 'Use the tokens (--parasol-*) for lengths, font weights and line heights.' },
	{ id: 'app-outline', rule: 59, level: 'error', kit: true, title: 'Apps don\'t write their own outline', fix: "The focus ring is the kit's (rule 24): don't write one in an app. For a ring drawn inside, add class parasol-focus-inset; for a container that only holds focus, data-focus-park." },
	{ id: 'app-button-hover', rule: 59, level: 'error', kit: true, title: 'Apps don\'t style their own button hover', fix: 'Use the kit Button, or --parasol-icon-hover-bg (rule 45).' },
	{ id: 'type-scale', rule: 62, level: 'error', kit: true, title: 'Font sizes come from the type scale', fix: 'Use --parasol-type-caption / label / body / title / heading, or text-caption … text-heading.' },
	{ id: 'color-literal', rule: 69, level: 'error', title: 'No color literals outside the token files', fix: 'Use a custom property from the project\'s token or theme file. Real data colors (user swatches, a chart palette) live in one `*.palette.ts` module or a file marked `palette-data: <what>`.', kitFix: 'Use a token: var(--parasol-…) / var(--color-…) or a token class (bg-background, text-muted-foreground, border-border). No token for it? Add a semantic one in packages/tokens. Data colors live in a `*.palette.ts` module or a file marked `palette-data: <what>`.' },
	{ id: 'unguarded-link', rule: 75, level: 'error', title: 'A link from data goes through the guard', fix: "Pass the value through a link guard first: `webHref` from '@parasolui/ui/value' (or the repo's own safeHref), and show it as text when the guard says no. A link the code can vouch for takes a `link-ok: <reason>` comment.", kitFix: "Pass the value through `webHref` from '@parasolui/ui/value' (the editor's `safeHref` inside @parasolui/editor) and show it as text when it says no. A link the code can vouch for takes a `link-ok: <reason>` comment." },
	{ id: 'min-text-size', rule: 92, level: 'error', title: 'No text below the floor (12px)', fix: "Text is 12px or larger: the floor is the type scale's smallest step. Move it up to 12 (or a step of the repo's own scale that is), and make a count or a label read through weight, color or place instead of a smaller size. A real exception takes a `small-text-ok: <reason>` comment.", kitFix: "Use text-caption / --parasol-type-caption (12, the floor, --parasol-type-min) or a larger step, and make a count or a label read through weight, color or place instead of a smaller size. A real exception takes a `small-text-ok: <reason>` comment." },
	{ id: 'toolbar-fit', rule: 58, level: 'warn', title: 'A bar with a switcher steps down instead of clipping', fix: "Measure the bar and give it smaller forms (icons only, a search button, the switcher as a menu, rare actions in a ⋯ menu): copy Parasol UI's fit-bar.ts (packages/ui/src/fit-bar.ts, one file, imports only svelte) or use a container query. A bar that can't run out of room takes a `fit-ok: <reason>` comment.", kitFix: "Use a bar that fits itself: PageHeader's actions or a ListToolbar, where SegmentedControl and BarButton step down on their own. For a bar of your own, put `fitBar` from '@parasolui/ui/toolbar' on it and `provideBarStep(() => step)` (or let SegmentedControl's `labels` / `collapsed` read the step) (rule 58). A bar that can't run out of room takes a `fit-ok: <reason>` comment." },
	{ id: 'ui-text-selectable', rule: 107, level: 'warn', title: 'UI text is never selectable', fix: "Chrome (headings, labels, buttons, rows, bars, menus, tabs) is `user-select: none`; content (text fields, editors, prose, code) stays selectable. Don't turn selection back on for chrome with `user-select: text|all|auto` or a `select-text` class. A read-only value worth copying goes in its own element marked `data-selectable`. A real exception takes a `select-ok: <reason>` comment.", kitFix: "The kit's base CSS makes .parasol-desktop `user-select: none` and turns it back on for inputs, editors, .parasol-prose, pre, code and [data-selectable] (rule 107). Don't turn it on for chrome; mark a value worth copying `data-selectable`. A real exception takes a `select-ok: <reason>` comment." },
	{ id: 'locked-root', rule: 95, level: 'warn', title: 'The page never scrolls or bounces; panes do', fix: 'An app root that fills the window (html, body { height: 100% }) also sets `overflow: hidden` and `overscroll-behavior: none` on html and body, so the page never scrolls, scrolls sideways or rubber-bands. A document meant to scroll takes a `root-ok: <reason>` comment.', kitFix: 'Use DesktopShell with fill="window" (it locks html and body while mounted), and set `overflow: hidden; overscroll-behavior: none` on html, body in the root stylesheet too. A document meant to scroll takes a `root-ok: <reason>` comment.' },
	{ id: 'label-now', rule: 94, level: 'warn', title: 'An on/off command is named for what it will do now', fix: 'Name the command for its next step: "Hide captions" while they show, "Show captions" while they don\'t (Show / Hide, Turn on / Turn off, Expand / Collapse). An action keeps its both-states `label` for docs and adds `labelNow: () => …`; a button or tooltip reads the state. A real exception takes a `label-ok: <reason>` comment.', kitFix: 'Give the action `labelNow` beside `label` and read names through `labelOf` from @parasolui/ui/actions (ContextMenu.Actions does). A real exception takes a `label-ok: <reason>` comment.' },
	{ id: 'label-standard', rule: 111, level: 'warn', title: 'A thing has the name people already know', fix: 'Use the name other apps use for it ("Manual", "Low → High"), not a new descriptive one, and plain words rather than chatbot ones ("Seamlessly", "Leverage"). The names already corrected are in packages/checks/src/names.mjs; add one there when another is corrected. A real exception takes a `name-ok: <reason>` comment.', kitFix: 'Use the name other apps use for it ("Manual", "Low → High"), not a new descriptive one, and plain words rather than chatbot ones. The names already corrected are in packages/checks/src/names.mjs. A real exception takes a `name-ok: <reason>` comment.' },
	{ id: 'us-spelling', rule: 112, level: 'warn', title: 'UI text and docs are US English', fix: 'Spell what a person reads the US way: Color, Center, Behavior, Favorite, Gray, Canceled, Customize, Catalog. Change only the words people read: an identifier, a stored key, a CSS name or an API field keeps its spelling. A quoted name or a person\'s own words take a `spelling-ok: <reason>` comment.' },
	{ id: 'field-height', rule: 113, level: 'warn', title: 'A text field is a comfortable height', fix: "A field a person types into (a text, password, search or number field, an API key, and the Select or Combobox trigger in the same form) is at least 32px tall: the medium control height, never the small one. Leave the kit's fields at their default size or set `height: var(--parasol-control-h-md)`; give a badge or button on the field's line the same height. A field that edits in place in a dense row (a table cell) takes a `field-ok: <reason>` comment.", kitFix: "Leave the kit's Input, SearchField and Select.Trigger at their default size (32px), or set `height: var(--parasol-control-h-md)` (`-lg` for a page's main search), never `--parasol-control-h-sm`. A Badge or Button on the field's line gets `height: var(--parasol-control-h-md)` too. A field that edits in place in a dense row (a table cell) takes a `field-ok: <reason>` comment." },
	{ id: 'raw-img', rule: 49, level: 'warn', kit: true, title: 'A picture is the kit Media', fix: "Use `import Media from '@parasolui/ui/media'` (`maxSize`, `maxHeight`, `radius`, `lightbox`): its frame, inset, loading and failed states. A deliberate exception gets an `img-ok: <reason>` comment." },
	{ id: 'own-menu-row', rule: 102, level: 'error', kit: true, title: 'A menu row is the kit\'s menu row', fix: "A list or menu row that keys move (role option or menuitem) gets its highlight from the kit, not a class picked by hand: give the row `menuItemClass` (@parasolui/ui/overlay) and `data-highlighted` on the active one, inside a `menuSurfaceClass` surface with `data-slot` and `data-parasol-menu`; or use DropdownMenu, Select or the Combobox. A real exception takes a `menu-ok: <reason>` comment." },
	{ id: 'single-choice-menu', rule: 80, level: 'error', kit: true, title: 'Picking one option closes the menu', fix: "A menu row that picks one option from a list is the kit's `DropdownMenu.RadioItem` (or `ContextMenu.RadioItem`) in a `RadioGroup`: a pick closes the whole menu, submenu and parent, and focus goes back to the button that opened it. Don't draw the current choice's check on a plain Item, give a row role=\"menuitemradio\" by hand, or pass `closeOnSelect`. An on/off row with a check is a `CheckboxItem`, which stays open. A choice that previews in place while the menu stays open takes `livePreview=\"<reason>\"`. A real exception takes a `choice-ok: <reason>` comment." },
	{ id: 'sidebar-icon-column', rule: 35, level: 'error', kit: true, title: 'Sidebar icons stay on one column', fix: "Don't move a sidebar row's icon (a margin, an inset or a transform on .parasol-sidebar-icon): every row's icon, the footer's included, sits on the column the kit puts it on. Draw a tile or badge round the icon (a box-shadow, an outline) instead of making room for one. A real exception takes an `edge-ok: <reason>` comment." },
	{ id: 'pane-bar-height', rule: 90, level: 'warn', title: 'Pane bars are one height', fix: "A pane's top or bottom bar (a header, toolbar, footer or status bar) is the one height every pane's bar of that kind shares, set with `height` from one custom property (e.g. --pane-head-h, --pane-foot-h), not its own number, a min-height a control can stretch, or padding round its contents. A bar that sits beside no other pane takes a `bar-ok: <reason>` comment.", kitFix: "Use the kit's bars (PaneFoot for a footer or status bar; PageHeader, ListHeader, DetailPanel, Sidebar for a top bar), or set `height: var(--parasol-pane-head-h)` / `height: var(--parasol-pane-foot-h)` exactly (rule 90). A bar that sits beside no other pane takes a `bar-ok: <reason>` comment." },
	{ id: 'menu-width', rule: 115, level: 'error', kit: true, title: 'A menu is as wide as its widest option', fix: "Give a menu a minimum width (`min-w-56`), not a fixed one (`w-56`): it grows to its widest row, and the kit caps it at 20rem (or the window's width when that's narrower). A menu that must be wider takes `wide`, not its own `max-w-*`; a row of user-created text uses `DropdownMenu.ItemText`, which ends in \"…\" with the whole text in a tooltip. A menu with a search field is never narrower than its placeholder. A real exception takes a `width-ok: <reason>` comment." },
	{ id: 'raw-button', rule: 70, level: 'error', kit: true, title: 'Buttons are the kit Button', fix: "Use `import { Button } from '@parasolui/ui/button'`. A list row, tab or radio gets its role; a deliberate exception gets a `button-ok: <reason>` comment." },
]
export const lintById = new Map(LINTS.map((l) => [l.id, l]))

/** Line number (1-based) of an offset in `text`. */
const lineAt = (text, offset) => text.slice(0, offset).split('\n').length
/** A match, trimmed to one short line for a report. */
const brief = (s, n = 90) => s.split('\n')[0].trim().replace(/\s+/g, ' ').slice(0, n)

// ── Type scale (rule 62) ──────────────────────────────────────────────────────────────────────
const RAW_FONT_SIZE = /(?:^|[;{\s"'])font-size\s*:\s*[\d.]+(?:px|rem)\b/g
const TW_TEXT_SIZE = /(?:^|[\s"'`:!(])text-(?:\[(?:length:)?[\d.]+(?:px|rem)\]|(?:xs|sm|base|lg|[2-9]?xl))(?![\w-])/g
/** The Tailwind / token sizes that are not the five steps: --text-xs/sm/base/xl and --parasol-font-size-N. */
const OLD_SIZE_VAR = '--(?:text-(?:xs|sm|base|lg|xl|[2-9]xl)|parasol-font-size-\\d+)'
/** `font-size: var(--text-sm)`, `font-size: calc(var(--parasol-font-size-13) * ...)`. */
const SIZE_VAR_FONT_SIZE = new RegExp('(?:^|[;{\\s"\'])font-size\\s*:\\s*[^;}"\']*var\\(\\s*' + OLD_SIZE_VAR + '\\s*[,)]', 'g')
/** A size custom property (`--parasol-input-text-size`, `--parasol-date-day-text`, `--parasol-menu-text`, `--text-xs` ...) given a raw px/rem or an old size variable. */
const SIZE_PROP_NAME = '--(?:text-[a-z0-9]+|[\\w-]*(?:-text|-text-size|-font-size|-title-size|-message-size|-label-size))'
const SIZE_PROP = new RegExp('(?:^|[;{\\s])' + SIZE_PROP_NAME + '\\s*:\\s*[^;}]*?(?:\\b[\\d.]+(?:px|rem)\\b|var\\(\\s*' + OLD_SIZE_VAR + '\\s*[,)])', 'gm')
/** Rule 62: font sizes outside the five-step type scale (raw px/rem, Tailwind steps, old size variables, size custom properties, inline styles). */
function typeScale(rel, text) {
	if (/\.stories\./.test(rel)) return []
	const found = []
	const scan = (source, at, patterns) => {
		for (const re of patterns) for (const m of source.matchAll(re)) found.push({ line: lineAt(text, at + m.index + m[0].search(/\S/)), what: brief(m[0]) })
	}
	for (const b of styleBlocksAt(rel, text)) scan(b.css.replace(/\/\*[\s\S]*?\*\//g, blank), b.at, [RAW_FONT_SIZE, SIZE_VAR_FONT_SIZE, SIZE_PROP])
	// Markup, inline styles and strings: everything outside <style>.
	if (!/\.(css|scss)$/.test(rel)) scan(text.replace(/<style[^>]*>[\s\S]*?<\/style>/g, blank), 0, [TW_TEXT_SIZE, RAW_FONT_SIZE, SIZE_VAR_FONT_SIZE])
	return found.sort((a, b) => a.line - b.line)
}

// ── The text floor (rule 92) ──────────────────────────────────────────────────────────────────
/**
 * The smallest text anywhere, in px: the type scale's caption step, `--parasol-type-min`
 * (font.floor.min in packages/tokens; checks.test.ts holds the two together).
 */
export const MIN_TEXT_PX = 12
/** The kit's steps and size tokens in px, so `calc(var(--parasol-type-caption) * 0.8)` can be read. */
const SIZE_TOKEN_PX = { 'parasol-type-min': 12, 'parasol-type-caption': 12, 'parasol-type-label': 13, 'parasol-type-body': 14, 'parasol-type-title': 16, 'parasol-type-heading': 20, 'tx-size_xs': 11.136, 'tx-size_s': 11.84 }
const KEYWORD_PX = { 'xx-small': 9, 'x-small': 10 }
const SMALL_TEXT_OK = /(?:\/\*|<!--|\/\/)\s*small-text-ok:\s*\S/
const SMALL_TEXT_EXEMPT = [/\.(?:test|spec)\.(?:svelte|ts|js)$/, /(?:^|\/)(?:__tests__|fixtures?|tests|e2e)\//]

/** Splits a function's arguments at its top-level commas. */
function topArgs(s) {
	const out = []
	let depth = 0
	let from = 0
	for (let i = 0; i < s.length; i++) {
		if (s[i] === '(') depth++
		else if (s[i] === ')') depth--
		else if (s[i] === ',' && depth === 0) {
			out.push(s.slice(from, i))
			from = i + 1
		}
	}
	out.push(s.slice(from))
	return out.map((a) => a.trim())
}

/**
 * The px a font-size value comes to, or null when it can't be told from the text (em, %, a
 * variable the lint doesn't know). Reads px / rem / pt, the kit's size tokens and
 * `--parasol-font-size-N`, `calc(a * n)` and `calc(a / n)`, min(), max(), clamp() (its lower bound)
 * and var() fallbacks; `--parasol-font-scale` and other unknown factors count as their fallback, or 1.
 */
export function textPx(value) {
	const v = value.replace(/!important/g, '').trim()
	let m
	if ((m = /^([\d.]+)(px|rem|pt)?$/.exec(v))) return m[2] === 'rem' ? Number(m[1]) * 16 : m[2] === 'pt' ? (Number(m[1]) * 4) / 3 : m[2] ? Number(m[1]) : null
	if (v in KEYWORD_PX) return KEYWORD_PX[v]
	if ((m = /^var\(\s*--([\w-]+)\s*(?:,([\s\S]*))?\)$/.exec(v))) {
		if (m[1] in SIZE_TOKEN_PX) return SIZE_TOKEN_PX[m[1]]
		const n = /^parasol-font-size-(\d+)$/.exec(m[1])
		if (n) return Number(n[1])
		return m[2] != null ? textPx(m[2]) : null
	}
	if ((m = /^(calc|min|max|clamp)\(([\s\S]*)\)$/.exec(v))) {
		if (m[1] === 'calc') return calcPx(m[2])
		const args = topArgs(m[2]).map(textPx)
		if (m[1] === 'clamp') return args[0]
		const known = args.filter((a) => a != null)
		if (m[1] === 'min') return known.length ? Math.min(...known) : null
		// max(): below the floor only when every argument is known and below it.
		return known.length === args.length ? Math.max(...known) : known.some((a) => a >= MIN_TEXT_PX) ? Math.max(...known) : null
	}
	return null
}
/** `a * n`, `n * a`, `a / n` inside calc(); a factor that is a variable counts as its fallback, or 1. */
function calcPx(body) {
	const factor = (s) => {
		const t = s.trim()
		if (/^[\d.]+$/.test(t)) return Number(t)
		const f = /^var\(\s*--[\w-]+\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(t)
		return f ? Number(f[1] ?? 1) : null
	}
	let depth = 0
	for (let i = 0; i < body.length; i++) {
		const c = body[i]
		if (c === '(') depth++
		else if (c === ')') depth--
		else if (depth === 0 && (c === '*' || c === '/')) {
			const [a, b] = [body.slice(0, i), body.slice(i + 1)]
			if (c === '/') {
				const size = textPx(a.trim())
				const n = factor(b)
				return size != null && n ? size / n : null
			}
			const [size, n] = textPx(a.trim()) != null ? [textPx(a.trim()), factor(b)] : [textPx(b.trim()), factor(a)]
			return size != null && n != null ? size * n : null
		}
	}
	return textPx(body.trim())
}

const FONT_SIZE_DECL = /(?:^|[;{\s"'`])font-size\s*:\s*([^;{}"'`\n]+)/g
const FONT_SHORTHAND = /(?:^|[;{\s"'`])font\s*:\s*([^;{}"'`\n]+)/g
const SIZE_PROP_DECL = new RegExp('(?:^|[;{\\s])(' + SIZE_PROP_NAME + ')\\s*:\\s*([^;{}\\n]+)', 'gm')
const TW_ARBITRARY_SIZE = /(?:^|[\s"'`:!(])text-\[(?:length:)?([^\]\s"'`]+)\]/g
const STYLE_DIRECTIVE = /\sstyle:font-size(?:\|important)?=(?:"([^"]*)"|'([^']*)'|\{\s*['"`]([^'"`]*)['"`]\s*\})/g
const SVG_FONT_SIZE = /\sfont-size=(?:"([\d.]+(?:px)?)"|\{\s*([\d.]+)\s*\})/g
/** The size part of a `font:` shorthand (`600 10px/1.2 Geist`), or null. */
const shorthandSize = (v) => /(?:^|\s)((?:[\d.]+(?:px|rem|pt))|xx-small|x-small|var\([^)]*\)|calc\([^;]*?\))(?=\s*\/|\s+[\w"'-])/.exec(v.trim())?.[1] ?? null

/**
 * Rule 92: text smaller than the floor, `{ line, what }`. A font-size (CSS, inline style, a
 * script string, `style:font-size`), a `font:` shorthand, a size custom property
 * (`--badge-font-size: 10px`), Tailwind `text-[10px]`, an SVG `font-size="9"`, or a token below
 * the floor (`--parasol-font-size-11`, `--tx-size_xs`). A real exception takes a
 * `small-text-ok: <reason>` comment on the line or within the three lines above it.
 */
export function smallText(rel, text) {
	if (!EXT.test(rel) || SMALL_TEXT_EXEMPT.some((re) => re.test(rel))) return []
	const lines = text.split('\n')
	const found = []
	const consider = (at, value, what) => {
		const px = textPx(value.trim())
		if (px == null || px >= MIN_TEXT_PX - 0.01) return
		const line = lineAt(text, at)
		if ([0, 1, 2, 3].some((back) => SMALL_TEXT_OK.test(lines[line - 1 - back] ?? ''))) return
		found.push({ line, what: `${brief(what.replace(/^[^\w-]+/, ''), 70)} (${Math.round(px * 100) / 100}px)` })
	}
	const scanCss = (css, at, props) => {
		for (const m of css.matchAll(FONT_SIZE_DECL)) consider(at + m.index + m[0].search(/\S/), m[1], m[0])
		for (const m of css.matchAll(FONT_SHORTHAND)) {
			const size = shorthandSize(m[1])
			if (size) consider(at + m.index + m[0].search(/\S/), size, m[0])
		}
		if (props) for (const m of css.matchAll(SIZE_PROP_DECL)) consider(at + m.index + m[0].search(/-/), m[2], m[0])
	}
	const isCss = /\.(css|scss)$/.test(rel)
	for (const b of styleBlocksAt(rel, text)) scanCss(b.css.replace(/\/\*[\s\S]*?\*\//g, blank), b.at, true)
	if (!isCss) {
		// Markup, inline styles and script strings: everything outside <style>, comments kept out.
		const rest = text.replace(/<style[^>]*>[\s\S]*?<\/style>/g, blank).replace(/<!--[\s\S]*?-->/g, blank)
		scanCss(rest, 0, false)
		for (const m of rest.matchAll(TW_ARBITRARY_SIZE)) consider(m.index + m[0].indexOf('text-'), m[1].replace(/_/g, ' '), m[0].trim())
		for (const m of rest.matchAll(STYLE_DIRECTIVE)) consider(m.index + 1, m[1] ?? m[2] ?? m[3], m[0].trim())
		for (const m of rest.matchAll(SVG_FONT_SIZE)) consider(m.index + 1, m[1] ? (m[1].endsWith('px') ? m[1] : `${m[1]}px`) : `${m[2]}px`, m[0].trim())
	}
	const seen = new Set()
	return found.filter((f) => !seen.has(`${f.line} ${f.what}`) && seen.add(`${f.line} ${f.what}`)).sort((a, b) => a.line - b.line)
}

// ── Unstyled scrollbars (rule 13) ───────────────────────────────────────────────────────────────
/** A file that styles scrollbars, or pulls in a stylesheet that does (the kit's, by name: each
 *  bundle, parasol.css, parasol-all-themes.css, either with -nested-looks, or parasol-one-theme.css, imports scrollbars.css). */
const STYLES_SCROLLBARS = /::-webkit-scrollbar\b|(?:^|[/'"(\s])scrollbars\.css\b|@parasolui\/ui\/styles\/(?:parasol|parasol-all-themes|(?:parasol|parasol-all-themes)-nested-looks|parasol-one-theme)\.css\b/
export const stylesScrollbars = (text) => STYLES_SCROLLBARS.test(text)
const CSS_SCROLLER = /(?:^|[;{\s"'])overflow(?:-[xy])?\s*:\s*(?:auto|scroll)\b/g
const TW_SCROLLER = /(?:^|[\s"'`:!])overflow-(?:[xy]-)?(?:auto|scroll)(?![\w-])/g
/** Rule 13: each scroller (overflow auto / scroll, in CSS or Tailwind) when nothing styles the scrollbar. */
function unstyledScrollbars(rel, text) {
	if (!/\.(svelte|css|scss|html)$/.test(rel) || stylesScrollbars(text)) return []
	const plain = text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, blank)
	const found = []
	for (const re of [CSS_SCROLLER, TW_SCROLLER]) for (const m of plain.matchAll(re)) found.push({ line: lineAt(text, m.index + m[0].search(/[a-z]/)), what: brief(m[0]) })
	return found.sort((a, b) => a.line - b.line)
}

const RULES = [
	{
		id: 'no-dashed-borders',
		re: /\b(?:border|outline)(?:-[a-z]+)*\s*:[^;\n]*\b(?:dashed|dotted)\b|\b(?:border|outline)-(?:dashed|dotted)\b/,
	},
	{
		id: 'text-roles',
		re: /(?:^|[\s"'`:!])text-parasol-(?:gray|accent)-(?:\d+|primary|hover)\b/,
	},
	{
		// Either one switches Chrome's ::-webkit-scrollbar styling off and draws a track (rule 13).
		id: 'no-scrollbar-track',
		re: /\bscrollbar-(?:width\s*:\s*thin|color\s*:)/,
	},
	{
		// A bare "Search" placeholder, or a component default of one (rule 43).
		id: 'bare-search-placeholder',
		re: /\b[pP]laceholder\s*[=:]\s*\{?\s*["'`]Search(?:\.\.\.|…)?["'`]/,
	},
	{
		id: 'no-dead-key-handler',
		re: /onkeydown=\{\s*\(\)\s*=>\s*(?:null|undefined|\{\s*\})\s*\}/,
	},
	{
		// Shortcuts are one chip per key, drawn only by ShortcutKeys.svelte (rule 16).
		id: 'shortcut-keys',
		re: /<kbd\b/,
		only: [/\.svelte$/],
		// ShellTooltipHost draws the same chip without the host's key map.
		allow: [/(?:^|\/)ShortcutKeys\.svelte$/, /(?:^|\/)ShellTooltipHost\.svelte$/],
	},
]
const HARDCODED_TEXT_COLOR =
	/(?:^|[^-\w])color:\s*(?:#[0-9a-fA-F]{3,8}\b|rgba?\(|(?:white|black|gray|grey)\b)|(?:^|[\s"'`:!])text-\[(?:#|rgb)/g

const LAYOUT_PROP = '(?:min-|max-)?(?:width|height)|padding(?:-[a-z]+)*|margin(?:-[a-z]+)*|left|top|right|bottom|inset(?:-[a-z]+)*|grid-template(?:-[a-z]+)*'
const LAYOUT_TRANSITION = new RegExp(`\\btransition(?:-property)?\\s*:[^;{}"'\`]*(?<![-\\w])(?:${LAYOUT_PROP})(?![-\\w])`, 'g')
const SVELTE_SLIDE = /\bimport\s*\{[^}]*\bslide\b[^}]*\}\s*from\s*['"]svelte\/transition['"]|\b(?:transition|in|out):slide\b/g
// `transition: all …`, a shorthand that starts with its duration (no property, so all), or
// Tailwind's `transition-all`. A mention in backticks (a comment quoting it) doesn't count.
const TRANSITION_ALL = /(?<!`)\btransition(?:-property)?\s*:\s*(?:all\b|(?:[\d.]+m?s|var\(--[\w-]+\))(?=[\s;,'"`]))|(?<![-\w])transition-all(?![-\w])/g
/** Rule 12: each place a layout property (or all) is transitioned, or svelte's `slide` is used. */
const LAYOUT_OK = /(?:\/\*|<!--|\/\/)\s*layout-ok:\s*\S/

function layoutTransitions(rel, text) {
	if (!/\.(svelte|css|scss|ts)$/.test(rel)) return []
	const lines = text.split('\n')
	const ok = (line) => [0, 1, 2, 3].some((back) => LAYOUT_OK.test(lines[line - 1 - back] ?? ''))
	const found = []
	for (const re of [LAYOUT_TRANSITION, SVELTE_SLIDE, TRANSITION_ALL]) for (const m of text.matchAll(re)) {
		const line = lineAt(text, m.index)
		if (re !== SVELTE_SLIDE && ok(line)) continue
		found.push({ line, what: brief(m[0]) })
	}
	return found.sort((a, b) => a.line - b.line)
}

/** Each opening tag in a Svelte file: its text and line. Braces and quotes are skipped, so
 *  `=>` inside an attribute doesn't end the tag. */
function* openingTags(text) {
	for (let i = text.indexOf('<'); i >= 0; i = text.indexOf('<', i + 1)) {
		if (!/[a-zA-Z]/.test(text[i + 1] ?? '')) continue
		let depth = 0
		let quote = null
		let j = i + 1
		for (; j < text.length; j++) {
			const c = text[j]
			if (quote) {
				if (c === quote) quote = null
			} else if (c === '"' || c === "'" || c === '`') quote = c
			else if (c === '{') depth++
			else if (c === '}') depth--
			else if (c === '>' && depth === 0) break
		}
		yield { tag: text.slice(i, j + 1), line: text.slice(0, i).split('\n').length }
	}
}

const ROW_ROLE = /\brole=["'](?:option|menuitem|menuitemcheckbox|menuitemradio)["']/
const ENTER_HANDLER = /\bon(?:mouseenter|mouseover|pointerenter|pointerover)=/
const MOVE_HANDLER = /\bon(?:mousemove|pointermove)=/

/** Rule 21: list rows take the active row only from a real pointer move. */
function pointerIntent(rel, text, kit) {
	if (!rel.endsWith('.svelte')) return []
	const found = []
	for (const { tag, line } of openingTags(text)) {
		if (!ROW_ROLE.test(tag)) continue
		if (ENTER_HANDLER.test(tag)) found.push({ line, what: `a list row takes the active row on enter/over (${brief(tag, 80)})` })
		else if (kit && MOVE_HANDLER.test(tag) && !/\bpointerIntent\b/.test(text)) found.push({ line, what: `a list row moves the active row on pointer move without pointerIntent on its list (${brief(tag, 80)})` })
	}
	return found
}

const TITLE_ATTR = /\stitle(?:=|\s|\/|>|$)/
/** Elements and kit components where `title` draws a native tooltip (rule 23). */
const TITLE_TOOLTIP_TAG = /^<(?:(?!iframe\b)[a-z][a-z0-9-]*|svelte:element|Button|Dialog\.(?:Action|Cancel|Close))\b/

/** Rule 23: a native `title` on an element (or a kit Button) is a native tooltip. */
function nativeTooltips(rel, text) {
	if (!rel.endsWith('.svelte')) return []
	const found = []
	for (const { tag, line } of openingTags(text.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank))) {
		if (!TITLE_TOOLTIP_TAG.test(tag) || /^<(?:title|svg|link|abbr)\b/.test(tag) || !TITLE_ATTR.test(tag.replace(/\{(?:[^{}]|\{[^{}]*\})*\}|"[^"]*"|'[^']*'/g, '$'))) continue
		found.push({ line, what: `a native title tooltip (${brief(tag, 80)})` })
	}
	return found
}

/** A list written out in the file (`[…]` in place, or a `const` set to an array literal there): it can't grow past what is typed. */
function fixedList(text, expr) {
	if (expr.startsWith('[')) return true
	if (!/^[A-Za-z_$][\w$]*$/.test(expr)) return false
	return new RegExp(`\\bconst\\s+${expr.replace(/\$/g, '\\$')}\\b[^=\\n]*=\\s*\\[`).test(text)
}

/** Rule 39: a listbox drawn with {#each} renders every row; one of data can pass 120. */
function virtualize(rel, text) {
	if (!rel.endsWith('.svelte') || /\bListPane\b|@parasolui\/ui\/virtual|\.\.\/virtual'|\bwindowOf\b/.test(text)) return []
	const found = []
	for (const { tag, line } of openingTags(text)) {
		if (!/\brole=["']listbox["']/.test(tag) || tag.endsWith('/>')) continue
		const from = offsetOf(text, tag, line) + tag.length
		const each = /\{#each\s+([^\s}]+)/.exec(text.slice(from, from + 600))
		if (!each || fixedList(text, each[1])) continue
		found.push({ line, what: `a listbox renders every row with {#each} (${brief(tag, 80)})` })
	}
	return found
}

// ── Keyboard and screen readers ──────────────────────────────────────────────────────────────
/** The one escape for outline-none and hover-reveal: a comment `focus-ok: <reason>` (CSS block
 *  comment, markup `<!-- -->`, script `//`) inside the flagged rule or tag, or in the three lines above it.
 *  The reason says how keyboard focus is shown instead, or why nothing needs to show. */
const FOCUS_OK = /(?:\/\*|<!--|\/\/)\s*focus-ok:\s*\S/
function focusOk(text, line, chunk = '') {
	if (FOCUS_OK.test(chunk)) return true
	const lines = text.split('\n')
	return [1, 2, 3, 4].some((back) => FOCUS_OK.test(lines[line - back] ?? ''))
}

const FOCUS_PAIR = /\b(?:group-focus-within|group-focus-visible|focus-within|focus-visible|peer-focus-visible)(?:\/[\w-]+)?:/
const HOVER_REVEAL = /group-hover(?:\/[\w-]+)?:(?:opacity-(?!0\b)\d+|visible|pointer-events-auto)|(?:^|[\s"'`])hover:opacity-100/
const HIDDEN_BASE = /(?:^|[\s"'`:!])(?:opacity-0|invisible)\b/

/** Where `needle` (a tag taken from `text`) starts, searching from its reported line. */
function offsetOf(text, tag, line) {
	return text.indexOf(tag, text.split('\n').slice(0, line - 1).join('\n').length)
}
/** Pattern 5: a reveal on hover needs the same reveal on focus. */
function hoverRevealHits(rel, text) {
	const found = []
	if (/\.(svelte|ts|js)$/.test(rel)) {
		// Svelte: per opening tag. Others: per string literal.
		const chunks = rel.endsWith('.svelte')
			? [...openingTags(text)].map(({ tag, line }) => ({ chunk: tag, line }))
			: [...text.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n]){8,400})\1/g)].map((m) => ({ chunk: m[2], line: text.slice(0, m.index).split('\n').length }))
		for (const { chunk, line } of chunks) {
			if (!HIDDEN_BASE.test(chunk) || !HOVER_REVEAL.test(chunk) || FOCUS_PAIR.test(chunk) || focusOk(text, line, chunk)) continue
			found.push(`${rel}:${line}  [hover-reveal]  revealed on hover only, no focus-within pair (${chunk.split('\n')[0].trim().slice(0, 80)}).`)
		}
	}
	if (/\.(svelte|css|scss)$/.test(rel)) {
		const blocks = styleBlocksAt(rel, text)
		for (const { css, at } of blocks) {
			for (const m of css.matchAll(/(?<![^{}@])([^{}@]+)\{([^{}]*)\}/g)) {
				const selector = m[1]
				if (!/:hover\b/.test(selector) || !/(?:^|[;\s])(?:opacity\s*:\s*(?:1|0?\.[5-9]\d*)|visibility\s*:\s*visible)(?![\w.])/.test(m[2])) continue
				if (/:focus-within|:focus-visible/.test(selector)) continue
				const line = lineAt(text, at + m.index + m[0].search(/\S/))
				if (focusOk(text, line, m[0])) continue
				found.push(`${rel}:${line}  [hover-reveal]  CSS reveals on :hover with no :focus-within (${selector.trim().replace(/\s+/g, ' ').slice(0, 80)}).`)
			}
		}
	}
	return found
}
const ICON_BUTTON_TAG = /^<(?:Button|KitButton)\b/
const ICON_SIZE = /\bsize=(?:"icon[a-z-]*"|\{\s*['"]icon[a-z-]*['"]\s*\})/
const BUTTON_NAME = /\b(?:aria-label|ariaLabel|aria-labelledby|label|title)=|@attach\s+(?:\w+\.)?\w*[tT]ooltip|\btooltip=|\{\s*\.\.\./

/** Pattern 6: an icon-only kit Button needs a name (a tooltip only draws on hover). */
function iconButtonNameHits(rel, text) {
	if (!rel.endsWith('.svelte')) return []
	const found = []
	for (const { tag, line } of openingTags(text)) {
		if (!ICON_BUTTON_TAG.test(tag) || !ICON_SIZE.test(tag) || BUTTON_NAME.test(tag)) continue
		const name = tag.match(/^<(\w+)/)[1]
		const start = offsetOf(text, tag, line)
		const close = text.indexOf(`</${name}>`, start)
		const inner = tag.endsWith('/>') || close < 0 ? '' : text.slice(start + tag.length, close)
		if (/sr-only|aria-label=/.test(inner)) continue
		found.push(`${rel}:${line}  [icon-button-name]  icon-only Button without a name (${tag.split('\n')[0].trim().slice(0, 80)}). Add aria-label.`)
	}
	return found
}
/** A text field is a search when it says so (type="search") or its placeholder starts with
 *  Search or Find. A file with one needs a clear control somewhere in it (rule 9). */
const SEARCH_FIELD_TAG = /^<(?:input|Input)\b/
const SEARCHY = /\btype\s*=\s*["']search["']|\bplaceholder\s*=\s*\{?\s*["'`]?(?:Search|Find)\b/
const HAS_CLEAR = /\bClearButton\b|\bclearable\b|aria-label\s*=\s*["'{]?\s*["'`]?Clear\b|\b(?:ListSearch|SearchField|SearchInput)\b|clear-ok:/
function searchClears(rel, text) {
	if (!rel.endsWith('.svelte') || HAS_CLEAR.test(text)) return []
	const found = []
	for (const { tag, line } of openingTags(text)) {
		if (!SEARCH_FIELD_TAG.test(tag) || !SEARCHY.test(tag) || /\btype\s*=\s*["'](?:hidden|file)["']/.test(tag)) continue
		found.push({ line, what: brief(tag.split('\n')[0], 80) })
	}
	return found
}

// ── Placeholders end in an ellipsis (rule 77) ─────────────────────────────────────────────────
/** A base rule that gives every input the ellipsis (`input { text-overflow: ellipsis }`, or
 *  `@apply truncate`), or an import of the kit's stylesheet, which has one. */
const KIT_INPUT_CSS = /@parasolui\/ui\/styles\/(?:parasol|parasol-all-themes|(?:parasol|parasol-all-themes)-nested-looks|parasol-one-theme|kit)\.css\b/
export function stylesInputEllipsis(text) {
	if (KIT_INPUT_CSS.test(text)) return true
	const css = text.replace(/\/\*[\s\S]*?\*\//g, '')
	for (const m of css.matchAll(/(?<![^{};])([^{};]+)\{([^{}]*)\}/g)) {
		// Every input: `input`, `input:not(…)`, `input[type=…]`, `:where(input)`. A scoped rule (`.bar input`) is not a base rule.
		const selector = m[1].replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '')
		if (!selector.split(',').some((part) => /^(?::(?:where|is)\(\s*)?input(?![\w-])[^\s]*$/.test(part.trim()))) continue
		if (/(?:^|[;\s])text-overflow\s*:\s*ellipsis\b|@apply\b[^;]*(?<![\w-])(?:truncate|text-ellipsis)(?![\w-])/.test(m[2])) return true
	}
	return false
}
/** Does this file give the whole repo's inputs the ellipsis? A stylesheet's base rule, or any file
 *  that loads the kit's stylesheet (`import '@parasolui/ui/styles/parasol.css'` in main.ts counts). A
 *  component's own <style> is scoped to it, so it speaks only for its file. */
export const givesInputsEllipsis = (rel, text) => (/\.(css|scss)$/.test(rel) ? stylesInputEllipsis(text) : KIT_INPUT_CSS.test(text))
const ELLIPSIS_OK = /(?:\/\*|<!--|\/\/)\s*ellipsis-ok:\s*\S/
const NO_TEXT_TYPE = /\stype\s*=\s*["'](?:checkbox|radio|range|color|file|hidden|button|submit|reset|image)["']/
const HAS_PLACEHOLDER = /\splaceholder(?:\s*=|[\s/>])|\{placeholder\}/
const HAS_ELLIPSIS = /(?<![\w-])(?:truncate|text-ellipsis)(?![\w-])|text-overflow/
/** Rule 77: a raw `<input>` with a placeholder and nothing that ends it in "…", `{ line, what }`. */
function placeholderEllipsis(rel, text) {
	if (!/\.(svelte|html)$/.test(rel) || KIT_INPUT_CSS.test(text)) return []
	if ([...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].some((m) => stylesInputEllipsis(m[1]))) return []
	// Markup only: an `<input` in a script string or a comment is not an element.
	const markup = text.replace(/<!--[\s\S]*?-->/g, (c) => (ELLIPSIS_OK.test(c) ? c : blank(c))).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
	const lines = text.split('\n')
	const found = []
	for (const { tag, line } of openingTags(markup)) {
		if (!/^<input\b/.test(tag) || !HAS_PLACEHOLDER.test(tag) || NO_TEXT_TYPE.test(tag) || HAS_ELLIPSIS.test(tag)) continue
		if (ELLIPSIS_OK.test(tag) || [1, 2, 3].some((back) => ELLIPSIS_OK.test(lines[line - 1 - back] ?? ''))) continue
		found.push({ line, what: brief(tag, 80) })
	}
	return found
}

/** Pattern 3: a listbox holds only options and groups; no <button> inside. */
function listboxButtonHits(rel, text) {
	if (!rel.endsWith('.svelte')) return []
	const found = []
	for (const { tag, line } of openingTags(text)) {
		if (!/\brole=["']listbox["']/.test(tag) || tag.endsWith('/>')) continue
		const name = tag.match(/^<([\w:.-]+)/)?.[1]
		if (!name) continue
		const from = offsetOf(text, tag, line) + tag.length
		const re = new RegExp(`<(/?)${name.replace(/[.:]/g, '\\$&')}(?=[\\s>/])`, 'g')
		re.lastIndex = from
		let depth = 1
		let end = text.length
		for (let m = re.exec(text); m; m = re.exec(text)) {
			depth += m[1] ? -1 : 1
			if (depth === 0) {
				end = m.index
				break
			}
		}
		// A button that is itself an option (`<button role="option">`) is what a listbox holds.
		const inside = text.slice(from, end)
		const hasButton = openingTags(inside).some(
			({ tag: inner }) => /^<(?:button|Button|KitButton)\b/.test(inner) && !/\brole=["']option["']/.test(inner),
		)
		if (hasButton) {
			found.push(`${rel}:${line}  [listbox-button]  a role="listbox" contains a <button> (${tag.split('\n')[0].trim().slice(0, 80)}). Buttons go outside the listbox.`)
		}
	}
	return found
}
const OUTLINE_NONE_CSS = /(?:^|[;\s])outline(?:-style)?\s*:\s*(?:none|0)\s*(?:!important)?\s*(?:;|$)/
const FOCUS_REPLACEMENT_CSS = /(?:^|[;\s])(?:box-shadow|border(?:-[a-z]+)*|background(?:-color)?|filter)\s*:/
const OUTLINE_NONE_CLASS = /(?:^|[\s"'`:!])(?:(?:[\w-]+(?:\/[\w-]+)?|\[[^\]]+\]):)*outline-none(?=$|[\s"'`])/
const FOCUS_REPLACEMENT_CLASS = /\bparasol-focus(?:-inset|-within)?\b|\b(?:focus|focus-visible|focus-within|has-focus|has-focus-visible|has-\[:focus-visible\])(?:\/[\w-]+)?:(?:ring|border|bg|shadow|underline|outline-(?!none\b))|data-\[?focus/

/** Pattern 1: `outline: none` with no focus ring to replace it. */
function outlineNoneHits(rel, text) {
	const found = []
	if (/\.(svelte|css|scss)$/.test(rel)) {
		const blocks = styleBlocksAt(rel, text)
		for (const { css, at } of blocks) {
			for (const m of css.matchAll(/(?<![^{}@])([^{}@]+)\{([^{}]*)\}/g)) {
				if (!OUTLINE_NONE_CSS.test(m[2]) || FOCUS_REPLACEMENT_CSS.test(m[2])) continue
				const line = lineAt(text, at + m.index + m[0].search(/\S/))
				if (focusOk(text, line, m[0])) continue
				found.push(`${rel}:${line}  [outline-none]  outline: none with no focus replacement (${m[1].trim().replace(/\s+/g, ' ').slice(0, 80)}). Use the focus-ring tokens (.parasol-focus).`)
			}
		}
	}
	if (/\.(svelte|ts|js)$/.test(rel)) {
		const chunks = []
		const literals = (source, offset) => {
			for (const m of source.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n]){8,600})\1/g)) chunks.push({ chunk: m[2], line: text.slice(0, offset + m.index).split('\n').length })
		}
		if (rel.endsWith('.svelte')) {
			for (const { tag, line } of openingTags(text)) chunks.push({ chunk: tag, line })
			for (const m of text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) literals(m[1], m.index)
		} else literals(text, 0)
		for (const { chunk, line } of chunks) {
			if (!OUTLINE_NONE_CLASS.test(chunk) || FOCUS_REPLACEMENT_CLASS.test(chunk) || focusOk(text, line, chunk)) continue
			found.push(`${rel}:${line}  [outline-none]  outline-none with no focus replacement in the class list (${chunk.split('\n')[0].trim().slice(0, 80)}). Use .parasol-focus.`)
		}
	}
	return found
}
/**
 * Rule 24: one ring. A `focus-visible:ring-*` utility, or a `box-shadow: 0 0 0 Npx` halo in a
 * :focus / :focus-visible rule, draws a second ring next to the global outline (or a home-made
 * one instead of it). Text fields are the exception (design rule 8): their halo is the theme's field ring,
 * --parasol-focus-field-ring (--input-ring is its older name).
 */
const FOCUS_RING_CLASS = /(?:^|[\s"'`])(?:[\w-]+:)*(?:focus|focus-visible)(?:\/[\w-]+)?:ring-(?!0(?=$|[\s"'`])|input-ring\b)[\w[\]()/.-]+/
const FOCUS_SELECTOR = /:focus(?:-visible)?\b(?!-within)/
const HALO_SHADOW = /(?:^|[;\s])box-shadow\s*:([^;]*)/
function focusHaloHits(rel, text) {
	const found = []
	if (/\.(svelte|css|scss)$/.test(rel)) {
		const blocks = styleBlocksAt(rel, text)
		for (const { css, at } of blocks) {
			for (const m of css.matchAll(/(?<![^{}@])([^{}@]+)\{([^{}]*)\}/g)) {
				if (!FOCUS_SELECTOR.test(m[1])) continue
				const shadow = m[2].match(HALO_SHADOW)?.[1] ?? ''
				// A ring-shaped shadow: no offset or blur, a spread of 2px or more, not inset, not a field's halo.
				const ring = shadow
					.split(/,(?![^(]*\))/)
					.some((s) => !/\binset\b|--input-ring|--parasol-focus-field-ring/.test(s) && /^\s*0(?:px)?\s+0(?:px)?\s+0(?:px)?\s+([2-9]|\d{2,})(?:\.\d+)?px\b/.test(s))
				if (!ring) continue
				const line = lineAt(text, at + m.index + m[0].search(/\S/))
				if (focusOk(text, line, m[0])) continue
				found.push(`${rel}:${line}  [focus-halo]  a box-shadow ring on focus (${m[1].trim().replace(/\s+/g, ' ').slice(0, 80)}). Use the one ring (outline, --parasol-focus-ring-* tokens).`)
			}
		}
	}
	if (/\.(svelte|ts|js)$/.test(rel)) {
		const chunks = []
		if (rel.endsWith('.svelte')) {
			for (const { tag, line } of openingTags(text)) chunks.push({ chunk: tag, line })
			for (const m of text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))
				for (const l of m[1].matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n]){8,600})\1/g)) chunks.push({ chunk: l[2], line: text.slice(0, m.index + l.index).split('\n').length })
		} else {
			for (const l of text.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n]){8,600})\1/g)) chunks.push({ chunk: l[2], line: text.slice(0, l.index).split('\n').length })
		}
		for (const { chunk, line } of chunks) {
			// A field's halo (ring-input-ring) is design rule 8's, with its width (ring-3) beside it.
			if (!FOCUS_RING_CLASS.test(chunk) || /ring-input-ring/.test(chunk) || focusOk(text, line, chunk)) continue
			found.push(`${rel}:${line}  [focus-halo]  a focus ring utility stacks a second ring on the outline (${chunk.split('\n')[0].trim().slice(0, 80)}). Use the one ring (.parasol-focus).`)
		}
	}
	return found
}

// ── Pane bars (rule 90) ─────────────────────────────────────────────────────────────────
/** A selector for a pane's bar: a footer element, or a class named for a bar (tops are also checked live, pane-heads.spec.ts). */
const BAR_SELECTOR = /(?:^|[\s>+~,(])footer(?![\w-])|\.status(?![\w-])|\.(?:[\w-]*-)?(?:foot|footer|statusbar|status-bar|bottombar|bottom-bar|topbar|top-bar|pane-head|pane-header|titlebar|title-bar)(?![\w-])/
/** A height from the shared bar sizes: the pane tokens, the kit bar tokens, rule 90's expression, or one custom property. */
const SHARED_BAR_HEIGHT = /var\(--(?:parasol-pane-(?:head|foot)-h|parasol-bar-h-[\w-]+|[\w-]*(?:bar|head|foot|header|footer)-h(?:eight)?)\b|calc\(\s*var\(--parasol-control-h-md\)\s*\+\s*var\(--parasol-inset\)\s*\)|^(?:100%|auto|inherit|0)$/
const BAR_OK = /bar-ok:\s*\S/
/** Rule 90: a pane bar that sizes itself (its own height, a min-height, or padding round its contents). */
function paneBarHeights(rel, text) {
	if (/\.(?:stories|test|spec)\.|(?:^|\/)(?:tests?|e2e|fixtures?)\//.test(rel)) return []
	const found = []
	for (const { css, at } of styleBlocksAt(rel, text)) {
		const body = css.replace(/\/\*[\s\S]*?\*\//g, (c) => (BAR_OK.test(c) ? c : blank(c)))
		for (const m of body.matchAll(/(?<![^{}])([^{}]+)\{([^{}]*)\}/g)) {
			const selector = m[1].replace(/^[\s;]+/, '')
			const decls = m[2]
			// The bar itself: a selector whose last compound names a bar (not `.foot kbd`).
			const styled = selector.split(',').map((x) => ' ' + (x.trim().split(/\s*[\s>+~]\s*/).pop() ?? ''))
			if (/^@/.test(selector.trim()) || !styled.some((x) => BAR_SELECTOR.test(x)) || BAR_OK.test(decls) || BAR_OK.test(selector)) continue
			if (!/(?:^|[;\s])display\s*:\s*(?:inline-)?(?:flex|grid)\b/.test(decls)) continue
			const value = (prop) => decls.match(new RegExp('(?:^|[;\\s])' + prop + '\\s*:\\s*([^;]+)'))?.[1].trim()
			const height = value('height')
			const min = value('min-height')
			const pad = [value('padding'), value('padding-block'), value('padding-top'), value('padding-bottom')].filter(Boolean)
			const line = lineAt(text, at + m.index + m[0].search(/\S/))
			const name = brief(selector.trim(), 40)
			// A control's height (a badge, a chip) isn't a bar's.
			if (height && /--parasol-control-h-/.test(height) && !/--parasol-inset/.test(height)) continue
			if (height && !SHARED_BAR_HEIGHT.test(height)) found.push({ line, what: `${name} sets its own height (${brief(height, 40)})` })
			else if (!height && min && !/^0(?:px|rem)?$/.test(min)) found.push({ line, what: `${name} has a min-height (${brief(min, 70)}), which a taller control stretches` })
			else if (!height && !min && pad.some((p) => { const v = p.split(/\s+(?![^(]*\))/); return !/^0(?:px|rem)?$/.test(v[0]) })) found.push({ line, what: `${name} is sized by its padding` })
		}
	}
	return found
}

const SELECT_OK = /select-ok:\s*\S/
const SELECT_ON = /(?:^|[;\s])(?:-webkit-)?user-select\s*:\s*(?:text|all|auto|contain)\b/
/** A compound that names chrome: a heading, label, button, nav or menu element, a chrome role, or a class whose last word is a chrome part. */
const CHROME_COMPOUND = /^(?:h[1-6]|label|button|th|legend|nav|menu|summary|caption)\b|\[role=['"]?(?:button|tab|menuitem\w*|option|row|columnheader|heading|toolbar|navigation|menubar|tablist)\b|\.(?:[\w-]*[-_])?(?:head|header|heading|title|label|btn|button|row|bar|toolbar|menu|tab|tabs|item|nav|sidebar|chip|badge|tag|caption|crumb|crumbs|breadcrumbs?|legend)(?=$|[.:[#])/i
/** Selectors that turn selection back on for the whole app. */
const SELECT_ROOT = /^(?:html|body|:root|\*|\.parasol-desktop)$/
const CHROME_TAG = /^<(?:h[1-6]|label|button|th|legend|nav|summary)\b|\brole=["'](?:button|tab|menuitem\w*|option|row|columnheader|heading|toolbar|navigation|menubar|tablist)["']/

/** Rule 107: an app turning text selection back on for chrome (CSS, or a select-text class or style on a chrome tag). */
function uiTextSelectable(rel, text) {
	if (/\.(?:stories|test|spec)\.|(?:^|\/)(?:tests?|e2e|fixtures?)\//.test(rel)) return []
	const found = []
	for (const { css, at } of styleBlocksAt(rel, text)) {
		const body = css.replace(/\/\*[\s\S]*?\*\//g, (c) => (SELECT_OK.test(c) ? c : blank(c)))
		for (const m of body.matchAll(/(?<![^{}])([^{}]+)\{([^{}]*)\}/g)) {
			const selector = m[1].replace(/^[\s;]+/, '').trim()
			if (/^@/.test(selector) || !SELECT_ON.test(m[2]) || SELECT_OK.test(m[2]) || SELECT_OK.test(m[1])) continue
			const parts = selector.split(',').map((x) => x.trim())
			const last = parts.map((x) => (x.split(/\s*[\s>+~]\s*/).pop() ?? '').replace(/:global\((.*)\)$/, '$1'))
			const root = parts.find((x) => SELECT_ROOT.test(x.replace(/:global\((.*)\)$/, '$1')))
			const chrome = last.find((x) => !/\[data-selectable\]/.test(x) && x.split(/(?=[.[:#])/).some((c) => CHROME_COMPOUND.test(c)))
			const line = lineAt(text, at + m.index + m[0].search(/\S/))
			if (root) found.push({ line, what: `${brief(root, 40)} turns text selection back on for the whole app` })
			else if (chrome) found.push({ line, what: `${brief(selector, 50)} makes UI text selectable` })
		}
	}
	if (rel.endsWith('.svelte')) {
		for (const { tag, line } of openingTags(text.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank))) {
			if (!CHROME_TAG.test(tag) || /\bdata-selectable\b/.test(tag) || SELECT_OK.test(tag)) continue
			const on = tag.match(/\bclass=(?:"[^"]*|'[^']*|\{[^}]*)\bselect-(?:text|all|auto)\b/) || tag.match(/style:(?:-webkit-)?user-select=["']?(?:text|all|auto)|style=["'][^"']*user-select\s*:\s*(?:text|all|auto)/)
			if (on) found.push({ line, what: `${brief(tag, 70)} makes UI text selectable` })
		}
	}
	return found
}

/** The <style> blocks of a .svelte file, or a whole .css/.scss file, each with where it starts. */
function styleBlocksAt(rel, text) {
	if (!/\.(svelte|css|scss)$/.test(rel)) return []
	return rel.endsWith('.svelte') ? [...text.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/g)].map((m) => ({ css: m[2], at: m.index + m[1].length })) : [{ css: text, at: 0 }]
}

/** Rule 59: raw lengths, weights and line-heights, outlines, and home-made button hovers, in an app's own CSS. */
function appTokens(rel, text) {
	const out = { raw: [], outline: [], buttonHover: [] }
	const blocks = styleBlocksAt(rel, text)
	for (const { css, at } of blocks) {
		const body = css.replace(/\/\*[\s\S]*?\*\//g, blank)
		// An @font-face's weight says which weight the file is, not how text is set: not a raw value.
		const faces = [...body.matchAll(/@font-face\s*\{[^}]*\}/g)].map((f) => [f.index, f.index + f[0].length])
		for (const m of body.matchAll(/(?:^|[;{}\s])([a-z][a-z-]*)\s*:\s*([^;{}]+)/g)) {
			const prop = m[1]
			if (prop === 'font-weight' && faces.some(([a, b]) => m.index > a && m.index < b)) continue
			const value = m[2].replace(/var\([^)]*\)/g, '')
			const place = { line: lineAt(text, at + m.index + m[0].indexOf(prop)), what: brief(`${prop}: ${m[2]}`, 70) }
			if (prop === 'outline' || prop === 'outline-offset') out.outline.push(place)
			else if (prop === 'font-weight' && /\d|bold|bolder/.test(value)) out.raw.push(place)
			else if (prop === 'line-height' && /[\d]/.test(value)) out.raw.push(place)
			else if (!/^(?:transition|animation|box-shadow|border|will-change|content)/.test(prop) && /(?:^|[^\w.#-])(?!0\.?0*(?:px|rem)\b)(?!1px\b)\d*\.?\d+(?:rem|px)\b/.test(value)) out.raw.push(place)
		}
	}
	if (rel.endsWith('.svelte')) {
		const css = blocks.map((b) => b.css).join('\n')
		const classes = new Map()
		for (const t of openingTags(text)) {
			if (!/^<button\b/.test(t.tag)) continue
			const c = t.tag.match(/\bclass="([^"{}]*)"/)
			if (c) for (const x of c[1].split(/\s+/).filter(Boolean)) if (!classes.has(x)) classes.set(x, t.line)
		}
		for (const [c, line] of classes) {
			const name = c.replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&')
			if (new RegExp(`\\.${name}\\b[^{}]*:hover|\\.${name}\\b[^{}]*\\{(?:[^{}]|\\{[^{}]*\\})*&:hover`).test(css)) out.buttonHover.push({ line, what: `<button class="${c}"> with its own :hover` })
		}
	}
	return out
}

const SELECTED_SELECTOR = /\.(?:selected|active|isSelected|is-selected|is-active|on|current|chosen)\b|\[(?:aria-selected|aria-current|aria-pressed|aria-checked|data-selected|data-active|data-state=['"]?(?:active|on|checked|selected))[^\]]*\]/

/**
 * Rule 6: a `:hover` rule that paints a background and has no `:not(<selected>)`, sitting within 40
 * lines of a selected/active rule, can replace the selected fill under the pointer. A heuristic (a
 * sibling that is never selected also counts), so it is one to baseline rather than argue with.
 */
function hoverOverSelected(rel, text) {
	const found = []
	for (const { css, at } of styleBlocksAt(rel, text)) {
		const first = lineAt(text, at)
		const lines = css.replace(/\/\*[\s\S]*?\*\//g, blank).split('\n')
		// Selector of every block each line sits in, so a hover nested in a selected rule is skipped.
		const stack = []
		const ancestors = lines.map((line) => {
			const open = stack.slice()
			for (const ch of line.matchAll(/[{}]/g)) {
				if (ch[0] === '{') stack.push(line.slice(0, ch.index))
				else stack.pop()
			}
			return open
		})
		lines.forEach((line, i) => {
			if (!line.includes(':hover') || !line.includes('{')) return
			if (ancestors[i].some((a) => SELECTED_SELECTOR.test(a))) return
			const sel = line.slice(0, line.indexOf('{'))
			if (!/:hover/.test(sel) || /:disabled|\[disabled\]/.test(sel)) return
			if (/:not\([^)]*(?:selected|active|aria-current|aria-pressed|\.on\b|isSelected)/.test(sel) || SELECTED_SELECTOR.test(sel)) return
			let depth = 0
			let sets = false
			for (let j = i; j < lines.length; j++) {
				const l = j === i ? line.slice(line.indexOf('{')) : lines[j]
				if (/(?:^|[\s;{])background(?:-color)?\s*:/.test(l)) sets = true
				depth += (l.match(/\{/g) ?? []).length - (l.match(/\}/g) ?? []).length
				if (depth <= 0) break
			}
			if (!sets) return
			const near = lines.slice(Math.max(0, i - 40), i + 41)
			if (near.some((l, k) => l.includes('{') && SELECTED_SELECTOR.test(l.slice(0, l.indexOf('{'))) && !l.slice(0, l.indexOf('{')).includes(':hover') && Math.max(0, i - 40) + k !== i)) found.push({ line: first + i, what: brief(sel, 80) })
		})
	}
	return found
}

// ── Colour literals (rule 69) ─────────────────────────────────────────────────────────────────
const COLOR_FILE = /\.(svelte|css|scss|ts|js)$/
/** Tests, fixtures and palette modules: where a literal is data, not a use. (Token files come from the caller: options.isTokens.) */
const COLOR_EXEMPT = [
	/\.palette\.[tj]s$/,
	/\.(?:test|spec)\.[tj]s$/,
	/\.test\.svelte$/,
	/(?:^|\/)(?:__tests__|__fixtures__|fixtures?)\//,
	/\.d\.ts$/,
]
/** The data-palette marker: in the first five lines it marks the file; elsewhere its line (or the next). */
const PALETTE_MARK = /(?:\/\/|\/\*|<!--|\*)\s*palette-data:\s*\S/
const GENERATED_MARK = /@generated\b|\bgenerated file\b|\bdo not edit\b/i
const NAMED_COLOR =
	'white|black|red|green|blue|gray|grey|yellow|orange|purple|pink|brown|cyan|magenta|silver|navy|teal|maroon|olive|lime|aqua|fuchsia|gold|indigo|violet|crimson|coral|salmon|tomato|khaki|beige|ivory|lavender|plum|orchid|tan|chocolate|firebrick|darkred|darkblue|darkgreen|lightgray|lightgrey|darkgray|darkgrey|whitesmoke|gainsboro|dimgray|dimgrey|slategray|slategrey|steelblue|skyblue|royalblue|dodgerblue|hotpink|deeppink|limegreen|seagreen|forestgreen|goldenrod|rebeccapurple'
const TW_PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
const COLOR_PROP =
	'(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration(?:-color)?|column-rule(?:-color)?|stop-color|flood-color|lighting-color|--[\\w-]+)'
const COLOR_PATTERNS = {
	hex: /(?<![\w&#$.\\/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
	fn: /(?<![\w.$-])(?:(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*(?:from\b|[\d.])|color\(\s*(?:srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz)\b)/g,
	named: new RegExp(`(?<![\\w-])${COLOR_PROP}\\s*:[^;{}"'\`<>\\n]*?(?<![\\w.$-])(?:${NAMED_COLOR})(?![\\w-])`, 'g'),
	attr: new RegExp(`(?<![\\w-])(?:fill|stroke|stop-color|flood-color)=["'](?:${NAMED_COLOR})["']`, 'g'),
	directive: new RegExp(`\\bstyle:${COLOR_PROP}=["'](?:${NAMED_COLOR})["']`, 'g'),
	tailwind: new RegExp(
		`(?<![\\w-])(?:bg|text|border(?:-[trblxy])?|ring|ring-offset|fill|stroke|from|to|via|outline|divide|shadow|decoration|accent|caret|placeholder)-(?:white|black|(?:${TW_PALETTE})-\\d{2,3}|\\[(?:${NAMED_COLOR})\\])(?:\\/(?:\\d+|\\[[\\d.]+\\]))?(?![\\w-])`,
		'g',
	),
}
/** Which patterns apply to which kind of text: CSS, a script's strings, or Svelte markup. */
const COLOR_KINDS = {
	css: ['hex', 'fn', 'named'],
	string: ['hex', 'fn', 'named', 'attr', 'tailwind'],
	markup: ['hex', 'fn', 'named', 'attr', 'directive', 'tailwind'],
}

/** Same length, same line breaks, nothing in it: keeps offsets and line numbers. */
const blank = (s) => s.replace(/[^\n]/g, ' ')

/** The contents of a script's string literals ('…', "…", `…`), comments skipped. Approximate: a
 *  regex literal holding a quote can throw it off, which only ever loses a count. */
function scriptStrings(code, base = 0) {
	const out = []
	let i = 0
	while (i < code.length) {
		const c = code[i]
		const next = code[i + 1]
		if (c === '/' && next === '/') {
			const end = code.indexOf('\n', i)
			i = end < 0 ? code.length : end
		} else if (c === '/' && next === '*') {
			const end = code.indexOf('*/', i + 2)
			i = end < 0 ? code.length : end + 2
		} else if (c === '"' || c === "'" || c === '`') {
			let j = i + 1
			for (; j < code.length; j++) {
				if (code[j] === '\\') j++
				else if (code[j] === c) break
				else if (c !== '`' && code[j] === '\n') break
			}
			out.push({ text: code.slice(i + 1, j), at: base + i + 1 })
			i = j + 1
		} else i++
	}
	return out
}

/** Comment-free, mask-free, url-free text to look for colours in, by kind, with its offset. */
function colorSegments(rel, text) {
	if (/\.(css|scss)$/.test(rel)) return [{ kind: 'css', text: text.replace(/\/\*[\s\S]*?\*\//g, blank), at: 0 }]
	if (/\.[tj]s$/.test(rel)) return scriptStrings(text).map((s) => ({ kind: 'string', ...s }))
	const segs = []
	let markup = text.replace(/<!--[\s\S]*?-->/g, blank)
	markup = markup.replace(/(<script[^>]*>)([\s\S]*?)(<\/script>)/g, (m, open, body, _close, at) => {
		for (const s of scriptStrings(body, at + open.length)) segs.push({ kind: 'string', ...s })
		return blank(m)
	})
	markup = markup.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, open, body, _close, at) => {
		segs.push({ kind: 'css', text: body.replace(/\/\*[\s\S]*?\*\//g, blank), at: at + open.length })
		return blank(m)
	})
	segs.push({ kind: 'markup', text: markup, at: 0 })
	return segs
}

const MASK_DECL = /(?:-webkit-)?mask(?:-image|-border(?:-source)?)?\s*:[^;{}]*/g
const URL_OR_DATA = /\burl\((?:"[^"]*"|'[^']*'|[^)]*)\)|data:image\/[^"'`)\s]*/g
/** A script that sets a mask (`el.style.maskImage = …`, a `mask-image:` string): its black stops are alpha, not color. */
const MASK_USE = /\b(?:[Ww]ebkit)?[Mm]askImage\b|\bmask-image\b|-webkit-mask\b/
/** Opaque or see-through black: what a mask gradient's stops are written in. */
const MASK_STOP = /^(?:#000(?:0{3})?(?:f{1,2})?|black|rgba?\(\s*0[\s,]+0[\s,]+0\b[^)]*\))$/i

/** Rule 69: every color literal in a file, `{ line, literal }`. */
export function colorLiterals(rel, text) {
	if (!COLOR_FILE.test(rel) || COLOR_EXEMPT.some((re) => re.test(rel))) return []
	const head = text.split('\n', 5).join('\n')
	if (PALETTE_MARK.test(head) || GENERATED_MARK.test(head)) return []
	const lines = text.split('\n')
	const lineAt = (offset) => text.slice(0, offset).split('\n').length
	const found = []
	const masks = MASK_USE.test(text)
	for (const seg of colorSegments(rel, text)) {
		const clean = seg.text.replace(URL_OR_DATA, blank).replace(MASK_DECL, blank)
		for (const kind of COLOR_KINDS[seg.kind]) {
			for (const m of clean.matchAll(COLOR_PATTERNS[kind])) {
				const line = lineAt(seg.at + m.index + m[0].length - 1)
				if (PALETTE_MARK.test(lines[line - 1] ?? '') || PALETTE_MARK.test(lines[line - 2] ?? '')) continue
				const close = clean.indexOf(')', m.index)
				const literal =
					kind === 'named' ? m[0].match(/[a-z]+$/)[0] : kind === 'fn' && close > 0 ? clean.slice(m.index, close + 1).replace(/\s+/g, ' ') : m[0].trim()
				// Mask stops built in a script (list-fade.ts): only their alpha counts, like mask-image in CSS.
				if (masks && seg.kind === 'string' && MASK_STOP.test(literal)) continue
				found.push({ line, at: seg.at + m.index, literal: literal.slice(0, 60) })
			}
		}
	}
	return found.sort((a, b) => a.at - b.at).map(({ line, literal }) => ({ line, literal }))
}
// ── Raw buttons (rule 70) ─────────────────────────────────────────────────────────────────────
const BUTTON_EXEMPT = [/\.test\.svelte$/, /(?:^|\/)(?:__tests__|fixtures?)\//]
const BUTTON_OK = /(?:\/\*|<!--|\/\/)\s*button-ok:\s*\S/

/** Rule 70: a `<button>` where the kit Button belongs, `{ line, tag }`. */
export function rawButtons(rel, text) {
	if (!rel.endsWith('.svelte') || BUTTON_EXEMPT.some((re) => re.test(rel))) return []
	// Markup only: a `<button` in a script string or a comment is not an element.
	const markup = text.replace(/<!--[\s\S]*?-->/g, (c) => (BUTTON_OK.test(c) ? c : blank(c))).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
	const lines = text.split('\n')
	const found = []
	for (const { tag, line } of openingTags(markup)) {
		if (!/^<button\b/.test(tag)) continue
		if (/\srole=(?!["']button["'])/.test(tag)) continue
		if (/\b(?:buttonVariants|parasolButtonVariants)\(/.test(tag)) continue
		if (BUTTON_OK.test(tag) || [1, 2, 3].some((back) => BUTTON_OK.test(lines[line - 1 - back] ?? ''))) continue
		const at = offsetOf(markup, tag, line)
		const before = markup.slice(0, at)
		if (before.lastIndexOf('{#snippet child') > before.lastIndexOf('{/snippet}')) continue
		found.push({ line, tag: tag.split('\n')[0].trim().slice(0, 60) })
	}
	return found
}
// ── Raw images (rule 49) ──────────────────────────────────────────────────────────────────────
const IMG_OK = /(?:\/\*|<!--|\/\/)\s*img-ok:\s*\S/

/** Rule 49: an `<img>` in an app's markup where the kit's Media belongs, `{ line, what }`. */
export function rawImages(rel, text) {
	if (!rel.endsWith('.svelte') || BUTTON_EXEMPT.some((re) => re.test(rel))) return []
	const markup = text.replace(/<!--[\s\S]*?-->/g, (c) => (IMG_OK.test(c) ? c : blank(c))).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
	const lines = text.split('\n')
	const found = []
	for (const { tag, line } of openingTags(markup)) {
		if (!/^<img\b/.test(tag)) continue
		if (IMG_OK.test(tag) || [1, 2, 3].some((back) => IMG_OK.test(lines[line - 1 - back] ?? ''))) continue
		found.push({ line, what: tag.split('\n')[0].trim().slice(0, 60) })
	}
	return found
}
// ── Menu rows draw the kit's highlight (rule 102) ─────────────────────────────────────────────
const MENU_OK = /(?:\/\*|<!--|\/\/)\s*menu-ok:\s*\S/
const MENU_ROW = /\brole=["'](?:option|menuitem(?:checkbox|radio)?)["']/
/** A class that switches a fill on by hand: `class="… {i === active ? 'bg-muted' : ''}"`, `class={on ? 'bg-accent' : …}`. */
const HAND_FILL = /\?\s*(?:"[^"]*|'[^']*|`[^`]*)\bbg-/

/**
 * Rule 102: a menu or list row whose active fill is a class picked by hand instead of the kit's
 * menu row (`menuItemClass` + `data-highlighted`), `{ line, what }`. The editor's `/` menu and its
 * hand-picked `bg-muted` rows (haiku-6, r0009) are the case it was written for.
 */
export function ownMenuRows(rel, text) {
	if (!rel.endsWith('.svelte') || BUTTON_EXEMPT.some((re) => re.test(rel))) return []
	const markup = text.replace(/<!--[\s\S]*?-->/g, (c) => (MENU_OK.test(c) ? c : blank(c))).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
	const lines = text.split('\n')
	const found = []
	for (const { tag, line } of openingTags(markup)) {
		if (!MENU_ROW.test(tag) || !HAND_FILL.test(tag)) continue
		if (MENU_OK.test(tag) || [1, 2, 3].some((back) => MENU_OK.test(lines[line - 1 - back] ?? ''))) continue
		found.push({ line, what: tag.split('\n')[0].trim().slice(0, 60) })
	}
	return found
}
// ── Picking one option closes the menu (rule 80) ─────────────────────────────────────────────
const CHOICE_OK = /(?:\/\*|<!--|\/\/)\s*choice-ok:\s*\S/
/** A row given the radio role by hand: `role="menuitemradio"`, `role={inMenu ? 'menuitemradio' : 'option'}`. */
const RADIO_ROLE = /\brole=(?:["'][^"']*\bmenuitemradio\b|\{[^}]*["'`]menuitemradio["'`])/
/** The names a file gives the kit's menus: `* as Menu from '…/dropdown-menu'`, `{ ContextMenu as CM }`. */
function menuNamespaces(text) {
	const names = new Set(['DropdownMenu', 'ContextMenu', 'Menubar'])
	for (const m of text.matchAll(/import\s+\*\s+as\s+(\w+)\s+from\s+["'][^"']*(?:dropdown-menu|context-menu|menubar)["']/g)) names.add(m[1])
	// Not Bits UI's own menus (the primitives the kit's rows are built on).
	for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
		if (m[2] === 'bits-ui') continue
		for (const a of m[1].matchAll(/\b(?:DropdownMenu|ContextMenu|Menubar)\s+as\s+(\w+)/g)) names.add(a[1])
	}
	return names
}
/** The icons that mark a row as the current one: a check, a dot. */
const MARK_ICON = String.raw`<ParasolIcon\b[^>]*\bname=["']lucide:(?:check|check-check|circle-check|circle-dot|dot)["'][^>]*>`
/**
 * The row's own mark: drawn only in an `{#if}` (also inside a wrapper element), or always drawn and
 * hidden by a class picked by hand (`class={now ? '' : 'invisible'}`).
 */
const OWN_MARK = new RegExp(String.raw`\{#if\b[^}]*\}(?:(?!\{\/if\})[\s\S])*?` + MARK_ICON + '|' + String.raw`<ParasolIcon\b(?=[^>]*\bname=["']lucide:(?:check|check-check|circle-check|circle-dot|dot)["'])(?=[^>]*\?[^>]*\b(?:invisible|opacity-0|hidden)\b)[^>]*>`)

/**
 * Rule 80: a single-choice menu built without the kit's radio row, `{ line, what }`. The rows the
 * kit's RadioItem replaces: a plain Item that draws or hides the current choice's mark itself (the
 * editor's Turn into and block Color menus) or says `aria-checked`, a row given role="menuitemradio"
 * by hand, and a RadioItem passed `closeOnSelect` (the menu always closes on a pick unless
 * `livePreview` says why). An on/off row drawn the same way gets the same finding: it is a CheckboxItem.
 */
export function singleChoiceMenus(rel, text) {
	if (!rel.endsWith('.svelte') || BUTTON_EXEMPT.some((re) => re.test(rel))) return []
	const markup = text.replace(/<!--[\s\S]*?-->/g, (c) => (CHOICE_OK.test(c) ? c : blank(c))).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
	const lines = text.split('\n')
	const excused = (tag, line) => CHOICE_OK.test(tag) || [1, 2, 3].some((back) => CHOICE_OK.test(lines[line - 1 - back] ?? ''))
	const ns = [...menuNamespaces(text)].map((n) => n.replace(/\$/g, '\\$')).join('|')
	const item = new RegExp(`^<((?:${ns})\\.Item)\\b`)
	const radio = new RegExp(`^<(?:${ns})\\.RadioItem\\b[\\s\\S]*\\bcloseOnSelect\\b`)
	const found = []
	for (const { tag, line } of openingTags(markup)) {
		const what = tag.split('\n')[0].trim().slice(0, 60)
		if (excused(tag, line)) continue
		if (RADIO_ROLE.test(tag)) found.push({ line, what: `a radio menu row made by hand (${what})` })
		else if (radio.test(tag)) found.push({ line, what: `a radio menu row passed closeOnSelect (${what})` })
		else {
			const name = item.exec(tag)?.[1]
			if (!name || tag.endsWith('/>')) continue
			const from = offsetOf(markup, tag, line)
			const close = markup.indexOf(`</${name}>`, from)
			const body = markup.slice(from + tag.length, close < 0 ? undefined : close)
			if (/\baria-checked=/.test(tag)) found.push({ line, what: `a plain menu row that says aria-checked (${what})` })
			else if (OWN_MARK.test(body)) found.push({ line, what: `a menu row that draws its own check: one option from a list is a RadioItem, an on/off row a CheckboxItem (${what})` })
		}
	}
	return found
}

// ── Menus are as wide as their widest option (rule 115) ───────────────────────────────────────
const WIDTH_OK = /(?:\/\*|<!--|\/\/)\s*width-ok:\s*\S/
/** A menu's list: the kit's (`DropdownMenu.Content`, `Menu.SubContent`, `Select.Content`, `Combobox`) or Bits UI's under any name (`DropdownMenuPrimitive.Content`). */
const MENU_LIST = /^<(?:(?:DropdownMenu|ContextMenu|Menubar|Menu)(?:Primitive)?\.(?:Sub)?Content|Select(?:Primitive)?\.Content|Combobox)\b/
/** A prop that passes classes on to a menu's list (SplitButton's `menuClass`, `listClass`). */
const MENU_CLASS_PROP = /\b(?:menuClass|listClass|contentClass)=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g
/** A fixed width class (`w-56`, `w-[14rem]`, `w-(--menu-w)`), not a minimum or maximum one (`min-w-56`, `max-w-80`) or `w-max`/`w-auto`. */
const FIXED_WIDTH = /(?<![\w-])w-(?:\d+(?:\.\d+)?|\[[^\]]+\]|\([^)]+\))(?![\w-])/

/** Rule 115: a menu's list given a fixed width or its own cap, `{ line, what }`, from its class, `class:w-*` and menu-class props. */
export function menuWidths(rel, text) {
	if (!rel.endsWith('.svelte')) return []
	const markup = text.replace(/<!--[\s\S]*?-->/g, (c) => (WIDTH_OK.test(c) ? c : blank(c))).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
	const lines = text.split('\n')
	const found = []
	for (const { tag, line } of openingTags(markup)) {
		const name = tag.split(/[\s>]/)[0].slice(1)
		const widths = []
		for (const m of tag.matchAll(MENU_CLASS_PROP)) {
			const w = FIXED_WIDTH.exec(m[1] ?? m[2] ?? m[3])
			if (w) widths.push(`${m[0].split('=')[0]} ${w[0]}`)
		}
		if (MENU_LIST.test(tag)) {
			const cls = /\bclass=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/.exec(tag)
			const w = cls && FIXED_WIDTH.exec(cls[1] ?? cls[2] ?? cls[3])
			if (w) widths.push(`class ${w[0]}`)
			// A menu wider than the kit's cap says so with `wide`, not its own max-w.
			const max = cls && /(?<![\w-])max-w-\S+/.exec(cls[1] ?? cls[2] ?? cls[3])
			if (max && !/\swide(?:[\s=>/]|$)/.test(tag)) widths.push(`class ${max[0]}`)
			for (const d of tag.matchAll(/\bclass:([\w[\]().-]+)/g)) if (FIXED_WIDTH.test(d[1])) widths.push(`class:${d[1]}`)
		}
		if (!widths.length) continue
		if (WIDTH_OK.test(tag) || [1, 2, 3].some((back) => WIDTH_OK.test(lines[line - 1 - back] ?? ''))) continue
		for (const w of widths) found.push({ line, what: `${name} ${w}` })
	}
	return found
}
// ── Links from data go through the guard (rule 75) ────────────────────────────────────────────
const LINK_EXEMPT = [/\.(?:test|spec)\.(?:svelte|ts|js)$/, /(?:^|\/)(?:__tests__|fixtures?|tests|e2e)\//]
const LINK_OK = /(?:\/\*|<!--|\/\/)\s*link-ok:\s*\S/
/**
 * A call that checks a link: webHref and appHref (@parasolui/ui/value), the editor's safeHref, or a repo's
 * own safe…Href / safe…Url. URL.createObjectURL makes a blob: address of the page's own data, which
 * can't run script either.
 */
const LINK_GUARD = /\b(?:webHref|appHref|\w*[sS]afe\w*(?:Href|Url|Link)\w*|URL\.createObjectURL)\s*\(/
const LINK_GUARD_SRC = LINK_GUARD.source
/** Names a file gives a checked link: `const safe = $derived(webHref(href))`, `{@const to = safeHref(x)}`. */
const guardedNames = (text) => new Set([...text.matchAll(new RegExp('\\b(?:const|let)\\s+(\\w+)\\s*(?::[^=\\n]+)?=[^\\n;]*?' + LINK_GUARD_SRC, 'g'))].map((m) => m[1]))

/** `text` from `from` to the bracket that closes the one before it, or to a top-level comma when `toComma`. */
function balanced(text, from, toComma = false) {
	let depth = 0
	let quote = null
	for (let i = from; i < text.length; i++) {
		const c = text[i]
		if (quote) {
			if (c === '\\') i++
			else if (c === quote) quote = null
		} else if (c === '"' || c === "'" || c === '`') quote = c
		else if (c === '(' || c === '[' || c === '{') depth++
		else if (c === ')' || c === ']' || c === '}') {
			if (depth === 0) return text.slice(from, i)
			depth--
		} else if (toComma && c === ',' && depth === 0) return text.slice(from, i)
	}
	return text.slice(from)
}

/** Splits `expr` once at the first top-level `op` (outside brackets and strings), or null. */
function splitTop(expr, op) {
	let depth = 0
	let quote = null
	for (let i = 0; i < expr.length; i++) {
		const c = expr[i]
		if (quote) {
			if (c === '\\') i++
			else if (c === quote) quote = null
		} else if (c === '"' || c === "'" || c === '`') quote = c
		else if (c === '(' || c === '[' || c === '{') depth++
		else if (c === ')' || c === ']' || c === '}') depth--
		else if (depth === 0 && expr.startsWith(op, i)) {
			// `?` alone is the ternary's: not `??` and not `?.`.
			if (op === '?' && (expr[i + 1] === '?' || expr[i + 1] === '.' || expr[i - 1] === '?')) continue
			return [expr.slice(0, i), expr.slice(i + op.length)]
		}
	}
	return null
}

/** Whether a link's expression can only be an address its author wrote or one a guard passed. */
function linkIsSafe(raw, names) {
	let expr = raw.trim()
	while (/^\(/.test(expr) && balanced(expr, 1).length === expr.length - 2) expr = expr.slice(1, -1).trim()
	if (!expr || /^(?:undefined|null|''|""|``)$/.test(expr)) return true
	const ternary = splitTop(expr, '?')
	if (ternary) {
		const arms = splitTop(ternary[1], ':')
		return arms ? linkIsSafe(arms[0], names) && linkIsSafe(arms[1], names) : false
	}
	for (const op of ['??', '||']) {
		const parts = splitTop(expr, op)
		if (parts) return linkIsSafe(parts[0], names) && linkIsSafe(parts[1], names)
	}
	const and = splitTop(expr, '&&')
	if (and) return linkIsSafe(and[1], names)
	expr = expr.replace(/\s+as\s+[\w.<>[\] |]+$/, '').replace(/!$/, '')
	// A guard's own answer, whatever is done with it after.
	if (new RegExp('^' + LINK_GUARD_SRC).test(expr)) return true
	// Written out: a string, or a template that starts with its own scheme and host, a path or a hash.
	if (/^(['"])(?:(?!\1)[^\\\n])*\1$/.test(expr)) return !/^['"]\s*(?:javascript|data|vbscript):/i.test(expr)
	if (/^`(?:https?:\/\/[^$`/]+[/?#`]|mailto:|\/(?!\/)|#|\?)/.test(expr) && expr.endsWith('`')) return true
	// A name the file gave a checked link, or a constant.
	if (/^[\w$]+$/.test(expr)) return names.has(expr) || /^[A-Z][A-Z0-9_]*$/.test(expr)
	return false
}

/**
 * Rule 75: an `href` or a `window.open` fed by a value that didn't pass the link guard,
 * `{ line, what }`. A link written out in the code, a constant, and a guard's answer pass.
 */
export function unguardedLinks(rel, text) {
	if (!/\.(svelte|ts|js)$/.test(rel) || LINK_EXEMPT.some((re) => re.test(rel))) return []
	const lines = text.split('\n')
	const names = guardedNames(text)
	const excused = (line, chunk = '') => LINK_OK.test(chunk) || [0, 1, 2, 3].some((back) => LINK_OK.test(lines[line - 1 - back] ?? ''))
	const found = []
	if (rel.endsWith('.svelte')) {
		const markup = text.replace(/<!--[\s\S]*?-->/g, (c) => (LINK_OK.test(c) ? c : blank(c))).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
		for (const { tag, line } of openingTags(markup)) {
			// Elements only: a component is checked where it draws its own <a>.
			if (!/^<(?:[a-z][\w-]*|svelte:element)[\s>/]/.test(tag)) continue
			const exprs = []
			for (const m of tag.matchAll(/[\s"'}]href=\{/g)) exprs.push(balanced(tag, m.index + m[0].length))
			if (/[\s"'}]\{href\}/.test(tag)) exprs.push('href')
			for (const expr of exprs) {
				if (linkIsSafe(expr, names)) continue
				const at = line + tag.slice(0, Math.max(0, tag.indexOf(expr))).split('\n').length - 1
				if (excused(at, tag) || excused(line)) continue
				found.push({ line: at, what: brief(`href={${expr}}`, 80) })
			}
		}
	}
	// Scripts (a .svelte file's too): what window.open is handed.
	const code = rel.endsWith('.svelte') ? text.replace(/<style[^>]*>[\s\S]*?<\/style>/g, blank) : text
	for (const m of code.matchAll(/\bwindow\.open\(/g)) {
		const line = lineAt(code, m.index)
		if (/^\s*(?:\/\/|\*|\/\*)/.test(lines[line - 1])) continue
		const arg = balanced(code, m.index + m[0].length, true)
		if (linkIsSafe(arg, names) || excused(line)) continue
		found.push({ line, what: brief(`window.open(${arg.trim()}`, 80) })
	}
	// The other ways a script hands an address to the browser: location.assign / replace, an
	// extension's tabs.create({ url }), and `.href = …` on a link or the location.
	const hand = (index, expr, what) => {
		const line = lineAt(code, index)
		if (/^\s*(?:\/\/|\*|\/\*)/.test(lines[line - 1])) return
		if (linkIsSafe(expr, names) || excused(line)) return
		found.push({ line, what: brief(what, 80) })
	}
	for (const m of code.matchAll(/\blocation\.(?:assign|replace)\(/g)) {
		const arg = balanced(code, m.index + m[0].length, true)
		hand(m.index, arg, `${m[0]}${arg.trim()})`)
	}
	for (const m of code.matchAll(/\btabs\.(?:create|update)\(/g)) {
		// Every argument: tabs.update takes the tab's id first.
		const arg = balanced(code, m.index + m[0].length)
		const url = /(?:^|[{,\s])url\s*:\s*([^,}]+)/.exec(arg)?.[1] ?? (/[{,]\s*url\s*[,}]/.test(arg) ? 'url' : null)
		if (url) hand(m.index, url.trim(), `${m[0]}{ url: ${url.trim()} })`)
	}
	for (const m of code.matchAll(/\.href\s*=(?!=)\s*/g)) {
		const rest = code.slice(m.index + m[0].length)
		const expr = rest.slice(0, rest.search(/[;\n]|$/)).trim()
		if (expr) hand(m.index, expr, `.href = ${expr}`)
	}
	return found.sort((a, b) => a.line - b.line)
}
// ── Field rings follow the keyboard (rule 24) ─────────────────────────────────────────────────
const FIELD_SELECTOR = /(?<![\w-])(?:input|textarea)(?![\w-])|contenteditable|ProseMirror|cm-editor|[.#](?:[\w-]*[-_])?(?:field|input|textarea|editor|composer|search)(?![\w-])/i
const FOCUS_GATED = /data-focus-source|parasol-focus/
const RING_DECL = /(?:^|[;\s])(?:outline(?:-color)?|box-shadow|border(?:-color)?)\s*:\s*(?!none\b|transparent\b|0\s*(?:!important\s*)?(?:;|$))\S/m

/** Rule 24: a text field's ring drawn from a bare :focus-visible / :focus-within, `{ line, selector }`. */
export function fieldRings(rel, text) {
	if (!/\.(svelte|css|scss)$/.test(rel)) return []
	const found = []
	const blocks = rel.endsWith('.svelte')
		? [...text.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/g)].map((m) => ({ css: m[2], at: m.index + m[1].length }))
		: [{ css: text, at: 0 }]
	for (const { css, at } of blocks) {
		for (const m of css.replace(/\/\*[\s\S]*?\*\//g, blank).matchAll(/(?<![^{}@;])([^{}@;]+)\{([^{}]*)\}/g)) {
			// The focus pseudo-class on its own, not inside :not(…).
			const sel = m[1].replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '')
			if (!/:focus-(?:visible|within)\b/.test(sel) || FOCUS_GATED.test(m[1]) || !FIELD_SELECTOR.test(sel) || !RING_DECL.test(m[2])) continue
			found.push({ line: text.slice(0, at + m.index + m[0].search(/\S/)).split('\n').length, selector: m[1].trim().replace(/\s+/g, ' ').slice(0, 70) })
		}
	}
	return found
}

// ── Hover is a fill, not a text-colored edge (rule 6) ─────────────────────────────────────────
/** A text color as a whole value: the theme's and the landing page's text tokens, or currentColor. */
const TEXT_COLOR = /var\(--(?:foreground(?:-strong)?|muted-foreground|lp-(?:ink|fg|soft))\)|\bcurrentColor\b/i
const EDGE_DECL = /(?:^|[;\s])(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?)\s*:\s*([^;]+)/g

/** Rule 6: a `:hover` rule that turns a control's edge to a text color, `{ line, selector }`. */
export function hoverTextEdges(rel, text) {
	if (!/\.(svelte|css|scss)$/.test(rel)) return []
	const found = []
	const blocks = rel.endsWith('.svelte')
		? [...text.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/g)].map((m) => ({ css: m[2], at: m.index + m[1].length }))
		: [{ css: text, at: 0 }]
	for (const { css, at } of blocks) {
		for (const m of css.replace(/\/\*[\s\S]*?\*\//g, blank).matchAll(/(?<![^{}@;])([^{}@;]+)\{([^{}]*)\}/g)) {
			if (!/:hover\b/.test(m[1].replace(/:not\((?:[^()]|\([^()]*\))*\)/g, ''))) continue
			// A text color mixed into another is a tint, not the text color itself.
			const edges = [...m[2].matchAll(EDGE_DECL)].map((d) => d[1].replace(/color-mix\((?:[^()]|\([^()]*\))*\)/g, ''))
			if (!edges.some((v) => TEXT_COLOR.test(v))) continue
			found.push({ line: text.slice(0, at + m.index + m[0].search(/\S/)).split('\n').length, selector: m[1].trim().replace(/\s+/g, ' ').slice(0, 70) })
		}
	}
	return found
}

// ── Sidebar icons on one column (rule 35) ─────────────────────────────────────────────────────
/** What moves an icon off its column: a margin, an inset or a shift. */
const ICON_SHIFT = /(?:^|[;{\s])(margin(?:-(?:left|right|inline(?:-start|-end)?))?|left|right|inset(?:-inline(?:-start|-end)?)?|translate|transform)\s*:(?!\s*(?:0(?:px|rem)?\s*(?:!important\s*)?(?:;|$)|none\b))[^;]*/m
const EDGE_OK = /(?:\/\*|<!--|\/\/)\s*edge-ok:\s*\S/

/** Rule 35: app CSS that moves a sidebar row's icon off the column every row shares, `{ line, what }`. */
export function sidebarIconShifts(rel, text) {
	if (!/\.(svelte|css|scss)$/.test(rel) || !text.includes('parasol-sidebar-icon')) return []
	const found = []
	const blocks = rel.endsWith('.svelte')
		? [...text.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/g)].map((m) => ({ css: m[2], at: m.index + m[1].length }))
		: [{ css: text, at: 0 }]
	for (const { css, at } of blocks) {
		for (const m of css.replace(/\/\*(?![^*]*edge-ok:)[\s\S]*?\*\//g, blank).matchAll(/(?<![^{}@;])([^{}@;]+)\{([^{}]*)\}/g)) {
			// The icon is what the rule styles: the selector's last compound, outside :not(…).
			const last = m[1].split(',').map((sel) => sel.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '').trim().split(/[\s>+~]+/).pop() ?? '')
			if (!last.some((c) => c.includes('parasol-sidebar-icon'))) continue
			const shift = ICON_SHIFT.exec(m[2])
			if (!shift) continue
			const start = at + m.index + m[0].search(/\S/)
			const line = text.slice(0, start).split('\n').length
			if (EDGE_OK.test(m[0]) || EDGE_OK.test(text.split('\n').slice(Math.max(0, line - 4), line - 1).join('\n'))) continue
			found.push({ line, what: `${m[1].trim().replace(/\s+/g, ' ').slice(0, 60)} { ${shift[0].trim().replace(/^[;{]\s*/, '')} }` })
		}
	}
	return found
}

// ── One file ──────────────────────────────────────────────────────────────────────────────────
/** The older lints report `rel:line  [id]  what`; this reads one back. */
function parseHit(hit) {
	const m = /^\S.*?:(\d+)  \[([\w-]+)\]  ([\s\S]*)$/.exec(hit)
	// What to do instead is the lint's `fix`, said once per report, so it is cut from each finding.
	return { lint: m[2], line: Number(m[1]), what: m[3].replace(/\.\s+(?:Use|Add|Buttons go) [\s\S]*$/, '').replace(/\.$/, '') }
}

/** The file extensions the lints read. */
export const EXT = /\.(svelte|ts|js|css|scss|html)$/

/**
 * Every finding in one file: `{ lint, line, what }`, in line order. `rel` is the file's path from
 * the repo's root, with forward slashes.
 * @param {string} rel @param {string} text @param {Options} [options]
 */
export function analyze(rel, text, options = {}) {
	const kit = Boolean(options.kit)
	const app = options.isApp ? options.isApp(rel) : true
	const found = []
	const add = (lint, places) => {
		for (const p of places) found.push({ lint, line: p.line, what: p.what })
	}
	add('pointer-intent', pointerIntent(rel, text, kit))
	add('native-tooltip', nativeTooltips(rel, text))
	for (const hit of [...hoverRevealHits(rel, text), ...iconButtonNameHits(rel, text), ...listboxButtonHits(rel, text), ...outlineNoneHits(rel, text), ...focusHaloHits(rel, text)]) found.push(parseHit(hit))
	text.split('\n').forEach((line, i) => {
		for (const rule of RULES) {
			if (rule.allow?.some((re) => re.test(rel))) continue
			if (rule.only && !rule.only.some((re) => re.test(rel))) continue
			if (lintById.get(rule.id).kit && !kit) continue
			if (rule.re.test(line)) found.push({ lint: rule.id, line: i + 1, what: brief(line, 120) })
		}
	})
	add('layout-transition', layoutTransitions(rel, text))
	add('hover-over-selected', hoverOverSelected(rel, text))
	add('hover-text-edge', hoverTextEdges(rel, text).map((r) => ({ line: r.line, what: r.selector })))
	if (options.scrollbarsStyled === false) add('unstyled-scrollbar', unstyledScrollbars(rel, text))
	add('unguarded-link', unguardedLinks(rel, text))
	add('min-text-size', smallText(rel, text))
	add('toolbar-fit', toolbarFit(rel, text))
	add('locked-root', lockedRoot(rel, text))
	add('pane-bar-height', paneBarHeights(rel, text))
	add('ui-text-selectable', uiTextSelectable(rel, text))
	add('label-now', labelNow(rel, text))
	add('label-standard', labelStandard(rel, text))
	add('us-spelling', usSpelling(rel, text))
	add('field-height', thinFields(rel, text))
	add('search-clear', searchClears(rel, text))
	if (options.inputsEllipsis !== true) add('placeholder-ellipsis', placeholderEllipsis(rel, text))
	if (!options.isTokens?.(rel)) add('color-literal', colorLiterals(rel, text).map((c) => ({ line: c.line, what: c.literal })))
	if (kit) {
		if (/\.(svelte|css|scss)$/.test(rel)) add('hardcoded-text-color', [...text.matchAll(HARDCODED_TEXT_COLOR)].map((m) => ({ line: lineAt(text, m.index + m[0].search(/\S/)), what: brief(m[0]) })))
		add('type-scale', typeScale(rel, text))
		add('field-ring', fieldRings(rel, text).map((r) => ({ line: r.line, what: r.selector })))
		add('own-menu-row', ownMenuRows(rel, text))
		add('single-choice-menu', singleChoiceMenus(rel, text))
		add('menu-width', menuWidths(rel, text))
		if (app) {
			const tokens = appTokens(rel, text)
			add('app-raw-value', tokens.raw)
			add('app-outline', tokens.outline)
			add('app-button-hover', tokens.buttonHover)
			add('raw-button', rawButtons(rel, text).map((b) => ({ line: b.line, what: b.tag })))
			add('raw-img', rawImages(rel, text))
			add('virtualize', virtualize(rel, text))
			add('sidebar-icon-column', sidebarIconShifts(rel, text))
		}
	}
	return found.filter((f) => kit || !lintById.get(f.lint).kit).sort((a, b) => a.line - b.line || a.lint.localeCompare(b.lint))
}

