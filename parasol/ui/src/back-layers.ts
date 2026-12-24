/**
 * What the browser's Back (and a phone's back gesture) closes before it leaves the page: each open
 * layer (a pushed page, a full-screen dialog, a drawer, the lightbox) is a history entry of its own.
 * One list for every part, so layers over one another go back one at a time, and closing one by its
 * button takes its entry off again, however many closed at once. `backLayer` (back-layer.svelte.ts)
 * is the way in for a component; this is the plain part, for one drawn without Svelte.
 *
 * An entry carries the ids of the layers open on it (`history.state.parasolLayers`). The app's own
 * entries are left alone: a page opened from a layer that then closed stays, and going back past
 * the closed layer's entry doesn't stop on it.
 */
export type Layer = {
	/** Whether it's still open. */
	isOpen: () => boolean
	/** Closes it, as its own button would. Still open after the call, it stays (it asks first). */
	close: () => void
}
type Entry = Layer & { id: string }

const KEY = 'parasolLayers'
const live: Entry[] = []
/** Where each layer's entry is in the history (counting from 1), closed ones too. */
const at = new Map<string, number>()
const run = Math.random().toString(36).slice(2, 8)
let made = 0
/** On its way back over closed layers' entries, until the browser says it's there. */
let travelling: ReturnType<typeof setTimeout> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
/** Entries of the app's own to go back over as well (`goBack`). */
let more = 0
let listening = false

/** The current entry's place, where the browser says it (the Navigation API). */
function place(): number | null {
	const index = (window as { navigation?: { currentEntry?: { index: number } | null } }).navigation?.currentEntry?.index
	return index === undefined || index < 0 ? null : index + 1
}
/** The layers open on the current entry. Ids from before a reload mean nothing now. */
const ids = (): string[] => {
	const list: unknown = history.state?.[KEY]
	return Array.isArray(list) ? list.filter((id) => at.has(id)) : []
}
const isLive = (id: string) => live.some((l) => l.id === id && l.isOpen())

/** How many closed layers' entries are on top: the current one and those right under it. None when `here` isn't a layer's own entry. */
function closedOnTop(here: number | null): number {
	const list = ids()
	let n = 0
	for (let i = list.length - 1; i >= 0 && !isLive(list[i]); i--) {
		if (here !== null && at.get(list[i]) !== here - n) break
		n++
	}
	return n
}

function enter(entry: Entry, replace: boolean) {
	const list = ids()
	const state = { ...(history.state ?? {}), [KEY]: [...(replace ? list.slice(0, -1) : list), entry.id] }
	if (replace) history.replaceState(state, '')
	else history.pushState(state, '')
	at.set(entry.id, place() ?? history.length)
}
/** Gives each open layer without an entry one. */
function enterAll() {
	if (travelling) return
	for (const l of live) {
		if (at.has(l.id) || !l.isOpen()) continue
		const n = closedOnTop(place() ?? history.length)
		// Going back is not at once: the rest go on when it's there.
		if (n > 1) return travel(n - 1)
		// One layer gives way to another (a command that opens Settings): its entry is taken over.
		enter(l, n === 1)
	}
}
function travel(n: number) {
	const arrived = () => {
		clearTimeout(travelling)
		travelling = undefined
	}
	arrived()
	// Nothing to go back to: the browser says nothing.
	travelling = setTimeout(() => (arrived(), enterAll()), 500)
	history.go(-n)
}
/** Once everything closing with it has closed: takes their entries off in one go. */
function settle() {
	clearTimeout(timer)
	timer = setTimeout(() => {
		timer = undefined
		if (travelling) return
		const n = closedOnTop(place() ?? history.length) + more
		more = 0
		if (n) travel(n)
	}, 0)
}

function popped() {
	const settling = !!travelling
	clearTimeout(travelling)
	travelling = undefined
	const here = place()
	const list = ids()
	// A link followed inside one, a new entry after its own, isn't a way back.
	const left = live.filter((l) => at.has(l.id) && !list.includes(l.id) && !(here !== null && here >= at.get(l.id)!))
	while (left.length) {
		const l = left.at(-1)!
		l.close()
		if (l.isOpen()) break
		left.pop()
		const i = live.indexOf(l)
		if (i >= 0) live.splice(i, 1)
	}
	// One has a reason to stay (unsaved work): it and those under it get entries again, at once, so
	// another Back lands here too and what it opened to ask comes after it.
	for (const l of left) l.id = `${run}-${++made}`
	if (left.length) enterAll()
	const n = closedOnTop(here)
	if (n) travel(n)
	else if (settling) enterAll()
	if (more) settle()
}

/** Gives an open layer its history entry; call what it returns as the layer closes. */
export function addBackLayer(layer: Layer): () => void {
	if (!listening) {
		listening = true
		window.addEventListener('popstate', popped)
	}
	const entry: Entry = { ...layer, id: `${run}-${++made}` }
	live.push(entry)
	enterAll()
	return () => {
		entry.isOpen = () => false
		const i = live.indexOf(entry)
		if (i < 0) return
		live.splice(i, 1)
		settle()
	}
}

/** Whether a layer is open over the page now. */
export const hasBackLayer = () => live.some((l) => l.isOpen())

/** `history.back()` for an entry of the app's own (an open row's), when layers over it may be closing at the same moment. */
export function goBack() {
	if (!live.length && !timer && !travelling) return history.back()
	more++
	settle()
}

let fullWindow = 0
/** A full-window app is on the page, so its layers may be history entries. Returns its undo. */
export function ownsHistory(): () => void {
	fullWindow++
	return () => void fullWindow--
}
export const historyOwned = () => fullWindow > 0
