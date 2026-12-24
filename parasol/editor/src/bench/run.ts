/**
 * Times an editor on a long page: typing, Enter, a paste and its undo, the pointer moving
 * over the page (the grip and the + line follow it), a grip drag and a box drawn from the margin.
 * And the first letter typed after the page opens, and a letter timed to the end of the
 * frame that draws it (`frame`; `link` with the caret in a link and its format bar showing): what
 * the page's other watchers do with it (a table of contents' observers, the menus' state, effects
 * that wait for a microtask or the next frame) and the layout that follows.
 * Every step goes in the way a person's does (keydown and text input through the view, the paste
 * through `pasteHTML`, mouse and pointer events on the document), and each one's time includes
 * the layout it causes (`settle`), so in a browser it is the work before the next frame.
 *
 * Runs in a browser (the catalog's `#/editor-bench`, apps/catalog/tests/editor-bench.spec.ts) and
 * in jsdom (src/bench/bench.test.ts), where nothing is laid out, so only the script's own share shows.
 *
 */
import { TextSelection, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { blocksOf, docContainer } from '../model/blocks';
import { benchHTML } from './doc';

/** A step's times: how many, the middle one, the 95th percentile and the slowest, in ms. */
export type Timing = { n: number; median: number; p95: number; max: number };

export type BenchResult = {
	blocks: number;
	/**
	 * Each step's times (ms): `first` the first letter typed after the page opens, `type` a letter typed,
	 * `frame` a letter typed through to the frame that draws it (microtasks, the frame's callbacks and its
	 * layout), `link` the same with the caret in a link and the format bar shown, `enter` a new line,
	 * `paste` 100 blocks, `undo` that paste, `hover` a mousemove over the page, `nudge` one after a letter typed,
	 * `drag` a pointer move while dragging a block, `drop` its drop, `box` a pointer move while drawing a box.
	 */
	steps: Record<string, Timing>;
};

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** The layout a change causes, done now, as the browser would before painting. */
function settle(view: EditorView) {
	void view.dom.getBoundingClientRect().height;
	void (view.dom as HTMLElement).offsetHeight;
}

export function timing(samples: number[]): Timing {
	const s = [...samples].sort((a, b) => a - b);
	const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0;
	const r = (v: number) => Math.round(v * 100) / 100;
	return { n: s.length, median: r(at(0.5)), p95: r(at(0.95)), max: r(s[s.length - 1] ?? 0) };
}

/** Times `work`, layout included. */
function timed(view: EditorView, work: () => void): number {
	const t = now();
	work();
	settle(view);
	return now() - t;
}

/** The caret at the end of the page's middle paragraph. */
function caretInMiddle(view: EditorView) {
	const blocks = blocksOf(docContainer(view.state.doc));
	const middle = blocks.slice(Math.floor(blocks.length / 2)).find((b) => b.node.type.name === 'paragraph') ?? blocks[0];
	const end = middle.pos + middle.node.nodeSize - 1;
	view.dispatch(inView(view.state.tr.setSelection(TextSelection.create(view.state.doc, end))));
	return middle.pos;
}

/** Scrolled to the caret, as typing is on screen; not in jsdom, which can't measure text. */
const inView = (tr: Transaction) => (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent) ? tr : tr.scrollIntoView());

/** The caret inside the link of the paragraph past the page's middle (every bench paragraph has one): two letters in. */
function caretInLink(view: EditorView): boolean {
	const blocks = blocksOf(docContainer(view.state.doc));
	for (const b of blocks.slice(Math.floor(blocks.length / 2))) {
		if (b.node.type.name !== 'paragraph') continue;
		let at = -1;
		b.node.forEach((child, offset) => {
			if (at < 0 && child.isText && child.marks.some((m) => m.type.name === 'link')) at = b.pos + 1 + offset + 2;
		});
		if (at < 0) continue;
		view.dispatch(inView(view.state.tr.setSelection(TextSelection.create(view.state.doc, at))));
		return true;
	}
	return false;
}

/** Waits for the microtasks queued so far (a MutationObserver's records, effects that wait for one). */
const microtasks = async () => {
	for (let i = 0; i < 3; i++) await Promise.resolve();
};

/**
 * Times `work` through to the frame that draws it: the work and its layout, the microtasks it
 * queued, then that frame's callbacks (another watcher's `requestAnimationFrame`) and the layout
 * they leave. The wait for the frame itself isn't counted. In jsdom, no frame: the work and its microtasks.
 */
