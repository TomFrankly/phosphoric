/**
 * Hemingway mode's state and its event handling: which options are on, the dimmed blocks, and the
 * keys, clicks and deletes it refuses. The scroll that keeps the line in place is anchor.ts.
 */
import { type EditorState, Plugin, PluginKey, Selection, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { AnchorView, alignsItself } from './anchor';

/** What Hemingway mode allows and does. Each is on or off; `HEMINGWAY_DEFAULTS` has them all on. */
export type HemingwayOptions = {
	/** Allow navigation: arrows, clicks and the wheel move the caret and the page. Off keeps the caret at the end. */
	navigation: boolean;
	/** Allow backspace and delete. */
	backspace: boolean;
	/** Dim other blocks: every top-level block but the caret's is faded (`pm-hw-dimming` on the editor, `pm-hw-active` on the block). */
	dim: boolean;
	/**
	 * Keep the line in place: the caret's line stays 40% down the scroller as you type. Off, a move to
	 * another block still brings that block's middle there, and typing inside it doesn't scroll.
	 */
	anchor: boolean;
};

export const HEMINGWAY_DEFAULTS: HemingwayOptions = { navigation: true, backspace: true, dim: true, anchor: true };

/** The plugin's state. `active`, `at` and `size` are the caret's top-level block: its index, start and size; `deco` lights it. */
export type HemingwayState = {
	options: HemingwayOptions | null;
	active: number;
	at: number;
	size: number;
	deco: DecorationSet;
	/** How many times the lit block was marked again rather than mapped (the tests count these). */
	builds: number;
};

export const hemingwayKey = new PluginKey<HemingwayState>('hemingway');

const OFF: HemingwayState = { options: null, active: -1, at: 0, size: 0, deco: DecorationSet.empty, builds: 0 };

/** The options Hemingway mode is on with, or null when it's off. */
export function hemingwayOf(state: EditorState): HemingwayOptions | null {
	return hemingwayKey.getState(state)?.options ?? null;
}

/** Turns Hemingway mode on with these options, changes them, or turns it off (null). Never an undo step. */
export function setHemingway(view: EditorView, options: HemingwayOptions | null) {
	view.dispatch(view.state.tr.setMeta(hemingwayKey, options ? { ...options } : null).setMeta('addToHistory', false));
}

/** The top-level block the selection's head is in (for a block selection, the selected block). */
function activeBlock(state: EditorState): { active: number; at: number; size: number } {
	const { doc, selection } = state;
	if (doc.childCount === 0) return { active: -1, at: 0, size: 0 };
	const $head = selection.$head;
	// Already resolved by the selection, so these are free; a fresh resolve scans the page.
	// top-level-ok: Hemingway mode lights the page's own blocks
	if ($head.depth > 0) return { active: $head.index(0), at: $head.before(1), size: $head.node(1).nodeSize };
	const $at = selection.$from;
	// top-level-ok: Hemingway mode lights the page's own blocks
	if ($at.nodeAfter) return { active: $at.index(0), at: $at.pos, size: $at.nodeAfter.nodeSize };
	const last = doc.lastChild!;
	return { active: doc.childCount - 1, at: doc.content.size - last.nodeSize, size: last.nodeSize };
}

/** The caret's block, lit: the one decoration dimming needs (the CSS dims the rest of the page's blocks). */
const lit = (state: EditorState, at: number, size: number) => DecorationSet.create(state.doc, [Decoration.node(at, at + size, { class: 'pm-hw-active' })]);

/**
 * Whether a change adds, removes, splits, joins or replaces a top-level block, so mapping can't
 * keep the lit block right. Typing inside one block doesn't: each step's range stays inside it.
 */
function reshapes(tr: Transaction): boolean {
	if (tr.before.childCount !== tr.doc.childCount) return true;
	let hit = false;
	tr.steps.forEach((step, i) => {
		const doc = tr.docs[i];
		step.getMap().forEach((from, to) => {
			if (hit) return;
			const $a = doc.resolve(from);
			const $b = doc.resolve(to);
			// top-level-ok: Hemingway mode lights the page's own blocks
			hit = $a.depth === 0 || $b.depth === 0 || $a.index(0) !== $b.index(0);
		});
	});
	return hit;
}

/**
 * Dimming is one decoration, whatever the page's length: the caret's block is marked
 * `pm-hw-active` and the editor `pm-hw-dimming` (attributes), and the CSS fades every other block.
 * Typing inside the block maps it; a move to another block, or a change that reshapes the blocks,
 * marks the new one, which costs the same on a long page as on a short one.
 */
function apply(tr: Transaction, prev: HemingwayState, state: EditorState): HemingwayState {
	const meta = tr.getMeta(hemingwayKey) as HemingwayOptions | null | undefined;
	const options = meta === undefined ? prev.options : meta;
	if (!options?.dim) return meta === undefined ? prev : { ...OFF, options, builds: prev.builds };
	const block = activeBlock(state);
	const fresh = meta !== undefined || !prev.options?.dim;
	if (!fresh && block.active === prev.active) {
		if (!tr.docChanged) return prev;
		if (!reshapes(tr)) return { ...prev, ...block, deco: prev.deco.map(tr.mapping, tr.doc) };
	}
	const deco = block.active >= 0 ? lit(state, block.at, block.size) : DecorationSet.empty;
	return { options, ...block, deco, builds: prev.builds + 1 };
}

/** Keys that delete: Backspace and Delete with any modifiers, and a Mac's Ctrl-h, Ctrl-d and Ctrl-k. */
function deletes(event: KeyboardEvent): boolean {
	if (event.key === 'Backspace' || event.key === 'Delete') return true;
	const mac = typeof navigator !== 'undefined' && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
	return mac && event.ctrlKey && !event.metaKey && !event.altKey && /^[hdk]$/i.test(event.key);
}

/** Keys that move the caret or select: the arrows (with or without Shift), and Shift with Home, End, Page Up or Page Down. */
function moves(event: KeyboardEvent): boolean {
	if (event.key.startsWith('Arrow')) return true;
	return event.shiftKey && /^(Home|End|PageUp|PageDown)$/.test(event.key);
}

const refuse = (event: Event) => (event.preventDefault(), true);

export function hemingwayPlugin(): Plugin<HemingwayState> {
	return new Plugin<HemingwayState>({
		key: hemingwayKey,
		state: {
			init: () => OFF,
			apply: (tr, prev, _old, state) => apply(tr, prev, state),
		},
		// With navigation locked, an empty caret anywhere but the end goes back to the end. A
		// selection (⌘A) stays: typing over it is still writing forward.
		appendTransaction(trs, _old, state) {
			const options = hemingwayOf(state);
			if (!options || options.navigation || !state.selection.empty) return null;
			if (!trs.some((tr) => tr.selectionSet || tr.docChanged || tr.getMeta(hemingwayKey) !== undefined)) return null;
			const end = Selection.atEnd(state.doc);
			return state.selection.eq(end) ? null : state.tr.setSelection(end).setMeta('addToHistory', false);
		},
		props: {
			decorations: (state) => {
				const deco = hemingwayKey.getState(state)?.deco;
				return deco === DecorationSet.empty ? null : deco;
			},
			// The room above and below the text, so the first and last lines can reach the anchor (anchor.ts
			// sizes it), and with Dim other blocks on, the class that fades every block but the lit one.
			attributes: (state): Record<string, string> => {
				const options = hemingwayOf(state);
				if (!options) return {};
				return { class: options.dim ? 'pm-hw-anchored pm-hw-dimming' : 'pm-hw-anchored' };
			},
			// Anchored, the line stays where anchor.ts puts it, and a move to another block is its too: no other scroll to the caret.
			handleScrollToSelection: (view) => !!hemingwayOf(view.state)?.anchor || alignsItself(view),
			handleDOMEvents: {
				keydown(view, event) {
					const options = hemingwayOf(view.state);
					if (!options) return false;
					if (!options.backspace && deletes(event)) return refuse(event);
					if (!options.navigation && moves(event)) return refuse(event);
					return false;
				},
				// A soft keyboard deletes with an input event and no key worth reading.
				beforeinput(view, event) {
					const options = hemingwayOf(view.state);
					return !!options && !options.backspace && event.inputType.startsWith('delete') && refuse(event);
				},
				mousedown(view, event) {
					const options = hemingwayOf(view.state);
					if (!options || options.navigation) return false;
					if (!view.hasFocus()) view.focus();
					return refuse(event);
				},
			},
		},
		view: (view) => new AnchorView(view, (state) => hemingwayKey.getState(state) ?? OFF),
	});
}
