/**
 * Paper mode's desks as picture sources, so the desk is picked in the picture picker (Cover's):
 * Paintings (the kit's, then any an app added), Uploads (the person's own, `uploaded`) and Colors (the desk colors, as swatches), beside
 * the app's own picture sources (setSources: a museum, Commons). `deskOf` turns the picked picture
 * back into a desk: a color, a painting's id, or a web picture's address.
 */
import { defineSource, type SourceItem } from '@parasolui/sources'
import type { Picture } from '../../picture/picture'
import { PAPER_DESK_COLORS, paperBackgrounds } from './backgrounds.svelte'

/** A desk: its color, and the picture over it (a painting's id or an https address), or none. */
export type Desk = { color: string; image: string | null }

const COLORS = [...PAPER_DESK_COLORS.light.map((c) => ({ ...c, tone: 'Light' })), ...PAPER_DESK_COLORS.dark.map((c) => ({ ...c, tone: 'Dark' }))]
/** A swatch as a picture: a small SVG of the one color. */
export const swatch = (hex: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="250"><rect width="400" height="250" fill="${hex}"/></svg>`)}`
const bySwatch = new Map(COLORS.map((c) => [swatch(c.value), c.value]))

const matches = (text: string, ...parts: (string | undefined)[]) => !text || parts.some((p) => p?.toLowerCase().includes(text))

/** The backgrounds `uploaded` picks (or leaves out) as source items, matching the search text. */
function backgroundItems(text: string, uploaded: boolean): SourceItem[] {
	return paperBackgrounds()
		.flatMap((g) => g.backgrounds)
		.filter((b) => !!b.uploaded === uploaded && matches(text, b.label, b.credit, b.group))
		.map((b): SourceItem => ({ key: b.id, title: b.label, subtitle: b.credit, thumb: b.thumb, image: b.src, ...(b.width && b.height ? { file: { width: b.width, height: b.height } } : {}) }))
}

export const paperPaintings = defineSource({
	id: 'paper-paintings',
	name: 'Paintings',
	icon: 'lucide:image',
	group: 'Paper',
	desc: 'Paintings that come with the app.',
	gives: ['pictures'],
	hosts: [],
	noun: 'painting',
	hint: 'Search paintings',
	local: true,
	own: true,
	browse: true,
	async search(q) {
		const items = backgroundItems(q.text.trim().toLowerCase(), false)
		return { items, more: false, total: items.length }
	},
})

/** The pictures the person uploaded (`uploaded` backgrounds). The picker lists it once there are any. */
export const paperUploads = defineSource({
	id: 'paper-uploads',
	name: 'Uploads',
	icon: 'lucide:upload',
	group: 'Paper',
	desc: 'Images you uploaded.',
	gives: ['pictures'],
	hosts: [],
	noun: 'upload',
	hint: 'Search uploads',
	local: true,
	own: true,
	browse: true,
	async search(q) {
		const items = backgroundItems(q.text.trim().toLowerCase(), true)
		return { items, more: false, total: items.length }
	},
})

/** True once the person has uploaded a background. */
export const hasPaperUploads = () => paperBackgrounds().some((g) => g.backgrounds.some((b) => b.uploaded))

export const paperColors = defineSource({
	id: 'paper-colors',
	name: 'Colors',
	icon: 'lucide:palette',
	group: 'Paper',
	desc: 'A plain color behind the page.',
	gives: ['pictures'],
	hosts: [],
	noun: 'color',
	hint: 'Search colors',
	local: true,
	own: true,
	browse: true,
	async search(q) {
		const text = q.text.trim().toLowerCase()
		const items = COLORS.filter((c) => matches(text, c.label, c.tone)).map((c): SourceItem => ({ key: c.value, title: c.label, subtitle: c.tone, thumb: swatch(c.value), image: swatch(c.value), file: { width: 400, height: 250, type: 'image/svg+xml' } }))
		return { items, more: false, total: items.length }
	},
})

/** The desk a picked picture makes: a color swatch is that color; a painting, its id; anything else, its address. */
export function deskOf(p: Picture, color: string): Desk {
	const hex = bySwatch.get(p.src)
	if (hex) return { color: hex, image: null }
	const painting = paperBackgrounds()
		.flatMap((g) => g.backgrounds)
		.find((b) => b.src === p.src)
	return { color, image: painting ? painting.id : p.src }
}

/** The picture a desk shows in the picker as chosen (its swatch for a color). */
export function chosenOf(desk: Desk): string {
	if (!desk.image) return swatch(desk.color)
	return paperBackgrounds()
		.flatMap((g) => g.backgrounds)
		.find((b) => b.id === desk.image)?.src ?? desk.image
}
