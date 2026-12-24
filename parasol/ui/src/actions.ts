/**
 * The action registry: every command an app can run, described once with an id, a label, its
 * keyboard shortcuts and when it is available. The window's key handler runs actions through it
 * (`handleKey`), and the command palette (desktop/CommandPalette.svelte), menus, tooltips or an
 * outside controller list and run the same actions without knowing how each one works.
 * Pure: unit tested in actions.test.ts.
 *
 *   export const actions = new ActionRegistry().register(
 *     { id: 'view.palette', label: 'Command palette', group: 'View', keys: ['Mod+K'], run: () => (palette = true) },
 *   )
 *   <svelte:window onkeydown={(e) => actions.handleKey(e)} />
 *
 * A part that comes and goes (an open conversation, an open page) adds its commands while it shows:
 *
 *   $effect(() => {
 *     actions.register(...mine)
 *     return () => actions.unregister(...mine)
 *   })
 */

import type { Snippet } from 'svelte'
import { surfaceFor, undoKeyOf, undoRouterInstalled, undoStops } from './undo-router'
import { kitHost } from './host'
import { isMacOs } from './shortcut-keys'
import type { Hue } from '@parasolui/tokens/hues'
import type { IconValue } from './icon-value/value'
import { log } from './log'

export type Action = {
	/** Dotted and stable, such as `view.toggleSidebar`. */
	id: string
	/**
	 * The name that covers every state: "Captions on or off" for the docs and a registry viewer.
	 * For an on/off command, people never read this one: give `labelNow` too (design rule on labelNow).
	 */
	label: string
	/**
	 * Its name for what it will do right now, when that depends on the app: "Hide captions" while
	 * they show, "Show captions" while they don't. Menus, tooltips and the palette read it through
	 * `labelOf`; the palette also finds the action by `label`'s words.
	 */
	labelNow?: () => string
	/** The heading it sits under in the palette and in menus. */
	group?: string
	/** An icon name from the app's icon module. */
	icon?: string
	/**
	 * Its category's hue (@parasolui/tokens/hues): the palette draws the icon in the hue's text colour on a
	 * small tile of its tint. Without it, the plain muted icon.
	 */
	hue?: Hue
	/**
	 * Shortcuts such as `Mod+Alt+C`, `Shift+1` or `Escape`. `Mod` is ⌘ on a Mac and Ctrl
	 * elsewhere; `Ctrl` means the Control key itself. A letter's case doesn't matter (`C` and `c`
	 * are the same key; Shift is written as `Shift+C`). Nothing fires until the window passes its
	 * keys on: `<svelte:window onkeydown={(e) => actions.handleKey(e)} />` (the app scaffold does).
	 */
	keys?: string[]
	/** A Mac's own default shortcuts, in place of `keys` there (rebinding: ShortcutSettings). */
	macKeys?: string[]
	/** Windows' (and Linux's) own default shortcuts, in place of `keys` there. */
	windowsKeys?: string[]
	/**
	 * The keys are handled elsewhere, so a key press isn't taken: the browser's own (Paste: its event
	 * runs the action), or a part's own (a view's ↓ ⌘↵ from ViewHost's `actions()`). Listed, not run, by key.
	 */
	browserKeys?: boolean
	/** Runs while a text field has focus too. Without a modifier a key never does. */
	inFields?: boolean
	/**
	 * Its keys reach it before the focused control hears them, so Space plays and pauses after a
	 * click on a button, a tab, a switch or a checkbox, as in Premiere and YouTube (a focused
	 * button would otherwise click on Space, and a tab or a toggle would take it). Still never
	 * while typing in a text field (unless `inFields`) or with focus in a dialog, a menu or a
	 * list, and Enter stays with a focused button and the arrows with a slider, list or tab bar
	 * (`focusKeeps`). Needs the window's capture phase passed on too:
	 * `<svelte:window onkeydowncapture={(e) => actions.handleKeyFirst(e)} />`.
	 */
	beforeFocus?: boolean
	/** Left out of the palette (the palette's own action, say). */
	hidden?: boolean
	/** Whether the action can run now. Defaults to always. */
	enabled?: () => boolean
	/** Other words people type for it ("random" for Shuffle). The palette finds it by them. */
	aliases?: string[]
	/** In a palette search, after the rows that match as well: a Settings page after the things you can run. */
	searchLast?: boolean
	/**
	 * In the palette, choosing the action opens this page of items rather than running it ("Open a
	 * task" lists the tasks). Its keys and buttons still run it.
	 */
	page?: Page
	/**
	 * A page whose rows come from what is typed (search the documents), in place of the palette
	 * filtering `page`'s rows: `page` (if any) is what shows before anything is typed. Asked again
	 * on every change; only the latest answer is shown. An action with only this still opens a page.
	 */
	search?: (query: string) => Item[] | Promise<Item[]>
	/**
	 * Whether a search among the commands finds this page's rows too, under the page's name (the
	 * default). A search page whose `page` is only where it starts (recent documents) sets it false,
	 * so those rows don't show twice beside the app's own `finds`.
	 */
	pageSearched?: boolean
	/**
	 * A picker page: puts back what its rows' `live` tried when the page is left without a choice
	 * (Esc, back, closing the palette). Not called when a row is chosen.
	 */
	restore?: () => void
	/**
	 * How the palette lays its page out: `tiles` for things chosen by their picture (an image each),
	 * `gallery` for cards in groups like GalleryPicker's (a theme in its own colours), each drawn by
	 * `card`, with the item's icon, name and a check on the `current` one.
	 */
	pageView?: 'tiles' | 'gallery'
	/** A gallery page's card picture for each item (ThemeSwatch's `themeCard`). Without it, the item's `preview` image. */
	card?: Snippet<[Item]>
	/** Not offered again under Recent in the palette: something you wouldn't repeat by reflex (a delete). */
	noRecent?: boolean
	/**
	 * Intent: called when the palette highlights it, from the keys or the pointer,
	 * once each time the highlight comes to it, so the app can get ready to run it (load and decode
	 * Paper's desk picture) before it is chosen. Keep it cheap and invisible: the highlight passes
	 * over rows as the arrows move. Trying something on screen is `live`'s.
	 */
	prepare?: () => void
	run: () => void
}

