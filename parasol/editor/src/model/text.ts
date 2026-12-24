/**
 * A document's plain text, exactly as `doc.textBetween(0, size, sep, (leaf) => leaf.type.spec.leafText?.(leaf) ?? '')`
 * gives it, except that an atom block with children it draws itself and a `leafText` of its own
 * (a database view block) is one line of that text instead of its children's: what search and a
 * plain-text copy should see. No DOM: a server indexes pages with it.
 */
import type { Node } from 'prosemirror-model';

export function pageText(doc: Node, blockSeparator = '\n'): string {
	let text = '';
	let first = true;
	doc.nodesBetween(0, doc.content.size, (node) => {
		const own = node.type.spec.leafText;
		const whole = !node.isLeaf && !!node.type.spec.atom && !!own;
		const nodeText = node.isText ? (node.text ?? '') : whole || node.isLeaf ? (own?.(node) ?? '') : '';
		if (node.isBlock && (((node.isLeaf || whole) && nodeText) || node.isTextblock) && blockSeparator) {
			if (first) first = false;
			else text += blockSeparator;
		}
		text += nodeText;
		return !whole;
	});
	return text;
}
