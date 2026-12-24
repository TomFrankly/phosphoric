/**
 * An app's theme: every theme in @parasolui/tokens, plus System (light or dark from the computer). A
 * theme puts a root class on <html> (`parasol-dark`, `parasol-nordDark`; light has none) and mode classes
 * (`dark-mode`, `light-mode`, `<id>-mode`) that the tokens and the kit read. The choice is
 * remembered under the app's key, and the saved theme is applied as soon as the state is made, so
 * a reload never flashes or falls back to light.
 *
 *   // src/theme.svelte.ts
 *   export const theme = createTheme({ key: 'my-app:theme' })
 *
 * Pair it with ThemePicker (@parasolui/ui/theme-picker), opened from a control labelled "Theme", and
 * give the command palette its Set theme… page (`themeAction`), a gallery of the same cards:
 *
 *   actions.register(themeAction(theme, () => (palette.at = 'theme.set')))
 *
 * Only the theme on screen (theme-sheets.ts): parasol.css has Light's and Dark's tokens alone, and the state loads another
 * theme's file when it is shown, putting its classes on <html> once the file has loaded, so the old theme stays until
 * then (at start, the theme's Light or Dark mode goes on at once). For a reload in a saved theme to paint in it from the first frame, add the boot script with the same key (the
 * kit's Vite plugin: `parasol({ theme: { key: 'my-app:theme' } })`, theme-boot.mjs). An app on parasol-all-themes.css
 * loads nothing. `ready` resolves once the theme shown at start is on <html>.
 */
import { themeInfo, themes, type Theme } from '@parasolui/tokens/themes'
import { persisted, type Persisted, type PersistedOptions } from './persisted.svelte'
import { untrack } from 'svelte'
import type { Action, Item } from './actions'
// Read through the namespace: Vite's dependency scan sees only a component's scripts, not the
// snippet this exports, and a named import of it fails the scan (so every dependency was found one
// page load at a time, each one reloading the page).
import * as swatch from './components/theme-picker/theme-swatch.svelte'
import { loadThemeSheet, onThemeSheetsOn, themeSheetLoaded, useThemeSheets, watchThemeSheets } from './theme-sheets'
import { PAGE_COLORS_ATTR } from '../theme-boot.mjs'

export type ThemeChoice = Theme | 'system'

export type ThemeOptions = {
	/** The storage key the choice is remembered under (`my-app:theme`). */
	key: string
	/** The choice before anything is saved. */
	fallback?: ThemeChoice
	/** Also keep `.dark` on <html> for a dark theme, so Tailwind's `dark:` variants follow. */
	darkClass?: boolean
	/**
	 * Theme id → URL of its token file, to load each theme as it's shown whatever the page's CSS is. Left out, the kit's
	 * own files (`@parasolui/tokens/theme-sheets`) load when the page has parasol.css (base.css), and none with
	 * parasol-all-themes.css.
	 */
	sheets?: Record<string, string>
	/**
	 * How the choice is remembered (`persisted`'s options): `store: 'changes'` saves it
	 * only when it differs from `fallback`, so a later default reaches everyone who never picked one;
	 * `sync: true` takes a theme picked in another tab. Left out, as before: saved whole, this tab only.
	 */
	store?: PersistedOptions['store']
	sync?: boolean
}

const rootClass = (t: Theme) => (t === 'light' ? null : `parasol-${t}`)
const modeClasses = (t: Theme) => {
	const mode = themeInfo[t].scheme === 'dark' ? 'dark-mode' : 'light-mode'
	return t === 'light' || t === 'dark' ? [mode] : [mode, `${t}-mode`]
}
const isChoice = (c: unknown): c is ThemeChoice => c === 'system' || (themes as readonly unknown[]).includes(c)

/** The label a theme or System shows under. */
export const themeLabel = (c: ThemeChoice) => (c === 'system' ? 'System' : themeInfo[c].label)

