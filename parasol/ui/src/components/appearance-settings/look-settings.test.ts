// LookSettings: a look that matches no preset says Custom in the Preset field.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import LookSettings from './look-settings.svelte'
import { createTheme } from '../../theme.svelte'
import { createLook } from '../../look.svelte'

afterEach(() => cleanup())

describe('LookSettings Preset', () => {
	it('names the preset the look is', () => {
		const theme = createTheme({ key: 'test:look-settings-theme' })
		const look = createLook({ key: 'test:look-settings-look-a', theme })
		look.reset()
		render(LookSettings, { theme, look })
		expect(screen.getByTestId('tile-picker').textContent).toContain('Today')
	})
	it('says Custom, not "Choose a preset", once a setting moves the look off every preset', () => {
		const theme = createTheme({ key: 'test:look-settings-theme' })
		const look = createLook({ key: 'test:look-settings-look-b', theme })
		look.set({ grain: true })
		render(LookSettings, { theme, look })
		const trigger = screen.getByTestId('tile-picker')
		expect(trigger.textContent).toContain('Custom')
		expect(trigger.textContent).not.toContain('Choose a preset')
		expect(trigger.getAttribute('aria-label')).toBe('Preset: Custom')
	})
})
