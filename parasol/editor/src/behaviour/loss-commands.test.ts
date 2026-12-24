// Random things a person does on random pages, one after another. After each: nothing written is
// gone unless the action deletes; what would be saved opens as the same page. After all of them:
// undoing everything gives back the page as it was, and redoing gives back where it was left.
//
// A failure prints its seed, the smallest page and list of actions that still fail, and why.
// LOSS_RUNS and LOSS_FROM run more: `LOSS_RUNS=5000 npx vitest run …/loss-commands.test.ts`.
import { NodeSelection, TextSelection, AllSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { redoDepth, undoDepth } from 'prosemirror-history';
import { CellSelection } from 'prosemirror-tables';
import { describe, expect, it } from 'vitest';
import { mountEditor } from '../core/create';
import { commandsOf } from '../core/runtime';
import type { EditorOptions } from '../core/options';
import { buildSchema } from '../core/schema';
import { atomic, redo, undo } from '../extensions/history';
import { deleteBlocks, duplicateBlocks, insertParagraph, moveBlocks, TURN_INTO, turnBlocksInto } from '../extensions/block-commands';
import { dropBlocks, dropDepths, type DropTarget } from '../extensions/block-handles';
import { selectBlocks, selectedBlocks } from '../extensions/box-select';
import { setBlockColor } from '../extensions/color';
import { find, replaceAll, setSearch } from '../extensions/find';
import { addColumnAtEnd, addRowAtEnd, moveSelected, sortByColumn, tableTools } from '../extensions/table-tools';
import { flipAllToggles } from '../extensions/toggle';
import { toggleHeadings } from '../extensions/toggle-heading';
import { docJSON, readDoc } from '../model/read';
import { pageEditorExtensions } from '../presets/page-editor';
import { NotAPage, pageOf, randomPage, Rng, shrinkPageLater, type Json } from '../testing/arbitrary';
import { cleanup, editorWith, paste, press, type } from '../testing/editor';

const extensions = [...pageEditorExtensions, find, toggleHeadings, tableTools];
const schema = buildSchema(extensions);
const create = (mount: HTMLElement, o: EditorOptions) => mountEditor(mount, extensions, o);
// jsdom plays nothing.
HTMLMediaElement.prototype.pause = () => {};
HTMLMediaElement.prototype.load = () => {};

const RUNS = Number(process.env.LOSS_RUNS ?? 150);
const FROM = Number(process.env.LOSS_FROM ?? 1);
const STOP = Number(process.env.LOSS_STOP ?? 1);

// An error in a key or paste handler reaches the window, as in a browser: kept here for the check.
let thrown: Error | null = null;
window.addEventListener('error', (e) => ((thrown = e.error as Error), e.preventDefault()));

/** One thing done: its name and four numbers from 0 to 1 that say where. */
type Act = { do: string; n: [number, number, number, number] };

const at = (list: readonly number[], x: number) => list[Math.min(list.length - 1, Math.floor(x * list.length))];
function textSpots(view: EditorView): number[] {
	const out: number[] = [];
	view.state.doc.descendants((n, pos) => {
		if (n.isTextblock) for (let i = 0; i <= n.content.size; i++) out.push(pos + 1 + i);
		return !n.isTextblock;
	});
	return out;
}
/** Starts of the blocks that share one container, a random container with two or more when there is one. */
function siblings(view: EditorView, x: number): number[] {
	const sets: number[][] = [];
	const see = (node: typeof view.state.doc, start: number) => {
		const set: number[] = [];
		node.forEach((c, o) => {
			if (c.type.isInGroup('block')) set.push(start + o);
			if (!c.isTextblock && !c.isAtom) see(c, start + o + 1);
		});
		if (set.length) sets.push(set);
	};
	see(view.state.doc, 0);
	return sets[Math.min(sets.length - 1, Math.floor(x * sets.length))] ?? [];
}

/** Puts the selection somewhere: a caret, a range, a node, blocks, cells or the page. */
const SELECT: Record<string, (v: EditorView, n: Act['n']) => void> = {
	caret: (v, [a]) => void (textSpots(v).length && v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(textSpots(v), a))))),
	range: (v, [a, b]) => {
		const spots = textSpots(v);
		if (spots.length) v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(spots, a), at(spots, b))));
	},
	blockEnd: (v, [a, b]) => {
		const ends: number[] = [];
		v.state.doc.descendants((n, pos) => void (n.isTextblock && ends.push(b < 0.5 ? pos + 1 : pos + 1 + n.content.size)));
		if (ends.length) v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(ends, a))));
	},
	node: (v, [a]) => {
		const spots: number[] = [];
		v.state.doc.descendants((n, pos) => void (n.isAtom && !n.isText && NodeSelection.isSelectable(n) && spots.push(pos)));
		if (spots.length) v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, at(spots, a))));
	},
	blocks: (v, [a, b, c]) => {
		const set = siblings(v, a);
		if (!set.length) return;
		const i = Math.floor(b * set.length);
		selectBlocks(v, set.slice(i, i + 1 + Math.floor(c * 3)));
	},
	cells: (v, [a, b, c]) => {
		const tables: number[][] = [];
		v.state.doc.descendants((n, pos) => {
			if (n.type.name !== 'table') return true;
			const cells: number[] = [];
			n.descendants((m, p) => (/^table_(cell|header)$/.test(m.type.name) ? (cells.push(pos + 1 + p), false) : true));
			tables.push(cells);
			return true;
		});
		const cells = tables[Math.floor(a * tables.length)];
		if (cells?.length) v.dispatch(v.state.tr.setSelection(CellSelection.create(v.state.doc, at(cells, b), at(cells, c))));
	},
	all: (v) => v.dispatch(v.state.tr.setSelection(new AllSelection(v.state.doc))),
};

