/**
 * Callouts: the node, making one from the `/` menu, changing its kind (the head and the
 * `/` menu), the keys in one, HTML and Markdown in and out of the page schema.
 */
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { pageExtensions, schema } from '../../presets/page';
import { slashItemsOf } from '../../core/runtime';
import { bullet, callout, check, code, doc, editorWith, expectDoc, h1, keyTaken, p, paste, press, quote, type Case } from '../../testing';
import { TextSelection } from 'prosemirror-state';
import { docJSON } from '../../model/read';
import { calloutFromMenu, setCalloutKind, toggleCalloutIcon, toggleCalloutKind, wrapInCallout } from '.';

describe('the node', () => {
	it('is a container of blocks, plain by default: no kind, no icon', () => {
		const spec = schema.nodes.callout.spec;
		expect(spec.content).toBe('block+');
		expect(spec.container).toBe(true);
		const made = schema.nodes.callout.create(null, schema.nodes.paragraph.create());
		expect([made.attrs.kind, made.attrs.icon]).toEqual([null, null]);
	});

	it('reads <div data-callout> from pasted HTML, and writes it with its icon', () => {
		const v = editorWith(doc(p('<>')));
		paste(v, { html: '<div data-callout="warning"><p>Careful</p></div>' });
		const node = v.state.doc.child(0);
		expect(node.type.name).toBe('callout');
		expect(node.attrs.kind).toBe('warning');
		// HTML from before icons: the kind's icon, as it showed.
		expect(node.attrs.icon).toEqual({ type: 'icon', name: 'lucide:triangle-alert' });
		expect(node.textContent).toBe('Careful');
		expect(schema.nodes.callout.spec.toDOM!(node)).toEqual(['div', { class: 'pm-callout', 'data-callout': 'warning', 'data-callout-icon': '{"type":"icon","name":"lucide:triangle-alert"}' }, 0]);
	});

	it('a plain callout and one with an emoji go through HTML as they were', () => {
		for (const icon of [null, { type: 'emoji', emoji: '🚀' }]) {
			const v = editorWith(doc(p('<>')));
			const node = schema.nodes.callout.create({ kind: null, icon }, schema.nodes.paragraph.create(null, schema.text('x')));
			const [, attrs] = schema.nodes.callout.spec.toDOM!(node) as [string, Record<string, string>];
			paste(v, { html: `<div data-callout="${attrs['data-callout']}" data-callout-icon='${attrs['data-callout-icon']}'><p>x</p></div>` });
			expect([v.state.doc.child(0).attrs.kind, v.state.doc.child(0).attrs.icon]).toEqual([null, icon]);
		}
	});

	it('draws a plain callout with no head, an icon alone in the head, and a kind with its name', () => {
		const bare = { extensions: pageExtensions };
		const plain = editorWith(doc(callout(p('a<>'))), bare).dom.querySelector('.pm-callout') as HTMLElement;
		expect([plain.dataset.callout, plain.hasAttribute('data-has-icon'), plain.querySelector('.pm-callout-head')!.textContent]).toEqual(['', false, '']);
		const v = editorWith(doc(callout(p('a<>'))), bare);
		toggleCalloutIcon(0)(v.state, v.dispatch);
		const box = v.dom.querySelector('.pm-callout') as HTMLElement;
		expect(box.hasAttribute('data-has-icon')).toBe(true);
		expect(box.querySelector('[data-testid="callout-icon"] svg')).not.toBeNull();
		expect(box.querySelector('[data-testid="callout-kind"]')).toBeNull();
	});

	it('draws its head: the kind’s icon and name, out of the text (bare, without the page editor’s menu)', () => {
		const v = editorWith(doc(callout('tip', p('a<>'))), { extensions: pageExtensions });
		const box = v.dom.querySelector('.pm-callout') as HTMLElement;
		expect(box.dataset.callout).toBe('tip');
		const head = box.querySelector('.pm-callout-head') as HTMLElement;
		expect(head.contentEditable).toBe('false');
		expect(head.textContent!.trim()).toBe('Tip');
		expect(head.querySelector('svg')).not.toBeNull();
	});

	it('in the page editor the head is the kit menu’s button, showing the kind', () => {
		const v = editorWith(doc(callout('caution', p('a<>'))));
		const kind = v.dom.querySelector('.pm-callout-head [data-testid="callout-kind"]') as HTMLButtonElement;
		expect(kind.textContent!.trim()).toBe('Caution');
		expect(kind.getAttribute('aria-haspopup')).toBe('menu');
		setCalloutKind('tip')(v.state, v.dispatch);
		flushSync();
		expect(kind.textContent!.trim()).toBe('Tip');
	});
});

