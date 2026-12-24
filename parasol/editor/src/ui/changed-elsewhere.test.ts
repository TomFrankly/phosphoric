// A page changed somewhere else while it's open here: what comes in, what is asked, and that two
// windows on one page end with every word (PageEditor, known-pages.ts, changed-elsewhere.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { Rng } from '../testing/arbitrary'
import { idBlocks } from '../model/ids'
import type { PageEditorHandle } from './editor-handle'
import PageEditor from './PageEditor.svelte'

type Json = { type: string; content?: Json[]; attrs?: Record<string, unknown>; text?: string }
const p = (text: string, id?: string): Json => ({ type: 'paragraph', ...(id && { attrs: { id } }), ...(text && { content: [{ type: 'text', text }] }) })
const page = (...texts: string[]): Json => ({ type: 'doc', content: texts.map((t, i) => p(t, `block-${i}`)) })
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
	vi.useRealTimers()
})

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const onchange = vi.fn()
	const r = render(PageEditor, { props: { doc: page('one', 'two'), onchange, onready: (h: PageEditorHandle) => (handle = h), ...props } as never })
	flushSync()
	const view = handle!.view
	return {
		...r,
		view,
		onchange,
		text: () => view.state.doc.textBetween(0, view.state.doc.content.size, '|'),
		/** Types at the end of block `i`. */
		type: async (text: string, i = view.state.doc.childCount - 1) => {
			let at = 0
			for (let k = 0; k <= i; k++) at += view.state.doc.child(k).nodeSize
			view.dispatch(view.state.tr.insertText(text, at - 1))
			await vi.dynamicImportSettled()
		},
		set: async (doc: unknown) => {
			await r.rerender({ doc } as never)
			flushSync()
			await vi.dynamicImportSettled()
			flushSync()
		},
		pause: () => (vi.advanceTimersByTime(500), flushSync()),
		last: () => onchange.mock.calls.at(-1)?.[0] as Json,
	}
}

describe('the same text changed here and somewhere else', () => {
	const clash = async (props = {}) => {
		const e = open(props)
		await e.type(' here')
		await e.set(page('one', 'two there'))
		return e
	}
	it('keeps this side’s, says so, and offers the other', async () => {
		const e = await clash()
		expect(e.text()).toBe('one|two here')
		expect(screen.getByRole('status').textContent).toContain('two there')
		e.pause()
		expect(JSON.stringify(e.last())).toContain('two here')
	})
	it('Keep both puts the other version under this one, as one undo step, and saves it', async () => {
		const e = await clash()
		await fireEvent.click(screen.getByRole('button', { name: 'Keep both' }))
		expect(e.text()).toBe('one|two here|two there')
		expect(new Set(idBlocks(e.view.state.doc).map((b) => b.id)).size).toBe(3)
		expect(screen.queryByRole('status')).toBeNull()
		e.pause()
		expect(JSON.stringify(e.last())).toContain('two there')
	})
	it('Keep mine closes it', async () => {
		const e = await clash()
		await fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }))
		expect(e.text()).toBe('one|two here')
		expect(screen.queryByRole('status')).toBeNull()
	})
	it('an app that shows it itself gets both versions, and no notice draws', async () => {
		const onconflict = vi.fn(() => true)
		await clash({ onconflict, id: 'the-page' })
		expect(onconflict).toHaveBeenCalledWith([{ mine: expect.objectContaining({ content: [{ type: 'text', text: 'two here' }] }), theirs: expect.objectContaining({ content: [{ type: 'text', text: 'two there' }] }) }], 'the-page')
		expect(screen.queryByRole('status')).toBeNull()
	})
	it('a store that drops the spaces at a line’s end hasn’t changed the text', async () => {
		const e = open()
		await e.type(' and ')
		e.pause()
		await e.type('more')
		await e.set(page('one', 'two and'))
		expect(e.text()).toBe('one|two and more')
		expect(screen.queryByRole('status')).toBeNull()
	})
})

