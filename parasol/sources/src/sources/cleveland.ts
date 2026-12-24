/**
 * The Cleveland Museum of Art, with no key: https://openaccess-api.clevelandart.org/. It lists its
 * best known works before anything is typed, searches by text, and filters by kind of work,
 * department and century. Only works with a picture are listed, and every one is open access, CC0.
 * Its filters take one value each, so picking several asks once per value (a few at most) and mixes
 * the answers. The API doesn't answer browsers with the CORS header, so it asks through the app's
 * relay (`setSourceHost({ relay })`); its picture host sends none either, so downloading a picture
 * (not showing it) needs the relay too.
 */
import { defineSource, PAGE, type Field, type ItemProperty, type Query, type SourceItem } from '../core'


const PROPERTIES: ItemProperty[] = [
	{ id: 'artist', label: 'Artist' },
	{ id: 'date', label: 'Date' },
	{ id: 'medium', label: 'Medium' },
	{ id: 'type', label: 'Type' },
	{ id: 'department', label: 'Department' },
	{ id: 'place', label: 'Place' },
	{ id: 'style', label: 'Style' },
	{ id: 'credit', label: 'Credit line' }
]
const SHOWN = ['artist', 'date']

/** Centuries to filter by, each a "from:to" range of years (negative is BCE). */
const CENTURIES: { value: string; label: string }[] = [
	{ value: '-8000:-1', label: 'Before 1 CE' },
	{ value: '0:999', label: '1–999' },
	{ value: '1000:1399', label: '1000–1399' },
	...[15, 16, 17, 18, 19, 20, 21].map((c) => ({ value: `${(c - 1) * 100}:${c * 100 - 1}`, label: `${c}th century` }))
]
const centuryField: Field = { id: 'century', label: 'Century', values: CENTURIES }
const range = (v: string) => v.split(':').map(Number) as [number, number]

