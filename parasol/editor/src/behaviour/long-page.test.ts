/**
 * The long-page speed-ups stay right: after every kind of change (typing, Enter, Backspace,
 * Tab, a colour, Turn into, a paste, a drop, undo and redo, in quotes and at every depth) the
 * decorations that are only built again where a change happened, the normalizer and block ids that
 * look only at the touched blocks, and the block index all agree with working the whole page out
 * again from scratch.
 */
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { DecorationSet, type EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { benchDoc, benchHTML } from '../bench';
import { dropBlocks } from '../extensions/block-handles';
import { docHeadings, showSection, shownSection } from '../extensions/section';
import { allListOrdinals } from '../extensions/list';
import { listOrdinalsIn } from '../extensions/list/rows';
import { blockPos, childIndexAt, siblings } from '../model/blocks';
import { idBlocks } from '../model/ids';
import { normalizeDoc } from '../model/normalize';
import { docFrom } from '../presets/page';
import { editorWith, paste, press, type } from '../testing';

/** A repeatable random number in [0, 1) (mulberry32). */
function seeded(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

/** Every text block's start (inside it), in document order. */
function textStarts(doc: PMNode): number[] {
	const out: number[] = [];
	doc.descendants((node, pos) => {
		if (node.isTextblock) out.push(pos + 1);
		return !node.isTextblock;
	});
	return out;
}

/** A decoration set as plain data, to compare two. */
const plain = (set: DecorationSet) =>
	set
		.find()
		.map((d) => {
			const type = (d as unknown as { type: { attrs?: unknown; spec?: unknown } }).type;
			return `${d.from}-${d.to} ${JSON.stringify(type.attrs ?? null)} ${JSON.stringify(d.spec ?? null)}`;
		})
		.sort();

/** Each plugin whose state is a decoration set: its state now, and the state it starts with on this page. */
function decorationStates(view: EditorView) {
	const fresh = EditorState.create({ doc: view.state.doc, selection: view.state.selection, plugins: view.state.plugins });
	return view.state.plugins.flatMap((plugin) => {
		const now = plugin.getState(view.state);
		if (!(now instanceof DecorationSet)) return [];
		return [{ key: (plugin as unknown as { key: string }).key, now: plain(now), fresh: plain(plugin.getState(fresh) as DecorationSet) }];
	});
}

/** Everything that's kept up to date by where a change happened, checked against working it out again. */
function expectInStep(view: EditorView, what: string) {
	const { doc } = view.state;
	for (const d of decorationStates(view)) expect(d.now, `${d.key} after ${what}`).toEqual(d.fresh);
	expect(normalizeDoc(doc), `normal after ${what}`).toBe(doc);
	const ids = idBlocks(doc).map((b) => b.id);
	expect(ids.every((id) => !!id), `every block has an id after ${what}`).toBe(true);
	expect(new Set(ids).size, `ids differ after ${what}`).toBe(ids.length);
	// The block index against counting.
	const visit = (node: PMNode) => {
		if (node.isTextblock || node.isLeaf) return;
		let pos = 0;
		node.forEach((child, offset, i) => {
			expect(offset).toBe(pos);
			expect(blockPos(node, i)).toBe(pos);
			expect(childIndexAt(node, pos)).toBe(i);
			expect(childIndexAt(node, pos + child.nodeSize - 1)).toBe(i);
			pos += child.nodeSize;
			visit(child);
		});
		expect(siblings(node).length).toBe(node.childCount);
	};
	visit(doc);
}

const open = (n: number) => editorWith({ node: docFrom(benchDoc(n)), tags: {} });

function caretIn(view: EditorView, random: () => number, end = false) {
	const starts = textStarts(view.state.doc);
	const at = starts[Math.floor(random() * starts.length)];
	const pos = end ? at + view.state.doc.resolve(at).parent.content.size : at;
	view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
	view.focus();
}

/** One random change of each kind the editor makes, by name. */
const changes: Record<string, (view: EditorView, random: () => number) => void> = {
	type: (view, random) => {
		caretIn(view, random, random() < 0.5);
		type(view, 'abc');
	},
	enter: (view, random) => {
		caretIn(view, random, random() < 0.7);
		press(view, 'Enter');
	},
	backspace: (view, random) => {
		caretIn(view, random);
		press(view, 'Backspace');
	},
	tab: (view, random) => {
		caretIn(view, random);
		press(view, random() < 0.6 ? 'Tab' : 'Shift-Tab');
	},
	numbered: (view, random) => {
		caretIn(view, random);
		type(view, '1. ');
	},
	color: (view, random) => {
		const starts = textStarts(view.state.doc);
		const $at = view.state.doc.resolve(starts[Math.floor(random() * starts.length)]);
		const pos = $at.before();
		if ($at.parent.type.spec.attrs?.color === undefined) return;
		view.dispatch(view.state.tr.setNodeAttribute(pos, 'color', random() < 0.5 ? 'red' : null));
	},
	deleteAcross: (view, random) => {
		const starts = textStarts(view.state.doc);
		const i = Math.floor(random() * (starts.length - 4));
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, starts[i] + 1, starts[i + 3])));
		press(view, 'Backspace');
	},
	paste: (view, random) => {
		caretIn(view, random, true);
		paste(view, { html: benchHTML(30, Math.floor(random() * 1000)) });
	},
	drop: (view, random) => {
		const { doc } = view.state;
		const from = Math.floor(random() * doc.childCount);
		const to = Math.floor(random() * (doc.childCount + 1));
		const tr = dropBlocks(view.state, [blockPos(doc, from)], { at: blockPos(doc, to), depth: null }, { copy: random() < 0.3 });
		if (tr) view.dispatch(tr);
	},
	undo: (view) => void press(view, 'Mod-z'),
	redo: (view) => void press(view, 'Mod-Shift-z'),
};

