/**
 * The text-on-fill map: every fill a component paints text on, and the text token it paints there.
 * Rule 72 in docs/design-rules.md: every text is solved on its fill. The ladder (text.*) is solved
 * on the page surfaces; this map adds the fills it also sits on (a menu row's hover and selected
 * washes, a secondary button, a key chip, a tooltip), and the theme generator solves each text
 * token on all of them (derive.ts). textOnFill.test.ts checks every pair in every theme file, so a
 * theme where any of these reads under its floor doesn't build.
 *
 * A fill is a layer spec, read bottom up from the right:
 *   - a token path: `button.secondary` (a translucent one is laid over surface.bg-0);
 *   - `a@b`: `a` laid over `b`, e.g. `surface.tint-active@surface.bg-1`, a selected row in the sidebar;
 *   - `path*0.3`: that token at 30% alpha (a component's color-mix(..., transparent));
 *   - `self*0.12`: the text's own colour at 12% (StatusBadge's tinted pill);
 *   - `a~b*0.08`: `b` mixed into `a` at 8% in OKLCH, `color-mix(in oklch, a, b 8%)` (the kit
 *     Button's and Badge's hover fills);
 *   - `surfaces` and `rows`: every page surface (SURFACES) and every row wash (ROWS), expanded.
 */
import { mixOklch, over, parseColor, type Color } from './color'

/** The surfaces every text role keeps its floor on (TEXT_SURFACES in src/styles/textRoles.ts). */
export const SURFACES = [
	'tone.sunken',
	'tone.hover',
	'surface.bg-0',
	'surface.bg-1',
	'surface.bg-2',
	'surface.hover',
	'surface.drawer-well',
]

/**
 * A row under the pointer or selected: the hover and pressed washes (7% and 13% of the body text,
 * or High Contrast's solid hover and bg-2) on the page and on the sidebar. Menus, lists, tables,
 * the launcher, the capture library and outline and ghost buttons all paint these.
 */
export const ROWS = ['surface.tint-hover', 'surface.tint-active'].flatMap((wash) => ['surface.bg-0', 'surface.bg-1'].map((under) => `${wash}@${under}`))
/** The rows quiet and coloured text sits on: hovered rows anywhere, selected rows on the page (a table's, the capture library's). */
export const META_ROWS = ['surface.tint-hover@surface.bg-0', 'surface.tint-hover@surface.bg-1', 'surface.tint-active@surface.bg-0']

/**
 * StatusBadge's pill (packages/ui/src/desktop/StatusBadge.svelte): its text's own colour at 12%,
 * `color-mix(in oklab, <tone> 12%, transparent)`. Mixing with transparent keeps the colour and
 * scales its alpha, so the pill is the text at 12% alpha whatever the space. textOnFill.test.ts
 * keeps this equal to the component's.
 */
export const STATUS_TINT = 0.12
/** StatusBadge's tones and the text role each starts from (rules.ts solves each on its pill). */
export const STATUS_TONES = { ok: 'text.success-text', warn: 'text.warning-text', error: 'text.destructive-text', info: 'text.info-text' } as const

export type TextOnFill = {
	/** The text token. */
	text: string
	/** The fills it sits on (layer specs, above). */
	on: string[]
	/** Its floor at the standard level; a theme's contrast level maps it (4.5 is 7 in high contrast, LEVEL_FLOORS). */
	min: number
	/** Where components paint it: who to look at when a pair fails. */
	where: string
}

