// The palette search audit: the rules the audit settled, held over the audit's
// commands and queries (palette-search.audit.ts). `node tools/search-audit.mjs` writes what every
// query shows before and after a change, for design/search-audit/index.html.
import { describe, expect, it } from 'vitest'
import { AUDIT_QUERIES, AUDIT_ROWS, auditCases } from './palette-search.audit'
import { search } from './palette-search'

const cases = new Map(auditCases(search).map((c) => [c.query, c.rows.map((r) => r.label)]))
const shows = (query: string) => cases.get(query) ?? []

describe('palette search audit', () => {
	it('runs every query over a real set of commands', () => {
		expect(AUDIT_QUERIES.length).toBeGreaterThanOrEqual(65)
		expect(AUDIT_ROWS.length).toBeGreaterThanOrEqual(60)
	})
	it('one letter finds only word starts', () => {
		for (const q of ['a', 'd', 'f', 'h', 'n', 'p', 'r', 's', 't', 'w']) {
			for (const label of shows(q)) {
				const row = AUDIT_ROWS.find((r) => r.label === label)!
				const words = [row.label, row.group ?? '', row.also ?? '', ...(row.aliases ?? [])].join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u)
				expect(words.some((w) => w.startsWith(q)), `${q} → ${label}`).toBe(true)
			}
		}
		expect(shows('f')).not.toContain('Save page as PDF')
	})
	it('two letters inside a word are noise', () => {
		expect(shows('to')).not.toContain('Restore a revision')
		expect(shows('ts')).toEqual(['Text size', 'Take a screenshot'])
		expect(shows('pd')).toEqual(['Save page as PDF'])
	})
	it('initials lead: "rm" Reader mode, "nw" New workflow', () => {
		expect(shows('rm')[0]).toBe('Reader mode')
		expect(shows('nw')).toEqual(['New workflow'])
		expect(shows('fm')).toEqual(['Focus Mode'])
	})
	it('a name that starts with the search beats one that only has it', () => {
		expect(shows('doc')[0]).toBe('Documents')
		expect(shows('history')).toEqual(['History', 'Revision history'])
		expect(shows('publish')).toEqual(['Publish', 'Unpublish'])
	})
	it('a Settings page comes after what you can run', () => {
		expect(shows('focus')).toEqual(['Focus Mode', 'Writing settings'])
		expect(shows('theme')).toEqual(['Set theme…', 'Appearance settings'])
		expect(shows('key')).toEqual(['Keyboard shortcuts', 'Keyboard shortcuts settings'])
	})
	it('rows that match as well go by use', () => {
		// Export as Markdown is run most; in the Document group's matches it leads.
		const doc = shows('doc')
		expect(doc.indexOf('Export as Markdown')).toBeLessThan(doc.indexOf('New project'))
		const unused = auditCases(search, {}).find((c) => c.query === 'doc')!.rows.map((r) => r.label)
		expect(unused.indexOf('Export as Markdown')).toBeGreaterThan(unused.indexOf('New project'))
	})
	it('letters in order still find a name from three letters', () => {
		expect(shows('pblsh')).toEqual(['Publish'])
		expect(shows('mrkdwn')).toEqual(['Export as Markdown'])
	})
})
