/**
 * Blocks inside containers: the same block operations on the page's own blocks, on a
 * quote's, and on the blocks of a test-only container (a node with `container: true` and nothing
 * else), with the same results. A new container type (a column, a toggle's body, a callout) gets
 * all of this from its spec flag alone; this file is what says so.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import type { Extension } from '../core/extension';
import { buildSchema } from '../core/schema';
import { deleteBlocks, duplicateBlocks, insertParagraph, moveBlocks, moveBlocksTo, turnBlocksInto } from '../extensions/block-commands';
import { dropBlocks } from '../extensions/block-handles';
import { selectEveryBlock } from '../extensions/block-select';
import { gripSelection, selectBlocks, selectedBlocks } from '../extensions/box-select';
import { flatListOrdinals } from '../extensions/list/rows';
import { insertBlock } from '../extensions/paragraph/commands';
import { fittedPasteTransaction } from '../extensions/paste/fit';
import { blockOf, containerAt, docContainer, posOf, type Container } from '../model/blocks';
import { pageEditorExtensions } from '../presets/page-editor';
import { builders, editorWith, press, type Built, type Child } from '../testing';

/** A container and nothing more: what a column or a callout will start from. */
const boxTest: Extension = {
	name: 'test-box',
	nodes: { test_box: { content: 'block+', group: 'block', container: true, parseDOM: [{ tag: 'div.test-box' }], toDOM: () => ['div', { class: 'test-box' }, 0] } },
};
const extensions = [...pageEditorExtensions, boxTest];
const schema = buildSchema(extensions);
const b = builders(schema);
/** A test box holding these blocks (built as a quote, which has the same sizes, then retyped). */
const box = (...children: Child[]): Built => {
	const q = b.quote(...children);
	return { ...q, nodes: q.nodes.map((n) => schema.nodes.test_box.create(null, n.content)) };
};

/** Where the blocks under test sit: the page itself, a quote, a test box (each between two other blocks). */
const places = [
	['on the page', (...blocks: Child[]) => b.doc(...blocks)],
	['in a quote', (...blocks: Child[]) => b.doc(b.p('before'), b.quote(...blocks), b.p('after'))],
	['in a test container', (...blocks: Child[]) => b.doc(b.p('before'), box(...blocks), b.p('after'))],
	// A column's blocks, with another column beside it.
	['in a column', (...blocks: Child[]) => b.doc(b.p('before'), b.columns(b.column(...blocks), b.column(b.p('other'))), b.p('after'))],
] as const;

