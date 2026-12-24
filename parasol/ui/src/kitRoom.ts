import type { Attachment } from 'svelte/attachments'
import { kitHost, type FloatingAlign, type FloatingSide } from './host'

/**
 * The element a Bits UI content element opened from. Bits UI links the two
 * with ARIA: popover and dropdown triggers point at the content with
 * `aria-controls`, tooltip triggers with `aria-describedby`. A select trigger
 * has neither, so fall back to the open kit trigger, then to the focused
 * element (Bits UI triggers keep focus while their content opens).
 */
export function anchorOf(node: HTMLElement): HTMLElement | null {
	const doc = node.ownerDocument
	const id = node.id
	if (id) {
		const esc = CSS.escape(id)
		const linked = doc.querySelector<HTMLElement>(
			`[aria-controls="${esc}"], [aria-describedby~="${esc}"]`,
		)
		if (linked) return linked
	}
	const slot = node.dataset.slot?.replace(/-content$/, '-trigger')
	if (slot) {
		const open = doc.querySelector<HTMLElement>(
			`[data-slot="${CSS.escape(slot)}"][data-state="open"], [data-slot="${CSS.escape(slot)}"][aria-expanded="true"]`,
		)
		if (open) return open
	}
	// A trigger that says it has this popup open (a custom Select trigger has no data-slot).
	// Only when it's the one: the focused element below can be some other button.
	const expanded = doc.querySelectorAll<HTMLElement>('[aria-haspopup][aria-expanded="true"]')
	if (expanded.length === 1 && !node.contains(expanded[0])) return expanded[0]
	const active = doc.activeElement
	return active instanceof HTMLElement && active !== doc.body && !node.contains(active) ?
			active
		:	null
}

/** Something with a box: an element, or a virtual anchor (a point or a rect). */
export type RoomAnchor = HTMLElement | { getBoundingClientRect(): DOMRect }

/**
 * The anchor as the host's floating room wants it (an element it can measure). A virtual anchor (the
 * `customAnchor` of a menu opened at the pointer or at a grip) is wrapped so it measures like
 * a connected element; a selector string is looked up.
 */
export function roomAnchor(
	anchor: RoomAnchor | string | null | undefined,
	node: HTMLElement,
): HTMLElement | null {
	if (!anchor) return null
	if (typeof anchor === 'string') return node.ownerDocument.querySelector<HTMLElement>(anchor)
	if (anchor instanceof HTMLElement) return anchor
	return {
		isConnected: true,
		getBoundingClientRect: () => anchor.getBoundingClientRect(),
	} as unknown as HTMLElement
}

/**
 * The host's floating room (KitHost.floatingRoom) for the shadcn content components: finds the
 * anchor itself, so a `*-content.svelte` only passes its placement. Every kit component that
 * floats (popover, select, dropdown menu, combobox, tooltip) attaches it. In a browser extension that
 * can be a popover room, so in the page popup the iframe grows to fit the
 * content instead of squeezing it. No-op without a host.
 * `anchor` overrides the trigger lookup (content placed with `customAnchor`).
 */
export function kitRoom(
	placement: () => {
		side?: FloatingSide
		align?: FloatingAlign
		sideOffset?: number
		anchor?: RoomAnchor | string | null
		shift?: boolean
	},
): Attachment<HTMLElement> {
	return (node) =>
		kitHost().floatingRoom?.(() => {
			const { anchor, ...rest } = placement()
			return { anchor: roomAnchor(anchor, node) ?? anchorOf(node), ...rest }
		})(node)
}
