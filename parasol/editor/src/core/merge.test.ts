/** mergeDocs: a page changed here and somewhere else at once (core/merge.ts). */
import { Fragment, type Node } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { normalizeDoc } from '../model/normalize';
import { readPage, schema } from '../presets/page';
import { bullet, callout, column, columns, doc, h1, p, quote, summary, table, td, todo, toggle, tr } from '../testing/builders';
import { randomPage, Rng } from '../testing/arbitrary';
import { mergeDocs, nearest } from './merge';
import { mergeDocs as published } from '@parasolui/editor/merge';
import { docJSON, readDoc, schema as pageSchema } from '@parasolui/editor/schema';

type Tagged = ReturnType<typeof doc>;
/** A page with its ids, as an editor opened it. */
const open = (d: Tagged): Node => readPage(d.node.toJSON()).doc;
const text = (d: Node) => d.textBetween(0, d.content.size, '|');
/** The page as another window has it: blocks keep their ids, and `change` rewrites its JSON. */
const edit = (d: Node, change: (json: any) => void): Node => {
	const json = structuredClone(d.toJSON());
	change(json);
	return normalizeDoc(schema.nodeFromJSON(json));
};
const words = (t: string) => [{ type: 'text', text: t }];
const line = (t: string) => ({ type: 'paragraph', content: words(t) });

it('merges saved pages outside an editor, by the package’s own entries', () => {
	const saved = (...lines: string[]) => ({ type: 'doc', content: lines.map((t, i) => ({ ...line(t), attrs: { id: `b${i}` } })) });
	const read = (page: unknown) => readDoc(pageSchema, page).doc;
	const { doc: d, conflicts } = published(read(saved('one', 'two', 'three')), read(saved('one, mine', 'two', 'three')), read(saved('one', 'two, theirs', 'three, theirs')));
	expect((docJSON(d) as { content: { content: { text: string }[] }[] }).content.map((b) => b.content[0].text)).toEqual(['one, mine', 'two, theirs', 'three, theirs']);
	expect(conflicts).toEqual([]);
});

