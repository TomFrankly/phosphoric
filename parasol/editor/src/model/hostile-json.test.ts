/**
 * Saved JSON skips what a paste goes through, so drawing a node is the only guard on what its
 * attributes hold. Every attribute of every node and mark the page has is given text made to run
 * or to write its own CSS, and none may reach an address or a style.
 */
import { type DOMOutputSpec, DOMSerializer } from 'prosemirror-model';
import { describe, expect, it, vi } from 'vitest';
import { docFrom, schema } from '../presets/page';
import { readDoc } from './read';
import { toMarkdown } from '../markdown/write';

const CSS = 'red-text); position: fixed; inset: 0; background: url(https://x.invalid/p';
const HOSTILE = [CSS, `1; ${CSS}`, 'javascript:window.ran=1', 'javascript:1/(window.ran=1)', 'java\tscript:1?window.ran=1:0', 'data:1/x', 'vbscript:1/x', '"><img src=x onerror=1>'];

/** Its other attributes, those with no default given a plain one. */
const plain = (attrs: Record<string, { default?: unknown }> = {}) => Object.fromEntries(Object.keys(attrs).filter((k) => !('default' in attrs[k])).map((k) => [k, 'x']));

/** Made with `value` as its `key`, or null when the schema refuses it (a page keeps such a block as unsupported). */
function made<T>(make: () => T): T | null {
	try {
		return make();
	} catch (e) {
		if (e instanceof RangeError) return null;
		throw e;
	}
}

const drawn = (spec: DOMOutputSpec) => DOMSerializer.renderSpec(document, spec).dom as HTMLElement;

/** Pictures and clips: an address in their `src` is only ever fetched, never run. */
const FETCHED = /^(img|video|audio|source)$/;

/** What the drawn element and all in it hold that a browser would run, follow or lay out by. */
function wrong(root: HTMLElement): string[] {
	return [root, ...root.querySelectorAll<HTMLElement>('*')].flatMap((el) =>
		[...el.attributes]
			.filter((a) => (a.name === 'style' ? /position|url\(/i.test(a.value) : /^(href|src|srcdoc|action|xlink:href)$/.test(a.name) && !FETCHED.test(el.localName) ? /^[\s\u0000-\u001f]*(j\s*a\s*v\s*a|vb)\s*script|^data:1/i.test(a.value) : /^on/.test(a.name)))
			.map((a) => `${el.localName}[${a.name}=${a.value}]`),
	);
}

describe('hostile attributes in saved JSON', () => {
	it.each(Object.keys(schema.nodes).filter((n) => schema.nodes[n].spec.toDOM))('%s draws none of them', (name) => {
		const type = schema.nodes[name];
		for (const key of Object.keys(type.spec.attrs ?? {}))
			for (const value of HOSTILE) {
				const node = made(() => type.create({ ...plain(type.spec.attrs ?? {}), [key]: value }));
				if (node) expect(wrong(drawn(type.spec.toDOM!(node))), `${key}: ${value}`).toEqual([]);
			}
	});

	it.each(Object.keys(schema.marks))('the %s mark draws none of them', (name) => {
		const type = schema.marks[name];
		for (const key of Object.keys(type.spec.attrs ?? {}))
			for (const value of HOSTILE) expect(wrong(drawn(type.spec.toDOM!(type.create({ ...plain(type.spec.attrs ?? {}), [key]: value }), true))), `${key}: ${value}`).toEqual([]);
	});

	it('writes no color that isn’t one into a tag of the Markdown', () => {
		for (const type of ['textColor', 'highlight']) {
			const doc = docFrom({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a', marks: [{ type, attrs: { color: 'red"><img src=x onerror=1>' } }] }] }] });
			expect(toMarkdown(doc)).not.toContain('<img');
		}
	});
});

describe('saved JSON too big to lay out', () => {
	const nested = (depth: number) => {
		let json: object = { type: 'paragraph', content: [{ type: 'text', text: 'deep' }] };
		for (let i = 0; i < depth; i++) json = { type: 'blockquote', content: [json] };
		return json;
	};

	it('keeps a block nested too deep whole, and the rest of the page reads', () => {
		const deep = nested(500);
		const read = readDoc(schema, { type: 'doc', content: [deep, { type: 'paragraph', content: [{ type: 'text', text: 'after' }] }] });
		expect([read.kept, read.readOnly]).toEqual([1, false]);
		expect(read.doc.firstChild!.attrs.json).toEqual(deep);
		expect(read.doc.lastChild!.textContent).toBe('after');
	});

	it('opens a page nested past walking read-only, without an error', () => {
		const read = readDoc(schema, { type: 'doc', content: [nested(50_000)] });
		expect(read.readOnly).toBe(true);
	});

	it('keeps a table whole when a cell spans more than a table can hold', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const cell = { type: 'table_cell', attrs: { colspan: 1e9 }, content: [{ type: 'paragraph' }] };
		const table = { type: 'table', content: [{ type: 'table_row', content: [cell] }] };
		const read = readDoc(schema, { type: 'doc', content: [table] });
		expect([read.kept, read.readOnly]).toEqual([1, false]);
		expect(read.doc.firstChild!.attrs.json).toEqual(table);
	});
});
