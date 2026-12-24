// InlineEdit: text typed in place. Enter and leaving the field keep the trimmed text, Esc drops
// it, and each edit finishes once.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import InlineEdit from './inline-edit.svelte'

afterEach(cleanup)

function open(props: Record<string, unknown> = {}) {
	const oncommit = vi.fn()
	const oncancel = vi.fn()
	render(InlineEdit, { value: 'Roadmap', editing: true, label: 'Name of the view', oncommit, oncancel, ...props })
	const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of the view' })
	return { field, oncommit, oncancel }
}

describe('InlineEdit', () => {
	it('shows the text, or the placeholder when it is empty, when not editing', () => {
		const { container, rerender } = render(InlineEdit, { value: 'Roadmap', oncommit: () => {} })
		expect(container.textContent).toContain('Roadmap')
		expect(screen.queryByRole('textbox')).toBeNull()
		rerender({ value: '', placeholder: 'Untitled' })
		expect(container.textContent).toContain('Untitled')
	})

	it('opens with the text in the field, focused and selected', () => {
		const { field } = open()
		expect(field.value).toBe('Roadmap')
		expect(document.activeElement).toBe(field)
		expect([field.selectionStart, field.selectionEnd]).toEqual([0, 7])
	})

	it('puts the caret at the end with select="end"', () => {
		const { field } = open({ select: 'end' })
		expect([field.selectionStart, field.selectionEnd]).toEqual([7, 7])
	})

	it('Enter commits the trimmed text, with the key press (Shift, ⌘), and closes the field', async () => {
		const { field, oncommit, oncancel } = open()
		await fireEvent.input(field, { target: { value: '  Launch plan  ' } })
		await fireEvent.keyDown(field, { key: 'Enter', shiftKey: true })
		expect(oncommit).toHaveBeenCalledExactlyOnceWith('Launch plan', expect.objectContaining({ key: 'Enter', shiftKey: true }))
		expect(oncancel).not.toHaveBeenCalled()
		expect(screen.queryByRole('textbox')).toBeNull()
	})

	it('Esc cancels and hands nothing back', async () => {
		const { field, oncommit, oncancel } = open()
		await fireEvent.input(field, { target: { value: 'Launch plan' } })
		await fireEvent.keyDown(field, { key: 'Escape' })
		expect(oncancel).toHaveBeenCalledOnce()
		expect(oncommit).not.toHaveBeenCalled()
		expect(screen.queryByRole('textbox')).toBeNull()
	})

	it('blur commits', async () => {
		const { field, oncommit } = open()
		await fireEvent.input(field, { target: { value: 'Launch plan ' } })
		await fireEvent.blur(field)
		expect(oncommit).toHaveBeenCalledExactlyOnceWith('Launch plan')
	})

	it('keeps its keys from the list around it', async () => {
		const onkeydown = vi.fn()
		const { field } = open()
		document.body.addEventListener('keydown', onkeydown)
		await fireEvent.keyDown(field, { key: 'Delete' })
		document.body.removeEventListener('keydown', onkeydown)
		expect(onkeydown).not.toHaveBeenCalled()
	})

	it('gives the focus back to the list that parks it', async () => {
		const park = document.createElement('div')
		park.tabIndex = 0
		park.setAttribute('data-focus-park', '')
		document.body.append(park)
		render(InlineEdit, { target: park, props: { value: 'Roadmap', editing: true, oncommit: () => {} } })
		await fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
		expect(document.activeElement).toBe(park)
		park.remove()
	})
})
