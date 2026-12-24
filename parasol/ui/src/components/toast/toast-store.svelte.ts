/**
 * The kit Toast's store: a list of toasts, each with a dismiss timer that pauses while the stack
 * is hovered or focused (or the page is hidden). One `Toaster` per stack; `<Toaster toaster={…}>`
 * renders it. See `docs/shadcn.md` and the Toast story.
 *
 *   const toasts = createToaster()
 *   toasts.success('Saved to Notion')
 *   toasts.show({ status: 'success', title: 'Flow archived', action: { label: 'Undo', onClick: restore } })
 *   toasts.promise(save(), { loading: 'Saving…', success: 'Saved', error: (e) => ({ title: 'Couldn't save', description: … }) })
 */
import { ToastTimer, realClock, type ToastClock } from './toast-timer'
import { DelayedBusy } from '../../delayed-busy.svelte'

export type ToastStatus = 'success' | 'error' | 'warning' | 'info' | 'loading'

export type ToastAction = {
	label: string
	onClick: () => void
	/** Keep the toast open after the click (Retry that turns the toast into a loading one). */
	keepOpen?: boolean
	/** It undoes what the toast reports: ⌘Z (Ctrl+Z) runs it while it's the newest such toast,
	 *  on a <Toaster undoKey>, and the button shows the key. */
	undo?: boolean
	/** It redoes what was just undone: ⇧⌘Z (Ctrl+Shift+Z) runs it while it's the newest such toast,
	 *  on a <Toaster undoKey>, and the button shows the key, as Undo's does. */
	redo?: boolean
}

/** Words in the description that open a page: "Your capture is saved in Drafts." with Drafts a link. */
export type ToastLink = {
	/** The words to link: their first match in the description, else added after it. */
	text: string
	/** In-app navigation (a route); the toast closes after it. */
	onClick?: () => void
	/** Or a real URL, opened in a new tab. */
	href?: string
}

export type ToastInput = {
	/** Pass an id to update a toast in place (or to show one only once). */
	id?: string
	status?: ToastStatus
	title: string
	description?: string
	/** Key caps after the title, one per key (['⌘', 'B']): a shortcut tip. */
	keys?: string[]
	link?: ToastLink
	/** One button, e.g. Undo or Retry. */
	action?: ToastAction
	/** More buttons after `action` (a notice's Agree and Disagree). They run from the keyboard like any button. */
	actions?: ToastAction[]
	/** ms before it closes itself; `Infinity` stays until closed. Defaults per status. */
	duration?: number
	/** Show the close button. Default true. */
	dismissible?: boolean
	/** A thin bar that drains with the timer. Default: on when there's an action (Undo). */
	countdown?: boolean
	onDismiss?: () => void
}

export type ToastItem = Omit<ToastInput, 'id' | 'status' | 'duration'> & {
	id: string
	status: ToastStatus
	duration: number
	/** Closing: playing its exit, then removed. */
	leaving: boolean
	/** Its action was run, so it didn't close with its Undo unused. */
	acted?: boolean
	/** Bumps on every in-place change, so the icon and text re-run their entrance. */
	version: number
}

export const DEFAULT_DURATION: Record<ToastStatus, number> = {
	success: 4000,
	info: 4000,
	warning: 6000,
	error: 8000,
	loading: Infinity,
}

/** A toast with an action stays long enough to reach it (design rule 19). */
export const ACTION_MIN_DURATION = 8000

/** Exit time before a closed toast leaves the list; matches the exit transition. */
export const EXIT_MS = 200

type Message<T> = string | ToastInput | ((value: T) => string | ToastInput)

export type ToasterOptions = {
	clock?: ToastClock
	/** Most toasts kept (the oldest beyond this are dropped). Default 8. */
	limit?: number
	exitMs?: number
}

let nextId = 0

export class Toaster {
	toasts = $state<ToastItem[]>([])
	/** True while any reason holds the timers (hover, focus, hidden page). */
	paused = $state(false)

	#timers = new Map<string, ToastTimer>()
	/** Pending removals of toasts playing their exit, by id. */
	#exits = new Map<string, unknown>()
	#pauses = new Set<string>()
	#clock: ToastClock
	#limit: number
	#exitMs: number

	constructor(options: ToasterOptions = {}) {
		this.#clock = options.clock ?? realClock
		this.#limit = options.limit ?? 8
		this.#exitMs = options.exitMs ?? EXIT_MS
	}

	/** Toasts still showing (not playing their exit). */
	get active() {
		return this.toasts.filter((t) => !t.leaving)
	}

