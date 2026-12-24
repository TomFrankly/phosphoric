// @vitest-environment node
/** Springs → linear(), and reduced motion in CSS and native. */
import { describe, expect, it } from 'vitest'
import { sources } from './__fixtures__/load.test-helper'
import { emitCss, emitNative, emitTs, HEADER_TEXT, resolveTokens, springAt, springSettleMs, springStops, springToLinear, toSpring } from './index'
import type { ResolverDoc } from './types'

const snappy = toSpring({ stiffness: 400, damping: 32 })
const gentle = toSpring({ stiffness: 170, damping: 26 })

/** linear() evaluated at progress x, from its stops. */
function evalLinear(css: string, x: number): number {
	const stops = css
		.slice('linear('.length, -1)
		.split(', ')
		.map((s, i, all) => {
			const [y, pct] = s.split(' ')
			return [pct ? parseFloat(pct) / 100 : i === 0 ? 0 : i === all.length - 1 ? 1 : NaN, Number(y)] as const
		})
	for (let i = 1; i < stops.length; i++) {
		const [x0, y0] = stops[i - 1]
		const [x1, y1] = stops[i]
		if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
	}
	return 1
}

describe('springs', () => {
	it('start at 0, at rest, and settle at 1', () => {
		expect(springAt(snappy, 0)).toBeCloseTo(0, 10)
		expect(springAt(snappy, 0.001)).toBeLessThan(0.001)
		expect(springAt(snappy, 2)).toBeCloseTo(1, 6)
		// damping 32 / (2·√400) = 0.8: underdamped, a little overshoot.
		const peak = Math.max(...Array.from({ length: 1000 }, (_, i) => springAt(snappy, i / 1000)))
		expect(peak).toBeGreaterThan(1.01)
		expect(peak).toBeLessThan(1.02)
	})

	it('handle critical and over-damping without overshoot', () => {
		for (const s of [toSpring({ stiffness: 100, damping: 20 }), toSpring({ stiffness: 100, damping: 40 })]) {
			let prev = 0
			for (let i = 1; i <= 2000; i++) {
				const v = springAt(s, i / 1000)
				expect(v).toBeGreaterThanOrEqual(prev - 1e-12)
				expect(v).toBeLessThanOrEqual(1 + 1e-12)
				prev = v
			}
		}
	})

	it('settle in whole ms', () => {
		expect(springSettleMs(snappy)).toBe(424)
		expect(springSettleMs(gentle)).toBe(702)
		expect(Math.abs(1 - springAt(snappy, 0.424))).toBeLessThanOrEqual(0.001)
	})

	it('become a linear() that stays on the curve', () => {
		const css = springToLinear(snappy)
		expect(css).toBe(
			'linear(0, 0.0076 1.5%, 0.0282 3%, 0.0593 4.5%, 0.0984 6%, 0.1435 7.5%, 0.1928 9%, 0.4407 16%, 0.5411 19%, 0.6322 22%, 0.7123 25%, 0.7808 28%, 0.8465 31.5%, 0.8915 34.5%, 0.9323 38%, 0.9624 41.5%, 0.9862 45.5%, 1.0026 50%, 1.0118 55%, 1.0148 64.5%, 1)',
		)
		for (const s of [snappy, gentle]) {
			const line = springToLinear(s)
			const total = springSettleMs(s) / 1000
			for (let i = 0; i <= 100; i++) expect(Math.abs(evalLinear(line, i / 100) - springAt(s, (total * i) / 100)), `${i}%`).toBeLessThan(0.003)
		}
		// A tighter tolerance means more stops.
		expect(springStops(snappy, 0.0005).length).toBeGreaterThan(springStops(snappy).length)
	})

	it('refuse nonsense', () => {
		expect(() => toSpring({ stiffness: 0, damping: 10 }, 'motion.spring.x')).toThrow('motion.spring.x: spring stiffness must be a positive number')
		expect(() => toSpring({ stiffness: 100, damping: 10, mass: -1 })).toThrow('spring mass must be a positive number')
	})
})