export const TEXT_ON_FILL: TextOnFill[] = [
	// The ladder on rows: menu items, list and table rows, the launcher, the capture library.
	{ text: 'text.foreground-strong', on: ['rows'], min: 4.5, where: 'a hovered or selected row (menus, lists, the desktop shell)' },
	{
		text: 'text.foreground',
		on: ['rows', 'tag.option.default.bg@surface.bg-1', 'tag.option.blue.bg@surface.bg-1', 'tag.option.green.bg@surface.bg-1'],
		min: 4.5,
		where: 'rows; ghost and outline buttons on hover; option chip labels',
	},
	{ text: 'text.muted-foreground', on: ['rows'], min: 4.5, where: 'row meta (sidebar counts, the capture library, the launcher)' },
	{ text: 'text.subtle-foreground', on: META_ROWS, min: 4.5, where: 'row meta (a capture\'s site, search and shortcut tags)' },

	// Coloured text on rows (StatusBadge in a selected table row, links in menus).
	{ text: 'text.primary-text', on: META_ROWS, min: 4.5, where: 'links and StatusBadge on rows' },
	{
		text: 'text.destructive-text',
		on: [...META_ROWS, 'tag.red.2', 'fill.destructive*0.1@surface.bg-0'],
		min: 4.5,
		where: 'StatusBadge on rows; the danger and danger-outline buttons (tag.red.2); the kit destructive button (destructive/10)',
	},
	{ text: 'text.warning-text', on: META_ROWS, min: 4.5, where: 'StatusBadge on rows' },
	{ text: 'text.info-text', on: META_ROWS, min: 4.5, where: 'StatusBadge, notices and toasts on rows' },
	{ text: 'text.success-text', on: META_ROWS, min: 4.5, where: 'StatusBadge on rows' },

	// Status pills (StatusBadge): each tone's text on its own tint, on the page and on a hovered or
	// selected row (a table's status column, the detail panel, a page header). The neutral pill is
	// the muted fill, opaque, so it only needs the rows' and surfaces' colours under a translucent one.
	...Object.keys(STATUS_TONES).map((tone) => ({
		text: `status.${tone}`,
		on: [`self*${STATUS_TINT}@surfaces`, `self*${STATUS_TINT}@rows`],
		min: 4.5,
		where: `StatusBadge tone="${tone}": its pill is the text at ${STATUS_TINT * 100}%`,
	})),
	{ text: 'status.neutral', on: ['surface.hover@surfaces', 'surface.hover@rows'], min: 4.5, where: 'StatusBadge tone="neutral" (the muted fill)' },

	// Buttons. The kit's secondary hover and pressed fills are the theme's own (button.secondary-hover
	// and -pressed, solved to states.ts), and its label turns button.secondary-hover-foreground; a key chip on the button (a toast's
	// Undo ⌘Z) is the pressed wash over it, in the button's resting label colour. The kit Badge
	// keeps the resting label on its hovers: 8% of the body text mixed in as a button, the fill at
	// 80% over the page as a link (badge.variants.ts; the Badge story's Hovered row renders both).
	{
		text: 'button.secondary-foreground',
		on: ['button.secondary', 'surface.tint-active@button.secondary', 'button.secondary~text.foreground*0.08', 'button.secondary*0.8@surfaces'],
		min: 4.5,
		where: 'secondary buttons (the kit Button and Badge, and the Badge\'s hovers) and the key chips on them (toast.svelte)',
	},
	{
		text: 'button.secondary-hover-foreground',
		on: ['button.secondary-hover', 'button.secondary-pressed'],
		min: 4.5,
		where: 'a secondary button under the pointer (the kit Button)',
	},
	{ text: 'fill.primary-solid-foreground', on: ['fill.primary-solid', 'fill.primary-solid-hover', 'fill.primary-solid-pressed'], min: 4.5, where: 'primary buttons' },
	{ text: 'fill.destructive-foreground', on: ['fill.destructive', 'fill.destructive-hover', 'fill.destructive-pressed'], min: 4.5, where: 'solid destructive buttons' },

	// Key chips (ShortcutKeys): the chip's wash on the page, on a row, in a dialog's tinted well.
	{
		text: 'kbd.foreground',
		on: ['surface.tint-hover@surfaces', 'surface.tint-hover@rows', 'text.foreground-strong*0.11@text.foreground-strong*0.06@surface.bg-0'],
		min: 4.5,
		where: 'ShortcutKeys: menus, the launcher, the Capture and Save as flow dialogs',
	},

	// Tooltips: the page colour on the tooltip fill, and on its key chip (30% of the text over the fill).
	{ text: 'surface.bg-0', on: ['tooltip.bg', 'surface.bg-0*0.3@tooltip.bg'], min: 4.5, where: 'tooltips (kit.css --parasol-tooltip-bg) and their key chips' },

	// Control fills (J9, J10).
	{ text: 'control.placeholder', on: ['tone.button'], min: 4.5, where: 'a secondary select\'s placeholder' },
	{ text: 'control.value', on: ['tone.button'], min: 4.5, where: 'a secondary select\'s value' },
	{ text: 'control.track-foreground', on: ['control.track'], min: 4.5, where: 'a switcher\'s unpicked labels' },
	{ text: 'control.raised-foreground', on: ['control.raised'], min: 4.5, where: 'a switcher\'s chosen label' },
	{ text: 'control.track-hover-foreground', on: ['control.track-hover'], min: 4.5, where: 'a switcher\'s unpicked label under the pointer' },

	// Tags and code.
	...['brown', 'yellow', 'blue', 'purple', 'pink'].map((h) => ({ text: `tag.${h}.1`, on: [`tag.${h}.2`], min: 4.5, where: `${h} tags` })),
	...['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'].map((h) => ({
		text: `tag.option.${h}.text`,
		on: [`tag.option.${h}.bg@surface.bg-0`, `tag.option.${h}.bg@surface.bg-1`],
		min: 4.5,
		where: `${h} option chips`,
	})),
	{ text: 'code.fg', on: ['code.bg'], min: 4.5, where: 'code blocks' },
]