const boxed = (v: EditorView, n: Act['n']): number[] => {
	const have = selectedBlocks(v.state);
	return have.length ? have : [at(siblings(v, n[0]), n[1])].filter((p) => p !== undefined);
};
const run = (v: EditorView, name: string) => {
	const c = commandsOf(v.state).get(name);
	if (c) c.run(v.state, v.dispatch, v);
};

/** Keeps every word: moves, wraps, turns, colors. */
const KEEPING: Record<string, (v: EditorView, n: Act['n']) => void> = {
	turn: (v, n) => void turnBlocksInto(boxed(v, n), TURN_INTO[Math.floor(n[2] * TURN_INTO.length)].id)(v.state, v.dispatch, v),
	moveBlocks: (v, n) => void moveBlocks(n[2] < 0.5 ? 'up' : 'down', boxed(v, n))(v.state, v.dispatch, v),
	drop: (v, n) => {
		const from = boxed(v, n);
		if (!from.length) return;
		const set = siblings(v, n[2]);
		const all = [...set, ...set.map((p) => p + v.state.doc.nodeAt(p)!.nodeSize)];
		const to = at(all, n[3]);
		const r = dropDepths(v.state.doc, from, to);
		const target: DropTarget = n[2] * 7 % 1 < 0.25 && v.state.doc.nodeAt(to) ? { at: to, depth: null, beside: n[1] < 0.5 ? 'left' : 'right' } : { at: to, depth: r.min + Math.floor((n[3] * 13 % 1) * (r.max - r.min + 1)) };
		const tr = dropBlocks(v.state, from, target, {});
		if (tr) v.dispatch(atomic(tr, 'Move block'));
	},
	color: (v, n) => void setBlockColor(boxed(v, n), n[2] < 0.5 ? 'red' : null)(v.state, v.dispatch, v),
	addParagraph: (v, n) => void insertParagraph(boxed(v, n)[0], n[2] < 0.5 ? 'above' : 'below')(v.state, v.dispatch, v),
	moveRow: (v, n) => void moveSelected(n[0] < 0.5 ? 'row' : 'column', n[1] < 0.5 ? 1 : -1)(v.state, v.dispatch, v),
	sort: (v, n) => void sortByColumn(n[0] < 0.5 ? 'asc' : 'desc')(v.state, v.dispatch, v),
	addRow: (v) => void (tableOf(v) >= 0 && addRowAtEnd(tableOf(v))(v.state, v.dispatch, v)),
	addColumn: (v) => void (tableOf(v) >= 0 && addColumnAtEnd(tableOf(v))(v.state, v.dispatch, v)),
	flipToggles: (v) => void flipAllToggles(v.state, v.dispatch, v),
	Tab: (v) => void press(v, 'Tab'),
	'Shift-Tab': (v) => void press(v, 'Shift-Tab'),
};
for (const name of ['paragraph.set', 'heading.1', 'heading.2', 'list.indent', 'list.outdent', 'list.todo', 'list.bullet', 'list.numbered', 'list.toggleTodo', 'block.indent', 'block.outdent', 'quote.wrap', 'code.set', 'toggle.turnInto', 'toggle.flip', 'toggle.all', 'callout', 'callout.note', 'callout.tip', 'table.headerRow', 'table.rowAbove', 'table.rowBelow', 'table.columnLeft', 'table.columnRight', 'table.alignCenter', 'table.nextCell', 'table.cellBelow', 'table.leave', 'marks.strong', 'marks.code', 'marks.strikethrough', 'color.last', 'blocks.up', 'blocks.down', 'blocks.selectAll', 'blocks.selectUp', 'blocks.selectDown'])
	KEEPING[name] = (v) => run(v, name);

