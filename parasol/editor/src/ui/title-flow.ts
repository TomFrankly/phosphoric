/**
 * The keyboard between a page's title and its text, as Notion has it. The
 * title is the page shell's field (PageShell in @parasolui/views), kept by the host (a tree node's title,
 * a row's title), never in the document; the text is a PageEditor. The shell makes a `TitleFlow`
 * and hands it down (`setTitleFlow`); the first PageEditor under it (`getTitleFlow`) becomes its
 * body. So every page with a shell gets the same keys, and neither side knows the other's insides.
 *
 * In the title: Enter starts a new first paragraph with the text after the caret, Down on its last
 * line goes to the first line at the same x, Tab goes to the page's start, Escape leaves the
 * field, and a paste of several lines comes in as one line. In the text: Up on the first line goes
 * to the title's last line at the same x, Backspace in an empty first paragraph to the title's end
 * (extensions/page-title).
 */
import { getContext, setContext } from 'svelte';
import type { PageTitle } from '../extensions/page-title';
import { offsetOnLastLine, caretPoint, onLastLine } from './textarea-caret';

/** What the title asks of the page under it. */
export interface TitleBody {
	/** Can't be reached now (a section is showing): the keys stay in the title. */
	hidden?(): boolean;
	/** The page can't be changed: Enter in the title leaves the title's text where it is. */
	locked?(): boolean;
	/** Enter: a new first paragraph holding `text`, the caret at its start. */
	enter(text: string): void;
	/** Down: the caret on the first line nearest `x` (viewport pixels). */
	down(x: number): void;
	/** Tab: the caret at the page's start. */
	start(): void;
}

export class TitleFlow {
	/** The title field, once drawn (the shell sets it). */
	field: HTMLTextAreaElement | null = null;
	/** The PageEditors under the title, first drawn first: the first is its body. */
	private bodies: TitleBody[] = [];

	private get body(): TitleBody | null {
		const b = this.bodies[0];
		return b && !b.hidden?.() ? b : null;
	}

	/** A PageEditor under the title joins; the returned function leaves. Its `PageTitle` answers only while it's the body. */
	join(body: TitleBody): { title: PageTitle; leave: () => void } {
		this.bodies.push(body);
		const title: PageTitle = {
			has: () => !!this.field?.isConnected && this.body === body,
			focus: (x) => this.focusTitle(x),
		};
		return { title, leave: () => (this.bodies = this.bodies.filter((b) => b !== body)) };
	}

	/** The caret into the title: on its last line nearest `x`, or at its end. */
	focusTitle(x?: number): void {
		const field = this.field;
		if (!field) return;
		const at = x == null || !field.value ? field.value.length : offsetOnLastLine(field, x);
		field.focus({ preventScroll: true });
		field.setSelectionRange(at, at);
		field.scrollIntoView({ block: 'nearest' });
	}

	/** The title's keys. Run after the host's own (a host that handled one calls preventDefault). */
	keydown(e: KeyboardEvent): void {
		const field = e.currentTarget as HTMLTextAreaElement;
		if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
		const body = this.body;
		if (e.key === 'Enter') {
			// A title is one line: Enter never adds a line break to it.
			e.preventDefault();
			if (!body) return;
			let rest = '';
			// The text after the caret moves down into the new paragraph (a selection goes, as typing would take it).
			if (!field.readOnly && !body.locked?.() && field.selectionStart < field.value.length) {
				rest = field.value.slice(field.selectionEnd);
				field.setRangeText('', field.selectionStart, field.value.length, 'end');
				changed(field);
			}
			body.enter(rest.trim());
		} else if (e.key === 'Tab' && !e.shiftKey && body) {
			e.preventDefault();
			body.start();
		} else if (e.key === 'ArrowDown' && !e.shiftKey && body && field.selectionStart === field.selectionEnd && onLastLine(field, field.selectionStart)) {
			e.preventDefault();
			body.down(caretPoint(field, field.selectionStart).left);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			field.blur();
		}
	}

	/** A paste of several lines into the title comes in as one line, the lines joined by spaces. */
	paste(e: ClipboardEvent): void {
		const field = e.currentTarget as HTMLTextAreaElement;
		const text = e.clipboardData?.getData('text/plain') ?? '';
		if (field.readOnly || !/[\r\n]/.test(text)) return;
		e.preventDefault();
		const line = text.split(/\s*[\r\n]+\s*/).filter(Boolean).join(' ');
		field.setRangeText(line, field.selectionStart, field.selectionEnd, 'end');
		changed(field, 'insertFromPaste');
	}
}

/** Tells the host (its `bind:value` and `oninput`) the field's text changed under it. */
function changed(field: HTMLTextAreaElement, inputType = 'deleteContentForward') {
	field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }));
}

const KEY = Symbol('title-flow');

/** The page shell: the flow between its title and the PageEditor under it. */
export function setTitleFlow(flow: TitleFlow): TitleFlow {
	return setContext(KEY, flow);
}

/** A PageEditor: the title above it, if it sits in a page shell. */
export function getTitleFlow(): TitleFlow | undefined {
	return getContext<TitleFlow | undefined>(KEY);
}