/** "Claude Monet (French, 1840–1926)" → "Claude Monet". */
const nameOf = (display: string | undefined | null) => display?.split('\n')[0].replace(/\s*\(.*$/, '').trim() || undefined


const CMA = 'https://openaccess-api.clevelandart.org/api/artworks'
/** The most requests one results page makes, when several values are picked. */
const CMA_ASKS = 6

type CmaImage = { url: string; width?: string; height?: string }
export type CmaArtwork = {
	id: number
	accession_number?: string
	title: string
	url?: string
	creation_date?: string | null
	creators?: { description?: string | null; role?: string | null }[]
	technique?: string | null
	type?: string | null
	department?: string | null
	culture?: string[] | null
	creditline?: string | null
	share_license_status?: string | null
	images?: { web?: CmaImage | null; print?: CmaImage | null } | null
}
const CMA_FIELDS = ['id', 'accession_number', 'title', 'url', 'creation_date', 'creators', 'technique', 'type', 'department', 'culture', 'creditline', 'share_license_status', 'images']

const CMA_TYPES = ['Painting', 'Print', 'Drawing', 'Photograph', 'Sculpture', 'Textile', 'Embroidery', 'Lace', 'Tapestry', 'Garment', 'Ceramic', 'Glass', 'Metalwork', 'Silver', 'Enamel', 'Jewelry', 'Ivory', 'Lacquer', 'Furniture and woodwork', 'Arms and Armor', 'Manuscript', 'Bound Volume', 'Calligraphy', 'Coins', 'Amulets']
const CMA_DEPARTMENTS = ['European Painting and Sculpture', 'Modern European Painting and Sculpture', 'American Painting and Sculpture', 'Prints', 'Drawings', 'Photography', 'Chinese Art', 'Japanese Art', 'Korean Art', 'Indian and Southeast Asian Art', 'Islamic Art', 'Egyptian and Ancient Near Eastern Art', 'Greek and Roman Art', 'Medieval Art', 'African Art', 'Art of the Americas', 'Oceania', 'Decorative Art and Design', 'Textiles']
const cmaFields: Field[] = [
	{ id: 'type', label: 'Type', values: CMA_TYPES.map((t) => ({ value: t, label: t })) },
	{ id: 'department', label: 'Department', values: CMA_DEPARTMENTS.map((d) => ({ value: d, label: d })) },
	centuryField
]

/** An artwork as an item, with its web picture as the thumbnail and its print one for cells. */
export function cmaItem(a: CmaArtwork): SourceItem | null {
	const web = a.images?.web?.url
	if (!web) return null
	const page = a.url || `https://www.clevelandart.org/art/${a.accession_number ?? a.id}`
	const artist = nameOf(a.creators?.find((c) => !c.role || c.role === 'artist')?.description ?? a.creators?.[0]?.description)
	const print = a.images?.print?.url
	return {
		key: String(a.id),
		title: a.title || 'Untitled',
		subtitle: [artist, a.creation_date].filter(Boolean).join(' · '),
		thumb: web,
		image: print || web,
		...(print ? { backup: web } : {}),
		page,
		credit: { text: 'Cleveland Museum of Art', url: page, ...(a.share_license_status === 'CC0' ? { license: 'CC0' } : {}) },
		raw: {
			id: a.id,
			title: a.title,
			artist,
			date: a.creation_date || undefined,
			medium: a.technique || undefined,
			type: a.type || undefined,
			department: a.department || undefined,
			place: a.culture?.[0] || undefined,
			credit: a.creditline || undefined,
			accession: a.accession_number
		}
	}
}

/**
 * The searches one results page makes: one per mix of picked values, since each filter takes one
 * value, up to CMA_ASKS of them.
 */
export function cmaAsks(q: Query, page: number): URL[] {
	const f = q.filters
	const pick = (id: string) => (f[id]?.length ? f[id] : [undefined])
	const mixes = pick('type').flatMap((type) => pick('department').flatMap((department) => pick('century').map((century) => ({ type, department, century }))))
	return mixes.slice(0, CMA_ASKS).map(({ type, department, century }) => {
		const u = new URL(`${CMA}/`)
		const p = u.searchParams
		p.set('has_image', '1')
		p.set('cc0', '1')
		if (q.collection === 'highlights') p.set('highlight', '1')
		const text = q.text.trim()
		if (text) p.set('q', text)
		if (type) p.set('type', type)
		if (department) p.set('department', department)
		if (century) {
			const [from, to] = range(century)
			p.set('created_after', String(from))
			p.set('created_before', String(to))
		}
		p.set('skip', String(page * PAGE))
		p.set('limit', String(PAGE))
		p.set('fields', CMA_FIELDS.join(','))
		return u
	})
}

export const cleveland = defineSource({
	id: 'cleveland',
	proxy: true,
	name: 'Cleveland Museum of Art',
	short: 'Cleveland',
	desc: 'Open access artworks from every era, all CC0',
	group: 'Art',
	noun: 'artwork',
	hint: 'Search artworks or artists',
	aspect: 1,
	icon: 'lucide:frame',
	gives: ['pictures'],
	hosts: ['openaccess-api.clevelandart.org'],
	browse: true,
	collectionLabel: 'Collection',
	properties: PROPERTIES.filter((p) => p.id !== 'style'),
	shown: SHOWN,
	async collections() {
		return [
			{ id: 'highlights', name: 'Highlights', browse: true, fields: cmaFields },
			{ id: 'all', name: 'All artworks', browse: true, fields: cmaFields }
		]
	},
	async search(q, page, { json }) {
		const answers = await Promise.all(cmaAsks(q, page).map((u) => json<{ info: { total: number }; data: CmaArtwork[] }>(u.toString())))
		// Mixed in turn, so each picked value shows near the top.
		const items: SourceItem[] = []
		const seen = new Set<string>()
		for (let n = 0; n < PAGE; n++)
			for (const a of answers) {
				const item = a.data[n] && cmaItem(a.data[n])
				if (item && !seen.has(item.key)) items.push(item), seen.add(item.key)
			}
		const total = answers.reduce((sum, a) => sum + a.info.total, 0)
		return { items, more: answers.some((a) => (page + 1) * PAGE < a.info.total), total }
	},
	async get(key, { json }) {
		const r = await json<{ data: CmaArtwork | null }>(`${CMA}/${encodeURIComponent(key)}?fields=${CMA_FIELDS.join(',')}`, { missing: { data: null } })
		return r.data ? cmaItem(r.data) : null
	}
})
