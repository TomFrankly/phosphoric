/**
 * What the keyboard toolbar (KeyboardToolbar.svelte) does: each tool's command, run on the page
 * the way its key or menu would, and whether it applies where the caret is. Kept apart from the
 * component so it can be tested without a touch screen. `keyboardTools` and `runKeyboardTool` are
 * the same tools as data, for a host that draws the bar itself (keyboard-host.svelte.ts).
 *
 * A tool runs the editor's own commands, never a copy: Indent and Outdent are the page's Tab and
 * Shift+Tab (a list row, a nested block or code each take them their own way), Undo and Redo the
 * history's, Move up and Move down the block grip's.
 */
import { TextSelection, type EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { SlashItem } from '../core/extension';
import { commandsOf, keyboardItemsOf, slashItemsOf } from '../core/runtime';
import { blockKind, blockPosAt, deleteBlocks, duplicateBlocks, insertParagraph, turnBlocksInto, withGroupsAt, type BlockKind } from '../extensions/block-commands';
import { COLORS, blockColorOf, colorLabel, isBlockColor, setBlockColor, textColorVar, tintVar, type BlockColor, type ColorName } from '../extensions/color';
import { gripBlock } from '../extensions/block-handles';
import type { KeyboardCardItem, KeyboardTool } from './keyboard-host.svelte';
import { toggle, type MarkName } from '../extensions/marks';
import { turnKinds } from './turn-kinds';

/** The marks the toolbar sets, in the format bar's order. */
export const TOOLBAR_MARKS: { name: MarkName; label: string; icon: string }[] = [
	{ name: 'strong', label: 'Bold', icon: 'lucide:bold' },
	{ name: 'em', label: 'Italic', icon: 'lucide:italic' },
	{ name: 'underline', label: 'Underline', icon: 'lucide:underline' },
	{ name: 'strikethrough', label: 'Strikethrough', icon: 'lucide:strikethrough' },
	{ name: 'code', label: 'Code', icon: 'lucide:code' },
];

/** Whether a mark is on where the caret is (the next letter typed gets it) or over the whole selection. */
export function markActive(state: EditorState, name: MarkName): boolean {
	const type = state.schema.marks[name];
	if (!type) return false;
	const { from, to, empty, $from } = state.selection;
	if (empty) return !!type.isInSet(state.storedMarks ?? $from.marks());
	return state.doc.rangeHasMark(from, to, type);
}

/** Toggles a mark on the selection, or on what's typed next. */
export const toggleMark = (view: EditorView, name: MarkName) => toggle(name)(view.state, view.dispatch, view);

/** What the caret's block is now, in Turn into's ids (null for a picture or a divider). */
export function caretKind(state: EditorState): BlockKind | null {
	const $from = state.selection.$from;
	for (let d = $from.depth; d > 0; d--) {
		const kind = blockKind($from.node(d));
		if (kind) return kind;
	}
	return null;
}

/**
 * Turns the caret's block into another kind, as the block menu's Turn into does, and keeps the
 * caret where it was in the text (the block menu's turn leaves it elsewhere), so typing goes on.
 */
export function turnInto(view: EditorView, kind: BlockKind): boolean {
	const { state } = view;
	const at = blockPosAt(state);
	if (at < 0) return false;
	const offset = state.selection.head - at - 1;
	return turnBlocksInto([at], kind)(state, (tr) => {
		const node = tr.doc.nodeAt(at);
		if (node?.isTextblock) tr.setSelection(TextSelection.create(tr.doc, at + 1 + Math.max(0, Math.min(offset, node.content.size))));
		view.dispatch(tr);
	}, view);
}

/** A key pressed in the page, run through the editor's own keys (its menus, then its keymaps). */
export function pressKey(view: EditorView, key: string, shift = false): boolean {
	const event = new KeyboardEvent('keydown', { key, code: key, shiftKey: shift, bubbles: true, cancelable: true });
	return !!view.someProp('handleKeyDown', (f) => f(view, event));
}

/** One of the editor's named commands (`history.undo`, `blocks.up`); false where it doesn't apply. */
export function runCommand(view: EditorView, name: string, dry = false): boolean {
	const spec = commandsOf(view.state).get(name);
	if (!spec) return false;
	return spec.run(view.state, dry ? undefined : view.dispatch, view);
}

/** Whether the page has that command at all (no Move up without block handles). */
export const hasCommand = (state: EditorState, name: string) => commandsOf(state).has(name);

/**
 * Types a menu's trigger (`/` or `@`) at the caret so the page's own menu opens, as typing it
 * would. Mid-word it goes after a space, since the menus open only at a line's start or after one.
 * `/` on a line that already has text opens on a new line below (Notion's +), made by the page's
 * own Enter so a list row makes another row.
 */
export function typeTrigger(view: EditorView, trigger: '/' | '@'): boolean {
	const { state } = view;
	const { $from, empty } = state.selection;
	if (!$from.parent.isTextblock || $from.parent.type.spec.code) return false;
	if (!empty) view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, state.selection.to)));
	if (trigger === '/' && $from.parent.content.size > 0) {
		const end = view.state.selection.$from.end();
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
		if (!pressKey(view, 'Enter')) view.dispatch(view.state.tr.split(view.state.selection.from));
	}
	const now = view.state.selection.$from;
	const before = now.parent.textBetween(0, now.parentOffset, undefined, ' ');
	const text = before === '' || /\s$/.test(before) ? trigger : ` ${trigger}`;
	view.dispatch(view.state.tr.insertText(text).scrollIntoView());
	return true;
}

