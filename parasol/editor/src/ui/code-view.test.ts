// Code blocks in the page editor: the head (language, Copy, Wrap, Collapse, line numbers),
// highlighting, line numbers, the app's defaults, and the language through Markdown.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/svelte';
import type { EditorView } from 'prosemirror-view';
import { TextSelection } from 'prosemirror-state';
import { code, doc, editorWith, p } from '../testing';
import { fromMarkdown, writeMarkdown } from '../markdown';
import { schema } from '../presets/page';
import { codeLanguageLabel, findCodeLanguage, setCodeDefaults } from '../extensions/code';

const block = (view: EditorView) => view.dom.querySelector<HTMLElement>('.pm-code-block')!;
const button = (view: EditorView, id: string) => view.dom.querySelector<HTMLButtonElement>(`[data-testid="code-actions-${id}"]`);
const tick = () => new Promise((r) => setTimeout(r, 0));
const withLanguage = (view: EditorView, language: string) => view.dispatch(view.state.tr.setNodeAttribute(0, 'language', language));

describe('the code block head', () => {
	it('shows the language, Plain text without one', async () => {
		const view = editorWith(doc(code('a<>')));
		await tick();
		expect(view.dom.querySelector('[data-testid="code-language"]')!.textContent).toContain('Plain text');
		withLanguage(view, 'ts');
		await tick();
		expect(view.dom.querySelector('[data-testid="code-language"]')!.textContent).toContain('TypeScript');
	});

	it('picks a language from the list, filtered, and saves it on the block', async () => {
		const view = editorWith(doc(code('const a = 1<>')));
		await tick();
		await fireEvent.click(view.dom.querySelector('[data-testid="code-language"]')!);
		const search = document.querySelector<HTMLInputElement>('input[type="search"]')!;
		expect(search.placeholder).toBe('Filter language…');
		await fireEvent.input(search, { target: { value: 'pyth' } });
		const rows = [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent?.trim());
		expect(rows).toEqual(['Python']);
		await fireEvent.keyDown(search, { key: 'Enter' });
		expect(view.state.doc.firstChild!.attrs.language).toBe('python');
	});

	it('is a plain label on a read-only page', async () => {
		const view = editorWith(doc(code('a')));
		view.setProps({ editable: () => false });
		await tick();
		const label = view.dom.querySelector('[data-testid="code-language"]')!;
		expect(label.tagName).toBe('SPAN');
	});

	it('Copy puts the code on the clipboard and says Copied', async () => {
		const writeText = vi.fn(() => Promise.resolve());
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
		const view = editorWith(doc(code('one\ntwo<>')));
		await tick();
		await fireEvent.click(button(view, 'copy')!);
		await tick();
		expect(writeText).toHaveBeenCalledWith('one\ntwo');
		expect(button(view, 'copy')!.getAttribute('aria-label')).toBe('Copied');
	});

	it('Wrap lines is the block’s own once pressed, and says what it will do', async () => {
		const view = editorWith(doc(code('a<>')));
		await tick();
		expect(block(view).hasAttribute('data-nowrap')).toBe(false);
		expect(button(view, 'wrap')!.getAttribute('aria-label')).toBe('Unwrap lines');
		await fireEvent.click(button(view, 'wrap')!);
		expect(view.state.doc.firstChild!.attrs.wrap).toBe(false);
		expect(block(view).hasAttribute('data-nowrap')).toBe(true);
		await tick();
		expect(button(view, 'wrap')!.getAttribute('aria-label')).toBe('Wrap lines');
	});

	it('Wrap on a read-only page changes the view, not the page', async () => {
		const view = editorWith(doc(code('a')));
		view.setProps({ editable: () => false });
		await tick();
		await fireEvent.click(button(view, 'wrap')!);
		expect(view.state.doc.firstChild!.attrs.wrap).toBe(null);
		expect(block(view).hasAttribute('data-nowrap')).toBe(true);
	});

	it('offers Collapse only on a block taller than 380px', async () => {
		const view = editorWith(doc(code('a')));
		await tick();
		expect(button(view, 'collapse')).toBeNull();
	});

	it('shows “Code” on the caret’s line of an empty block (the placeholder)', () => {
		const view = editorWith(doc(p('x'), code('<>')));
		const el = block(view);
		expect(el.classList.contains('is-empty')).toBe(true);
		expect(el.querySelector('code')!.dataset.placeholder).toBe('Code');
	});

	it('marks its head as not part of the text, and its events as its own', async () => {
		const view = editorWith(doc(code('a')));
		await tick();
		const head = view.dom.querySelector<HTMLElement>('.pm-code-head')!;
		expect(head.contentEditable).toBe('false');
		const before = view.state.doc;
		await fireEvent.mouseDown(head);
		expect(view.state.doc).toBe(before);
	});
});

