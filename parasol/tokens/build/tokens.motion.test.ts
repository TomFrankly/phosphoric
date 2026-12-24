// @vitest-environment node
/** The real motion tokens (../tokens/*\/motion.json, t022) in all three outputs, and generated/ is up to date. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { motion, reducedMotion } from '../generated/native'
import { tokens } from '../generated/tokens'
import { buildTokens, OUTPUT_FILES, springToLinear, toSpring, type TokenSources } from './index'
import type { ResolverDoc } from './types'

const json = import.meta.glob<unknown>('../tokens/**/*.json', { eager: true, import: 'default' })

function realSources(): TokenSources {
	const files: Record<string, unknown> = {}
	for (const [path, value] of Object.entries(json)) {
		const rel = path.slice('../tokens/'.length)
		if (rel !== 'resolver.json' && rel !== 'aliases.json') files[rel] = structuredClone(value)
	}
	const aliases = json['../tokens/aliases.json']
	return { resolver: structuredClone(json['../tokens/resolver.json']) as ResolverDoc, files, ...(aliases ? { aliases } : {}) } as TokenSources
}

const { files } = buildTokens(realSources())
const css = files['tokens.css']
const snappy = toSpring({ stiffness: 400, damping: 32 })
const gentle = toSpring({ stiffness: 170, damping: 26 })
const jelly = toSpring({ stiffness: 600, damping: 24 })

describe('motion tokens', () => {
	it('CSS: the duration ladder, four curves and three springs', () => {
		for (const [step, ms] of Object.entries({ instant: 0, fast: 100, base: 150, slow: 220, page: 320, reveal: 150, fade: 120 })) {
			expect(css).toContain(`\t--parasol-duration-${step}: var(--duration-${ms});\n`)
			expect(css).toContain(`\t--duration-${ms}: ${ms}ms;\n`)
		}
		expect(css).toContain('\t--parasol-ease-standard: cubic-bezier(0.4, 0, 0.2, 1);\n')
		expect(css).toContain('\t--parasol-ease-enter: cubic-bezier(0.2, 0.8, 0.2, 1);\n')
		expect(css).toContain('\t--parasol-ease-exit: cubic-bezier(0.4, 0, 1, 1);\n')
		expect(css).toContain('\t--parasol-ease-linear: linear;\n')
		// The bezier fallback first, linear() where the engine has it.
		expect(css).toContain('\t--parasol-spring-snappy: var(--parasol-ease-enter);\n\t--parasol-spring-snappy-duration: 424ms;\n')
		expect(css).toContain('\t--parasol-spring-gentle: var(--parasol-ease-enter);\n\t--parasol-spring-gentle-duration: 702ms;\n')
		expect(css).toContain('\t--parasol-spring-jelly: var(--parasol-ease-enter);\n\t--parasol-spring-jelly-duration: 518ms;\n')
		expect(css).toContain(
			`@supports (transition-timing-function: linear(0, 1)) {\n\t:root {\n\t\t--parasol-spring-snappy: ${springToLinear(snappy)};\n\t\t--parasol-spring-gentle: ${springToLinear(gentle)};\n\t\t--parasol-spring-jelly: ${springToLinear(jelly)};\n\t}\n}\n`,
		)
	})

	it('CSS: reduced motion zeroes every step and spring but keeps fade', () => {
		const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
		expect(reduced).not.toBe(css)
		for (const name of ['instant', 'fast', 'base', 'slow', 'page']) expect(reduced).toContain(`\t\t--parasol-duration-${name}: 0ms;\n`)
		expect(reduced).toContain('\t\t--parasol-spring-snappy-duration: 0ms;\n\t\t--parasol-spring-gentle-duration: 0ms;\n\t\t--parasol-spring-jelly-duration: 0ms;\n')
		expect(reduced).not.toContain('--parasol-duration-fade')
		// Primitives aren't zeroed: only the semantic steps are the lever.
		expect(reduced).not.toContain('--duration-120')
	})

	it('TS: every motion token with its css name, value and spring', () => {
		expect(tokens['motion.duration.base']).toMatchObject({ name: '--parasol-duration-base', type: 'duration', tier: 'semantic' })
		expect(tokens['motion.ease.exit']).toMatchObject({ name: '--parasol-ease-exit', type: 'cubicBezier' })
		expect(tokens['motion.spring.snappy']).toMatchObject({ spring: { stiffness: 400, damping: 32, mass: 1 }, linear: springToLinear(snappy), settleMs: 424 })
		expect(tokens['motion.spring.gentle']).toMatchObject({ spring: { stiffness: 170, damping: 26, mass: 1 }, linear: springToLinear(gentle), settleMs: 702 })
	})

	it('RN: ms, bezier arrays, withSpring numbers and the reduced-motion ladder', () => {
		expect(motion.duration).toEqual({ instant: 0, fast: 100, base: 150, slow: 220, page: 320, reveal: 150, fade: 120 })
		expect(motion.easing).toEqual({ standard: [0.4, 0, 0.2, 1], enter: [0.2, 0.8, 0.2, 1], exit: [0.4, 0, 1, 1], in: [0.3, 0, 0.2, 1], out: [0.4, 0, 0.6, 1], linear: [0, 0, 1, 1], sheet: [0.32, 0.72, 0, 1] })
		expect(motion.spring).toEqual({ snappy: { stiffness: 400, damping: 32, mass: 1 }, gentle: { stiffness: 170, damping: 26, mass: 1 }, jelly: { stiffness: 600, damping: 24, mass: 1 } })
		expect(reducedMotion.duration).toEqual({ instant: 0, fast: 0, base: 0, slow: 0, page: 0, reveal: 0, fade: 120 })
	})

	it('generated/ matches the token JSON (run `npm run tokens:build`)', () => {
		for (const name of OUTPUT_FILES) expect(readFileSync(resolve(__dirname, '../generated', name), 'utf8'), name).toBe(files[name])
	})
})
