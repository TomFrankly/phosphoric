/**
 * Springs → CSS `linear()`.
 *
 * The spring is a damped oscillator from 0 to 1 starting at rest (Reanimated's `withSpring` with
 * the same stiffness, damping and mass). We find when it settles, sample it over that time, drop
 * the samples a straight line between their neighbours already covers (Ramer–Douglas–Peucker, so
 * the curve stays within `tolerance`), and write what's left as `linear()` stops. CSS then needs
 * the settle time as the transition's duration: `springSettleMs`.
 */
import { num } from './format'
import { TokenError, type Spring } from './types'

export const SPRING_DEFAULT_MASS = 1
/** How close to 1 the spring must stay to count as settled. */
const SETTLE_EPSILON = 0.001
const SAMPLES = 200

export function toSpring(s: { stiffness: number; damping: number; mass?: number }, where = 'spring'): Spring {
	const spring = { stiffness: s.stiffness, damping: s.damping, mass: s.mass ?? SPRING_DEFAULT_MASS }
	for (const [k, v] of Object.entries(spring)) {
		if (typeof v !== 'number' || !(v > 0)) throw new TokenError(`${where}: spring ${k} must be a positive number`)
	}
	return spring
}

/** Position at `t` seconds. */
export function springAt(s: Spring, t: number): number {
	const w0 = Math.sqrt(s.stiffness / s.mass)
	const zeta = s.damping / (2 * Math.sqrt(s.stiffness * s.mass))
	if (zeta < 1) {
		const wd = w0 * Math.sqrt(1 - zeta * zeta)
		return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t))
	}
	if (zeta === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t)
	const r = w0 * Math.sqrt(zeta * zeta - 1)
	const r1 = -zeta * w0 + r
	const r2 = -zeta * w0 - r
	return 1 + (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r1 - r2)
}

/** Whole ms after which the spring stays within 0.001 of its target. */
export function springSettleMs(s: Spring): number {
	let last = 0
	for (let ms = 0; ms <= 10_000; ms++) if (Math.abs(1 - springAt(s, ms / 1000)) > SETTLE_EPSILON) last = ms
	if (last === 10_000) throw new TokenError(`spring ${JSON.stringify(s)} doesn't settle within 10 s`)
	return last + 1
}

type Point = [number, number]

function simplify(points: Point[], tolerance: number): Point[] {
	const keep = new Array<boolean>(points.length).fill(false)
	keep[0] = keep[points.length - 1] = true
	const stack: [number, number][] = [[0, points.length - 1]]
	while (stack.length) {
		const [a, b] = stack.pop()
		const [ax, ay] = points[a]
		const [bx, by] = points[b]
		let worst = -1
		let far = 0
		for (let i = a + 1; i < b; i++) {
			const [x, y] = points[i]
			// Vertical distance: linear() interpolates y between stops by x.
			const d = Math.abs(y - (ay + ((by - ay) * (x - ax)) / (bx - ax)))
			if (d > far) {
				far = d
				worst = i
			}
		}
		if (worst >= 0 && far > tolerance) {
			keep[worst] = true
			stack.push([a, worst], [worst, b])
		}
	}
	return points.filter((_, i) => keep[i])
}

/** The spring's `linear()` stops: `[progress 0–1, value]`, first `[0, 0]`, last `[1, 1]`. */
export function springStops(s: Spring, tolerance = 0.002): Point[] {
	const total = springSettleMs(s) / 1000
	const points: Point[] = []
	for (let i = 0; i <= SAMPLES; i++) points.push([i / SAMPLES, i === SAMPLES ? 1 : springAt(s, (total * i) / SAMPLES)])
	return simplify(points, tolerance)
}

/** `linear(0, 0.1234 5%, …, 1)` for the spring, to use with `springSettleMs` as the duration. */
export function springToLinear(s: Spring, tolerance = 0.002): string {
	const stops = springStops(s, tolerance)
	const inner = stops.slice(1, -1).map(([x, y]) => `${num(y)} ${num(x * 100, 2)}%`)
	return `linear(${['0', ...inner, '1'].join(', ')})`
}
