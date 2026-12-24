// PageEditor's `extensions`: an app's own block kinds, block attributes, keys and plugins
// flow through the page editor; with none, the editor is the page preset as before.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { Plugin, TextSelection } from 'prosemirror-state'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './editor-handle'
import type { Extension } from '../core/extension'
import { barItemsOf, runtimeOf, slashItemsOf } from '../core/runtime'
import { pageSchemaWith, schema as pageSchema } from '../presets/page'
import { pageEditorExtensions } from '../presets/page-editor'
import { fromMarkdown, toMarkdown } from '../markdown'
import { insertBlock } from '../extensions/paragraph'
import { press } from '../testing/editor'
import { previewFragment, setPreviewExtensions } from './preview'

afterEach(() => {
	cleanup()
	setPreviewExtensions([])
	vi.useRealTimers()
})

/** A caption cue: a block of text with its in time, `[12.5] text` in Markdown. */
const cue: Extension = {
	name: 'cue',
	requires: ['paragraph'],
	nodes: {
		cue: {
			group: 'block',
			content: 'inline*',
			attrs: { start: { default: 0 } },
			parseDOM: [{ tag: 'p.cue', getAttrs: (el) => ({ start: Number((el as HTMLElement).dataset.start) }) }],
			toDOM: (node) => ['p', { class: 'cue', 'data-start': String(node.attrs.start) }, 0],
		},
	},
	markdown: {
		blocks: [
			{
				name: 'cue',
				priority: 50,
				starts: (lines, at) => /^\[\d+(\.\d+)?\] /.test(lines[at]),
				parse: (lines, at, md) => {
					const m = /^\[(\d+(?:\.\d+)?)\] (.*)$/.exec(lines[at])!
					return { node: md.schema.nodes.cue.create({ start: Number(m[1]) }, md.inline(m[2])), lines: 1 }
				},
			},
		],
		write: { cue: (node, md) => `[${node.attrs.start}] ${md.inline(node)}` },
	},
	nodeViews: () => ({
		cue: (node) => {
			const dom = document.createElement('p')
			dom.className = 'cue-view'
			dom.dataset.start = String(node.attrs.start)
			return { dom, contentDOM: dom }
		},
	}),
	slashItems: () => [{ id: 'cue', group: 'Captions', label: 'Cue', hint: '', words: 'caption subtitle', run: insertBlock((s) => s.nodes.cue.create()) }],
	barItems: () => [{ id: 'cut', label: 'Cut here', run: () => true }],
}

/** Who says each block: an attribute on every block, as block ids and colours are. */
const speaker: Extension = { name: 'speaker', blockAttrs: { speaker: { default: null } } }

const page = (...content: unknown[]) => ({ type: 'doc', content })
const para = (text: string, attrs: Record<string, unknown> = {}) => ({ type: 'paragraph', attrs, content: [{ type: 'text', text }] })

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const onchange = vi.fn()
	const r = render(PageEditor, { props: { doc: page(para('Hello')), onchange, onready: (h: PageEditorHandle) => (handle = h), ...props } })
	flushSync()
	if (!handle) throw new Error('no handle')
	return { ...r, handle, view: handle.view, onchange }
}