describe('mergeDocs', () => {
	const base = open(doc(p('one'), p('two'), p('three')));
	it('keeps changes to different blocks, blocks added on both sides and a block deleted on one', () => {
		const mine = edit(base, (j) => ((j.content[0].content = words('one, mine')), j.content.push(line('added here'))));
		const theirs = edit(base, (j) => ((j.content[2].content = words('three, theirs')), j.content.splice(1, 1), j.content.push(line('added there'))));
		const { doc: d, conflicts } = mergeDocs(base, mine, theirs);
		expect(text(d)).toBe('one, mine|three, theirs|added here|added there');
		expect(conflicts).toEqual([]);
	});
	it('the same block changed on both sides: this side’s stays, the other’s is handed over', () => {
		const mine = edit(base, (j) => (j.content[1].content = words('two, mine')));
		const theirs = edit(base, (j) => (j.content[1].content = words('two, theirs')));
		const { doc: d, conflicts } = mergeDocs(base, mine, theirs);
		expect(text(d)).toBe('one|two, mine|three');
		expect(conflicts.map((c) => [c.mine.textContent, c.theirs.textContent])).toEqual([['two, mine', 'two, theirs']]);
	});
	it('a block deleted on one side and written in on the other stays, either way round', () => {
		const wrote = edit(base, (j) => (j.content[1].content = words('two and more')));
		const gone = edit(base, (j) => j.content.splice(1, 1));
		expect(text(mergeDocs(base, wrote, gone).doc)).toBe('one|two and more|three');
		expect(text(mergeDocs(base, gone, wrote).doc)).toBe('one|two and more|three');
	});
	it('a block moved on one side and written in on the other is there once, with the words', () => {
		const moved = edit(base, (j) => j.content.push(...j.content.splice(0, 1)));
		const wrote = edit(base, (j) => (j.content[0].content = words('one and more')));
		expect(text(mergeDocs(base, moved, wrote).doc)).toBe('two|three|one and more');
		expect(text(mergeDocs(base, wrote, moved).doc).match(/one/g)).toHaveLength(1);
		expect(text(mergeDocs(base, wrote, moved).doc)).toContain('one and more');
	});
	it('the text of a block here and its ticks and colors there meet', () => {
		const was = open(doc(todo('milk')));
		const mine = edit(was, (j) => (j.content[0].content = words('oat milk')));
		const theirs = edit(was, (j) => Object.assign(j.content[0].attrs, { checked: true, color: 'red' }));
		const { doc: d, conflicts } = mergeDocs(was, mine, theirs);
		expect(d.child(0).textContent).toBe('oat milk');
		expect(d.child(0).attrs).toMatchObject({ checked: true, color: 'red' });
		expect(conflicts).toEqual([]);
	});
	it.each<[string, Tagged]>([
		['a quote', doc(quote(p('a'), p('b')))],
		['a callout', doc(callout(p('a'), p('b')))],
		['a toggle', doc(toggle(summary('Title'), p('a'), p('b')))],
		['columns', doc(columns(column(p('a')), column(p('b'))))],
		['a table', doc(table(tr(td('a'), td('b'))))],
	])('different blocks in %s are both kept', (_, d) => {
		const was = open(d);
		const change = (from: string, to: string) => edit(was, (j) => Object.assign(j, JSON.parse(JSON.stringify(j).replace(`"text":"${from}"`, `"text":"${to}"`))));
		const { doc: merged, conflicts } = mergeDocs(was, change('a', 'mine'), change('b', 'theirs'));
		expect(text(merged)).toContain('mine');
		expect(text(merged)).toContain('theirs');
		expect(conflicts).toEqual([]);
	});
	it('works without ids that last: a page read from Markdown gets new ones each time', () => {
		const fresh = (...t: string[]) => open(doc(...t.map((s) => p(s))));
		const mine = fresh('one', 'two is mine now', 'three');
		const theirs = fresh('from there', 'one', 'two', 'three', 'four');
		expect(text(mergeDocs(fresh('one', 'two', 'three'), mine, theirs).doc)).toBe('from there|one|two is mine now|three|four');
	});
	it('a page typed in before its own content arrived has both', () => {
		const empty = open(doc(p('')));
		expect(text(mergeDocs(empty, open(doc(p('Quick'))), open(doc(h1('Title'), bullet('all of it')))).doc)).toBe('Quick|Title|all of it');
	});

	/** A page after a person has written, deleted, moved and added in it. Each new word is said once. */
	const wander = (rng: Rng, was: Node, side: string): Node => {
		let n = 0;
		const blocks = was.children.slice();
		for (let k = 1 + rng.int(4); k > 0; k--) {
			const i = rng.int(blocks.length);
			const b = blocks[i];
			switch (rng.int(5)) {
				case 0:
					blocks.splice(i, 0, schema.nodes.paragraph.create(null, schema.text(`${side}${n++}`)));
					break;
				case 1:
					if (blocks.length > 1) blocks.splice(i, 1);
					break;
				case 2:
					blocks.push(...blocks.splice(i, 1));
					break;
				default: {
					// Somewhere inside the block: at the end of one of its texts.
					let at = -1;
					b.descendants((c, pos) => void (c.isTextblock && (at < 0 || rng.int(3) === 0) && (at = pos + 1 + c.content.size)));
					const added = schema.text(` ${side}${n++}`);
					if (b.isTextblock) blocks[i] = b.copy(b.content.append(Fragment.from(added)));
					else if (at >= 0) blocks[i] = b.replace(at, at, was.type.schema.nodes.paragraph.create(null, added).slice(0));
				}
			}
		}
		return normalizeDoc(was.copy(Fragment.from(blocks)));
	};
	const said = (d: Node, side: string) => new Set((d.textBetween(0, d.content.size, ' ', ' ').match(new RegExp(`${side}\\d+`, 'g')) ?? []) as string[]);

	it('every word either side wrote is in the page or in a conflict, on any page', () => {
		for (let seed = 0; seed < Number(process.env.LOSS_RUNS ?? 600); seed++) {
			const rng = new Rng(seed);
			const was = readPage(randomPage(rng)).doc;
			const mine = wander(rng, was, 'MINE');
			const theirs = wander(rng, was, 'THEIRS');
			// Half the time with ids that don't last (Markdown).
			const bare = (d: Node) => (seed % 2 ? d : readPage(JSON.parse(JSON.stringify(d.toJSON(), (k, v) => (k === 'id' ? undefined : v)))).doc);
			const { doc: merged, conflicts } = mergeDocs(bare(was), bare(mine), bare(theirs));
			merged.check();
			const now = said(merged, 'MINE');
			for (const w of said(mine, 'MINE')) if (!now.has(w)) throw new Error(`seed ${seed}: ${w} is gone\n${was}\n${mine}\n${theirs}\n${merged}`);
			const all = new Set([...said(merged, 'THEIRS'), ...conflicts.flatMap((c) => [...said(c.theirs, 'THEIRS')])]);
			for (const w of said(theirs, 'THEIRS')) if (!all.has(w)) throw new Error(`seed ${seed}: ${w} is nowhere\n${was}\n${mine}\n${theirs}\n${merged}`);
			const ids = merged.children.flatMap((b) => (b.attrs.id ? [b.attrs.id] : []));
			expect(new Set(ids).size, `seed ${seed}`).toBe(ids.length);
		}
	}, 60_000);
	it('an id that ended up on another block there leaves no words out', () => {
		const start = edit(base, (j) => ((j.content[1].attrs.id = 'c'), (j.content[2].attrs.id = 'x')));
		const mine = edit(start, (j) => (j.content[1].content = words('two, mine')));
		const theirs = edit(start, (j) => ((j.content[1].attrs.id = 'y'), (j.content[2] = { ...line('three, theirs'), attrs: { id: 'c' } })));
		expect(text(mergeDocs(start, mine, theirs).doc)).toBe('one|two, mine|three, theirs');
	});
});

describe('nearest', () => {
	it('words that are only alike were not written on this side’s', () => {
		const [was, mine] = [open(doc(p('Buy'))), open(doc(p('Buy red apples.')))];
		expect(nearest([was, mine], open(doc(p('Buy green apples.'))))).toBe(was);
		expect(nearest([was, mine], open(doc(p('Buy red apples and pears.'))))).toBe(mine);
	});
	it('finds the save a page was written on', () => {
		const [first, second, third] = [doc(p('one'), p('two')), doc(p('one'), p('two, more')), doc(p('one, more'), p('two, more'))].map(open);
		expect(nearest([first, second, third], open(doc(p('one'), p('two'), p('theirs'))))).toBe(first);
		expect(nearest([first, second, third], open(doc(p('one, more'), p('two, more and theirs'))))).toBe(third);
	});
});
