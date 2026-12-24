/**
 * Toggles: the nodes, the keys in and around one, which ones are open (never in the
 * document, never an undo step), Turn into, Markdown, and a toggle inside quotes and columns.
 */
import { undoDepth } from 'prosemirror-history';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { blockPosAt, moveBlocks, turnBlocksInto, turnIntoFor } from '../block-commands';
import { reloadDoc } from '../../core/reload';
import { buildSchema } from '../../core/schema';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { pageEditorExtensions } from '../../presets/page-editor';
import { schema } from '../../presets/page';
import { paragraph } from '../paragraph';
import { bullet, caretAt, check, code, column, columns, doc, editorWith, expectDoc, h1, hr, keyTaken, p, paste, press, quote, select, strong, summary, toggle, todo, type, type Case } from '../../testing';
import { selectBlocks, selectedBlocks } from '../box-select';
import { isOpen, revealAt, togglesIn } from '.';

/** Which toggles are open, outermost first. */
const opens = (v: EditorView) => togglesIn(v.state.doc).map((t) => isOpen(v.state, t.pos));
/** An editor whose toggles are all open, as after Mod+Alt+T. */
const allOpen = (...args: Parameters<typeof editorWith>) => {
	const v = editorWith(...args);
	const sel = v.state.selection;
	press(v, 'Mod-Alt-t');
	if (opens(v).some((o) => !o)) press(v, 'Mod-Alt-t');
	v.dispatch(v.state.tr.setSelection(sel.map(v.state.doc, v.state.tr.mapping)));
	return v;
};

describe('the nodes', () => {
	it('a toggle is its summary, then blocks; the summary is no block of its own', () => {
		expect(schema.nodes.toggle.spec.content).toBe('toggle_summary block*');
		expect(schema.nodes.toggle.spec.container).toBe(true);
		expect(schema.nodes.toggle_summary.spec.group).toBeUndefined();
		expect(schema.nodes.toggle_summary.spec.inputRules).toBe(false);
		// A toggle carries what every block does (depth, colour, id), and nothing for being open.
		expect(Object.keys(schema.nodes.toggle.spec.attrs ?? {})).not.toContain('open');
	});

	it('reads <details> and <summary> from pasted HTML, and writes them', () => {
		const v = editorWith(doc(p('<>')));
		paste(v, { html: '<details><summary>More <b>here</b></summary><p>Inside</p></details>' });
		expect(v.state.doc.child(0).type.name).toBe('toggle');
		expect(v.state.doc.child(0).firstChild!.textContent).toBe('More here');
		const dom = schema.nodes.toggle.spec.toDOM!(v.state.doc.child(0)) as unknown as unknown[];
		expect(dom[0]).toBe('details');
		expect((schema.nodes.toggle_summary.spec.toDOM!(v.state.doc.child(0).firstChild!) as unknown as unknown[])[0]).toBe('summary');
	});

	it('the Turn into menu offers Toggle only where the schema has toggles', () => {
		expect(turnIntoFor(schema).map((t) => t.id)).toContain('toggle');
		expect(turnIntoFor(buildSchema([paragraph])).map((t) => t.id)).not.toContain('toggle');
	});
});

