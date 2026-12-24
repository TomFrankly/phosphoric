/**
 * YAML front matter: the `---` block at the top of a Markdown file (Jekyll, Hugo, Obsidian),
 * read into fields. No DOM and no dependency: it loads in Node.
 *
 * The YAML read is what front matter uses: `key: value` maps nested by indent, `- item` lists
 * (of values or of maps), `[a, b]` and `{ a: 1 }` on one line, "double" and 'single' quoted
 * strings, `|` and `>` blocks, comments, and numbers, true / false and null as YAML 1.2 reads
 * them. Dates stay text (`2024-05-01`), as most front matter means them. Anchors, aliases, tags
 * and multi-line flow collections are not read: such a value is kept as its text. It never
 * throws; a line it can't read is skipped. A key named `__proto__` is an ordinary field.
 */
export type FrontMatterValue = string | number | boolean | null | FrontMatterValue[] | FrontMatterFields;
export type FrontMatterFields = { [key: string]: FrontMatterValue };

type Line = { indent: number; text: string; raw: string; blank: boolean };

/** Sets a field without reaching the object's prototype (`__proto__` from a file is a field). */
function put(obj: FrontMatterFields, key: string, value: FrontMatterValue) {
	Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
}

/** A line's text without its comment (`# …` after a space, outside quotes). */
function uncomment(text: string): string {
	let quote = '';
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quote) {
			if (c === '\\' && quote === '"') i++;
			else if (c === "'" && quote === "'" && text[i + 1] === "'") i++;
			else if (c === quote) quote = '';
		} else if (c === '"' || c === "'") {
			// A quote only opens at a value's start (`it's` is text).
			if (i === 0 || /[\s:[{,-]/.test(text[i - 1])) quote = c;
		} else if (c === '#' && (i === 0 || /\s/.test(text[i - 1]))) return text.slice(0, i).trimEnd();
	}
	return text.trimEnd();
}

function linesOf(src: string): Line[] {
	return src.split('\n').map((raw) => {
		const indent = /^ */.exec(raw)![0].length;
		const text = uncomment(raw.slice(indent));
		return { indent, text, raw, blank: text === '' };
	});
}

const nextFilled = (lines: Line[], i: number) => {
	while (i < lines.length && lines[i].blank) i++;
	return i;
};

const isItem = (text: string) => text === '-' || text.startsWith('- ');
/** `key: rest` (the key may be quoted); null when the text isn't a map entry. */
function entry(text: string): { key: string; rest: string } | null {
	const m = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s"'#\-[\]{},:?][^:]*?|-[^\s:][^:]*?)\s*:(?:\s+(.*)|$)/.exec(text);
	if (!m) return null;
	const k = m[1];
	const key = k.startsWith('"') ? unquoteDouble(k.slice(1, -1)) : k.startsWith("'") ? k.slice(1, -1).replace(/''/g, "'") : k;
	return { key, rest: (m[2] ?? '').trim() };
}

function unquoteDouble(s: string): string {
	return s.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, e: string) => {
		if (e[0] === 'u' || e[0] === 'x') return String.fromCharCode(parseInt(e.slice(1), 16));
		return ({ n: '\n', t: '\t', r: '\r', '0': '\0', b: '\b', '"': '"', '\\': '\\', '/': '/', ' ': ' ' } as Record<string, string>)[e] ?? e;
	});
}

/** Splits a flow collection's inside at its top-level commas. */
function splitFlow(inner: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = '';
	let start = 0;
	for (let i = 0; i < inner.length; i++) {
		const c = inner[i];
		if (quote) {
			if (c === '\\' && quote === '"') i++;
			else if (c === quote) quote = '';
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '[' || c === '{') depth++;
		else if (c === ']' || c === '}') depth--;
		else if (c === ',' && depth === 0) {
			parts.push(inner.slice(start, i));
			start = i + 1;
		}
	}
	parts.push(inner.slice(start));
	return parts.map((p) => p.trim()).filter((p, i, all) => p !== '' || i < all.length - 1);
}

