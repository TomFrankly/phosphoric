/** Fade truncation (flourish 61): a fade only while the text is cut off, and a tooltip only then. */
import { afterEach, describe, expect, it } from 'vitest'
import { fadeTruncate, isTruncated } from './fade-truncate'
import { shellTooltip, shellTooltipState } from './desktop/shellTooltip.svelte'

afterEach(() => {
	document.body.innerHTML = ''
	shellTooltipState.current = null
})

/** An element whose box is `client` wide and whose text needs `scroll`. */
function sized(scroll: number, client = 100) {
	const el = document.createElement('span')
	el.textContent = 'Summary row under each column'
	Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => scroll })
	Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => client })
	document.body.append(el)
	return el
}

describe('fadeTruncate', () => {
	it('fades a line that is cut off, one line, no ellipsis', () => {
		const el = sized(180)
		const stop = fadeTruncate()(el)
		expect(isTruncated(el)).toBe(true)
		expect(el.hasAttribute('data-truncated')).toBe(true)
		expect(el.style.whiteSpace).toBe('nowrap')
		expect(el.style.textOverflow).toBe('clip')
		expect(el.style.maskImage).toContain('linear-gradient(to right')
		;(stop as () => void)()
		expect(el.style.maskImage).toBe('')
	})

	it('leaves a line that fits crisp', () => {
		const el = sized(80)
		fadeTruncate()(el)
		expect(el.hasAttribute('data-truncated')).toBe(false)
		expect(el.style.maskImage).toBe('')
	})
})

describe('shellTooltip truncated', () => {
	it('shows the full text only while the element is cut off', () => {
		const fits = sized(80)
		const cut = sized(180)
		shellTooltip({ text: 'Fits', truncated: true })(fits)
		shellTooltip({ text: 'Summary row under each column', truncated: true })(cut)
		fits.dispatchEvent(new MouseEvent('mousemove'))
		expect(shellTooltipState.current).toBeNull()
		cut.dispatchEvent(new MouseEvent('mousemove'))
		expect(shellTooltipState.current?.tip.text).toBe('Summary row under each column')
	})
})
