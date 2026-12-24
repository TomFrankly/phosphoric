// A keyboard toolbar a native shell draws itself (setKeyboardToolbarHost): PageEditor hands it the
// tools as data while the page has focus on a touch screen, draws no bar of its own, and runs the
// tool the host says was pressed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { TextSelection } from 'prosemirror-state'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './editor-handle'
import { setKeyboardToolbarHost, type KeyboardTool, type KeyboardToolbarHost } from './keyboard-host.svelte'
import { keyboardTools, runKeyboardTool } from './keyboard-toolbar'

const page = (...texts: string[]) => ({ type: 'doc', content: texts.map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })) })
const list = (...texts: string[]) => ({ type: 'doc', content: texts.map((text) => ({ type: 'flat_list_item', attrs: { kind: 'bullet', depth: 0 }, content: [{ type: 'text', text }] })) })

function open(doc: unknown = page('Hello world', 'Second')) {
	let handle: PageEditorHandle | undefined
	render(PageEditor, { props: { doc, onchange: () => {}, onready: (h: PageEditorHandle) => (handle = h) } })
	flushSync()
	if (!handle) throw new Error('no handle')
	const view = handle.view
	/** The page has focus, and the tools, which load apart, are in. */
	const focus = async () => {
		view.dom.dispatchEvent(new FocusEvent('focus'))
		flushSync()
		await import('./touch-tools')
		await new Promise((done) => setTimeout(done))
		flushSync()
	}
	const blur = () => (view.dom.dispatchEvent(new FocusEvent('blur')), flushSync())
	const caret = (pos: number) => (view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos))), flushSync())
	return { view, focus, blur, caret }
}

/** A host that keeps what it was last shown, as a native shell would. */
function fakeHost() {
	const seen: { tools: KeyboardTool[] | null; run: ((id: string) => void) | null; hides: number } = { tools: null, run: null, hides: 0 }
	const host: KeyboardToolbarHost = {
		show(tools, run) {
			seen.tools = tools
			seen.run = run
		},
		hide() {
			seen.tools = null
			seen.hides++
		},
	}
	return { host, seen }
}
const ids = (tools: KeyboardTool[] | null) => (tools ?? []).map((t) => t.id)
const tool = (tools: KeyboardTool[] | null, id: string) => (tools ?? []).find((t) => t.id === id)

