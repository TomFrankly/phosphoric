// AppearanceSettings: a one-row section named like its row has no heading.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import AppearanceSettings from './appearance-settings.svelte'
import { createTheme } from '../../theme.svelte'
import { createLook } from '../../look.svelte'

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

describe('AppearanceSettings', () => {
	it('says Theme and Look once each, as rows, not as a heading over a row of the same name', () => {
		const theme = createTheme({ key: 'test:appearance-theme' })
		const look = createLook({ key: 'test:appearance-look' })
		render(AppearanceSettings, { theme, look, oncustomize: () => {}, collapse: 'rail' })
		const headings = screen.queryAllByRole('heading').map((h) => h.textContent)
		expect(headings).toEqual(['Sidebar'])
		expect(screen.getAllByText('Theme')).toHaveLength(1)
		expect(screen.getAllByText('Look')).toHaveLength(1)
	})

	it('leaves out every description with descriptions={false}, but a row that is off still says why', () => {
		vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion'), media: q, addEventListener() {}, removeEventListener() {} }))
		const theme = createTheme({ key: 'test:appearance-theme' })
		const look = createLook({ key: 'test:appearance-look' })
		const { container } = render(AppearanceSettings, { theme, look, collapse: 'rail', textSize: 'default', reduceMotion: false, descriptions: false })
		const lines = [...container.querySelectorAll('.parasol-setting-description')]
		expect(lines.map((l) => l.textContent)).toEqual(['On because your system reduces motion'])
		expect(container.querySelector('.parasol-look-note')).toBeNull()
		cleanup()
		const all = render(AppearanceSettings, { theme, look, collapse: 'rail' })
		expect(all.container.querySelectorAll('.parasol-setting-description').length).toBeGreaterThan(5)
	})
})
