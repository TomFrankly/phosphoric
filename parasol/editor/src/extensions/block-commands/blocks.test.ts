/** The block commands: moving blocks and sets of blocks, and the block menu's Duplicate, Insert, Delete and Turn into. */
import { describe, expect, it } from 'vitest'
import type { Node as PMNode } from 'prosemirror-model'
import { EditorState, TextSelection, type Command } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { moveSelectedBlocks } from '../block-handles'
import * as cmds from './index'
import { stepTargetOf } from './index'
import { blockPos } from '../../model/blocks'
import { selectBlocks, selectedBlocks } from '../box-select'
import { createEditor, pageEditorExtensions } from '../../presets/page-editor'
import type { Extension } from '../../core/extension'
import { turnKinds } from '../../ui/turn-kinds'
import { docFrom } from '../../presets/page'
import { schema } from '../../presets/page'

const { nodes } = schema
const p = (text: string) => nodes.paragraph.create(null, text ? schema.text(text) : null)
const h = (level: number, text: string) => nodes.heading.create({ level }, schema.text(text))
const row = (depth: number, text: string, kind = 'bullet') => nodes.flat_list_item.create({ kind, depth }, schema.text(text))
const quote = (...blocks: PMNode[]) => nodes.blockquote.create(null, blocks)
const doc = (...blocks: PMNode[]) => nodes.doc.create(null, blocks)
/** Each block as its text, with a list row's depth in front ("1:b") and a type for the rest ("h2:t", "q:t", "code:t"). */
const shape = (d: PMNode) => {
	const out: string[] = []
	d.forEach((n) => {
		if (n.type === nodes.flat_list_item) out.push(`${n.attrs.kind === 'bullet' ? '' : n.attrs.kind + ' '}${n.attrs.depth}:${n.textContent}`)
		else if (n.type === nodes.heading) out.push(`h${n.attrs.level}:${n.textContent}`)
		else if (n.type === nodes.blockquote) out.push(`q:${n.textContent}`)
		else if (n.type === nodes.code_block) out.push(`code:${n.textContent}`)
		else out.push(n.textContent)
	})
	return out
}
/** A state with the caret in child `index`. */
function at(d: PMNode, index: number) {
	let pos = 0
	for (let i = 0; i < index; i++) pos += d.child(i).nodeSize
	return EditorState.create({ doc: d, selection: TextSelection.create(d, pos + 1) })
}
// The commands take block starts; these tests name top-level blocks by index.
const starts = (state: EditorState, indices: number[]) => indices.map((i) => blockPos(state.doc, i))
const onStarts = (make: (positions: number[]) => Command, indices: number[]): Command => (state, dispatch) => make(starts(state, indices))(state, dispatch)
const moveBlockTo = (state: EditorState, index: number, to: number) => cmds.moveBlockTo(state, blockPos(state.doc, index), to)
const moveBlocksTo = (state: EditorState, indices: number[], to: number) => cmds.moveBlocksTo(state, starts(state, indices), to)
const moveBlocks = (dir: 'up' | 'down', indices?: number[]): Command => (indices ? onStarts((ps) => cmds.moveBlocks(dir, ps), indices) : cmds.moveBlocks(dir))
const duplicateBlocks = (indices: number[]) => onStarts(cmds.duplicateBlocks, indices)
const deleteBlocks = (indices: number[]) => onStarts(cmds.deleteBlocks, indices)
const turnBlocksInto = (indices: number[], kind: Parameters<typeof cmds.turnBlocksInto>[1]) => onStarts((ps) => cmds.turnBlocksInto(ps, kind), indices)
const insertParagraph = (index: number, where: 'above' | 'below') => onStarts(([p]) => cmds.insertParagraph(p, where), [index])
function run(state: EditorState, cmd: Command) {
	let next = state
	cmd(state, (tr) => (next = state.apply(tr)))
	return next
}

