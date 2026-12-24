/**
 * DTCG 2025.10 token documents → flat token definitions.
 *
 * A token is any object with `$value`. Groups pass `$type` down to their children, and our
 * `$extensions["com.parasolui"].css` prefix (see ParasolExtensions). Keys starting with `$` other
 * than the ones below are refused, so a typo doesn't silently drop a token.
 */
import { EXT, TokenError, type ParasolExtensions, type Tier, type TokenDef } from './types'

const GROUP_KEYS = new Set(['$type', '$description', '$extensions', '$deprecated', '$schema'])
const TOKEN_KEYS = new Set(['$value', '$type', '$description', '$extensions', '$deprecated'])

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function parasolOf(node: Record<string, unknown>): ParasolExtensions {
	const ext = node.$extensions
	if (ext === undefined) return {}
	if (!isObject(ext)) throw new TokenError('$extensions must be an object')
	const extras = ext[EXT]
	if (extras === undefined) return {}
	if (!isObject(extras)) throw new TokenError(`$extensions["${EXT}"] must be an object`)
	return { ...extras }
}

/** `--parasol-duration` + `fast` → `--parasol-duration-fast`; `--` + `muted-foreground` → `--muted-foreground`. */
export function joinCssName(prefix: string, key: string): string {
	return prefix === '--' ? `--${key}` : `${prefix}-${key}`
}

export interface ParseContext {
	/** For error messages and tokens.ts. */
	source: string
	tier: Tier
}

/** Every token in `doc`, in declaration order. */
export function parseTokens(doc: unknown, ctx: ParseContext): TokenDef[] {
	if (!isObject(doc)) throw new TokenError(`${ctx.source}: a token file must be a JSON object`)
	const out: TokenDef[] = []

	const walk = (node: Record<string, unknown>, path: string[], type: string | undefined, prefix: string) => {
		const where = () => `${ctx.source}: ${path.join('.') || '(root)'}`
		if ('$value' in node) {
			for (const key of Object.keys(node)) {
				if (key.startsWith('$') && !TOKEN_KEYS.has(key)) throw new TokenError(`${where()}: unknown key ${key}`)
				if (!key.startsWith('$')) throw new TokenError(`${where()}: a token can't have children (${key})`)
			}
			if (path.length === 0) throw new TokenError(`${ctx.source}: the file itself can't be a token`)
			const own = node.$type
			if (own !== undefined && typeof own !== 'string') throw new TokenError(`${where()}: $type must be a string`)
			const extras = parasolOf(node)
			const cssName = typeof extras.css === 'string' ? extras.css : joinCssName(prefix, path[path.length - 1])
			if (!/^--[a-zA-Z0-9_-]+$/.test(cssName)) throw new TokenError(`${where()}: bad CSS name ${cssName}`)
			const description = node.$description
			out.push({
				path: path.join('.'),
				type: own as string | undefined,
				groupType: type,
				value: node.$value,
				...(typeof description === 'string' ? { description } : {}),
				...(node.$deprecated !== undefined ? { deprecated: node.$deprecated as boolean | string } : {}),
				extras,
				cssName,
				source: ctx.source,
				tier: ctx.tier,
			})
			return
		}
		for (const key of Object.keys(node)) {
			if (key.startsWith('$') && !GROUP_KEYS.has(key)) {
				const hint = key === '$extends' || key === '$root' ? ' (not supported by this generator yet)' : ''
				throw new TokenError(`${where()}: unknown key ${key}${hint}`)
			}
		}
		const groupType = node.$type
		if (groupType !== undefined && typeof groupType !== 'string') throw new TokenError(`${where()}: $type must be a string`)
		const extras = path.length ? parasolOf(node) : {}
		const groupPrefix = typeof extras.css === 'string' ? extras.css : path.length ? joinCssName(prefix, path[path.length - 1]) : prefix
		for (const [key, child] of Object.entries(node)) {
			if (key.startsWith('$')) continue
			if (/[.{}]/.test(key)) throw new TokenError(`${where()}: a name can't contain . { or } (${key})`)
			if (!isObject(child)) throw new TokenError(`${ctx.source}: ${[...path, key].join('.')} must be a token or a group`)
			walk(child, [...path, key], (groupType as string) ?? type, groupPrefix)
		}
	}

	walk(doc, [], undefined, '--')
	return out
}
