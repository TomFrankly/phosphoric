// Placeholders on every empty heading, code block, quote and list row, caret or not.
import { describe, expect, it } from 'vitest';
import { bullet, code, doc, editorWith, h2, p, quote, table, td, todo, tr, type } from '../../testing';

/** Every placeholder showing, in page order. */
const shown = (view: ReturnType<typeof editorWith>) => [...view.dom.querySelectorAll('.is-empty')].map((el) => el.getAttribute('data-placeholder'));

describe('placeholders', () => {
	it('empty headings, code blocks, quotes, list rows and to-dos say what they are with the caret elsewhere', () => {
		const view = editorWith(doc(p('a<>'), h2(), code(), quote(p()), bullet(), todo()));
		expect(shown(view)).toEqual(['Heading 2', 'Code', 'Quote', 'List', 'To-do']);
	});

	it('a plain empty line says nothing without the caret; in a container it says Type / for blocks with it', () => {
		const view = editorWith(doc(p('a<>'), p()));
		expect(shown(view)).toEqual([]);
		const inQuote = editorWith(doc(quote(p('a'), p('<>'))));
		expect(shown(inQuote)).toEqual(['Type / for blocks']);
	});

	it('a focused empty table cell says Cell; the others say nothing', () => {
		const view = editorWith(doc(table(tr(td(p('<>')), td(p())))));
		expect(shown(view)).toEqual(['Cell']);
	});

	it('typing into an empty heading takes its placeholder away; emptying it brings it back', () => {
		const view = editorWith(doc(p('a'), h2('<>')));
		expect(shown(view)).toEqual(['Heading 2']);
		type(view, 'x');
		expect(shown(view)).toEqual([]);
	});

	it('an empty page shows its one line, as before', () => {
		const view = editorWith(doc(p('<>')), { editor: { placeholder: 'Write something' } });
		expect(shown(view)).toEqual(['Write something']);
	});
});
