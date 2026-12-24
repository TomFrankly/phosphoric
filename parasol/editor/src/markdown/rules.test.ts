// @vitest-environment node
/**
 * Markdown built from the extensions' rules: the page preset's format round-trips byte for byte,
 * a host adds a directive with an extension of its own, and what no extension reads stays text.
 * Runs in Node, as a static site build would.
 */
import { describe, expect, it } from 'vitest';
import { withoutIds } from '../testing/editor';
import type { Extension } from '../core/extension';
import { buildSchema } from '../core/schema';
import { pageExtensions, schema } from '../presets/page';
import { fromMarkdown, markdownToNodes, toMarkdown, writeMarkdown } from '.';

/** Markdown that comes back exactly as it went in over `s`. */
function roundTrip(md: string, s = schema) {
	const d = fromMarkdown(md, s);
	expect(writeMarkdown(d)).toBe(md);
	expect(fromMarkdown(writeMarkdown(d), s).eq(d)).toBe(true);
	return d;
}

describe('the page preset’s Markdown', () => {
	it('round-trips every block the page has', () => {
		const d = roundTrip(
			[
				'# Title',
				'',
				'Some **bold**, *italic*, ~~gone~~, `code`, <u>under</u>, a [link](https://example.com) and [@Ada](mention:person-1).',
				'',
				'- one',
				'  - nested',
				'',
				'1. first',
				'2. second',
				'',
				'- [x] done',
				'- [ ] open',
				'',
				'> Quoted',
				'',
				'```ts',
				'let a = 1',
				'```',
				'',
				'---',
				'',
				'![A picture](media/a.webp)',
				'',
				'![loop: Dragging a cell](media/drag.mp4)',
				'',
				'![video](media/clip.mp4)',
				'',
				'![video](https://www.youtube.com/watch?v=dQw4w9WgXcQ)',
				'',
			].join('\n'),
		);
		const names: string[] = [];
		d.forEach((n) => names.push(n.type.name));
		expect(names).toEqual(['heading', 'paragraph', ...Array(6).fill('flat_list_item'), 'blockquote', 'code_block', 'horizontal_rule', 'image', 'video', 'video', 'embed']);
		expect(d.child(9).attrs.language).toBe('ts');
		expect(withoutIds(d.child(12).toJSON()).attrs).toEqual({ src: 'media/drag.mp4', loop: true, alt: 'Dragging a cell', poster: null, width: null, height: null, title: null });
		const inline: string[] = [];
		d.child(1).forEach((n) => inline.push(n.type.name));
		expect(inline.at(-2)).toBe('mention');
		expect(d.child(1).child(inline.length - 2).attrs).toMatchObject({ id: 'person-1', label: 'Ada' });
	});

	it('writes a copy without the new line a file ends with', () => {
		const d = fromMarkdown('# A\n\nB\n', schema);
		expect(toMarkdown(d)).toBe('# A\n\nB');
		expect(markdownToNodes('', schema)).toBeNull();
	});
});

describe('a host’s own Markdown', () => {
	/** A docs host's `::answer[id]` directive: a node and its rules, nothing else. */
	const answer: Extension = {
		name: 'answer',
		nodes: { answer: { group: 'block', atom: true, attrs: { id: { default: '' } }, toDOM: () => ['div'] } },
		markdown: {
			blocks: [
				{
					name: 'answer',
					priority: 90,
					starts: (lines, at) => /^::answer\[[\w-]+\]\s*$/.test(lines[at]),
					parse: (lines, at, md) => ({ node: md.schema.nodes.answer.create({ id: /\[([\w-]+)\]/.exec(lines[at])![1] }), lines: 1 }),
				},
			],
			write: { answer: (node) => `::answer[${node.attrs.id}]` },
		},
	};
	const docs = buildSchema([...pageExtensions, answer]);

	it('reads and writes it, and it ends the paragraph above it', () => {
		const d = roundTrip('Before.\n\n::answer[canvas-size]\n\nAfter.\n', docs);
		expect(d.child(1).type.name).toBe('answer');
		expect(d.child(1).attrs.id).toBe('canvas-size');
		const tight = fromMarkdown('Before.\n::answer[x]', docs);
		expect(tight.childCount).toBe(2);
	});

	it('keeps a paragraph line that looks like it text', () => {
		const p = docs.nodes.paragraph.create(null, docs.text('::answer[x]'));
		const d = docs.nodes.doc.create(null, [p]);
		expect(fromMarkdown(writeMarkdown(d), docs).eq(d)).toBe(true);
	});

	it('is the page’s Markdown without it', () => {
		expect(fromMarkdown('::answer[x]\n', schema).firstChild!.type.name).toBe('paragraph');
	});

	it('a later writer for a node gets the earlier one, for the nodes it leaves to it', () => {
		// An app writing only some pictures its own way (a wiki embed kept as `wiki:Name`).
		const wiki: Extension = {
			name: 'wiki-pictures',
			markdown: { write: { image: (node, md, before) => (String(node.attrs.src).startsWith('wiki:') ? `![[${String(node.attrs.src).slice(5)}]]` : before!(node, md)) } },
		};
		const s = buildSchema([...pageExtensions, wiki]);
		const d = s.nodes.doc.create(null, [s.nodes.image.create({ src: 'wiki:Cat.png' }), s.nodes.image.create({ src: 'media/dog.png', alt: 'A dog', caption: 'Rex' })]);
		expect(writeMarkdown(d)).toBe('![[Cat.png]]\n\n![A dog](media/dog.png "Rex")\n');
	});

	it('leaves what no extension reads as text', () => {
		const plain = buildSchema(pageExtensions.filter((e) => e.name !== 'marks' && e.name !== 'heading'));
		const d = fromMarkdown('# **not bold**\n', plain);
		expect(d.firstChild!.type.name).toBe('paragraph');
		expect(d.firstChild!.textContent).toBe('# **not bold**');
	});
});