describe('making one', () => {
	const cases: Case[] = [
		['Mod+Alt+7 turns the line into a toggle, the caret where it was', doc(p('Pi<>ka')), 'Mod-Alt-7', doc(toggle('Pi<>ka'))],
		['Mod+Alt+7 keeps the line’s marks', doc(p(strong('a'), 'b<>')), 'Mod-Alt-7', doc(toggle(summary(strong('a'), 'b<>')))],
		['Mod+Alt+7 takes the rows nested under a list row inside', doc(bullet('a<>'), bullet(1, 'b'), p('c')), 'Mod-Alt-7', doc(toggle('a<>', bullet('b')), p('c'))],
		['Mod+Alt+7 in a quote makes the toggle in the quote', doc(quote(p('a'), p('b<>'))), 'Mod-Alt-7', doc(quote(p('a'), toggle('b<>')))],
		['Mod+Alt+7 in a column', doc(columns(column(p('a<>')), column(p('b')))), 'Mod-Alt-7', doc(columns(column(toggle('a<>')), column(p('b'))))],
		['Mod+Alt+7 nests a toggle in a toggle', doc(toggle('a', p('b<>'))), 'Mod-Alt-7', doc(toggle('a', toggle('b<>')))],
	];
	it.each(cases)('%s', check);

	it('a toggle made here opens; one the page opened with is closed', () => {
		const made = editorWith(doc(p('a<>')));
		press(made, 'Mod-Alt-7');
		expect(opens(made)).toEqual([true]);
		const loaded = editorWith(doc(toggle('a<>', p('b')), toggle('c', p('d'))));
		expect(opens(loaded)).toEqual([false, false]);
	});

	it('the / menu’s Toggle and Turn into make one', () => {
		const v = editorWith(doc(p('<>a')));
		expect(turnBlocksInto([0], 'toggle')(v.state, v.dispatch)).toBe(true);
		expectDoc(v, doc(toggle('a')));
		expect(opens(v)).toEqual([true]);
	});

	it('Markdown shortcuts stand back in a summary', () => {
		for (const typed of ['# ', '> ', '" ', '- ']) {
			const v = editorWith(doc(p('<>')));
			press(v, 'Mod-Alt-7');
			type(v, typed);
			expect(v.state.doc.childCount).toBe(1);
			expect(v.state.doc.child(0).type.name).toBe('toggle');
			expect(v.state.doc.child(0).childCount).toBe(1);
		}
	});

	it('`> ` makes an open toggle of the line, one undo step, and Backspace right after takes it back', () => {
		const v = editorWith(doc(p('<>Pika')));
		type(v, '> ');
		expectDoc(v, doc(toggle('<>Pika')));
		expect(opens(v)).toEqual([true]);
		press(v, 'Backspace');
		expectDoc(v, doc(p('> <>Pika')));
		const w = editorWith(doc(p('<>')));
		type(w, '>');
		type(w, ' ');
		type(w, 'ab');
		press(w, 'Mod-z');
		expectDoc(w, doc(toggle('<>')));
		press(w, 'Mod-z');
		expectDoc(w, doc(p('><>')));
	});

	it('`> ` in a toggle’s blocks nests a toggle there', () => {
		const v = allOpen(doc(toggle('a', p('<>b'))));
		type(v, '> ');
		expectDoc(v, doc(toggle('a', toggle('<>b'))));
	});
});

