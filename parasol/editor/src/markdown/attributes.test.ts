// Attribute blocks: `{rel="nofollow"}` after a link, `{align=right width=300}` after a picture,
// `{#id}` after a heading. Each is kept as written, so a page nobody changed is written back byte
// for byte; the forms are the ones in a docs site's imported content.
import { describe, expect, it } from 'vitest';
import type { Mark, Node } from 'prosemirror-model';
import { schema } from '../presets/page';
import { attributeOf, attributesAt, attributeWords, fromMarkdown, keptAttributes, readAttributes, withAttribute, withAttributeWord, writeMarkdown } from '.';
import { linkOptionsOf, withLinkOption } from '../extensions/link/commands';
import { pictureAlign, picturePixels } from '../extensions/media/align';
import { pictureDOM } from '../extensions/media';

const read = (md: string) => fromMarkdown(md, schema);
/** Markdown that is written back exactly as it was read. */
function same(md: string): Node {
	const doc = read(md);
	expect(writeMarkdown(doc)).toBe(md);
	return doc;
}
const linkOf = (doc: Node): Mark | undefined => {
	let found: Mark | undefined;
	doc.descendants((n) => void (found ??= schema.marks.link.isInSet(n.marks)));
	return found;
};

describe('an attribute block', () => {
	it('reads ids, classes and values, bare or quoted', () => {
		expect(readAttributes('{#top .wide rel="nofollow sponsored" width=300 alt=\'a b\'}')).toEqual([
			{ key: 'id', value: 'top' },
			{ key: 'class', value: 'wide' },
			{ key: 'rel', value: 'nofollow sponsored' },
			{ key: 'width', value: '300' },
			{ key: 'alt', value: 'a b' },
		]);
		expect(attributeOf(' {#types}', 'id')).toBe('types');
		expect(attributeWords('{rel="nofollow sponsored"}', 'rel')).toEqual(['nofollow', 'sponsored']);
	});

	it('is found at a brace, and only when it reads as one', () => {
		expect(attributesAt('x{rel="nofollow"} y', 1)).toEqual({ block: '{rel="nofollow"}', end: 17 });
		for (const not of ['{}', '{ }', '{plain words}', '{js=d.createElement(s);js.id=id;}', '{a=1', '{a="1"b=2}']) expect(attributesAt(not, 0)).toBeNull();
		expect(keptAttributes('{onclick}')).toBeNull();
	});

	it('changes one key and leaves the rest as written', () => {
		expect(withAttribute('{align=right width=300}', 'width', '41.5%', { bare: true })).toBe('{align=right width=41.5%}');
		expect(withAttribute('{rel="nofollow" data-x=1}', 'rel', null)).toBe('{data-x=1}');
		expect(withAttribute('{data-x=1 rel="nofollow"}', 'rel', null)).toBe('{data-x=1}');
		expect(withAttribute('{rel="nofollow"}', 'rel', null)).toBeNull();
		expect(withAttribute('{rel="nofollow"}', 'target', '_blank')).toBe('{rel="nofollow" target="_blank"}');
		expect(withAttribute(null, 'rel', 'nofollow')).toBe('{rel="nofollow"}');
		expect(withAttribute(' {#old}', 'id', 'new')).toBe(' {#new}');
		// Nothing changed: the same string, spaces and all.
		expect(withAttribute('{ rel="nofollow"  x=1 }', 'rel', 'nofollow')).toBe('{ rel="nofollow"  x=1 }');
		// A bare value that gets a space takes quotes; a brace or a quote can't get in.
		expect(withAttribute('{rel=nofollow}', 'rel', 'nofollow sponsored')).toBe('{rel="nofollow sponsored"}');
		expect(withAttribute(null, 'rel', 'a"}{b')).toBe('{rel="ab"}');
	});

	it('puts a word in or takes it out of a value', () => {
		expect(withAttributeWord('{rel="nofollow"}', 'rel', 'sponsored', true)).toBe('{rel="nofollow sponsored"}');
		expect(withAttributeWord('{rel="nofollow sponsored"}', 'rel', 'nofollow', false)).toBe('{rel="sponsored"}');
		expect(withAttributeWord('{rel="nofollow"}', 'rel', 'nofollow', false)).toBeNull();
		expect(withAttributeWord('{rel="nofollow" target="_blank"}', 'rel', 'nofollow', false)).toBe('{target="_blank"}');
	});
});

