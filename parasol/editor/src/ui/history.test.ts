// What the undo list calls each step: a `/` pick is one step named for what it did,
// a named command's step is its name, a paste is "Paste", and a step a later change joins is
// renamed only by a change's own name, never a weaker one.
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it, vi } from 'vitest';
import { bullet, doc, editorWith, expectDoc, h2, p, paste, press, type } from '../testing';
import { runSlash, slashMatches, type SlashState } from '../extensions/menus';
import type { HarnessOptions } from '../testing';

async function tracked(tagged: Parameters<typeof editorWith>[0], options: HarnessOptions = {}) {
	const { EditorHistory } = await import('./history.svelte');
	let view: EditorView | undefined;
	const history = new EditorHistory(() => view);
	view = editorWith(tagged, {
		...options,
		editor: {
			ontransaction: (tr, before, after) => history.track(tr, before, after),
			...options.editor,
		},
	});
	const summaries = () => history.steps.slice(0, history.depth).map((s) => s.summary);
	// The `/` menu's pick, as PageEditor runs it: the `/query` is from the `/` to the caret.
	const pick = (id: string) => {
		const v = view!;
		const to = v.state.selection.from;
		const $to = v.state.doc.resolve(to);
		const from = $to.start() + $to.parent.textContent.lastIndexOf('/');
		const slash: SlashState = { kind: 'block', box: { left: 0, top: 0, bottom: 0 } as SlashState['box'], query: v.state.doc.textBetween(from + 1, to), from, to };
		const item = slashMatches(v.state, slash.query).find((i) => i.id === id)!;
		runSlash(v, slash, item);
	};
	return { view, history, summaries, pick };
}

describe('undo step names', () => {
	it('a / pick is one step with its /query, named for what it did', async () => {
		const { view, summaries, pick } = await tracked(doc(p('ab<>')));
		type(view, ' cd');
		press(view, 'Enter');
		type(view, '/he');
		pick('h2');
		expectDoc(view, doc(p('ab cd'), h2('<>')));
		expect(summaries().at(-1)).toBe('Turn into Heading 2');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab cd'), p('<>')));
	});

	it('a / pick that inserts a block is named Insert …', async () => {
		const { view, summaries, pick } = await tracked(doc(p('<>')));
		type(view, '/div');
		pick('rule');
		expect(summaries().at(-1)).toBe('Insert Divider');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('<>')));
	});

	it('a /query left without a pick stays typing', async () => {
		const { view, summaries } = await tracked(doc(p('<>')));
		type(view, '/he');
		press(view, 'Escape');
		expect(summaries().at(-1)).toBe('Typed “/he”');
	});

	it('a named command’s step is its name', async () => {
		const { view, summaries } = await tracked(doc(bullet('a'), bullet('b<>')));
		press(view, 'Tab');
		expect(summaries().at(-1)).toBe('Indent');
	});

	it('a block change keeps its own name over the command’s ("Turn into", not "Heading 2")', async () => {
		const { view, summaries } = await tracked(doc(p('ab<>')));
		press(view, 'Mod-Alt-2');
		expect(summaries().at(-1)).toBe('Turn into Heading 2');
	});

	it('a paste is named Paste, even when it only adds text', async () => {
		const { view, summaries } = await tracked(doc(p('ab<>')));
		paste(view, { text: 'cd' });
		expect(summaries().at(-1)).toBe('Paste');
	});
});

describe('per-change bookkeeping', () => {
	it('names a change from its own documents and applies no step again', async () => {
		const { ReplaceStep } = await import('prosemirror-transform');
		const { view, history, summaries } = await tracked(doc(p('one <>two')));
		type(view, 'x');
		// A change of two steps: the second step's text is read from the document between them.
		const before = view.state;
		const tr = before.tr.delete(1, 4).insertText('ab', 1);
		const after = before.apply(tr);
		const applied = vi.spyOn(ReplaceStep.prototype, 'apply');
		const steps = history.steps;
		history.track(tr, before, after);
		expect(applied).not.toHaveBeenCalled();
		applied.mockRestore();
		expect(summaries().at(-1)).toBe('Replaced with “ab”');
		// The list is a new array, never the old one changed in place.
		expect(history.steps).not.toBe(steps);
	});
});