describe('line numbers', () => {
	const numbers = (view: EditorView) => [...view.dom.querySelectorAll('.pm-code-line-number')].map((n) => n.textContent);

	it('are off unless the app or the block turns them on', () => {
		expect(numbers(editorWith(doc(code('a\nb'))))).toEqual([]);
		expect(numbers(editorWith(doc(code('a\nb\nc')), { editor: { codeBlocks: { lineNumbers: true } } }))).toEqual(['1', '2', '3']);
	});

	it('follow the app’s default until the block sets its own', () => {
		const view = editorWith(doc(code('a\nb')));
		setCodeDefaults(view, { lineNumbers: true });
		expect(numbers(view)).toEqual(['1', '2']);
		expect(block(view).hasAttribute('data-numbered')).toBe(true);
		view.dispatch(view.state.tr.setNodeAttribute(0, 'lineNumbers', false));
		expect(numbers(view)).toEqual([]);
		setCodeDefaults(view, { lineNumbers: true, wrap: false });
		expect(numbers(view)).toEqual([]);
		expect(block(view).hasAttribute('data-nowrap')).toBe(true);
	});

	it('are never part of the text, and aren’t editable', () => {
		const view = editorWith(doc(code('a\nb')), { editor: { codeBlocks: { lineNumbers: true } } });
		expect(view.state.doc.firstChild!.textContent).toBe('a\nb');
		const n = view.dom.querySelector('.pm-code-line-number')!;
		expect(n.getAttribute('contenteditable')).toBe('false');
		expect(n.getAttribute('aria-hidden')).toBe('true');
	});

	it('follow lines added and taken away', () => {
		const view = editorWith(doc(code('a<>')), { editor: { codeBlocks: { lineNumbers: true } } });
		view.dispatch(view.state.tr.insertText('\nb\nc'));
		expect(numbers(view)).toEqual(['1', '2', '3']);
	});
});

describe('highlighting', () => {
	const classes = (view: EditorView) => [...view.dom.querySelectorAll('pre [class*="hljs-"]')].map((n) => `${n.className}:${n.textContent}`);

	it('colors a block in its language once the grammar is in, through classes (no HTML)', async () => {
		const view = editorWith(doc(code('const a = "x"'), p('<>')));
		withLanguage(view, 'ts');
		await vi.waitFor(() => expect(classes(view)).toContain('hljs-keyword:const'));
		expect(classes(view)).toContain('hljs-string:"x"');
		expect(view.state.doc.firstChild!.textContent).toBe('const a = "x"');
	});

	it('leaves a plain-text block plain', async () => {
		const view = editorWith(doc(code('const a = 1'), p('<>')));
		await tick();
		expect(classes(view)).toEqual([]);
	});

	it('leaves the token the caret is typing at the end of the block plain, and colors it once the caret leaves', async () => {
		const view = editorWith(doc(code('let a = 1\nreturn'), p('x')));
		withLanguage(view, 'js');
		await vi.waitFor(() => expect(classes(view)).toContain('hljs-keyword:return'));
		// The caret at the end of `return`, on the last line.
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1 + 'let a = 1\nreturn'.length)));
		expect(classes(view)).not.toContain('hljs-keyword:return');
		expect(classes(view)).toContain('hljs-keyword:let');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
		expect(classes(view)).toContain('hljs-keyword:return');
	});

	it('follows edits', async () => {
		const view = editorWith(doc(code('a<>'), p('x')));
		withLanguage(view, 'js');
		view.dispatch(view.state.tr.insertText('\nconst b = 2', 2));
		await vi.waitFor(() => expect(classes(view)).toContain('hljs-keyword:const'));
	});
});

describe('the language in Markdown', () => {
	it('round-trips the fence’s info string as written', () => {
		for (const md of ['```ts\nconst a = 1\n```\n', '```python\nprint(1)\n```\n', '```\nplain\n```\n', '```my-dsl\nx\n```\n']) {
			const d = fromMarkdown(md, schema);
			expect(writeMarkdown(d)).toBe(md);
		}
		expect(fromMarkdown('```ts\nx\n```\n', schema).firstChild!.attrs.language).toBe('ts');
	});

	it('writes the language picked in the editor, and Wrap and Line numbers don’t change the fence', async () => {
		const view = editorWith(doc(code('print(1)')));
		withLanguage(view, 'python');
		view.dispatch(view.state.tr.setNodeAttribute(0, 'wrap', false).setNodeAttribute(0, 'lineNumbers', true));
		expect(writeMarkdown(view.state.doc)).toBe('```python\nprint(1)\n```\n');
	});

	it('keeps a language from pasted HTML (`<code class="language-js">`)', () => {
		const dom = document.createElement('div');
		dom.innerHTML = '<pre><code class="language-js">a()</code></pre>';
		const node = schema.nodes.code_block.spec.parseDOM![0].getAttrs!(dom.firstElementChild as HTMLElement) as Record<string, unknown>;
		expect(node.language).toBe('js');
	});
});

describe('the language list', () => {
	it('finds a language by its fence names', () => {
		expect(findCodeLanguage('ts')?.label).toBe('TypeScript');
		expect(findCodeLanguage('yml')?.label).toBe('YAML');
		expect(findCodeLanguage('text')).toBeUndefined();
		expect(codeLanguageLabel('')).toBe('Plain text');
		expect(codeLanguageLabel('my-dsl')).toBe('my-dsl');
	});
});