async function framed(view: EditorView, work: () => void): Promise<number> {
	if (typeof requestAnimationFrame !== 'function') {
		const t = now();
		work();
		await microtasks();
		return now() - t;
	}
	// Asked for before the work, so it runs before any frame callback the work asks for.
	const start = new Promise<number>((done) => requestAnimationFrame(() => done(now())));
	const t = now();
	work();
	settle(view);
	await microtasks();
	const inTask = now() - t;
	const end = new Promise<number>((done) =>
		requestAnimationFrame(() => {
			settle(view);
			done(now());
		}),
	);
	const [from, to] = await Promise.all([start, end]);
	return inTask + (to - from);
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

function typeChar(view: EditorView, ch: string) {
	const { from, to } = view.state.selection;
	const deflt = () => view.state.tr.insertText(ch, from, to);
	if (!view.someProp('handleTextInput', (f) => f(view, from, to, ch, deflt))) view.dispatch(deflt());
}

function key(view: EditorView, name: string, mods: KeyboardEventInit = {}) {
	view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...mods }));
}

function mouse(target: EventTarget, type: string, x: number, y: number, init: MouseEventInit = {}) {
	target.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, ...init }));
}

function pointer(target: EventTarget, type: string, x: number, y: number) {
	const P = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
	target.dispatchEvent(new P(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' } as PointerEventInit));
}

/** Where on screen to move the pointer: the visible part of the editor, as a box. */
function visible(view: EditorView) {
	const r = view.dom.getBoundingClientRect();
	const h = typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 800;
	const top = Math.max(r.top, 0);
	const bottom = Math.min(r.bottom, h);
	return { left: r.left, right: r.right, top, bottom: bottom > top ? bottom : top + 600 };
}

/** Waits a frame (a browser) or a tick (jsdom), so a step's queued work (a microtask, a timer) is done first. */
const breathe = () => new Promise<void>((done) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(done, 0)) : setTimeout(done, 0)));

export type BenchOptions = {
	/** Letters to type (default 60). */
	keys?: number;
	/** Pointer moves per pointer step (default 120). */
	moves?: number;
	/** Only these steps (`first`, `type`, `frame`, `link`, `enter`, `paste` with its undo, `hover`, `nudge`, `drag` with its drop, `box`); all when left out. */
	only?: string[];
	/** Says which step runs next and the times so far (for a page that shows progress, or a run cut short). */
	onstep?: (name: string, sofar: Record<string, Timing>) => void;
};