describe('springs in the outputs', () => {
	const set = resolveTokens(sources('basic').resolver, sources('basic').files)

	it('CSS: the bezier as fallback, linear() under @supports, a -duration companion', () => {
		const css = emitCss(set)
		expect(css).toContain('\t--parasol-spring-snappy: var(--parasol-ease-enter);\n\t--parasol-spring-snappy-duration: 424ms;\n')
		expect(css).toContain(`@supports (transition-timing-function: linear(0, 1)) {\n\t:root {\n\t\t--parasol-spring-snappy: ${springToLinear(snappy)};\n\t\t--parasol-spring-gentle: ${springToLinear(gentle)};\n\t}\n}\n`)
	})

	it('an alias of a spring follows its owner through var()', () => {
		const resolver: ResolverDoc = {
			sets: {
				semantic: { sources: [{ spring: { $type: 'cubicBezier', snappy: { $value: [0.2, 0.8, 0.2, 1], $extensions: { 'com.parasolui': { spring: { stiffness: 400, damping: 32 } } } } } }] },
				component: { sources: [{ popover: { enter: { $value: '{spring.snappy}' } } }] },
			},
		}
		const css = emitCss(resolveTokens(resolver, {}))
		expect(css).toContain('\t--popover-enter: var(--spring-snappy);\n\t--popover-enter-duration: var(--spring-snappy-duration);\n')
		// Only the owner is overridden and zeroed; the alias follows.
		expect(css).not.toContain('--popover-enter: linear(')
		expect(css).not.toContain('--popover-enter-duration: 0ms')
	})

	it('TS and native carry the spring numbers', () => {
		const ts = emitTs(set)
		expect(ts).toContain(`\t\tspring: { stiffness: 400, damping: 32, mass: 1 },\n\t\tlinear: '${springToLinear(snappy)}',\n\t\tsettleMs: 424,\n`)
		expect(emitNative(set)).toContain('\t\tsnappy: { stiffness: 400, damping: 32, mass: 1 },\n\t\tgentle: { stiffness: 170, damping: 26, mass: 1 },\n')
	})
})

describe('reduced motion', () => {
	it('zeroes semantic durations and spring settle times, not primitives or `keep` ones', () => {
		const css = emitCss(resolveTokens(sources('basic').resolver, sources('basic').files))
		expect(css.slice(css.indexOf('@media'))).toBe(`@media (prefers-reduced-motion: reduce) {
	:root {
		--parasol-duration-instant: 0ms;
		--parasol-duration-fast: 0ms;
		--parasol-duration-base: 0ms;
		--parasol-duration-slow: 0ms;
		--parasol-duration-page: 0ms;
		--parasol-spring-snappy-duration: 0ms;
		--parasol-spring-gentle-duration: 0ms;
	}
}
`)
	})

	it('leaves var() aliases of a zeroed duration to follow, and gives a `keep` alias its value back', () => {
		const resolver: ResolverDoc = {
			sets: {
				primitive: { sources: [{ d: { $type: 'duration', 150: { $value: { value: 150, unit: 'ms' } } } }] },
				semantic: { sources: [{ motion: { $type: 'duration', base: { $value: '{d.150}' } } }] },
				component: {
					sources: [
						{
							menu: { $type: 'duration', open: { $value: '{motion.base}' }, fade: { $value: '{motion.base}', $extensions: { 'com.parasolui': { reducedMotion: 'keep' } } } },
						},
					],
				},
			},
		}
		const set = resolveTokens(resolver, {})
		const media = (css: string) => css.slice(css.indexOf('@media'))
		expect(media(emitCss(set))).toBe(`@media (prefers-reduced-motion: reduce) {
	:root {
		--motion-base: 0ms;
		--menu-fade: 150ms;
	}
}
`)
		// Resolved values don't follow anything, so each one is zeroed itself.
		expect(media(emitCss(set, { refs: 'resolve' }))).toBe(`@media (prefers-reduced-motion: reduce) {
	:root {
		--motion-base: 0ms;
		--menu-open: 0ms;
	}
}
`)
	})

	it("zeroes the same durations under the app's own switch, :root[data-parasol-motion='reduced']", () => {
		const css = emitCss(resolveTokens(sources('basic').resolver, sources('basic').files))
		const from = css.indexOf(":root[data-parasol-motion='reduced'] {")
		expect(from).toBeGreaterThan(-1)
		expect(css.slice(from, css.indexOf('@media'))).toBe(`:root[data-parasol-motion='reduced'] {
	--parasol-duration-instant: 0ms;
	--parasol-duration-fast: 0ms;
	--parasol-duration-base: 0ms;
	--parasol-duration-slow: 0ms;
	--parasol-duration-page: 0ms;
	--parasol-spring-snappy-duration: 0ms;
	--parasol-spring-gentle-duration: 0ms;
}

`)
	})

	it('has no block when nothing moves', () => {
		const css = emitCss(resolveTokens({ sets: { semantic: { sources: [{ a: { $type: 'color', $value: '#000' } }] } } }, {}))
		expect(css).toBe(`/* ${HEADER_TEXT} */\n\n:root {\n\t--a: #000000;\n}\n`)
	})

	it('native: reducedMotion.duration zeroes the same durations', () => {
		const native = emitNative(resolveTokens(sources('basic').resolver, sources('basic').files))
		expect(native).toContain('\tduration: { instant: 0, fast: 120, base: 150, slow: 200, page: 300, fade: 120 },\n')
		expect(native).toContain('export const reducedMotion = {\n\tduration: { instant: 0, fast: 0, base: 0, slow: 0, page: 0, fade: 120 },\n}')
	})
})
