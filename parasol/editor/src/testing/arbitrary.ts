/**
 * Random pages for property tests: a seeded generator over the whole page schema (every block,
 * mark and attribute, nested containers, awkward text), a runner that shrinks a failing page to
 * the smallest one that still fails, and helpers to compare pages. No dependency: the same seed
 * makes the same page, so a failure's seed is all it takes to see it again.
 */
import type { Node, Schema } from 'prosemirror-model';
import { docJSON, readDoc } from '../model/read';

export type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[]; marks?: { type: string; attrs?: Record<string, unknown> }[]; text?: string };

/** A repeatable random source (mulberry32). */
export class Rng {
	private a: number;
	constructor(seed: number) {
		this.a = (seed * 2654435761) >>> 0;
	}
	next(): number {
		this.a = (this.a + 0x6d2b79f5) >>> 0;
		let t = this.a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	}
	int(n: number): number {
		return Math.floor(this.next() * n);
	}
	chance(p: number): boolean {
		return this.next() < p;
	}
	pick<T>(list: readonly T[]): T {
		return list[this.int(list.length)];
	}
}

/** Ordinary words. */
export const PLAIN = ['alpha', 'beta', 'gamma', 'delta one', 'the end', 'x', 'Zed 42', 'naïve café', '日本語', 'مرحبا بكم', '👩‍👩‍👧 family', 'a, b; c', 'it’s'];
/** Text that reads as something else in Markdown or HTML. */
export const AWKWARD = [
	'*star*', '**bold**', '_under_', 'snake_case_word', '~~no~~', '`tick`', '``', '[a](b)', '![a](b)', '[x]', '[^1]', '[[Note]]', '# hash', '#tag', '- dash', '+ plus', '1. one', '2) two', '> quote',
	'---', '***', '===', '```', '~~~', '| a | b |', '|', 'a|b', '\\', '\\\\', '\\n', '<b>x</b>', '<br>', '</details>', '<details>', '<summary>', '<u>', '<!-- c -->', '&amp;', '&lt;', '&nbsp;', '{x=1}', '{#id}', '::name[x]', ':::', '::::columns', ':::column',
	'==hi==', 'a == b', '[!NOTE]', '[ ] box', 'https://example.com/a_b_c', 'me@example.com', '$x^2$', '%%c%%', '{{name}}', '@me', '!', '(', ')', '"q"', "'", '<', '>', 'a<b>c', 'h1>', '<h2>t</h2>', '    four', '\ttab', 'x  ', '  x', 'a  b', '\u00a0', '\u200b', '\u200d', '\ufeff', '\u2028',
];

export type Making = {
	/** Text to draw from. */
	words?: readonly string[];
	/** Blocks and inline nodes to leave out. */
	without?: readonly string[];
	/** The most blocks on the page. */
	most?: number;
	/**
	 * Leaves out what Markdown is already known not to bring back (each has a test of its own in
	 * behaviour/loss-markdown-write.test.ts), so a run looks for anything else: breaks and spaces at
	 * a block's edges, empty blocks, a fence indented in code, bold touching italic, notes not last.
	 */
	tame?: boolean;
	/** Marks to leave out. */
	withoutMarks?: readonly string[];
};

const COLORS = ['red', 'blue', 'yellow', 'gray'];
const KINDS = ['note', 'tip', 'important', 'warning', 'caution'];

