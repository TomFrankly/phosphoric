// A picture's width and caption as data: the centred resize's sum, reading stored widths, and the
// schema writing and reading them as HTML.
import { DOMParser as PMDOMParser, DOMSerializer } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { schema } from '../../index';
import { centerResize, readWidth } from './width';

describe('centerResize', () => {
	const base = { startWidth: 400, container: 800, startX: 600 };
	it('grows by twice the move from the right handle (both edges move)', () => {
		expect(centerResize({ ...base, x: 650, side: 'right' })).toBe(62.5);
	});
	it('grows by twice the move from the left handle when dragged left', () => {
		expect(centerResize({ ...base, startX: 200, x: 150, side: 'left' })).toBe(62.5);
	});
	it('never narrower than the least width, nor wider than the page', () => {
		expect(centerResize({ ...base, x: 0, side: 'right' })).toBe(12);
		expect(centerResize({ ...base, x: 2000, side: 'right' })).toBe(100);
	});
	it('keeps one decimal', () => {
		expect(centerResize({ ...base, x: 602, side: 'right' })).toBe(50.5);
	});
});

describe('readWidth', () => {
	it('reads numbers and strings, and null for anything else', () => {
		expect(readWidth(40)).toBe(40);
		expect(readWidth('33.33')).toBe(33.3);
		expect(readWidth(250)).toBe(100);
		expect(readWidth(null)).toBeNull();
		expect(readWidth('wide')).toBeNull();
		expect(readWidth(0)).toBeNull();
	});
});

describe('the picture as HTML', () => {
	const html = (node: ReturnType<typeof schema.nodes.image.create>) => {
		const div = document.createElement('div');
		div.append(DOMSerializer.fromSchema(schema).serializeNode(node));
		return div.innerHTML;
	};
	const read = (h: string) => {
		const div = document.createElement('div');
		div.innerHTML = h;
		return PMDOMParser.fromSchema(schema).parse(div).firstChild!;
	};

	it('is a plain img with neither width nor caption', () => {
		expect(html(schema.nodes.image.create({ src: 'https://x.com/a.png', alt: 'a' }))).toMatch(/^<img /);
	});
	it('is a figure with its width and caption, and reads back whole', () => {
		const node = schema.nodes.image.create({ src: 'https://x.com/a.png', alt: 'a', width: 40, caption: 'The canvas' });
		const out = html(node);
		expect(out).toContain('<figure class="ref-figure" data-width="40" style="width: 40%;">');
		expect(out).toContain('<figcaption class="ref-caption">The canvas</figcaption>');
		const back = read(out);
		expect(back.type.name).toBe('image');
		expect(back.attrs).toMatchObject({ src: 'https://x.com/a.png', width: 40, caption: 'The canvas' });
	});
	it('reads a copy’s data-width and data-caption on the img', () => {
		const back = read('<img src="https://x.com/a.png" data-width="55.5" data-caption="Hi">');
		expect(back.attrs).toMatchObject({ width: 55.5, caption: 'Hi' });
	});
});
