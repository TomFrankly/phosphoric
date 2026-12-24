/**
 * What a block drawn with its own bar (a picture, a video page) can do, as rows for its menu on a
 * touch screen, where the bar isn't shown: holding the block opens the menu (PageEditor's
 * `holdBlock`). The bar says so as it is mounted (picture-bar.svelte.ts, embed-bar.svelte.ts).
 */
import type { EditorView } from 'prosemirror-view';
import type { KeyboardCardItem } from './keyboard-host.svelte';

export type BlockActions = { rows(): KeyboardCardItem[]; run(id: string): void };

const actions = new WeakMap<Element, BlockActions>();

/** `el`, in the block's own element, does these. */
export function setBlockActions(el: HTMLElement, does: BlockActions) {
	el.dataset.blockActions = '';
	actions.set(el, does);
}

/** The actions of the block at `pos`, if it has its own. */
export function blockActionsAt(view: EditorView, pos: number): BlockActions | undefined {
	const dom = view.state.doc.nodeAt(pos)?.isAtom ? view.nodeDOM(pos) : null;
	if (!(dom instanceof HTMLElement)) return undefined;
	const el = dom.matches('[data-block-actions]') ? dom : dom.querySelector('[data-block-actions]');
	return el ? actions.get(el) : undefined;
}
