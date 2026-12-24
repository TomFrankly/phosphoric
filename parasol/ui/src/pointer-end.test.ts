import { describe, expect, it, vi } from 'vitest'
import { isReleased, watchPointerEnd } from './pointer-end'

function pointer(type: string, buttons?: number) {
	return Object.assign(new Event(type), { buttons })
}

describe('watchPointerEnd', () => {
	it.each(['pointerup', 'pointercancel', 'lostpointercapture'])(
		'ends the drag on %s anywhere in the window',
		(type) => {
			const win = new EventTarget()
			const onEnd = vi.fn()
			watchPointerEnd(win, onEnd)
			win.dispatchEvent(pointer(type))
			expect(onEnd).toHaveBeenCalledTimes(1)
		},
	)

	it('ends the drag when the pointer comes back with no button held (no mouseup heard)', () => {
		const win = new EventTarget()
		const onEnd = vi.fn()
		watchPointerEnd(win, onEnd)
		win.dispatchEvent(pointer('pointermove', 1))
		expect(onEnd).not.toHaveBeenCalled()
		win.dispatchEvent(pointer('pointermove', 0))
		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it("ends on the window's own blur, not a control's", () => {
		const win = new EventTarget()
		const control = new EventTarget()
		const onEnd = vi.fn()
		watchPointerEnd(win, onEnd)
		// A control's blur reaches the window's listener with the control as its target.
		const blur = new Event('blur')
		Object.defineProperty(blur, 'target', { value: control })
		win.dispatchEvent(blur)
		expect(onEnd).not.toHaveBeenCalled()
		// The window's own blur (its target is the window).
		win.dispatchEvent(new Event('blur'))
		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('ends once, and stops listening', () => {
		const win = new EventTarget()
		const onEnd = vi.fn()
		const remove = vi.spyOn(win, 'removeEventListener')
		watchPointerEnd(win, onEnd)
		win.dispatchEvent(pointer('pointerup'))
		win.dispatchEvent(pointer('pointerup'))
		win.dispatchEvent(pointer('pointermove', 0))
		expect(onEnd).toHaveBeenCalledTimes(1)
		expect(remove).toHaveBeenCalled()
	})

	it('stop() cancels it', () => {
		const win = new EventTarget()
		const onEnd = vi.fn()
		const stop = watchPointerEnd(win, onEnd)
		stop()
		win.dispatchEvent(pointer('pointerup'))
		expect(onEnd).not.toHaveBeenCalled()
	})

	it('reads a move with no buttons as released', () => {
		expect(isReleased({ buttons: 0 })).toBe(true)
		expect(isReleased({ buttons: 1 })).toBe(false)
		expect(isReleased({})).toBe(false)
	})
})