/** The pairs for one text token. */
export const pairsFor = (text: string) => TEXT_ON_FILL.filter((p) => p.text === text)

/** Every concrete layer spec a spec stands for: `surfaces` and `rows` expanded wherever they sit in the stack. */
export function expandSpec(spec: string): string[] {
	const parts = spec.split('@')
	let out = ['']
	for (const part of parts) {
		const alts = part === 'surfaces' ? SURFACES : part === 'rows' ? ROWS : [part]
		out = out.flatMap((head) => alts.map((a) => (head ? `${head}@${a}` : a)))
	}
	return out
}

/** The token paths a layer spec reads (`self` included): every layer, both sides of a `~` mix. */
export const specPaths = (spec: string) => spec.split('@').flatMap((p) => p.split('~').map((x) => x.split('*')[0]))

/** `self` in a spec: the text's own colour, filled in per text. */
export const usesSelf = (spec: string) => specPaths(spec).includes('self')

/**
 * The opaque colour a layer spec paints: each layer composited over the one under it, the bottom
 * one over `page` if it's translucent. `get` returns a token's colour (translucent allowed).
 */
export function layerColor(spec: string, get: (path: string) => Color, page: Color, self?: Color): Color {
	const parts = spec.split('@')
	let base: Color | undefined
	const colorOf = (path: string) => {
		const c = path === 'self' ? self : get(path)
		if (!c) throw new Error(`${spec}: no colour for ${path}`)
		return c
	}
	for (const part of parts.reverse()) {
		const under = base ?? page
		if (part.includes('~')) {
			// `a~b*t`: an opaque mix, a (laid over what's under it) with t of b, in OKLCH.
			const [left, right] = part.split('~')
			const [path, t] = right.split('*')
			const a = colorOf(left)
			const b = colorOf(path)
			base = mixOklch(a.a < 1 ? over(a, under) : a, b.a < 1 ? over(b, under) : b, Number(t))
			continue
		}
		const [path, a] = part.split('*')
		const c = colorOf(path)
		const top = a === undefined ? c : { ...c, a: c.a * Number(a) }
		base = over(top, under)
	}
	return base!
}

/**
 * `color-mix(in srgb, <x> N%, transparent)`: <x> at N% alpha. `x` is a colour or `var(--name)`,
 * resolved by `byVar`. Null for anything else.
 */
export function parseWash(text: string, byVar: (name: string) => Color | undefined): Color | null {
	const m = /^color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*transparent\)$/.exec(text.trim())
	if (!m) return null
	const v = /^var\((--[\w-]+)\)$/.exec(m[1])
	const c = v ? byVar(v[1]) : parseColor(m[1])
	return c ? { ...c, a: c.a * (Number(m[2]) / 100) } : null
}

/** The theme generator's wash (rules.ts surface.tint-*): the body text's CSS name. */
export const WASH_VARS: Record<string, string> = { '--color-parasol-text-1': 'text.foreground' }
