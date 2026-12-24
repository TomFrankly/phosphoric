import { getContext, setContext } from 'svelte'

const KEY = Symbol('parasol-popover-close')

/** The kit Popover.Root's way to close itself, for its content's click-away (design rule 89). */
export const setPopoverClose = (close: () => void) => setContext(KEY, close)
export const getPopoverClose = (): (() => void) | undefined => getContext(KEY)
