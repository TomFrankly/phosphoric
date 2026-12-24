// The breathing painting's maths (cover fit, displacement, settings) and its fallback without WebGL.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { coverScale, createPaperMotion, displacementUv, textureSize, TYPING_FPS, TYPING_PAUSE_MS, paperMotionSettings, paperMotionSupported, resetPaperMotionSupport, PAPER_MOTION_DEFAULTS, type PaperMotionSettings } from './paper-motion'

afterEach(() => {
	vi.restoreAllMocks()
	resetPaperMotionSupport()
})

describe('coverScale, CSS background-size: cover as UV scales', () => {
	it('crops top and bottom when the box is wider than the picture', () => {
		// A 2:1 box over a 4:3 picture: the whole width shows, 2/3 of the height.
		const [x, y] = coverScale(200, 100, 400, 300)
		expect(x).toBe(1)
		expect(y).toBeCloseTo((4 / 3) / 2)
	})

	it('crops the sides when the box is taller than the picture', () => {
		const [x, y] = coverScale(100, 200, 400, 300)
		expect(y).toBe(1)
		expect(x).toBeCloseTo(0.5 / (4 / 3))
	})

	it('shows the whole picture when the shapes match', () => {
		expect(coverScale(800, 600, 400, 300)).toEqual([1, 1])
	})

	it('matches what CSS shows: the visible part times the drawn size is the box', () => {
		// CSS scales the picture by max(boxW/imgW, boxH/imgH); the share seen on each axis is box / drawn.
		for (const [bw, bh, iw, ih] of [[1280, 800, 1920, 1244], [390, 844, 1920, 1542], [1920, 1080, 1920, 1130]]) {
			const s = Math.max(bw / iw, bh / ih)
			const [x, y] = coverScale(bw, bh, iw, ih)
			expect(x).toBeCloseTo(bw / (iw * s), 6)
			expect(y).toBeCloseTo(bh / (ih * s), 6)
		}
	})

	it('survives a zero-size box', () => {
		const [x, y] = coverScale(0, 0, 400, 300)
		expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true)
	})
})

describe('textureSize', () => {
	it('is the size the picture shows at when it covers the box, never bigger than the picture', () => {
		// A 1920×1130 painting behind a 1080×675 canvas (a 1440×900 window at 0.75×): covered by height, at 675/1130.
		expect(textureSize(1080, 675, 1920, 1130)).toEqual([1147, 675])
		// A tall box covers by height.
		expect(textureSize(300, 1000, 1920, 1130)).toEqual([Math.round(1920 * (1000 / 1130)), 1000])
		expect(textureSize(4000, 3000, 1920, 1130)).toEqual([1920, 1130])
	})
})

describe('displacementUv', () => {
	it('is px over the shorter side, ×4', () => {
		expect(displacementUv(3.2, 1600, 800)).toBeCloseTo((3.2 / 800) * 4)
	})
})

describe('paperMotionSettings', () => {
	it('fills defaults and holds numbers to their range', () => {
		expect(paperMotionSettings()).toEqual(PAPER_MOTION_DEFAULTS)
		const s = paperMotionSettings({ intensity: 3, fpsCap: 200, dprScale: 0.1, vignette: Number.NaN })
		expect(s.intensity).toBe(1)
		expect(s.fpsCap).toBe(60)
		expect(s.dprScale).toBe(0.35)
		expect(s.vignette).toBe(PAPER_MOTION_DEFAULTS.vignette)
	})

	it('drops a saved Grain value (the setting is gone)', () => {
		const s = paperMotionSettings({ intensity: 0.4, grain: 0.3 } as Partial<PaperMotionSettings> & { grain: number })
		expect(s.intensity).toBe(0.4)
		expect('grain' in s).toBe(false)
	})

	it('has the tuned defaults', () => {
		expect(PAPER_MOTION_DEFAULTS).toEqual({ intensity: 0.6, speed: 0.55, displacementPx: 3.2, noiseScale: 1.6, vignette: 0.12, fpsCap: 30, dprScale: 0.75, mask: false, maskHue: 198, maskHueWidth: 60 })
	})
	it('keeps Color Range off unless it is turned on, and its hue and range in range', () => {
		expect(paperMotionSettings({ mask: 'yes' as unknown as boolean }).mask).toBe(false)
		expect(paperMotionSettings({ mask: true, maskHue: 400, maskHueWidth: 2 })).toMatchObject({ mask: true, maskHue: 360, maskHueWidth: 10 })
	})
})

describe('without WebGL', () => {
	it('reports no support and starts nothing', () => {
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
		expect(paperMotionSupported()).toBe(false)
		expect(createPaperMotion(document.createElement('canvas'))).toBeNull()
	})
})

