/** Block ids (ids.ts): the format, repeatable ids, and `fixIds`'s rules. */
import type { Node } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import { describe, expect, it } from 'vitest';
import { schema } from '../presets/page';
import { bullet, doc, p, quote } from '../testing';
import { findBlockById, fixIds, idBlocks, isBlockId, newBlockId, seededIds } from './ids';

const ids = (d: Node) => idBlocks(d).map((b) => b.id);
const withIds = (d: Node, list: string[]) => {
	const tr = new Transform(d);
	idBlocks(d).forEach((b, i) => tr.setNodeAttribute(b.pos, 'id', list[i]));
	return tr.doc;
};
const counter = () => {
	let n = 0;
	return () => `new${String(++n).padStart(7, '0')}`;
};

describe('block ids', () => {
	it('are 10 characters of 0-9 and a-z', () => {
		for (let i = 0; i < 50; i++) expect(newBlockId()).toMatch(/^[0-9a-z]{10}$/);
	});

	it('keep another app’s plain token, not an empty or odd one', () => {
		expect(isBlockId('3f2b9c1e-aa21-4c55-9d1e-6b1c7f0a2d44')).toBe(true);
		expect(isBlockId('')).toBe(false);
		expect(isBlockId('a b')).toBe(false);
		expect(isBlockId(null)).toBe(false);
	});

	it('come out the same from the same seed', () => {
		const a = seededIds('page'), b = seededIds('page'), c = seededIds('other');
		const first = [a(), a(), a()];
		expect([b(), b(), b()]).toEqual(first);
		expect(c()).not.toBe(first[0]);
	});

	it('go on every block, in quotes too, but not inside text', () => {
		const tr = new Transform(doc(p('a'), quote(p('b')), bullet('c')).node);
		fixIds(tr, counter());
		expect(ids(tr.doc)).toEqual(['new0000001', 'new0000002', 'new0000003', 'new0000004']);
	});

	it('are left alone when they are already unique', () => {
		const d = withIds(doc(p('a'), p('b')).node, ['aaaaaaaaaa', 'bbbbbbbbbb']);
		const tr = new Transform(d);
		fixIds(tr, counter());
		expect(tr.steps).toHaveLength(0);
	});

	it('on load, the first of two equal ids keeps it', () => {
		const tr = new Transform(withIds(doc(p('a'), p('b')).node, ['same000000', 'same000000']));
		fixIds(tr, counter());
		expect(ids(tr.doc)).toEqual(['same000000', 'new0000001']);
	});

	it('a copy above the original: the original keeps its id', () => {
		const before = withIds(doc(p('a'), p('b')).node, ['aaaaaaaaaa', 'bbbbbbbbbb']);
		const tr = new Transform(before).insert(0, before.child(1));
		fixIds(tr, counter(), { before, mapping: tr.mapping, back: tr.mapping.invert() });
		expect(ids(tr.doc)).toEqual(['new0000001', 'aaaaaaaaaa', 'bbbbbbbbbb']);
	});

	it('a moved block keeps its id', () => {
		const before = withIds(doc(p('a'), p('b')).node, ['aaaaaaaaaa', 'bbbbbbbbbb']);
		const a = before.child(0);
		const tr = new Transform(before).delete(0, a.nodeSize);
		tr.insert(tr.doc.content.size, a);
		fixIds(tr, counter(), { before, mapping: tr.mapping, back: tr.mapping.invert() });
		expect(ids(tr.doc)).toEqual(['bbbbbbbbbb', 'aaaaaaaaaa']);
	});

	it('a block made fresh in place of another takes its id back', () => {
		const before = withIds(doc(p('a'), p('b')).node, ['aaaaaaaaaa', 'bbbbbbbbbb']);
		const tr = new Transform(before).replaceWith(0, before.child(0).nodeSize, schema.nodes.heading.create({ level: 1 }, schema.text('a')));
		fixIds(tr, counter(), { before, mapping: tr.mapping, back: tr.mapping.invert() });
		expect(ids(tr.doc)).toEqual(['aaaaaaaaaa', 'bbbbbbbbbb']);
		expect(tr.doc.child(0).type.name).toBe('heading');
	});

	it('are found by id', () => {
		const d = withIds(doc(p('a'), quote(p('b'))).node, ['aaaaaaaaaa', 'qqqqqqqqqq', 'bbbbbbbbbb']);
		expect(findBlockById(d, 'bbbbbbbbbb')?.node.textContent).toBe('b');
		expect(findBlockById(d, 'nope')).toBeNull();
	});
});
