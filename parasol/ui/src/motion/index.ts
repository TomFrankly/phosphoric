/**
 * `@parasolui/ui/motion`: the kit's motion as functions and attachments: open and close, travel, rise,
 * leave, swap, reorder, FLIP, the theme reveal and the reduced-motion check.
 */
export { disclose, discloseAttach } from './disclose.svelte'
export { paneEasing } from './easing.svelte'
export { flip, motionEnabled, playFlip, playResize, revealFromTop, tokenMs } from './flip'
export type { Place, ResizeSnapshot } from './flip'
export { leaveMenu, menuLeaveMs } from './leave'
export { appMotionReduced, motionReduced, osMotionReduced, setMotion } from './reduced'
export type { MotionMode } from './reduced'
export { playReorder, reorderKey, snapshotItems, staggerIn, stopReorder } from './reorder'
export type { ItemSnapshot } from './reorder'
export { reveal } from './reveal'
export type { RevealParams } from './reveal'
export { RISE_FROM, riseDuration, sheetRise } from './rise'
export { SWAP_CLASS, swapLayout } from './swap'
export { revealTheme } from './theme-reveal'
export type { RevealFrom } from './theme-reveal'
export { bezier, EXIT_FACTOR, TRAVEL_MS_PER_PX, travelDuration } from './travel'
export type { Step } from './travel'