describe('a callout read from Markdown', () => {
	const read = (md: string) => fromMarkdown(md, schema).child(0);

	it('shows its title, or a type that isn’t its kind’s name, in place of the kind’s name', () => {
		for (const [md, name] of [
			['> [!faq]- Can it fold?\n> Yes.\n', 'Can it fold?'],
			['> [!info]\n> x\n', 'Info'],
			['> [!note]\n> x\n', 'Note'],
		]) {
			const v = editorWith(doc(p('<>')));
			v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, read(md)));
			flushSync();
			expect(v.dom.querySelector('.pm-callout-head [data-testid="callout-kind"]')!.textContent!.trim()).toBe(name);
			const bare = editorWith(doc(p('<>')), { extensions: pageExtensions });
			bare.dispatch(bare.state.tr.replaceWith(0, bare.state.doc.content.size, read(md)));
			expect(bare.dom.querySelector('[data-testid="callout-kind"]')!.textContent!.trim()).toBe(name);
		}
	});

	it('a new kind drops the type it was read as and its icon, keeping the title', () => {
		const v = editorWith(doc(p('<>')));
		v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, read('> [!bug] Broken\n> x\n')));
		v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)));
		setCalloutKind('tip')(v.state, v.dispatch);
		expect(v.state.doc.child(0).attrs).toMatchObject({ kind: 'tip', marker: null, summary: 'Broken', icon: { type: 'icon', name: 'lucide:lightbulb' } });
		expect(writeMarkdown(v.state.doc)).toBe('> [!TIP] Broken\n> x\n');
	});

	it('keeps the type, fold and title through HTML, and leaves them out of the saved JSON while unset', () => {
		const node = read('> [!faq]- Why?\n> x\n');
		const [, attrs] = schema.nodes.callout.spec.toDOM!(node) as [string, Record<string, string>];
		expect(attrs).toMatchObject({ 'data-callout-type': 'faq', 'data-callout-fold': '-', 'data-callout-title': 'Why?' });
		const v = editorWith(doc(p('<>')));
		paste(v, { html: `<div data-callout="warning" data-callout-type="faq" data-callout-fold="-" data-callout-title="Why?"><p>x</p></div>` });
		expect(v.state.doc.child(0).attrs).toMatchObject({ kind: 'warning', marker: 'faq', fold: '-', summary: 'Why?' });
		expect(JSON.stringify(docJSON(doc(callout('tip', p('x'))).node))).not.toMatch(/marker|fold|summary/);
	});
});

describe('making one', () => {
	it('the / menu has the plain Callout, then a callout of each kind', () => {
		const v = editorWith(doc(p('<>')));
		const ids = slashItemsOf(v.state).filter((i) => i.id.startsWith('callout'));
		expect(ids.map((i) => i.label)).toEqual(['Callout', 'Note callout', 'Tip callout', 'Important callout', 'Warning callout', 'Caution callout']);
	});

	const cases: Case[] = [
		['the line goes inside, the caret where it was', doc(p('Pi<>ka')), (v) => void calloutFromMenu('tip')(v.state, v.dispatch), doc(callout('tip', p('Pi<>ka')))],
		['an empty line', doc(p('a'), p('<>')), (v) => void wrapInCallout('note')(v.state, v.dispatch), doc(p('a'), callout('note', p('<>')))],
		['the plain Callout: no kind, no icon', doc(p('a<>')), (v) => void calloutFromMenu(null)(v.state, v.dispatch), doc(callout(p('a<>')))],
		['the plain Callout in a callout makes one inside it', doc(callout('tip', p('a<>'))), (v) => void calloutFromMenu(null)(v.state, v.dispatch), doc(callout('tip', callout(p('a<>'))))],
		['a list row takes its nested rows inside', doc(bullet('a<>'), bullet(1, 'b'), p('c')), (v) => void wrapInCallout('important')(v.state, v.dispatch), doc(callout('important', bullet('a<>'), bullet(1, 'b')), p('c'))],
		['a nested line keeps its depth: the callout takes it', doc(bullet('a'), p(1, 'b<>')), (v) => void wrapInCallout('note')(v.state, v.dispatch), doc(bullet('a'), callout('note', 1, p('b<>')))],
		['in a quote, the callout is in the quote', doc(quote(p('a'), p('b<>'))), (v) => void wrapInCallout('caution')(v.state, v.dispatch), doc(quote(p('a'), callout('caution', p('b<>'))))],
		['in a callout, the / menu changes its kind', doc(callout('note', p('a<>'))), (v) => void calloutFromMenu('warning')(v.state, v.dispatch), doc(callout('warning', p('a<>')))],
	];
	it.each(cases)('%s', check);
});

