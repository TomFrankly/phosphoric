/**
 * The page preset: the extensions that make the page editor, in the order that gives the old
 * schema (node and mark order), key chains and plugin order, and the page schema built from them.
 * Loads without Svelte or a DOM (the node views that need the UI kit are page-editor.ts's).
 *
 * New in the restructure; `schema`, `emptyDoc` and `docFrom` were schema.ts's and
 * editor.ts's.
 */
import type { Node } from 'prosemirror-model';
import { buildSchema } from '../core/schema';
import type { Extension } from '../core/extension';
import { readDoc, type ReadResult } from '../model/read';
import { atomSelection } from '../extensions/atom-selection';
import { blockCommands } from '../extensions/block-commands';
import { blockIds } from '../extensions/block-ids';
import { blockHandles } from '../extensions/block-handles';
import { boxSelect } from '../extensions/box-select';
import { blockSelect } from '../extensions/block-select';
import { caretFirst } from '../extensions/caret-first';
import { clipboard } from '../extensions/clipboard';
import { code } from '../extensions/code';
import { color } from '../extensions/color';
import { columns } from '../extensions/columns';
import { toggle } from '../extensions/toggle';
import { callout } from '../extensions/callout';
import { cursors } from '../extensions/cursors';
import { divider } from '../extensions/divider';
import { hardBreak } from '../extensions/hard-break';
import { heading } from '../extensions/heading';
import { history } from '../extensions/history';
import { insertLine } from '../extensions/insert-line';
import { link } from '../extensions/link';
import { list } from '../extensions/list';
import { marks } from '../extensions/marks';
import { media } from '../extensions/media';
import { mention } from '../extensions/mention';
import { menus } from '../extensions/menus';
import { nest } from '../extensions/nest';
import { normalize } from '../extensions/normalize';
import { page } from '../extensions/page';
import { paragraph } from '../extensions/paragraph';
import { paste } from '../extensions/paste';
import { placeholder } from '../extensions/placeholder';
import { quote } from '../extensions/quote';
import { pageTitle } from '../extensions/page-title';
import { scroll } from '../extensions/scroll';
import { section } from '../extensions/section';
import { unsupported } from '../extensions/unsupported';
import { table } from '../extensions/table';
import { selectionDelete } from '../extensions/selection-delete';
import { smartInput } from '../extensions/smart-input';
import { softKeyboard } from '../extensions/soft-keyboard';
import { directive } from '../extensions/directive';
import { htmlComment } from '../extensions/html-comment';
import { footnotes } from '../extensions/footnote';
import { database } from '../extensions/database';

export { isEmptyDoc } from '../model/blocks';

/**
 * Nodes first, in schema order (doc, paragraph, heading, flat_list_item, blockquote, code_block,
 * horizontal_rule, image, video, embed, page, column_list, column, toggle, toggle_summary, callout, table,
 * table_row, table_header, table_cell, database, database_tab, hard_break, mention, unsupported_block, unsupported_inline,
 * text), then the marks (strong, em, underline, strikethrough, code, link, textColor, highlight),
 * then the behaviours. Keys and plugins of equal priority run in this order. Every block has an
 * `id` (block-ids), a `depth` (nest) and a `color` (color).
 */
export const pageExtensions: Extension[] = [
	paragraph,
	heading,
	list,
	nest,
	quote,
	code,
	divider,
	media,
	page,
	columns,
	toggle,
	callout,
	table,
	database,
	hardBreak,
	mention,
	unsupported,
	marks,
	link,
	color,
	smartInput,
	placeholder,
	atomSelection,
	history,
	caretFirst,
	softKeyboard,
	selectionDelete,
	clipboard,
	paste,
	blockHandles,
	boxSelect,
	blockCommands,
	blockSelect,
	menus,
	insertLine,
	section,
	cursors,
	pageTitle,
	scroll,
	normalize,
	blockIds,
];

/** The page schema. Every editor made from the page preset shares this instance. */
export const schema = buildSchema(pageExtensions);

/**
 * The blocks a page has only when asked for: Markdown directives, HTML comments and footnotes, for
 * pages published from Markdown; and `extensions`, an app's own (PageEditor's `extensions`), last.
 */
export type PageExtras = { directives?: boolean; htmlComments?: boolean; footnotes?: boolean; extensions?: readonly Extension[] };

/** The page preset with the blocks asked for after it (the preset itself when none are). */
export const pageExtensionsWith = ({ directives, htmlComments, footnotes: notes, extensions: app }: PageExtras, base: readonly Extension[] = pageExtensions): Extension[] => [
	...base,
	...(directives ? [directive] : []),
	...(htmlComments ? [htmlComment] : []),
	...(notes ? [footnotes] : []),
	...(app ?? []),
];

/**
 * The page schema with those blocks: what `<PageEditor directives htmlComments>` edits, so a
 * server reads and writes that editor's Markdown with it (`fromMarkdown(text, pageSchemaWith(…))`).
 * The same asks give the same schema (an app's `extensions` compared one by one, by identity).
 */
export const pageSchemaWith = (extras: PageExtras) => buildSchema(pageExtensionsWith(extras));

export const emptyDoc = () => schema.node('doc', null, [schema.nodes.paragraph.create()]);

/**
 * A saved page read in full (model/read.ts): what the schema lacks is kept as unsupported blocks
 * and written back untouched by `docJSON`; normalized, with block ids. `readOnly` if anything
 * couldn't be kept: show it, never save it.
 */
export const readPage = (json: unknown): ReadResult => readDoc(schema, json);

/** A document from its saved JSON (`readPage(json).doc`); an empty page if there is none. */
export const docFrom = (json: unknown): Node => readPage(json).doc;
