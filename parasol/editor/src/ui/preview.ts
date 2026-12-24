/**
 * A page drawn small and still, for a card's preview (a gallery's "Page content", Notion's): the
 * document's blocks as the editor's own HTML (`.pm-doc`), with nothing that plays or loads a page
 * (a clip shows its first frame, an embed is a box with its address). `firstImage` finds the
 * first picture in a page, for a card whose preview is that picture alone (it and the other reads
 * that need no editor are also `@parasolui/editor/preview-json`, without this file's ProseMirror).
 *
 * It needs no Svelte, so the
 * views package's cards and lists can load it on their own (`@parasolui/editor/preview`).
 */
import { DOMSerializer, type Node } from 'prosemirror-model'
import { isContainer } from '../model/blocks'
import { allListOrdinals } from '../extensions/list'
import { drawDepth } from '../extensions/nest'
import { mediaUrl, pictureDOM } from '../extensions/media'
import { pageExtensions, schema as pageSchema } from '../presets/page'
import { buildSchema } from '../core/schema'
import { readDoc } from '../model/read'
import type { Extension } from '../core/extension'

// An app's own block kinds (PageEditor's `extensions`) in previews too: `setPreviewExtensions(mine)`
// reads and draws previews with the page preset's schema plus theirs; without it, the page preset's.
// A setter, as the services are, so this file stays free of Svelte.
let schema = pageSchema
/** Previews read and draw pages with these extensions after the page preset (the ones PageEditor's `extensions` gets); [] goes back to the preset alone. */
export function setPreviewExtensions(extensions: readonly Extension[]): void {
	const next = extensions.length ? buildSchema([...pageExtensions, ...extensions]) : pageSchema
	if (next === schema) return
	schema = next
	serializer = null
}
const docFrom = (json: unknown): Node => readDoc(schema, json).doc

// The reads that need no editor live in preview-json (the views' lists and cards load them alone).
export { firstImage, hasContent, previewText } from './preview-json'

let serializer: DOMSerializer | null = null
function still(): DOMSerializer {
	if (serializer) return serializer
	const base = DOMSerializer.fromSchema(schema)
	serializer = new DOMSerializer(
		{
			...base.nodes,
			video: (node: Node) => ['div', { class: 'ref-media' }, ['video', { src: mediaUrl(node.attrs.src), preload: 'metadata', muted: '', tabindex: '-1' }]],
			embed: (node: Node) => ['div', { class: 'pm-preview-embed' }, String(node.attrs.href).replace(/^https?:\/\/(www\.)?/, '')],
			image: (node: Node) => pictureDOM(node, { src: mediaUrl(node.attrs.src), alt: node.attrs.alt, class: 'ref-image', draggable: 'false', loading: 'lazy' }),
		},
		base.marks,
	)
	return serializer
}

/**
 * A stored page's first `blocks` blocks (all of them when left out) as still HTML, to put in a
 * `.pm-doc` box. Links don't follow from a preview: the card is what a click acts on.
 */
export function previewFragment(json: unknown, blocks?: number): DocumentFragment {
	const doc = docFrom(json)
	const n = blocks === undefined ? doc.childCount : Math.min(blocks, doc.childCount)
	const frag = still().serializeFragment(doc.content.cut(0, offsetOf(doc, n)), { document }) as DocumentFragment
	for (const a of frag.querySelectorAll('a')) a.removeAttribute('href')
	// Numbered rows get their numbers, and nested blocks their indent, as the editor's plugins give
	// them (decorations there), in a quote's lines too (each container counts on its own).
	const ordinals = new Map(allListOrdinals(doc).map((o) => [o.pos, o]))
	const dress = (node: Node, el: Element | undefined, pos: number) => {
		if (!el) return
		drawDepth(node, el)
		const o = ordinals.get(pos)
		if (o) {
			el.setAttribute('data-ordinal', o.ordinal)
			el.setAttribute('data-digits', String(o.digits))
		}
		// A container's blocks are its element's children, in order.
		if (!isContainer(node)) return
		let at = pos + 1
		node.forEach((child, _offset, i) => {
			dress(child, el.children[i], at)
			at += child.nodeSize
		})
	}
	const tops = [...frag.children]
	for (let i = 0, at = 0; i < n; at += doc.child(i).nodeSize, i++) dress(doc.child(i), tops[i], at)
	return frag
}

/** Where block `n` starts in the document's content. */
function offsetOf(doc: Node, n: number) {
	let at = 0
	for (let i = 0; i < n; i++) at += doc.child(i).nodeSize
	return at
}
