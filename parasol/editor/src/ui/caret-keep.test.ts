/** The caret kept across a new editor for the same page (caret-keep.ts). */
import { describe, expect, it } from 'vitest'
import { TextSelection } from 'prosemirror-state'
import { doc, editorWith, p } from '../testing'
import { KEEP_FOR, keepCaret, restoreCaret } from './caret-keep'

describe('keepCaret', () => {
	it('puts the caret back in a new editor for the same page, focused', () => {
		const old = editorWith(doc(p('one'), p('tw<>o')))
		keepCaret('page-1', old, true, 1000)
		const fresh = editorWith(doc(p('<>one'), p('two')))
		expect(restoreCaret('page-2', fresh, 1100)).toBe(false)
		expect(restoreCaret('page-1', fresh, 1100)).toBe(true)
		expect(fresh.state.selection.from).toBe(old.state.selection.from)
		expect(fresh.state.selection).toBeInstanceOf(TextSelection)
	})

	it('keeps nothing from an editor without focus, and forgets after KEEP_FOR', () => {
		const old = editorWith(doc(p('one'), p('tw<>o')))
		keepCaret('page-1', old, false, 1000)
		expect(restoreCaret('page-1', editorWith(doc(p('<>one'))), 1100)).toBe(false)
		keepCaret('page-1', old, true, 1000)
		expect(restoreCaret('page-1', editorWith(doc(p('<>one'))), 1000 + KEEP_FOR + 1)).toBe(false)
	})

	it('falls back to focus alone when the caret is past the new page', () => {
		const old = editorWith(doc(p('one'), p('two'), p('thre<>e')))
		keepCaret('page-1', old, true, 1000)
		const short = editorWith(doc(p('<>one')))
		expect(restoreCaret('page-1', short, 1001)).toBe(true)
	})
})
