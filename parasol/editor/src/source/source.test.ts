// MarkdownSource: CodeMirror loaded on demand, the Markdown in and out, raw HTML read as HTML.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup, waitFor } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { readFileSync } from 'node:fs'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { HighlightStyle, StreamLanguage, ensureSyntaxTree, highlightingFor, language as languageFacet, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import MarkdownSource from './MarkdownSource.svelte'
import { codeHighlight, sourceExtensions } from './source-view'
import type { MarkdownSourceHandle } from './types'

// jsdom lays nothing out: CodeMirror measures text ranges, which it lacks.
const empty = (): DOMRectList => Object.assign([] as DOMRect[], { item: (): DOMRect | null => null }) as unknown as DOMRectList
Range.prototype.getClientRects ??= empty
Range.prototype.getBoundingClientRect ??= () => new DOMRect()

afterEach(() => cleanup())

const BODY = '# Title\n\nSome *text* with a [link](/x/).\n\n<!--more-->\n\n<iframe src="https://example.com/embed" width="560"></iframe>\n\n::youtube[abc]\n'

async function open(props: Record<string, unknown> = {}) {
	let handle: MarkdownSourceHandle | undefined
	const onchange = vi.fn()
	const r = render(MarkdownSource, { props: { value: BODY, label: 'Body, Markdown', onchange, onready: (h: MarkdownSourceHandle) => (handle = h), ...props } })
	await waitFor(() => expect(handle).toBeDefined())
	return { ...r, handle: handle!, onchange }
}

describe('MarkdownSource', () => {
	it('loads CodeMirror only with import(): no static import of it in the part or its entry', () => {
		for (const file of ['./MarkdownSource.svelte', './index.ts']) {
			const text = readFileSync(new URL(file, import.meta.url), 'utf8')
			expect(text, file).not.toMatch(/import\s+(?!type\b)[^'"]*['"]@(codemirror|lezer)\//)
			expect(text, file).not.toMatch(/import\s+(?!type\b)[^'"]*['"]\.\/source-view['"]/)
		}
	})

	it('shows the text while it loads, then the editor with the same text and its accessible name', async () => {
		const r = render(MarkdownSource, { props: { value: BODY, label: 'Body, Markdown' } })
		expect(r.container.querySelector('.parasol-source-wait')?.textContent).toBe(BODY)
		await waitFor(() => expect(r.container.querySelector('.cm-content')).not.toBeNull())
		const content = r.container.querySelector('.cm-content')!
		expect(content.getAttribute('aria-label')).toBe('Body, Markdown')
		expect(content.getAttribute('aria-multiline')).toBe('true')
		expect(r.container.querySelector('.parasol-source-wait')).toBeNull()
	})

	it('hands each change back as the whole text', async () => {
		const { handle, onchange } = await open()
		handle.view.dispatch({ changes: { from: 0, insert: 'Hi ' } })
		expect(onchange).toHaveBeenLastCalledWith('Hi ' + BODY)
		expect(handle.text).toBe('Hi ' + BODY)
	})

	it('takes a new value from outside without calling it a change, and ignores its own text handed back', async () => {
		const { handle, onchange, rerender } = await open()
		await rerender({ value: 'Their version\n' })
		flushSync()
		expect(handle.text).toBe('Their version\n')
		expect(onchange).not.toHaveBeenCalled()
		handle.view.dispatch({ changes: { from: 0, insert: 'X' } })
		const undoDepth = handle.view.state.doc.length
		await rerender({ value: 'XTheir version\n' })
		expect(handle.view.state.doc.length).toBe(undoDepth)
	})

	it('shared, takes a new value as just its change: the caret stays, undo undoes only its own typing', async () => {
		const { handle, onchange, rerender } = await open({ shared: true })
		const { undo } = await import('@codemirror/commands')
		const at = BODY.indexOf('Some')
		handle.view.dispatch({ changes: { from: at, insert: 'Mine ' }, selection: { anchor: at + 5 } })
		onchange.mockClear()
		// The other editor typed at the very start.
		await rerender({ value: 'Theirs ' + handle.text })
		flushSync()
		expect(onchange).not.toHaveBeenCalled()
		expect(handle.view.state.selection.main.head).toBe(at + 5 + 7)
		undo(handle.view)
		expect(handle.text).toBe('Theirs ' + BODY)
		expect(onchange).toHaveBeenLastCalledWith('Theirs ' + BODY)
	})

	it('wraps lines unless told not to, and can be read-only', async () => {
		const a = await open()
		expect(a.container.querySelector('.cm-lineWrapping')).not.toBeNull()
		cleanup()
		const b = await open({ wrap: false, readOnly: true })
		expect(b.container.querySelector('.cm-lineWrapping')).toBeNull()
		expect(b.handle.view.state.readOnly).toBe(true)
	})

	it('finds the line at a point and a line’s box', async () => {
		const { handle } = await open()
		const box = handle.lineBox(3)
		expect(handle.lineAtY(box.top + 1).line).toBe(3)
		handle.select(5)
		expect(handle.view.state.doc.lineAt(handle.view.state.selection.main.head).number).toBe(5)
	})
})

describe('the Markdown language', () => {
	const parse = (doc: string) => {
		const state = EditorState.create({ doc, extensions: sourceExtensions({ label: 'x' }) })
		return ensureSyntaxTree(state, state.doc.length, 5000)!
	}
	/** The nodes at a place, innermost first (raw HTML is an inner tree, entered here). */
	const at = (doc: string, find: string, after = 1) => {
		const names: string[] = []
		for (let n: { name: string; parent: unknown } | null = parse(doc).resolveInner(doc.indexOf(find) + after, 1) as never; n; n = n.parent as never) names.push(n.name)
		return names
	}

	it('reads raw HTML in the Markdown as HTML: comments, embeds and their attributes', () => {
		expect(at(BODY, '# Title')).toContain('ATXHeading1')
		expect(at(BODY, 'more')).toEqual(expect.arrayContaining(['Comment', 'CommentBlock']))
		expect(at(BODY, 'iframe')).toEqual(expect.arrayContaining(['TagName', 'HTMLBlock']))
		expect(at(BODY, 'width')).toContain('AttributeName')
		expect(at(BODY, '"560"')).toContain('AttributeValue')
	})

	it('reads GitHub tables and strikethrough', () => {
		const names: string[] = []
		parse('| a | b |\n| - | - |\n| 1 | 2 |\n\n~~gone~~\n').iterate({ enter: (n) => void names.push(n.name) })
		expect(names).toContain('Table')
		expect(names).toContain('Strikethrough')
	})
})

describe('sourceExtensions: spelling on a touch screen', () => {
	afterEach(() => vi.unstubAllGlobals())
	const attrs = (spellcheck: boolean) => {
		const view = new EditorView({ state: EditorState.create({ doc: 'hi', extensions: sourceExtensions({ label: 'Source', spellcheck }) }) })
		const a = { autocorrect: view.contentDOM.getAttribute('autocorrect'), autocapitalize: view.contentDOM.getAttribute('autocapitalize') }
		view.destroy()
		return a
	}
	const pointer = (coarse: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {} }))
	it('with a mouse, autocorrect and capitals are off, so Markdown stays as typed', () => {
		pointer(false)
		expect(attrs(true)).toEqual({ autocorrect: 'off', autocapitalize: 'off' })
	})
	it('on a touch screen, the keyboard keeps them while spell check is on', () => {
		pointer(true)
		expect(attrs(true)).toEqual({ autocorrect: 'on', autocapitalize: 'sentences' })
		expect(attrs(false)).toEqual({ autocorrect: 'off', autocapitalize: 'off' })
	})
})

