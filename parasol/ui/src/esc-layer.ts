/**
 * Esc closes the top layer only: an open menu,
 * popover or dialog takes the Esc, and nothing under it moves. Bits UI already keeps its own
 * layers in order (a menu in a dialog closes, the dialog stays); this is for a screen's own Esc
 * (a sidebar parasol-out, a floating pane, going back), which hears the key after the menu has
 * already closed itself, so by then the DOM can't be asked any more.
 *
 * `watchEscLayers(window)` (once) notes, in the capture phase, which layers were open when each
 * Esc went down; the screen's handler asks `escClosedLayer(event, scope)`, true when that Esc
 * belonged to a layer that isn't the one `scope` sits in.
 *
 *   onMount(() => watchEscLayers(window))
 *   function key(e) { if (e.key === 'Escape' && !escClosedLayer(e, el)) close() }
 *
 * Only the DOM: a layer is a kit menu, Select or combobox list, a popover, or a dialog.
 */

/** What takes an Esc before the screen behind it: menus, lists, popovers and dialogs. */
export const ESC_LAYER =
	"[data-parasol-menu][data-state='open'], [data-parasol-context-menu][data-state='open'], [role='menu'], [role='dialog'], [role='alertdialog'], [data-slot='popover-content'], [data-slot='select-content']"

/** The layers open in `doc` that take Esc before `scope` (a layer that holds `scope` doesn't count). */
function layersOver(doc: Document, scope?: Element | null): Element[] {
	return [...doc.querySelectorAll(ESC_LAYER)].filter((el) => !scope || !el.contains(scope))
}

/** Something on screen takes Esc before `scope` (the element whose own Esc this is). */
export function escLayerOpen(scope?: Element | null, doc: Document | undefined = globalThis.document): boolean {
	return !!doc && layersOver(doc, scope).length > 0
}

/** The layers open when each Esc went down (noted in the capture phase). */
const noted = new WeakMap<Event, Element[]>()
const watched = new WeakSet<Window>()

/** Capture phase: remembers which layers were open when this Esc went down. */
export function noteEscLayer(event: KeyboardEvent, doc: Document | undefined = globalThis.document): void {
	if (event.key !== 'Escape' || !doc || noted.has(event)) return
	noted.set(event, layersOver(doc))
}

/** Starts noting every Esc in `win` (once per window); returns nothing to undo (it's one listener). */
export function watchEscLayers(win: Window | undefined = globalThis.window): void {
	if (!win || watched.has(win)) return
	watched.add(win)
	win.addEventListener('keydown', (event) => noteEscLayer(event, win.document), true)
}

/**
 * This Esc was a layer's: one that doesn't hold `scope` was open when it went down. Without a
 * noted entry (no watcher yet), asks the DOM as it is now.
 */
export function escClosedLayer(event: KeyboardEvent, scope?: Element | null): boolean {
	const layers = noted.get(event)
	if (!layers) return escLayerOpen(scope)
	return layers.some((el) => !scope || !el.contains(scope))
}
