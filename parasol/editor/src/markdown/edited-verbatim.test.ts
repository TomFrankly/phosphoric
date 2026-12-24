/**
 * Raw HTML and `$$` math are paragraphs kept as written. One that's edited until it no longer reads
 * as that must still work in another app, and must never make a tag of text that was escaped.
 */
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import { fromMarkdown, writeMarkdown } from '.';
import { docsSchema as schema } from '../testing/markdown-nodes';

describe.each(['space', 'paragraph'] as const)('line breaks read as %s', (lineBreaks) => {
	const read = (md: string) => fromMarkdown(md, schema, { lineBreaks });
	const write = (doc: PMNode) => writeMarkdown(doc, { lineBreaks });
	/** The page of `md` with `text` typed at its start or its end. */
	const typed = (md: string, side: 'start' | 'end', text: string) => {
		const doc = read(md);
		return new Transform(doc).insert(side === 'start' ? 1 : doc.content.size - 1, schema.text(text)).doc;
	};

	it.each(['$$\nE=mc^2\n$$', '$$\na_1 * b_1 \\\\\n\\frac{a}{b}\\,[x]\n$$'])('a character typed after the closing $$ of %j leaves the formula as it is, and a second save too', (md) => {
		const out = write(typed(md, 'end', 'Q'));
		expect(out).toBe(`${md}Q\n`);
		expect(write(read(out))).toBe(out);
	});

	// Only where a new line alone reads back as a line break (below: what the default does instead).
	it.runIf(lineBreaks === 'paragraph')('words typed before a formula leave it on its own lines', () => {
		const out = write(typed('$$\nE=mc^2\n$$', 'start', 'So '));
		expect(out).toBe('So $$\nE=mc^2\n$$\n');
		expect(write(read(out)).split(/\s+/)).toEqual(out.split(/\s+/));
	});

	it('a formula that would lose a backslash or a star read as text is escaped, so it comes back whole', () => {
		const doc = typed('$$\na\\,b * c\n$$', 'start', 'So ');
		expect(read(write(doc)).textContent).toBe(doc.textContent);
	});

	it('formatting after a formula still reads as formatting', () => {
		let strong = false;
		read('$$\nx\n$$ **bold**').descendants((node) => void (strong ||= node.marks.some((m) => m.type.name === 'strong')));
		expect(strong).toBe(true);
	});

	it.runIf(lineBreaks === 'paragraph')('words typed before raw HTML leave its lines and its closing tag', () => {
		expect(write(typed('<div>\n<b>x</b>\n</div>', 'start', 'Q'))).toBe('Q<div>\n<b>x</b>\n</div>\n');
	});

	it.runIf(lineBreaks === 'paragraph')('a tag that opens a line is escaped once the paragraph isn’t HTML, and so is its closing tag', () => {
		expect(write(typed('<div>\n<script>x()\n</script>\n</div>', 'start', 'Q'))).toBe('Q<div>\n\\<script>x()\n\\</script>\n</div>\n');
	});

	it.each(['<div>\n<b>x</b>\n</div>', '<pre>\na\n  b\n</pre>', '$$\nE=mc^2\n$$'])('%j edited at its start still has its lines after a reload', (md) => {
		const doc = typed(md, 'start', 'Q');
		const lines = (page: PMNode) => page.textBetween(0, page.content.size, '\n', '\n').split('\n').map((line) => line.trim());
		expect(lines(read(write(doc)))).toEqual(lines(doc));
	});

	it('a line that needs an escape after a closing tag comes back as it was', () => {
		const doc = typed('<div>\n</div>\na * b', 'start', 'Q');
		expect(read(write(doc)).textContent).toBe(doc.textContent);
	});

	it('HTML between a formula’s lines isn’t written as HTML once there are words after it', () => {
		expect(write(typed('$$\n<script>x()</script>\n$$', 'end', 'Q'))).toContain('\\<script>');
	});

	it('a list row’s escaped tag stays escaped when the row becomes a paragraph', () => {
		const row = read('- a\n  \\<script>x()\\</script>').firstChild!;
		const content = row.isTextblock ? row.content : row.firstChild!.content;
		const doc = schema.topNodeType.create(null, schema.nodes.paragraph.create(null, content));
		expect(write(doc)).not.toMatch(/^<script/m);
	});
});
