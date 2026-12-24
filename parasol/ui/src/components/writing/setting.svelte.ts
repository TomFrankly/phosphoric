/**
 * The writing modes' settings: Focus, Hemingway, Paper and Teleprompter. One set
 * for the whole app, remembered in this browser (persisted). WritingSettings shows them as rows;
 * WritingMenu turns the modes on and off; PageShell, PageEditor and Teleprompter read them.
 *
 * - `writingSetting.focus` … `.teleprompter`: each mode's options.
 * - `writingSetting.text`: the page's text width (and Paper's sheet round it), size, font, line
 *   spacing and weight (text.ts). One width drives both: Paper's old page width is migrated to the
 *   text width that gives the same sheet.
 * - `writingSetting.view`: the toolbar and status bar shown or hidden (outside Focus mode too),
 *   and indent guides.
 * - `writingModes.focus`: Focus mode is one for the whole window, on or off now (not remembered:
 *   a reload brings the app back as it was).
 * - `writingModes.of(id)` / `.set(id, mode, on)`: Paper and Hemingway are per page,
 *   remembered for each page id. A page never turned either way gets Paper from `paper.newDocs`.
 * - `pageText.text(id)` / `.set(id, { size, font, width })`: Font Size, Font Style and Text Width
 *   per page, kept for each document, over `writingSetting.text` (a page never set
 *   follows the app's). Kept in this browser; an app can keep them on the page instead with its
 *   own `PageTextStore` (`pageTextValue`, `withPageText` and `pageTextOver` do the work).
 */
import { persisted, readPersisted } from '../../persisted.svelte'
import { PAPER_DESK_DEFAULT_COLOR } from '../paper/desk-colors.palette'
import { PAPER_MOTION_DEFAULTS, paperMotionSettings, type PaperMotionSettings } from '../paper/paper-motion'
import { SIZE_RANGE, SPEED_RANGE, TELEPROMPTER_DEFAULTS, teleprompterSettings, type TeleprompterSettings } from '../teleprompter/teleprompter'
import { PAPER_DEFAULT_WIDTH, TEXT_DEFAULTS, textOptions, textWidthForSheet, type TextOptions } from './text'

export type FocusOptions = {
	/** Entering Focus mode also goes full screen. */
	fullscreen: boolean
	/** Entering Focus mode also turns Hemingway mode on, for that page. */
	hemingway: boolean
	/** The page's details (properties) stay in Focus mode. */
	details: boolean
	/** The writing timer floats in the corner while it runs (FloatingTimer). */
	timer: boolean
}

export type HemingwayOptions = {
	/** Arrow keys, clicks and scrolling move the caret; off, it stays at the end. */
	navigation: boolean
	/** Backspace and Delete work. */
	backspace: boolean
	/** Every paragraph but the one you're in fades. */
	dim: boolean
	/** The line you're typing stays at one height on the screen (typewriter scrolling). */
	anchor: boolean
}

export type PaperTone = 'white' | 'sepia'

export type PaperOptions = {
	/** The desk's colour, behind the sheet (a hex). */
	color: string
	/** A picture on the desk instead (a PaperBackground id), or null for the colour. */
	image: string | null
	/** The picture moves gently (paper motion). */
	motion: boolean
	/** How it moves: Intensity, Speed, Displacement, Noise scale, Vignette, Frame rate and Resolution (PaperDesk's motionSettings). */
	effects: PaperMotionSettings
	tone: PaperTone
	/** New pages open in Paper mode. */
	newDocs: boolean
}

/** The Teleprompter's settings (speed, size, width, mirror, reading line, Auto or Manual, split, colour, spacing, dim). */
export type TeleprompterOptions = TeleprompterSettings

export type ViewOptions = {
	/** The page's toolbar (its top bar) shows; hidden, it comes back while the pointer is at the top edge. */
	toolbar: boolean
	/** The status bar shows; hidden, it comes back while the pointer is at the bottom edge. */
	statusBar: boolean
	/** Faint lines down the left of nested blocks, one per level. */
	indentGuides: boolean
}

