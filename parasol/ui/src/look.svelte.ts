/**
 * A person's look: customizations applied on top of whichever theme is on
 * (styles/look.css). Each setting is a named level (design rule 33), set as an attribute on <html>,
 * so it works on every theme and an app that never calls this draws exactly as before.
 *
 *   // src/look.svelte.ts
 *   import { theme } from './theme.svelte'
 *   export const look = createLook({ key: 'my-app:look', theme })
 *   look.set({ layout: 'float', panels: 'glass', backdrop: 'mesh' })
 *
 * The saved look is applied as soon as the state is made, so a reload never flashes. Given the
 * app's theme state, a backdrop is never stronger than that theme allows behind the chosen panels
 * (look-levels.ts, worked out so every text keeps its contrast floor), and it follows theme changes.
 * High contrast themes keep their own colours: no tones, effects, backdrop or see-through panels
 * (lookColours), only the layout, shadow, edges and grain.
 *
 * Surfaces (the window, the sidebar, the main area) can each take a tone, a fill from the theme's
 * accent whose text is worked out to stay readable (look-contrast.ts). A tone a theme can't keep
 * readable shows as Theme there. Any other pane opts in with data-parasol-tone="pale|tinted|deep|darker"
 * and data-parasol-effect="dither|icons" on itself.
 */
import { themeInfo, type Theme } from '@parasolui/tokens/themes'
import { persisted, type Persisted, type PersistedOptions } from './persisted.svelte'
import { STRENGTH_ORDER, type Strength, type Tone } from './look-contrast'
import { lookStrengthCap, lookStrengthCapOpenSidebar, lookToneCap } from './look-levels'

/** A band rising from a surface's bottom: dots (Dither), or small icons dissolved the same way. */
export type Effect = 'none' | 'dither' | 'icons'

export type Look = {
	/** Flush: panes meet at a line (today). Floating: the main area is a card with a gap all round.
	 *  Inset: a gap at the top and start only; the card runs on to the window's end and bottom.
	 *  Islands: the sidebar, the main area and a page docked beside it are each a rounded card on a
	 *  darker frame, with gaps between them and no lines (Spotify's look). */
	layout: 'flush' | 'float' | 'inset' | 'islands'
	/** The window behind the panes: the theme's colour, or a tone. */
	windowTone: 'theme' | Tone
	/** The sidebar: its own fill in the theme's colour or a tone; or Window, no fill, sitting on the
	 *  window with the backdrop behind it and round the card, one surface (Slack's look). */
	sidebarTone: 'theme' | 'window' | Tone
	/** The main area: the theme's page colour, or Pale. */
	mainTone: 'theme' | 'pale'
	/** A pattern on the window: a dithered band rising from its bottom, of dots or of small icons. */
	windowEffect: Effect
	/** The same on the sidebar. */
	sidebarEffect: Effect
	/** The card's shadow, when it is one. */
	shadow: 'none' | 'soft' | 'lifted'
	/** The card's edge: a hairline (today), a lit top edge, or a rim in the theme's hues. */
	edges: 'hairline' | 'lit' | 'rim'
	/** A gradient on the window behind the panes, from the theme's accent and hues. */
	backdrop: 'none' | 'soft' | 'glow' | 'mesh' | 'aurora'
	/** How strong the backdrop is (capped per theme and panel level). */
	strength: Strength
	/** Solid (today), or panels that let the window through: Tint, Glass (blurred), Frost (more blur). */
	panels: 'solid' | 'tint' | 'glass' | 'frost'
	/** Which panels: the sidebar and menus, the sidebar only, or menus only (menus, popovers, the
	 *  command bar and dialogs). The main area is always solid. */
	panelsOn: 'all' | 'sidebar' | 'menus'
	/** Fine noise on the window behind the panes. */
	grain: boolean
}

export const LOOK_DEFAULT: Look = {
	layout: 'flush',
	windowTone: 'theme',
	sidebarTone: 'theme',
	mainTone: 'theme',
	windowEffect: 'none',
	sidebarEffect: 'none',
	shadow: 'soft',
	edges: 'hairline',
	backdrop: 'none',
	strength: 'medium',
	panels: 'solid',
	panelsOn: 'all',
	grain: false,
}

