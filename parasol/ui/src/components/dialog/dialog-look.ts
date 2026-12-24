import { getContext, setContext } from 'svelte'

/**
 * Parasol UI: the dialog's look, shared from Dialog.Content to its parts (Header, Title,
 * Description, Footer) so a caller sets it once.
 *
 * - `kit`: upstream shadcn-svelte classes (the default).
 * - `parasol`: the extension's dialog, drawn by the `[data-slot][data-parasol-dialog]` tokens in
 *   packages/ui/styles/kit.css. With no Design knob set it is the old Modal /
 *   ConfirmModal look. Parts drop their kit classes and carry `data-parasol-dialog`.
 *
 * - `surface`: the kit Dialog and Sheet (dialog-surface.css): the shadcn card surface,
 *   the dialog elevation and the motion tokens, sized by `size` (Dialog) or `side` (Sheet).
 *   Parts drop their kit classes and carry `data-parasol-surface`.
 *
 * `variant` picks between the two `parasol` looks: `modal` (a title bar with a close
 * button over a padded body) and `confirm` (title, message and a row of buttons).
 */
export type DialogLook = 'kit' | 'parasol' | 'surface'
/** A surface Dialog's width: sm (confirms), md (forms, the default), lg (the whole card). */
export type DialogSize = 'sm' | 'md' | 'lg'
/** The edge a Sheet comes from. */
export type SheetSide = 'bottom' | 'top' | 'right' | 'left'
export type ParasolDialogVariant = 'modal' | 'confirm'
export type DialogLookState = { look: DialogLook; variant: ParasolDialogVariant }

const KEY = Symbol('parasol-dialog-look')

export function setDialogLook(get: () => DialogLookState) {
	setContext(KEY, get)
}

/** The look of the dialog this part sits in (kit outside a Content). */
export function dialogLook(): () => DialogLookState {
	const get = getContext<(() => DialogLookState) | undefined>(KEY)
	return get ?? (() => ({ look: 'kit', variant: 'modal' }))
}

/** The attributes a part carries for its look: data-parasol-dialog (`parasol`), data-parasol-surface (`surface`). */
export function lookAttrs(state: DialogLookState): Record<string, string | undefined> {
	return {
		'data-parasol-dialog': state.look === 'parasol' ? state.variant : undefined,
		'data-parasol-surface': state.look === 'surface' ? '' : undefined,
	}
}
