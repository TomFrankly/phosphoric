/**
 * Code blocks in the page editor: a head over the code (CodeBlockHead.svelte: the language
 * picker, Copy, Collapse / Expand, Wrap / Unwrap lines, line numbers), syntax highlighting and line
 * numbers. The `codeViews` extension adds them; the code extension (extensions/code) holds the
 * block, its keys and the app's defaults, and loads without a DOM or Svelte.
 *
 * - Highlighting is the kit's highlighter (@parasolui/ui/code-highlight, lowlight) as inline decorations
 *   with highlight.js's classes, coloured by the theme's --parasol-code-syntax-* tokens (editor-doc.css).
 *   A block's tokens are worked out once per version of the block, and the set is rebuilt only for
 *   the blocks a change, a selection move or a defaults change touched. A grammar loads the first
 *   time a block names its language; the blocks are coloured once it's in. A token that straddles
 *   the caret on the block's last line is left plain, so the caret doesn't jump while typing at the
 *   end of a block.
 * - Line numbers are widgets at each line's start: not editable, not selectable, never copied.
 * - A collapsed block stops at COLLAPSED_HEIGHT and scrolls inside; Expand shows it all. Collapsed
 *   is the view's, never saved; Wrap and Line numbers are the block's (`wrap`, `lineNumbers`), or
 *   the app's defaults while nobody has set them. On a read-only page Wrap is the view's too.
 */
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView, type NodeView, type ViewMutationRecord } from 'prosemirror-view';
import { mount, unmount } from 'svelte';
import { codeTokens, highlightNow, type CodeToken } from '@parasolui/ui/code-highlight';
import type { Extension } from '../core/extension';
import { decorateAll, redecorate, type BuildDecorations } from '../core/decorations';
import { COLLAPSED_HEIGHT, NO_SPELLCHECK, codeBlockLook, codeDefaultsKey, codeDefaultsOf, type CodeBlockDefaults } from '../extensions/code';
import { writeClipboard } from '../extensions/clipboard';
import CodeBlockHead, { type CodeHeadState } from './CodeBlockHead.svelte';

/** How long Copy shows its tick. */
const COPIED_MS = 1200;

const tokenCache = new WeakMap<Node, CodeToken[] | null>();

/** A block's highlighted tokens; null while plain or while its grammar loads (`loading` gets the wait). */
function tokensOf(block: Node, loading: (wait: Promise<void>) => void): CodeToken[] | null {
	if (tokenCache.has(block)) return tokenCache.get(block)!;
	const tree = highlightNow(block.textContent, String(block.attrs.language ?? ''));
	if (tree instanceof Promise) {
		loading(tree);
		return null;
	}
	const tokens = tree ? codeTokens(tree).filter((t) => t.cls) : null;
	tokenCache.set(block, tokens);
	return tokens;
}

/** Where each line of the text starts. */
const lineStarts = (text: string): number[] => {
	const out = [0];
	for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) out.push(i + 1);
	return out;
};

const numberWidget = (n: number) => () => {
	const el = document.createElement('span');
	el.className = 'pm-code-line-number';
	el.setAttribute('contenteditable', 'false');
	el.setAttribute('aria-hidden', 'true');
	el.textContent = String(n);
	return el;
};

/** One block's decorations: its look (for the node view), its line numbers and its colours. */
function blockDecorations(block: Node, pos: number, state: { selection: EditorState['selection']; defaults: CodeBlockDefaults }, loading: (wait: Promise<void>) => void): Decoration[] {
	const look = codeBlockLook(block.attrs, state.defaults);
	const text = block.textContent;
	const start = pos + 1;
	const out: Decoration[] = [Decoration.node(pos, pos + block.nodeSize, { 'data-look': `${look.wrap ? 'wrap' : 'nowrap'}${look.lineNumbers ? ' numbered' : ''}` })];
	if (look.lineNumbers && text) lineStarts(text).forEach((at, i) => out.push(Decoration.widget(start + at, numberWidget(i + 1), { side: -1, key: `ln${i + 1}`, ignoreSelection: true })));
	const tokens = tokensOf(block, loading);
	if (!tokens) return out;
	// The caret on the last line: a token around it stays plain while it's being typed.
	const { empty, head } = state.selection;
	const caret = empty && head >= start && head <= start + text.length && !text.includes('\n', head - start) ? head - start : -1;
	for (const t of tokens) if (!(caret > t.from && caret <= t.to)) out.push(Decoration.inline(start + t.from, start + t.to, { class: t.cls }));
	return out;
}