/** One random page as saved JSON (not normalized: depths may be anything a person could make). */
export function randomPage(rng: Rng, o: Making = {}): Json {
	const words = (o.words ?? [...PLAIN, ...PLAIN, ...AWKWARD]).filter((w) => !o.tame || !w.startsWith(':::'));
	const no = new Set([...(o.without ?? []), ...(o.tame ? ['footnote'] : [])]);
	const noMark = new Set([...(o.withoutMarks ?? []), ...(o.tame ? ['em', 'highlight'] : [])]);
	const text = () => {
		const n = 1 + rng.int(3);
		return Array.from({ length: n }, () => rng.pick(words)).join(rng.pick([' ', ' ', '']));
	};
	const marks = () => {
		if (rng.chance(0.55)) return undefined;
		const all = ['strong', 'em', 'underline', 'strikethrough', 'code', 'link', 'textColor', 'highlight'].filter((m) => !noMark.has(m));
		const names = [...new Set(Array.from({ length: 1 + rng.int(3) }, () => rng.pick(all)))];
		return names.map((type) =>
			type === 'link' ? { type, attrs: { href: rng.pick(['https://example.com', 'https://example.com/a(b)c', 'cells.md', 'https://e.com/a b', '#x', 'mailto:me@e.com', 'https://e.com/?q=(x)&y="z"']), attributes: rng.chance(0.2) ? '{rel="nofollow"}' : null } }
			: type === 'textColor' || type === 'highlight' ? { type, attrs: { color: rng.pick(COLORS) } }
			: { type },
		);
	};
	const inlineAtoms = (['hard_break', 'mention', 'inline_image', 'footnote_ref'] as const).filter((t) => !no.has(t));
	const inline = (): Json[] => {
		if (o.tame) return [{ type: 'text', text: 'w' }, ...pieces(), { type: 'text', text: 'w' }];
		return pieces();
	};
	const pieces = (atoms = true): Json[] => {
		const out: Json[] = [];
		const n = rng.chance(0.1) ? 0 : 1 + rng.int(4);
		for (let i = 0; i < n; i++) {
			if (atoms && inlineAtoms.length && rng.chance(0.2)) {
				const type = rng.pick(inlineAtoms);
				if (type === 'hard_break') out.push({ type });
				else if (type === 'mention') out.push({ type, attrs: rng.pick([{ id: 'note:1', label: 'A page' }, { id: 'x', label: 'x ] y' }, { id: 'date:2026-01-02', label: 'Fri, Jan 2' }]) });
				else if (type === 'footnote_ref') out.push({ type, attrs: { label: '1' } });
				else out.push({ type, attrs: { src: 'https://e.com/i.png', alt: rng.pick(['', 'alt', 'a ] b']), title: rng.pick([null, 'T']) } });
				continue;
			}
			const m = marks();
			out.push({ type: 'text', text: text(), ...(m && { marks: m }) });
		}
		return out;
	};
	const common = () => ({ ...(rng.chance(0.35) && { depth: rng.int(4) }), ...(rng.chance(0.1) && { color: rng.pick(COLORS) }) });
	const paragraph = (): Json => ({ type: 'paragraph', content: inline() });
	const blocks = (most: number, level: number): Json[] => Array.from({ length: 1 + rng.int(most) }, () => block(level));
	const block = (level: number): Json => {
		const leafs = ['paragraph', 'paragraph', 'paragraph', 'heading', 'flat_list_item', 'flat_list_item', 'flat_list_item', 'code_block', 'horizontal_rule', 'image', 'video', 'embed', 'page', 'database'];
		const holders = ['blockquote', 'toggle', 'callout', 'column_list', 'table'];
		const extras = ['directive', 'html_comment', 'footnote'];
		const kinds = [...leafs, ...(level < 3 ? holders : []), ...(level === 0 ? extras : [])].filter((k) => !no.has(k));
		const type = rng.pick(kinds);
		const attrs: Record<string, unknown> = common();
		switch (type) {
			case 'paragraph':
				return { type, attrs, content: inline() };
			case 'footnote':
				return { type, attrs: { label: rng.pick(['1', '2', 'n']) }, content: inline() };
			case 'heading':
				return { type, attrs: { ...attrs, level: 1 + rng.int(3), ...(rng.chance(0.1) && { attributes: ' {#id}' }) }, content: inline() };
			case 'flat_list_item':
				return { type, attrs: { ...attrs, kind: rng.pick(['bullet', 'ordered', 'todo']), checked: rng.chance(0.3) }, content: inline() };
			case 'code_block': {
				const code = o.tame ? rng.pick(['let a = 1', 'a\n\nb', '```\nx\n```', '~~~', '</details>', ':::', '> q\n- l', '\ta\n  b']) : rng.pick(['', 'let a = 1', 'a\n\nb', '```\nx\n```', '  ```\n  y', '\tif (x) {\n\t\ty()\n\t}', 'a\n', '\n', '~~~', '</details>', ':::', '> q\n- l', '   ']);
				return { type, attrs: { ...attrs, language: rng.pick(['', 'ts', 'python']), ...(rng.chance(0.1) && { wrap: false }) }, ...(code && { content: [{ type: 'text', text: code }] }) };
			}
			case 'image':
				return { type, attrs: { ...attrs, src: rng.pick(['https://e.com/a.png', 'media/a b.png', '/api/media/x.webp']), alt: rng.pick(['', 'A cat', 'x ] y', '*a*']), ...(rng.chance(0.3) && { width: 50 }), ...(rng.chance(0.3) && { caption: rng.pick(['Cap', 'A "q" cap', '*c*']) }), ...(rng.chance(0.2) && { link: 'https://e.com' }) } };
			case 'video':
				return { type, attrs: { ...attrs, src: 'https://e.com/a.mp4', ...(rng.chance(0.3) ? { loop: true, alt: 'spin' } : rng.chance(0.4) ? { title: 'Clip', poster: 'p.jpg', width: 640, height: 480 } : {}) } };
			case 'embed':
				return { type, attrs: { ...attrs, href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', ...(rng.chance(0.3) && { title: 'Song' }) } };
			case 'page':
				return { type, attrs: { ...attrs, page: rng.pick(['p1', 'p2']), title: rng.pick(['Page', 'x [y]']) } };
			case 'database':
				return { type, attrs: { ...attrs, database: 'db1', title: rng.pick(['', 'Tasks']), default: '', pending: '' }, content: [{ type: 'database_tab', attrs: { view: 'v1', name: rng.pick(['', 'Board']) } }] };
			case 'directive':
				return { type, attrs: { ...attrs, name: 'youtube', label: rng.pick([null, 'x']), attributes: rng.pick([null, '{a=1}']) } };
			case 'html_comment':
				return { type, attrs: { ...attrs, source: rng.pick(['<!--more-->', '<!-- a\nb -->']) } };
			case 'blockquote':
				return { type, attrs: { ...attrs, ...(rng.chance(0.1) && { size: 'large' }) }, content: blocks(3, level + 1) };
			case 'callout':
				return { type, attrs: { ...attrs, kind: rng.pick([null, ...KINDS]), ...(rng.chance(0.2) && { summary: 'Title' }) }, content: blocks(3, level + 1) };
			case 'toggle':
				return { type, attrs, content: [{ type: 'toggle_summary', attrs: { heading: rng.chance(0.2) ? 1 + rng.int(3) : 0 }, content: inline() }, ...(rng.chance(0.2) ? [] : blocks(3, level + 1))] };
			case 'column_list':
				return { type, attrs, content: Array.from({ length: 2 + rng.int(2) }, () => ({ type: 'column', attrs: { width: rng.pick([1, 1, 1, 2]) }, content: blocks(2, level + 1) })) };
			case 'table': {
				const cols = 1 + rng.int(3);
				const head = rng.chance(0.6);
				return { type, attrs, content: Array.from({ length: 1 + rng.int(3) }, (_, r) => ({ type: 'table_row', content: Array.from({ length: cols }, () => ({ type: head && r === 0 ? 'table_header' : 'table_cell', attrs: { align: rng.pick([null, null, 'left', 'center', 'right']) }, content: rng.chance(0.15) ? [paragraph(), paragraph()] : [paragraph()] })) })) };
			}
		}
		return { type, attrs };
	};
	return { type: 'doc', content: blocks(o.most ?? 6, 0) };
}

/** Thrown for a page the schema can't hold as it is (a cut the shrinker tried): not a failure. */
export class NotAPage extends Error {}

/** The page the JSON opens as, as an editor would read it; only pages this schema holds whole. */
export function pageOf(schema: Schema, json: Json): Node {
	const warn = console.warn;
	console.warn = () => {};
	try {
		const read = readDoc(schema, json);
		if (read.kept || read.readOnly) throw new NotAPage();
		return read.doc;
	} finally {
		console.warn = warn;
	}
}

/** Smaller versions of a page's JSON, the biggest cuts first. */
function* smaller(json: Json): Generator<Json> {
	const kids = json.content;
	if (kids) {
		for (let i = 0; i < kids.length; i++) {
			yield { ...json, content: [...kids.slice(0, i), ...kids.slice(i + 1)] };
			// A block replaced by what it holds.
			if (kids[i].content && json.type === 'doc') yield { ...json, content: [...kids.slice(0, i), ...kids[i].content!, ...kids.slice(i + 1)] };
		}
		for (let i = 0; i < kids.length; i++) for (const k of smaller(kids[i])) yield { ...json, content: [...kids.slice(0, i), k, ...kids.slice(i + 1)] };
	}
	if (json.marks?.length) for (let i = 0; i < json.marks.length; i++) yield { ...json, marks: json.marks.filter((_, k) => k !== i) };
	if (json.attrs) for (const k of Object.keys(json.attrs)) if (!['src', 'href', 'type', 'level', 'kind', 'label', 'page', 'name', 'source', 'color', 'id', 'title', 'view', 'database'].includes(k)) yield { ...json, attrs: Object.fromEntries(Object.entries(json.attrs).filter(([key]) => key !== k)) };
	if (json.text && json.text.length > 1) {
		// By whole characters, so a cut never leaves half of one.
		const c = [...json.text];
		const cuts = c.length > 1 ? [c.slice(0, Math.ceil(c.length / 2)), c.slice(Math.floor(c.length / 2)), c.slice(1), c.slice(0, -1)] : [];
		for (const cut of cuts) yield { ...json, text: cut.join('') };
		if (json.text !== 'a') yield { ...json, text: 'a' };
	}
}

/** The smallest page found that still fails `fails` (which says what's wrong, or null). */
export function shrinkPage(json: Json, fails: (j: Json) => string | null, budget = 1500): { json: Json; why: string } {
	let best = json;
	let why = fails(json)!;
	for (let going = true; going && budget > 0; ) {
		going = false;
		for (const next of smaller(best)) {
			if (--budget <= 0) break;
			let w: string | null = null;
			try {
				w = fails(next);
			} catch {
				w = null;
			}
			if (w) {
				best = next;
				why = w;
				going = true;
				break;
			}
		}
	}
	return { json: best, why };
}

/** `shrinkPage` for a check that waits. */
export async function shrinkPageLater(json: Json, fails: (j: Json) => Promise<string | null>, budget = 400): Promise<{ json: Json; why: string }> {
	let best = { json, why: (await fails(json))! };
	for (let going = true; going && budget > 0; ) {
		going = false;
		for (const next of smaller(best.json)) {
			if (--budget <= 0) break;
			const why: string | null = await fails(next).catch((): null => null);
			if (!why) continue;
			best = { json: next, why };
			going = true;
			break;
		}
	}
	return best;
}

export type Failure = { seed: number; json: Json; why: string };

/** Runs `fails` on `runs` random pages; each failure comes shrunk, with its seed. Stops after `stopAfter`. */
export function search(runs: number, make: (rng: Rng) => Json, fails: (j: Json) => string | null, { from = 1, stopAfter = 1 } = {}): Failure[] {
	const out: Failure[] = [];
	for (let seed = from; seed < from + runs; seed++) {
		const json = make(new Rng(seed));
		const guarded = (j: Json): string | null => {
			try {
				return fails(j);
			} catch (e) {
				if (e instanceof NotAPage) return null;
				return `throws ${(e as Error).message}`;
			}
		};
		if (!guarded(json)) continue;
		out.push({ seed, ...shrinkPage(json, guarded) });
		if (out.length >= stopAfter) break;
	}
	return out;
}

/** What to print for a failure. */
export const said = (f: Failure[]): string => f.map((x) => `seed ${x.seed}: ${x.why}\n${JSON.stringify(x.json)}`).join('\n\n');

/** A page's JSON with some attributes left out everywhere (block ids by default). */
export function without(json: unknown, keys: readonly string[] = ['id']): unknown {
	if (Array.isArray(json)) return json.map((j) => without(j, keys));
	if (typeof json !== 'object' || json === null) return json;
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(json)) {
		if (k === 'attrs' && v && typeof v === 'object') {
			const attrs = Object.fromEntries(Object.entries(v as object).filter(([a]) => !keys.includes(a)));
			if (Object.keys(attrs).length) out.attrs = attrs;
		} else out[k] = without(v, keys);
	}
	return out;
}

/** Everything on the page a person wrote, in order: text, and what its atoms say (addresses, captions, labels). */
export function written(node: Node): string {
	const out: string[] = [];
	const say = (n: Node): void => {
		if (n.isText) return void out.push(n.text!);
		for (const k of ['src', 'href', 'alt', 'caption', 'title', 'summary', 'label', 'page', 'source', 'poster', 'link'] as const) if (typeof n.attrs[k] === 'string' && n.attrs[k] && !(n.type.name === 'embed' && k === 'alt')) out.push(`⟨${k}:${n.attrs[k]}⟩`);
		n.forEach(say);
	};
	say(node);
	return out.join('');
}

/** `written` without white space, which Markdown and HTML fold. */
export const inked = (node: Node): string => written(node).replace(/[\s\u200b\ufeff\u2028]+/g, '');

export const savedJSON = (node: Node): Json => docJSON(node) as Json;
