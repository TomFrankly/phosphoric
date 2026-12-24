/**
 * The DockPanes in one flex row, laid out together: each pane joins its row's shared
 * state, which measures the row once and runs layoutDocks over every pane in it.
 */
import { untrack } from 'svelte'
import { layoutDocks, type DockWant } from './dockLayout'

let nextKey = 1
let nextStamp = 1
/** A key for a new pane in a row. */
export const dockKey = () => nextKey++
/** "Acted on now": the pane that gets this keeps its width while the others give way. */
export const dockStamp = () => nextStamp++

export class DockRow {
	width = $state(0)
	docks = $state<DockWant[]>([])
	layout = $derived(layoutDocks(this.width, this.docks))
	#ro: ResizeObserver
	#mo: MutationObserver | undefined
	#el: HTMLElement

	constructor(el: HTMLElement) {
		this.#el = el
		const read = () => (this.width = rowWidth(el))
		this.#ro = new ResizeObserver(read)
		this.#ro.observe(el)
		// The pane this row sits in was given a new width: known before it's drawn, so a pane opening
		// here in the same breath starts on the width the row is heading to, in step with it.
		const body = el.parentElement?.closest<HTMLElement>('.parasol-dock-body')
		if (body && typeof MutationObserver === 'function') {
			this.#mo = new MutationObserver(read)
			this.#mo.observe(body, { attributes: true, attributeFilter: ['data-dock-width'] })
		}
		read()
	}

	// Called from the panes' effects: what they write here mustn't become what those effects read.
	join(want: DockWant) {
		untrack(() => this.docks.push(want))
	}

	update(key: number, want: Omit<DockWant, 'key' | 'stamp'> & { stamp?: number }) {
		untrack(() => {
			const d = this.docks.find((x) => x.key === key)
			if (!d) return
			for (const [k, v] of Object.entries(want) as [keyof DockWant, never][]) if (v !== undefined && d[k] !== v) d[k] = v
		})
	}

	leave(key: number) {
		untrack(() => {
			this.docks = this.docks.filter((d) => d.key !== key)
			if (!this.docks.length) {
				this.#ro.disconnect()
				this.#mo?.disconnect()
				rows.delete(this.#el)
			}
		})
	}
}

/**
 * The row's width, or the width it's heading to when it sits in a DockPane whose own width is
 * easing (its body carries the width it will have, `data-dock-width`). Laid out against the width of the moment, a
 * pane opening in a row that grows to take it floated or stayed narrow until the row got there,
 * and what was beside it reflowed twice.
 */
export function rowWidth(el: HTMLElement): number {
	const now = el.clientWidth
	const body = el.parentElement?.closest<HTMLElement>('.parasol-dock-body')
	if (!body || !body.dataset.dockWidth) return now
	const drawn = body.offsetWidth
	const target = Number(body.dataset.dockWidth)
	if (!drawn || !Number.isFinite(target)) return now
	return Math.max(0, Math.round(now + target - drawn))
}

const rows = new WeakMap<HTMLElement, DockRow>()

/** The shared state of the row a pane sits in. */
export function dockRow(el: HTMLElement): DockRow {
	let row = rows.get(el)
	if (!row) rows.set(el, (row = new DockRow(el)))
	return row
}

/** How many panes are docked in each row now (DockPane's `data-docked`). */
const docked = new WeakMap<Element, number>()

/**
 * Marks `row` (a DockPane's parent) `data-parasol-dock-row` while a pane in it is docked: open,
 * neither floating nor filling the row. look.css's Islands draws the row's children as cards from
 * it. A `:has(> .parasol-dock…)` in the middle of a selector did that before, and Chromium then
 * restyled everything under the shell each time any attribute in it changed (a list's arrow key).
 * Returns the undo, for an effect's cleanup.
 */
export function markDockRow(row: Element): () => void {
	docked.set(row, (docked.get(row) ?? 0) + 1)
	row.setAttribute('data-parasol-dock-row', '')
	return () => {
		const left = (docked.get(row) ?? 1) - 1
		docked.set(row, left)
		if (!left) row.removeAttribute('data-parasol-dock-row')
	}
}