describe('the loop', () => {
	const running: { destroy(): void }[] = []
	afterEach(() => running.splice(0).forEach((m) => m.destroy()))

	/** Enough of a WebGL context for the overlay to run; counts the draws. */
	function start(settings = {}) {
		const draws = { n: 0 }
		const uploads: number[] = []
		const gl = new Proxy({} as Record<string, unknown>, {
			get(_, key): unknown {
				if (typeof key !== 'string') return undefined
				if (/^[A-Z0-9_]+$/.test(key)) return 1
				if (key === 'getExtension') return (): null => null
				if (key === 'getAttribLocation') return () => 0
				if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true
				if (key === 'drawArrays') return () => draws.n++
				if (key === 'texImage2D') return (...args: unknown[]) => uploads.push((args.at(-1) as { width: number }).width)
				return () => ({})
			},
		})
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never)
		const frames: FrameRequestCallback[] = []
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb))
		vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => frames.splice(0))
		const canvas = document.createElement('canvas')
		const size = { w: 0, h: 0 }
		Object.defineProperty(canvas, 'clientWidth', { get: () => size.w })
		Object.defineProperty(canvas, 'clientHeight', { get: () => size.h })
		const motion = createPaperMotion(canvas, { settings })!
		running.push(motion)
		motion.setImage({ complete: true, naturalWidth: 400, naturalHeight: 300, width: 400, addEventListener() {} } as unknown as HTMLImageElement)
		const step = (t: number) => frames.shift()?.(t)
		return { motion, canvas, draws, frames, step, uploads, size }
	}

	it('draws no grain: the shader has no grain uniform (it read as a moiré over the painting)', () => {
		const sources: string[] = []
		const uniforms: string[] = []
		const gl = new Proxy({} as Record<string, unknown>, {
			get(_, key): unknown {
				if (typeof key !== 'string') return undefined
				if (/^[A-Z0-9_]+$/.test(key)) return 1
				if (key === 'getExtension') return (): null => null
				if (key === 'getAttribLocation') return () => 0
				if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true
				if (key === 'shaderSource') return (_s: unknown, src: string) => sources.push(src)
				if (key === 'getUniformLocation') return (_p: unknown, name: string) => (uniforms.push(name), {})
				return () => ({})
			},
		})
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never)
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0)
		const motion = createPaperMotion(document.createElement('canvas'))!
		running.push(motion)
		expect(sources.join('\n')).toContain('u_vignette')
		expect(sources.join('\n')).not.toMatch(/grain/i)
		expect(uniforms).toContain('u_vignette')
		expect(uniforms).not.toContain('u_grain')
	})

	it('caps the frame rate by time', () => {
		const { draws, step } = start({ fpsCap: 30 })
		for (const t of [0, 10, 20, 34, 50, 68]) step(t)
		expect(draws.n).toBe(3) // 0, 34, 68
	})

	it('uploads the picture at the size it shows, and again only when the canvas grows past it', () => {
		const { step, uploads, size } = start({ dprScale: 1 })
		size.w = 100
		size.h = 50
		step(0)
		// 100×50 covered by a 400×300 picture: drawn at 0.25, so a 100×75 texture.
		expect(uploads).toEqual([100])
		step(100)
		expect(uploads).toEqual([100])
		size.w = 300
		size.h = 150
		step(200)
		expect(uploads).toEqual([100, 300])
	})

	it('slows to TYPING_FPS while the person types, and goes back to its cap after a pause', () => {
		const { draws, step } = start({ fpsCap: 30 })
		step(0)
		vi.spyOn(performance, 'now').mockReturnValue(0)
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
		draws.n = 0
		// Typing: 30 fps would draw every ~33 ms; at 10 fps only every 100 ms.
		for (let t = 34; t < 1000; t += 34) step(t)
		expect(draws.n).toBeLessThanOrEqual(Math.ceil(1000 / (1000 / TYPING_FPS)))
		// Past TYPING_PAUSE_MS after the last key: full speed again.
		draws.n = 0
		const from = TYPING_PAUSE_MS + 100
		for (let t = from; t < from + 1000; t += 34) step(t)
		expect(draws.n).toBeGreaterThan(25)
	})

	it('pauses while the tab is hidden and goes on when it shows', () => {
		const { frames } = start()
		const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
		document.dispatchEvent(new Event('visibilitychange'))
		expect(frames).toHaveLength(0)
		hidden.mockReturnValue(false)
		document.dispatchEvent(new Event('visibilitychange'))
		expect(frames).toHaveLength(1)
	})

	it('draws one still frame under reduced motion', () => {
		document.documentElement.setAttribute('data-parasol-motion', 'reduced')
		try {
			const { draws, frames, step } = start()
			step(100)
			expect(draws.n).toBe(1)
			expect(frames).toHaveLength(0)
		} finally {
			document.documentElement.removeAttribute('data-parasol-motion')
		}
	})

	it('stops on destroy and on a lost context', () => {
		const a = start()
		a.motion.destroy()
		expect(a.frames).toHaveLength(0)
		const b = start()
		b.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
		expect(b.frames).toHaveLength(0)
		b.canvas.dispatchEvent(new Event('webglcontextrestored'))
		expect(b.frames).toHaveLength(1)
		b.step(0)
		expect(b.draws.n).toBe(1)
		b.motion.destroy()
	})
})
