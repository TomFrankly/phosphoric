import { getContext, setContext } from 'svelte'

/**
 * Where shadcn/Bits UI floating content (popover, select, dropdown menu, tooltip,
 * dialog) is portaled to. Every `*-portal.svelte` in `ui/` calls
 * {@link parasolPortalTo} for its `to` prop, so callers never pass one.
 *
 * Order:
 * 1. a `to` the caller passed (`portalProps={{ to }}`),
 * 2. the nearest {@link setShadcnPortalTarget} (the UI Lab sets one per canvas,
 *    so a popover opened from the dark column keeps the dark tokens),
 * 3. the popup's floating layer (`[data-parasol-floating-layer]` in Overlays.svelte),
 *    where the app's own tooltips and context menus live: it is in the extension's
 *    own document (the popup iframe, never the host page), outside the scaled
 *    card, and lifted above the Dev Tools window when one is open,
 * 4. Bits UI's default, `body` (options page, quick page, tests).
 */

type PortalTarget = Element | string | null | undefined
type PortalTargetSource = PortalTarget | (() => PortalTarget)

const KEY = Symbol('parasol-shadcn-portal-target')

/** Portal shadcn content opened below this component into `target`. Call during init. */
export function setShadcnPortalTarget(target: PortalTargetSource) {
	setContext(KEY, target)
}

/** The floating layer the app's own menus use, when this document has one. */
export function floatingLayer(doc: Document | undefined = globalThis.document): HTMLElement | null {
	return doc?.querySelector<HTMLElement>('[data-parasol-floating-layer]') ?? null
}

/**
 * Resolves a portal's `to`. Call during component init (it reads context); the
 * returned getter is evaluated when the portal renders.
 */
export function parasolPortalTo(getProp: () => PortalTarget): () => Element | string | undefined {
	const fromContext = getContext<PortalTargetSource>(KEY)
	return () => {
		const prop = getProp()
		if (prop) return prop
		const scoped = typeof fromContext === 'function' ? fromContext() : fromContext
		if (scoped) return scoped
		return floatingLayer() ?? undefined
	}
}

const BOUNDARY = Symbol('parasol-popup-boundary')

/**
 * Keep floating content opened below this component inside `element`: it flips and shifts
 * against that element's box (and the window) instead of the window alone. DesktopShell sets
 * its own element, so a shell that sits partway down a page, or inside a clipped frame, keeps
 * its tooltips and menus inside it. Call during init.
 */
export function setPopupBoundary(element: () => Element | null | undefined) {
	setContext(BOUNDARY, element)
}

/**
 * The boundary set above this component, as a getter for a content's `collisionBoundary`
 * (undefined, Bits UI's default, outside one). Call during component init.
 */
export function popupBoundary(): () => Element | undefined {
	const fromContext = getContext<(() => Element | null | undefined) | undefined>(BOUNDARY)
	return () => fromContext?.() ?? undefined
}
