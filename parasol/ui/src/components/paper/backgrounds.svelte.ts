/**
 * Paper mode's backgrounds: the pictures and colours a PaperDesk can show behind the sheet.
 * The kit ships one group, Paintings (public-domain landscapes in assets/paper); an app adds its
 * own groups with `addPaperBackgrounds`, and a picker lists `paperBackgrounds()`, which updates
 * when an app adds or removes some (the list is Svelte state).
 *
 *   const remove = addPaperBackgrounds([{ id: 'barbican-1', label: 'Lakeside', group: 'Barbican', src, thumb }])
 *   <PaperDesk image={paperBackground(settings.deskImage)} color={settings.deskColor} />
 */

/** A picture for the desk behind the sheet. `thumb` is a small copy for pickers (320px wide). */
export type PaperBackground = {
	id: string
	label: string
	src: string
	thumb: string
	credit?: string
	group: string
	width?: number
	height?: number
	/** A picture the person uploaded (the app's uploader adds it): listed under Uploads, not Paintings. */
	uploaded?: boolean
}

/** Keeps an uploaded picture (the app stores it, e.g. in IndexedDB, and adds it as a background). */
export type PaperUploader = (file: File) => Promise<PaperBackground | null>
let uploader = $state<PaperUploader | null>(null)

/**
 * Lets the Paper Background pickers take uploads: the app keeps the file and returns the
 * background it added (addPaperBackgrounds), and the pick uses its id. Without one, an upload
 * is a blob URL, gone after a reload.
 */
export function setPaperUploader(fn: PaperUploader | null): void {
	uploader = fn
}

/** The app's uploader, or null. */
export function paperUploader(): PaperUploader | null {
	return uploader
}

export { PAPER_DESK_COLORS, PAPER_DESK_DEFAULT_COLOR, type PaperDeskColor } from './desk-colors.palette'

/** A group of backgrounds in picker order, as `paperBackgrounds()` returns them. */
export type PaperBackgroundGroup = { group: string; backgrounds: PaperBackground[] }

/** The kit's own group's name. */
export const PAPER_PAINTINGS = 'Paintings'

// `new URL(…, import.meta.url)` with a literal path: Vite copies the file and rewrites the URL in
// an app that builds the package's source, and vitest resolves it to a file: URL.
// Credits as each picture's source page gives them (the museum's, or its Wikimedia Commons file).
const PAINTINGS: PaperBackground[] = [
	{
		id: 'painting-a-marine',
		label: 'A Marine',
		credit: 'George Inness',
		width: 1920,
		height: 1244,
		src: new URL('../../../assets/paper/a-marine-date-george-inness-american.webp', import.meta.url).href,
		thumb: new URL('../../../assets/paper/thumbs/a-marine-date-george-inness-american.webp', import.meta.url).href,
	},
	{
		id: 'painting-karwendelgebiet',
		label: 'Im Karwendelgebiet',
		credit: "Carl O'Lynch of Town",
		width: 1920,
		height: 1420,
		src: new URL('../../../assets/paper/carl-olynch-karwendelgebiet.webp', import.meta.url).href,
		thumb: new URL('../../../assets/paper/thumbs/carl-olynch-karwendelgebiet.webp', import.meta.url).href,
	},
	{
		id: 'painting-criccieth-castle',
		label: 'Coastal Scene with Criccieth Castle',
		credit: 'William Joseph King',
		width: 1920,
		height: 1130,
		src: new URL('../../../assets/paper/coastal-scene-criccieth-castle.webp', import.meta.url).href,
		thumb: new URL('../../../assets/paper/thumbs/coastal-scene-criccieth-castle.webp', import.meta.url).href,
	},
	{
		id: 'painting-landscape-with-sunset',
		label: 'Landscape with Sunset',
		credit: 'Louis Douzette',
		width: 1920,
		height: 1378,
		src: new URL('../../../assets/paper/landscape-with-sunset-douzette.webp', import.meta.url).href,
		thumb: new URL('../../../assets/paper/thumbs/landscape-with-sunset-douzette.webp', import.meta.url).href,
	},
	{
		id: 'painting-little-devils-bridge',
		label: "Little Devil's Bridge",
		credit: 'Frank Short, after J. M. W. Turner',
		width: 1920,
		height: 1333,
		src: new URL('../../../assets/paper/little-devils-bridge-frank-short.webp', import.meta.url).href,
		thumb: new URL('../../../assets/paper/thumbs/little-devils-bridge-frank-short.webp', import.meta.url).href,
	},
	{
		id: 'painting-starry-night',
		label: 'Starry Night',
		credit: 'Jean-François Millet',
		width: 1920,
		height: 1542,
		src: new URL('../../../assets/paper/starry-night-millet.webp', import.meta.url).href,
		thumb: new URL('../../../assets/paper/thumbs/starry-night-millet.webp', import.meta.url).href,
	},
	{
		id: 'painting-jessups-landing',
		label: "View near Jessup's Landing",
		credit: 'John Hill, after William Guy Wall',
		width: 1920,
		height: 1255,
		src: new URL('../../../assets/paper/view-near-jessups-landing.webp', import.meta.url).href,
		thumb: new URL('../../../assets/paper/thumbs/view-near-jessups-landing.webp', import.meta.url).href,
	},
].map((b) => ({ ...b, group: PAPER_PAINTINGS }))

/** The app's backgrounds, in the order added. State, so pickers follow additions. */
let added = $state<PaperBackground[]>([])

/** Every background: the kit's Paintings first, then the app's groups in the order they first appear. */
export function paperBackgrounds(): PaperBackgroundGroup[] {
	const groups = new Map<string, PaperBackground[]>([[PAPER_PAINTINGS, [...PAINTINGS]]])
	for (const b of added) {
		const list = groups.get(b.group)
		if (list) list.push(b)
		else groups.set(b.group, [b])
	}
	return [...groups].map(([group, backgrounds]) => ({ group, backgrounds }))
}

/**
 * Adds an app's backgrounds. Adding an id again replaces the earlier one in place (so calling it
 * twice, as a hot reload does, adds nothing new); a kit painting's id can't be taken. Returns a
 * function that removes the ones this call added.
 */
export function addPaperBackgrounds(list: PaperBackground[]): () => void {
	const kit = new Set(PAINTINGS.map((b) => b.id))
	const fresh = list.filter((b) => !kit.has(b.id))
	const next = [...added]
	for (const b of fresh) {
		const at = next.findIndex((x) => x.id === b.id)
		if (at >= 0) next[at] = { ...b }
		else next.push({ ...b })
	}
	added = next
	const ids = new Set(fresh.map((b) => b.id))
	return () => {
		added = added.filter((b) => !ids.has(b.id))
	}
}

/** The background with this id (the kit's or the app's), or null. */
export function paperBackground(id: string | null | undefined): PaperBackground | null {
	if (!id) return null
	const own = PAINTINGS.find((b) => b.id === id) ?? added.find((b) => b.id === id)
	if (own) return own
	// A picture picked from the web (a museum's, Commons'): its address is its id.
	return /^https:\/\//.test(id) ? { id, label: 'Image', src: id, thumb: id, group: 'Web' } : null
}
