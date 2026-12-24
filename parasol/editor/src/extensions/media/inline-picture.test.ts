// Pictures inside a link or inside text: read, kept through an edit and written back
// as they came, in Markdown and from HTML. Before, `[![alt](src)](href)` came back as
// `[!](href)[alt](src)` and a picture in a sentence was a "!" and a link.
import { DOMParser as PMDOMParser, DOMSerializer, type Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { pageSchemaWith, schema } from '../../presets/page';
import { editorWith } from '../../testing';

const site = pageSchemaWith({ directives: true, htmlComments: true });
const roundTrip = (md: string, s = schema) => writeMarkdown(fromMarkdown(md, s)).trimEnd();
const pictures = (doc: Node) => {
	const found: Node[] = [];
	doc.descendants((n) => void (n.type.name === 'inline_image' && found.push(n)));
	return found;
};

describe('a picture inside a link', () => {
	const cases = [
		'[![A cat](cat.jpg)](https://example.org/)',
		'[![A cat](media/cat.jpg "On the mat")](https://example.org/cats/)',
		'[![A cat](cat.jpg){align=right width=300}](https://example.org/)',
		'[![A cat](cat.jpg)](https://example.org/){rel="nofollow sponsored"}',
		'See [![x](a.png)](/b/) and [the rest](/c/).',
		'[![One](1.png) ![Two](2.png)](/both/)',
		'[A caption and ![a picture](p.png) in one link](/x/)',
	];
	for (const md of cases)
		it(`round-trips ${md}`, () => {
			expect(roundTrip(md)).toBe(md);
			expect(roundTrip(md, site)).toBe(md);
		});

	it('in a line of text, is a picture carrying the link, not text', () => {
		const doc = fromMarkdown('See [![A cat](cat.jpg){align=right width=300}](https://example.org/)', schema);
		const [pic] = pictures(doc);
		expect(pic.attrs).toMatchObject({ src: 'cat.jpg', alt: 'A cat', attributes: '{align=right width=300}' });
		expect(pic.marks.map((m) => [m.type.name, m.attrs.href])).toEqual([['link', 'https://example.org/']]);
		expect(doc.textContent).toBe('See ');
	});

	it('alone on its line, is the block picture with that link', () => {
		const doc = fromMarkdown('[![A cat](cat.jpg){align=right width=300}](https://example.org/)', schema);
		expect(doc.firstChild!.type.name).toBe('image');
		expect(doc.firstChild!.attrs).toMatchObject({ src: 'cat.jpg', alt: 'A cat', attributes: '{align=right width=300}', link: 'https://example.org/' });
	});

	it('survives an edit to its paragraph', () => {
		const doc = fromMarkdown('See [![A cat](cat.jpg)](https://example.org/)', schema);
		const state = EditorState.create({ doc });
		const typed = state.apply(state.tr.insertText(' Hello.', doc.firstChild!.nodeSize - 1)).doc;
		expect(writeMarkdown(typed).trimEnd()).toBe('See [![A cat](cat.jpg)](https://example.org/) Hello.');
	});

	it('left alone in its paragraph (its text deleted), is written as it is, and reads back as the block picture with its link', () => {
		const doc = fromMarkdown('See [![A cat](cat.jpg)](https://example.org/)', schema);
		const state = EditorState.create({ doc });
		const md = writeMarkdown(state.apply(state.tr.delete(1, 5)).doc).trimEnd();
		expect(md).toBe('[![A cat](cat.jpg)](https://example.org/)');
		expect(fromMarkdown(md, schema).firstChild!.attrs).toMatchObject({ src: 'cat.jpg', link: 'https://example.org/' });
	});

	it('a picture alone in its paragraph, no link, is written as it is too (not "\\!", which read back as a link)', () => {
		const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.node('inline_image', { src: 'cat.jpg', alt: 'A' })])]);
		expect(writeMarkdown(doc).trimEnd()).toBe('![A](cat.jpg)');
	});
});

describe('a picture inside text', () => {
	const cases = ['Some text ![A cat](cat.jpg) more text.', '![a](x.png) ![b](y.png)', 'Two **bold ![p](p.png) words**.', '- A row with ![an icon](i.svg) in it'];
	for (const md of cases)
		it(`round-trips ${md}`, () => {
			expect(roundTrip(md)).toBe(md);
		});

	it('is a picture in the paragraph', () => {
		const doc = fromMarkdown('Some text ![A cat](cat.jpg) more text.', schema);
		expect(doc.childCount).toBe(1);
		expect(pictures(doc).map((p) => p.attrs.src)).toEqual(['cat.jpg']);
		expect(doc.textContent).toBe('Some text  more text.');
	});

	it('a picture alone on its line is still the block picture', () => {
		const doc = fromMarkdown('![A cat](cat.jpg){align=right width=300}', schema);
		expect(doc.firstChild!.type.name).toBe('image');
	});

	it('text "!" before a link is escaped, so it never reads back as a picture', () => {
		const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text('Wow!'), schema.text('link', [schema.marks.link.create({ href: '/x/' })])])]);
		const md = writeMarkdown(doc).trimEnd();
		expect(md).toBe('Wow\\![link](/x/)');
		expect(fromMarkdown(md, schema).textContent).toBe('Wow!link');
	});
});

describe('from HTML', () => {
	const parse = (html: string) => {
		const div = document.createElement('div');
		div.innerHTML = html;
		return PMDOMParser.fromSchema(schema).parse(div);
	};

	it('a linked picture keeps its link', () => {
		const doc = parse('<p>See <a href="https://example.org/"><img src="https://example.org/cat.jpg" alt="A cat"></a></p>');
		expect(writeMarkdown(doc).trimEnd()).toBe('See [![A cat](https://example.org/cat.jpg)](https://example.org/)');
	});

	it('a linked picture alone keeps its link too', () => {
		const doc = parse('<a href="https://example.org/"><img src="https://example.org/cat.jpg" alt="A cat"></a>');
		expect(writeMarkdown(doc).trimEnd()).toBe('[![A cat](https://example.org/cat.jpg)](https://example.org/)');
	});

	it('the editor writes it as HTML that reads back the same', () => {
		const doc = fromMarkdown('See [![A cat](https://example.org/cat.jpg)](https://example.org/)', schema);
		const div = document.createElement('div');
		div.append(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
		expect(writeMarkdown(PMDOMParser.fromSchema(schema).parse(div)).trimEnd()).toBe('See [![A cat](https://example.org/cat.jpg)](https://example.org/)');
	});
});

describe('in the editor', () => {
	it('shows in the line, loaded through the app’s media paths, the link around it', () => {
		const view = editorWith({ node: fromMarkdown('See [![A cat](m/cat.jpg){align=right width=300}](https://example.org/) here.', schema), tags: {} }, {
			editor: { services: { mediaPaths: { url: (src: string) => `/files/${src}`, path: (url: string) => url.replace('/files/', '') } } },
		});
		const img = view.dom.querySelector('p a img.ref-inline-image') as HTMLImageElement;
		expect(img.getAttribute('src')).toBe('/files/m/cat.jpg');
		expect(img.getAttribute('loading')).toBe('lazy');
		expect(img.dataset.align).toBe('right');
		expect(img.style.width).toBe('300px');
		expect(img.closest('a')?.getAttribute('href')).toBe('https://example.org/');
	});
});
