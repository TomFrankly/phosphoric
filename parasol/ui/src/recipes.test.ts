/**
 * RECIPES.md shows each file in `recipes/` whole, so the code a builder copies is code that
 * `npm run check` compiles. A file is shown as a ```svelte block right after a
 * `<!-- recipe: <file> -->` line. Fails when a block differs from its file, names a file that isn't
 * there, or a recipe file isn't shown.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const PKG = join(__dirname, '..')
const DIR = join(PKG, 'recipes')
const doc = readFileSync(join(PKG, 'RECIPES.md'), 'utf8')

/** Each `<!-- recipe: file -->` and the fenced block that follows it. */
function shown(text: string): Map<string, string> {
	const out = new Map<string, string>()
	for (const m of text.matchAll(/<!-- recipe: ([\w.-]+) -->\n```svelte\n([\s\S]*?)\n```/g)) out.set(m[1], m[2])
	return out
}

describe('RECIPES.md', () => {
	const blocks = shown(doc)
	const files = readdirSync(DIR).filter((f) => f.endsWith('.svelte'))

	it('shows every recipe file', () => {
		expect(files.filter((f) => !blocks.has(f))).toEqual([])
	})

	it('names only recipe files that exist', () => {
		expect([...blocks.keys()].filter((f) => !existsSync(join(DIR, f)))).toEqual([])
	})

	it.each(files)('shows %s as it is', (file) => {
		expect(blocks.get(file), `copy recipes/${file} into RECIPES.md`).toBe(readFileSync(join(DIR, file), 'utf8').trimEnd())
	})
})
