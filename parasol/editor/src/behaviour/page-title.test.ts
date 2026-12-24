// The page's title and its text, key by key (Backspace to the title included). The title is
// the host's field above the editor, never part of the document: the editor gets it as the `title`
// option (extensions/page-title), and the field's keys come from ui/title-flow.ts. jsdom lays
// nothing out, so "the same x" is checked in the browser (apps/catalog/tests/editor-title.spec.ts).
import { describe, expect, it } from 'vitest';
import type { EditorView } from 'prosemirror-view';
import { bullet, doc, editorWith, expectAfter, expectDoc, h1, img, p, press, quote, type TaggedDoc } from '../testing';
import { TitleFlow, type PageTitle } from '../index';
import { enterFromTitle, firstLineAt, startOfPage } from '../extensions/page-title';

/** A stand-in title: records where the caret was sent. */
function fakeTitle(has = true) {
	const went: (number | undefined)[] = [];
	const title: PageTitle = { has: () => has, focus: (x) => void went.push(x) };
	return { title, went };
}

/** Presses the key with a title above; the doc after, and whether the caret went to the title. */
function withTitle(before: TaggedDoc, key: string, after: TaggedDoc, toTitle: boolean) {
	const { title, went } = fakeTitle();
	expectAfter(before, key, after, { editor: { title } });
	expect(went.length > 0).toBe(toTitle);
}

describe('Backspace to the title', () => {
	it('in the only, empty block: the caret goes to the title, the line stays', () => withTitle(doc(p('<>')), 'Backspace', doc(p('<>')), true));
	it('in an empty first block with blocks after: it goes, and the caret to the title', () => withTitle(doc(p('<>'), p('a')), 'Backspace', doc(p('<>a')), true));
	it('at the start of a first block with text: nothing', () => withTitle(doc(p('<>ab')), 'Backspace', doc(p('<>ab')), false));
	it('in an empty first heading: it turns to a paragraph first', () => withTitle(doc(h1('<>'), p('a')), 'Backspace', doc(p('<>'), p('a')), false));
	it('in an empty first list row: it turns to a paragraph first', () => withTitle(doc(bullet('<>'), p('a')), 'Backspace', doc(p('<>'), p('a')), false));
	it('in an empty paragraph that isn’t first: as before', () => withTitle(doc(p('a'), p('<>')), 'Backspace', doc(p('a<>')), false));
	it('in an empty first line of a quote: leaves the quote as before', () => withTitle(doc(quote(p('<>'))), 'Backspace', doc(p('<>')), false));
	it('with no title: nothing', () => {
		const { title, went } = fakeTitle(false);
		expectAfter(doc(p('<>'), p('a')), 'Backspace', doc(p('<>'), p('a')), { editor: { title } });
		expect(went).toEqual([]);
	});
});

describe('Up to the title', () => {
	const up = (before: TaggedDoc) => {
		const { title, went } = fakeTitle();
		const view = editorWith(before, { editor: { title } });
		press(view, 'ArrowUp');
		return went.length;
	};
	it('on the first line of the page: goes', () => expect(up(doc(p('ab<>c'), p('d')))).toBe(1));
	it('on the first line of a first heading in a quote: goes', () => expect(up(doc(quote(h1('a<>b'))))).toBe(1));
	it('with the first picture selected: goes', () => expect(up(doc('<node>', img(), p('a')))).toBe(1));
	it('on a later block: stays', () => expect(up(doc(p('a'), p('b<>')))).toBe(0));
	it('over a selection: stays', () => expect(up(doc(p('<a>ab<b>')))).toBe(0));
});

describe('into the page from the title', () => {
	it('Enter: a new first paragraph with the text after the caret, the caret at its start', () => {
		const view = editorWith(doc(p('a'), p('b')));
		enterFromTitle(view, 'rest');
		expectDoc(view, doc(p('<>rest'), p('a'), p('b')));
	});
	it('Enter at the title’s end: a new empty first paragraph', () => {
		const view = editorWith(doc(p('a')));
		enterFromTitle(view);
		expectDoc(view, doc(p('<>'), p('a')));
	});
	it('Enter on an empty page: the caret goes to its one line', () => {
		const view = editorWith(doc(p('')));
		enterFromTitle(view);
		expectDoc(view, doc(p('<>')));
	});
	it('Tab: the caret at the page’s start', () => {
		const view = editorWith(doc(p('ab'), p('c<>')));
		startOfPage(view);
		expectDoc(view, doc(p('<>ab'), p('c')));
	});
	it('Down: the caret on the first line', () => {
		const view = editorWith(doc(p('ab'), p('c<>')));
		firstLineAt(view, 0);
		expect(view.state.selection.$from.index(0)).toBe(0);
	});
});