/** Every setting's levels, in order, with the label a control shows. */
export const LOOK_LEVELS = {
	layout: [
		['flush', 'Flush'],
		['float', 'Floating'],
		['inset', 'Inset'],
		['islands', 'Islands'],
	],
	windowTone: [
		['theme', 'Theme'],
		['pale', 'Pale'],
		['tinted', 'Tinted'],
		['deep', 'Deep'],
		['darker', 'Darker'],
	],
	sidebarTone: [
		['theme', 'Theme'],
		['window', 'Window'],
		['pale', 'Pale'],
		['tinted', 'Tinted'],
		['deep', 'Deep'],
		['darker', 'Darker'],
	],
	mainTone: [
		['theme', 'Theme'],
		['pale', 'Pale'],
	],
	windowEffect: [
		['none', 'None'],
		['dither', 'Dither'],
		['icons', 'Icons'],
	],
	sidebarEffect: [
		['none', 'None'],
		['dither', 'Dither'],
		['icons', 'Icons'],
	],
	shadow: [
		['none', 'None'],
		['soft', 'Soft'],
		['lifted', 'Lifted'],
	],
	edges: [
		['hairline', 'Hairline'],
		['lit', 'Lit'],
		['rim', 'Rim'],
	],
	backdrop: [
		['none', 'None'],
		['soft', 'Soft'],
		['glow', 'Glow'],
		['mesh', 'Mesh'],
		['aurora', 'Aurora'],
	],
	strength: [
		['subtle', 'Subtle'],
		['medium', 'Medium'],
		['bold', 'Bold'],
	],
	panels: [
		['solid', 'Solid'],
		['tint', 'Tint'],
		['glass', 'Glass'],
		['frost', 'Frost'],
	],
	panelsOn: [
		['all', 'All'],
		['sidebar', 'Sidebar'],
		['menus', 'Menus'],
	],
} as const satisfies { [K in Exclude<keyof Look, 'grain'>]: readonly (readonly [Look[K], string])[] }

const weaker = (a: Strength | 'none', b: Strength | 'none') => (a === 'none' || b === 'none' ? 'none' : STRENGTH_ORDER.indexOf(a) < STRENGTH_ORDER.indexOf(b) ? a : b)

/** Whether a theme can keep text readable on a tone (with no theme, every tone can). */
export const toneAvailable = (tone: Tone, theme?: Theme) => !theme || lookToneCap[theme]?.[tone] !== null

/** The tone a surface shows in a theme: its own, or null (the theme's colour) when it's Theme or
 *  the theme can't keep that tone readable. */
export function shownTone<T extends string>(tone: T, theme?: Theme): Exclude<T, 'theme' | 'window'> | null {
	if (tone === 'theme' || tone === 'window') return null
	return toneAvailable(tone as unknown as Tone, theme) ? (tone as Exclude<T, 'theme' | 'window'>) : null
}

type CapLook = Pick<Look, 'panels' | 'windowTone' | 'sidebarTone' | 'mainTone'>

/** The strongest backdrop a theme allows with a look: behind its panels, and on every toned surface
 *  (and, with the sidebar on the window, the sidebar's text straight on it); 'none' when it allows
 *  none. With no theme, every strength. */
export function strengthCap(look: CapLook, theme?: Theme): Strength | 'none' {
	if (!theme) return 'bold'
	let cap: Strength | 'none' = lookStrengthCap[theme]?.[look.panels] ?? 'bold'
	const tone = (t: Tone | null) => (t ? (lookToneCap[theme]?.[t] ?? 'none') : 'bold')
	const win = shownTone(look.windowTone, theme)
	if (look.sidebarTone === 'window') cap = weaker(cap, win ? tone(win) : (lookStrengthCapOpenSidebar[theme] ?? 'bold'))
	else cap = weaker(cap, tone(shownTone(look.sidebarTone, theme)))
	return weaker(cap, tone(shownTone(look.mainTone, theme)))
}

/** The backdrop strength a look shows in a theme: its own, lowered to the theme's cap; null when
 *  it shows no backdrop. */
