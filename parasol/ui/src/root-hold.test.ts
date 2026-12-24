// root-hold: while a full-window shell holds the page, the kit's dialogs leave Bits UI's body
// scroll lock off (it measures and restyles <body> as a dialog opens, for nothing to stop).
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { dialogScrollLock, holdRoot } from './root-hold'
import DangerFixture from './components/dialog/DialogDangerFixture.test.svelte'
import { setKitHost } from './host'

setKitHost({ animationDuration: () => 0 })

const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}

afterEach(() => {
	cleanup()
	document.body.removeAttribute('style')
})

describe('holdRoot', () => {
	it('a dialog locks scrolling until a shell holds the page, and again once every hold is released', () => {
		expect(dialogScrollLock()).toBe(true)
		const a = holdRoot()
		const b = holdRoot()
		expect(dialogScrollLock()).toBe(false)
		a()
		a()
		expect(dialogScrollLock()).toBe(false)
		b()
		expect(dialogScrollLock()).toBe(true)
	})

	it('Dialog.Content skips the body lock while the page is held', async () => {
		render(DangerFixture, { level: 'confirm' })
		await settle()
		expect(document.body.style.overflow).toBe('hidden')
		cleanup()
		document.body.removeAttribute('style')
		const release = holdRoot()
		render(DangerFixture, { level: 'confirm' })
		await settle()
		expect(document.body.style.overflow).toBe('')
		release()
	})
})
