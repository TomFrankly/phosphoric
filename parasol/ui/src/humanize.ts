/**
 * Text helpers for data that arrives as slugs and counts. One place, so every list, tag and field
 * shows `mr-mime` as "Mr Mime" and "1351" as "1,351" (design rule 47).
 */

/** A slug as words: `mr-mime` → "Mr Mime", `special_attack` → "Special Attack". */
export function humanize(slug: string): string {
	return slug
		.replace(/[-_]+/g, ' ')
		.trim()
		.replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => space + letter.toUpperCase())
}

/** A count with the locale's separators: 1351 → "1,351". */
export function formatCount(n: number): string {
	return n.toLocaleString()
}

/** A position in a list ("4 of 1,351") or a filtered count ("3 of 40"); `at` is the 1-based number. */
export function formatOf(at: number, total: number): string {
	return `${formatCount(at)} of ${formatCount(total)}`
}
