/**
 * Smooth streaming for AI text. A model's text arrives in bursts with gaps of a quarter to half
 * a second. The reveal runs at the rate text has been arriving over the last couple of seconds
 * and keeps about BUFFER_MS of text in reserve, so the gaps are covered and a burst plays out as
 * an even run instead of a jump. It eases off instead of stopping dead when the reserve runs low.
 *
 * What it shows always ends on a whole word, and Markdown that can't render yet (an unclosed
 * **bold**, a link without its URL, a table row still arriving) is held back until it can.
 * Reduced motion keeps the pacing: it's about reading rhythm, not decoration.
 */

const BUFFER_MS = 500
const DONE_BUFFER_MS = 160
const START_RATE = 120
const RATE_WINDOW_MS = 2500
const MAX_BACKLOG_MS = 2200

type Clock = {
	now: () => number
	frame: (step: (time: number) => void) => number
	cancel: (id: number) => void
}

const browserClock: Clock = {
	now: () => performance.now(),
	frame: (step) => requestAnimationFrame(step),
	cancel: (id) => cancelAnimationFrame(id),
}

export class StreamReveal {
	#text = ''
	#cursor = 0
	#shown = 0
	#rate = START_RATE
	#arrivals: [number, number][] = []
	#frameAt = 0
	#frame = 0
	#finished = false

	/** `paint` gets the text to show, and whether it is the whole, finished text. */
	constructor(
		private paint: (text: string, settled: boolean) => void,
		private clock: Clock = browserClock,
	) {}

	/** Still revealing text that has arrived. */
	get active(): boolean {
		return !!this.#frame || (this.#shown < this.#text.length && !!this.#text)
	}

