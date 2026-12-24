// modalRoom: the background goes inert while a modal kit room is open (audit t108).
import { afterEach, describe, expect, it } from 'vitest'
import { modalRoom, releaseModalRoom } from './modalRoom'

/**
 * The popup's shape: the app, the floating layer (with a card dialog's box in it, and a
 * tooltip), and a toaster, all under the body.
 */
function popup() {
	document.body.innerHTML = `
		<main id="app"><button id="trigger">Open</button><div id="deep"><button>Deep</button></div></main>
		<div data-parasol-floating-layer id="layer">
			<div id="menu">menu</div>
			<div data-parasol-tooltip id="tip">tip</div>
		</div>
		<div id="toasts"><div data-parasol-toast id="toast"><button id="undo">Undo</button></div></div>`
	return document.getElementById('layer')!
}

function openDialog(layer: HTMLElement, id: string, state = 'open') {
	const box = document.createElement('div')
	box.id = `${id}-box`
	box.setAttribute('data-slot', 'dialog-card-box')
	const overlay = document.createElement('div')
	overlay.setAttribute('data-slot', 'dialog-overlay')
	const content = document.createElement('div')
	content.id = id
	content.setAttribute('data-state', state)
	box.append(overlay, content)
	layer.append(box)
	return content
}

const inert = (id: string) => document.getElementById(id)!.hasAttribute('inert')
const hidden = (id: string) => document.getElementById(id)!.getAttribute('aria-hidden') === 'true'
const tick = () => new Promise((r) => setTimeout(r, 0))
/** Attach modalRoom to `content`; it applies a microtask later. Returns the cleanup. */
async function attach(content: HTMLElement) {
	const undo = modalRoom()(content) as (() => void) | undefined
	await tick()
	return undo
}

afterEach(() => (document.body.innerHTML = ''))

describe('modalRoom', () => {
	it('leaves the place toasts show in usable before the first one comes', async () => {
		const layer = popup()
		document.getElementById('toasts')!.innerHTML = '<div data-parasol-toast-room id="room"></div>'
		await attach(openDialog(layer, 'd1'))
		expect(inert('app')).toBe(true)
		expect(inert('toasts')).toBe(false)
		expect(inert('room')).toBe(false)
	})

	it('makes the app and the other floating content inert while open, then restores it', async () => {
		const layer = popup()
		const content = openDialog(layer, 'd1')
		const undo = (await attach(content))!
		expect(inert('app')).toBe(true)
		expect(hidden('app')).toBe(true)
		expect(inert('menu')).toBe(true)
		// The dialog itself and the layer that holds it stay reachable.
		expect(inert('d1')).toBe(false)
		expect(inert('d1-box')).toBe(false)
		expect(inert('layer')).toBe(false)
		undo()
		expect(inert('app')).toBe(false)
		expect(document.getElementById('app')!.hasAttribute('aria-hidden')).toBe(false)
		expect(inert('menu')).toBe(false)
	})

	it('keeps toasts and the tooltip reachable', async () => {
		const layer = popup()
		await attach(openDialog(layer, 'd1'))
		expect(inert('toast')).toBe(false)
		expect(inert('undo')).toBe(false)
		expect(inert('tip')).toBe(false)
		expect(inert('toasts')).toBe(false)
	})

	it('stays inert after an inner dialog closes, until the outer one does too', async () => {
		const layer = popup()
		const outer = openDialog(layer, 'outer')
		const undoOuter = (await attach(outer))!
		const inner = openDialog(layer, 'inner')
		const undoInner = (await attach(inner))!
		// The outer dialog is background to the inner one.
		expect(inert('outer-box')).toBe(true)
		expect(inert('inner-box')).toBe(false)
		undoInner()
		expect(inert('outer-box')).toBe(false)
		expect(inert('app')).toBe(true)
		undoOuter()
		expect(inert('app')).toBe(false)
	})

	it('a dialog that was closed when this one opened can open over it', async () => {
		const layer = popup()
		const waiting = openDialog(layer, 'inner', 'closed')
		await attach(openDialog(layer, 'outer'))
		expect(inert('inner-box')).toBe(false)
		waiting.setAttribute('data-state', 'open')
		await attach(waiting)
		expect([inert('inner-box'), inert('outer-box')]).toEqual([false, true])
	})

	it('lets go as soon as the content turns closed, before it unmounts', async () => {
		const layer = popup()
		const content = openDialog(layer, 'd1')
		const undo = (await attach(content))!
		content.setAttribute('data-state', 'closed')
		await tick()
		expect(inert('app')).toBe(false)
		undo()
		expect(inert('app')).toBe(false)
	})

	it('releaseModalRoom gives the background back before the content unmounts', async () => {
		const layer = popup()
		const content = openDialog(layer, 'd1')
		const undo = (await attach(content))!
		expect(inert('app')).toBe(true)
		releaseModalRoom(content)
		expect(inert('app')).toBe(false)
		undo()
		expect(inert('app')).toBe(false)
	})

	it('does nothing for content that is already closed', async () => {
		const layer = popup()
		expect(await attach(openDialog(layer, 'd1', 'closed'))).toBeUndefined()
		expect(inert('app')).toBe(false)
	})

	it('keeps a centered dialog and its overlay, and inerts the rest', async () => {
		const layer = popup()
		const overlay = document.createElement('div')
		overlay.setAttribute('data-slot', 'dialog-overlay')
		overlay.id = 'ov'
		const content = document.createElement('div')
		content.id = 'c'
		content.setAttribute('data-state', 'open')
		layer.append(overlay, content)
		const undo = (await attach(content))!
		expect(inert('ov')).toBe(false)
		expect(inert('c')).toBe(false)
		expect(inert('app')).toBe(true)
		expect(inert('menu')).toBe(true)
		undo()
		expect(inert('app')).toBe(false)
	})

	it('leaves elements that were already inert as they were', async () => {
		const layer = popup()
		document.getElementById('app')!.setAttribute('inert', '')
		const undo = (await attach(openDialog(layer, 'd1')))!
		undo()
		expect(inert('app')).toBe(true)
	})
})

