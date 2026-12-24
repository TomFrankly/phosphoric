// Icon values (one shape for a set's icon, an emoji or a picture), the name search, and the
// sources: an Iconify set from the app's copy, the kit's emoji (and an app's own list, or Iconify's), and Recent.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { iconKey, iconLabel, iconOf, iconText, isEmoji, sameIcon } from './value'
import { searchNames } from '../source-browser/find'
import { clearRecentIcons, emoji, emojiFromCodes, iconifySet, iconSourceFor, iconSources, isPixelArt, noteRecentIcon, noteShownIconSources, recentIconList, recentIcons, setIconSources, type IconSource } from './sources'

describe('iconOf', () => {
	it('reads a string as an icon, an emoji or a picture', () => {
		expect(iconOf('lucide:house')).toEqual({ type: 'icon', name: 'lucide:house' })
		expect(iconOf('🚀')).toEqual({ type: 'emoji', emoji: '🚀' })
		expect(iconOf('👨‍👩‍👧')).toEqual({ type: 'emoji', emoji: '👨‍👩‍👧' })
		expect(iconOf('🇳🇴')).toEqual({ type: 'emoji', emoji: '🇳🇴' })
		expect(iconOf('https://example.com/a.png')).toEqual({ type: 'picture', src: 'https://example.com/a.png' })
	})

	it('is null for anything else', () => {
		for (const bad of ['', 'house', 'http://example.com/a.png', 'javascript:alert(1)', '🚀🚀', 'Lucide:House', 42, null, { type: 'icon', name: 'x' }, { type: 'picture', src: 'http://x' }])
			expect(iconOf(bad)).toBeNull()
	})

	it('keeps a valid color and drops an unknown one', () => {
		expect(iconOf({ type: 'icon', name: 'tabler:home', color: 'blue' })).toEqual({ type: 'icon', name: 'tabler:home', color: 'blue' })
		expect(iconOf({ type: 'icon', name: 'tabler:home', color: 'chartreuse' })).toEqual({ type: 'icon', name: 'tabler:home' })
	})

	it('keeps an emoji’s background hue, drops an unknown one, and keys it as the same emoji', () => {
		expect(iconOf({ type: 'emoji', emoji: '🚀', background: 'blue' })).toEqual({ type: 'emoji', emoji: '🚀', background: 'blue' })
		expect(iconOf({ type: 'emoji', emoji: '🚀', label: 'Rocket', background: 'chartreuse' })).toEqual({ type: 'emoji', emoji: '🚀', label: 'Rocket' })
		expect(iconKey({ type: 'emoji', emoji: '🚀', background: 'blue' })).toBe(iconKey({ type: 'emoji', emoji: '🚀' }))
		expect(iconText({ type: 'emoji', emoji: '🚀', background: 'blue' })).toBe('🚀')
	})

	it('writes one back as text, and keys it apart from its color', () => {
		expect(iconText({ type: 'icon', name: 'lucide:house', color: 'red' })).toBe('lucide:house')
		expect(sameIcon({ type: 'icon', name: 'lucide:house', color: 'red' }, { type: 'icon', name: 'lucide:house' })).toBe(true)
		expect(iconKey({ type: 'emoji', emoji: '🚀' })).not.toBe(iconKey({ type: 'icon', name: 'lucide:rocket' }))
		expect(iconLabel({ type: 'icon', name: 'lucide:house-plus' })).toBe('House plus')
		expect(isEmoji('a')).toBe(false)
	})

	it('an emoji kept without its emoji-look character is the same icon', () => {
		expect(sameIcon({ type: 'emoji', emoji: '👁' }, { type: 'emoji', emoji: '👁\uFE0F' })).toBe(true)
	})
})

describe('searchNames', () => {
	const items = [{ name: 'home-bolt' }, { name: 'home' }, { name: 'arrow-big-up' }, { name: 'trash', words: ['bin', 'garbage'] }, { name: 'grinning-face', tags: ['smileys', 'emotion'] }, { name: 'binary' }]
	const names = (q: string) => searchNames(items, q).map((i) => i.name)

	it('puts names that start with the query first, shortest first', () => {
		expect(names('home')).toEqual(['home', 'home-bolt'])
	})
	it('finds every word of a name', () => {
		expect(names('arrow up')).toEqual(['arrow-big-up'])
	})
	it('finds other words after names', () => {
		expect(names('bin')).toEqual(['binary', 'trash'])
	})
	it('matches a group only by a whole word', () => {
		expect(names('smileys')).toEqual(['grinning-face'])
		expect(names('smi')).toEqual([])
	})
})

