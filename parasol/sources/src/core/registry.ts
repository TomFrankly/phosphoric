/**
 * The app's sources: one list, set once at its root. Every part of the UI that searches takes the
 * sources that fit it from here (`sourcesThatGive('pictures')` for a picture picker), so the app
 * never passes sources from component to component. A component may still be given its own list.
 */
import type { Gives, Source } from './model'

let all: Source[] = []
const listeners = new Set<(sources: Source[]) => void>()

/** Sets the app's sources, in the order they're offered. */
export function setSources(sources: Source[]) {
	all = [...sources]
	for (const l of listeners) l(all)
}

/** The app's sources. */
export const allSources = () => all

/** The app's sources whose results carry `what`. */
export const sourcesThatGive = (what: Gives) => all.filter((s) => s.gives.includes(what))

/** A source by id. */
export const sourceById = (id: string) => all.find((s) => s.id === id)

/** Calls `fn` when the app's list changes; returns a stop. */
export function onSourcesChange(fn: (sources: Source[]) => void): () => void {
	listeners.add(fn)
	return () => listeners.delete(fn)
}
