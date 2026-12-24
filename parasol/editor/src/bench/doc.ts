/**
 * A long page for timing the editor: `benchDoc(n)` is saved JSON with `n` blocks on the
 * page, of every kind a real page mixes, in a fixed order so every run times the same page:
 * headings, paragraphs with marks and colours, bullet, numbered and to-do rows nested two deep,
 * paragraphs nested under rows, quotes holding a paragraph, a row and a nested line, code,
 * dividers. Pure: no DOM, so a Node script can make one too.
 *
 */

import { PICTURE } from './picture.palette';

type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[]; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[] };

const WORDS = 'the quick brown fox jumps over a lazy dog while seven bright owls watch from an old oak near the river bank'.split(' ');

/** A sentence of `count` words, starting at word `at`. */
function words(at: number, count: number): string {
	const out: string[] = [];
	for (let i = 0; i < count; i++) out.push(WORDS[(at + i * 7) % WORDS.length]);
	return out.join(' ');
}

const text = (t: string, marks?: Json['marks']): Json => (marks ? { type: 'text', text: t, marks } : { type: 'text', text: t });
const para = (i: number, depth = 0, color: string | null = null): Json => ({
	type: 'paragraph',
	attrs: { depth, ...(color ? { color } : {}) },
	content: [text(`${i}. ${words(i, 8)} `), text(words(i + 3, 2), [{ type: 'strong' }]), text(` ${words(i + 5, 6)} `), text('a link', [{ type: 'link', attrs: { href: 'https://example.com' } }]), text('.')],
});
const row = (i: number, kind: 'bullet' | 'ordered' | 'todo', depth: number): Json => ({
	type: 'flat_list_item',
	attrs: { kind, depth, checked: kind === 'todo' && i % 3 === 0 },
	content: [text(`${words(i, 6)} ${i}`)],
});

/** The page's block `i` (its kind cycles every 24 blocks). */
function block(i: number): Json {
	switch (i % 24) {
		case 0:
			return { type: 'heading', attrs: { level: 1 + ((i / 24) % 3) }, content: [text(`Section ${i / 24 + 1}`)] };
		case 1:
		case 2:
			return para(i);
		case 3:
			return row(i, 'bullet', 0);
		case 4:
			return row(i, 'bullet', 1);
		case 5:
			return row(i, 'bullet', 2);
		case 6:
			return para(i, 1);
		case 7:
			return row(i, 'bullet', 0);
		case 8:
			return para(i, 0, i % 48 === 8 ? 'blue' : 'orange_background');
		case 9:
		case 10:
			return row(i, 'ordered', 0);
		case 11:
			return row(i, 'ordered', 1);
		case 12:
			return row(i, 'ordered', 1);
		case 13:
			return row(i, 'ordered', 0);
		case 14:
			return para(i);
		case 15:
			return {
				type: 'blockquote',
				content: [para(i), row(i + 1, 'bullet', 0), para(i + 2, 1)],
			};
		case 16:
			return row(i, 'todo', 0);
		case 17:
			return row(i, 'todo', 1);
		case 18:
			return para(i);
		case 19:
			return { type: 'code_block', content: [text(`const x${i} = ${i};\nconsole.log(x${i});`)] };
		case 20:
			return para(i);
		case 21:
			return { type: 'horizontal_rule' };
		case 22:
			return { type: 'heading', attrs: { level: 3 }, content: [text(`Part ${i}`)] };
		default:
			return para(i);
	}
}


export type BenchDocOptions = {
	/** Pictures spread evenly through the page, in place of blocks (a real post has them). */
	pictures?: number;
};

/** A page of `n` blocks as saved JSON. */
export function benchDoc(n: number, options: BenchDocOptions = {}): Json {
	const pictures = Math.min(options.pictures ?? 0, n);
	const every = pictures ? n / pictures : 0;
	const content: Json[] = [];
	for (let i = 0; i < n; i++) {
		// Halfway into each stretch, so the first block stays a heading.
		const picture = every && Math.floor((i + every / 2) / every) !== Math.floor((i - 1 + every / 2) / every);
		content.push(picture ? { type: 'image', attrs: { src: PICTURE, alt: `Image ${i}` } } : block(i));
	}
	return { type: 'doc', content };
}

/** `n` blocks of the same mix as HTML, for a paste (the paste reads them as another app's page would hand them over). */
export function benchHTML(n: number, from = 1000): string {
	const out: string[] = [];
	for (let i = from; i < from + n; i++) {
		const b = block(i);
		const t = (b.content ?? []).map((c) => c.text ?? '').join('');
		if (b.type === 'heading') out.push(`<h2>${t}</h2>`);
		else if (b.type === 'flat_list_item') out.push(b.attrs?.kind === 'ordered' ? `<ol><li>${t}</li></ol>` : `<ul><li>${t}</li></ul>`);
		else if (b.type === 'blockquote') out.push(`<blockquote><p>${words(i, 10)}</p></blockquote>`);
		else if (b.type === 'code_block') out.push(`<pre><code>${t}</code></pre>`);
		else if (b.type === 'horizontal_rule') out.push('<hr>');
		else out.push(`<p>${t.replace(/ (\w+) (\w+) /, ' <b>$1 $2</b> ')}</p>`);
	}
	return out.join('');
}
