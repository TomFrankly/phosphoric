// The clipboard's copy and paste, on this schema, with mentions and a box selection's copy.
import { afterEach, describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { selectBlocks } from '../box-select';
import { blocksToClipboard, listRunHtml, selectedTopLevelNodes, selectionCopiesBlocks } from './index';
import { createEditor } from '../../presets/page-editor';
import { docFrom } from '../../presets/page';
import { cleanExternalHtml, hidingDeclarations } from '../paste/external-html';
import { toMarkdown } from '../../markdown/write';
import { schema } from '../../presets/page';

const { nodes, marks } = schema;
const p = (text: string) => nodes.paragraph.create(null, text ? schema.text(text) : null);
const row = (depth: number, text: string, kind = 'bullet', checked = false) => nodes.flat_list_item.create({ kind, depth, checked }, schema.text(text));
const doc = (...blocks: PMNode[]) => nodes.doc.create(null, blocks);

describe('flat rows as nested lists', () => {
	it('nests a deeper row inside the row above it', () => {
		expect(listRunHtml([row(0, 'a'), row(1, 'a1'), row(1, 'a2'), row(0, 'b')])).toBe('<ul><li>a<ul><li>a1</li><li>a2</li></ul></li><li>b</li></ul>');
	});
	it('starts a new list when the kind changes at the same depth', () => {
		expect(listRunHtml([row(0, 'a'), row(0, 'one', 'ordered'), row(0, 'two', 'ordered')])).toBe('<ul><li>a</li></ul><ol><li>one</li><li>two</li></ol>');
	});
	it('nests a numbered list under a bullet', () => {
		expect(listRunHtml([row(0, 'a'), row(1, 'one', 'ordered')])).toBe('<ul><li>a<ol><li>one</li></ol></li></ul>');
	});
	it('writes to-dos with their boxes', () => {
		expect(listRunHtml([row(0, 'done', 'todo', true), row(0, 'not yet', 'todo')])).toBe('<ul><li><input type="checkbox" checked>done</li><li><input type="checkbox">not yet</li></ul>');
	});
	it('takes a run that starts nested from its shallowest row', () => {
		expect(listRunHtml([row(2, 'a'), row(3, 'b')])).toBe('<ul><li>a<ul><li>b</li></ul></li></ul>');
	});
	it('hangs a run that starts deeper than what follows from an empty row', () => {
		expect(listRunHtml([row(1, 'a'), row(0, 'b')])).toBe('<ul><li><ul><li>a</li></ul></li><li>b</li></ul>');
	});
});

describe('a block copy', () => {
	it('writes other blocks as the schema draws them, and Markdown as text', () => {
		const bold = schema.text('bold', [marks.strong.create()]);
		const link = schema.text('<here>', [marks.link.create({ href: 'https://example.com/?a=1&b=2' })]);
		const out = blocksToClipboard([nodes.heading.create({ level: 2 }, schema.text('Title')), nodes.paragraph.create(null, [bold, schema.text(' and '), link]), row(1, 'x'), row(2, 'y'), nodes.horizontal_rule.create()]);
		expect(out.html).toBe(
			'<h2 class="font-semibold">Title</h2><p><strong>bold</strong> and <a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">&lt;here&gt;</a></p><ul><li>x<ul><li>y</li></ul></li></ul><hr>',
		);
		// The rows nest under the paragraph above them, so the Markdown keeps them indented under it.
		expect(out.text).toBe('## Title\n\n**bold** and [<here>](https://example.com/?a=1&b=2)\n\n  - x\n    - y\n\n---');
	});
	it('keeps a picture’s address, and code as it is', () => {
		const out = blocksToClipboard([nodes.image.create({ src: 'https://example.com/a.webp', alt: 'A "cat"' }), nodes.code_block.create(null, schema.text('a < b'))]);
		expect(out.html).toContain('<img src="https://example.com/a.webp" data-src="https://example.com/a.webp" alt="A &quot;cat&quot;" referrerpolicy="no-referrer">');
		expect(out.html).toContain('<pre><code>a &lt; b</code></pre>');
	});
	it('writes a quote with its blocks inside', () => {
		expect(blocksToClipboard([nodes.blockquote.create(null, [p('a'), p('b')])]).html).toBe('<blockquote><p>a</p><p>b</p></blockquote>');
	});
	it('writes a mention as the schema draws it, and as markdownPaste reads it back', () => {
		const out = blocksToClipboard([nodes.paragraph.create(null, [schema.text('see '), nodes.mention.create({ id: 'x1', label: 'Tent' })])]);
		expect(out.html).toContain('data-mention="x1"');
		expect(out.text).toBe('see [@Tent](mention:x1)');
	});
	it('numbers ordered rows and indents to-dos under their text', () => {
		expect(toMarkdown(doc(row(0, 'one', 'ordered'), row(0, 'two', 'ordered'), row(1, 'task', 'todo', true)))).toBe('1. one\n2. two\n   - [x] task');
	});
});

describe('what a copy covers', () => {
	const d = doc(p('hello'), p('world'), nodes.horizontal_rule.create());
	it('leaves a copy inside one block to the browser', () => {
		expect(selectionCopiesBlocks(d, 2, 4)).toBe(false);
		expect(selectionCopiesBlocks(d, 1, 1)).toBe(false);
	});
	it('takes blocks when the selection covers a whole block or crosses blocks', () => {
		expect(selectionCopiesBlocks(d, 1, 6)).toBe(true);
		expect(selectionCopiesBlocks(d, 3, 10)).toBe(true);
		expect(selectionCopiesBlocks(d, 14, 15)).toBe(true);
	});
	it('cuts the first and last blocks to the selection', () => {
		expect(selectedTopLevelNodes(d, 3, 11).map((n) => n.textContent)).toEqual(['llo', 'wor']);
	});
});

describe('pasted HTML', () => {
	it('knows the inline styles that hide text', () => {
		expect(hidingDeclarations('display: none')).toBe('display');
		expect(hidingDeclarations('font-size:1px')).toBe('tiny text');
		expect(hidingDeclarations('position:absolute; left:-9999px')).toBe('off page');
		expect(hidingDeclarations('color: red; font-size: 14px')).toBeNull();
	});
	it('drops scripts and the text a page hides, and keeps what a reader can open', () => {
		const html = '<style>.x{display:none}</style><p>seen</p><p class="x">styled away</p><p style="opacity:0">faded</p><span class="sr-only">for readers</span><script>alert(1)</script><details><summary>more</summary><p hidden>inside</p></details>';
		const out = cleanExternalHtml(html);
		expect(out).toContain('seen');
		for (const gone of ['styled away', 'faded', 'for readers', 'alert', '<style']) expect(out).not.toContain(gone);
		expect(out).toContain('inside');
	});
	it('makes the newlines a style shows as line breaks <br>s, and leaves code and the markup’s own indenting', () => {
		expect(cleanExternalHtml('<span style="color: red; white-space: pre-wrap">a\nb\r\nc</span>')).toBe('<span style="color: red; white-space: pre-wrap">a<br>b<br>c</span>');
		expect(cleanExternalHtml('<div style="white-space:pre-line"><b>a\nb</b></div>')).toBe('<div style="white-space:pre-line"><b>a<br>b</b></div>');
		expect(cleanExternalHtml('<div style="white-space:pre-wrap"><span style="white-space: normal">a\nb</span></div>')).toContain('a\nb');
		expect(cleanExternalHtml('<span>a\nb</span>')).toBe('<span>a\nb</span>');
		expect(cleanExternalHtml('<div style="white-space:pre-wrap"><pre>a\nb</pre><code>c\nd</code></div>')).not.toContain('<br>');
		expect(cleanExternalHtml('<div style="white-space:pre-wrap">\n<p>a</p>\n<p>b</p>\n</div>')).not.toContain('<br>');
	});
});

// The editor's own copy events: in a real (jsdom) editor, a box selection and a text selection.
let view: EditorView | undefined;
afterEach(() => view?.destroy());

function open(content: unknown[]) {
	const mount = document.createElement('div');
	document.body.append(mount);
	view = createEditor(mount, { doc: docFrom({ type: 'doc', content }), placeholder: '', onchange: () => {}, onmenus: () => {}, onslashkey: () => false, onerror: () => {} });
	return view;
}
/** A copy event as the browser sends it, and what the editor put on its clipboard. */
function copy(v: EditorView) {
	const store = new Map<string, string>();
	const data = { clearData: (): void => store.clear(), setData: (t: string, s: string): void => void store.set(t, s), getData: (t: string): string => store.get(t) ?? '' } as unknown as DataTransfer;
	const event = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent;
	Object.defineProperty(event, 'clipboardData', { value: data });
	v.dom.dispatchEvent(event);
	return { html: store.get('text/html') ?? '', text: store.get('text/plain') ?? '', handled: event.defaultPrevented };
}
const jsonRow = (text: string, depth = 0) => ({ type: 'flat_list_item', attrs: { kind: 'bullet', depth }, content: [{ type: 'text', text }] });
const jsonP = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

describe('copying from the editor', () => {
	it('a box selection of list rows copies nested lists and Markdown', () => {
		const v = open([jsonP('Intro'), jsonRow('Tent'), jsonRow('Poles', 1), jsonRow('Pegs', 1)]);
		const starts: number[] = [];
		v.state.doc.forEach((_n, pos) => starts.push(pos));
		selectBlocks(v, [starts[1]]);
		const out = copy(v);
		expect(out.handled).toBe(true);
		expect(out.html).toBe('<ul><li>Tent<ul><li>Poles</li><li>Pegs</li></ul></li></ul>');
		expect(out.text).toBe('- Tent\n  - Poles\n  - Pegs');
	});
	it('a text selection across rows copies them as blocks; one inside a row is the browser’s', () => {
		const v = open([jsonRow('Tent'), jsonRow('Poles', 1)]);
		v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, v.state.doc.content.size - 1)));
		expect(copy(v).html).toBe('<ul><li>Tent<ul><li>Poles</li></ul></li></ul>');
		v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 2, 3)));
		// ProseMirror's own copy, which pastes back into a block as text.
		expect(copy(v).html).toContain('data-pm-slice');
	});
});
