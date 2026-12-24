/**
 * A layer the browser's Back closes, as a phone's back gesture does (`@parasolui/ui/back-layer`):
 * a full-screen panel, a drawer, a page over a list. While it's open it's a history entry; closing
 * it any other way takes the entry off again. Call it while the component starts:
 *
 *   backLayer({ open: () => open, close: () => (open = false) })
 *
 * The kit's own do it already: DesktopShell's pages, MasterDetail, every Dialog, Sheet and Drawer,
 * SidebarDrawer, Settings, Theme, the command bar and the lightbox.
 */
import { untrack } from 'svelte'
import { addBackLayer, goBack, historyOwned } from './back-layers'
import { sidebarLink } from './desktop/sidebar-link.svelte'
import { viewport } from './viewport.svelte'

export { goBack }

export type BackLayerOptions = {
	/** Whether it's open. */
	open: () => boolean
	/** Closes it. If it's still open after the call (it asks about unsaved work first), it keeps its entry, so do the ones under it, and the next Back calls this again. */
	close: () => void
	/** Whether it is a history entry. Default: on a phone, in a full-window app (a DesktopShell that isn't `embedded`, nor `history={false}`), which `when` is given. */
	when?: (usual: boolean) => boolean
}

export function backLayer({ open, close, when }: BackLayerOptions) {
	const shell = sidebarLink()
	const usual = () => viewport.phone && (shell ? shell.history : historyOwned())
	const on = () => (when ? when(usual()) : usual())
	// Derived, so the effect runs when it opens or closes and at no other change of what `open` reads:
	// taken off and put on again, its entry would land over a layer opened from it.
	const shown = $derived(open() && on())
	// Before the page's own effects, so a layer inside this one that opens in the same tick comes after it.
	$effect.pre(() => {
		if (!shown) return
		return untrack(() => addBackLayer({ isOpen: () => untrack(open), close }))
	})
}
