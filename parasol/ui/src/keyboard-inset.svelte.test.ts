import { afterEach, describe, expect, it } from 'vitest'
import { keyboardInset, setKeyboardInset } from './keyboard-inset.svelte'

afterEach(() => setKeyboardInset(0))

describe('setKeyboardInset', () => {
	it('keeps the height a shell reports, and puts it on the root for CSS', () => {
		setKeyboardInset(336.4)
		expect(keyboardInset.current).toBe(336)
		expect(document.documentElement.style.getPropertyValue('--parasol-keyboard-inset')).toBe('336px')
	})

	it('takes the variable off again when the keyboard goes down', () => {
		setKeyboardInset(300)
		setKeyboardInset(0)
		expect(keyboardInset.current).toBe(0)
		expect(document.documentElement.style.getPropertyValue('--parasol-keyboard-inset')).toBe('')
	})

	it('reads a negative or missing height as no keyboard', () => {
		setKeyboardInset(-20)
		expect(keyboardInset.current).toBe(0)
		setKeyboardInset(Number.NaN)
		expect(keyboardInset.current).toBe(0)
	})
})