beforeEach(() => vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse'), media: query, addEventListener() {}, removeEventListener() {} })))
afterEach(() => {
	setKeyboardToolbarHost(null)
	cleanup()
	vi.unstubAllGlobals()
})

describe('keyboard toolbar host', () => {
	it('gets the tools while the page has focus, and the page draws no bar of its own', async () => {
		const { host, seen } = fakeHost()
		setKeyboardToolbarHost(host)
		const { focus, blur } = open()
		expect(seen.tools).toBeNull()
		await focus()
		expect(document.querySelector('[data-testid="keyboard-toolbar"]')).toBeNull()
		expect(ids(seen.tools)).toEqual(expect.arrayContaining(['add', 'format', 'indent', 'outdent', 'undo', 'redo', 'done']))
		expect(ids(seen.tools).at(-1)).toBe('done')
		blur()
		expect(seen.hides).toBe(1)
		expect(seen.tools).toBeNull()
	})

	it('runs what the host says was pressed, and shows the change', async () => {
		const { host, seen } = fakeHost()
		setKeyboardToolbarHost(host)
		const { view, focus } = open()
		await focus()
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)))
		flushSync()
		seen.run!('strong')
		flushSync()
		expect(view.state.doc.rangeHasMark(1, 6, view.state.schema.marks.strong)).toBe(true)
		// Format's second row says Bold is on, and so does Format.
		const format = tool(seen.tools, 'format')!
		expect(format.pressed).toBe(true)
		expect(tool(format.layer!, 'strong')?.pressed).toBe(true)
		seen.run!('undo')
		flushSync()
		expect(view.state.doc.rangeHasMark(1, 6, view.state.schema.marks.strong)).toBe(false)
	})

	it('puts the moving tools first in a list', () => {
		const { view } = open(list('One', 'Two'))
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)))
		const inList = ids(keyboardTools(view, { canLink: () => false }))
		expect(inList.slice(0, 2)).toEqual(['outdent', 'indent'])
		const { view: plain } = open()
		const inText = ids(keyboardTools(plain, { canLink: () => false }))
		expect(inText[0]).toBe('add')
		expect(inText.indexOf('indent')).toBeGreaterThan(inText.indexOf('format'))
	})

	it('offers the `/` menu’s blocks as Add block’s grid, and adds one without typing `/`', () => {
		const { view } = open(page('Hello'))
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6)))
		const add = tool(keyboardTools(view, { canLink: () => false }), 'add')!
		const h1 = add.grid!.find((b) => b.label === 'Heading 1')!
		expect(h1.id).toBe('block:h1')
		expect(h1.group).toBeTruthy()
		runKeyboardTool(view, h1.id, { onlink: () => {}, onpick: () => {} })
		// A line with text keeps it: the heading is a new line below.
		expect(view.state.doc.child(0).textContent).toBe('Hello')
		expect(view.state.doc.child(1).type.name).toBe('heading')
		expect(view.state.doc.textContent).not.toContain('/')
	})

	it('asks the page for a file for a picture, and deletes the caret’s block', () => {
		const { view } = open(page('One', 'Two'))
		const picks: string[] = []
		const tools = keyboardTools(view, { canLink: () => false })
		const picture = tool(tools, 'add')!.grid!.find((b) => b.label === 'Image')
		if (picture) runKeyboardTool(view, picture.id, { onlink: () => {}, onpick: (k) => picks.push(k) })
		expect(runKeyboardTool(view, 'image', { onlink: () => {}, onpick: (k) => picks.push(k) })).toBe(true)
		expect(picks.at(-1)).toBe('image')
		const before = view.state.doc.childCount
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 2)))
		runKeyboardTool(view, 'delete', { onlink: () => {}, onpick: () => {} })
		expect(view.state.doc.childCount).toBe(before - 1)
		expect(runKeyboardTool(view, 'nothing-here', { onlink: () => {}, onpick: () => {} })).toBe(false)
	})
})

describe('More’s card', () => {
	const none = { onlink: () => {}, onpick: () => {} }

	it('carries the caret’s block’s actions, with Turn into and Color as second pages', () => {
		const { view } = open(page('One', 'Two'))
		const more = tool(keyboardTools(view, { canLink: () => false }), 'more')!
		const card = more.card!
		expect(card.map((r) => r.label)).toEqual(['Turn into', 'Color', 'Duplicate', 'Insert above', 'Insert below', 'Delete'])
		expect(card.at(-1)?.destructive).toBe(true)
		const turn = card[0].items!
		expect(turn.find((r) => r.pressed)?.id).toBe('card:turn:text')
		const color = card[1].items!
		expect(color.filter((r) => r.label === 'Default').map((r) => r.group)).toEqual(['Text color', 'Background color'])
		expect(color.find((r) => r.id === 'card:color:red')?.color).toBe('var(--parasol-hue-red-text)')
		expect(color.find((r) => r.id === 'card:color:red_background')?.tint).toBe('var(--parasol-hue-red-tint)')
	})

	it('does each row on the caret’s block', () => {
		const { view } = open(page('One', 'Two'))
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)))
		runKeyboardTool(view, 'card:turn:h2', none)
		expect(view.state.doc.child(0).type.name).toBe('heading')
		runKeyboardTool(view, 'card:color:blue_background', none)
		const more = () => tool(keyboardTools(view, { canLink: () => false }), 'more')!.card!
		expect(more()[1].items!.find((r) => r.id === 'card:color:blue_background')?.pressed).toBe(true)
		runKeyboardTool(view, 'card:duplicate', none)
		expect(view.state.doc.childCount).toBe(3)
		runKeyboardTool(view, 'card:below', none)
		expect(view.state.doc.childCount).toBe(4)
		runKeyboardTool(view, 'card:delete', none)
		expect(view.state.doc.childCount).toBe(3)
		expect(runKeyboardTool(view, 'card:turn:nothing', none)).toBe(false)
		expect(runKeyboardTool(view, 'card:color:plaid', none)).toBe(false)
	})
})