describe('changing its kind', () => {
	it('setCalloutKind changes the callout around the caret, and is refused outside one', () => {
		const v = editorWith(doc(p('x'), callout('note', p('a'), p('b<>'))));
		expect(setCalloutKind('caution')(v.state, v.dispatch)).toBe(true);
		expectDoc(v, doc(p('x'), callout('caution', p('a'), p('b<>'))));
		const out = editorWith(doc(p('x<>')));
		expect(setCalloutKind('tip')(out.state)).toBe(false);
	});

	// Without the page editor's views (ui/views.ts, the kit's menu), the head steps through the kinds.
	const bare = { extensions: pageExtensions };

	it('a click on the bare head steps to the next kind, keeping the caret; the view follows', () => {
		const v = editorWith(doc(callout('important', p('a<>'))), bare);
		const kind = v.dom.querySelector('[data-testid="callout-kind"]') as HTMLButtonElement;
		kind.click();
		expectDoc(v, doc(callout('warning', p('a<>'))));
		expect((v.dom.querySelector('.pm-callout') as HTMLElement).dataset.callout).toBe('warning');
		expect(kind.textContent).toBe('Warning');
		kind.click();
		kind.click();
		expect(v.state.doc.child(0).attrs.kind).toBe('note');
	});

	it('a read-only page never changes it', () => {
		const v = editorWith(doc(callout('tip', p('a'))), bare);
		v.setProps({ editable: () => false });
		(v.dom.querySelector('[data-testid="callout-kind"]') as HTMLButtonElement).click();
		expect(v.state.doc.child(0).attrs.kind).toBe('tip');
	});
});

describe('Show icon and Show kind (the block menu)', () => {
	const attrs = (v: ReturnType<typeof editorWith>) => [v.state.doc.child(0).attrs.kind, v.state.doc.child(0).attrs.icon];
	const info = { type: 'icon', name: 'lucide:info' };

	it('Show icon gives a plain callout the info bubble, and takes it away', () => {
		const v = editorWith(doc(callout(p('a<>'))));
		toggleCalloutIcon(0)(v.state, v.dispatch);
		expect(attrs(v)).toEqual([null, info]);
		toggleCalloutIcon(0)(v.state, v.dispatch);
		expect(attrs(v)).toEqual([null, null]);
	});

	it('Show kind makes it a Note, keeping its icon; off, the kind goes', () => {
		const v = editorWith(doc(callout(p('a<>'))));
		toggleCalloutKind(0)(v.state, v.dispatch);
		expect(attrs(v)).toEqual(['note', null]);
		toggleCalloutIcon(0)(v.state, v.dispatch);
		expect(attrs(v)).toEqual(['note', info]);
		toggleCalloutKind(0)(v.state, v.dispatch);
		expect(attrs(v)).toEqual([null, info]);
	});

	it('a new kind brings its own icon when the icon was the old kind’s, and keeps one picked in the picker', () => {
		const v = editorWith(doc(callout('note', p('a<>'))));
		setCalloutKind('warning')(v.state, v.dispatch);
		expect(attrs(v)).toEqual(['warning', { type: 'icon', name: 'lucide:triangle-alert' }]);
		const rocket = { type: 'emoji', emoji: '🚀' };
		const w = editorWith(doc(callout('note', p('a<>'))));
		w.dispatch(w.state.tr.setNodeAttribute(0, 'icon', rocket));
		setCalloutKind('tip')(w.state, w.dispatch);
		expect(attrs(w)).toEqual(['tip', rocket]);
	});

	it('is refused on a block that isn’t a callout', () => {
		const v = editorWith(doc(p('a<>')));
		expect(toggleCalloutIcon(0)(v.state)).toBe(false);
		expect(toggleCalloutKind(0)(v.state)).toBe(false);
	});
});