/**
 * Something to find beside the actions in the palette: a task to open, a theme to switch to. Lists
 * of these come from the app's data (`provide`), so they are asked for each time the palette opens.
 */
export type Item = Pick<Action, 'id' | 'label' | 'group' | 'hue' | 'aliases' | 'keys' | 'searchLast' | 'prepare'> & {
	/**
	 * An icon name from the app's icon module, or an icon value (@parasolui/ui/icon-value) for a thing that
	 * has its own icon: a workspace's emoji, a set icon in its color, a picture.
	 */
	icon?: string | IconValue
	run: () => void
	/** A few muted words at the row's end: "12 images". */
	hint?: string
	/** Shown beside the list (or as the tile) while the item is highlighted. */
	preview?: Preview
	/** Listed before the actions ("Back to <the last document>"). */
	first?: boolean
	/**
	 * On a picker page: tried while the row is highlighted, so the app shows it before it is chosen
	 * (a theme on the whole window). The page's action `restore`s it if nothing is chosen.
	 */
	live?: () => void
	/** The row in force now (the theme in use): marked with a check, and a page opens on it. */
	current?: boolean
	/** On a page of tiles or cards: a plain row across the grid, not a card ("Customize look"). */
	wide?: boolean
	/**
	 * The row's other way to run, with ⌘↵ (Ctrl+↵ on Windows and Linux) or a ⌘-click: a found
	 * document's Open in new tab, as Notion's and VS Code's quick open do. The palette's footer
	 * names it while the row is highlighted.
	 */
	alt?: { label: string; run: () => void }
}

