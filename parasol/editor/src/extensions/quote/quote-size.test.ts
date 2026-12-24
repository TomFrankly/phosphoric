/**
 * A quote's size: Default or Large (the block menu's Quote size), kept in the page and its HTML,
 * and not in Markdown, which has no size.
 */
import { describe, expect, it } from 'vitest';
import { writeMarkdown } from '../../markdown';
import { schema } from '../../presets/page';
import { doc, editorWith, p, paste, quote } from '../../testing';
import { quoteSizeOf, setQuoteSize } from '.';

describe('quote size', () => {
	it('is Default until set, then Large, and back', () => {
		const v = editorWith(doc(quote(p('Words<>'))));
		expect(quoteSizeOf(v.state.doc.child(0))).toBe(null);
		expect(setQuoteSize(0, 'large')(v.state, v.dispatch)).toBe(true);
		expect(quoteSizeOf(v.state.doc.child(0))).toBe('large');
		setQuoteSize(0, null)(v.state, v.dispatch);
		expect(quoteSizeOf(v.state.doc.child(0))).toBe(null);
	});

	it('does nothing on a block that is not a quote', () => {
		const v = editorWith(doc(p('Plain<>')));
		expect(quoteSizeOf(v.state.doc.child(0))).toBe(undefined);
		expect(setQuoteSize(0, 'large')(v.state, v.dispatch)).toBe(false);
	});

	it('is drawn as data-size and read back from pasted HTML', () => {
		const v = editorWith(doc(p('<>')));
		paste(v, { html: '<blockquote data-size="large"><p>Big</p></blockquote>' });
		const node = v.state.doc.child(0);
		expect(quoteSizeOf(node)).toBe('large');
		expect((v.dom.querySelector('blockquote') as HTMLElement).dataset.size).toBe('large');
	});

	it('is left out of Markdown', () => {
		const large = schema.nodes.blockquote.create({ size: 'large' }, schema.nodes.paragraph.create(null, schema.text('Big')));
		expect(writeMarkdown(schema.nodes.doc.create(null, large))).toBe('> Big\n');
	});
});
