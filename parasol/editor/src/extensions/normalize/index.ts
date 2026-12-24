/**
 * The document normalizer after every change: model/normalize.ts's fixes (list
 * depths clamped, empty containers removed, newlines in text made line breaks, never an empty
 * page) appended to any transaction
 * that changed the document, so they undo with it. On load, model/read.ts runs the same fixes.
 */
import { Plugin, PluginKey } from 'prosemirror-state';
import type { Extension } from '../../core/extension';
import { keepRuleState } from '../../core/appended';
import { changedSpan } from '../../model/changes';
import { isKnownNormal, markNormal, normalizeTr } from '../../model/normalize';

export { normalizeDoc, normalizeTr } from '../../model/normalize';

export const normalizeKey = new PluginKey('normalize');

export const normalizePlugin = () =>
	new Plugin({
		key: normalizeKey,
		appendTransaction(trs, before, state) {
			if (!trs.some((t) => t.docChanged)) return null;
			const tr = state.tr;
			// A document known to be normal (one the last change left, or a page just read) has
			// only the blocks this change touched checked; any other is checked whole, once.
			const touched = isKnownNormal(before.doc) ? changedSpan(trs) : null;
			const fixed = touched ? normalizeTr(tr, touched) : normalizeTr(tr);
			markNormal(tr.doc);
			return fixed ? keepRuleState(trs, tr, state) : null;
		},
	});

export const normalize: Extension = {
	name: 'normalize',
	// -900: after every other plugin's own fixes (the list plugin's, 50), before block ids (-950).
	plugins: () => [{ plugin: normalizePlugin(), priority: -900 }],
};