describe('a long page stays right after each change', () => {
	it('starts right', () => expectInStep(open(200), 'opening'));

	it('numbers rows in a span as numbering the whole page does', () => {
		const { doc } = open(200).state;
		const whole = allListOrdinals(doc);
		expect(whole.length).toBeGreaterThan(20);
		expect([...listOrdinalsIn(doc, 0, doc.content.size)].sort((a, b) => a.pos - b.pos)).toEqual(whole);
	});

	for (const [name, change] of Object.entries(changes))
		it(`after ${name}`, () => {
			const view = open(120);
			const random = seeded(name.length * 7919);
			for (let i = 0; i < 6; i++) {
				change(view, random);
				expectInStep(view, `${name} ${i + 1}`);
			}
		});

	it('hides the blocks outside a shown section after each change in it', () => {
		const json = benchDoc(240);
		const view = open(240);
		const heading = docHeadings(json)[3];
		expect(showSection(view, [{ level: heading.level, text: heading.text }])).toBe(true);
		const plugin = view.state.plugins.find((pl) => (pl as unknown as { key: string }).key.startsWith('section$'))!;
		const random = seeded(7);
		for (let i = 0; i < 12; i++) {
			const range = shownSection(view.state)!;
			const starts = textStarts(view.state.doc).filter((at) => at > range.from && at < range.to);
			view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, starts[Math.floor(random() * starts.length)])));
			if (i % 3 === 2) press(view, 'Enter');
			else type(view, 'xy');
			const now = shownSection(view.state)!;
			const hidden = (plugin.props.decorations as (s: EditorState) => DecorationSet).call(plugin, view.state);
			const expected: string[] = [];
			view.state.doc.forEach((node, pos) => {
				if (pos < now.from || pos + node.nodeSize > now.to) expected.push(`${pos}-${pos + node.nodeSize}`);
			});
			expect(hidden.find().map((d) => `${d.from}-${d.to}`)).toEqual(expected);
		}
	});

	it('after a run of every kind of change, undone and done again', () => {
		const view = open(150);
		const random = seeded(42);
		const names = Object.keys(changes);
		for (let i = 0; i < 60; i++) {
			const name = names[Math.floor(random() * names.length)];
			changes[name](view, random);
			expectInStep(view, `${name} (step ${i + 1})`);
		}
	});
});
