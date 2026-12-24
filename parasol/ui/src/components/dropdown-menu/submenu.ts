import { getContext, setContext } from 'svelte'

/**
 * The app's submenu pattern (rule 15): a
 * submenu opens on hover (after Bits UI's short delay), click, → or Enter. Resting on another
 * row of the menu it came from closes it (after SUBMENU_GRACE_MS, so the pointer may cross other
 * rows on its way into the submenu), or swaps it for that row's submenu, at once and with no fade. Leaving the menus for the
 * page never closes it. A click outside every menu closes them all and does nothing else (the
 * scrim under the menus takes it); a click on another row of the menu closes the submenu and
 * runs that row. Escape closes the submenu first, then the menu; ← closes it too.
 *
 * Bits UI closes a submenu on its own when the pointer leaves the row (its submenu intent) or
 * when focus moves to another row. The kit Sub owns the open state and turns down the closes it
 * isn't given leave for: the SubTrigger closes it itself after the grace on another row, and the SubContent for a key in the submenu or a click outside it.
 */

/** The kit Root, for a click outside every menu. */
export interface MenuRootHandle {
	readonly open: boolean
	close(): void
	/**
	 * Tab or ⇧Tab in the menu or a submenu: close it all, and focus moves on from the trigger as
	 * Tab would (rule: a menu doesn't trap Tab), instead of back to it. The Content reads `tabbed`.
	 */
	tab(back: boolean): void
	tabbed: { back: boolean } | null
}

const ROOT_KEY = Symbol('parasol-menu-root')
const SUB_KEY = Symbol('parasol-menu-sub')

export function setMenuRoot(handle: MenuRootHandle): MenuRootHandle {
	return setContext(ROOT_KEY, handle)
}

export function getMenuRoot(): MenuRootHandle | undefined {
	return getContext<MenuRootHandle | undefined>(ROOT_KEY)
}

let openings = 0

/** Each kit submenu row's control, so another row's rest timer can open it (sub-trigger). */
const rows = new WeakMap<Element, SubmenuControl>()

export function registerSubmenuRow(row: Element, control: SubmenuControl): () => void {
	rows.set(row, control)
	return () => {
		if (rows.get(row) === control) rows.delete(row)
	}
}

export function submenuOfRow(row: Element): SubmenuControl | undefined {
	return rows.get(row)
}

export class SubmenuControl {
	#read: () => boolean
	#write: (open: boolean) => void
	#permitted = false
	readonly root: MenuRootHandle | undefined
	/** The submenu's row, for focus after a close (the kit SubTrigger sets it). */
	trigger: HTMLElement | null = null
	/** The open submenu's panel (the kit SubContent sets it). */
	content: HTMLElement | null = null

	constructor(read: () => boolean, write: (open: boolean) => void, root?: MenuRootHandle) {
		this.#read = read
		this.#write = write
		this.root = root
	}

	get open() {
		return this.#read()
	}

	/**
	 * When it last opened, in the order submenus open: a submenu only closes another that opened
	 * before it, so a sibling's late notice can't close the one that just took over.
	 */
	openedAt = 0

	/** Bits UI asks to open or close. A close goes through only when permitted. */
	request(open: boolean) {
		if (!open && this.#read() && !this.#permitted) return
		if (open && !this.#read()) this.openedAt = ++openings
		this.#write(open)
	}

	/** Let Bits UI's next close through (a key in the submenu, an outside click). */
	permit() {
		this.#permitted = true
		queueMicrotask(() => (this.#permitted = false))
	}

	close({ focusTrigger = false } = {}) {
		if (this.#read()) this.#write(false)
		if (focusTrigger) this.trigger?.focus({ preventScroll: true })
	}

	/**
	 * Another submenu of the same menu opened: this one goes at once, with no exit fade, so only
	 * one flyout is ever on screen (never two submenus showing at a time).
	 */
	replace(by?: SubmenuControl) {
		if (!this.#read()) return
		if (by && by.openedAt < this.openedAt) return
		// Menus move on transitions (motion.css), so no transition is what skips the fade.
		if (this.content) this.content.style.transition = 'none'
		this.#write(false)
	}
}

/** Sent on a menu when one of its submenus opens; the menu's other submenus close at once. */
export const SUBMENU_OPENED_EVENT = 'parasol-submenu-opened'


export function setSubmenu(control: SubmenuControl) {
	setContext(SUB_KEY, control)
}

export function getSubmenu(): SubmenuControl | undefined {
	return getContext<SubmenuControl | undefined>(SUB_KEY)
}

/**
 * How long the pointer rests on another row of the menu before the open submenu closes (and that
 * row's own submenu opens). Short, as in macOS: a pointer on its way into the submenu keeps
 * moving, so only a stop counts. Leaving the row straight for another one doesn't wait at all
 * (Bits UI's pointer-intent area ends and the next row's submenu opens on its own).
 */
export const SUBMENU_GRACE_MS = 100

/** An open kit submenu (Escape closes it before its menu). */
export const OPEN_SUBMENU_SELECTOR = "[data-slot='dropdown-menu-sub-content'][data-state='open']"

/** Marks the scrim under an open submenu. */
export const SUBMENU_SCRIM_ATTR = 'data-parasol-submenu-scrim'

/** The point is on an open menu (the one a submenu came from, or another), not the scrim. */
export function pointOnMenu(scrim: Element, x: number, y: number): boolean {
	return scrim.ownerDocument
		.elementsFromPoint(x, y)
		.some((el) => el !== scrim && !!el.closest("[data-parasol-menu][data-state='open']"))
}

type Box = { left: number; right: number }

/**
 * Where a submenu opens: beside its row when it
 * fits on either side of it, else down from its row, over the menu, end-aligned (a narrow window,
 * a phone). `width` is the submenu's own width; `pad` the room kept from the window's edges. `start`
 * is where the room begins (the left of a shell's box; the window's left by default).
 */
export function submenuPlacement(row: Box, width: number, viewportWidth: number, pad = 8, start = 0): 'beside' | 'below' {
	const right = viewportWidth - row.right - pad
	const left = row.left - start - pad
	return width <= right || width <= left ? 'beside' : 'below'
}
