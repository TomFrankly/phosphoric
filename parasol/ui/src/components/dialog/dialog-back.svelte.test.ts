// The browser's Back over dialogs, one of them holding something unsaved: it closes the one on top,
// asks before what was typed goes, and leaves the page's own history as it was.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import Fixture from './DialogBackFixture.test.svelte'
import { ownsHistory } from '../../back-layers'
import { setKitHost } from '../../host'
import { viewport } from '../../viewport.svelte'

setKitHost({ animationDuration: () => 0 })
let release = () => {}
beforeAll(() => (release = ownsHistory()))
afterAll(() => release())

const settled = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 25))
	}
}
afterEach(async () => {
	cleanup()
	await settled()
	viewport.phone = false
})

let page = 0
/** A page of the app's own, with the dialogs over it. */
async function open(phone: boolean, from: Partial<{ outer: boolean; inner: boolean; typed: string; innerTyped: string }> = {}) {
	viewport.phone = phone
	history.pushState({ page: `${++page}-before` }, '')
	history.pushState({ page }, '')
	const at = $state({ outer: true, inner: false, typed: '', innerTyped: '', ...from })
	render(Fixture, { at })
	await settled()
	return at
}
const back = async (steps = 1) => {
	history.go(-steps)
	await settled()
}
const question = () => screen.queryByTestId('discard-changes')
const press = async (name: string) => {
	screen.getByRole('button', { name }).click()
	await settled()
}
const set = async (change: () => void) => {
	flushSync(change)
	await settled()
}

describe.each([true, false])('Back over a dialog with something unsaved (phone: %s)', (phone) => {
	it('asks each time, and Discard leaves the page as it was', async () => {
		const at = await open(phone, { typed: 'Ten minutes' })
		for (let times = 0; times < 2; times++) {
			await back()
			expect([at.outer, !!question()]).toEqual([true, true])
			await press('Keep editing')
			expect([at.outer, at.typed, !!question()]).toEqual([true, 'Ten minutes', false])
		}
		await back()
		await press('Discard')
		expect(at.outer).toBe(false)
		expect(history.state).toEqual({ page })
	})

	it('saved, it takes every entry it added off again', async () => {
		const at = await open(phone)
		await set(() => (at.typed = 'Ten minutes'))
		await set(() => (at.typed = ''))
		await set(() => (at.typed = 'Ten more'))
		await set(() => (at.outer = false))
		expect(history.state).toEqual({ page })
	})

	it('goes to the dialog open over it first, which closes without asking', async () => {
		const at = await open(phone, { typed: 'Ten minutes' })
		await set(() => (at.inner = true))
		await back()
		expect([at.outer, at.inner, !!question()]).toEqual([true, false, false])
		await back()
		expect([at.outer, !!question()]).toEqual([true, true])
	})

	it('goes to the dialog on top also when what is unsaved came after it opened', async () => {
		const at = await open(phone, { inner: true })
		await set(() => (at.typed = 'From the one on top'))
		await back()
		if (phone) expect([at.inner, !!question()]).toEqual([false, false])
		expect([at.outer, at.typed]).toEqual([true, 'From the one on top'])
	})

	it('a long Back past two dialogs keeps both while the one on top asks', async () => {
		const at = await open(phone, { typed: 'Under', inner: true, innerTyped: 'On top' })
		await back(2)
		expect([at.outer, at.inner, !!question()]).toEqual([true, true, true])
		await press('Discard')
		expect([at.outer, at.inner, at.typed]).toEqual([true, false, 'Under'])
		await back()
		await press('Discard')
		expect(at.outer).toBe(false)
		expect(history.state).toEqual({ page })
	})
})

it('on a phone Back closes a dialog with nothing unsaved, and only that', async () => {
	const at = await open(true)
	await back()
	expect(at.outer).toBe(false)
	expect(question()).toBeNull()
	expect(history.state).toEqual({ page })
})

it('asks before the tab closes only while something is unsaved', async () => {
	const at = await open(true)
	const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
	expect(asks()).toBe(false)
	await set(() => (at.typed = 'Ten minutes'))
	expect(asks()).toBe(true)
	await set(() => (at.typed = ''))
	expect(asks()).toBe(false)
})
