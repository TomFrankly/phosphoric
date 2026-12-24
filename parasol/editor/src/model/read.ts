/**
 * Reading saved JSON into a document without ever losing any of it, and writing it
 * back (`docJSON`).
 *
 * A node the schema can't read (a type it lacks: tables, toggles, callouts, footnotes in a schema without them;
 * a mark it lacks; an older `{ name }` mention) is kept whole as an "unsupported" node holding
 * its JSON: a block (`unsupported_block`) or, inside text, an inline (`unsupported_inline`). The
 * rest of the page opens and edits as usual; `docJSON` writes each kept node back exactly as it
 * was read, so saving never changes what this editor couldn't show. A known block whose content
 * doesn't fit (a code block holding a picture) is kept the same way.
 *
 * An attribute the schema lacks (on a block, a mark, the page) is kept beside the ones it has, on its
 * `unread` attribute, and written back where it was: the block edits as usual.
 *
 * Only when the schema has no unsupported nodes (a small preset without extensions/unsupported)
 * does a read drop anything; it then says `readOnly`, and the host must not save (PageEditor
 * opens such a page read-only with a notice).
 *
 * Then the document is normalized (normalize.ts) and given block ids (ids.ts), seeded from the
 * JSON so reading the same JSON twice gives the same document. The seed is only worked out when a
 * block needs an id: a page saved with its ids is never stringified whole.
 *
 * `readNode` takes a document already made (`fromMarkdown(text, schema)`) instead of its JSON: from
 * this schema it skips the JSON round trip and gives the same document `readDoc(node.toJSON())`
 * would, ids included. Pure: no DOM.
 */
import type { Node, Schema } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import { lazyIds, seededIds, withIds } from './ids';
import { isNameMention, migrateJSON, UNREAD, UNSUPPORTED_BLOCK, UNSUPPORTED_INLINE, type Json } from './migrate';
import { markNormal, normalizeTr } from './normalize';

export { UNSUPPORTED_BLOCK, UNSUPPORTED_INLINE } from './migrate';

export type ReadResult = {
	doc: Node;
	/** How many nodes were kept as unsupported. */
	kept: number;
	/** The attributes the schema doesn't have, kept and written back by `docJSON`: `callout.tone`, `link.rel`, one each. */
	unread: string[];
	/** Something couldn't be kept (no unsupported nodes in this schema): show it, but don't save it. */
	readOnly: boolean;
};

const PARTS = new Set(['type', 'attrs', 'content', 'marks', 'text']);

/** A page nested deeper than this opens empty and read-only: walking it, or writing it back, would run out of stack. */
const MAX_DEPTH = 1000;
/** A block nested deeper than this is kept whole as unsupported: drawing it would run out of stack. */
const MAX_NESTED = 200;

/** Whether `json`'s content nests more than `max` deep, without recursion. */
function deeperThan(json: unknown, max: number): boolean {
	let level: unknown[] = [json];
	for (let depth = 0; level.length; depth++) {
		if (depth > max) return true;
		const next: unknown[] = [];
		for (const n of level) if (isJson(n) && Array.isArray(n.content)) for (const c of n.content) next.push(c);
		level = next;
	}
	return false;
}

const isJson = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A document from saved JSON: an empty page for none, and every node kept (above). */
export function readDoc(schema: Schema, json: unknown, makeId?: () => string): ReadResult {
	const empty = (): ReadResult => ({ doc: finish(schema.topNodeType.create(null, []), makeId ?? seededIds('')), kept: 0, unread: [], readOnly: false });
	if (!json) return empty();
	if (!isJson(json) || json.type !== schema.topNodeType.name || deeperThan(json, MAX_DEPTH)) return { ...empty(), readOnly: true };
	const reader = new Reader(schema);
	const migrated = reader.page(migrateJSON(json, schema));
	if (!migrated) return { ...empty(), readOnly: true };
	const blocks: Node[] = [];
	for (const child of migrated.content ?? []) {
		const node = reader.block(child, deeperThan(child, MAX_NESTED));
		if (node) blocks.push(node);
	}
	let doc: Node;
	try {
		doc = finish(schema.topNodeType.create(migrated.attrs ?? null, blocks), makeId ?? lazyIds(() => JSON.stringify(json)));
		doc.check();
	} catch (e) {
		console.warn('[editor] a saved document could not be read; it opens read-only:', e);
		return { ...empty(), kept: reader.kept, unread: [...reader.unread], readOnly: true };
	}
	return { doc, kept: reader.kept, unread: [...reader.unread], readOnly: reader.lost };
}

