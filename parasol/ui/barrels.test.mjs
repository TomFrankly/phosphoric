// @vitest-environment node
// The dev server's direct imports (barrels.mjs). A .mjs test, as barrels.mjs is plain JavaScript.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseAst } from 'vite'
import { declaredExports, directImports, readBarrel, splitImports } from './barrels.mjs'

const INDEX = `/** The parts. */
export { default as Button } from './Button.svelte'
export { cn, type Tone } from './utils'
import Item from './Item.svelte'
import { tip as tooltip } from './tip.svelte'
export { Item, tooltip }
export type { Props } from './types'
export * from './more'
`

describe('readBarrel', () => {
	it('maps each name an index re-exports to its file', () => {
		const names = readBarrel(INDEX)
		expect(Object.fromEntries(names)).toEqual({
			Button: { from: './Button.svelte', name: 'default' },
			cn: { from: './utils', name: 'cn' },
			Item: { from: './Item.svelte', name: 'default' },
			tooltip: { from: './tip.svelte', name: 'tip' },
		})
	})

	it('reads nothing from an index that does more than re-export', () => {
		expect(readBarrel(`${INDEX}\nexport const size = 3`)).toBeNull()
		expect(readBarrel(`import { a } from './a'\nexport { a, b }`)).toBeNull()
	})
})

describe('splitImports', () => {
	const barrel = { file: '/kit/src/index.ts', names: readBarrel(`${INDEX}\nexport { clsx } from 'clsx'`) }
	const barrelOf = async (source) => (source === '@kit' ? barrel : null)

	it('imports each name from its own file, and keeps the rest on the index', async () => {
		const code = `import { Button, tooltip as tip, other, clsx, type Props } from '@kit'\nimport { x } from './x'\nrun()`
		expect(await splitImports(code, barrelOf)).toBe(
			`import Button from "/kit/src/Button.svelte"; import { tip } from "/kit/src/tip.svelte"; import { other, clsx } from '@kit';\nimport { x } from './x'\nrun()`,
		)
	})

	it('keeps the line count of an import that spans lines', async () => {
		const code = `import {\n\tButton,\n\tcn,\n} from '@kit'\nrun()`
		const out = await splitImports(code, barrelOf)
		expect(out.split('\n').length).toBe(code.split('\n').length)
		expect(out).toContain('import { cn } from "/kit/src/utils";')
	})

	it('leaves code with no index imports alone', async () => {
		expect(await splitImports(`import { x } from './x'`, barrelOf)).toBeNull()
	})
})

describe('declaredExports', () => {
	it('lists the names a module declares and exports', () => {
		expect(declaredExports(`export function a() {}\nexport async function b() {}\nexport const c = 1\nexport class D {}\nconst e = 2\n// export const f = 3\nexport type G = 1`)).toEqual(['a', 'b', 'c', 'D'])
	})
})

describe('directImports', () => {
	it('imports names from the files an index re-exports with export *', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'barrels-'))
		writeFileSync(join(dir, 'index.ts'), `export * from './model'\nexport * from './more'\nexport { find } from './find'\n`)
		writeFileSync(join(dir, 'model.ts'), `export function once() {}\nexport const both = 1\n`)
		writeFileSync(join(dir, 'more.ts'), `export const both = 2\nexport function find() {}\n`)
		const plugin = directImports()
		const context = { resolve: async () => ({ id: join(dir, 'index.ts') }), parse: parseAst }
		const out = await plugin.transform.call(context, `import { once, both, find } from '@parasolui/kit'`, '/app/a.ts')
		expect(out?.code).toBe(`import { once } from "${join(dir, 'model.ts')}"; import { find } from "${join(dir, 'find')}"; import { both } from '@parasolui/kit';`)
	})

	it('leaves an import inside a string as it is', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'barrels-'))
		writeFileSync(join(dir, 'index.ts'), `export { find } from './find'\n`)
		const plugin = directImports()
		const context = { resolve: async () => ({ id: join(dir, 'index.ts') }), parse: parseAst }
		const code = `import { find } from '@parasolui/kit'\nconst sample = \`import { find } from '@parasolui/kit'\``
		const out = await plugin.transform.call(context, code, '/app/a.ts')
		expect(out?.code).toBe(`import { find } from "${join(dir, 'find')}";\nconst sample = \`import { find } from '@parasolui/kit'\``)
	})
})
