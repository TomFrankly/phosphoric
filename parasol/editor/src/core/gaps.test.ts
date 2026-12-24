// The gap classes a block gets from the element before it (gaps.ts): right for every pair of
// kinds, with a widget between, the same where blocks are drawn without the editor, still right
// after any change, and the stylesheets key no gap on a sibling combinator over a page's blocks
// (which restyles every later block).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Fragment, Slice, type Node } from 'prosemirror-model';
import { GapCursor } from 'prosemirror-gapcursor';
import { redo, undo } from 'prosemirror-history';
import { TextSelection } from 'prosemirror-state';
import { canJoin, canSplit } from 'prosemirror-transform';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it } from 'vitest';
import { at, bullet, callout, cleanup, code, doc, editorWith, h1, h2, h3, hr, img, numbered, p, page, quote, todo, toggle, type Child } from '../testing';
import { previewFragment } from '../ui/preview';
import { drawGaps, GAP_LOOP, gapWork, viewObserver } from './gaps';

afterEach(cleanup);

/** One block of every kind whose gap differs, at the top and nested. */
const KINDS: (() => Child)[] = [
	() => p('a'),
	() => p(),
	() => p(1, 'a'),
	() => h1('a'),
	() => h2('a'),
	() => h3('a'),
	() => h2(1, 'a'),
	() => bullet('a'),
	() => bullet(1, 'a'),
	() => numbered('a'),
	() => todo(1, 'a'),
	() => quote(p('a'), bullet('b'), bullet('c')),
	() => code('a'),
	() => hr(),
	() => img(),
	() => page('p1', 'A page'),
	() => at(1, page('p2', 'A page')),
];

/** Every ordered pair of kinds, one after the other. */
const everyPair = () => doc(...KINDS.flatMap((a) => KINDS.map((b) => [a(), b()])).flat());

/** Each kind before a row, a nested row, a heading, a paragraph and a page block, then the same in a toggle and a callout. */
const rich = () => {
	const after = [KINDS[0], KINDS[2], KINDS[4], KINDS[7], KINDS[8], KINDS[15]];
	const inside = () => [bullet('r1'), bullet('r2'), bullet(1, 'r3'), p(1, 'n'), bullet('r4'), h2('h'), p('t'), p('u')];
	return doc(...KINDS.flatMap((a) => after.map((b) => [a(), b()])).flat(), toggle('T', ...inside()), callout(...inside()), p('end'));
};

const gaps = (el: Element) => [...el.classList].filter((c) => c.startsWith('pm-after-')).sort().join(' ');

/** Each block's gap classes, in the page's order, quotes' lines too. */
function drawn(view: EditorView): string[] {
	const out: string[] = [];
	view.state.doc.descendants((node, pos) => {
		if (!node.isBlock) return false;
		out.push(`${node.type.name} ${gaps(view.nodeDOM(pos) as Element)}`);
		return !node.isTextblock;
	});
	return out;
}

/** The stylesheet's gaps as the `+` rules they stand for: the class an element should have when it matches. */
const AS_SIBLINGS: [string, string][] = [
	['pm-after-row', '.flat-list-item + :is(.flat-list-item, .pm-nested)'],
	['pm-after-nested', '.pm-nested + .flat-list-item'],
	['pm-after-page', '.pm-page + .pm-page'],
	['pm-after-heading', ':is(h1, h2, h3) + :not(h1, h2, h3)'],
	['pm-after-footnote', '.pm-footnote + .pm-footnote'],
];

/** The boxes whose children the stylesheet's gap rules read (editor-doc.css), listed here rather than taken from the code under test. */
const BOXES = '.pm-doc, .pm-toggle-content, .pm-callout-body';

/** The classes the `+` rules give `el`: none outside a box the gap rules read (a quote's lines). */
const wanted = (el: Element) =>
	el.parentElement?.matches(BOXES)
		? AS_SIBLINGS.filter(([, sel]) => el.matches(sel))
				.map(([c]) => c)
				.sort()
				.join(' ')
		: '';

