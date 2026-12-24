// The Dev tools shell: its list in groups with a search, the page under a title row that holds the
// page's own toolbar, Back on a narrow shell, and remembering the last tool.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './DevToolsShellFixture.test.svelte'
import { devToolsMemory, groupTools, type DevToolsEntry } from './dev-tools'

const T: DevToolsEntry[] = [
	{ id: 'b', title: 'Beta', group: 'Data', order: 2 },
	{ id: 'a', title: 'Alpha', group: 'Data', order: 1 },
	{ id: 'x', title: 'Extra', group: 'Other', keywords: ['secret'] },
	{ id: 'i', title: 'Inspector', group: 'Inspect' },
]

describe('groupTools', () => {
	it('orders groups as asked, then the rest; tools by order then title', () => {
		expect(groupTools(T, '', ['Inspect', 'Data']).map((g) => [g.name, g.tools.map((t) => t.id)])).toEqual([
			['Inspect', ['i']],
			['Data', ['a', 'b']],
			['Other', ['x']],
		])
	})
	it('searches titles, groups and keywords', () => {
		expect(groupTools(T, 'SECRET').flatMap((g) => g.tools.map((t) => t.id))).toEqual(['x'])
		expect(groupTools(T, 'data').flatMap((g) => g.tools.map((t) => t.id))).toEqual(['a', 'b'])
		expect(groupTools(T, 'nothing')).toEqual([])
	})
})

describe('devToolsMemory', () => {
	beforeEach(() => localStorage.clear())
	it('remembers the tool and a width within limits, only with a key', () => {
		const m = devToolsMemory('app')
		m.setTool('a')
		m.setWidth(250.4)
		expect([m.tool(), m.width()]).toEqual(['a', 250])
		m.setWidth(9999)
		expect(m.width()).toBe(null)
		expect(devToolsMemory(undefined).tool()).toBe(null)
	})
})

describe('DevToolsShell', () => {
	afterEach(() => cleanup())
	const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

	it('lists the tools in their groups, opens one with its toolbar in the title row, and goes back', async () => {
		render(Fixture)
		await tick()
		const rows = [...document.querySelectorAll<HTMLElement>('[data-dev-tool-row]')].map((r) => r.dataset.devToolRow)
		expect(rows).toEqual(['doc', 'rows', 'actions'])
		await fireEvent.click(q('dev-tool-row-rows')!)
		await tick()
		expect(q('page-body')?.textContent).toBe('Rows page')
		// The page's DevToolbar is drawn in the title row, not in the page.
		const button = q('page-tool-button')!
		expect(button.closest('.parasol-page-header')).not.toBeNull()
		expect(button.textContent).toBe('Refresh Rows')
		await fireEvent.click(document.querySelector<HTMLElement>('[aria-label="Back to Dev tools"]')!)
		await tick()
		expect(q('page-body')).toBeNull()
		expect(q('page-tool-button')).toBeNull()
	})

	it('shows one tool alone, with Open in new window and Close', async () => {
		const popped: string[] = []
		render(Fixture, { lone: true, current: 'doc', onpopout: (id: string) => popped.push(id) })
		await tick()
		expect(q('dev-tools-list')).toBeNull()
		expect(q('page-body')?.textContent).toBe('Document page')
		await fireEvent.click(q('dev-tools-popout')!)
		expect(popped).toEqual(['doc'])
		await fireEvent.click(q('dev-tools-close')!)
		expect(q('closed')?.textContent).toBe('1')
	})
})
