// Directive blocks: a `::name[label]{attributes}` line is one block, read and written byte for
// byte, an atom in the editor, and only in an editor that asks for it.
import { describe, expect, it } from 'vitest';
import { NodeSelection } from 'prosemirror-state';
import { moveBlocks } from '../block-commands';
import { slashItemsOf } from '../../core/runtime';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { pageEditorExtensions } from '../../presets/page-editor';
import { pageExtensionsWith, pageSchemaWith, schema as pageSchema } from '../../presets/page';
import { doc, editorWith, p, press } from '../../testing';
import { directiveViews, type DirectiveProps } from '../../ui/directive-view.svelte';
import { DIRECTIVE, directive, readDirective, setDirective, type DirectiveOptions } from '.';

const schema = pageSchemaWith({ directives: true });
const round = (md: string) => writeMarkdown(fromMarkdown(md, schema));

/** Every form a real site's content holds. */
const LINES = [
	'::table[3]',
	'::link-card[amzn-a-game-of-thrones]',
	'::youtube[dQw4w9WgXcQ]',
	'::youtube[dQw4w9WgXcQ]{start=42}',
	'::youtube{list="PLb-clNW-ACdUE35wPjsfU12-X1gyYBNZQ"}',
	"::subscribe-button[I'm in!]",
	'::amazon-image{link="amzn-10-steps" align="right"}',
	'::post-tiles{ids="wp-10764,wp-19297"}',
	'::product-box',
	'::product-box[Audible]{text="Get a <strong>free audiobook</strong> when you sign up." href="https://amzn.to/310IqQp" button="Get Your Free Audiobook" asin="B00NB86OYE"}',
	'::related-post[13 Email Apps to Help You Tame Your Inbox]{#wp-9325 description="A fight with a hydra; these apps {help}." image="/wp-content/uploads/a.jpg"}',
	'::spotify[spotify:user:example:playlist:37Jw9k7SN1yql1APa4TjM8]',
	'::button[College Packing List]{href="/college-packing-list/"}',
	'::podcast-player[https://example.com/a_b*c.mp3]',
	'::note[a [nested] label and an escaped \\] bracket]',
];

/** An editor with directive blocks on this Markdown. */
function editorOn(md: string, directives?: DirectiveOptions) {
	const view = editorWith(doc(p('x')), { extensions: [...pageExtensionsWith({ directives: true }, pageEditorExtensions), directiveViews], editor: { directives } });
	view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, fromMarkdown(md, view.state.schema).content));
	return view;
}
const at = (view: ReturnType<typeof editorOn>, name: string) => {
	let found = -1;
	view.state.doc.forEach((n, pos) => void (found < 0 && n.type.name === DIRECTIVE && n.attrs.name === name && (found = pos)));
	return found;
};

describe('a directive line in Markdown', () => {
	it.each(LINES)('reads %s as one block and writes it back as it was', (line) => {
		const page = fromMarkdown(`Before.\n\n${line}\n\nAfter.\n`, schema);
		expect(page.child(1).type.name).toBe(DIRECTIVE);
		expect(page.childCount).toBe(3);
		expect(writeMarkdown(page)).toBe(`Before.\n\n${line}\n\nAfter.\n`);
	});

	it('keeps the name, the label and the attribute block as written', () => {
		expect(readDirective('::youtube[abc]{start=42}')).toEqual({ name: 'youtube', label: 'abc', attributes: '{start=42}' });
		expect(readDirective('::search-page')).toEqual({ name: 'search-page', label: null, attributes: null });
		expect(readDirective('::x[]')).toEqual({ name: 'x', label: '', attributes: null });
	});

	it('leaves alone what is not a leaf directive', () => {
		for (const line of ['::youtube[abc] and more', '::youtube[abc', ':::column', '::::columns', ':: spaced', '::9lives', 'text ::table[1]', '::x{a="b}']) expect(readDirective(line), line).toBeNull();
		expect(round('A line ::table[1] in text.\n')).toBe('A line ::table\\[1\\] in text.\n');
	});

	it('ends the paragraph above it, and leaves the columns their container', () => {
		const page = fromMarkdown('Some text\n::table[1]\n', schema);
		expect([page.child(0).type.name, page.child(1).type.name]).toEqual(['paragraph', DIRECTIVE]);
		const cols = '::::columns\n:::column\n::youtube[a]\n:::\n:::column\nRight\n:::\n::::\n';
		expect(fromMarkdown(cols, schema).child(0).type.name).toBe('column_list');
		expect(round(cols)).toBe(cols);
	});

	it('writes a directive nested under a list row indented, and reads it back there', () => {
		const md = '- A row\n\n  ::table[2]\n';
		const page = fromMarkdown(md, schema);
		expect(page.child(1).attrs.depth).toBe(1);
		expect(writeMarkdown(page)).toBe(md);
	});

	it('is text in the page preset, which did not ask for it', () => {
		expect(pageSchema.nodes[DIRECTIVE]).toBeUndefined();
		expect(pageSchema.nodes.html_comment).toBeUndefined();
		expect(fromMarkdown('::table[3]\n', pageSchema).child(0).type.name).toBe('paragraph');
		expect(pageSchemaWith({})).toBe(pageSchema);
	});
});

