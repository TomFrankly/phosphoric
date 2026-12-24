/**
 * Markdown follow-ups: relative links, inline Markdown on its own, blocks the editor
 * can't show, picture captions and widths when the picture declares them, and no block ids.
 */
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { fromMarkdown, inlineMarkdown, writeMarkdown } from '.';
import { buildSchema } from '../core/schema';
import type { Extension } from '../core/extension';
import { pageExtensions, schema } from '../presets/page';
import { readDoc } from '../model/read';

const json = (nodes: PMNode[]) => nodes.map((n) => n.toJSON());

describe('relative links', () => {
	it('read and write as written', () => {
		const md = 'See [cells](cells.md), [rows](../guide/rows.md#top) and [home](/).\n';
		const doc = fromMarkdown(md, schema);
		const hrefs: string[] = [];
		doc.descendants((n) => void n.marks.forEach((m) => hrefs.push(m.attrs.href)));
		expect(hrefs).toEqual(['cells.md', '../guide/rows.md#top', '/']);
		expect(writeMarkdown(doc)).toBe(md);
	});

	it('drop a script hidden by a tab', () => {
		const doc = fromMarkdown('[x](java\tscript:alert(1))', schema);
		let marks = 0;
		doc.descendants((n) => void (marks += n.marks.length));
		expect(marks).toBe(0);
	});
});

describe('inlineMarkdown', () => {
	it('reads marks, links and mentions', () => {
		expect(json(inlineMarkdown('**bold** and [a](cells.md)', schema))).toMatchObject([
			{ type: 'text', text: 'bold', marks: [{ type: 'strong' }] },
			{ type: 'text', text: ' and ' },
			{ type: 'text', text: 'a', marks: [{ type: 'link', attrs: { href: 'cells.md', attributes: null } }] },
		]);
	});

	it('reads no blocks: a heading or numbered line stays text', () => {
		expect(json(inlineMarkdown('# not a heading', schema))).toEqual([{ type: 'text', text: '# not a heading' }]);
		expect(json(inlineMarkdown('1. one', schema))).toEqual([{ type: 'text', text: '1. one' }]);
	});

	it('trims, and is nothing for nothing', () => {
		expect(json(inlineMarkdown('  a  ', schema))).toEqual([{ type: 'text', text: 'a' }]);
		expect(inlineMarkdown('', schema)).toEqual([]);
	});
});

describe('writing', () => {
	it('never writes block ids', () => {
		const { doc } = readDoc(schema, { type: 'doc', content: [{ type: 'heading', attrs: { level: 2, id: 'h1' }, content: [{ type: 'text', text: 'Title' }] }] });
		expect(doc.firstChild!.attrs.id).toBeTruthy();
		expect(writeMarkdown(doc)).toBe('## Title\n');
	});

	it('writes a block the editor can’t show as its text, a paragraph per block inside, escaped', () => {
		// A grid of cells: a block the page schema lacks (it was a table until tables came).
		const table = {
			type: 'grid',
			content: [
				{ type: 'grid_row', content: [{ type: 'grid_cell', content: [{ type: 'text', text: 'a' }] }, { type: 'grid_cell', content: [{ type: 'text', text: 'b' }] }] },
				{ type: 'grid_row', content: [{ type: 'grid_cell', content: [{ type: 'text', text: '# c' }] }] },
			],
		};
		const { doc } = readDoc(schema, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Before' }] }, table] });
		expect(doc.lastChild!.type.name).toBe('unsupported_block');
		expect(writeMarkdown(doc)).toBe('Before\n\na b\n\n\\# c\n');
	});
});

describe('picture captions and widths', () => {
	const media = pageExtensions.find((e) => e.name === 'media')!;
	const image = media.nodes!.image;
		// The page's picture declares caption and width; a picture without them reads them as nothing.
	const { caption: _c, width: _w, ...plainAttrs } = image.attrs ?? {};
	const plain: Extension = { ...media, nodes: { ...media.nodes, image: { ...image, attrs: plainAttrs } } };
	const wide = schema;
	const narrow = buildSchema(pageExtensions.map((e) => (e === media ? plain : e)));

	it('are written when the picture declares them, and read back', () => {
		const md = '![A cat](cat.png "On the mat"){width=62.5%}\n';
		const doc = fromMarkdown(md, wide);
		expect(doc.firstChild!.attrs).toMatchObject({ src: 'cat.png', alt: 'A cat', caption: 'On the mat', width: 62.5 });
		expect(writeMarkdown(doc)).toBe(md);
	});

	it('quote a caption holding a "', () => {
		const doc = wide.nodes.doc.create(null, [wide.nodes.image.create({ src: 'a.png', alt: '', caption: 'say "hi"' })]);
		expect(writeMarkdown(doc)).toBe(`![](a.png 'say "hi"')\n`);
		expect(fromMarkdown(writeMarkdown(doc), wide).firstChild!.attrs.caption).toBe('say "hi"');
	});

	it('are read as nothing by a picture without them', () => {
		const doc = fromMarkdown('![A cat](cat.png "On the mat"){width=62.5%}', narrow);
		expect(doc.firstChild!.type.name).toBe('image');
		expect(writeMarkdown(doc)).toBe('![A cat](cat.png)\n');
	});
});
