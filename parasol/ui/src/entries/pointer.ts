/**
 * `@parasolui/ui/pointer`: pointer handling the kit's controls share: intent before a hover or a row
 * change counts, a click outside, a press however it ends, number drags and hold to confirm.
 */
export { POINTER_IDLE_ATTR, pointerIntent, trackPointer } from '../pointer-intent'
export type { PointerIntentHandle, PointerIntentOptions } from '../pointer-intent'
export { hoverIntent, PREFETCH_DELAY_MS, prefetchIntent } from '../hover-intent'
export type { HoverIntentOptions } from '../hover-intent'
export { isReleased, watchPointerEnd } from '../pointer-end'
export { clickAway } from '../click-away'
export { modKey, scrub } from '../scrub'
export type { DragKeys, PointAxis, Scale, ScrubOptions } from '../scrub'
export { HOLD_MS, holdToConfirm } from '../hold-confirm'
export type { HoldOptions } from '../hold-confirm'
