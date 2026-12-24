// The undo router: ⌘Z and ⇧⌘Z (⌘Y too) reach the last thing you changed, wherever focus is.
//
// Undo is normally scoped to what has focus: a ProseMirror editor undoes only while its text has
// the caret. Change a block's colour, pick a theme in the sidebar, and ⌘Z did nothing until you
// clicked back into the page. Notion's model instead: ⌘Z outside the page still undoes the last
// page edit. So each surface that has an undo stack (an editor, a data view, a toast's Undo, a
// setting an app opts in) registers here and says when it was used; the router sends the keys to
// the right one.
//
// Which surface gets ⌘Z (keydown on window, after everything else had its turn):
//
// 1. A key someone already handled (`defaultPrevented`) is left alone.
// 2. Focus in a text field, textarea, select or contenteditable: it is that field's own undo,
//    never routed (an editor's own keymap undoes while it has the caret).
// 3. Focus inside a registered surface's `root` (a button in a view's toolbar): that surface.
// 4. Otherwise (the body, the sidebar, a menu, a button): the most recently used surface that can
//    undo (or redo); one that can't is skipped for the next most recent.
// 5. Undo never goes back past a change that can't be undone any more (a deletion whose Undo toast
//    has closed): with focus outside every surface, ⌘Z then does nothing, rather than undo an
//    older edit out of sight. A surface that recorded the same change (a data view, whose own
//    history holds the rows deleted) still undoes it.
//
// The app opts in once, at its shell: `$effect(() => installUndoRouter())`. Without it nothing is
// routed, and each surface keeps only its own keys. A surface is anything with this shape:
//
//     const surface = registerUndo({
//       root: () => el,                      // optional: focus inside it means this surface
//       canUndo: () => stack.canUndo,
//       canRedo: () => stack.canRedo,
//       undo: ({ focus }) => stack.undo(),   // focus: may it take focus (Notion: the caret goes to the change)
//       redo: ({ focus }) => stack.redo(),
//     })
//     surface.used()        // after each change it makes (not an undo the router asked for: done for you)
//                           // it returns a function: call it if that change can't be undone any more
//     surface.unregister()  // when it goes (onDestroy)
//
// A setting can be a surface too: whether a theme change is undoable is the app's call. To make
// it one, register it with a one-step stack (the theme before) and call `used()` when it changes.
//
// Limits: it remembers the order surfaces were last used, not every step across them, so after
// edits in A, B, then A again, ⌘Z undoes A's steps before B's.
import { isMacOs } from './shortcut-keys'

export type UndoOptions = {
	/**
	 * May the surface take focus? True when focus is on the page or a plain control; false inside
	 * a menu, a listbox or a dialog, which taking focus would close or fight.
	 */
	focus: boolean
}

export type UndoSurface = {
	/** A name for tests and debugging ("Page editor", "Tasks view"). */
	label?: string
	/** Its element: with focus inside it, ⌘Z goes to this surface first. */
	root?: () => Element | null | undefined
	canUndo(): boolean
	canRedo(): boolean
	undo(options: UndoOptions): void
	redo(options: UndoOptions): void
}

export type UndoRegistration = {
	/** It just changed: it's the one ⌘Z outside any field undoes next. Call what it returns if that change can't be undone any more. */
	used(): () => void
	unregister(): void
}

/** `at`: when it was last used. `turn`: the one it was used in (see `turnNow`). */
type Entry = { surface: UndoSurface; at: number; turn: number }

const entries = new Set<Entry>()
/** Bumps on each use, so the most recent has the highest `at`. */
let clock = 0
/** The newest change that can't be undone any more: ⌘Z doesn't go back past it. */
let lost = { at: 0, turn: 0 }

let turn = 0
let turnOpen = false
/** One number for everything that happens in one go: a view that deletes rows and the toast that says so are the same change. */
function turnNow(): number {
	if (!turnOpen) {
		turn++
		turnOpen = true
		setTimeout(() => (turnOpen = false))
	}
	return turn
}
const touch = (e: Entry) => Object.assign(e, { at: ++clock, turn: turnNow() })

let installs = 0

/** Adds a surface. It counts as used only once it calls `used()`. */
export function registerUndo(surface: UndoSurface): UndoRegistration {
	const entry: Entry = { surface, at: 0, turn: 0 }
	entries.add(entry)
	return {
		used: () => {
			if (!entries.has(entry)) return () => {}
			const { at, turn } = touch(entry)
			return () => {
				if (at > lost.at) lost = { at, turn }
			}
		},
		unregister: () => {
			entries.delete(entry)
		},
	}
}

