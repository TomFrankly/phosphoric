// ChatAttachment tiles: a picture fills the card, any other file shows its name and extension;
// busy shows a spinner; remove only with onremove.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import ChatAttachment from './ChatAttachment.svelte'

afterEach(cleanup)

describe('ChatAttachment tile', () => {
	it('fills the card with a picture', () => {
		const { container } = render(ChatAttachment, { variant: 'tile', name: 'shot.png', thumbnail: 'data:image/png;base64,AA==' })
		expect(container.querySelector('[data-variant="tile"] img')?.getAttribute('alt')).toBe('shot.png')
	})

	it('shows a file’s name and its extension as a badge', () => {
		const { container } = render(ChatAttachment, { variant: 'tile', name: 'disorder-trimmed.mp4' })
		expect(container.querySelector('.chat-tile-name')?.textContent).toBe('disorder-trimmed.mp4')
		expect(container.querySelector('.chat-tile-ext')?.textContent).toBe('MP4')
	})

	it('shows a piece of text and where it came from', () => {
		const { container } = render(ChatAttachment, { variant: 'tile', name: 'From Sam', excerpt: 'It stopped syncing on Tuesday.' })
		expect(container.querySelector('.chat-tile-excerpt')?.textContent).toBe('It stopped syncing on Tuesday.')
		expect(container.querySelector('.chat-tile-from')?.textContent?.trim()).toBe('From Sam')
		expect(container.querySelector('.chat-tile-ext')).toBeNull()
	})

	it('has Remove only with onremove, and a spinner while busy', () => {
		const onremove = vi.fn()
		const { container, rerender } = render(ChatAttachment, { variant: 'tile', name: 'a.pdf' })
		expect(container.querySelector('[data-chat-attachment-remove]')).toBeNull()
		rerender({ variant: 'tile', name: 'a.pdf', onremove, busy: true })
		return Promise.resolve().then(() => {
			container.querySelector<HTMLButtonElement>('[data-chat-attachment-remove]')!.click()
			expect(onremove).toHaveBeenCalled()
			expect(container.querySelector('[data-busy]')).not.toBeNull()
		})
	})
})
