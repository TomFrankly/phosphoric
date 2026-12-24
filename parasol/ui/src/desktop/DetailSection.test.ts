// DetailSection: a heading over its content, with `actions` at the end of the heading's line.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import Fixture from './DetailSectionFixture.test.svelte'

afterEach(cleanup)

describe('DetailSection', () => {
	it('is a heading over its content, named by it, with no actions row unless asked', () => {
		const { container } = render(Fixture)
		const section = container.querySelector('section')!
		const h = section.querySelector('h3')!
		expect(section.getAttribute('aria-labelledby')).toBe(h.id)
		expect(h.textContent).toBe('Order')
		expect(h.parentElement).toBe(section)
		expect(container.querySelector('.parasol-detail-section-actions')).toBeNull()
	})

	it('puts actions at the end of the heading line, after the title', () => {
		const { container } = render(Fixture, { withActions: true })
		const head = container.querySelector('.parasol-detail-section-head')!
		const open = screen.getByTestId('open')
		expect(head.firstElementChild?.tagName).toBe('H3')
		expect(head.lastElementChild?.contains(open)).toBe(true)
		// The content stays under the heading, outside it.
		expect(head.contains(screen.getByTestId('body'))).toBe(false)
		expect(container.querySelector('section')?.getAttribute('aria-labelledby')).toBe(head.querySelector('h3')?.id)
	})
})
