// Root's `unsaved`: closing a dialog, a sheet or a drawer by hand asks before it drops what was typed.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './DialogSurfaceFixture.test.svelte'
import DrawerFixture from '../drawer/DrawerFixture.test.svelte'
import { setKitHost } from '../../host'

setKitHost({ animationDuration: () => 0 })
afterEach(cleanup)

const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}
const question = () => screen.queryByTestId('discard-changes')
const press = async (name: string) => {
	await fireEvent.click(screen.getByRole('button', { name }))
	await settle()
}

describe('a dialog with something unsaved', () => {
	it.each([false, true])('asks on Esc and Cancel, keeps it, and closes on Discard (sheet: %s)', async (sheet) => {
		const onOpenChange = vi.fn()
		render(Fixture, { sheet, unsaved: true, onOpenChange })
		await settle()
		await fireEvent.keyDown(screen.getByTestId('field'), { key: 'Escape' })
		await settle()
		expect(question()?.textContent).toContain('Discard changes?')
		await press('Keep editing')
		expect(question()).toBeNull()
		await fireEvent.click(screen.getByTestId('cancel'))
		await settle()
		expect(screen.queryByTestId('content')).not.toBeNull()
		expect(onOpenChange).not.toHaveBeenCalled()
		await press('Discard')
		expect(screen.queryByTestId('content')).toBeNull()
		expect(onOpenChange.mock.calls).toEqual([[false]])
	})

	it('doesn’t ask when the app closes it, or when nothing is unsaved', async () => {
		const { unmount } = render(Fixture, { unsaved: true })
		await settle()
		await fireEvent.click(screen.getByTestId('save'))
		await settle()
		expect([question(), screen.queryByTestId('content')]).toEqual([null, null])
		unmount()
		render(Fixture, { unsaved: () => false })
		await settle()
		await fireEvent.click(screen.getByTestId('cancel'))
		await settle()
		expect([question(), screen.queryByTestId('content')]).toEqual([null, null])
	})

	it('a function is read each time it’s about to close, and again on typing for the browser’s Back', async () => {
		let typed = false
		render(Fixture, { unsaved: () => typed })
		await settle()
		expect(history.state?.parasolLayers ?? []).toHaveLength(0)
		typed = true
		await fireEvent.input(screen.getByTestId('field'), { target: { value: 'More' } })
		await settle()
		expect(history.state?.parasolLayers).toHaveLength(1)
		history.back()
		await settle()
		expect(question()).not.toBeNull()
		await press('Discard')
		expect(history.state?.parasolLayers ?? []).toHaveLength(0)
	})
})

it('a drawer dragged down with something unsaved asks, and stays', async () => {
	const pointer = (type: string, y: number) =>
		Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: 200, clientY: y, button: 0 }), { pointerId: 1 })
	const onOpenChange = vi.fn()
	render(DrawerFixture, { unsaved: true, onOpenChange })
	await settle()
	const handle = screen.getByTestId('content').querySelector('[data-slot="drawer-handle"]')!
	for (const [type, y] of [['pointerdown', 100], ['pointermove', 150], ['pointermove', 400], ['pointerup', 400]] as const) handle.dispatchEvent(pointer(type, y))
	await settle()
	expect(question()).not.toBeNull()
	expect(onOpenChange).not.toHaveBeenCalled()
	expect(screen.queryByTestId('content')).not.toBeNull()
})
