/**
 * The Teleprompter's settings, its read-only copy of a page and its scroll maths, kept apart from
 * the component so each can be tested on its own.
 */

/** Auto scrolls on its own at `speed`; Manual steps one chunk at a time. */
export type TeleprompterMode = 'auto' | 'manual'
/**
 * How the text is cut into the chunks Manual mode steps through (and dims around):
 * - row: each of the page's own rows (a paragraph, a heading, a list item, a whole quote or callout)
 * - block: each block of text, a quote's or callout's paragraphs one by one
 * - sentence: one sentence at a time
 * - smart: as many sentences as fit between the reading line and three lines above the bottom,
 *   cutting a sentence that can't fit on its own
 */
export type TeleprompterSplit = 'row' | 'block' | 'sentence' | 'smart'

export type TeleprompterSettings = {
	/** How fast the text rises, in px per second (5–200). */
	speed: number
	/** Text size in px (24–120). */
	fontSize: number
	/** Widest the text column gets, in px. */
	width: number
	/** Flip the view left to right, for a beam-splitter mirror. */
	mirror: boolean
	/** Auto scrolls on its own; Manual steps a chunk at a time. */
	mode: TeleprompterMode
	/** What one step is: a row, a block, a sentence, or smart chunks. */
	split: TeleprompterSplit
	/** The text's colour: a TELEPROMPTER_COLORS id. */
	color: string
	/** Room between chunks, in px (10–120); null for half a line. */
	spacing: number | null
	/** Where the reading line sits, % of the window's height from the top (20–80). Each chunk's first line stops there. */
	readingLine: number
	/** In Manual mode, every chunk but the current one fades. */
	dim: boolean
}

export const TELEPROMPTER_DEFAULTS: TeleprompterSettings = Object.freeze({
	speed: 40,
	fontSize: 48,
	width: 900,
	mirror: false,
	mode: 'auto',
	split: 'block',
	color: 'white',
	spacing: null,
	readingLine: 100 / 3,
	dim: true,
}) as TeleprompterSettings

import { TELEPROMPTER_COLORS, type TeleprompterColor } from './teleprompter-colors.palette'
export { TELEPROMPTER_COLORS, type TeleprompterColor }

/** One colour by id; White for an id it doesn't know. */
export function teleprompterColor(id: string): TeleprompterColor {
	for (const g of TELEPROMPTER_COLORS) for (const c of g.colors) if (c.id === id) return c
	return TELEPROMPTER_COLORS[0].colors[0]
}

export const SPLITS: { value: TeleprompterSplit; label: string; description: string }[] = [
	{ value: 'row', label: 'Row', description: 'Each of the page’s rows, a quote or callout whole' },
	{ value: 'block', label: 'Block', description: 'Each paragraph, heading or list item' },
	{ value: 'sentence', label: 'Sentence', description: 'One sentence at a time' },
	{ value: 'smart', label: 'Smart', description: 'As many sentences as fit on screen' },
]
export const MODES: { value: TeleprompterMode; label: string; description: string }[] = [
	{ value: 'auto', label: 'Auto', description: 'Scrolls on its own' },
	{ value: 'manual', label: 'Manual', description: 'Steps one chunk at a time' },
]

/** What a chunk is called in labels: "Row spacing", "Dim other sentences". */
export const chunkNoun = (split: TeleprompterSplit) => (split === 'row' ? 'rows' : split === 'block' ? 'blocks' : split === 'sentence' ? 'sentences' : 'chunks')
export const spacingLabel = (split: TeleprompterSplit) => `${split === 'row' ? 'Row' : split === 'block' ? 'Block' : split === 'sentence' ? 'Sentence' : 'Chunk'} spacing`
export const dimLabel = (split: TeleprompterSplit) => `Dim other ${chunkNoun(split)}`

/**
 * The Teleprompter's suggested shortcut, as an app binds it: ⌥⌘T on a Mac, Ctrl+Alt+T elsewhere.
 * No browser takes it (⌘T and ⇧⌘T are new tab and reopen tab); on some Linux desktops Ctrl+Alt+T
 * opens a terminal before the page sees it.
 */
export const TELEPROMPTER_SHORTCUT = 'mod+alt+t'

