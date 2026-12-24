/**
 * Index imports straight to their files, on the dev server. `import { SidebarItem } from
 * '@parasolui/ui/desktop'` makes the browser load every module @parasolui/ui/desktop's index names (about a
 * hundred) before the one it wants; a build drops the rest, a dev server can't. `parasol()` rewrites
 * such an import to the file the name comes from (`import SidebarItem from '…/SidebarItem.svelte'`),
 * which is the same module the index would have handed over.
 *
 * Only an index (or a grouped entry under src/entries/) that does nothing but re-export
 * (`export { a } from './a'`, `export { default as B } from './B.svelte'`, or names it imported and
 * exports again) is read this way. A name it doesn't say where it got (`export *`, something it
 * declares) stays an import from the index.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const COMMENTS = /\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm
const SPEC = /^(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/

/** @typedef {{ from: string, name: string }} Target Where a name comes from: the file and its name there. */
/** @typedef {Map<string, Target> & { stars?: string[] }} Names An index's names, and the files it `export *`s. */
/** @typedef {{ file: string, names: Names }} Barrel */

/**
 * `a`, `b as c`, `type T` → [{ name, as, type }].
 * @param {string} list
 */
function specifiers(list) {
	return list
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean)
		.map((s) => {
			const m = SPEC.exec(s)
			return m ? { name: m[1], as: m[2] ?? m[1], type: /^type\s/.test(s) } : null
		})
}

/**
 * What a pure re-exporting index hands out: exported name → { from, name } (the file, relative to
 * the index, and the name there; `default` for a default export). Null when the index does
 * anything else, or a statement can't be read.
 */
/**
 * @param {string} code
 * @returns {Names | null}
 */
