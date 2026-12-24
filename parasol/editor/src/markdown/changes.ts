/**
 * What a save would change in a Markdown file: the file against what `writeMarkdown` makes of it,
 * line by line. Loaded by `markdownChanges` (index.ts) when an app first asks.
 */
import type { Schema } from 'prosemirror-model';
import { fromMarkdown, type ReadOptions } from './read';
import { markdownFormat, writeMarkdown } from './write';

export type MarkdownChange = {
	/** The first line of the file it touches, counted from 1 (where the lines would go in, for ones only added). */
	line: number;
	/** The file's lines, and what a save would put there. */
	before: string[];
	after: string[];
};

export type MarkdownChanges = {
	/** Each run of lines a save would write another way, in order. Empty: the save writes the file as it is. */
	changes: MarkdownChange[];
	/** Words and numbers of the file that the save wouldn't have, once for each time one is missing. Empty: only the way it's written changes. */
	lost: string[];
};

/** Past this many differing lines a run is given as one change: finding the smallest set isn't worth the wait. */
const MOST = 2000;

/** The lines the two share, as pairs of indexes (Myers' shortest edit). */
function shared(a: string[], b: string[]): [number, number][] {
	const max = a.length + b.length;
	const trace: Map<number, number>[] = [];
	let v = new Map<number, number>([[1, 0]]);
	for (let d = 0; d <= Math.min(max, MOST); d++) {
		const next = new Map(v);
		for (let k = -d; k <= d; k += 2) {
			let x = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1)) ? (v.get(k + 1) ?? 0) : (v.get(k - 1) ?? 0) + 1;
			while (x < a.length && x - k < b.length && a[x] === b[x - k]) x++;
			next.set(k, x);
			v.set(k, x);
			if (x < a.length || x - k < b.length) continue;
			// Reached the end: walk back through what each step had.
			const out: [number, number][] = [];
			let y = x - k;
			for (let s = d; s >= 0; s--) {
				const past = trace[s - 1] ?? new Map([[1, 0]]);
				const at = x - y;
				const from = s === 0 ? 0 : at === -s || (at !== s && (past.get(at - 1) ?? -1) < (past.get(at + 1) ?? -1)) ? at + 1 : at - 1;
				const px = s === 0 ? 0 : (past.get(from) ?? 0);
				const py = s === 0 ? 0 : px - from;
				while (x > px && y > py && a[x - 1] === b[y - 1]) out.push([--x, --y]);
				x = px;
				y = py;
			}
			return out.reverse();
		}
		v = next;
		trace.push(new Map(next));
	}
	return [];
}

/** How many times each word and number is in `text`. */
function wordsOf(text: string): Map<string, number> {
	const out = new Map<string, number>();
	for (const word of text.match(/[\p{L}\p{N}]+/gu) ?? []) out.set(word, (out.get(word) ?? 0) + 1);
	return out;
}

export function changesIn(file: string, schema: Schema, options: ReadOptions = {}): MarkdownChanges {
	const saved = writeMarkdown(fromMarkdown(file, schema, options), { lineBreaks: options.lineBreaks, format: markdownFormat(file) });
	if (saved === file) return { changes: [], lost: [] };
	const a = file.split(/\r\n?|\n/);
	const b = saved.split(/\r\n?|\n/);
	const changes: MarkdownChange[] = [];
	let i = 0;
	let j = 0;
	for (const [x, y] of [...shared(a, b), [a.length, b.length] as const]) {
		if (x > i || y > j) changes.push({ line: i + 1, before: a.slice(i, x), after: b.slice(j, y) });
		i = x + 1;
		j = y + 1;
	}
	const kept = wordsOf(saved);
	const lost: string[] = [];
	for (const [word, n] of wordsOf(file)) for (let k = kept.get(word) ?? 0; k < n; k++) lost.push(word);
	return { changes, lost };
}
