/**
 * A callout as the editor draws it: its head, then its blocks. The head is out of the document
 * (`contenteditable=false`) and holds what the callout shows: its icon, and with a kind
 * the kind's name, which changes the kind. With a kind the head is a row over the blocks; with
 * only an icon, the icon sits in a column at the left (editor-doc.css); with neither it's hidden.
 *
 * How the head draws and changes things is the host's (`CalloutHead`): the page editor's opens
 * the kit's menu of the five kinds and the icon picker (ui/views.ts); without one, a click on the
 * name steps to the next kind. A read-only page shows the head but never changes it.
 *
 * The head is split off so the extension loads without Svelte.
 */
import type { Node } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import type { EditorView, NodeView, ViewMutationRecord } from 'prosemirror-view';
import { setIconIn, setKindIn } from './commands';
import { CALLOUT, calloutIcon, type CalloutIcon, calloutKindOrNone, calloutTitle, CALLOUT_ICONS, CALLOUT_KINDS, CALLOUT_LABELS, type CalloutKind } from './schema';

/** What a callout shows: its kind (or none), its icon (an icon value, or none) and its title. */
export interface CalloutLook {
	kind: CalloutKind | null;
	icon: CalloutIcon | null;
	/** The name shown in place of the kind's: the title read from Markdown, or a type like Info (calloutTitle); null for the kind's. */
	title: string | null;
}

/** What a head gets: the look now, ways to change it, and whether the page can change. */
export interface CalloutControl extends CalloutLook {
	/** The callout becomes `kind` (one undo step). Nothing on a read-only page. */
	pick(kind: CalloutKind): void;
	/** The callout shows `icon`, or none (one undo step). Nothing on a read-only page. */
	pickIcon(icon: unknown): void;
	/** The page can change (not read-only). */
	editable(): boolean;
	/** Focus back to the page (a menu closed). */
	done(): void;
}

/** Draws a callout's head into `el`; `update` hears each new look, `destroy` undoes it. */
export type CalloutHead = (el: HTMLElement, control: CalloutControl) => { update(look: CalloutLook): void; destroy?(): void };

// Lucide's icons (ISC), as GitHub draws its alerts; the page editor's head draws any icon through the kit.
const PATHS: Record<CalloutKind, string> = {
	note: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
	tip: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
	important: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v2"/><path d="M12 13h.01"/>',
	warning: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
	caution: '<path d="M12 16h.01"/><path d="M12 8v4"/><path d="M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"/>',
};
const svg = (paths: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** An icon value drawn without the kit: an emoji as itself, a kind's icon as GitHub's, any other as the info bubble. */
function bareIcon(icon: CalloutIcon): string {
	if (icon.type === 'emoji' && typeof icon.emoji === 'string') return `<span class="pm-callout-emoji">${escape(icon.emoji)}</span>`;
	const kind = CALLOUT_KINDS.find((k) => CALLOUT_ICONS[k] === icon.name);
	return svg(PATHS[kind ?? 'note']);
}

/** The head without a host's: the icon, and the kind's name, a click on which steps to the next kind. */
export const plainHead: CalloutHead = (el, control) => {
	const iconEl = document.createElement('span');
	iconEl.className = 'pm-callout-icon';
	iconEl.dataset.testid = 'callout-icon';
	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'pm-callout-kind';
	button.tabIndex = -1;
	button.dataset.testid = 'callout-kind';
	// The caret stays where it is.
	button.addEventListener('mousedown', (e) => e.preventDefault());
	button.addEventListener('click', () => {
		const at = control.kind ? CALLOUT_KINDS.indexOf(control.kind) : -1;
		control.pick(CALLOUT_KINDS[(at + 1) % CALLOUT_KINDS.length]);
	});
	const update = ({ kind, icon, title }: CalloutLook) => {
		if (icon) {
			iconEl.innerHTML = bareIcon(icon);
			if (!iconEl.isConnected) el.prepend(iconEl);
		} else iconEl.remove();
		if (kind) {
			button.innerHTML = `<span>${escape(title ?? CALLOUT_LABELS[kind])}</span>`;
			if (!button.isConnected) el.append(button);
		} else button.remove();
	};
	update(control);
	return { update, destroy: () => (iconEl.remove(), button.remove()) };
};

export class CalloutView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private head: HTMLElement;
	private control: CalloutControl;
	private drawn: ReturnType<CalloutHead>;

	constructor(
		private node: Node,
		view: EditorView,
		getPos: () => number | undefined,
		draw: CalloutHead = plainHead,
	) {
		this.dom = document.createElement('div');
		this.dom.className = 'pm-callout';
		this.head = document.createElement('div');
		this.head.className = 'pm-callout-head';
		this.head.contentEditable = 'false';
		this.contentDOM = document.createElement('div');
		this.contentDOM.className = 'pm-callout-body';
		this.dom.append(this.head, this.contentDOM);
		const change = (set: (tr: Transaction, pos: number) => boolean) => {
			const pos = getPos();
			if (pos === undefined || !view.editable) return;
			const tr = view.state.tr;
			if (set(tr, pos) && tr.docChanged) view.dispatch(tr);
		};
		this.control = {
			...this.lookOf(node),
			pick: (kind) => change((tr, pos) => setKindIn(tr, pos, kind)),
			pickIcon: (icon) => change((tr, pos) => setIconIn(tr, pos, icon)),
			editable: () => view.editable,
			done: () => view.focus(),
		};
		this.mark();
		this.drawn = draw(this.head, this.control);
	}

	private lookOf(node: Node): CalloutLook {
		return { kind: calloutKindOrNone(node.attrs.kind), icon: calloutIcon(node.attrs.icon), title: calloutTitle(node.attrs) };
	}

	/** The box's attributes the stylesheet lays it out by: its kind, and whether it has an icon. */
	private mark() {
		this.dom.dataset.callout = this.control.kind ?? '';
		this.dom.toggleAttribute('data-has-icon', !!this.control.icon);
	}

	update(node: Node) {
		if (node.type.name !== CALLOUT) return false;
		this.node = node;
		const look = this.lookOf(node);
		if (look.kind !== this.control.kind || look.title !== this.control.title || JSON.stringify(look.icon) !== JSON.stringify(this.control.icon)) {
			this.control.kind = look.kind;
			this.control.icon = look.icon;
			this.control.title = look.title;
			this.mark();
			this.drawn.update(look);
		}
		return true;
	}

	stopEvent(event: Event) {
		return this.head.contains(event.target as globalThis.Node);
	}

	ignoreMutation(m: ViewMutationRecord) {
		return (m.type === 'attributes' && m.target === this.dom) || this.head.contains(m.target);
	}

	destroy() {
		this.drawn.destroy?.();
	}
}
