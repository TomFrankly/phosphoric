/** DataTable's `rowProps`: an app's own attributes on each row, under the table's own. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import DataTable from './DataTable.svelte'

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

type Row = { id: string; name: string }

describe('DataTable rowProps', () => {
	it("spreads a row's attributes and handlers, and keeps the table's role and selection", async () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		const menu = vi.fn()
		render(DataTable<Row>, {
			columns: [{ key: 'name', label: 'Name' }],
			rows: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }],
			key: (r: Row) => r.id,
			rowProps: (r: Row) => ({ 'data-row-id': r.id, draggable: 'true', role: 'button', oncontextmenu: () => menu(r.id) }),
		})
		const rows = document.querySelectorAll<HTMLElement>('.parasol-table-row')
		expect([...rows].map((r) => r.dataset.rowId)).toEqual(['a', 'b'])
		expect(rows[1].getAttribute('draggable')).toBe('true')
		expect(rows[1].getAttribute('role')).toBe('row')
		await fireEvent.contextMenu(rows[1])
		expect(menu).toHaveBeenCalledWith('b')
		await fireEvent.click(screen.getByText('Beta'))
		expect(rows[1].getAttribute('aria-selected')).toBe('true')
	})
})
