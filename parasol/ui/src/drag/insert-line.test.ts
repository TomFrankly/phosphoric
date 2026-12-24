import { afterEach, describe, expect, it, vi } from 'vitest'
import { INSERT_HIT_PX, insertLine, nearestEdge } from './insert-line'

afterEach(() => {
	document.body.innerHTML = ''
})

describe('nearestEdge', () => {
	it('is the nearest edge within the hit band, else -1', () => {
		expect(INSERT_HIT_PX).toBe(14)
		expect(nearestEdge(100, [40, 95, 110])).toBe(1)
		expect(nearestEdge(100, [40, 114])).toBe(-1)
		expect(nearestEdge(100, [87, 113])).toBe(0)
		expect(nearestEdge(100, [])).toBe(-1)
	})
})

describe('insertLine', () => {
	it('is a hidden line with a + that shows where it is told and calls back on a click', () => {
		const onclick = vi.fn()
		const line = insertLine(document.body, { label: 'Add below', onclick, fixed: true, testid: 'plus' })
		expect(line.shown).toBe(false)
		expect(line.el.style.position).toBe('fixed')
		expect(line.button.getAttribute('aria-label')).toBe('Add below')
		expect(line.button.dataset.testid).toBe('plus')
		expect(line.button.tabIndex).toBe(-1)
		line.show({ x: 10.4, y: 20.6, width: 300 })
		expect(line.shown).toBe(true)
		expect([line.el.style.left, line.el.style.top, line.el.style.width]).toEqual(['10px', '21px', '300px'])
		line.button.click()
		expect(onclick).toHaveBeenCalledOnce()
		line.hide()
		expect(line.shown).toBe(false)
		line.remove()
		expect(document.body.contains(line.el)).toBe(false)
	})
})