describe('a page whose saved copy can’t be read any more', () => {
	it('keeps what was typed on the page, saves nothing, and saves it when asked', async () => {
		const e = open()
		await e.type(' here')
		await e.set({ type: 'note', body: 'theirs' })
		vi.advanceTimersByTime(20_000)
		window.dispatchEvent(new Event('pagehide'))
		flushSync()
		expect(e.onchange).not.toHaveBeenCalled()
		expect(e.text()).toBe('one|two here')
		expect(e.view.editable).toBe(false)
		await fireEvent.click(screen.getByRole('button', { name: 'Save mine instead' }))
		flushSync()
		expect(JSON.stringify(e.last())).toContain('two here')
		expect(e.view.editable).toBe(true)
	})
})

describe('the app’s own changes to the page', () => {
	it('clearing the page it holds clears it here (a composer after Send)', async () => {
		const e = open({ doc: null })
		await e.type('sent')
		e.pause()
		await e.set(e.last())
		await e.set(null)
		expect(e.text()).toBe('')
	})
	it('putting back a version it held shows it', async () => {
		const first = page('one', 'two')
		const e = open({ doc: first })
		await e.type(' more')
		e.pause()
		await e.set(e.last())
		await e.set(first)
		expect(e.text()).toBe('one|two')
	})
	it('a late copy of an older version, just read from a store, changes nothing', async () => {
		const e = open()
		await e.type(' more')
		e.pause()
		await e.set(e.last())
		await e.set(page('one', 'two'))
		expect(e.text()).toBe('one|two more')
	})
})

it('words handed over but not yet in the page that comes in stay', async () => {
	const e = open()
	await e.type(' here')
	e.pause()
	// Written in another window on the page as it was before that save.
	await e.set(page('one there', 'two'))
	expect(e.text()).toBe('one there|two here')
	e.pause()
	expect(JSON.stringify(e.last())).toContain('two here')
	expect(JSON.stringify(e.last())).toContain('one there')
})

it('typing on is handed back within 1.5 seconds', async () => {
	const e = open()
	for (let i = 0; i < 16; i++) (await e.type('x'), vi.advanceTimersByTime(100))
	expect(e.onchange).toHaveBeenCalledTimes(1)
})

it('two windows typing in one page, whatever order their saves arrive in, settle on one page with every word', async () => {
	for (let seed = 0; seed < 120; seed++) {
		const rng = new Rng(seed)
		let stored: Json = page('one', 'two', 'three', 'four')
		let conflicts = 0
		const windows = [0, 1].map((w) => {
			const e = open({ doc: copy(stored), onconflict: (c: unknown[]) => ((conflicts += c.length), true), onchange: (d: Json) => ((stored = copy(d)), sent.push(1 - w)) })
			return e
		})
		const sent: number[] = []
		let n = 0
		const words: string[] = []
		for (let turn = 0; turn < 14; turn++) {
			const w = rng.int(2)
			if (rng.chance(0.6)) {
				const word = ` w${w}n${n++}.`
				words.push(word.trim())
				// Each window in its own blocks, so nothing is asked.
				await windows[w].type(word, w * 2 + rng.int(2))
			}
			if (rng.chance(0.4)) windows[w].pause()
			if (sent.length && rng.chance(0.7)) await windows[sent.shift()!].set(copy(stored))
		}
		let rounds = 0
		for (; rounds < 20; rounds++) {
			vi.advanceTimersByTime(2000)
			if (!sent.length) break
			while (sent.length) await windows[sent.shift()!].set(copy(stored))
		}
		expect(rounds, `seed ${seed} keeps saving`).toBeLessThan(20)
		expect(conflicts, `seed ${seed}`).toBe(0)
		const now = windows.map((e) => e.text())
		for (const w of words) expect(now[0], `seed ${seed}`).toContain(w)
		expect(now[0], `seed ${seed}`).toBe(now[1])
		cleanup()
	}
}, 60_000)