export const SPEED_RANGE = { min: 5, max: 200, step: 5 } as const
export const SIZE_RANGE = { min: 24, max: 120, step: 4 } as const
export const SPACING_RANGE = { min: 10, max: 120, step: 5 } as const
/** Widest the text column gets, in px. */
export const WIDTH_RANGE = { min: 300, max: 2000, step: 50 } as const
export const READING_LINE_RANGE = { min: 20, max: 80, step: 5 } as const
/** Smart chunks keep this many lines free at the bottom. */
export const SMART_BOTTOM_LINES = 3
/** Line height of the text, as a multiple of its size. */
export const LINE_HEIGHT = 1.5
/** A frame gap longer than this (a hidden tab, a debugger) counts as this much, so the text doesn't jump. */
export const MAX_FRAME_MS = 100

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const isMode = (v: unknown): v is TeleprompterMode => v === 'auto' || v === 'manual'
const isSplit = (v: unknown): v is TeleprompterSplit => v === 'row' || v === 'block' || v === 'sentence' || v === 'smart'
const num = (v: unknown, fallback: number, r: { min: number; max: number }) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, r.min, r.max) : fallback)

/** A whole set from a saved or partial one: missing fields get their defaults, numbers stay in range. */
export function teleprompterSettings(saved: Partial<TeleprompterSettings> | null | undefined): TeleprompterSettings {
	const s = saved ?? {}
	const d = TELEPROMPTER_DEFAULTS
	return {
		speed: num(s.speed, d.speed, SPEED_RANGE),
		fontSize: num(s.fontSize, d.fontSize, SIZE_RANGE),
		width: typeof s.width === 'number' && Number.isFinite(s.width) ? clamp(s.width, WIDTH_RANGE.min, WIDTH_RANGE.max) : d.width,
		mirror: typeof s.mirror === 'boolean' ? s.mirror : d.mirror,
		mode: isMode(s.mode) ? s.mode : d.mode,
		split: isSplit(s.split) ? s.split : d.split,
		color: typeof s.color === 'string' && teleprompterColor(s.color).id === s.color ? s.color : d.color,
		spacing: s.spacing === null || s.spacing === undefined ? null : num(s.spacing, 40, SPACING_RANGE),
		readingLine: num(s.readingLine, d.readingLine, READING_LINE_RANGE),
		dim: typeof s.dim === 'boolean' ? s.dim : d.dim,
	}
}

/** `settings` with `speed` moved by `steps` steps, kept in range. */
export function stepSpeed(settings: TeleprompterSettings, steps: number): TeleprompterSettings {
	return { ...settings, speed: clamp(settings.speed + steps * SPEED_RANGE.step, SPEED_RANGE.min, SPEED_RANGE.max) }
}

/** `settings` with `fontSize` moved by `steps` steps, kept in range. */
export function stepSize(settings: TeleprompterSettings, steps: number): TeleprompterSettings {
	return { ...settings, fontSize: clamp(settings.fontSize + steps * SIZE_RANGE.step, SIZE_RANGE.min, SIZE_RANGE.max) }
}

/** What the read-only copy drops: editing chrome and anything that runs or takes input. */
const DROP = [
	'button',
	'input',
	'select',
	'textarea',
	'script',
	'style',
	'iframe',
	'object',
	'embed',
	'form',
	'link',
	'meta',
	'base',
	// They can set a link's address after it's drawn.
	'animate',
	'set',
	'[data-drag-handle]',
	'.drag-handle',
	'[data-drag-handle-wrapper]',
	'[role="button"]',
	'[contenteditable="false"][data-widget]',
	'.ProseMirror-widget',
	'.ProseMirror-gapcursor',
	'[data-teleprompter-skip]',
].join(',')

/** The styles an HTML string keeps: how its text looks, nothing that could lay it over the app or load a file. */
const TEXT_STYLE = ['color', 'background-color', 'text-align', 'font-weight', 'font-style', 'text-decoration']

