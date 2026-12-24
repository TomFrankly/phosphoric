/** ⌘A: the block's text first, then the whole page. */
import { EditorState, TextSelection, AllSelection, NodeSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { docFrom } from '../../presets/page';
import { selectBlockThenAll } from './select-all';

const page = docFrom({
	type: 'doc',
	content: [
		{ type: 'paragraph', content: [{ type: 'text', text: 'First block' }] },
		{ type: 'paragraph' },
		{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Third' }] },
	],
});

/** Presses ⌘A once and returns the next state. */
function press(state: EditorState): EditorState {
	let next = state;
	expect(selectBlockThenAll(state, (tr) => (next = state.apply(tr)))).toBe(true);
	return next;
}

const at = (pos: number, to = pos) => EditorState.create({ doc: page, selection: TextSelection.create(page, pos, to) });

describe('⌘A in the page editor', () => {
	it('selects the current block’s text first, then the whole page', () => {
		const once = press(at(3));
		expect(once.selection).toBeInstanceOf(TextSelection);
		expect(once.doc.textBetween(once.selection.from, once.selection.to)).toBe('First block');
		const twice = press(once);
		expect(twice.selection).toBeInstanceOf(AllSelection);
	});

	it('selects the whole block from a partial selection inside it', () => {
		const third = page.child(0).nodeSize + page.child(1).nodeSize;
		const once = press(at(third + 2, third + 4));
		expect(once.doc.textBetween(once.selection.from, once.selection.to)).toBe('Third');
	});

	it('goes straight to the whole page in an empty block', () => {
		const empty = page.child(0).nodeSize + 1;
		expect(press(at(empty)).selection).toBeInstanceOf(AllSelection);
	});

	it('selects the whole page from a selection across blocks or a selected node', () => {
		const third = page.child(0).nodeSize + page.child(1).nodeSize;
		expect(press(at(3, third + 3)).selection).toBeInstanceOf(AllSelection);
		const withImage = docFrom({ type: 'doc', content: [{ type: 'image', attrs: { src: 'a.png' } }, { type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] });
		const picked = EditorState.create({ doc: withImage, selection: NodeSelection.create(withImage, 0) });
		expect(press(picked).selection).toBeInstanceOf(AllSelection);
	});
});
