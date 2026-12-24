// HistoryPanel (flourish 114): a CommandStack's steps, the current one marked, a click jumps.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import HistoryPanel from './HistoryPanel.svelte'
import { CommandStack } from '../command-stack.svelte'

afterEach(cleanup)

function setup() {
	const stack = new CommandStack()
	let n = 0
	for (const label of ['Renamed the board', 'Moved 2 cards', 'Archived 3 links']) stack.run({ label, do: () => n++, undo: () => n-- })
	render(HistoryPanel, { stack })
	return { stack, count: () => n }
}
const row = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) })

describe('HistoryPanel', () => {
	it('lists the steps oldest first after Start, the latest marked current', () => {
		setup()
		expect(screen.getAllByRole('button').map((b) => b.querySelector('.parasol-history-label')?.textContent)).toEqual(['Start', 'Renamed the board', 'Moved 2 cards', 'Archived 3 links'])
		expect(row('Archived').getAttribute('aria-current')).toBe('step')
	})
	it('jumps back on a click, dimming what was undone, and forward again', async () => {
		const { count } = setup()
		await fireEvent.click(row('Renamed'))
		flushSync()
		expect(count()).toBe(1)
		expect(row('Renamed').getAttribute('aria-current')).toBe('step')
		expect(row('Moved').hasAttribute('data-undone')).toBe(true)
		await fireEvent.click(row('Archived'))
		flushSync()
		expect(count()).toBe(3)
	})
	it('shows what going to a row would undo while it is aimed at', async () => {
		setup()
		await fireEvent.pointerEnter(row('Renamed'))
		expect(row('Moved').hasAttribute('data-would-undo')).toBe(true)
		expect(row('Archived').hasAttribute('data-would-undo')).toBe(true)
		expect(row('Renamed').hasAttribute('data-would-undo')).toBe(false)
	})
	it('Start undoes everything', async () => {
		const { count, stack } = setup()
		await fireEvent.click(row('Start'))
		expect(count()).toBe(0)
		expect(stack.canUndo).toBe(false)
	})
})