describe('a link’s attribute block', () => {
	it('is kept on the link, not left as text', () => {
		const doc = same('Use [Creator\'s Companion](https://example.com/cc){rel="nofollow sponsored"} for it.\n');
		expect(doc.textContent).toBe("Use Creator's Companion for it.");
		expect(linkOf(doc)!.attrs).toMatchObject({ href: 'https://example.com/cc', attributes: '{rel="nofollow sponsored"}' });
	});

	it.each([
		'[a](/go/x/){rel="nofollow"}\n',
		'[a](/x/){rel="nofollow" target="_blank"}\n',
		'[a](/x/){#cig}\n',
		'[a](/x/){data-track="yes" rel="sponsored" .button}\n',
		'- [*Beloved*](https://example.com/b){rel="nofollow"} is a staple\n',
		'**![Colors](/wp-content/uploads/colors.jpg){align=right width=200}Artist:** [BTBAM](http://www.last.fm/music/x)\n',
		'| a                        | b   |\n| ------------------------ | --- |\n| [x](/y/){rel="nofollow"} | z   |\n',
	])('writes %j back as it was', (md) => void same(md));

	it('leaves braces that are not a block as text', () => {
		const doc = same('[a](/x/){js=d.createElement(s);js.id=id;}\n');
		expect(doc.textContent).toBe('a{js=d.createElement(s);js.id=id;}');
		expect(linkOf(doc)!.attrs.attributes).toBeNull();
	});

	it('reads a block one space away, and writes it right after the link', () => {
		const doc = read('[*The Odyssey*](https://example.com/o) {rel="nofollow"}is ancient.\n');
		expect(doc.textContent).toBe('The Odyssey is ancient.');
		expect(writeMarkdown(doc)).toBe('[*The Odyssey*](https://example.com/o){rel="nofollow"} is ancient.\n');
	});

	it('keeps typed text that looks like a block as text', () => {
		const typed = schema.node('doc', null, [schema.node('paragraph', null, [schema.text('a', [schema.marks.link.create({ href: '/x/' })]), schema.text('{rel="nofollow"} b')])]);
		const md = writeMarkdown(typed);
		expect(md).toBe('[a](/x/)\\{rel="nofollow"} b\n');
		expect(read(md).eq(typed)).toBe(true);
	});

	it('turns into the options of a link, and back', () => {
		expect(linkOptionsOf('{rel="nofollow sponsored"}')).toEqual({ newTab: false, nofollow: true, sponsored: true });
		expect(linkOptionsOf('{rel="noopener" target="_blank"}')).toEqual({ newTab: true, nofollow: false, sponsored: false });
		expect(linkOptionsOf(null)).toEqual({ newTab: false, nofollow: false, sponsored: false });
		expect(withLinkOption('{rel="nofollow sponsored"}', 'nofollow', false)).toBe('{rel="sponsored"}');
		expect(withLinkOption('{rel="sponsored"}', 'nofollow', true)).toBe('{rel="nofollow sponsored"}');
		expect(withLinkOption('{rel="ugc"}', 'nofollow', true)).toBe('{rel="ugc nofollow"}');
		expect(withLinkOption(null, 'newTab', true)).toBe('{target="_blank"}');
		expect(withLinkOption('{rel="nofollow" data-x="1"}', 'nofollow', false)).toBe('{data-x="1"}');
		expect(withLinkOption('{rel="nofollow"}', 'nofollow', false)).toBeNull();
	});

	it('shows its rel on the link, for a copy and a host’s styles', () => {
		const mark = linkOf(read('[a](/x/){rel="nofollow sponsored" target="_blank"}\n'))!;
		const [, attrs] = schema.marks.link.spec.toDOM!(mark, true) as unknown as [string, Record<string, string>];
		expect(attrs).toMatchObject({ rel: 'noopener noreferrer nofollow sponsored', 'data-rel': 'nofollow sponsored', 'data-target': '_blank', 'data-attributes': '{rel="nofollow sponsored" target="_blank"}' });
	});
});

