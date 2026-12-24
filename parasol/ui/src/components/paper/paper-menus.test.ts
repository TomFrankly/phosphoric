// In Paper mode, menus opened from text on a sheet that asks for paper menus take the
// paper's look (they're marked, and paper.css gives marked menus the sheet's tokens).
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import Fixture from './PaperMenuFixture.test.svelte'
import { markPaperMenu, paperMenu, paperScopeOf } from '../../paper-menus'

afterEach(() => {
	cleanup()
	document.body.innerHTML = ''
})

function sheet(menus: string | null, tone = 'white') {
	const s = document.createElement('div')
	s.setAttribute('data-parasol-paper-sheet', '')
	s.setAttribute('data-parasol-paper-tone', tone)
	if (menus) s.setAttribute('data-parasol-paper-menus', menus)
	const text = s.appendChild(document.createElement('p'))
	document.body.append(s)
	return { s, text }
}

describe('markPaperMenu', () => {
	it('marks a menu opened from a sheet asking for paper menus, with its tone, and undoes it', () => {
		const { text } = sheet('paper', 'sepia')
		const menu = document.body.appendChild(document.createElement('div'))
		const undo = markPaperMenu(menu, text)
		expect(menu.hasAttribute('data-parasol-paper-menu')).toBe(true)
		expect(menu.getAttribute('data-parasol-paper-tone')).toBe('sepia')
		undo()
		expect(menu.hasAttribute('data-parasol-paper-menu')).toBe(false)
		expect(menu.hasAttribute('data-parasol-paper-tone')).toBe(false)
	})

	it('gives menus the paper by default, and leaves them in the app theme with "app"', () => {
		for (const [menus, marked] of [[null, true], ['app', false]] as const) {
			const { text } = sheet(menus)
			const menu = document.body.appendChild(document.createElement('div'))
			markPaperMenu(menu, text)
			expect(menu.hasAttribute('data-parasol-paper-menu')).toBe(marked)
			document.body.replaceChildren()
		}
	})

	it('leaves a menu opened off the sheet alone', () => {
		sheet('paper')
		const bar = document.body.appendChild(document.createElement('button'))
		const menu = document.body.appendChild(document.createElement('div'))
		markPaperMenu(menu, bar)
		expect(menu.hasAttribute('data-parasol-paper-menu')).toBe(false)
		expect(markPaperMenu(menu, null)).toBeTypeOf('function')
	})

	it('marks a menu opened from a marked menu (a submenu, the color panel)', () => {
		const { text } = sheet('paper', 'sepia')
		const menu = document.body.appendChild(document.createElement('div'))
		markPaperMenu(menu, text)
		const row = menu.appendChild(document.createElement('button'))
		const sub = document.body.appendChild(document.createElement('div'))
		markPaperMenu(sub, row)
		expect(paperScopeOf(row)).toBe(menu)
		expect(sub.getAttribute('data-parasol-paper-tone')).toBe('sepia')
	})
})

describe('paperMenu', () => {
	it('finds what a menu opened at a point was opened over', () => {
		const { text } = sheet('paper')
		const menu = document.body.appendChild(document.createElement('div'))
		const doc = document as Document & { elementsFromPoint: (x: number, y: number) => Element[] }
		const was = doc.elementsFromPoint
		doc.elementsFromPoint = () => [menu, text, document.body]
		try {
			const at = { getBoundingClientRect: () => new DOMRect(40, 40, 0, 0) }
			const undo = paperMenu(() => at)(menu)
			expect(menu.hasAttribute('data-parasol-paper-menu')).toBe(true)
			if (typeof undo === 'function') undo()
		} finally {
			doc.elementsFromPoint = was
		}
	})

	it('marks a kit dropdown opened from the sheet, not one opened from the top bar', async () => {
		render(Fixture, { menus: 'paper', tone: 'sepia' })
		await tick()
		const onSheet = await screen.findByTestId('sheet-menu')
		const inBar = await screen.findByTestId('bar-menu')
		expect(onSheet.hasAttribute('data-parasol-paper-menu')).toBe(true)
		expect(onSheet.getAttribute('data-parasol-paper-tone')).toBe('sepia')
		expect(inBar.hasAttribute('data-parasol-paper-menu')).toBe(false)
	})

	it('keeps kit menus in the app theme when the sheet says "app"', async () => {
		render(Fixture, { menus: 'app' })
		await tick()
		expect((await screen.findByTestId('sheet-menu')).hasAttribute('data-parasol-paper-menu')).toBe(false)
	})
})

describe('paper.css', () => {
	const css = readFileSync(resolve(__dirname, 'paper.css'), 'utf8')
	it('gives marked menus the sheet tokens, both tones, and the menu tokens', () => {
		expect(css).toContain(':is([data-parasol-paper-sheet], [data-parasol-paper-menu]) {')
		expect(css).toContain(":is([data-parasol-paper-sheet], [data-parasol-paper-menu])[data-parasol-paper-tone='sepia']")
		for (const token of ['--color-parasol-menu-bg', '--color-parasol-menu-border', '--color-parasol-menu-highlight', '--popover', '--parasol-elevation-popover-ring'])
			expect(css).toMatch(new RegExp(`\\[data-parasol-paper-menu\\]\\) \\{[^}]*${token}:`))
	})
})
