/**
 * Every focus rule in the kit takes its colours from the theme (design rules 8 and 24):
 * a focus ring reads --parasol-focus-ring-color, a text field's halo --parasol-focus-field-ring. A rule
 * that drew focus in `var(--ring)` (the strong foreground), `--primary-text`, the older
 * `--input-ring` or a picked colour stayed blue or black in Yin and Yang, whatever the theme said.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const repo = join(__dirname, '..', '..', '..')
const ROOTS = ['packages/ui/src', 'packages/ui/styles', 'packages/views/src', 'packages/editor/src', 'packages/editor/styles']

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name)
		if (statSync(path).isDirectory()) return files(path)
		return /\.(svelte|css)$/.test(name) ? [path] : []
	})
}

/** The CSS of a file: the whole of a .css file, the <style> blocks of a .svelte one, comments blanked. */
function cssOf(path: string): string {
	const text = readFileSync(path, 'utf8')
	const css = path.endsWith('.css') ? text : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
	return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** A declaration that paints focus: the outline, a box-shadow ring, or a resize edge's fill. */
const PAINT = /(?:^|[;{\s])(outline(?:-color)?|box-shadow|background(?:-color)?)\s*:\s*([^;}]*)/g
/** Colours a focus rule must not use: the shadcn ring, the brand tone, the older halo name, a literal colour. */
const OFF_THEME = /var\(--ring\)|var\(--primary-text\)|var\(--input-ring\)|#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/i

describe('focus rules read the theme tokens', () => {
	it('no focus rule in the kit paints with a colour outside --parasol-focus-ring-color / --parasol-focus-field-ring', () => {
		const found: string[] = []
		for (const root of ROOTS) {
			for (const path of files(join(repo, root))) {
				// Innermost rules only: a selector up to its `{`, then declarations with no nested block.
				for (const m of cssOf(path).matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
					const selector = m[1].trim()
					if (!/:focus(?:-visible|-within)?\b/.test(selector)) continue
					for (const d of m[2].matchAll(PAINT)) {
						if (d[1].startsWith('background') && !/::after|::before/.test(selector)) continue
						if (OFF_THEME.test(d[2])) found.push(`${relative(repo, path)}: ${selector.replace(/\s+/g, ' ')} { ${d[1]}: ${d[2].trim()} }`)
					}
				}
			}
		}
		expect(found).toEqual([])
	})

	it('the kit field halo and its Tailwind color read the theme field ring', () => {
		const kit = readFileSync(join(repo, 'packages/ui/styles/kit.css'), 'utf8')
		expect(kit).toMatch(/--parasol-input-ring:\s*var\(--parasol-focus-field-ring\)/)
		expect(kit).toMatch(/--parasol-input-ring-width:\s*var\(--parasol-focus-ring-field-width\)/)
		expect(kit).toMatch(/--color-input-ring:\s*var\(--parasol-focus-field-ring\)/)
	})
})