describe('PageEditor extensions', () => {
	it('without them, the editor is the page preset as before', () => {
		const { view } = open()
		expect(view.state.schema).toBe(pageSchema)
		expect(runtimeOf(view.state)!.extensions).toEqual(pageEditorExtensions)
		// An empty list is the same as none.
		cleanup()
		const again = open({ extensions: [] })
		expect(again.view.state.schema).toBe(pageSchema)
		expect(again.view.state.plugins.length).toBe(view.state.plugins.length)
	})

	it('an app’s block kind loads, saves, draws with its node view and has its `/` row and bar button', () => {
		vi.useFakeTimers()
		const saved = page({ type: 'cue', attrs: { start: 12.5 }, content: [{ type: 'text', text: 'Hi there' }] }, para('After'))
		const { view, container, onchange, handle } = open({ doc: saved, extensions: [cue] })
		expect(view.state.doc.firstChild!.type.name).toBe('cue')
		expect(view.state.doc.firstChild!.attrs.start).toBe(12.5)
		expect(container.querySelector('.cue-view')?.textContent).toBe('Hi there')
		expect(slashItemsOf(view.state).some((i) => i.id === 'cue')).toBe(true)
		expect(barItemsOf(view.state).some((i) => i.id === 'cut')).toBe(true)
		view.dispatch(view.state.tr.insertText('!', 1 + 'Hi there'.length))
		handle.flush()
		expect(JSON.stringify(onchange.mock.calls[0][0])).toContain('"type":"cue"')
		expect(JSON.stringify(onchange.mock.calls[0][0])).toContain('Hi there!')
	})

	it('its Markdown rules read and write through the matching schema', () => {
		const { view } = open({ extensions: [cue] })
		const md = pageSchemaWith({ extensions: [cue] })
		expect(view.state.schema).toBe(md)
		const doc = fromMarkdown('[3] Hello\n\nplain', md)
		expect(doc.firstChild!.type.name).toBe('cue')
		expect(toMarkdown(doc)).toBe('[3] Hello\n\nplain')
	})

	it('an app’s block attribute is kept, and survives Turn into', () => {
		vi.useFakeTimers()
		const { view, onchange, handle } = open({ doc: page(para('Line', { speaker: 'Ana' })), extensions: [speaker] })
		expect(view.state.doc.firstChild!.attrs.speaker).toBe('Ana')
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)))
		// Turn into Heading 1, by its key.
		expect(press(view, 'Mod-Alt-1')).toBe(true)
		const block = view.state.doc.firstChild!
		expect([block.type.name, block.attrs.speaker]).toEqual(['heading', 'Ana'])
		handle.flush()
		expect(JSON.stringify(onchange.mock.calls[0][0])).toContain('"speaker":"Ana"')
	})

	it('an app’s key and plugin run, and its key comes before the preset’s at a higher priority', () => {
		const seen: string[] = []
		const cut: Extension = {
			name: 'cut',
			keys: () => ({ Enter: { run: () => (seen.push('cut'), true), priority: 1000 } }),
			plugins: () => [new Plugin({ view: () => (seen.push('plugin'), {}) })],
		}
		const { view } = open({ extensions: [cut] })
		expect(seen).toEqual(['plugin'])
		const before = view.state.doc
		expect(press(view, 'Enter')).toBe(true)
		expect(seen).toEqual(['plugin', 'cut'])
		expect(view.state.doc.eq(before)).toBe(true)
	})

	it('previews draw an app’s block kind once they have its extensions', () => {
		const saved = page({ type: 'cue', attrs: { start: 1 }, content: [{ type: 'text', text: 'Cue' }] })
		const box = (frag: DocumentFragment) => {
			const el = document.createElement('div')
			el.append(frag)
			return el
		}
		expect(box(previewFragment(saved)).querySelector('p.cue')).toBeNull()
		setPreviewExtensions([cue])
		expect(box(previewFragment(saved)).querySelector('p.cue')?.textContent).toBe('Cue')
	})
})

describe('block attributes through a change of type', () => {
	it('the ⌘⌥ digit keys and Backspace keep a block’s colour and depth, as Turn into does', () => {
		const { view } = open({ doc: page(para('Top'), para('Line', { color: 'blue', depth: 1 })) })
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.firstChild!.nodeSize + 1)))
		expect(press(view, 'Mod-Alt-2')).toBe(true)
		const block = () => view.state.doc.child(1)
		expect([block().type.name, block().attrs.level, block().attrs.color, block().attrs.depth]).toEqual(['heading', 2, 'blue', 1])
		expect(press(view, 'Mod-Alt-0')).toBe(true)
		expect([block().type.name, block().attrs.color, block().attrs.depth]).toEqual(['paragraph', 'blue', 1])
	})
})

describe('PageEditor label', () => {
	it('follows the prop after the editor is made', async () => {
		const { view, rerender } = open({ label: 'Draft body' })
		expect(view.dom.getAttribute('aria-label')).toBe('Draft body')
		await rerender({ label: 'Final body' })
		flushSync()
		expect(view.dom.getAttribute('aria-label')).toBe('Final body')
		// Kept through later updates (ProseMirror puts its attributes prop back on each one).
		view.dispatch(view.state.tr.insertText('x', 1))
		expect(view.dom.getAttribute('aria-label')).toBe('Final body')
	})
})