describe('moving blocks', () => {
	it('moves a paragraph up and down, keeping the caret in it', () => {
		const s = at(doc(p('a'), p('b'), p('c')), 1)
		const up = run(s, moveBlocks('up'))
		expect(shape(up.doc)).toEqual(['b', 'a', 'c'])
		expect(up.selection.$from.parent.textContent).toBe('b')
		expect(shape(run(s, moveBlocks('down')).doc)).toEqual(['a', 'c', 'b'])
	})
	it('takes a list row’s nested rows along, and steps over the next row’s', () => {
		const d = doc(row(0, 'a'), row(1, 'a1'), row(0, 'b'), row(1, 'b1'), p('c'))
		expect(shape(run(at(d, 0), moveBlocks('down')).doc)).toEqual(['0:b', '1:b1', '0:a', '1:a1', 'c'])
		expect(shape(run(at(d, 2), moveBlocks('up')).doc)).toEqual(['0:b', '1:b1', '0:a', '1:a1', 'c'])
	})
	it('does nothing at the top or bottom', () => {
		const s = at(doc(p('a'), p('b')), 0)
		expect(run(s, moveBlocks('up')).doc.eq(s.doc)).toBe(true)
		expect(run(at(s.doc, 1), moveBlocks('down')).doc.eq(s.doc)).toBe(true)
	})
	it('drops a nested row under a paragraph nested under it, its children with it', () => {
		const d = doc(p('x'), row(0, 'a'), row(1, 'b'), row(2, 'b1'))
		expect(shape(moveBlockTo(at(d, 0), 2, 1)!.doc)).toEqual(['x', '1:b', '2:b1', '0:a'])
	})
	it('drops a nested row at the top at depth 0', () => {
		const d = doc(p('x'), row(0, 'a'), row(1, 'b'), row(2, 'b1'))
		expect(shape(moveBlockTo(at(d, 0), 2, 0)!.doc)).toEqual(['0:b', '1:b1', 'x', '0:a'])
	})
	it('settles the rows left after the drop point', () => {
		const d = doc(row(0, 'a'), row(1, 'a1'), p('x'))
		// x dropped between a and a1: a1 now follows a paragraph, nested under it.
		expect(shape(moveBlockTo(at(d, 0), 2, 1)!.doc)).toEqual(['0:a', 'x', '1:a1'])
		const deeper = doc(row(0, 'a'), row(1, 'a1'), row(2, 'a2'), p('x'))
		// The rows after x keep their shape under it.
		expect(shape(moveBlockTo(at(deeper, 0), 3, 1)!.doc)).toEqual(['0:a', 'x', '1:a1', '2:a2'])
	})
	it('is a no-op onto itself', () => {
		const d = doc(row(0, 'a'), row(1, 'a1'), p('x'))
		expect(moveBlockTo(at(d, 0), 0, 1)).toBeNull()
		expect(moveBlockTo(at(d, 0), 0, 2)).toBeNull()
	})
	it('gathers a set of blocks where it lands, in order', () => {
		const d = doc(p('a'), p('b'), p('c'), p('d'), p('e'))
		expect(shape(moveBlocksTo(at(d, 0), [0, 2], 5)!.doc)).toEqual(['b', 'd', 'e', 'a', 'c'])
		expect(shape(moveBlocksTo(at(d, 0), [1, 4], 0)!.doc)).toEqual(['b', 'e', 'a', 'c', 'd'])
		// Between two blocks of a set with a gap: they close up there.
		expect(shape(moveBlocksTo(at(d, 0), [0, 2], 2)!.doc)).toEqual(['b', 'a', 'c', 'd', 'e'])
		expect(moveBlocksTo(at(d, 0), [1, 2], 2)).toBeNull()
	})
	it('steps a set up and down a block', () => {
		const d = doc(p('a'), p('b'), p('c'), p('d'))
		expect(shape(run(at(d, 0), moveBlocks('down', [1, 2])).doc)).toEqual(['a', 'd', 'b', 'c'])
		expect(shape(run(at(d, 0), moveBlocks('up', [1, 2])).doc)).toEqual(['b', 'c', 'a', 'd'])
		expect(stepTargetOf(d, [2, 3], 'down')).toBeNull()
		expect(stepTargetOf(d, [0, 1], 'up')).toBeNull()
	})
})