/** Takes text out, or puts text in: only undo and saving are checked. */
const CHANGING: Record<string, (v: EditorView, n: Act['n']) => void> = {
	type: (v, n) => type(v, ['ab', '- ', '# ', '> ', '``` ', '1. ', '[] ', '--- ', '**b** ', '| a | b |', 'x.', ':::'][Math.floor(n[0] * 12)]),
	Enter: (v) => void press(v, 'Enter'),
	'Shift-Enter': (v) => void press(v, 'Shift-Enter'),
	Backspace: (v) => void press(v, 'Backspace'),
	Delete: (v) => void press(v, 'Delete'),
	deleteBlocks: (v, n) => void deleteBlocks(boxed(v, n))(v.state, v.dispatch, v),
	duplicate: (v, n) => void duplicateBlocks(boxed(v, n))(v.state, v.dispatch, v),
	pasteText: (v, n) => paste(v, { text: ['one', 'a\nb\n\nc', '- a\n  - b\n1. c', '| a | b |\n| --- | --- |\n| 1 | 2 |', '```\ncode\n```'][Math.floor(n[0] * 5)] }),
	pasteHtml: (v, n) => paste(v, { html: ['<p>one</p><p>two</p>', '<ul><li>a<ul><li>b</li></ul></li></ul>', '<table><tr><td>a</td><td>b</td></tr></table>', '<h1>H</h1><pre>c\nd</pre>', '<b>bold</b> text'][Math.floor(n[0] * 5)], text: 'x' }),
	replaceAll: (v, n) => {
		setSearch(v, ['a', 'the', 'x', '|'][Math.floor(n[0] * 4)], false);
		replaceAll(v, n[1] < 0.5 ? '' : 'NEW');
	},
};
for (const name of ['table.duplicateRows', 'table.deleteRows', 'table.duplicateColumns', 'table.deleteColumns', 'table.clear', 'table.insert', 'columns.two', 'columns.three', 'blocks.duplicate', 'code.exit', 'list.splitOrExit'])
	CHANGING[name] = (v) => run(v, name);

const tableOf = (v: EditorView): number => {
	const { $from } = v.state.selection;
	for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'table') return $from.before(d);
	let found = -1;
	v.state.doc.descendants((n, pos) => void (found < 0 && n.type.name === 'table' && (found = pos)));
	return found;
};

const ACTIONS = { ...SELECT, ...KEEPING, ...CHANGING };

/** Everything written, as a sorted bag of characters and atoms: a move or a split keeps it. */
function bag(view: EditorView): string[] {
	const out: string[] = [];
	view.state.doc.descendants((n) => {
		if (n.isText) out.push(...n.text!.replace(/\s/g, ''));
		else for (const k of ['src', 'href', 'caption', 'summary', 'page', 'source', 'database', 'label'] as const) if (n.attrs[k]) out.push(`⟨${k}:${n.attrs[k]}⟩`);
	});
	return out;
}
const missing = (was: string[], now: string[]) => {
	const count = new Map<string, number>();
	for (const c of now) count.set(c, (count.get(c) ?? 0) + 1);
	let out = '';
	for (const c of was) (count.get(c) ?? 0) > 0 ? count.set(c, count.get(c)! - 1) : (out += c);
	return out;
};
const codes = (view: EditorView) => {
	let n = 0;
	view.state.doc.descendants((b) => void (b.type.spec.code && n++));
	return n;
};
const plain = (view: EditorView) => JSON.stringify(docJSON(view.state.doc));

