/**
 * A page's headings and the sections they start: the paths that name a section (its headings,
 * outermost first), finding one in a document, and the heading the caret is under. Pure: no view
 * or plugin state (section.ts has those).
 */
import type { Node } from 'prosemirror-model'
import type { EditorState } from 'prosemirror-state'
import { docContainer, posOf as blockPosIn } from '../../model/blocks'

export type SectionStep = { level: number; text: string }

/**
 * Where the shown section is: its heading's position (`head`), its body [`from`, `to`), the
 * heading's block index, and its path. The body is empty (`from === to`) when nothing is under the
 * heading yet.
 */
export type SectionRange = { path: SectionStep[]; head: number; index: number; from: number; to: number }

type Json = { type?: string; attrs?: { level?: number }; content?: Json[]; text?: string }
const textOf = (b: Json): string => (b.content ?? []).map((n) => n.text ?? textOf(n)).join('')

/** Every heading in a page (the saved JSON): its block index, level and text. */
export function docHeadings(doc: unknown): { at: number; level: number; text: string }[] {
	const blocks = (doc as Json | null)?.content ?? []
	return blocks.flatMap((b, at) => (b.type === 'heading' ? [{ at, level: Number(b.attrs?.level ?? 1), text: textOf(b) }] : []))
}

/** A heading of the page's own (a top-level block): its block index, position, level and text. */
export type PageHeading = { at: number; pos: number; level: number; text: string }

/** The page's headings (its own blocks, not ones inside a quote or column): what a section can be. */
export function pageHeadings(doc: Node): PageHeading[] {
	const out: PageHeading[] = []
	// top-level-ok: a section starts at one of the page's own headings
	doc.forEach((node, pos, at) => {
		if (node.type.name === 'heading') out.push({ at, pos, level: Number(node.attrs.level ?? 1), text: node.textContent })
	})
	return out
}

/**
 * The path to heading `index` of `headings`: the heading and each heading it sits under, outermost
 * first (the nearest earlier heading of a lower level, then the one above that…).
 */
export function headingPath(headings: readonly { level: number; text: string }[], index: number): SectionStep[] {
	const heading = headings[index]
	if (!heading) return []
	const path: SectionStep[] = [{ level: heading.level, text: heading.text }]
	let level = heading.level
	for (let i = index - 1; i >= 0 && level > 1; i--) {
		const h = headings[i]
		if (h.level < level) {
			path.unshift({ level: h.level, text: h.text })
			level = h.level
		}
	}
	return path
}

/** The same path: the same headings, level and text, in the same order. */
export const samePath = (a: readonly SectionStep[] | null | undefined, b: readonly SectionStep[] | null | undefined): boolean =>
	(a?.length ?? 0) === (b?.length ?? 0) && (a ?? []).every((s, i) => s.level === b![i].level && s.text === b![i].text)

/** The block indices [heading, end) of the section `path` names, or null if it isn't there. */
export function sectionBlocks(doc: Node, path: SectionStep[]): [number, number] | null {
	if (!path.length) return null
	const isHeading = (i: number) => doc.child(i).type.name === 'heading'
	const level = (i: number) => Number(doc.child(i).attrs.level ?? 1)
	let start = 0
	let end = doc.childCount
	let at = -1
	for (const step of path) {
		at = -1
		for (let i = start; i < end && at < 0; i++) if (isHeading(i) && level(i) === step.level && doc.child(i).textContent === step.text) at = i
		if (at < 0) return null
		end = sectionEnd(doc, at, end)
		start = at + 1
	}
	return [at, end]
}

/** Where heading `at`'s section ends: the next heading of its level or higher, before `limit`. */
export function sectionEnd(doc: Node, at: number, limit = doc.childCount): number {
	const level = Number(doc.child(at).attrs.level ?? 1)
	for (let i = at + 1; i < limit; i++) {
		const n = doc.child(i)
		if (n.type.name === 'heading' && Number(n.attrs.level ?? 1) <= level) return i
	}
	return limit
}

/** Where the page's block `index` starts. */
const posOf = (doc: Node, index: number) => blockPosIn(docContainer(doc), index)

/** The range of the section whose heading is block `at`, under `path`. */
export function rangeAt(doc: Node, at: number, end: number, path: SectionStep[]): SectionRange {
	const head = posOf(doc, at)
	return { path, head, index: at, from: head + doc.child(at).nodeSize, to: posOf(doc, end) }
}

/** The section `path` names in `doc`, or null. */
export function findSection(doc: Node, path: SectionStep[]): SectionRange | null {
	const blocks = sectionBlocks(doc, path)
	return blocks ? rangeAt(doc, blocks[0], blocks[1], path) : null
}

/** The heading whose section the caret is in: the nearest heading at or before its block (−1 above the first). */
export function headingAtCaret(state: EditorState, headings = pageHeadings(state.doc)): number {
	const { $head } = state.selection
	// top-level-ok: sections divide the page's own blocks
	const block = $head.depth > 0 ? $head.index(0) : Math.min($head.index(0), state.doc.childCount - 1)
	let found = -1
	for (let i = 0; i < headings.length && headings[i].at <= block; i++) found = i
	return found
}
