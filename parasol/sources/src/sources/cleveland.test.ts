import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleveland, cmaItem, type CmaArtwork } from './cleveland'
import { PAGE } from '../core'
import { setSourceHost, type RelayRequest } from '../core'

/** A relay that answers each address with `answer`, keeping every address it was asked for. The
 * source asks through the app’s relay; it never calls fetch itself. */
function api(answer: (u: URL) => unknown) {
	const asked: URL[] = []
	vi.stubGlobal('fetch', vi.fn(() => { throw new Error('called fetch') }))
	setSourceHost({
		relay: async (req: RelayRequest) => {
			const u = new URL(req.url)
			asked.push(u)
			const reply = answer(u)
			return reply instanceof Response ? reply : new Response(JSON.stringify(reply))
		}
	})
	return asked
}

afterEach(() => {
	vi.unstubAllGlobals()
	setSourceHost({ relay: undefined })
})

const CDN = 'https://openaccess-cdn.clevelandart.org'
const cma = (id: number, extra: Partial<CmaArtwork> = {}): CmaArtwork => ({
	id,
	accession_number: `1958.${id}`,
	title: `Work ${id}`,
	url: `https://clevelandart.org/art/1958.${id}`,
	creation_date: 'c. 1868–73',
	creators: [{ description: 'Claude Monet (French, 1840–1926)', role: 'artist' }],
	technique: 'oil on fabric',
	type: 'Painting',
	department: 'Modern European Painting and Sculpture',
	culture: ['France'],
	share_license_status: 'CC0',
	images: { web: { url: `${CDN}/${id}_web.jpg` }, print: { url: `${CDN}/${id}_print.jpg` } },
	...extra
})
const page = (data: CmaArtwork[], total = data.length) => ({ info: { total }, data })

describe('Cleveland Museum of Art source', () => {
	it('reads an artwork as an item with its web and print pictures', () => {
		expect(cmaItem(cma(39))).toMatchObject({
			key: '39',
			subtitle: 'Claude Monet · c. 1868–73',
			thumb: `${CDN}/39_web.jpg`,
			image: `${CDN}/39_print.jpg`,
			backup: `${CDN}/39_web.jpg`,
			page: 'https://clevelandart.org/art/1958.39',
			credit: { text: 'Cleveland Museum of Art', license: 'CC0' },
			raw: { artist: 'Claude Monet', medium: 'oil on fabric', place: 'France', type: 'Painting' }
		})
		expect(cmaItem(cma(1, { images: { web: { url: `${CDN}/1_web.jpg` } } }))!.image).toBe(`${CDN}/1_web.jpg`)
		expect(cmaItem(cma(2, { images: null }))).toBeNull()
	})

	it('browses highlights with skip and limit', async () => {
		const asked = api(() => page([cma(1), cma(2)], 60))
		const r = await cleveland.search({ text: '', collection: 'highlights', filters: {} }, 1)
		expect(r).toMatchObject({ more: true, total: 60 })
		expect(Object.fromEntries(asked[0].searchParams)).toMatchObject({ has_image: '1', cc0: '1', highlight: '1', skip: '24', limit: '24' })
		expect(asked[0].searchParams.get('q')).toBeNull()
		expect((await cleveland.search({ text: '', collection: 'highlights', filters: {} }, 2)).more).toBe(false)
	})

	it('asks once per picked value and mixes the answers in turn', async () => {
		const asked = api((u) => (u.searchParams.get('type') === 'Painting' ? page([cma(1), cma(2), cma(3)], 3) : page([cma(11), cma(2)], 40)))
		const r = await cleveland.search({ text: 'monet', collection: 'all', filters: { type: ['Painting', 'Print'], century: ['1800:1899'] } }, 0)
		expect(asked.map((u) => u.searchParams.get('type'))).toEqual(['Painting', 'Print'])
		expect(Object.fromEntries(asked[0].searchParams)).toMatchObject({ q: 'monet', created_after: '1800', created_before: '1899', skip: '0' })
		expect(asked[0].searchParams.get('highlight')).toBeNull()
		expect(r.items.map((i) => i.key)).toEqual(['1', '11', '2', '3'])
		expect(r).toMatchObject({ more: true, total: 43 })
	})

	it('gets one artwork again, or nothing once it is gone', async () => {
		api((u) => (u.pathname.endsWith('/5') ? { data: cma(5) } : new Response('{"detail":"Artwork not found"}', { status: 404 })))
		expect((await cleveland.get!('5'))!.key).toBe('5')
		expect(await cleveland.get!('6')).toBeNull()
	})
})