describe('open and closed', () => {
	it('Mod+Enter in the summary opens and closes it: no edit, no undo step', () => {
		const v = editorWith(doc(toggle('a<>', p('b'))));
		const before = v.state.doc;
		expect(press(v, 'Mod-Enter')).toBe(true);
		expect(opens(v)).toEqual([true]);
		press(v, 'Mod-Enter');
		expect(opens(v)).toEqual([false]);
		expect(v.state.doc).toBe(before);
		expect(undoDepth(v.state)).toBe(0);
	});

	it('Mod+Enter is left alone outside a toggle', () => {
		const v = editorWith(doc(toggle('a', p('b')), p('c<>')));
		expect(keyTaken(v, 'Mod-Enter')).toBe(false);
	});

	it('Mod+Enter in a toggle’s blocks closes the nearest one, the caret to the end of its summary', () => {
		const v = allOpen(doc(toggle('a', p('b'), toggle('c', p('d<>')))));
		expect(press(v, 'Mod-Enter')).toBe(true);
		expect(opens(v)).toEqual([true, false]);
		expect(v.state.selection.$head.parent.textContent).toBe('c');
		expect(v.state.selection.$head.parentOffset).toBe(1);
		// From the outer toggle's own line: the outer one closes.
		select(v, doc(toggle('a', p('b<>'), toggle('c', p('d')))));
		press(v, 'Mod-Enter');
		expect(opens(v)[0]).toBe(false);
		expect(v.state.selection.$head.parent.textContent).toBe('a');
		expect(undoDepth(v.state)).toBe(0);
	});

	it('Mod+Enter on a to-do inside a toggle checks it', () => {
		const v = allOpen(doc(toggle('a', todo('b<>'))));
		press(v, 'Mod-Enter');
		expectDoc(v, doc(toggle('a', todo(true, 'b<>'))));
		expect(opens(v)).toEqual([true]);
	});

	it('Mod+Enter with toggles block-selected opens them, then closes them; they stay selected', () => {
		const v = editorWith(doc(toggle('a<>', p('b')), p('c'), toggle('d', p('e'))));
		const positions = togglesIn(v.state.doc).map((t) => t.pos);
		selectBlocks(v, positions);
		expect(press(v, 'Mod-Enter')).toBe(true);
		expect(opens(v)).toEqual([true, true]);
		press(v, 'Mod-Enter');
		expect(opens(v)).toEqual([false, false]);
		expect(selectedBlocks(v.state)).toEqual(positions);
		expect(undoDepth(v.state)).toBe(0);
	});

	it('Mod+Enter with only to-dos selected still checks them', () => {
		const v = editorWith(doc(todo('a<>'), toggle('b', p('c'))));
		selectBlocks(v, [0]);
		press(v, 'Mod-Enter');
		expect(v.state.doc.child(0).attrs.checked).toBe(true);
		expect(opens(v)).toEqual([false]);
	});

	it('whether a toggle is open is never written into the page', () => {
		const v = editorWith(doc(toggle('a<>', p('b'))));
		const json = JSON.stringify(v.state.doc.toJSON());
		press(v, 'Mod-Enter');
		expect(JSON.stringify(v.state.doc.toJSON())).toBe(json);
		expect(json).not.toContain('open');
	});

	it('Mod+Alt+T opens every toggle, then closes them all (the caret leaves their blocks)', () => {
		const v = editorWith(doc(toggle('a', p('b'), toggle('c', p('d'))), p('e<>')));
		press(v, 'Mod-Alt-t');
		expect(opens(v)).toEqual([true, true]);
		caretAt(v, 6);
		press(v, 'Mod-Alt-t');
		expect(opens(v)).toEqual([false, false]);
		expect(v.state.selection.$head.parent.type.name).toBe('toggle_summary');
		expect(undoDepth(v.state)).toBe(0);
	});

	it('the caret going into a closed toggle’s blocks opens it, and the ones around it', () => {
		const v = editorWith(doc(toggle('a', toggle('b', p('c'))), p('<>')));
		caretAt(v, 1 + 3 + 1 + 3 + 1 + 1);
		expect(v.state.selection.$head.parent.textContent).toBe('c');
		expect(opens(v)).toEqual([true, true]);
	});

	it('revealAt opens what hides a position (for find)', () => {
		const v = editorWith(doc(toggle('a', toggle('b', p('c'))), p('<>')));
		const tr = v.state.tr;
		expect(revealAt(v.state, tr, 9)).toBe(true);
		v.dispatch(tr);
		expect(opens(v)).toEqual([true, true]);
	});

	it('a moved toggle keeps its state; an undo that brings one back opens it', () => {
		const v = allOpen(doc(p('x'), toggle('a<>', p('b')), toggle('c', p('d'))));
		press(v, 'Mod-Enter');
		expect(opens(v)).toEqual([false, true]);
		expect(moveBlocks('down', [3])(v.state, v.dispatch)).toBe(true);
		expect(v.state.doc.child(2).firstChild!.textContent).toBe('a');
		expect(opens(v)).toEqual([true, false]);
	});

	it('a closed toggle stays closed through edits around and in it, and block-ids giving it an id', () => {
		const v = editorWith(doc(toggle('a', p('b')), p('x<>')));
		type(v, 'y');
		expect(v.state.doc.child(0).attrs.id).toBeTruthy();
		select(v, doc(toggle('a<>', p('b')), p('xy')));
		type(v, 'z');
		press(v, 'Mod-Alt-1');
		expect(opens(v)).toEqual([false]);
		expect(v.state.doc.child(0).firstChild!.textContent).toBe('az');
	});

	it('a duplicated toggle is open as the one it copies is', () => {
		const v = allOpen(doc(toggle('a<>', p('b'))));
		press(v, 'Mod-d');
		expect(v.state.doc.childCount).toBe(2);
		expect(opens(v)).toEqual([true, true]);
	});

	it('the chevron says whether it’s open, and a click opens or closes it', () => {
		const v = editorWith(doc(toggle('a<>', p('b'))));
		const chevron = v.dom.querySelector<HTMLButtonElement>('.pm-toggle-chevron')!;
		expect([chevron.tabIndex, chevron.getAttribute('aria-expanded'), chevron.getAttribute('aria-label')]).toEqual([-1, 'false', 'Open']);
		chevron.click();
		expect(opens(v)).toEqual([true]);
		expect([chevron.getAttribute('aria-expanded'), chevron.getAttribute('aria-label')]).toEqual(['true', 'Close']);
		expect(chevron.hasAttribute('title')).toBe(false);
	});

	it('an open toggle with nothing inside says so, and a click there starts its first block', () => {
		const v = editorWith(doc(p('a<>')));
		press(v, 'Mod-Alt-7');
		const empty = v.dom.querySelector<HTMLElement>('.pm-toggle-empty')!;
		expect(v.dom.querySelector('.pm-toggle')!.classList.contains('is-hollow')).toBe(true);
		empty.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		expectDoc(v, doc(toggle('a', p('<>'))));
	});
});

