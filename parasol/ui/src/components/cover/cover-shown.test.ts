import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { Cover } from './index'

/** Each picture's decode, settled by the test. */
let decodes: Map<string, { resolve: () => void; reject: () => void }>
beforeEach(() => {
	decodes = new Map()
	vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(function (this: HTMLImageElement) {
		return new Promise<void>((resolve, reject) => decodes.set(this.src, { resolve, reject: () => reject(new Error('broken')) }))
	})
})
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

// Each test its own addresses: the decoded cache is shared by every cover.
const at = (test: string, name: string) => `https://x.test/${test}/${name}.png`
const shownSrc = () => screen.getByTestId('cover-img').getAttribute('src')
async function settle(src: string, ok = true) {
	const decode = decodes.get(src)!
	if (ok) decode.resolve()
	else decode.reject()
	await new Promise((done) => setTimeout(done))
	await tick()
}

describe('Cover while the next picture decodes', () => {
	it('keeps the previous picture, without the bar, until the new one is decoded', async () => {
		const [old, next] = [at('hold', 'old'), at('hold', 'next')]
		render(Cover, { picture: next, previous: old })
		expect(shownSrc()).toBe(old)
		expect(screen.queryByRole('button', { name: 'Reposition' })).toBeNull()
		await settle(next)
		expect(shownSrc()).toBe(next)
		expect(screen.getByRole('button', { name: 'Reposition' })).toBeInTheDocument()
	})

	it('never lets an older decode replace a newer picture', async () => {
		const [first, second, third] = [at('order', 'a'), at('order', 'b'), at('order', 'c')]
		const view = render(Cover, { picture: first })
		await view.rerender({ picture: second })
		await view.rerender({ picture: third })
		await settle(third)
		expect(shownSrc()).toBe(third)
		await settle(second)
		expect(shownSrc()).toBe(third)
	})

	it('shows the placeholder for a picture that fails to decode', async () => {
		const [first, broken] = [at('fail', 'a'), at('fail', 'b')]
		const view = render(Cover, { picture: first })
		await view.rerender({ picture: broken })
		await settle(broken, false)
		expect(shownSrc()).toBe(broken)
		await fireEvent.error(screen.getByTestId('cover-img'))
		expect(screen.getByTestId('cover-failed')).toBeInTheDocument()
	})
})
