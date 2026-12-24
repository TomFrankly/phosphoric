/**
 * Where a `position: fixed` menu really lands. A fixed element is placed
 * against the viewport unless an ancestor has a transform (or a filter,
 * perspective, or paint/layout containment). Then that ancestor is its
 * frame, and `left`/`top` are layout pixels inside it.
 *
 * The popup card is such an ancestor whenever the UI scale is not 100%:
 * `.parasol-popup-scale` lays out at width / scale and is scaled back up with a
 * transform. Menus that set `top` from `coordsAtPos` (viewport pixels) then
 * open in the wrong place, over the line being typed.
 */

export interface FixedFrame {
	/** Viewport position of the frame's padding box. */
	left: number
	top: number
	/** Painted size of one layout pixel inside the frame. */
	scale: number
	/** The frame's width in its layout pixels, for a `right` inside it; absent for the viewport. */
	width?: number
	/** The frame's height in its layout pixels; absent for the viewport. */
	height?: number
	/** The frame cuts off what's fixed inside it past its edges (overflow or paint containment), so a popover has to fit in it. */
	clips?: boolean
}

export const VIEWPORT_FRAME: FixedFrame = { left: 0, top: 0, scale: 1 }

function makesFixedFrame(style: CSSStyleDeclaration): boolean {
	const willChange = style.willChange ?? ''
	const contain = style.contain ?? ''
	return (
		(!!style.transform && style.transform !== 'none') ||
		(!!style.filter && style.filter !== 'none') ||
		(!!style.perspective && style.perspective !== 'none') ||
		(!!style.backdropFilter && style.backdropFilter !== 'none') ||
		/transform|filter|perspective/.test(willChange) ||
		/paint|layout|strict|content/.test(contain)
	)
}

/** The frame a fixed element placed inside `parent` is positioned against. */
export function fixedFrameOf(parent: Element | null | undefined): FixedFrame {
	for (let node = parent ?? null; node; node = node.parentElement) {
		if (node === document.documentElement || node === document.body) break
		if (!(node instanceof HTMLElement)) continue
		const style = getComputedStyle(node)
		if (!makesFixedFrame(style)) continue
		const rect = node.getBoundingClientRect()
		const scale =
			node.offsetWidth > 0 && rect.width > 0 ?
				rect.width / node.offsetWidth
			:	1
		return {
			left: rect.left + node.clientLeft * scale,
			top: rect.top + node.clientTop * scale,
			scale,
			width: node.clientWidth,
			height: node.clientHeight,
			clips: style.overflowX !== 'visible' || style.overflowY !== 'visible' || /paint|strict|content/.test(style.contain ?? ''),
		}
	}
	return VIEWPORT_FRAME
}

/** Viewport pixels to the `left`/`top` a fixed element in `frame` needs. */
export function toFixedFrame(
	frame: FixedFrame,
	position: { left: number; top: number; maxHeight?: number },
): { left: number; top: number; maxHeight?: number } {
	if (frame === VIEWPORT_FRAME) return position
	return {
		left: (position.left - frame.left) / frame.scale,
		top: (position.top - frame.top) / frame.scale,
		maxHeight:
			position.maxHeight === undefined ? undefined : (
				position.maxHeight / frame.scale
			),
	}
}
