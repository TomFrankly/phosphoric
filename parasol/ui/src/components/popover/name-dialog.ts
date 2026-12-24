// A popover's content is a non-modal dialog (Bits' trigger already says aria-haspopup="dialog"),
// and a dialog needs a name. Unless the caller gave one (aria-label or aria-labelledby), it is
// named by its PopoverTitle when it has one, else by the button that opened it.
import type { Attachment } from 'svelte/attachments'

let next = 0

export function nameDialog(): Attachment<HTMLElement> {
	return (el) => {
		if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) return
		// The trigger's aria-controls is set once the content is on the page, so look a frame later.
		const frame = requestAnimationFrame(() => {
			if (el.hasAttribute('aria-labelledby')) return
			const title = el.querySelector<HTMLElement>('[data-slot="popover-title"]')
			const by = title ?? (el.id ? document.querySelector<HTMLElement>(`[aria-controls~="${CSS.escape(el.id)}"]`) : null)
			if (!by) return
			if (!by.id) by.id = `parasol-popover-name-${++next}`
			el.setAttribute('aria-labelledby', by.id)
		})
		return () => cancelAnimationFrame(frame)
	}
}
