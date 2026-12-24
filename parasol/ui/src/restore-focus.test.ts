// rememberFocus, restoreFocusOnClose and focusAfterRemoval (restore-focus.ts).
import { afterEach, describe, expect, it } from 'vitest'
import { focusAfterRemoval, focusFromKeyboard, holdScrollAround, rememberFocus, restoreFocusOnClose, restoreFocusTo, stepFocus, watchFocusKeys } from './restore-focus'

function mount(markup: string) {
	const root = document.createElement('div')
	root.innerHTML = markup
	document.body.append(root)
	return root
}
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

afterEach(() => (document.body.innerHTML = ''))

describe('rememberFocus', () => {
	it('puts focus back on the element that had it', () => {
		mount('<button id="opener">o</button><button id="other">x</button>')
		$('#opener').focus()
		const restore = rememberFocus()
		$('#other').focus()
		expect(restore()).toBe(true)
		expect(document.activeElement).toBe($('#opener'))
	})

	it('uses the fallback when the element is gone', () => {
		mount('<button id="opener">o</button><button id="fb">f</button>')
		$('#opener').focus()
		const restore = rememberFocus()
		$('#opener').remove()
		restore({ fallback: $('#fb') })
		expect(document.activeElement).toBe($('#fb'))
	})

	it('uses the fallback when the element is inert or hidden', () => {
		mount('<div id="wrap"><button id="opener">o</button></div><button id="fb">f</button>')
		$('#opener').focus()
		const restore = rememberFocus()
		$('#wrap').setAttribute('inert', '')
		restore({ fallback: () => $('#fb') })
		expect(document.activeElement).toBe($('#fb'))
	})

	it('never leaves focus on body: falls to the first tabbable element', () => {
		mount('<button id="first">1</button><button id="opener">o</button>')
		$('#opener').focus()
		const restore = rememberFocus()
		$('#opener').remove()
		expect(restore()).toBe(true)
		expect(document.activeElement).toBe($('#first'))
	})

	it('reports false when nothing in the document can take focus', () => {
		const restore = rememberFocus()
		expect(restore()).toBe(false)
	})
})

describe('restoreFocusOnClose', () => {
	function overlay(opener: HTMLElement) {
		const root = document.createElement('div')
		root.innerHTML = '<button id="inside">i</button>'
		document.body.append(root)
		const cleanup = restoreFocusOnClose({ fallback: () => $('#fb') })(root) as () => void
		opener // keep the reference
		return { root, cleanup }
	}

	it('returns focus to the opener when focus was inside', () => {
		mount('<button id="opener">o</button><button id="fb">f</button>')
		$('#opener').focus()
		const { root, cleanup } = overlay($('#opener'))
		$('#inside').focus()
		cleanup()
		root.remove()
		expect(document.activeElement).toBe($('#opener'))
	})

	it('returns focus when it fell to body after the overlay was removed', () => {
		mount('<button id="opener">o</button><button id="fb">f</button>')
		$('#opener').focus()
		const { root, cleanup } = overlay($('#opener'))
		$('#inside').focus()
		root.remove()
		expect(document.activeElement).toBe(document.body)
		cleanup()
		expect(document.activeElement).toBe($('#opener'))
	})

	it('leaves focus alone when the user moved it elsewhere on purpose', () => {
		mount('<button id="opener">o</button><button id="fb">f</button><button id="elsewhere">e</button>')
		$('#opener').focus()
		const { root, cleanup } = overlay($('#opener'))
		$('#elsewhere').focus()
		cleanup()
		root.remove()
		expect(document.activeElement).toBe($('#elsewhere'))
	})

	it('falls back when the opener is gone', () => {
		mount('<button id="opener">o</button><button id="fb">f</button>')
		$('#opener').focus()
		const { root, cleanup } = overlay($('#opener'))
		$('#inside').focus()
		$('#opener').remove()
		cleanup()
		root.remove()
		expect(document.activeElement).toBe($('#fb'))
	})
})

describe('focusAfterRemoval', () => {
	function list(n: number) {
		mount(`<input id="add">${Array.from({ length: n }, (_, i) => `<button class="item" id="i${i}">${i}</button>`).join('')}`)
		return [...document.querySelectorAll<HTMLElement>('.item')]
	}

	it('focuses the item that took the index', () => {
		const items = list(3)
		focusAfterRemoval(items, 1, $('#add'))
		expect(document.activeElement).toBe(items[1])
	})

	it('focuses the last item when the last was removed', () => {
		const items = list(3)
		focusAfterRemoval(items, 3, $('#add'))
		expect(document.activeElement).toBe(items[2])
	})

	it('focuses the fallback when the list is empty', () => {
		list(0)
		focusAfterRemoval(() => [], 0, () => $('#add'))
		expect(document.activeElement).toBe($('#add'))
	})
})

