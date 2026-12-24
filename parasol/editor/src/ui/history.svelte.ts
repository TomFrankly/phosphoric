/**
 * The editor's own undo history as a list an app can show and jump through: one step per
 * undo event (phrase-sized typing, one step per command: extensions/history/steps.ts), each with when it
 * happened and a short summary. `depth` is how many of them are done now; the steps after it are
 * the ones Redo would do again. `goTo(n)` undoes or redoes until n are done, so jumping back and
 * forth is the editor's Mod+Z and Mod+Shift+Z, and keeps both stacks.
 *
 *   <PageEditor {doc} {onchange} onready={(h) => (editor = h)} />
 *   {#each editor?.history.steps ?? [] as step, i}<button onclick={() => editor.history.goTo(i)}>{step.summary}</button>{/each}
 */
import type { Node } from 'prosemirror-model'
import { isHistoryTransaction, undoDepth } from 'prosemirror-history'
import type { EditorState, Transaction } from 'prosemirror-state'
import { ReplaceStep } from 'prosemirror-transform'
import type { EditorView } from 'prosemirror-view'
import { atomicLabel, isJoined, redo, stepLabel, undo } from '../extensions/history'
import { changeLabel } from './announce'
import type { RevealTarget } from '../extensions/scroll'

export type HistoryStep = {
	/** When it was made (the last change merged into it). */
	at: number
	/** "Typed “a few words”", "Deleted “…”", "Formatting", … */
	summary: string
}

/**
 * What PageEditor's `onready` hands over: the editor's view, its undo history, `reveal`, which
 * scrolls to a place in the page and marks it for a moment (false when it isn't there), and
 * `flush`, which hands typing still waiting for its pause to `onchange` now (an app's
 * Publish or Preview calls it first, so the last words typed go with it).
 */
export type PageEditorHandle = { view: EditorView; history: EditorHistory; reveal: (target: RevealTarget) => boolean; flush: () => void }

const QUOTE_MAX = 40
/** A change the browser made, named as macOS's Edit menu names it ("Undo Paste"). */
const UI_EVENTS: Record<string, string> = { paste: 'Paste', cut: 'Cut', drop: 'Drag' }

export class EditorHistory {
	/** Every undo event, oldest first, done or not. Replaced, never changed in place. */
	steps = $state.raw<HistoryStep[]>([])
	/** How many of `steps` are done: `steps[depth - 1]` is the latest still in the page. */
	depth = $state(0)
	/** Typed text of the newest step, so typing merged into it reads as one quote. */
	#typed = ''
	/** The newest step's summary is a change's own name ("Turn into Heading 2"), not a command's. */
	#named = false
	#view: () => EditorView | undefined

	constructor(view: () => EditorView | undefined) {
		this.#view = view
	}

	/** Every transaction the editor applies (createEditor's `ontransaction`). */
	track(tr: Transaction, before: EditorState, after: EditorState) {
		const was = undoDepth(before)
		const now = undoDepth(after)
		if (!tr.docChanged && was === now) return
		if (isHistoryTransaction(tr)) {
			// An undo or a redo: the list stays; where we are in it moves.
			this.depth = now
			return
		}
		const described = describe(tr, before.doc)
		// A command's own label ("Bold", "Smart typing", "Move block"), when it gave one.
		// Else a block change's own name ("Move block", "Turn into Heading 1", "Check to-do").
		// Else the name of the command, paste or drop it was part of ("Indent", "Paste"; core/steps.ts).
		const named = atomicLabel(tr) ?? changeLabel(tr, before.doc) ?? undefined
		const label = named ?? stepLabel(tr) ?? UI_EVENTS[tr.getMeta('uiEvent') as string]
		const { typed, summary } = label ? { typed: '', summary: label } : described
		if (now > was) {
			// A new step: anything that could have been redone is gone.
			this.#typed = typed
			this.#named = !!named
			this.steps = [...this.steps.slice(0, was), { at: Date.now(), summary: typed ? quoted('Typed', this.#typed) : summary }]
			this.depth = now
			return
		}
		// Merged into the newest step (typing on, or a command's later changes).
		const last = this.steps[now - 1]
		if (!last || tr.getMeta('addToHistory') === false) return
		// A change joined to the step names it for what it did: a `/` pick turns 'Typed “/he”' into
		// 'Turn into Heading 2'. A command's name doesn't replace a change's own.
		if (isJoined(tr) && label && (named || !this.#named)) {
			this.#typed = ''
			this.#named = !!named
			this.steps = [...this.steps.slice(0, now - 1), { at: Date.now(), summary: label }, ...this.steps.slice(now)]
			return
		}
		this.#typed = typed && last.summary.startsWith('Typed') ? this.#typed + typed : typed
		const next = { at: Date.now(), summary: typed && last.summary.startsWith('Typed') ? quoted('Typed', this.#typed) : last.summary }
		this.steps = [...this.steps.slice(0, now - 1), next, ...this.steps.slice(now)]
	}

	/** A new document was loaded: its history starts empty. */
	reset() {
		this.steps = []
		this.depth = 0
		this.#typed = ''
		this.#named = false
	}

	/** Undoes or redoes until `depth` steps are done (0: everything undone). */
	goTo(depth: number) {
		const view = this.#view()
		if (!view) return
		const target = Math.max(0, Math.min(this.steps.length, depth))
		for (let guard = 0; guard < 1000 && undoDepth(view.state) > target; guard++) if (!undo(view.state, view.dispatch, view)) break
		for (let guard = 0; guard < 1000 && undoDepth(view.state) < target; guard++) if (!redo(view.state, view.dispatch, view)) break
		view.focus()
	}
	undo() {
		this.goTo(this.depth - 1)
	}
	redo() {
		this.goTo(this.depth + 1)
	}
}

const quoted = (verb: string, text: string) => {
	const t = text.replace(/\s+/g, ' ').trim()
	return t ? `${verb} “${t.length > QUOTE_MAX ? `…${t.slice(-QUOTE_MAX)}` : t}”` : verb
}

/** What a change did, in a few words; `typed` is the text it added when it only added text. */
function describe(tr: Transaction, before: Node): { typed: string; summary: string } {
	let added = ''
	let removed = ''
	let structural = false
	// Each step's document is the transaction's own: nothing is applied again.
	tr.steps.forEach((step, i) => {
		if (step instanceof ReplaceStep) {
			const doc = i ? tr.docs[i] : before
			removed += doc.textBetween(step.from, step.to, ' ')
			added += step.slice.content.textBetween(0, step.slice.content.size, ' ')
		} else structural = true
	})
	if (added && !removed && !structural) return { typed: added, summary: quoted('Typed', added) }
	if (removed && !added) return { typed: '', summary: quoted('Deleted', removed) }
	if (removed && added) return { typed: '', summary: quoted('Replaced with', added) }
	return { typed: '', summary: structural ? 'Formatting' : 'Edit' }
}
