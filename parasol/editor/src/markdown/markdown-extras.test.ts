/**
 * Markdown extras: tables, toggles, callouts and footnotes. The tests read and write over the docs test schema (the page preset with
 * tables, toggles, callouts, footnotes and a docs host's directives, testing/markdown-nodes.ts), and the block test page is read from fixtures/.
 */
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromMarkdown as read, looksLikeMarkdown, markdownToNodes as readNodes, writeMarkdown as toMarkdown } from '.';
import { footnoteOrder } from './nodes/footnote';
import { docsSchema as schema } from '../testing/markdown-nodes';

const fromMarkdown = (md: string) => read(md, schema);
const markdownToNodes = (md: string) => readNodes(md, schema);
/** A docs guide (fixtures/block-test.md), without its front matter. */
const parseDoc = (raw: string) => ({ body: raw.trim() });

const { nodes, marks } = schema;

/** Markdown that comes back exactly as it went in, and reads as the same document after. */
function roundTrip(md: string) {
	const d = fromMarkdown(md);
	expect(toMarkdown(d)).toBe(md);
	expect(fromMarkdown(toMarkdown(d)).eq(d)).toBe(true);
	return d;
}
const names = (d: PMNode) => {
	const out: string[] = [];
	d.forEach((n) => out.push(n.type.name));
	return out;
};

describe('footnotes in markdown', () => {
	it('round-trips references and their text', () => {
		const d = roundTrip('Grids save as you go.[^1] Pages too.[^pages]\n\n[^1]: In your browser.\n[^pages]: Each page of a grid.\n');
		expect(names(d)).toEqual(['paragraph', 'footnote', 'footnote']);
		const refs: string[] = [];
		d.firstChild!.forEach((n) => n.type === nodes.footnote_ref && refs.push(String(n.attrs.label)));
		expect(refs).toEqual(['1', 'pages']);
		expect(d.child(1).attrs.label).toBe('1');
		expect(d.child(2).textContent).toBe('Each page of a grid.');
	});

	it('writes footnotes after the page, in the order they are first referred to', () => {
		const d = fromMarkdown('[^b]: Second.\n\nOne[^a] and two[^b] and one again[^a].\n\n[^a]: First.\n\n[^z]: Unused.\n\nAfter.\n');
		expect(footnoteOrder(d)).toEqual(['a', 'b']);
		expect(toMarkdown(d)).toBe('One[^a] and two[^b] and one again[^a].\n\nAfter.\n\n[^a]: First.\n[^b]: Second.\n[^z]: Unused.\n');
	});

	it('keeps formatting and line breaks in a footnote', () => {
		const d = roundTrip('Text.[^1]\n\n[^1]: A **bold** note with [a link](https://example.com).\\\n    And a second line.\n');
		const note = d.child(1);
		expect(note.type).toBe(nodes.footnote);
		expect(note.child(1).marks.map((m) => m.type.name)).toEqual(['strong']);
		expect(note.childCount).toBeGreaterThan(3);
		expect(note.lastChild!.text).toBe('And a second line.');
	});

	it('round-trips an empty footnote and a reference in bold', () => {
		const d = roundTrip('**Bold[^1]** text.\n\n[^1]:\n');
		const ref = d.firstChild!.child(1);
		expect(ref.type).toBe(nodes.footnote_ref);
		expect(ref.marks.map((m) => m.type.name)).toEqual(['strong']);
		expect(d.child(1).content.size).toBe(0);
	});

	it('reads a footnote’s later lines as its text', () => {
		const d = fromMarkdown('Text.[^1]\n\n[^1]: First line\n    goes on here.\n');
		expect(d.child(1).textContent).toBe('First line goes on here.');
	});

	it('leaves look-alikes as they are', () => {
		// A link whose text starts with ^, a code span, and an escaped bracket.
		const d = fromMarkdown('[^not](https://example.com) `[^1]` \\[^2]\n');
		const kinds: string[] = [];
		d.firstChild!.forEach((n) => kinds.push(n.type.name));
		expect(kinds).not.toContain('footnote_ref');
		// Text that reads like a reference is written so it stays text.
		const text = nodes.doc.create(null, [nodes.paragraph.create(null, schema.text('[^1] is how you write one'))]);
		expect(fromMarkdown(toMarkdown(text)).eq(text)).toBe(true);
	});

	it('keeps a line that starts with a reference and a colon a paragraph', () => {
		const p = nodes.paragraph.create(null, [nodes.footnote_ref.create({ label: '1' }), schema.text(': not a footnote')]);
		const d = nodes.doc.create(null, [p, nodes.footnote.create({ label: '1' }, schema.text('The note.'))]);
		const back = fromMarkdown(toMarkdown(d));
		expect(back.toJSON()).toEqual(d.toJSON());
	});
});

