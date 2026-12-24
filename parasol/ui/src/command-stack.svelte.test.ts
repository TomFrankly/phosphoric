// CommandStack (flourish 114): undo that says what it undid, redo, jump back, and its actions.
import { describe, expect, it } from 'vitest'
import { CommandStack, stepText } from './command-stack.svelte'
import type { ToastInput } from './components/toast/toast-store.svelte'

function setup() {
	const toasts: ToastInput[] = []
	const stack = new CommandStack({ toaster: { show: (t) => (toasts.push(t), t.id ?? '') }, now: () => 1000 })
	let links = 0
	const archive = (n: number) => stack.run({ label: `Archived ${n} links`, do: () => (links += n), undo: () => (links -= n) })
	return { stack, toasts, archive, links: () => links }
}

describe('CommandStack', () => {
	it('does, undoes and redoes, saying what it undid', () => {
		const { stack, toasts, archive, links } = setup()
		archive(3)
		expect(links()).toBe(3)
		expect(toasts.at(-1)).toMatchObject({ title: 'Archived 3 links', action: { label: 'Undo', undo: true } })
		expect(stack.undo()?.label).toBe('Archived 3 links')
		expect(links()).toBe(0)
		expect(toasts.at(-1)).toMatchObject({ title: 'Undid: Archived 3 links', action: { label: 'Redo', redo: true } })
		stack.redo()
		expect(links()).toBe(3)
		expect(toasts.at(-1)?.title).toBe('Redid: Archived 3 links')
		// One toast, updated in place.
		expect(new Set(toasts.map((t) => t.id)).size).toBe(1)
	})
	it('forgets what could be redone once something new is done', () => {
		const { stack, archive } = setup()
		archive(1)
		stack.undo()
		expect(stack.canRedo).toBe(true)
		archive(2)
		expect(stack.canRedo).toBe(false)
		expect(stack.redo()).toBeNull()
	})
	it('jumps back to a point, undoing in order, and forward again', () => {
		const { stack, archive, links } = setup()
		const first = archive(1)
		archive(2)
		archive(4)
		expect(stack.jumpTo(first.id)).toBe(2)
		expect(links()).toBe(1)
		expect(stack.future.map((d) => d.label)).toEqual(['Archived 4 links', 'Archived 2 links'])
		const last = stack.future[0]
		expect(stack.jumpTo(last.id)).toBe(2)
		expect(links()).toBe(7)
		expect(stack.jumpTo(null)).toBe(3)
		expect(links()).toBe(0)
	})
	it('keeps at most `limit` entries', () => {
		const stack = new CommandStack({ limit: 2 })
		for (const n of [1, 2, 3]) stack.push({ label: `Step ${n}`, undo: () => {} })
		expect(stack.past.map((d) => d.label)).toEqual(['Step 2', 'Step 3'])
	})
	it('gives Undo and Redo actions named for what they will do, off when there is nothing', () => {
		const { stack, archive } = setup()
		const [undo, redo] = stack.actions()
		expect(undo.enabled!()).toBe(false)
		archive(3)
		expect(undo.labelNow!()).toBe('Undo archived 3 links')
		undo.run()
		expect(redo.labelNow!()).toBe('Redo archived 3 links')
		expect(undo.keys).toEqual(['Mod+Z'])
	})
	it('writes the step', () => {
		expect(stepText('undid', 'Moved 2 cards')).toBe('Undid: Moved 2 cards')
	})
})