/**
 * A document already made, read as `readDoc(schema, node.toJSON())` would read it, without the
 * round trip when it is of this schema: only normalized and given ids (seeded as its JSON would
 * seed them, and only if a block needs one). From another schema it goes through its JSON.
 */
export function readNode(schema: Schema, node: Node, makeId?: () => string): ReadResult {
	if (node.type !== schema.topNodeType) return readDoc(schema, node.toJSON(), makeId);
	try {
		const doc = finish(node, makeId ?? lazyIds(() => JSON.stringify(node.toJSON())));
		doc.check();
		return { doc, kept: 0, unread: [], readOnly: false };
	} catch {
		return readDoc(schema, node.toJSON(), makeId);
	}
}

/** True for a ProseMirror node (a document handed over as made, not as JSON). */
export const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).toJSON === 'function' && typeof (v as Node).type === 'object' && !!(v as Node).type?.schema;

/** Normalized, with block ids; marked as normal, so an editor's first change needn't check the whole page again. */
function finish(doc: Node, makeId: () => string): Node {
	const tr = new Transform(doc);
	normalizeTr(tr);
	const done = withIds(tr.doc, makeId);
	markNormal(done);
	return done;
}

class Reader {
	kept = 0;
	lost = false;
	unread = new Set<string>();
	constructor(private schema: Schema) {}

	/** The page itself: null when what it holds isn't a list of blocks. */
	page(json: Json): Json | null {
		if (json.content != null && !Array.isArray(json.content)) return null;
		return { ...json, attrs: this.withUnread(json, this.schema.topNodeType.spec.attrs) };
	}

	/** One block: itself if it reads and fits, else kept whole (or dropped, if it can't be kept). */
	block(json: Json, tooDeep = false): Node | null {
		if (tooDeep) return this.keep(json, false);
		try {
			const node = this.schema.nodeFromJSON(this.wrapInside(json, false));
			node.check();
			return node;
		} catch {
			return this.keep(json, false);
		}
	}

	/** The JSON with what can't be read inside it wrapped; `inline` says whether it sits in text. */
	private wrapInside(json: Json, inline: boolean): Json {
		if (!isJson(json)) return json;
		if (!this.readable(json)) return this.wrapJSON(json, inline);
		const known = this.schema.nodes[json.type!];
		const attrs = this.withUnread(json, known.spec.attrs);
		const marks = json.marks?.some((m) => this.withUnread(m as Json, this.schema.marks[(m as Json).type!].spec.attrs) !== (m as Json).attrs)
			? json.marks.map((m) => ({ ...(m as Json), attrs: this.withUnread(m as Json, this.schema.marks[(m as Json).type!].spec.attrs) }))
			: json.marks;
		if (attrs !== json.attrs || marks !== json.marks) json = { ...json, attrs, ...(marks && { marks }) };
		if (!Array.isArray(json.content)) return json;
		const inner = !!this.schema.nodes[json.type!]?.inlineContent;
		return { ...json, content: json.content.map((c) => this.wrapInside(c, inner)) };
	}

	/** Saved attributes with those the schema doesn't have put together under `unread`, so a save writes them back. */
	private withUnread({ type, attrs }: Json, known: Record<string, unknown> | undefined | null): Record<string, unknown> | undefined {
		if (!isJson(attrs) || !known || !(UNREAD in known)) return attrs as undefined;
		let unread: Record<string, unknown> | null = null;
		for (const key of Object.keys(attrs)) if (!(key in known) && attrs[key] !== undefined) (unread ??= {})[key] = attrs[key];
		for (const key in unread) this.unread.add(`${type}.${key}`);
		return unread ? { ...attrs, [UNREAD]: unread } : attrs;
	}

