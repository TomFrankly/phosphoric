/**
 * A Word document (.docx) as the editor's document: mammoth turns it into HTML, the HTML is cleaned
 * (html-import.ts: imported HTML is never trusted) and the schema reads it.
 *
 * Parasol UI doesn't carry mammoth (it's large, and only an app that imports Word files needs it): the
 * app installs it and hands over its `convertToHtml`, loaded when a file is picked so it stays out
 * of the app's first load:
 *
 *   const { convertToHtml } = await import('mammoth')
 *   const { doc, warnings } = await importDocx(await file.arrayBuffer(), { schema, convertToHtml })
 *
 * The title is the document's first Heading 1 when it starts with one, taken out of the body (a
 * heading holding more than a title can, a picture or a link, stays there too); `splitDoc` makes one document per heading.
 *
 * A picture's address is its own bytes (`data:`), as mammoth gives it. To keep pictures where the app
 * keeps files, pass mammoth's `convertImage` in `mammoth`, which answers with the address to store.
 */
import type { Node, Schema } from 'prosemirror-model';
import { htmlToDoc, type LeftOut } from './html-import';

/** mammoth's `convertToHtml`, as far as it's used here. */
export type ConvertToHtml = (input: { arrayBuffer: ArrayBuffer }, options?: Record<string, unknown>) => Promise<{ value: string; messages: { type: string; message: string }[] }>;

export type DocxImportOptions = {
	schema: Schema;
	convertToHtml: ConvertToHtml;
	/** Options for mammoth (its `styleMap`, say). */
	mammoth?: Record<string, unknown>;
	/** Take a first Heading 1 out of the body as the title. Default true. */
	titleFromHeading?: boolean;
};

export type ImportedDocx = {
	/** The document, cleaned and read by the schema. */
	doc: Node;
	/** The first Heading 1's text when the document starts with one (and `titleFromHeading`), else null. */
	title: string | null;
	/** What didn't come over: what mammoth couldn't read (styles it doesn't map), and drawings and pictures left out. Show these to the person: the file has them and the page doesn't. */
	warnings: string[];
};

/** Whether a title says all a heading does: it can't hold a link or a picture. */
const titleHolds = (heading: Node): boolean => {
	let all = true;
	heading.descendants((n) => void ((!n.isText && n.type.name !== 'hard_break') || n.marks.some((m) => m.type.name === 'link') ? (all = false) : 0));
	return all;
};

const count = (n: number, one: string, many: string): string[] => (n ? [n === 1 ? `1 ${one} was left out.` : `${n} ${many} were left out.`] : []);

/** Reads a .docx file's bytes (see the top of this file). Rejects when mammoth can't read the file. */
export async function importDocx(data: ArrayBuffer, options: DocxImportOptions): Promise<ImportedDocx> {
	const result = await options.convertToHtml({ arrayBuffer: data }, options.mammoth);
	const warnings = result.messages.filter((m) => m.type !== 'info').map((m) => m.message);
	const left: LeftOut = { drawings: 0, pictures: 0 };
	let doc = htmlToDoc(result.value, options.schema, left);
	warnings.push(...count(left.drawings, 'drawing', 'drawings'), ...count(left.pictures, 'image of a kind a page can’t show', 'images of a kind a page can’t show'));
	let title: string | null = null;
	const first = doc.firstChild;
	if (options.titleFromHeading !== false && first?.type.name === 'heading' && first.attrs.level === 1 && first.textContent.trim()) {
		title = first.textContent.trim();
		const rest: Node[] = [];
		// top-level-ok: the title is the document's first top-level heading
		doc.forEach((node, _, i) => void ((i > 0 || !titleHolds(node)) && rest.push(node)));
		doc = options.schema.topNodeType.createAndFill(null, rest) ?? options.schema.topNodeType.createAndFill()!;
	}
	return { doc, title, warnings };
}

/**
 * A document split at its top-level headings of `level` and above, to import one document as
 * several rows: `{ title, doc }` for each, the heading taken out as the title
 * (one holding a picture or a link stays too); blocks before the first
 * heading are a part with a null title, left out when there are none.
 */
export function splitDoc(doc: Node, level: number): { title: string | null; doc: Node }[] {
	const schema = doc.type.schema;
	const parts: { title: string | null; blocks: Node[] }[] = [];
	let current: { title: string | null; blocks: Node[] } = { title: null, blocks: [] };
	// top-level-ok: parts split at the document's top-level headings
	doc.forEach((node) => {
		if (node.type.name === 'heading' && node.attrs.level <= level) {
			if (current.title !== null || current.blocks.length) parts.push(current);
			current = { title: node.textContent.trim(), blocks: titleHolds(node) ? [] : [node] };
		} else current.blocks.push(node);
	});
	if (current.title !== null || current.blocks.length) parts.push(current);
	return parts.map((p) => ({ title: p.title, doc: schema.topNodeType.createAndFill(null, p.blocks) ?? schema.topNodeType.createAndFill()! }));
}
