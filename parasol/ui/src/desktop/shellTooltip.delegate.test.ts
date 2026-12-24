/** shellTooltip listens once per document, not per tipped element (kit-mount.mjs: 8 listeners a Button before). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { shellTooltip, shellTooltipState, hideShellTooltip } from './shellTooltip.svelte'
import { resetTooltipWindow } from '../components/tooltip/tooltip-rules.svelte'

afterEach(() => {
	hideShellTooltip()
	resetTooltipWindow()
	document.body.innerHTML = ''
	vi.restoreAllMocks()
})

describe('shellTooltip listeners', () => {
	it('adds no listener to the elements it gives a tip, however many', () => {
		const add = vi.spyOn(HTMLElement.prototype, 'addEventListener')
		const detach: (() => void)[] = []
		for (let i = 0; i < 200; i++) {
			const b = document.createElement('button')
			document.body.append(b)
			detach.push(shellTooltip(`Tip ${i}`)(b) as () => void)
		}
		expect(add).not.toHaveBeenCalled()
		for (const d of detach) d()
	})

	it('a move over an element inside another tipped one shows the outer tip, as listeners on each did (inner first)', () => {
		const outer = document.createElement('div')
		const inner = document.createElement('button')
		outer.append(inner)
		document.body.append(outer)
		const a = shellTooltip('Outer')(outer) as () => void
		const b = shellTooltip('Inner')(inner) as () => void
		inner.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
		expect(shellTooltipState.current?.tip.text).toBe('Outer')
		// Leaving the inner one alone (still over the outer) hides only the inner's.
		inner.dispatchEvent(new MouseEvent('mouseleave'))
		expect(shellTooltipState.current?.tip.text).toBe('Outer')
		outer.dispatchEvent(new MouseEvent('mouseleave'))
		expect(shellTooltipState.current).toBeNull()
		a()
		b()
	})

	it('a press anywhere inside a tipped element hides its tip, and a detached element is forgotten', () => {
		const el = document.createElement('div')
		const child = document.createElement('span')
		el.append(child)
		document.body.append(el)
		const detach = shellTooltip('Reload')(el) as () => void
		child.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
		expect(shellTooltipState.current?.anchor).toBe(el)
		child.dispatchEvent(new Event('pointerdown', { bubbles: true }))
		expect(shellTooltipState.current).toBeNull()
		detach()
		el.dispatchEvent(new MouseEvent('mouseleave'))
		child.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
		expect(shellTooltipState.current).toBeNull()
	})
})
