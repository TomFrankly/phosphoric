// Pictures, video pages and links in Markdown and HTML: a video page written as a picture plays
// and is written back as it came; a picture alone in a link keeps its link, through the same
// checks as the text's links.
import { DOMParser as PMDOMParser, DOMSerializer, type Node } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { schema } from '../../presets/page';

const roundTrip = (md: string) => writeMarkdown(fromMarkdown(md, schema)).trimEnd();
const blocks = (md: string) => {
	const found: Node[] = [];
	fromMarkdown(md, schema).descendants((n) => void ((n.type.name === 'image' || n.type.name === 'embed') && found.push(n)));
	return found;
};
/** The page as HTML (a copy), read back. */
const throughHtml = (md: string) => {
	const div = document.createElement('div');
	div.append(DOMSerializer.fromSchema(schema).serializeFragment(fromMarkdown(md, schema).content));
	return PMDOMParser.fromSchema(schema).parse(div);
};

describe('a video page written as a picture', () => {
	const cases = ['![](https://www.youtube.com/embed/dQw4w9WgXcQ?feature=oembed)', '![Watch this](https://youtu.be/dQw4w9WgXcQ "The talk")', '![video](https://vimeo.com/76979871)'];
	for (const md of cases)
		it(`plays, and round-trips ${md}`, () => {
			expect(blocks(md).map((n) => n.type.name)).toEqual(['embed']);
			expect(roundTrip(md)).toBe(md);
		});

	it('keeps its alt and title', () => {
		const [n] = blocks('![Watch this](https://youtu.be/dQw4w9WgXcQ "The talk")');
		expect(n.attrs).toMatchObject({ href: 'https://youtu.be/dQw4w9WgXcQ', alt: 'Watch this', title: 'The talk' });
	});

	it('a picture file is still a picture, and a looping clip is never a player', () => {
		expect(blocks('![A still](https://example.com/still.png)')[0].type.name).toBe('image');
		expect(blocks('![loop: a clip](https://youtu.be/dQw4w9WgXcQ)')[0]?.type.name).not.toBe('embed');
	});

	it('keeps its alt through a copy and paste', () => {
		const md = '![](https://www.youtube.com/embed/dQw4w9WgXcQ)';
		expect(writeMarkdown(throughHtml(md)).trimEnd()).toBe(md);
		expect(writeMarkdown(throughHtml('![video](https://youtu.be/dQw4w9WgXcQ)')).trimEnd()).toBe('![video](https://youtu.be/dQw4w9WgXcQ)');
	});
});

describe('a picture with a link', () => {
	const cases = [
		'[![A cat](media/cat.jpg)](https://example.org/cats/)',
		'[![A cat](media/cat.jpg "On the mat")](https://example.org/cats/)',
		'[![A cat](media/cat.jpg "On the mat"){width=50%}](https://example.org/cats/)',
		'[![](https://example.com/a.png)](mailto:cats@example.org)',
		'- [![A cat](media/cat.jpg)](https://example.org/cats/)',
		'> [![A cat](media/cat.jpg)](https://example.org/cats/)',
	];
	for (const md of cases)
		it(`round-trips ${md}`, () => {
			expect(roundTrip(md)).toBe(md);
		});

	it('is the block picture: its caption from its title, its link from the link around it', () => {
		const [n] = blocks('[![A cat](media/cat.jpg "On the mat")](https://example.org/cats/)');
		expect(n.type.name).toBe('image');
		expect(n.attrs).toMatchObject({ src: 'media/cat.jpg', alt: 'A cat', caption: 'On the mat', link: 'https://example.org/cats/' });
	});

	it('in a list row (which holds a line of text) is the picture in the line, its link kept', () => {
		const d = fromMarkdown('- [![A cat](media/cat.jpg)](https://example.org/cats/)', schema);
		const found: Node[] = [];
		d.descendants((n) => void (n.type.name === 'inline_image' && found.push(n)));
		expect(found).toHaveLength(1);
		expect(found[0].marks.map((m) => m.attrs.href)).toEqual(['https://example.org/cats/']);
	});

	it('never keeps a link that would run script, and writes none', () => {
		const linksOf = (d: Node) => {
			const links: unknown[] = [];
			d.descendants((n) => {
				if (n.attrs.link) links.push(n.attrs.link);
				for (const m of n.marks) if (m.type.name === 'link') links.push(m.attrs.href);
			});
			return links;
		};
		for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x']) {
			const d = fromMarkdown(`[![A cat](media/cat.jpg)](${href})`, schema);
			expect(linksOf(d), href).toEqual([]);
			expect(linksOf(fromMarkdown(writeMarkdown(d), schema)), href).toEqual([]);
		}
	});

	it('a link with a title of its own, or a video, stays a picture in a link in the line', () => {
		expect(fromMarkdown('[![A cat](cat.jpg)](https://example.org/ "Cats")', schema).firstChild!.type.name).toBe('paragraph');
		expect(fromMarkdown('[![video](https://youtu.be/dQw4w9WgXcQ)](https://example.org/)', schema).firstChild!.type.name).toBe('paragraph');
	});

	it('keeps its link through a copy and paste, and refuses a script one there too', () => {
		const md = '[![A cat](https://example.com/cat.jpg)](https://example.org/cats/)';
		expect(writeMarkdown(throughHtml(md)).trimEnd()).toBe(md);
		const div = document.createElement('div');
		div.innerHTML = '<img src="https://example.com/cat.jpg" alt="A cat" data-link="javascript:alert(1)">';
		expect(PMDOMParser.fromSchema(schema).parse(div).firstChild!.attrs.link).toBe(null);
	});
});
