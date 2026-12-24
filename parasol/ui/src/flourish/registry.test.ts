// The flourish registry (packages/ui/flourishes/*.json) matches the code: each
// record is whole, says what it is, names Parasol UI parts, and a piece marked on is on in the kit.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { tokens } from '@parasolui/tokens'

const here = dirname(fileURLToPath(import.meta.url))
const ui = resolve(here, '../..')
const repo = resolve(ui, '../..')
const dir = resolve(ui, 'flourishes')

type Piece = {
	id: string
	name: string
	number: number
	kind: 'token-preset' | 'css' | 'behaviour'
	from: string
	what: string
	applies: string[]
	ios: string
	default: boolean
	proposed?: boolean
	tokens?: Record<string, string>
	css?: string
	code?: string
}

const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
const pieces: [string, Piece][] = files.map((f) => [f, JSON.parse(readFileSync(resolve(dir, f), 'utf8'))])
const on = pieces.map(([, p]) => p).filter((p) => p.default && !p.proposed)

/** What `applies` may name: a part or export in COMPONENTS.md, a .svelte part, or a component folder. */
function kitNames(): Set<string> {
	const names = new Set<string>()
	const md = readFileSync(resolve(ui, 'COMPONENTS.md'), 'utf8')
	for (const row of md.matchAll(/^\| (.+?) \| `/gm)) for (const n of row[1].matchAll(/`([A-Za-z][\w.]*)`/g)) names.add(n[1])
	for (const pkg of ['ui', 'views', 'editor']) {
		for (const f of readdirSync(resolve(repo, 'packages', pkg, 'src'), { recursive: true }) as string[]) {
			const m = /([A-Z]\w*)\.svelte$/.exec(f)
			if (m) names.add(m[1])
		}
	}
	for (const d of readdirSync(resolve(ui, 'src/components'), { withFileTypes: true })) {
		if (d.isDirectory()) names.add(d.name.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase()))
	}
	return names
}

/** An HTML element ("td", "h1–h3"), a class (".parasol-focus") or an attribute selector ("[data-numeric]"). */
const SELECTOR = /^(?:[a-z][a-z0-9]*(?:–[a-z0-9]+)?|\.[a-z][\w-]*|\[[a-z-]+\])$/

/** Words from one app's own screens, which the registry used to name. */
const APP_WORDS = /\b(popup|flows?|inbox|launcher|reader|capture|notion|extension|onboarding|annotator|side panel)\b/i

describe('flourish registry', () => {
	it('has a record per file, each whole', () => {
		expect(pieces.length).toBeGreaterThan(0)
		for (const [file, p] of pieces) {
			expect(p.id, file).toBe(file.replace(/\.json$/, ''))
			for (const key of ['name', 'from', 'what', 'ios'] as const) expect(typeof p[key], `${p.id}.${key}`).toBe('string')
			expect(Number.isInteger(p.number), `${p.id}.number`).toBe(true)
			expect(['token-preset', 'css', 'behaviour'], `${p.id}.kind`).toContain(p.kind)
			expect(p.from, `${p.id}.from`).toMatch(/^polish-gallery:[a-z0-9-]+\/[a-z0-9-]+$/)
			expect(typeof p.default, `${p.id}.default`).toBe('boolean')
		}
	})

	it('numbers are unique, except a piece split in two (same number, same from)', () => {
		const byNumber = Map.groupBy(
			pieces.map(([, p]) => p),
			(p) => p.number,
		)
		for (const [n, group] of byNumber) {
			if (group.length > 1) expect(new Set(group.map((p) => p.from)).size, `#${n}: ${group.map((p) => p.id)}`).toBe(1)
		}
	})

	it('a proposed piece is off and has no code; a written one has what its kind needs', () => {
		for (const [, p] of pieces) {
			if (p.proposed) {
				expect(p.default, `${p.id} is proposed but on`).toBe(false)
				expect([p.tokens, p.css, p.code], `${p.id} is proposed but has code`).toEqual([undefined, undefined, undefined])
				continue
			}
			if (p.kind === 'token-preset') expect(Object.keys(p.tokens ?? {}).length, `${p.id}.tokens`).toBeGreaterThan(0)
			if (p.kind === 'css') expect(p.css, `${p.id}.css`).toBeTruthy()
			if (p.kind === 'behaviour') expect(p.code, `${p.id}.code`).toBeTruthy()
			if (p.css) expect(existsSync(resolve(dir, p.css)), `${p.id}: ${p.css}`).toBe(true)
			if (p.code) expect(existsSync(resolve(repo, p.code)), `${p.id}: ${p.code}`).toBe(true)
		}
	})

	it('applies names Parasol UI parts, not an app’s screens', () => {
		const names = kitNames()
		for (const [, p] of pieces) {
			expect(p.applies.length, `${p.id}.applies`).toBeGreaterThan(0)
			for (const name of p.applies) {
				expect(APP_WORDS.test(name), `${p.id}.applies: "${name}"`).toBe(false)
				expect(names.has(name) || SELECTOR.test(name), `${p.id}.applies: "${name}" isn't a Parasol UI part`).toBe(true)
			}
		}
	})

	it('styles/flourishes.css loads exactly the stylesheets of the pieces that are on', () => {
		const sheet = readFileSync(resolve(ui, 'styles/flourishes.css'), 'utf8')
		const loaded = [...sheet.matchAll(/^@import '\.\.\/flourishes\/([\w-]+\.css)' layer\(flourish\);$/gm)].map((m) => m[1])
		const want = on.filter((p) => p.css).map((p) => p.css!)
		expect([...loaded].sort()).toEqual([...want].sort())
		expect(readFileSync(resolve(ui, 'styles/parasol.css'), 'utf8')).toContain("@import './flourishes.css';")
	})

	it('every stylesheet can be switched off by its id', () => {
		for (const [, p] of pieces) {
			if (!p.css) continue
			const css = readFileSync(resolve(dir, p.css), 'utf8')
			expect(css, p.id).toContain(`:where(:root:not([data-parasol-flourish-off~='${p.id}'])) {`)
			// `@scope` would do the same but restyle slowly in WebKit (flourishes/README.md).
			expect(css, p.id).not.toContain('@scope')
			// Every style rule is nested inside it: nothing but @property/@keyframes/@supports and comments before it.
			const before = css.slice(0, css.indexOf(':where(:root')).replace(/\/\*[\s\S]*?\*\//g, '')
			expect(before.replace(/@(property|keyframes)[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, '').replace(/@supports[^{]*\{/, '').trim(), p.id).toBe('')
		}
	})

	it('a token preset that is on is in the token sources', () => {
		const all = tokens as Record<string, { values: Record<string, string> }>
		for (const p of on.filter((p) => p.kind === 'token-preset')) {
			for (const [path, value] of Object.entries(p.tokens!)) {
				expect(all[path], `${p.id}: ${path}`).toBeDefined()
				const ref = /^\{(.+)\}$/.exec(value)
				expect(all[path].values.light, `${p.id}: ${path}`).toBe(ref ? all[ref[1]].values.light : value)
			}
		}
	})

	it('the shipped flourishes are on', () => {
		for (const id of ['spring-easing', 'duration-ladder', 'copy-morph', 'press-scale', 'edge-fade', 'text-wrap', 'tabular']) {
			expect(on.map((p) => p.id), id).toContain(id)
		}
		for (const id of ['view-transition', 'undo-toast', 'skeleton', 'lightbox', 'live-region', 'focus-return', 'tooltip-grouping', 'stream-reveal']) {
			expect(pieces.find(([, p]) => p.id === id)?.[1].proposed, `${id} is built`).toBeUndefined()
		}
	})
})