describe('callouts in markdown', () => {
	it('round-trips each kind', () => {
		for (const kind of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
			const d = roundTrip(`> [!${kind}]\n> Something to know.\n`);
			expect(d.firstChild!.type).toBe(nodes.callout);
			expect(d.firstChild!.attrs.kind).toBe(kind.toLowerCase());
			expect(d.firstChild!.textContent).toBe('Something to know.');
		}
	});

	it('round-trips blocks inside a callout', () => {
		const d = roundTrip('> [!TIP]\n> First paragraph with *style*.\n>\n> - one\n> - two\n>\n> Last.\n\nAfter the callout.\n');
		expect(names(d)).toEqual(['callout', 'paragraph']);
		expect(names(d.firstChild!)).toEqual(['paragraph', 'flat_list_item', 'flat_list_item', 'paragraph']);
	});

	it('reads the kind in any case and writes it as read; one made in the editor upper case', () => {
		const d = roundTrip('> [!warning]\n> Careful.\n');
		expect(d.firstChild!.attrs.kind).toBe('warning');
		const made = nodes.doc.create(null, [nodes.callout.create({ kind: 'warning' }, nodes.paragraph.create(null, schema.text('Careful.')))]);
		expect(toMarkdown(made)).toBe('> [!WARNING]\n> Careful.\n');
		expect(toMarkdown(nodes.doc.create(null, [nodes.callout.create(null, nodes.paragraph.create(null, schema.text('x')))]))).toBe('> [!CALLOUT]\n> x\n');
	});

	it("reads Obsidian's types, a fold mark and a title, and writes them back as read", () => {
		for (const md of [
			'> [!info]\n> Text.\n',
			'> [!NOTE] A title\n> Text.\n',
			'> [!faq]- Can it fold?\n> Yes.\n',
			'> [!Tip]+ Open by default\n> Text.\n',
			'> [!bug]-\n> Text.\n',
			'> [!my-type] Custom\n> Text.\n',
			'> [!callout] Plain with a title\n> Text.\n',
			'> [!quote] **Bold** title\n> Text.\n',
		])
			roundTrip(md);
		const at = (md: string) => fromMarkdown(md).firstChild!.attrs;
		expect(at('> [!faq]- Can it fold?\n> Yes.\n')).toMatchObject({ kind: 'warning', marker: 'faq', fold: '-', summary: 'Can it fold?', icon: { type: 'icon', name: 'lucide:circle-help' } });
		expect(at('> [!WARNING]\n> x\n')).toMatchObject({ kind: 'warning', marker: 'WARNING', fold: null, summary: null, icon: { type: 'icon', name: 'lucide:triangle-alert' } });
		// A type Obsidian doesn't know is a note; `callout` has no kind.
		expect(at('> [!whatever]\n> x\n')).toMatchObject({ kind: 'note', marker: 'whatever' });
		expect(at('> [!callout]\n> x\n')).toMatchObject({ kind: null, icon: null });
	});

	it("maps each of Obsidian's types and aliases to the kind nearest its colour", () => {
		const kinds: Record<string, string> = {
			note: 'note', abstract: 'note', summary: 'note', tldr: 'note', info: 'note', todo: 'note',
			tip: 'tip', hint: 'tip', important: 'important', success: 'tip', check: 'tip', done: 'tip',
			question: 'warning', help: 'warning', faq: 'warning', warning: 'warning', caution: 'caution', attention: 'warning',
			failure: 'caution', fail: 'caution', missing: 'caution', danger: 'caution', error: 'caution', bug: 'caution',
			example: 'important', quote: 'note', cite: 'note',
		};
		for (const [type, kind] of Object.entries(kinds)) expect([type, fromMarkdown(`> [!${type.toUpperCase()}]\n> x\n`).firstChild!.attrs.kind]).toEqual([type, kind]);
	});

	it('round-trips a callout with only its first line, nested callouts and one in a quote', () => {
		const only = roundTrip('> [!tip] Title only\n');
		expect(only.firstChild!.childCount).toBe(1);
		const nested = roundTrip('> [!note] Outer\n> Text.\n>\n> > [!warning]- Inner\n> > Careful.\n');
		expect(names(nested.firstChild!)).toEqual(['paragraph', 'callout']);
		expect(nested.firstChild!.lastChild!.attrs).toMatchObject({ marker: 'warning', fold: '-', summary: 'Inner' });
		roundTrip('> Quoted.\n>\n> > [!info] In a quote\n> > Text.\n');
	});

	it('writes the kind as GitHub does once it changes, keeping the title and fold', () => {
		const d = fromMarkdown('> [!faq]- Can it fold?\n> Yes.\n');
		const c = d.firstChild!;
		const changed = nodes.doc.create(null, [c.type.create({ ...c.attrs, kind: 'tip' }, c.content)]);
		expect(toMarkdown(changed)).toBe('> [!TIP]- Can it fold?\n> Yes.\n');
	});

	it('gives an empty callout a paragraph', () => {
		const d = fromMarkdown('> [!NOTE]\n');
		expect(d.firstChild!.type).toBe(nodes.callout);
		expect(d.firstChild!.firstChild!.type).toBe(nodes.paragraph);
	});

	it('keeps a plain quote, and one that starts with other brackets, a quote', () => {
		roundTrip('> Just a quote.\n');
		for (const md of ['> [link](https://example.com) first\n', '> [!]\n> Text.\n', '> [!note]text\n', '> [ ] not a task\n', '> [!two words]\n', '> [x] and more\n'])
			expect([md, fromMarkdown(md).firstChild!.type.name]).toEqual([md, 'blockquote']);
		roundTrip('> [link](https://example.com) first\n');
		const q = nodes.doc.create(null, [nodes.blockquote.create(null, [nodes.paragraph.create(null, schema.text('[!NOTE]'))])]);
		expect(fromMarkdown(toMarkdown(q)).eq(q)).toBe(true);
	});

	it('holds a footnote reference in a callout', () => {
		const d = roundTrip('> [!IMPORTANT]\n> Read this.[^1]\n\n[^1]: Really.\n');
		expect(footnoteOrder(d)).toEqual(['1']);
		expect(d.firstChild!.firstChild!.lastChild!.type).toBe(nodes.footnote_ref);
		void marks;
	});
});

