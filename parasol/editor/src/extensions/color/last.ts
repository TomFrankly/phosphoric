/**
 * The last colour picked, for ⌘⇧H (Notion's "apply the last text colour or highlight used"). Each
 * `setColor` notes what it set on its transaction; this plugin keeps the last one.
 *
 */
import { Plugin, PluginKey, type Command, type Transaction } from 'prosemirror-state';
import type { ColorMark } from './commands';
import type { ColorName } from './palette';

export type LastColor = { mark: ColorMark; color: ColorName | null };

export const lastColorKey = new PluginKey<LastColor | null>('last-color');

/** Notes on a transaction the colour it sets (setColor does). */
export const noteColor = (tr: Transaction, last: LastColor) => tr.setMeta(lastColorKey, last);

export const lastColorPlugin = () =>
	new Plugin<LastColor | null>({
		key: lastColorKey,
		state: {
			init: () => null,
			apply: (tr, last) => (tr.getMeta(lastColorKey) as LastColor | undefined) ?? last,
		},
	});

/** Sets the last colour picked again, on this selection; nothing until one has been picked. */
export const applyLastColor =
	(set: (mark: ColorMark, color: ColorName | null) => Command): Command =>
	(state, dispatch, view) => {
		const last = lastColorKey.getState(state);
		return !!last && set(last.mark, last.color)(state, dispatch, view);
	};
