import type { Attachment } from 'svelte/attachments'

/**
 * What the app hosting the kit plugs in. The kit never imports its host: an app that needs one
 * of these calls {@link setKitHost} once, before it mounts anything. Every slot is optional, and with nothing set the kit works on a plain
 * page: shortcuts follow the browser's platform, floating content opens where Floating UI puts
 * it, and dialogs fill the window.
 *
 * Slots are read when a component uses them (on mount, or inside a `$derived`), so a getter that
 * reads reactive state keeps the component up to date.
 */

export type FloatingSide = 'top' | 'right' | 'bottom' | 'left'
export type FloatingAlign = 'start' | 'center' | 'end'

/** Where a floating kit content (popover, select, dropdown menu, combobox, tooltip) opens. */
export type FloatingPlacement = {
	/** The trigger it opened from (or a virtual anchor wrapped as one), null when unknown. */
	anchor: HTMLElement | null
	side?: FloatingSide
	align?: FloatingAlign
	sideOffset?: number
	/** May slide both ways along its side. */
	shift?: boolean
}

export type KitHost = {
	/** The OS shortcuts are drawn for (`'mac'`, `'win'` …). Unset or 'unknown': the browser's platform. */
	os?: () => string | undefined
	/**
	 * Put on every floating content as it opens, e.g. to make room for it in a frame that can
	 * grow (the extension's page popup). Returns the attachment's cleanup.
	 */
	floatingRoom?: (placement: () => FloatingPlacement) => Attachment<HTMLElement>
	/** Put on a dialog's content (Dialog.Content, Sheet.Content) when `growCard` is on. */
	dialogRoom?: () => Attachment<HTMLElement>
	/** Extra classes on a dialog's layout box (the extension's popup scale box). */
	dialogLayoutClass?: string
	/** The app's animation length for `kind`; 0 means animations are off. */
	animationDuration?: (kind: 'long') => number | undefined
	/** CopyButton's "Copied" confirmation on the button. Unset: no confirmation tooltip. */
	confirmTooltip?: (element: HTMLElement, text: string) => void
	/**
	 * The copy button that shows at the right of a value on hover or focus (a page's properties in
	 * DetailFields, a table's cells in @parasolui/views). False turns it off app-wide. Unset: on.
	 */
	copyButtons?: () => boolean
}

let host: KitHost = {}

/** Plug the app into the kit. Later calls add to (and override) earlier ones. */
export function setKitHost(next: KitHost): void {
	host = { ...host, ...next }
}

/** The current host. Read it where it's used, not once at import. */
export function kitHost(): KitHost {
	return host
}

/** Forget every slot (tests). */
export function resetKitHost(): void {
	host = {}
}

/** When the app's first content has drawn, for code that loads after it (first-content.ts). */
export { HOLD_MAX_MS, holdFirstContent, whenFirstContent } from './first-content'