describe('toggles in markdown', () => {
	it('round-trips a summary with marks and the blocks inside', () => {
		const d = roundTrip('<details>\n<summary>Why is it **slow**, and `when`?</summary>\n\nA paragraph inside.\n\n- one\n- two\n\n</details>\n\nAfter the toggle.\n');
		expect(names(d)).toEqual(['toggle', 'paragraph']);
		expect(names(d.firstChild!)).toEqual(['toggle_summary', 'paragraph', 'flat_list_item', 'flat_list_item']);
		const summary = d.firstChild!.firstChild!;
		expect(summary.textContent).toBe('Why is it slow, and when?');
		expect(summary.child(1).marks.map((m) => m.type.name)).toEqual(['strong']);
	});

	it('round-trips a toggle with nothing inside, and an empty summary', () => {
		const d = roundTrip('<details>\n<summary>Only a summary</summary>\n</details>\n');
		expect(d.firstChild!.childCount).toBe(1);
		roundTrip('<details>\n<summary></summary>\n\nText.\n\n</details>\n');
	});

	it('round-trips nested toggles, a toggle in a callout and a callout in a toggle', () => {
		const d = roundTrip('<details>\n<summary>Outer</summary>\n\n<details>\n<summary>Inner</summary>\n\nDeep.\n\n</details>\n\n</details>\n');
		expect(d.firstChild!.child(1).type).toBe(nodes.toggle);
		const c = roundTrip('> [!TIP]\n> <details>\n> <summary>More</summary>\n>\n> Hidden text.\n>\n> </details>\n');
		expect(c.firstChild!.firstChild!.type).toBe(nodes.toggle);
		const t = roundTrip('<details>\n<summary>Note inside</summary>\n\n> [!NOTE]\n> A note.\n\n</details>\n');
		expect(t.firstChild!.child(1).type).toBe(nodes.callout);
	});

	it('leaves a </details> inside a code block alone', () => {
		const d = roundTrip('<details>\n<summary>Code</summary>\n\n```html\n<details>\n</details>\n```\n\n</details>\n');
		expect(names(d.firstChild!)).toEqual(['toggle_summary', 'code_block']);
		expect(d.firstChild!.child(1).textContent).toBe('<details>\n</details>');
	});

	it('reads the ways people write it by hand', () => {
		const md = '<details open>\n  <summary>Click to open</summary>\n\nBody.\n</details>\nAfter.\n';
		const d = fromMarkdown(md);
		expect(names(d)).toEqual(['toggle', 'paragraph']);
		expect(d.firstChild!.firstChild!.textContent).toBe('Click to open');
		expect(toMarkdown(d)).toBe('<details>\n<summary>Click to open</summary>\n\nBody.\n\n</details>\n\nAfter.\n');
		expect(fromMarkdown('<details><summary>One line</summary>\n\nBody.\n\n</details>\n').firstChild!.firstChild!.textContent).toBe('One line');
		// No summary, and no end: the rest of the page is inside.
		const loose = fromMarkdown('<details>\n\nBody.\n');
		expect(names(loose.firstChild!)).toEqual(['toggle_summary', 'paragraph']);
	});

	it('keeps text that looks like the tags text', () => {
		const p = nodes.paragraph.create(null, schema.text('<details> and </summary> are tags'));
		const summary = nodes.toggle_summary.create(null, schema.text('a </summary> in a summary'));
		const d = nodes.doc.create(null, [p, nodes.toggle.create(null, [summary])]);
		expect(fromMarkdown(toMarkdown(d)).eq(d)).toBe(true);
	});

	it('writes a toggle that lost its summary in a copy', () => {
		const t = nodes.toggle.create(null, [nodes.toggle_summary.create(null, schema.text('S')), nodes.paragraph.create(null, schema.text('Body'))]);
		const cut = t.cut(3);
		expect(toMarkdown(nodes.doc.create(null, [cut]))).toBe('<details>\n<summary></summary>\n\nBody\n\n</details>\n');
	});
});

