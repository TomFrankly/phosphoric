// SelectionBar: select text inside `within` and, once it settles, a bar of actions bound to that
// selection shows; nothing for a selection outside it; Escape and running an action dismiss it.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { SelectionBar, type SelectedText } from './index'

let inside: HTMLElement
let outside: HTMLElement

beforeEach(() => {
	vi.useFakeTimers()
	document.body.innerHTML = '<p id="in">The customer wrote this.</p><p id="out">Somewhere else.</p>'
	inside = document.getElementById('in')!
	outside = document.getElementById('out')!
})
afterEach(() => {
	cleanup()
	vi.useRealTimers()
	document.getSelection()?.removeAllRanges()
})

async function select(el: HTMLElement) {
	document.getSelection()!.selectAllChildren(el)
	document.dispatchEvent(new Event('selectionchange'))
	vi.advanceTimersByTime(250)
	await tick()
}

function open() {
	const sent: string[] = []
	render(SelectionBar, {
		within: inside,
		label: 'Selected text',
		actions: (s: SelectedText) => [{ id: 'ask', label: 'Send to assistant', run: () => sent.push(s.text) }],
	})
	return sent
}

describe('SelectionBar', () => {
	it('shows its actions for a selection inside, and runs them on that text', async () => {
		const sent = open()
		await select(inside)
		const button = screen.getByRole('button', { name: 'Send to assistant' })
		expect(screen.getByRole('toolbar', { name: 'Selected text' })).toBeInTheDocument()
		await fireEvent.click(button)
		expect(sent).toEqual(['The customer wrote this.'])
		// Running it dismisses the bar until the selection changes.
		expect(screen.queryByRole('toolbar')).toBeNull()
	})

	it('shows nothing for a selection outside', async () => {
		open()
		await select(outside)
		expect(screen.queryByRole('toolbar')).toBeNull()
	})

	it('waits for the selection to settle, and Escape dismisses it', async () => {
		open()
		document.getSelection()!.selectAllChildren(inside)
		document.dispatchEvent(new Event('selectionchange'))
		await tick()
		expect(screen.queryByRole('toolbar')).toBeNull()
		vi.advanceTimersByTime(250)
		await tick()
		expect(screen.getByRole('toolbar')).toBeInTheDocument()
		await fireEvent.keyDown(document, { key: 'Escape' })
		expect(screen.queryByRole('toolbar')).toBeNull()
	})
})
