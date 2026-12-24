/**
 * `@parasolui/ui/unsaved`: saving that survives the page going away, and what couldn't be used kept as copies.
 */
export { changeTime, isRefused, keepUnsaved, saveInParts, saveQueue, SaveRefused } from '../unsaved.svelte'
export type { Change, KeptUnsaved, SaveQueue, SaveQueueOptions } from '../unsaved.svelte'
export { SaveLine } from '../save-line.svelte'
export type { SaveLineOptions } from '../save-line.svelte'
export { KeptCopies } from '../copies.svelte'
export type { CopyReason, KeptCopy } from '../copies.svelte'
export { askBeforeLeaving, onPageLeave } from '../page-leave'
export type { PageLeaveReason } from '../page-leave'