describe('the title field (TitleFlow)', () => {
	function page(before: TaggedDoc, value: string, caret = value.length) {
		const flow = new TitleFlow();
		const field = document.createElement('textarea');
		document.body.append(field);
		field.value = value;
		field.setSelectionRange(caret, caret);
		flow.field = field;
		let view: EditorView;
		const { title, leave } = flow.join({ enter: (t) => enterFromTitle(view, t), down: (x) => firstLineAt(view, x), start: () => startOfPage(view) });
		view = editorWith(before, { editor: { title } });
		const inputs: string[] = [];
		field.addEventListener('input', () => inputs.push(field.value));
		field.addEventListener('keydown', (e) => flow.keydown(e));
		field.addEventListener('paste', (e) => flow.paste(e as ClipboardEvent));
		const key = (k: string, init: KeyboardEventInit = {}) => {
			const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
			field.dispatchEvent(e);
			return e.defaultPrevented;
		};
		return { flow, field, view: view!, inputs, key, leave };
	}

	it('Enter in the middle: the rest of the title becomes the first paragraph', () => {
		const t = page(doc(p('a')), 'Hello world', 5);
		expect(t.key('Enter')).toBe(true);
		expect(t.field.value).toBe('Hello');
		expect(t.inputs).toEqual(['Hello']);
		expectDoc(t.view, doc(p('<>world'), p('a')));
		t.field.remove();
	});
	it('Enter at the end: a new empty first paragraph, the title as it was', () => {
		const t = page(doc(p('a')), 'Hello');
		t.key('Enter');
		expect(t.field.value).toBe('Hello');
		expect(t.inputs).toEqual([]);
		expectDoc(t.view, doc(p('<>'), p('a')));
		t.field.remove();
	});
	it('Shift+Enter adds no line break either', () => {
		const t = page(doc(p('a')), 'Hello');
		expect(t.key('Enter', { shiftKey: true })).toBe(true);
		expect(t.field.value).toBe('Hello');
		t.field.remove();
	});
	it('Tab: to the page’s start; Shift+Tab is left alone', () => {
		const t = page(doc(p('ab'), p('c<>')), 'Hello');
		expect(t.key('Tab', { shiftKey: true })).toBe(false);
		expect(t.key('Tab')).toBe(true);
		expectDoc(t.view, doc(p('<>ab'), p('c')));
		t.field.remove();
	});
	it('a host that took the key first (preventDefault) keeps it', () => {
		const t = page(doc(p('a')), 'Hello');
		t.field.addEventListener('keydown', (e) => e.preventDefault(), { capture: true });
		t.key('Enter');
		expectDoc(t.view, doc(p('a')));
		t.field.remove();
	});
	it('Backspace in the empty first block: back to the title’s end', () => {
		const t = page(doc(p('<>'), p('a')), 'Hello', 0);
		press(t.view, 'Backspace');
		expect(document.activeElement).toBe(t.field);
		expect(t.field.selectionStart).toBe(5);
		expectDoc(t.view, doc(p('a')));
		t.field.remove();
	});
	it('a paste of several lines comes in as one line', () => {
		const t = page(doc(p('a')), 'A  B', 2);
		const e = new Event('paste', { bubbles: true, cancelable: true });
		Object.defineProperty(e, 'clipboardData', { value: { getData: () => 'one\r\n\ntwo \n three\n' } });
		t.field.dispatchEvent(e);
		expect(t.field.value).toBe('A one two three B');
		expect(t.inputs).toEqual(['A one two three B']);
		t.field.remove();
	});
	it('only the first editor under the title is its body', () => {
		const t = page(doc(p('<>'), p('a')), 'Hello');
		const second = t.flow.join({ enter: () => {}, down: () => {}, start: () => {} });
		expect(second.title.has()).toBe(false);
		t.leave();
		expect(second.title.has()).toBe(true);
		t.field.remove();
	});
});
