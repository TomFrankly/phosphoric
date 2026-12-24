// A press below the last block: the caret goes on a line at the end of the page. The press
// itself needs layout, so its hit test is in Playwright (apps/catalog/tests/editor.spec.ts).
import { describe, it } from 'vitest';
import { check, code, doc, h1, img, p, type Case } from '../../testing';
import { lineAtEnd } from './click-below';

describe('a line at the end of the page', () => {
	const cases: Case[] = [
		['after text: a new paragraph', doc(p('<>a'), p('b')), lineAtEnd, doc(p('a'), p('b'), p('<>'))],
		['after an empty paragraph: that one, no new line', doc(p('<>a'), p('')), lineAtEnd, doc(p('a'), p('<>'))],
		['after an empty heading: that one', doc(p('<>a'), h1('')), lineAtEnd, doc(p('a'), h1('<>'))],
		['after an empty code block: a new paragraph', doc(p('<>a'), code('')), lineAtEnd, doc(p('a'), code(''), p('<>'))],
		['after a picture: a new paragraph', doc(p('<>a'), img()), lineAtEnd, doc(p('a'), img(), p('<>'))],
	];
	it.each(cases)('%s', check);
});