describe('the block test page', () => {
	it('comes back exactly as it is written', () => {
		const { body } = parseDoc(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures/block-test.md'), 'utf8'));
		roundTrip(body + '\n');
	});
});

describe('pasting a toggle', () => {
	it('reads `<details>` as a toggle, with its blocks, as a page reads it', () => {
		const md = 'Intro\n\n<details>\n<summary>Open **me**</summary>\n\n- one\n- two\n\n<details>\n<summary>Inner</summary>\n\nDeep\n\n</details>\n\n</details>\n\nAfter\n';
		expect(looksLikeMarkdown(md)).toBe(true);
		const out = markdownToNodes(md)!;
		expect(out.map((n) => n.type.name)).toEqual(['paragraph', 'toggle', 'paragraph']);
		const toggle = out[1];
		expect(toggle.eq(fromMarkdown(md).child(1))).toBe(true);
		expect(toggle.firstChild!.textContent).toBe('Open me');
		expect(toggle.child(3).type.name).toBe('toggle');
		expect(out[2].textContent).toBe('After');
	});

	it('takes a toggle alone, its summary on the `<details>` line', () => {
		const md = '<details><summary>Only</summary>\n\nBody\n</details>';
		expect(looksLikeMarkdown(md)).toBe(true);
		const out = markdownToNodes(md)!;
		expect(out).toHaveLength(1);
		expect(out[0].type.name).toBe('toggle');
		expect(out[0].child(1).textContent).toBe('Body');
	});
});
