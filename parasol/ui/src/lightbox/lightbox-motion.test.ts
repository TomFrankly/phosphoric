// Under reduced motion the lightbox crossfades in and out over its opacity transition
// instead of cutting (it skips the zoom from the picture). setMotion's attribute counts as much
// as the OS setting; an open during that fade-out isn't hidden by it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMediaLightbox, transitionMs } from './lightbox'
import { setMotion } from '../motion/reduced'

class FakeImage {
	naturalWidth = 400
	naturalHeight = 300
	decoding = ''
	referrerPolicy = ''
	onload: (() => void) | null = null
	onerror: (() => void) | null = null
	set src(_: string) {
		queueMicrotask(() => this.onload?.())
	}
}

const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
	vi.stubGlobal('Image', FakeImage)
	vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false }) as MediaQueryList)
	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => setTimeout(() => cb(0), 0) as unknown as number)
})
afterEach(() => {
	setMotion('full')
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
	document.body.innerHTML = ''
})

/** A lightbox whose root has the stylesheet's reduced transition (jsdom loads no CSS). */
function box() {
	const host = document.body.appendChild(document.createElement('div'))
	const lb = createMediaLightbox(document, host)
	const root = host.querySelector<HTMLElement>('.media-lightbox')!
	root.style.transitionProperty = 'opacity'
	root.style.transitionDuration = '0.12s' // jsdom doesn't expand the shorthand
	return { lb, root }
}

describe('transitionMs', () => {
	it('reads the longest of a duration list in seconds or ms', () => {
		expect(transitionMs('0.12s')).toBe(120)
		expect(transitionMs('0s, 220ms')).toBe(220)
		expect(transitionMs('')).toBe(0)
		expect(transitionMs(undefined)).toBe(0)
	})
})

describe('lightbox under reduced motion', () => {
	it('fades in: starts faded and drops is-opening on the next frame', async () => {
		setMotion('reduced')
		const { lb, root } = box()
		const added: boolean[] = []
		const observer = new MutationObserver(() => added.push(root.classList.contains('is-opening')))
		observer.observe(root, { attributes: true, attributeFilter: ['class'] })
		lb.open({ src: 'a.png' })
		await flush()
		await flush()
		observer.disconnect()
		expect(root.hidden).toBe(false)
		expect(added).toContain(true)
		expect(root.classList.contains('is-opening')).toBe(false)
	})

	it('fades out before it hides, instead of cutting', async () => {
		setMotion('reduced')
		const { lb, root } = box()
		lb.open({ src: 'a.png' })
		await flush()
		await flush()
		vi.useFakeTimers()
		lb.close()
		expect(root.classList.contains('is-closing')).toBe(true)
		expect(root.hidden).toBe(false)
		vi.advanceTimersByTime(150)
		expect(root.hidden).toBe(true)
	})

	it('an open during the fade-out stays open', async () => {
		setMotion('reduced')
		const { lb, root } = box()
		lb.open({ src: 'a.png' })
		await flush()
		await flush()
		lb.close()
		lb.open({ src: 'b.png' })
		await flush()
		await new Promise((r) => setTimeout(r, 200))
		expect(root.hidden).toBe(false)
		expect(root.classList.contains('is-closing')).toBe(false)
	})

	it('still closes at once with no transition (the older animations-disabled class)', async () => {
		const { lb, root } = box()
		root.style.transitionDuration = '0s'
		document.body.classList.add('animations-disabled')
		lb.open({ src: 'a.png' })
		await flush()
		await flush()
		lb.close()
		expect(root.hidden).toBe(true)
		document.body.classList.remove('animations-disabled')
	})
})

describe('lightbox close', () => {
	it('gives focus back to the opener without scrolling it into view', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
		const opener = document.body.appendChild(document.createElement('div'))
		opener.tabIndex = 0
		opener.focus()
		const focus = vi.spyOn(opener, 'focus')
		const { lb } = box()
		lb.open({ src: 'a.png' })
		await vi.advanceTimersByTimeAsync(10)
		lb.close()
		await vi.advanceTimersByTimeAsync(1000)
		expect(focus).toHaveBeenCalledWith({ preventScroll: true })
		expect(document.activeElement).toBe(opener)
	})
})
