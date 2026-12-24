// ListPane's `heading`: a heading row splits the list into sections, and is never an option.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './ListPaneHeadingsFixture.test.svelte'

afterEach(cleanup)

describe('ListPane headings', () => {
	it('draws headings that are not options, and counts only the rows', async () => {
		render(Fixture)
		await tick()
		expect(screen.getAllByTestId('list-heading').map((h) => h.textContent)).toEqual(['Notes', 'Attachments'])
		const options = screen.getAllByRole('option')
		expect(options.map((o) => o.textContent?.trim())).toEqual(['a', 'b', 'c'])
		expect(options.map((o) => o.getAttribute('aria-posinset'))).toEqual(['1', '2', '3'])
		expect(options[0]).toHaveAttribute('aria-setsize', '3')
		expect(options[2]).toHaveAccessibleDescription('Attachments')
	})

	it('selects the first row, not a heading, and the keys step over the headings', async () => {
		render(Fixture)
		await tick()
		const list = screen.getByRole('listbox')
		const selected = () => screen.getByTestId('selected').textContent
		expect(selected()).toBe('a')
		await fireEvent.keyDown(list, { key: 'ArrowDown' })
		await fireEvent.keyDown(list, { key: 'ArrowDown' })
		expect(selected()).toBe('c')
		await fireEvent.keyDown(list, { key: 'ArrowUp' })
		expect(selected()).toBe('b')
		await fireEvent.keyDown(list, { key: 'Home' })
		expect(selected()).toBe('a')
		await fireEvent.keyDown(list, { key: 'End' })
		expect(selected()).toBe('c')
	})

	it('does nothing on a click on a heading', async () => {
		const onopen = vi.fn()
		render(Fixture, { onopen })
		await tick()
		await fireEvent.click(screen.getAllByTestId('list-heading')[1])
		expect(onopen).not.toHaveBeenCalled()
		expect(screen.getByTestId('selected').textContent).toBe('a')
	})
})
