// Notice: a rounded box by default, or a bar across the pane's full width.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import Notice from './notice.svelte'

afterEach(cleanup)

const source = readFileSync(resolve(__dirname, 'notice.svelte'), 'utf8')
const text = createRawSnippet(() => ({ render: () => '<span>Offline.</span>' }))
const notice = (c: HTMLElement) => c.querySelector<HTMLElement>('.parasol-notice')!

describe('Notice variant', () => {
	it('is a box unless asked', () => {
		const { container } = render(Notice, { children: text })
		expect(notice(container).dataset.variant).toBe('box')
	})

	it('takes bar: full width, square, a rule under it, its start set by inset', () => {
		const { container } = render(Notice, { children: text, variant: 'bar', inset: '26px' })
		const el = notice(container)
		expect(el.dataset.variant).toBe('bar')
		expect(el.style.getPropertyValue('--parasol-notice-inset')).toBe('26px')
		// Its start: inset, else the bar gutter (a DesktopShell page) less what hangs, else the page pad. Its end: the bar gutter less what the action hangs.
		expect(source).toMatch(/\[data-variant='bar'\] \{\s*margin: 0;\s*border-radius: 0;\s*padding-inline-start: var\(--parasol-notice-inset, calc\(var\(--parasol-bar-gutter, var\(--parasol-page-pad\)\) - var\(--parasol-bar-hang-start, 0px\)\)\);\s*padding-inline-end: calc\(var\(--parasol-bar-gutter, 0\.375rem\) - var\(--parasol-bar-hang-end, 0px\)\)/)
	})

	it('a bar lines up with the bars under it (barEdges) where a bar gutter is set; a box never measures', () => {
		const bar = render(Notice, { children: text, variant: 'bar' })
		const el = notice(bar.container)
		el.style.setProperty('--parasol-bar-gutter', '24px')
		// jsdom lays nothing out, so nothing hangs: the attachment leaves the padding alone.
		expect(el.style.getPropertyValue('--parasol-bar-hang-start')).toBe('')
		expect(source).toContain("{@attach variant === 'bar' ? barEdges() : undefined}")
	})
})