function keepTextStyle(el: HTMLElement) {
	const kept = TEXT_STYLE.map((p) => [p, el.style.getPropertyValue(p)]).filter(([, v]) => v && !/url\(/i.test(v))
	el.removeAttribute('style')
	for (const [p, v] of kept) el.style.setProperty(p, v)
}

/**
 * A read-only copy of `content`: an element (the editor's rendered page, e.g. `.pm-doc`) is
 * cloned, a string is parsed as HTML. Headings, paragraphs, lists, quotes and pictures stay;
 * contenteditable, drag handles, buttons, ids, tab stops, inline handlers and scripts go.
 */
export function readOnlyCopy(content: HTMLElement | string, doc: Document = document): DocumentFragment {
	const fragment = doc.createDocumentFragment()
	const html = typeof content === 'string'
	if (html) {
		const template = doc.createElement('template')
		template.innerHTML = content
		fragment.append(template.content)
	} else {
		const clone = content.cloneNode(true) as HTMLElement
		// The root is the page's box (`.pm-doc`): its children are the text.
		fragment.append(...clone.childNodes)
	}
	for (const el of fragment.querySelectorAll(DROP)) el.remove()
	for (const el of fragment.querySelectorAll('*')) {
		for (const attr of [...el.attributes]) {
			const name = attr.name.toLowerCase()
			if (
				name === 'contenteditable' ||
				name === 'id' ||
				name === 'tabindex' ||
				name === 'draggable' ||
				name === 'spellcheck' ||
				name.startsWith('on') ||
				// A link in a script is text to read, not somewhere to go.
				((name === 'href' || name === 'xlink:href') && el.localName !== 'image')
			)
				el.removeAttribute(attr.name)
		}
		if (html && el.hasAttribute('style')) keepTextStyle(el as HTMLElement)
	}
	return fragment
}

/**
 * The scroll position: how far the text column has risen, in px. `advance` moves it by
 * speed × elapsed time and stops at `max`; the offset is a float, so a slow speed adds a
 * fraction of a pixel each frame instead of rounding to nothing.
 */
export class ScrollEngine {
	offset = 0
	max = 0

	/** Moves by `speed` px/s over `dtMs`; returns false once it has reached the end. */
	advance(speed: number, dtMs: number): boolean {
		const dt = clamp(dtMs, 0, MAX_FRAME_MS)
		this.offset = clamp(this.offset + (speed * dt) / 1000, 0, this.max)
		return this.offset < this.max
	}

	/** Moves by `px` (a wheel, a drag, a line), kept between the start and the end. */
	scrollBy(px: number) {
		this.offset = clamp(this.offset + px, 0, this.max)
	}

	/** The column's height and the window's: the end is where the last line meets the reading line. */
	measure(columnHeight: number, viewportHeight: number) {
		this.max = Math.max(0, columnHeight - viewportHeight)
		this.offset = clamp(this.offset, 0, this.max)
	}

	get atEnd() {
		return this.max > 0 && this.offset >= this.max
	}
}

// ---- chunks -----------------------------------------------------------------------------------

/** Images and the like: a chunk of their own, never cut into sentences. */
const MEDIA = 'img, video, canvas, svg, picture, figure' // name-ok: CSS selectors (the <picture> tag), not UI text
/** Elements that hold blocks rather than text: Block mode goes inside them. */
// name-ok: CSS selectors (the <picture> tag), not UI text
const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, pre, figure, table, div, section, aside, details, summary, hr, img, picture, video'
/** A row of a list: a block, never gone into (its marker belongs to it). */
const LIST_ROW = 'li, .flat-list-item'

/** Whether an element shows anything: text, or a picture. */
export function hasContent(el: Element): boolean {
	return !!el.textContent?.trim() || el.matches(MEDIA) || !!el.querySelector(MEDIA)
}

/** Whether Block mode goes inside `el`: it holds only blocks (a quote's paragraphs, a callout's). */
function holdsBlocks(el: Element): boolean {
	if (el.matches(LIST_ROW) || el.matches(MEDIA) || el.matches('p, h1, h2, h3, h4, h5, h6, pre, table')) return false
	const kids = [...el.childNodes]
	const blocks = kids.filter((n) => n instanceof Element)
	return blocks.length > 1 && kids.every((n) => (n instanceof Element ? n.matches(BLOCKS) : !n.textContent?.trim()))
}

/** `el` inside shallow copies of `path` (its containers, outermost first), so a quote's paragraph keeps the quote's look. */
function wrapped(el: Node, path: Element[]): Node {
	let node = el
	for (let i = path.length - 1; i >= 0; i--) {
		const shell = path[i].cloneNode(false) as Element
		shell.append(node)
		node = shell
	}
	return node
}

/** The page's blocks, each inside copies of the containers it sat in. */
function blocksOf(row: Element): { el: Element; path: Element[] }[] {
	const out: { el: Element; path: Element[] }[] = []
	const walk = (el: Element, path: Element[]) => {
		if (holdsBlocks(el)) for (const kid of el.children) walk(kid, [...path, el])
		else if (hasContent(el)) out.push({ el, path })
	}
	walk(row, [])
	return out
}

/** A block's text in sentences (Intl.Segmenter where there is one). */
export function sentences(text: string): string[] {
	const t = text.replace(/\s+/g, ' ').trim()
	if (!t) return []
	const Seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter
	if (Seg) {
		const out = [...new Seg(undefined, { granularity: 'sentence' }).segment(t)].map((x) => x.segment.trim()).filter(Boolean)
		if (out.length) return out
	}
	return t.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean)
}