// Two modals released in either order, releases twice, and only what was set is restored.
describe('modalRoom holds', () => {
	it('the outer dialog letting go first leaves the background inert for the inner one', async () => {
		const layer = popup()
		const undoOuter = (await attach(openDialog(layer, 'outer')))!
		const undoInner = (await attach(openDialog(layer, 'inner')))!
		undoOuter()
		expect(inert('app')).toBe(true)
		expect(inert('menu')).toBe(true)
		expect(inert('inner-box')).toBe(false)
		undoInner()
		for (const id of ['app', 'menu', 'outer-box', 'inner-box']) {
			expect(inert(id), id).toBe(false)
			expect(document.getElementById(id)!.hasAttribute('aria-hidden'), id).toBe(false)
		}
	})

	it('a release through every path at once counts once', async () => {
		const layer = popup()
		const undoOuter = (await attach(openDialog(layer, 'outer')))!
		const inner = openDialog(layer, 'inner')
		const undoInner = (await attach(inner))!
		// Closed, released by the focus return, then unmounted: one hold given back, not three.
		inner.setAttribute('data-state', 'closed')
		await tick()
		releaseModalRoom(inner)
		undoInner()
		undoInner()
		expect(inert('app')).toBe(true)
		undoOuter()
		expect(inert('app')).toBe(false)
	})

	it('content that closes before the hold applies never takes one', async () => {
		const layer = popup()
		const undo = modalRoom()(openDialog(layer, 'd1')) as () => void
		undo()
		await tick()
		expect(inert('app')).toBe(false)
	})

	it('an aria-hidden another script set while the dialog was open survives its close', async () => {
		const layer = popup()
		const undo = (await attach(openDialog(layer, 'd1')))!
		document.getElementById('menu')!.setAttribute('aria-hidden', 'false')
		undo()
		expect(document.getElementById('menu')!.getAttribute('aria-hidden')).toBe('false')
		expect(inert('menu')).toBe(false)
	})
})
