// What a person made in the editor, written as Markdown and read again: the words, the marks and
// the kind of block must come back. Each case is a page someone can make with the keyboard.
import { describe, expect, it } from 'vitest';
import { fromMarkdown, writeMarkdown } from '../markdown';
import { docJSON, readDoc } from '../model/read';
import { pageSchemaWith } from '../presets/page';
import { without } from '../testing/arbitrary';

const schema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true });
type J = Record<string, unknown>;
const t = (text: string, ...marks: string[]): J => ({ type: 'text', text, ...(marks.length && { marks: marks.map((type) => ({ type, ...(type === 'highlight' && { attrs: { color: 'yellow' } }) })) }) });
const p = (...content: J[]): J => ({ type: 'paragraph', content });
const li = (kind: string, ...content: J[]): J => ({ type: 'flat_list_item', attrs: { kind, checked: false }, content });
const h = (level: number, ...content: J[]): J => ({ type: 'heading', attrs: { level }, content });
const code = (text: string): J => ({ type: 'code_block', content: [t(text)] });
const cell = (...content: J[]): J => ({ type: 'table_row', content: [{ type: 'table_cell', content }] });
const table = (...rows: J[]): J => ({ type: 'table', content: rows });
const toggle = (summary: J[], ...content: J[]): J => ({ type: 'toggle', content: [{ type: 'toggle_summary', content: summary }, ...content] });
const image = (attrs: J): J => ({ type: 'image', attrs: { src: 'a.png', ...attrs } });
const br: J = { type: 'hard_break' };

/** The page comes back from its Markdown, but for what Markdown isn't meant to hold (ids, a callout's icon). */
function same(...content: J[]) {
	const page = readDoc(schema, { type: 'doc', content }).doc;
	const file = writeMarkdown(page);
	const again = readDoc(schema, fromMarkdown(file, schema).toJSON()).doc;
	const clean = (d: typeof page) => without(docJSON(d), ['id', 'gap', 'width', 'attributes', 'icon', 'marker']);
	expect(clean(again), file).toEqual(clean(page));
}

describe('code', () => {
	for (const indent of [' ', '  ', '   '])
		it(`with a fence ${indent.length} spaces in`, () => same(p(t('before')), code(`Run this:\n${indent}\`\`\`\n${indent}npm i\n${indent}\`\`\`\ndone`), p(t('after'))));
	it('with a fence at the line’s start', () => same(code('```\nx\n```'), p(t('after'))));
	it('with tildes', () => same(code('~~~\nx\n~~~'), p(t('after'))));
	it('ending with an empty line', () => same(code('a\n'), p(t('after'))));
	it('starting with an empty line', () => same(code('\na')));
	it('of only empty lines', () => same(code('\n\n')));
	it('with trailing spaces and tabs', () => same(code('a  \n\tb\t')));
	it('in a toggle, with </details>', () => same(toggle([t('T')], code('</details>'), p(t('in'))), p(t('out'))));
	it('in a toggle, with a fence two spaces in', () => same(toggle([t('T')], code('  ```\nx'), p(t('in'))), p(t('out'))));
	it('in a list row', () => same(li('bullet', t('a')), { ...code('x\n  y'), attrs: { depth: 1 } }, li('bullet', t('b'))));
});

