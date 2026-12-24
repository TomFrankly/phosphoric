// Touches that start before the code for them is in (touch-later.ts): kept, then played back in order.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { touchLater, whenTouched } from './touch-later'

const send = (el: HTMLElement, type: string) => {
	const event = new Event(type, { cancelable: true })
	el.dispatchEvent(event)
	return event
}
const settle = () => new Promise((done) => setTimeout(done))
afterEach(() => vi.restoreAllMocks())

describe('touchLater', () => {
	it('keeps a touch until the code is in, then plays it back in order and passes the rest on', async () => {
		const el = document.createElement('div')
		const heard: Event[] = []
		let arrive!: (hear: (e: Event) => void) => void
		const hears = vi.fn(() => new Promise<(e: Event) => void>((done) => (arrive = done)))
		touchLater(el, hears, (e) => e.type === 'touchmove')
		send(el, 'touchmove')
		expect(hears, 'nothing loads before a touch').not.toHaveBeenCalled()
		const sent = [send(el, 'touchstart'), send(el, 'touchmove'), send(el, 'touchend')]
		expect(sent.map((e) => e.defaultPrevented)).toEqual([false, true, false])
		expect(heard).toEqual([])
		arrive((e) => heard.push(e))
		await settle()
		expect(heard).toEqual(sent)
		sent.push(send(el, 'touchstart'))
		expect(heard).toEqual(sent)
		expect(hears).toHaveBeenCalledTimes(1)
	})

	it('asks again at the next touch when the code didn’t load', async () => {
		const said = vi.spyOn(console, 'error').mockImplementation(() => {})
		const el = document.createElement('div')
		const hear = vi.fn()
		const hears = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(hear)
		touchLater(el, hears, () => false)
		send(el, 'touchstart')
		await settle()
		expect(said).toHaveBeenCalledTimes(1)
		send(el, 'touchstart')
		await settle()
		expect(hear).toHaveBeenCalledTimes(1)
	})

	it('plays nothing back to an element that has gone', async () => {
		const el = document.createElement('div')
		const hear = vi.fn()
		const off = touchLater(el, async () => hear, () => false)
		send(el, 'touchstart')
		off()
		await settle()
		expect(hear).not.toHaveBeenCalled()
	})
})

describe('whenTouched', () => {
	afterEach(() => vi.unstubAllGlobals())
	const pointer = (coarse: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query.includes('coarse') }))

	it('fetches on its own once the page is idle under a finger, and with a mouse only when asked', async () => {
		pointer(false)
		const mouse = vi.fn(async () => 1)
		const ask = whenTouched(mouse)
		pointer(true)
		const touch = vi.fn(async () => 1)
		whenTouched(touch)
		await vi.waitFor(() => expect(touch).toHaveBeenCalledTimes(1))
		expect(mouse).not.toHaveBeenCalled()
		await Promise.all([ask(), ask()])
		expect(mouse).toHaveBeenCalledTimes(1)
	})
})
