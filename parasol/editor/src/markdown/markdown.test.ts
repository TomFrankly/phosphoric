/**
 * Markdown in and out. The tests read and write over the docs test schema (the page preset with
 * tables, toggles, callouts, footnotes and a docs host's directives, testing/markdown-nodes.ts); a `{{name}}` mention is the docs host's `variable`.
 */
import { describe, expect, it, vi } from 'vitest';
import { withoutIds } from '../testing/editor';
import type { Node as PMNode } from 'prosemirror-model';
import { fromMarkdown as read, writeMarkdown as toMarkdown } from '.';
import { docsSchema as schema } from '../testing/markdown-nodes';

const fromMarkdown = (md: string) => read(md, schema);

const { nodes, marks } = schema;
const doc = (...blocks: PMNode[]) => nodes.doc.create(null, blocks);
const p = (...content: (PMNode | string)[]) => nodes.paragraph.create(null, content.map((c) => (typeof c === 'string' ? schema.text(c) : c)));
const row = (kind: string, depth: number, text: string, checked = false) => nodes.flat_list_item.create({ kind, depth, checked }, text ? schema.text(text) : null);

/** Markdown that comes back exactly as it went in, and reads as the same document after. */
function roundTrip(md: string) {
	const d = fromMarkdown(md);
	expect(toMarkdown(d)).toBe(md);
	expect(fromMarkdown(toMarkdown(d)).eq(d)).toBe(true);
	return d;
}
/** A document that survives being written and read back. */
function survives(d: PMNode) {
	const back = fromMarkdown(toMarkdown(d));
	expect(back.toJSON()).toEqual(d.toJSON());
}

