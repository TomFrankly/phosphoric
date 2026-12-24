// @vitest-environment node
// The kit's Vite plugin with `theme`: the page's map of theme files (each theme's address as the build named it) and the
// boot script, in that order, at the top of <head>.
import { describe, expect, it } from 'vitest'
import { parasol, themeBootHash } from '../vite.mjs'
import { themeBootScript } from '../theme-boot.mjs'
import { createHash } from 'node:crypto'

type Tag = { tag: string; attrs?: Record<string, string>; children: string }
const html = (base: string, bundle?: Record<string, unknown>) => {
	const plugin = parasol({ theme: { key: 'a:theme' } }) as any
	plugin.configResolved({ base })
	return plugin.transformIndexHtml.handler('', { bundle }) as Tag[]
}
const asset = (fileName: string, original: string) => ({ type: 'asset', fileName, originalFileNames: [original] })

describe('parasol({ theme })', () => {
	it('writes each theme file’s built address, then the boot script', () => {
		const [map, script] = html('/', {
			a: asset('assets/nordDark-abc.css', '../../packages/tokens/generated/themes/nordDark.css'),
			b: asset('assets/index-x.css', 'src/app.css'),
			c: { type: 'chunk', fileName: 'assets/index.js' },
		})
		expect(map.attrs).toEqual({ type: 'application/json', id: 'parasol-theme-sheets' })
		expect(JSON.parse(map.children)).toEqual({ sheets: { nordDark: '/assets/nordDark-abc.css' }, origins: [] })
		expect(script.children).toBe(themeBootScript({ key: 'a:theme' }))
	})

	it('names a build’s other origin, for a base on another host', () => {
		const [map] = html('https://cdn.test/app/', { a: asset('assets/sepia-1.css', 'node_modules/@parasolui/tokens/generated/themes/sepia.css') })
		expect(JSON.parse(map.children)).toEqual({ sheets: { sepia: 'https://cdn.test/app/assets/sepia-1.css' }, origins: ['https://cdn.test'] })
	})

	it('on the dev server, serves every theme file but Light and Dark from the tokens', () => {
		const sheets = JSON.parse(html('/')[0].children).sheets as Record<string, string>
		expect(sheets.nordDark).toMatch(/^\/@fs\/.*\/themes\/nordDark\.css$/)
		expect(sheets.light).toBeUndefined()
		expect(Object.keys(sheets).length).toBeGreaterThan(30)
	})

	it('gives the boot script’s hash for a Content Security Policy', () => {
		const sha = createHash('sha256').update(themeBootScript({ key: 'a:theme' })).digest('base64')
		expect(themeBootHash({ key: 'a:theme' })).toBe(`'sha256-${sha}'`)
	})
})
