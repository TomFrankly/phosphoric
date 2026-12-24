// ColorPicker: the button names the color; the field and hue bar are sliders that move with the
// arrows (Shift for bigger steps); a typed code, a swatch or a drag is one gesture, with
// onpickstart before and onpickend after.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { ColorPicker } from './index'

afterEach(cleanup)

const pointer = (el: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', x: number, y: number) =>
	fireEvent(el, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }), { pointerId: 1 }))

function open(props: Record<string, unknown> = {}) {
	const onpick = vi.fn()
	const onpickstart = vi.fn()
	const onpickend = vi.fn()
	render(ColorPicker, { value: '#ff0000', label: 'Caption color', open: true, onpick, onpickstart, onpickend, ...props })
	const slider = (name: string) => screen.getByRole('slider', { name: `Caption color: ${name}`, hidden: true })
	return { onpick, onpickstart, onpickend, field: slider('saturation and brightness'), hue: slider('hue') }
}

describe('ColorPicker', () => {
	it('names the color on its button', () => {
		render(ColorPicker, { value: '#33aaff', label: 'Caption color' })
		expect(screen.getByRole('button', { name: 'Caption color: #33AAFF' })).toHaveTextContent('#33AAFF')
		cleanup()
		render(ColorPicker, { value: '#33aaff', label: 'Caption color', mixed: true })
		expect(screen.getByRole('button', { name: 'Caption color: Mixed' })).toBeInTheDocument()
	})

	it('has two sliders that say where they are', () => {
		const { field, hue } = open({ value: '#808080' })
		expect(field).toHaveAttribute('aria-valuetext', 'Saturation 0%, brightness 50%')
		expect(hue).toHaveAttribute('aria-valuenow', '0')
		expect(hue).toHaveAttribute('aria-valuemax', '360')
	})

	it('moves the hue with the arrows, Shift for 15°, as one gesture per burst', async () => {
		const { hue, onpick, onpickstart, onpickend } = open()
		await fireEvent.keyDown(hue, { key: 'ArrowRight' })
		await fireEvent.keyDown(hue, { key: 'ArrowRight', shiftKey: true })
		expect(hue).toHaveAttribute('aria-valuenow', '16')
		expect(onpick).toHaveBeenCalledTimes(2)
		expect(onpickstart).toHaveBeenCalledTimes(1)
		expect(onpickend).not.toHaveBeenCalled()
		await fireEvent.keyUp(hue, { key: 'ArrowRight' })
		expect(onpickend).toHaveBeenCalledTimes(1)
		expect(onpickend).toHaveBeenCalledWith(onpick.mock.calls[1][0])
	})

	it('moves saturation and brightness with the arrows', async () => {
		const { field, onpick } = open()
		await fireEvent.keyDown(field, { key: 'ArrowDown', shiftKey: true })
		expect(field).toHaveAttribute('aria-valuetext', 'Saturation 100%, brightness 90%')
		expect(onpick).toHaveBeenLastCalledWith('#e60000')
		await fireEvent.keyDown(field, { key: 'ArrowLeft' })
		expect(field).toHaveAttribute('aria-valuetext', 'Saturation 99%, brightness 90%')
	})

	it('drags as one gesture', async () => {
		const { field, onpick, onpickstart, onpickend } = open()
		field.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} })
		await pointer(field, 'pointerdown', 100, 0)
		await pointer(field, 'pointermove', 50, 50)
		await pointer(field, 'pointermove', 0, 100)
		await pointer(field, 'pointerup', 0, 100)
		expect(onpickstart).toHaveBeenCalledTimes(1)
		expect(onpick).toHaveBeenLastCalledWith('#000000')
		expect(onpickend).toHaveBeenCalledTimes(1)
		expect(onpickend).toHaveBeenCalledWith('#000000')
	})

	it('takes a typed code on Enter and puts back one it cannot read', async () => {
		const { onpick, onpickend } = open()
		const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Caption color: hex code', hidden: true })
		expect(input.value).toBe('FF0000')
		await fireEvent.input(input, { target: { value: '3af' } })
		await fireEvent.keyDown(input, { key: 'Enter' })
		expect(onpick).toHaveBeenCalledWith('#33aaff')
		expect(onpickend).toHaveBeenCalledWith('#33aaff')
		expect(input.value).toBe('33AAFF')
		await fireEvent.input(input, { target: { value: 'zz' } })
		await fireEvent.blur(input)
		expect(input.value).toBe('33AAFF')
		expect(onpick).toHaveBeenCalledTimes(1)
	})

	it('shows swatches, pressed for the current color', async () => {
		const { onpick } = open({ swatches: ['#ff0000', '#2563EB', 'not a color'] })
		const chips = screen.getAllByRole('button', { name: /^#/, hidden: true })
		expect(chips.map((c) => c.getAttribute('aria-label'))).toEqual(['#FF0000', '#2563EB'])
		expect(chips[0]).toHaveAttribute('aria-pressed', 'true')
		expect(chips[1]).toHaveAttribute('aria-pressed', 'false')
		await fireEvent.click(chips[1])
		expect(onpick).toHaveBeenCalledWith('#2563eb')
		expect(chips[1]).toHaveAttribute('aria-pressed', 'true')
	})
})
