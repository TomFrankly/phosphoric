// The format bar stays inside the editor's pane and hides while its selection is scrolled out.
import { afterEach, describe, expect, it } from 'vitest'
import { fixedAt, floating, paneArea, placeBar, windowArea } from './floating'

afterEach(() => document.body.replaceChildren())

/** Gives `el` a layout jsdom doesn't: its box and how much its content overflows. */
function lay(el: HTMLElement, r: { left: number; top: number; width: number; height: number }, content: { width: number; height: number }, overflow = 'auto') {
	el.style.overflowX = overflow
	el.style.overflowY = overflow
	el.getBoundingClientRect = () => new DOMRect(r.left, r.top, r.width, r.height)
	for (const [k, v] of Object.entries({ clientWidth: r.width, clientHeight: r.height, scrollWidth: content.width, scrollHeight: content.height, clientTop: 0, clientLeft: 0 }))
		Object.defineProperty(el, k, { configurable: true, value: v })
}

describe('the pane area', () => {
	it('is the window less a scrolling pane around the editor', () => {
		const pane = document.createElement('div')
		const editor = document.createElement('div')
		pane.append(editor)
		document.body.append(pane)
		lay(pane, { left: 100, top: 80, width: 600, height: 500 }, { width: 600, height: 2000 })
		expect(paneArea(editor)).toEqual({ left: 0, top: 80, right: window.innerWidth, bottom: 580 })
	})

	it('a pane that only scrolls sideways (a code block) doesn’t box it in from above and below', () => {
		const pane = document.createElement('div')
		const editor = document.createElement('div')
		pane.append(editor)
		document.body.append(pane)
		lay(pane, { left: 100, top: 80, width: 600, height: 500 }, { width: 900, height: 500 })
		expect(paneArea(editor)).toEqual({ left: 100, top: 0, right: 700, bottom: window.innerHeight })
	})

	it('a pane whose content fits, or that doesn’t clip, is no edge', () => {
		const pane = document.createElement('div')
		document.body.append(pane)
		lay(pane, { left: 100, top: 80, width: 600, height: 500 }, { width: 600, height: 500 })
		expect(paneArea(pane)).toEqual({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })
		lay(pane, { left: 100, top: 80, width: 600, height: 500 }, { width: 600, height: 2000 }, 'visible')
		expect(paneArea(pane)).toEqual({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })
	})
})

describe('placing the bar', () => {
	const area = { left: 0, top: 100, right: 800, bottom: 600 }
	const size = { width: 200, height: 32 }

	it('centered above the selection when there’s room in the pane', () => {
		expect(placeBar({ left: 300, right: 400, top: 300, bottom: 320 }, area, size, 40)).toEqual({ left: 250, top: 260, hidden: false })
	})

	it('below it when above would be over the app’s header (outside the pane), not just the window’s top', () => {
		expect(placeBar({ left: 300, right: 400, top: 120, bottom: 140 }, area, size, 40)).toEqual({ left: 250, top: 146, hidden: false })
	})

	it('kept inside the pane’s sides', () => {
		expect(placeBar({ left: 0, right: 20, top: 300, bottom: 320 }, area, size, 40).left).toBe(8)
		expect(placeBar({ left: 780, right: 800, top: 300, bottom: 320 }, area, size, 40).left).toBe(592)
	})

	it('hidden while the selection is scrolled out of the pane, above or below', () => {
		expect(placeBar({ left: 300, right: 400, top: 60, bottom: 80 }, area, size, 40).hidden).toBe(true)
		expect(placeBar({ left: 300, right: 400, top: 620, bottom: 640 }, area, size, 40).hidden).toBe(true)
	})
})

// The floating menus are drawn at the shell's root, so they're marked to take the paper's
// look when their page asks for paper menus.
function page(menus: 'app' | 'paper') {
	const desktop = document.body.appendChild(document.createElement('div'))
	desktop.className = 'parasol-desktop'
	const sheet = desktop.appendChild(document.createElement('div'))
	sheet.setAttribute('data-parasol-paper-sheet', '')
	sheet.setAttribute('data-parasol-paper-tone', 'sepia')
	sheet.setAttribute('data-parasol-paper-menus', menus)
	const editor = sheet.appendChild(document.createElement('div'))
	return { desktop, editor }
}

describe('floating menus on a paper sheet', () => {
	it('are drawn at the shell root and marked with the sheet tone when it asks for paper menus', () => {
		const { desktop, editor } = page('paper')
		const bar = document.createElement('div')
		const action = floating(bar, editor)
		expect(bar.parentElement).toBe(desktop)
		expect(bar.hasAttribute('data-parasol-paper-menu')).toBe(true)
		expect(bar.getAttribute('data-parasol-paper-tone')).toBe('sepia')
		action.destroy()
		expect(bar.isConnected).toBe(false)
	})

	it('keep the app theme by default', () => {
		const { editor } = page('app')
		const bar = document.createElement('div')
		floating(bar, editor)
		expect(bar.hasAttribute('data-parasol-paper-menu')).toBe(false)
	})
})

describe('in an embedded shell', () => {
	it('keeps the area inside the DesktopShell around the editor', () => {
		const shell = document.body.appendChild(document.createElement('div'))
		shell.dataset.parasolDesktopShell = ''
		shell.getBoundingClientRect = () => new DOMRect(100, 300, 348, 400)
		const editor = shell.appendChild(document.createElement('div'))
		expect(windowArea(editor)).toEqual({ left: 100, top: 300, right: 448, bottom: Math.min(700, window.innerHeight) })
		expect(paneArea(editor).left).toBe(100)
		expect(windowArea(document.body.appendChild(document.createElement('div')))).toEqual({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })
	})

	it('places a menu against a contained frame around the shell, not the window', () => {
		const frame = document.body.appendChild(document.createElement('div'))
		frame.style.contain = 'strict'
		frame.getBoundingClientRect = () => new DOMRect(161, 272, 800, 600)
		const shell = frame.appendChild(document.createElement('div'))
		shell.className = 'parasol-desktop'
		const editor = shell.appendChild(document.createElement('div'))
		// The caret at (661, 502) in the window is (500, 230) in the frame.
		expect(fixedAt(editor, 661, 502)).toBe('left:500px;top:230px')
		expect(fixedAt(document.body.appendChild(document.createElement('div')), 661, 502)).toBe('left:661px;top:502px')
	})
})
