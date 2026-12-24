// Ways PageEditor's hand-over could lose what a person typed. Each test says what must survive; one that fails is a real loss.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './history.svelte'

const page = (...texts: string[]) => ({ type: 'doc', content: texts.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) })

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
	vi.useRealTimers()
})

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const onchange = vi.fn()
	const r = render(PageEditor, { props: { doc: page('Hello', 'World'), onchange, onready: (h: PageEditorHandle) => (handle = h), ...props } as never })
	flushSync()
	const type = (text: string) => handle!.view.dispatch(handle!.view.state.tr.insertText(text, handle!.view.state.doc.content.size - 1))
	const last = () => JSON.stringify(onchange.mock.calls.at(-1)?.[0] ?? null)
	return { ...r, handle: handle!, onchange, type, last, shown: () => handle!.view.state.doc.textContent }
}

describe('PageEditor’s hand-over', () => {
	it('typing without a pause is handed back now and then', () => {
		const { type, onchange } = open()
		for (let i = 0; i < 400; i++) (type('x'), vi.advanceTimersByTime(300))
		expect(onchange).toHaveBeenCalled()
	})
	it('another window’s edit to another paragraph, coming while someone types here, isn’t written over', async () => {
		const { type, rerender, last } = open()
		type('!')
		await vi.dynamicImportSettled()
		rerender({ doc: page('Hello, with an hour of work from the other window', 'World') } as never)
		flushSync()
		vi.advanceTimersByTime(1000)
		expect(last()).toContain('World!')
		expect(last()).toContain('an hour of work')
	})
	it('or at least shows here once the typing is handed back', async () => {
		const { type, rerender, shown } = open()
		type('!')
		await vi.dynamicImportSettled()
		rerender({ doc: page('Hello from the other window', 'World') } as never)
		flushSync()
		vi.advanceTimersByTime(1000)
		flushSync()
		expect(shown()).toContain('other window')
	})
	it('an onchange that throws once gets the text again without another key', () => {
		const got: string[] = []
		const onchange = vi.fn((d: unknown) => {
			if (onchange.mock.calls.length === 1) throw new Error('busy')
			got.push(JSON.stringify(d))
		})
		const { type, unmount } = open({ onchange })
		type('!')
		expect(() => vi.advanceTimersByTime(500)).toThrow('busy')
		window.dispatchEvent(new Event('pagehide'))
		unmount()
		expect(got.at(-1) ?? '').toContain('World!')
	})
	it('hands back each closing event’s typing: pagehide, beforeunload, hidden', () => {
		for (const leave of [
			() => window.dispatchEvent(new Event('pagehide')),
			() => window.dispatchEvent(new Event('beforeunload')),
			() => {
				vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
				document.dispatchEvent(new Event('visibilitychange'))
			},
		]) {
			const { type, last, unmount } = open()
			type('!')
			leave()
			expect(last()).toContain('World!')
			unmount()
			vi.restoreAllMocks()
		}
	})
	it('typing after a cancelled close is handed back too', () => {
		const { type, last } = open()
		type('1')
		window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
		type('2')
		vi.advanceTimersByTime(500)
		expect(last()).toContain('World12')
	})
	it('undo and redo are handed back', () => {
		const { type, last, handle } = open()
		type('!')
		vi.advanceTimersByTime(500)
		handle.history.undo()
		vi.advanceTimersByTime(500)
		expect(last()).not.toContain('World!')
		handle.history.redo()
		vi.advanceTimersByTime(500)
		expect(last()).toContain('World!')
	})
	it('an older save of its own coming back late doesn’t take newer words off the page', () => {
		const { type, rerender, onchange, shown, last } = open()
		type('1')
		vi.advanceTimersByTime(500)
		const first = JSON.parse(JSON.stringify(onchange.mock.calls[0][0]))
		type('2')
		vi.advanceTimersByTime(500)
		// A live query answers with the first save after the second was handed over.
		rerender({ doc: first } as never)
		flushSync()
		type('3')
		vi.advanceTimersByTime(500)
		expect(shown()).toContain('World123')
		expect(last()).toContain('World123')
	})
})