/** A text block's tag for a sentence cut out of it: a heading stays a heading, the rest are paragraphs. */
const sentenceTag = (el: Element) => (/^H[1-6]$/.test(el.tagName) ? el.tagName.toLowerCase() : 'p')

export type ChunkOptions = {
	/** Smart mode: whether a chunk this tall fits (measured in the Teleprompter's own column). */
	fits?: (chunk: DocumentFragment) => boolean
}

/**
 * Cuts a read-only copy (readOnlyCopy) into the chunks `split` asks for: each a fragment to put in
 * a chunk of its own. Empty rows go; pictures are a chunk of their own in Sentence and Smart.
 */
export function chunks(copy: DocumentFragment, split: TeleprompterSplit, options: ChunkOptions = {}): DocumentFragment[] {
	const doc = copy.ownerDocument ?? document
	const one = (...nodes: Node[]) => {
		const f = doc.createDocumentFragment()
		f.append(...nodes)
		return f
	}
	const rows = [...copy.children].filter(hasContent)
	if (split === 'row') return rows.map((r) => one(r.cloneNode(true)))
	const blocks = rows.flatMap(blocksOf)
	if (split === 'block') return blocks.map((b) => one(wrapped(b.el.cloneNode(true), b.path)))

	type Unit = { media: Node } | { text: string; tag: string; block: number; path: Element[] }
	const units: Unit[] = []
	blocks.forEach((b, i) => {
		if (b.el.matches(MEDIA) || (!b.el.textContent?.trim() && b.el.querySelector(MEDIA))) units.push({ media: wrapped(b.el.cloneNode(true), b.path) })
		else for (const text of sentences(b.el.textContent ?? '')) units.push({ text, tag: sentenceTag(b.el), block: i, path: b.path })
	})
	const sentenceEl = (u: { text: string; tag: string }) => {
		const el = doc.createElement(u.tag)
		el.textContent = u.text
		return el
	}
	if (split === 'sentence') return units.map((u) => one('media' in u ? u.media : wrapped(sentenceEl(u), u.path)))

	// Smart: sentences of one row together while they fit; a sentence too long on its own is cut at a space.
	const fits = options.fits ?? (() => true)
	/** A chunk's fragment: sentences of the same block share a paragraph. */
	const build = (list: { text: string; tag: string; block: number; path: Element[] }[]) => {
		const f = doc.createDocumentFragment()
		let last = -1
		let el: Element | null = null
		for (const u of list) {
			if (u.block !== last || !el) {
				el = sentenceEl(u)
				f.append(wrapped(el, u.path))
				last = u.block
			} else el.textContent += ` ${u.text}`
		}
		return f
	}
	const rowOf = new Map<number, Element>()
	blocks.forEach((b, i) => rowOf.set(i, rows.find((r) => r === b.el || r.contains(b.el)) ?? b.el))
	const out: DocumentFragment[] = []
	let run: { text: string; tag: string; block: number; path: Element[] }[] = []
	const flush = () => {
		if (run.length) out.push(build(run))
		run = []
	}
	for (const u of units) {
		if ('media' in u) {
			flush()
			out.push(one(u.media))
			continue
		}
		if (run.length && rowOf.get(run[0].block) !== rowOf.get(u.block)) flush()
		if (run.length && fits(build([...run, u]))) {
			run.push(u)
			continue
		}
		flush()
		if (fits(build([u]))) {
			run = [u]
			continue
		}
		// One sentence that can't fit: the longest pieces that do, cut at a space where there is one.
		let rest = u.text
		while (rest) {
			let lo = 1
			let hi = rest.length
			let best = 0
			while (lo <= hi) {
				const mid = (lo + hi) >> 1
				if (fits(build([{ ...u, text: rest.slice(0, mid).trim() }]))) {
					best = mid
					lo = mid + 1
				} else hi = mid - 1
			}
			let cut = Math.max(1, best)
			const space = rest.slice(0, cut).lastIndexOf(' ')
			if (cut < rest.length && space > 16) cut = space
			out.push(build([{ ...u, text: rest.slice(0, cut).trim() }]))
			rest = rest.slice(cut).trimStart()
		}
	}
	flush()
	return out
}

