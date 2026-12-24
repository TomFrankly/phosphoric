// PageEditor's handle opens the link field from outside: an app's command palette offers
// Insert link, which does what ⌘K does on the selection or the link under the caret.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { TextSelection } from 'prosemirror-state'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './editor-handle'
// Its layout stubs: jsdom measures nothing, and the format bar measures the selection.
import '../testing'

afterEach(cleanup)

const PAGE = {
	type: 'doc',
	content: [
		{ type: 'paragraph', content: [{ type: 'text', text: 'Plain words ' }, { type: 'text', text: 'linked', marks: [{ type: 'link', attrs: { href: 'https://example.org/' } }] }] },
		{ type: 'code_block', content: [{ type: 'text', text: 'code' }] },
	],
}

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	render(PageEditor, { props: { doc: PAGE, onchange: vi.fn(), onready: (h: PageEditorHandle) => (handle = h), ...props } })
	flushSync()
	if (!handle) throw new Error('no handle')
	const h = handle
	const select = (from: number, to = from) => h.view.dispatch(h.view.state.tr.setSelection(TextSelection.create(h.view.state.doc, from, to)))
	const field = () => document.querySelector<HTMLInputElement>('[data-testid="link-field"]')
	return { handle: h, select, field }
}

describe('editLink on the handle', () => {
	it('opens the link field on selected text', async () => {
		const { handle, select, field } = open()
		select(1, 6)
		expect(handle.canEditLink()).toBe(true)
		expect(handle.editLink()).toBe(true)
		await tick()
		await tick()
		expect(field()).not.toBeNull()
		expect(field()!.value).toBe('')
	})

	it('opens it on the link under a bare caret, with its address', async () => {
		const { handle, select, field } = open()
		select(16)
		expect(handle.editLink()).toBe(true)
		await tick()
		await tick()
		expect(field()?.value).toBe('https://example.org/')
	})

	it('does nothing with a bare caret outside a link, in code, or on a read-only page', () => {
		const { handle, select, field } = open()
		select(3)
		expect(handle.canEditLink()).toBe(false)
		expect(handle.editLink()).toBe(false)
		select(22, 24)
		expect(handle.editLink()).toBe(false)
		expect(field()).toBeNull()
		cleanup()
		const ro = open({ readOnly: true })
		ro.select(1, 6)
		expect(ro.handle.canEditLink()).toBe(false)
		expect(ro.handle.editLink()).toBe(false)
	})
})