describe('sources', () => {
	afterEach(() => vi.unstubAllGlobals())

	it('an Iconify set from the app’s copy lists its icons and finds them by alias', async () => {
		const set = iconifySet({
			prefix: 'demo',
			name: 'Demo',
			icon: 'lucide:box',
			load: async () => ({ default: { prefix: 'demo', icons: { house: { body: '<path/>' }, secret: { body: '', hidden: true } }, aliases: { home: { parent: 'house' } } } }),
		})
		await set.load!()
		const all = (await set.search('', 0, new AbortController().signal)).groups.flatMap((g) => g.items.map((i) => i.value))
		expect(all).toEqual([{ type: 'icon', name: 'demo:house' }])
		expect((await set.search('home', 0, new AbortController().signal)).groups[0].items[0].label).toBe('House')
	})

	const shown = async (src: IconSource, q = '') => (await src.search(q, 0, new AbortController().signal)).groups

	it('emoji are the kit’s own list, with no request: Unicode’s order, no skin tones, found by name and other words', async () => {
		const asked = vi.fn()
		vi.stubGlobal('fetch', asked)
		const src = emoji()
		await src.load!()
		expect(asked).not.toHaveBeenCalled()
		const list = (await import('../../assets/emoji/emoji.json')).default.groups
		expect(list.map((g) => g.label)).toEqual(['Smileys & Emotion', 'People & Body', 'Animals & Nature', 'Food & Drink', 'Travel & Places', 'Activities', 'Objects', 'Symbols', 'Flags'])
		const all = list.flatMap((g) => g.emoji.map((e) => e.split('|')))
		expect(all.length).toBeGreaterThan(1900)
		expect(new Set(all.map(([e]) => e)).size).toBe(all.length)
		// Each can be kept as an icon, has a name, and is no skin tone variant.
		expect(all.filter(([e, name]) => !name || !iconOf(e) || /[\u{1F3FB}-\u{1F3FF}]/u.test(e))).toEqual([])
		expect((await shown(src))[0].items[0]).toEqual({ value: { type: 'emoji', emoji: '😀', label: 'Grinning face' }, label: 'Grinning face' })
		const first = async (q: string) => (await shown(src, q))[0]?.items[0]?.label
		expect(await first('rocket')).toBe('Rocket')
		expect(await first('flag norway')).toBe('Flag: Norway')
		expect(await first('womans hat')).toBe('Woman’s hat')
		expect(await first('pinata')).toBe('Piñata')
		expect(await first('piñata')).toBe('Piñata')
		expect((await shown(src, 'launch'))[0].items.map((i) => i.label)).toContain('Rocket')
	})

	it('emoji from an app’s own list, in its groups’ order', async () => {
		const src = emoji({ load: async () => ({ default: [{ emoji: '🎉', name: 'konfetti', group: 'Feste', words: ['party'] }, { emoji: '🚀', name: 'rakete', group: 'Reisen' }] }) })
		await src.load!()
		expect((await shown(src)).map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([['Feste', ['Konfetti']], ['Reisen', ['Rakete']]])
		expect((await shown(src, 'party'))[0].items[0].value).toEqual({ type: 'emoji', emoji: '🎉', label: 'Konfetti' })
	})

	it('with `set` or `api`, emoji come from an Iconify server’s chars map, in Unicode’s group order, without skin tones', async () => {
		const reply = {
			prefix: 'noto',
			categories: { Flags: ['flag-norway'], 'Smileys & Emotion': ['grinning-face', 'waving-hand-light-skin-tone'], Symbols: ['red-heart'] },
			chars: { '1f600': 'grinning-face', '1f1f3-1f1f4': 'flag-norway', '2764': 'red-heart', '1f44b-1f3fb': 'waving-hand-light-skin-tone' },
		}
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(reply))))
		const src = emoji({ set: 'noto' })
		await src.load!()
		const { groups } = await src.search('', 0, new AbortController().signal)
		expect(groups.map((g) => g.label)).toEqual(['Smileys & Emotion', 'Symbols', 'Flags'])
		expect(groups[0].items).toEqual([{ value: { type: 'emoji', emoji: '😀', label: 'Grinning face' }, label: 'Grinning face' }])
		expect(groups[1].items[0].value).toEqual({ type: 'emoji', emoji: '❤️', label: 'Red heart' })
		expect(emojiFromCodes('zz')).toBeNull()
	})

	it('a source that can’t reach its library says so, and tries again next time', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
		const src = emoji({ set: 'retry-test' })
		await expect(src.load!()).rejects.toThrow('Couldn’t reach the icon library')
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ prefix: 'x', categories: {}, chars: {} }))))
		await expect(src.load!()).resolves.toBeUndefined()
	})
})

