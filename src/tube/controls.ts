/** The chin of the monitor: its badge, the phosphor buttons, the knobs and the power switch. */
import { DEFAULTS, type Knobs, PHOSPHORS } from './knobs'

const DIALS = [
	['bright', 'Bright'],
	['glow', 'Glow'],
	['trail', 'Trail'],
	['lines', 'Lines'],
	['curve', 'Curve'],
	['room', 'Room'],
	['volume', 'Volume'],
] as const

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text })

export function controls(knobs: Knobs, { change, power, pressed, done }: { change: () => void; power: () => void; pressed: () => void; done: () => void }) {
	const element = make('div', 'chin')
	element.setAttribute('role', 'group')
	element.setAttribute('aria-label', 'Monitor controls')
	const badge = make('div', 'badge')
	badge.append(make('span', 'line', 'Phosphoric'), make('span', 'name', 'PX80'))
	element.append(badge)

	const bank = make('div', 'bank')
	bank.setAttribute('role', 'group')
	bank.setAttribute('aria-label', 'Phosphor')
	const caps = PHOSPHORS.map((phosphor) => {
		const cap = make('button', `cap ${phosphor}`)
		cap.type = 'button'
		cap.title = cap.ariaLabel = `${phosphor[0].toUpperCase()}${phosphor.slice(1)} phosphor`
		cap.onclick = () => {
			pressed()
			knobs.phosphor = phosphor
			change()
			done()
		}
		bank.append(cap)
		return cap
	})
	const right = make('div', 'right')
	element.append(bank, right)

	const dials = DIALS.map(([name, label]) => {
		const dial = make('div', 'dial')
		const knob = make('div', 'knob')
		knob.tabIndex = 0
		knob.dataset.name = name
		knob.setAttribute('role', 'slider')
		knob.setAttribute('aria-label', label)
		knob.setAttribute('aria-valuemin', '0')
		knob.setAttribute('aria-valuemax', '100')
		knob.title = `${label}: drag up or down, double-click to reset`
		const set = (value: number) => {
			knobs[name] = Math.min(1, Math.max(0, value))
			change()
		}
		let from: { y: number; x: number; value: number } | null = null
		knob.onpointerdown = (e) => {
			knob.setPointerCapture(e.pointerId)
			from = { x: e.clientX, y: e.clientY, value: knobs[name] }
		}
		knob.onpointermove = (e) => from && set(from.value + (from.y - e.clientY + (e.clientX - from.x)) / 140)
		knob.onpointerup = knob.onpointercancel = () => {
			from = null
			done()
		}
		knob.ondblclick = () => set(DEFAULTS[name])
		knob.addEventListener('wheel', (e) => (e.preventDefault(), set(knobs[name] - Math.sign(e.deltaY) * 0.03)), { passive: false })
		knob.onkeydown = (e) => {
			const step = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, Home: -1, End: 1 }[e.key]
			if (!step) return
			e.preventDefault()
			set(knobs[name] + step)
		}
		dial.append(knob, make('span', 'label', label))
		right.append(dial)
		return { name, knob }
	})

	const button = make('button', 'power')
	button.type = 'button'
	button.title = button.ariaLabel = 'Power'
	button.append(make('span', 'led'))
	button.onclick = power
	right.append(button)

	const show = () => {
		caps.forEach((cap, i) => cap.setAttribute('aria-pressed', String(PHOSPHORS[i] === knobs.phosphor)))
		for (const { name, knob } of dials) {
			knob.style.setProperty('--turn', `${-135 + knobs[name] * 270}deg`)
			knob.setAttribute('aria-valuenow', String(Math.round(knobs[name] * 100)))
		}
		element.style.setProperty('--room', String(0.35 + knobs.room * 0.65))
	}
	const shown = (on: boolean) => {
		button.setAttribute('aria-pressed', String(on))
		element.classList.toggle('off', !on)
	}
	show()
	shown(true)
	return { element, show, power: shown }
}
