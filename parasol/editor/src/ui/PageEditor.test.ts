// PageEditor's load, hand-over and leave path: how a page gets in and how typing gets back to the app.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './history.svelte'
import { readPage, schema } from '../presets/page'
import { fromMarkdown, writeMarkdownCached } from '../markdown'
import { typedDate } from '../extensions/mention'
import { fillClipboard, writesMarkdown } from '../extensions/clipboard'

const page = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })

let hidden: { mockRestore(): void } | undefined
/** The tab hidden, as the browser says it. */
function hideTab() {
	hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
	document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => {
	cleanup()
	hidden?.mockRestore()
	hidden = undefined
	vi.useRealTimers()
})

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const onchange = vi.fn()
	const r = render(PageEditor, { props: { doc: page('Hello'), onchange, onready: (h: PageEditorHandle) => (handle = h), ...props } })
	flushSync()
	if (!handle) throw new Error('no handle')
	const type = (text: string) => handle!.view.dispatch(handle!.view.state.tr.insertText(text, handle!.view.state.doc.content.size - 1))
	return { ...r, handle, onchange, type }
}

describe('PageEditor leaving the page', () => {
	it("tells onexit whether the tab was hidden or the page is closing", () => {
		vi.useFakeTimers()
		const onexit = vi.fn()
		const { type, onchange } = open({ onexit })
		type(' there')
		hideTab()
		expect(onexit).toHaveBeenCalledTimes(1)
		expect(onexit.mock.calls[0][2]).toBe('hidden')
		type('!')
		window.dispatchEvent(new Event('pagehide'))
		expect(onexit).toHaveBeenCalledTimes(2)
		expect(onexit.mock.calls[1][2]).toBe('closing')
		// Handed over once each: the pause's save has nothing left.
		vi.advanceTimersByTime(1000)
		expect(onchange).not.toHaveBeenCalled()
	})

	it('hands a hidden tab’s typing to onchange when there is no onexit', () => {
		const { type, onchange } = open()
		type(' there')
		hideTab()
		expect(onchange).toHaveBeenCalledTimes(1)
		expect(JSON.stringify(onchange.mock.calls[0][0])).toContain('Hello there')
	})
})

describe('PageEditor flush', () => {
	it('hands the typing still in its pause to onchange at once, and only once', () => {
		vi.useFakeTimers()
		const { type, onchange, handle } = open()
		type(' world')
		expect(onchange).not.toHaveBeenCalled()
		handle.flush()
		expect(onchange).toHaveBeenCalledTimes(1)
		expect(JSON.stringify(onchange.mock.calls[0][0])).toContain('Hello world')
		vi.advanceTimersByTime(1000)
		expect(onchange).toHaveBeenCalledTimes(1)
		// Nothing waiting: nothing to hand over.
		handle.flush()
		expect(onchange).toHaveBeenCalledTimes(1)
	})
})

describe('PageEditor opening a page', () => {
	/** A saved page that counts how often its blocks are looked at. */
	function counted() {
		const content = page('Hi').content
		const json = {
			type: 'doc',
			reads: 0,
			get content() {
				json.reads++
				return content
			},
		}
		return json
	}

	it('reads the saved JSON once, not once more for the effect that follows it', () => {
		const once = counted()
		readPage(once)
		const json = counted()
		open({ doc: json })
		expect(json.reads).toBe(once.reads)
	})

	it('takes a document already made, without its JSON, and hands back the same page', () => {
		vi.useFakeTimers()
		const node = fromMarkdown('Hello\n\n- a list\n', schema)
		const { handle, type, onchange } = open({ doc: node })
		expect(handle.view.state.doc.textContent).toBe('Helloa list')
		expect(handle.view.state.doc.firstChild!.attrs.id).toBe(readPage(node.toJSON()).doc.firstChild!.attrs.id)
		type('!')
		handle.flush()
		expect(JSON.stringify(onchange.mock.calls[0][0])).toContain('a list!')
	})
	it('still takes a new doc from outside once it is made', async () => {
		const { handle, rerender } = open()
		await rerender({ doc: page('Changed elsewhere') })
		flushSync()
		expect(handle.view.state.doc.textContent).toBe('Changed elsewhere')
	})
})

describe('PageEditor reading typed dates', () => {
	// Checked by what it reads: chrono-node is in once a phrase names a day.
	const reads = () => typedDate('next friday') !== null
	it('loads the phrase reader once the page has the caret, not for a page only read', async () => {
		const { handle } = open()
		await new Promise((done) => setTimeout(done, 300))
		expect(reads()).toBe(false)
		handle.view.focus()
		await vi.waitFor(() => expect(reads()).toBe(true), { timeout: 5000 })
	})
})

describe('PageEditor output', () => {
	it("hands over the document itself with output 'node', null for an empty page", () => {
		const { handle, type, onchange } = open({ output: 'node' })
		type(' you')
		handle.flush()
		const got = onchange.mock.calls[0][0]
		expect(got).toBe(handle.view.state.doc)
		expect(writeMarkdownCached(got)).toBe('Hello you\n')
		handle.view.dispatch(handle.view.state.tr.delete(1, handle.view.state.doc.content.size - 1))
		handle.flush()
		expect(onchange.mock.calls[1][0]).toBeNull()
	})
})

describe('PageEditor initialDoc', () => {
	it('reads it once: the app can drop its copy, and a later value changes nothing', async () => {
		const { handle, rerender } = open({ doc: undefined, initialDoc: page('Once') })
		expect(handle.view.state.doc.textContent).toBe('Once')
		await rerender({ initialDoc: null })
		flushSync()
		expect(handle.view.state.doc.textContent).toBe('Once')
		await rerender({ initialDoc: page('Other'), doc: page('Other') })
		flushSync()
		expect(handle.view.state.doc.textContent).toBe('Once')
	})
})

describe('PageEditor markdownText', () => {
	const copied = (view: PageEditorHandle['view']) => {
		const got: Record<string, string> = {}
		const data = { setData: (type: string, value: string): void => void (got[type] = value), clearData: (): void => {} } as unknown as DataTransfer
		fillClipboard(data, [view.state.doc.firstChild!], view)
		return got['text/plain']
	}
	const heading = { type: 'doc', content: [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Title' }] }] }
	it('copies Markdown as plain text by default', () => {
		const { handle } = open({ doc: heading })
		expect(writesMarkdown(handle.view)).toBe(true)
		expect(copied(handle.view)).toBe('## Title')
	})
	it('copies bare text with it off, and follows the prop', async () => {
		const { handle, rerender } = open({ doc: heading, markdownText: false })
		expect(copied(handle.view)).toBe('Title')
		await rerender({ markdownText: true })
		flushSync()
		expect(copied(handle.view)).toBe('## Title')
	})
})
