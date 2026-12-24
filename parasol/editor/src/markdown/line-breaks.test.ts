/**
 * `lineBreaks: 'paragraph'`: each line a paragraph, a block's next line a line break in it (as
 * Obsidian shows a vault with Strict line breaks off), and the page written back as it was read.
 */
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { fromMarkdown, markdownToNodes, writeMarkdown, writeMarkdownCached } from '.';
import { docJSON } from '../model/read';
import { splitKeepingDepth } from '../extensions/paragraph';
import { docsSchema as schema } from '../testing/markdown-nodes';

const opts = { lineBreaks: 'paragraph' } as const;
const read = (md: string) => fromMarkdown(md, schema, opts);
const write = (d: PMNode) => writeMarkdown(d, opts);
const names = (d: PMNode) => {
	const out: string[] = [];
	d.forEach((n) => out.push(n.type.name));
	return out;
};
const texts = (d: PMNode) => {
	const out: string[] = [];
	d.forEach((n) => out.push(n.textContent));
	return out;
};

/** Markdown read with each line a paragraph comes back byte for byte, and reads as the same page after. */
function roundTrip(md: string) {
	const d = read(md);
	expect(write(d)).toBe(md);
	expect(writeMarkdownCached(d, opts)).toBe(md);
	expect(read(write(d)).eq(d)).toBe(true);
	return d;
}

describe('reading with lineBreaks: paragraph', () => {
	it('reads each line as a paragraph; the default reading joins them', () => {
		expect(texts(read('One\nTwo\nThree\n'))).toEqual(['One', 'Two', 'Three']);
		expect(texts(fromMarkdown('One\nTwo\nThree\n', schema))).toEqual(['One Two Three']);
		expect(texts(fromMarkdown('One\nTwo\n', schema, { lineBreaks: 'space' }))).toEqual(['One Two']);
		expect(markdownToNodes('One\nTwo', schema, opts)!.map((n) => n.textContent)).toEqual(['One', 'Two']);
	});

	it('goes on past a line that ends in a line break, keeping how it ended', () => {
		const d = read('Slash\\\nnext\nTwo spaces  \nnext\nAlone\n');
		expect(texts(d)).toEqual(['Slashnext', 'Two spacesnext', 'Alone']);
		expect(d.child(0).child(1).type.name).toBe('hard_break');
		expect(d.child(0).child(1).attrs.lineEnd).toBe('\\');
		expect(d.child(1).child(1).attrs.lineEnd).toBe('  ');
	});

	it("reads a list row's next line as a line break in the row", () => {
		const d = read('- item\nmore\n- next\n  indented\n');
		expect(names(d)).toEqual(['flat_list_item', 'flat_list_item']);
		expect(d.child(0).child(1).type.name).toBe('hard_break');
		expect(d.child(0).child(1).attrs.lineEnd).toBe('');
		expect(d.child(1).textContent).toBe('nextindented');
		// The default reading joins them with a space, as Markdown does.
		expect(fromMarkdown('- item\nmore\n', schema).firstChild!.textContent).toBe('item more');
	});

	it('keeps the blank lines before each block, and leaves them out of the saved JSON while unset', () => {
		const d = read('A\nB\n\nC\n\n\nD\n');
		expect([0, 1, 2, 3].map((i) => d.child(i).attrs.gap)).toEqual([null, 0, 1, 2]);
		const plain = fromMarkdown('A\n\nB\n', schema);
		expect(plain.child(1).attrs.gap).toBe(null);
		expect(JSON.stringify(docJSON(plain))).not.toContain('gap');
		expect(JSON.stringify(docJSON(fromMarkdown('a\\\nb\n', schema)))).not.toContain('lineEnd');
	});
});

describe('writing back with lineBreaks: paragraph', () => {
	it('round-trips lines a single break apart, a blank line apart, and both', () => {
		roundTrip('One\nTwo\nThree\n');
		roundTrip('One\n\nTwo\n\nThree\n');
		roundTrip('One\nTwo\n\nThree\n\n\nFour\nFive\n');
	});

	it('round-trips headings, rules and code next to lines', () => {
		roundTrip('# Title\nFirst line\nSecond line\n\n## Next\n\nText\n');
		roundTrip('Text\n\n---\n\nAfter\n');
		roundTrip('Text\n\n---\nAfter\n');
		roundTrip('Text\n```js\nlet a = 1\n\nlet b = 2\n```\nAfter\n');
	});

	it('keeps a blank line before a rule under a paragraph, which would read as a heading', () => {
		const d = read('Text\n\n---\n');
		const moved = d.type.create(null, [d.child(0), d.child(1).type.create({ ...d.child(1).attrs, gap: 0 })]);
		expect(write(moved)).toBe('Text\n\n---\n');
	});

	it('round-trips line breaks that end in a backslash or two spaces', () => {
		roundTrip('Slash\\\nnext\nTwo spaces  \nnext\nThree spaces   \nnext\n');
		roundTrip('- row\\\n  next\n- row  \n  next\n');
	});

	it("round-trips a list row's next lines, and the lines and blocks around a list", () => {
		roundTrip('Before\n- one\n  more\n- two\n  - nested\n    more\n\nAfter\n');
		roundTrip('- [ ] task\n      more\n- [x] done\n1. first\n2. second\n');
		// A line under a row with another indent (or none) reads the same, written under the row's text.
		expect(write(read('- item\nmore\n- [ ] task\n  more\n'))).toBe('- item\n  more\n- [ ] task\n      more\n');
	});

	it('round-trips quotes, callouts and tables', () => {
		roundTrip('> One\n> Two\n>\n> Three\n\nAfter\n');
		roundTrip('> [!NOTE]\n> One\n> Two\n');
		roundTrip('> [!faq]- Title\n> One\n> Two\n>\n> > [!info]\n> > Three\n> > Four\n');
		roundTrip('Before\n| a   | b   |\n| --- | --- |\n| 1   | 2   |\n\nAfter\n');
	});

	it('puts a paragraph made between two lines on a line of its own', () => {
		const d = read('One\nTwo\n');
		let state = EditorState.create({ doc: d, schema });
		// Enter at the end of "One".
		state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 4)));
		splitKeepingDepth(state, (tr) => (state = state.apply(tr)));
		state = state.apply(state.tr.insertText('New'));
		expect(write(state.doc)).toBe('One\nNew\nTwo\n');
	});

	it('gives the second half of a split paragraph no blank line', () => {
		const d = read('One\n\nTwoThree\n');
		let state = EditorState.create({ doc: d, schema });
		state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 9)));
		splitKeepingDepth(state, (tr) => (state = state.apply(tr)));
		expect(write(state.doc)).toBe('One\n\nTwo\nThree\n');
	});

	it('puts a blank line where one line break would join two blocks', () => {
		const p = (t: string) => schema.nodes.paragraph.create({ gap: 0 }, schema.text(t));
		const row = schema.nodes.flat_list_item.create({ kind: 'bullet' }, schema.text('row'));
		expect(write(schema.nodes.doc.create(null, [row, p('text')]))).toBe('- row\n\ntext\n');
		expect(write(schema.nodes.doc.create(null, [p('a'), p('b')]))).toBe('a\nb\n');
	});

	it('writes a page read the default way as before', () => {
		const md = 'One\nTwo\n\n- row\n  more\n';
		expect(writeMarkdown(fromMarkdown(md, schema))).toBe('One Two\n\n- row more\n');
		// The default writer leaves gaps and bare line ends alone.
		expect(writeMarkdown(read('One\nTwo\n- row\n  more\n'))).toBe('One\n\nTwo\n\n- row\\\n  more\n');
	});
});
