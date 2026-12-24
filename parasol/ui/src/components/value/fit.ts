/**
 * How many of a row of things fit on one line when the rest collapse to a "+N" after them.
 * `widths` are the things' own widths in order, `gap` the space between two neighbours, `more`
 * the width of the "+N". All of them when they fit without it; otherwise as many as leave room
 * for it, and never fewer than one (the first then shrinks to what is left).
 */
export function fitCount(widths: readonly number[], available: number, gap: number, more: number): number {
	const n = widths.length
	if (n === 0) return 0
	// Half a pixel of give: widths are fractional and round differently from the box they sit in.
	const room = available + 0.5
	const all = widths.reduce((sum, w) => sum + w, 0) + gap * (n - 1)
	if (all <= room) return n
	let used = 0
	let count = 0
	for (let i = 0; i < n; i++) {
		const next = used + (i ? gap : 0) + widths[i]
		if (next + gap + more > room) break
		used = next
		count = i + 1
	}
	return Math.max(1, Math.min(count, n - 1))
}

/** A URL as a person reads it: without its scheme and a leading `www.`. */
export function linkLabel(url: string): string {
	return url.replace(/^https?:\/\/(www\.)?/, '').replace(/^(mailto|tel):/i, '')
}

/**
 * A link that is safe to put in an `href`: a web, mail or phone (`tel:`) address, as the browser reads it. Anything
 * else (`javascript:`, `data:`, a relative path, text that isn't an address) is null, so a value
 * that came from a file, an API or another person can never run as script when clicked.
 */
export function webHref(url: string | null | undefined): string | null {
	const raw = (url ?? '').trim()
	if (!raw) return null
	try {
		const u = new URL(raw)
		return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:' || u.protocol === 'tel:' ? u.href : null
	} catch {
		return null
	}
}

/**
 * The guard for a control's own `href` (a Button, a Badge, a sidebar row), which may also point
 * inside the app: the link as written when it is a web or mail address, a path (`/x`, `./x`, `?q`)
 * or a hash, and null for any other scheme. It reads the link the way a browser would, so
 * `java\tscript:` doesn't slip through as a path.
 */
export function appHref(url: string | null | undefined): string | null {
	const raw = (url ?? '').trim()
	if (!raw) return null
	try {
		const u = new URL(raw, 'https://app.invalid/')
		return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:' ? raw : null
	} catch {
		return null
	}
}
