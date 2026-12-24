/**
 * The page's text settings: the text width (and Paper's
 * sheet round it), the editor's text size, font, line spacing and weight. setting.svelte.ts keeps
 * the choice (writingSetting.text); this holds the choices and turns one into CSS variables, so any
 * host can draw the page's text the same way PageShell does.
 *
 * - Text width: Narrow 560, Standard 700, Wide 860, Extra wide 1040, Full width; `null` is the
 *   page's own width (PageShell's column, Paper's 850 px sheet). In Paper mode the sheet is the
 *   text width plus 60 px a side, so one setting drives both.
 * - Text size: 13, 14, 16 (the page's default), 18, 20 px; headings scale with it.
 * - Font: the app's own, then seven more, labelled for the platform (System is SF Pro on a
 *   Mac, Segoe UI on Windows, Roboto elsewhere; Helvetica is Arial off Apple). Nebula Sans and
 *   IM Fell English are named, not bundled: the app loads them (@font-face), else the next font in
 *   the stack shows.
 * - Line spacing 1.3 to 2.2 in 0.05 steps (`null` is the page's 26 on 16); weight 300 to 700.
 */

export type TextWidth = number | 'full' | null

export type TextOptions = {
	/** The text column's widest, in px; 'full' for the pane's width; null for the page's own. */
	width: TextWidth
	/** The editor's body size, in px; headings scale with it. */
	size: number
	/** An EditorFont id; 'default' is the app's font. */
	font: string
	/** Line height as a multiple of the size; null for the page's own (26 on 16). */
	lineHeight: number | null
	/** The body's weight, 300 to 700. */
	weight: number
}

export const TEXT_DEFAULTS: TextOptions = { width: null, size: 16, font: 'default', lineHeight: null, weight: 400 }

/** The text widths. */
export const TEXT_WIDTHS: { value: TextWidth; label: string }[] = [
	{ value: null, label: 'Default' },
	{ value: 560, label: 'Narrow' },
	{ value: 700, label: 'Standard' },
	{ value: 860, label: 'Wide' },
	{ value: 1040, label: 'Extra wide' },
	{ value: 'full', label: 'Full width' },
]
/** A text width set by hand (or migrated from Paper's old sheet width) stays in this range. */
export const TEXT_WIDTH_RANGE = { min: 400, max: 1600 } as const

/** The paper's own margin round the text, each side (Paper mode). */
export const PAPER_MARGIN = 60
/** The sheet when the text width is the page's own: US Letter at 100 px an inch. */
export const PAPER_DEFAULT_WIDTH = 850

/** The page's body size (the editor's --parasol-type-page-body). */
export const TEXT_SIZE_BASE = 16
export const TEXT_SIZES = [13, 14, 16, 18, 20] as const
export const TEXT_SIZE_RANGE = { min: 10, max: 48 } as const
/** A page's ⋯ menu's Font Size, three sizes: Small 14, Medium 16, Large 20. */
export const FONT_SIZES: { value: number; label: string }[] = [
	{ value: 14, label: 'Small' },
	{ value: 16, label: 'Medium' },
	{ value: 20, label: 'Large' },
]

/** The page's line height on its 16 px text (--parasol-leading-page-body: 26 px). */
export const LINE_HEIGHT_BASE = 1.625
export const LINE_HEIGHT_RANGE = { min: 1.3, max: 2.2, step: 0.05 } as const

/** Figma's weight names. */
export const TEXT_WEIGHTS: { value: number; label: string }[] = [
	{ value: 300, label: 'Light' },
	{ value: 400, label: 'Regular' },
	{ value: 500, label: 'Medium' },
	{ value: 600, label: 'Semibold' },
	{ value: 700, label: 'Bold' },
]

export type EditorFont = {
	id: string
	label: string
	/** The CSS font-family; '' for the app's own font. */
	stack: string
}

export type Platform = 'apple' | 'windows' | 'other'

/** The platform the labels follow, from the browser. */
export function platform(nav: { platform?: string; userAgent?: string } | undefined = typeof navigator === 'undefined' ? undefined : navigator): Platform {
	const p = `${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`
	if (/Mac|iPhone|iPad|iPod/.test(p)) return 'apple'
	if (/Win/.test(p)) return 'windows'
	return 'other'
}

const SYSTEM_STACK = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

