import { describe, expect, it, vi } from 'vitest'
import { createToaster } from '@parasolui/ui/toast'
import { lazy } from './lazy.svelte'
import { openLater } from './open-later'
import { beforeReload, reloadPage, reloadSays } from './reload'

describe('openLater', () => {
	it('opens at once when the code is in, and after the load when it is not', async () => {
		const code = lazy(async () => 'dialog', 'Settings')
		const open = vi.fn()
		const first = openLater(code, open)
		expect(open).not.toHaveBeenCalled()
		await expect(first).resolves.toBe(true)
		expect(open).toHaveBeenCalledWith('dialog')
		void openLater(code, open)
		expect(open).toHaveBeenCalledTimes(2)
	})

	it('says it did not load with Try again, once however often it is asked, and Try again opens it', async () => {
		let fail = true
		const code = lazy(async () => {
			if (fail) throw new Error('offline')
			return 'dialog'
		}, 'Settings')
		const toaster = createToaster()
		const error = vi.spyOn(toaster, 'error')
		const open = vi.fn()
		await expect(openLater(code, open, { toaster })).resolves.toBe(false)
		await openLater(code, open, { toaster })
		expect(open).not.toHaveBeenCalled()
		expect(error).toHaveBeenCalledTimes(1)
		const [title, options] = error.mock.calls[0] as [string, { action: { label: string; onClick: () => void } }]
		expect(title).toBe("Settings didn't load")
		expect(options.action.label).toBe('Try again')
		fail = false
		options.action.onClick()
		await vi.waitFor(() => expect(open).toHaveBeenCalledWith('dialog'))
	})

	it('only logs the failure without a toaster', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		const code = lazy(async () => Promise.reject(new Error('offline')), 'Settings')
		await expect(openLater(code, () => {})).resolves.toBe(false)
		expect(log).toHaveBeenCalled()
		log.mockRestore()
	})
})

describe('a reload the kit offers', () => {
	const settled = () => new Promise((done) => setTimeout(done))

	it('waits for every save it was given, and says whether anything is lost', async () => {
		expect(reloadSays()).toContain('will be lost')
		const reload = vi.fn()
		let done = () => {}
		const off = [beforeReload(() => new Promise<void>((r) => (done = r))), beforeReload(() => {})]
		expect(reloadSays()).toContain('saved first')
		const reloaded = reloadPage({ reload })
		await settled()
		expect(reload).not.toHaveBeenCalled()
		done()
		await expect(reloaded).resolves.toBe(true)
		expect(reload).toHaveBeenCalledOnce()
		off.forEach((f) => f())
		expect(reloadSays()).toContain('will be lost')
	})

	it('stays when a save fails, with Retry', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		const reload = vi.fn()
		const toaster = createToaster()
		const save = vi.fn().mockRejectedValueOnce(new Error('No room')).mockResolvedValue(undefined)
		const off = beforeReload(save)
		await expect(reloadPage({ toaster, reload })).resolves.toBe(false)
		expect([reload.mock.calls.length, toaster.toasts[0].title]).toEqual([0, 'Couldn’t save your changes'])
		toaster.act(toaster.toasts[0].id)
		await settled()
		expect(reload).toHaveBeenCalledOnce()
		off()
		log.mockRestore()
	})
})