/** Every element in the page whose gap classes aren't what the `+` rules say, widgets included. */
function wrong(view: EditorView): string[] {
	const out: string[] = [];
	for (const el of view.dom.querySelectorAll('*')) {
		const want = wanted(el);
		if (gaps(el) !== want) out.push(`${el.tagName}.${el.className} after ${el.previousElementSibling?.className ?? 'nothing'}: has "${gaps(el)}", wants "${want}"`);
	}
	return out;
}

/** A widget drawn at `pos` by the view's own decorations. */
const widget = (tag: string, className: string) => {
	const el = document.createElement(tag);
	el.className = className;
	el.textContent = 'x';
	return el;
};
const showWidgets = (view: EditorView, at: { pos: number; tag: string; className: string }[]) =>
	view.setProps({ decorations: (state) => DecorationSet.create(state.doc, at.map((w) => Decoration.widget(w.pos, () => widget(w.tag, w.className), { key: `${w.className}@${w.pos}` }))) });

/** The position before top-level block `i`. */
const before = (d: Node, i: number) => {
	let pos = 0;
	for (let k = 0; k < i; k++) pos += d.child(k).nodeSize;
	return pos;
};

/** Collects `console.error` calls until `restore()`. */
const catchErrors = () => {
	const list: string[] = [];
	const was = console.error;
	console.error = (...args: unknown[]) => void list.push(args.join(' '));
	return { list, restore: () => (console.error = was) };
};

/** A seeded random number generator, so a failure repeats. */
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