/** The themes in groups for a picker (Standard, High contrast, Community, Playful), in the tokens' order. */
export const themeGroups: { id: string; label: string; themes: Theme[] }[] = (() => {
	const labels: Record<string, string> = { standard: 'Standard', highContrast: 'High contrast', community: 'Community', playful: 'Playful' }
	const groups = new Map<string, Theme[]>()
	for (const t of themes) {
		const c = (themeInfo[t] as { category?: string }).category ?? 'other'
		groups.set(c, [...(groups.get(c) ?? []), t])
	}
	return [...groups].map(([id, list]) => ({ id, label: labels[id] ?? 'Other', themes: list }))
})()

export class ThemeState {
	/** A theme fixed from outside (an example alone, `?theme=dark`): shown, never remembered. */
	pinned = $state<Theme | null>(null)
	/** A theme being tried (a picker's highlighted row): shown, not chosen. `set` ends it. */
	trying = $state<ThemeChoice | null>(null)
	/** True while the page prints: light is shown, since paper is white (styles/print.css). */
	printing = $state(false)
	#saved: Persisted<{ choice: ThemeChoice }>
	#systemDark = $state(false)
	#darkClass: boolean
	/** The theme the last apply() asked for: a file that loads after a newer switch doesn't paint its theme. */
	#want: Theme | undefined
	/** Resolves once the theme shown at start is on <html> (at once, unless its token file has to load). */
	ready: Promise<void> = Promise.resolve()
	/**
	 * The theme shown whose file didn't load (offline, or gone after a new deploy): it shows in Light or Dark, by its mode,
	 * and its file is fetched again the next time it's shown. Null while the theme shown has its own colors.
	 */
	failed = $state<Theme | null>(null)
	/** Whether a whole theme has been put on <html> yet (before that, only its Light or Dark mode). */
	#painted = false

	constructor({ key, fallback = 'system', darkClass = false, sheets, store, sync = false }: ThemeOptions) {
		this.#darkClass = darkClass
		if (sheets) useThemeSheets(sheets)
		this.#saved = persisted<{ choice: ThemeChoice }>(key, { choice: fallback }, { valid: (v) => isChoice((v as { choice?: unknown } | null)?.choice), store, sync })
		if (typeof window === 'undefined') return
		// A theme picked in another tab shows here too.
		if (sync)
			$effect.root(() => {
				$effect((): void => {
					void this.choice
					untrack((): void => void this.apply())
				})
			})
		const media = matchMedia('(prefers-color-scheme: dark)')
		this.#systemDark = media.matches
		media.addEventListener('change', () => {
			this.#systemDark = media.matches
			if ((this.trying ?? this.choice) === 'system') this.apply()
		})
		// Paper is white: print in light, whatever is shown, and put the theme back after.
		window.addEventListener('beforeprint', () => {
			this.printing = true
			this.apply()
		})
		window.addEventListener('afterprint', () => {
			this.printing = false
			this.apply()
		})
		// The kit's CSS arrived after this state was made (a page that loads it later): load the theme's file now.
		onThemeSheetsOn(() => void this.apply())
		// A theme set on any element loads its file, whatever the page itself shows (Light, Dark and System load none).
		watchThemeSheets()
		this.ready = this.apply()
	}

	get choice(): ThemeChoice {
		return this.#saved.current.choice
	}

	/** The theme shown: light while printing, else the pinned one, the choice, or light / dark from the computer for System. */
	get shown(): Theme {
		if (this.printing) return 'light'
		if (this.pinned) return this.pinned
		const c = this.trying ?? this.choice
		if (c !== 'system') return c
		return this.#systemDark ? 'dark' : 'light'
	}

	/** The choice's name ("System", "Nord Dark"). Not the label of the control that opens the picker: that is "Theme". */
	get label(): string {
		return themeLabel(this.choice)
	}

	set(choice: ThemeChoice) {
		this.trying = null
		this.#saved.current.choice = choice
		this.apply()
	}

	/** Shows a theme without choosing it (null: back to the choice). Nothing is remembered. */
	preview(choice: ThemeChoice | null) {
		if (this.trying === choice) return
		this.trying = choice
		this.apply()
	}

