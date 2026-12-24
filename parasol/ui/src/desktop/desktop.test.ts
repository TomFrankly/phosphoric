// @vitest-environment node
/** The desktop shell kit's rules: table sorting and selection, split pane sizes. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIT_TRACK, gridTracks, moveSelection, nextSort, sortRows, type TableColumn } from './dataTable'
import { clampSize, keySize, maxSize, sizedKey } from './splitPane'

type Row = { id: string; n: number }
const rows: Row[] = [
	{ id: 'a', n: 2 },
	{ id: 'b', n: 1 },
	{ id: 'c', n: 2 },
]
const columns: TableColumn<Row>[] = [{ key: 'n', label: 'N', compare: (x, y) => x.n - y.n }, { key: 'id', label: 'Id' }]

describe('DataTable rules', () => {
	it('sorts ascending, then descending, then back to the given order', () => {
		expect(nextSort(null, 'n')).toEqual({ key: 'n', dir: 'asc' })
		expect(nextSort({ key: 'n', dir: 'asc' }, 'n')).toEqual({ key: 'n', dir: 'desc' })
		expect(nextSort({ key: 'n', dir: 'desc' }, 'n')).toBeNull()
		expect(nextSort({ key: 'n', dir: 'desc' }, 'id')).toEqual({ key: 'id', dir: 'asc' })
	})

	it('keeps equal rows in their order, and ignores a column it can’t sort by', () => {
		expect(sortRows(rows, columns, { key: 'n', dir: 'asc' }).map((r) => r.id)).toEqual(['b', 'a', 'c'])
		expect(sortRows(rows, columns, { key: 'n', dir: 'desc' }).map((r) => r.id)).toEqual(['a', 'c', 'b'])
		expect(sortRows(rows, columns, { key: 'id', dir: 'asc' }).map((r) => r.id)).toEqual(['a', 'b', 'c'])
	})

	it('moves the selection with the arrow keys and stops at the ends', () => {
		const keys = ['a', 'b', 'c']
		expect(moveSelection(keys, null, 'ArrowDown')).toBe('a')
		expect(moveSelection(keys, null, 'ArrowUp')).toBe('c')
		expect(moveSelection(keys, 'b', 'ArrowDown')).toBe('c')
		expect(moveSelection(keys, 'c', 'ArrowDown')).toBe('c')
		expect(moveSelection(keys, 'a', 'ArrowUp')).toBe('a')
		expect(moveSelection(keys, 'b', 'End')).toBe('c')
		expect(moveSelection(keys, 'b', 'x')).toBeUndefined()
		expect(moveSelection([], null, 'ArrowDown')).toBeUndefined()
	})

	it('sizes columns without a width to their content, and leaves the rest to an empty last track', () => {
		expect(gridTracks([{ width: '8rem' }, {}])).toBe(`8rem ${FIT_TRACK} minmax(0, 1fr)`)
		expect(gridTracks([{ width: '1fr' }, {}])).toBe(`1fr ${FIT_TRACK}`)
	})
})

describe('SplitPane rules', () => {
	const limits = { min: 240, max: 640, total: 1000, endMin: 320 }

	it('keeps the start pane between its limits and leaves the end pane its room', () => {
		expect(clampSize(100, limits)).toBe(240)
		expect(clampSize(700, limits)).toBe(640)
		expect(maxSize({ ...limits, total: 800 })).toBe(480)
		// Too narrow for both: the start pane keeps its minimum.
		expect(maxSize({ ...limits, total: 400 })).toBe(240)
		// Not measured yet: only `max` applies.
		expect(maxSize({ ...limits, total: 0 })).toBe(640)
	})

	it('steps 16px with the arrows, 48px with Shift, and jumps with Home and End', () => {
		expect(keySize('ArrowRight', false, 300, limits)).toBe(316)
		expect(keySize('ArrowLeft', true, 300, limits)).toBe(252)
		expect(keySize('ArrowLeft', true, 250, limits)).toBe(240)
		expect(keySize('Home', false, 300, limits)).toBe(240)
		expect(keySize('End', false, 300, limits)).toBe(640)
		expect(keySize('Enter', false, 300, limits)).toBeNull()
	})

	it('moves the divider the way the arrow points when the end pane is the sized one', () => {
		// ← moves the divider left, so an end pane grows.
		expect(keySize(sizedKey('ArrowLeft', 'end'), false, 300, limits)).toBe(316)
		expect(keySize(sizedKey('ArrowRight', 'end'), false, 300, limits)).toBe(284)
		expect(sizedKey('ArrowLeft', 'start')).toBe('ArrowLeft')
		expect(sizedKey('Home', 'end')).toBe('Home')
	})
})

describe('Sidebar edges (design rule 35)', () => {
	const css = readFileSync(new URL('./Sidebar.svelte', import.meta.url), 'utf8')
	const rule = (selector: string) => css.match(new RegExp(`${selector.replace(/[.>:()*]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

	it('insets the rows the same at both edges, with no reserved scrollbar gutter', () => {
		const body = rule('.parasol-sidebar-body')
		expect(body).toMatch(/padding:[^;]*var\(--parasol-sidebar-pad\)[^;]*;/)
		expect(body.match(/padding:([^;]*);/)?.[1].trim().split(/\s+(?![^(]*\))/)).toHaveLength(3)
		expect(body).not.toContain('scrollbar-gutter')
	})

	it('puts the footer content on the same left edge as the row icons', () => {
		expect(css).toMatch(/\.parasol-sidebar-foot > :global\(:not\(\.parasol-sidebar-item, \.parasol-sidebar-section, ul, li\)\) \{\s*padding-inline: 0\.5rem;/)
	})

	it('keeps the head and the labels on that edge too (pad + 0.5rem)', () => {
		expect(rule('.parasol-sidebar-head')).toContain('calc(var(--parasol-sidebar-pad) + 0.5rem)')
	})
})
