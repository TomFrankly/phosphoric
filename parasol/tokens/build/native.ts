/**
 * native.ts: the iOS app's theme (React Native, Expo). Replaces parasol-voice's hand-kept
 * src/lib/theme.ts, so it uses the same shadcn-style keys: background, card, mutedForeground…
 *
 * - A token with `$extensions["com.parasolui"].native: "<key>"` goes into one object per theme
 *   (`light`, `dark`) under that key.
 * - Motion goes in by itself (semantic and component tiers): durations as ms numbers in
 *   `motion.duration`, curves as `[x1, y1, x2, y2]` in `motion.easing`, springs as
 *   `{ stiffness, damping, mass }` in `motion.spring` (Reanimated `withSpring`). The key is the
 *   last path segment in camelCase, or `native`; `native: false` leaves a token out.
 * - `reducedMotion.duration` is `motion.duration` with the reduced-motion zeros applied.
 */
import { nativeOf } from './format'
import { HEADER_TEXT, camel, springOf, tsLiteral } from './shared'
import { TokenError, type BuildOptions, type TokenSet } from './types'

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/

/**
 * Each theme's page colours (the tokens whose native key is `background` and `foreground`), resolved to plain colours,
 * for a page that paints before the kit's stylesheet has loaded (theme-boot.json). Empty when the set names neither.
 */
export function pageColorsOf(set: TokenSet, options: BuildOptions = {}): Record<string, { background: string; foreground: string }> {
	const bg = set.tokens.find((t) => t.extras.native === 'background')
	const fg = set.tokens.find((t) => t.extras.native === 'foreground')
	if (!bg || !fg) return {}
	const color = (t: typeof bg, th: string) => String(nativeOf(t.type, t.values[th], `${t.path} (${th})`, options.remPx))
	return Object.fromEntries(set.themes.map((th) => [th, { background: color(bg, th), foreground: color(fg, th) }]))
}

export function emitNative(set: TokenSet, options: BuildOptions = {}): string {
	const themes: Record<string, Record<string, unknown>> = Object.fromEntries(set.themes.map((t) => [t, {}]))
	const motion = { duration: {} as Record<string, number>, easing: {} as Record<string, unknown>, spring: {} as Record<string, unknown> }
	const reduced: Record<string, number> = {}
	const owner = new Map<string, string>()
	const claim = (where: string, key: string, path: string) => {
		const k = `${where}.${key}`
		if (owner.has(k)) throw new TokenError(`native.ts: ${path} and ${owner.get(k)} both want ${k}`)
		owner.set(k, path)
	}

	for (const t of set.tokens) {
		const native = t.extras.native
		if (native === false) continue
		if (native !== undefined && (typeof native !== 'string' || !IDENT.test(native))) {
			throw new TokenError(`${t.path}: native must be a JS identifier or false, got ${JSON.stringify(native)}`)
		}
		const isMotion = t.type === 'duration' || t.type === 'cubicBezier'
		if (isMotion) {
			if (t.tier === 'primitive' && native === undefined) continue
			const key = native ?? camel(t.path.split('.').pop())
			const value = t.values[set.defaultTheme]
			const where = t.path
			if (t.type === 'duration') {
				claim('motion.duration', key, t.path)
				const ms = nativeOf('duration', value, where) as number
				motion.duration[key] = ms
				reduced[key] = t.tier !== 'primitive' && t.extras.reducedMotion !== 'keep' ? 0 : ms
			} else {
				const spring = springOf(set, t, options)
				if (spring) {
					claim('motion.spring', key, t.path)
					motion.spring[key] = spring.spring
				} else {
					claim('motion.easing', key, t.path)
					motion.easing[key] = nativeOf('cubicBezier', value, where)
				}
			}
			continue
		}
		if (native === undefined) continue
		claim('theme', native, t.path)
		for (const th of set.themes) themes[th][native] = nativeOf(t.type, t.values[th], `${t.path} (${th})`, options.remPx)
	}

	for (const th of set.themes) if (!IDENT.test(th)) throw new TokenError(`native.ts: theme name ${th} isn't a JS identifier`)
	const [first, ...rest] = set.themes
	return `// ${HEADER_TEXT}

export const ${first} = ${tsLiteral(themes[first])}
export type Colors = typeof ${first}
${rest.map((th) => `export const ${th}: Colors = ${tsLiteral(themes[th])}\n`).join('')}
export const motion = ${tsLiteral(motion)} as const
export type Motion = typeof motion

/** \`motion.duration\` under reduced motion: movement goes to 0, \`keep\` durations stay. */
export const reducedMotion = ${tsLiteral({ duration: reduced })} as const satisfies { duration: { [K in keyof Motion['duration']]: number } }

export const theme = { ${set.themes.join(', ')}, motion, reducedMotion } as const
export type Theme = typeof theme
`
}
