/** Links and embeds read from saved JSON and HTML: kept as written, never followed to an unsafe scheme. */
import { DOMParser as PMDOMParser, type Mark, type Node } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { docFrom } from '../../presets/page';
import { schema } from '../../presets/page';

type Spec = [string, Record<string, unknown>, ...unknown[]];
const linked = (href: string) => docFrom({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'click', marks: [{ type: 'link', attrs: { href } }] }] }] });
const linkDom = (href: string) => {
	const mark = linked(href).firstChild!.firstChild!.marks[0] as Mark;
	return schema.marks.link.spec.toDOM!(mark, true) as unknown as Spec;
};

describe('a document loaded from saved JSON', () => {
	it('keeps a web link', () => {
		expect(linkDom('https://example.com/')[1].href).toBe('https://example.com/');
	});

	it('keeps a relative link relative', () => {
		expect(linkDom('cells.md')[1].href).toBe('cells.md');
		expect(linkDom('../guide/cells.md#rows')[1].href).toBe('../guide/cells.md#rows');
		expect(linkDom('/docs')[1].href).toBe('/docs');
		expect(linkDom('#top')[1].href).toBe('#top');
	});

	it('shows a scheme hidden by spaces or control characters without its address', () => {
		expect(linkDom('java\tscript:alert(1)')[1].href).toBeUndefined();
		expect(linkDom('java\nscript:alert(1)')[1].href).toBeUndefined();
		expect(linkDom('\u0001javascript:alert(1)')[1].href).toBeUndefined();
	});

	it('reads a relative link from HTML as written', () => {
		const dom = new DOMParser().parseFromString('<p><a href="cells.md">x</a> <a href="javascript:alert(1)">y</a></p>', 'text/html');
		const doc = PMDOMParser.fromSchema(schema).parse(dom.body);
		const hrefs: unknown[] = [];
		doc.descendants((n) => void n.marks.forEach((m) => hrefs.push(m.attrs.href)));
		expect(hrefs).toEqual(['cells.md']);
	});

	it('shows a javascript: link without its address', () => {
		expect(linkDom('javascript:alert(1)')[1].href).toBeUndefined();
		expect(linkDom(' JavaScript:alert(1)')[1].href).toBeUndefined();
		expect(linkDom('data:text/html,<script>1</script>')[1].href).toBeUndefined();
	});

	it('plays no embed that isn’t a known video page', () => {
		const node = docFrom({ type: 'doc', content: [{ type: 'embed', attrs: { href: 'javascript:alert(1)' } }] }).firstChild as Node;
		const [, attrs, frame] = schema.nodes.embed.spec.toDOM!(node) as unknown as [string, Record<string, unknown>, Spec];
		expect(attrs['data-embed']).toBe('');
		expect(frame[1].src).toBe('about:blank');
	});
});

describe('an address a page can’t follow', () => {
	it.each(['obsidian://open?vault=x', 'file:///Users/me/a.txt', 'page:abc'])('%s is kept on the link, with nothing to click', (href) => {
		const attrs = linkDom(href)[1];
		expect(attrs.href).toBeUndefined();
		expect(attrs['data-href']).toBe(href);
	});

	it('comes back from a copy with its address and title', () => {
		const dom = new DOMParser().parseFromString('<p><a data-href="obsidian://x" data-title="T">x</a> <a data-href="javascript:alert(1)">y</a></p>', 'text/html');
		const marks: unknown[] = [];
		PMDOMParser.fromSchema(schema).parse(dom.body).descendants((n) => void n.marks.forEach((m) => marks.push(m.attrs)));
		expect(marks).toEqual([expect.objectContaining({ href: 'obsidian://x', title: 'T' })]);
	});

	it('follows a phone link', () => expect(linkDom('tel:+15551234')[1].href).toBe('tel:+15551234'));
});

it('shows a script with digits where a port would be without its address', () => {
	for (const href of ['javascript:1/alert(1)', 'javascript:1?alert(1):0', 'java\tscript:1/alert(1)', 'data:1/x', 'vbscript:1']) expect(linkDom(href)[1].href, href).toBeUndefined();
	expect(linkDom('localhost:5173/x')[1].href).toBe('localhost:5173/x');
});