export function readBarrel(code) {
	/** @type {Names} */
	const out = new Map()
	/** @type {Map<string, Target>} */
	const local = new Map()
	let rest = code.replace(COMMENTS, '$1')
	/** @param {RegExp} re @param {(...m: string[]) => void} each */
	const take = (re, each) => {
		rest = rest.replace(re, (...m) => (each(...m), ''))
	}
	let unreadable = false
	// import X from './x' · import { a as b } from './y' (to export again below)
	take(/import\s+([\w$]+)\s+from\s*(['"])([^'"]+)\2\s*;?/g, (_, name, __, from) => void local.set(name, { from, name: 'default' }))
	take(/import\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2\s*;?/g, (_, list, __, from) => {
		for (const s of specifiers(list)) {
			if (!s) return void (unreadable = true)
			if (!s.type) local.set(s.as, { from, name: s.name })
		}
	})
	// export { a, b as c, type T } from './x'
	take(/export\s+(type\s+)?\{([^}]*)\}\s*from\s*(['"])([^'"]+)\3\s*;?/g, (_, typeOnly, list, __, from) => {
		if (typeOnly) return
		for (const s of specifiers(list)) {
			if (!s) return void (unreadable = true)
			if (!s.type) out.set(s.as, { from, name: s.name })
		}
	})
	// export * from './x': its names aren't listed here (directImports reads them from the file).
	/** @type {string[]} */
	const stars = []
	take(/export\s+\*\s+(as\s+[\w$]+\s+)?from\s*(['"])([^'"]+)\2\s*;?/g, (_, as, __, from) => void (as || stars.push(from)))
	// export { A, B } of names imported above
	take(/export\s+(type\s+)?\{([^}]*)\}\s*;?/g, (_, typeOnly, list) => {
		if (typeOnly) return
		for (const s of specifiers(list)) {
			if (!s) return void (unreadable = true)
			if (s.type) continue
			const from = local.get(s.name)
			if (!from) return void (unreadable = true)
			out.set(s.as, from)
		}
	})
	if (unreadable || rest.trim()) return null
	if (stars.length) out.stars = stars
	return out
}

const DECLARED = /^export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/gm

/** The names a module declares and exports at its top level (`export function a`, `export const b`). */
/** @param {string} code */
export function declaredExports(code) {
	return [...code.replace(COMMENTS, '$1').matchAll(DECLARED)].map((m) => m[1])
}

const IMPORT = /import\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2\s*;?/g

/**
 * `code` with each `import { … } from '<index>'` split into imports from the files its names come
 * from. `barrelOf(source)` answers, for an import's source, the index's file and what it hands out
 * (readBarrel), or null to leave that import alone. `starts`, when given, holds where the module's
 * import statements start: text that only looks like one (an example's code in a string) is left alone.
 */
/**
 * @param {string} code
 * @param {(source: string) => Promise<Barrel | null | undefined>} barrelOf
 * @param {Set<number>} [starts]
 */
export async function splitImports(code, barrelOf, starts) {
	const found = [...code.matchAll(IMPORT)].filter((m) => !starts || starts.has(/** @type {number} */ (m.index)))
	if (!found.length) return null
	let out = ''
	let at = 0
	let changed = false
	for (const m of found) {
		const barrel = await barrelOf(m[3])
		if (!barrel) continue
		const keep = []
		const lines = []
		for (const s of specifiers(m[1])) {
			if (!s) {
				keep.length = 0
				lines.length = 0
				break
			}
			if (s.type) continue
			const to = barrel.names.get(s.name)
			// A name the index takes from a package stays with the index, which resolves it from its own folder.
			if (!to || !/^[./]/.test(to.from)) keep.push(s.as === s.name ? s.name : `${s.name} as ${s.as}`)
			else {
				const file = JSON.stringify(resolve(dirname(barrel.file), to.from))
				lines.push(to.name === 'default' ? `import ${s.as} from ${file};` : `import { ${to.name === s.as ? s.as : `${to.name} as ${s.as}`} } from ${file};`)
			}
		}
		if (!lines.length) continue
		if (keep.length) lines.push(`import { ${keep.join(', ')} } from ${m[2]}${m[3]}${m[2]};`)
		// As many lines as the import had, so the lines after it keep their place in the source map.
		out += code.slice(at, m.index) + lines.join(' ') + '\n'.repeat(m[0].split('\n').length - 1)
		at = m.index + m[0].length
		changed = true
	}
	return changed ? out + code.slice(at) : null
}

/**
 * The dev-server plugin: rewrites imports of the kit's packages' indexes (`@parasolui/…`, and relative
 * imports of a folder) in every module it serves. `parasol()` adds it.
 */
export function directImports() {
	/** @type {Map<string, Barrel | null>} */
	const barrels = new Map()
	/** @param {string} file */
	const read = (file) => {
		if (!barrels.has(file)) {
			/** @type {Names | null} */
			let names = null
			try {
				names = readBarrel(readFileSync(file, 'utf8'))
				// `export * from './model'`: the names model.ts declares come from it. A name two such
				// files declare is left with the index (that's how the index itself treats it).
				const seen = new Set()
				for (const from of names?.stars ?? []) {
					if (!names) break
					const path = [from, `${from}.ts`, `${from}.js`].map((f) => resolve(dirname(file), f)).find((f) => /\.[jt]s$/.test(f) && existsSync(f))
					for (const name of path ? declaredExports(readFileSync(path, 'utf8')) : []) {
						if (seen.has(name)) names.delete(name)
						else if (!names.has(name)) names.set(name, { from: path, name }) // a name the index lists itself wins
						seen.add(name)
					}
				}
			} catch {
				// Not readable here: left alone.
			}
			barrels.set(file, names && names.size ? { file, names } : null)
		}
		return barrels.get(file)
	}
	return {
		name: 'parasol-direct-imports',
		apply: 'serve',
		/**
		 * @this {import('vite').Rollup.PluginContext}
		 * @param {string} code
		 * @param {string} id
		 */
		async transform(code, id) {
			if (id.includes('/node_modules/.vite/') || !/\.(svelte|[cm]?[jt]sx?)(\?|$)/.test(id) || !code.includes('import')) return null
			/** @type {Map<string, Barrel | null | undefined>} */
			const resolveCache = new Map()
			/** @type {Set<number>} */
			let starts
			try {
				starts = new Set(this.parse(code).body.flatMap((node) => (node.type === 'ImportDeclaration' ? [/** @type {any} */ (node).start] : [])))
			} catch {
				return null // not plain JavaScript (yet): left alone
			}
			const result = await splitImports(code, async (source) => {
				if (!source.startsWith('@parasolui/') && !/^\.\.?\/[^.]*$/.test(source)) return null
				if (!resolveCache.has(source)) {
					const r = await this.resolve(source, id, { skipSelf: true })
					resolveCache.set(source, r && !r.external && /\/(index|entries\/[\w-]+)\.ts$/.test(r.id) ? read(r.id) : null)
				}
				return resolveCache.get(source)
			}, starts)
			return result ? { code: result, map: /** @type {null} */ (null) } : null
		},
		/** @param {import('vite').HmrContext} context */
		handleHotUpdate({ file, server }) {
			// An index changed: read it again, and have its importers rewritten again.
			if (barrels.has(file)) {
				barrels.delete(file)
				server.moduleGraph.invalidateAll()
			}
		},
	}
}
