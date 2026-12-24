// Every kind of block beside every other: Backspace at each line's start, Delete at each line's
// end, and typing or deleting over a selection that runs from one into the next. A key takes out
// what was selected, or the break between two lines, and nothing else.
import { afterEach, describe, expect, it } from 'vitest';
import { TextSelection } from 'prosemirror-state';
import type { Node } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { undo } from '../extensions/history';
import { setToggles } from '../extensions/toggle';
import { at, bullet, callout, code, column, columns, doc, embed, h1, hr, img, p, quote, summary, table, td, th, todo, toggle, tr, type Child, type TaggedDoc } from '../testing/builders';
import { cleanup, editorWith, press, type, withoutIds } from '../testing/editor';

afterEach(cleanup);

// An error in a key's handler reaches the window: the key did nothing, or half of it.
let thrown: Error | null = null;
window.addEventListener('error', (e) => ((thrown = e.error as Error), e.preventDefault()));

const KINDS: Record<string, (t: string) => Child[]> = {
	paragraph: (t) => [p(t)],
	empty: () => [p('')],
	heading: (t) => [h1(t)],
	row: (t) => [bullet(t), at(1, todo(`${t}nested`))],
	quote: (t) => [quote(p(t), p(`${t}more`))],
	code: (t) => [code(`${t}\nline`)],
	callout: (t) => [callout(p(t), bullet(`${t}more`))],
	toggle: (t) => [toggle(summary(t), p(`${t}inside`))],
	columns: (t) => [columns(column(p(t)), column(p(`${t}right`)))],
	table: (t) => [table(tr(th(t), th(`${t}b`)), tr(td(`${t}c`), td(`${t}d`)))],
	picture: () => [img('https://e.com/a.png')],
	embed: () => [embed('https://e.com/')],
	rule: () => [hr()],
	'toggle of a picture': (t) => [toggle(summary(t), img('https://e.com/b.png'))],
	'callout of a table': (t) => [callout(table(tr(th(t), th(`${t}b`)), tr(td(`${t}c`), td(`${t}d`))))],
	'quote of a toggle': (t) => [quote(toggle(summary(t), p(`${t}inside`)))],
};
const names = Object.keys(KINDS);

/** Every character and picture in the page, in no order. */
function bag(d: Node): string[] {
	const out: string[] = [];
	d.descendants((n) => void (n.isText ? out.push(...n.text!.replace(/\s/g, '')) : n.attrs.src || n.attrs.href ? out.push(String(n.attrs.src ?? n.attrs.href)) : null));
	return out.sort();
}
const less = (a: string[], b: string[]) => {
	const left = [...b];
	return a.filter((c) => {
		const i = left.indexOf(c);
		if (i >= 0) left.splice(i, 1);
		return i < 0;
	});
};
function lines(d: Node): { from: number; to: number }[] {
	const out: { from: number; to: number }[] = [];
	d.descendants((n, pos) => void (n.isTextblock && out.push({ from: pos + 1, to: pos + 1 + n.content.size })));
	return out;
}
const pageOf = (a: string, b: string): TaggedDoc => doc(p('zero'), ...KINDS[a]('ab'), ...KINDS[b]('xy'), p('last'));
function open(a: string, b: string, closed: boolean): EditorView {
	const view = editorWith(pageOf(a, b));
	const toggles: number[] = [];
	view.state.doc.descendants((n, pos) => void (n.type.name === 'toggle' && toggles.push(pos)));
	if (toggles.length) view.dispatch(setToggles(view.state.tr, closed ? { close: toggles } : { open: toggles }));
	return view;
}

describe.each([['open', false], ['closed', true]] as const)('with toggles %s', (_, closed) => {
	describe.each(names)('%s, then', (a) => {
		it.each(names)('%s: Backspace at a line’s start and Delete at its end lose no text', (b) => {
			const wrong: string[] = [];
			for (const key of ['Backspace', 'Delete'] as const) {
				const count = lines(pageOf(a, b).node).length;
				for (let i = 0; i < count; i++) {
					const view = open(a, b, closed);
					const line = lines(view.state.doc)[i];
					view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, key === 'Backspace' ? line.from : line.to)));
					const was = view.state.doc;
					const before = withoutIds(was.toJSON());
					thrown = null;
					press(view, key);
					// A picture or a player beside the line goes with the one key: it's in view, and undo brings it back.
					const gone = less(bag(was), bag(view.state.doc)).filter((c) => !c.startsWith('https:'));
					const where = `${key} in line ${i} (${was.resolve(line.from).parent.type.name} in ${was.resolve(line.from).node(-1).type.name})`;
					if (thrown) wrong.push(`${where}: threw ${(thrown as Error).message}`);
					if (gone.length) wrong.push(`${where}: lost ${gone.join('')}`);
					if (!view.state.doc.eq(was)) {
						undo(view.state, view.dispatch, view);
						if (JSON.stringify(withoutIds(view.state.doc.toJSON())) !== JSON.stringify(before)) wrong.push(`${where}: undo gives another page`);
					}
					cleanup();
				}
			}
			if (wrong.length) expect.fail(wrong.join('\n'));
		});
		// Nothing here changes with a closed toggle (loss-editing.test.ts has what hides in one).
		if (!closed) it.each(names)('%s: typing or deleting over a selection into it takes out only what was selected', (b) => {
			const wrong: string[] = [];
			for (const key of ['Backspace', 'Enter', 'x'] as const) {
				const all = lines(pageOf(a, b).node);
				for (let i = 0; i < all.length; i++)
					for (let k = i + 1; k < all.length; k++) {
						const view = open(a, b, false);
						const now = lines(view.state.doc);
						const middle = (l: { from: number; to: number }) => Math.floor((l.from + l.to) / 2);
						view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, middle(now[i]), middle(now[k]))));
						// What the page shows selected: one from a cell to the start of the line under its table snaps to the cell.
						const { from, to } = view.state.selection;
						const was = view.state.doc;
						const picked: string[] = [];
						was.nodesBetween(from, to, (n, pos) => void (n.isText ? picked.push(...n.text!.slice(Math.max(0, from - pos), to - pos).replace(/\s/g, '')) : n.attrs.src || n.attrs.href ? picked.push(String(n.attrs.src ?? n.attrs.href)) : null));
						thrown = null;
						try {
							if (key === 'x') type(view, 'x');
							else press(view, key);
						} catch (e) {
							thrown = e as Error;
						}
						const gone = less(less(bag(was), bag(view.state.doc)), picked);
						const where = `${key} from line ${i} to ${k}`;
						if (thrown) wrong.push(`${where}: threw ${(thrown as Error).message}`);
						if (gone.length) wrong.push(`${where}: lost ${gone.join('')}`);
						cleanup();
					}
			}
			if (wrong.length) expect.fail(wrong.join('\n'));
		});
	});
});