	/** Its type and marks are in the schema, and it isn't an older `{ name }` mention. */
	private readable(json: Json): boolean {
		if (!json.type || !this.schema.nodes[json.type] || isNameMention(json)) return false;
		// Something beside what a node is made of (its text under another key): shown as kept, not as an empty block.
		for (const key in json) if (!PARTS.has(key) && json[key] !== undefined && json[key] !== null) return false;
		return (json.marks ?? []).every((m) => isJson(m) && typeof m.type === 'string' && !!this.schema.marks[m.type]);
	}

	private wrapJSON(json: Json, inline: boolean): Json {
		const type = inline ? UNSUPPORTED_INLINE : UNSUPPORTED_BLOCK;
		if (!this.schema.nodes[type]) throw new Error(`[editor] no ${type} node to keep a "${json.type}" in`);
		this.kept++;
		return { type, attrs: { json } };
	}

	private keep(json: Json, inline: boolean): Node | null {
		try {
			return this.schema.nodeFromJSON(this.wrapJSON(json, inline));
		} catch {
			this.lost = true;
			return null;
		}
	}
}

/** The saved JSON of a document: `doc.toJSON()` with every kept node written back as it was read. */
export function docJSON(doc: Node): Json {
	const unset = (doc.type.schema.cached.blockAttrDefaults ?? {}) as Record<string, unknown>;
	const unsetMarks = (doc.type.schema.cached.markAttrDefaults ?? {}) as Record<string, unknown>;
	return unwrap(doc.toJSON() as Json, unset, unsetMarks);
}

/** `json` without the attributes that are as they are when unset. */
function withoutUnset(json: Json, unset: Record<string, unknown>): Json {
	if (!json.attrs || !Object.keys(json.attrs).some((k) => k in unset && json.attrs![k] === unset[k] && k !== 'id')) return json;
	const attrs = Object.fromEntries(Object.entries(json.attrs).filter(([k, v]) => k === 'id' || !(k in unset) || v !== unset[k]));
	const { attrs: _, ...rest } = json;
	return Object.keys(attrs).length ? { ...rest, attrs } : rest;
}

function unwrap(json: Json, unset: Record<string, unknown>, unsetMarks: Record<string, unknown>): Json {
	if ((json.type === UNSUPPORTED_BLOCK || json.type === UNSUPPORTED_INLINE) && isJson(json.attrs?.json)) return json.attrs.json as Json;
	let out = json;
	if (out.marks?.some((m) => (m as Json).attrs && UNREAD in (m as Json).attrs!)) out = { ...out, marks: out.marks.map((m) => putBack(m as Json)) };
	if (out.marks?.some((m) => (m as Json).attrs)) out = { ...out, marks: out.marks.map((m) => withoutUnset(m as Json, unsetMarks)) };
	if (out.attrs?.[UNREAD]) out = putBack(out);
	// Attributes every block has (an extension's `blockAttrs`, a colour) aren't saved while unset.
	out = withoutUnset(out, unset);
	return Array.isArray(out.content) ? { ...out, content: out.content.map((c) => unwrap(c, unset, unsetMarks)) } : out;
}

/** A node's or mark's JSON with the attributes the schema didn't have where they were. */
function putBack(json: Json): Json {
	const { [UNREAD]: unread, ...own } = json.attrs ?? {};
	const attrs = { ...own, ...(unread as Record<string, unknown> | null) };
	const { attrs: _, ...rest } = json;
	return Object.keys(attrs).length ? { ...rest, attrs } : rest;
}

/** The text a kept node shows: its text, or `{{name}}` for an older `{ name }` mention. */
export function keptText(json: unknown): string {
	if (!isJson(json)) return '';
	if (isNameMention(json) || json.type === 'variable') return `{{${String(json.attrs?.name ?? '')}}}`;
	if (typeof json.text === 'string') return json.text;
	const content = (json.content ?? []).filter(isJson);
	// Text runs join as they are; blocks (a table's cells) with a space between.
	return content.map(keptText).filter(Boolean).join(content.some((c) => typeof c.text === 'string') ? '' : ' ');
}
