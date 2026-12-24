/**
 * How a tool page puts its toolbar in the shell's title row (DevToolbar.svelte): the shell offers a
 * slot through context; the page's DevToolbar fills it while mounted. Outside a shell there is no
 * slot and DevToolbar draws its own row.
 */
import { getContext, setContext, type Snippet } from 'svelte'

const KEY = Symbol('parasol-dev-toolbar')

export type DevToolbarSlot = {
	readonly bar: Snippet<[number]> | null
	/** The title row's step as its actions fit (the shell's PageHeader sets it). */
	step: number
	set(bar: Snippet<[number]>): symbol
	clear(token: symbol): void
}

export function provideDevToolbar(): DevToolbarSlot {
	let bar = $state.raw<Snippet<[number]> | null>(null)
	let owner: symbol | null = null
	let step = $state(0)
	const slot: DevToolbarSlot = {
		get step() {
			return step
		},
		set step(n) {
			step = n
		},
		get bar() {
			return bar
		},
		set(next) {
			owner = Symbol('dev-toolbar')
			bar = next
			return owner
		},
		clear(token) {
			if (owner !== token) return
			owner = null
			bar = null
		},
	}
	setContext(KEY, slot)
	return slot
}

export const devToolbarSlot = (): DevToolbarSlot | undefined => getContext<DevToolbarSlot | undefined>(KEY)
