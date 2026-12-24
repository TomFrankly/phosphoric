import { getContext, setContext } from 'svelte'

/**
 * The kit ContextMenu's shared state (one Root, any number of Triggers and Grips): where the menu
 * hangs, what it was opened for, and where focus goes back when it closes.
 *
 * A right-click opens it at the pointer; a long press does the same on touch; ⇧F10 or the
 * ContextMenu key opens it under the focused element; a Grip (the block's ⠿ or a row's ⋯) opens
 * it under itself. The menu is the kit DropdownMenu's (same rows, submenus, keys and look), so
 * everything a DropdownMenu can hold works in it.
 */

/** Something the menu hangs from: a point (a right-click) or an element (a grip). */
export type ContextMenuAnchor = { getBoundingClientRect(): DOMRect }

export type ContextMenuOpen = {
	/** Where it hangs: a point in the viewport, or an element's box. */
	at: { x: number; y: number } | HTMLElement
	/** What it was opened for (a row, a block): the Root's `value` while open. */
	value?: unknown
	/** Opened from the keyboard: the first row takes focus. */
	keyboard?: boolean
	/** Focus goes back here when the menu closes. */
	returnTo?: HTMLElement | null
	/** The control that opened it (a Grip), for aria-controls and Tab. */
	opener?: HTMLElement | null
}

const point = (x: number, y: number): ContextMenuAnchor => ({
	getBoundingClientRect: () => DOMRect.fromRect({ x, y, width: 0, height: 0 }),
})

export class ContextMenuState {
	open = $state(false)
	/** Bumped when it opens again somewhere else while open, so the list is placed afresh. */
	seq = $state(0)
	anchor = $state<ContextMenuAnchor | null>(null)
	value = $state<unknown>(undefined)
	keyboard = false
	returnTo: HTMLElement | null = null
	opener = $state<HTMLElement | null>(null)
	/** The content's id, for a Grip's aria-controls. */
	contentId = $state<string | undefined>(undefined)
	#changed: (open: boolean, value: unknown) => void

	constructor(changed: (open: boolean, value: unknown) => void) {
		this.#changed = changed
	}

	show({ at, value, keyboard = false, returnTo = null, opener = null }: ContextMenuOpen) {
		this.anchor = at instanceof HTMLElement ? at : point(at.x, at.y)
		this.value = value
		this.keyboard = keyboard
		this.returnTo = returnTo
		this.opener = opener
		if (this.open) this.seq++
		this.open = true
		this.#changed(true, value)
	}

	close() {
		if (!this.open) return
		this.open = false
		this.#changed(false, this.value)
	}
}

const KEY = Symbol('parasol-context-menu')

export function setContextMenu(state: ContextMenuState): ContextMenuState {
	return setContext(KEY, state)
}

export function getContextMenu(): ContextMenuState {
	const state = getContext<ContextMenuState | undefined>(KEY)
	if (!state) throw new Error('ContextMenu parts go inside a ContextMenu.Root')
	return state
}

/** The keyboard's way to a context menu: ⇧F10 or the ContextMenu key. */
export function isContextMenuKey(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey'>): boolean {
	if (event.key === 'ContextMenu') return true
	return event.key === 'F10' && event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey
}

// How long a touch rests before it opens the menu, and how far it may stray: the drag's, so a long
// press is the same everywhere (a card held still opens its menu; held, then moved, it drags).
export { LONG_PRESS_MS, LONG_PRESS_SLOP } from '../../drag/long-press.js'