// Focus returns to the trigger, or a sensible fallback when the trigger is gone, through
// stacked overlays closed in either order.
describe('focus return through stacked overlays', () => {
	function layer(id: string) {
		const root = document.createElement('div')
		root.id = id
		root.innerHTML = `<button id="${id}-inside">${id}</button>`
		document.body.append(root)
		return { root, cleanup: restoreFocusOnClose()(root) as () => void }
	}

	it('inner closes to the outer, outer closes to the trigger', () => {
		mount('<button id="trigger">t</button>')
		$('#trigger').focus()
		const outer = layer('outer')
		$('#outer-inside').focus()
		const inner = layer('inner')
		$('#inner-inside').focus()
		inner.cleanup()
		inner.root.remove()
		expect(document.activeElement).toBe($('#outer-inside'))
		outer.cleanup()
		outer.root.remove()
		expect(document.activeElement).toBe($('#trigger'))
	})

	it('the outer closing first under an open inner one leaves focus in the inner one', () => {
		mount('<button id="trigger">t</button>')
		$('#trigger').focus()
		const outer = layer('outer')
		$('#outer-inside').focus()
		const inner = layer('inner')
		$('#inner-inside').focus()
		outer.cleanup()
		outer.root.remove()
		expect(document.activeElement).toBe($('#inner-inside'))
		inner.cleanup()
		inner.root.remove()
		// What the inner one remembered is gone: focus falls to the page, never to <body>.
		expect(document.activeElement).toBe($('#trigger'))
	})

	it('a trigger removed while open, with no fallback, lands on the first tabbable element', () => {
		mount('<a id="first" href="#x">first</a><button id="trigger">t</button>')
		$('#trigger').focus()
		const one = layer('one')
		$('#one-inside').focus()
		$('#trigger').remove()
		one.cleanup()
		one.root.remove()
		expect(document.activeElement).toBe($('#first'))
	})

	it('closing twice moves focus once', () => {
		mount('<button id="trigger">t</button><button id="other">o</button>')
		$('#trigger').focus()
		const one = layer('one')
		$('#one-inside').focus()
		one.cleanup()
		one.root.remove()
		$('#other').focus()
		one.cleanup()
		expect(document.activeElement).toBe($('#other'))
	})
})

describe('focusFromKeyboard', () => {
	const key = (k: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
	it('is the user\'s focus after Tab or an arrow, not after Esc, Enter or a click, nor a restore', () => {
		watchFocusKeys()
		mount('<button id="a">a</button>')
		const a = $('#a')
		key('Shift')
		key('Tab')
		a.focus()
		expect(focusFromKeyboard(a)).toBe(true)
		key('ArrowDown')
		expect(focusFromKeyboard(a)).toBe(true)
		key('Escape')
		expect(focusFromKeyboard(a)).toBe(false)
		key('Tab')
		document.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		expect(focusFromKeyboard(a)).toBe(false)
		key('Tab')
		a.blur()
		let during: boolean | undefined
		a.addEventListener('focus', () => (during = focusFromKeyboard(a)), { once: true })
		restoreFocusTo(a)
		expect(during).toBe(false)
	})
})

describe('stepFocus', () => {
	it('moves on and back from the focused element, wrapping as Tab does in a trapped popup', () => {
		const box = document.body.appendChild(document.createElement('div'))
		box.innerHTML = '<input type="search" /><button>A</button><button disabled>Off</button><button>B</button>'
		const [search, a, , b] = box.children as unknown as HTMLElement[]
		search.focus()
		expect(stepFocus(box, 1)).toBe(true)
		expect(document.activeElement).toBe(a)
		search.focus()
		stepFocus(box, -1)
		expect(document.activeElement).toBe(b)
		stepFocus(box, 2)
		expect(document.activeElement).toBe(a)
		box.remove()
	})
})

describe('holdScrollAround', () => {
	it('puts back a scroller that focusing a sticky trigger moved', async () => {
		const box = document.createElement('div')
		const btn = document.createElement('button')
		box.append(btn)
		document.body.append(box)
		Object.defineProperty(box, 'scrollHeight', { value: 3000 })
		Object.defineProperty(box, 'clientHeight', { value: 400 })
		box.scrollTop = 2000
		holdScrollAround(btn)
		box.scrollTop = 1742 // what Chrome does when the trigger is focused
		await Promise.resolve()
		expect(box.scrollTop).toBe(2000)
		box.remove()
	})
})
