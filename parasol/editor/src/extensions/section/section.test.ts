/** Showing one section of a page (its headings, edits inside it, changes from elsewhere), and the undo list (EditorHistory). */
import { history, undo } from 'prosemirror-history'
import { AllSelection, EditorState, TextSelection, type Transaction } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { describe, expect, it } from 'vitest'
import { docFrom } from '../../presets/page'
import { EditorHistory } from '../../ui/history.svelte'
import { runtimePlugin, type Runtime } from '../../core/runtime'
import { addLineAtEnd, bodyBounds, docHeadings, headingPath, pageHeadings, renameSection, sectionPlugin, showSection, shownSection, startEmptySection } from './index'

const p = (text?: string) => (text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' })
const h = (level: number, text: string) => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] })
const PAGE = { type: 'doc', content: [p('Intro'), h(2, 'Plot'), p('Act one'), h(3, 'Twist'), p('Surprise'), h(2, 'Cast'), p('Ishmael'), h(2, 'Empty'), h(2, 'Last')] }

/** A stand-in view: enough for showSection and the history's goTo (state + dispatch). */
function fakeView(json: unknown = PAGE, onsection?: (path: unknown) => void) {
	const track: ((tr: Transaction, a: EditorState, b: EditorState) => void)[] = []
	// A stand-in collaborative binding: a change marked 'remote' came from someone else.
	const runtime = { extensions: [{ name: 'test-remote', remote: (tr: Transaction) => !!tr.getMeta('remote') }] } as unknown as Runtime
	const plugin = sectionPlugin({ onsection })
	const view = {
		editable: true,
		state: EditorState.create({ doc: docFrom(json), plugins: [runtimePlugin(runtime), history(), plugin] }),
		dispatch(tr: Transaction) {
			const before = view.state
			view.state = before.apply(tr)
			for (const t of track) t(tr, before, view.state)
			// The plugin's view, as an EditorView would run it.
			pluginView.update?.(view as never, before)
		},
		focus() {},
	}
	const pluginView = plugin.spec.view!(view as never)
	return { view: view as unknown as EditorView & { state: EditorState }, track }
}
const shownText = (v: { state: EditorState }) => {
	const r = shownSection(v.state)!
	return v.state.doc.textBetween(r.from, r.to, '|')
}