/** The code block holding the selection's head, as [from, to], or null. */
function caretBlock(state: EditorState): [number, number] | null {
	const at = state.selection.$head;
	return at.parent.type.spec.code && at.depth > 0 ? [at.before(), at.after()] : null;
}

/** Each editor's code block views, so a change of read-only reaches them. */
const shown = new WeakMap<EditorView, Set<CodeBlockView>>();

type CodeDecorations = { set: DecorationSet; caret: [number, number] | null };
export const codeDecorationsKey = new PluginKey<CodeDecorations>('codeDecorations');
/** A grammar arrived: colour the blocks again. */
const LOADED = 'code-grammar-loaded';

export function codeDecorationsPlugin(): Plugin<CodeDecorations> {
	let view: EditorView | null = null;
	const waiting = new Set<Promise<void>>();
	const loading = (wait: Promise<void>) => {
		if (waiting.has(wait)) return;
		waiting.add(wait);
		void wait.then(
			() => {
				waiting.delete(wait);
				if (view && !view.isDestroyed) view.dispatch(view.state.tr.setMeta(LOADED, true).setMeta('addToHistory', false));
			},
			() => waiting.delete(wait),
		);
	};
	const builder =
		(state: EditorState): BuildDecorations =>
		(doc, span) => {
			const out: Decoration[] = [];
			const at = { selection: state.selection, defaults: codeDefaultsOf(state) };
			doc.nodesBetween(span.from, span.to, (node, pos) => {
				if (!node.type.spec.code || !node.isTextblock) return !node.isTextblock;
				if (pos >= span.from && pos + node.nodeSize <= span.to) out.push(...blockDecorations(node, pos, at, loading));
				return false;
			});
			return out;
		};
	/** The set with one block's decorations made again. */
	const redo = (set: DecorationSet, doc: Node, [from, to]: [number, number], build: BuildDecorations) => {
		if (to > doc.content.size) return set;
		const stale = set.find(from, to).filter((d) => d.from >= from && d.to <= to);
		return set.remove(stale).add(doc, build(doc, { from, to }));
	};
	return new Plugin<CodeDecorations>({
		key: codeDecorationsKey,
		state: {
			init: (_config, state) => ({ set: decorateAll(state.doc, builder(state)), caret: caretBlock(state) }),
			apply: (tr: Transaction, value, before, after) => {
				const build = builder(after);
				let set = value.set;
				if (tr.getMeta(LOADED) || tr.getMeta(codeDefaultsKey)) set = decorateAll(tr.doc, build);
				else if (tr.docChanged) set = redecorate(set, tr, build);
				const caret = caretBlock(after);
				// The caret moved in or out of a block, or along its last line: those blocks again.
				if (tr.selectionSet || tr.docChanged) {
					const was = value.caret && [tr.mapping.map(value.caret[0]), tr.mapping.map(value.caret[1], -1)] as [number, number];
					if (was && (!caret || was[0] !== caret[0])) set = redo(set, tr.doc, was, build);
					if (caret && !before.selection.eq(after.selection)) set = redo(set, tr.doc, caret, build);
				}
				return { set, caret };
			},
		},
		view(v) {
			view = v;
			let editable = v.editable;
			let defaults = codeDefaultsOf(v.state);
			return {
				// Read-only switched (PageEditor's readOnly), or the app's defaults changed (Collapse
				// isn't in a block's decorations): the blocks' heads show it. ProseMirror doesn't
				// redraw a node view for a change of props alone.
				update: (now) => {
					const nowDefaults = codeDefaultsOf(now.state);
					if (now.editable === editable && nowDefaults === defaults) return;
					editable = now.editable;
					defaults = nowDefaults;
					for (const block of shown.get(now) ?? []) block.refresh();
				},
				destroy: () => (view = null),
			};
		},
		props: {
			decorations: (state) => codeDecorationsKey.getState(state)?.set,
		},
	});
}

