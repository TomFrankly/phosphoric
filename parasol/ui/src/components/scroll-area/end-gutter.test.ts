// The scrollbar's room on a scroller's end side: all of the room beside the content with
// `scrollbar-gutter: stable`, half of it with `stable both-edges` (the other half is on the start side).
import { describe, expect, it } from 'vitest'
import { endGutter, gutterVariable } from './end-gutter'

/** A scroller 300px wide with 2px borders whose content is `client` px wide. */
function scroller(gutter: string, client: number) {
	const el = document.createElement('div')
	el.style.border = '2px solid'
	el.style.setProperty('scrollbar-gutter', gutter)
	Object.defineProperty(el, 'offsetWidth', { value: 300 })
	Object.defineProperty(el, 'clientWidth', { value: client })
	document.body.append(el)
	return el
}

describe('endGutter', () => {
	it('is all the room beside the content with the gutter on one side', () => {
		expect(endGutter(scroller('stable', 282))).toBe(14)
	})
	it('is half of it with the gutter on both sides', () => {
		expect(endGutter(scroller('stable both-edges', 268))).toBe(14)
	})
	it('is 0 with no scrollbar', () => {
		expect(endGutter(scroller('auto', 296))).toBe(0)
	})
})

describe('gutterVariable', () => {
	it('sets the variable to the scrollbar room on the scroller, or on a target round it, and removes it when detached', () => {
		const el = scroller('stable', 282)
		const detach = gutterVariable()(el)
		expect(el.style.getPropertyValue('--parasol-end-gutter')).toBe('14px')
		detach()
		expect(el.style.getPropertyValue('--parasol-end-gutter')).toBe('')

		const page = document.createElement('div')
		const off = gutterVariable('--page-gutter', page)(scroller('stable', 296))
		expect(page.style.getPropertyValue('--page-gutter')).toBe('0px')
		off()
		expect(page.style.getPropertyValue('--page-gutter')).toBe('')
	})

	it('is the room the gutter would take on a scroller that gave it up before it was measured', () => {
		const el = document.createElement('div')
		el.toggleAttribute('data-gutter-open', true)
		Object.defineProperty(el, 'offsetWidth', { value: 300 })
		Object.defineProperty(el, 'clientWidth', { get: () => (el.style.getPropertyValue('scrollbar-gutter') === 'stable' ? 286 : 300) })
		document.body.append(el)
		const detach = gutterVariable()(el)
		expect(el.style.getPropertyValue('--parasol-end-gutter')).toBe('14px')
		expect(el.style.getPropertyValue('scrollbar-gutter')).toBe('')
		detach()
	})
})
