// What a Markdown file says that a page shows no different: how deep a heading is past level 3, what
// follows a fence's language, the number a list starts from, a column's other attributes. Each is
// kept in the block and written back, and leaves it when the block becomes something else.
import { describe, expect, it } from 'vitest';
import { fromMarkdown, writeMarkdown } from './index';
import { pageSchemaWith } from '../presets/page';
import { docJSON } from '../index';
import { listOrdinals } from '../model/flat';
import { doc, editorWith, expectDoc, numbered, p, type as typeText } from '../testing';

const schema = pageSchemaWith({ directives: true });
const read = (md: string) => fromMarkdown(md, schema);
const again = (md: string) => writeMarkdown(read(md));

describe('a heading deeper than 3', () => {
	it('is a Heading 3 and is written as deep as it was', () => {
		const h = read('##### Five').firstChild!;
		expect(h.attrs).toMatchObject({ level: 3, written: 5 });
		expect(again('##### Five')).toBe('##### Five\n');
	});
	it('is written by its level once that changes', () => {
		const h = read('##### Five').firstChild!;
		const page = schema.topNodeType.create(null, h.type.create({ ...h.attrs, level: 2 }, h.content));
		expect(writeMarkdown(page)).toBe('## Five\n');
	});
	it('adds nothing to the page JSON of a heading that isn’t one', () => {
		expect(JSON.stringify(docJSON(read('### Three\n\n5 text')))).not.toMatch(/written|start|info/);
	});
});

describe('a code fence', () => {
	it.each(['```js title="a.js" {1,3}\nx\n```\n', '```text wrap\nx\n```\n', '~~~js a`b\nx\n~~~\n'])('keeps %j', (file) => expect(again(file)).toBe(file));
	it('is longer than an indented fence in its code', () => {
		const page = schema.topNodeType.create(null, schema.nodes.code_block.create(null, schema.text('a\n  ```\nb')));
		expect(read(writeMarkdown(page)).toJSON()).toEqual(read(writeMarkdown(read(writeMarkdown(page)))).toJSON());
		expect(read(writeMarkdown(page)).textContent).toBe('a\n  ```\nb');
	});
});

describe('a numbered list’s first number', () => {
	const starts = (md: string) => {
		const out: unknown[] = [];
		read(md).forEach((n) => out.push(n.attrs.start));
		return out;
	};
	it('is kept on its first row only', () => {
		expect(starts('5. a\n6. b\n9. c')).toEqual([5, null, null]);
		expect(starts('1. a\n1. b')).toEqual([null, null]);
	});
	it.each(['5. a\n6. b\n   3. c\n   4. d\n7. e\n', '0. a\n1. b\n', '3. a\n\ntext\n\n4. b\n'])('writes %j back', (file) => expect(again(file)).toBe(file));
	it('counts on from it', () => {
		const row = (start?: number, depth = 0) => ({ depth, list: true, kind: 'ordered' as const, ...(start && { start }) });
		expect(listOrdinals([row(5), row(9), row(3, 1)] as never).map((o) => o.ordinal)).toEqual(['5', '6', 'c']);
	});
	it('is the number typed, as in Notion', () => {
		const editor = editorWith(doc(p('<>')));
		typeText(editor, '12. ');
		expect(editor.state.doc.firstChild!.attrs).toMatchObject({ kind: 'ordered', start: 12 });
		const first = editorWith(doc(p('<>')));
		typeText(first, '1. ');
		expectDoc(first, doc(numbered('')));
	});
	it('is unused once the row isn’t numbered', () => {
		const row = read('5. a').firstChild!;
		expect(writeMarkdown(schema.topNodeType.create(null, row.type.create({ ...row.attrs, kind: 'bullet' }, row.content)))).toBe('- a\n');
	});
});

describe('a column’s other attributes', () => {
	it('stay with it, beside the width it has now', () => {
		const file = '::::columns\n:::column{.note width=0.67}\na\n:::\n\n:::column{width=0.33}\nb\n:::\n::::\n';
		const once = again(file);
		expect(once).toContain(':::column{.note width=');
		expect(again(once)).toBe(once);
	});
});