export function shownStrength(look: Look, theme?: Theme): Strength | null {
	if (look.backdrop === 'none') return null
	const cap = strengthCap(look, theme)
	if (cap === 'none') return null
	return STRENGTH_ORDER.indexOf(look.strength) > STRENGTH_ORDER.indexOf(cap) ? cap : look.strength
}

/** Whether a theme takes the look's colour settings (tones, effects, backdrop, panels). High
 *  contrast themes don't: their contrast is the point of them. With no theme, every theme does. */
export const lookColours = (theme?: Theme) => !theme || (themeInfo[theme] as { category?: string }).category !== 'highContrast'

/** Named starting points (the gradient gallery's presets). Each is a whole look:
 *  apply one with `look.set(presetLook(p))`, then change any setting. */
// A sidebar with its own fill only goes with Flush (and Islands, where it is a card itself): beside a floating or inset card it reads as a
// second slab with a seam at the card's corner. Card layouts use Sidebar: Window.
export const LOOK_PRESETS: { id: string; name: string; note: string; look: Partial<Look> }[] = [
	{ id: 'today', name: 'Today', note: 'Solid panes that meet at a line: the theme as it comes.', look: {} },
	{ id: 'floating-glass', name: 'Floating glass', note: 'The main area floats on a mesh of the theme’s hues, the sidebar on the window beside it; glass menus, a lit top edge.', look: { layout: 'float', sidebarTone: 'window', backdrop: 'mesh', strength: 'medium', panels: 'glass', edges: 'lit', grain: true } },
	{ id: 'sidebar-vibrancy', name: 'Sidebar vibrancy', note: 'Only the sidebar is glass, over a mesh, like a macOS sidebar.', look: { backdrop: 'mesh', strength: 'medium', panels: 'glass', panelsOn: 'sidebar' } },
	{ id: 'gradient-edges', name: 'Gradient edges', note: 'The sidebar sits on the window; the gradient shows round the card and in its rim.', look: { layout: 'float', sidebarTone: 'window', backdrop: 'soft', strength: 'bold', edges: 'rim' } },
	{ id: 'pale-sidebar', name: 'Pale sidebar', note: 'Panes that meet at a line, with a paler sidebar.', look: { windowTone: 'tinted', sidebarTone: 'pale', backdrop: 'soft', strength: 'medium' } },
	{ id: 'islands', name: 'Islands', note: 'The sidebar, the main area and an open page are each a rounded card on a darker frame, with no lines between them.', look: { layout: 'islands', shadow: 'none' } },
	{ id: 'deep-sidebar', name: 'Deep sidebar', note: 'Panes that meet at a line, with a deep sidebar and a dither rising up it.', look: { windowTone: 'darker', sidebarTone: 'deep', backdrop: 'mesh', strength: 'bold', sidebarEffect: 'dither' } },
]

/** A sidebar with its own fill only goes with Flush and Islands: a card layout (Floating, Inset)
 *  puts it on the window, since a filled sidebar beside the card reads as a second slab with a seam
 *  at its corner. Islands makes the sidebar a card of its own, so it keeps its fill. */
export const sidebarFills = (layout: Look['layout']) => layout === 'flush' || layout === 'islands'
/** The look with that held: a card layout's sidebar is Window. */
export const fitLook = (look: Look): Look => (sidebarFills(look.layout) || look.sidebarTone === 'window' ? look : { ...look, sidebarTone: 'window' })

/** A preset's whole look. */
export const presetLook = (p: { look: Partial<Look> }): Look => ({ ...LOOK_DEFAULT, ...p.look })

/** The preset a look is exactly, or null (a custom look). */
export function matchingPreset(look: Look) {
	return LOOK_PRESETS.find((p) => {
		const want = presetLook(p)
		return (Object.keys(LOOK_DEFAULT) as (keyof Look)[]).every((k) => look[k] === want[k])
	}) ?? null
}

