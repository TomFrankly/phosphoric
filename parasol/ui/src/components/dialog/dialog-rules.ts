/**
 * Parasol UI: the close and danger rules of the surface Dialog and Sheet. Pure, so
 * dialog-rules.test.ts covers them without a browser.
 *
 * Close rules (with Bits UI's own: Esc closes the top layer only, focus trapped inside):
 * - A pointer down on the dialog's own scrim closes it. Nothing else outside it does: a menu or
 *   popover opened from inside it (portaled to the floating layer or body), a toast, the
 *   click that closed a nested menu and lands back in the dialog, another tile on the Canvas.
 * - Inside a container (Dialog.Content `container`) a pointer down on the page outside the
 *   container closes it too, as the CommandPalette's does (containedDismisses).
 * - Esc with a nested menu open closes only that menu (it is the top layer); the next Esc
 *   closes the dialog.
 */

/** Whether a pointer down on `target` closes the surface whose scrim is `overlay`. */
export function surfaceDismisses(target: EventTarget | null, overlay: Element | null): boolean {
	if (!overlay || !(target instanceof Node)) return false
	return target === overlay || overlay.contains(target)
}

/** What floats over a page outside a contained dialog without being "the page": menus, toasts, tooltips. */
const FLOATING =
	'[data-parasol-floating-layer], [data-parasol-toast], [data-parasol-tooltip], [data-bits-floating-content-wrapper], [role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"]'

/**
 * Whether a pointer down on `target` closes a surface drawn inside `container` (Dialog.Content
 * `container`): its own scrim, as always, and also the page outside the container, which the
 * dialog doesn't cover (the CommandPalette's `container` closes the same way). A menu, popover,
 * toast or tooltip floating outside it (one opened from inside the dialog) never does.
 */
export function containedDismisses(
	target: EventTarget | null,
	overlay: Element | null,
	container: Element | null,
): boolean {
	if (surfaceDismisses(target, overlay)) return true
	if (!container || !(target instanceof Element) || !target.isConnected) return false
	return !container.contains(target) && !target.closest(FLOATING)
}

/**
 * The surface's open/close length in ms: the caller's `motionMs`, else 0 when the app's Disable
 * animations setting is on (the host's animation duration is 0), else undefined (the tokens:
 * --parasol-duration-base for a Dialog, -slow for a Sheet, -fade under reduced motion).
 */
export function surfaceMotionMs(
	motionMs: number | undefined,
	ui: { getAnimationDuration?: (kind: 'long') => number | undefined } | undefined,
): number | undefined {
	if (motionMs !== undefined) return Math.max(0, motionMs)
	return ui?.getAnimationDuration?.('long') === 0 ? 0 : undefined
}

/**
 * How much friction a destructive action gets: friction matches the damage.
 * - `undo`: it just happens, with Undo in a toast (archive, remove from a list).
 * - `confirm`: a confirm dialog that says what goes; can't be undone, so ⌘↵ and focus on Cancel.
 * - `type`: the confirm lists what goes with real counts and what stays, and arms only once the
 *   name is typed (delete a workspace, remove a connection flows use).
 */
export type DangerLevel = 'undo' | 'confirm' | 'type'

/**
 * Normalises typed confirmation text so case, curly quotes, compatibility forms and stray
 * spaces don't fail a correct answer ("tom's library" matches "Tom’s Library").
 */
export function normalizeConfirmText(text: string): string {
	return text
		.normalize('NFKC')
		.toLowerCase()
		.replace(/[‘’‛′`´]/g, "'")
		.replace(/[“”‟″]/g, '"')
		.replace(/\s+/g, ' ')
		.trim()
}

/** Whether `typed` confirms `expected` (a `type` danger level). An empty name never matches. */
export function confirmTextMatches(typed: string, expected: string): boolean {
	const want = normalizeConfirmText(expected)
	return want.length > 0 && normalizeConfirmText(typed) === want
}

/** Why the danger action is still disabled, for aria-describedby; null once it's armed. */
export function dangerBlockedReason(level: DangerLevel, typed: string, expected: string): string | null {
	if (level !== 'type') return null
	return confirmTextMatches(typed, expected) ? null : `Type ${expected} to confirm`
}

/**
 * The plain (non-surface) Dialog's motion on the ladder (critique follow-up Q5): enters over
 * `base` on the `enter` curve, leaves over 70% of `base` on the `exit` curve, like the menus
 * (`menuMotionClass`). Transform and opacity only: `transition-none` stops Tailwind's
 * `duration-*` implying `transition: all`.
 */
export const dialogMotionClass =
	'transition-none data-open:animate-in data-closed:animate-out data-open:fade-in-0 data-closed:fade-out-0 data-open:duration-(--parasol-duration-base) data-open:ease-(--parasol-ease-enter) data-closed:duration-[calc(var(--parasol-duration-base)*0.7)] data-closed:ease-(--parasol-ease-exit)'
