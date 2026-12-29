/**
 * The monitor: a canvas with the glass and the case, a chin with its controls, and the frame the editor
 * runs in. The frame is over the glass but can't be seen: the browser still sends it every key, click,
 * drag and composition, and its painter's picture is what the tube shows.
 *
 * The glass bends the picture, so what is drawn under the pointer isn't what is there in the frame. The
 * frame moves with the pointer by just that difference, so the browser's own hit testing, selection and
 * cursors land on what is seen, and nothing in the editor has to know.
 */
import './tube.css'
import { type Monitor, SCREEN_ID, type Surface } from '../surface'
import { inked, measure, type Plan, print } from './case'
import { Clicks } from './clicks'
import { controls } from './controls'
import { bow, bulge, pictureSize } from './geometry'
import { Tube } from './gl'
import { loadKnobs, type Phosphor, saveKnobs, SCENES } from './knobs'

/** `fade` is how many milliseconds light lasts, until it is a third as bright, with Trail all the way up. */
const COATINGS: Record<Phosphor, { color: number[]; fade: number }> = {
	amber: { color: [1, 0.62, 0.13], fade: 150 },
	green: { color: [0.26, 1, 0.42], fade: 190 },
	blue: { color: [0.2, 0.62, 1], fade: 90 },
	white: { color: [0.86, 0.94, 1], fade: 90 },
	color: { color: [1, 1, 1], fade: 50 },
}

/** While the page scrolls, old lines would smear over new ones, so their light goes this much sooner. */
const SCROLLING = 0.12

/** Warming up: a bright line that opens into the picture. Going off: the same, backwards and quicker. */
const WARM = 900
const COOL = 380
const ease = (t: number) => 1 - (1 - t) ** 3
const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))

