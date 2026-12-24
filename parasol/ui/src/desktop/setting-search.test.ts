// Settings search narrows the open page and marks the words.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchSettings, SETTING_MATCH_HIGHLIGHT } from './setting-search'

const row = (label: string, description = '') =>
	`<div class="parasol-setting"><span class="parasol-setting-label">${label}</span><div class="parasol-setting-control"><button>x</button></div>${description ? `<p class="parasol-setting-description">${description}</p>` : ''}</div>`

function page() {
	const body = document.createElement('div')
	body.innerHTML = `<section id="theme">${row('Theme', 'Light, dark or the system’s')}${row('Accent')}</section><section id="text">${row('Font size')}${row('Line height')}</section>`
	document.body.append(body)
	return body
}
const missing = (body: Element) => [...body.querySelectorAll('[data-search-miss]')].map((el) => el.id || el.querySelector('.parasol-setting-label')?.textContent)

afterEach(() => {
	document.body.innerHTML = ''
	vi.unstubAllGlobals()
})

describe('searchSettings', () => {
	it('hides the settings without the words, and a section left empty', () => {
		const body = page()
		expect(searchSettings(body, 'Dark')).toBe(1)
		expect(missing(body)).toEqual(['Accent', 'text', 'Font size', 'Line height'])
		expect(searchSettings(body, '')).toBe(4)
		expect(missing(body)).toEqual([])
	})

	it('keeps every setting when none match (the page was found by a keyword)', () => {
		const body = page()
		expect(searchSettings(body, 'appearance')).toBe(4)
		expect(missing(body)).toEqual([])
	})

	it('marks the words with a highlight, and clears it', () => {
		const set = vi.fn()
		const del = vi.fn()
		vi.stubGlobal('CSS', { highlights: { set, delete: del } })
		vi.stubGlobal('Highlight', class { ranges: Range[]; constructor(...r: Range[]) { this.ranges = r } })
		const body = page()
		searchSettings(body, 'height')
		const [name, mark] = set.mock.calls[0]
		expect(name).toBe(SETTING_MATCH_HIGHLIGHT)
		expect(mark.ranges.map((r: Range) => r.toString())).toEqual(['height'])
		searchSettings(body, '')
		expect(del).toHaveBeenCalledWith(SETTING_MATCH_HIGHLIGHT)
	})
})
