/**
 * A scroll region the keyboard can reach (axe's scrollable-region-focusable). A region that
 * scrolls and holds nothing focusable needs a tab stop of its own, or a keyboard can't scroll it;
 * one that holds a link or a button doesn't (Tab reaches those, and the browser scrolls to them).
 * `scrollStop` watches the region and says which it is, as its size and content change:
 *
 *   <div class="body" {@attach scrollStop()}>…</div>                  sets tabindex="0" itself
 *   <div tabindex={stop ? 0 : -1} {@attach scrollStop((on) => (stop = on))}>…</div>
 *
 * A region that takes the stop draws the ring inside (`parasol-focus-inset`), since it clips.
 */

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable=""], [contenteditable="true"], [tabindex]:not([tabindex="-1"])'

/** Does the element scroll on either axis? */
export function scrolls(el: HTMLElement): boolean {
	const style = getComputedStyle(el)
	const y = /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1
	const x = /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1
	return x || y
}

/** Does it need its own tab stop: it scrolls and nothing inside it takes focus. */
export function needsStop(el: HTMLElement): boolean {
	return scrolls(el) && !el.querySelector(FOCUSABLE)
}

/**
 * Calls `check` whenever the element or its content may have changed how far it scrolls: its size or
 * a child's (a child that grows changes how far it scrolls), and a child added or removed. With
 * `subtree`, any change below it too (scrollStop, which looks for something focusable inside).
 */
function watchScroll(el: HTMLElement, check: () => void, subtree = true): () => void {
	check()
	const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check)
	const watchChildren = () => {
		for (const child of el.children) sized?.observe(child)
	}
	sized?.observe(el)
	watchChildren()
	const changed = new MutationObserver(() => {
		watchChildren()
		check()
	})
	changed.observe(el, { childList: true, subtree })
	return () => {
		sized?.disconnect()
		changed.disconnect()
	}
}

/** Without `set`, it puts tabindex="0" on the region while it needs one and takes it off after. */
export function scrollStop(set?: (on: boolean) => void) {
	return (el: HTMLElement) => {
		let last: boolean | null = null
		const apply =
			set ??
			((on: boolean) => {
				if (on) el.setAttribute('tabindex', '0')
				else el.removeAttribute('tabindex')
			})
		return watchScroll(el, () => {
			const on = needsStop(el)
			if (on === last) return
			last = on
			apply(on)
		})
	}
}

/**
 * Marks the axes a scroller scrolls on now, `data-scrolls-x` and `data-scrolls-y`, kept current as
 * its size and content change. For `overscroll-behavior: none` only where it scrolls: on a box that
 * has nothing to scroll (a view grown to fit its rows inside a page that scrolls) it would still
 * end the wheel there, and the page wouldn't scroll under the pointer.
 *
 *   <div class="body" {@attach markScrolls()}>…</div>
 *   .body:global([data-scrolls-y]) { overscroll-behavior-y: none }
 *
 * (`:global`, in a component's own style: Svelte drops a selector for an attribute the markup doesn't write.)
 */
export function markScrolls() {
	return (el: HTMLElement) => {
		const check = () => {
			const style = getComputedStyle(el)
			el.toggleAttribute('data-scrolls-x', /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1)
			el.toggleAttribute('data-scrolls-y', /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1)
		}
		// Only its own children: a change deeper down that moves the extent resizes one of them, and
		// watching every change below would read layout on each hover button a row puts up.
		const stop = watchScroll(el, check, false)
		return () => {
			stop()
			el.removeAttribute('data-scrolls-x')
			el.removeAttribute('data-scrolls-y')
		}
	}
}
