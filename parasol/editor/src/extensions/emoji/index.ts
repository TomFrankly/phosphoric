/**
 * The emoji picker on `:`: typing `:` after a space, a non-breaking
 * space or at the start of a line opens a list of emoji filtered by what's typed after it (`:tada`);
 * ↑ ↓ move, Enter or Tab picks, Escape closes it, and the pick replaces `:query` as one undo step.
 * Never mid-word, so `10:30`, `https://` and `Note:` stay text.
 *
 * This is the trigger, the keys and the insert; the list is the host's (ui/EmojiMenu.svelte, which
 * searches the kit's emoji, the IconPicker's source), connected with `connectEmojiMenu`, so this
 * file imports no Svelte. Off unless an editor asks for it (PageEditor's `emoji`).
 *
 * It's a short list at the caret, as Notion's and Slack's `:`, not a full picker.
 * A query that starts with a space, or holds two in a row, closes it (`a : b` is text).
 */
import { Plugin, PluginKey, TextSelection, type EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Extension } from '../../core/extension';
import { inStep, joinStep } from '../history';

/** The trigger: a `:` at a line's start or after a space, and the letters typed since. */
export const EMOJI_TRIGGER = /(?:^|[\s ]):([a-zA-Z0-9_+\-\s]*)$/;
/** Longer than this, it's not an emoji's name. */
const MAX_QUERY = 30;

/** The open `:query`: where its `:` is, where it ends (the caret), and what's typed after the `:`. */
export type EmojiQuery = { from: number; to: number; query: string };

/** What the menu shows: the query and where it is on screen, or null when closed. */
export type EmojiMenuState = (EmojiQuery & { box: { left: number; right: number; top: number; bottom: number } }) | null;

/** The host's list (ui/EmojiMenu.svelte): it hears where the query is, and gets the keys while it's open. */
export type EmojiMenuHost = {
	update(state: EmojiMenuState): void;
	/** ↑ ↓ Enter Tab while the list is open: true when it used the key. */
	key(event: KeyboardEvent): boolean;
};

/** The `:query` before the caret, or null. Not in code, not past a `:` dismissed with Escape. */
export function emojiQuery(state: EditorState, dismissed: number | null = null): EmojiQuery | null {
	const sel = state.selection;
	if (!(sel instanceof TextSelection) || !sel.empty) return null;
	const { $from } = sel;
	if (!$from.parent.isTextblock || $from.parent.type.spec.code) return null;
	if (state.schema.marks.code?.isInSet(state.storedMarks ?? $from.marks())) return null;
	const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
	const m = EMOJI_TRIGGER.exec(before);
	if (!m) return null;
	const query = m[1];
	if (query.length > MAX_QUERY || /^\s/.test(query) || /\s\s/.test(query)) return null;
	const from = $from.pos - query.length - 1;
	if (from === dismissed) return null;
	return { from, to: $from.pos, query };
}

type EmojiPluginState = { open: EmojiQuery | null; dismissed: number | null };
export const emojiKey = new PluginKey<EmojiPluginState>('emoji');

const hosts = new WeakMap<EditorView, EmojiMenuHost>();

/** Connects the list to an editor; the returned function disconnects it. */
export function connectEmojiMenu(view: EditorView, host: EmojiMenuHost): () => void {
	hosts.set(view, host);
	report(view);
	return () => {
		if (hosts.get(view) === host) hosts.delete(view);
	};
}

/** The open `:query`, if any. */
export const emojiOpen = (state: EditorState): EmojiQuery | null => emojiKey.getState(state)?.open ?? null;

function report(view: EditorView) {
	const host = hosts.get(view);
	if (!host) return;
	const open = view.hasFocus() ? emojiOpen(view.state) : null;
	if (!open) return host.update(null);
	const a = view.coordsAtPos(open.from);
	const b = view.coordsAtPos(open.to, -1);
	host.update({ ...open, box: { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) } });
}

/** Closes the list where it is: it opens again only at another `:`. */
export function dismissEmoji(view: EditorView) {
	const open = emojiOpen(view.state);
	if (open) view.dispatch(view.state.tr.setMeta(emojiKey, { dismissed: open.from }));
}

/**
 * Puts `emoji` in place of the `:query`, in the marks around it, as one undo step with the typed
 * `:` ("Insert emoji"), and keeps the caret after it.
 */
export function insertEmoji(view: EditorView, open: EmojiQuery, emoji: string) {
	inStep('Insert emoji', () => view.dispatch(joinStep(view.state.tr.insertText(emoji, open.from, open.to).scrollIntoView())));
	view.focus();
}

export function emojiPlugin(): Plugin<EmojiPluginState> {
	return new Plugin<EmojiPluginState>({
		key: emojiKey,
		state: {
			init: (): EmojiPluginState => ({ open: null, dismissed: null }),
			apply(tr, prev, _old, state) {
				const meta = tr.getMeta(emojiKey) as { dismissed: number } | undefined;
				let dismissed = meta ? meta.dismissed : prev.dismissed !== null && tr.docChanged ? tr.mapping.map(prev.dismissed) : prev.dismissed;
				const open = emojiQuery(state, dismissed);
				// Once the dismissed `:` is gone (deleted, or the caret left its query), it's forgotten.
				if (!open && dismissed !== null && !emojiQuery(state)) dismissed = null;
				return { open, dismissed };
			},
		},
		view: (view) => {
			const later = () => setTimeout(() => !view.isDestroyed && report(view));
			view.dom.addEventListener('blur', later);
			view.dom.addEventListener('focus', later);
			return {
				update: report,
				destroy() {
					view.dom.removeEventListener('blur', later);
					view.dom.removeEventListener('focus', later);
					hosts.get(view)?.update(null);
				},
			};
		},
		props: {
			handleKeyDown(view, event) {
				const open = emojiOpen(view.state);
				const host = hosts.get(view);
				if (!open || !host) return false;
				if (event.key === 'Escape') {
					dismissEmoji(view);
					return true;
				}
				return host.key(event);
			},
		},
	});
}

export const emoji: Extension = {
	name: 'emoji',
	requires: ['history'],
	// 500: the menus band (ARCHITECTURE.md), so ↑ ↓ Enter reach the list before any block's keys.
	plugins: () => [{ plugin: emojiPlugin(), priority: 500 }],
};
