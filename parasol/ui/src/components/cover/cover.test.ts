// Cover's height: with `onheight` the bar gets a collapse chevron, the ⋯ menu a Cover height
// section (Medium, Fit image, Small, Custom once dragged), and the bottom edge a resize handle
// (arrows, a double-click for Medium). The owner keeps the height and passes it back.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { Cover, type CoverHeight } from './index'

afterEach(cleanup)

function cover(height?: CoverHeight) {
	const onheight = vi.fn()
	const view = render(Cover, { picture: 'https://example.com/a.png', height, onheight })
	return { onheight, root: screen.getByTestId('cover'), rerender: view.rerender }
}

describe('Cover height', () => {
	it('collapses to Small and expands back to the height it had', async () => {
		const { onheight, root, rerender } = cover({ size: 'fit' })
		expect(root).toHaveAttribute('data-height', 'fit')
		await fireEvent.click(screen.getByRole('button', { name: 'Collapse cover' }))
		expect(onheight).toHaveBeenLastCalledWith({ size: 'fit', collapsed: true })
		await rerender({ height: { size: 'fit', collapsed: true } })
		expect(root).toHaveAttribute('data-height', 'small')
		await fireEvent.click(screen.getByRole('button', { name: 'Expand cover' }))
		expect(onheight).toHaveBeenLastCalledWith({ size: 'fit' })
	})

	it('expands when a height is set while collapsed', async () => {
		const { onheight, root } = cover({ size: 'fit', collapsed: true })
		root.getBoundingClientRect = () => ({ height: 60 }) as DOMRect
		await fireEvent.keyDown(screen.getByRole('separator', { name: 'Cover height' }), { key: 'ArrowDown' })
		expect(onheight).toHaveBeenLastCalledWith({ size: 76 })
		await fireEvent.dblClick(screen.getByRole('separator', { name: 'Cover height' }))
		expect(onheight).toHaveBeenLastCalledWith({})
	})

	it('takes a dragged height as Custom, in px', async () => {
		const { root } = cover({ size: 320 })
		expect(root).toHaveAttribute('data-height', 'custom')
		expect(root.style.height).toBe('320px')
	})

	it('goes back to Medium on a double-click of the bottom edge', async () => {
		const { onheight } = cover({ size: 320 })
		await fireEvent.dblClick(screen.getByRole('separator', { name: 'Cover height' }))
		expect(onheight).toHaveBeenLastCalledWith({})
	})

	it('steps the height with the arrow keys on the edge', async () => {
		const { onheight, root } = cover()
		root.getBoundingClientRect = () => ({ height: 200 }) as DOMRect
		await fireEvent.keyDown(screen.getByRole('separator', { name: 'Cover height' }), { key: 'ArrowDown' })
		expect(onheight).toHaveBeenLastCalledWith({ size: 216 })
	})

	it('keeps its shape, not its height, with the aspect ratio locked', () => {
		const { root } = cover({ size: 320, ratio: 2.5 })
		expect(root).toHaveClass('locked')
		expect(root.style.aspectRatio).toBe('2.5')
		expect(root.style.height).toBe('')
	})

	it('drops the lock while Small or Fit image', async () => {
		const { root, rerender } = cover({ ratio: 2.5, collapsed: true })
		expect(root).not.toHaveClass('locked')
		expect(root).toHaveAttribute('data-height', 'small')
		await rerender({ height: { size: 'fit', ratio: 2.5 } })
		expect(root).not.toHaveClass('locked')
	})

	it('keeps the lock through Collapse and Expand', async () => {
		const { onheight } = cover({ size: 300, ratio: 2 })
		await fireEvent.click(screen.getByRole('button', { name: 'Collapse cover' }))
		expect(onheight).toHaveBeenLastCalledWith({ size: 300, ratio: 2, collapsed: true })
	})

	it('takes a new shape from the edge while the ratio is locked', async () => {
		const { onheight, root } = cover({ ratio: 3 })
		root.getBoundingClientRect = () => ({ width: 800, height: 200 }) as DOMRect
		await fireEvent.keyDown(screen.getByRole('separator', { name: 'Cover height' }), { key: 'ArrowUp' })
		expect(onheight).toHaveBeenLastCalledWith({ size: 184, ratio: 4.348 })
	})

	it('offers none of it without onheight', () => {
		render(Cover, { picture: 'https://example.com/a.png' })
		expect(screen.queryByRole('separator')).toBeNull()
		expect(screen.queryByRole('button', { name: /Collapse/ })).toBeNull()
	})
})
