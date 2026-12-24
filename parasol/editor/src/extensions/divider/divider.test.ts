// The divider: selected by a click or the arrow keys, removed by Backspace or Delete once selected,
// and Backspace in the blank line `---` leaves under it removes that line (as Notion), not the rule.
import { NodeSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { doc, dump, editorWith, expectDoc, hr, p, press, type } from '../../testing';

describe('typing --- then Backspace', () => {
	it('removes the blank line under the divider and selects it; Backspace again removes the divider', () => {
		const view = editorWith(doc(p('a'), p('<>')));
		type(view, '---');
		expectDoc(view, doc(p('a'), hr(), p('<>')));
		press(view, 'Backspace');
		expectDoc(view, doc(p('a'), '<node>', hr()));
		press(view, 'Backspace');
		expect(dump(view, false)).toBe('p "a"');
	});
	it('keeps the blocks after it', () => {
		const view = editorWith(doc(p('<>'), p('b')));
		type(view, '---');
		press(view, 'Backspace');
		expectDoc(view, doc('<node>', hr(), p('b')));
	});
	it('⌘Z still takes the divider back (to the page before the - that made it, as for every rule)', () => {
		const view = editorWith(doc(p('a'), p('<>')));
		type(view, '---');
		press(view, 'Mod-z');
		expect(dump(view, false)).toBe('p "a"\np "--"');
	});
	it('other rules are still taken back by Backspace', () => {
		const view = editorWith(doc(p('<>')));
		type(view, '# ');
		press(view, 'Backspace');
		expectDoc(view, doc(p('# <>')));
	});
});

describe('a selected divider', () => {
	it('is a node selection when arrowed onto from below or above', () => {
		const up = editorWith(doc(p('a'), hr(), p('<>b')));
		press(up, 'ArrowUp');
		expectDoc(up, doc(p('a'), '<node>', hr(), p('b')));
		const down = editorWith(doc(p('a<>'), hr(), p('b')));
		press(down, 'ArrowDown');
		expectDoc(down, doc(p('a'), '<node>', hr(), p('b')));
	});
	it('Backspace and Delete remove it', () => {
		for (const key of ['Backspace', 'Delete']) {
			const view = editorWith(doc(p('a'), '<node>', hr(), p('b')));
			press(view, key);
			expect(dump(view, false)).toBe('p "a"\np "b"');
		}
	});
	it('is selectable and draggable, as other atom blocks', () => {
		const view = editorWith(doc(p('a'), '<node>', hr(), p('b')));
		expect(view.state.selection).toBeInstanceOf(NodeSelection);
		const spec = view.state.schema.nodes.horizontal_rule.spec;
		expect(spec.selectable).toBe(true);
		expect(spec.draggable).toBe(true);
	});
});
