/**
 * DataTable's rules (DataTable.svelte), kept apart so they can be tested without a DOM: sorting
 * by a column, and moving the selection with the arrow keys.
 */

export type SortDir = 'asc' | 'desc'

/** A table's row height, by name: Layout settings' Row height in a data view. */
export type TableDensity = 'compact' | 'normal' | 'roomy'
/**
 * The row heights, lowest first, with each one's height in pixels. The one list both DataTable
 * (`density`) and the data views' Row height read, so a plain table sits at the same height as
 * a view beside it.
 */
export const ROW_HEIGHTS: { value: TableDensity; label: string; px: number }[] = [
	{ value: 'compact', label: 'Compact', px: 34 },
	{ value: 'normal', label: 'Normal', px: 40 },
	{ value: 'roomy', label: 'Roomy', px: 48 },
]
/** A row's height in pixels for a density (Compact for one this doesn't know). */
export const rowHeightPx = (density: TableDensity): number => (ROW_HEIGHTS.find((h) => h.value === density) ?? ROW_HEIGHTS[0]).px

export type TableSort = { key: string; dir: SortDir } | null

export type TableColumn<T> = {
	key: string
	label: string
	/**
	 * A CSS grid track or width, e.g. '8rem' or '1fr'. Without one the column is as wide as its
	 * widest cell, up to --parasol-table-column-max (24em), and longer text truncates.
	 */
	width?: string
	align?: 'start' | 'end'
	/** Sorts by this column when its header is clicked. Without it the header is plain text. */
	compare?: (a: T, b: T) => number
	/** The header keeps its label for screen readers but shows nothing (an icon or actions column). */
	hideLabel?: boolean
	/**
	 * What the column means, shown as a tooltip when the header is hovered or focused, and read as
	 * the header's description. The way to explain a column: DataTable's `header` snippet is for a
	 * real control in the header.
	 */
	tip?: string
}

/** A click on a column's header: ascending, then descending, then back to the given order. */
export function nextSort(sort: TableSort, key: string): TableSort {
	if (sort?.key !== key) return { key, dir: 'asc' }
	return sort.dir === 'asc' ? { key, dir: 'desc' } : null
}

/** The rows in the sort's order (a stable sort; the given order without one). */
export function sortRows<T>(rows: readonly T[], columns: readonly TableColumn<T>[], sort: TableSort): T[] {
	const compare = sort && columns.find((c) => c.key === sort.key)?.compare
	if (!compare) return [...rows]
	const sign = sort.dir === 'asc' ? 1 : -1
	return rows
		.map((row, i) => ({ row, i }))
		.sort((a, b) => sign * compare(a.row, b.row) || a.i - b.i)
		.map((x) => x.row)
}

/**
 * The key the selection moves to for a key press on the table, or undefined when the key isn't
 * one of the table's. ↑ / ↓ move one row, Home / End to the ends; from no selection ↓ and Home
 * pick the first row, ↑ and End the last.
 */
export function moveSelection(keys: readonly string[], current: string | null, key: string): string | undefined {
	if (!keys.length) return undefined
	const at = current === null ? -1 : keys.indexOf(current)
	switch (key) {
		case 'ArrowDown':
			return keys[at < 0 ? 0 : Math.min(keys.length - 1, at + 1)]
		case 'ArrowUp':
			return keys[at < 0 ? keys.length - 1 : Math.max(0, at - 1)]
		case 'Home':
			return keys[0]
		case 'End':
			return keys[keys.length - 1]
		default:
			return undefined
	}
}

/** A column without a width: as wide as its widest cell, up to the cap. */
export const FIT_TRACK = 'fit-content(var(--parasol-table-column-max, 24em))'

/**
 * The grid's column tracks: each column's width, or FIT_TRACK. Unless a column takes a share
 * (an `fr` width), an empty track at the end takes the room that's left, so no one column
 * swallows the row and the rows' tint still runs edge to edge.
 */
export function gridTracks(columns: readonly { width?: string }[]): string {
	const tracks = columns.map((c) => c.width ?? FIT_TRACK)
	if (!columns.some((c) => c.width?.includes('fr'))) tracks.push('minmax(0, 1fr)')
	return tracks.join(' ')
}