describe('section', () => {
	it('lists a page’s headings', () => {
		expect(docHeadings(PAGE).map((x) => `${x.level}:${x.text}`)).toEqual(['2:Plot', '3:Twist', '2:Cast', '2:Empty', '2:Last'])
	})
	it('shows a heading’s body up to the next heading of its level, sub-headings included', () => {
		const { view } = fakeView()
		expect(showSection(view, [{ level: 2, text: 'Plot' }])).toBe(true)
		expect(shownText(view)).toBe('Act one|Twist|Surprise')
		expect(showSection(view, [{ level: 2, text: 'Plot' }, { level: 3, text: 'Twist' }])).toBe(true)
		expect(shownText(view)).toBe('Surprise')
	})
	it('keeps the caret and edits inside, and ⌘A selects the section', () => {
		const { view } = fakeView()
		showSection(view, [{ level: 2, text: 'Cast' }])
		const r = shownSection(view.state)!
		expect(view.state.selection.from).toBeGreaterThanOrEqual(r.from)
		// An edit outside the section doesn't happen.
		const before = view.state.doc
		view.dispatch(view.state.tr.insertText('X', 1))
		expect(view.state.doc.eq(before)).toBe(true)
		// Typing inside does, and the whole page is still the document.
		view.dispatch(view.state.tr.insertText('!', r.to - 1))
		expect(view.state.doc.textContent).toContain('Intro')
		expect(shownText(view)).toBe('Ishmael!')
		// Select all is the section.
		view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)))
		expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe('Ishmael!')
		// A caret put outside comes back in.
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)))
		expect(view.state.selection.from).toBeGreaterThanOrEqual(shownSection(view.state)!.from)
	})
	it('showing a section never changes the page, an empty one included', () => {
		const { view } = fakeView()
		const before = view.state.doc
		showSection(view, [{ level: 2, text: 'Empty' }])
		expect(view.state.doc.eq(before)).toBe(true)
		expect(bodyBounds(view.state).empty).toBe(true)
		showSection(view, [{ level: 2, text: 'Plot' }])
		showSection(view, null)
		expect(view.state.doc.eq(before)).toBe(true)
		expect(shownSection(view.state)).toBeNull()
	})
	it('an empty section starts its first line only when asked, and it stays in the section', () => {
		const { view } = fakeView()
		showSection(view, [{ level: 2, text: 'Empty' }])
		expect(startEmptySection(view, 'N')).toBe(true)
		expect(shownText(view)).toBe('N')
		view.dispatch(view.state.tr.insertText('ew', view.state.selection.from))
		expect(shownText(view)).toBe('New')
		expect(view.state.doc.textBetween(0, view.state.doc.content.size, '|')).toContain('Empty|New|Last')
	})
	it('a click below the text adds a last line to the section, not the page', () => {
		const { view } = fakeView()
		showSection(view, [{ level: 2, text: 'Plot' }])
		addLineAtEnd(view)
		view.dispatch(view.state.tr.insertText('Act two', view.state.selection.from))
		expect(shownText(view)).toBe('Act one|Twist|Surprise|Act two')
		expect(view.state.doc.textBetween(0, view.state.doc.content.size, '|')).toContain('Act two|Cast')
		// Again with the new line still empty: it's used as it is.
		addLineAtEnd(view)
		const size = view.state.doc.childCount
		addLineAtEnd(view)
		expect(view.state.doc.childCount).toBe(size)
	})
	it('renames the section’s heading and hands back the new path', () => {
		const paths: unknown[] = []
		const { view } = fakeView(PAGE, (p) => paths.push(p))
		showSection(view, [{ level: 2, text: 'Plot' }, { level: 3, text: 'Twist' }])
		expect(renameSection(view, 'Twister')).toBe(true)
		expect(view.state.doc.textContent).toContain('Twister')
		expect(shownText(view)).toBe('Surprise')
		expect(paths.at(-1)).toEqual([{ level: 2, text: 'Plot' }, { level: 3, text: 'Twister' }])
		undo(view.state, view.dispatch)
		expect(view.state.doc.textContent).toContain('TwistSurprise')
	})
	it('builds a heading’s path from the headings above it', () => {
		const { view } = fakeView()
		const hs = pageHeadings(view.state.doc)
		expect(headingPath(hs, 1)).toEqual([{ level: 2, text: 'Plot' }, { level: 3, text: 'Twist' }])
		expect(headingPath(hs, 2)).toEqual([{ level: 2, text: 'Cast' }])
		expect(headingPath(hs, 9)).toEqual([])
	})
	it('lets a collaborator’s change through anywhere and finds the section again after it', () => {
		const paths: unknown[] = []
		const { view } = fakeView(PAGE, (p) => paths.push(p))
		showSection(view, [{ level: 2, text: 'Cast' }])
		// A whole-page replace, as y-prosemirror sends one: a paragraph added above, outside the section.
		const page = view.state.doc
		const next = docFrom({ ...PAGE, content: [p('New first'), ...PAGE.content] })
		view.dispatch(view.state.tr.replaceWith(0, page.content.size, next.content).setMeta('remote', true))
		expect(view.state.doc.textContent.startsWith('New first')).toBe(true)
		expect(shownText(view)).toBe('Ishmael')
		expect(paths).toEqual([])
		// They rename the heading: the section follows it, and the app hears the new path.
		const renamed = docFrom({ ...PAGE, content: [p('New first'), ...PAGE.content.map((b) => (b === PAGE.content[5] ? h(2, 'Crew') : b))] })
		view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, renamed.content).setMeta('remote', true))
		expect(shownText(view)).toBe('Ishmael')
		expect(paths.at(-1)).toEqual([{ level: 2, text: 'Crew' }])
		// They delete it: the whole page shows, and the app hears so.
		const gone = docFrom({ ...PAGE, content: [p('Intro')] })
		view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, gone.content).setMeta('remote', true))
		expect(shownSection(view.state)).toBeNull()
		expect(paths.at(-1)).toBeNull()
	})
	it('says when the section isn’t there, and shows the whole page', () => {
		const { view } = fakeView()
		expect(showSection(view, [{ level: 2, text: 'Gone' }])).toBe(false)
		expect(shownSection(view.state)).toBeNull()
	})
})

describe('EditorHistory', () => {
	it('lists undo steps, jumps back and forth through them, and drops the redo steps on a new edit', () => {
		const { view, track } = fakeView({ type: 'doc', content: [p('Hello')] })
		const hist = new EditorHistory(() => view)
		track.push((tr, a, b) => hist.track(tr, a, b))
		const type = (text: string, pos: number) => view.dispatch(view.state.tr.insertText(text, pos).setTime(Date.now() + (hist.steps.length + 1) * 10_000))
		type(' world', 6)
		type('!', 12)
		view.dispatch(view.state.tr.delete(1, 3).setTime(Date.now() + 99_000))
		expect(hist.steps.map((s) => s.summary)).toEqual(['Typed “world”', 'Typed “!”', 'Deleted “He”'])
		expect(hist.depth).toBe(3)
		hist.goTo(1)
		expect(view.state.doc.textContent).toBe('Hello world')
		expect(hist.depth).toBe(1)
		expect(hist.steps).toHaveLength(3)
		hist.goTo(3)
		expect(view.state.doc.textContent).toBe('llo world!')
		undo(view.state, view.dispatch)
		expect(hist.depth).toBe(2)
		type('?', 13)
		expect(hist.steps.map((s) => s.summary)).toEqual(['Typed “world”', 'Typed “!”', 'Typed “?”'])
	})
	it('typing close together is one step, read as one quote', () => {
		const { view, track } = fakeView({ type: 'doc', content: [p('A')] })
		const hist = new EditorHistory(() => view)
		track.push((tr, a, b) => hist.track(tr, a, b))
		view.dispatch(view.state.tr.insertText('b', 2))
		view.dispatch(view.state.tr.insertText('c', 3))
		expect(hist.steps).toEqual([expect.objectContaining({ summary: 'Typed “bc”' })])
	})
})
