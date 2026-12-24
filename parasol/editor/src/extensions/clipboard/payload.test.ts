// What a copy writes beyond the nested lists: container HTML, loop clips,
// `data-src` and the trimmed text; the editor's own type with ids re-made; bare text; the order of
// write tries.
import { Schema, type Node as PMNode } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { schema } from '../../presets/page';
import { bareText, blocksHtml, blocksToClipboard, decodeBlocks, encodeBlocks, writeAttempts } from './index';

const { nodes } = schema;
const p = (text: string) => nodes.paragraph.create(null, text ? schema.text(text) : null);
const row = (depth: number, text: string, kind = 'bullet') => nodes.flat_list_item.create({ kind, depth }, schema.text(text));

// A host's schema with container and clip nodes, as their extensions would add them.
const host = new Schema({
	nodes: {
		doc: { content: 'block+' },
		paragraph: { group: 'block', content: 'inline*', toDOM: () => ['p', 0] },
		callout: { group: 'block', content: 'block+', attrs: { kind: { default: 'note' } }, toDOM: (n) => ['aside', { class: `callout callout-${n.attrs.kind}` }, ['span', { class: 'callout-icon', contenteditable: 'false' }, '💡'], ['div', 0]] },
		toggle: { group: 'block', content: 'toggle_summary block+', toDOM: () => ['details', 0] },
		toggle_summary: { content: 'inline*', toDOM: () => ['summary', 0] },
		framed: { group: 'block', content: 'block+', clipboardHTML: (_n: PMNode, inner: string) => `<section data-framed>${inner}</section>` },
		video: { group: 'block', atom: true, attrs: { src: {}, loop: { default: false }, alt: { default: '' } } },
		text: { group: 'inline' },
	},
});
const hp = (t: string) => host.nodes.paragraph.create(null, host.text(t));

describe('blocks that hold blocks', () => {
	it('a callout writes the blocks inside it where its toDOM puts them', () => {
		expect(blocksHtml([host.nodes.callout.create(null, [hp('a'), hp('b')])])).toBe('<aside class="callout callout-note"><span class="callout-icon" contenteditable="false">💡</span><div><p>a</p><p>b</p></div></aside>');
	});
	it('a toggle writes its summary and its blocks', () => {
		expect(blocksHtml([host.nodes.toggle.create(null, [host.nodes.toggle_summary.create(null, host.text('More')), hp('inside')])])).toBe('<details><summary>More</summary><p>inside</p></details>');
	});
	it('a node spec’s own clipboardHTML gets the HTML of its blocks', () => {
		expect(blocksHtml([host.nodes.framed.create(null, [hp('x')])])).toBe('<section data-framed><p>x</p></section>');
	});
	it('list rows inside a quote are nested lists', () => {
		expect(blocksHtml([nodes.blockquote.create(null, [row(0, 'a'), row(1, 'b')])])).toBe('<blockquote><ul><li>a<ul><li>b</li></ul></li></ul></blockquote>');
	});
});

describe('pictures and clips', () => {
	it('carry their stored path in data-src', () => {
		expect(blocksHtml([nodes.image.create({ src: 'https://x.com/a.png', alt: 'a' })])).toBe('<img src="https://x.com/a.png" data-src="https://x.com/a.png" alt="a" referrerpolicy="no-referrer">');
		expect(blocksHtml([nodes.video.create({ src: 'https://x.com/c.mp4' })])).toBe('<video src="https://x.com/c.mp4" data-src="https://x.com/c.mp4" controls></video>');
	});
	it('a loop clip is a muted video that plays itself', () => {
		expect(blocksHtml([host.nodes.video.create({ src: 'https://x.com/c.mp4', loop: true, alt: 'spin' })])).toBe('<video src="https://x.com/c.mp4" data-src="https://x.com/c.mp4" aria-label="spin" autoplay loop muted playsinline></video>');
	});
});

describe('the text', () => {
	it('has no new line at the end', () => {
		expect(blocksToClipboard([nodes.code_block.create(null, schema.text('x'))]).text.endsWith('\n')).toBe(false);
	});
	it('is bare text with Markdown off: a line a block, rows indented', () => {
		expect(blocksToClipboard([nodes.heading.create({ level: 1 }, schema.text('T')), row(0, 'a'), row(1, 'b')], false).text).toBe('T\na\n  b');
		expect(bareText([nodes.blockquote.create(null, [p('q')])])).toBe('q');
	});
});

describe('the editor’s own type', () => {
	it('round-trips the blocks, a run that starts nested included', () => {
		const blocks = [row(1, 'a'), row(2, 'b'), p('c')];
		expect(decodeBlocks(encodeBlocks(blocks), schema)?.map((n) => n.toJSON())).toEqual(blocks.map((n) => n.toJSON()));
	});
	it('drops block ids so a pasted copy gets new ones, and keeps a mention’s', () => {
		const json = JSON.stringify({ v: 1, blocks: [{ type: 'paragraph', attrs: { id: 'b1' }, content: [{ type: 'mention', attrs: { id: 'm1', label: 'Tent' } }] }] });
		const [para] = decodeBlocks(json, schema)!;
		expect(para.attrs.id ?? null).toBeNull();
		expect(para.firstChild?.attrs.id).toBe('m1');
	});
	it('is null for anything else: not ours, or a node this schema doesn’t have', () => {
		expect(decodeBlocks('hello', schema)).toBeNull();
		expect(decodeBlocks(JSON.stringify({ v: 1, blocks: [{ type: 'table' }] }), schema)).toBeNull();
	});
});

describe('writing outside a copy event', () => {
	it('tries the richest set of types first, then fewer', () => {
		const tries = writeAttempts({ html: '<p>a</p>', text: 'a', blocks: '{}', image: new Blob(['x'], { type: 'image/png' }) }).map((t) => Object.keys(t).sort().join(' '));
		expect(tries).toEqual([
			'image/png text/html text/plain web application/x-parasol-blocks+json',
			'image/png text/html text/plain',
			'text/html text/plain web application/x-parasol-blocks+json',
			'text/html text/plain',
			'text/plain',
		]);
	});
});