/** Is a router listening? A surface with keys of its own (a Toaster's ⌘Z) leaves them to it then. */
export const undoRouterInstalled = () => installs > 0

/** The key's undo action, or null: ⌘Z, ⇧⌘Z, ⌘Y on a Mac; Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y elsewhere. */
export function undoKeyOf(e: KeyboardEvent, mac: boolean): 'undo' | 'redo' | null {
	const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
	if (!mod || e.altKey) return null
	// e.code too: a layout where Z isn't on the Z key still undoes with the key under ⌘.
	const k = e.key.toLowerCase()
	if (k === 'z' || e.code === 'KeyZ') return e.shiftKey ? 'redo' : 'undo'
	if ((k === 'y' || e.code === 'KeyY') && !e.shiftKey) return 'redo'
	return null
}

/** Focus is in something with its own text undo. */
export function typingIn(target: EventTarget | null): boolean {
	const el = target as Element | null
	return !!el?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
}

/** Inside a menu, listbox or dialog: taking focus from there would close it or fight its trap. */
const inOverlay = (target: EventTarget | null) =>
	!!(target as Element | null)?.closest?.('[role="menu"], [role="menubar"], [role="listbox"], [role="dialog"], [role="alertdialog"]')

/**
 * The surface a key at `target` would reach, or null. `did` is the action: undo needs `canUndo`,
 * redo `canRedo`.
 */
export function surfaceFor(target: EventTarget | null, did: 'undo' | 'redo'): UndoSurface | null {
	const can = (s: UndoSurface) => (did === 'undo' ? s.canUndo() : s.canRedo())
	const node = target instanceof Node ? target : null
	// The innermost surface around focus first.
	let inner: Entry | null = null
	for (const e of entries) {
		const root = e.surface.root?.()
		if (!root || !node || !root.contains(node)) continue
		if (!inner || inner.surface.root?.()?.contains(root)) inner = e
	}
	if (inner && can(inner.surface)) return inner.surface
	const next = mostRecent(can)
	return next && !(did === 'undo' && isPast(next)) ? next.surface : null
}

const mostRecent = (can: (s: UndoSurface) => boolean) => [...entries].filter((e) => e.at > 0).sort((a, b) => b.at - a.at).find((e) => can(e.surface))
/** What it would undo came before a change that can't be undone any more. */
const isPast = (e: Entry) => e.at <= lost.at && e.turn !== lost.turn

/** ⌘Z does nothing now: all there is to undo came before a change that can't be. Another part with the key leaves it alone too. */
export function undoStops(): boolean {
	const next = mostRecent((s) => s.canUndo())
	return !!next && isPast(next)
}

/**
 * Runs an undo or redo as the key would, from focus at `target`. True when a surface took it.
 * For a menu's Undo item or a toolbar button as well as the keys.
 */
export function routeUndo(did: 'undo' | 'redo', target: EventTarget | null = globalThis.document?.activeElement ?? null): boolean {
	const surface = surfaceFor(target, did)
	if (!surface) return false
	const options = { focus: !inOverlay(target) }
	if (did === 'undo') surface.undo(options)
	else surface.redo(options)
	for (const e of entries) if (e.surface === surface) touch(e)
	return true
}

/**
 * Listens for the undo keys on `target` (the window) and routes them. Returns the uninstall. Call it
 * once at the app's shell; `mac` says ⌘ or Ctrl (the browser's platform when left out).
 */
export function installUndoRouter(target: Window | Document = window, { mac = isMacOs() }: { mac?: boolean } = {}): () => void {
	const keydown = (event: Event) => {
		const e = event as KeyboardEvent
		if (e.defaultPrevented) return
		const did = undoKeyOf(e, mac)
		if (!did || typingIn(e.target)) return
		if (routeUndo(did, e.target)) e.preventDefault()
	}
	target.addEventListener('keydown', keydown)
	installs++
	let done = false
	return () => {
		if (done) return
		done = true
		installs--
		target.removeEventListener('keydown', keydown)
	}
}

/** Forgets every surface (tests). */
export function resetUndoRouter() {
	entries.clear()
	clock = 0
	lost = { at: 0, turn: 0 }
}
