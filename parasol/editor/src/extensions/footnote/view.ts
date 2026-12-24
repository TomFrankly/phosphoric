/**
 * A footnote reference as the editor draws it: its number, raised, with a wider target than the
 * digit alone (a min-width and padding), named for a screen reader. The number comes from
 * the numbers plugin's node decoration, so a renumbering redraws only the number.
 */
import type { Node } from 'prosemirror-model';
import type { Decoration, NodeView } from 'prosemirror-view';
import { numberIn } from './numbers';
import { FOOTNOTE_REF } from './schema';

export class FootnoteRefView implements NodeView {
	dom: HTMLElement;

	constructor(node: Node, decorations: readonly Decoration[]) {
		this.dom = document.createElement('sup');
		this.dom.className = 'pm-footnote-ref';
		this.dom.dataset.footnoteRef = String(node.attrs.label);
		this.show(node, decorations);
	}

	private show(node: Node, decorations: readonly Decoration[]) {
		const n = numberIn(decorations);
		const text = n ? String(n) : String(node.attrs.label);
		if (this.dom.textContent !== text) this.dom.textContent = text;
		this.dom.dataset.footnoteRef = String(node.attrs.label);
		this.dom.setAttribute('aria-label', `Footnote ${text}`);
	}

	update(node: Node, decorations: readonly Decoration[]) {
		if (node.type.name !== FOOTNOTE_REF) return false;
		this.show(node, decorations);
		return true;
	}

	ignoreMutation() {
		return true;
	}
}
