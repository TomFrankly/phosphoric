/**
 * Nested blocks in Markdown: any block can sit under the block above it, so its lines
 * are indented under that block's text (a list row's text, past its marker; any other block's
 * start, two spaces in), and reading takes a block as one deeper than the nearest block above it
 * with less indent. Lists alone still read and write as before (markdown.test.ts).
 */
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { fromMarkdown as read, writeMarkdown } from '.';
import { docsSchema as schema } from '../testing/markdown-nodes';

const fromMarkdown = (md: string) => read(md, schema);
/** Each block as `name:depth`. */
const shape = (d: PMNode) => {
	const out: string[] = [];
	d.forEach((n) => out.push(`${n.type.name === 'flat_list_item' ? n.attrs.kind : n.type.name}:${n.attrs.depth ?? '-'}`));
	return out;
};
/** Markdown that comes back exactly as it went in, and reads as the same document after. */
function roundTrip(md: string) {
	const d = fromMarkdown(md);
	expect(writeMarkdown(d)).toBe(md);
	expect(fromMarkdown(writeMarkdown(d)).eq(d)).toBe(true);
	return d;
}

describe('nested blocks in Markdown', () => {
	it('round-trips paragraphs nested under paragraphs, two spaces a level', () => {
		const d = roundTrip('Parent\n\n  Child\n\n    Grandchild\n\nBack out.\n');
		expect(shape(d)).toEqual(['paragraph:0', 'paragraph:1', 'paragraph:2', 'paragraph:0']);
		expect(d.child(2).textContent).toBe('Grandchild');
	});

	it('round-trips a paragraph under a list row, lined up with its text', () => {
		const d = roundTrip('- one\n\n  Under one.\n\n  - nested row\n- two\n');
		expect(shape(d)).toEqual(['bullet:0', 'paragraph:1', 'bullet:1', 'bullet:0']);
	});

	it('keeps a numbered list counting past a paragraph nested in it', () => {
		const d = roundTrip('1. first\n\n   A note on it.\n\n2. second\n');
		expect(shape(d)).toEqual(['ordered:0', 'paragraph:1', 'ordered:0']);
	});

	it('round-trips rows nested under a paragraph', () => {
		expect(shape(roundTrip('Intro\n\n  - a\n  - b\n'))).toEqual(['paragraph:0', 'bullet:1', 'bullet:1']);
	});

	it('round-trips a heading with a paragraph and a code block under it', () => {
		const d = roundTrip('# Title\n\n  Under the title.\n\n  ```ts\n  let a = 1\n\n  a++\n  ```\n');
		expect(shape(d)).toEqual(['heading:0', 'paragraph:1', 'code_block:1']);
		expect(d.child(2).textContent).toBe('let a = 1\n\na++');
	});

	it('round-trips a quote nested under a block, its lines as they were', () => {
		const d = roundTrip('Text\n\n  > quoted\n  >\n  > - a row in it\n');
		expect(shape(d)).toEqual(['paragraph:0', 'blockquote:1']);
		expect(d.child(1).child(1).attrs.depth).toBe(0);
	});

	it('round-trips a picture and a page block nested under a row', () => {
		const d = roundTrip('- a\n\n  ![A shot](media/a.png)\n\n  [Child page](page:p1)\n');
		expect(shape(d)).toEqual(['bullet:0', 'image:1', 'page:1']);
	});

	it('reads a paragraph indented under a numbered row as nested under it (CommonMark’s list item paragraph)', () => {
		expect(shape(fromMarkdown('1. Step\n\n   How to do it.\n\nAfter.'))).toEqual(['ordered:0', 'paragraph:1', 'paragraph:0']);
	});

	it('reads an indent deeper than one level as one level', () => {
		expect(shape(fromMarkdown('a\n\n   b\n\n  c'))).toEqual(['paragraph:0', 'paragraph:1', 'paragraph:1']);
	});
});
