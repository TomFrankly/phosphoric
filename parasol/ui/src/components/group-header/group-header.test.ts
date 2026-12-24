// GroupHeader: a group's heading that folds. Its button says whether the group is open
// (aria-expanded), calls back on a press, and shows the group's name and count.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import GroupHeader from './group-header.svelte'

afterEach(cleanup)

describe('GroupHeader', () => {
	it('is expanded while the group is open and not while it is folded', async () => {
		const { rerender } = render(GroupHeader, { label: 'Planned', collapsed: false, ontoggle: () => {} })
		expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true')
		await rerender({ label: 'Planned', collapsed: true, ontoggle: () => {} })
		expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false')
	})

	it('calls ontoggle on a click', async () => {
		const ontoggle = vi.fn()
		render(GroupHeader, { label: 'Planned', ontoggle })
		await fireEvent.click(screen.getByRole('button'))
		expect(ontoggle).toHaveBeenCalledTimes(1)
	})

	it('shows the name and the count, and no count when there is none', async () => {
		const { container, rerender } = render(GroupHeader, { label: 'Planned', count: 4, ontoggle: () => {} })
		expect(screen.getByRole('button').textContent).toContain('Planned')
		expect(container.querySelector('.parasol-group-count')!.textContent).toBe('4')
		await rerender({ label: 'Planned', count: 0, ontoggle: () => {} })
		expect(container.querySelector('.parasol-group-count')!.textContent).toBe('0')
		await rerender({ label: 'Planned', count: undefined, ontoggle: () => {} })
		expect(container.querySelector('.parasol-group-count')).toBeNull()
	})

	it('draws the name as a Tag in the hue', () => {
		const { container } = render(GroupHeader, { label: 'Done', hue: 'green', ontoggle: () => {} })
		const tag = container.querySelector<HTMLElement>('.parasol-tag')!
		expect(tag.textContent).toContain('Done')
		expect(tag.style.getPropertyValue('--tag-text')).toBe('var(--parasol-hue-green-text)')
	})

	it('puts the test id on the button, from testid or data-testid', () => {
		render(GroupHeader, { label: 'A', testid: 'group-a', ontoggle: () => {} })
		render(GroupHeader, { label: 'B', 'data-testid': 'group-b', ontoggle: () => {} })
		expect(screen.getByTestId('group-a').tagName).toBe('BUTTON')
		expect(screen.getByTestId('group-b').tagName).toBe('BUTTON')
	})

	// A heading is a full-width row, not a button shape, so it doesn't shrink or
	// sink on a press (press-scale.css, tact.css and the Button nudge skip data-parasol-row-button).
	it('marks its button as a row, so it is not pressed in', () => {
		render(GroupHeader, { label: 'Planned', ontoggle: () => {} })
		expect(screen.getByRole('button').hasAttribute('data-parasol-row-button')).toBe(true)
	})

	// A held (sticky) heading is one heading showing each group in turn. Its count
	// rolls when the group's count changes, and is drawn fresh when it shows another group, so it
	// doesn't roll from the last group's count to this one's.
	it("keeps its count across a new count, and draws it fresh for another group", async () => {
		const { container, rerender } = render(GroupHeader, { label: 'Planned', count: 4, ontoggle: () => {} })
		const first = container.querySelector('.parasol-group-count')!.firstElementChild
		await rerender({ label: 'Planned', count: 5, ontoggle: () => {} })
		expect(container.querySelector('.parasol-group-count')!.firstElementChild).toBe(first)
		await rerender({ label: 'Done', count: 11, ontoggle: () => {} })
		expect(container.querySelector('.parasol-group-count')!.firstElementChild).not.toBe(first)
	})
})