/** The attribute values a look sets; null removes the attribute (the default level). */
export function lookAttrs(look: Look, theme?: Theme): Record<string, string | null> {
	look = fitLook(look)
	if (!lookColours(theme)) look = { ...look, windowTone: 'theme', sidebarTone: 'theme', mainTone: 'theme', windowEffect: 'none', sidebarEffect: 'none', backdrop: 'none', panels: 'solid' }
	const panels = look.panels !== 'solid'
	const card = look.layout !== 'flush'
	const strength = shownStrength(look, theme)
	const win = shownTone(look.windowTone, theme)
	const onWindow = look.sidebarTone === 'window'
	// A pattern is the backdrop's first colour, so it needs a strength even with no backdrop shape.
	const dither = look.windowEffect !== 'none' || look.sidebarEffect !== 'none'
	const cap = strengthCap(look, theme)
	const ditherStrength = dither && cap !== 'none' ? (STRENGTH_ORDER.indexOf(look.strength) > STRENGTH_ORDER.indexOf(cap) ? cap : look.strength) : null
	return {
		'data-parasol-layout': card ? look.layout : null,
		'data-parasol-sidebar': onWindow ? 'window' : null,
		'data-parasol-tone-window': win,
		'data-parasol-tone-sidebar': onWindow ? win : shownTone(look.sidebarTone, theme),
		'data-parasol-tone-main': shownTone(look.mainTone, theme),
		'data-parasol-effect-window': look.windowEffect !== 'none' && ditherStrength ? look.windowEffect : null,
		'data-parasol-effect-sidebar': look.sidebarEffect !== 'none' && ditherStrength ? look.sidebarEffect : null,
		'data-parasol-pane-shadow': card && look.shadow !== 'none' ? look.shadow : null,
		'data-parasol-edges': look.edges === 'hairline' ? null : look.edges,
		'data-parasol-backdrop': strength ? look.backdrop : null,
		'data-parasol-backdrop-strength': strength ?? ditherStrength,
		'data-parasol-panels': panels ? look.panels : null,
		'data-parasol-panels-on': panels && look.panelsOn !== 'all' ? look.panelsOn : null,
		'data-parasol-grain': look.grain ? 'on' : null,
	}
}

let warned = false
/** In dev, a look on part of a page whose stylesheet has none for that (parasol.css) is said once: it would
 *  draw nothing there, and the shells inside would keep the page's. Checked after the page's CSS is in. */
function warnNotNested(root: HTMLElement) {
	const page = root.isConnected && root.ownerDocument.defaultView?.getComputedStyle(root.ownerDocument.documentElement)
	if (warned || !page || !page.getPropertyValue('--parasol-pane-gap') || page.getPropertyValue('--parasol-nested-looks')) return
	warned = true
	console.warn(
		"Parasol UI: applyLook put a look on an element inside the page, but the page's stylesheet only has looks on <html>, so it doesn't show. Import '@parasolui/ui/styles/parasol-nested-looks.css' in place of parasol.css (parasol-all-themes-nested-looks.css in place of parasol-all-themes.css).",
	)
}

/** The look root an element takes its look from: its nearest ancestor (or itself) with a look on it, else <html>. */
export const LOOK_ROOT = '[data-parasol-look], [data-parasol-layout]'
export function lookRootOf(el: Element): HTMLElement {
	return el.closest<HTMLElement>(LOOK_ROOT) ?? el.ownerDocument.documentElement
}

/**
 * Puts a look's attributes on an element (<html> by default). On any other element it marks a look
 * root (`data-parasol-look`): the shells inside it take this look, not the page's, even a flush one.
 * For that the app imports `parasol-nested-looks.css` in place of `parasol.css`; with parasol.css
 * alone the element's look doesn't show, and a dev build says so.
 */
export function applyLook(look: Look, root: HTMLElement | undefined = globalThis.document?.documentElement, theme?: Theme) {
	if (!root) return
	if (root !== root.ownerDocument.documentElement) {
		root.setAttribute('data-parasol-look', '')
		if (import.meta.env?.DEV && !warned) setTimeout(() => warnNotNested(root), 1000)
	}
	for (const [name, value] of Object.entries(lookAttrs(look, theme))) {
		if (value === null) root.removeAttribute(name)
		else root.setAttribute(name, value)
	}
}

