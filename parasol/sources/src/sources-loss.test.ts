// The one thing a person gives a source is its key: it's never said to be saved when it isn't, and a
// search that fails leaves it alone. (What a source finds is read from the web, not typed.)
import { afterEach, expect, it, vi } from 'vitest'
import { defineSource, saveSourceKey, setSourceHost, type SourcePlugin } from './core/plugin'
import { memoryKeyStore, type KeyStore } from './core/keys'

const books = defineSource({
	id: 'books',
	name: 'Books',
	icon: 'lucide:book',
	desc: 'Covers of books',
	group: 'Books',
	gives: ['pictures'],
	hosts: ['api.example.com'],
	auth: { send: { header: 'X-Key' }, steps: [], check: 'https://api.example.com/me' },
	search: async (_query, _page, ctx) => ctx.json('https://api.example.com/search'),
	get: async (_key, ctx) => ctx.json('https://api.example.com/one'),
} as SourcePlugin)

afterEach(() => (vi.unstubAllGlobals(), setSourceHost({ keys: memoryKeyStore() })))

it('a key that couldn’t be saved is told to the app', async () => {
	const full: KeyStore = { ...memoryKeyStore(), write: () => Promise.reject(new Error('Storage is full')) }
	setSourceHost({ keys: full })
	await expect(saveSourceKey('books', 'secret')).rejects.toThrow('Storage is full')
})

it('testing a key, a refused key and a failing search never change the one that’s saved', async () => {
	const keys = memoryKeyStore()
	setSourceHost({ keys })
	await saveSourceKey('books', 'good')
	for (const answer of [() => new Response('{}', { status: 401 }), () => new Response('nope', { status: 500 }), () => Promise.reject(new TypeError('offline'))]) {
		vi.stubGlobal('fetch', vi.fn(async () => answer()))
		await expect(books.key!.test('bad')).rejects.toThrow()
		await expect(books.search({ text: 'x' } as never, undefined as never)).rejects.toThrow()
		expect(await keys.read('books')).toBe('good')
	}
})

it('Refresh never answers with an empty item: one that’s gone or damaged throws or is null, so what’s kept stays', async () => {
	setSourceHost({ keys: memoryKeyStore() })
	await saveSourceKey('books', 'good')
	for (const body of ['{}', 'null', '[]', '{"title":7}']) {
		vi.stubGlobal('fetch', vi.fn(async () => new Response(body)))
		expect(await books.get!('one').catch((): null => null)).toBeNull()
	}
})
