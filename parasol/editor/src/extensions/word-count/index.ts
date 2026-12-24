/**
 * Word count: how many words the page holds and how many are selected, for a status line
 * (`@parasolui/ui/writing`'s WritingStatus) or a target.
 *
 * Counting never reads the whole page on a keystroke. A block's count is kept with the block
 * itself (ProseMirror's nodes never change, and a change makes new nodes only along its path), so
 * after typing only the changed block is read again and the rest are added up from what was kept.
 * And the count is reported at most once per `WORD_COUNT_WAIT` ms, after the change, not on it.
 *
 * Words are counted as Google Docs and Word count them: runs of letters and digits, with ' ’ - .
 * inside a word keeping it one (don't, well-known, 3.14); each Chinese or Japanese character is a
 * word.
 */
import type { Node } from 'prosemirror-model';
import { Plugin, type EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Extension } from '../../core/extension';

export type WordCount = {
	/** Words in the page. */
	words: number;
	/** Words in the selection; 0 when nothing is selected. */
	selected: number;
};

const CJK = String.raw`\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}`;
const LETTER = String.raw`(?:(?![${CJK}])[\p{L}\p{N}\p{M}])`;
const WORD = new RegExp(String.raw`[${CJK}]|${LETTER}+(?:['’.\-]${LETTER}+)*`, 'gu');

/** The words in a piece of plain text. */
export function wordsIn(text: string): number {
	let n = 0;
	WORD.lastIndex = 0;
	while (WORD.exec(text)) n++;
	return n;
}

const kept = new WeakMap<Node, number>();

/** The words in a node and everything in it. A block not changed since it was last counted isn't read again. */
export function countWords(node: Node): number {
	const hit = kept.get(node);
	if (hit !== undefined) return hit;
	let n = 0;
	// A line break or a mention is a space between words.
	if (node.isTextblock) n = wordsIn(node.textBetween(0, node.content.size, ' ', ' '));
	else if (node.isText) n = wordsIn(node.text ?? '');
	else node.forEach((child) => (n += countWords(child)));
	kept.set(node, n);
	return n;
}

/** The page's words and the selection's, now. */
export function wordCountOf(state: EditorState): WordCount {
	const { doc, selection } = state;
	const words = countWords(doc);
	if (selection.empty) return { words, selected: 0 };
	const whole = selection.from <= 1 && selection.to >= doc.content.size - 1;
	return { words, selected: whole ? words : wordsIn(doc.textBetween(selection.from, selection.to, ' ', ' ')) };
}

/** At most one report per this many ms while the page changes. */
export const WORD_COUNT_WAIT = 100;

type Listener = (count: WordCount) => void;
const listeners = new WeakMap<EditorView, Set<Listener>>();
const last = new WeakMap<EditorView, WordCount>();

/**
 * Calls `fn` with `view`'s count now, then whenever it changes (at most once per
 * `WORD_COUNT_WAIT` ms). The editor needs the `wordCount` extension (PageEditor's `onwords` adds it).
 * Returns the way to stop.
 */
export function onWordCount(view: EditorView, fn: Listener): () => void {
	const set = listeners.get(view) ?? new Set();
	listeners.set(view, set);
	set.add(fn);
	const now = wordCountOf(view.state);
	last.set(view, now);
	fn(now);
	return () => void set.delete(fn);
}

function wordCountPlugin(wait: number): Plugin {
	return new Plugin({
		view(view) {
			let timer: ReturnType<typeof setTimeout> | undefined;
			const report = () => {
				timer = undefined;
				if (view.isDestroyed) return;
				const now = wordCountOf(view.state);
				const was = last.get(view);
				if (was && was.words === now.words && was.selected === now.selected) return;
				last.set(view, now);
				listeners.get(view)?.forEach((fn) => fn(now));
			};
			return {
				update(view, prev) {
					if (view.state.doc === prev.doc && view.state.selection.eq(prev.selection)) return;
					// Not on every key: once the first change has waited, with whatever came after it.
					timer ??= setTimeout(report, wait);
				},
				destroy() {
					clearTimeout(timer);
				},
			};
		},
	});
}

/** Reports the page's word count to `onWordCount`'s listeners. Inert without one. */
export const wordCount: Extension = {
	name: 'word-count',
	plugins: () => [{ plugin: wordCountPlugin(WORD_COUNT_WAIT), priority: -200 }],
};
