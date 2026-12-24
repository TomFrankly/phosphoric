/**
 * Undo that says what it undid (flourish 114): an app-wide stack of the things people did, each
 * with its name, so ⌘Z works on actions and not only on text, and the toast reads "Undid: Archived
 * 3 links" with Redo. HistoryPanel (desktop) lists it and jumps back to any point.
 *
 *   export const history = new CommandStack({ toaster })
 *   history.run({ label: 'Archived 3 links', do: () => archive(ids), undo: () => unarchive(ids) })
 *   actions.register(...history.actions())   // edit.undo ⌘Z and edit.redo ⇧⌘Z, named for what they'll do
 *
 * - `run` does it and puts it on the stack; `push` records something already done. Either clears
 *   what could be redone.
 * - `undo` / `redo` step one, `jumpTo(n)` undoes everything after entry n (or redoes up to it).
 * - A step that fails (it throws, or the promise it returns rejects) stays where it was, so it can be
 *   tried again, and the toast says so: "Couldn’t undo: Archived 3 links · Retry". Return the promise
 *   of an undo that asks a server, or a failure can't be known.
 * - With a `toaster`, each step shows one toast, updated in place: "Archived 3 links · Undo", then
 *   "Undid: Archived 3 links · Redo". Its buttons carry `undo` / `redo`, so a `<Toaster undoKey>`
 *   shows their keys.
 * - It is one of the undo router's surfaces (undo-router.ts): in an app that installs the router,
 *   ⌘Z goes to whichever was used last, this stack, a data view or an editor, and one press never
 *   undoes twice. `actions()` and a Toaster's `undoKey` can both be on: each leaves a ⌘Z that was
 *   already handled alone, and the actions leave ⌘Z to a focused text field, as rule 23 asks.
 *   `dispose()` takes it off the router (a stack made per document).
 * Reactive (Svelte runes); unit tested in command-stack.test.ts.
 */
import type { Action } from './actions'
import type { ToastInput } from './components/toast/toast-store.svelte'
import { registerUndo, type UndoRegistration } from './undo-router'

export type Command = {
	/** What was done, in the past tense: "Archived 3 links". */
	label: string
	/** Does it (`run` calls it; `redo` calls it again unless there's a `redo`). */
	do?: () => unknown
	/** Puts it back. Return its promise when it takes time: until then it isn't said to be undone. */
	undo: () => unknown
	/** Redoes it, when that isn't simply `do` again. */
	redo?: () => unknown
}

export type Done = Command & {
	/** When it was done, ms since the epoch. */
	at: number
	id: number
}

export type CommandStackOptions = {
	/** The most kept; the oldest go first. */
	limit?: number
	/** Shows a toast for each step (the kit Toaster's store). */
	toaster?: { show(input: ToastInput): string }
	/** The time now, for `at` (tests). */
	now?: () => number
	/** Label for the undo router (`false` keeps it off the router). Default "History". */
	router?: string | false
}

/** The toast's id: one toast for the stack, updated in place as you step. */
const TOAST = 'parasol-command-stack'

/** What the toast and the announcement say after a step: "Undid: Archived 3 links". */
export function stepText(step: 'did' | 'undid' | 'redid', label: string): string {
	return step === 'did' ? label : `${step === 'undid' ? 'Undid' : 'Redid'}: ${label}`
}

/** What it says when a step didn't work: "Couldn’t undo: Archived 3 links". */
export function failText(step: 'undid' | 'redid', label: string): string {
	return `Couldn’t ${step === 'undid' ? 'undo' : 'redo'}: ${label}`
}

export class CommandStack {
	/** Done, oldest first; the last is the one ⌘Z undoes. */
	past = $state.raw<Done[]>([])
	/** Undone, the next to redo last. */
	future = $state.raw<Done[]>([])
	readonly canUndo = $derived(this.past.length > 0)
	readonly canRedo = $derived(this.future.length > 0)
	private nextId = 1
	/** Bumped by `clear`, so a step still on its way doesn't put its entry back after it. */
	private cleared = 0
	private readonly limit: number
	private readonly toaster?: CommandStackOptions['toaster']
	private readonly now: () => number

	constructor(options: CommandStackOptions = {}) {
		this.limit = options.limit ?? 100
		this.toaster = options.toaster
		this.now = options.now ?? Date.now
		if (options.router !== false)
			this.reg = registerUndo({
				label: options.router ?? 'History',
				canUndo: () => this.canUndo,
				canRedo: () => this.canRedo,
				undo: () => void this.undo(),
				redo: () => void this.redo(),
			})
	}

	private readonly reg: UndoRegistration | null = null

	/** Takes the stack off the undo router. */
	dispose() {
		this.reg?.unregister()
	}

	/** Does `command` and records it. */
	run(command: Command): Done {
		command.do?.()
		return this.push(command)
	}

