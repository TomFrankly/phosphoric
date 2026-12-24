// writeMarkdownCached: only the blocks that changed are written again, and the text is
// always exactly writeMarkdown's, edit after edit.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { fromMarkdown, writeMarkdown, writeMarkdownCached } from '.';
import { docsSchema as schema } from '../testing/markdown-nodes';
import { schema as pageSchema } from '../presets/page';

const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures/block-test.md'), 'utf8');

describe('writeMarkdownCached', () => {
	it('writes the block test page as writeMarkdown does, twice over', () => {
		const doc = fromMarkdown(page, schema);
		expect(writeMarkdownCached(doc)).toBe(writeMarkdown(doc));
		expect(writeMarkdownCached(doc)).toBe(writeMarkdown(doc));
	});

	it('stays exact through edits: typing, a row added above a numbered list, a block removed', () => {
		let state = EditorState.create({ doc: fromMarkdown('# Title\n\nFirst para.\n\n1. one\n2. two\n3. three\n\n> quote\n\nLast.\n', pageSchema) });
		const check = () => expect(writeMarkdownCached(state.doc)).toBe(writeMarkdown(state.doc));
		check();
		// Type into the first paragraph.
		const para = state.doc.child(0).nodeSize + 1;
		state = state.apply(state.tr.insertText('More ', para));
		check();
		// A new first row in the numbered list: every row after it renumbers.
		let listAt = 0;
		state.doc.forEach((n, pos, i) => {
			if (!listAt && n.type.name === 'flat_list_item') listAt = pos;
			void i;
		});
		const first = state.doc.nodeAt(listAt)!;
		state = state.apply(state.tr.insert(listAt, first.type.create(first.attrs, pageSchema.text('zero'))));
		check();
		expect(writeMarkdownCached(state.doc)).toContain('4. three');
		// Remove the quote.
		let quote: { pos: number; node: Node } | null = null;
		state.doc.forEach((n, pos) => {
			if (n.type.name === 'blockquote') quote = { pos, node: n };
		});
		const q = quote as unknown as { pos: number; node: Node };
		state = state.apply(state.tr.delete(q.pos, q.pos + q.node.nodeSize));
		check();
	});

	it('writes an untouched block from the cache, and a list row (which reads its place) every time', () => {
		const doc = fromMarkdown('Para one.\n\nPara two.\n\n1. row\n', pageSchema);
		const cache = new WeakMap<Node, string>();
		writeMarkdown(doc, { cache });
		expect(cache.has(doc.child(0))).toBe(true);
		expect(cache.has(doc.child(2))).toBe(false);
		// The same block node in a new document: its Markdown comes from the cache.
		cache.set(doc.child(0), 'FROM CACHE');
		const next = doc.copy(doc.content.replaceChild(1, pageSchema.nodes.paragraph.create(null, pageSchema.text('Changed.'))));
		expect(writeMarkdown(next, { cache })).toBe('FROM CACHE\n\nChanged.\n\n1. row\n');
	});
});