/** Smart chunks' room: from the reading line to `SMART_BOTTOM_LINES` lines above the bottom, at least a line. */
export function smartRoom(viewportHeight: number, readingLine: number, lineHeight: number): number {
	return Math.max(lineHeight, Math.floor(viewportHeight * (1 - readingLine / 100) - SMART_BOTTOM_LINES * lineHeight))
}

/** The chunk whose top is at or above the reading line, nearest it: Manual mode's current one after scrolling by hand. */
export function chunkAt(tops: number[], offset: number): number {
	let at = 0
	for (let i = 0; i < tops.length; i++) if (tops[i] - tops[0] <= offset + 1) at = i
	return at
}

/**
 * What is on the reading line: block `index` (a chunk in Manual, one of the page's blocks in Auto)
 * and how far through it, as a share of the room from its top to the next block's (`into`, 0–1).
 * Kept across a new layout (a text size or width, a window size, a picture that loads), so the
 * text being read stays on the reading line however far down it is, where a scroll position in
 * px would land on other text once the blocks above it grow or shrink.
 */
export type Anchor = { index: number; into: number }

/**
 * The anchor at scroll position `offset`. `tops` are the blocks' tops, each from the first one's
 * (the scroll position that puts that block on the reading line); `end` is the last one's bottom.
 */
export function anchorAt(tops: number[], end: number, offset: number): Anchor {
	if (!tops.length) return { index: 0, into: 0 }
	const index = chunkAt(tops, offset)
	const from = tops[index] - tops[0]
	const span = (index + 1 < tops.length ? tops[index + 1] - tops[0] : end) - from
	return { index, into: span > 0 ? clamp((offset - from) / span, 0, 1) : 0 }
}

/** The scroll position that puts `anchor` back on the reading line in a new layout (`tops`, `end` as anchorAt's). */
export function offsetOf(anchor: Anchor, tops: number[], end: number): number {
	if (!tops.length) return 0
	const index = clamp(anchor.index, 0, tops.length - 1)
	const from = tops[index] - tops[0]
	const span = (index + 1 < tops.length ? tops[index + 1] - tops[0] : end) - from
	return from + anchor.into * Math.max(0, span)
}

/**
 * The scroll position that puts the next line of text (`dir` 1) or the one before (-1) on the
 * reading line: Auto mode's ↓ and ↑ while paused. `lines` are the tops of the text's lines (and
 * pictures), from the first block's top; a line within a pixel of `offset` is the current one.
 * Null when there is none that way. Steps by the page's own lines, so a gap between blocks, a
 * heading or a picture doesn't leave the reading line between two lines of text.
 */
export function nextLine(lines: number[], offset: number, dir: 1 | -1): number | null {
	let best: number | null = null
	for (const y of lines) {
		if (dir === 1 ? y > offset + 1 && (best === null || y < best) : y < offset - 1 && (best === null || y > best)) best = y
	}
	return best
}
