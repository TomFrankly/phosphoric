import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SelectDescriptionFixture.test.svelte'

afterEach(cleanup)

describe('Select.Item description', () => {
	it('draws a second line under the label, dimmed with it on a disabled item, and none without one', async () => {
		render(Fixture)
		await tick()
		const off = screen.getByRole('option', { name: /Deepgram/ })
		const line = off.querySelector('[data-slot="select-item-description"]')
		expect(line).toHaveTextContent('Add an API key in Settings')
		expect(off).toHaveAttribute('data-disabled')
		// The row dims as a whole (the shared menu row's data-disabled:opacity-50), so the description
		// is never darker than its label: nothing in the row undoes or adds to that dimming.
		expect(off.className).toContain('data-disabled:opacity-50')
		expect(off.className).not.toContain('data-disabled:opacity-100')
		expect(off.innerHTML).not.toMatch(/opacity-\d/)
		const on = screen.getByRole('option', { name: 'Hosted' })
		expect(on.querySelector('[data-slot="select-item-description"]')).toBeNull()
	})
})
