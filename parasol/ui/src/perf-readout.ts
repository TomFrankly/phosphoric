/**
 * A small on-screen performance readout for dev builds:
 * frames per second and the slowest frame, long tasks and the time they blocked, layout shift and
 * the JS heap, each over the last second, over the whole app. Drag it anywhere; it never takes
 * focus or a click from the page under it (pointer down on it is kept from focusing), and a screen
 * reader skips it. Shown with `?perf` in the address, or by `toggle()` (an app binds ⌥⇧P to it);
 * whether it shows and where it sits are kept in this browser.
 *
 *   const readout = startPerfReadout({ meter })   // meter: a PerfMeter (perf-meter.ts)
 *   readout.toggle()
 */
import { frameLevel, PerfMeter, summarize, type PerfSummary } from './perf-meter'

const KEY = 'parasol:perf-readout'
const UPDATE_MS = 250

export type PerfReadout = {
	readonly shown: boolean
	show(on: boolean): void
	toggle(): void
	/** Takes the readout away for good (and stops a meter it started itself). */
	stop(): void
}

const mb = (bytes: number) => `${Math.round(bytes / 1048576)} MB`

/** The readout's lines for a summary (three lines, fixed width, so the box doesn't jump). */
export function readoutLines(s: PerfSummary): string[] {
	const pad = (v: number | string, n: number) => String(v).padStart(n)
	return [
		`${pad(s.fps, 3)} fps   slowest ${pad(Math.round(s.slowest), 4)} ms`,
		`${pad(s.long, 3)} long  ${pad(Math.round(s.blocked), 5)} ms blocked`,
		`CLS ${s.shift.toFixed(3)}  heap ${s.heap == null ? '–' : mb(s.heap)}`,
	]
}

/** Where the box sits: its distance from the window's right and bottom edges, in px. */
type Place = { right: number; bottom: number }

function read(): { on: boolean; place: Place } {
	try {
		const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { on?: boolean; place?: Place } | null
		return { on: !!v?.on, place: v?.place ?? { right: 8, bottom: 8 } }
	} catch {
		return { on: false, place: { right: 8, bottom: 8 } }
	}
}
function write(v: { on: boolean; place: Place }) {
	try {
		localStorage.setItem(KEY, JSON.stringify(v))
	} catch {
		// Private windows can refuse storage; the readout still works for this visit.
	}
}

/**
 * Starts the readout (shown now if it was last time, or with `?perf`). Given a `meter`, the caller
 * runs it (`onchange` says when the readout shows or hides); without one, the readout makes and
 * runs its own while it shows.
 */
export function startPerfReadout({ meter, param = 'perf', onchange }: { meter?: PerfMeter; param?: string; onchange?: (shown: boolean) => void } = {}): PerfReadout {
	const own = !meter
	const m = meter ?? new PerfMeter({ keepMs: 5000 })
	const saved = read()
	let place = saved.place
	let box: HTMLDivElement | null = null
	let timer: ReturnType<typeof setInterval> | undefined

	function paint() {
		if (!box) return
		const s = summarize(m, performance.now())
		const level = s.fps === 0 ? 'good' : frameLevel(s.slowest)
		box.dataset.level = level
		box.textContent = readoutLines(s).join('\n')
	}

	function clamp(p: Place): Place {
		const w = box?.offsetWidth ?? 0
		const h = box?.offsetHeight ?? 0
		return { right: Math.min(Math.max(0, p.right), Math.max(0, innerWidth - w)), bottom: Math.min(Math.max(0, p.bottom), Math.max(0, innerHeight - h)) }
	}
	function put() {
		if (!box) return
		place = clamp(place)
		box.style.right = `${place.right}px`
		box.style.bottom = `${place.bottom}px`
	}

	function drag(e: PointerEvent) {
		if (!box || e.button !== 0) return
		// Never focus the readout, and never let the press reach the page.
		e.preventDefault()
		e.stopPropagation()
		const from = { x: e.clientX, y: e.clientY, ...place }
		box.setPointerCapture(e.pointerId)
		box.dataset.dragging = ''
		const move = (ev: PointerEvent) => {
			place = { right: from.right - (ev.clientX - from.x), bottom: from.bottom - (ev.clientY - from.y) }
			put()
		}
		const up = () => {
			box?.removeEventListener('pointermove', move)
			box?.removeEventListener('pointerup', up)
			box?.removeEventListener('pointercancel', up)
			if (box) delete box.dataset.dragging
			write({ on: true, place })
		}
		box.addEventListener('pointermove', move)
		box.addEventListener('pointerup', up)
		box.addEventListener('pointercancel', up)
	}

	function show(on: boolean) {
		write({ on, place })
		if (!on) {
			clearInterval(timer)
			const was = !!box
			box?.remove()
			box = null
			if (own) m.stop()
			removeEventListener('resize', put)
			if (was) onchange?.(false)
			return
		}
		if (box) return
		if (own) m.start()
		box = document.createElement('div')
		box.setAttribute('data-testid', 'perf-readout')
		box.setAttribute('aria-hidden', 'true')
		box.className = 'parasol-perf-readout'
		Object.assign(box.style, {
			position: 'fixed',
			zIndex: '2147483646',
			padding: 'var(--parasol-space-1) var(--parasol-space-2)',
			borderRadius: 'var(--parasol-radius-6)',
			border: '1px solid var(--border)',
			background: 'color-mix(in oklab, var(--popover) 92%, transparent)',
			color: 'var(--popover-foreground)',
			boxShadow: 'var(--parasol-elevation-popover)',
			font: 'var(--parasol-font-weight-medium) var(--parasol-type-caption)/1.45 var(--parasol-font-mono)',
			fontVariantNumeric: 'tabular-nums',
			whiteSpace: 'pre',
			userSelect: 'none',
			cursor: 'grab',
			touchAction: 'none',
		} satisfies Partial<CSSStyleDeclaration>)
		// The level shows as a bar down the left edge: green, amber, red.
		box.style.setProperty('border-left-width', '3px')
		const levelColor = () => (box?.dataset.level === 'bad' ? 'var(--color-parasol-status-error)' : box?.dataset.level === 'slow' ? 'var(--color-parasol-status-warn)' : 'var(--color-parasol-status-ok)')
		box.addEventListener('pointerdown', drag)
		box.addEventListener('mousedown', (e) => e.preventDefault())
		document.body.appendChild(box)
		put()
		addEventListener('resize', put)
		paint()
		box.style.borderLeftColor = levelColor()
		onchange?.(true)
		timer = setInterval(() => {
			paint()
			if (box) box.style.borderLeftColor = levelColor()
		}, UPDATE_MS)
	}

	const asked = typeof location !== 'undefined' && new URLSearchParams(location.search).has(param)
	show(saved.on || asked)

	return {
		get shown() {
			return !!box
		},
		show,
		toggle: () => show(!box),
		stop() {
			const on = !!box
			show(false)
			write({ on, place })
		},
	}
}
