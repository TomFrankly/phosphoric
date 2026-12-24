// The word count: what counts as a word, the selection's count, blocks not read again
// after a keystroke, and reports at most once per WORD_COUNT_WAIT ms.
import { TextSelection } from 'prosemirror-state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pageEditorExtensions } from '../../presets/page-editor';
import { br, bullet, doc, editorWith, p, strong, type } from '../../testing';
import { countWords, onWordCount, WORD_COUNT_WAIT, wordCount, wordCountOf, wordsIn, type WordCount } from '.';

const extensions = [...pageEditorExtensions, wordCount];

describe('wordsIn', () => {
	it.each([
		['', 0],
		['   ', 0],
		['one', 1],
		['one two  three', 3],
		["don't stop", 2],
		['well-known facts', 2],
		['pi is 3.14', 3],
		['Hello, world! — fine.', 3],
		['café naïve', 2],
		['日本語', 3],
		['I like 日本 food', 5],
	])('%j has %i words', (text, n) => expect(wordsIn(text)).toBe(n));
});

describe('the word count', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('counts the page, across marks, line breaks and lists', () => {
		const view = editorWith(doc(p('half', strong('bold'), ' word'), p('one', br(), 'two'), bullet('a list row')), { extensions });
		expect(wordCountOf(view.state)).toEqual({ words: 7, selected: 0 });
	});

	it('counts the selection', () => {
		const view = editorWith(doc(p('one two three'), p('four five')), { extensions });
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5, 17)));
		expect(wordCountOf(view.state)).toEqual({ words: 5, selected: 3 });
	});

	it('reads only the changed block again after a keystroke', () => {
		const view = editorWith(doc(p('one two'), p('three<>')), { extensions });
		// The first change gives every block its id; after that a keystroke changes only its own block.
		type(view, ' and');
		countWords(view.state.doc);
		const first = view.state.doc.child(0);
		const spy = vi.spyOn(first, 'textBetween');
		type(view, ' four');
		expect(countWords(view.state.doc)).toBe(5);
		expect(view.state.doc.child(0)).toBe(first);
		expect(spy).not.toHaveBeenCalled();
	});

	it('reports now, then once after a burst of typing, not on every key', () => {
		const view = editorWith(doc(p('one<>')), { extensions });
		const seen: WordCount[] = [];
		onWordCount(view, (c) => seen.push(c));
		expect(seen).toEqual([{ words: 1, selected: 0 }]);
		type(view, ' two');
		type(view, ' three');
		expect(seen).toHaveLength(1);
		vi.advanceTimersByTime(WORD_COUNT_WAIT);
		expect(seen).toEqual([
			{ words: 1, selected: 0 },
			{ words: 3, selected: 0 },
		]);
		// A caret move that changes neither count reports nothing.
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
		vi.advanceTimersByTime(WORD_COUNT_WAIT);
		expect(seen).toHaveLength(2);
	});
});