describe('gap classes', () => {
	it('come from the block before: a run of rows, the text under a heading, nested blocks, pages', () => {
		const view = editorWith(doc(bullet('a'), bullet('b'), h2('c'), p('d'), p(1, 'e'), bullet('f'), page('p1'), page('p2'), p('g')));
		expect(drawn(view)).toEqual([
			'flat_list_item ',
			'flat_list_item pm-after-row',
			'heading ',
			'paragraph pm-after-heading',
			'paragraph ',
			'flat_list_item pm-after-nested',
			'page ',
			'page pm-after-page',
			'paragraph ',
		]);
		expect(wrong(view)).toEqual([]);
	});

	it('go only where a gap rule reads them, so an editor without nesting has no `pm-after-nested`', () => {
		const view = editorWith(everyPair());
		const all = [...view.dom.querySelectorAll('[class*="pm-after-"]')];
		expect(all.filter((el) => el.classList.contains('pm-after-nested') && !el.previousElementSibling?.classList.contains('pm-nested'))).toEqual([]);
		expect(wrong(view)).toEqual([]);
	});

	// Markup the editor didn't draw has no classes until something draws them: with `+` rules it took
	// its gaps from the stylesheet alone, so the tests above (all of the kit's own renderings) and a
	// comparison that drew the classes by hand passed while hand-made `.pm-doc` markup lost them.
	it('are drawn by `drawGaps` on a page’s markup made without the editor, as the editor draws them', () => {
		const view = editorWith(rich());
		const box = document.createElement('div');
		box.className = 'pm-doc';
		box.innerHTML = view.dom.innerHTML.replace(/\s*\bpm-after-[a-z]+/g, '');
		expect(box.querySelectorAll('[class*="pm-after-"]')).toHaveLength(0);
		drawGaps(box);
		const all = (root: Element) => [...root.querySelectorAll('*')].map(gaps);
		expect(all(box)).toEqual(all(view.dom));
		// Bare tags, as an app writes them.
		box.innerHTML = '<p>One</p><p>Two</p><h1>H1</h1><p>Under</p><h2>H2</h2><h3>H3</h3><p>Under</p>';
		drawGaps(box);
		expect([...box.children].map(gaps)).toEqual(['', '', '', 'pm-after-heading', '', '', 'pm-after-heading']);
	});

	it('are drawn wherever the kit or catalog makes a page’s markup itself', () => {
		const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
		const sources = (dir: string): string[] =>
			existsSync(dir)
				? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
						e.name === 'node_modules' ? [] : e.isDirectory() ? sources(join(dir, e.name)) : /\.(svelte|ts)$/.test(e.name) && !/\.test\.(svelte\.)?ts$|\.test\.svelte$/.test(e.name) ? [join(dir, e.name)] : [],
					)
				: [];
		const files = ['packages', 'apps'].flatMap((top) => readdirSync(join(root, top)).flatMap((name) => sources(join(root, top, name, 'src'))));
		// A `.pm-doc` box made here: a class attribute, a className, or the editor's own attributes.
		const makes = /class(?:Name)?\s*[=:]\s*['"`][^'"`]*\bpm-doc\b/;
		// What draws the classes: the editor's plugin, the preview (and the ghost's) depth drawing, or `drawGaps`.
		const draws = /\bblockGapsPlugin\b|\bdrawDepth\b|\bpreviewFragment\b|\bdrawGaps\b/;
		const found = files.filter((f) => makes.test(readFileSync(f, 'utf8')));
		expect(found.length).toBeGreaterThanOrEqual(4);
		expect(found.filter((f) => !draws.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length + 1))).toEqual([]);
	});

	it('are the same in a page preview as in the editor, for every pair of kinds, quotes’ lines too', () => {
		const view = editorWith(everyPair());
		const json = view.state.doc.toJSON();
		const tops = [...previewFragment(json).children];
		expect(tops.map(gaps)).toEqual([...view.dom.children].map(gaps));
		const inQuotes = (root: ParentNode) => [...root.querySelectorAll('blockquote > *')].map(gaps);
		const box = document.createElement('div');
		box.className = 'pm-doc';
		box.append(previewFragment(json));
		expect(inQuotes(box)).toEqual(inQuotes(view.dom));
		expect(inQuotes(box).filter(Boolean)).toEqual([]);
	});

	it('are drawn while the page is out of the document, and stay right once it’s back', () => {
		const view = editorWith(doc(bullet('a'), bullet('b'), h2('c'), p('d')));
		const mount = view.dom.parentNode!;
		view.dom.remove();
		const row = view.state.schema.nodes.flat_list_item.create(null, view.state.schema.text('new'));
		view.dispatch(view.state.tr.insert(0, row));
		expect(wrong(view)).toEqual([]);
		mount.append(view.dom);
		expect(gaps(view.dom.children[1])).toBe('pm-after-row');
		view.dispatch(view.state.tr.insertText('x', 2));
		expect(wrong(view)).toEqual([]);
	});

	it('look only at what a change reaches, once: one pass, its own class changes never read back', async () => {
		const view = editorWith(everyPair());
		const row = view.state.schema.nodes.flat_list_item.create(null, view.state.schema.text('new'));
		// The first change gives the test page's blocks their ids, so every block is drawn again.
		view.dispatch(view.state.tr.insertText('x', 1));
		await new Promise((r) => setTimeout(r));
		const { passes, looked } = gapWork;
		view.dispatch(view.state.tr.insert(before(view.state.doc, 40), row));
		await new Promise((r) => setTimeout(r));
		expect(gapWork.passes - passes).toBe(1);
		// The new row and the block after it.
		expect(gapWork.looked - looked).toBe(2);
		expect(wrong(view)).toEqual([]);
	});

	it('need the view’s DOM observer to pause around their class writes (else ProseMirror reads each as an edit, forever)', () => {
		const view = editorWith(doc(p('a')));
		const observer = (view as unknown as { domObserver?: { stop?: unknown; start?: unknown } }).domObserver;
		expect(typeof observer?.stop).toBe('function');
		expect(typeof observer?.start).toBe('function');
	});

	it('without that observer, are left off with one error, and the editor still mounts and takes typing', () => {
		const errors = catchErrors();
		const was = viewObserver.of;
		viewObserver.of = () => undefined;
		try {
			const view = editorWith(doc(bullet('a'), bullet('b'), h2('c'), p('d')));
			view.dispatch(view.state.tr.insertText('xy', 2));
			view.dispatch(view.state.tr.insert(0, view.state.schema.nodes.flat_list_item.create(null, view.state.schema.text('new'))));
			expect(view.state.doc.child(1).textContent).toBe('axy');
			expect(view.dom.textContent).toContain('axy');
			expect(view.dom.querySelectorAll('[class*="pm-after-"]')).toHaveLength(0);
		} finally {
			viewObserver.of = was;
			errors.restore();
		}
		expect(errors.list).toEqual([expect.stringMatching(/domObserver/)]);
	});

	it('stay right through any number of edits in one task: no write fight, no pause', () => {
		const errors = catchErrors();
		try {
			const view = editorWith(doc(bullet('a'), bullet('b'), h2('c'), p('d')));
			const { flat_list_item } = view.state.schema.nodes;
			// 1,200 rows put in at the top, one dispatch each, as an import might.
			for (let i = 0; i < 1200; i++) view.dispatch(view.state.tr.insert(0, flat_list_item.create(null, view.state.schema.text(`r${i}`))));
			expect(wrong(view)).toEqual([]);
			// 10,000 more: a heading put in at the top and taken out again, each changing the next block's class.
			const top = view.state.schema.nodes.heading.create({ level: 2 }, view.state.schema.text('h'));
			for (let i = 0; i < 5000; i++) {
				view.dispatch(view.state.tr.insert(0, top));
				view.dispatch(view.state.tr.delete(0, top.nodeSize));
			}
			expect(wrong(view)).toEqual([]);
			view.dispatch(view.state.tr.insert(0, top));
			expect(wrong(view)).toEqual([]);
		} finally {
			errors.restore();
		}
		expect(errors.list).toEqual([]);
	}, 120_000);

	it('pause, say so once, and draw the page again later, when something keeps changing their classes back', async () => {
		const view = editorWith(doc(bullet('a'), bullet('b'), bullet('c')));
		const errors = catchErrors();
		let fights = 0;
		const fighter = new MutationObserver(() => {
			// Gives up by itself, so the test fails rather than hangs without the guard.
			if (++fights > GAP_LOOP * 3) return fighter.disconnect();
			for (const el of view.dom.querySelectorAll('.pm-after-row')) el.classList.remove('pm-after-row');
		});
		fighter.observe(view.dom, { subtree: true, attributes: true, attributeFilter: ['class'] });
		try {
			view.dom.children[1].classList.remove('pm-after-row');
			await Promise.resolve();
			await new Promise((r) => setTimeout(r));
			expect(fights).toBeGreaterThan(GAP_LOOP);
			expect(fights).toBeLessThan(GAP_LOOP + 10);
			fighter.disconnect();
			// Edits while paused are drawn when it tries again.
			view.dispatch(view.state.tr.insert(0, view.state.schema.nodes.flat_list_item.create(null, view.state.schema.text('new'))));
			await new Promise((r) => setTimeout(r, 200));
			expect(wrong(view)).toEqual([]);
			view.dispatch(view.state.tr.insert(0, view.state.schema.nodes.heading.create({ level: 2 }, view.state.schema.text('h'))));
			expect(wrong(view)).toEqual([]);
		} finally {
			fighter.disconnect();
			errors.restore();
		}
		expect(errors.list).toEqual([expect.stringMatching(/paused after/)]);
	});

	it('follow a widget between two blocks as `+` did: the gap cursor, a placeholder, a “nothing here” line', () => {
		const view = editorWith(doc(bullet('a'), bullet('b'), h3('c'), p('d'), page('p1'), page('p2'), p('e'), h2('f'), h3('g'), bullet('h')));
		const d = view.state.doc;
		showWidgets(view, [
			{ pos: before(d, 1), tag: 'div', className: 'ref-uploading' },
			{ pos: before(d, 3), tag: 'p', className: 'pm-section-empty' },
			{ pos: before(d, 8), tag: 'div', className: 'ref-uploading' },
			{ pos: before(d, 9), tag: 'p', className: 'pm-section-empty' },
		]);
		expect(view.dom.querySelectorAll('.ref-uploading, .pm-section-empty')).toHaveLength(4);
		expect(wrong(view)).toEqual([]);
		// A “nothing here” line after a heading keeps the heading's gap; the row after a placeholder takes the plain one.
		expect(gaps(view.dom.querySelector('.pm-section-empty')!)).toBe('pm-after-heading');
		expect(gaps(view.dom.children[2])).toBe('');
		// Gone again: the blocks are as before.
		showWidgets(view, []);
		expect(wrong(view)).toEqual([]);
		expect(gaps(view.dom.children[1])).toBe('pm-after-row');
		// The gap cursor between the two page blocks: the second has the plain gap while it shows.
		const pages = before(view.state.doc, 5);
		view.dispatch(view.state.tr.setSelection(new GapCursor(view.state.doc.resolve(pages))));
		expect(view.dom.querySelector('.ProseMirror-gapcursor')).not.toBeNull();
		expect(wrong(view)).toEqual([]);
		expect(gaps(view.dom.querySelector('.ProseMirror-gapcursor')!.nextElementSibling!)).toBe('');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
		expect(view.dom.querySelector('.ProseMirror-gapcursor')).toBeNull();
		expect(wrong(view)).toEqual([]);
	});

	it('stay right through random edits, pastes, moves, undo and redo, the same as a page opened fresh', () => {
		const view = editorWith(rich());
		const random = seeded(7);
		const pick = (n: number) => Math.floor(random() * n);
		const blocks = () => {
			const out: { node: Node; pos: number }[] = [];
			view.state.doc.descendants((node, pos) => {
				if (!node.isBlock) return false;
				out.push({ node, pos });
				return !node.isTextblock;
			});
			return out;
		};
		const edits: [string, () => boolean][] = [
			['delete', () => {
				const all = blocks();
				const a = all[pick(all.length)];
				view.dispatch(view.state.tr.delete(a.pos, a.pos + a.node.nodeSize));
				return true;
			}],
			['delete a run', () => {
				const d = view.state.doc;
				const i = pick(d.childCount - 3);
				view.dispatch(view.state.tr.delete(before(d, i), before(d, i + 1 + pick(3))));
				return true;
			}],
			['paste a slice', () => {
				const d = view.state.doc;
				const i = pick(d.childCount - 2);
				const slice = d.slice(before(d, i), before(d, i + 2));
				const to = before(d, pick(d.childCount));
				view.dispatch(view.state.tr.replace(to, to, slice));
				return true;
			}],
			['paste over text', () => {
				const all = blocks().filter((b) => b.node.isTextblock && b.node.content.size > 0);
				const a = all[pick(all.length)];
				const slice = new Slice(Fragment.from([view.state.schema.nodes.paragraph.create(null, view.state.schema.text('x')), view.state.schema.nodes.heading.create({ level: 2 }, view.state.schema.text('y'))]), 1, 1);
				view.dispatch(view.state.tr.replace(a.pos + 1, a.pos + 1 + a.node.content.size, slice));
				return true;
			}],
			['split', () => {
				const all = blocks().filter((b) => b.node.isTextblock && b.node.content.size > 0);
				const a = all[pick(all.length)];
				if (!canSplit(view.state.doc, a.pos + 1)) return false;
				view.dispatch(view.state.tr.split(a.pos + 1));
				return true;
			}],
			['join', () => {
				const d = view.state.doc;
				const pos = before(d, 1 + pick(d.childCount - 1));
				if (!canJoin(d, pos)) return false;
				view.dispatch(view.state.tr.join(pos));
				return true;
			}],
			['change type', () => {
				const all = blocks().filter((b) => b.node.isTextblock && /^(paragraph|heading)$/.test(b.node.type.name));
				const a = all[pick(all.length)];
				const { heading, paragraph } = view.state.schema.nodes;
				const to = pick(3) ? heading : paragraph;
				view.dispatch(view.state.tr.setBlockType(a.pos, a.pos + 1, to, to === heading ? { level: 1 + pick(4) } : null));
				return true;
			}],
			['change depth', () => {
				const all = blocks().filter((b) => 'depth' in b.node.attrs);
				const a = all[pick(all.length)];
				view.dispatch(view.state.tr.setNodeAttribute(a.pos, 'depth', a.node.attrs.depth ? 0 : 1));
				return true;
			}],
			['replace a block whole', () => {
				const d = view.state.doc;
				const i = pick(d.childCount);
				const pos = before(d, i);
				const { flat_list_item, page: pageType } = view.state.schema.nodes;
				const made = pick(2) ? flat_list_item.create(null, view.state.schema.text('w')) : pageType.createAndFill({ id: `w${pos}` })!;
				view.dispatch(view.state.tr.replaceWith(pos, pos + d.child(i).nodeSize, made));
				return true;
			}],
			['move a block', () => {
				const d = view.state.doc;
				const i = pick(d.childCount);
				const node = d.child(i);
				const tr = view.state.tr.delete(before(d, i), before(d, i) + node.nodeSize);
				const j = pick(tr.doc.childCount);
				tr.insert(before(tr.doc, j), node);
				view.dispatch(tr);
				return true;
			}],
			['delete the first block', () => {
				view.dispatch(view.state.tr.delete(0, view.state.doc.child(0).nodeSize));
				return true;
			}],
			['edit in a toggle or callout', () => {
				const boxes = blocks().filter((b) => /^(toggle|callout)$/.test(b.node.type.name));
				if (!boxes.length) return false;
				const box = boxes[pick(boxes.length)];
				// Its blocks, after a toggle's summary.
				const kids: { node: Node; pos: number }[] = [];
				box.node.forEach((node, offset) => node.isBlock && node.type.name !== 'toggle_summary' && kids.push({ node, pos: box.pos + 1 + offset }));
				if (!kids.length) return false;
				const k = kids[pick(kids.length)];
				const { flat_list_item, heading } = view.state.schema.nodes;
				const tr = view.state.tr;
				if (pick(3) === 0 && kids.length > 1) tr.delete(k.pos, k.pos + k.node.nodeSize);
				else tr.insert(k.pos + (pick(2) ? 0 : k.node.nodeSize), pick(2) ? flat_list_item.create(null, view.state.schema.text('in')) : heading.create({ level: 2 }, view.state.schema.text('in')));
				view.dispatch(tr);
				return true;
			}],
			['undo', () => undo(view.state, view.dispatch)],
			['redo', () => redo(view.state, view.dispatch)],
		];
		const done = new Set<string>();
		for (let step = 0; step < 160; step++) {
			const [name, edit] = edits[pick(edits.length)];
			if (view.state.doc.childCount < 8) continue;
			// An edit the schema refuses there (a join a page block can't take) is skipped.
			const made = (() => {
				try {
					return edit();
				} catch {
					return false;
				}
			})();
			if (!made) continue;
			done.add(name);
			expect(wrong(view), `after ${name} (step ${step})`).toEqual([]);
			if (step % 40 === 0) expect(drawn(view), `after ${name} (step ${step})`).toEqual(drawn(editorWith({ node: view.state.doc, tags: {} })));
		}
		// The whole page replaced.
		view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, everyPair().node.content));
		expect(wrong(view)).toEqual([]);
		expect(drawn(view)).toEqual(drawn(editorWith({ node: view.state.doc, tags: {} })));
		expect([...done].sort()).toEqual(edits.map(([name]) => name).sort());
	}, 30_000);
});

