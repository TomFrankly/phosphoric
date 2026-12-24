/** DataTable's `density` (row heights shared with the data views), a column's `tip` and `header` (a control in a column's header). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import DataTable from './DataTable.svelte'
import { ROW_HEIGHTS, rowHeightPx, type TableColumn } from './dataTable'
import { shellTipOf } from './shellTooltip.svelte'

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

type Row = { id: string; name: string; opens: number }
const rows: Row[] = [
	{ id: 'a', name: 'Alpha', opens: 3 },
	{ id: 'b', name: 'Beta', opens: 9 },
]
const columns: TableColumn<Row>[] = [
	{ key: 'name', label: 'Name', compare: (a, b) => a.name.localeCompare(b.name) },
	{ key: 'opens', label: 'Opens', align: 'end' },
]
const table = () => document.querySelector<HTMLElement>('.parasol-table')!

describe('DataTable density', () => {
	it('names the same heights as a data view’s Row height', () => {
		expect(ROW_HEIGHTS.map((h) => [h.value, h.px])).toEqual([['compact', 34], ['normal', 40], ['roomy', 48]])
		expect(rowHeightPx('roomy')).toBe(48)
		expect(rowHeightPx('tall' as never)).toBe(34)
	})

	it('sets the row height from `density`, and leaves the token alone without it', () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		render(DataTable<Row>, { columns, rows, key: (r: Row) => r.id, density: 'roomy' })
		expect(table().style.getPropertyValue('--parasol-row-h')).toBe('48px')
		expect(table().dataset.density).toBe('roomy')
		cleanup()
		render(DataTable<Row>, { columns, rows, key: (r: Row) => r.id })
		expect(table().style.getPropertyValue('--parasol-row-h')).toBe('')
	})
})

describe('DataTable header', () => {
	it('adds a control to a column’s header, outside its sort button, and keeps its keys from the grid', async () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		const onopen = vi.fn()
		const header = createRawSnippet((column: () => TableColumn<Row>) => ({
			render: () => (column().key === 'opens' ? '<button type="button" aria-label="About opens">i</button>' : '<span></span>'),
		}))
		render(DataTable<Row>, { columns, rows, key: (r: Row) => r.id, header, selected: 'a', onopen })
		const tip = document.querySelector<HTMLButtonElement>('[aria-label="About opens"]')!
		expect(tip.closest('.parasol-table-th-more')).not.toBeNull()
		expect(tip.closest('button.parasol-table-sort')).toBeNull()
		expect(tip.closest('[role="columnheader"]')!.textContent).toContain('Opens')
		await fireEvent.keyDown(tip, { key: 'Enter' })
		expect(onopen).not.toHaveBeenCalled()
		await fireEvent.keyDown(table(), { key: 'Enter' })
		expect(onopen).toHaveBeenCalledWith(rows[0])
	})
})

describe('DataTable column tip', () => {
	const tipped: TableColumn<Row>[] = [
		{ key: 'name', label: 'Name', compare: (a, b) => a.name.localeCompare(b.name), tip: 'Who it is.' },
		{ key: 'opens', label: 'Opens', align: 'end', tip: 'Emails opened at least once.' },
		{ key: 'id', label: 'Id' },
	]
	const head = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="columnheader"]')].find((h) => h.textContent!.includes(name))!

	it('shows a column’s tip on its header, describes the header with it, and makes the header a tab stop', () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		render(DataTable<Row>, { columns: tipped, rows, key: (r: Row) => r.id })
		// A sortable column: its sort button carries the tip.
		const sortButton = head('Name').querySelector<HTMLElement>('button.parasol-table-sort')!
		expect(shellTipOf(sortButton)?.text).toBe('Who it is.')
		expect(sortButton.tabIndex).toBe(0)
		const described = document.getElementById(sortButton.getAttribute('aria-describedby')!)!
		expect(described.textContent).toBe('Who it is.')
		expect(described.hidden).toBe(true)
		expect(head('Name').getAttribute('aria-describedby')).toBe(described.id)
		// A plain column: its label does.
		const label = head('Opens').querySelector<HTMLElement>('.parasol-table-label')!
		expect(shellTipOf(label)?.text).toBe('Emails opened at least once.')
		expect(label.tabIndex).toBe(0)
		expect(document.getElementById(label.getAttribute('aria-describedby')!)!.textContent).toBe('Emails opened at least once.')
		// Without a tip, nothing changes: no description, no tab stop.
		expect(head('Id').hasAttribute('aria-describedby')).toBe(false)
		expect(head('Id').querySelector('[tabindex="0"]')).toBeNull()
	})

	it('keeps a sortable header without a tip out of the tab order', () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		render(DataTable<Row>, { columns, rows, key: (r: Row) => r.id })
		expect(document.querySelector<HTMLElement>('button.parasol-table-sort')!.tabIndex).toBe(-1)
	})

	it('leaves ↵ on a focused header to the header: it sorts, and opens no row', async () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		const onopen = vi.fn()
		render(DataTable<Row>, { columns: tipped, rows, key: (r: Row) => r.id, selected: 'a', onopen })
		await fireEvent.keyDown(head('Opens').querySelector('.parasol-table-label')!, { key: 'Enter' })
		await fireEvent.keyDown(head('Name').querySelector('button')!, { key: 'Enter' })
		expect(onopen).not.toHaveBeenCalled()
	})

	it('puts what `header` adds after the label in every column, a number column too', () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		const header = createRawSnippet(() => ({ render: () => '<button type="button" aria-label="More">…</button>' }))
		render(DataTable<Row>, { columns: tipped, rows, key: (r: Row) => r.id, header })
		const kids = [...head('Opens').children].filter((el) => !(el as HTMLElement).hidden)
		expect(kids.map((el) => el.className.split(' ')[0])).toEqual(['parasol-table-label', 'parasol-table-th-more'])
	})
})
