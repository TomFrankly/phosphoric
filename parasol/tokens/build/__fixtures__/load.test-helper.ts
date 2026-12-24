/**
 * Fixture loading for the generator's tests. Imported only by *.test.ts. It reads JSON through
 * Vite's import.meta.glob (no Node built-ins), so it stays inside rule R1 like the rest of the package.
 */
import type { TokenSources } from '../index'
import type { AliasDoc, ResolverDoc } from '../types'

const json = import.meta.glob<unknown>('./**/*.json', { eager: true, import: 'default' })

/** A fixture JSON file, `refs/cycle.json`. Deep-copied so a test can edit it. */
export function fixture<T = any>(path: string): T {
	const hit = json[`./${path}`]
	if (hit === undefined) throw new Error(`no fixture ${path}`)
	return structuredClone(hit) as T
}

/** A fixture token tree (`basic`) as buildTokens takes it: its resolver, the files it names, its aliases. */
export function sources(dir: string): TokenSources {
	const prefix = `./${dir}/`
	const files: Record<string, unknown> = {}
	for (const [path, value] of Object.entries(json)) {
		if (!path.startsWith(prefix)) continue
		const rel = path.slice(prefix.length)
		if (rel !== 'resolver.json' && rel !== 'aliases.json') files[rel] = structuredClone(value)
	}
	const aliases = json[`${prefix}aliases.json`]
	return {
		resolver: fixture<ResolverDoc>(`${dir}/resolver.json`),
		files,
		...(aliases ? { aliases: structuredClone(aliases) as AliasDoc } : {}),
	}
}
