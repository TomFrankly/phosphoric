/**
 * The two colour marks: `textColor` (Google Docs' and Notion's "Text colour") and `highlight`
 * (Google Docs' "Highlight colour", Notion's "Background colour" on text). Each holds one of the
 * palette's names; a mark of one type replaces another of the same type, so text has one text
 * colour and one highlight at most. Written with the colour's name in a data attribute, which is
 * what a paste reads back, and its theme colour inline (a `<mark>` keeps the text's own colour,
 * not the browser's black).
 *
 */
import type { MarkSpec } from 'prosemirror-model';
import { isColor, textColorVar, tintVar, type ColorName } from './palette';

const read = (attr: string) => (dom: HTMLElement | string) => {
	const color = typeof dom === 'string' ? null : dom.getAttribute(attr);
	return isColor(color) ? { color } : false;
};

/** A mark's attributes in the page. Saved JSON can hold any color: one that isn't the palette's draws no style. */
const drawn = (attr: string, color: unknown, style: (color: ColorName) => string): Record<string, string> => ({ [attr]: String(color), ...(isColor(color) && { style: style(color) }) });

export const colorMarks: Record<string, MarkSpec> = {
	textColor: {
		attrs: { color: { validate: 'string' } },
		parseDOM: [{ tag: 'span[data-text-color]', getAttrs: read('data-text-color') }],
		toDOM: (mark) => ['span', drawn('data-text-color', mark.attrs.color, (color) => `color: ${textColorVar(color)}`), 0],
	},
	highlight: {
		attrs: { color: { validate: 'string' } },
		parseDOM: [{ tag: 'mark[data-highlight]', getAttrs: read('data-highlight') }],
		toDOM: (mark) => ['mark', drawn('data-highlight', mark.attrs.color, (color) => `background-color: ${tintVar(color)}; color: inherit`), 0],
	},
};
