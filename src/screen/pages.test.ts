import { beforeEach, expect, test } from 'vitest'
import { LocalPages, toDoc, toText } from './pages'
import { SAMPLES } from './samples'

const kept = new Map<string, string>()
const storage = { getItem: (k: string): string | null => kept.get(k) ?? null, setItem: (k: string, v: string): void => void kept.set(k, v), removeItem: (k: string): void => void kept.delete(k) }
beforeEach(() => kept.clear())

test('a first visit finds the samples, and deleting them all lasts', async () => {
	const pages = new LocalPages(storage)
	expect((await pages.list()).map((p) => p.name)).toEqual(SAMPLES.map((s) => s.name))
	for (const page of await pages.list()) await pages.remove(page.id)
	expect(await new LocalPages(storage).list()).toEqual([])
})

test('a page written is read back by a later visit', async () => {
	const pages = new LocalPages(storage)
	const { id } = await pages.create('log')
	await pages.write(id, toDoc('# Log\n\nOne **bold** line.'))
	expect(toText(await new LocalPages(storage).read(id)).trim()).toBe('# Log\n\nOne **bold** line.')
})

test('no two pages share a name', async () => {
	const pages = new LocalPages(storage)
	const a = await pages.create('log')
	const b = await pages.create('LOG.md')
	expect([a.name, b.name]).toEqual(['log.md', 'LOG-2.md'])
	await pages.rename(b.id, 'LOG-2')
	expect((await pages.list()).find((p) => p.id === b.id)?.name).toBe('LOG-2.md')
})

test('a save that comes after a delete doesn’t bring the page back', async () => {
	const pages = new LocalPages(storage)
	const { id } = await pages.create('gone')
	await pages.remove(id)
	await pages.write(id, toDoc('still here'))
	expect(await pages.read(id)).toBeNull()
})

test('the samples come through the editor’s document unchanged', () => {
	for (const { text } of SAMPLES) expect(toText(toDoc(text)).trim()).toBe(text.trim())
})