/** Times the steps on an editor already showing a long page. Leaves the page as it found it (each step's change is undone). */
export async function runEditorBench(view: EditorView, options: BenchOptions = {}): Promise<BenchResult> {
	const keys = options.keys ?? 60;
	const moves = options.moves ?? 120;
	const steps: Record<string, Timing> = {};
	const say = (name: string) => options.onstep?.(name, { ...steps });
	const start = view.state;
	const runs = (name: string) => !options.only || options.only.includes(name);
	view.focus();

	// The first change to a page just opened: anything worked out for the whole page on the first edit shows here.
	if (runs('first')) {
		say('first');
		caretInMiddle(view);
		steps.first = timing([timed(view, () => typeChar(view, 'a'))]);
		view.updateState(start);
		await breathe();
	}

	if (runs('type')) {
		say('type');
		caretInMiddle(view);
		const typing: number[] = [];
		for (let i = 0; i < keys; i++) {
			typing.push(timed(view, () => typeChar(view, 'abcdefghij'[i % 10])));
			if (i % 20 === 19) await breathe();
		}
		steps.type = timing(typing);
		view.updateState(start);
		await breathe();
	}

	if (runs('frame')) {
		say('frame');
		caretInMiddle(view);
		await breathe();
		const typing: number[] = [];
		for (let i = 0; i < keys; i++) typing.push(await framed(view, () => typeChar(view, 'abcdefghij'[i % 10])));
		steps.frame = timing(typing);
		view.updateState(start);
		await breathe();
	}

	// Typing in a link, with the format bar over it (it shows once the caret has rested there: bar-timing.ts).
	if (runs('link') && caretInLink(view)) {
		say('link');
		await wait(300);
		await breathe();
		const typing: number[] = [];
		for (let i = 0; i < keys; i++) typing.push(await framed(view, () => typeChar(view, 'abcdefghij'[i % 10])));
		steps.link = timing(typing);
		view.updateState(start);
		await breathe();
	}

	if (runs('enter')) {
		say('enter');
		caretInMiddle(view);
		const enters: number[] = [];
		for (let i = 0; i < 20; i++) {
			enters.push(timed(view, () => key(view, 'Enter')));
			typeChar(view, 'x');
		}
		steps.enter = timing(enters);
		view.updateState(start);
		await breathe();
	}

	if (runs('paste')) {
		say('paste');
		caretInMiddle(view);
		const html = benchHTML(100);
		steps.paste = timing([timed(view, () => pasteEvent(view, html))]);
		await breathe();
		say('undo');
		steps.undo = timing([timed(view, () => key(view, 'z', { ctrlKey: !isMac(), metaKey: isMac() }))]);
		view.updateState(start);
		await breathe();
	}

	const area = visible(view);
	if (runs('hover')) {
		say('hover');
		const hover: number[] = [];
		for (let i = 0; i < moves; i++) {
			const y = area.top + ((area.bottom - area.top) * ((i * 37) % moves)) / moves;
			hover.push(timed(view, () => mouse(view.dom, 'mousemove', area.left + 30, y)));
		}
		steps.hover = timing(hover);
		await breathe();
	}

	// The pointer nudged while typing: a letter, then a mousemove over the page, timed.
	if (runs('nudge')) {
		say('nudge');
		caretInMiddle(view);
		const nudge: number[] = [];
		for (let i = 0; i < Math.min(keys, moves); i++) {
			typeChar(view, 'abcdefghij'[i % 10]);
			settle(view);
			const y = area.top + ((area.bottom - area.top) * ((i * 37) % moves)) / moves;
			nudge.push(timed(view, () => mouse(view.dom, 'mousemove', area.left + 30, y)));
		}
		steps.nudge = timing(nudge);
		view.updateState(start);
		await breathe();
	}

	if (runs('drag')) {
		say('drag');
		const grip = view.dom.parentElement?.querySelector<HTMLElement>('.pm-grip');
		mouse(view.dom, 'mousemove', area.left + 30, area.top + (area.bottom - area.top) / 3);
		if (grip && !grip.hidden) {
			const g = grip.getBoundingClientRect();
			const gx = g.left + g.width / 2;
			const gy = g.top + g.height / 2;
			mouse(grip, 'mousedown', gx, gy, { button: 0 });
			const drag: number[] = [];
			for (let i = 0; i < moves; i++) {
				const y = gy + 10 + ((area.bottom - gy - 20) * i) / moves;
				drag.push(timed(view, () => mouse(document, 'mousemove', gx + ((i * 7) % 40), y)));
			}
			steps.drag = timing(drag);
			steps.drop = timing([timed(view, () => mouse(document, 'mouseup', gx, area.bottom - 10))]);
			view.updateState(start);
		}
		await breathe();
	}

	if (runs('box')) {
		say('box');
		const margin = view.dom.closest('[data-box-select-area]') ?? view.dom.parentElement;
		if (margin instanceof HTMLElement) {
			const x = area.left - 20;
			pointer(margin, 'pointerdown', x, area.top + 4);
			const box: number[] = [];
			for (let i = 0; i < moves; i++) box.push(timed(view, () => pointer(document, 'pointermove', x + 200, area.top + 10 + ((area.bottom - area.top - 20) * i) / moves)));
			pointer(document, 'pointerup', x + 200, area.bottom - 10);
			steps.box = timing(box);
			view.updateState(start);
		}
		await breathe();
	}
	say('done');
	return { blocks: start.doc.childCount, steps };
}

/** A paste with this HTML on the clipboard, through the view's own paste handling (every handler, then ProseMirror's). */
function pasteEvent(view: EditorView, html: string) {
	const items: Record<string, string> = { 'text/html': html, 'text/plain': '' };
	const clipboardData = { getData: (t: string) => items[t] ?? '', setData: () => {}, clearData: () => {}, types: ['text/html'], files: [] as File[], items: [] as DataTransferItem[] };
	const event = new Event('paste', { bubbles: true, cancelable: true });
	Object.defineProperty(event, 'clipboardData', { value: clipboardData });
	view.dom.dispatchEvent(event);
}

const isMac = () => typeof navigator !== 'undefined' && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
