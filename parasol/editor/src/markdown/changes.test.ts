// What a save would change in a file, told before it does.
import { describe, expect, it } from 'vitest';
import { fromMarkdown, markdownChanges, markdownFormat, writeMarkdown, writeMarkdownCached } from './index';
import { pageSchemaWith } from '../presets/page';

const schema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true });

describe('markdownChanges', () => {
	it('is empty for a file a save writes as it is', async () => {
		expect(await markdownChanges('# A\r\n\r\nb **c**\r\n', schema)).toEqual({ changes: [], lost: [] });
	});
	it('lists the lines written another way, with nothing lost', async () => {
		expect(await markdownChanges('a\n\n* one\n* two\n\nb\n\n__c__\n', schema)).toEqual({
			changes: [
				{ line: 3, before: ['* one', '* two'], after: ['- one', '- two'] },
				{ line: 8, before: ['__c__'], after: ['**c**'] },
			],
			lost: [],
		});
	});
	it('names the words a save would lose', async () => {
		// A script's address is never kept.
		const { changes, lost } = await markdownChanges('a\n\n[b](javascript:hidden)\n\nc\n', schema);
		expect(changes).toEqual([{ line: 3, before: ['[b](javascript:hidden)'], after: ['b'] }]);
		expect(lost).toEqual(['javascript', 'hidden']);
	});
	it('finds each change in a long file', async () => {
		const lines = Array.from({ length: 400 }, (_, k) => (k % 50 === 7 ? `*  row ${k}` : `line ${k}`));
		const { changes } = await markdownChanges(lines.join('\n\n') + '\n', schema);
		expect(changes.map((c) => c.line)).toEqual([7, 57, 107, 157, 207, 257, 307, 357].map((k) => k * 2 + 1));
	});
});

describe('a file’s line endings, byte order mark and last new lines', () => {
	it.each(['a\r\n\r\nb\r\n', '\ufeff# a\n', 'a', 'a\n\n\n', '', '\ufeffa\r\nb'])('%j comes back with its format', (file) => {
		const doc = fromMarkdown(file, schema, { lineBreaks: 'paragraph' });
		const format = markdownFormat(file);
		expect(writeMarkdown(doc, { lineBreaks: 'paragraph', format })).toBe(file);
		expect(writeMarkdownCached(doc, { lineBreaks: 'paragraph', format })).toBe(file);
	});
});

describe('a link by reference', () => {
	const file = 'See [the docs][Docs] and [docs][].\n\n[docs]: https://e.com/a "T"\n';
	it('is written with its address once its line is gone, or its address changes', () => {
		const page = fromMarkdown(file, schema);
		expect(writeMarkdownCached(page)).toBe(file.replace('[docs][]', '[docs][docs]'));
		const alone = page.type.create(null, [page.firstChild!]);
		expect(writeMarkdownCached(alone)).toBe('See [the docs](https://e.com/a "T") and [docs](https://e.com/a "T").\n');
	});
});
