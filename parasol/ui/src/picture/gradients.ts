// palette-data: the colours of gradient pictures (pictures, not UI)
/**
 * Gradients: a picture source the kit makes itself, with nothing to download. The gradient painter
 * (paint/gradient.ts) paints small previews the first time the source is searched,
 * a little at a time so the page stays responsive, and the full size when one is picked
 * (`usePicture`), as WebP data addresses. Every kind
 * is here: linear, radial, conic, mesh and liquid. It's the picker's first source when an app sets
 * none, so a cover can be set offline.
 *
 *   import { gradients } from '@parasolui/ui/picture'
 *   setSources([gradients, commons])
 */
import { defineSource, type SourceItem } from '@parasolui/sources'
import { gradientOf, paintGradient, type Gradient, type GradientType } from '../paint/gradient'

export type NamedGradient = { id: string; name: string; g: Gradient }

/** What each kind is called where people pick one. */
export const GRADIENT_KIND: Record<GradientType, string> = { linear: 'Linear', radial: 'Radial', conic: 'Conic', freeform: 'Mesh', liquid: 'Liquid' }

export const GRADIENTS: NamedGradient[] = [
	{ id: 'tide', name: 'Tide', g: gradientOf(['#05051f', '#2962ff', '#3fbcff', '#ffb8c4', '#ffc24f'], 'liquid', { warp: 70, zoom: 90, seed: 4 }) },
	{ id: 'lava', name: 'Lava', g: gradientOf(['#1a0500', '#7a1407', '#ff4d00', '#ffb000'], 'liquid', { warp: 80, zoom: 110, seed: 7 }) },
	{ id: 'aurora', name: 'Aurora', g: gradientOf(['#020c1b', '#0f5257', '#3ddc97', '#a1f0c9', '#5b2a86'], 'liquid', { warp: 60, zoom: 80, seed: 2 }) },
	{ id: 'opal', name: 'Opal', g: gradientOf(['#f6f1ff', '#c8b6ff', '#9ad1d4', '#ffd6e0', '#fff3b0'], 'liquid', { warp: 75, zoom: 70, seed: 11 }) },
	{ id: 'dusk', name: 'Dusk', g: gradientOf(['#1b1838', '#48203f', '#b0505a', '#2c3c70'], 'freeform') },
	{ id: 'candy', name: 'Candy', g: gradientOf(['#ff8fb1', '#ffd6a5', '#9bf6ff', '#bdb2ff'], 'freeform') },
	{ id: 'lagoon', name: 'Lagoon', g: gradientOf(['#0d3b66', '#1fa2a6', '#f4d35e', '#ee964b'], 'freeform') },
	{ id: 'sunset', name: 'Sunset', g: gradientOf(['#2b1650', '#d9502f', '#ff9f43', '#b3226f']) },
	{ id: 'mint', name: 'Mint', g: gradientOf(['#d8f3e4', '#7fd1b9', '#2a7f8f', '#f4f1de'], 'linear', { ang: 160 }) },
	{ id: 'peach', name: 'Peach', g: gradientOf(['#ffd1b3', '#ff9a8b', '#ff6a88'], 'linear', { ang: 120 }) },
	{ id: 'night', name: 'Night sky', g: gradientOf(['#0b1026', '#1c2b5a', '#5b4b8a'], 'linear', { ang: 180 }) },
	{ id: 'ocean', name: 'Ocean', g: gradientOf(['#031d3a', '#0b5d8f', '#1fb8c9', '#1d3fae'], 'radial', { cx: 0.3, cy: 0.25, r: 1.1 }) },
	{ id: 'glow', name: 'Glow', g: gradientOf(['#fff4d6', '#ffb86b', '#3a1c2e'], 'radial', { cx: 0.5, cy: 0.4, r: 1 }) },
	{ id: 'studio', name: 'Studio', g: gradientOf(['#f2f2f0', '#cfd3d6', '#9aa3ab'], 'radial', { cx: 0.5, cy: 0.35, r: 1.2 }) },
	{ id: 'mono', name: 'Mono', g: gradientOf(['#0f1012', '#3a404a', '#8a93a0', '#16181d'], 'conic', { ang: 200 }) },
	{ id: 'prism', name: 'Prism', g: gradientOf(['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#9b5de5'], 'conic', { ang: 30 }) },
]

/** A gradient painted as a WebP data address, `w` × `h`; null where there's no canvas (tests, servers). */
export function gradientPicture(g: Gradient, w: number, h: number): string | null {
	if (typeof document === 'undefined') return null
	const c = document.createElement('canvas')
	c.width = w
	c.height = h
	const ctx = c.getContext('2d')
	if (!ctx) return null
	ctx.putImageData(new ImageData(paintGradient(g, w, h), w, h), 0, 0)
	return c.toDataURL('image/webp', 0.92)
}

/** The size a gradient is painted at when used. Mesh and liquid cost more per pixel and are soft, so they're painted smaller and stretched. */
const sizeOf = (g: Gradient): [number, number] => (g.type === 'freeform' || g.type === 'liquid' ? [1280, 800] : [1600, 1000])

/** Lets the page handle input between paints. A message, not a timer: browsers slow timers in background tabs to one a second. */
const breathe = () =>
	new Promise<void>((resolve) => {
		const { port1, port2 } = new MessageChannel()
		port1.onmessage = () => (port1.close(), resolve())
		port2.postMessage(null)
	})

/** Every gradient as an item with a small preview, painted one at a time; `use` paints the full size. */
async function previews(list: NamedGradient[]): Promise<SourceItem[]> {
	const out: SourceItem[] = []
	for (const n of list) {
		await breathe()
		const thumb = gradientPicture(n.g, 400, 250)
		if (thumb) out.push({ key: n.id, title: n.name, subtitle: GRADIENT_KIND[n.g.type], image: thumb, thumb, file: { width: 400, height: 250, type: 'image/webp' } })
	}
	return out
}

/** A source of `list`: previews painted the first time it's searched, full size when one is used. */
export function gradientSource(list: NamedGradient[] = GRADIENTS) {
	let painted: Promise<SourceItem[]> | null = null
	const full = new Map<string, SourceItem>()
	return defineSource({
		id: 'gradients',
		name: 'Gradients',
		icon: 'lucide:palette',
		group: 'Images',
		desc: 'Linear, radial, conic, mesh and liquid gradients, made on this device.',
		gives: ['pictures'],
		hosts: [],
		noun: 'gradient',
		hint: 'Search gradients',
		local: true,
		own: true,
		browse: true,
		async search(q) {
			const all = await (painted ??= previews(list))
			const text = q.text.trim().toLowerCase()
			const found = text ? all.filter((i) => [i.title, i.subtitle].some((t) => t?.toLowerCase().includes(text))) : all
			return { items: found, more: false, total: found.length }
		},
		async use(item) {
			const n = list.find((g) => g.id === item.key)
			if (!n) return
			const done = full.get(n.id)
			if (done) return done
			const [w, h] = sizeOf(n.g)
			const image = gradientPicture(n.g, w, h)
			if (!image) return
			const made = { ...item, image, file: { width: w, height: h, type: 'image/webp' } }
			full.set(n.id, made)
			return made
		},
	})
}

export const gradients = gradientSource()
