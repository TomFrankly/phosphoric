/**
 * Directive blocks: a Markdown leaf directive (`::name[label]{attributes}` alone on its line) as a
 * block of its own. What a published page's renderer turns into a video, a table or a card shows
 * here as one block that is selected, moved and deleted like a picture and never typed into, and
 * is written back to Markdown exactly as it was read.
 *
 * Not in the page preset: an editor has them when its extensions include `directive` (PageEditor's
 * `directives`); without it a directive's line stays the text it always was. The `directives`
 * option says what each name is: a row of the `/` menu that inserts one (`insert`), and, with the
 * UI's `directiveViews`, the Svelte component that draws it. A name with no component shows a
 * quiet box with its name and label.
 *
 * For documents that hold `::table[id]`, `::youtube[id]`, `::link-card[slug]`.
 */
import type { Node, NodeSpec } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import type { Extension, SlashItem, UIComponent } from '../../core/extension';
import { keptAttributes } from '../../markdown/attributes';
import { insertBlock } from '../paragraph';
import { DIRECTIVE, directiveMarkdown, labelFrom, labelText, writeDirective, type DirectiveLine } from '../../markdown/nodes/directive';

export { DIRECTIVE, directiveMarkdown, labelFrom, labelText, readDirective, writeDirective, type DirectiveLine } from '../../markdown/nodes/directive';

/** How a directive gets into a page from the `/` menu. */
export type DirectiveInsert = Pick<SlashItem, 'label'> &
	Partial<Pick<SlashItem, 'hint' | 'words' | 'group' | 'icon'>> & {
		/** What a new one holds: its label as text (default: empty brackets; null: no brackets) and its attribute block as written. */
		directive?: { label?: string | null; attributes?: string | null };
	};

/** One directive name, to the editor: its component (drawn by the UI's `directiveViews`) and its `/` menu row. */
export type DirectiveSpec = { view?: UIComponent; insert?: DirectiveInsert };

/** Per directive name: its component alone, or a spec. */
export type DirectiveOptions = Record<string, UIComponent | DirectiveSpec>;

declare module '../../core/options' {
	interface EditorOptions {
		/** What each directive name is (extensions/directive): its component and its `/` menu row. */
		directives?: DirectiveOptions;
	}
}

/** A name's spec, whichever way it was given. */
export const directiveSpec = (options: DirectiveOptions | undefined, name: string): DirectiveSpec => {
	const given = options && Object.hasOwn(options, name) ? options[name] : undefined;
	return !given ? {} : typeof given === 'function' ? { view: given } : given;
};

/** `link-card` → "Link card". */
export const directiveTitle = (name: string): string => {
	const words = name.replace(/[_-]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
};

const attrsOf = (node: Node) => node.attrs as DirectiveLine;

/** The placeholder's parts: the name, then the label (or, with none, the attribute block). */
export function placeholderParts(node: Node): { name: string; detail: string } {
	const { name, label, attributes } = attrsOf(node);
	return { name: directiveTitle(name), detail: labelText(label) || (attributes ?? '').replace(/^\{|\}$/g, '') };
}

const spec: NodeSpec = {
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	// Holds no text: the + line (insert-line) draws on its edges.
	holdsNoText: true,
	attrs: { name: { default: '' }, label: { default: null }, attributes: { default: null } },
	// A copy as plain text is its Markdown line.
	leafText: (node) => writeDirective(attrsOf(node)),
	parseDOM: [
		{
			tag: 'div[data-directive]',
			getAttrs: (dom) => {
				const el = dom as HTMLElement;
				const name = el.getAttribute('data-directive') ?? '';
				return /^[A-Za-z][\w-]*$/.test(name) ? { name, label: el.getAttribute('data-label'), attributes: el.getAttribute('data-attributes') } : false;
			},
		},
	],
	toDOM: (node) => {
		const { name, label, attributes } = attrsOf(node);
		const shown = placeholderParts(node);
		return ['div', { class: 'pm-directive', 'data-directive': name, ...(label !== null && { 'data-label': label }), ...(attributes !== null && { 'data-attributes': attributes }), contenteditable: 'false' }, ['span', { class: 'pm-directive-name' }, shown.name], ...(shown.detail ? [['span', { class: 'pm-directive-detail' }, shown.detail]] : [])];
	},
};

/**
 * Changes the directive at `pos`: `label` is text (null takes the brackets away), `attributes` a
 * whole attribute block as written (`markdown/attributes.ts` changes one key of a block; null
 * takes it away). One undo step. False when there is no directive there or the page can't change.
 */
export function setDirective(view: EditorView, pos: number, change: { label?: string | null; attributes?: string | null }): boolean {
	const node = view.state.doc.nodeAt(pos);
	if (!node || node.type.name !== DIRECTIVE || !view.editable) return false;
	const next = { ...node.attrs };
	if (change.label !== undefined) next.label = change.label === null ? null : labelFrom(change.label);
	if (change.attributes !== undefined) next.attributes = change.attributes === null ? null : keptAttributes(change.attributes.trim());
	if (next.label === node.attrs.label && next.attributes === node.attrs.attributes) return false;
	view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, next));
	return true;
}

export const directive: Extension = {
	name: 'directive',
	requires: ['paragraph'],
	markdown: directiveMarkdown,
	nodes: { [DIRECTIVE]: spec },
	slashItems: ({ options }) =>
		Object.keys(options.directives ?? {}).flatMap((name): SlashItem[] => {
			const { insert } = directiveSpec(options.directives, name);
			if (!insert) return [];
			const made = insert.directive ?? {};
			const attrs: DirectiveLine = { name, label: made.label === null ? null : labelFrom(made.label ?? ''), attributes: keptAttributes(made.attributes) };
			return [{ id: `directive-${name}`, group: insert.group ?? 'Media', icon: insert.icon, label: insert.label, hint: insert.hint ?? `::${name}`, words: insert.words ?? name.replace(/-/g, ' '), run: insertBlock((s) => s.nodes[DIRECTIVE].create(attrs)) }];
		}),
};
