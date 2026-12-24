import type { Attachment } from 'svelte/attachments'
import { anchorOf } from './kitRoom'

type Side = 'top' | 'right' | 'bottom' | 'left'

/** Whether a popup `width` wide has room beside its anchor, on `side` or the side across from it. */
export function roomBeside(anchor: { left: number; right: number }, width: number, room: { left: number; right: number }, padding = 8) {
	return anchor.left - room.left - padding >= width || room.right - anchor.right - padding >= width
}

/**
 * A popup that opens to the side of its trigger (`side="right"`, a sidebar row's flyout or
 * theme menu) and has room on neither side, as on a phone, opens below it instead. Floating UI's
 * flip only tries the side across, so on a narrow window the popup otherwise runs off the edge.
 * Pass `side` to the content as `fit.side` and attach `fit.measure` to it.
 */
export function sideFit(want: () => Side | undefined, boundary: () => Element | undefined = () => undefined) {
	let below = $state(false)
	const measure: Attachment<HTMLElement> = (node) => {
		const s = want()
		if (s !== 'left' && s !== 'right') return
		const anchor = anchorOf(node)
		if (!anchor) return
		const view = node.ownerDocument.documentElement
		const b = boundary()?.getBoundingClientRect()
		const room = { left: Math.max(0, b?.left ?? 0), right: Math.min(view.clientWidth, b?.right ?? Infinity) }
		below = !roomBeside(anchor.getBoundingClientRect(), node.offsetWidth, room)
		return () => (below = false)
	}
	return {
		get side(): Side | undefined {
			const s = want()
			return below && (s === 'left' || s === 'right') ? 'bottom' : s
		},
		measure,
	}
}