describe('keys in and around a toggle', () => {
	const cases: Case[] = [
		['Enter in the summary: the rest of its text becomes the first line inside', doc(toggle('Pi<>ka', p('b'))), 'Enter', doc(toggle('Pi', p('<>ka'), p('b')))],
		['Enter at the end of the summary: a new first line inside', doc(toggle('a<>', p('b'))), 'Enter', doc(toggle('a', p('<>'), p('b')))],
		['Enter at the start of a summary: a line above the toggle', doc(toggle('<>a', p('b'))), 'Enter', doc(p(''), toggle('<>a', p('b')))],
		['Enter on an empty last line inside: it leaves the toggle', doc(toggle('a', p('b'), p('<>'))), 'Enter', doc(toggle('a', p('b')), p('<>'))],
		['Enter on an empty line inside that isn’t the last: a new line', doc(toggle('a', p('<>'), p('b'))), 'Enter', doc(toggle('a', p(''), p('<>'), p('b')))],
		['Backspace at the start of a summary: the toggle unwraps', doc(toggle('<>a', p('b'), bullet('c'))), 'Backspace', doc(p('<>a'), p(1, 'b'), bullet(1, 'c'))],
		['Backspace at the start of the first line inside joins the summary', doc(toggle('a', p('<>b'))), 'Backspace', doc(toggle('a<>b'))],
		['Delete at the end of an open summary joins its first line', doc(toggle('a<>', p('b'))), 'Delete', doc(toggle('a<>b'))],
		['Delete joins the first line, its nested lines out a level', doc(toggle('a<>', p('b'), p(1, 'c'), p(2, 'd'), p('e'))), 'Delete', doc(toggle('a<>b', p('c'), p(1, 'd'), p('e')))],
		['Delete joins a first list row’s text', doc(toggle('a<>', bullet('b'))), 'Delete', doc(toggle('a<>b'))],
		['Delete before a divider inside selects it', doc(toggle('a<>', hr(), p('b'))), 'Delete', doc(toggle('a', hr(), p('b')))],
		['Delete before code inside joins nothing: the caret goes into it', doc(toggle('a<>', code('x'))), 'Delete', doc(toggle('a', code('<>x')))],
		['Delete in an open toggle with nothing inside joins the line under it', doc(toggle('a<>'), p('b'), p('c')), 'Delete', doc(toggle('a<>b'), p('c'))],
		['Backspace in a nested line takes it out a level first', doc(toggle('a', p('b'), p(1, '<>c'))), 'Backspace', doc(toggle('a', p('b'), p('<>c')))],
	];
	it.each(cases)('%s', (name, before, steps, after) => {
		const v = allOpen(before);
		press(v, steps as string);
		expectDoc(v, after);
	});

	it('Backspace at the end of a summary is the browser’s: it deletes a character', () => {
		for (const v of [editorWith(doc(toggle('ab<>', p('c')))), allOpen(doc(toggle('ab<>', p('c'))))]) expect(keyTaken(v, 'Backspace')).toBe(false);
	});

	it('Enter in a closed summary opens it', () => {
		const v = editorWith(doc(toggle('a<>', p('b'))));
		press(v, 'Enter');
		expectDoc(v, doc(toggle('a', p('<>'), p('b'))));
		expect(opens(v)).toEqual([true]);
	});

	it('Delete at the end of a closed summary joins the line under the toggle; it stays closed, one undo step', () => {
		const v = editorWith(doc(toggle('a<>', p('b')), p('c'), p('d')));
		expect(press(v, 'Delete')).toBe(true);
		expectDoc(v, doc(toggle('a<>c', p('b')), p('d')));
		expect(opens(v)).toEqual([false]);
		press(v, 'Mod-z');
		expectDoc(v, doc(toggle('a<>', p('b')), p('c'), p('d')));
	});

	it('Delete at the end of a summary before a divider selects the divider; a second Delete removes it', () => {
		const v = editorWith(doc(toggle('a<>', p('b')), hr(), p('c')));
		press(v, 'Delete');
		expect(v.state.selection.toJSON().type).toBe('node');
		expect(v.state.doc.nodeAt(v.state.selection.from)!.type.name).toBe('horizontal_rule');
		press(v, 'Delete');
		expect(v.state.doc.childCount).toBe(2);
		expect(v.state.doc.child(1).textContent).toBe('c');
	});

	it('Delete at the end of a closed summary with nothing under it does nothing (never the hidden blocks)', () => {
		const v = editorWith(doc(toggle('a<>', p('b'))));
		expect(press(v, 'Delete')).toBe(true);
		expectDoc(v, doc(toggle('a<>', p('b'))));
		expect(opens(v)).toEqual([false]);
	});

	it('Delete at the end of a closed summary: the line under keeps its nested lines, now under the toggle', () => {
		const v = editorWith(doc(toggle('a<>', p('b')), p('c'), p(1, 'd')));
		press(v, 'Delete');
		expectDoc(v, doc(toggle('a<>c', p('b')), p(1, 'd')));
	});

	it('Delete at the end of a closed summary in a quote joins the quote’s next line', () => {
		const v = editorWith(doc(quote(toggle('a<>', p('b')), p('c'))));
		press(v, 'Delete');
		expectDoc(v, doc(quote(toggle('a<>c', p('b')))));
		expect(opens(v)).toEqual([false]);
	});

	it('Backspace after a closed toggle joins the line into its summary', () => {
		const v = editorWith(doc(toggle('a', p('b')), p('<>c')));
		press(v, 'Backspace');
		expectDoc(v, doc(toggle('a<>c', p('b'))));
		expect(opens(v)).toEqual([false]);
	});

	it('Backspace after an open toggle takes the line in, as its last block (Notion)', () => {
		const v = allOpen(doc(toggle('a', p('b')), p('<>c')));
		press(v, 'Backspace');
		expectDoc(v, doc(toggle('a', p('b'), p('<>c'))));
	});

	it('→ at the end of a closed summary steps past its blocks; ← comes back to the summary', () => {
		const v = editorWith(doc(toggle('a<>', p('b'), p('c')), p('d')));
		press(v, 'ArrowRight');
		expect(v.state.selection.$head.parent.textContent).toBe('d');
		expect(v.state.selection.$head.parentOffset).toBe(0);
		press(v, 'ArrowLeft');
		expect(v.state.selection.$head.parent.type.name).toBe('toggle_summary');
		expect(v.state.selection.$head.parentOffset).toBe(1);
		expect(opens(v)).toEqual([false]);
	});

	it('→ in an open toggle goes into its blocks', () => {
		const v = allOpen(doc(toggle('a<>', p('b')), p('d')));
		expect(press(v, 'ArrowRight')).toBe(false);
	});
});

