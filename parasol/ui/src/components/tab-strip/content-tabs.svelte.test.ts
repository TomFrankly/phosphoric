import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { ContentTabs, keepTabs, keptTabs } from './content-tabs.svelte'

const docs = (t: ContentTabs) => t.layout.group.tabs.tabs.map((x) => x.doc).join(',')

describe('ContentTabs', () => {
	it('shows in the active tab, and jumps to a tab that has the document already', () => {
		const t = new ContentTabs()
		expect(t.show('a')).toBe('here')
		t.openNew('b')
		expect(docs(t)).toBe('a,b')
		expect(t.show('c')).toBe('here')
		expect(docs(t)).toBe('a,c')
		expect(t.show('a')).toBe('jumped')
		expect(t.doc).toBe('a')
		expect(docs(t)).toBe('a,c')
	})

	it('opens a new tab after the open one, or goes to the one it has; background stays put', () => {
		const t = new ContentTabs()
		t.openNew('a')
		t.openNew('b')
		expect(t.openNew('a')).toBe('jumped')
		expect(t.doc).toBe('a')
		expect(t.openNew('c', true)).toBe('background')
		expect(t.doc).toBe('a')
		expect(docs(t)).toBe('a,c,b')
	})

	it('with switchToTab false, opens as a browser does: here in the active tab, or in a new one, though a tab has it', () => {
		const t = new ContentTabs({ switchToTab: false })
		expect(t.show('a')).toBe('here')
		expect(t.openNew('b')).toBe('new')
		expect(t.show('a')).toBe('here')
		expect(docs(t)).toBe('a,a')
		expect(t.openNew('a')).toBe('new')
		expect(docs(t)).toBe('a,a,a')
		expect(t.openNew('a', true)).toBe('background')
		expect(t.layout.group.tabs.tabs.length).toBe(4)
		// The default still switches.
		const s = new ContentTabs()
		s.show('a')
		s.openNew('b')
		expect(s.show('a')).toBe('jumped')
		expect(s.openNew('b')).toBe('jumped')
		expect(docs(s)).toBe('a,b')
	})

	it('opens to the side in a new group, then in that group', () => {
		const t = new ContentTabs()
		t.show('a')
		const g = t.openSide('b')
		expect(t.layout.groups.length).toBe(2)
		expect(t.layout.activeId).toBe(g)
		t.layout.focus(t.layout.groups[0].id)
		t.openSide('c')
		expect(t.layout.groups.length).toBe(2)
		expect(t.layout.groups[1].tabs.tabs.map((x) => x.doc)).toEqual(['b', 'c'])
	})

	it('steps round the ends', () => {
		const t = new ContentTabs()
		for (const d of ['a', 'b', 'c']) t.openNew(d)
		t.step(1)
		expect(t.doc).toBe('a')
		t.step(-1)
		expect(t.doc).toBe('c')
	})

	it('closes, closes others and to the right (pinned kept), and reopens the last closed first', async () => {
		const t = new ContentTabs()
		for (const d of ['a', 'b', 'c', 'd']) t.openNew(d)
		const g = t.layout.group
		g.tabs.pin(g.tabs.tabs[0].id, true)
		t.jump('b')
		await t.closeRight()
		expect(docs(t)).toBe('a,b')
		expect(t.closed).toEqual(['c', 'd'])
		await t.closeOthers()
		expect(docs(t)).toBe('a,b')
		await t.close()
		expect(docs(t)).toBe('a')
		expect(t.reopen()).toBe('b')
		expect(t.doc).toBe('b')
		expect(t.closed).toEqual(['c', 'd'])
	})

	it('counts closes made by DocGroups itself (layout.close) for Reopen', () => {
		const t = new ContentTabs()
		t.openNew('a')
		t.openNew('b')
		t.layout.close(t.layout.group.id, [t.layout.group.tabs.active!])
		expect(t.closed).toEqual(['b'])
	})

	it('asks canClose first, and keeps the tab on no', async () => {
		let asked: string[] = []
		const t = new ContentTabs({ canClose: (d) => ((asked = d), false) })
		t.openNew('a')
		t.openNew('b')
		expect(await t.close()).toBe(false)
		expect(asked).toEqual(['b'])
		expect(docs(t)).toBe('a,b')
	})

	it('forgets a deleted document: its tabs, its title and its place among the closed', () => {
		const t = new ContentTabs()
		t.openNew('a')
		t.openNew('b')
		t.note('b', 'Bee')
		t.layout.close(t.layout.group.id, [t.layout.group.tabs.active!])
		t.openNew('b')
		t.forget('b')
		expect(docs(t)).toBe('a')
		expect(t.closed).toEqual([])
		expect(t.titles).toEqual({})
	})

	it('saves and restores tabs, splits, titles and the closed list', () => {
		const t = new ContentTabs()
		t.openNew('a')
		t.openNew('b')
		t.note('a', 'Ay')
		t.split('right')
		t.layout.close(t.layout.groups[0].id, [t.layout.groups[0].tabs.tabs[0].id])
		const s = t.save()
		const u = new ContentTabs({ saved: s })
		expect(u.layout.groups.map((g) => g.tabs.tabs.map((x) => x.doc))).toEqual([['b'], ['b']])
		expect(u.closed).toEqual(['a'])
		expect(u.titles).toEqual({})
	})

	it('revives only good keys, without duplicates or empty groups', () => {
		const ok = (d: string) => d.startsWith('x:')
		const r = ContentTabs.revive({ layout: { root: { dir: 'row', sizes: [1, 'no'], children: [{ tabs: { open: ['x:1', 'bad', 'x:1', 'x:2'], active: 3, pinned: 9 } }, { tabs: { open: ['bad'] } }] } }, titles: { 'x:1': 'One', bad: 'B' }, closed: ['x:3', 'bad'] }, ok)!
		const t = new ContentTabs({ saved: r })
		expect(t.layout.groups.length).toBe(1)
		expect(docs(t)).toBe('x:1,x:2')
		expect(t.doc).toBe('x:2')
		expect(t.titles).toEqual({ 'x:1': 'One' })
		expect(t.closed).toEqual(['x:3'])
		expect(ContentTabs.revive('nope', ok)).toBeNull()
		expect(ContentTabs.revive({ layout: {} }, ok)).toBeNull()
	})

	it('keeps itself in storage as it changes, and removes the key when nothing is open', () => {
		const store = new Map<string, string>()
		const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string): void => void store.set(k, v), removeItem: (k: string): void => void store.delete(k) }
		const t = new ContentTabs()
		const stop = keepTabs(t, 'k', storage)
		t.openNew('a')
		flushSync()
		expect(keptTabs('k', () => true, storage)?.layout.root).toEqual({ tabs: { open: ['a'], pinned: 0, active: 0 } })
		t.layout.close(t.layout.group.id, [t.layout.group.tabs.active!])
		flushSync()
		expect(store.has('k')).toBe(false)
		stop()
	})
})
