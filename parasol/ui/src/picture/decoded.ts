/** Pages either side of the open one whose covers are decoded ahead. */
export const COVER_NEIGHBORS = 2
/** Those, the page's own cover and the one it's leaving. */
export const DECODED_KEPT = 2 * COVER_NEIGHBORS + 2

export class DecodedPictures {
	#kept = new Map<string, { img: HTMLImageElement; done: Promise<void> }>()
	#ready = new Set<string>()

	constructor(readonly size = DECODED_KEPT) {}

	decode(src: string): Promise<void> {
		const had = this.#touch(src)
		if (had) return had.done
		const img = new Image()
		// Matches the cover's <img>, so the browser paints that one from this decode.
		img.referrerPolicy = 'no-referrer'
		img.src = src
		const done = img.decode().then(
			() => {
				if (this.#kept.get(src)?.img === img) this.#ready.add(src)
			},
			(e) => {
				if (this.#kept.get(src)?.img === img) this.#kept.delete(src)
				throw e
			},
		)
		this.#kept.set(src, { img, done })
		for (const old of this.#kept.keys()) {
			if (this.#kept.size <= this.size) break
			this.#kept.delete(old)
			this.#ready.delete(old)
		}
		return done
	}

	/** Already decoded; asking counts as a use, so the picture on screen is the last to go. */
	has(src: string): boolean {
		this.#touch(src)
		return this.#ready.has(src)
	}

	#touch(src: string) {
		const had = this.#kept.get(src)
		if (had) {
			this.#kept.delete(src)
			this.#kept.set(src, had)
		}
		return had
	}

	get count(): number {
		return this.#kept.size
	}
}

export const decodedPictures = new DecodedPictures()

/** The person asked for less data (Save-Data, prefers-reduced-data): nothing is fetched ahead. */
export function savingData(): boolean {
	const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
	return !!connection?.saveData || matchMedia('(prefers-reduced-data: reduce)').matches
}
