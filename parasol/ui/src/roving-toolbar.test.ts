// rovingToolbar (flourish 115, rule 30): a toolbar is one Tab stop, ← → Home End move inside
// it, the last-used button keeps the stop, and fields and groups with their own keys are left alone.
import { afterEach, describe, expect, it } from 'vitest'
import { rovingToolbar, toolbarItems } from './roving-toolbar'

let stop: (() => void) | undefined
afterEach(() => {
	stop?.()
	document.body.innerHTML = ''
})

function bar(html: string) {
	document.body.innerHTML = `<div role="toolbar" aria-label="Tools">${html}</div><button id="after">After</button>`
	const el = document.querySelector<HTMLElement>('[role=toolbar]')!
	stop = rovingToolbar()(el) || undefined
	return el
}
const key = (el: Element, k: string, more: KeyboardEventInit = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more }))
const stops = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('button, input')].filter((b) => b.tabIndex >= 0 && !(b as HTMLButtonElement).disabled).map((b) => b.id)
const flush = () => new Promise((r) => setTimeout(r, 0))

describe('rovingToolbar', () => {
	it('makes the bar one Tab stop, on its first button', () => {
		const el = bar('<button id="a">A</button><button id="b">B</button><button id="c">C</button>')
		expect(stops(el)).toEqual(['a'])
	})
	it('moves with ← → and goes round, Home and End to the ends', () => {
		const el = bar('<button id="a">A</button><button id="b">B</button><button id="c">C</button>')
		const [a, b, c] = toolbarItems(el)
		a.focus()
		key(a, 'ArrowRight')
		expect(document.activeElement).toBe(b)
		key(b, 'End')
		expect(document.activeElement).toBe(c)
		key(c, 'ArrowRight')
		expect(document.activeElement).toBe(a)
		key(a, 'ArrowLeft')
		expect(document.activeElement).toBe(c)
		key(c, 'Home')
		expect(document.activeElement).toBe(a)
	})
	it('keeps the stop on the button last used, so Tab comes back to it', () => {
		const el = bar('<button id="a">A</button><button id="b">B</button><button id="c">C</button>')
		const [a, , c] = toolbarItems(el)
		a.focus()
		key(a, 'End')
		document.getElementById('after')!.focus()
		expect(stops(el)).toEqual(['c'])
		// A click (focus by pointer) moves the stop too.
		a.focus()
		expect(stops(el)).toEqual(['a'])
		void c
	})
	it('passes over disabled buttons, and leaves fields and groups with their own keys their stops', () => {
		const el = bar(`
			<button id="a">A</button>
			<button id="off" disabled>Off</button>
			<input id="find" />
			<div role="radiogroup"><button role="radio" id="r1" tabindex="0">1</button><button role="radio" id="r2" tabindex="-1">2</button></div>
			<button id="b">B</button>`)
		expect(toolbarItems(el).map((b) => b.id)).toEqual(['a', 'b'])
		expect(stops(el)).toEqual(['a', 'find', 'r1'])
		const a = document.getElementById('a')!
		a.focus()
		key(a, 'ArrowRight')
		expect(document.activeElement?.id).toBe('b')
		// The radios' own arrows aren't taken.
		const r1 = document.getElementById('r1')!
		expect(key(r1, 'ArrowRight')).toBe(true)
	})
	it('leaves a key with a modifier alone', () => {
		const el = bar('<button id="a">A</button><button id="b">B</button>')
		const [a] = toolbarItems(el)
		a.focus()
		expect(key(a, 'ArrowRight', { metaKey: true })).toBe(true)
		expect(document.activeElement).toBe(a)
	})
	it('picks up buttons that come and go, and gives a button back its own stop when it leaves', async () => {
		const el = bar('<button id="a">A</button><button id="b">B</button>')
		const c = document.createElement('button')
		c.id = 'c'
		el.append(c)
		await flush()
		expect(c.tabIndex).toBe(-1)
		document.getElementById('a')!.remove()
		await flush()
		expect(stops(el)).toEqual(['b'])
		stop?.()
		stop = undefined
		expect(stops(el)).toEqual(['b', 'c'])
		expect(c.hasAttribute('tabindex')).toBe(false)
	})
})
