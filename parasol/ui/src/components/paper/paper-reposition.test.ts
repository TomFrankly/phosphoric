// The desk picture's Reposition: where each picture is cropped, kept per picture (paperFocus), and
// its editor's keys. (jsdom lays nothing out, so the pointer's drag and click are the e2e's.)
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import PaperReposition from './paper-reposition.svelte'
import { paperFocus, PAPER_FOCUS_KEY } from './paper-focus.svelte'

afterEach(() => {
	cleanup()
	paperFocus.set('lake', null)
	flushSync()
})

const image = { id: 'lake', label: 'Lake', group: 'Test', src: 'data:image/png;base64,', thumb: '', width: 1600, height: 900 }

describe('paperFocus', () => {
	it('is the middle until set, keeps a point per picture, and forgets the middle', () => {
		expect(paperFocus.of('lake')).toEqual([0.5, 0.5])
		paperFocus.set('lake', [0.25, 0.123456])
		flushSync()
		expect(paperFocus.of('lake')).toEqual([0.25, 0.123])
		expect(JSON.parse(localStorage.getItem(PAPER_FOCUS_KEY)!)).toEqual({ lake: [0.25, 0.123] })
		paperFocus.set('lake', [0.5, 0.5])
		flushSync()
		expect(paperFocus.of('lake')).toEqual([0.5, 0.5])
		expect(JSON.parse(localStorage.getItem(PAPER_FOCUS_KEY)!)).toEqual({})
	})
})

describe('PaperReposition', () => {
	it('takes focus, moves the draft with the arrows, and Enter saves it for the picture', async () => {
		const ondone = vi.fn()
		render(PaperReposition, { image, ondone })
		const editor = screen.getByRole('application')
		expect(editor).toHaveFocus()
		await fireEvent.keyDown(editor, { key: 'ArrowRight' })
		await fireEvent.keyDown(editor, { key: 'ArrowUp', shiftKey: true })
		await fireEvent.keyDown(editor, { key: 'Enter' })
		expect(ondone).toHaveBeenCalledWith(true)
		expect(paperFocus.of('lake')).toEqual([0.52, 0.4])
	})

	it('Escape and Cancel put it back', async () => {
		const ondone = vi.fn()
		render(PaperReposition, { image, ondone })
		await fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowLeft' })
		await fireEvent.keyDown(screen.getByRole('application'), { key: 'Escape' })
		await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
		expect(ondone).toHaveBeenNthCalledWith(1, false)
		expect(ondone).toHaveBeenNthCalledWith(2, false)
		expect(paperFocus.of('lake')).toEqual([0.5, 0.5])
	})
})
