// One ⌘Z owner per app: a CommandStack, its registry actions, a part's own ⌘Z and the undo
// router all on at once, and one press still undoes exactly once.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ActionRegistry } from './actions'
import { CommandStack } from './command-stack.svelte'
import { installUndoRouter, registerUndo, resetUndoRouter, routeUndo } from './undo-router'

const press = (target: EventTarget, init: KeyboardEventInit = { key: 'z', code: 'KeyZ', metaKey: true }) => {
	const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
	target.dispatchEvent(e)
	return e
}

function app() {
	let links = 0
	const stack = new CommandStack()
	const archive = () => stack.run({ label: 'Archived a link', do: () => links++, undo: () => links-- })
	const actions = new ActionRegistry().register(...stack.actions())
	const keydown = (e: Event) => actions.handleKey(e as KeyboardEvent)
	return { stack, archive, actions, keydown, links: () => links }
}

let off: (() => void)[] = []
beforeEach(() => {
	resetUndoRouter()
	document.body.innerHTML = ''
	off = []
})
afterEach(() => off.forEach((f) => f()))

describe('one ⌘Z owner', () => {
	it('undoes once with the registry before the router', () => {
		const a = app()
		window.addEventListener('keydown', a.keydown)
		off.push(() => window.removeEventListener('keydown', a.keydown))
		off.push(installUndoRouter(window, { mac: true }))
		a.archive()
		a.archive()
		press(document.body)
		expect(a.links()).toBe(1)
	})

	it('undoes once with the router before the registry', () => {
		off.push(installUndoRouter(window, { mac: true }))
		const a = app()
		window.addEventListener('keydown', a.keydown)
		off.push(() => window.removeEventListener('keydown', a.keydown))
		a.archive()
		a.archive()
		press(document.body)
		expect(a.links()).toBe(1)
	})

	it('the router sending ⌘Z to another surface (a view, a toast) stops the registry undoing too', () => {
		off.push(installUndoRouter(window, { mac: true }))
		const a = app()
		window.addEventListener('keydown', a.keydown)
		off.push(() => window.removeEventListener('keydown', a.keydown))
		a.archive()
		let viewSteps = 1
		const view = registerUndo({ canUndo: () => viewSteps > 0, canRedo: () => false, undo: () => viewSteps--, redo: () => {} })
		view.used()
		press(document.body)
		expect(viewSteps).toBe(0)
		expect(a.links()).toBe(1)
	})

	it('without the router the registry action still undoes', () => {
		const a = app()
		window.addEventListener('keydown', a.keydown)
		off.push(() => window.removeEventListener('keydown', a.keydown))
		a.archive()
		press(document.body)
		expect(a.links()).toBe(0)
	})

	it('leaves a ⌘Z a part already handled alone', () => {
		const a = app()
		window.addEventListener('keydown', a.keydown)
		off.push(() => window.removeEventListener('keydown', a.keydown))
		const part = document.body.appendChild(document.createElement('div'))
		part.tabIndex = 0
		part.addEventListener('keydown', (e) => e.preventDefault())
		a.archive()
		press(part)
		expect(a.links()).toBe(1)
	})

	it('leaves ⌘Z in a text field to the field', () => {
		const a = app()
		window.addEventListener('keydown', a.keydown)
		off.push(() => window.removeEventListener('keydown', a.keydown))
		const input = document.body.appendChild(document.createElement('input'))
		a.archive()
		press(input)
		expect(a.links()).toBe(1)
	})

	it('is a router surface: ⌘Z from anywhere reaches it, and dispose takes it off', () => {
		const a = app()
		a.archive()
		expect(routeUndo('undo', document.body)).toBe(true)
		expect(a.links()).toBe(0)
		expect(routeUndo('redo', document.body)).toBe(true)
		expect(a.links()).toBe(1)
		a.stack.dispose()
		expect(routeUndo('undo', document.body)).toBe(false)
	})
})
