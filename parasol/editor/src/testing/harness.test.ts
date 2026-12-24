// The test harness itself: builders and their markers, the dump, keys, typing, paste, expectDoc.
import { AllSelection, NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { bullet, code, doc, dumpTagged, editorWith, em, expectDoc, h1, h2, img, keyEvent, link, numbered, p, parseMarkers, paste, press, quote, strong, todo, type } from './index';

describe('markers', () => {
	it('takes them out of text and says where they were', () => {
		expect(parseMarkers('one<>two')).toEqual({ text: 'onetwo', tags: { '': 3 } });
		expect(parseMarkers('<a>ab<b>c')).toEqual({ text: 'abc', tags: { a: 0, b: 2 } });
	});
	it('counts positions through blocks, quotes and marks', () => {
		const built = doc(p('ab'), quote(p('c<>d')), p(strong('x<a>y'), 'z<b>'));
		// p(ab) is 0–4; quote opens at 4, its p at 5, "c" at 6, so the caret is 7.
		expect(built.tags['']).toBe(7);
		const third = built.node.child(0).nodeSize + built.node.child(1).nodeSize;
		expect(built.tags.a).toBe(third + 2);
		expect(built.tags.b).toBe(third + 4);
	});
	it('marks a node selection before a block', () => {
		const built = doc(p('a'), '<node>', img());
		expect(built.tags.node).toBe(3);
	});
	it('refuses bare text between blocks', () => {
		expect(() => doc('loose' as never)).toThrow(/wrap it in p/);
	});
});

describe('builders', () => {
	it('make list rows with kind, depth and checked', () => {
		const built = doc(bullet('a'), numbered(1, 'b'), todo(2, true, 'c'), todo('d'));
		// Without the block id, which a built doc doesn't have yet (block-ids gives one on the first change), the block colour, the saved attributes the schema lacks the blank lines Markdown was read with and the number a list starts from.
		const attrs = [0, 1, 2, 3].map((i) => {
			const { id: _id, color: _color, gap: _gap, unread: _unread, start: _start, ...rest } = built.node.child(i).attrs;
			return rest;
		});
		expect(attrs).toEqual([
			{ kind: 'bullet', depth: 0, checked: false },
			{ kind: 'ordered', depth: 1, checked: false },
			{ kind: 'todo', depth: 2, checked: true },
			{ kind: 'todo', depth: 0, checked: false },
		]);
	});
	it('nest marks and links', () => {
		const built = doc(p(strong('a', em('b')), link('https://x.com', 'c')));
		const para = built.node.child(0);
		expect(para.child(1).marks.map((m) => m.type.name)).toEqual(['strong', 'em']);
		expect(para.child(2).marks[0].attrs.href).toBe('https://x.com');
	});
});

describe('the dump', () => {
	it('writes one line per block, with markers and marks', () => {
		expect(dumpTagged(doc(h2('T'), bullet(1, 'a<>'), todo(0, true, strong('b')), quote(p('q')), img(), code('x\ny')))).toBe(
			['h2 "T"', 'bullet:1 "a<>"', 'todo:0 [x] "strong{b}"', 'quote', '  p "q"', 'img https://example.com/a.png', 'code "x\\ny"'].join('\n'),
		);
		expect(dumpTagged(doc(quote(p('<a>q<b>'))))).toBe('quote\n  p "<a>q<b>"');
		expect(dumpTagged(doc(p('x'), '<node>', img()))).toBe('p "x"\n<node>\nimg https://example.com/a.png');
	});
	it('writes a whole-page selection on top', () => {
		expect(dumpTagged(doc(p('<all>a')))).toBe('<all>\np "a"');
	});
});

describe('the editor', () => {
	it('opens with the markers’ selection', () => {
		expect(editorWith(doc(p('a<>b'))).state.selection).toBeInstanceOf(TextSelection);
		expect(editorWith(doc('<node>', img(), p('x'))).state.selection).toBeInstanceOf(NodeSelection);
		expect(editorWith(doc(p('<all>x'))).state.selection).toBeInstanceOf(AllSelection);
	});
	it('runs keys through the keymaps and says whether they were taken', () => {
		const view = editorWith(doc(p('one<>two')));
		expect(press(view, 'Enter')).toBe(true);
		expectDoc(view, doc(p('one'), p('<>two')));
	});
	it('reads modifiers from the key name', () => {
		const e = keyEvent('Mod-Shift-s');
		expect(e.key).toBe('S');
		expect(e.shiftKey).toBe(true);
		expect(e.ctrlKey || e.metaKey).toBe(true);
		expect(keyEvent('Alt-Shift-ArrowUp').altKey).toBe(true);
	});
	it('types through input rules', () => {
		const view = editorWith(doc(p('<>')));
		type(view, '- item');
		expectDoc(view, doc(bullet('item<>')));
	});
	it('pastes through the paste handlers', () => {
		const view = editorWith(doc(p('<>')));
		paste(view, { text: '# Title\n\n- one' });
		expectDoc(view, doc(h1('Title'), bullet('one<>')));
	});
	it('fails with a readable diff', () => {
		const view = editorWith(doc(p('a<>')));
		expect(() => expectDoc(view, doc(p('b<>')))).toThrow(/p "b<>"/);
	});
	it('checks the selection only when the expected doc has markers', () => {
		const view = editorWith(doc(p('a<>b')));
		expectDoc(view, doc(p('ab')));
	});
});
