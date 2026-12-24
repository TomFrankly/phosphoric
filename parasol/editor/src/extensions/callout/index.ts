/**
 * Callouts: blocks in a bordered box. Plain by default; the block menu turns
 * on an icon (changed in the icon picker) and a kind (Note, Tip, Important, Warning, Caution,
 * GitHub's alerts), whose menu goes on top with the icon beside it. The block menu's Colour gives
 * it a background. In Markdown a callout is `> [!TIP]` (or `> [!CALLOUT]`) then its blocks quoted.
 *
 *   schema.ts     the `callout` node (a container of blocks, `kind`, `icon`), each kind's name and icon
 *   commands.ts   making one, its kind and icon, leaving it; the keys in one
 *   view.ts       the head (icon, kind menu) over or beside its blocks
 *
 * Made from the `/` menu (Callout, Note callout … Caution callout) or a paste. The kind changes
 * from the menu at the callout's top, or the `/` menu inside it. Callouts work in quotes, columns
 * and toggles, and hold any block.
 */
import type { Extension } from '../../core/extension';
import { calloutMarkdown } from '../../markdown/nodes/callout';
import { calloutFromMenu, exitCalloutOnEnter, inCallout, unwrapCalloutAtStart } from './commands';
import { CALLOUT, CALLOUT_ICONS, CALLOUT_KINDS, CALLOUT_LABELS, calloutNodes } from './schema';
import { CalloutView } from './view';

export { calloutAt, calloutFromMenu, exitCalloutOnEnter, inCallout, setCalloutKind, setIconIn, setKindIn, toggleCalloutIcon, toggleCalloutKind, unwrapCalloutAtStart, wrapInCallout } from './commands';
export { CALLOUT, CALLOUT_ICONS, CALLOUT_KINDS, CALLOUT_LABELS, DEFAULT_CALLOUT_ICON, calloutIcon, calloutKind, calloutKindOrNone, calloutLabel, kindIcon, type CalloutIcon, type CalloutKind } from './schema';
export { CalloutView, plainHead, type CalloutControl, type CalloutHead, type CalloutLook } from './view';

export const callout: Extension = {
	name: 'callout',
	requires: ['paragraph', 'list'],
	markdown: calloutMarkdown,
	nodes: calloutNodes,
	commands: () => ({
		callout: { run: calloutFromMenu(null), label: 'Callout' },
		...Object.fromEntries(CALLOUT_KINDS.map((kind) => [`callout.${kind}`, { run: calloutFromMenu(kind), label: `${CALLOUT_LABELS[kind]} callout` }])),
	}),
	keys: () => ({
		// 50, the containers band: after a toggle's (an empty last line in a toggle in a callout leaves the toggle first).
		Enter: { run: exitCalloutOnEnter, priority: 50 },
		// 10, the text-block band: after a list row (50) or an empty heading (10, listed first) turns to text.
		Backspace: { run: unwrapCalloutAtStart, priority: 10 },
		// 50, the containers band: after a list row's and a nested block's Tab; taken so focus stays in the editor.
		Tab: { run: inCallout, priority: 50 },
		'Shift-Tab': { run: inCallout, priority: 50 },
	}),
	nodeViews: () => ({
		[CALLOUT]: (node, view, getPos) => new CalloutView(node, view, getPos),
	}),
	slashItems: () => [
		{ id: 'callout', group: 'Basic', icon: 'lucide:rectangle-horizontal', label: 'Callout', hint: '', words: 'callout aside box admonition', run: calloutFromMenu(null) },
		...CALLOUT_KINDS.map((kind) => ({
			id: `callout-${kind}`,
			group: 'Basic',
			icon: CALLOUT_ICONS[kind],
			label: `${CALLOUT_LABELS[kind]} callout`,
			hint: '',
			words: `callout alert admonition ${kind}`,
			run: calloutFromMenu(kind),
		})),
	],
};