describe('marks that touch', () => {
	it('italic then bold', () => same(p(t('one', 'em'), t('two', 'strong'))));
	it('bold then italic', () => same(p(t('one', 'strong'), t('two', 'em'))));
	it('bold then bold italic', () => same(p(t('one', 'strong'), t('two', 'strong', 'em'))));
	it('bold italic then italic', () => same(p(t('one', 'strong', 'em'), t('two', 'em'))));
	it('italic, bold italic, italic', () => same(p(t('one ', 'em'), t('two', 'strong', 'em'), t(' three', 'em'))));
	it('bold inside a word', () => same(p(t('un'), t('believ', 'strong'), t('able'))));
	it('bold ending in a period, then a word', () => same(p(t('Note.', 'strong'), t('then'))));
	it('bold starting with a quote mark, in a word', () => same(p(t('a'), t('"b"', 'strong'), t('c'))));
	it('code then bold', () => same(p(t('a', 'code'), t('b', 'strong'))));
	it('struck then highlighted', () => same(p(t('a', 'strikethrough'), t('b', 'highlight'))));
	it('highlighted text ending in =', () => same(p(t('x =', 'highlight'), t(' 1'))));
	it('an equals sign before highlighted text', () => same(p(t('a ='), t('hi', 'highlight'))));
	it('highlighted text starting with =', () => same(p(t('=x', 'highlight'))));
	it('struck text ending in ~', () => same(p(t('x~', 'strikethrough'))));
	it('a bold star', () => same(p(t('*', 'strong'))));
	it('a bold italic star', () => same(p(t('*', 'strong', 'em'))));
	it('code of one backtick', () => same(p(t('`', 'code'))));
	it('code with spaces at both ends', () => same(p(t(' a ', 'code'))));
	it('code of one space', () => same(p(t('a'), t(' ', 'code'), t('b'))));
	it('code across a break', () => same(p(t('a', 'code'), br, t('b', 'code'))));
	it('a backtick, a break, then code of backticks', () => same(p(t('`'), br, t('``', 'code'))));
	it('Japanese, bold next to plain', () => same(p(t('これは'), t('「太字」', 'strong'), t('です'))));
});

describe('line breaks', () => {
	it('alone in a paragraph', () => same(p(br), p(t('b'))));
	it('at a paragraph’s end', () => same(p(t('a'), br), p(t('b'))));
	it('at a paragraph’s start', () => same(p(br, t('a'))));
	it('twice in a row', () => same(p(t('a'), br, br, t('b'))));
	it('before something that reads as a list, a heading, a quote or a fence', () => {
		for (const x of ['- a', '# a', '> a', '```', '1. a', '---', '| a |', '::x', ':::', '[^1]: a', '<details>', '</details>', '===', '+ a']) same(p(t('one'), br, t(x)), p(t('after')));
	});
	it('in a list row', () => same(li('bullet', t('a'), br, t('b')), li('bullet', t('c'))));
	it('in a heading', () => same(h(2, t('a'), br, t('b'))));
	it('in a table cell', () => same(table(cell(p(t('a'), br, t('b'))))));
	it('in a toggle’s title', () => same(toggle([t('a'), br, t('b')], p(t('c')))));
	it('at a list row’s end', () => same(li('bullet', t('a'), br), li('bullet', t('c'))));
});

describe('text that looks like Markdown', () => {
	for (const x of ['- a', '* a', '+ a', '1. a', '1) a', '# a', '#', '> a', '---', '***', '___', '- - -', '```', '~~~', '| a | b |', '::x', ':::', '::::columns', '[^1]: a', '[a](b)', '![a](b)', '<details>', '</details>', '<summary>x</summary>', '<u>x</u>', '<!-- a -->', '&amp;', '&nbsp;', '\\', '\\*', 'a\\', '==a==', '~~a~~', '*a*', '**a**', '_a_', '`a`', '[x] a', '[ ] a', '[@a](mention:x)', '[a](page:x)', '$a$', 'a <br> b', '===', '| --- |', '{#id}', 'a {#id}', '<https://e.com>', '[!NOTE]'])
		it(x, () => {
			same(p(t(x)));
			same(p(t('before')), p(t(x)), p(t('after')));
			same(li('bullet', t(x)));
			same(li('todo', t(x)));
			same(h(1, t(x)));
			same({ type: 'blockquote', content: [p(t(x))] });
			same(toggle([t(x)], p(t(x))), p(t('after')));
			same(table(cell(p(t(x)))));
			same(p({ type: 'text', text: x, marks: [{ type: 'link', attrs: { href: 'https://e.com', attributes: null } }] }));
		});
});

describe('spaces', () => {
	it('a no-break space before a list row’s text', () => same(li('bullet', t('\u00a0a'))));
	it('a no-break space before a task’s text', () => same(li('todo', t('\u00a0a'))));
	it('a no-break space before a heading’s text', () => same(h(2, t('\u00a0a'))));
	it('two in a row', () => same(p(t('a  b'))));
	it('a tab', () => same(p(t('a\tb'))));
	it('a toggle with a title of one space', () => same(toggle([t(' ')], p(t('in'))), p(t('out'))));
});

