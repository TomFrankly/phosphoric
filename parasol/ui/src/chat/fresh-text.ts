/**
 * The newest words of a streaming answer fade in, wherever they land: a paragraph, a list item, a
 * table cell. ChatMarkdown wraps each word younger than FRESH_MS in a span whose fade animation
 * starts at the word's age (a negative animation-delay). The answer's HTML is rebuilt as it grows,
 * so a span is often new; starting it at its age means a rebuild carries the fade on where it was
 * instead of restarting it (a fade that restarted flickered), and it is right on the very first
 * frame (a highlight drawn a frame later left whole words at full colour).
 *
 * A word's age comes from when it first showed: the answer's text (in reading order, markup left
 * out) is compared with the last render's, and what follows the part they share is new. Text that
 * lands in one go (a whole table row) sweeps in from its start rather than fading as one block.
 *
 *   const clock = new FreshClock()
 *   clock.update(text)                 // the answer's whole text, each render
 *   freshHtml(html, offset, clock)      // → { html, length }: html with its young words wrapped
 */

/** How long a word takes to come in, in ms. */
export const FRESH_MS = 500
/** In one arrival, each word starts this much (per character before it) after the first… */
const SWEEP_PER_CHAR = 6
/** …but the sweep across one arrival takes no longer than this. */
const SWEEP_MAX = 240

/** Characters [start, end) arrived together at `at`; character i starts at `at + (i - start) * gap`. */
type Born = { start: number; end: number; at: number; gap: number }

export class FreshClock {
	#born: Born[] = []
	#text = ''
	#now: () => number
	/** When ages were last read: every word in one render is aged against the same moment. */
	#at = 0

	constructor(now: () => number = () => performance.now()) {
		this.#now = now
	}

	/** The answer's text now. What follows the part it shares with the last text is new. */
	update(text: string): void {
		this.#at = this.#now()
		this.#born = this.#born.filter((b) => this.#at - b.at - (b.end - b.start) * b.gap < FRESH_MS)
		if (text === this.#text) return
		let same = 0
		const max = Math.min(text.length, this.#text.length)
		while (same < max && text.charCodeAt(same) === this.#text.charCodeAt(same)) same++
		this.#born = this.#born.filter((b) => b.start < same).map((b) => ({ ...b, end: Math.min(b.end, same) }))
		const n = text.length - same
		if (n > 0) this.#born.push({ start: same, end: text.length, at: this.#at, gap: Math.min(SWEEP_PER_CHAR, SWEEP_MAX / n) })
		this.#text = text
	}

	/** Takes `text` as already shown: nothing in it fades (an answer drawn finished). */
	settle(text: string): void {
		this.#text = text
		this.#born = []
	}

	/** The age in ms of the character at `offset` (negative: not started yet), or null when it's in. */
	ageAt(offset: number): number | null {
		for (const b of this.#born) {
			if (offset < b.start || offset >= b.end) continue
			const age = this.#at - b.at - (offset - b.start) * b.gap
			return age < FRESH_MS ? age : null
		}
		return null
	}
}

/** The visible text of an inline HTML string (from markdown.ts: tags and escaped entities only). */
export function htmlText(html: string): string {
	return html.replace(/<[^>]*>/g, '').replace(/&[#\w]+;/g, 'x')
}

/**
 * `html` with each word younger than FRESH_MS wrapped in `<span class="chat-fresh"
 * style="animation-delay:…">`, the delay set so the fade starts at the word's age. `offset` is where
 * its text starts in the answer's text; `length` is how much text it holds, so the next string
 * starts after it. Tags are never split, and a span holds one word with no space, so wrapping
 * doesn't change how the text lays out.
 */
export function freshHtml(html: string, offset: number, clock: FreshClock): { html: string; length: number } {
	let out = ''
	let at = offset
	let word = '' // the word being read, as HTML
	let start = 0 // where it starts in the answer's text
	const flush = () => {
		if (!word) return
		const age = clock.ageAt(start)
		out += age === null ? word : `<span class="chat-fresh" style="animation-delay:${Math.round(-age)}ms">${word}</span>`
		word = ''
	}
	for (let i = 0; i < html.length; ) {
		const c = html[i]
		if (c === '<') {
			flush()
			const end = html.indexOf('>', i)
			out += html.slice(i, end + 1)
			i = end + 1
			continue
		}
		const semi = c === '&' ? html.indexOf(';', i) : -1
		const piece = semi > 0 ? html.slice(i, semi + 1) : c
		if (/\s/.test(c)) {
			flush()
			out += piece
		} else {
			if (!word) start = at
			word += piece
		}
		at += 1
		i += piece.length
	}
	flush()
	return { html: out, length: at - offset }
}