	/** Records something already done. */
	push(command: Command): Done {
		const done: Done = { ...command, at: this.now(), id: this.nextId++ }
		this.past = [...this.past, done].slice(-this.limit)
		this.future = []
		this.reg?.used()
		this.tell('did', done)
		return done
	}

	/** Undoes the last thing done. Returns it, or null when there is nothing to undo. */
	undo(): Done | null {
		const done = this.past.at(-1)
		if (!done) return null
		this.step('undid', done, done.undo, () => {
			this.past = this.past.slice(0, -1)
			this.future = [...this.future, done]
		})
		return done
	}

	/** Redoes the last thing undone. */
	redo(): Done | null {
		const done = this.future.at(-1)
		if (!done) return null
		this.step('redid', done, done.redo ?? done.do, () => {
			this.future = this.future.slice(0, -1)
			this.past = [...this.past, done]
		})
		return done
	}

	/**
	 * Runs a step and moves its entry. One that takes time moves at once, so another ⌘Z goes on to the
	 * entry before it, but is only said to be done when it is; if it fails, the entry goes back.
	 */
	private step(step: 'undid' | 'redid', done: Done, run: (() => unknown) | undefined, move: () => void) {
		let result: unknown
		try {
			result = run?.call(done)
		} catch (error) {
			this.failed(step, done)
			throw error
		}
		move()
		if (!result || typeof (result as PromiseLike<unknown>).then !== 'function') return this.tell(step, done)
		const { cleared } = this
		void (result as PromiseLike<unknown>).then(
			() => this.tell(step, done),
			(error: unknown) => {
				console.error(failText(step, done.label), error)
				if (this.cleared !== cleared) return
				const without = (list: Done[]) => list.filter((d) => d.id !== done.id)
				// Among what was done since, in the order it happened.
				if (step === 'undid') {
					this.future = without(this.future)
					this.past = [...without(this.past), done].sort((a, b) => a.id - b.id)
				} else {
					this.past = without(this.past)
					this.future = [...without(this.future), done].sort((a, b) => b.id - a.id)
				}
				this.failed(step, done)
			},
		)
	}

	private failed(step: 'undid' | 'redid', done: Done) {
		// Retry is for this one: something else may have been done, or undone, since.
		const again = () => {
			if (step === 'undid' && this.past.at(-1)?.id === done.id) this.undo()
			else if (step === 'redid' && this.future.at(-1)?.id === done.id) this.redo()
		}
		this.toaster?.show({ id: TOAST, status: 'error', title: failText(step, done.label), action: { label: 'Retry', onClick: again, undo: step === 'undid', redo: step === 'redid' } })
	}

	/**
	 * Goes back (or forward) to just after the entry with `id`: undoes everything done since it, in
	 * order, or redoes up to it. `null` undoes everything. Returns how many steps it took.
	 */
	jumpTo(id: number | null): number {
		let steps = 0
		if (id === null || this.past.some((d) => d.id === id)) {
			while (this.past.length && this.past.at(-1)!.id !== id) {
				this.undo()
				steps++
			}
		} else if (this.future.some((d) => d.id === id)) {
			while (this.future.length && this.past.at(-1)?.id !== id) {
				this.redo()
				steps++
			}
		}
		return steps
	}

	/** Forgets everything (a new document). */
	clear() {
		this.past = []
		this.future = []
		this.cleared++
	}

	/** Undo and Redo as registry actions, each named for what it will do now ("Undo Archived 3 links"). */
	actions(): Action[] {
		return [
			{ id: 'edit.undo', label: 'Undo', labelNow: () => (this.canUndo ? `Undo ${lower(this.past.at(-1)!.label)}` : 'Undo'), group: 'Edit', icon: 'lucide:undo-2', keys: ['Mod+Z'], enabled: () => this.canUndo, run: () => void this.undo() },
			{ id: 'edit.redo', label: 'Redo', labelNow: () => (this.canRedo ? `Redo ${lower(this.future.at(-1)!.label)}` : 'Redo'), group: 'Edit', icon: 'lucide:redo-2', keys: ['Mod+Shift+Z'], enabled: () => this.canRedo, run: () => void this.redo() },
		]
	}

	private tell(step: 'did' | 'undid' | 'redid', done: Done) {
		if (!this.toaster) return
		const back = step !== 'undid'
		this.toaster.show({
			id: TOAST,
			status: 'success',
			title: stepText(step, done.label),
			action: back ? { label: 'Undo', onClick: () => void this.undo(), undo: true } : { label: 'Redo', onClick: () => void this.redo(), redo: true },
		})
	}
}

/** "Archived 3 links" → "archived 3 links", for "Undo archived 3 links"; a name ("Notion") keeps its capital. */
function lower(label: string): string {
	return /^[A-Z][a-z]/.test(label) ? label[0]!.toLowerCase() + label.slice(1) : label
}