/** The `/` menu's blocks that fit where the caret is, in its order: Add block's choices. */
export const blockItems = (state: EditorState): SlashItem[] => slashItemsOf(state).filter((item) => !item.fits || item.fits(state));

/**
 * Puts a block from the `/` menu at the caret without typing `/`: on a line that already has text
 * it goes on a new line below, as `typeTrigger('/')` does. Returns the kind of file to choose when
 * the block is a picture or a video (the page's chooser puts it at the caret), else null.
 */
export function insertBlock(view: EditorView, item: SlashItem): 'image' | 'video' | null {
	const { $from } = view.state.selection;
	if (!$from.parent.isTextblock || $from.parent.type.spec.code) return null;
	if ($from.parent.content.size > 0) {
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, $from.end())));
		if (!pressKey(view, 'Enter')) view.dispatch(view.state.tr.split(view.state.selection.from));
	}
	if (item.run === 'pick-image') return 'image';
	if (item.run === 'pick-video') return 'video';
	item.run(view.state, view.dispatch, view);
	return null;
}

/** The caret's block as the block menu has it: a list row or a toggle, not the line inside it. -1 outside one. */
export function caretBlock(state: EditorState): number {
	const at = blockPosAt(state);
	return at < 0 ? -1 : gripBlock(state.doc, at);
}

/** The list kinds: in one, the tools that move a row come first. */
const LIST_KINDS: (BlockKind | null)[] = ['bullet', 'ordered', 'todo', 'toggle'];

/**
 * The keyboard toolbar's tools where the caret is, as data for a host that draws the bar
 * (keyboard-host.svelte.ts): Add block (its blocks as a `grid`), Format (the marks and Link as a
 * `layer`), Image, Mention, Outdent, Indent, Move up, Move down, Delete (the caret's block), More
 * (the block's actions as a `card`, or the block menu for a host that draws no card), the extensions' and the app's own tools (`keyboardItems`, as `item:<id>`),
 * Undo, Redo and Done. In a list the four that move a row come first.
 */