export type WritingOptions = {
	text: TextOptions
	view: ViewOptions
	focus: FocusOptions
	hemingway: HemingwayOptions
	paper: PaperOptions
	teleprompter: TeleprompterOptions
}

/** Paper's old page width range. The sheet now follows the text width (`writingSetting.text.width`). @deprecated */
export const PAPER_WIDTH = { min: 600, max: 1200, step: 50 } as const
export const TELEPROMPTER_SPEED = SPEED_RANGE
export const TELEPROMPTER_SIZE = SIZE_RANGE

export const WRITING_DEFAULTS: WritingOptions = {
	text: { ...TEXT_DEFAULTS },
	view: { toolbar: true, statusBar: true, indentGuides: false },
	focus: { fullscreen: false, hemingway: false, details: false, timer: true },
	hemingway: { navigation: true, backspace: true, dim: true, anchor: true },
	paper: { color: PAPER_DESK_DEFAULT_COLOR, image: null, motion: true, effects: { ...PAPER_MOTION_DEFAULTS }, tone: 'white', newDocs: false },
	teleprompter: { ...TELEPROMPTER_DEFAULTS },
}

export const WRITING_SETTING_KEY = 'parasol:writing'
export const WRITING_PAGES_KEY = 'parasol:writing-pages'

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** A saved value over the defaults, one mode at a time, so a field added later gets its default. */
function merged(saved: unknown, stored: unknown = saved): WritingOptions {
	const s = plain(saved) ? saved : {}
	const out = {} as Record<string, unknown>
	for (const [mode, defaults] of Object.entries(WRITING_DEFAULTS)) {
		const v = s[mode]
		out[mode] = { ...defaults, ...(plain(v) ? v : {}) }
	}
	// Paper's effects are a set of their own: a saved set missing a field (added later) gets its default.
	const paper = out.paper as PaperOptions & { width?: unknown }
	paper.effects = paperMotionSettings(plain(paper.effects) ? (paper.effects as Partial<PaperMotionSettings>) : null)
	// Paper's page width became the text width (the sheet is the text plus its margins): a sheet
	// someone chose stays that wide. The default sheet stays the page's own width.
	// What was stored, not the defaults merged under it, says whether a text width was ever saved.
	const text = plain(stored) && plain(stored.text) ? (s.text as Partial<TextOptions>) : null
	const oldSheet = paper.width
	delete paper.width
	out.text = textOptions(text ?? (typeof oldSheet === 'number' && oldSheet !== PAPER_DEFAULT_WIDTH ? { width: textWidthForSheet(oldSheet) } : null))
	return out as WritingOptions
}

const saved = persisted<WritingOptions>(WRITING_SETTING_KEY, structuredClone(WRITING_DEFAULTS), plain)
saved.current = merged(saved.current, readPersisted<unknown>(WRITING_SETTING_KEY, null))

