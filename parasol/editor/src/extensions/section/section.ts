/**
 * Showing one heading's section of a page, the drill-in of an outline ("zoom into a
 * heading"): a heading and everything up to the next heading of the same or a higher level. The
 * editor keeps the whole document, so `onchange` hands back the whole page and undo is one
 * history; the blocks outside the section are hidden, the caret can't go there, and an edit of
 * this person's that would touch them doesn't happen.
 *
 * A section is named by its path of headings, outermost first ({ level, text }), so it survives
 * edits above it and a reload. `docHeadings` (saved JSON) and `pageHeadings` (a document) list a
 * page's headings, and `headingPath` builds a heading's path from that list (headings.ts). The section's own
 * heading is hidden too: the app shows it as the page's title, and `renameSection` changes it.
 * Sections are the page's own blocks: a heading inside a quote (or any container, model/blocks.ts)
 * doesn't start one, and a container is inside a section or outside it whole.
 *
 * Showing a section is this person's view only and never changes the document, so a collaborator
 * on the same page sees nothing happen. An empty section shows a line to click (or type) into,
 * which adds the section's first paragraph only then (`pm-section-empty`).
 *
 * Changes from somewhere else (a collaborator's, a shared undo: an extension's `remote`, core/
 * runtime.ts) are never refused. The section is found again after each one, by its path, else by
 * its heading's place (the heading was renamed), else by the heading's level and text anywhere; if
 * it's gone the whole page shows and `onsection(null)` says so. A rename of one of its headings
 * hands the new path to `onsection`, so the app can keep it (a reload opens the same section).
 */
import type { Node } from 'prosemirror-model'
import { AllSelection, Plugin, PluginKey, Selection, TextSelection, type EditorState, type Transaction } from 'prosemirror-state'
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view'
import { forView } from '../../core/decorations'
import { isRemote } from '../../core/runtime'
import { blocksOf, docContainer } from '../../model/blocks'
import { findSection, headingPath, pageHeadings, rangeAt, samePath, sectionEnd, type SectionRange, type SectionStep } from './headings'

type State = {
	range: SectionRange | null
	/** Why it last changed: set from outside (`showSection`), kept through a change, found again under a new path, or lost. */
	why: 'set' | 'kept' | 'moved' | 'gone'
}

const key = new PluginKey<State>('section')
/** A change of the section's own heading made through `renameSection`: let through, then found again. */
const PASS = 'section-pass'

/**
 * The blocks outside each shown section, hidden: made once when a section is shown, then
 * moved through each change of this person's (which only ever happens inside the section), not made
 * again on every key.
 */
const hiddenSets = new WeakMap<SectionRange, DecorationSet>()

declare module '../../core/options' {
	interface EditorOptions {
		/**
		 * The shown section's path changed under it (one of its headings renamed, here or by someone
		 * else), or it's gone (null: its heading was deleted elsewhere, and the whole page shows).
		 */
		onsection?: (path: SectionStep[] | null) => void
		/** What the line in an empty section says (extensions/section). */
		sectionEmpty?: string
	}
}

/**
 * The section found again after a change it couldn't follow by itself: by its path; else (its
 * heading or one above it renamed) by the heading at the same place with the same level; else by
 * the heading's level and text anywhere in the page. `byPlace` tries the place first (a rename of
 * its own heading, where another heading may have the old name). Null when it's gone.
 */
function refind(doc: Node, old: SectionRange, byPlace = false): SectionRange | null {
	const last = old.path[old.path.length - 1]
	const at = (i: number) => {
		const headings = pageHeadings(doc)
		const k = headings.findIndex((h) => h.at === i)
		return k < 0 ? null : rangeAt(doc, i, sectionEnd(doc, i), headingPath(headings, k))
	}
	const sameKind = (i: number) => i >= 0 && i < doc.childCount && doc.child(i).type.name === 'heading' && Number(doc.child(i).attrs.level ?? 1) === last.level
	if (byPlace && sameKind(old.index)) return at(old.index)
	const byPath = findSection(doc, old.path)
	if (byPath) return byPath
	if (sameKind(old.index)) return at(old.index)
	const named = pageHeadings(doc).find((h) => h.level === last.level && h.text === last.text)
	return named ? at(named.at) : null
}

/** A change that reaches into the section's heading (before its body starts). */
function touchesHeading(tr: Transaction, range: SectionRange): boolean {
	let head = range.from
	let touched = false
	tr.mapping.maps.forEach((map) => {
		map.forEach((oldStart) => {
			if (oldStart < head) touched = true
		})
		head = map.map(head, -1)
	})
	return touched
}

/** The section's body is empty: only its heading. */
const isEmpty = (r: SectionRange) => r.from === r.to