export function keyboardTools(view: EditorView, { canLink }: { canLink: () => boolean }): KeyboardTool[] {
	const state = view.state;
	const can = (name: string) => hasCommand(state, name) && runCommand(view, name, true);
	const place: KeyboardTool[] = [
		{ id: 'outdent', label: 'Outdent', icon: 'lucide:list-indent-decrease' },
		{ id: 'indent', label: 'Indent', icon: 'lucide:list-indent-increase' },
	];
	if (hasCommand(state, 'blocks.up')) place.push({ id: 'up', label: 'Move up', icon: 'lucide:arrow-up' }, { id: 'down', label: 'Move down', icon: 'lucide:arrow-down' });
	const format: KeyboardTool[] = TOOLBAR_MARKS.filter((m) => state.schema.marks[m.name]).map((m) => ({ id: m.name, label: m.label, icon: m.icon, pressed: markActive(state, m.name) }));
	format.push({ id: 'link', label: 'Link', icon: 'lucide:link', disabled: !canLink() });
	const inList = LIST_KINDS.includes(caretKind(state));
	const tools: KeyboardTool[] = inList ? [...place] : [];
	tools.push(
		{ id: 'add', label: 'Add block', icon: 'lucide:plus', grid: blockItems(state).map((b) => ({ id: `block:${b.id}`, label: b.label, icon: b.icon, group: b.group })) },
		{ id: 'format', label: 'Format', icon: 'lucide:type', pressed: format.some((t) => t.pressed), layer: format },
	);
	if (state.schema.nodes.image) tools.push({ id: 'image', label: 'Image', icon: 'lucide:image' });
	if (state.schema.nodes.mention) tools.push({ id: 'mention', label: 'Mention', icon: 'lucide:at-sign' });
	if (!inList) tools.push(...place);
	if (caretBlock(state) >= 0) tools.push({ id: 'delete', label: 'Delete', icon: 'lucide:trash-2' });
	if (hasCommand(state, 'blocks.menu')) tools.push({ id: 'more', label: 'More', icon: 'lucide:ellipsis', card: blockCard(state) });
	for (const item of keyboardItemsOf(state)) tools.push({ id: `item:${item.id}`, label: item.label, icon: item.icon, pressed: item.isActive?.(state) });
	tools.push(
		{ id: 'undo', label: 'Undo', icon: 'lucide:undo-2', disabled: !can('history.undo') },
		{ id: 'redo', label: 'Redo', icon: 'lucide:redo-2', disabled: !can('history.redo') },
		{ id: 'done', label: 'Done' },
	);
	return tools;
}

/**
 * Does the tool (or the entry of one) with this id, as `keyboardTools` named it, on the page.
 * `onlink` opens the link field; `onpick` the chooser for a picture or a video, which lands at
 * the caret. False for an id it doesn't know.
 */
export function runKeyboardTool(view: EditorView, id: string, { onlink, onpick }: { onlink: () => void; onpick: (kind: 'image' | 'video') => void }): boolean {
	if (id.startsWith('block:')) {
		const item = blockItems(view.state).find((b) => b.id === id.slice(6));
		const wants = item ? insertBlock(view, item) : null;
		if (wants) onpick(wants);
		return !!item;
	}
	if (id.startsWith('card:')) return runBlockCard(view, id);
	if (id.startsWith('item:')) {
		const item = keyboardItemsOf(view.state).find((t) => t.id === id.slice(5));
		return !!item && item.run(view.state, view.dispatch, view);
	}
	const mark = TOOLBAR_MARKS.find((m) => m.name === id);
	if (mark) return toggleMark(view, mark.name);
	switch (id) {
		case 'add':
			return typeTrigger(view, '/');
		case 'image':
			onpick('image');
			return true;
		case 'mention':
			return typeTrigger(view, '@');
		case 'link':
			onlink();
			return true;
		case 'indent':
			return pressKey(view, 'Tab');
		case 'outdent':
			return pressKey(view, 'Tab', true);
		case 'up':
			return runCommand(view, 'blocks.up');
		case 'down':
			return runCommand(view, 'blocks.down');
		case 'delete': {
			const at = caretBlock(view.state);
			return at >= 0 && deleteBlocks([at])(view.state, view.dispatch);
		}
		case 'more':
			return runCommand(view, 'blocks.menu');
		case 'undo':
			return runCommand(view, 'history.undo');
		case 'redo':
			return runCommand(view, 'history.redo');
		case 'done':
			(view.dom as HTMLElement).blur();
			return true;
	}
	return false;
}