describe.each(places)('blocks %s', (where, place) => {
	const open = (...blocks: Child[]) => editorWith(place(...blocks), { extensions });
	/** The container under test. */
	const inside = (v: EditorView): Container =>
		where === 'on the page' ? docContainer(v.state.doc) : containerAt(v.state.doc.resolve(posOf(docContainer(v.state.doc), 1) + (where === 'in a column' ? 2 : 1)));
	/** Where its block `index` starts. */
	const at = (v: EditorView, ...indices: number[]) => indices.map((i) => posOf(inside(v), i));
	/** Its blocks: text, with a list row's or a nested block's depth in front ("1:b") and a type for the rest. */
	const shape = (v: EditorView) => {
		const out: string[] = [];
		inside(v).node.forEach((n: PMNode) => {
			const depth = n.attrs.depth ? `${n.attrs.depth}:` : n.type.name === 'flat_list_item' ? '0:' : '';
			const type = n.type.name === 'heading' ? `h${n.attrs.level}:` : n.type.name === 'horizontal_rule' ? 'hr' : '';
			out.push(`${type}${depth}${n.textContent}`);
		});
		return out;
	};
	/** The blocks around the container are as they were. */
	const outsideKept = (v: EditorView) => {
		if (where === 'on the page') return;
		const d = v.state.doc;
		expect([d.childCount, d.child(0).textContent, d.child(2).textContent]).toEqual([3, 'before', 'after']);
	};
	/** The selected blocks as indices in the container (and all of them in it). */
	const selected = (v: EditorView) =>
		selectedBlocks(v.state).map((pos) => {
			const block = blockOf(v.state.doc, pos)!;
			expect(block.container.start).toBe(inside(v).start);
			return block.index;
		});
	const run = (v: EditorView, cmd: (s: EditorView['state'], d: EditorView['dispatch']) => boolean) => cmd(v.state, v.dispatch);

	it('⌥⇧↓ moves the caret’s block, its nested rows with it', () => {
		const v = open(b.bullet('a<>'), b.bullet(1, 'a1'), b.bullet('b'), b.p('c'))
		run(v, moveBlocks('down'));
		expect(shape(v)).toEqual(['0:b', '0:a', '1:a1', 'c']);
		expect(v.state.selection.$from.parent.textContent).toBe('a');
		outsideKept(v);
	});
	it('does nothing at the container’s edge', () => {
		const v = open(b.p('a<>'), b.p('b'));
		const before = v.state.doc;
		run(v, moveBlocks('up'));
		expect(v.state.doc.eq(before)).toBe(true);
	});
	it('a set of blocks gathers where it lands', () => {
		const v = open(b.p('a'), b.p('b'), b.p('c'), b.p('d'), b.p('e'));
		v.dispatch(moveBlocksTo(v.state, at(v, 0, 2), 5)!);
		expect(shape(v)).toEqual(['b', 'd', 'e', 'a', 'c']);
		outsideKept(v);
	});
	it('a drop moves a block between two others', () => {
		const v = open(b.p('a'), b.p('b'), b.p('c'));
		v.dispatch(dropBlocks(v.state, at(v, 0), { at: at(v, 2)[0], depth: null })!);
		expect(shape(v)).toEqual(['b', 'a', 'c']);
		outsideKept(v);
	});
	it('Tab nests the selected blocks under the block above, Shift+Tab brings them back', () => {
		const v = open(b.p('a<>'), b.p('b'), b.p('c'));
		selectBlocks(v, at(v, 1, 2));
		press(v, 'Tab');
		expect(shape(v)).toEqual(['a', '1:b', '1:c']);
		expect(selected(v)).toEqual([1, 2]);
		press(v, 'Shift-Tab');
		expect(shape(v)).toEqual(['a', 'b', 'c']);
	});
	it('Tab on the first block does nothing (depth is per container)', () => {
		const v = open(b.p('a<>'), b.p('b'));
		selectBlocks(v, at(v, 0));
		press(v, 'Tab');
		expect(shape(v)).toEqual(['a', 'b']);
	});
	it('deletes blocks, and keeps an empty paragraph when every block goes', () => {
		const v = open(b.p('a'), b.p('b'), b.p('c'));
		run(v, deleteBlocks(at(v, 0, 2)));
		expect(shape(v)).toEqual(['b']);
		run(v, deleteBlocks(at(v, 0)));
		expect(shape(v)).toEqual(['']);
		outsideKept(v);
	});
	it('duplicates a row with its nested rows', () => {
		const v = open(b.bullet('a'), b.bullet(1, 'a1'), b.p('x'));
		run(v, duplicateBlocks(at(v, 0)));
		expect(shape(v)).toEqual(['0:a', '1:a1', '0:a', '1:a1', 'x']);
	});
	it('turns a block into a heading', () => {
		const v = open(b.p('a'), b.p('b'));
		run(v, turnBlocksInto(at(v, 1), 'h1'));
		expect(shape(v)).toEqual(['a', 'h1:b']);
	});
	it('⌘⌥2 turns every selected block into a heading, and they stay selected', () => {
		const v = open(b.p('a<>'), b.p('b'), b.p('c'));
		selectBlocks(v, at(v, 0, 1));
		press(v, 'Mod-Alt-2');
		expect(shape(v)).toEqual(['h2:a', 'h2:b', 'c']);
		expect(selected(v)).toEqual([0, 1]);
	});
	it('inserts a paragraph below a row’s nested rows', () => {
		const v = open(b.bullet('a'), b.bullet(1, 'a1'), b.p('x'));
		run(v, insertParagraph(at(v, 0)[0], 'below'));
		expect(shape(v)).toEqual(['0:a', '1:a1', '', 'x']);
	});
	it('a menu’s divider goes under the caret’s block; the caret goes to the line after it, with no empty line added', () => {
		const v = open(b.p('a<>'), b.p('b'));
		run(v, insertBlock((s) => s.nodes.horizontal_rule.create()));
		expect(shape(v)).toEqual(['a', 'hr', 'b']);
		expect(v.state.selection.$from.parent.textContent).toBe('b');
		expect(v.state.selection.$from.parentOffset).toBe(0);
		outsideKept(v);
	});
	it('a menu’s divider as the last block gets an empty line after it to type on', () => {
		const v = open(b.p('a'), b.p('<>'));
		run(v, insertBlock((s) => s.nodes.horizontal_rule.create()));
		expect(shape(v)).toEqual(['a', 'hr', '']);
		expect(v.state.selection.$from.parent.content.size).toBe(0);
		outsideKept(v);
	});
	it('a menu’s divider above another divider adds no line: the new divider is selected', () => {
		const v = open(b.p('a<>'), b.hr());
		run(v, insertBlock((s) => s.nodes.horizontal_rule.create()));
		expect(shape(v)).toEqual(['a', 'hr', 'hr']);
		expect((v.state.selection as { node?: PMNode }).node?.type.name).toBe('horizontal_rule');
		outsideKept(v);
	});
	it('pasted blocks fit in after the caret’s block', () => {
		const v = open(b.p('a<>'), b.p('b'));
		v.dispatch(fittedPasteTransaction(v.state, [schema.nodes.paragraph.create(null, schema.text('x')), schema.nodes.heading.create({ level: 2 }, schema.text('y'))])!);
		expect(shape(v)).toEqual(['ax', 'h2:y', 'b']);
		outsideKept(v);
	});
	it('Escape selects the caret’s block; Shift+click on a grip extends the selection there', () => {
		const v = open(b.p('a<>'), b.p('b'), b.p('c'));
		press(v, 'Escape');
		expect(selected(v)).toEqual([0]);
		selectBlocks(v, gripSelection(v.state, at(v, 2)[0], true));
		expect(selected(v)).toEqual([0, 1, 2]);
	});
	it('⌘A on a selected block selects every block in its container', () => {
		const v = open(b.p('a'), b.p('b'), b.p('c'));
		selectBlocks(v, at(v, 1));
		run(v, selectEveryBlock);
		expect(selected(v)).toEqual([0, 1, 2]);
	});
	it('numbered rows count from 1 in the container', () => {
		const v = open(b.numbered('a'), b.numbered('b'), b.numbered(1, 'b1'));
		expect(flatListOrdinals(v.state.doc, inside(v)).map((o) => o.ordinal)).toEqual(['1', '2', 'a']);
	});
});

describe('containers inside containers', () => {
	it('⌘A again on a container whose blocks are all selected selects the blocks around it', () => {
		const v = editorWith(b.doc(b.p('before'), box(b.p('a'), b.p('b')), b.p('after')), { extensions });
		const c = containerAt(v.state.doc.resolve(posOf(docContainer(v.state.doc), 1) + 1));
		selectBlocks(v, [posOf(c, 0), posOf(c, 1)]);
		selectEveryBlock(v.state, v.dispatch);
		expect(selectedBlocks(v.state)).toEqual([0, posOf(docContainer(v.state.doc), 1), posOf(docContainer(v.state.doc), 2)]);
	});
});
