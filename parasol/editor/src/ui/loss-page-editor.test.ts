// What a person can lose through PageEditor: pages it can't read, pages shown only to read, and a
// page that changes somewhere else while it's open here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './history.svelte'

const p = (text: string) => ({ type: 'paragraph', ...(text && { content: [{ type: 'text', text }] }) })
const page = (...texts: string[]) => ({ type: 'doc', content: texts.map(p) })

beforeEach(() => {
	vi.useFakeTimers()
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
	vi.useRealTimers()
})

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const onchange = vi.fn()
	const r = render(PageEditor, { props: { onchange, onready: (h: PageEditorHandle) => (handle = h), ...props } })
	flushSync()
	const view = () => handle!.view
	return {
		...r,
		onchange,
		view,
		text: () => view().state.doc.textBetween(0, view().state.doc.content.size, '\n'),
		type: async (text: string) => {
			view().dispatch(view().state.tr.insertText(text, view().state.doc.content.size - 1))
			// The first change loads the code that joins two versions of a page.
			await vi.dynamicImportSettled()
		},
		set: async (next: Record<string, unknown>) => {
			await r.rerender(next)
			flushSync()
		},
		/** Everything handed to the app, once every pause is over. */
		saved: () => {
			vi.advanceTimersByTime(5000)
			return onchange.mock.calls.map((c) => JSON.stringify(c[0]))
		},
	}
}

/** Saved JSON that isn't a page at all (a wrong type in the column, a bad migration). */
const UNREADABLE = { type: 'note', body: 'All my work' }

describe('a page that could not be read', () => {
	it('is never handed back changed when it opens', () => {
		const e = open({ doc: UNREADABLE })
		expect(e.view().editable).toBe(false)
		expect(e.saved()).toEqual([])
	})
	it('is never handed back changed by the page tree adding its child pages', async () => {
		const child = { id: 'c1', title: 'Child', parent: 'p', trashed: false }
		const pages = { get: (id: string) => (id === 'c1' ? child : null), children: () => [child], place() {}, trash() {}, restore() {}, duplicate: (): null => null, watch: (): (() => void) => () => {}, watchChildren: (): (() => void) => () => {} }
		const e = open({ doc: UNREADABLE, id: 'p', services: { pages } })
		await vi.advanceTimersByTimeAsync(5000)
		expect(e.saved()).toEqual([])
	})
	it('that arrives while an empty page is open can not be typed over', async () => {
		const e = open({ doc: null })
		await e.set({ doc: UNREADABLE })
		expect(e.view().editable).toBe(false)
	})
	it('that arrives over a page with text can not be typed over', async () => {
		const e = open({ doc: page('Hello') })
		await e.set({ doc: UNREADABLE })
		expect(e.view().editable).toBe(false)
	})
	it('and then arrives readable shows, and can be edited again', async () => {
		const e = open({ doc: UNREADABLE })
		await e.set({ doc: page('Fixed') })
		expect(e.text()).toBe('Fixed')
		expect(e.view().editable).toBe(true)
	})
})

describe('a page changed somewhere else while it is open here', () => {
	it('shows the change when nothing is being typed', async () => {
		const e = open({ doc: page('One', 'Two') })
		await e.set({ doc: page('One', 'Two', 'From my phone') })
		expect(e.text()).toBe('One\nTwo\nFrom my phone')
	})
	it('keeps the other side’s words when they arrive in the pause after typing', async () => {
		const e = open({ doc: page('One', 'Two') })
		await e.type(' typed here')
		await e.set({ doc: page('One', 'From my phone', 'Two') })
		const last = e.saved().at(-1)
		expect(last).toContain('typed here')
		expect(last).toContain('From my phone')
	})
	it('words typed before the page’s own content arrives don’t replace it', async () => {
		const e = open({ doc: null })
		await e.type('Quick')
		await e.set({ doc: page('A long page', 'already written') })
		expect(e.saved().at(-1)).toContain('already written')
	})
	it('a late copy of an earlier save doesn’t take out words typed since', async () => {
		const e = open({ doc: page('One') })
		await e.type(' two')
		const first = JSON.parse(e.saved()[0])
		await e.type(' three')
		e.saved()
		// The app's store answers the first save now, as a fresh object.
		await e.set({ doc: first })
		expect(e.text()).toBe('One two three')
	})
	it('undo still works for what was typed here after the change comes in', async () => {
		const e = open({ doc: page('One') })
		await e.type(' typed')
		e.saved()
		await e.set({ doc: page('One typed', 'theirs') })
		const { undo } = await import('../extensions/history')
		undo(e.view().state, e.view().dispatch)
		expect(e.text()).toBe('One\ntheirs')
	})
})