describe('the block menu', () => {
	it('duplicates a row with its nested rows', () => {
		expect(shape(run(at(doc(row(0, 'a'), row(1, 'a1'), p('x')), 0), duplicateBlocks([0])).doc)).toEqual(['0:a', '1:a1', '0:a', '1:a1', 'x'])
	})
	it('duplicates a set together after its last block', () => {
		expect(shape(run(at(doc(p('a'), p('b'), p('c')), 0), duplicateBlocks([0, 2])).doc)).toEqual(['a', 'b', 'c', 'a', 'c'])
	})
	it('inserts a paragraph above or below', () => {
		const s = at(doc(row(0, 'a'), row(1, 'a1'), p('x')), 0)
		expect(shape(run(s, insertParagraph(0, 'above')).doc)).toEqual(['', '0:a', '1:a1', 'x'])
		expect(shape(run(s, insertParagraph(0, 'below')).doc)).toEqual(['0:a', '1:a1', '', 'x'])
	})
	it('deletes a row and lifts its nested rows', () => {
		expect(shape(run(at(doc(row(0, 'a'), row(1, 'a1'), row(2, 'a2'), p('x')), 0), deleteBlocks([0])).doc)).toEqual(['0:a1', '1:a2', 'x'])
	})
	it('deletes a set, and leaves an empty paragraph when every block goes', () => {
		expect(shape(run(at(doc(p('a'), p('b'), p('c')), 0), deleteBlocks([0, 2])).doc)).toEqual(['b'])
		expect(shape(run(at(doc(p('a')), 0), deleteBlocks([0])).doc)).toEqual([''])
	})
	it('turns blocks into another kind, keeping their text', () => {
		const d = doc(p('a'), h(2, 'b'), row(1, 'c'), p('d'))
		expect(shape(run(at(d, 0), turnBlocksInto([0], 'h1')).doc)).toEqual(['h1:a', 'h2:b', '1:c', 'd'])
		expect(shape(run(at(d, 0), turnBlocksInto([0, 1], 'todo')).doc)).toEqual(['todo 0:a', 'todo 0:b', '1:c', 'd'])
		expect(shape(run(at(d, 0), turnBlocksInto([2], 'text')).doc)).toEqual(['a', 'h2:b', 'c', 'd'])
		expect(shape(run(at(d, 0), turnBlocksInto([3], 'code')).doc)).toEqual(['a', 'h2:b', '1:c', 'code:d'])
	})
	it('a nested row turned into text keeps its depth, and its children stay under it', () => {
		const turnedDoc = run(at(doc(row(0, 'a'), row(1, 'b'), row(2, 'c')), 0), turnBlocksInto([1], 'text')).doc
		expect(shape(turnedDoc)).toEqual(['0:a', 'b', '2:c'])
		expect(turnedDoc.child(1).attrs.depth).toBe(1)
	})
	it('wraps a block in a quote, and lets a quote go', () => {
		const d = doc(p('a'), quote(p('b'), p('c')))
		expect(shape(run(at(d, 0), turnBlocksInto([0], 'quote')).doc)).toEqual(['q:a', 'q:bc'])
		expect(shape(run(at(d, 0), turnBlocksInto([1], 'h3')).doc)).toEqual(['a', 'h3:b', 'h3:c'])
	})
	it('a nested block wrapped in a quote: the quote takes its depth, the line starts at the top of it', () => {
		const d = doc(p('a'), nodes.paragraph.create({ depth: 1 }, schema.text('b')), nodes.paragraph.create({ depth: 2 }, schema.text('c')))
		const out = run(at(d, 0), turnBlocksInto([1], 'quote')).doc
		expect(out.child(1).type.name).toBe('blockquote')
		expect(out.child(1).attrs.depth).toBe(1)
		expect(out.child(1).child(0).attrs.depth).toBe(0)
		expect(out.child(2).attrs.depth).toBe(2)
	})
	it('a nested quote let go: its lines come out at its depth, each as far under it as it was', () => {
		const q = nodes.blockquote.create({ depth: 1 }, [p('b'), nodes.paragraph.create({ depth: 1 }, schema.text('c'))])
		const out = run(at(doc(p('a'), q), 0), turnBlocksInto([1], 'text')).doc
		expect([0, 1, 2].map((i) => [out.child(i).textContent, out.child(i).attrs.depth])).toEqual([['a', 0], ['b', 1], ['c', 2]])
	})
	it('leaves a divider as it is', () => {
		const d = doc(p('a'), nodes.horizontal_rule.create())
		expect(turnBlocksInto([1], 'text')(at(d, 0))).toBe(false)
	})
})

