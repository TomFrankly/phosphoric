// Pasting through the view's own paste event:
// Markdown text, addresses, HTML fitted to where it lands, and code. The pure pieces have
// their own tests (pasteFit.test.ts, clipboard.test.ts); these go through every paste plugin in
// order, as a real paste does. `it.fails` rows are targets: flip them to `it` once built.
import { describe, it } from 'vitest';
import { bullet, check, code, doc, embed, h1, h2, hr, img, link, numbered, p, quote, strong, todo, toggle, type Built, type Case } from '../testing';

const text = (t: string) => ({ paste: { text: t } });
const html = (h: string, t = '') => ({ paste: { html: h, text: t } });
/** A built code block in a language. */
const inLanguage = (language: string, b: Built): Built => ({ nodes: [b.nodes[0].type.create({ ...b.nodes[0].attrs, language }, b.nodes[0].content)], tags: b.tags });

describe('Markdown text', () => {
	const cases: Case[] = [
		['becomes blocks in place of an empty line', doc(p('<>')), text('# T\n\n- a\n  - b'), doc(h1('T'), bullet('a'), bullet(1, 'b<>'))],
		['every block kind', doc(p('<>')), text('## H\n- [x] done\n- [ ] not\n1. one\n> q\n---\n```\nx = 1\n```'), doc(h2('H'), todo(true, 'done'), todo('not'), numbered('one'), quote(p('q')), hr(), code('x = 1<>'))],
		['depth steps one level at a time', doc(p('<>')), text('- a\n        - b'), doc(bullet('a'), bullet(1, 'b<>'))],
		['a picture on its own line', doc(p('x'), p('<>')), text('![cat](https://x.com/c.png)\n\n**after**'), doc(p('x'), img('https://x.com/c.png', 'cat'), p(strong('after'), '<>'))],
		['goes after the block the caret is in, when it has text', doc(p('a<>b')), text('- x\n- y'), doc(p('ab'), bullet('x'), bullet('y<>'))],
		['one paragraph joins the line, with its marks', doc(p('x<>y')), text('**b** c'), doc(p('x', strong('b'), ' c<>y'))],
		['plain text that isn’t Markdown is plain text', doc(p('a<>')), text('plain words'), doc(p('aplain words<>'))],
		// Lists inside quotes.
		['rows into an empty quote line: in the quote, in place of the line', doc(quote(p('<>'))), text('- a\n- b'), doc(quote(bullet('a'), bullet('b<>')))],
		// Smart list paste: rows take the depth of the row they replace.
		['rows into an empty nested row: at its depth', doc(bullet('x'), bullet(1, '<>')), text('- a\n- b'), doc(bullet('x'), bullet(1, 'a'), bullet(1, 'b<>'))],
		// The Markdown test once wanted a marker at the very start of a line, so a list indented
		// throughout (copied out of code or a reply) pasted as plain lines.
		['a list indented throughout is still a list, starting at the top', doc(p('<>')), text('    - a\n      - b'), doc(bullet('a'), bullet(1, 'b<>'))],
		['1) rows are numbered rows', doc(p('<>')), text('1) a\n2) b'), doc(numbered('a'), numbered('b<>'))],
		['• rows are bullets', doc(p('<>')), text('• a\n• b'), doc(bullet('a'), bullet('b<>'))],
		['☐ and ☑ rows are to-dos', doc(p('<>')), text('☐ a\n☑ b'), doc(todo('a'), todo(true, 'b<>'))],
		['tabs and a 1. row’s three-space indent both nest one level', doc(p('<>')), text('1. a\n   - b\n\t\t- c'), doc(numbered('a'), bullet(1, 'b'), bullet(2, 'c<>'))],
		['rows into a row with text: the first joins it, the rest follow at depths relative to it', doc(bullet('p'), bullet(1, 'x<>')), text('- a\n  - b\n- c'), doc(bullet('p'), bullet(1, 'xa<>'), bullet(2, 'b'), bullet(1, 'c'))],
		['plain lines into a row: rows of its kind', doc(todo('x<>')), text('a\nb\n  c'), doc(todo('xa<>'), todo('b'), todo(1, 'c'))],
		['a fence keeps its text, and an unclosed one runs to the end', doc(p('<>')), text('```js\nlet a\n'), doc(inLanguage('js', code('let a\n<>')))],
		['a <details> toggle: a toggle with its blocks (a line after it, as after a quote)', doc(p('<>')), text('<details>\n<summary>More</summary>\n\n- a\n</details>'), doc(toggle('More', bullet('a')), p('<>'))],
	];
	it.each(cases)('%s', check);
});

