// PaperDesk: the colour shows at once, a picture only once it has loaded (Image is faked here),
// a new picture goes into the other layer and they swap (the crossfade), and the breathing canvas
// is drawn only with motion on and WebGL to draw it (jsdom has none, so it's faked where needed).
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { PaperDesk, type PaperBackground } from './index'
import { resetPaperMotionSupport } from './paper-motion'
import { decodedPaper, resetPaperPreloads } from './preload'

/** An Image whose load the test finishes with `FakeImage.finish(src)`. */
class FakeImage {
	static made: FakeImage[] = []
	onload: (() => void) | null = null
	onerror: (() => void) | null = null
	decoding = ''
	complete = false
	naturalWidth = 0
	naturalHeight = 0
	#src = ''
	get src() {
		return this.#src
	}
	set src(v: string) {
		this.#src = v
		FakeImage.made.push(this)
	}
	addEventListener() {}
	static async finish(src: string, ok = true) {
		for (const img of FakeImage.made.filter((i) => i.src === src)) {
			img.complete = true
			img.naturalWidth = ok ? 400 : 0
			img.naturalHeight = ok ? 300 : 0
			if (ok) img.onload?.()
			else img.onerror?.()
		}
		await new Promise((r) => setTimeout(r, 0))
		await tick()
	}
}

/** Enough of a WebGL context for the overlay to start: every call succeeds. */
function fakeGL() {
	const calls: string[] = []
	const gl = new Proxy({} as Record<string, unknown>, {
		get(_, key): unknown {
			if (typeof key !== 'string') return undefined
			if (/^[A-Z0-9_]+$/.test(key)) return 1
			if (key === 'getExtension') return (): null => null
			if (key === 'getAttribLocation') return () => 0
			if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true
			return () => {
				calls.push(key)
				return {}
			}
		},
	})
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never)
	return calls
}

const pic = (id: string): PaperBackground => ({ id, label: id, group: 'Test', src: `https://example.com/${id}.jpg`, thumb: `https://example.com/${id}-t.jpg` })

let frames: FrameRequestCallback[] = []
beforeEach(() => {
	FakeImage.made = []
	frames = []
	resetPaperPreloads()
	vi.stubGlobal('Image', FakeImage)
	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb))
	vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
	resetPaperMotionSupport()
})
afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

const desk = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-parasol-paper-desk]')!
const layers = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.parasol-paper-desk-layer')]
const activeLayer = (c: HTMLElement) => layers(c).find((l) => l.dataset.active === 'true')

