/**
 * The insert line: a line with a + on it, shown on the edge between two blocks while the pointer
 * is near it, that adds a block there. The page editor draws it on the edges of pictures, clips
 * and dividers; Markup's Text tool on the edges of a block of text. Plain DOM, so either can use
 * it without the other's code. Its styles load with it.
 *
 *   const line = insertLine(host, { label: 'Insert a paragraph', onclick: () => add(at) })
 *   // on pointer move: the nearest edge within the hit band, or none
 *   const i = nearestEdge(e.clientY, edges)
 *   if (i < 0) line.hide()
 *   else line.show({ x: box.left, y: edges[i], width: box.width })
 */
import './insert-line.css'

/** How near (in px) the pointer has to be to an edge for its line to show. */
export const INSERT_HIT_PX = 14

const PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'

export type InsertLineOptions = {
	/** The +'s accessible name ("Insert a paragraph"). */
	label: string
	onclick: (e: MouseEvent) => void
	/** The +'s `data-testid`. Default `insert-line`. */
	testid?: string
	/** Placed in the window (`position: fixed`, `show` takes window coordinates) rather than in `parent`. */
	fixed?: boolean
}

export type InsertLine = {
	/** The line, and the + on it. */
	readonly el: HTMLDivElement
	readonly button: HTMLButtonElement
	readonly shown: boolean
	/** Shows it with its middle at `y`, from `x` across `width` (in `parent`'s box, or the window's when fixed). */
	show(at: { x: number; y: number; width: number }): void
	hide(): void
	remove(): void
}

/**
 * The index of the edge in `edges` (y positions) nearest `y` and within `hit` of it, or -1 when
 * none is. On a tie the first wins.
 */
export function nearestEdge(y: number, edges: readonly number[], hit = INSERT_HIT_PX): number {
	let best = -1
	let dist = hit
	edges.forEach((edge, i) => {
		const d = Math.abs(y - edge)
		if (d < dist) {
			dist = d
			best = i
		}
	})
	return best
}

/** Makes the line (hidden) in `parent`. */
export function insertLine(parent: HTMLElement, options: InsertLineOptions): InsertLine {
	const el = document.createElement('div')
	el.className = 'parasol-insert-line'
	if (options.fixed) el.style.position = 'fixed'
	el.hidden = true
	const button = document.createElement('button')
	button.type = 'button'
	button.className = 'parasol-insert-button'
	// Out of the tab order: a pointer's shortcut, not a stop between the page's blocks.
	button.tabIndex = -1
	button.setAttribute('aria-label', options.label)
	button.dataset.testid = options.testid ?? 'insert-line'
	button.innerHTML = PLUS_SVG
	// The caret and focus stay put until the click lands.
	button.addEventListener('mousedown', (e) => e.preventDefault())
	button.addEventListener('click', (e) => {
		e.preventDefault()
		e.stopPropagation()
		options.onclick(e)
	})
	el.append(button)
	parent.append(el)
	return {
		el,
		button,
		get shown() {
			return !el.hidden
		},
		show({ x, y, width }) {
			el.hidden = false
			el.style.top = `${Math.round(y)}px`
			el.style.left = `${Math.round(x)}px`
			el.style.width = `${Math.round(width)}px`
		},
		hide() {
			el.hidden = true
		},
		remove() {
			el.remove()
		},
	}
}
