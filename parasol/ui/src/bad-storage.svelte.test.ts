/**
 * The kit's own remembered settings with something broken in storage: another app's value under the
 * same key, an older or newer version's shape, half a write. The app has to open all the same, or
 * a person can't reach what they made in it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const BAD = ['', 'null', '[]', '{}', '1', '"text"', 'true', '{"a":1', '[null]', '{"a":null}', '{"a":[]}', '{"a":{"b":null}}', '[[],{}]']

/** Each key's reader, as an app uses it at start. A `{"field":null}` for each of its fields is tried too. */
const STORES: { key: string; fields?: string[]; open: () => Promise<unknown> }[] = [
	{ key: 't:theme', fields: ['choice'], open: async () => new (await import('./theme.svelte')).ThemeState({ key: 't:theme' }).shown },
	{ key: 't:look', fields: ['layout', 'grain', 'sidebarTone', 'sidebar'], open: async () => new (await import('./look.svelte')).LookState({ key: 't:look' }).current },
	{
		key: 'parasol:writing',
		fields: ['text', 'view', 'focus', 'hemingway', 'paper', 'teleprompter'],
		open: async () => {
			const { writingSetting, writingModes, pageText, pageDesk } = await import('./components/writing/setting.svelte')
			writingSetting.clamp()
			writingModes.set('a', 'paper', true)
			return [writingSetting.text.width, writingSetting.paper.effects, writingModes.on('a', 'paper'), pageText.text('a'), pageDesk.of('a')]
		},
	},
	{ key: 't:targets', open: async () => (await import('./components/writing/length-target.svelte')).lengthTargets('t:targets').of('a') },
	{
		key: 't:sessions',
		fields: ['on', 'pages'],
		open: async () => {
			const log = (await import('./components/writing/page-timer.svelte')).localSessionLog('t:sessions')
			log.startedOn()
			log.of('a')
			return log.add('a', { startedAt: '', endedAt: '', minutes: 1, seconds: 1, completed: true })
		},
	},
	{ key: 'parasol:paper-focus', open: async () => (await import('./components/paper/paper-focus.svelte')).paperFocus.of('a') },
	{ key: 'parasol:recent-icons', open: async () => (await import('./icon-value/sources')).recentIconList() },
	{
		key: 't:tips',
		open: async () => {
			const tips = new (await import('./tips.svelte')).Tips('t:tips')
			return [tips.on('a'), tips.seen('a', 'b'), tips.see('a', 'b')]
		},
	},
]

beforeEach(() => void vi.resetModules())
afterEach(() => localStorage.clear())

describe('the app opens whatever is in storage', () => {
	for (const { key, fields = [], open } of STORES) {
		it(key, async () => {
			const broke: string[] = []
			for (const raw of [...BAD, ...fields.flatMap((f) => ['null', '[]', '{}', '1', '"x"'].map((v) => `{"${f}":${v}}`))]) {
				vi.resetModules()
				localStorage.clear()
				if (key === 'parasol:writing') for (const k of await writingKeys()) localStorage.setItem(k, raw)
				else localStorage.setItem(key, raw)
				vi.resetModules()
				try {
					await open()
					;(await import('svelte')).flushSync()
				} catch (error) {
					broke.push(`${raw} → ${error}`)
				}
			}
			expect(broke).toEqual([])
		})
	}
})

async function writingKeys() {
	const m = await import('./components/writing/setting.svelte')
	return [m.WRITING_SETTING_KEY, m.WRITING_PAGES_KEY, m.WRITING_PAGE_TEXT_KEY, m.WRITING_PAGE_DESK_KEY]
}

describe('two tabs, one after the other', () => {
	/** Svelte's own, of the modules this test loaded. */
	const settle = async () => (await import('svelte')).flushSync()
	const session = (minutes: number) => ({ startedAt: '2026-01-01T10:00:00Z', endedAt: '2026-01-01T10:25:00Z', minutes, seconds: minutes * 60, completed: true })

	it('a writing session finished in one stays when the other finishes one', async () => {
		const { localSessionLog } = await import('./components/writing/page-timer.svelte')
		const [a, b] = [localSessionLog('t:log'), localSessionLog('t:log')]
		a.add('one', session(25))
		await settle()
		b.add('two', session(10))
		await settle()
		expect(Object.keys(JSON.parse(localStorage.getItem('t:log')!).pages)).toEqual(['one', 'two'])
	})

	it('a length target set in one stays when the other sets one', async () => {
		const { lengthTargets } = await import('./components/writing/length-target.svelte')
		const [a, b] = [lengthTargets('t:len'), lengthTargets('t:len')]
		a.set('one', 1200)
		await settle()
		b.set('two', 500)
		await settle()
		expect(JSON.parse(localStorage.getItem('t:len')!)).toEqual({ one: 1200, two: 500 })
	})
})