describe('PaperDesk', () => {
	it('shows its color, behind the page and out of the way', () => {
		const { container } = render(PaperDesk, { color: '#a8bcd4', motion: false })
		const el = desk(container)
		expect(el.style.getPropertyValue('--parasol-paper-desk-color')).toBe('#a8bcd4')
		expect(el).toHaveAttribute('aria-hidden', 'true')
		expect(activeLayer(container)).toBeUndefined()
	})

	it('defaults to Warm gray', () => {
		const { container } = render(PaperDesk, { motion: false })
		expect(desk(container).style.getPropertyValue('--parasol-paper-desk-color')).toBe('#d4d0cc')
	})

	it('shows a picture only once it has loaded', async () => {
		const { container } = render(PaperDesk, { image: pic('a'), motion: false })
		await tick()
		expect(activeLayer(container)).toBeUndefined()
		await FakeImage.finish('https://example.com/a.jpg')
		const layer = activeLayer(container)!
		expect(layer.style.backgroundImage).toContain('https://example.com/a.jpg')
	})

	it('keeps the color when the picture fails to load', async () => {
		const { container } = render(PaperDesk, { image: pic('broken'), motion: false })
		await FakeImage.finish('https://example.com/broken.jpg', false)
		expect(activeLayer(container)).toBeUndefined()
	})

	it('crossfades: the next picture loads into the other layer, then they swap', async () => {
		const { container, rerender } = render(PaperDesk, { image: pic('a'), motion: false })
		await FakeImage.finish('https://example.com/a.jpg')
		const first = activeLayer(container)!
		await rerender({ image: pic('b') })
		expect(activeLayer(container)).toBe(first) // still a, until b has loaded
		await FakeImage.finish('https://example.com/b.jpg')
		const second = activeLayer(container)!
		expect(second).not.toBe(first)
		expect(second.style.backgroundImage).toContain('b.jpg')
		expect(first.dataset.active).toBe('false')
		expect(first.style.backgroundImage).toContain('a.jpg') // fading out, not cleared
	})

	it('keeps only the last few pictures loaded: an older picture picked again loads again', async () => {
		const { rerender } = render(PaperDesk, { image: pic('a'), motion: false })
		await FakeImage.finish('https://example.com/a.jpg')
		for (const id of ['b', 'c', 'd']) {
			await rerender({ image: pic(id) })
			await FakeImage.finish(`https://example.com/${id}.jpg`)
		}
		const loadsOf = (id: string) => FakeImage.made.filter((i) => i.src === `https://example.com/${id}.jpg`).length
		// b is still one of the pair: picking it again uses what's loaded.
		await rerender({ image: pic('b') })
		await FakeImage.finish('https://example.com/b.jpg')
		expect(loadsOf('b')).toBe(1)
		// a was let go.
		await rerender({ image: pic('a') })
		expect(loadsOf('a')).toBe(2)
	})

	it('a desk made with its picture already decoded shows it at once, without a fade (another page opened in its place)', async () => {
		const first = render(PaperDesk, { image: pic('a'), motion: false })
		await FakeImage.finish('https://example.com/a.jpg')
		expect(decodedPaper('https://example.com/a.jpg')).not.toBeNull()
		expect(desk(first.container)).not.toHaveAttribute('data-instant')
		first.unmount()
		// The next page's desk: its picture shows as it's made, before any load or tick.
		const { container, rerender } = render(PaperDesk, { image: pic('a'), motion: false })
		expect(activeLayer(container)?.style.backgroundImage).toContain('a.jpg')
		expect(desk(container)).toHaveAttribute('data-instant')
		expect(FakeImage.made.filter((i) => i.src.endsWith('a.jpg'))).toHaveLength(1)
		// Another picture after that crossfades as before.
		await rerender({ image: pic('b') })
		await FakeImage.finish('https://example.com/b.jpg')
		expect(desk(container)).not.toHaveAttribute('data-instant')
		expect(activeLayer(container)?.style.backgroundImage).toContain('b.jpg')
	})

	it('fades the picture out when the image goes back to null', async () => {
		const { container, rerender } = render(PaperDesk, { image: pic('a'), motion: false })
		await FakeImage.finish('https://example.com/a.jpg')
		await rerender({ image: null })
		expect(activeLayer(container)).toBeUndefined()
	})

	it('draws no canvas with motion off', async () => {
		fakeGL()
		const { container } = render(PaperDesk, { image: pic('a'), motion: false })
		await FakeImage.finish('https://example.com/a.jpg')
		expect(container.querySelector('canvas')).toBeNull()
	})

	it('falls back to the plain picture without WebGL', async () => {
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
		const { container } = render(PaperDesk, { image: pic('a') })
		await FakeImage.finish('https://example.com/a.jpg')
		expect(container.querySelector('canvas')).toBeNull()
		expect(activeLayer(container)?.style.backgroundImage).toContain('a.jpg')
	})

	it('draws the breathing painting over the picture with WebGL, and lets go of it on unmount', async () => {
		const calls = fakeGL()
		const { container, unmount } = render(PaperDesk, { image: pic('a') })
		await FakeImage.finish('https://example.com/a.jpg')
		const canvas = container.querySelector('canvas')!
		expect(canvas).not.toBeNull()
		expect(canvas.dataset.ready).toBe('false')
		frames.shift()!(16)
		await tick()
		expect(calls).toContain('drawArrays')
		expect(canvas.dataset.ready).toBe('true')
		unmount()
		expect(calls).toContain('deleteProgram')
	})
})
