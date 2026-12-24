// A typed web address links itself when a space follows it (extensions/link/autolink.ts), and
// Alt+Enter opens the link at the caret.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { check, code, doc, editorWith, expectAfter, inlineCode, link, p, press, type Case } from '../testing';
import { trimTrailing } from '../extensions/link/autolink';

const typing = (text: string) => [{ type: text }];

describe('autolink', () => {
	const cases: Case[] = [
		['https:// address then a space', doc(p('<>')), typing('go https://example.com/a?b=1 '), doc(p('go ', link('https://example.com/a?b=1', 'https://example.com/a?b=1'), ' <>'))],
		['www. address gets https://', doc(p('<>')), typing('www.example.com '), doc(p(link('https://www.example.com', 'www.example.com'), ' <>'))],
		['a full stop after it stays text', doc(p('<>')), typing('see https://a.io. '), doc(p('see ', link('https://a.io', 'https://a.io'), '. <>'))],
		['in brackets, the closing bracket stays text', doc(p('<>')), typing('(https://a.io) '), doc(p('(', link('https://a.io', 'https://a.io'), ') <>'))],
		['what follows is plain', doc(p('<>')), typing('https://a.io b'), doc(p(link('https://a.io', 'https://a.io'), ' b<>'))],
		['no dotted host: no link', doc(p('<>')), typing('http://localhost '), doc(p('http://localhost <>'))],
		['a bare domain without www.: no link', doc(p('<>')), typing('example.com '), doc(p('example.com <>'))],
		['not in a code block', doc(code('<>')), typing('https://a.io '), doc(code('https://a.io <>'))],
	];
	it.each(cases)('%s', check);

	it('not in inline code', () => {
		expectAfter(doc(p(inlineCode('https://a.io<>'))), typing(' '), doc(p(inlineCode('https://a.io'), ' <>')));
	});

	it('Backspace right after takes the link back', () => {
		expectAfter(doc(p('<>')), [...typing('https://a.io '), 'Backspace'], doc(p('https://a.io <>')));
	});

	it('the autolink option turns it off', () => {
		expectAfter(doc(p('<>')), typing('https://a.io '), doc(p('https://a.io <>')), { editor: { autolink: false } });
	});

	it('keeps a bracket the address opened (Wikipedia)', () => {
		expect(trimTrailing('https://en.wikipedia.org/wiki/Foo_(bar)')).toBe('https://en.wikipedia.org/wiki/Foo_(bar)');
		expect(trimTrailing('https://a.io/x),')).toBe('https://a.io/x');
	});
});

describe('Alt+Enter opens the link', () => {
	afterEach(() => vi.restoreAllMocks());

	it('at the caret in a link', () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null);
		const view = editorWith(doc(p('a ', link('https://a.io', 'li<>nk'))));
		expect(press(view, 'Alt-Enter')).toBe(true);
		expect(open).toHaveBeenCalledWith('https://a.io', '_blank', 'noopener,noreferrer');
	});

	it('elsewhere the key goes on', () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null);
		const view = editorWith(doc(p('ab<>')));
		press(view, 'Alt-Enter');
		expect(open).not.toHaveBeenCalled();
	});
});

describe('the link field holds the selection', () => {
	it('marks the selected text, then lets it go', async () => {
		const { holdSelection } = await import('../extensions/link');
		const view = editorWith(doc(p('a <a>bc<b> d')));
		holdSelection(view, true);
		expect(view.dom.querySelectorAll('.pm-link-hold').length).toBe(1);
		expect(view.dom.querySelector('.pm-link-hold')?.textContent).toBe('bc');
		holdSelection(view, false);
		expect(view.dom.querySelectorAll('.pm-link-hold').length).toBe(0);
	});
});
