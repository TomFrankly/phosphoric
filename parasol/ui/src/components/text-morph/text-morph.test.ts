// TextMorph (flourish 10): the text is the label, letters are keyed by letter and occurrence so
// shared letters are kept, and a change slides them (motion/reorder) unless motion is reduced.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { TextMorph } from './index'
import { setMotion } from '../../motion/reduced'

let calls: Keyframe[][] = []
beforeEach(() => {
	calls = []
	vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false }) as MediaQueryList)
	;(Element.prototype as unknown as { animate: unknown }).animate = function (keyframes: Keyframe[]) {
		calls.push(keyframes)
		return { cancel() {}, finished: new Promise(() => {}) } as unknown as Animation
	}
	// Each letter 8px after the one before it in its label; the label a wide box.
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		if (this instanceof HTMLElement && this.dataset.flipKey) return new DOMRect([...this.parentElement!.children].indexOf(this) * 8, 0, 8, 16)
		return new DOMRect(0, 0, 400, 16)
	})
})
afterEach(() => {
	cleanup()
	delete (Element.prototype as unknown as { animate?: unknown }).animate
	vi.restoreAllMocks()
	setMotion('full')
})

const letters = (el: Element) => [...el.querySelectorAll<HTMLElement>('.parasol-morph-letter')]

describe('TextMorph', () => {
	it('its text is the label', () => {
		const { container } = render(TextMorph, { text: 'Follow' })
		expect(container.textContent).toBe('Follow')
		expect(letters(container).map((l) => l.dataset.flipKey)).toEqual(['F\u00001', 'o\u00001', 'l\u00001', 'l\u00002', 'o\u00002', 'w\u00001'])
	})

	it('keeps the shared letters, fades in the new ones, and slides the ones that moved', async () => {
		const { container, rerender } = render(TextMorph, { text: 'Save' })
		const [S, a, v, e] = letters(container)
		await rerender({ text: 'Saved' })
		await tick()
		expect(letters(container).slice(0, 4)).toEqual([S, a, v, e])
		expect(calls).toContainEqual([{ opacity: 0 }, { opacity: 1 }])
		calls = []
		await rerender({ text: 'Unsaved' })
		await tick()
		expect(calls.some((k) => 'translate' in (k[0] ?? {}))).toBe(true)
	})

	it('just changes under reduced motion', async () => {
		setMotion('reduced')
		const { container, rerender } = render(TextMorph, { text: 'Save' })
		await rerender({ text: 'Saved' })
		await tick()
		expect(container.textContent).toBe('Saved')
		expect(calls).toHaveLength(0)
	})
})
