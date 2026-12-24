/**
 * `@parasolui/ui/a11y`: focus and screen reader wiring for an app's own controls: announce, focus on
 * entry and its return, the focus ring kept whole, a combobox's listbox, an inert background.
 */
export { announce, resultsAnnouncer } from '../announce'
export type { AnnounceOptions } from '../announce'
export { comboboxProps, groupProps, listboxProps, listKeyMove, moveIndex, optionId, optionProps } from '../listbox-combobox'
export type { AriaAttrs, ListMove, MoveOptions } from '../listbox-combobox'
export { clearQuietFocus, ENTRY_TAKE_FROM, focusIsLost, focusOnEntry, initialFocus, isQuietFocus, QUIET_FOCUS_ATTR, takeQuietFocus } from '../initial-focus'
export type { EntryFocusOptions, InitialFocusOptions } from '../initial-focus'
export { focusAfterRemoval, rememberFocus, restoreFocusOnClose } from '../restore-focus'
export type { FocusReturnOptions } from '../restore-focus'
export { FOCUS_FIT_ATTR, FOCUS_SOURCE_ATTR, installFocusFit } from '../focus-fit'
export { GLIDE_REGION, installFocusGlide } from '../focus-glide'
export type { FocusGlideOptions } from '../focus-glide'
export { inertSiblings, inertWhile, pageModal } from '../inert'