describe('markdown for the page editor', () => {
	it('round-trips headings and paragraphs', () => {
		const d = roundTrip('# One\n\n## Two\n\n### Three\n\nA paragraph.\n\nAnother one.\n');
		expect(d.childCount).toBe(5);
		expect(d.child(1).attrs.level).toBe(2);
	});

	it('reads {{name}} as a variable that takes marks, but not in code', () => {
		const d = roundTrip('Welcome to {{app.name}}, **{{ site.name }}** and `{{code}}`.\n'.replace('{{ site.name }}', '{{site.name}}'));
		const kids: PMNode[] = [];
		d.firstChild!.forEach((c) => kids.push(c));
		expect(kids[1].type.name).toBe('variable');
		expect(kids[1].attrs.name).toBe('app.name');
		expect(kids[3].type.name).toBe('variable');
		expect(kids[3].marks.map((m) => m.type.name)).toEqual(['strong']);
		expect(kids.filter((k) => k.type.name === 'variable')).toHaveLength(2);
		expect(fromMarkdown('{{ spaced }}').firstChild!.firstChild!.attrs.name).toBe('spaced');
	});

	it('reads deeper headings as level 3', () => {
		expect(fromMarkdown('#### Deep').firstChild!.attrs.level).toBe(3);
	});

	it('round-trips bold, italic, strikethrough, code, underline and links', () => {
		const d = roundTrip('Some **bold**, *italic*, ~~gone~~, `code`, <u>under</u> and a [link](https://example.com).\n');
		const names = (i: number) => d.firstChild!.child(i).marks.map((m) => m.type.name);
		expect(names(1)).toEqual(['strong']);
		expect(names(3)).toEqual(['em']);
		expect(names(5)).toEqual(['strikethrough']);
		expect(names(7)).toEqual(['code']);
		expect(names(9)).toEqual(['underline']);
		expect(d.firstChild!.child(11).marks[0].attrs.href).toBe('https://example.com');
	});

	it('keeps nested and overlapping marks', () => {
		survives(doc(p(schema.text('both', [marks.strong.create(), marks.em.create()]))));
		survives(doc(p(schema.text('bold ', [marks.strong.create()]), schema.text('and italic', [marks.strong.create(), marks.em.create()]), ' after')));
		survives(doc(p(schema.text('linked code', [marks.link.create({ href: 'https://a.b/c' }), marks.code.create()]))));
		survives(doc(p(schema.text('italic ', [marks.em.create()]), schema.text('bold', [marks.em.create(), marks.strong.create()]))));
	});

	it('moves spaces out of a bold run', () => {
		const d = doc(p('a', schema.text(' bold ', [marks.strong.create()]), 'b'));
		expect(toMarkdown(d)).toBe('a **bold** b\n');
	});

	it('escapes characters that would read as markdown', () => {
		survives(doc(p('2 * 3 * 4 and [not a link](x) and `ticks` and a\\b and ~~not~~ and <u>not</u> and _under_ snake_case')));
		survives(doc(p('# not a heading')));
		survives(doc(p('- not a list')));
		survives(doc(p('1. not a list either')));
		survives(doc(p('> not a quote')));
		survives(doc(p('---')));
		expect(toMarkdown(doc(p('snake_case_name')))).toBe('snake_case_name\n');
	});

	it('round-trips code spans holding backticks', () => {
		survives(doc(p(schema.text('a `tick`', [marks.code.create()]))));
	});

	it('round-trips hard breaks', () => {
		const d = roundTrip('One line\\\nthe next\n');
		expect(d.firstChild!.child(1).type.name).toBe('hard_break');
		survives(doc(nodes.heading.create({ level: 2 }, [schema.text('Two'), nodes.hard_break.create(), schema.text('lines')])));
		survives(doc(nodes.flat_list_item.create({ kind: 'bullet', depth: 0 }, [schema.text('row'), nodes.hard_break.create(), schema.text('- still the row')])));
	});

	it('reads two trailing spaces as a hard break', () => {
		expect(fromMarkdown('a  \nb').firstChild!.child(1).type.name).toBe('hard_break');
		expect(fromMarkdown('a\nb').firstChild!.textContent).toBe('a b');
	});

	it('round-trips bulleted, numbered and to-do lists, with indent', () => {
		const md = '- one\n  - nested\n    - deeper\n- two\n\n1. first\n2. second\n   1. sub\n3. third\n\n- [ ] open\n- [x] done\n  - [ ] sub task\n';
		const d = roundTrip(md);
		expect(d.toJSON()).toEqual(
			doc(
				row('bullet', 0, 'one'),
				row('bullet', 1, 'nested'),
				row('bullet', 2, 'deeper'),
				row('bullet', 0, 'two'),
				row('ordered', 0, 'first'),
				row('ordered', 0, 'second'),
				row('ordered', 1, 'sub'),
				row('ordered', 0, 'third'),
				row('todo', 0, 'open'),
				row('todo', 0, 'done', true),
				row('todo', 1, 'sub task'),
			).toJSON(),
		);
	});

	it('reads hand-written lists: * bullets, tabs and four-space indents', () => {
		const d = fromMarkdown('* a\n    * b\n\t\t* c\n* d');
		expect([...Array(d.childCount)].map((_, i) => d.child(i).attrs.depth)).toEqual([0, 1, 2, 0]);
	});

	it('keeps a list row going over a wrapped line', () => {
		expect(fromMarkdown('- one\n  two').firstChild!.textContent).toBe('one two');
	});

	it('round-trips code blocks, quotes and rules', () => {
		const d = roundTrip('```\nconst a = 1\n\nif (a) b()\n```\n\n> Quoted\n>\n> - with a list\n\n---\n\nAfter.\n');
		expect(d.child(0).type.name).toBe('code_block');
		expect(d.child(0).textContent).toBe('const a = 1\n\nif (a) b()');
		expect(d.child(1).type.name).toBe('blockquote');
		expect(d.child(1).childCount).toBe(2);
		expect(d.child(2).type.name).toBe('horizontal_rule');
	});

	it('fences code that holds a fence', () => {
		survives(doc(nodes.code_block.create(null, schema.text('```\nnot the end\n```'))));
	});

	it('reads ~~~ fences and drops the language', () => {
		expect(fromMarkdown('~~~ts\nlet x\n~~~').firstChild!.textContent).toBe('let x');
		expect(fromMarkdown('```js\nlet y\n```').firstChild!.textContent).toBe('let y');
	});

	it('keeps picture paths exactly', () => {
		const d = roundTrip('![The canvas](media/canvas-1.webp)\n\n![](https://example.com/a.png)\n');
		expect(d.child(0).type.name).toBe('image');
		expect(withoutIds(d.child(0).toJSON()).attrs).toEqual({ src: 'media/canvas-1.webp', alt: 'The canvas', width: null, caption: null, attributes: null, link: null });
		expect(d.child(1).attrs.alt).toBe('');
	});

	it('keeps pictures and clips saved as data addresses, but makes nothing of any other data address', () => {
		const png = 'data:image/png;base64,iVBORw0KGgo=';
		const d = roundTrip(`![shot](${png})\n\n![x](data:image/svg+xml;base64,PHN2Zz4=)\n\n![video](data:video/mp4;base64,AAAA)\n`);
		expect(d.content.content.map((n) => n.type.name)).toEqual(['image', 'image', 'video']);
		expect(d.child(0).attrs.src).toBe(png);
		expect(fromMarkdown('![x](data:text/html;base64,PGI+)').child(0).type.name).toBe('paragraph');
	});

	it('keeps a picture’s line as text when it can’t be one, and says so in development', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(fromMarkdown('![x](javascript:alert(1))').textContent).toBe('![x](javascript:alert(1))');
		expect(fromMarkdown('a ![x](javascript:alert(1)) b').textContent).toBe('a ![x](javascript:alert(1)) b');
		expect(fromMarkdown('![x](javascript:alert(1))').firstChild!.firstChild!.marks).toEqual([]);
		fromMarkdown('![shot](media/a.png) ![x](https://example.com/b.png)');
		expect(warn).toHaveBeenCalledTimes(3);
		warn.mockRestore();
	});

	it('round-trips clips and players as ![video](src)', () => {
		const d = roundTrip('![video](media/drag-a-photo.mp4)\n\n![video](https://www.youtube.com/watch?v=dQw4w9WgXcQ)\n');
		expect(d.child(0).type.name).toBe('video');
		expect(d.child(0).attrs.src).toBe('media/drag-a-photo.mp4');
		expect(d.child(1).type.name).toBe('embed');
	});

	it('round-trips looping clips as ![loop: what it shows](src)', () => {
		const d = roundTrip('![loop: Dragging the gap \\[left\\]](media/gap.mp4)\n\n![loop](media/b.webm)\n\n![loop](media/c.webp)\n');
		expect(d.child(0).type.name).toBe('video');
		expect(withoutIds(d.child(0).toJSON()).attrs).toEqual({ src: 'media/gap.mp4', loop: true, alt: 'Dragging the gap [left]', poster: null, width: null, height: null, title: null });
		expect(withoutIds(d.child(1).toJSON()).attrs).toEqual({ src: 'media/b.webm', loop: true, alt: '', poster: null, width: null, height: null, title: null });
		// A picture whose alt text is "loop" stays a picture.
		expect(d.child(2).type.name).toBe('image');
	});

	it('round-trips addresses with spaces or brackets', () => {
		survives(doc(nodes.image.create({ src: 'media/my shot (2).png', alt: 'a [b]' })));
		survives(doc(p(schema.text('wiki', [marks.link.create({ href: 'https://en.wikipedia.org/wiki/Grid_(graphic_design)' })]))));
	});

	it('keeps relative links and drops script ones', () => {
		expect(fromMarkdown('[Next](cells.md)').firstChild!.firstChild!.marks[0].attrs.href).toBe('cells.md');
		const bad = fromMarkdown('[click](javascript:alert(1))').firstChild!;
		expect(bad.textContent).toBe('click');
		expect(bad.firstChild!.marks).toEqual([]);
	});

	it('reads autolinks and __bold__ / _italic_', () => {
		const a = fromMarkdown('<https://example.com>').firstChild!.firstChild!;
		expect(a.marks[0].attrs.href).toBe('https://example.com');
		const d = fromMarkdown('__b__ _i_').firstChild!;
		expect(d.child(0).marks[0].type.name).toBe('strong');
		expect(d.child(2).marks[0].type.name).toBe('em');
	});

	it('reads an empty page as one empty paragraph, and writes it as nothing', () => {
		const d = fromMarkdown('');
		expect(d.childCount).toBe(1);
		expect(d.firstChild!.type.name).toBe('paragraph');
		expect(toMarkdown(d)).toBe('');
	});

	it('round-trips a whole Help-style article', () => {
		roundTrip(
			[
				'# Cells',
				'',
				'A **cell** holds one picture. Drag a photo onto it, or pick one from *Media*.',
				'',
				'![A grid of cells](media/cells-1.webp)',
				'',
				'## Moving cells',
				'',
				'1. Select a cell.',
				'2. Drag it to another slot.',
				'   - Hold Shift to swap.',
				'',
				'> Cells keep their crop when they move.',
				'',
				'See [Layouts](layouts.md) for more.',
				'',
			].join('\n'),
		);
	});
});

