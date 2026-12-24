/**
 * HTML from a file (a Word document's, through mammoth) as the editor's document. Imported HTML
 * is never trusted: it's read in a document with no window (nothing loads or runs, as a paste is,
 * extensions/paste/external-html.ts), then everything that could act is taken out before the
 * schema's rules read what's left:
 *
 * - scripts, styles, frames, forms, embedded objects, SVG and MathML go, with what they hold;
 * - every `on…` handler, `style`, `class`, `id` and `srcset` goes;
 * - a link keeps its address unless it's a script's or a `data:` one (the text stays); one a page
 *   can't follow (`file:`) is kept on the link and drawn with nothing to click;
 * - a picture stays only if it's on the web or a `data:` PNG, JPEG, GIF, WebP or AVIF (Word's
 *   pictures come as these); any other is dropped.
 *
 * Needs a DOM (the browser).
 */
import { DOMParser as PMDOMParser, Fragment, type Node, type Schema } from 'prosemirror-model';
import { writtenHref } from '../extensions/link';
import { externalHtmlBody } from '../extensions/paste';

const DROP = 'script, style, template, noscript, iframe, frame, frameset, object, embed, applet, form, input, button, select, textarea, svg, math, link, meta, base, audio, source, track, canvas, dialog, portal';
const DATA_PICTURE = /^data:image\/(png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i;
const KEEP_ATTRS = new Set(['href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'start', 'type', 'reversed', 'value', 'lang', 'dir', 'align']);

/** A picture's address, if it may stay: a web address or a data: picture. */
function safeSrc(raw: string): string | null {
	const src = raw.trim();
	if (DATA_PICTURE.test(src)) return src.replace(/\s+/g, '');
	if (/^https?:\/\/[^\s/]/i.test(src)) return src;
	return null;
}

/** What was left out of imported HTML that a person could miss: drawings (and formulas), and pictures of a kind a page can't show. */
export type LeftOut = { drawings: number; pictures: number };

/** Imported HTML, cleaned (see the top of this file): the body of a windowless document. `left` counts what a person could miss. */
export function cleanImportedHtml(html: string, left?: LeftOut): HTMLElement {
	const body = externalHtmlBody(html);
	if (left) left.drawings += [...body.querySelectorAll('svg, math, object, embed, canvas')].filter((el) => !el.parentElement?.closest('svg, math, object, embed, canvas')).length;
	for (const el of body.querySelectorAll(DROP)) el.remove();
	for (const el of [...body.querySelectorAll('*')]) {
		for (const { name } of [...el.attributes]) {
			const n = name.toLowerCase();
			if (!KEEP_ATTRS.has(n) && !n.startsWith('aria-') && !(n.startsWith('data-') && !/^data-(embed|directive)/.test(n))) el.removeAttribute(name);
		}
		const tag = el.tagName.toLowerCase();
		const href = el.getAttribute('href');
		if (href !== null) {
			// Kept as written (Word's bookmarks, `#_Toc…`, stay in-page links); an unsafe one stops being a link.
			const safe = writtenHref(href);
			if (safe && tag === 'a') el.setAttribute('href', safe);
			else el.removeAttribute('href');
		}
		const src = el.getAttribute('src');
		if (src !== null || tag === 'img') {
			const safe = safeSrc(src ?? '');
			if (safe && tag === 'img') el.setAttribute('src', safe);
			else if (tag === 'img' || tag === 'video') {
				if (left) left.pictures++;
				el.remove();
			} else el.removeAttribute('src');
		}
	}
	return body;
}

/** `node` with each picture's stand-in address changed back to its own. */
function withSources(node: Node, sources: ReadonlyMap<string, string>): Node {
	const src = sources.get(node.attrs.src as string);
	if (src) return node.type.create({ ...node.attrs, src }, node.content, node.marks);
	if (!node.childCount) return node;
	const children: Node[] = [];
	node.forEach((child) => children.push(withSources(child, sources)));
	return node.copy(Fragment.from(children));
}

/**
 * Imported HTML as a document of `schema`, cleaned first. What the schema has no node for comes in as
 * its text. A `data:` picture (Word's all are) keeps its bytes as its address: the schema refuses
 * those from a paste, which hands them to the uploader, so each is read under a stand-in address.
 */
export function htmlToDoc(html: string, schema: Schema, left?: LeftOut): Node {
	const body = cleanImportedHtml(html, left);
	const sources = new Map<string, string>();
	for (const img of body.querySelectorAll('img[src^="data:"]')) {
		const name = `imported-picture-${sources.size + 1}`;
		sources.set(name, img.getAttribute('src')!);
		img.setAttribute('data-src', name);
	}
	const doc = PMDOMParser.fromSchema(schema).parse(body);
	return doc.childCount ? (sources.size ? withSources(doc, sources) : doc) : schema.topNodeType.createAndFill()!;
}
