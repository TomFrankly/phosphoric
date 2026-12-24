import type { Attachment } from 'svelte/attachments'
import { announce } from './announce'

/**
 * Hold to confirm (the `hold-confirm` flourish): a destructive action that runs only after its
 * control has been held for `ms` (1s), instead of opening a confirm dialog. While held, a fill
 * sweeps across the control (kit.css, `[data-parasol-hold]`); let go early and it drains away with
 * nothing done. Button's and DropdownMenu.Item's `holdToConfirm` use it:
 *
 *   <Button variant="destructive" holdToConfirm onclick={remove}>Hold to delete</Button>
 *
 * - Mouse, pen and touch: press and hold. Leaving the control or letting go cancels.
 * - Keyboard: hold Enter or Space. Letting go cancels.
 * - Ordinary clicks never get through; the control's own click runs once the hold completes, so
 *   the caller's `onclick` (or a menu item's `onSelect`) is the action.
 * - Screen readers and switch access can't always hold, so a click with no pointer or key behind
 *   it (`detail === 0`) arms the control instead and says "Press again to confirm"; a second one
 *   within 4s runs it.
 * - Reduced motion keeps the fill: it is the information, not decoration.
 *
 * Label the control so the hold is discoverable ("Hold to delete"); it also gets an
 * `aria-description` saying so, unless it has one.
 */

/** How long the hold lasts. */
export const HOLD_MS = 1000
/** How long an armed control (a screen reader's first click) waits for the second. */
export const HOLD_ARMED_MS = 4000

export type HoldOptions = {
	/** ms to hold. Default 1000. */
	ms?: number
	/** Said when a screen reader's click arms it. */
	armedText?: string
	/** Called when a hold starts and ends (true while held). */
	onhold?: (holding: boolean) => void
}

const KEYS = new Set(['Enter', ' '])

export function holdToConfirm(options: HoldOptions = {}): Attachment {
	return (node) => {
		if (!(node instanceof HTMLElement)) return
		const el = node
		const ms = options.ms ?? HOLD_MS
		const armedText = options.armedText ?? 'Press again to confirm'
		let timer: ReturnType<typeof setTimeout> | undefined
		let armedTimer: ReturnType<typeof setTimeout> | undefined
		let holding: 'pointer' | 'key' | null = null
		let armed = false
		let letThrough = false

		el.setAttribute('data-parasol-hold', 'idle')
		el.style.setProperty('--parasol-hold-ms', `${ms}ms`)
		const ownDescription = !el.hasAttribute('aria-description')
		if (ownDescription) el.setAttribute('aria-description', 'Press and hold to confirm')

		const state = (s: 'idle' | 'holding' | 'draining' | 'done' | 'armed') => el.setAttribute('data-parasol-hold', s)

		function start(by: 'pointer' | 'key') {
			if (holding || el.matches(':disabled, [aria-disabled="true"], [data-disabled]')) return
			holding = by
			state('holding')
			options.onhold?.(true)
			timer = setTimeout(complete, ms)
		}

		function cancel() {
			if (!holding) return
			holding = null
			clearTimeout(timer)
			state('draining')
			options.onhold?.(false)
		}

		function complete() {
			holding = null
			disarm()
			state('done')
			options.onhold?.(false)
			letThrough = true
			try {
				el.click()
			} finally {
				letThrough = false
			}
		}

		function disarm() {
			armed = false
			clearTimeout(armedTimer)
		}

		const block = (event: Event) => {
			event.preventDefault()
			event.stopImmediatePropagation()
		}

		const onPointerDown = (event: PointerEvent) => {
			if (event.button !== 0) return
			start('pointer')
		}
		const onPointerEnd = () => {
			if (holding === 'pointer') cancel()
		}
		const onKeyDown = (event: KeyboardEvent) => {
			if (!KEYS.has(event.key)) return
			// The press would click the control (a button's Enter, a menu item's select): the
			// hold is the click now.
			block(event)
			if (!event.repeat) start('key')
		}
		const onKeyUp = (event: KeyboardEvent) => {
			if (!KEYS.has(event.key)) return
			block(event)
			if (holding === 'key') cancel()
		}
		const onClick = (event: MouseEvent) => {
			if (letThrough) return
			// A click with no pointer or key behind it: a screen reader or switch. The first arms it;
			// the second goes through (a click can't start another click from inside itself).
			if (event.detail === 0 && armed && !holding) {
				disarm()
				state('done')
				return
			}
			block(event)
			if (event.detail !== 0 || holding) return
			armed = true
			state('armed')
			announce(armedText)
			armedTimer = setTimeout(() => {
				armed = false
				if (el.getAttribute('data-parasol-hold') === 'armed') state('idle')
			}, HOLD_ARMED_MS)
		}

		el.addEventListener('pointerdown', onPointerDown)
		el.addEventListener('pointerup', onPointerEnd)
		el.addEventListener('pointerleave', onPointerEnd)
		el.addEventListener('pointercancel', onPointerEnd)
		el.addEventListener('keydown', onKeyDown)
		el.addEventListener('keyup', onKeyUp)
		el.addEventListener('blur', cancel)
		el.addEventListener('click', onClick, true)
		return () => {
			clearTimeout(timer)
			disarm()
			el.removeEventListener('pointerdown', onPointerDown)
			el.removeEventListener('pointerup', onPointerEnd)
			el.removeEventListener('pointerleave', onPointerEnd)
			el.removeEventListener('pointercancel', onPointerEnd)
			el.removeEventListener('keydown', onKeyDown)
			el.removeEventListener('keyup', onKeyUp)
			el.removeEventListener('blur', cancel)
			el.removeEventListener('click', onClick, true)
			el.removeAttribute('data-parasol-hold')
			el.style.removeProperty('--parasol-hold-ms')
			if (ownDescription) el.removeAttribute('aria-description')
		}
	}
}
