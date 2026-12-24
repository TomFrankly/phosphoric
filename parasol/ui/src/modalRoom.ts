import type { Attachment } from 'svelte/attachments'
import { inertSiblings } from './inert'

/**
 * What stays reachable while a modal kit room (dialog, sheet, card dialog) is open: the
 * toasts (design rule 19: an Undo toast's action works from the keyboard), the app's
 * tooltip, and the editor format bar (formatToolbar.ts), a host on <body> that belongs to
 * whichever editor has the selection, such as the message box in Give Feedback. An editor
 * behind the modal is inert itself, so it can't select text to show its bar.
 */
const KEEP = '[data-parasol-toast], [data-parasol-toast-room], [data-parasol-tooltip], [data-format-bar]'

/**
 * Put on a modal `Dialog.Content` / `Sheet.Content`. While it is mounted open, everything
 * outside it is `inert` and `aria-hidden`: no Tab, no click, hidden from assistive tech
 * (audit t108, pattern 7). Given back as soon as the content turns `data-state="closed"`
 * (so the focus return can land on the trigger), or when it unmounts.
 *
 * `inertSiblings` keeps a count per element, so a dialog opened over another leaves the first
 * inert when the second closes, and the app behind stays inert until the last one lets go.
 * Non-modal popovers, menus and tooltips never use this.
 *
 * A card dialog drawn inside a container (its box `data-contained`) makes only the rest of that
 * container inert, not the page around it.
 *
 * What stays is the card dialog's box (`dialog-card-box`, which holds its own overlay), or for
 * a centred dialog its content and the overlay beside it.
 */
/** Each open room's release, so the focus return can let go of the background first. */
const releases = new WeakMap<HTMLElement, () => void>()

/**
 * Give the background back now, before the room unmounts. Call it first in `onCloseAutoFocus`:
 * Bits UI returns focus there, while the opener is still inert (an inert element can't take
 * focus), and the focus-return fallbacks after it would land on the first control instead.
 */
export function releaseModalRoom(node: HTMLElement | null | undefined) {
	if (node) releases.get(node)?.()
}

export function modalRoom(): Attachment<HTMLElement> {
	return (node) => {
		if (node.getAttribute('data-state') === 'closed') return
		let undo: (() => void) | null = null
		let gone = false
		const release = () => {
			gone = true
			undo?.()
			undo = null
		}
		// Applied a microtask later: an inert element drops focus, and the focus-return
		// attachments beside this one (restoreFocusOnClose) record the focused element as they
		// mount. Put this attachment before them, so on close it lets go first and the opener
		// is reachable again when they put focus back.
		queueMicrotask(() => {
			if (gone) return
			const box = node.closest<HTMLElement>('[data-slot="dialog-card-box"]')
			const anchor = box ?? node
			const except = [...node.ownerDocument.querySelectorAll<HTMLElement>(KEEP)]
			// A closed dialog's box is empty, and that dialog may open over this one ("Discard changes?").
			for (const other of node.ownerDocument.querySelectorAll<HTMLElement>('[data-slot="dialog-card-box"]')) {
				if (!other.querySelector('[data-state="open"]')) except.push(other)
			}
			if (!box) {
				for (const sibling of node.parentElement?.children ?? []) {
					if (sibling.getAttribute('data-slot') === 'dialog-overlay') except.push(sibling as HTMLElement)
				}
			}
			// A dialog drawn inside a container (Dialog.Content `container`) is modal for that
			// container only: the page around it stays as it was.
			const within = box?.hasAttribute('data-contained') ? box.parentElement : null
			undo = inertSiblings(anchor, { except, within })
		})
		releases.set(node, release)
		const observer = new MutationObserver(() => {
			if (node.getAttribute('data-state') === 'closed') release()
		})
		observer.observe(node, { attributes: true, attributeFilter: ['data-state'] })
		return () => {
			observer.disconnect()
			releases.delete(node)
			release()
		}
	}
}