describe('a picture’s attribute block', () => {
	it.each([
		'![](/wp-content/uploads/2010/08/IMG_0067-225x300.jpg){align=left width=225}\n',
		'![Barrett Brooks](/wp-content/uploads/2013/04/barrett.jpg){align=right width=286}\n',
		'![Pin](/wp-content/uploads/pin.jpg "Here’s a Pinterest-worthy image"){align=right width=254}\n',
		'![a](b.png){width=50%}\n',
		'![a](b.png){align=center width=50% .wide}\n',
		'![a](b.png){#hero loading="lazy"}\n',
	])('writes %j back as it was', (md) => expect(same(md).firstChild!.type.name).toBe('image'));

	it('gives the picture its side and its width in pixels', () => {
		const picture = read('![a](b.png){align=right width=300}\n').firstChild!;
		expect(picture.attrs).toMatchObject({ width: null, attributes: '{align=right width=300}' });
		expect([pictureAlign(picture), picturePixels(picture)]).toEqual(['right', 300]);
		const [tag, attrs] = pictureDOM(picture, { src: 'b.png' }) as unknown as [string, Record<string, string>];
		expect(tag).toBe('figure');
		expect(attrs).toMatchObject({ 'data-align': 'right', 'data-sized': '', style: 'width: 300px', 'data-attributes': '{align=right width=300}' });
	});

	it('writes a resized picture’s width into its block', () => {
		const picture = read('![a](b.png){align=right width=300}\n').firstChild!;
		const resized = schema.node('doc', null, [picture.type.create({ ...picture.attrs, width: 41.5 })]);
		expect(writeMarkdown(resized)).toBe('![a](b.png){align=right width=41.5%}\n');
		expect(picturePixels(read(writeMarkdown(resized)).firstChild!)).toBeNull();
		expect(read(writeMarkdown(resized)).firstChild!.attrs.width).toBe(41.5);
	});

	it('leaves a clip’s block as text, since a clip can’t keep it', () => {
		const doc = same('![video](https://example.com/clip.mp4){start="7s"}\n');
		expect(doc.firstChild!.type.name).toBe('paragraph');
	});
});

describe('a heading’s attribute block', () => {
	it.each(['## The 4 Types of Study Spaces {#types}\n', '# Title{#top}\n', '### [Linked](/x/) {#how}\n', '## Tips {#general .wide data-toc="no"}\n'])('writes %j back as it was', (md) => {
		expect(same(md).firstChild!.type.name).toBe('heading');
	});

	it('leaves a block right after a link to the link', () => {
		const heading = same('### [*Jonathan Strange*](https://example.com/js){rel="nofollow"}\n').firstChild!;
		expect(heading.attrs.attributes).toBeNull();
		expect(heading.firstChild!.marks.some((m) => m.attrs.attributes === '{rel="nofollow"}')).toBe(true);
		// The heading's own block, written without a space, gets one after a link.
		const plain = schema.node('doc', null, [schema.node('heading', { level: 2, attributes: '{#top}' }, [schema.text('a', [schema.marks.link.create({ href: '/x/' })])])]);
		expect(writeMarkdown(plain)).toBe('## [a](/x/) {#top}\n');
		expect(read(writeMarkdown(plain)).firstChild!.attrs.attributes).toBe(' {#top}');
		expect(read(writeMarkdown(plain)).firstChild!.firstChild!.marks[0].attrs.attributes).toBeNull();
	});

	it('is kept off the heading’s text', () => {
		const heading = read('## The 4 Types of Study Spaces {#types}\n').firstChild!;
		expect(heading.textContent).toBe('The 4 Types of Study Spaces');
		expect(heading.attrs).toMatchObject({ level: 2, attributes: ' {#types}' });
	});

	it('keeps typed text that looks like a block as text', () => {
		const typed = schema.node('doc', null, [schema.node('heading', { level: 2 }, [schema.text('Sets {#a}')])]);
		const md = writeMarkdown(typed);
		expect(md).toBe('## Sets \\{#a}\n');
		expect(read(md).firstChild!.textContent).toBe('Sets {#a}');
		expect(read(md).firstChild!.attrs.attributes).toBeNull();
	});
});