export function start(script: string) {
	const knobs = loadKnobs()
	const still = window.matchMedia('(prefers-reduced-motion: reduce)')
	const canvas = document.createElement('canvas')
	canvas.className = 'tube'
	canvas.setAttribute('aria-hidden', 'true')
	const frame = document.createElement('iframe')
	frame.id = SCREEN_ID
	frame.title = 'Phosphoric'
	document.body.append(canvas, frame)

	let tube: Tube | null = null
	try {
		tube = new Tube(canvas)
		document.body.classList.add('drawn')
	} catch (e) {
		// Without WebGL2 the editor is still an editor: show the frame itself.
		console.warn('The CRT can’t be drawn, so the screen shows as it is.', e)
		document.body.classList.add('flat')
	}

	let surface: Surface | null = null
	let glass = { x: 0, y: 0, w: 1, h: 1 }
	let picture = { w: 1, h: 1 }
	let dpr = 1
	let on = true
	let plan: Plan
	const plot = () => (plan = measure(panel.element, knobs, on))
	const ink = () => tube?.ink(print(panel.element, dpr))
	/** When the tube was last switched. The first warm-up starts with the first picture. */
	let switched = Infinity

	function layout() {
		const w = window.innerWidth
		const h = window.innerHeight
		dpr = Math.min(window.devicePixelRatio || 1, 2)
		canvas.width = Math.round(w * dpr)
		canvas.height = Math.round(h * dpr)
		const small = w < 640
		const chin = h < 380 ? 0 : small ? 62 : 84
		document.body.classList.toggle('chinless', !chin)
		document.body.style.setProperty('--chin', `${chin}px`)
		const side = small ? 30 : 46
		glass = { x: side, y: side, w: Math.max(80, w - side * 2), h: Math.max(80, h - side - (chin ? chin + side * 0.62 : side)) }
		size()
		plot()
		ink()
	}
	function size() {
		picture = pictureSize(glass, tube ? knobs.curve : 0)
		Object.assign(frame.style, { left: `${glass.x + (glass.w - picture.w) / 2}px`, top: `${glass.y + (glass.h - picture.h) / 2}px`, width: `${picture.w}px`, height: `${picture.h}px` })
	}

	let moved = { x: 0, y: 0 }
	/** Lines the frame up with what is drawn at a point of the window. */
	function line(x: number, y: number) {
		if (!tube) return
		const p = { x: ((x - glass.x) / glass.w) * 2 - 1, y: ((y - glass.y) / glass.h) * 2 - 1 }
		const out = Math.abs(p.x) > 1.04 || Math.abs(p.y) > 1.04
		const q = out ? p : bulge(p, knobs.curve)
		const home = { x: glass.x + glass.w / 2, y: glass.y + glass.h / 2 }
		moved = out ? { x: 0, y: 0 } : { x: x - home.x - (q.x * picture.w) / 2, y: y - home.y - (q.y * picture.h) / 2 }
		frame.style.transform = `translate(${moved.x}px, ${moved.y}px)`
	}
	const outside = (e: PointerEvent) => line(e.clientX, e.clientY)
	const inside = (e: PointerEvent) => {
		// The frame's own place, before it moves again, turns the event's point into the window's.
		line(e.clientX + glass.x + (glass.w - picture.w) / 2 + moved.x, e.clientY + glass.y + (glass.h - picture.h) / 2 + moved.y)
	}
	window.addEventListener('pointermove', outside)
	// A press on the case leaves the keyboard with the page.
	canvas.addEventListener('mousedown', (e) => e.preventDefault())

	const clicks = new Clicks()
	const power = () => {
		on = !on
		switched = performance.now()
		clicks.power(on, knobs.clicks)
		panel.power(on)
		plot()
		frame.inert = !on
		for (const turned of watching) turned()
		if (on) surface?.focus()
	}
	const watching = new Set<() => void>()
	const change = () => {
		saveKnobs(knobs)
		frame.contentDocument!.documentElement.dataset.phosphor = knobs.phosphor
		size()
		panel.show()
		plot()
		for (const turned of watching) turned()
	}
	const monitor: Monitor = {
		attach(s) {
			surface = s
			const inner = frame.contentWindow!
			for (const kind of ['pointermove', 'pointerdown'] as const) inner.addEventListener(kind, inside, { capture: true, passive: true })
			switched = performance.now()
		},
		knobs,
		get on() {
			return on
		},
		set(part) {
			Object.assign(knobs, part)
			change()
		},
		watch(turned) {
			watching.add(turned)
			return () => watching.delete(turned)
		},
		power,
	}
	window.phosphoric = monitor
	const panel = controls(knobs, { change, power, pressed: () => on && clicks.button(knobs.clicks), done: () => surface?.focus() })
	document.body.append(panel.element)
	panel.element.addEventListener('pointerenter', () => void clicks.load(), { once: true })

	/** The picture's opening across and down, and how much it flashes. */
	function raster(now: number): number[] {
		if (still.matches) return on ? [1, 1, 0] : [0, 0, 0]
		if (on) {
			const t = part(now, switched, switched + WARM)
			return [ease(part(t, 0.05, 0.3)), Math.max(0.004, ease(part(t, 0.28, 0.75))) * (t > 0.02 ? 1 : 0), 0.9 * part(t, 0.05, 0.2) * (1 - ease(part(t, 0.25, 1)))]
		}
		const t = part(now, switched, switched + COOL)
		return [1 - ease(part(t, 0.45, 1)), Math.max(0.004, 1 - ease(part(t, 0, 0.5))), 0.8 * part(t, 0, 0.4) * (1 - part(t, 0.6, 1))]
	}

	let last = 0
	let busy = 0
	function loop(now: number) {
		requestAnimationFrame(loop)
		if (!surface) return
		const fresh = tube && surface.frame(now, dpr)
		if (!tube) return
		if (fresh) {
			tube.upload(surface.canvas)
			busy = now
		}
		// With nothing new on the screen, noise and flicker don't need every frame.
		if (now - busy > 400 && now - switched > WARM && now - last < 40) return
		const gone = Math.min(100, now - last)
		last = now
		const { color, fade } = COATINGS[knobs.phosphor]
		const lasts = fade * knobs.trail * (now - surface.scrolled < 150 ? SCROLLING : 1)
		const { side, swell } = bow(knobs.curve)
		tube.draw({
			dpr,
			glass: [glass.x, glass.y, glass.w, glass.h],
			picture,
			bow: [side, swell],
			phosphor: color,
			color: knobs.phosphor === 'color',
			bright: 0.35 + knobs.bright * 1.1,
			bloom: knobs.glow * 1.7,
			room: knobs.room * 1.4,
			mirror: knobs.mirror * 1.4,
			lines: knobs.lines,
			time: (now / 1000) % 1000,
			motion: still.matches ? 0 : 1,
			faults: [knobs.snow, knobs.jitter, knobs.flicker, knobs.roll],
			lit: knobs.lit,
			scene: SCENES.indexOf(knobs.scene),
			raster: raster(now),
			plan,
			keep: lasts > 1 ? Math.exp(-gone / lasts) : 0,
		})
	}

	canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
	canvas.addEventListener('webglcontextrestored', () => {
		tube?.restore()
		ink()
		if (surface) tube?.upload(surface.canvas)
	})
	window.addEventListener('resize', layout)
	layout()
	// The badge and the labels change size when their fonts come.
	void inked().finally(layout)

	// The frame's document is written, not fetched, so it needs no address and has this page's origin and policy.
	const doc = frame.contentDocument!
	doc.open()
	doc.write(`<!doctype html><html lang="en" class="dark" data-phosphor="${knobs.phosphor}"><head><meta charset="utf-8"><title>Phosphoric</title><script type="module" src="${script}"></${'script'}></head><body></body></html>`)
	doc.close()
	requestAnimationFrame(loop)
}
