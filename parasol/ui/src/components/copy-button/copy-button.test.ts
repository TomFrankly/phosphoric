/** CopyButton is an icon button: its label is its tooltip too ("Copy a link to this entry" once had none). */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { CopyButton } from './index'
import { shellTipOf } from '../../desktop/shellTooltip.svelte'

afterEach(() => cleanup())

describe('CopyButton', () => {
	it('shows its label as a tooltip', () => {
		render(CopyButton, { text: 'x', label: 'Copy a link to this entry' })
		const button = screen.getByRole('button', { name: 'Copy a link to this entry' })
		expect(shellTipOf(button)?.text).toBe('Copy a link to this entry')
	})
	it('says "Copy" with no label', () => {
		render(CopyButton, { text: 'x' })
		expect(shellTipOf(screen.getByRole('button', { name: 'Copy' }))?.text).toBe('Copy')
	})
})
