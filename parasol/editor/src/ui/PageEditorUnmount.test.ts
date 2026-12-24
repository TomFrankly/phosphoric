// PageEditor taken out mid-typing (a layout swap, a pane closed): its typing still reaches the app,
// and a focused page on a touch screen comes out without an error.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import PageEditor from './PageEditor.svelte'
import Swap from './PageEditorSwapFixture.test.svelte'
import type { PageEditorHandle } from './history.svelte'

const page = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

function open() {
	let handle: PageEditorHandle | undefined
	const onchange = vi.fn()
	const r = render(PageEditor, { props: { doc: page('Hello'), onchange, onready: (h: PageEditorHandle) => (handle = h) } })
	flushSync()
	const type = (text: string) => handle!.view.dispatch(handle!.view.state.tr.insertText(text, handle!.view.state.doc.content.size - 1))
	return { ...r, handle: handle!, onchange, type }
}

/** A touch screen's matchMedia: a coarse pointer, no hover. */
const coarse = (q: string) => ({ matches: /coarse|hover: none/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null as null, dispatchEvent: () => false })

describe('PageEditor taken out', () => {
	it('hands typing still in its pause to onchange', () => {
		const { type, onchange, unmount } = open()
		type(' there')
		expect(onchange).not.toHaveBeenCalled()
		unmount()
		expect(onchange).toHaveBeenCalledTimes(1)
		expect(JSON.stringify(onchange.mock.calls[0][0])).toContain('Hello there')
	})

	// A browser blurs a focused element as it's removed, while Svelte's {#if} is still updating (the
	// DOM comes out before the component's teardown runs); jsdom doesn't, so this does it.
	it('comes out of an {#if} with focus on a touch screen: no error, and its typing handed over', () => {
		vi.stubGlobal('matchMedia', coarse)
		const remove = Element.prototype.remove
		const spy = vi.spyOn(Element.prototype, 'remove').mockImplementation(function (this: Element) {
			const active = document.activeElement
			if (active instanceof HTMLElement && this.contains(active)) active.blur()
			remove.call(this)
		})
		let handle: PageEditorHandle | undefined
		const onchange = vi.fn()
		const { component } = render(Swap, { props: { onchange, onready: (h: PageEditorHandle) => (handle = h) } })
		flushSync()
		handle!.view.focus()
		flushSync()
		handle!.view.dispatch(handle!.view.state.tr.insertText('!', handle!.view.state.doc.content.size - 1))
		const errors: unknown[] = []
		const report = (e: ErrorEvent) => (errors.push(e.error), e.preventDefault())
		window.addEventListener('error', report)
		try {
			expect(() => flushSync(() => component.hide())).not.toThrow()
		} finally {
			spy.mockRestore()
			window.removeEventListener('error', report)
		}
		expect(errors).toEqual([])
		expect(JSON.stringify(onchange.mock.calls.at(-1)?.[0])).toContain('Hello!')
	})

	it('comes out with focus on a touch screen without an error', () => {
		vi.stubGlobal('matchMedia', coarse)
		const { handle, type, onchange, unmount } = open()
		handle.view.focus()
		flushSync()
		type('!')
		expect(() => unmount()).not.toThrow()
		expect(JSON.stringify(onchange.mock.calls.at(-1)?.[0])).toContain('Hello!')
	})
})
