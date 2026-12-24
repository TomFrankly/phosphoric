// Flourish 46, not colour alone: each StatusBadge tone draws its dot in its own shape.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render } from '@testing-library/svelte'
import { describe, expect, it } from 'vitest'
import StatusBadge, { STATUS_SHAPE, type StatusTone } from './StatusBadge.svelte'

const source = readFileSync(resolve(__dirname, 'StatusBadge.svelte'), 'utf8')
const TONES: StatusTone[] = ['ok', 'warn', 'error', 'info', 'neutral']

describe('StatusBadge shapes', () => {
	it('gives every tone a different shape', () => {
		expect(new Set(TONES.map((t) => STATUS_SHAPE[t])).size).toBe(TONES.length)
	})

	it('draws the shape on the dot', () => {
		for (const tone of TONES) {
			const { container, unmount } = render(StatusBadge, { props: { tone, label: tone } })
			expect(container.querySelector('.parasol-status-dot')?.getAttribute('data-shape'), tone).toBe(STATUS_SHAPE[tone])
			unmount()
		}
	})

	it('has a rule that cuts each shape, kept under forced colors', () => {
		for (const shape of Object.values(STATUS_SHAPE)) expect(source).toMatch(new RegExp(`\\.parasol-status-dot\\[data-shape='${shape}'\\] \\{\\n\\t\\t(clip-path|mask):`))
		expect(source).toContain('forced-color-adjust: none;')
	})
})
