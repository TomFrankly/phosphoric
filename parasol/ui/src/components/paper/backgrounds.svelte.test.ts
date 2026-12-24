// Paper backgrounds: the kit's Paintings, an app's own groups after them, lookup by id, and the
// list following additions (it's Svelte state, so a picker updates).
import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { addPaperBackgrounds, paperBackground, paperBackgrounds, PAPER_DESK_COLORS, PAPER_PAINTINGS, type PaperBackground } from './index'

const removers: (() => void)[] = []
afterEach(() => {
	while (removers.length) removers.pop()!()
})
const add = (list: PaperBackground[]) => {
	const remove = addPaperBackgrounds(list)
	removers.push(remove)
	return remove
}
const bg = (id: string, group: string, label = id): PaperBackground => ({ id, label, group, src: `/${id}.jpg`, thumb: `/${id}-t.jpg` })

describe('paper backgrounds', () => {
	it('has the kit paintings first, each with a picture and a thumb from assets/paper', () => {
		const [first, ...rest] = paperBackgrounds()
		expect(rest).toEqual([])
		expect(first.group).toBe(PAPER_PAINTINGS)
		expect(first.backgrounds).toHaveLength(7)
		for (const b of first.backgrounds) {
			expect(b.src).toMatch(/assets\/paper\/[a-z-]+\.webp$/)
			expect(b.thumb).toMatch(/assets\/paper\/thumbs\/[a-z-]+\.webp$/)
			expect(b.label).toBeTruthy()
		}
		expect(first.backgrounds.map((b) => b.label)).toContain('Starry Night')
		expect(paperBackground('painting-starry-night')?.credit).toBe('Jean-François Millet')
		expect(paperBackground('painting-karwendelgebiet')?.credit).toBe("Carl O'Lynch of Town")
		expect(paperBackground('painting-criccieth-castle')?.credit).toBe('William Joseph King')
		expect(paperBackground('painting-jessups-landing')?.credit).toBe('John Hill, after William Guy Wall')
	})

	it("adds an app's groups after Paintings, in the order they first appear", () => {
		add([bg('b1', 'Barbican'), bg('s1', 'Seaside'), bg('b2', 'Barbican')])
		expect(paperBackgrounds().map((g) => g.group)).toEqual([PAPER_PAINTINGS, 'Barbican', 'Seaside'])
		expect(paperBackgrounds()[1].backgrounds.map((b) => b.id)).toEqual(['b1', 'b2'])
	})

	it('is idempotent by id: adding again replaces in place', () => {
		add([bg('b1', 'Barbican', 'Old')])
		add([bg('b1', 'Barbican', 'New')])
		const barbican = paperBackgrounds().find((g) => g.group === 'Barbican')!
		expect(barbican.backgrounds.map((b) => b.label)).toEqual(['New'])
		expect(paperBackground('b1')?.label).toBe('New')
	})

	it("can't take a kit painting's id", () => {
		add([bg('painting-starry-night', 'Mine', 'Not Millet')])
		expect(paperBackground('painting-starry-night')?.label).toBe('Starry Night')
		expect(paperBackgrounds().map((g) => g.group)).toEqual([PAPER_PAINTINGS])
	})

	it('removes what one call added', () => {
		const remove = add([bg('b1', 'Barbican')])
		add([bg('s1', 'Seaside')])
		remove()
		expect(paperBackground('b1')).toBeNull()
		expect(paperBackgrounds().map((g) => g.group)).toEqual([PAPER_PAINTINGS, 'Seaside'])
	})

	it('looks one up, or null', () => {
		add([bg('b1', 'Barbican')])
		expect(paperBackground('b1')?.group).toBe('Barbican')
		expect(paperBackground('nope')).toBeNull()
		expect(paperBackground(null)).toBeNull()
	})

	it('is reactive: an effect reading the list runs again when an app adds some', () => {
		const seen: number[] = []
		const stop = $effect.root(() => {
			$effect(() => {
				seen.push(paperBackgrounds().length)
			})
		})
		flushSync()
		add([bg('b1', 'Barbican')])
		flushSync()
		stop()
		expect(seen).toEqual([1, 2])
	})

	it('has the desk colors, Warm gray first', () => {
		expect(PAPER_DESK_COLORS.light[0]).toEqual({ label: 'Warm gray', value: '#d4d0cc' })
		expect(PAPER_DESK_COLORS.light).toHaveLength(8)
		expect(PAPER_DESK_COLORS.dark).toHaveLength(8)
	})
})
