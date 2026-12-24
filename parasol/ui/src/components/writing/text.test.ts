import { describe, expect, it } from 'vitest'
import { TEXT_DEFAULTS, columnVars, editorFont, editorFonts, editorTextVars, platform, sheetWidth, textOptions, textWidthForSheet, textWidthLabel } from './text'

describe('text settings', () => {
	it('labels follow the platform', () => {
		expect(platform({ platform: 'MacIntel' })).toBe('apple')
		expect(platform({ platform: 'Win32' })).toBe('windows')
		expect(platform({ platform: 'Linux x86_64' })).toBe('other')
		const label = (on: 'apple' | 'windows' | 'other', id: string) => editorFont(id, on).label
		expect(label('apple', 'system')).toBe('System (SF Pro)')
		expect(label('windows', 'system')).toBe('System (Segoe UI)')
		expect(label('other', 'system')).toBe('System (Roboto)')
		expect(label('apple', 'helvetica')).toBe('Helvetica')
		expect(label('windows', 'helvetica')).toBe('Arial')
		expect(editorFonts('apple').map((f) => f.label)).toEqual(['Default', 'System (SF Pro)', 'Nebula Sans', 'Helvetica', 'Georgia', 'Palatino', 'IM Fell English', 'Monospaced'])
		expect(editorFont('nope', 'apple').id).toBe('default')
	})

	it('the sheet is the text width plus 60 px a side', () => {
		expect(sheetWidth(700)).toBe(820)
		expect(sheetWidth(null)).toBe(850)
		expect(sheetWidth('full')).toBe('full')
		expect(textWidthForSheet(850)).toBe(730)
		expect(textWidthForSheet(600)).toBe(480)
	})

	it('column variables: nothing for the page’s own width, the text plus its side room otherwise', () => {
		expect(columnVars(null, false)).toEqual({})
		expect(columnVars(700, false)).toEqual({ '--dv-column-max': 'calc(700px + 2 * var(--dv-column-pad))' })
		expect(columnVars('full', false)).toEqual({ '--dv-column-max': '100%' })
		expect(columnVars(null, true)).toEqual({ '--parasol-paper-width': '850px' })
		expect(columnVars(700, true)).toEqual({ '--parasol-paper-width': '820px' })
		expect(columnVars('full', true)).toEqual({ '--parasol-paper-width': '100%' })
	})

	it('editor variables: only what differs from the page’s own look', () => {
		expect(editorTextVars(TEXT_DEFAULTS, 'apple')).toEqual({})
		const vars = editorTextVars({ width: null, size: 20, font: 'georgia', lineHeight: 1.65, weight: 300 }, 'apple')
		expect(vars['--parasol-editor-scale']).toBe('1.25')
		expect(vars['--parasol-editor-line']).toBe('calc(var(--parasol-type-page-body) * 1.25 * 1.65)')
		expect(vars['--parasol-editor-font']).toContain('Georgia')
		expect(vars['--parasol-editor-weight']).toBe('300')
	})

	it('keeps saved values in range', () => {
		expect(textOptions({ width: 90, size: 99, lineHeight: 5, weight: 650, font: '' })).toEqual({ width: 400, size: 48, font: 'default', lineHeight: 2.2, weight: 700 })
		expect(textOptions({ width: 'wide' as never })).toEqual(TEXT_DEFAULTS)
		expect(textWidthLabel(700)).toBe('Standard')
		expect(textWidthLabel(730)).toBe('730 px')
	})
})