describe('moving box-selected blocks with ⌥⇧↑ ⌥⇧↓', () => {
	const json = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	let view: EditorView | undefined
	function open(texts: string[]) {
		view?.destroy()
		const mount = document.createElement('div')
		document.body.append(mount)
		view = createEditor(mount, { doc: docFrom({ type: 'doc', content: texts.map(json) }), placeholder: '', onchange: () => {}, onmenus: () => {}, onslashkey: () => false, onerror: () => {} })
		return view
	}
	it('moves them and keeps them selected', () => {
		const v = open(['a', 'b', 'c', 'd'])
		const starts: number[] = []
		v.state.doc.forEach((_n, pos) => starts.push(pos))
		selectBlocks(v, [starts[1], starts[2]])
		moveSelectedBlocks('down')(v.state, v.dispatch)
		expect(shape(v.state.doc)).toEqual(['a', 'd', 'b', 'c'])
		expect(selectedBlocks(v.state).map((pos) => v.state.doc.nodeAt(pos)?.textContent)).toEqual(['b', 'c'])
		v.destroy()
		view = undefined
	})
})

describe('Turn into offers what this editor can make', () => {
	const ids = (kinds: readonly { id: string }[]) => kinds.map((k) => k.id)
	const options = { doc: doc(p('a')), placeholder: '', onchange: () => {}, onmenus: () => {}, onslashkey: () => false, onerror: () => {} }

	it('every kind on the page preset', () => {
		const view = createEditor(document.createElement('div'), options)
		expect(ids(turnKinds(view.state))).toEqual(ids(cmds.TURN_INTO))
		view.destroy()
	})

	it('no Code block without code blocks, and no To-do list when the `/` menu leaves it out', () => {
		const extensions = pageEditorExtensions
			.filter((e) => e.name !== 'code' && e.name !== 'code-views')
			.map((e) => (e.name === 'list' ? { ...e, slashItems: (ctx: Parameters<NonNullable<Extension['slashItems']>>[0]) => e.slashItems!(ctx).filter((s) => s.id !== 'todo') } : e))
		const view = createEditor(document.createElement('div'), { ...options, extensions })
		expect(view.state.schema.nodes.code_block).toBeUndefined()
		const offered = ids(turnKinds(view.state))
		expect(offered).not.toContain('code')
		expect(offered).not.toContain('todo')
		expect(offered).toContain('bullet')
		view.destroy()
	})

	it('without `/` menu ids, the schema alone decides', () => {
		expect(ids(cmds.turnIntoFor(schema))).toEqual(ids(cmds.TURN_INTO))
		expect(ids(cmds.turnIntoFor(schema, ['text', 'h1', 'quote']))).toEqual(['text', 'h1', 'quote'])
		expect(ids(cmds.turnIntoFor(schema, []))).toEqual(ids(cmds.TURN_INTO))
	})
})