	show(input: ToastInput): string {
		const existing = input.id ? this.toasts.find((t) => t.id === input.id && !t.leaving) : undefined
		if (existing) {
			this.update(existing.id, input)
			return existing.id
		}
		const id = input.id ?? `toast-${++nextId}`
		// Ids stay unique in the list: a copy still playing its exit leaves now.
		if (this.#exits.has(id)) this.remove(id)
		const status = input.status ?? 'info'
		const item: ToastItem = { ...input, id, status, duration: durationOf(input, status), leaving: false, version: 0 }
		this.toasts = [item, ...this.toasts]
		const timer = new ToastTimer(item.duration, () => this.dismiss(id), this.#clock)
		this.#timers.set(id, timer)
		if (!this.paused) timer.resume()
		this.#trim()
		return id
	}

	success = (title: string, rest: Omit<ToastInput, 'title' | 'status'> = {}) => this.show({ ...rest, title, status: 'success' })
	error = (title: string, rest: Omit<ToastInput, 'title' | 'status'> = {}) => this.show({ ...rest, title, status: 'error' })
	warning = (title: string, rest: Omit<ToastInput, 'title' | 'status'> = {}) => this.show({ ...rest, title, status: 'warning' })
	info = (title: string, rest: Omit<ToastInput, 'title' | 'status'> = {}) => this.show({ ...rest, title, status: 'info' })
	loading = (title: string, rest: Omit<ToastInput, 'title' | 'status'> = {}) => this.show({ ...rest, title, status: 'loading' })

	/** Changes a toast in place. A new status or duration starts its timer over. */
	update(id: string, patch: Partial<ToastInput>) {
		const item = this.toasts.find((t) => t.id === id)
		if (!item || item.leaving) return
		const status = patch.status ?? item.status
		const statusChanged = status !== item.status
		// Undefined keeps a value, except for the parts a toast can lose: `action: undefined` clears
		// Retry once the save has worked.
		const clearable = new Set(['description', 'action', 'actions', 'link'])
		const given = Object.fromEntries(Object.entries(patch).filter(([k, v]) => v !== undefined || clearable.has(k)))
		Object.assign(item, given, { id, status, version: item.version + 1 })
		if (statusChanged || patch.duration !== undefined || patch.action !== undefined) {
			// Drop the old status's default, keep an explicit one.
			item.duration = durationOf({ ...patch, action: item.action }, status)
		}
		this.#timers.get(id)?.reset(item.duration, !this.paused)
	}

	/** Runs a toast's action, then closes it unless the action keeps it open. */
	act(id: string, index = 0) {
		const item = this.toasts.find((t) => t.id === id)
		const action = index === 0 ? item?.action : item?.actions?.[index - 1]
		if (!item || !action || item.leaving) return
		action.onClick()
		item.acted = true
		if (!action.keepOpen) this.dismiss(id)
	}

	/** Starts its exit; the toast leaves the list once the exit has played. */
	dismiss(id: string) {
		const item = this.toasts.find((t) => t.id === id)
		if (!item || item.leaving) return
		item.leaving = true
		this.#timers.get(id)?.stop()
		this.#timers.delete(id)
		item.onDismiss?.()
		this.#exits.set(id, this.#clock.setTimeout(() => this.remove(id), this.#exitMs))
	}

	remove(id: string) {
		this.#timers.get(id)?.stop()
		this.#timers.delete(id)
		if (this.#exits.has(id)) this.#clock.clearTimeout(this.#exits.get(id))
		this.#exits.delete(id)
		this.toasts = this.toasts.filter((t) => t.id !== id)
	}

	clear() {
		for (const t of this.active) this.dismiss(t.id)
	}

	/**
	 * A loading toast that turns into its result in place. Returns the promise. The loading
	 * toast keeps the spinner timing rules (DelayedBusy): it appears only once the wait has
	 * lasted 300ms, and once shown it stays at least 500ms before its result replaces it. A quick
	 * promise shows only its result.
	 */
	promise<T>(promise: Promise<T>, messages: { loading: string | ToastInput; success: Message<T>; error: Message<unknown> }) {
		const loading = asInput(messages.loading)
		let id: string | undefined = loading.id
		const busy = new DelayedBusy(
			(shown) => {
				if (shown) id = this.show({ ...loading, status: 'loading', duration: Infinity })
			},
			{ clock: this.#clock },
		)
		busy.set(true)
		const settle = (result: ToastInput, status: ToastStatus) =>
			busy.settle(() => {
				const patch: ToastInput = { duration: undefined, ...result, status }
				// Shown (or closed while loading, or never shown): update it in place, else show the result.
				if (id && this.toasts.some((t) => t.id === id)) this.update(id, patch)
				else this.show({ ...patch, id: result.id ?? loading.id })
			})
		promise.then(
			(value) => settle(resolve(messages.success, value), 'success'),
			(error) => settle(resolve(messages.error, error), 'error'),
		)
		return promise
	}

	/** Holds every timer for `reason` (hover, focus, hidden) until `resume(reason)`. */
	pause(reason: string) {
		this.#pauses.add(reason)
		if (this.paused) return
		this.paused = true
		for (const timer of this.#timers.values()) timer.pause()
	}

	resume(reason: string) {
		this.#pauses.delete(reason)
		if (!this.paused || this.#pauses.size) return
		this.paused = false
		for (const timer of this.#timers.values()) timer.resume()
	}

	/** Time used so far by a toast's timer, in ms (the countdown bar starts from here). */
	elapsed(id: string) {
		return this.#timers.get(id)?.elapsed ?? 0
	}

	remaining(id: string) {
		return this.#timers.get(id)?.remaining ?? 0
	}

	#trim() {
		const active = this.active
		for (const t of active.slice(this.#limit)) this.remove(t.id)
	}
}

export function createToaster(options?: ToasterOptions) {
	return new Toaster(options)
}

function durationOf(input: Partial<ToastInput>, status: ToastStatus) {
	if (input.duration !== undefined) return input.duration
	const base = DEFAULT_DURATION[status]
	return input.action && Number.isFinite(base) ? Math.max(base, ACTION_MIN_DURATION) : base
}

function asInput(message: string | ToastInput): ToastInput {
	return typeof message === 'string' ? { title: message } : message
}

function resolve<T>(message: Message<T>, value: T): ToastInput {
	return asInput(typeof message === 'function' ? message(value) : message)
}
