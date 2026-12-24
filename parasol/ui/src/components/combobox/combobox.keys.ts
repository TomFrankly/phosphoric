// Parasol UI: keyboard helpers for combobox.svelte (kept out of the component so they can be tested).

/**
 * The next selectable row from `from` going `delta` (+1 down, -1 up), wrapping at the ends.
 * `from` may be -1 (before the first) or `count` (after the last). -1 when nothing is selectable.
 */
export function nextComboboxIndex(
	count: number,
	from: number,
	delta: 1 | -1 | number,
	selectable: (index: number) => boolean,
): number {
	if (count <= 0) return -1
	const step = delta < 0 ? -1 : 1
	let index = from
	for (let tries = 0; tries < count; tries++) {
		index = (((index + step) % count) + count) % count
		if (selectable(index)) return index
	}
	return -1
}

/**
 * Typeahead: the first selectable row after `from` whose label starts with `typed`
 * (a repeated single letter cycles through the rows starting with it). -1 if none.
 */
export function typeaheadIndex(
	labels: string[],
	typed: string,
	from: number,
	selectable: (index: number) => boolean,
): number {
	if (!typed) return -1
	const query = typed.toLowerCase()
	const repeated = query.length > 1 && [...query].every((char) => char === query[0])
	const needle = repeated ? query[0] : query
	const count = labels.length
	// A fresh multi-letter search may match the current row; a single letter moves on.
	const start = needle.length > 1 ? from - 1 : from
	for (let step = 1; step <= count; step++) {
		const index = (((start + step) % count) + count) % count
		if (selectable(index) && labels[index].toLowerCase().startsWith(needle)) return index
	}
	return -1
}
