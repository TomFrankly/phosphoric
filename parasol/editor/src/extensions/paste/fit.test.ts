// Paste-fitting, insert-line and range tests. In this editor a box selection is a set of blocks
// (boxSelect.ts) and its moves take sets (blockMove.ts moveBlocksTo / deleteBlocks), so those
// cases are written against them.
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { deleteBlocks, MOVED_RANGE, moveBlocksTo as moveStartsTo, stepTargetOf } from '../block-commands';
import { blockPos } from '../../model/blocks';
import { insertPositions } from '../insert-line';
import { dataUrlFile, htmlImageSources, htmlIsOnlyImages, pastedHtmlWithEmojiText } from './image-paste';
import { fittedPasteTransaction } from './fit';
import { schema } from '../../presets/page';

/** moveBlocksTo by top-level index (the command takes block starts). */
const moveBlocksTo = (state: EditorState, indices: number[], to: number) => moveStartsTo(state, indices.map((i) => blockPos(state.doc, i)), to);

const { nodes } = schema;
const p = (text: string) => nodes.paragraph.create(null, text ? schema.text(text) : null);
const row = (depth: number, text: string, kind = 'bullet') => nodes.flat_list_item.create({ kind, depth }, schema.text(text));
const h = (text: string) => nodes.heading.create({ level: 2 }, schema.text(text));
const img = () => nodes.image.create({ src: 'https://example.com/a.webp' });
const doc = (...blocks: PMNode[]) => nodes.doc.create(null, blocks);
const shape = (d: PMNode) => {
	const out: string[] = [];
	d.forEach((n) => out.push(n.type === nodes.flat_list_item ? `${n.attrs.depth}:${n.textContent}` : n.type === nodes.image ? '[img]' : n.textContent));
	return out;
};
const startOf = (d: PMNode, index: number) => {
	let pos = 0;
	for (let i = 0; i < index; i++) pos += d.child(i).nodeSize;
	return pos;
};
const at = (d: PMNode, index: number, offset = 1) => EditorState.create({ doc: d, selection: TextSelection.create(d, startOf(d, index) + offset) });

describe('pasting fitted to where it lands', () => {
	const paste = (d: PMNode, index: number, pasted: PMNode[], offset = 1) => shape(fittedPasteTransaction(at(d, index, offset), pasted)!.doc);
	it('an empty paragraph takes the pasted rows', () => {
		expect(paste(doc(p('x'), p('')), 1, [row(2, 'a'), row(3, 'b')])).toEqual(['x', '0:a', '1:b']);
	});
	it('a list row keeps its kind and depth; rows nested in the paste stay nested under it', () => {
		expect(paste(doc(row(1, 'ab')), 0, [row(0, 'X'), row(1, 'Y'), p('z')], 2)).toEqual(['1:aXb', '2:Y', 'z']);
	});
	it('a heading keeps its type and the rest follows it', () => {
		const out = fittedPasteTransaction(at(doc(h('Ti')), 0, 3), [p('tle'), p('more')])!.doc;
		expect(shape(out)).toEqual(['Title', 'more']);
		expect(out.child(0).type).toBe(nodes.heading);
	});
	it('a paragraph with text stays a paragraph', () => {
		const out = fittedPasteTransaction(at(doc(p('ab')), 0, 2), [row(0, 'X')])!.doc;
		expect(out.child(0).type).toBe(nodes.paragraph);
		expect(out.textContent).toBe('aXb');
	});
	it('a picture goes after the block the caret is in, past its nested rows', () => {
		expect(paste(doc(row(0, 'a'), row(1, 'a1'), p('z')), 0, [img()])).toEqual(['0:a', '1:a1', '[img]', 'z']);
	});
	it('code takes the text alone', () => {
		const code = nodes.code_block.create(null, schema.text('ab'));
		const bold = nodes.paragraph.create(null, schema.text('X', [schema.marks.strong.create()]));
		const out = fittedPasteTransaction(at(doc(code), 0, 2), [bold])!.doc;
		expect(out.textContent).toBe('aXb');
		expect(out.child(0).firstChild!.marks).toEqual([]);
	});
});

