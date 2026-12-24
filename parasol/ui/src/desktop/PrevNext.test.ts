// PrevNext: the one Previous / Next for a page opened from a list, up and down with the
// position after them, so DetailPanel and the views' page read the same.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import PrevNext from './PrevNext.svelte'
import DetailPanel from './DetailPanel.svelte'

afterEach(cleanup)

describe('PrevNext', () => {
	it('steps up and down, with where it is after the arrows', async () => {
		const onprev = vi.fn()
		const onnext = vi.fn()
		const { getByRole, getByTestId } = render(PrevNext, { position: '6 of 88', onprev, onnext })
		await fireEvent.click(getByRole('button', { name: 'Previous' }))
		await fireEvent.click(getByRole('button', { name: 'Next' }))
		expect([onprev.mock.calls.length, onnext.mock.calls.length]).toEqual([1, 1])
		const box = getByTestId('prev-next')
		expect(box.textContent?.trim()).toBe('6 of 88')
		// Previous, Next, then the position.
		expect([...box.children].map((c) => c.getAttribute('aria-label') ?? c.textContent)).toEqual(['Previous', 'Next', '6 of 88'])
	})

	it('disables a way it can’t go', () => {
		const { getByRole } = render(PrevNext, { onnext: () => {} })
		expect((getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true)
		expect((getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(false)
	})

	it('is what DetailPanel steps with', () => {
		const { getByTestId } = render(DetailPanel, { title: 'Sepia', position: '1 of 111', onprev: () => {}, onnext: () => {} })
		const box = getByTestId('prev-next')
		expect(box.textContent?.trim()).toBe('1 of 111')
		expect(getByTestId('detail-next')).toBeTruthy()
	})
})
