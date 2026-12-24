// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { MENU_OPEN_ATTR, behindOpenMenu, blockBehindMenu, openMenu } from './openMenu'

afterEach(() => {
	document.body.innerHTML = ''
	document.documentElement.removeAttribute(MENU_OPEN_ATTR)
})

const flush = () => new Promise((resolve) => setTimeout(resolve))

describe('openMenu', () => {
	it('finds an open menu, not a closing or static one', () => {
		document.body.innerHTML = `
			<div data-parasol-menu data-slot="destination-list"></div>
			<div data-parasol-menu data-state="closed"></div>`
		expect(openMenu()).toBeNull()
		document.body.insertAdjacentHTML('beforeend', '<div id="m" data-parasol-menu data-state="open"></div>')
		expect(openMenu()?.id).toBe('m')
	})

	it('puts everything but the open menu behind it', () => {
		document.body.innerHTML = `
			<button id="dock"></button>
			<div data-parasol-menu data-state="open"><div id="item"></div></div>`
		expect(behindOpenMenu(document.getElementById('dock'))).toBe(true)
		expect(behindOpenMenu(null)).toBe(true)
		expect(behindOpenMenu(document.getElementById('item'))).toBe(false)
	})

	it('is nothing behind when no menu is open', () => {
		document.body.innerHTML = '<button id="dock"></button>'
		expect(behindOpenMenu(document.getElementById('dock'))).toBe(false)
	})
})

describe('blockBehindMenu', () => {
	const marked = () => document.documentElement.hasAttribute(MENU_OPEN_ATTR)

	it('marks <html> while a menu is open, until the last one closes or goes', async () => {
		document.body.innerHTML = `
			<div id="a" data-parasol-menu data-state="open"></div>
			<div id="b" data-parasol-menu data-state="open"></div>`
		const a = document.getElementById('a')!
		const b = document.getElementById('b')!
		const stopA = blockBehindMenu(a)
		const stopB = blockBehindMenu(b)
		expect(marked()).toBe(true)
		a.setAttribute('data-state', 'closed')
		await flush()
		expect(marked()).toBe(true)
		stopB()
		expect(marked()).toBe(false)
		a.setAttribute('data-state', 'open')
		await flush()
		expect(marked()).toBe(true)
		stopA()
		expect(marked()).toBe(false)
	})

	it('leaves the page alone for the combobox and the context menu', () => {
		document.body.innerHTML = `
			<div id="c" data-parasol-menu data-state="open" data-slot="combobox-content"></div>
			<div id="x" data-parasol-menu data-state="open" data-parasol-context-menu></div>`
		blockBehindMenu(document.getElementById('c')!)
		blockBehindMenu(document.getElementById('x')!)
		expect(marked()).toBe(false)
	})
})