describe('a line separator (U+2028, as other apps paste one)', () => {
	for (const [name, block] of Object.entries({ row: li('bullet', t('a\u2028b')), task: li('todo', t('a\u2028b')), heading: h(2, t('a\u2028b')), paragraph: p(t('a\u2028b')), 'toggle’s title': toggle([t('a\u2028b')], p(t('c'))) })) it(`in a ${name}`, () => same(block));
});

it('a footnote’s number, then a parenthesis', () => same(p(t('a'), { type: 'footnote_ref', attrs: { label: '1' } }, t('(see below)'))));

describe('blocks', () => {
	it('a row that skips a level', () => same(li('bullet', t('a')), { ...li('bullet', t('b')), attrs: { kind: 'bullet', depth: 1 } }, { ...li('ordered', t('c')), attrs: { kind: 'ordered', depth: 2 } }));
	it('a paragraph under a row', () => same(li('bullet', t('a')), { ...p(t('b')), attrs: { depth: 1 } }, li('bullet', t('c'))));
	it('a paragraph nested under a paragraph', () => same(p(t('a')), { ...p(t('b')), attrs: { depth: 1 } }, { ...p(t('c')), attrs: { depth: 2 } }));
	it('a table under a row', () => same(li('bullet', t('a')), { ...table(cell(p(t('b')))), attrs: { depth: 1 } }));
	it('two lists of different kinds', () => same(li('bullet', t('a')), li('ordered', t('b')), li('todo', t('c'))));
	it('two quotes in a row', () => same({ type: 'blockquote', content: [p(t('a'))] }, { type: 'blockquote', content: [p(t('b'))] }));
	it('a quote and then a callout', () => same({ type: 'blockquote', content: [p(t('a'))] }, { type: 'callout', attrs: { kind: 'tip' }, content: [p(t('b'))] }));
	it('two tables in a row', () => same(table(cell(p(t('a')))), table(cell(p(t('b'))))));
	it('a plain callout', () => same({ type: 'callout', attrs: { kind: null }, content: [p(t('a'))] }));
	it('a toggle in a toggle', () => same(toggle([t('a')], toggle([t('b')], p(t('c'))), p(t('d'))), p(t('e'))));
	it('a toggle in a quote', () => same({ type: 'blockquote', content: [toggle([t('a')], p(t('b'))), p(t('c'))] }));
	it('columns holding a toggle and code', () => same({ type: 'column_list', content: [{ type: 'column', content: [toggle([t('a')], p(t('b')))] }, { type: 'column', content: [code(':::\nx')] }] }, p(t('after'))));
	it('three colons typed in a toggle in a column', () => same({ type: 'column_list', content: [{ type: 'column', content: [toggle([t('a')], p(t(':::')))] }, { type: 'column', content: [p(t('b'))] }] }));
	it('three colons typed after a line break in a column', () => same({ type: 'column_list', content: [{ type: 'column', content: [p(t('a'), br, t(':::'))] }, { type: 'column', content: [p(t('b'))] }] }));
	it('a table cell of two paragraphs keeps both lines', () => {
		const file = writeMarkdown(readDoc(schema, { type: 'doc', content: [table(cell(p(t('a')), p(t('b'))))] }).doc);
		expect(file).toContain('a<br>b');
	});
	it('a divider under a paragraph', () => same(p(t('a')), { type: 'horizontal_rule' }, p(t('b'))));
});

describe('pictures', () => {
	it('alt text of two lines', () => same(p(t('a')), image({ alt: 'one\ntwo' }), p(t('b'))));
	it('a caption of two lines', () => same(p(t('a')), image({ caption: 'one\n\ntwo' }), p(t('b'))));
	it('a caption with quotes and a backslash', () => same(image({ caption: 'say "hi" \\ ok' })));
	it('alt text with brackets', () => same(image({ alt: 'a ] [ b' })));
	it('an address with spaces and parentheses', () => same(image({ src: 'my shot (1).png' })));
	it('an address with an angle bracket', () => same(image({ src: 'a<b>.png' })));
	it('a picture that links', () => same(image({ link: 'https://e.com/a_(b)' })));
	it('a picture that links and has a caption and a width', () => same(image({ link: 'https://e.com', caption: 'c', alt: 'x', width: 40 })));
});
