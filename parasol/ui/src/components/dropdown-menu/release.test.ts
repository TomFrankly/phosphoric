// The press that opened a menu (a row's grip, a trigger held down) let go over an item
// ran it (Duplicate ran by accident). A release runs an item only when its press began in the menu.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './ReleaseFixture.test.svelte'
import { onlyOwnClicks, onlyOwnPresses } from '../../openMenu'

afterEach(cleanup)

/** jsdom has no PointerEvent; a MouseEvent named pointerup carries what the menu reads. */
const pointer = (type: string, el: Element) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))

describe('a menu item and the release of the press that opened it', () => {
	it('does nothing on a release whose press began outside the menu', async () => {
		const onselect = vi.fn()
		render(Fixture, { onselect })
		await tick()
		const item = await screen.findByTestId('duplicate')
		pointer('pointerup', item)
		await tick()
		expect(onselect).not.toHaveBeenCalled()
	})

	it('does nothing on the click after the tap that opened the menu over its own button, and runs on the next tap', async () => {
		const onselect = vi.fn()
		render(Fixture, { onselect })
		await tick()
		const item = await screen.findByTestId('duplicate')
		// The finger went down and up on the button; the menu opened under it, so only the click is here.
		const click = () => item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
		click()
		await tick()
		expect(onselect).not.toHaveBeenCalled()
		pointer('pointerdown', item)
		click()
		await tick()
		expect(onselect).toHaveBeenCalledTimes(1)
	})

	it('runs on a mouse’s click with no pointer events (assistive tech, automation) once the opening tap’s click can’t be it', async () => {
		const onselect = vi.fn()
		render(Fixture, { onselect })
		await tick()
		const item = await screen.findByTestId('duplicate')
		await new Promise((r) => setTimeout(r, 450))
		item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
		await tick()
		expect(onselect).toHaveBeenCalledTimes(1)
	})

	it('runs on a click with no press: a key, a screen reader, code', async () => {
		const onselect = vi.fn()
		render(Fixture, { onselect })
		await tick()
		;(await screen.findByTestId('duplicate')).click()
		await tick()
		expect(onselect).toHaveBeenCalledTimes(1)
	})

	it('still runs on a click in the menu', async () => {
		const onselect = vi.fn()
		render(Fixture, { onselect })
		await tick()
		const item = await screen.findByTestId('duplicate')
		pointer('pointerdown', item)
		pointer('pointerup', item)
		item.click()
		await tick()
		expect(onselect).toHaveBeenCalledTimes(1)
	})
})

describe('onlyOwnPresses', () => {
	it('prevents a release with no press in the list, and lets one through after a press', () => {
		const list = document.createElement('div')
		const row = list.appendChild(document.createElement('div'))
		document.body.append(list)
		const stop = onlyOwnPresses(list)
		const up = () => {
			const e = new MouseEvent('pointerup', { bubbles: true, cancelable: true })
			row.dispatchEvent(e)
			return e.defaultPrevented
		}
		expect(up()).toBe(true)
		row.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		expect(up()).toBe(false)
		stop()
		list.remove()
	})
})

describe('onlyOwnClicks', () => {
	it('stops the opening tap’s click, and lets through its own, a key’s and a later one', () => {
		const sheet = document.createElement('div')
		const row = sheet.appendChild(document.createElement('button'))
		document.body.append(sheet)
		const stop = onlyOwnClicks(sheet)
		const ran = vi.fn()
		row.addEventListener('click', ran)
		const click = (detail: number, after = 0) => {
			const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail })
			if (after) Object.defineProperty(e, 'timeStamp', { value: e.timeStamp + after })
			row.dispatchEvent(e)
			return ran.mock.calls.length
		}
		expect(click(1), 'the opening tap’s').toBe(0)
		expect(click(0), 'a key’s').toBe(1)
		expect(click(1, 1000), 'one with no press, later').toBe(2)
		row.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		expect(click(1), 'one pressed here').toBe(3)
		stop()
		sheet.remove()
	})
})
