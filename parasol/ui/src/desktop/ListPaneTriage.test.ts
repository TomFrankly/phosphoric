// ListPane's triage keys (flourish 109): J/K step like ↓/↑ and an archived row hands its place to the next, only with `triage`.
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Fixture from './ListPaneTriageFixture.test.svelte'

const selected = () => screen.getByTestId('selected').textContent

describe('ListPane triage', () => {
	it('steps with J and K when on', async () => {
		render(Fixture, { triage: true })
		const list = screen.getByRole('listbox')
		await fireEvent.keyDown(list, { key: 'j' })
		expect(selected()).toBe('c')
		await fireEvent.keyDown(list, { key: 'k' })
		await fireEvent.keyDown(list, { key: 'k' })
		expect(selected()).toBe('a')
	})
	it('leaves J and K alone when off, with a modifier, or in a field', async () => {
		render(Fixture, { triage: false })
		await fireEvent.keyDown(screen.getByRole('listbox'), { key: 'j' })
		expect(selected()).toBe('b')
		await fireEvent.keyDown(screen.getByRole('listbox'), { key: 'j', metaKey: true })
		expect(selected()).toBe('b')
	})
	it('ignores J typed in a field', async () => {
		render(Fixture, { triage: true })
		await fireEvent.keyDown(screen.getByRole('textbox', { name: 'Note' }), { key: 'j' })
		expect(selected()).toBe('b')
	})
	it('selects the next row when the selected one is archived', async () => {
		render(Fixture, { triage: true })
		await fireEvent.keyDown(screen.getByRole('listbox'), { key: 'e' })
		flushSync()
		expect(selected()).toBe('c')
		await fireEvent.keyDown(screen.getByRole('listbox'), { key: 'e' })
		await fireEvent.keyDown(screen.getByRole('listbox'), { key: 'e' })
		flushSync()
		// The last row went: the one before it, now last, takes over.
		expect(selected()).toBe('a')
	})
})