/** The line shown in an empty section (a widget, not part of the page): a click on it starts the section's text. */
function emptyLine(text: string) {
	return (view: EditorView) => {
		const line = document.createElement('p')
		line.className = 'pm-section-empty'
		line.contentEditable = 'false'
		line.textContent = text
		line.addEventListener('mousedown', (e) => {
			e.preventDefault()
			startSection(view)
		})
		return line
	}
}

/** Puts the caret on a new first line of an empty section (the one change showing a section ever makes, and only when asked). */
function startSection(view: EditorView, text = ''): boolean {
	const range = shownSection(view.state)
	if (!range || !isEmpty(range) || !view.editable) return false
	const { schema } = view.state
	const tr = view.state.tr.insert(range.from, schema.nodes.paragraph.create(null, text ? schema.text(text) : null))
	view.dispatch(tr.setSelection(TextSelection.create(tr.doc, range.from + 1 + text.length)).scrollIntoView())
	view.focus()
	return true
}

export function sectionPlugin(options: { onsection?: (path: SectionStep[] | null) => void; sectionEmpty?: string } = {}): Plugin<State> {
	return new Plugin<State>({
		key,
		state: {
			init: () => ({ range: null, why: 'set' }),
			apply(tr, prev, _old, state) {
				const set = tr.getMeta(key) as SectionRange | null | undefined
				if (set !== undefined) return { range: set, why: 'set' }
				const range = prev.range
				if (!range || !tr.docChanged) return prev
				// Someone else's change, or a rename of its own heading: found again in the new page.
				if (tr.getMeta(PASS) || isRemote(state, tr)) {
					const next = refind(tr.doc, range, !!tr.getMeta(PASS))
					return next ? { range: next, why: samePath(next.path, range.path) ? 'kept' : 'moved' } : { range: null, why: 'gone' }
				}
				// This person's own change to the section's heading (an undo of a rename): found again there.
				if (touchesHeading(tr, range)) {
					const next = refind(tr.doc, range, true)
					return next ? { range: next, why: samePath(next.path, range.path) ? 'kept' : 'moved' } : { range: null, why: 'gone' }
				}
				// This person's own change: only ever inside the section (filterTransaction), so it just
				// moves. Typing at either edge stays inside the section.
				const next: SectionRange = { ...range, head: tr.mapping.map(range.head, -1), from: tr.mapping.map(range.from, -1), to: tr.mapping.map(range.to, 1) }
				// The hidden blocks just move too.
				const hidden = hiddenSets.get(range)
				if (hidden) hiddenSets.set(next, hidden.map(tr.mapping, tr.doc))
				return { range: next, why: 'kept' }
			},
		},
		filterTransaction(tr, state) {
			const range = key.getState(state)?.range
			if (!range || !tr.docChanged || tr.getMeta(key) !== undefined || tr.getMeta(PASS) || isRemote(state, tr)) return true
			// Inside the heading's text (an undo of a rename) or the section's body.
			let from = range.head + 1
			let to = range.to
			let inside = true
			tr.mapping.maps.forEach((map) => {
				map.forEach((oldStart, oldEnd) => {
					if (oldStart < from || oldEnd > to) inside = false
				})
				from = map.map(from, -1)
				to = map.map(to, 1)
			})
			return inside
		},
		appendTransaction(_trs, _old, state) {
			const range = key.getState(state)?.range
			// An empty section has nowhere to put the caret: it waits on its line (startSection).
			if (!range || isEmpty(range)) return null
			const sel = state.selection
			if (sel instanceof AllSelection) return state.tr.setSelection(TextSelection.between(state.doc.resolve(range.from), state.doc.resolve(range.to), 1))
			if (sel.from >= range.from && sel.to <= range.to) return null
			const at = Math.min(Math.max(sel.head, range.from), range.to)
			const near = Selection.findFrom(state.doc.resolve(at), at >= range.to ? -1 : 1, true) ?? Selection.findFrom(state.doc.resolve(at), at >= range.to ? 1 : -1, true)
			// Only a place inside the section: anything else would be put back again and again.
			if (!near || near.from < range.from || near.to > range.to) return null
			return state.tr.setSelection(near)
		},
		view: () => ({
			update(view, prevState) {
				const now = key.getState(view.state)
				const before = key.getState(prevState)
				if (!now || now === before || now.why === 'set' || now.why === 'kept') return
				options.onsection?.(now.why === 'gone' ? null : now.range!.path)
			},
		}),
		props: {
			decorations(state) {
				const range = key.getState(state)?.range
				if (!range) return null
				let set = hiddenSets.get(range)
				if (!set) {
					const hidden: Decoration[] = []
					blocksOf(docContainer(state.doc)).forEach(({ node, pos: offset }) => {
						if (offset < range.from || offset + node.nodeSize > range.to) hidden.push(Decoration.node(offset, offset + node.nodeSize, { class: 'pm-outside-section' }))
					})
					hiddenSets.set(range, (set = DecorationSet.create(state.doc, hidden)))
				}
				if (isEmpty(range)) set = set.add(state.doc, [Decoration.widget(range.from, emptyLine(options.sectionEmpty ?? 'Nothing under this heading yet. Click to write.'), { key: 'section-empty', side: -1 })])
				return forView(set)
			},
			attributes: (state): Record<string, string> => (key.getState(state)?.range ? { 'data-section': '' } : {}),
			// An empty section: Enter or a typed character starts its first line.
			handleKeyDown(view, event) {
				const range = key.getState(view.state)?.range
				if (!range || !isEmpty(range) || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return false
				if (event.key === 'Enter') return startSection(view)
				if (event.key.length === 1) return startSection(view, event.key)
				return false
			},
		},
	})
}

/**
 * Shows only the section `path` names (null or [] shows the whole page). Returns false when the
 * page has no such section, and then shows the whole page. Never changes the document. The same
 * section already shown is left as it is (the caret and scroll stay).
 */
export function showSection(view: EditorView, path: SectionStep[] | null): boolean {
	const { state } = view
	const old = key.getState(state)?.range ?? null
	if (path?.length && old && samePath(old.path, path)) return true
	if (!path?.length && !old) return true
	const range = path?.length ? findSection(state.doc, path) : null
	const tr = state.tr.setMeta(key, range).setMeta('addToHistory', false)
	if (range && !isEmpty(range)) {
		const first = Selection.findFrom(tr.doc.resolve(range.from), 1, true)
		if (first && first.to <= range.to) tr.setSelection(first)
	}
	view.dispatch(tr)
	return !!range || !path?.length
}

/** The section shown now, if one is. */
export const shownSection = (state: EditorState): SectionRange | null => key.getState(state)?.range ?? null

/**
 * Renames the shown section's heading (the app's title field over a section): one change to the
 * page, an undo step like any other, and `onsection` hands back the new path.
 */
export function renameSection(view: EditorView, text: string): boolean {
	const range = shownSection(view.state)
	if (!range || !view.editable) return false
	const heading = view.state.doc.nodeAt(range.head)
	if (!heading || heading.type.name !== 'heading' || heading.textContent === text) return false
	const { schema } = view.state
	const was = heading.textContent
	const start = range.head + 1
	let tr = view.state.tr
	if (heading.content.size === was.length) {
		// All text: change only what differs, so the rest keeps its marks (bold, a link).
		let p = 0
		while (p < was.length && p < text.length && was[p] === text[p]) p++
		let s = 0
		while (s < was.length - p && s < text.length - p && was[was.length - 1 - s] === text[text.length - 1 - s]) s++
		const mid = text.slice(p, text.length - s)
		tr = mid ? tr.insertText(mid, start + p, start + was.length - s) : tr.delete(start + p, start + was.length - s)
	} else tr = tr.replaceWith(start, range.head + heading.nodeSize - 1, text ? schema.text(text) : [])
	view.dispatch(tr.setMeta(PASS, true))
	return true
}

/**
 * The page's (or the shown section's) first and last places, for the keys between the title and
 * the page, and a click below the text.
 */
export function bodyBounds(state: EditorState): { from: number; to: number; empty: boolean } {
	const range = shownSection(state)
	if (range) return { from: range.from, to: range.to, empty: isEmpty(range) }
	return { from: 0, to: state.doc.content.size, empty: false }
}

/**
 * A click below the text (as in Notion): the caret on a new last line of the page, or of the
 * shown section, so what's typed stays in it. A last line that's already an empty paragraph is used
 * as it is. A page that can't be changed only takes the caret at its end.
 */
export function addLineAtEnd(view: EditorView): void {
	const { state } = view
	const { from, to, empty } = bodyBounds(state)
	if (empty) {
		if (!startSection(view)) view.focus()
		return
	}
	const $end = state.doc.resolve(to)
	const last = $end.nodeBefore
	const blank = !!last && last.type.name === 'paragraph' && last.content.size === 0
	if (blank || !view.editable) {
		const sel = Selection.findFrom($end, -1, true)
		if (sel && sel.from >= from) view.dispatch(state.tr.setSelection(sel).scrollIntoView())
		view.focus()
		return
	}
	const tr = state.tr.insert(to, state.schema.nodes.paragraph.create())
	view.dispatch(tr.setSelection(TextSelection.create(tr.doc, to + 1)).scrollIntoView())
	view.focus()
}

/** Starts an empty section's first line, holding `text` (the title's Enter, Down or Tab into it). */
export const startEmptySection = (view: EditorView, text = '') => startSection(view, text)
