/**
 * The one line an empty document shows, and the placeholders of empty blocks:
 *  - always, caret or not: an empty heading ("Heading 2"), code block ("Code"), quote ("Quote"),
 *    list row ("List"), to-do ("To-do"), and a node spec's own `placeholder` (a toggle's summary
 *    says "Toggle"), so an empty heading left in the page isn't an invisible blank line;
 *  - only on the caret's empty block: "Type / for blocks" on a plain line in a container, and
 *    "Cell" in a table cell.
 * The first kind is one decoration set kept in the plugin's state, rebuilt only when the document
 * changes; the caret adds at most one more.
 */
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import type { Extension } from '../../core/extension';
import { isContainer, isEmptyDoc } from '../../model/blocks';

declare module 'prosemirror-model' {
	interface NodeSpec {
		/** What an empty block of this type says ("Toggle" on a toggle's summary). */
		placeholder?: string;
	}
}

declare module '../../core/options' {
	interface EditorOptions {
		/** What an empty page says. */
		placeholder: string;
	}
}

/** What an empty block says whether or not the caret is in it; null for one that says nothing. */
export function blockPlaceholder(node: Node, parent: Node | null): string | null {
	if (!node.isTextblock || node.content.size > 0) return null;
	if (node.type.spec.placeholder) return node.type.spec.placeholder;
	switch (node.type.name) {
		case 'heading':
			return `Heading ${node.attrs.level}`;
		case 'flat_list_item':
			return node.attrs.kind === 'todo' ? 'To-do' : 'List';
		case 'code_block':
			return 'Code';
		case 'paragraph':
			// A quote's only line; an empty line among a quote's others is a plain line.
			return parent?.type.name === 'blockquote' && parent.childCount === 1 ? 'Quote' : null;
	}
	return node.type.spec.code ? 'Code' : null;
}

const mark = (pos: number, node: Node, label: string) => Decoration.node(pos, pos + node.nodeSize, { class: 'is-empty', 'data-placeholder': label });

/** Every empty block's own placeholder (not the caret's hint). Doesn't look inside text blocks. */
function documentPlaceholders(doc: Node): DecorationSet {
	if (isEmptyDoc(doc)) return DecorationSet.empty;
	const found: Decoration[] = [];
	doc.descendants((node, pos, parent) => {
		if (!node.isTextblock) return !node.isAtom;
		const label = blockPlaceholder(node, parent);
		if (label) found.push(mark(pos, node, label));
		return false;
	});
	return DecorationSet.create(doc, found);
}

/** The caret's empty block's hint, when its own placeholder doesn't already say something. */
function caretPlaceholder(state: EditorState): Decoration | null {
	const { $from, empty } = state.selection;
	const block = $from.parent;
	if (!empty || !block.isTextblock || block.content.size > 0 || $from.depth < 1) return null;
	const parent = $from.node(-1);
	if (blockPlaceholder(block, parent)) return null;
	if (block.type.name !== 'paragraph') return null;
	const role = parent.type.spec.tableRole;
	const label = role === 'cell' || role === 'header_cell' ? 'Cell' : isContainer(parent) ? 'Type / for blocks' : '';
	return label ? mark($from.before(), block, label) : null;
}

const placeholderKey = new PluginKey<DecorationSet>('placeholder');

export function placeholderPlugin(text: string): Plugin<DecorationSet> {
	return new Plugin<DecorationSet>({
		key: placeholderKey,
		state: {
			init: (_config, state) => documentPlaceholders(state.doc),
			apply: (tr, set) => (tr.docChanged ? documentPlaceholders(tr.doc) : set),
		},
		props: {
			decorations(state) {
				const { doc } = state;
				if (isEmptyDoc(doc)) return DecorationSet.create(doc, [Decoration.node(0, doc.content.size, { class: 'is-empty', 'data-placeholder': text })]);
				const set = placeholderKey.getState(state) ?? DecorationSet.empty;
				const caret = caretPlaceholder(state);
				return caret ? set.add(doc, [caret]) : set;
			},
		},
	});
}

export const placeholder: Extension = {
	name: 'placeholder',
	// 30: decorations only, so its place changes nothing; after the + line (40), as before.
	plugins: ({ options }) => [{ plugin: placeholderPlugin(options.placeholder), priority: 30 }],
};