/**
 * The caret's block's own actions, as rows for a host that draws them as a card (More on a native
 * shell's bar): what the block menu offers there. Turn into and Color are second pages (Color's
 * rows are Text color, then Background color, each Default and the nine colors), then Duplicate,
 * Insert above, Insert below and Delete. Cut and Copy are the phone's own selection menu's.
 */
export function blockCard(state: EditorState, at = caretBlock(state)): KeyboardCardItem[] {
	const node = at < 0 ? null : state.doc.nodeAt(at);
	if (!node) return [];
	const out: KeyboardCardItem[] = [];
	const kind = at === caretBlock(state) ? caretKind(state) : blockKind(node);
	const turns = blockKind(node) !== null ? turnKinds(state) : [];
	if (turns.length) out.push({ id: 'card:turn', label: 'Turn into', icon: 'lucide:repeat-2', group: 'block', items: turns.map((t) => ({ id: `card:turn:${t.id}`, label: t.label, icon: t.icon, pressed: t.id === kind })) });
	if (state.schema.marks.textColor && !node.isAtom) {
		const current = blockColorOf([node]);
		// As the block menu's Color: Default means no color, and only the Text one shows as current.
		const page = (group: string, value: (c: ColorName) => BlockColor, swatch: (c: ColorName) => Pick<KeyboardCardItem, 'color' | 'tint'>, text: boolean): KeyboardCardItem[] => [
			{ id: 'card:color:default', label: 'Default', group, pressed: text && current === null },
			...COLORS.map((c) => ({ id: `card:color:${value(c)}`, label: colorLabel(c), group, pressed: current === value(c), ...swatch(c) })),
		];
		out.push({
			id: 'card:color',
			label: 'Color',
			icon: 'lucide:palette',
			group: 'block',
			items: [...page('Text color', (c) => c, (c) => ({ color: textColorVar(c) }), true), ...page('Background color', (c) => `${c}_background`, (c) => ({ tint: tintVar(c) }), false)],
		});
	}
	out.push(
		{ id: 'card:duplicate', label: 'Duplicate', icon: 'lucide:copy-plus', group: 'edit' },
		{ id: 'card:above', label: 'Insert above', icon: 'lucide:between-horizontal-end', group: 'edit' },
		{ id: 'card:below', label: 'Insert below', icon: 'lucide:between-horizontal-start', group: 'edit' },
		{ id: 'card:delete', label: 'Delete', icon: 'lucide:trash-2', group: 'delete', destructive: true },
	);
	return out;
}

/** Does one of `blockCard`'s rows on the caret's block, or the one at `at`. False for an id it doesn't know. */
export function runBlockCard(view: EditorView, id: string, at = caretBlock(view.state)): boolean {
	const { state } = view;
	if (at < 0) return false;
	const what = id.replace(/^card:/, '');
	if (what.startsWith('turn:')) {
		const kind = turnKinds(state).find((t) => t.id === what.slice(5));
		return !!kind && turnInto(view, kind.id);
	}
	if (what === 'color:default') return setBlockColor([at], null)(state, view.dispatch);
	if (what.startsWith('color:')) {
		const color = what.slice(6);
		return isBlockColor(color) && setBlockColor([at], color)(state, view.dispatch);
	}
	if (what === 'duplicate') return duplicateBlocks([at])(state, view.dispatch);
	if (what === 'above' || what === 'below') {
		const set = withGroupsAt(state.doc, [at]);
		return insertParagraph(what === 'above' ? set[0] : set[set.length - 1], what)(state, view.dispatch);
	}
	if (what === 'delete') return deleteBlocks([at])(state, view.dispatch);
	return false;
}

/** What a held block's menu calls it. */
const HELD_NAMES: Record<string, string> = { image: 'Image', video: 'Video', embed: 'Video', horizontal_rule: 'Divider', page: 'Page' };
export const heldName = (type: string): string => HELD_NAMES[type] ?? 'Block';
