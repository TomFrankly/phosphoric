/**
 * A column as drawn: a flex item whose grow is its width. A NodeView only so the
 * resize handle can change that style live while it drags (resize.ts) without ProseMirror reading
 * the change as an edit; the width lands in the document once, on release.
 */
import type { Node } from 'prosemirror-model';
import type { NodeView } from 'prosemirror-view';
import { widthOf } from './model';

export class ColumnView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;

	constructor(private node: Node) {
		this.dom = this.contentDOM = document.createElement('div');
		this.dom.className = 'pm-column';
		this.dom.dataset.type = 'column';
		this.draw();
	}

	private draw() {
		this.dom.style.flexGrow = String(widthOf(this.node));
	}

	update(node: Node) {
		if (node.type !== this.node.type) return false;
		this.node = node;
		this.draw();
		return true;
	}

	/** The handle's live width is a style change; anything else is ProseMirror's. */
	ignoreMutation(m: MutationRecord | { type: 'selection'; target: globalThis.Node }) {
		return m.type === 'attributes' && (m as MutationRecord).attributeName === 'style' && m.target === this.dom;
	}
}