const isLevel = <K extends Exclude<keyof Look, 'grain'>>(k: K, v: unknown) => LOOK_LEVELS[k].some(([id]) => id === v)
const isLook = (v: unknown): boolean => {
	if (!v || typeof v !== 'object') return false
	const o = v as Record<string, unknown>
	return (
		(Object.keys(LOOK_LEVELS) as (keyof typeof LOOK_LEVELS)[]).every((k) => o[k] === undefined || isLevel(k, o[k])) &&
		(o.grain === undefined || typeof o.grain === 'boolean')
	)
}

export type LookOptions = {
	/** The storage key the look is remembered under (`my-app:look`). */
	key: string
	/** The look before anything is saved. */
	fallback?: Look
	/** The app's theme state, so backdrops stay within what each theme allows. */
	theme?: { readonly shown: Theme }
	/**
	 * How the look is remembered (`persisted`'s options): `store: 'changes'` saves only
	 * the settings that differ from `fallback`, so a later default reaches everyone who never changed
	 * that setting; `sync: true` takes a look changed in another tab. Left out, as before: saved
	 * whole, this tab only.
	 */
	store?: PersistedOptions['store']
	sync?: boolean
}

export class LookState {
	#saved: Persisted<Look>
	#theme?: { readonly shown: Theme }
	/** Settings shown over the saved look for now, not saved (hold). */
	#held = $state<Partial<Look> | null>(null)

	constructor({ key, fallback = LOOK_DEFAULT, theme, store, sync = false }: LookOptions) {
		// A save from before a setting existed gets that setting's default (the old Sidebar: Window
		// is now the sidebar's tone).
		this.#saved = persisted<Look>(key, { ...fallback }, { valid: isLook, store, sync })
		const old = this.#saved.current as Look & { sidebar?: string }
		if (old.sidebar !== undefined) {
			let saved: Record<string, unknown> = {}
			try {
				saved = JSON.parse(localStorage.getItem(key) ?? '{}')
			} catch {
				// Remembering is a convenience.
			}
			if (old.sidebar === 'window' && saved.sidebarTone === undefined) old.sidebarTone = 'window'
			delete old.sidebar
		}
		for (const k of Object.keys(fallback) as (keyof Look)[]) {
			if (this.#saved.current[k] === undefined) Object.assign(this.#saved.current, { [k]: fallback[k] })
		}
		if (!sidebarFills(this.#saved.current.layout)) this.#saved.current.sidebarTone = 'window'
		this.#theme = theme
		this.apply()
		// Follow the theme: a theme with a lower cap lowers the backdrop it shows. Synced, a look
		// changed in another tab shows here too.
		if (theme || sync)
			$effect.root(() => {
				$effect(() => this.apply())
			})
	}

	get current(): Look {
		return this.#saved.current
	}

	/** The theme shown, when the look was given the app's theme state. */
	get theme(): Theme | undefined {
		return this.#theme?.shown
	}

	/** True while every setting is at today's look. */
	get isDefault(): boolean {
		return (Object.keys(LOOK_DEFAULT) as (keyof Look)[]).every((k) => this.current[k] === LOOK_DEFAULT[k])
	}

	set(patch: Partial<Look>) {
		Object.assign(this.#saved.current, patch)
		// Floating or Inset puts the sidebar on the window (fitLook); Islands keeps its fill.
		if (!sidebarFills(this.current.layout) && this.current.sidebarTone !== 'window') this.#saved.current.sidebarTone = 'window'
		this.apply()
	}

	reset() {
		this.set({ ...LOOK_DEFAULT })
	}

	/** The look on screen: the saved one, with what's held over it. */
	get shown(): Look {
		return this.#held ? { ...this.current, ...this.#held } : this.current
	}

	/** What's held over the saved look, or null. */
	get held(): Partial<Look> | null {
		return this.#held
	}

	/**
	 * Shows these settings over the saved look until released (null), without saving them or
	 * changing what Settings shows: Focus mode holds `{ layout: 'flush' }` so the page fills the
	 * window whatever the layout (Floating, Inset, Islands).
	 */
	hold(patch: Partial<Look> | null) {
		this.#held = patch
		this.apply()
	}

	apply() {
		applyLook(this.shown, undefined, this.theme)
	}
}

/** Makes the app's look state and applies the saved look at once. Make one per app, at start; pass
 *  the app's theme state so backdrops stay within what each theme allows. */
export const createLook = (options: LookOptions) => new LookState(options)
