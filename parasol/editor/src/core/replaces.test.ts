/** `Extension.replaces` and `Extension.doc` (core/replaces.ts, core/create.ts): a stand-in for history, a document from an extension. */
import { undoDepth } from 'prosemirror-history';
import { Plugin, PluginKey } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { doc, editorWith, p, press, type as typeText } from '../testing';
import { pageEditorExtensions } from '../presets/page-editor';
import { pageExtensions, schema } from '../presets/page';
import type { Extension } from './extension';
import { buildEditor } from './create';
import { withoutReplaced } from './replaces';
import { buildSchema } from './schema';

const marker = new PluginKey('stand-in');
const undone: string[] = [];
/** A stand-in for history: its own plugin and its own ⌘Z. */
const standIn: Extension = {
	name: 'stand-in',
	replaces: ['history'],
	plugins: () => [new Plugin({ key: marker })],
	commands: () => ({ 'history.undo': { run: () => (undone.push('undo'), true), label: 'Undo', step: false } }),
	keys: () => ({ 'Mod-z': { run: 'history.undo' } }),
};

describe('Extension.replaces', () => {
	it('leaves a list where nothing replaces anything as it is', () => {
		expect(withoutReplaced(pageExtensions)).toBe(pageExtensions);
	});

	it('leaves out the extensions named, wherever they are in the list', () => {
		const out = withoutReplaced([...pageExtensions, standIn]);
		expect(out.some((e) => e.name === 'history')).toBe(false);
		expect(out.length).toBe(pageExtensions.length);
		expect(out.at(-1)).toBe(standIn);
	});

	it("doesn't change the schema when what it replaces adds no nodes", () => {
		expect(buildSchema([...pageExtensions, standIn])).toBe(schema);
	});

	it("leaves the replaced extension's plugins out of the editor", () => {
		const built = buildEditor([...pageEditorExtensions, standIn], {});
		const keys = built.plugins.map((p) => (p.plugin as unknown as { key: string }).key);
		expect(keys.some((k) => k.startsWith((marker as unknown as { key: string }).key.replace(/\$\d*$/, '')))).toBe(true);
		expect(built.plugins.some((p) => p.from === 'history')).toBe(false);
	});

	it('an editor with the stand-in keeps no ProseMirror history, and its ⌘Z is the stand-in’s', () => {
		undone.length = 0;
		const view = editorWith(doc(p('one<>')), { extensions: [...pageEditorExtensions, standIn] });
		typeText(view, ' two');
		expect(view.state.plugins.some((p) => (p as unknown as { key: string }).key.startsWith('history$'))).toBe(false);
		expect(undoDepth(view.state)).toBe(0);
		press(view, 'Mod-z');
		expect(undone).toEqual(['undo']);
		expect(view.state.doc.textContent).toBe('one two');
	});

	it('an editor without one keeps its history as ever', () => {
		const view = editorWith(doc(p('one<>')));
		typeText(view, ' two');
		expect(undoDepth(view.state)).toBeGreaterThan(0);
		press(view, 'Mod-z');
		expect(view.state.doc.textContent).toBe('one');
	});
});

describe('Extension.doc', () => {
	it('opens the editor with the document an extension gives, made with this editor’s schema', () => {
		let seen: unknown = null;
		const own: Extension = {
			name: 'owner',
			doc: (ctx) => ((seen = ctx.schema), ctx.schema.node('doc', null, [ctx.schema.node('paragraph', null, [ctx.schema.text('from the extension')])])),
		};
		const view = editorWith(doc(p('given')), { extensions: [...pageEditorExtensions, own] });
		expect(view.state.doc.textContent).toBe('from the extension');
		expect(seen).toBe(view.state.schema);
	});

	it('keeps the given document when the extension gives none', () => {
		const view = editorWith(doc(p('given')), { extensions: [...pageEditorExtensions, { name: 'none', doc: (): null => null }] });
		expect(view.state.doc.textContent).toBe('given');
	});
});
