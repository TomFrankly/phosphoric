// AppearanceSettings' Accessibility rows: Text size and Reduce motion, there only when the app binds them.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import AppearanceSettings, { type TextSize } from './appearance-settings.svelte'
import { createTheme } from '../../theme.svelte'
import { createLook } from '../../look.svelte'

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

const theme = createTheme({ key: 'test:appearance-theme' })
const look = createLook({ key: 'test:appearance-look' })

describe('AppearanceSettings Accessibility', () => {
	it('has no Accessibility section unless the app binds a text size or Reduce motion', () => {
		render(AppearanceSettings, { theme, look, oncustomize: () => {} })
		expect(screen.queryByRole('heading', { name: 'Accessibility' })).toBeNull()
	})
	it('shows Text size and Reduce motion, and hands back what is chosen', async () => {
		const props = $state({ theme, look, oncustomize: () => {}, textSize: 'default' as TextSize, reduceMotion: false })
		render(AppearanceSettings, props)
		expect(screen.getByRole('heading', { name: 'Accessibility' })).toBeInTheDocument()
		expect(screen.getByTestId('appearance-text-size')).toHaveTextContent('Default')
		await fireEvent.click(screen.getByRole('switch', { name: 'Reduce motion' }))
		flushSync()
		expect(props.reduceMotion).toBe(true)
	})
	it('reads on and grayed, with the reason, while the system reduces motion', () => {
		vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion'), media: q, addEventListener() {}, removeEventListener() {} }))
		render(AppearanceSettings, { theme, look, oncustomize: () => {}, reduceMotion: false })
		flushSync()
		const toggle = screen.getByRole('switch', { name: 'Reduce motion' })
		expect(toggle).toBeChecked()
		expect(toggle).toBeDisabled()
		const row = toggle.closest('.parasol-setting')!
		expect(row).toHaveAttribute('aria-disabled', 'true')
		expect(row).toHaveAccessibleDescription('On because your system reduces motion')
	})
})
