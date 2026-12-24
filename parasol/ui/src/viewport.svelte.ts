/**
 * The window's size class, kept up to date (`@parasolui/ui/viewport`). The breakpoints are
 * @parasolui/tokens' (`@parasolui/tokens/viewport`), so "phone" means the same width in every app:
 *
 *   phone    one pane at a time (MasterDetail stacks), the sidebar is a drawer (SidebarDrawer)
 *   compact  side by side, the sidebar starts as a rail
 *   wide     side by side, the sidebar starts open
 *
 * A size class sets where a layout *starts*. Once the user opens or closes the sidebar, that choice
 * wins until the size class changes:
 *
 *   let mode = $state<SidebarMode>(viewport.compact ? 'rail' : 'open')
 *   $effect(() => { mode = viewport.size === 'compact' ? 'rail' : 'open' })
 */
import { below, BREAKPOINTS, type SizeClass } from '@parasolui/tokens/viewport'

export { BREAKPOINTS, type SizeClass }

/** The query, or none where there is no window (a server render, a Node test): then it's wide. */
const query = (q: string) => (typeof matchMedia === 'function' ? matchMedia(q) : null)

class Viewport {
	#phone = query(below(BREAKPOINTS.phone))
	#compact = query(below(BREAKPOINTS.compact))
	/** Narrower than the phone breakpoint. */
	phone = $state(this.#phone?.matches ?? false)
	/** Narrower than the compact breakpoint (true on a phone too). */
	compact = $state(this.#compact?.matches ?? false)

	constructor() {
		this.#phone?.addEventListener('change', (e) => (this.phone = e.matches))
		this.#compact?.addEventListener('change', (e) => (this.compact = e.matches))
	}

	get size(): SizeClass {
		return this.phone ? 'phone' : this.compact ? 'compact' : 'wide'
	}
}

export const viewport = new Viewport()