describe('iconSourceFor', () => {
	const set = (id: string, prefix: string): IconSource => ({ id, name: id, icon: 'lucide:box', owns: (key) => key.startsWith(prefix), search: async () => ({ groups: [] }) })
	const sources = [recentIcons, set('lucide', 'icon:lucide:'), set('emoji', 'emoji:'), set('iconify', '\0')]

	it('names the source that has the icon, Recent aside; Iconify for a set none lists; null for a picture of your own', () => {
		expect(iconSourceFor({ type: 'icon', name: 'lucide:house', color: 'red' }, sources)).toBe('lucide')
		expect(iconSourceFor({ type: 'emoji', emoji: '🚀' }, sources)).toBe('emoji')
		expect(iconSourceFor({ type: 'icon', name: 'mdi:home' }, sources)).toBe('iconify')
		expect(iconSourceFor({ type: 'icon', name: 'mdi:home' }, sources.slice(0, 3))).toBeNull()
		expect(iconSourceFor({ type: 'picture', src: 'https://example.com/a.png' }, sources)).toBeNull()
		expect(iconSourceFor(null, sources)).toBeNull()
	})
})

describe('isPixelArt', () => {
	const sprites: IconSource = { id: 'sprites', name: 'Sprites', icon: 'lucide:gamepad-2', pixelArt: true, owns: (key) => key.startsWith('picture:/sprites/'), search: async () => ({ groups: [] }) }
	const art: IconSource = { id: 'art', name: 'Art', icon: 'lucide:image', owns: (key) => key.startsWith('picture:/art/'), search: async () => ({ groups: [] }) }

	it('is true only for a picture whose source says pixelArt, from the app’s sources or an open picker’s', () => {
		const before = iconSources()
		setIconSources([...before, art])
		expect(isPixelArt({ type: 'picture', src: '/sprites/25.png' })).toBe(false)
		const forget = noteShownIconSources([sprites])
		expect(isPixelArt({ type: 'picture', src: '/sprites/25.png' })).toBe(true)
		expect(isPixelArt({ type: 'picture', src: '/art/25.png' })).toBe(false)
		expect(isPixelArt({ type: 'icon', name: 'lucide:house' })).toBe(false)
		expect(isPixelArt(null)).toBe(false)
		forget()
		setIconSources([...before, sprites])
		expect(isPixelArt({ type: 'picture', src: '/sprites/25.png' })).toBe(true)
		setIconSources(before)
	})
})

describe('Recent', () => {
	beforeEach(() => clearRecentIcons())

	it('keeps the latest first, once per icon whatever its color, and not a page-long upload', () => {
		noteRecentIcon({ type: 'icon', name: 'lucide:house' })
		noteRecentIcon({ type: 'emoji', emoji: '🚀' })
		noteRecentIcon({ type: 'icon', name: 'lucide:house', color: 'blue' })
		noteRecentIcon({ type: 'picture', src: 'blob:http://x/1' })
		expect(recentIconList()).toEqual([{ type: 'icon', name: 'lucide:house', color: 'blue' }, { type: 'emoji', emoji: '🚀' }])
		expect(JSON.parse(localStorage.getItem('parasol:recent-icons')!)).toHaveLength(2)
	})

	it('is searched like any source', async () => {
		noteRecentIcon({ type: 'icon', name: 'lucide:house' })
		noteRecentIcon({ type: 'emoji', emoji: '🚀', label: 'Rocket' })
		const found = (await recentIcons.search('rock', 0, new AbortController().signal)).groups
		expect(found[0].items.map((i) => i.label)).toEqual(['Rocket'])
	})
})
