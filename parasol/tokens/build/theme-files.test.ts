/**
 * The per-theme files (css.ts emitThemeFiles, with each theme's hues after its tokens): base.css with one theme's file
 * declares exactly what tokens.css, aliases.css and hues.css declare for that theme, so an app that loads only the theme
 * on screen draws the same.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { baseThemes, themeInfo, themes } from '../generated/themes'
import { cascade, parseCss } from './__fixtures__/cascade.test-helper'
import { THEME_BASE_FILE, THEME_FILES_MARKER, themeFileOf } from './index'

const generated = (name: string) => readFileSync(resolve(__dirname, '../generated', name), 'utf8')
const all = generated('tokens.css') + '\n' + generated('aliases.css') + '\n' + generated('hues.css')
const base = generated(THEME_BASE_FILE).replace(THEME_FILES_MARKER, '')
const BASE: readonly string[] = baseThemes
const sheetOf = (t: string) => (BASE.includes(t) ? '' : generated(themeFileOf(t)))

/** Splits a selector list on its top-level commas. */
function splitTop(list: string): string[] {
	const out: string[] = []
	let depth = 0
	let start = 0
	for (let i = 0; i < list.length; i++) {
		if (list[i] === '(') depth++
		else if (list[i] === ')') depth--
		else if (list[i] === ',' && depth === 0) {
			out.push(list.slice(start, i))
			start = i + 1
		}
	}
	return [...out, list.slice(start)]
}

/** A high contrast theme's state edges: the all-in-one scopes them to every such theme in one `:is()`, each file to its own. */
const HIGH_EDGES = /^:is\(:root\.parasol-highContrast/

/** Every declaration as `wrapper > selector { name: value }`, one per selector, comments and whitespace dropped. */
function declarations(css: string): string[] {
	css = css.replace(/\/\*[\s\S]*?\*\//g, '')
	const out: string[] = []
	const walk = (text: string, wrap: string) => {
		let i = 0
		while (i < text.length) {
			const open = text.indexOf('{', i)
			if (open < 0) break
			const head = text.slice(i, open).trim()
			let depth = 0
			let close = open
			for (; close < text.length; close++) {
				if (text[close] === '{') depth++
				else if (text[close] === '}' && --depth === 0) break
			}
			const body = text.slice(open + 1, close)
			if (head.startsWith('@')) walk(body, `${wrap}${head.replace(/\s+/g, ' ')} > `)
			else if (body.includes('{')) walk(body, wrap)
			else {
				const decls = body.split(';').map((d) => d.trim().replace(/\s+/g, ' ')).filter(Boolean)
				const selectors = splitTop(head).map((s) => s.trim().replace(/\s+/g, ' '))
				for (const s of selectors) for (const d of decls) out.push(`${wrap}${s} { ${d} }`)
			}
			i = close + 1
		}
	}
	walk(css, '')
	return out.sort()
}

/** The classes a theme puts on <html> (theme.svelte.ts). */
function rootClasses(t: string): string[] {
	const mode = (themeInfo as Record<string, { scheme: string }>)[t].scheme === 'dark' ? 'dark-mode' : 'light-mode'
	return t === 'light' ? [mode] : t === 'dark' ? [mode, 'parasol-dark'] : [mode, `parasol-${t}`, `${t}-mode`]
}

describe('per-theme token files', () => {
	it('declare, between them, exactly what tokens.css, aliases.css and hues.css declare', () => {
		const split = [base, ...themes.filter((t) => !BASE.includes(t)).map(sheetOf)].join('\n')
		const plain = (list: string[]) => list.filter((d) => !HIGH_EDGES.test(d))
		expect(plain(declarations(split))).toEqual(plain(declarations(all)))
		// The edges: one copy in each high contrast theme's file, scoped to that theme.
		const high = themes.filter((t) => t.startsWith('highContrast'))
		const edges = (list: string[]) => list.filter((d) => HIGH_EDGES.test(d)).length
		expect(edges(declarations(split))).toBe(edges(declarations(all)) * high.length)
		for (const t of high) expect(sheetOf(t)).toContain(`:is(:root.parasol-${t}, .${t}-mode, .ui-lab-${t}) `)
	})

	it.each(themes.map((t) => [t]))('%s: base.css and its file compute what the all-in-one does on <html>', (t) => {
		const want = cascade(parseCss(all), rootClasses(t))
		const got = cascade(parseCss(base + '\n' + sheetOf(t)), rootClasses(t))
		expect([...got.keys()].sort()).toEqual([...want.keys()].sort())
		for (const [name, d] of want) expect(got.get(name)?.value, name).toBe(d.value)
	})

	it('keep each theme to its own file, and base.css to Light and Dark', () => {
		expect(BASE).toEqual(['light', 'dark'])
		for (const t of themes) {
			if (BASE.includes(t)) continue
			const other = themes.find((o) => o !== t && !BASE.includes(o))!
			expect(sheetOf(t)).not.toContain(`.parasol-${other} `)
			expect(sheetOf(t)).not.toContain(`.parasol-${other},`)
			expect(base).not.toContain(`.parasol-${t},`)
			expect(base).not.toContain(`.parasol-${t} `)
			expect(existsSync(resolve(__dirname, '../generated', themeFileOf(t))), t).toBe(true)
		}
		expect(base).toContain(':root.parasol-dark')
		expect(generated(THEME_BASE_FILE)).toContain(THEME_FILES_MARKER)
		expect(all).not.toContain('--parasol-theme-files')
		for (const t of BASE) expect(existsSync(resolve(__dirname, '../generated', themeFileOf(t))), `${t} has no file of its own`).toBe(false)
	})
})