/** The app's writing settings: `writingSetting.text.width = 700` changes and remembers one. */
export const writingSetting = {
	get text(): TextOptions {
		return saved.current.text
	},
	get view(): ViewOptions {
		return saved.current.view
	},
	get focus(): FocusOptions {
		return saved.current.focus
	},
	get hemingway(): HemingwayOptions {
		return saved.current.hemingway
	},
	get paper(): PaperOptions {
		return saved.current.paper
	},
	get teleprompter(): TeleprompterOptions {
		return saved.current.teleprompter
	},
	/** A whole new set (the Teleprompter's controls hand one back): `bind:settings={writingSetting.teleprompter}`. */
	set teleprompter(value: TeleprompterOptions) {
		saved.current.teleprompter = { ...WRITING_DEFAULTS.teleprompter, ...value }
	},
	/** The text's numbers, Paper's effects and Teleprompter numbers kept in range. */
	clamp() {
		Object.assign(saved.current.text, textOptions(saved.current.text))
		const p = saved.current.paper
		p.effects = paperMotionSettings(p.effects)
		Object.assign(saved.current.teleprompter, teleprompterSettings(saved.current.teleprompter))
	},
	/** The text settings back to their defaults (the page's own width and type). */
	resetText() {
		// In place: a settings page holding writingSetting.text keeps showing it.
		Object.assign(saved.current.text, TEXT_DEFAULTS)
	},
	/** Paper's effects back to their defaults (the settings page's Reset). */
	resetPaperEffects() {
		saved.current.paper.effects = { ...PAPER_MOTION_DEFAULTS }
	},
	/** Every setting back to its default. */
	reset() {
		saved.current = structuredClone(WRITING_DEFAULTS)
	},
}

export type PageMode = 'paper' | 'hemingway'
type PageModes = Record<string, Partial<Record<PageMode, boolean>>>

const pages = persisted<PageModes>(WRITING_PAGES_KEY, {}, plain)
let focus = $state(false)

/** Which modes are on now: Focus for the window, Paper and Hemingway for each page. */
export const writingModes = {
	get focus() {
		return focus
	},
	set focus(on: boolean) {
		focus = on
	},
	/** Whether a mode is on for a page. Paper falls back to "Paper mode on new pages". */
	on(id: string, mode: PageMode): boolean {
		const chosen = pages.current[id]?.[mode]
		if (chosen !== undefined) return chosen
		return mode === 'paper' ? saved.current.paper.newDocs : false
	},
	set(id: string, mode: PageMode, on: boolean) {
		pages.current[id] = { ...pages.current[id], [mode]: on }
	},
	toggle(id: string, mode: PageMode) {
		this.set(id, mode, !this.on(id, mode))
	},
	/** Forgets a page (when it's deleted). */
	forget(id: string) {
		delete pages.current[id]
		if (texts.current[id]) delete texts.current[id]
	},
}

/** A page's own font size, font and text width (its ⋯ menu's Font Size, Font Style and Text Width), over the app's. */
export type PageText = Partial<Pick<TextOptions, 'size' | 'font' | 'width'>>
export const WRITING_PAGE_TEXT_KEY = 'parasol:writing-page-text'
const PAGE_TEXT_KEYS = ['size', 'font', 'width'] as const

/**
 * Where pages' text settings are kept: this browser (`pageText`, the default) or the app's own
 * store (Flybase keeps them on the page's row, for everyone). TextMenu takes one as `store`.
 */
export type PageTextStore = {
	/** What this page sets itself (nothing for a page never set). */
	of(id: string): PageText
	/** The page's text: the app's settings with this page's own over them. */
	text(id: string | null | undefined): TextOptions
	/** Sets this page's size, font or width; `undefined` goes back to the app's (Default). */
	set(id: string, change: PageText): void
	/** Whether this person may change the page's settings (left out: yes). */
	can?(id: string): boolean
}

const owns = (t: PageText | undefined): t is PageText => !!t && PAGE_TEXT_KEYS.some((k) => t[k] !== undefined)

/** A page's settings from what was stored (a row's value, a saved map): only the three, each kept in range. */
export function pageTextValue(v: unknown): PageText {
	if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
	const out: PageText = {}
	for (const k of PAGE_TEXT_KEYS) {
		const x = (v as Record<string, unknown>)[k]
		if (x === undefined) continue
		if (k === 'font' && typeof x !== 'string') continue
		if (k === 'size' && typeof x !== 'number') continue
		;(out as Record<string, unknown>)[k] = textOptions({ [k]: x })[k]
	}
	return out
}

