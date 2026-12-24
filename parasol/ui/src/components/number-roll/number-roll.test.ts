// NumberRoll (flourish 9): the text is the plain number, read as one, each digit place is keyed from the
// end so only the places that change roll, and a place that turns up later fades in.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { NumberRoll } from './index'

afterEach(() => cleanup())

const digits = (el: Element) => [...el.querySelectorAll<HTMLElement>('.parasol-roll-digit')]

describe('NumberRoll', () => {
	it('its text is the formatted number, nothing more', () => {
		const { container } = render(NumberRoll, { value: 1204 })
		expect(container.textContent).toBe((1204).toLocaleString())
	})

	it('assistive tech gets that text as one, with the rolling places hidden', () => {
		const { container } = render(NumberRoll, { value: 5000 })
		const texts = [...container.querySelectorAll('[data-slot="number-roll"] *')].filter((el) => el.childElementCount === 0 && el.textContent)
		expect(texts.map((el) => el.textContent)).toEqual([(5000).toLocaleString()])
		expect(texts[0]!.closest('[aria-hidden="true"]')).toBeNull()
		expect(digits(container).every((d) => d.closest('[aria-hidden="true"]'))).toBe(true)
	})

	it('each digit place points its column at its digit', () => {
		const { container } = render(NumberRoll, { value: 37 })
		expect(digits(container).map((d) => d.style.getPropertyValue('--parasol-roll-d'))).toEqual(['3', '7'])
	})

	it('a change keeps the places it shares (the ones digit stays the ones digit) and fades in a new one', async () => {
		const { container, rerender } = render(NumberRoll, { value: 99 })
		flushSync()
		const [tens, ones] = digits(container)
		await rerender({ value: 100 })
		const now = digits(container)
		expect(now).toHaveLength(3)
		expect(now[1]).toBe(tens)
		expect(now[2]).toBe(ones)
		expect(ones!.style.getPropertyValue('--parasol-roll-d')).toBe('0')
		expect(now[0]!.classList.contains('parasol-roll-enter')).toBe(true)
		expect(ones!.classList.contains('parasol-roll-enter')).toBe(false)
	})
})