	/**
	 * The text so far. `finished` once the model is done; `instant` shows it all now (a
	 * remembered answer, or a card that mounts after the text was written).
	 */
	update(text: string, finished: boolean, instant = false): void {
		if (!text.startsWith(this.#text.slice(0, this.#shown))) {
			// A new answer (Ask again), or the reply was rewritten (an unwrapped code fence).
			let same = 0
			while (same < this.#shown && text[same] === this.#text[same]) same++
			this.#shown = same
			this.#cursor = same
			this.#arrivals = []
			this.#rate = START_RATE
		}
		const grew = text.length > this.#text.length
		this.#text = text
		this.#finished = finished
		if (instant) {
			this.stop()
			this.#cursor = this.#shown = text.length
			this.paint(text, finished)
			return
		}
		if (grew) this.#noteArrival()
		this.#pump()
	}

	/** Forget everything (the block was cleared or failed). */
	reset(): void {
		this.stop()
		this.#text = ''
		this.#cursor = this.#shown = 0
		this.#arrivals = []
		this.#rate = START_RATE
		this.#finished = false
	}

	stop(): void {
		if (this.#frame) this.clock.cancel(this.#frame)
		this.#frame = 0
		this.#frameAt = 0
	}

	#noteArrival() {
		const now = this.clock.now()
		const arrivals = this.#arrivals
		const last = arrivals[arrivals.length - 1]
		// A long pause says nothing about the rate.
		if (last && now - last[0] > 1500) arrivals.length = 0
		arrivals.push([now, this.#text.length])
		while (arrivals.length > 2 && now - arrivals[1][0] > RATE_WINDOW_MS) arrivals.shift()
		const first = arrivals[0]
		const span = now - first[0]
		if (arrivals.length > 2 && span >= 250) {
			this.#rate = Math.min(1500, Math.max(30, (this.#text.length - first[1]) / (span / 1000)))
		}
	}

	#pump() {
		if (!this.#frame) this.#frame = this.clock.frame((time) => this.#step(time))
	}

	#step(time: number) {
		this.#frame = 0
		const text = this.#text
		const dt = this.#frameAt ? Math.min(100, Math.max(0, time - this.#frameAt)) : 16
		this.#frameAt = time

		if (this.#cursor < text.length) {
			const backlog = text.length - this.#cursor
			const buffer = this.#finished ? DONE_BUFFER_MS : BUFFER_MS
			const ease = Math.min(1, Math.max(0.25, backlog / (this.#rate * 0.2)))
			const speed = Math.max(this.#rate * 0.9 * ease, (backlog * 1000) / buffer)
			let step = (speed * dt) / 1000
			const most = (this.#rate * MAX_BACKLOG_MS) / 1000
			if (backlog - step > most) step = backlog - most
			this.#cursor = Math.min(text.length, this.#cursor + Math.max(0.5, step))
			this.#cursor = skipLinkTarget(text, this.#cursor)
		}

		const reach = Math.floor(this.#cursor)
		const end = this.#finished && reach >= text.length ? text.length : revealEnd(text, reach)
		if (this.#finished && end >= text.length) {
			this.#shown = text.length
			this.#frameAt = 0
			this.paint(text, true)
			return
		}
		if (end > this.#shown) {
			this.#shown = end
			this.paint(text.slice(0, end), false)
		}
		if (this.#cursor < text.length || this.#finished) this.#pump()
		else this.#frameAt = 0
	}
}

/** A link's URL is never seen, so the reveal doesn't spend time on it. */
function skipLinkTarget(text: string, cursor: number): number {
	const at = Math.floor(cursor)
	const open = text.lastIndexOf('](', at)
	if (open === -1 || open + 2 > at) return cursor
	const close = text.indexOf(')', open + 2)
	if (close === -1 || /\s/.test(text.slice(open + 2, close))) return cursor
	return close >= at ? Math.min(text.length, close + 1) : cursor
}

/**
 * How much of `text` to show when the reveal has reached `reach`: back to the last whole word,
 * and before any Markdown that can't render yet.
 */
export function revealEnd(text: string, reach: number): number {
	let end = Math.min(reach, text.length)
	if (end < text.length && !/\s/.test(text[end])) {
		const space = Math.max(text.lastIndexOf(' ', end - 1), text.lastIndexOf('\n', end - 1))
		end = space + 1
	}
	return markdownSafeEnd(text.slice(0, end), text)
}

const isTableRow = (line: string) => /^\s*\|/.test(line)

/**
 * The end of `text` (a prefix of `full`) that renders as it will once finished: unclosed code,
 * bold, italics and links are held back (up to a limit, past which they show as they are), as is
 * a bare list or heading marker and a table row or table still forming.
 */
export function markdownSafeEnd(text: string, full = text): number {
	const n = text.length
	let i = 0
	const hold = (at: number, limit: number) => (n - at > limit ? -1 : at)

	while (i < n) {
		const lineEnd = text.indexOf('\n', i)
		const atLine = i === 0 || text[i - 1] === '\n'
		if (atLine) {
			const line = lineEnd === -1 ? text.slice(i) : text.slice(i, lineEnd)
			if (isTableRow(line)) {
				// A row shows once it's whole; a table once its header has its divider line.
				if (lineEnd === -1) return i
				const before = text.lastIndexOf('\n', i - 2)
				const prev = i === 0 ? '' : text.slice(before + 1, i - 1)
				if (!isTableRow(prev)) {
					const next = full.indexOf('\n', lineEnd + 1)
					if (next === -1 || next >= n) return i
				}
				i = lineEnd + 1
				continue
			}
			if (lineEnd === -1 && (/^#{1,6}\s?$/.test(line) || /^\s*[-*+]\s?$/.test(line) || /^\s*\d+[.)]\s?$/.test(line) || /^>\s?$/.test(line))) {
				return i
			}
			const marker = line.match(/^\s*([-*+]|\d+[.)])\s+/)
			if (marker) {
				i += marker[0].length
				continue
			}
		}

		const ch = text[i]
		if (ch === '`') {
			const close = text.indexOf('`', i + 1)
			if (close === -1) {
				const cut = hold(i, 160)
				if (cut === -1) {
					i++
					continue
				}
				return cut
			}
			i = close === i + 1 ? i + 1 : close + 1
			continue
		}

		if (ch === '*' || ch === '_') {
			if (text[i + 1] === ch) {
				const rest = text.slice(i + 2)
				const bold = rest.match(ch === '*' ? /^([^*]+)\*\*/ : /^([^_]+)__/)
				if (bold) {
					i += 4 + bold[1].length
					continue
				}
				const cut = hold(i, 180)
				if (cut === -1 || rest.includes(ch)) {
					i++
					continue
				}
				return cut
			}
			if (/[\s]/.test(text[i + 1] ?? ' ') || (ch === '_' && /\w/.test(text[i - 1] ?? ''))) {
				i++
				continue
			}
			const rest = text.slice(i + 1)
			const em = rest.match(ch === '*' ? /^([^*\n]+)\*/ : /^([^_\n]+)_/)
			if (em) {
				i += 2 + em[1].length
				continue
			}
			if (rest.includes('\n') || rest.includes(ch)) {
				i++
				continue
			}
			const cut = hold(i, 180)
			if (cut === -1) {
				i++
				continue
			}
			return cut
		}

		if (ch === '[') {
			const labelEnd = text.indexOf(']', i + 1)
			if (labelEnd === -1) {
				const cut = hold(i, 300)
				if (cut === -1) {
					i++
					continue
				}
				return cut
			}
			if (labelEnd + 1 >= n) return i
			if (text[labelEnd + 1] !== '(') {
				i++
				continue
			}
			const close = text.indexOf(')', labelEnd + 2)
			if (close === -1) {
				const cut = hold(i, 300)
				if (cut === -1) {
					i++
					continue
				}
				return cut
			}
			i = close + 1
			continue
		}

		i++
	}
	return n
}
