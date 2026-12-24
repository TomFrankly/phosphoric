// `offline.start()`: when it registers the worker, when it says a new version is ready, and what Reload does. The worker
// itself runs in a browser (apps/catalog/tests/offline.spec.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Offline, updateToast } from './offline.svelte'
import { createToaster } from './components/toast'

vi.mock('./first-content', () => ({
	whenFirstContent: (task: () => void) => {
		task()
		return () => {}
	},
}))

class Worker extends EventTarget {
	posted: unknown[] = []
	postMessage(data: unknown) {
		this.posted.push(data)
		// It takes over once it's let in.
		queueMicrotask(() => {
			reg.waiting = null
			this.dispatchEvent(new Event('statechange'))
		})
	}
}
class Registration extends EventTarget {
	installing: Worker | null = null
	waiting: Worker | null = null
	active: Worker | null = null
	update = vi.fn(async () => {})
	unregister = vi.fn(async () => true)
	/** A new version that has finished installing. */
	install() {
		this.installing = new Worker()
		this.dispatchEvent(new Event('updatefound'))
		this.waiting = this.installing
		this.installing = null
		this.waiting.dispatchEvent(new Event('statechange'))
	}
}
let reg: Registration
let container: EventTarget & { controller: unknown; register: ReturnType<typeof vi.fn> }
let stop = () => {}
const settled = () => new Promise((r) => setTimeout(r))

beforeEach(() => {
	reg = new Registration()
	container = Object.assign(new EventTarget(), { controller: null as unknown, register: vi.fn(async () => reg) })
	Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container })
})
afterEach(() => {
	stop()
	Reflect.deleteProperty(navigator, 'serviceWorker')
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

async function started(options: Parameters<Offline['start']>[0] = {}, saves = true) {
	const reload = vi.fn()
	const app = new Offline({ saves, reload })
	stop = app.start(options)
	await settled()
	return { app, reload }
}

describe('offline.start', () => {
	it('registers sw.js beside the page, only in a build that has one', async () => {
		await started({}, false)
		expect(container.register).not.toHaveBeenCalled()
		stop()
		await started()
		expect(container.register).toHaveBeenCalledWith(new URL('sw.js', document.baseURI).href)
	})

	it('says nothing on the first visit, and shows the toast when a new version is in', async () => {
		const toaster = createToaster()
		const { app } = await started({ toaster })
		reg.install()
		expect(app.updateReady).toBe(false)
		reg.active = new Worker()
		reg.install()
		expect(app.updateReady).toBe(true)
		expect(toaster.toasts).toMatchObject([{ title: 'A new version is ready', action: { label: 'Reload' } }])
	})

	it('shows it at once when a version was already waiting', async () => {
		reg.active = new Worker()
		reg.waiting = new Worker()
		expect((await started()).app.updateReady).toBe(true)
	})

	it('says so when another tab let the new version in, and never reloads by itself', async () => {
		const { app, reload } = await started()
		container.dispatchEvent(new Event('controllerchange'))
		expect(app.updateReady).toBe(false)
		container.dispatchEvent(new Event('controllerchange'))
		expect(app.updateReady).toBe(true)
		expect(reload).not.toHaveBeenCalled()
	})

	it('looks for a new version when the window comes back, at most once a minute, and stops', async () => {
		await started()
		const now = Date.now()
		const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
		window.dispatchEvent(new Event('focus'))
		expect(reg.update).not.toHaveBeenCalled()
		clock.mockReturnValue(now + 61_000)
		window.dispatchEvent(new Event('focus'))
		document.dispatchEvent(new Event('visibilitychange'))
		expect(reg.update).toHaveBeenCalledTimes(1)
		stop()
		clock.mockReturnValue(now + 130_000)
		window.dispatchEvent(new Event('focus'))
		expect(reg.update).toHaveBeenCalledTimes(1)
	})

	it('lets the worker go only when the server answers without an sw.js', async () => {
		const { app } = await started()
		reg.update.mockRejectedValue(new TypeError('failed'))
		const html = { status: 200, ok: true, redirected: false, headers: new Headers({ 'content-type': 'text/html' }) }
		const look = async (answer: () => Promise<unknown>, at: number) => {
			vi.stubGlobal('fetch', vi.fn(answer))
			vi.spyOn(Date, 'now').mockReturnValue(at)
			window.dispatchEvent(new Event('focus'))
			await settled()
		}
		const now = Date.now()
		await look(() => Promise.reject(new TypeError('offline')), now + 61_000)
		await look(async () => ({ ...html, status: 503, ok: false }), now + 130_000)
		await look(async () => ({ ...html, redirected: true }), now + 200_000)
		expect(reg.unregister).not.toHaveBeenCalled()
		await look(async () => ({ ...html, status: 404, ok: false }), now + 270_000)
		expect(reg.unregister).toHaveBeenCalledOnce()
		expect(app.updateReady).toBe(true)
	})
})

describe('offline.update', () => {
	it('lets the version in, waits for beforeReload, then reloads once', async () => {
		let done = () => {}
		const beforeReload = vi.fn(() => new Promise<void>((r) => (done = r)))
		reg.active = new Worker()
		const waiting = (reg.waiting = new Worker())
		const { app, reload } = await started({ beforeReload })
		void app.update()
		void app.update()
		await settled()
		expect(waiting.posted).toEqual(['skip-waiting'])
		expect(beforeReload).toHaveBeenCalledOnce()
		expect(reload).not.toHaveBeenCalled()
		done()
		await settled()
		expect(reload).toHaveBeenCalledOnce()
	})

	it('stays when saving fails, says so with Retry, and reloads once it works', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const toaster = createToaster()
		const beforeReload = vi.fn().mockRejectedValueOnce(new Error('No room')).mockResolvedValue(undefined)
		reg.active = new Worker()
		reg.waiting = new Worker()
		const { app, reload } = await started({ toaster, beforeReload })
		await app.update()
		expect(reload).not.toHaveBeenCalled()
		expect(toaster.toasts).toMatchObject([{ status: 'error', title: 'Couldn’t save your changes', action: { label: 'Retry' } }])
		toaster.act(toaster.toasts[0].id)
		await settled()
		expect(reload).toHaveBeenCalledOnce()
	})
})

describe('offline.install', () => {
	it('is offered when the browser offers it, and asks once', async () => {
		const { app } = await started({}, false)
		expect(app.installable).toBe(false)
		const prompt = vi.fn(async () => {})
		const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })
		window.dispatchEvent(offer)
		expect([offer.defaultPrevented, app.installable]).toEqual([true, true])
		await app.install()
		await app.install()
		expect(prompt).toHaveBeenCalledOnce()
		expect(app.installable).toBe(false)
	})
})

it('updateToast stays until it’s answered', () => {
	const onReload = vi.fn()
	const input = updateToast(onReload)
	expect(input.duration).toBe(Infinity)
	input.action.onClick()
	expect(onReload).toHaveBeenCalledOnce()
})