describe('the editor’s stylesheets', () => {
	const pkg = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
	const files = (dir: string): string[] =>
		readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(css|svelte|ts)$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [join(dir, e.name)] : []));

	/** A file's CSS: a stylesheet, a Svelte file's `<style>`, or TypeScript strings that hold a rule (`'.a > b { … }'`) or key a style object (`'.a + b': { … }`). */
	function cssOf(file: string): string {
		const text = readFileSync(file, 'utf8');
		if (file.endsWith('.ts'))
			return [
				...[...text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]).filter((s) => /[^{}]+\{[^{}]*:[^{}]*\}/.test(s)),
				...[...text.matchAll(/(["'`])([^"'`\n]+)\1\s*:\s*\{/g)].map((m) => `${m[2]} {}`),
			].join('\n');
		const css = file.endsWith('.svelte') ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') : text;
		return css.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
	}

	/** `s` cut at its commas outside brackets and parentheses. */
	const splitTop = (s: string): string[] => {
		const out: string[] = [];
		let depth = 0;
		let from = 0;
		for (let i = 0; i < s.length; i++) {
			if ('(['.includes(s[i])) depth++;
			else if (')]'.includes(s[i])) depth = Math.max(0, depth - 1);
			else if (s[i] === ',' && depth === 0) {
				out.push(s.slice(from, i).trim());
				from = i + 1;
			}
		}
		return [...out, s.slice(from).trim()].filter(Boolean);
	};

	/** Svelte's `:global(x)` as plain `x`. */
	const unglobal = (s: string): string => {
		const at = s.indexOf(':global(');
		if (at < 0) return s;
		let depth = 1;
		let i = at + ':global('.length;
		for (; i < s.length && depth; i++) depth += s[i] === '(' ? 1 : s[i] === ')' ? -1 : 0;
		return unglobal(s.slice(0, at) + s.slice(at + ':global('.length, i - 1) + s.slice(i));
	};

	/** Every whole selector in some CSS: commas inside `:is()` kept, nested rules joined to their parents (`&`, or as a descendant), at-rules passed through. */
	function selectorsIn(css: string): string[] {
		css = css.replace(/\/\*[\s\S]*?\*\//g, '');
		const out: string[] = [];
		const stack: (string[] | null)[] = [];
		let depth = 0;
		let from = 0;
		for (let i = 0; i < css.length; i++) {
			const c = css[i];
			if (c === '(' || c === '[') depth++;
			else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
			else if (depth) continue;
			else if (c === '{') {
				const prelude = css.slice(from, i).trim();
				from = i + 1;
				if (prelude.startsWith('@')) {
					stack.push(null);
					continue;
				}
				const parents = [...stack].reverse().find((s) => s) ?? null;
				const own = splitTop(unglobal(prelude));
				const whole = parents ? parents.flatMap((p) => own.map((s) => (s.includes('&') ? s.replaceAll('&', p) : `${p} ${s}`))) : own;
				out.push(...whole);
				stack.push(whole);
			} else if (c === '}' || c === ';') {
				if (c === '}') stack.pop();
				from = i + 1;
			}
		}
		return out;
	}

	/** A selector's compounds and the combinators between them (`' '` for a descendant), brackets and parentheses kept whole. */
	function parts(sel: string): { compounds: string[]; combinators: string[] } {
		const compounds = [''];
		const combinators: string[] = [];
		let depth = 0;
		let space = false;
		for (const c of sel.trim()) {
			if (depth === 0 && '>+~'.includes(c)) {
				combinators.push(c);
				compounds.push('');
				space = false;
			} else if (depth === 0 && /\s/.test(c)) space = compounds[compounds.length - 1] !== '';
			else {
				if (space) {
					combinators.push(' ');
					compounds.push('');
					space = false;
				}
				if ('(['.includes(c)) depth++;
				else if (')]'.includes(c)) depth = Math.max(0, depth - 1);
				compounds[compounds.length - 1] += c;
			}
		}
		return { compounds, combinators };
	}

	/** A box whose children are a page's blocks, by a class or tag of its compound (`.pm-doc[contenteditable]`, `.pm-doc.ProseMirror-focused`). */
	const BOX = /(?:\.pm-doc|\.ProseMirror|\.pm-toggle-content|\.pm-callout-body)(?![\w-])|^(?:td|th|blockquote|body|:root)(?![\w-])/;
	/** A left side Chrome checks on every insert anywhere: nothing, `*`, or a bare `:is()`/`:where()`. */
	const FEATURELESS = /^(?:\*|:is\(.*\)|:where\(.*\))?$/;

	/**
	 * A sibling combinator over a box's blocks: its left side a box's child (`.pm-doc > p + p`), or
	 * any element (`* + *`, a bare `:is()`, which Chrome checks on every insert). One deep inside a
	 * block (`.pm-table-bar button + button`) restyles only that block's few children.
	 */
	const overBlocks = (sel: string): boolean => {
		const { compounds, combinators } = parts(sel);
		return combinators.some((c, i) => (c === '+' || c === '~') && (FEATURELESS.test(compounds[i]) || (combinators[i - 1] === '>' && BOX.test(compounds[i - 1]))));
	};
	const flaggedIn = (css: string) => selectorsIn(css).filter(overBlocks);

	it('use no `+` or `~` combinator over a page’s blocks: on each insert Chrome restyles every block such a rule could match', () => {
		const found: string[] = [];
		for (const file of [...files(join(pkg, 'styles')), ...files(join(pkg, 'src'))]) for (const sel of flaggedIn(cssOf(file))) found.push(`${file.slice(pkg.length + 1)}: ${sel}`);
		expect(found).toEqual([]);
	});

	it('the check finds such a rule however it’s written, and lets one inside a block be', () => {
		const flagged = [
			'.pm-doc > :is(h1, h2, h3) + :not(h1, h2, h3) { margin-top: 0 }',
			'.pm-doc > * + * { margin-top: 0 }',
			'.pm-doc[contenteditable] > p + p { margin: 0 }',
			'.pm-doc.ProseMirror-focused > .flat-list-item + .flat-list-item { margin: 0 }',
			'.pm-doc > p:is(.a, .b) + p { margin: 0 }',
			'.pm-doc { color: red; & > p + p { margin: 0 } }',
			'.pm-doc { > p ~ p { margin: 0 } }',
			'.pm-doc > p { & + p { margin: 0 } }',
			'.pm-doc .pm-toggle-content > .flat-list-item ~ .flat-list-item { margin: 0 }',
			'td > p + p { margin: 0 }',
			'div.pm-doc > p + p { margin: 0 }',
			'section div.ProseMirror > p ~ p { margin: 0 }',
			'* + * { margin: 0 }',
			':is(h1, h2) + p { margin: 0 }',
			'.x, .pm-doc > p + p { margin: 0 }',
			'@media (min-width: 1px) { .pm-doc > p + p { margin: 0 } }',
			'.pm-preview :global(.pm-doc > * + *) { margin: 0 }',
		];
		const fine = [
			'.pm-table-bar button + button { margin: 0 }',
			'.pm-doc .pm-callout-icon + span { margin: 0 }',
			'li:nth-child(2n+1) { margin: 0 }',
			'[class~=a] { margin: 0 }',
			'.pm-doc > :where(:not(:first-child)) { margin: 0 }',
			'.pm-doc { & .a + .b { margin: 0 } }',
			'.pm-doc > :where(.pm-after-heading):not(h1, h2):not(h3) { margin: 0 }',
		];
		expect(flagged.filter((css) => flaggedIn(css).length !== 1)).toEqual([]);
		expect(fine.filter((css) => flaggedIn(css).length)).toEqual([]);
	});
});

