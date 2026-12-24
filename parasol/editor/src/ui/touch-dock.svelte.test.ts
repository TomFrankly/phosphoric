// The format bar's visible area is read on first use, not as the bar mounts: reading
// the visual viewport then forces the first layout of a long page early.
import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { setKeyboardInset } from '@parasolui/ui/viewport'
import { dockAboveKeyboard, visibleArea } from './touch-dock.svelte'

const original = Object.getOwnPropertyDescriptor(window, 'visualViewport')
afterEach(() => {
	setKeyboardInset(0)
	if (original) Object.defineProperty(window, 'visualViewport', original)
	else delete (window as { visualViewport?: unknown }).visualViewport
})

describe('visibleArea', () => {
	it('reads the visual viewport only when asked, and follows it after that', () => {
		let reads = 0
		const vv = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 400, height: 800 })
		for (const key of ['width', 'height'] as const) {
			let v = vv[key]
			Object.defineProperty(vv, key, {
				get: () => (reads++, v),
				set: (n: number) => (v = n),
			})
		}
		Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
		let area: ReturnType<typeof visibleArea> | undefined
		const stop = $effect.root(() => {
			area = visibleArea()
		})
		flushSync()
		expect(reads).toBe(0)
		expect(area!.current.height).toBe(800)
		expect(reads).toBeGreaterThan(0)
		vv.height = 500
		vv.dispatchEvent(new Event('resize'))
		expect(area!.current.height).toBe(500)
		stop()
	})

	it('follows the window only while `active` says so, and starts when it turns on', () => {
		const vv = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 400, height: 800 })
		const added: string[] = []
		const add = vv.addEventListener.bind(vv)
		vv.addEventListener = (type: string, ...rest: [EventListenerOrEventListenerObject | null, (boolean | AddEventListenerOptions)?]) => (added.push(type), add(type, ...rest))
		Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
		let docked = $state(false)
		const stop = $effect.root(() => {
			visibleArea(() => docked)
		})
		flushSync()
		expect(added).toEqual([])
		docked = true
		flushSync()
		expect(added).toEqual(['resize', 'scroll'])
		stop()
	})

	it('ends above a keyboard a native shell reports, where the visual viewport keeps the window’s height', () => {
		const vv = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 400, height: innerHeight })
		Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
		let area: ReturnType<typeof visibleArea> | undefined
		const stop = $effect.root(() => {
			area = visibleArea()
		})
		flushSync()
		expect(area!.current.height).toBe(innerHeight)
		setKeyboardInset(300)
		expect(area!.current.height).toBe(innerHeight - 300)
		// A bar 44px tall docks on the keyboard's top edge.
		expect(dockAboveKeyboard(area!.current, 400, 44).top).toBe(innerHeight - 300 - 44 - 8)
		setKeyboardInset(0)
		expect(area!.current.height).toBe(innerHeight)
		stop()
	})

	it('ends above a keyboard the VirtualKeyboard API lays over the page', () => {
		const vv = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 400, height: innerHeight })
		Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
		const keyboard = Object.assign(new EventTarget(), { overlaysContent: true, boundingRect: new DOMRect(0, 0, 0, 0) })
		Object.defineProperty(navigator, 'virtualKeyboard', { configurable: true, value: keyboard })
		let area: ReturnType<typeof visibleArea> | undefined
		const stop = $effect.root(() => {
			area = visibleArea()
		})
		flushSync()
		expect(area!.current.height).toBe(innerHeight)
		keyboard.boundingRect = new DOMRect(0, innerHeight - 280, 400, 280)
		keyboard.dispatchEvent(new Event('geometrychange'))
		expect(area!.current.height).toBe(innerHeight - 280)
		stop()
		delete (navigator as { virtualKeyboard?: unknown }).virtualKeyboard
	})

	it('takes nothing off where the visual viewport already shrank for the keyboard', () => {
		const vv = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 400, height: innerHeight - 300 })
		Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
		let area: ReturnType<typeof visibleArea> | undefined
		const stop = $effect.root(() => {
			area = visibleArea()
		})
		flushSync()
		setKeyboardInset(300)
		expect(area!.current.height).toBe(innerHeight - 300)
		stop()
	})
})
