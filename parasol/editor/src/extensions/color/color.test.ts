// Colour: text colour and highlight marks, a block's colour, one step each, and ⌘⇧H.
import { undo } from 'prosemirror-history';
import { describe, expect, it } from 'vitest';
import { docJSON } from '../../model/read';
import { turnBlocksInto } from '../block-commands';
import { bullet, doc, editorWith, expectDoc, highlight, p, press, select, strong, textColor, type } from '../../testing';
import { blockColorOf, colorsAt, setBlockColor, setColor } from '.';

describe('text color and highlight', () => {
	it('colors the selection', () => {
		const view = editorWith(doc(p('a<a>bc<b>d')));
		setColor('textColor', 'red')(view.state, view.dispatch);
		expectDoc(view, doc(p('a<a>', textColor('red', 'bc'), '<b>d')));
	});

	it('picking another color replaces the old one, in one undo step', () => {
		const view = editorWith(doc(p('<a>a', textColor('red', 'bc'), 'd<b>')));
		setColor('textColor', 'blue')(view.state, view.dispatch);
		expectDoc(view, doc(p('<a>', textColor('blue', 'abcd'), '<b>')));
		undo(view.state, view.dispatch);
		expectDoc(view, doc(p('<a>a', textColor('red', 'bc'), 'd<b>')));
	});

	it('Default takes it off, and leaves the other marks', () => {
		const view = editorWith(doc(p('<a>', textColor('red', strong('ab')), '<b>')));
		setColor('textColor', null)(view.state, view.dispatch);
		expectDoc(view, doc(p('<a>', strong('ab'), '<b>')));
	});

	it('text has a color and a highlight together', () => {
		const view = editorWith(doc(p('<a>', textColor('red', 'ab'), '<b>')));
		setColor('highlight', 'yellow')(view.state, view.dispatch);
		expectDoc(view, doc(p('<a>', textColor('red', highlight('yellow', 'ab')), '<b>')));
	});

	it('at the caret: what’s typed next has it', () => {
		const view = editorWith(doc(p('a<>')));
		setColor('textColor', 'green')(view.state, view.dispatch);
		type(view, 'x');
		expectDoc(view, doc(p('a', textColor('green', 'x'), '<>')));
	});

	it('says the color all of the selection has, or none when it’s mixed', () => {
		expect(colorsAt(editorWith(doc(p('<a>', textColor('red', 'ab'), '<b>'))).state)).toEqual({ text: 'red', highlight: null });
		expect(colorsAt(editorWith(doc(p('<a>', textColor('red', 'a'), 'b<b>'))).state)).toEqual({ text: null, highlight: null });
		expect(colorsAt(editorWith(doc(p('<a>', textColor('red', 'a'), textColor('blue', 'b'), '<b>'))).state).text).toBeNull();
		expect(colorsAt(editorWith(doc(p('<a>', highlight('pink', 'a'), '<b>'))).state).highlight).toBe('pink');
	});

	it('Mod+Shift+H sets the last color picked again (Notion)', () => {
		const view = editorWith(doc(p('<a>ab<b>'), p('cd')));
		expect(press(view, 'Mod-Shift-h')).toBe(false);
		setColor('highlight', 'purple')(view.state, view.dispatch);
		select(view, doc(p('ab'), p('<a>cd<b>')));
		press(view, 'Mod-Shift-h');
		expectDoc(view, doc(p(highlight('purple', 'ab')), p('<a>', highlight('purple', 'cd'), '<b>')));
	});

	it('a color is kept through the HTML of a copy (data attributes) and drawn with Parasol UI hues', () => {
		const view = editorWith(doc(p(textColor('red', 'a'), highlight('yellow', 'b'))));
		const span = view.dom.querySelector('[data-text-color="red"]') as HTMLElement;
		const mark = view.dom.querySelector('mark[data-highlight="yellow"]') as HTMLElement;
		expect(span.getAttribute('style')).toContain('var(--parasol-hue-red-text)');
		expect(mark.getAttribute('style')).toContain('var(--parasol-hue-yellow-tint)');
		// A <mark> keeps the text's colour, not the browser's black (dark mode).
		expect(mark.getAttribute('style')).toContain('color: inherit');
	});
});

describe('block color', () => {
	it('stays through the Markdown shortcuts, as through Turn into', () => {
		const coloured = (shortcut: string) => {
			const view = editorWith(doc(p('<>text')));
			setBlockColor([0], 'red')(view.state, view.dispatch);
			type(view, shortcut);
			return view.state.doc;
		};
		for (const [shortcut, name] of [['# ', 'heading'], ['### ', 'heading'], ['- ', 'flat_list_item'], ['1. ', 'flat_list_item'], ['[] ', 'flat_list_item'], ['```', 'code_block']] as const) {
			const after = coloured(shortcut);
			expect([shortcut, after.child(0).type.name, after.child(0).attrs.color]).toEqual([shortcut, name, 'red']);
		}
		const quoted = coloured('" ');
		expect(quoted.child(0).type.name).toBe('blockquote');
		expect(quoted.child(0).child(0).attrs.color).toBe('red');
		const toggled = coloured('> ');
		expect([toggled.child(0).type.name, toggled.child(0).attrs.color]).toEqual(['toggle', 'red']);
	});

	it('gives blocks a color or a background, replacing what they had, in one step', () => {
		const view = editorWith(doc(p('one'), bullet('two'), p('three')));
		setBlockColor([0, 5], 'red')(view.state, view.dispatch);
		expect(blockColorOf([view.state.doc.child(0), view.state.doc.child(1)])).toBe('red');
		setBlockColor([0, 5], 'blue_background')(view.state, view.dispatch);
		expect(view.state.doc.child(0).attrs.color).toBe('blue_background');
		expect(view.state.doc.child(2).attrs.color).toBeNull();
		undo(view.state, view.dispatch);
		expect(view.state.doc.child(1).attrs.color).toBe('red');
	});

	it('draws it on the block: text in the color, or a tinted background', () => {
		const view = editorWith(doc(p('one'), p('two')));
		setBlockColor([0], 'green')(view.state, view.dispatch);
		setBlockColor([5], 'orange_background')(view.state, view.dispatch);
		const [a, b] = view.dom.querySelectorAll('p');
		expect(a.dataset.blockColor).toBe('green');
		expect(a.getAttribute('style')).toContain('var(--parasol-hue-green-text)');
		expect(b.getAttribute('style')).toContain('var(--parasol-hue-orange-tint)');
	});

	it('is saved when set, and left out of the saved page when not', () => {
		const view = editorWith(doc(p('one'), p('two')));
		setBlockColor([0], 'pink')(view.state, view.dispatch);
		const json = docJSON(view.state.doc) as { content: { attrs: Record<string, unknown> }[] };
		expect(json.content[0].attrs.color).toBe('pink');
		expect('color' in json.content[1].attrs).toBe(false);
	});

	it('stays through Turn into', () => {
		const view = editorWith(doc(p('one')));
		setBlockColor([0], 'red_background')(view.state, view.dispatch);
		turnBlocksInto([0], 'h2')(view.state, view.dispatch);
		expect(view.state.doc.child(0).type.name).toBe('heading');
		expect(view.state.doc.child(0).attrs.color).toBe('red_background');
	});

	it('mixed blocks have no one color', () => {
		const view = editorWith(doc(p('one'), p('two')));
		setBlockColor([0], 'pink')(view.state, view.dispatch);
		expect(blockColorOf([view.state.doc.child(0), view.state.doc.child(1)])).toBeNull();
	});
});
