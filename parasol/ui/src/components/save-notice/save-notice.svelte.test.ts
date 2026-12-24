// SaveNotice: says one thing about saving at a time, the worst first, and lets go of nothing by itself.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { KeptCopies } from '../../copies.svelte'
import { copyText, SaveNotice, type Saves } from './index'

beforeEach(() => localStorage.clear())
afterEach(() => (cleanup(), vi.useRealTimers()))

const words = () => screen.queryByRole('status')?.textContent?.replace(/\s+/g, ' ').trim() ?? null
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('SaveNotice', () => {
	it('is nothing while all is saved', () => {
		render(SaveNotice, { of: [{ error: null, unsaved: true, copies: new KeptCopies('k') }, {}] })
		expect(words()).toBe(null)
	})
	it('says a save failed, why, and tries again', async () => {
		const flush = vi.fn(async () => {})
		render(SaveNotice, { of: { error: "Couldn't save: offline", unsaved: true, flush } })
		expect(words()).toContain('Your changes aren’t saved yet: offline. The app keeps trying.')
		await press('Try again')
		expect(flush).toHaveBeenCalledOnce()
	})
	it('puts data it can’t open first, and offers a new start only where that keeps the old', async () => {
		const startAgain = vi.fn(() => false)
		const s: Saves = { error: new Error('bad'), unreadable: 'damaged', raw: '{bad', startAgain }
		const { rerender } = render(SaveNotice, { of: [{ error: 'offline' }, s] })
		expect(words()).toContain('Couldn’t open your saved data. It’s still there')
		await press('Start again')
		expect(words()).toContain('Download it first')
		await rerender({ of: { ...s, unreadable: 'newer' } })
		expect(screen.queryByRole('button', { name: 'Start again' })).toBe(null)
		expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy()
	})
	it('shows each kept copy until it’s discarded, and Undo brings it back', async () => {
		vi.useFakeTimers()
		const copies = new KeptCopies('k')
		copies.keep({ of: 'a', label: 'Plan', why: 'gone', value: { body: 'my words' } })
		copies.keep({ of: 'b', why: 'refused', value: { values: { name: 'x' } } })
		const writeText = vi.fn(async () => {})
		vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }))
		const { unmount } = render(SaveNotice, { of: { copies } })
		expect(words()).toContain('“Plan” was deleted while you were changing it. What you wrote is kept here. (2 in all)')
		await press('Copy')
		expect(writeText).toHaveBeenCalledWith('my words')
		await press('Discard')
		await press('Undo')
		await vi.advanceTimersByTimeAsync(20_000)
		expect(copies.list).toHaveLength(2)
		await press('Discard')
		await vi.advanceTimersByTimeAsync(8000)
		expect(copies.list.map((c) => c.of)).toEqual(['b'])
		// Closed before the time is up: kept.
		await press('Discard')
		unmount()
		await vi.advanceTimersByTimeAsync(20_000)
		expect(new KeptCopies('k').list).toHaveLength(1)
		vi.unstubAllGlobals()
	})
	it('says first which copy there’s no room for, until it’s stored', async () => {
		vi.useFakeTimers()
		const copies = new KeptCopies('k')
		copies.keep({ of: 'a', label: 'Plan', why: 'gone', value: 'one' })
		const room = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError')
		})
		copies.keep({ of: 'b', label: 'Budget', why: 'refused', value: 'two' })
		render(SaveNotice, { of: { error: 'offline', unsaved: true, copies } })
		expect(words()).toContain('A change to “Budget” couldn’t be saved. This browser has no room to keep what you wrote, so copy it before you close the tab. (2 in all)')
		room.mockRestore()
		await vi.advanceTimersByTimeAsync(5001)
		expect(words()).toContain('Your changes aren’t saved yet')
		copies.discard()
	})
	it('copies a page as its words, and values with their names', () => {
		const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
		const doc = { type: 'doc', content: [p('one'), { type: 'bulletList', content: [{ type: 'listItem', content: [p('two')] }] }, { type: 'image', attrs: { src: '/a.png' } }, p('three')] }
		expect(copyText({ value: { body: doc } })).toBe('one\ntwo\n/a.png\nthree')
		expect(copyText({ value: { values: { name: 'A', tags: ['x', 'y'] }, body: 'text' } })).toBe('name: A\ntags: x, y\ntext')
		expect(copyText({ value: { odd: 1 } })).toContain('"odd": 1')
	})
})