/** What the palette shows beside the list for the highlighted item, or as its tile. */
export type Preview = {
	title: string
	/**
	 * A picture of the thing: an address, a stored Blob, or what draws one (returning an address).
	 * A drawn picture is asked for once the highlight rests on its item, and kept while the palette
	 * is open. `max` is the longer side in px when the palette wants it smaller (a tile).
	 */
	image?: Blob | string | null | ((max?: number) => string | null)
	/** A line or two about it. */
	text?: string
	/** Facts about it, as label and value. */
	facts?: [string, string][]
	/** An icon before the title (an icon name from the app's icon module). */
	icon?: string
	/** Where it lives, a muted line over the title: its database, its folder ("Tasks"). */
	where?: string
	/** Longer text after the facts: a page's opening lines, a paragraph per line. */
	body?: string
	/**
	 * The rest of the preview, when it costs something to get (a page's text from a server). The
	 * palette asks for the highlighted row's at once and its neighbors' while nothing else is
	 * happening, keeps each answer while it is open, and draws what it has: what comes later fills
	 * in after what is there, never moving it, and the arrow keys never wait for it. Return the
	 * answer itself (not a promise) when it is at hand, so it shows in the same frame.
	 */
	load?: () => PreviewMore | null | Promise<PreviewMore | null>
}

/** What a preview's `load` adds to it. */
export type PreviewMore = Pick<Preview, 'text' | 'facts' | 'body'>

/** A page of the palette: what an action opens there instead of running. */
export type Page = () => Item[] | Promise<Item[]>

/**
 * What the palette leads with while something is selected: its name ("3 cells") and the ids of the
 * actions to offer first, the likeliest first.
 */
export type Context = { label: string; ids: string[] }

export type RegistryOptions = {
	/** Other words for actions, by id, added to any the action lists itself: one table for the app. */
	aliases?: Record<string, string[]>
	/** What is selected, for the palette to lead with. */
	context?: () => Context | null
	/** The platform whose keys run. Left out: the kit host's `os`, else the browser's platform. */
	platform?: () => Platform
}

/** Which set of shortcuts: a Mac's, or Windows' (and Linux's). */
export type Platform = 'mac' | 'windows'

/**
 * Shortcuts someone rebound, by action id and platform: only what they changed, so a default
 * changed in a later version reaches everyone who never touched it. `[]` is a shortcut cleared.
 */
export type KeyOverrides = Record<string, { mac?: string[]; windows?: string[] }>

/**
 * Where an action's keys on a platform come from: `custom` (rebound here), `default` (the action's
 * own, or its platform's own), `fallback` (the shared `keys`, because only the other platform has
 * its own), or `none`.
 */
export type KeySource = 'custom' | 'default' | 'fallback' | 'none'

/** This machine's platform, as the kit host or the browser says. */
export function hostPlatform(): Platform {
	return isMacOs(kitHost().os?.()) ? 'mac' : 'windows'
}

/** An action's name for what it will do now ("Hide captions"): `labelNow()`, else `label`. */
export function labelOf(a: Pick<Action, 'label' | 'labelNow'>): string {
	return a.labelNow?.() ?? a.label
}

/** Keys whose `KeyboardEvent.code` doesn't follow from their character. */
const CODES: Record<string, string> = {
	'=': 'Equal',
	'-': 'Minus',
	'[': 'BracketLeft',
	']': 'BracketRight',
	'/': 'Slash',
	',': 'Comma',
	'.': 'Period',
	'\\': 'Backslash',
}

