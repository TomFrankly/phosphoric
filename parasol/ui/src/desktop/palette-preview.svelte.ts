/**
 * The command palette's preview pane, its logic: what a preview's `load` gave (asked for once per
 * row while the palette is open, kept until it closes), and where the words typed are in a
 * preview's text (drawn bold, as a search engine's snippet shows them).
 *
 *   const loads = new PreviewLoads()
 *   loads.ask(key, preview.load)    // starts it, unless it is in or on its way; a plain answer is in at once
 *   loads.get(key)                  // what came (reactive), or undefined
 *   loads.clear()                   // the palette closed: answers still coming are dropped
 *
 *   wordRanges('The white whale', 'whale wh')  → [[4, 6], [10, 15]]
 */
import type { PreviewMore } from '../actions'

const isThenable = <T>(x: unknown): x is PromiseLike<T> => !!x && typeof (x as { then?: unknown }).then === 'function'

export class PreviewLoads {
	#got = new Map<string, PreviewMore | null>()
	#asking = new Set<string>()
	/** Bumped as answers come, so what reads `get` draws again. */
	#version = $state(0)
	/** Answers to asks made before the last `clear` are dropped. */
	#round = 0

	/** What the row's `load` gave (null: nothing more), or undefined while it hasn't come. */
	get(key: string): PreviewMore | null | undefined {
		void this.#version
		return this.#got.get(key)
	}
	/** Whether the row's answer is in or on its way. */
	has(key: string): boolean {
		return this.#got.has(key) || this.#asking.has(key)
	}
	/** Asks for a row's rest once. An answer at hand (not a promise) is in before this returns. */
	ask(key: string, load: () => PreviewMore | null | Promise<PreviewMore | null>): void {
		if (this.has(key)) return
		const round = this.#round
		const settle = (got: PreviewMore | null) => {
			this.#asking.delete(key)
			if (round !== this.#round) return
			this.#got.set(key, got)
			this.#version++
		}
		let got: PreviewMore | null | Promise<PreviewMore | null>
		try {
			got = load()
		} catch {
			return settle(null)
		}
		if (!isThenable(got)) return settle(got ?? null)
		this.#asking.add(key)
		got.then(
			(x) => settle(x ?? null),
			() => settle(null),
		)
	}
	clear(): void {
		this.#round++
		this.#got.clear()
		this.#asking.clear()
		this.#version++
	}
}

/**
 * Where each word of `query` is in `text`, ignoring case: sorted, merged [start, end) ranges for
 * markRuns. Words under two letters are skipped unless the query is that one word (a single
 * letter would mark every other word of a page).
 */
export function wordRanges(text: string, query: string, max = 200): [number, number][] {
	const all = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
	const words = all.length > 1 ? all.filter((w) => w.length > 1) : all
	if (!words.length || !text) return []
	const lower = text.toLowerCase()
	const found: [number, number][] = []
	for (const w of words) {
		for (let at = lower.indexOf(w); at >= 0 && found.length < max; at = lower.indexOf(w, at + w.length)) found.push([at, at + w.length])
	}
	found.sort((a, b) => a[0] - b[0] || b[1] - a[1])
	const out: [number, number][] = []
	for (const r of found) {
		const last = out[out.length - 1]
		if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
		else out.push([r[0], r[1]])
	}
	return out
}
