// NumberField, NumberRange, XYPad and Monitor: typed values are clamped onto the step,
// Up / Down step (Shift by ten), Escape drops a draft, a range's ends never pass each other, the
// pad's keys move each axis inside its range, and the monitor shows its value with its unit.
// The jest-dom matchers' types (the setup file loads them at run time).
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { Monitor } from '../monitor/index'
import { XYPad } from '../xy-pad/index'
import { NumberField, NumberRange } from './index'

afterEach(cleanup)

const field = (name: string) => screen.getByRole<HTMLInputElement>('spinbutton', { name })

describe('NumberField', () => {
	function open(props: Record<string, unknown> = {}) {
		const onchange = vi.fn()
		render(NumberField, { value: 5, min: 0, max: 10, step: 1, label: 'Lives', onchange, ...props })
		return { input: field('Lives'), onchange }
	}

	it('names the spinbutton and gives its value, range and unit', () => {
		const { input } = open({ unit: 's', step: 0.5, value: 2.5 })
		expect(input.value).toBe('2.5')
		expect(input).toHaveAttribute('aria-valuenow', '2.5')
		expect(input).toHaveAttribute('aria-valuemin', '0')
		expect(input).toHaveAttribute('aria-valuemax', '10')
		expect(input).toHaveAttribute('aria-valuetext', '2.5 s')
	})

	it('leaves the range out when it has no ends', () => {
		const { input } = open({ min: undefined, max: undefined })
		expect(input).not.toHaveAttribute('aria-valuemin')
		expect(input).not.toHaveAttribute('aria-valuemax')
	})

	it('Up and Down step it, Shift by ten, and stop at the ends', async () => {
		const { input, onchange } = open()
		await fireEvent.keyDown(input, { key: 'ArrowUp' })
		expect(onchange).toHaveBeenLastCalledWith(6)
		await fireEvent.keyDown(input, { key: 'ArrowDown', shiftKey: true })
		expect(onchange).toHaveBeenLastCalledWith(0)
		expect(input.value).toBe('0')
		onchange.mockClear()
		await fireEvent.keyDown(input, { key: 'ArrowDown' })
		expect(onchange).not.toHaveBeenCalled()
	})

	it('Cmd or Ctrl steps finely', async () => {
		const { input, onchange } = open({ step: 5, max: 100, value: 10 })
		await fireEvent.keyDown(input, { key: 'ArrowUp', metaKey: true })
		expect(onchange).toHaveBeenLastCalledWith(11)
	})

	it('a typed value is clamped and put on the step when Enter or leaving keeps it', async () => {
		const { input, onchange } = open({ step: 0.5 })
		await fireEvent.input(input, { target: { value: '3.3' } })
		expect(onchange).not.toHaveBeenCalled()
		await fireEvent.keyDown(input, { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith(3.5)
		await fireEvent.input(input, { target: { value: '99' } })
		await fireEvent.blur(input)
		expect(onchange).toHaveBeenLastCalledWith(10)
		expect(input.value).toBe('10')
	})

	it('Escape drops what was typed, and text that is not a number changes nothing', async () => {
		const { input, onchange } = open()
		await fireEvent.input(input, { target: { value: '8' } })
		await fireEvent.keyDown(input, { key: 'Escape' })
		expect(input.value).toBe('5')
		await fireEvent.input(input, { target: { value: 'lots' } })
		await fireEvent.blur(input)
		expect(input.value).toBe('5')
		expect(onchange).not.toHaveBeenCalled()
	})
})

describe('NumberField format', () => {
	it('groups digits out of editing, shows the plain number while focused, and reads a typed "4,500"', async () => {
		const onchange = vi.fn()
		render(NumberField, { value: 4000, min: 0, max: 100000, step: 100, label: 'Sends per hour', onchange })
		const input = field('Sends per hour')
		expect(input.value).toBe('4,000')
		expect(input).toHaveAttribute('aria-valuenow', '4000')
		expect(input).toHaveAttribute('aria-valuetext', '4,000')
		await fireEvent.focus(input)
		expect(input.value).toBe('4000')
		await fireEvent.input(input, { target: { value: '4,500' } })
		await fireEvent.blur(input)
		expect(onchange).toHaveBeenLastCalledWith(4500)
		expect(input.value).toBe('4,500')
	})

	it('takes a format of its own', () => {
		render(NumberField, { value: 2026, min: 1900, max: 2100, label: 'Year', format: String })
		expect(field('Year').value).toBe('2026')
		expect(field('Year')).not.toHaveAttribute('aria-valuetext')
	})
})

describe('NumberField placeholder', () => {
	it('shows its placeholder while empty, takes a typed value, and clearing the text sets null', async () => {
		const onchange = vi.fn()
		const onclear = vi.fn()
		render(NumberField<number | null>, { value: null, min: 1, label: 'Per hour', placeholder: '1,000', onchange, onclear })
		const input = field('Per hour')
		expect(input.value).toBe('')
		expect(input).toHaveAttribute('placeholder', '1,000')
		expect(input).not.toHaveAttribute('aria-valuenow')
		await fireEvent.focus(input)
		await fireEvent.input(input, { target: { value: '250' } })
		await fireEvent.blur(input)
		expect(onchange).toHaveBeenLastCalledWith(250)
		expect(input.value).toBe('250')
		await fireEvent.focus(input)
		await fireEvent.input(input, { target: { value: '' } })
		await fireEvent.blur(input)
		expect(onclear).toHaveBeenCalledOnce()
		expect(input.value).toBe('')
	})

	it('steps from the lowest it allows while empty', async () => {
		const onchange = vi.fn()
		render(NumberField<number | null>, { value: null, min: 5, max: 10, label: 'Per hour', placeholder: 'Any', onchange })
		await fireEvent.keyDown(field('Per hour'), { key: 'ArrowUp' })
		expect(onchange).toHaveBeenLastCalledWith(6)
	})

	it('without a placeholder, clearing the text puts the value back', async () => {
		const onchange = vi.fn()
		render(NumberField, { value: 3, label: 'Lives', onchange })
		const input = field('Lives')
		await fireEvent.focus(input)
		await fireEvent.input(input, { target: { value: '' } })
		await fireEvent.blur(input)
		expect(onchange).not.toHaveBeenCalled()
		expect(input.value).toBe('3')
	})
})

describe('NumberRange', () => {
	function open() {
		const onchange = vi.fn()
		render(NumberRange, { value: [2, 6], min: 0, max: 10, label: 'Spawn delay', unit: 's', onchange })
		return { low: field('Spawn delay, lowest'), high: field('Spawn delay, highest'), onchange }
	}

	it('names its two fields after the range', () => {
		const { low, high } = open()
		expect(low.value).toBe('2')
		expect(high.value).toBe('6')
	})

	it('changes one end and reports the pair', async () => {
		const { low, high, onchange } = open()
		await fireEvent.keyDown(low, { key: 'ArrowUp' })
		expect(onchange).toHaveBeenLastCalledWith([3, 6])
		await fireEvent.keyDown(high, { key: 'ArrowDown' })
		expect(onchange).toHaveBeenLastCalledWith([3, 5])
	})

	it('never lets the ends pass each other', async () => {
		const { low, high, onchange } = open()
		await fireEvent.input(low, { target: { value: '9' } })
		await fireEvent.keyDown(low, { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith([6, 6])
		expect(low).toHaveAttribute('aria-valuemax', '6')
		await fireEvent.keyDown(high, { key: 'ArrowDown', shiftKey: true })
		expect(onchange).toHaveBeenLastCalledWith([6, 6])
		expect(high).toHaveAttribute('aria-valuemin', '6')
	})
})

describe('XYPad', () => {
	function open(props: Record<string, unknown> = {}) {
		const onchange = vi.fn()
		render(XYPad, {
			value: [0, 0],
			label: 'Offset',
			x: { min: -50, max: 50, step: 1, unit: 'px' },
			y: { min: -20, max: 20, step: 1, unit: 'px', label: 'Down' },
			reset: [0, 0],
			onchange,
			...props,
		})
		return { dot: screen.getByRole('slider', { name: 'Offset' }), onchange }
	}

	it('is a slider that says both values', () => {
		const { dot } = open({ value: [10, -5] })
		expect(dot).toHaveAttribute('aria-roledescription', 'XY pad')
		expect(dot).toHaveAttribute('aria-valuetext', 'x 10 px, Down -5 px')
		expect(field('Offset, x').value).toBe('10')
		expect(field('Offset, Down').value).toBe('-5')
	})

	it('arrows move x and y (y grows downward), Shift by ten', async () => {
		const { dot, onchange } = open()
		await fireEvent.keyDown(dot, { key: 'ArrowRight' })
		expect(onchange).toHaveBeenLastCalledWith([1, 0])
		await fireEvent.keyDown(dot, { key: 'ArrowDown', shiftKey: true })
		expect(onchange).toHaveBeenLastCalledWith([1, 10])
		await fireEvent.keyDown(dot, { key: 'ArrowUp' })
		expect(onchange).toHaveBeenLastCalledWith([1, 9])
	})

	it('with yUp, Up makes y bigger', async () => {
		const { dot, onchange } = open({ yUp: true })
		await fireEvent.keyDown(dot, { key: 'ArrowUp' })
		expect(onchange).toHaveBeenLastCalledWith([0, 1])
	})

	it('Home and End send x to its ends, and moves stop at the range', async () => {
		const { dot, onchange } = open({ value: [0, 18] })
		await fireEvent.keyDown(dot, { key: 'End' })
		expect(onchange).toHaveBeenLastCalledWith([50, 18])
		await fireEvent.keyDown(dot, { key: 'ArrowDown', shiftKey: true })
		expect(onchange).toHaveBeenLastCalledWith([50, 20])
		await fireEvent.keyDown(dot, { key: 'Home' })
		expect(onchange).toHaveBeenLastCalledWith([-50, 20])
	})

	it('a double-click goes back to reset', async () => {
		const { dot, onchange } = open({ value: [12, 7] })
		await fireEvent.dblClick(dot)
		expect(onchange).toHaveBeenLastCalledWith([0, 0])
	})

	it('a typed field changes its own axis only', async () => {
		const { onchange } = open({ value: [4, 3] })
		const y = field('Offset, Down')
		await fireEvent.input(y, { target: { value: '-99' } })
		await fireEvent.keyDown(y, { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith([4, -20])
	})

	it('disabled, it takes no keys and leaves the tab order', async () => {
		const { dot, onchange } = open({ disabled: true })
		expect(dot).toHaveAttribute('tabindex', '-1')
		expect(dot).toHaveAttribute('aria-disabled', 'true')
		await fireEvent.keyDown(dot, { key: 'ArrowRight' })
		expect(onchange).not.toHaveBeenCalled()
	})

	it('can leave the fields out', () => {
		open({ fields: false })
		expect(screen.queryByRole('spinbutton')).toBeNull()
	})
})

describe('Monitor', () => {
	it('shows its value to the digits asked for, with its unit', () => {
		const { container, rerender } = render(Monitor, { value: 3.14159, unit: 'px/s' })
		const out = container.querySelector('output')!
		expect(out.textContent).toBe('3.1px/s')
		expect(out).toHaveAttribute('aria-live', 'off')
		rerender({ value: 12, digits: 2, unit: '' })
		expect(out.textContent).toBe('12.00')
	})

	it('shows a dash for a value that is not a number', () => {
		const { container } = render(Monitor, { value: Number.NaN })
		expect(container.querySelector('output')!.textContent).toBe('–')
	})

	it('is a named group only when given a label', () => {
		const { rerender } = render(Monitor, { value: 1 })
		expect(screen.queryByRole('group')).toBeNull()
		rerender({ value: 1, label: 'Speed' })
		expect(screen.getByRole('group', { name: 'Speed' })).toBeInTheDocument()
	})

	it('draws its line from the samples it has seen', async () => {
		let now = 0
		const frames: FrameRequestCallback[] = []
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => (frames.push(cb), frames.length))
		vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
		const { container, rerender } = render(Monitor, { value: 1, min: 0, max: 10 })
		const step = (v: number) => {
			rerender({ value: v, min: 0, max: 10 })
			now += 100
			frames.shift()?.(now)
		}
		step(1)
		expect(container.querySelector('polyline')).toBeNull()
		step(5)
		step(10)
		await Promise.resolve()
		const points = container.querySelector('polyline')?.getAttribute('points')?.split(' ')
		expect(points).toHaveLength(3)
		// The newest sample, at the ceiling, sits at the top of the line.
		expect(points!.at(-1)!.split(',')[1]).toBe('0.0')
		vi.restoreAllMocks()
	})
})