describe('the insert line', () => {
	it('offers the edges of blocks that hold no text, but not next to an empty paragraph', () => {
		const d = doc(img(), p('a'), nodes.horizontal_rule.create(), img(), p(''));
		// Above the first picture, between it and "a", between "a" and the rule, between the rule and the picture. Not before the empty line.
		expect(insertPositions(d)).toEqual([0, 1, 2, 3].map((i) => startOf(d, i)));
	});
	it('offers nothing in a page of text', () => {
		expect(insertPositions(doc(p('a'), h('b')))).toEqual([]);
	});
});

describe('moving and deleting a run of blocks (range cases, as sets)', () => {
	const d = doc(p('a'), p('b'), p('c'), p('d'));
	it('moves several blocks together, and says where they went', () => {
		const tr = moveBlocksTo(at(d, 0), [1, 2], 4)!;
		expect(shape(tr.doc)).toEqual(['a', 'd', 'b', 'c']);
		expect(tr.getMeta(MOVED_RANGE)).toEqual({ from: 2, to: 4, start: 0 });
		expect(shape(moveBlocksTo(at(d, 0), [2, 3], 0)!.doc)).toEqual(['c', 'd', 'a', 'b']);
	});
	it('is a no-op onto itself', () => {
		expect(moveBlocksTo(at(d, 0), [1, 2], 1)).toBeNull();
		expect(moveBlocksTo(at(d, 0), [1, 2], 3)).toBeNull();
	});
	it('takes the rows nested under its last row along', () => {
		const lists = doc(p('x'), row(0, 'a'), row(1, 'a1'), p('y'));
		expect(shape(moveBlocksTo(at(lists, 0), [0, 1], 4)!.doc)).toEqual(['y', 'x', '0:a', '1:a1']);
	});
	it('steps up past the block above, and down past the next block with its nested rows', () => {
		const lists = doc(p('x'), p('a'), p('b'), row(0, 'c'), row(1, 'c1'), p('z'));
		expect(stepTargetOf(lists, [1, 2], 'up')).toBe(0);
		expect(stepTargetOf(lists, [1, 2], 'down')).toBe(5);
		expect(stepTargetOf(lists, [3, 4, 5], 'down')).toBeNull();
		expect(stepTargetOf(lists, [0, 1], 'up')).toBeNull();
	});
	it('settles moved rows under what they land after', () => {
		const lists = doc(row(0, 'a'), row(1, 'b'), row(2, 'c'), p('x'));
		expect(shape(moveBlocksTo(at(lists, 0), [1, 2], 4)!.doc)).toEqual(['0:a', 'x', '1:b', '2:c']);
	});
	it('deletes them and leaves an empty paragraph when everything goes', () => {
		let out: PMNode | null = null;
		deleteBlocks([0, 3])(at(doc(p('a'), p('b')), 0), (tr) => (out = tr.doc));
		expect(shape(out!)).toEqual(['']);
	});
});

describe('pasted pictures', () => {
	it('emoji pictures paste as their emoji, small icons go', () => {
		expect(pastedHtmlWithEmojiText('<p>hi <img class="emoji" alt=":wave:" src="https://x/w.png"> <img width="16" height="16" src="https://x/a.png"></p>')).toBe('<p>hi :wave: </p>');
	});
	it('HTML that is only pictures gives their web and data addresses', () => {
		const html = '<img src="https://example.com/a.png"><img src="data:image/png;base64,iVBORw0KGgo=">';
		expect(htmlIsOnlyImages(html)).toBe(true);
		expect(htmlImageSources(html)).toEqual(['https://example.com/a.png', 'data:image/png;base64,iVBORw0KGgo=']);
		expect(htmlIsOnlyImages('<p>words</p><img src="https://example.com/a.png">')).toBe(false);
	});
	it('a web picture inside a link is left to the HTML paste, which keeps the link', () => {
		expect(htmlIsOnlyImages('<a href="https://example.com/"><img src="https://example.com/a.png"></a>')).toBe(false);
	});
	it('a data address becomes a file for the uploader', () => {
		const file = dataUrlFile('data:image/png;base64,iVBORw0KGgo=', 0)!;
		expect(file.name).toBe('pasted-1.png');
		expect(file.type).toBe('image/png');
		expect(file.size).toBe(8);
		expect(dataUrlFile('https://example.com/a.png', 0)).toBeNull();
	});
});