/** `own` with `change` over it: a key set to `undefined` goes; the rest are kept in range. Empty when nothing's left. */
export function withPageText(own: PageText, change: PageText): PageText {
	const next: PageText = { ...own }
	for (const k of PAGE_TEXT_KEYS) {
		if (!(k in change)) continue
		const v = change[k]
		if (v === undefined) delete next[k]
		else (next as Record<string, unknown>)[k] = textOptions({ [k]: v })[k]
	}
	return owns(next) ? next : {}
}

/** The app's text (writingSetting.text) with a page's own settings over it. */
export function pageTextOver(own: PageText | undefined): TextOptions {
	if (!owns(own)) return saved.current.text
	const out: Partial<TextOptions> = { ...saved.current.text }
	for (const k of PAGE_TEXT_KEYS) if (own[k] !== undefined) (out as Record<string, unknown>)[k] = own[k]
	return textOptions(out)
}

// Kept only while some page has settings: the key goes once the last is dropped.
const texts = persisted<Record<string, PageText>>(WRITING_PAGE_TEXT_KEY, {}, { valid: plain, store: 'changes' })

/**
 * Font Size, Font Style and Text Width per page, kept on each
 * document: a page someone set keeps them; one never set (or set back to Default) follows the
 * app's (writingSetting.text, Settings › Writing). This store keeps them in this browser per page
 * id, like Paper and Hemingway; an app that can keep them on the page itself passes its own
 * PageTextStore instead (and can move these over with `saved` and `drop`). A width of `null` is a
 * choice too (the page's own width); `undefined` follows the app.
 */
export const pageText: PageTextStore & {
	/** Every page this browser keeps settings for. */
	saved(): Record<string, PageText>
	/** Forgets one page's (after an app moved them onto the page). */
	drop(id: string): void
} = {
	of(id) {
		return texts.current[id] ?? {}
	},
	text(id) {
		return pageTextOver(id ? texts.current[id] : undefined)
	},
	set(id, change) {
		const next = withPageText(texts.current[id] ?? {}, change)
		if (owns(next)) texts.current[id] = next
		else delete texts.current[id]
	},
	saved() {
		return { ...texts.current }
	},
	drop(id) {
		if (texts.current[id]) delete texts.current[id]
	},
}

/** A page's own desk (its ⋯ menu's Paper Background), over the app's default (Settings' Default Paper Background). */
export type PageDesk = { color: string; image: string | null }
export const WRITING_PAGE_DESK_KEY = 'parasol:writing-page-desk'
const isDesk = (v: unknown): v is PageDesk => plain(v) && typeof v.color === 'string' && (v.image === null || typeof v.image === 'string')
const desks = persisted<Record<string, PageDesk>>(WRITING_PAGE_DESK_KEY, {}, { valid: (v): v is Record<string, PageDesk> => plain(v) && Object.values(v).every(isDesk), store: 'changes' })

/**
 * Paper Background per page, kept in this browser by page id like pageText: a page that picked its
 * own keeps it; one that didn't (or went back to Default) shows the app's, writingSetting.paper.
 */
export const pageDesk = {
	/** The page's own desk, or null when it follows the default. */
	of(id: string | null | undefined): PageDesk | null {
		return (id && desks.current[id]) || null
	},
	/** The desk the page shows: its own, else the default. */
	desk(id: string | null | undefined): PageDesk {
		const own = id ? desks.current[id] : undefined
		return own ?? { color: saved.current.paper.color, image: saved.current.paper.image }
	},
	/** Sets the page's own desk; null goes back to the default. */
	set(id: string, desk: PageDesk | null) {
		if (desk) desks.current[id] = { color: desk.color, image: desk.image }
		else delete desks.current[id]
	},
	/** Every page with a desk of its own. */
	saved(): Record<string, PageDesk> {
		return { ...desks.current }
	},
	/** A page's desk moves with it (renamed, moved to another folder). */
	move(from: string, to: string) {
		const own = desks.current[from]
		if (!own) return
		desks.current[to] = own
		delete desks.current[from]
	},
}