describe('undo', () => {
	it('every command is one undo step', () => {
		const v = editorWith(doc(p('a<>')));
		press(v, 'Mod-Alt-7');
		expect(undoDepth(v.state)).toBe(1);
		press(v, 'Enter');
		expect(undoDepth(v.state)).toBe(2);
		press(v, 'Mod-z');
		expectDoc(v, doc(toggle('a<>')));
		press(v, 'Mod-z');
		expectDoc(v, doc(p('a<>')));
	});

	it('an undo that brings a toggle back opens it', () => {
		const v = editorWith(doc(toggle('<>a', p('b'))));
		press(v, 'Backspace');
		expectDoc(v, doc(p('<>a'), p(1, 'b')));
		press(v, 'Mod-z');
		expect(v.state.doc.child(0).type.name).toBe('toggle');
		expect(opens(v)).toEqual([true]);
	});
});

describe('Turn into', () => {
	it('a toggle as text: its summary the line, its blocks nested under it', () => {
		const v = editorWith(doc(toggle('<>a', p('b'), bullet('c'))));
		expect(turnBlocksInto([0], 'text')(v.state, v.dispatch)).toBe(true);
		expectDoc(v, doc(p('a'), p(1, 'b'), bullet(1, 'c')));
	});

	it('a toggle as a heading and as a to-do', () => {
		const v = editorWith(doc(toggle('a', p('b'))));
		turnBlocksInto([0], 'h1')(v.state, v.dispatch);
		expectDoc(v, doc(h1('a'), p(1, 'b')));
		const w = editorWith(doc(toggle('a')));
		turnBlocksInto([0], 'todo')(w.state, w.dispatch);
		expectDoc(w, doc(todo('a')));
	});

	it('a quote as a toggle: its first line the summary, the rest inside; and back', () => {
		const v = editorWith(doc(quote(p('a'), p('b'))));
		turnBlocksInto([0], 'toggle')(v.state, v.dispatch);
		expectDoc(v, doc(toggle('a', p('b'))));
		turnBlocksInto([0], 'quote')(v.state, v.dispatch);
		expectDoc(v, doc(quote(p('a'), p('b'))));
	});

	it('the summary counts as the toggle: the grip’s Turn into turns it whole', () => {
		const v = editorWith(doc(toggle('a<>', p('b'))));
		const at = blockPosAt(v.state);
		expect(at).toBe(0);
		turnBlocksInto([at], 'h1')(v.state, v.dispatch);
		expectDoc(v, doc(h1('a'), p(1, 'b')));
	});

	it('a heading key in a summary leaves the toggle as it is (no toggle headings yet)', () => {
		const v = editorWith(doc(toggle('a<>', p('b'))));
		press(v, 'Mod-Alt-1');
		expectDoc(v, doc(toggle('a<>', p('b'))));
	});
});