describe('a directive block in the editor', () => {
	it('is an atom: selected whole, with nowhere to type', () => {
		const view = editorOn('One.\n\n::table[3]\n\nTwo.\n');
		const node = view.state.doc.child(1);
		expect([node.isAtom, node.isLeaf, node.type.spec.selectable, node.type.spec.draggable]).toEqual([true, true, true, true]);
		expect(NodeSelection.isSelectable(node)).toBe(true);
		const dom = view.dom.querySelector<HTMLElement>('.pm-directive')!;
		expect(dom.getAttribute('contenteditable')).toBe('false');
		expect(dom.textContent).toBe('Table3');
	});

	it('shows its name and label when the app gave no component, or its attributes with no label', () => {
		const view = editorOn('::link-card[some-slug]\n\n::youtube{list="PL1"}\n\n::search-page\n');
		const shown = [...view.dom.querySelectorAll('.pm-directive')].map((el) => [el.querySelector('.pm-directive-name')?.textContent, el.querySelector('.pm-directive-detail')?.textContent ?? null]);
		expect(shown).toEqual([['Link card', 'some-slug'], ['Youtube', 'list="PL1"'], ['Search page', null]]);
	});

	it('is deleted when selected, and moved as a block, the Markdown otherwise as it was', () => {
		const view = editorOn('One.\n\n::youtube[abc]{start=42}\n\nTwo.\n');
		const pos = at(view, 'youtube');
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
		expect(moveBlocks('down', [pos])(view.state, view.dispatch)).toBe(true);
		expect(writeMarkdown(view.state.doc)).toBe('One.\n\nTwo.\n\n::youtube[abc]{start=42}\n');
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, at(view, 'youtube'))));
		press(view, 'Backspace');
		expect(writeMarkdown(view.state.doc)).toBe('One.\n\nTwo.\n');
	});

	it('changes its label and attribute block through setDirective, escaping what would end the label', () => {
		const view = editorOn('::youtube[abc]{start=42}\n');
		expect(setDirective(view, 0, { label: 'x]y' })).toBe(true);
		expect(writeMarkdown(view.state.doc)).toBe('::youtube[x\\]y]{start=42}\n');
		expect(setDirective(view, 0, { attributes: null, label: 'xyz' })).toBe(true);
		expect(writeMarkdown(view.state.doc)).toBe('::youtube[xyz]\n');
		expect(setDirective(view, 0, { label: 'xyz' })).toBe(false);
		expect(setDirective(view, 0, { attributes: '{not a block' })).toBe(false);
	});

	it('draws the app’s component for a name, with the directive as its props, and the box for the rest', () => {
		let got: DirectiveProps | undefined;
		// A Svelte component is a function of its target and props; this one keeps the props it was given.
		const Video = ((_anchor: unknown, props: DirectiveProps): void => void (got = props)) as unknown as DirectiveOptions[string];
		const view = editorOn('::youtube[a\\]b]{start=42 .wide}\n\n::table[3]\n', { youtube: Video });
		const [video, table] = [...view.dom.querySelectorAll<HTMLElement>('.pm-directive')];
		expect(video.hasAttribute('data-drawn')).toBe(true);
		expect(table.hasAttribute('data-drawn')).toBe(false);
		expect(table.textContent).toBe('Table3');
		expect(got).toMatchObject({ name: 'youtube', label: 'a]b', block: '{start=42 .wide}', selected: false, readOnly: false });
		expect(got!.attributes).toEqual([{ key: 'start', value: '42' }, { key: 'class', value: 'wide' }]);
		got!.update({ label: 'next' });
		expect(writeMarkdown(view.state.doc)).toBe('::youtube[next]{start=42 .wide}\n\n::table[3]\n');
	});

	it('leaves a press on a control inside a drawn directive to the control, and takes any other press itself', () => {
		const Player = ((anchor: Node): void => void anchor.parentNode!.append(Object.assign(document.createElement('button'), { textContent: 'Play' }), Object.assign(document.createElement('span'), { textContent: 'poster' }))) as unknown as DirectiveOptions[string];
		const view = editorOn('::youtube[abc]\n', { youtube: Player });
		const desc = (view as unknown as { docView: { children: { stopEvent(e: Event): boolean }[] } }).docView.children[0];
		const on = (sel: string, type = 'mousedown') => {
			let stopped = false;
			const el = view.dom.querySelector(`.pm-directive ${sel}`)!;
			el.addEventListener(type, (e) => (stopped = desc.stopEvent(e)), { once: true });
			el.dispatchEvent(new Event(type, { bubbles: true }));
			return stopped;
		};
		expect(on('button')).toBe(true);
		// Not a control: the editor is contenteditable above it, which must not count.
		expect(on('span')).toBe(false);
		expect(on('button', 'dragstart')).toBe(false);
	});

	it('adds a row to the / menu for a name with `insert`, which puts an empty one under the caret', () => {
		const view = editorOn('Text\n', { youtube: { insert: { label: 'YouTube video', icon: 'lucide:youtube' } }, table: {}, 'post-archive': { insert: { label: 'Post archive', directive: { label: null } } } });
		const rows = slashItemsOf(view.state).filter((i) => i.id.startsWith('directive-'));
		expect(rows.map((r) => [r.id, r.label, r.group])).toEqual([['directive-youtube', 'YouTube video', 'Media'], ['directive-post-archive', 'Post archive', 'Media']]);
		for (const row of rows) if (typeof row.run === 'function') row.run(view.state, view.dispatch);
		expect(writeMarkdown(view.state.doc)).toBe('Text\n\n::youtube[]\n\n::post-archive\n');
	});

	it('has no / rows and no directive node in an editor that did not ask', () => {
		const view = editorWith(doc(p('::table[3]<>')));
		expect(view.state.schema.nodes[DIRECTIVE]).toBeUndefined();
		expect(slashItemsOf(view.state).some((i) => i.id.startsWith('directive-'))).toBe(false);
		expect(directive.name).toBe('directive');
	});
});
