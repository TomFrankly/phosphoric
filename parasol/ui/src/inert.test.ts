// inertWhile, inertSiblings and pageModal (inert.ts).
import { afterEach, describe, expect, it } from 'vitest'
import { inertSiblings, inertWhile, isExtensionHost, pageModal } from './inert'

function mount(markup: string) {
	const root = document.createElement('div')
	root.id = 'root'
	root.innerHTML = markup
	document.body.append(root)
	return root
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!
const isInert = (sel: string) => $(sel).hasAttribute('inert') && $(sel).getAttribute('aria-hidden') === 'true'

afterEach(() => (document.body.innerHTML = ''))

describe('inertWhile', () => {
	it('sets inert while the condition holds and removes it on cleanup', () => {
		mount('<main id="m"></main>')
		const cleanup = inertWhile(() => true)($('#m')) as () => void
		expect($('#m').hasAttribute('inert')).toBe(true)
		cleanup()
		expect($('#m').hasAttribute('inert')).toBe(false)
	})

	it('does nothing while the condition is false', () => {
		mount('<main id="m"></main>')
		expect(inertWhile(() => false)($('#m'))).toBeUndefined()
		expect($('#m').hasAttribute('inert')).toBe(false)
	})

	it('leaves an element that was already inert inert', () => {
		mount('<main id="m" inert></main>')
		const cleanup = inertWhile(() => true)($('#m')) as () => void
		cleanup()
		expect($('#m').hasAttribute('inert')).toBe(true)
	})
})

describe('inertSiblings', () => {
	it('hides the siblings up to body and gives them back', () => {
		mount('<header id="h"></header><section id="s"><div id="a"></div><div id="overlay"></div><div id="b"></div></section><script id="sc"></script>')
		const undo = inertSiblings($('#overlay'))
		expect(isInert('#a')).toBe(true)
		expect(isInert('#b')).toBe(true)
		expect(isInert('#overlay')).toBe(false)
		expect(isInert('#s')).toBe(false)
		// Up the tree: root's siblings in body.
		document.body.insertAdjacentHTML('beforeend', '<div id="outside"></div>')
		undo()
		expect($('#a').hasAttribute('inert')).toBe(false)
		expect($('#a').hasAttribute('aria-hidden')).toBe(false)
		expect($('#b').hasAttribute('inert')).toBe(false)
	})

	it('with `within`, hides only inside that element (a dialog drawn in a container)', () => {
		mount('<header id="h"></header><section id="box"><div id="view"></div><div id="overlay"></div></section><div id="toast"></div>')
		const undo = inertSiblings($('#overlay'), { within: $('#box'), except: [$('#toast')] })
		expect(isInert('#view')).toBe(true)
		expect($('#h').hasAttribute('inert')).toBe(false)
		expect($('#box').hasAttribute('inert')).toBe(false)
		expect($('#toast').hasAttribute('inert')).toBe(false)
		undo()
		expect($('#view').hasAttribute('inert')).toBe(false)
	})

	it('hides body-level siblings of the overlay chain, not the chain, and skips scripts', () => {
		document.body.innerHTML = '<div id="page"></div><div id="host"><div id="overlay"></div></div><script id="sc"></script>'
		const undo = inertSiblings($('#overlay'))
		expect(isInert('#page')).toBe(true)
		expect(isInert('#host')).toBe(false)
		expect($('#sc').hasAttribute('inert')).toBe(false)
		undo()
		expect($('#page').hasAttribute('inert')).toBe(false)
	})

	it('keeps what was already aria-hidden, and counts overlapping overlays', () => {
		document.body.innerHTML = '<div id="page" aria-hidden="false"></div><div id="o1"></div><div id="o2"></div>'
		const undo1 = inertSiblings($('#o1'))
		const undo2 = inertSiblings($('#o2'))
		undo1()
		expect($('#page').hasAttribute('inert')).toBe(true)
		expect($('#o1').hasAttribute('inert')).toBe(true)
		undo2()
		expect($('#page').hasAttribute('inert')).toBe(false)
		expect($('#page').getAttribute('aria-hidden')).toBe('false')
		expect($('#o1').hasAttribute('inert')).toBe(false)
	})

	it('undo is safe to call twice', () => {
		document.body.innerHTML = '<div id="page"></div><div id="o1"></div><div id="o2"></div>'
		const undo1 = inertSiblings($('#o1'))
		const undo2 = inertSiblings($('#o2'))
		undo1()
		undo1()
		expect($('#page').hasAttribute('inert')).toBe(true)
		undo2()
	})

	it('can keep extra elements reachable', () => {
		document.body.innerHTML = '<div id="page"></div><div id="toast"></div><div id="overlay"></div>'
		const undo = inertSiblings($('#overlay'), { except: [$('#toast')] })
		expect(isInert('#page')).toBe(true)
		expect($('#toast').hasAttribute('inert')).toBe(false)
		undo()
	})
})

describe('pageModal', () => {
	it('makes the page inert except the frame, extension hosts and their ancestors', () => {
		document.body.innerHTML = `
			<div id="app"></div><nav id="nav"></nav>
			<div id="wrap"><iframe id="frame"></iframe></div>
			<div id="parasol-host-highlight-toolbar"></div><parasol-host-chip id="chip"></parasol-host-chip>
			<script id="sc"></script>`
		const undo = pageModal($('#frame'))
		expect(isInert('#app')).toBe(true)
		expect(isInert('#nav')).toBe(true)
		for (const sel of ['#wrap', '#frame', '#parasol-host-highlight-toolbar', '#chip', '#sc']) {
			expect($(sel).hasAttribute('inert'), sel).toBe(false)
		}
		undo()
		expect($('#app').hasAttribute('inert')).toBe(false)
		expect($('#app').hasAttribute('aria-hidden')).toBe(false)
	})

	it('knows extension hosts', () => {
		const div = (attrs: Record<string, string>) => {
			const el = document.createElement('div')
			for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
			return el
		}
		expect(isExtensionHost(div({ id: 'parasol-host-launcher-backdrop' }))).toBe(true)
		expect(isExtensionHost(div({ 'data-parasol-host': '' }))).toBe(true)
		expect(isExtensionHost(div({ id: 'main' }))).toBe(false)
	})
})

describe('pageModal without aria-hidden', () => {
	it('makes the page inert but leaves aria-hidden off, so page readers still see its content', () => {
		document.body.innerHTML = '<main id="m"></main><div id="frame"></div>'
		const undo = pageModal(document.getElementById('frame')!, { ariaHidden: false })
		const main = document.getElementById('m')!
		expect(main.hasAttribute('inert')).toBe(true)
		expect(main.hasAttribute('aria-hidden')).toBe(false)
		undo()
		expect(main.hasAttribute('inert')).toBe(false)
	})

	it('sets only inert, and gives it back', () => {
		document.body.innerHTML = '<main id="page" aria-hidden="false"></main><iframe id="frame"></iframe>'
		const undo = pageModal($('#frame'), { ariaHidden: false })
		expect($('#page').hasAttribute('inert')).toBe(true)
		expect($('#page').getAttribute('aria-hidden')).toBe('false')
		undo()
		expect($('#page').hasAttribute('inert')).toBe(false)
		expect($('#page').getAttribute('aria-hidden')).toBe('false')
	})
})

// Global side effects are reference-counted, their releases idempotent, and each restores
// only what it set, attribute by attribute.
describe('holds on the same element', () => {
	it('two overlays released in either order give the page back only after the last', () => {
		for (const order of [
			[0, 1],
			[1, 0],
		]) {
			document.body.innerHTML = '<div id="page"></div><div id="o1"></div><div id="o2"></div>'
			const undos = [inertSiblings($('#o1')), inertSiblings($('#o2'))]
			undos[order[0]]()
			expect(isInert('#page'), `order ${order}`).toBe(true)
			undos[order[1]]()
			expect($('#page').hasAttribute('inert'), `order ${order}`).toBe(false)
			expect($('#page').hasAttribute('aria-hidden'), `order ${order}`).toBe(false)
			expect($('#o1').hasAttribute('inert'), `order ${order}`).toBe(false)
			expect($('#o2').hasAttribute('inert'), `order ${order}`).toBe(false)
		}
	})

	it('releasing twice takes only one hold away', () => {
		document.body.innerHTML = '<div id="page"></div><div id="o1"></div>'
		const keep = pageModal($('#o1'))
		const undo = inertSiblings($('#o1'))
		undo()
		undo()
		expect(isInert('#page')).toBe(true)
		keep()
		keep()
		expect($('#page').hasAttribute('inert')).toBe(false)
	})

	it('an aria-hidden another script changed while held keeps its change', () => {
		document.body.innerHTML = '<div id="page"></div><div id="o1"></div>'
		const undo = inertSiblings($('#o1'))
		$('#page').setAttribute('aria-hidden', 'false')
		undo()
		expect($('#page').getAttribute('aria-hidden')).toBe('false')
		expect($('#page').hasAttribute('inert')).toBe(false)
	})

	it('an inert another script removed while held is not put back, nor its aria-hidden touched', () => {
		document.body.innerHTML = '<div id="page"></div><div id="o1"></div>'
		const undo = inertSiblings($('#o1'))
		$('#page').removeAttribute('inert')
		undo()
		expect($('#page').hasAttribute('inert')).toBe(false)
		expect($('#page').hasAttribute('aria-hidden')).toBe(false)
	})

	it('inertWhile and an overlay on the same element: whichever lets go last gives it back', () => {
		document.body.innerHTML = '<main id="m"></main><div id="o1"></div>'
		const stop = inertWhile(() => true)($('#m')) as () => void
		const undo = inertSiblings($('#o1'))
		stop()
		expect(isInert('#m')).toBe(true)
		undo()
		expect($('#m').hasAttribute('inert')).toBe(false)
		expect($('#m').hasAttribute('aria-hidden')).toBe(false)

		const undo2 = inertSiblings($('#o1'))
		const stop2 = inertWhile(() => true)($('#m')) as () => void
		undo2()
		// inertWhile still holds inert; the overlay's aria-hidden is gone.
		expect($('#m').hasAttribute('inert')).toBe(true)
		expect($('#m').hasAttribute('aria-hidden')).toBe(false)
		stop2()
		expect($('#m').hasAttribute('inert')).toBe(false)
	})

	it('pageModal without aria-hidden, then an overlay with it, each takes back only its own', () => {
		document.body.innerHTML = '<main id="m"></main><div id="frame"></div>'
		const frame = pageModal($('#frame'), { ariaHidden: false })
		const overlay = inertSiblings($('#frame'))
		expect(isInert('#m')).toBe(true)
		overlay()
		expect($('#m').hasAttribute('inert')).toBe(true)
		expect($('#m').hasAttribute('aria-hidden')).toBe(false)
		frame()
		expect($('#m').hasAttribute('inert')).toBe(false)
	})
})

describe('kept elements', () => {
	it('a kept element nested in another kept element does not hide its own subtree', () => {
		document.body.innerHTML = `
			<div id="page"></div>
			<div id="region"><div id="before"></div><div id="toast"></div><div id="after"></div></div>
			<div id="overlay"></div>`
		const undo = inertSiblings($('#overlay'), { except: [$('#region'), $('#toast')] })
		expect(isInert('#page')).toBe(true)
		for (const sel of ['#region', '#before', '#toast', '#after']) expect($(sel).hasAttribute('inert'), sel).toBe(false)
		undo()
	})

	it('a target inside another target is not hidden twice', () => {
		document.body.innerHTML = '<div id="page"><div id="inner"></div><div id="toast"></div></div><div id="side"><p id="p"></p></div><div id="overlay"></div>'
		const undo = inertSiblings($('#overlay'), { except: [$('#toast')] })
		// #side is a target; nothing inside it is hidden separately.
		expect(isInert('#side')).toBe(true)
		expect($('#p').hasAttribute('inert')).toBe(false)
		expect(isInert('#inner')).toBe(true)
		undo()
		expect($('#side').hasAttribute('inert')).toBe(false)
		expect($('#inner').hasAttribute('inert')).toBe(false)
	})
})