describe('screenshots to take', () => {
	it('round-trips a screenshot line, brackets and all', () => {
		const md = 'Before.\n\n::screenshot[The Border toggle [on\\] with a \\\\ path]\n\nAfter.\n'
		const d = fromMarkdown(md)
		expect(d.child(1).type.name).toBe('screenshot')
		expect(d.child(1).textContent).toBe('The Border toggle [on] with a \\ path')
		expect(toMarkdown(d)).toBe(md)
	})
	it('keeps an empty one', () => {
		expect(toMarkdown(fromMarkdown('::screenshot[]\n'))).toBe('::screenshot[]\n')
	})
})

describe('footnotes written mid-page', () => {
	it('read at the page’s end, where saving puts them', () => {
		const d = fromMarkdown('a[^1]\n\n[^1]: x\n\nb\n')
		expect(d.content.content.map((n) => n.type.name)).toEqual(['paragraph', 'paragraph', 'footnote'])
		expect(toMarkdown(d)).toBe('a[^1]\n\nb\n\n[^1]: x\n')
	})
})

describe('text the editor has no markup for', () => {
	it('is written as typed, and reads back the same', () => {
		for (const text of ['See [[Other Note]] and [[Another one]].', 'Press <kbd>Cmd</kbd>', 'mc<sup>2</sup>', 'Mail <me@example.com>', 'a<b and a < b', '<span style="color: #ff0000">x</span>', 'C:\\new', 'a <!-- b --> c']) {
			const md = toMarkdown(doc(p(text)))
			expect(md).toBe(text + '\n')
			expect(fromMarkdown(md).textContent).toBe(text)
		}
	})
	it('is escaped where it would read as markup', () => {
		for (const text of ['[[a]](b)', '<u>not underlined</u>', '<https://example.com>', 'line<br>break', '[x](y)', '[[*x*]]', '<span style="color: red">x</span>']) {
			const md = toMarkdown(doc(p(text)))
			expect(md).not.toBe(text + '\n')
			expect(fromMarkdown(md).textContent).toBe(text)
		}
	})
})
