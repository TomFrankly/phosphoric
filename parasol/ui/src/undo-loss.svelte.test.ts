/** Undo that doesn't work out: one that fails after a moment, and ⌘Z once a deletion's Undo toast has gone. */
import { flushSync, mount, unmount } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createToaster, Toaster } from './components/toast'
import type { ToastInput } from './components/toast/toast-store.svelte'
import { ActionRegistry } from './actions'
import { CommandStack } from './command-stack.svelte'
import { installUndoRouter, registerUndo, resetUndoRouter } from './undo-router'

beforeEach(() => resetUndoRouter())
afterEach(() => {
	vi.useRealTimers()
	vi.restoreAllMocks()
})

describe('an undo that fails', () => {
	it('thrown at once: it can be tried again', () => {
		const stack = new CommandStack()
		stack.push({ label: 'Deleted a note', undo: () => { throw new Error('Offline') } })
		expect(() => stack.undo()).toThrow()
		expect(stack.canUndo).toBe(true)
	})

	it('later, from a server: it can be tried again, and says it wasn’t undone', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const said: string[] = []
		const stack = new CommandStack({ toaster: { show: (t) => (said.push(t.title), '') } })
		// A caller can pass an async function: `() => void` takes it.
		const failing = Promise.reject(new Error('Offline'))
		failing.catch(() => {})
		stack.push({ label: 'Deleted a note', undo: () => failing })
		stack.undo()
		await new Promise((done) => setTimeout(done))
		expect({ canUndo: stack.canUndo, said: said.at(-1) }).toEqual({ canUndo: true, said: 'Couldn’t undo: Deleted a note' })
	})

	it('takes its place again among what was done since, and Retry undoes it and nothing else', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const toasts: ToastInput[] = []
		const stack = new CommandStack({ toaster: { show: (t) => (toasts.push(t), '') } })
		let up = false
		const undone: string[] = []
		stack.push({ label: 'First', undo: async () => (up ? void undone.push('First') : Promise.reject(new Error('Offline'))) })
		stack.undo()
		expect(toasts.at(-1)?.title).toBe('First')
		stack.push({ label: 'Second', undo: () => void undone.push('Second') })
		await vi.waitFor(() => expect(toasts.at(-1)).toMatchObject({ status: 'error', title: 'Couldn’t undo: First', action: { label: 'Retry' } }))
		const retry = toasts.at(-1)!.action!.onClick
		expect([stack.past.map((d) => d.label), stack.canRedo]).toEqual([['First', 'Second'], false])
		up = true
		retry()
		expect(undone).toEqual([])
		stack.undo()
		retry()
		await vi.waitFor(() => expect(toasts.at(-1)?.title).toBe('Undid: First'))
		expect([undone, stack.future.map((d) => d.label)]).toEqual([['Second', 'First'], ['Second', 'First']])
	})

	it('a redo that fails can be tried again too', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const said: string[] = []
		const stack = new CommandStack({ toaster: { show: (t) => (said.push(t.title), '') } })
		stack.push({ label: 'Archived', undo: () => {}, redo: () => Promise.reject(new Error('Offline')) })
		stack.undo()
		stack.redo()
		await vi.waitFor(() => expect(said.at(-1)).toBe('Couldn’t redo: Archived'))
		expect([stack.canUndo, stack.canRedo]).toEqual([false, true])
	})
})

describe('⌘Z once a deletion’s Undo toast has closed', () => {
	const press = (from: Element = document.body) => {
		const e = new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', metaKey: true, bubbles: true, cancelable: true })
		from.dispatchEvent(e)
		return e.defaultPrevented
	}
	/** An editor with an hour-old edit, then an app's own deletion with its toast. `within`: a surface the same deletion is a step of. */
	function setup(within?: () => void) {
		vi.useFakeTimers()
		const off = installUndoRouter(window, { mac: true })
		const root = document.body.appendChild(document.createElement('div'))
		const undone: string[] = []
		const editor = registerUndo({ root: () => root, canUndo: () => true, canRedo: () => false, undo: () => void undone.push('edit'), redo: () => {} })
		editor.used()
		vi.advanceTimersByTime(3_600_000)
		const toaster = createToaster()
		const part = mount(Toaster, { target: document.body, props: { toaster, undoKey: true } })
		within?.()
		const id = toaster.success('Note deleted', { action: { label: 'Undo', onClick: () => void undone.push('deletion'), undo: true } })
		flushSync()
		const wait = (ms: number) => (vi.advanceTimersByTime(ms), flushSync())
		return { undone, editor, toaster, id, root, wait, end: () => (off(), unmount(part), root.remove()) }
	}

	it('leaves earlier work elsewhere alone, from the page and from an action with the key', () => {
		const { undone, wait, end } = setup()
		const actions = new ActionRegistry().register({ id: 'edit.undo', label: 'Undo', group: 'Edit', keys: ['Mod+Z'], run: () => void undone.push('action') })
		wait(9000)
		expect(press()).toBe(false)
		actions.handleKey(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', metaKey: true, cancelable: true }))
		expect(undone).toEqual([])
		end()
	})

	it('undoes the last change of the part you’re in, or of one used since', () => {
		const { undone, editor, root, wait, end } = setup()
		wait(9000)
		press(root)
		expect(undone).toEqual(['edit'])
		wait(1000)
		editor.used()
		press()
		expect(undone).toEqual(['edit', 'edit'])
		end()
	})

	it('undoes the deletion where a part’s own history has it', () => {
		const stack = new CommandStack()
		const rows: string[] = []
		const { undone, wait, end } = setup(() => stack.push({ label: 'Deleted a row', undo: () => rows.push('Back') }))
		wait(9000)
		press()
		expect([rows, undone]).toEqual([['Back'], []])
		end()
	})

	it('goes on to what came before a deletion that was undone', () => {
		const { undone, wait, end } = setup()
		press()
		wait(1000)
		press()
		expect(undone).toEqual(['deletion', 'edit'])
		end()
	})
})
