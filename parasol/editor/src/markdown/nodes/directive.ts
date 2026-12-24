/**
 * A leaf directive in Markdown, as remark-directive reads one: `::name[label]{attributes}` alone
 * on its line (`::table[3]`, `::youtube[dQw4w9WgXcQ]{start=42}`, `::search-page`). The label and
 * the attribute block are kept as written, so a directive nobody changed is written back byte for
 * byte: its brackets are never escaped. Three colons or more is a container (the columns').
 *
 * No DOM or Svelte: a server reads and writes directives with this.
 */
import type { MarkdownRules } from '../../core/markdown';

export type DirectiveLine = {
	name: string;
	/** What is between the brackets, as written; null with no brackets. */
	label: string | null;
	/** The attribute block as written, braces and all; null with none. */
	attributes: string | null;
};

const NAME = /^::([A-Za-z][\w-]*)/;

/** The `]` closing the `[` at `at`: brackets inside it pair up, and a `\` takes the next character. */
function labelEnd(text: string, at: number): number {
	let depth = 0;
	for (let i = at; i < text.length; i++) {
		const c = text[i];
		if (c === '\\') i++;
		else if (c === '[') depth++;
		else if (c === ']' && --depth === 0) return i;
	}
	return -1;
}

/** The `}` closing the `{` at `at`; one inside quotes is part of a value. */
function blockEnd(text: string, at: number): number {
	let quote = '';
	for (let i = at + 1; i < text.length; i++) {
		const c = text[i];
		if (quote) {
			if (c === quote) quote = '';
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '}') return i;
		else if (c === '{') return -1;
	}
	return -1;
}

/** A line as a leaf directive, or null when it isn't one (it stays text). */
export function readDirective(line: string): DirectiveLine | null {
	const m = NAME.exec(line);
	if (!m) return null;
	let at = m[0].length;
	let label: string | null = null;
	let attributes: string | null = null;
	if (line[at] === '[') {
		const end = labelEnd(line, at);
		if (end < 0) return null;
		label = line.slice(at + 1, end);
		at = end + 1;
	}
	if (line[at] === '{') {
		const end = blockEnd(line, at);
		if (end < 0) return null;
		attributes = line.slice(at, end + 1);
		at = end + 1;
	}
	return line.slice(at).trim() ? null : { name: m[1], label, attributes };
}

/** A directive as its line. */
export const writeDirective = ({ name, label, attributes }: DirectiveLine): string => `::${name}${label === null ? '' : `[${label}]`}${attributes ?? ''}`;

/** A label as its text: Markdown's backslashes taken out. */
export const labelText = (label: string | null): string => (label ?? '').replace(/\\([!-/:-@[-`{-~])/g, '$1');

/** Text as a label: one line, with the characters that would end it escaped. */
export const labelFrom = (text: string): string => text.replace(/\s*[\r\n]+\s*/g, ' ').replace(/[\\[\]]/g, '\\$&');

export const DIRECTIVE = 'directive';

export const directiveMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'directive',
			// 90, the host directives' band: before the columns' container (85), which takes three colons or more.
			priority: 90,
			starts: (lines, at) => !!readDirective(lines[at]),
			parse(lines, at, md) {
				const read = readDirective(lines[at]);
				return read ? { node: md.schema.nodes[DIRECTIVE].create(read), lines: 1 } : null;
			},
		},
	],
	write: { [DIRECTIVE]: (node) => writeDirective(node.attrs as DirectiveLine) },
};