describe('web addresses', () => {
	const cases: Case[] = [
		['over selected text: links it', doc(p('<a>word<b>')), text('https://x.com'), doc(p('<a>', link('https://x.com', 'word'), '<b>'))],
		['at the caret: a link with the address as its text', doc(p('see <>')), text('https://x.com'), doc(p('see ', link('https://x.com', 'https://x.com'), '<>'))],
		['www. gets https://', doc(p('see <>')), text('www.x.com'), doc(p('see ', link('https://www.x.com', 'www.x.com'), '<>'))],
		['a video page on an empty line: a player, and a line under it', doc(p('<>')), text('https://youtu.be/abcdefgh'), doc(embed('https://youtu.be/abcdefgh'), p('<>'))],
		['a picture’s address on an empty line: the picture', doc(p('<>')), text('https://x.com/a.png'), doc(img('https://x.com/a.png'), p('<>'))],
		['a picture’s address in text: a link', doc(p('a <>')), text('https://x.com/a.png'), doc(p('a ', link('https://x.com/a.png', 'https://x.com/a.png'), '<>'))],
		['in code: the address as text', doc(code('<>')), text('https://x.com'), doc(code('https://x.com<>'))],
	];
	it.each(cases)('%s', check);
});

describe('HTML from another app, fitted to where it lands', () => {
	const cases: Case[] = [
		['nested lists into an empty line: flat rows', doc(p('<>')), html('<ul><li>a<ul><li>b</li></ul></li></ul>', 'a b'), doc(bullet('a'), bullet(1, 'b<>'))],
		['numbered lists and to-dos', doc(p('<>')), html('<ol><li>one</li></ol><ul><li><input type="checkbox" checked>done</li></ul>'), doc(numbered('one'), todo(true, 'done<>'))],
		['into a list row: keeps the row’s kind and depth; nested rows stay under it, and what follows lands beside it', doc(bullet('x'), bullet(1, 'a<>b')), html('<ul><li>X<ul><li>Y</li></ul></li></ul><p>z</p>', 'X'), doc(bullet('x'), bullet(1, 'aX<>b'), bullet(2, 'Y'), p(1, 'z'))],
		['into a heading: keeps it a heading, the rest follows', doc(h1('Ti<>')), html('<p>tle</p><p>more</p>', 'tle more'), doc(h1('Title<>'), p('more'))],
		['into a paragraph with text: stays a paragraph', doc(p('a<>b')), html('<ul><li>X</li></ul>', 'X'), doc(p('aX<>b'))],
		['into an empty paragraph: takes the pasted type', doc(p('<>')), html('<h2>T</h2>', 'T'), doc(h2('T<>'))],
		['into a quote: merges into the quote’s line', doc(quote(p('a<>'))), html('<h1>X</h1>', 'X'), doc(quote(p('aX<>')))],
		['rich HTML wins over the Markdown in its text', doc(p('<>')), html('<p><strong>b</strong></p>', '**b**'), doc(p(strong('b'), '<>'))],
		['scripts are dropped', doc(p('<>')), html('<p>a<script>alert(1)</script></p><h2>T</h2>', 'a'), doc(p('a'), h2('T<>'))],
		['javascript: links stay text', doc(p('<>')), html('<p><a href="javascript:alert(1)">x</a></p>', 'x'), doc(p('x<>'))],
	];
	it.each(cases)('%s', check);
});

describe('into code', () => {
	const cases: Case[] = [
		['Markdown stays characters', doc(code('a<>b')), text('**x**'), doc(code('a**x**<>b'))],
		// Paste into code strips ``` fences.
		['``` fences into code are dropped, an empty block taking their language', doc(code('<>')), text('```js\nx\n```'), doc(inLanguage('js', code('x<>')))],
		['HTML is its text', doc(code('<>')), html('<p><strong>a</strong></p>', 'a\nb'), doc(code('a\nb<>'))],
	];
	it.each(cases)('%s', check);
});

describe('target', () => {
	it.todo('a URL paste offers Paste URL / Link preview / Embed (menu decision)');
});
