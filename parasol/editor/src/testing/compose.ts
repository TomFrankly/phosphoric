/**
 * Typing through an IME in jsdom: Japanese or Chinese input, the macOS accent popup,
 * a dead key, Android's keyboard. A composition is a run of updates, each replacing the text
 * composed so far (`n`, `に`, `にh`, `にほ`), while `view.composing` is true; ProseMirror tags each
 * change with the composition's id. When it ends, ProseMirror's and the plugins' `compositionend`
 * handlers run (input rules then try the text before the caret, a tick later).
 *
 *   await compose(view, ['n', 'に', 'にh', 'にほ'])
 *
 * The real thing, with the browser's own IME events, is in apps/catalog/tests/editor-ime.spec.ts.
 */
import type { EditorView } from 'prosemirror-view';

type Input = { composing: boolean; compositionID: number; compositionEndedAt: number };
const inputOf = (view: EditorView) => (view as unknown as { input: Input }).input;

/** Starts a composition (if none is going) and applies its updates, leaving it open. */
export function composing(view: EditorView, updates: string[]) {
	const input = inputOf(view);
	if (!input.composing) {
		input.composing = true;
		composed.set(view, { from: view.state.selection.from, length: 0 });
		// A selection is replaced by the composition, as the browser does.
		if (!view.state.selection.empty) view.dispatch(view.state.tr.deleteSelection().setMeta('composition', input.compositionID));
	}
	const at = composed.get(view)!;
	for (const text of updates) {
		const to = at.from + at.length;
		const deflt = () => view.state.tr.insertText(text, at.from, to).setMeta('composition', input.compositionID);
		// ProseMirror offers each update to handleTextInput as well; input rules stand back.
		if (!view.someProp('handleTextInput', (f) => f(view, at.from, to, text, deflt))) view.dispatch(deflt());
		at.length = text.length;
	}
}

/** Ends the open composition the way the browser does, and waits for what runs after it. */
export async function endComposition(view: EditorView) {
	view.dom.dispatchEvent(new (globalThis.CompositionEvent ?? Event)('compositionend', { bubbles: true }));
	composed.delete(view);
	await new Promise((resolve) => setTimeout(resolve, 30));
	// jsdom's navigator says Apple, so ProseMirror takes it for Safari and drops the first key in the
	// 500ms after a composition (Safari sends the Enter that confirms the IME's pick as a keydown).
	// The tests press keys straight after, as if the composition had ended a while before.
	inputOf(view).compositionEndedAt = -2e8;
}

/** A whole composition: its updates, then its end. The last update is the text it leaves. */
export async function compose(view: EditorView, updates: string[]) {
	composing(view, updates);
	await endComposition(view);
}

const composed = new WeakMap<EditorView, { from: number; length: number }>();
