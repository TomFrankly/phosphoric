/**
 * `{alias.refs}`: a string that is exactly `{some.token.path}`, as a whole `$value` or anywhere
 * inside a composite one (a shadow's colour, a transition's duration). Chains resolve; a cycle or
 * a missing target is an error that names the whole chain.
 */
import { TokenError, type TokenDef } from './types'

const REF = /^\{([^{}]+)\}$/

/** The path a value refers to, or undefined when it isn't a ref. */
export function refPath(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined
	const m = REF.exec(value)
	return m ? m[1] : undefined
}

/** Every path referenced anywhere in `value`, in order, without repeats. */
export function refsIn(value: unknown): string[] {
	const out: string[] = []
	const walk = (v: unknown) => {
		const p = refPath(v)
		if (p !== undefined) {
			if (!out.includes(p)) out.push(p)
		} else if (Array.isArray(v)) v.forEach(walk)
		else if (typeof v === 'object' && v !== null) Object.values(v).forEach(walk)
		else if (typeof v === 'string' && /\{[^{}]+\}/.test(v)) {
			throw new TokenError(`refs must be the whole string: "${v}"`)
		}
	}
	walk(value)
	return out
}

export interface Resolved {
	/** The value with every ref replaced by its target's resolved value. */
	value: unknown
	/** Own `$type`; for a pure alias without one, its target's; otherwise the group's. */
	type: string
}

/**
 * Resolves every token in `defs` (one theme's merged view). `label` names the theme in errors.
 * Returns path → resolved value and type.
 */
export function resolveRefs(defs: Map<string, TokenDef>, label = ''): Map<string, Resolved> {
	const done = new Map<string, Resolved>()
	const where = label ? ` (${label})` : ''

	const resolveToken = (path: string, chain: string[]): Resolved => {
		const hit = done.get(path)
		if (hit) return hit
		const def = defs.get(path)
		if (!def) {
			const from = chain[chain.length - 1]
			throw new TokenError(`${from}${where}: refers to {${path}}, which doesn't exist${chain.length > 1 ? ` (via ${chain.join(' → ')})` : ''}`)
		}
		if (chain.includes(path)) {
			const loop = [...chain.slice(chain.indexOf(path)), path]
			throw new TokenError(`ref cycle${where}: ${loop.join(' → ')}`)
		}
		const next = [...chain, path]
		let type = def.type
		let value: unknown
		const whole = refPath(def.value)
		if (whole !== undefined) {
			const target = resolveToken(whole, next)
			if (type !== undefined && type !== target.type) {
				throw new TokenError(`${path}${where}: is ${type} but refers to {${whole}}, a ${target.type}`)
			}
			type = target.type
			value = target.value
		} else {
			type = type ?? def.groupType
			refsIn(def.value) // throws on a ref embedded in a longer string
			const sub = (v: unknown): unknown => {
				const p = refPath(v)
				if (p !== undefined) return resolveToken(p, next).value
				if (Array.isArray(v)) return v.map(sub)
				if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sub(x)]))
				return v
			}
			value = sub(def.value)
		}
		if (type === undefined) throw new TokenError(`${path}${where}: has no $type (set it on the token or a group)`)
		const out = { value, type }
		done.set(path, out)
		return out
	}

	for (const path of defs.keys()) resolveToken(path, [])
	return done
}