describe('blocks inside a toggle', () => {
	it('move, nest and turn as on the page', () => {
		const v = allOpen(doc(toggle('a', p('b'), p('c<>'))));
		press(v, 'Mod-Shift-ArrowUp');
		expectDoc(v, doc(toggle('a', p('c<>'), p('b'))));
		press(v, 'Tab');
		expectDoc(v, doc(toggle('a', p('c<>'), p('b'))));
		select(v, doc(toggle('a', p('c'), p('b<>'))));
		press(v, 'Tab');
		expectDoc(v, doc(toggle('a', p('c'), p(1, 'b<>'))));
		press(v, 'Mod-Alt-5');
		expectDoc(v, doc(toggle('a', p('c'), bullet(1, 'b<>'))));
	});

	it('moving the toggle from its summary moves it whole', () => {
		const v = editorWith(doc(p('x'), toggle('a<>', p('b'))));
		press(v, 'Mod-Shift-ArrowUp');
		expectDoc(v, doc(toggle('a<>', p('b')), p('x')));
	});
});

describe('Markdown', () => {
	const roundTrip = (md: string) => {
		const d = fromMarkdown(md, schema);
		expect(writeMarkdown(d)).toBe(md);
		expect(fromMarkdown(writeMarkdown(d), schema).eq(d)).toBe(true);
		return d;
	};

	it('a toggle is <details> with its <summary>, nested ones too', () => {
		const d = roundTrip('<details>\n<summary>Why **slow**?</summary>\n\nInside.\n\n- one\n\n<details>\n<summary>Deeper</summary>\n\nDeep.\n\n</details>\n\n</details>\n\nAfter.\n');
		expect(d.child(0).type.name).toBe('toggle');
		expect(d.child(0).child(3).type.name).toBe('toggle');
	});

	it('reads <details open> and a summary on the <details> line as any other', () => {
		const d = fromMarkdown('<details open><summary>A</summary>\n\nB\n</details>', schema);
		expect(d.child(0).type.name).toBe('toggle');
		expect(d.child(0).firstChild!.textContent).toBe('A');
		expect(d.child(0).child(1).textContent).toBe('B');
	});

	it('pasted Markdown with <details> makes a toggle, open', () => {
		const v = editorWith(doc(p('<>')));
		paste(v, { text: '<details>\n<summary>More</summary>\n\n- a\n</details>\n\nafter' });
		expectDoc(v, doc(toggle('More', bullet('a')), p('after<>')));
		expect(opens(v)).toEqual([true]);
	});

	it('one that comes in from another window is closed, and the others stay as they are', () => {
		const v = allOpen(doc(toggle('Mine', p('in')), p('<>end')));
		reloadDoc(v, v.state.schema.nodeFromJSON(doc(toggle('Mine', p('in')), toggle('Theirs', p('new')), p('end')).node.toJSON()));
		expect(opens(v)).toEqual([true, false]);
	});

	it('the page editor has toggles', () => {
		expect(pageEditorExtensions.some((e) => e.name === 'toggle')).toBe(true);
	});
});