	/**
	 * Puts the shown theme's classes on <html>. Runs on its own at start and on every change. With sheets, a theme
	 * whose file hasn't loaded yet goes on once it has (the returned promise), keeping the old one until then.
	 */
	apply(): Promise<void> {
		if (typeof document === 'undefined') return Promise.resolve()
		const shown = this.shown
		this.#want = shown
		if (themeSheetLoaded(shown)) {
			this.failed = null
			this.#paint(shown)
			return Promise.resolve()
		}
		// Nothing on <html> yet (no boot script): its Light or Dark mode at once, so a dark theme never starts light.
		if (!this.#painted) this.#paintMode(shown)
		return loadThemeSheet(shown).then((ok) => {
			if (this.#want !== shown) return
			this.failed = ok ? null : shown
			this.#paint(shown)
		})
	}

	#paint(shown: Theme) {
		const root = document.documentElement
		if (root.hasAttribute(PAGE_COLORS_ATTR)) {
			root.removeAttribute(PAGE_COLORS_ATTR)
			root.style.removeProperty('background-color')
			root.style.removeProperty('color')
		}
		this.#painted = true
		for (const t of themes) {
			const cls = rootClass(t)
			if (cls) root.classList.toggle(cls, t === shown)
			root.classList.remove(...modeClasses(t))
		}
		root.classList.add(...modeClasses(shown))
		const dark = themeInfo[shown].scheme === 'dark'
		if (this.#darkClass) root.classList.toggle('dark', dark)
		root.style.colorScheme = dark ? 'dark' : 'light'
	}

	/** The theme's Light or Dark mode alone, unless something (the boot script) has put a mode on <html> already. */
	#paintMode(shown: Theme) {
		const root = document.documentElement
		if (root.classList.contains('dark-mode') || root.classList.contains('light-mode')) return
		const dark = themeInfo[shown].scheme === 'dark'
		root.classList.add(dark ? 'dark-mode' : 'light-mode')
		if (this.#darkClass && dark) root.classList.add('dark')
		root.style.colorScheme = dark ? 'dark' : 'light'
	}
}

/** Makes the app's theme state and applies the saved theme at once. Make one per app, at start. */
export const createTheme = (options: ThemeOptions) => new ThemeState(options)

export type ThemeActionOptions = {
	/** Adds a Customize look row under the cards: open the app's theme picker on its Look page. */
	customize?: () => void
}

/**
 * The palette's Set theme… action: a gallery page (ThemePicker's cards, each theme in its own
 * colours) of System and every theme in its group, the one in use checked and highlighted first.
 * A theme applies only when it is chosen (↵ or a click): moving the highlight never repaints the
 * window, which would flash. `customize` adds a Customize look row that opens the app's own theme
 * picker on its Look page; the look isn't set from the palette. Choosing the action from a key or
 * button runs `open`, which should open the palette on this page (CommandPalette's `at = 'theme.set'`):
 *
 *   registry.register(themeAction(theme, () => { paletteAt = 'theme.set'; paletteOpen = true }, {}, {
 *     customize: () => { themePage = 'look'; themeMenu = true },
 *   }))
 */
export function themeAction(theme: ThemeState, open: () => void, extra: Partial<Action> = {}, options: ThemeActionOptions = {}): Action {
	const row = (c: ThemeChoice, group: string): Item => ({
		id: c,
		label: themeLabel(c),
		group,
		icon: c === 'system' ? 'lucide:monitor' : themeInfo[c].icon,
		aliases: c === 'system' ? ['auto', 'computer'] : undefined,
		current: theme.choice === c,
		run: () => theme.set(c),
	})
	const customize: Item[] = options.customize
		? [{ id: 'customize', label: 'Customize look', icon: 'lucide:sliders-horizontal', wide: true, aliases: ['look', 'layout', 'backdrop', 'glass'], run: options.customize }]
		: []
	return {
		id: 'theme.set',
		label: 'Set theme…',
		group: 'View',
		icon: 'lucide:palette',
		aliases: ['theme', 'dark mode', 'light mode', 'colours', 'appearance'],
		page: () => [row('system', 'Standard'), ...themeGroups.flatMap((g) => g.themes.map((t) => row(t, g.label))), ...customize],
		pageView: 'gallery',
		card: swatch.themeCard,
		run: open,
		...extra,
	}
}