/** A code block in the page editor: the head (CodeBlockHead.svelte) over the code. */
export class CodeBlockView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private head: HTMLElement;
	private pre: HTMLElement;
	private drawn: ReturnType<typeof mount>;
	private look = $state<CodeHeadState>({ language: '', readOnly: false, wrap: true, lineNumbers: false, tall: false, collapsed: false, copied: false });
	/** Collapsed is the view's: null follows the defaults until Collapse or Expand is pressed. */
	private collapsed: boolean | null = null;
	/** On a read-only page Wrap is the view's too (the block can't change). */
	private wrapHere: boolean | null = null;
	private copiedTimer: ReturnType<typeof setTimeout> | undefined;
	private watch: ResizeObserver | null = null;

	constructor(
		private node: Node,
		private view: EditorView,
		private getPos: () => number | undefined,
	) {
		this.dom = document.createElement('div');
		this.dom.className = 'pm-code-block';
		this.head = document.createElement('div');
		this.head.className = 'pm-code-head';
		this.head.contentEditable = 'false';
		this.pre = document.createElement('pre');
		for (const [k, v] of Object.entries(NO_SPELLCHECK)) this.pre.setAttribute(k, v);
		this.contentDOM = document.createElement('code');
		this.contentDOM.dataset.placeholder = String(node.type.spec.placeholder ?? 'Code');
		this.pre.append(this.contentDOM);
		this.dom.append(this.head, this.pre);
		this.render();
		if (!shown.has(view)) shown.set(view, new Set());
		shown.get(view)!.add(this);
		this.drawn = mount(CodeBlockHead, {
			target: this.head,
			props: {
				look: this.look,
				onlanguage: (language: string) => this.set('language', language),
				oncopy: () => void this.copy(),
				onwrap: () => this.toggleWrap(),
				onlinenumbers: () => this.set('lineNumbers', !this.look.lineNumbers),
				oncollapse: () => {
					this.collapsed = !this.look.collapsed;
					this.render();
				},
				onmenu: (open: boolean) => this.dom.toggleAttribute('data-menu-open', open),
			},
		});
		if (typeof ResizeObserver !== 'undefined') {
			this.watch = new ResizeObserver(() => this.measure());
			this.watch.observe(this.contentDOM);
		}
	}

	/** Draws the block's look again (the page turned read-only or back). */
	refresh() {
		this.render();
	}

	private measure() {
		const tall = this.contentDOM.scrollHeight > COLLAPSED_HEIGHT;
		if (tall === this.look.tall) return;
		this.look.tall = tall;
		this.render();
	}

	private render() {
		const defaults = codeDefaultsOf(this.view.state);
		const look = codeBlockLook(this.node.attrs, defaults);
		const readOnly = !this.view.editable;
		const wrap = (readOnly ? this.wrapHere : null) ?? look.wrap;
		const collapsed = this.collapsed ?? defaults.collapsed;
		const language = String(this.node.attrs.language ?? '');
		Object.assign(this.look, { language, readOnly, wrap, lineNumbers: look.lineNumbers, collapsed });
		this.dom.toggleAttribute('data-nowrap', !wrap);
		this.dom.toggleAttribute('data-numbered', look.lineNumbers);
		this.dom.toggleAttribute('data-collapsed', collapsed && this.look.tall);
		this.dom.style.setProperty('--pm-code-digits', String(Math.max(2, String(this.node.textContent.split('\n').length).length)));
		if (language) this.pre.dataset.language = language;
		else delete this.pre.dataset.language;
	}

	private set(name: 'language' | 'wrap' | 'lineNumbers', value: unknown) {
		const pos = this.getPos();
		if (pos === undefined || !this.view.editable) return;
		this.view.dispatch(this.view.state.tr.setNodeAttribute(pos, name, value));
	}

	private toggleWrap() {
		if (this.view.editable) return this.set('wrap', !this.look.wrap);
		this.wrapHere = !this.look.wrap;
		this.render();
	}

	private async copy() {
		if (!(await writeClipboard({ text: this.node.textContent }))) return;
		this.look.copied = true;
		clearTimeout(this.copiedTimer);
		this.copiedTimer = setTimeout(() => (this.look.copied = false), COPIED_MS);
	}

	update(node: Node) {
		if (node.type !== this.node.type) return false;
		this.node = node;
		this.render();
		return true;
	}

	stopEvent(event: Event) {
		return event.target instanceof globalThis.Node && this.head.contains(event.target);
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		if (mutation.type === 'selection') return false;
		if (this.head.contains(mutation.target)) return true;
		// The block's look (attributes on the wrapper and the pre) is this view's.
		return mutation.type === 'attributes' && (mutation.target === this.dom || mutation.target === this.pre || (mutation.target === this.contentDOM && mutation.attributeName === 'data-placeholder'));
	}

	destroy() {
		clearTimeout(this.copiedTimer);
		this.watch?.disconnect();
		shown.get(this.view)?.delete(this);
		const drawn = this.drawn;
		// After the current event: the language list may be closing itself.
		queueMicrotask(() => void unmount(drawn));
	}
}

/** The page editor's code blocks: the head, the colours and the line numbers. */
export const codeViews: Extension = {
	name: 'code-views',
	requires: ['code'],
	nodeViews: () => ({ code_block: (node, view, getPos) => new CodeBlockView(node, view, getPos) }),
	// 30: decorations only, so its place changes nothing.
	plugins: () => [{ plugin: codeDecorationsPlugin(), priority: 30 }],
};
