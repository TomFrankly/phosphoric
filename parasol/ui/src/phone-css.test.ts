// CSS can't read `viewport.phone`, so a stylesheet writes the phone width out. This fails when one
// differs from the token (tokens/viewport.json), which would give a window between the two widths the
// phone's markup without its styles. A query about how much fits (a tile grid, a picture's margin) has
// any width it likes, in a file with no phone markup, written without the .98 of a size class.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { below, BREAKPOINTS } from '@parasolui/tokens/viewport'
import { expect, it } from 'vitest'

const packages = join(__dirname, '..', '..')
const sizeClasses = Object.values(BREAKPOINTS).flatMap((px) => [below(px), `(min-width: ${px}px)`])
/** The file draws or styles something by the window's size class. */
const PHONE = /viewport\.(phone|compact|size)\b|onPhoneSheet|data-phone-/

it('every phone width in the kit’s CSS is the token’s', () => {
	const files = readdirSync(packages).flatMap((pkg) =>
		['src', 'styles'].flatMap((dir) => {
			const root = join(packages, pkg, dir)
			try {
				return readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(css|svelte)$/.test(f)).map((f) => join(root, f))
			} catch {
				return []
			}
		}),
	)
	const seen: string[] = []
	const wrong: string[] = []
	for (const file of files) {
		const text = readFileSync(file, 'utf8')
		for (const [, query] of text.matchAll(/@media([^{;]*)\{/g))
			for (const [width] of query.matchAll(/\((?:min|max)-width:[^)]*\)|\([^()]*\bwidth\s*[<>][^)]*\)/g)) {
				if (!PHONE.test(text) && !/\.98px/.test(width)) continue
				const where = `${relative(packages, file)}: ${width}`
				seen.push(where)
				if (!sizeClasses.includes(width)) wrong.push(where)
			}
	}
	expect(seen.length, 'it reads the kit’s CSS').toBeGreaterThan(5)
	expect(wrong, `use ${sizeClasses[0]}`).toEqual([])
})