async function trial(page: Json, acts: Act[], only: 'keeps' | 'saves' | 'undo'): Promise<string | null> {
	const doc = pageOf(schema, page);
	const view = editorWith({ node: doc, tags: {} } as never, { create: create as never });
	try {
		const start = view.state.doc;
		for (const act of acts) {
			const was = bag(view);
			const code = codes(view);
			const before = plain(view);
			try {
				thrown = null;
				ACTIONS[act.do](view, act.n);
				if (thrown) throw thrown;
				// A paste's undo step ends, and the page tree follows, once the event is over.
				await Promise.resolve();
			} catch (e) {
				if (only !== 'keeps') return null;
				return `${act.do} threw ${(e as Error).message} ${(e as Error).stack!.split('\n').filter((l) => l.includes('/src/')).slice(0, 3).join(' ').replace(/ \S*packages/g, ' packages')}\n  on ${before}`;
			}
			if (only === 'keeps' && !(act.do in CHANGING)) {
				const gone = missing(was, bag(view));
				// A mention, a picture or a break in a line turned into code has a test of its own (loss-editing.test.ts).
				const intoCode = codes(view) > code && /^⟨[^⟩]*⟩$/.test(gone.replace(/⟩.*⟨/g, ''));
				if (gone && !intoCode) return `${act.do} lost ${JSON.stringify(gone)}\n  was ${before}\n  now ${plain(view)}`;
			}
			if (only === 'saves') {
				const saved = plain(view);
				const again = JSON.stringify(docJSON(readDoc(view.state.schema, JSON.parse(saved)).doc));
				if (saved !== again) return `after ${act.do}, the saved page opens as another\n  saved ${saved}\n  opens ${again}`;
			}
		}
		if (only !== 'undo') return null;
		const end = view.state.doc;
		const steps = undoDepth(view.state);
		for (let i = 0; i < 300 && undoDepth(view.state); i++) undo(view.state, view.dispatch, view);
		if (!view.state.doc.eq(start)) return `undoing ${steps} steps\n  start ${JSON.stringify(docJSON(start))}\n  got   ${plain(view)}`;
		for (let i = 0; i < 300 && redoDepth(view.state); i++) redo(view.state, view.dispatch, view);
		if (!view.state.doc.eq(end)) return `redoing ${steps} steps\n  end ${JSON.stringify(docJSON(end))}\n  got ${plain(view)}`;
		return null;
	} finally {
		cleanup();
	}
}

/** Runs seeds until `STOP` fail; each is shrunk: fewer actions first, then a smaller page. */
async function hunt(only: 'keeps' | 'saves' | 'undo'): Promise<string> {
	const bad: string[] = [];
	const names = Object.keys(ACTIONS);
	const selects = Object.keys(SELECT);
	for (let seed = FROM; seed < FROM + RUNS && bad.length < STOP; seed++) {
		const rng = new Rng(seed);
		let page = randomPage(rng, { without: ['directive', 'html_comment', 'footnote', 'footnote_ref'], most: 5, words: ['one', 'two three', 'a', 'x|y', 'the end.'] });
		let acts: Act[] = [];
		for (let i = 0, n = 1 + rng.int(6); i < n; i++) {
			const num = (): Act['n'] => [rng.next(), rng.next(), rng.next(), rng.next()];
			if (rng.chance(0.75)) acts.push({ do: rng.pick(selects), n: num() });
			acts.push({ do: rng.pick(names), n: num() });
		}
		const fails = async (p: Json, a: Act[]) => {
			try {
				return await trial(p, a, only);
			} catch (e) {
				if (e instanceof NotAPage) return null;
				return `threw ${(e as Error).stack!.split('\n').slice(0, 7).join(' ')}`;
			}
		};
		let why = await fails(page, acts);
		if (!why) continue;
		for (let i = 0; i < acts.length; ) {
			const fewer = acts.filter((_, k) => k !== i);
			const w = await fails(page, fewer);
			if (w) (acts = fewer), (why = w);
			else i++;
		}
		const small = await shrinkPageLater(page, (p) => fails(p, acts), 400);
		page = small.json;
		why = small.why;
		bad.push(`seed ${seed}: [${acts.map((a) => a.do).join(', ')}] ${why}\n${JSON.stringify({ page, acts })}`);
	}
	return bad.join('\n\n');
}

describe('random actions on random pages', () => {
	it('no word goes missing unless the action deletes', async () => expect(await hunt('keeps')).toBe(''), 600_000);
	it('what is saved opens as the same page', async () => expect(await hunt('saves')).toBe(''), 600_000);
	it('undoing everything gives the page back, and redoing gives back the end', async () => expect(await hunt('undo')).toBe(''), 600_000);
});