/** One value written on a line: quoted, a flow collection, or plain. */
export function yamlScalar(text: string): FrontMatterValue {
	const t = text.trim();
	if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return unquoteDouble(t.slice(1, -1));
	if (t.length >= 2 && t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
	if (t.startsWith('[') && t.endsWith(']')) return splitFlow(t.slice(1, -1)).map(yamlScalar);
	if (t.startsWith('{') && t.endsWith('}')) {
		const obj: FrontMatterFields = {};
		for (const part of splitFlow(t.slice(1, -1))) {
			const e = entry(part);
			if (e) put(obj, e.key, e.rest === '' ? null : yamlScalar(e.rest));
		}
		return obj;
	}
	if (t === '' || t === '~' || /^null$/i.test(t)) return null;
	if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
	if (/^[-+]?(0|[1-9]\d*)$/.test(t)) return Number(t);
	if (/^[-+]?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?$/.test(t)) return Number(t);
	if (/^0x[0-9a-fA-F]+$/.test(t)) return parseInt(t, 16);
	if (/^[-+]?\.inf$/i.test(t)) return t.startsWith('-') ? -Infinity : Infinity;
	return t;
}

/** A `|` or `>` block: the lines indented past `parent`, from `i`. */
function blockScalar(lines: Line[], i: number, parent: number, head: string): [string, number] {
	const folded = head.startsWith('>');
	const chomp = head.includes('-') ? 'strip' : head.includes('+') ? 'keep' : 'clip';
	const body: string[] = [];
	let indent = -1;
	while (i < lines.length) {
		const raw = lines[i].raw;
		const ind = /^ */.exec(raw)![0].length;
		if (raw.trim() === '') {
			body.push('');
			i++;
			continue;
		}
		if (ind <= parent) break;
		if (indent < 0) indent = ind;
		if (ind < indent) break;
		body.push(raw.slice(indent));
		i++;
	}
	let trailing = 0;
	while (body.length && body[body.length - 1] === '') {
		body.pop();
		trailing++;
	}
	let text = folded ? foldLines(body) : body.join('\n');
	if (chomp === 'clip' && body.length) text += '\n';
	if (chomp === 'keep') text += '\n'.repeat(trailing + (body.length ? 1 : 0));
	return [text, i];
}

/** `>` folding: lines join with a space, an empty line is a line break, indented lines stay as they are. */
function foldLines(body: string[]): string {
	if (!body.length) return '';
	let out = '';
	for (let k = 0; k < body.length; k++) {
		const line = body[k];
		if (k === 0) out = line;
		else if (line === '') out += '\n';
		else if (body[k - 1] === '' || /^\s/.test(line) || /^\s/.test(body[k - 1])) out += (body[k - 1] === '' ? '' : '\n') + line;
		else out += ' ' + line;
	}
	return out;
}

/** The value after `key:` or `-`: on the same line, a block under it, or nothing. */
function valueAt(lines: Line[], i: number, rest: string, indent: number, allowSameIndentList: boolean): [FrontMatterValue, number] {
	if (/^[|>][-+]?\d*$/.test(rest)) return blockScalar(lines, i, indent, rest);
	if (rest !== '') return [yamlScalar(rest), i];
	const j = nextFilled(lines, i);
	if (j < lines.length && lines[j].indent > indent) return block(lines, j, lines[j].indent);
	// `key:` then `- item` at the key's own indent is a list (as YAML reads it).
	if (allowSameIndentList && j < lines.length && lines[j].indent === indent && isItem(lines[j].text)) return list(lines, j, indent);
	return [null, i];
}

function list(lines: Line[], i: number, indent: number): [FrontMatterValue[], number] {
	const out: FrontMatterValue[] = [];
	i = nextFilled(lines, i);
	while (i < lines.length && lines[i].indent === indent && isItem(lines[i].text)) {
		const rest = lines[i].text.slice(1).trimStart();
		const inner = indent + (lines[i].text.length - rest.length);
		if (rest !== '' && entry(rest) && !/^[[{"']/.test(rest)) {
			// `- key: value`: a map whose entries line up with `key`.
			const lifted = [...lines];
			lifted[i] = { indent: inner, text: rest, raw: ' '.repeat(inner) + rest, blank: false };
			const [value, next] = map(lifted, i, inner);
			out.push(value);
			i = nextFilled(lines, next);
			continue;
		}
		const [value, next] = valueAt(lines, i + 1, rest, indent, false);
		out.push(value);
		i = nextFilled(lines, next);
	}
	return [out, i];
}

function map(lines: Line[], i: number, indent: number): [FrontMatterFields, number] {
	const out: FrontMatterFields = {};
	i = nextFilled(lines, i);
	while (i < lines.length && lines[i].indent >= indent) {
		const line = lines[i];
		if (line.indent > indent || isItem(line.text)) {
			// Not an entry of this map (a stray line): skipped.
			i = nextFilled(lines, i + 1);
			continue;
		}
		const e = entry(line.text);
		if (!e) {
			i = nextFilled(lines, i + 1);
			continue;
		}
		const [value, next] = valueAt(lines, i + 1, e.rest, indent, true);
		put(out, e.key, value);
		i = nextFilled(lines, next);
	}
	return [out, i];
}

function block(lines: Line[], i: number, indent: number): [FrontMatterValue, number] {
	return isItem(lines[i].text) ? list(lines, i, indent) : map(lines, i, indent);
}

/** A YAML document's top-level map, read as front matter is (see the top of this file). Anything but a map is `{}`. */
export function parseYaml(src: string): FrontMatterFields {
	const lines = linesOf(src.replace(/\r\n?/g, '\n').replace(/^\t+/gm, (tabs) => '  '.repeat(tabs.length)));
	const i = nextFilled(lines, 0);
	if (i >= lines.length || isItem(lines[i].text)) return {};
	return map(lines, i, lines[i].indent)[0];
}

/**
 * A Markdown file's front matter and the rest: `{ fields, body }`. A file without a `---` block at
 * its very top (after a byte-order mark) is all body with no fields. The block ends at a `---` or
 * `...` line; the blank line after it isn't part of the body.
 */
export function readFrontMatter(text: string): { fields: FrontMatterFields; body: string } {
	const src = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
	const m = /^---[ \t]*\n([\s\S]*?\n)?(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(src);
	if (!m) return { fields: {}, body: src };
	return { fields: parseYaml(m[1] ?? ''), body: src.slice(m[0].length).replace(/^[ \t]*\n/, '') };
}
