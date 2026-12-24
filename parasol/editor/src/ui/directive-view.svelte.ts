/**
 * How a directive block (extensions/directive) is drawn: the app's own Svelte component for its
 * name, from the `directives` option, or the quiet box with its name and label when the app gave
 * none. The component gets the directive (`name`, `label`, `attributes`), whether it is selected
 * and whether the page can change, and `update` to change its label or attribute block. It is
 * drawn inside the block, which stays one block to the editor: a press on a control inside it
 * (a button, a field, a link) is the control's, any other press selects the block.
 *
 * The `directiveViews` extension adds it to an editor (PageEditor does with `directives`).
 * It mounts a Svelte component, so it's the page UI's, not the extension's.
 */
import type { Node } from 'prosemirror-model';
import type { EditorView, NodeView } from 'prosemirror-view';
import { mount, unmount, type Component } from 'svelte';
import type { Extension } from '../core/extension';
import { DIRECTIVE, directiveSpec, labelText, placeholderParts, setDirective, type DirectiveInsert } from '../extensions/directive';
import { readAttributes, type Attribute } from '../markdown/attributes';

/** What an app's directive component gets. */
export type DirectiveProps = {
	/** `youtube` in `::youtube[id]{start=42}`. */
	name: string;
	/** The text between the brackets (`''` for empty brackets or none). */
	label: string;
	/** The attribute block's items, in order (`#id` is the key `id`, `.name` the key `class`). */
	attributes: Attribute[];
	/** The attribute block as written, or null. */
	block: string | null;
	/** The block is selected. */
	selected: boolean;
	/** The page can't change (read only). */
	readOnly: boolean;
	/** Changes the label (text) or the attribute block (as written); null takes one away. */
	update: (change: { label?: string | null; attributes?: string | null }) => void;
};

/** PageEditor's `directives`: per directive name, its component, or its component and its `/` menu row. */
export type DirectiveViews = Record<string, Component<DirectiveProps> | { view?: Component<DirectiveProps>; insert?: DirectiveInsert }>;

/** A press on one of these inside a directive is the control's own. */
const CONTROL = 'a[href], button, input, textarea, select, summary, video, audio, iframe, [contenteditable=""], [contenteditable="true"], [data-directive-control]';

export class DirectiveView implements NodeView {
	dom: HTMLElement;
	private props = $state<DirectiveProps>({ name: '', label: '', attributes: [], block: null, selected: false, readOnly: false, update: () => {} });
	private drawn: ReturnType<typeof mount> | null = null;
	constructor(
		private node: Node,
		private view: EditorView,
		private getPos: () => number | undefined,
		private component?: Component<DirectiveProps>,
	) {
		this.dom = document.createElement('div');
		this.dom.className = 'pm-directive';
		this.dom.setAttribute('contenteditable', 'false');
		this.props.update = (change) => {
			const pos = this.getPos();
			if (pos !== undefined) setDirective(this.view, pos, change);
		};
		this.render();
		if (component) {
			this.dom.toggleAttribute('data-drawn', true);
			this.drawn = mount(component, { target: this.dom, props: this.props });
		}
	}
	private render() {
		const { name, label, attributes } = this.node.attrs as { name: string; label: string | null; attributes: string | null };
		this.dom.dataset.directive = name;
		Object.assign(this.props, { name, label: labelText(label), attributes: readAttributes(attributes), block: attributes, readOnly: !this.view.editable });
		if (this.component) return;
		const shown = placeholderParts(this.node);
		const part = (cls: string, text: string) => Object.assign(document.createElement('span'), { className: cls, textContent: text });
		this.dom.replaceChildren(part('pm-directive-name', shown.name), ...(shown.detail ? [part('pm-directive-detail', shown.detail)] : []));
	}
	update(node: Node) {
		if (node.type !== this.node.type || node.attrs.name !== this.node.attrs.name) return false;
		this.node = node;
		this.render();
		return true;
	}
	selectNode() {
		this.dom.classList.add('ProseMirror-selectednode');
		this.props.selected = true;
	}
	deselectNode() {
		this.dom.classList.remove('ProseMirror-selectednode');
		this.props.selected = false;
	}
	stopEvent(event: Event) {
		// A drag is the block's (it moves); anything else on a control inside is the control's.
		if (event.type.startsWith('drag') || event.type === 'drop') return false;
		// The control must be inside this block: the editor itself is contenteditable, and above it.
		const control = event.target instanceof Element ? event.target.closest(CONTROL) : null;
		return !!control && control !== this.dom && this.dom.contains(control);
	}
	ignoreMutation() {
		return true;
	}
	destroy() {
		if (this.drawn) void unmount(this.drawn);
	}
}

/** Draws each directive with the component the `directives` option gives its name. */
export const directiveViews: Extension = {
	name: 'directive-views',
	requires: ['directive'],
	nodeViews: ({ options }) => ({
		[DIRECTIVE]: (node, view, getPos) => new DirectiveView(node, view, getPos, directiveSpec(options.directives, String(node.attrs.name)).view as Component<DirectiveProps> | undefined),
	}),
};
