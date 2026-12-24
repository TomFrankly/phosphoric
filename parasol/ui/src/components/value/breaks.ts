/**
 * Where a long unbroken run of text (a file name, a slug, an address) may wrap: after a separator
 * (`_ - . / ? & = , ; : @ +`) or between a lowercase letter and a capital. Words of ordinary length
 * are left whole, so prose wraps as it always does. The pieces, joined, are the text again; draw
 * them with a `<wbr>` between each (BreakText does).
 */
export const LONG_RUN = 16

export function breakRuns(text: string): string[] {
	const out: string[] = []
	let piece = ''
	for (const word of text.split(/(\s+)/)) {
		if (word.length <= LONG_RUN || /^\s+$/.test(word)) {
			piece += word
			continue
		}
		// Break after a separator, or between camelCase halves; never leave a one-letter scrap.
		const parts = word.split(/(?<=[_\-./?&=,;:@+])(?=[^_\-./?&=,;:@+])|(?<=[a-z])(?=[A-Z])/)
		for (let i = 0; i < parts.length; i++) {
			piece += parts[i]
			if (i < parts.length - 1 && piece.length > 1) {
				out.push(piece)
				piece = ''
			}
		}
	}
	if (piece || !out.length) out.push(piece)
	return out
}