describe('MarkdownSource language and extensions', () => {
	/** A small language: `let` is a keyword, the rest plain. */
	const tiny = StreamLanguage.define<null>({
		name: 'tiny',
		startState: () => null,
		token: (stream) => (stream.match('let') ? 'keyword' : (stream.next(), null)),
	})
	const CODE = 'let a = 1\n'
	const langName = (h: MarkdownSourceHandle) => h.view.state.facet(languageFacet)?.name ?? null
	const own = (value: string) => EditorView.contentAttributes.of({ 'data-own': value })

	it('edits another language in place of Markdown, in the code colors, and `[]` is plain text', async () => {
		const a = await open({ value: CODE, language: tiny })
		expect(langName(a.handle)).toBe('tiny')
		expect(highlightingFor(a.handle.view.state, [tags.keyword])).toBe(codeHighlight.style([tags.keyword]))
		cleanup()
		const b = await open({ value: CODE, language: [] })
		expect(langName(b.handle)).toBeNull()
		cleanup()
		const c = await open({ value: CODE })
		expect(langName(c.handle)).toBe('markdown')
	})

	it('a language with its own colors uses them, not the code colors', async () => {
		const mine = HighlightStyle.define([{ tag: tags.keyword, color: 'red' }])
		const { handle } = await open({ value: CODE, language: [tiny, syntaxHighlighting(mine)] })
		expect(highlightingFor(handle.view.state, [tags.keyword])).toBe(mine.style([tags.keyword]))
	})

	it('swaps a new language in place: the same editor, text, caret and undo', async () => {
		const { handle, rerender } = await open({ value: CODE, language: tiny })
		const { undoDepth } = await import('@codemirror/commands')
		const view = handle.view
		view.dispatch({ changes: { from: 0, insert: '// ' }, selection: { anchor: 3 } })
		// The parent hands the typed text back, as an app's onchange does.
		await rerender({ value: handle.text, language: undefined })
		flushSync()
		expect(handle.view).toBe(view)
		expect(langName(handle)).toBe('markdown')
		expect(handle.text).toBe('// ' + CODE)
		expect(view.state.selection.main.head).toBe(3)
		expect(undoDepth(view.state)).toBe(1)
	})

	it('adds the app’s own extensions and swaps a new list in place', async () => {
		const { handle, rerender, onchange } = await open({ extensions: [own('a')] })
		const { undoDepth } = await import('@codemirror/commands')
		const view = handle.view
		expect(view.contentDOM.getAttribute('data-own')).toBe('a')
		view.dispatch({ changes: { from: 0, insert: 'X' } })
		onchange.mockClear()
		await rerender({ value: handle.text, extensions: [own('b')] })
		flushSync()
		expect(handle.view).toBe(view)
		expect(view.contentDOM.getAttribute('data-own')).toBe('b')
		expect(handle.text).toBe('X' + BODY)
		expect(undoDepth(view.state)).toBe(1)
		expect(onchange).not.toHaveBeenCalled()
		await rerender({ value: handle.text, extensions: undefined })
		flushSync()
		expect(view.contentDOM.hasAttribute('data-own')).toBe(false)
	})

	it('keeps the language and extensions when a new value replaces the text', async () => {
		const { handle, rerender } = await open({ value: CODE, language: tiny, extensions: [own('a')] })
		await rerender({ value: 'let b = 2\n' })
		flushSync()
		expect(langName(handle)).toBe('tiny')
		expect(handle.view.contentDOM.getAttribute('data-own')).toBe('a')
	})

	it('sourceExtensions takes them too, for an app’s own CodeMirror', () => {
		const state = EditorState.create({ doc: CODE, extensions: sourceExtensions({ label: 'x', language: tiny, extensions: [own('a')] }) })
		expect(state.facet(languageFacet)?.name).toBe('tiny')
	})
})
