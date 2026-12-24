import { describe, expect, it } from 'vitest';
import { fromMarkdown, writeMarkdown } from '../markdown';
import { docJSON, readDoc } from '../model/read';
import { pageSchemaWith } from '../presets/page';
import { inked, NotAPage, pageOf, randomPage, said, savedJSON, search, without } from '../testing/arbitrary';

const schema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true });
const RUNS = Number(process.env.LOSS_RUNS ?? 300);
const FROM = Number(process.env.LOSS_FROM ?? 1);
const STOP = Number(process.env.LOSS_STOP ?? 1);
const opts = { from: FROM, stopAfter: STOP };

describe('saved JSON', () => {
	it('opening and saving a page, twice, gives the same JSON', () => {
		const bad = search(RUNS, (r) => randomPage(r), (j) => {
			const once = savedJSON(pageOf(schema, j));
			const twice = docJSON(readDoc(schema, JSON.parse(JSON.stringify(once))).doc);
			return JSON.stringify(once) === JSON.stringify(twice) ? null : 'changed';
		}, opts);
		expect(said(bad)).toBe('');
	});
	it('opening keeps every word', () => {
		const text = (j: unknown): string => (Array.isArray(j) ? j.map(text).join('') : j && typeof j === 'object' ? ((j as { text?: string }).text ?? '') + text((j as { content?: unknown }).content) : '');
		const bad = search(RUNS, (r) => randomPage(r), (j) => (text(j) === text(docJSON(pageOf(schema, j))) ? null : 'text changed'), opts);
		expect(said(bad)).toBe('');
	});
});

/**
 * The page, unless it holds something with a test of its own (loss-markdown-write.test.ts): a block
 * whose text starts or ends with a space, or marked text that does, an equals sign by a highlight's, a line separator, backticks in inline code, or a
 * footnote's number before a parenthesis.
 */
function tidy(j: Parameters<typeof pageOf>[1]) {
	const doc = pageOf(schema, j);
	doc.descendants((n) => {
		if (n.isTextblock && !n.type.spec.code && (!n.content.size || /^\s|\s$|\n\s|===|\u2028/u.test(n.textBetween(0, n.content.size, '', (l) => (l.type.name === 'hard_break' ? '\n' : '.'))))) throw new NotAPage();
		if (n.isTextblock && (n.lastChild?.type.name === 'hard_break' || n.textContent.startsWith(':::'))) throw new NotAPage();
		if (n.isTextblock && n.content.content.some((c, i) => c.type.name === 'footnote_ref' && n.maybeChild(i + 1)?.text?.startsWith('('))) throw new NotAPage();
		if (n.isText && /`/.test(n.text!) && n.marks.some((m) => m.type.name === 'code')) throw new NotAPage();
		if (n.isText && n.marks.length && /^\s|\s$/u.test(n.text!)) throw new NotAPage();
	});
	return doc;
}

/** A list's own numbers are left out: they're counted, not written by the person. */
const numbers = (md: string) => md.replace(/^([> \t]*)\d+\. /gm, '$11. ').replace(/\n+/g, '\n');

describe('Markdown', () => {
	const words = (j: Parameters<typeof pageOf>[1]) => {
		const a = tidy(j);
		const md = writeMarkdown(a);
		const b = fromMarkdown(md, schema);
		return inked(a) === inked(b) ? null : `wrote ${JSON.stringify(md)}\n  was ${inked(a)}\n  now ${inked(b)}`;
	};
	it('every word comes back, in order', () => {
		expect(said(search(RUNS, (r) => randomPage(r, { tame: true }), words, opts))).toBe('');
	});
	it('writing what was read gives the same file', () => {
		const bad = search(RUNS, (r) => randomPage(r, { tame: true }), (j) => {
			const md = writeMarkdown(tidy(j));
			const again = writeMarkdown(fromMarkdown(md, schema));
			return numbers(md) === numbers(again) ? null : `\n${md}\n--- then\n${again}`;
		}, opts);
		expect(said(bad)).toBe('');
	});
	it('every block and mark comes back', () => {
		// Markdown never holds ids or a block's color, and a callout made here gets its type's name and icon when read.
		const drop = ['id', 'color', 'gap', 'icon', 'marker', 'width', 'wrap', 'lineNumbers', 'size', 'colwidth', 'attributes', 'checked', 'depth', 'align', 'height', 'poster', 'title', 'alt', 'default'];
		const shape = (d: Parameters<typeof docJSON>[0]) => JSON.stringify(without(docJSON(d), drop));
		const bad = search(RUNS, (r) => randomPage(r, { tame: true, without: ['table', 'inline_image'] }), (j) => {
			const a = tidy(j);
			const b = readDoc(schema, fromMarkdown(writeMarkdown(a), schema).toJSON()).doc;
			return shape(a) === shape(b) ? null : `\n${writeMarkdown(a)}\n was ${shape(a)}\n now ${shape(b)}`;
		}, opts);
		expect(said(bad)).toBe('');
	});
});
