/** The base icon set (assets/icons/base.json): icons apps reached for and had to fetch are in it. */
import { describe, expect, it } from 'vitest'
import base from '../assets/icons/base.json'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { themeInfo } from '@parasolui/tokens/themes'

const icons = base as Record<string, { body: string; width?: number; height?: number }>

describe('base icons', () => {
	it.each(['lucide:replace', 'lucide:corner-down-right', 'lucide:shield-question', 'lucide:replace-all', 'lucide:target'])('has %s as a 24px Lucide line icon', (name) => {
		expect(icons[name]).toMatchObject({ width: 24, height: 24 })
		expect(icons[name].body).toContain('stroke="currentColor"')
	})
	// Without a size Iconify draws an icon in a 16×16 box, which crops a 24px Lucide icon.
	it('gives every icon its size', () => {
		expect(Object.keys(icons).filter((n) => !icons[n].width || !icons[n].height)).toEqual([])
	})
})

// What the kit itself draws (every package's `lucide:` names, the views' VIEW_ICONS,
// the board's TASK_ICONS, the themes' icons) is in the base set, so an app that registers it never
// fetches one of them from Iconify when it's first drawn.
describe('the icons the packages draw', () => {
	const repo = join(__dirname, '..', '..', '..')
	const files = (dir: string): string[] =>
		readdirSync(dir).flatMap((n) => (n === 'node_modules' ? [] : statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : /\.(ts|svelte|js|mjs)$/.test(n) && !/\.test\.(ts|svelte)$/.test(n) ? [join(dir, n)] : []))
	const dirs = readdirSync(join(repo, 'packages')).flatMap((p) => ['src', 'generated'].map((d) => join(repo, 'packages', p, d)).filter((d) => existsSync(d)))
	const drawn = new Set(dirs.flatMap(files).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/['"`](lucide:[a-z0-9-]+)['"`]/g)].map((m) => m[1])))
	it('are all in it', () => {
		expect([...drawn].filter((n) => !icons[n])).toEqual([])
	})
	it('VIEW_ICONS, TASK_ICONS and the themes’ icons are among them', () => {
		// Read from their files: @parasolui/ui doesn't depend on the views or the board.
		// A package that isn't in this repo (the task board, in a copy without it) lists nothing.
		const list = (file: string, name: string) => [...(new RegExp(`${name} = \\[([^\\]]*)\\]`).exec(existsSync(join(repo, file)) ? readFileSync(join(repo, file), 'utf8') : '')?.[1] ?? '').matchAll(/'([a-z0-9-]+)'/g)].map((m) => `lucide:${m[1]}`)
		const listed = [...list('packages/views/src/icons.ts', 'VIEW_ICONS'), ...list('packages/tasks/src/icons.ts', 'TASK_ICONS')]
		expect(listed.length).toBeGreaterThan(40)
		const themed = Object.values(themeInfo).map((t) => t.icon)
		expect([...listed, ...themed].filter((n) => !icons[n])).toEqual([])
	})
})
