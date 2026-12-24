// Getting the desk picture ready: one load per picture, a wait that gives up after its timeout,
// and only the latest wait wins (a stale-request guard). And PaperDesk takes new effects
// settings without a new WebGL context.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { PaperDesk } from './index'
import { paperReady, preloadPaper, resetPaperPreloads } from './preload'
import { resetPaperMotionSupport } from './paper-motion'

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
	static finish(src: string) {
		for (const img of FakeImage.made.filter((i) => i.src === src)) {
			img.complete = true
			img.naturalWidth = 400
			img.naturalHeight = 300
			img.onload?.()
		}
	}
}

const bg = (id: string) => ({ id, label: id, group: 'Test', src: `https://example.com/${id}.jpg`, thumb: '' })

beforeEach(() => {
	FakeImage.made = []
	resetPaperPreloads()
	vi.stubGlobal('Image', FakeImage)
})
afterEach(() => {
	cleanup()
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('preloadPaper', () => {
	it('loads each picture once, and nothing for none', async () => {
		const a = preloadPaper(bg('a'))
		preloadPaper('https://example.com/a.jpg')
		expect(FakeImage.made).toHaveLength(1)
		expect(await preloadPaper(null)).toBeNull()
		FakeImage.finish('https://example.com/a.jpg')
		expect(await a).toBe(FakeImage.made[0])
	})
})

describe('paperReady', () => {
	it('resolves once the picture is ready', async () => {
		const ready = paperReady()
		const done = ready(bg('a'))
		FakeImage.finish('https://example.com/a.jpg')
		expect(await done).toBe(true)
	})

	it('gives up waiting after the timeout (1.2s by default)', async () => {
		vi.useFakeTimers()
		const ready = paperReady()
		let result: boolean | undefined
		void ready(bg('slow')).then((r) => (result = r))
		await vi.advanceTimersByTimeAsync(1199)
		expect(result).toBeUndefined()
		await vi.advanceTimersByTimeAsync(1)
		expect(result).toBe(true)
	})

	it('a newer request, or cancel, makes an older one resolve false', async () => {
		const ready = paperReady({ timeout: 50 })
		const first = ready(bg('a'))
		const second = ready(bg('b'))
		FakeImage.finish('https://example.com/a.jpg')
		FakeImage.finish('https://example.com/b.jpg')
		expect(await first).toBe(false)
		expect(await second).toBe(true)
		const third = ready(bg('a'))
		ready.cancel()
		expect(await third).toBe(false)
	})
})

describe('PaperDesk motionSettings', () => {
	it('passes new settings to the running painting, without a new WebGL context', async () => {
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
		const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never)
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0)
		resetPaperMotionSupport()
		const { rerender } = render(PaperDesk, { image: bg('a'), motionSettings: { intensity: 0.2 } })
		FakeImage.finish('https://example.com/a.jpg')
		await new Promise((r) => setTimeout(r, 0))
		await tick()
		const contexts = context.mock.calls.length
		const programs = calls.filter((c) => c === 'createProgram').length
		expect(programs).toBe(1)
		await rerender({ motionSettings: { intensity: 0.9, vignette: 0.3 } })
		await tick()
		expect(calls.filter((c) => c === 'createProgram').length).toBe(1)
		expect(context.mock.calls.length).toBe(contexts)
		expect(calls).not.toContain('deleteProgram')
	})
})