/** The fonts the editor offers, labelled for `on` (the browser's platform by default). */
export function editorFonts(on: Platform = platform()): EditorFont[] {
	const system = on === 'apple' ? 'SF Pro' : on === 'windows' ? 'Segoe UI' : 'Roboto'
	return [
		{ id: 'default', label: 'Default', stack: '' },
		{ id: 'system', label: `System (${system})`, stack: SYSTEM_STACK },
		{ id: 'nebula', label: 'Nebula Sans', stack: `"Nebula Sans", ${SYSTEM_STACK}` },
		{ id: 'helvetica', label: on === 'apple' ? 'Helvetica' : 'Arial', stack: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
		{ id: 'georgia', label: 'Georgia', stack: 'Georgia, "Times New Roman", Times, serif' },
		{ id: 'palatino', label: 'Palatino', stack: '"Palatino Linotype", Palatino, "Book Antiqua", serif' },
		{ id: 'im-fell-english', label: 'IM Fell English', stack: '"IM Fell English", Georgia, "Times New Roman", Times, serif' },
		{ id: 'monospace', label: 'Monospaced', stack: '"SF Mono", Menlo, Consolas, "Courier New", monospace' },
	]
}

/** One font by id; the app's own for an id it doesn't know. */
export function editorFont(id: string | null | undefined, on: Platform = platform()): EditorFont {
	const list = editorFonts(on)
	return list.find((f) => f.id === id) ?? list[0]
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
/** Line spacing on its 0.05 steps, kept in range. */
export const snapLineHeight = (v: number) => Math.round(clamp(v, LINE_HEIGHT_RANGE.min, LINE_HEIGHT_RANGE.max) * 20) / 20

/** A text option kept in range: a saved value from an older or hand-edited store. */
export function textOptions(saved: Partial<TextOptions> | null | undefined): TextOptions {
	const s = saved ?? {}
	const w = s.width
	return {
		width: w === 'full' ? 'full' : typeof w === 'number' && Number.isFinite(w) ? Math.round(clamp(w, TEXT_WIDTH_RANGE.min, TEXT_WIDTH_RANGE.max)) : null,
		size: typeof s.size === 'number' && Number.isFinite(s.size) ? clamp(s.size, TEXT_SIZE_RANGE.min, TEXT_SIZE_RANGE.max) : TEXT_DEFAULTS.size,
		font: typeof s.font === 'string' && s.font ? s.font : TEXT_DEFAULTS.font,
		lineHeight: typeof s.lineHeight === 'number' && Number.isFinite(s.lineHeight) ? snapLineHeight(s.lineHeight) : null,
		weight: typeof s.weight === 'number' && Number.isFinite(s.weight) ? Math.round(clamp(s.weight, 300, 700) / 100) * 100 : TEXT_DEFAULTS.weight,
	}
}

/** The sheet's width in Paper mode, in px ('full': the pane's). */
export function sheetWidth(width: TextWidth): number | 'full' {
	if (width === 'full') return 'full'
	return width === null ? PAPER_DEFAULT_WIDTH : width + 2 * PAPER_MARGIN
}

/** The text width a sheet of `sheet` px holds (migrating Paper's old page width). */
export const textWidthForSheet = (sheet: number) => Math.round(clamp(sheet - 2 * PAPER_MARGIN, TEXT_WIDTH_RANGE.min, TEXT_WIDTH_RANGE.max))

/** A text width's name ("Standard", "Full width", "730 px"). */
export function textWidthLabel(width: TextWidth): string {
	return TEXT_WIDTHS.find((w) => w.value === width)?.label ?? `${width} px`
}

/**
 * The CSS variables for the page's column: outside Paper mode `--dv-column-max` (the text width
 * plus the column's side room, so the text itself is that wide); in Paper mode `--parasol-paper-width`
 * (the sheet). Nothing for the page's own width, so the page is as it was.
 */
export function columnVars(width: TextWidth, paper: boolean): Record<string, string> {
	if (paper) {
		if (width === null) return { '--parasol-paper-width': `${PAPER_DEFAULT_WIDTH}px` }
		const sheet = sheetWidth(width)
		return { '--parasol-paper-width': sheet === 'full' ? '100%' : `${sheet}px` }
	}
	if (width === null) return {}
	if (width === 'full') return { '--dv-column-max': '100%' }
	return { '--dv-column-max': `calc(${width}px + 2 * var(--dv-column-pad))` }
}

/**
 * The CSS variables @parasolui/editor's page (editor-doc.css) reads for its text: `--parasol-editor-scale`
 * (the size over 16; headings scale too), `--parasol-editor-line` (one line's height),
 * `--parasol-editor-font` and `--parasol-editor-weight`. Only what differs from the page's own look is set.
 */
export function editorTextVars(text: TextOptions, on: Platform = platform()): Record<string, string> {
	const out: Record<string, string> = {}
	const scale = text.size / TEXT_SIZE_BASE
	if (scale !== 1) out['--parasol-editor-scale'] = String(+scale.toFixed(4))
	if (text.lineHeight !== null) out['--parasol-editor-line'] = `calc(var(--parasol-type-page-body) * ${+scale.toFixed(4)} * ${text.lineHeight})`
	const font = editorFont(text.font, on)
	if (font.stack) out['--parasol-editor-font'] = font.stack
	if (text.weight !== TEXT_DEFAULTS.weight) out['--parasol-editor-weight'] = String(text.weight)
	return out
}

/** Variables as an inline style string. */
export const styleText = (vars: Record<string, string>) =>
	Object.entries(vars)
		.map(([k, v]) => `${k}: ${v}`)
		.join('; ')