describe('keys', () => {
	const cases: Case[] = [
		['Enter on an empty last line leaves the callout', doc(callout(p('a'), p('<>')), p('b')), 'Enter', doc(callout(p('a')), p('<>'), p('b'))],
		['Enter on the only line, empty, stays', doc(callout(p('<>'))), 'Enter', doc(callout(p(''), p('<>')))],
		['Enter in text splits the line inside', doc(callout(p('a<>b'))), 'Enter', doc(callout(p('a'), p('<>b')))],
		['Backspace at the start of the first line: the callout goes, its blocks stay', doc(callout('tip', p('<>a'), p('b'))), 'Backspace', doc(p('<>a'), p('b'))],
		['Backspace keeps a nested callout’s depth for its blocks', doc(bullet('x'), callout('note', 1, p('<>a'), p(1, 'b'))), 'Backspace', doc(bullet('x'), p(1, '<>a'), p(2, 'b'))],
		['Backspace at the start of a heading inside unwraps the callout too', doc(callout(h1('<>a'))), 'Backspace', doc(h1('<>a'))],
		['Backspace at the start of a later line joins it to the line above', doc(callout(p('a'), p('<>b'))), 'Backspace', doc(callout(p('a<>b')))],
		['Backspace at the start of code inside is code’s', doc(callout(p('a'), code('<>x'))), 'Backspace', doc(callout(p('a'), p('<>x')))],
	];
	it.each(cases)('%s', check);

	it('takes Tab in a callout, so focus stays in the page', () => {
		expect(keyTaken(editorWith(doc(p('a'), callout(p('b<>')))), 'Tab')).toBe(true);
	});

	it('a list row inside turns to text before the callout goes', () => {
		const v = editorWith(doc(callout(bullet('<>a'))));
		press(v, 'Backspace');
		expectDoc(v, doc(callout(p('<>a'))));
		press(v, 'Backspace');
		expectDoc(v, doc(p('<>a')));
	});
});

describe('markdown', () => {
	it('reads GitHub’s alerts into callouts (with their icons) and writes them back the same', () => {
		for (const kind of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
			const md = `> [!${kind}]\n> Body\n`;
			const d = fromMarkdown(md, schema);
			expect(d.child(0).type.name).toBe('callout');
			expect(d.child(0).attrs.kind).toBe(kind.toLowerCase());
			expect(d.child(0).attrs.icon).not.toBeNull();
			expect(d.child(0).textContent).toBe('Body');
			expect(writeMarkdown(d)).toBe(md);
		}
	});

	it('round-trips blocks in a callout, and a plain quote stays a quote', () => {
		const md = '> [!WARNING]\n> First, with **bold**.\n>\n> - one\n> - two\n\n> Just a quote.\n';
		const d = fromMarkdown(md, schema);
		expect([d.child(0).type.name, d.child(1).type.name]).toEqual(['callout', 'blockquote']);
		expect(writeMarkdown(d)).toBe(md);
	});

	it('a plain callout is > [!CALLOUT], and reads back plain', () => {
		const md = '> [!CALLOUT]\n> Aside.\n';
		const d = fromMarkdown(md, schema);
		expect([d.child(0).type.name, d.child(0).attrs.kind, d.child(0).attrs.icon]).toEqual(['callout', null, null]);
		expect(writeMarkdown(d)).toBe(md);
	});

	it('never shows the raw [!TIP] marker', () => {
		expect(fromMarkdown('> [!TIP]\n> Body\n', schema).textContent).toBe('Body');
	});
});
