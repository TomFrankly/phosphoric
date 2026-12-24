// TimeField: typed times are read and kept on Enter or leaving, unreadable text goes back, Escape
// drops a draft, Up / Down step (Shift by ten, Cmd finely), a press and drag scrubs, and a plain
// click starts typing without changing the value.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { TimeField } from './index'

afterEach(cleanup)

/** A pointer event at x (jsdom has no PointerEvent, so a MouseEvent with a pointerId). */
const pointer = (el: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', x: number, pointerId = 1) =>
	fireEvent(el, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 0 }), { pointerId }))

function open(props: Record<string, unknown> = {}) {
	const onchange = vi.fn()
	const { container } = render(TimeField, { value: 62.5, label: 'Start', onchange, ...props })
	const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Start' })
	return { input, field: container.querySelector<HTMLElement>('.parasol-time-field')!, onchange }
}

describe('TimeField', () => {
	it('shows the time as a clock and says it in words', () => {
		const { input } = open({ max: 600 })
		expect(input.value).toBe('01:02.5')
		expect(input).toHaveAttribute('aria-valuenow', '62.5')
		expect(input).toHaveAttribute('aria-valuemin', '0')
		expect(input).toHaveAttribute('aria-valuemax', '600')
		expect(input).toHaveAttribute('aria-valuetext', '1 minute 2.5 seconds')
	})

	it('shows a duration, and hours when asked', () => {
		expect(open({ format: 'duration', value: 3723.5 }).input.value).toBe('1h 2m 3.5s')
		cleanup()
		expect(open({ hours: true, decimals: 2 }).input.value).toBe('0:01:02.50')
	})

	it('keeps typed text on Enter, read leniently and clamped', async () => {
		const { input, onchange } = open({ max: 120 })
		await fireEvent.input(input, { target: { value: '1m30s' } })
		expect(onchange).not.toHaveBeenCalled()
		await fireEvent.keyDown(input, { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith(90)
		expect(input.value).toBe('01:30.0')
		await fireEvent.input(input, { target: { value: '5:00' } })
		await fireEvent.blur(input)
		expect(onchange).toHaveBeenLastCalledWith(120)
		await fireEvent.input(input, { target: { value: '15.84' } })
		await fireEvent.keyDown(input, { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith(15.8)
	})

	it('text it cannot read goes back, and Escape drops what was typed', async () => {
		const { input, onchange } = open()
		await fireEvent.input(input, { target: { value: 'soon' } })
		await fireEvent.keyDown(input, { key: 'Enter' })
		expect(input.value).toBe('01:02.5')
		await fireEvent.input(input, { target: { value: '3:00' } })
		await fireEvent.keyDown(input, { key: 'Escape' })
		expect(input.value).toBe('01:02.5')
		await fireEvent.blur(input)
		expect(onchange).not.toHaveBeenCalled()
	})

	it('Up and Down step it, Shift by ten, Cmd finely, and stop at min', async () => {
		const { input, onchange } = open({ value: 1, decimals: 2 })
		await fireEvent.keyDown(input, { key: 'ArrowUp' })
		expect(onchange).toHaveBeenLastCalledWith(1.1)
		await fireEvent.keyDown(input, { key: 'ArrowUp', shiftKey: true })
		expect(onchange).toHaveBeenLastCalledWith(2.1)
		await fireEvent.keyDown(input, { key: 'ArrowDown', metaKey: true })
		expect(onchange).toHaveBeenLastCalledWith(2.09)
		for (let i = 0; i < 3; i++) await fireEvent.keyDown(input, { key: 'ArrowDown', shiftKey: true })
		expect(onchange).toHaveBeenLastCalledWith(0)
	})

	it('a press and drag scrubs the value', async () => {
		const { field, input, onchange } = open({ value: 10 })
		await pointer(field, 'pointerdown', 100)
		await pointer(field, 'pointermove', 120)
		expect(onchange).toHaveBeenLastCalledWith(12)
		await pointer(field, 'pointerup', 120)
		// The click that ends a drag doesn't start typing.
		await fireEvent.click(input)
		expect(input).not.toHaveFocus()
		expect(input.value).toBe('00:12.0')
	})

	it('a click without a drag starts typing with the text selected, and leaves the value', async () => {
		const { field, input, onchange } = open()
		await pointer(field, 'pointerdown', 100)
		await pointer(field, 'pointermove', 101)
		await pointer(field, 'pointerup', 101)
		await fireEvent.click(input)
		expect(input).toHaveFocus()
		expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length])
		expect(onchange).not.toHaveBeenCalled()
		// While typing, a drag selects text: it doesn't scrub.
		await pointer(field, 'pointerdown', 100, 2)
		await pointer(field, 'pointermove', 160, 2)
		await pointer(field, 'pointerup', 160, 2)
		expect(onchange).not.toHaveBeenCalled()
	})

	it('a double-click goes back to reset', async () => {
		const { input, onchange } = open({ reset: 0 })
		await fireEvent.click(input)
		await fireEvent.dblClick(input)
		expect(onchange).toHaveBeenLastCalledWith(0)
	})

	it('disabled, it neither scrubs nor starts typing', async () => {
		const { field, input, onchange } = open({ disabled: true })
		await pointer(field, 'pointerdown', 100)
		await pointer(field, 'pointermove', 150)
		await fireEvent.click(input)
		expect(input).toBeDisabled()
		expect(onchange).not.toHaveBeenCalled()
	})

	it('the quiet look has no edge at rest', () => {
		const { field } = open({ look: 'quiet' })
		expect(field).toHaveAttribute('data-look', 'quiet')
		expect(field).toHaveClass('border-transparent')
	})
})
