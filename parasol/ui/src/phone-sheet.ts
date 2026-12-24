/**
 * On a phone, what a wide window shows as a menu, a dropdown list or a popover comes up from the
 * bottom of the screen as a sheet, as iOS, Notion and Google Docs draw theirs: as wide as the
 * screen, as tall as its rows need, never under the keyboard. The kit's DropdownMenu (its submenus
 * and ContextMenu too), Select, Combobox and Popover attach it, so an app does nothing.
 *
 *   {@attach phoneSheet({ close: () => root?.close() })}
 *
 * Below the phone breakpoint it marks the content (`data-phone-sheet`) and Bits UI's wrapper round
 * it (`data-phone-sheet-room`), which styles/phone-sheet.css lays out, and puts a head on it: the
 * grabber and a title, with Back on a submenu's. A drag down on the head, or on a list that is at
 * its top, puts it away; so does a tap outside. Above the breakpoint it does nothing.
 *
 * `data-phone-sheet-size="full"` on the content makes it as tall as the screen allows: for a list
 * that is browsed (icons). `"page"` makes it a screen of its own, edge to edge, that slides in from
 * the side with Back in its head: for a place people go to, look round and leave (the themes).
 */
import type { Attachment } from 'svelte/attachments'
import { touchLater, whenTouched } from './touch-later'
import { viewport } from './viewport.svelte'

export type PhoneSheetOptions = {
	/** Closes it: a drag down. */
	close: () => void
	/** A submenu's: Back on its head goes to the menu it came from. */
	back?: () => void
	/** Its title. Default: the content's aria-label, else its button's. None if neither has one. */
	title?: () => string | undefined
}

/** Whether menus come up as sheets now: by the window's width, whatever points at it. */
export const onPhoneSheet = () => viewport.phone

/** `target` is the room round a sheet (the dimmed page beside it), not the sheet or anything in it. */
export const inSheetRoom = (target: EventTarget | null) => target instanceof Element && target.hasAttribute('data-phone-sheet-room')

const dragCode = whenTouched(() => import('./phone-sheet-drag'))

/** Until the drag's code is in: a finger going down moves the sheet, not the page under it. Any other way scrolls a long list. */
function pullsDown(event: Event, first: Event): boolean {
	const [now, from] = [(event as TouchEvent).touches?.[0], (first as TouchEvent).touches[0]]
	return event.type === 'touchmove' && !!now && !!from && now.clientY - from.clientY > Math.abs(now.clientX - from.clientX)
}

const svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>'

function nameOf(content: HTMLElement): string {
	const own = content.getAttribute('aria-label')
	if (own) return own
	const by = content.id ? document.querySelector(`[aria-controls~="${CSS.escape(content.id)}"]`) : null
	// A field's button is named with its value ("Font: Georgia"): the title is the name.
	return by?.getAttribute('aria-label')?.replace(/:\s.*$/, '') ?? ''
}

/** What a row is called: its first words, not a drawn icon's ("Aa") or the value after them. */
export function rowName(row: HTMLElement | null | undefined): string | undefined {
	if (!row) return undefined
	const texts = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
	for (let text = texts.nextNode(); text; text = texts.nextNode()) {
		const words = text.textContent?.trim()
		if (words && !text.parentElement?.closest('[aria-hidden="true"]')) return words
	}
	return undefined
}

export function phoneSheet(options: PhoneSheetOptions | false): Attachment<HTMLElement> {
	return (content) => {
		if (!options || !onPhoneSheet()) return
		const room = content.closest<HTMLElement>('[data-bits-floating-content-wrapper]')
		if (!room) return
		const page = !options.back && content.dataset.phoneSheetSize === 'page'
		const kind = options.back ? 'sub' : page ? 'page' : ''
		content.setAttribute('data-phone-sheet', kind)
		room.setAttribute('data-phone-sheet-room', kind)

		const head = document.createElement('div')
		head.dataset.slot = 'phone-sheet-head'
		const title = document.createElement('span')
		title.dataset.slot = 'phone-sheet-title'
		title.setAttribute('aria-hidden', 'true')
		if (options.back || page) {
			const back = document.createElement('button')
			back.type = 'button'
			back.tabIndex = page ? 0 : -1
			if (page) back.dataset.phoneBack = ''
			back.dataset.slot = 'phone-sheet-back'
			back.setAttribute('aria-label', 'Back')
			// A menu may hold only menu items, and someone on a screen reader leaves a submenu by this one (the keys are ← and Esc).
			if (options.back) back.setAttribute('role', 'menuitem')
			back.innerHTML = svg
			back.addEventListener('click', (event) => {
				event.stopPropagation()
				if (options.back) options.back()
				else options.close()
			})
			head.append(back)
			// A submenu is as tall as the menu it slides over, so none of that shows above it.
			const under = page ? undefined : [...document.querySelectorAll<HTMLElement>('[data-phone-sheet][data-state="open"]')].filter((el) => el !== content).at(-1)
			if (under) content.style.minHeight = `${under.offsetHeight}px`
		}
		// A grabber and a name the content has already: nothing for a screen reader to stop at.
		else head.setAttribute('aria-hidden', 'true')
		head.append(title)
		content.prepend(head)
		// The button's aria-controls is set once the content is on the page.
		const say = () => {
			title.textContent = options.title?.() || nameOf(content)
			head.toggleAttribute('data-titled', !!title.textContent)
		}
		say()
		const frame = requestAnimationFrame(say)

		// A browser's keyboard covers the page too, and only the visual viewport says so. (An app's
		// shell reports it: --parasol-keyboard-inset.)
		const vv = window.visualViewport
		const fit = () => {
			const covered = vv && vv.scale === 1 ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0
			room.style.setProperty('--phone-sheet-covered', `${Math.round(covered)}px`)
		}
		fit()
		vv?.addEventListener('resize', fit)
		vv?.addEventListener('scroll', fit)

		// Rows pass under the head only once the sheet is scrolled; until then it is part of the sheet's glass.
		const scrolled = (): void => void head.toggleAttribute('data-over', content.scrollTop > 0)
		content.addEventListener('scroll', scrolled, { passive: true })

		const letGo = touchLater(content, async () => (await dragCode()).sheetDrag(content, page, options.close), pullsDown)

		return () => {
			cancelAnimationFrame(frame)
			vv?.removeEventListener('resize', fit)
			vv?.removeEventListener('scroll', fit)
			content.removeEventListener('scroll', scrolled)
			letGo()
			head.remove()
			content.style.minHeight = ''
			content.style.translate = ''
			content.style.transition = ''
			content.removeAttribute('data-phone-sheet')
			room.removeAttribute('data-phone-sheet-room')
		}
	}
}
