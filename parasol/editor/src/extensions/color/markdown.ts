/**
 * Text color and highlight in Markdown. Markdown has no color, so they're written the way other
 * Markdown editors read them:
 *
 * - The yellow highlight (the usual one) as `==text==`, as Obsidian, Typora and iA Writer write it.
 * - Another highlight as `<mark style="background-color: blue">text</mark>`.
 * - A text color as `<span style="color: red">text</span>`.
 *
 * The nine names are CSS's own color words, so an app that draws inline HTML shows the color
 * (its own red, not the theme's); one that doesn't shows the text. Reading takes the kit's own
 * `data-text-color` / `data-highlight` attributes too (what a paste from the page carries), and an
 * `<mark>` with no color is yellow. A color that isn't one of the nine leaves the tag as text.
 */
import type { Mark } from 'prosemirror-model';
import type { MarkdownInlineReader, MarkdownInlineRule, MarkdownRules } from '../../core/markdown';
import { isSpace } from '../../markdown/syntax';
import { isColor, type ColorName } from './palette';

/** The tag at `i` (`<span …>`), its attributes as written, and where it ends; null if it isn't one. */
function openTag(s: string, i: number, name: string): { attrs: string; end: number } | null {
	const m = new RegExp(`^<${name}(\\s[^<>]*)?>`, 'i').exec(s.slice(i));
	return m ? { attrs: m[1] ?? '', end: i + m[0].length } : null;
}

/** Where the `</name>` matching an open tag ends its inside (nested tags of the name counted), or -1. */
function closeTag(s: string, from: number, name: string): number {
	const re = new RegExp(`<(/?)${name}(\\s[^<>]*)?>`, 'gi');
	re.lastIndex = from;
	let depth = 1;
	for (let m = re.exec(s); m; m = re.exec(s)) {
		depth += m[1] ? -1 : 1;
		if (depth === 0) return m.index;
	}
	return -1;
}

/** The color an attribute list names: `data-<attr>="red"`, or `<property>: red` in its style. */
function colorIn(attrs: string, data: string, property: RegExp): ColorName | null | undefined {
	const named = new RegExp(`${data}\\s*=\\s*["']?([a-z]+)`, 'i').exec(attrs)?.[1]?.toLowerCase();
	if (named !== undefined) return isColor(named) ? named : null;
	const style = /style\s*=\s*(["'])(.*?)\1/i.exec(attrs)?.[2] ?? '';
	const value = new RegExp(`(?:^|;)\\s*${property.source}\\s*:\\s*([a-z]+)\\s*(?:;|$)`, 'i').exec(style)?.[1]?.toLowerCase();
	if (value === undefined) return undefined;
	return isColor(value) ? value : value === 'grey' ? 'gray' : null;
}

/** `<name …>inside</name>` with `mark` round the inside, or null. */
function tagged(s: string, i: number, md: MarkdownInlineReader, name: string, mark: (attrs: string) => Mark | null) {
	const open = openTag(s, i, name);
	if (!open) return null;
	const close = closeTag(s, open.end, name);
	const m = close > open.end ? mark(open.attrs) : null;
	return m ? { nodes: md.wrap(s.slice(open.end, close), m), length: close + name.length + 3 - i } : null;
}

const html: MarkdownInlineRule = {
	name: 'color',
	start: '<',
	parse(s, i, md) {
		const { textColor, highlight } = md.schema.marks;
		return (
			tagged(s, i, md, 'span', (attrs) => {
				const color = colorIn(attrs, 'data-text-color', /color/);
				return color ? textColor.create({ color }) : null;
			}) ??
			tagged(s, i, md, 'mark', (attrs) => {
				const color = colorIn(attrs, 'data-highlight', /background(?:-color)?/);
				return color === null ? null : highlight.create({ color: color ?? 'yellow' });
			})
		);
	},
};

const equals: MarkdownInlineRule = {
	name: 'highlight',
	start: '=',
	parse(s, i, md) {
		if (s[i + 1] !== '=' || s[i + 2] === '=' || isSpace(s[i + 2])) return null;
		const end = md.closer(s, i, '==');
		return end > 0 ? { nodes: md.wrap(s.slice(i + 2, end), md.schema.marks.highlight.create({ color: 'yellow' })), length: end + 2 - i } : null;
	},
};

const yellow = (m: Mark) => m.attrs.color === 'yellow';
/** The mark's color for a tag's style; saved JSON can hold a color that isn't one, which isn't written as HTML. */
const named = (m: Mark): ColorName => (isColor(m.attrs.color) ? m.attrs.color : 'gray');

export const colorMarkdown: MarkdownRules = {
	inline: [html, equals],
	marks: {
		// Outside the other marks (a link is 0): a color runs across bold and plain alike.
		textColor: { open: (m) => `<span style="color: ${named(m)}">`, close: '</span>', rank: 4, flanked: true },
		highlight: { open: (m) => (yellow(m) ? '==' : `<mark style="background-color: ${named(m)}">`), close: (m) => (yellow(m) ? '==' : '</mark>'), rank: 6, flanked: true },
	},
};
