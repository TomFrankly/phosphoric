// A link's options (PageEditor's `linkOptions`): Open in new tab, Mark as nofollow and Mark as
// sponsored change the link's Markdown attribute block, and everything else about the link stays.
import { describe, expect, it } from 'vitest';
import { undo } from 'prosemirror-history';
import { DOMParser, DOMSerializer } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import { linkAround, setLink, setLinkOption } from '../extensions/link';
import { barState } from '../extensions/menus';
import { fromMarkdown, writeMarkdown } from '../markdown';
import { schema } from '../presets/page';
import { doc, editorWith, p } from '../testing';

/** An editor on this Markdown, the caret inside the first link. */
function onLink(md: string) {
	const view = editorWith(doc(p('<>')));
	const page = fromMarkdown(md, view.state.schema);
	view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, page.content));
	let at = 0;
	view.state.doc.descendants((n, pos) => void (!at && view.state.schema.marks.link.isInSet(n.marks) && (at = pos + 1)));
	view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)));
	return view;
}
const md = (view: ReturnType<typeof onLink>) => writeMarkdown(view.state.doc);

describe('a link’s options', () => {
	it('turns nofollow off and on again, the rest of the block as it was', () => {
		const view = onLink('Try [Creator\'s Companion](https://example.com/cc){rel="nofollow sponsored"} today.\n');
		expect(setLinkOption(view, 'nofollow', false)).toBe(true);
		expect(md(view)).toBe('Try [Creator\'s Companion](https://example.com/cc){rel="sponsored"} today.\n');
		setLinkOption(view, 'sponsored', false);
		expect(md(view)).toBe("Try [Creator's Companion](https://example.com/cc) today.\n");
		expect(linkAround(view.state, view.state.selection.from)?.attributes).toBeNull();
		setLinkOption(view, 'sponsored', true);
		setLinkOption(view, 'nofollow', true);
		expect(md(view)).toBe('Try [Creator\'s Companion](https://example.com/cc){rel="nofollow sponsored"} today.\n');
	});

	it('changes nothing, and adds no undo step, when the option is already that way', () => {
		const view = onLink('[a](/x/){rel="nofollow"}\n');
		const before = view.state.doc;
		expect(setLinkOption(view, 'nofollow', true)).toBe(false);
		expect(view.state.doc).toBe(before);
	});

	it('opens in a new tab with a target, beside the rel', () => {
		const view = onLink('[a](/x/){rel="nofollow"}\n');
		setLinkOption(view, 'newTab', true);
		expect(md(view)).toBe('[a](/x/){rel="nofollow" target="_blank"}\n');
		undo(view.state, view.dispatch);
		expect(md(view)).toBe('[a](/x/){rel="nofollow"}\n');
	});

	it('covers the whole link, whatever marks are inside it', () => {
		const view = onLink('[plain **bold** *slanted*](/x/) after\n');
		setLinkOption(view, 'sponsored', true);
		expect(md(view)).toBe('[plain **bold** *slanted*](/x/){rel="sponsored"} after\n');
	});

	it('keeps the block when the address changes, and tells the bar', () => {
		const view = onLink('[a](/x/){rel="nofollow" data-track="yes"}\n');
		view.focus();
		expect(barState(view)).toMatchObject({ href: '/x/', attributes: '{rel="nofollow" data-track="yes"}', caretInLink: true });
		setLink(view, 'https://example.com/y');
		expect(md(view)).toBe('[a](https://example.com/y){rel="nofollow" data-track="yes"}\n');
	});

	it('leaves a link as it is when its own address is set again, or one a link can’t have', () => {
		for (const link of ['[a](cells.md "T")\n', '[a](obsidian://open?vault=x)\n']) {
			const view = onLink(link);
			setLink(view, linkAround(view.state, view.state.selection.from)!.href);
			expect(md(view)).toBe(link);
			setLink(view, 'javascript:alert(1)');
			expect(md(view)).toBe(link);
		}
	});

	it('survives the editor’s own copy and paste (its HTML)', () => {
		const page = fromMarkdown('## Tips {#tips}\n\n[a](/x/){rel="nofollow"}\n\n![p](https://example.com/p.jpg){align=right width=300}\n', schema);
		const holder = document.createElement('div');
		holder.append(DOMSerializer.fromSchema(schema).serializeFragment(page.content));
		const back = DOMParser.fromSchema(schema).parse(holder);
		expect(writeMarkdown(back)).toBe(writeMarkdown(page));
	});
});