function codeFor(key: string): string | null {
	if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`
	if (/^[0-9]$/.test(key)) return `Digit${key}`
	if (key === 'Space') return 'Space'
	return CODES[key] ?? null
}

function parts(binding: string): { key: string; mods: string[] } {
	const all = binding.split('+')
	// A binding for the plus key itself ends in an empty part: `Mod++`.
	const plus = all.at(-1) === ''
	return { key: plus ? '+' : all.at(-1)!, mods: all.slice(0, plus ? -2 : -1) }
}

export type KeyEventLike = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'> & {
	getModifierState?: (key: string) => boolean
}

/**
 * AltGr held: on Windows and Linux it reads as Ctrl+Alt, and on many European layouts it types
 * characters ([ is AltGr+8 on a German keyboard), so a press with it is typing, never a shortcut.
 */
export function isAltGr(e: KeyEventLike): boolean {
	return !!(e.ctrlKey && e.altKey && !e.metaKey && e.getModifierState?.('AltGraph'))
}

/**
 * True when the event is this shortcut. Letters and digits match by physical key, so Alt
 * combinations work on a Mac (where Alt changes the character typed). With Alt held a symbol
 * matches by physical key only, and AltGr never matches: on a layout where [ is typed with AltGr
 * (Ctrl+Alt+8), a Ctrl+Alt+[ shortcut must not fire while someone types.
 */
export function matchesKey(binding: string, e: KeyEventLike): boolean {
	if (isAltGr(e)) return false
	const { key, mods } = parts(binding)
	const want = new Set(mods)
	const mod = e.metaKey || e.ctrlKey
	if (want.has('Ctrl') ? !e.ctrlKey || e.metaKey : want.has('Mod') !== mod) return false
	if (want.has('Alt') !== e.altKey) return false
	const shiftAsked = want.has('Shift') === e.shiftKey
	// A symbol bound on its own (`?`, `+`) is matched by the character typed, whatever Shift it took
	// to type it on this layout, so `?` works without writing `Shift+/`.
	const symbol = !mods.length && key.length === 1 && !/[\p{L}\p{N}\s]/u.test(key)
	if (!shiftAsked && !symbol) return false
	const code = codeFor(key)
	if (shiftAsked && code !== null && e.code === code) return true
	// Alt changes the character a key types (⌥5 is [ on a German Mac, AltGr+8 on Windows): with it
	// held, only the physical key counts for a symbol.
	if (e.altKey && code !== null && !/^[a-z0-9]$/i.test(key)) return false
	return e.key.toLowerCase() === (key === 'Space' ? ' ' : key.toLowerCase())
}

/**
 * A shortcut written one way, to compare two: modifiers in one order, the key's case dropped, and
 * on Windows Ctrl and Mod as the same key. `Shift+Mod+k` and `Mod+Shift+K` are the same.
 */
export function normalBinding(binding: string, platform: Platform): string {
	const { key, mods } = parts(binding)
	const order = ['Mod', 'Ctrl', 'Alt', 'Shift', 'Meta']
	const set = new Set(mods.map((m) => (platform === 'windows' && m === 'Ctrl' ? 'Mod' : m)))
	return [...[...set].sort((a, b) => order.indexOf(a) - order.indexOf(b)), key.length === 1 ? key.toUpperCase() : key].join('+')
}

/** A shortcut as its keys, for ShortcutKeys (one cap per key, rule 16): ['⌥', '⌘', 'C'] on a Mac. */
export function bindingKeys(binding: string, mac: boolean): string[] {
	const { key, mods } = parts(binding)
	const cap = key.length === 1 ? key.toUpperCase() : key
	if (mac) {
		const sym: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Mod: '⌘' }
		const order = ['Ctrl', 'Alt', 'Shift', 'Mod']
		return [...mods.sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((m) => sym[m] ?? m), cap]
	}
	return [...mods.map((m) => (m === 'Mod' ? 'Ctrl' : m)), cap]
}

/** What each key cap is called, read out or searched for: ⌘ is Command on a Mac. */
const KEY_WORDS: Record<string, string> = { '⌘': 'Command', '⌥': 'Option', '⇧': 'Shift', '⌃': 'Control', Ctrl: 'Ctrl', Alt: 'Alt', '↵': 'Return', '/': 'Slash', '\\': 'Backslash', ',': 'Comma', '.': 'Period', '?': 'Question mark' }

/** A shortcut in words, for a screen reader: "Command Shift K" on a Mac, "Ctrl Shift K" elsewhere. */
export function keyWords(binding: string, mac: boolean): string {
	return bindingKeys(binding, mac)
		.map((k) => KEY_WORDS[k] ?? k)
		.join(' ')
}

/** Everything a search for a shortcut might type, on either platform: "⌘K Command K cmd K Ctrl K Control K". */
export function keySearchText(binding: string): string {
	const mac = bindingKeys(binding, true)
	const other = bindingKeys(binding, false)
	const aka: Record<string, string> = { '⌘': 'cmd', '⌥': 'opt alt', '⌃': 'ctrl', Ctrl: 'control', Alt: 'option' }
	return [mac.join(''), keyWords(binding, true), mac.map((k) => aka[k] ?? k).join(' '), other.join('+'), other.map((k) => aka[k] ?? k).join(' ')].join(' ')
}

/** A shortcut written for people: ⌥⌘C on a Mac, Ctrl+Alt+C elsewhere. */
export function formatKey(binding: string, mac: boolean): string {
	return bindingKeys(binding, mac).join(mac ? '' : '+')
}

/**
 * Something you type into: a text input (not a checkbox, radio, range, button, color or file
 * input, which you click), a textarea, a select, editable text, or a widget you type a value
 * into (a date field's segments are spinbuttons).
 */
export const TEXT_FIELD =
	'input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=reset], [type=color], [type=file], [type=image], [type=hidden]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role=textbox], [role=searchbox], [role=combobox], [role=spinbutton]'
/** Enter presses these itself. */
export const ACTIVATES =
	'button, a[href], summary, input[type=button], input[type=submit], input[type=reset], [role=button], [role=switch], [role=checkbox], [role=radio], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=link]'
/** These move their own focus or value with the arrows, Home, End and Page Up / Down. */
export const ARROW_OWNERS =
	'input[type=range], [role=slider], [role=listbox], [role=menu], [role=menubar], [role=radiogroup], [role=tablist], [role=tree], [role=grid], [role=separator], [role=toolbar]'
/** A dialog, a menu or an open list has the keys while focus is in it. */
export const OVERLAY = '[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-parasol-menu]'

const NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'])
const closest = (target: EventTarget | null, selector: string) => !!(target as Element | null)?.closest?.(selector)

/** Whether a key press landed in something you type into (TEXT_FIELD). A checkbox or a range isn't one. */
export function inField(target: EventTarget | null): boolean {
	return closest(target, TEXT_FIELD)
}

/**
 * Whether the focused control keeps this key from a `beforeFocus` action: a text field (unless the
 * action runs `inFields`), a dialog, menu or list with focus in it, Enter on a button-like control,
 * an arrow, Home, End or Page key on a slider, list or tab bar.
 */
export function focusKeeps(e: Pick<KeyboardEvent, 'key'> & { target: EventTarget | null }, action: Pick<Action, 'inFields'> = {}): boolean {
	const t = e.target
	if (inField(t)) return !action.inFields
	if (closest(t, OVERLAY)) return true
	if (e.key === 'Enter' && closest(t, ACTIVATES)) return true
	return NAV_KEYS.has(e.key) && closest(t, ARROW_OWNERS)
}

/**
 * After a `beforeFocus` action took a key, its keyup is the action's too: a focused button clicks
 * on Space's keyup, not its keydown. Gone at that keyup, or when the window loses focus first.
 */
function swallowKeyUp(e: KeyboardEvent) {
	const win = e.view ?? (typeof window === 'undefined' ? null : window)
	if (!win) return
	const up = (u: KeyboardEvent) => {
		if (u.code !== e.code || u.key !== e.key) return
		u.preventDefault()
		u.stopPropagation()
		done()
	}
	const done = () => {
		win.removeEventListener('keyup', up, true)
		win.removeEventListener('blur', done)
	}
	win.addEventListener('keyup', up, true)
	win.addEventListener('blur', done)
}

export class ActionRegistry {
	private readonly byId = new Map<string, Action>()
	private readonly lists = new Map<string, () => Item[] | Promise<Item[]>>()
	private readonly noMatches = new Set<(query: string) => Item[]>()
	/** Each action as registered, for its default keys. */
	private readonly originals = new Map<string, Action>()
	private readonly aliases: Record<string, string[]>
	private readonly contextNow?: () => Context | null
	private readonly platformNow: () => Platform
	private store: { current: KeyOverrides } | null = null

	constructor(options: RegistryOptions = {}) {
		this.aliases = options.aliases ?? {}
		this.contextNow = options.context
		this.platformNow = options.platform ?? hostPlatform
	}

	/**
	 * Registers actions. Each one's `keys`, read back from the registry (`get`, `list`), are the
	 * keys in force on this platform: its default, or what was rebound (`useOverrides`). So the
	 * palette, menus and tooltips show a rebound shortcut without knowing about rebinding.
	 */
	register(...actions: Action[]) {
		for (const a of actions) {
			if (this.byId.has(a.id)) throw new Error(`Action ${a.id} is registered twice`)
			const more = this.aliases[a.id]
			// The defaults, before `keys` becomes the registry's view of them.
			this.originals.set(a.id, { ...a })
			// The action itself (an app may change it in place later), or a copy with the table's aliases.
			const stored: Action = more ? { ...a, aliases: [...(a.aliases ?? []), ...more] } : a
			{
				const id = a.id
				const registry = this
				Object.defineProperty(stored, 'keys', {
					enumerable: true,
					configurable: true,
					// Undefined when it has none, as an action without `keys` always read.
					get: () => {
						const keys = registry.keysOf(id)
						return keys.length ? keys : undefined
					},
					// An action changed in place (`a.keys = […]`) changes its default.
					set: (next: string[] | undefined) => (registry.originals.get(id)!.keys = next),
				})
			}
			this.byId.set(a.id, stored)
		}
		return this
	}

	/**
	 * Takes actions out again, by action or id, so they can be registered anew (a part that mounts and
	 * unmounts adds them in an `$effect` and removes them in its cleanup). An id that isn't registered
	 * is ignored. Their rebound keys stay kept, for when they come back. Returns the registry.
	 */
	unregister(...actions: (Action | string)[]) {
		for (const a of actions) {
			const id = typeof a === 'string' ? a : a.id
			const stored = this.byId.get(id)
			const original = this.originals.get(id)
			// The action object reads its keys from the registry while registered: give it back its own,
			// so the same object can be registered again.
			if (stored && original) Object.defineProperty(stored, 'keys', { value: original.keys, enumerable: true, configurable: true, writable: true })
			this.byId.delete(id)
			this.originals.delete(id)
		}
		return this
	}

	/** The platform whose keys run here. */
	platform(): Platform {
		return this.platformNow()
	}

	/**
	 * Where rebound shortcuts are kept: an object whose `current` is the overrides, such as
	 * `persisted('app:shortcuts', {}, { store: 'changes', sync: true })`, or the app's account
	 * settings. Read reactively when `current` is reactive state. Returns the registry.
	 */
	useOverrides(store: { current: KeyOverrides }) {
		this.store = store
		return this
	}

	/** Whether the app said where rebound shortcuts are kept (`useOverrides`). */
	keepsOverrides(): boolean {
		return !!this.store
	}

	/** The rebound shortcuts, as kept (empty without `useOverrides`). */
	overrides(): KeyOverrides {
		return this.store?.current ?? {}
	}

	/** An action's default keys on a platform: its platform's own, else its `keys`. */
	defaultKeysOf(a: Action | string, platform: Platform = this.platform()): string[] {
		const o = this.originals.get(typeof a === 'string' ? a : a.id)
		if (!o) return []
		return (platform === 'mac' ? o.macKeys : o.windowsKeys) ?? o.keys ?? []
	}

	/** The keys in force for an action on a platform (this one by default): rebound, else the default. */
	keysOf(a: Action | string, platform: Platform = this.platform()): string[] {
		const id = typeof a === 'string' ? a : a.id
		return this.overrides()[id]?.[platform] ?? this.defaultKeysOf(id, platform)
	}

	/** Where an action's keys on a platform come from (KeySource). */
	keySource(a: Action | string, platform: Platform = this.platform()): KeySource {
		const id = typeof a === 'string' ? a : a.id
		if (this.overrides()[id]?.[platform]) return 'custom'
		const o = this.originals.get(id)
		if (!o) return 'none'
		if ((platform === 'mac' ? o.macKeys : o.windowsKeys) !== undefined) return 'default'
		if (!o.keys?.length) return 'none'
		return (platform === 'mac' ? o.windowsKeys : o.macKeys) !== undefined ? 'fallback' : 'default'
	}

	private overridesToWrite(): KeyOverrides {
		if (!this.store) this.store = { current: {} }
		return this.store.current
	}

	/** Rebinds an action on a platform: `[]` clears its shortcut there. */
	setKeys(id: string, platform: Platform, keys: string[]) {
		const all = this.overridesToWrite()
		all[id] = { ...all[id], [platform]: [...keys] }
	}

	/** Puts back an action's default keys, on one platform or both. */
	resetKeys(id: string, platform?: Platform) {
		const all = this.overridesToWrite()
		const own = all[id]
		if (!own) return
		if (!platform || Object.keys(own).every((p) => p === platform)) {
			delete all[id]
			return
		}
		const next = { ...own }
		delete next[platform]
		all[id] = next
	}

	/** Puts back every default, on one platform or both. */
	resetAllKeys(platform?: Platform) {
		for (const id of Object.keys(this.overrides())) this.resetKeys(id, platform)
	}

	/** Whether anything is rebound, on one platform or either. */
	hasOverrides(platform?: Platform): boolean {
		return Object.values(this.overrides()).some((o) => (platform ? o[platform] !== undefined : Object.keys(o).length > 0))
	}

	/** The other actions that share a shortcut with this one on a platform, with the shared keys. */
	conflictsOf(a: Action | string, platform: Platform = this.platform()): { binding: string; actions: Action[] }[] {
		const id = typeof a === 'string' ? a : a.id
		const out: { binding: string; actions: Action[] }[] = []
		for (const binding of this.keysOf(id, platform)) {
			const want = normalBinding(binding, platform)
			const others = this.list().filter((o) => o.id !== id && this.keysOf(o.id, platform).some((k) => normalBinding(k, platform) === want))
			if (others.length) out.push({ binding, actions: others })
		}
		return out
	}

	/** The action that already has these keys on a platform, other than `except`. */
	actionWithKeys(binding: string, platform: Platform, except?: string): Action | undefined {
		const want = normalBinding(binding, platform)
		return this.list().find((o) => o.id !== except && this.keysOf(o.id, platform).some((k) => normalBinding(k, platform) === want))
	}

	/**
	 * Names a list of things the palette searches along with the actions ("tasks", "documents").
	 * `list` is called each time the palette opens. Returns what takes the list out again.
	 */
	provide(name: string, list: () => Item[] | Promise<Item[]>): () => void {
		if (this.lists.has(name)) throw new Error(`The list ${name} is provided twice`)
		this.lists.set(name, list)
		return () => this.lists.delete(name)
	}

	/** Every provided list's items, as they are now. A list that fails is left out. */
	async items(): Promise<Item[]> {
		const all = await Promise.all(
			[...this.lists.values()].map(async (list) => {
				try {
					return await list()
				} catch {
					return []
				}
			}),
		)
		return all.flat()
	}

	/**
	 * Adds rows the palette offers when a search finds nothing: what the words could still mean
	 * ("New task named …"). Returns what takes them out again.
	 */
	provideNoMatch(rows: (query: string) => Item[]): () => void {
		this.noMatches.add(rows)
		return () => this.noMatches.delete(rows)
	}

	/** What to offer for a search that found nothing. A provider that throws is skipped. */
	noMatch(query: string): Item[] {
		return [...this.noMatches].flatMap((rows) => {
			try {
				return rows(query)
			} catch {
				return []
			}
		})
	}

	/** What is selected, with the actions to offer first: the ones that exist, aren't hidden and can run now. */
	context(): { label: string; actions: Action[] } | null {
		const c = this.contextNow?.()
		if (!c) return null
		const actions = c.ids.map((id) => this.byId.get(id)).filter((a): a is Action => !!a && !a.hidden && this.isEnabled(a))
		return actions.length ? { label: c.label, actions } : null
	}

	get(id: string) {
		return this.byId.get(id)
	}

	/** An action's name for what it will do now, by action or id ('' for an unknown id). */
	labelOf(a: Action | string): string {
		const action = typeof a === 'string' ? this.byId.get(a) : a
		return action ? labelOf(action) : ''
	}

	list(): Action[] {
		return [...this.byId.values()]
	}

	isEnabled(a: Action) {
		return a.enabled ? a.enabled() : true
	}

	/** Runs an action by id. Returns false when there is no such action or it can't run now. */
	run(id: string): boolean {
		const a = this.byId.get(id)
		if (!a || !this.isEnabled(a)) return false
		log.info('action', `Ran ${a.id}`, { id: a.id, via: 'run' })
		a.run()
		return true
	}

	/** The enabled action a key press triggers, if any. */
	forKey(e: KeyEventLike): Action | undefined {
		return this.list().find((a) => !a.browserKeys && a.keys?.some((k) => matchesKey(k, e)) && this.isEnabled(a))
	}

	/**
	 * Runs the action for a key press and stops the browser's own handling of it. A key with no
	 * ⌘ / Ctrl is left alone while a field has focus, unless the action says `inFields`.
	 *
	 * ⌘Z has one owner per app, so one press never undoes twice. A key a part already
	 * handled (`defaultPrevented`: a view's own ⌘Z) is left alone. Undo and redo keys are left to a
	 * focused text field's own undo, and to the undo router (undo-router.ts) when it is installed
	 * and has a surface for them: the router then sends ⌘Z to whichever was used last.
	 */
	handleKey(e: KeyboardEvent): boolean {
		if (e.defaultPrevented || e.isComposing) return false
		const a = this.forKey(e)
		if (!a) return false
		const did = undoKeyOf(e, e.metaKey)
		if (did && !a.inFields && inField(e.target)) return false
		if (did && undoRouterInstalled() && (surfaceFor(e.target, did) || (did === 'undo' && undoStops()))) return false
		if (!a.inFields && !(e.metaKey || e.ctrlKey) && inField(e.target)) return false
		e.preventDefault()
		log.info('action', `Ran ${a.id}`, () => ({ id: a.id, via: 'key', key: e.key }))
		a.run()
		return true
	}

	/**
	 * The window's keys in the capture phase, before any element hears them: runs a `beforeFocus`
	 * action for its key unless the focused control keeps it (`focusKeeps`), and stops the key
	 * there, its keyup too. Anything else is left for `handleKey`. Wire it beside `handleKey`:
	 *
	 *   <svelte:window onkeydowncapture={(e) => actions.handleKeyFirst(e)} onkeydown={(e) => actions.handleKey(e)} />
	 *
	 * focus-fit then leaves `data-focus-source` as it was (the key acted on no focused control),
	 * so a control clicked last draws no ring after it (design rule 87).
	 */
	handleKeyFirst(e: KeyboardEvent): boolean {
		if (e.defaultPrevented || e.isComposing) return false
		const a = this.forKey(e)
		if (!a?.beforeFocus || undoKeyOf(e, e.metaKey) || focusKeeps(e, a)) return false
		e.preventDefault()
		e.stopPropagation()
		swallowKeyUp(e)
		log.info('action', `Ran ${a.id}`, () => ({ id: a.id, via: 'key', key: e.key }))
		a.run()
		return true
	}
}
