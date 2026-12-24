// Make the background unreachable while an overlay is open (audit pattern 7).
//
// `inert` removes an element and everything in it from the tab order, from clicks and from the
// accessibility tree. Three tools, from small to large:
//
// - `inertWhile(() => cond)`: an attachment that sets `inert` on its element while `cond` is true.
//   The flow editor behind the capture dialog, the popup behind the can't-run-here card.
//
//     <main {@attach inertWhile(() => dialogOpen)}>…</main>
//
// - `inertSiblings(el)`: makes everything around `el` inert and `aria-hidden`, up the tree to
//   <body>, and returns an undo. For an overlay rendered inside the popup.
//
//     const undo = inertSiblings(overlayEl)    …    undo()
//
// - `pageModal(frameEl)`: the content-script version. Makes the host page's top-level children
//   inert (and aria-hidden) except the frame and the extension's own hosts, and returns an undo. For
//   the Reader, the annotator and the launcher frames, so Tab and the screen reader can't wander
//   into the page behind them.
//
//     const undo = pageModal(iframe)    …    undo()
//
// Several overlays can hide the same element: each element keeps a count per attribute and gets
// its original `inert` / `aria-hidden` back when the last one lets go, and only if the attribute
// still holds what was set (another script's change made meanwhile is kept). Undos are safe to
// call twice. Elements that were already inert or aria-hidden are left as they were.
// `<script>`, `<style>`, `<link>` and `<template>` are skipped.
// Unit tested in inert.test.ts.
import type { Attachment } from 'svelte/attachments'

const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'META', 'NOSCRIPT'])

/**
 * What the helpers did to one element, per property: how many holders want it, what it was
 * before the first, and the value set. Counted apart, since `inertWhile` sets only `inert` and
 * `pageModal({ ariaHidden: false })` leaves `aria-hidden` alone while another overlay sets both.
 */
type Held = { count: number; before: string | null; set: string }
type Saved = { inert?: Held; aria?: Held }
const saved = new WeakMap<Element, Saved>()

function hold(el: Element, entry: Saved, key: keyof Saved, name: string, value: string) {
	const held = entry[key]
	if (held) {
		held.count++
		return
	}
	entry[key] = { count: 1, before: el.getAttribute(name), set: value }
	el.setAttribute(name, value)
}

/**
 * Lets go of one hold. The last one gives the attribute back, but only when it still holds the
 * value the helper set: another script that changed it while the hold was on keeps its change.
 */
function letGo(el: Element, entry: Saved, key: keyof Saved, name: string) {
	const held = entry[key]
	if (!held || --held.count > 0) return
	delete entry[key]
	if (el.getAttribute(name) !== held.set) return
	if (held.before === null) el.removeAttribute(name)
	else el.setAttribute(name, held.before)
}

function hide(el: Element, ariaHidden = true) {
	let entry = saved.get(el)
	if (!entry) saved.set(el, (entry = {}))
	hold(el, entry, 'inert', 'inert', '')
	if (ariaHidden) hold(el, entry, 'aria', 'aria-hidden', 'true')
}

function show(el: Element, ariaHidden = true) {
	const entry = saved.get(el)
	if (!entry) return
	letGo(el, entry, 'inert', 'inert')
	if (ariaHidden) letGo(el, entry, 'aria', 'aria-hidden')
	if (!entry.inert && !entry.aria) saved.delete(el)
}

/** Hide `elements` and return the function that gives them back (once). */
function hideAll(elements: Element[], ariaHidden = true): () => void {
	for (const el of elements) hide(el, ariaHidden)
	let done = false
	return () => {
		if (done) return
		done = true
		for (const el of elements) show(el, ariaHidden)
	}
}

/** Sets `inert` on the element while `cond()` is true. Reads reactive state, so it re-runs. */
export function inertWhile(cond: () => boolean): Attachment<HTMLElement> {
	return (node) => {
		if (!cond()) return
		// Only `inert`: the element is still the page's content, just unreachable for now.
		// Counted with the overlays', so whichever lets go last gives it back.
		return hideAll([node], false)
	}
}

/**
 * Makes everything around `el` inert and aria-hidden, from `el` up to <body> (or the top of its
 * shadow root), and returns the undo. Elements in `except` and their ancestors are left alone.
 */
export function inertSiblings(
	el: Element,
	{ except = [], within }: { except?: Element[]; within?: Element | null } = {},
): () => void {
	const keep = new Set<Element>([el, ...except])
	const kept = [...keep]
	const targets = new Set<Element>()
	// Walk up from `el` and from each excepted element: everything beside those paths that
	// holds none of them is hidden. (An excepted element deep in another branch keeps its own
	// path reachable, but not the rest of that branch.) With `within`, only inside that element:
	// the walk stops at it, and what is outside it stays as it was.
	for (const start of kept) {
		if (within && !within.contains(start)) continue
		let node: Element = start
		while (node.parentElement && node !== node.ownerDocument.body && node !== within) {
			const parent: Element = node.parentElement
			for (const sibling of parent.children) {
				if (sibling === node || SKIP.has(sibling.tagName)) continue
				if (keep.has(sibling) || kept.some((k) => sibling.contains(k))) continue
				targets.add(sibling)
			}
			if (parent === node.ownerDocument.body) break
			node = parent
		}
	}
	// A kept element never hides its own subtree (a toast region kept by a dialog that is
	// itself inside another kept element), and a target inside another target is already
	// covered by it.
	const hidden = [...targets].filter(
		(t) => !kept.some((k) => k !== t && k.contains(t)) && ![...targets].some((o) => o !== t && o.contains(t)),
	)
	return hideAll(hidden)
}

/** Whether `el` is one of the extension's own hosts on the page (never made inert by pageModal). */
export function isExtensionHost(el: Element): boolean {
	return (
		el.id.startsWith('parasol-host') ||
		el.tagName.toLowerCase().startsWith('parasol-host-') ||
		el.hasAttribute('data-parasol-host')
	)
}

/**
 * A modal frame on a host page: makes the page's top-level children (those of <body>) inert and
 * aria-hidden, except the frame (or whatever contains it), the extension's own hosts and anything
 * in `except`. Returns the undo. Use it while a frame the page can't see into takes the keyboard.
 * `ariaHidden: false` sets only `inert` (which also hides the page from assistive tech): for the
 * launcher, whose captures and Reader read the page while it is up, and Readability skips
 * anything marked aria-hidden.
 */
export function pageModal(
	frameEl: Element,
	{ except = [], ariaHidden = true }: { except?: Element[]; ariaHidden?: boolean } = {},
): () => void {
	const doc = frameEl.ownerDocument
	const body = doc.body
	const keep = [frameEl, ...except]
	const targets = [...body.children].filter(
		(child) => !SKIP.has(child.tagName) && !isExtensionHost(child) && !keep.some((k) => child === k || child.contains(k)),
	)
	return hideAll(targets, ariaHidden)
}
