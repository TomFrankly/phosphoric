/**
 * One-time tips: every tip the app shows
 * once is declared here with where it shows, and its state (seen, or for a tip about many things,
 * which ones) is kept in one place, so a list of every tip (TipList) can show any of them again.
 *
 *   export const tips = new Tips('app:tips', { toaster: toasts }).register(PALETTE_KEY_TIP)
 *   <CommandPalette {actions} {tips} />
 *
 * Kept in this browser (`persisted`) unless the app passes its own `store` (an account setting).
 */
import { persisted } from './persisted.svelte'
import type { ToastInput } from './components/toast/toast-store.svelte'

export type TipInfo = {
	id: string
	/** What it's called in the list of tips. */
	name: string
	/** Where and when it shows. */
	where: string
}

/** A tip's state: `seen` (all of it once), or for a tip about many things, the ones already shown. */
export type TipRecord = { seen?: boolean; items?: string[] }
export type TipStore = { current: Record<string, TipRecord> }

/** The palette's: after a command with a shortcut is run from the palette, its keys show once. */
export const PALETTE_KEY_TIP: TipInfo = {
	id: 'palette-keys',
	name: 'Shortcut tips in the command palette',
	where: 'After you run a command from the palette that has a shortcut: a toast with its keys, once per command.',
}

export type TipsOptions = {
	/** Shows a tip (the app's toaster: `createToaster()`). Without it, `show` only records. */
	toaster?: { show(toast: ToastInput): unknown }
	/** Where the state is kept, in place of this browser's storage. */
	store?: TipStore
}

export class Tips {
	private readonly infos = $state<TipInfo[]>([])
	private readonly store: TipStore
	private readonly toaster?: TipsOptions['toaster']

	constructor(storageKey: string, options: TipsOptions = {}) {
		this.store = options.store ?? persisted<Record<string, TipRecord>>(storageKey, {}, { store: 'changes', sync: true })
		this.toaster = options.toaster
	}

	/** Declares tips, for the list of every tip. Declaring one twice is fine. */
	register(...tips: TipInfo[]) {
		for (const t of tips) if (!this.infos.some((i) => i.id === t.id)) this.infos.push(t)
		return this
	}

	/** Every declared tip, in the order declared. */
	list(): TipInfo[] {
		return this.infos
	}

	/**
	 * Whether a tip will still show: its switch in TipList. A tip about many things (the palette's,
	 * one per command) stays on after showing for some of them, until it is turned off; a tip
	 * about one thing is off once it has shown.
	 */
	on(id: string): boolean {
		return !this.store.current[id]?.seen
	}

	/** Whether a tip (or one item of it: an action's key tip) has shown. */
	seen(id: string, item?: string): boolean {
		const r = this.store.current[id]
		if (!r) return false
		return item === undefined ? !!r.seen || !!r.items?.length : !!r.seen || !!r.items?.includes(item)
	}

	/** Records a tip (or one item of it) as shown. */
	see(id: string, item?: string) {
		const r = this.store.current[id] ?? {}
		if (item === undefined) this.store.current[id] = { ...r, seen: true }
		else if (!r.items?.includes(item)) this.store.current[id] = { ...r, items: [...(r.items ?? []), item] }
	}

	/** Shows the tip again next time (all its items too). */
	reset(id: string) {
		delete this.store.current[id]
	}

	resetAll() {
		for (const id of Object.keys(this.store.current)) delete this.store.current[id]
	}

	/** How many of a tip's items have shown. */
	count(id: string): number {
		const r = this.store.current[id]
		return r?.items?.length ?? (r?.seen ? 1 : 0)
	}

	/** Shows a tip once (per item): true when it showed now. */
	show(id: string, toast: ToastInput, item?: string): boolean {
		if (this.seen(id, item)) return false
		this.see(id, item)
		this.toaster?.show({ status: 'info', ...toast })
		return true
	}
}
