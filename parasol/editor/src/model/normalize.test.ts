/** The document normalizer (normalize.ts): list depths, empty containers, never an empty page. */
import { describe, expect, it } from 'vitest';
import { schema } from '../presets/page';
import { bullet, doc, dumpDoc, numbered, p, quote, type TaggedDoc } from '../testing';
import { normalizeDoc } from './normalize';

const fixed = (t: TaggedDoc) => dumpDoc(normalizeDoc(t.node));
const lines = (t: TaggedDoc) => dumpDoc(t.node);

describe('normalizeDoc', () => {
	it('leaves a sound document as it is (the same node)', () => {
		const d = doc(p('a'), bullet('b'), bullet(1, 'c'), bullet(2, 'd'), p('e'), bullet(1, 'f')).node;
		expect(normalizeDoc(d)).toBe(d);
	});

	it('puts the first row at depth 0', () => {
		expect(fixed(doc(bullet(2, 'a'), bullet(3, 'b')))).toBe(lines(doc(bullet('a'), bullet(1, 'b'))));
	});

	it('lets a row sit one under the block above, never more', () => {
		expect(fixed(doc(bullet('a'), bullet(3, 'b'), bullet(4, 'c'), bullet(1, 'd')))).toBe(lines(doc(bullet('a'), bullet(1, 'b'), bullet(2, 'c'), bullet(1, 'd'))));
		expect(fixed(doc(p('a'), numbered(2, 'b')))).toBe(lines(doc(p('a'), numbered(1, 'b'))));
	});

	it('clamps rows inside a quote from its own start', () => {
		expect(fixed(doc(bullet('a'), quote(bullet(1, 'b'), bullet(3, 'c'))))).toBe(lines(doc(bullet('a'), quote(bullet('b'), bullet(1, 'c')))));
	});

	it('reads a broken depth or kind as a sound one', () => {
		const row = (attrs: Record<string, unknown>) => schema.nodes.flat_list_item.create(attrs, schema.text('x'));
		const d = schema.node('doc', null, [row({ depth: 0 }), row({ depth: 1.7 }), row({ depth: -2 }), row({ depth: 'x' }), row({ depth: 0, kind: 'star' })]);
		const out = normalizeDoc(d);
		expect([0, 1, 2, 3, 4].map((i) => out.child(i).attrs.depth)).toEqual([0, 1, 0, 0, 0]);
		expect(out.child(4).attrs.kind).toBe('bullet');
	});

	it('removes empty quotes, and a quote left empty by that', () => {
		const empty = schema.nodes.blockquote.create();
		const d = schema.topNodeType.create(null, [schema.nodes.paragraph.create(null, schema.text('a')), empty, schema.nodes.blockquote.create(null, [empty])]);
		expect(dumpDoc(normalizeDoc(d))).toBe(lines(doc(p('a'))));
	});

	it('gives an empty page one empty paragraph', () => {
		expect(dumpDoc(normalizeDoc(schema.topNodeType.create(null, [])))).toBe('p ""');
		expect(dumpDoc(normalizeDoc(schema.topNodeType.create(null, [schema.nodes.blockquote.create()])))).toBe('p ""');
	});
});
