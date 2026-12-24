// HuePicker: a radio group of the hues; the arrows move across the grid, up and down by a row of
// `columns` swatches (6 unless it says).
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { HUES } from '@parasolui/tokens/hues'
import HuePicker from './hue-picker.svelte'

afterEach(cleanup)

describe('HuePicker', () => {
	it('picks a hue; the picked one is checked and is the Tab stop', async () => {
		const onchange = vi.fn()
		render(HuePicker, { value: 'blue', onchange, label: 'Background' })
		expect(screen.getByRole('radiogroup', { name: 'Background' })).toBeInTheDocument()
		expect(screen.getAllByRole('radio')).toHaveLength(HUES.length)
		expect(screen.getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true')
		expect(screen.getByRole('radio', { name: 'Blue' })).toHaveAttribute('tabindex', '0')
		await fireEvent.click(screen.getByRole('radio', { name: 'Teal' }))
		expect(onchange).toHaveBeenCalledWith('teal')
	})

	it('moves down a row of 6 by default, and of `columns` when given', async () => {
		const { unmount } = render(HuePicker, { onchange: () => {} })
		screen.getByRole('radio', { name: 'Red' }).focus()
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
		expect(document.activeElement).toHaveAttribute('data-hue', HUES[6])
		unmount()
		render(HuePicker, { onchange: () => {}, columns: 9 })
		expect(screen.getByRole('radiogroup')).toHaveStyle('--columns: 9')
		screen.getByRole('radio', { name: 'Red' }).focus()
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
		expect(document.activeElement).toHaveAttribute('data-hue', HUES[9])
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
		expect(document.activeElement).toHaveAttribute('data-hue', 'red')
	})
})
