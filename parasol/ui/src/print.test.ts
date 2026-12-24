// Printing (flourish 107): every app on the kit loads styles/print.css, which prints table
// headers on every page, keeps rows whole and prints a link's address; ThemeState prints in light
// (theme.test.ts). printPage prints the document alone, scrolled to the top, unfolded,
// with its @page rule and footer, and puts everything back after.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRINT_MARGIN, PRINTING_CLASS, printFooterText, printHost, printPage } from './print'

const styles = resolve(dirname(fileURLToPath(import.meta.url)), '../styles')
const css = readFileSync(resolve(styles, 'print.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (selector: RegExp) => new RegExp(`${selector.source}[^{]*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''

describe('print.css', () => {
	it('is loaded by parasol.css, and every rule is for print only', () => {
		expect(readFileSync(resolve(styles, 'parasol.css'), 'utf8')).toContain("@import './print.css';")
		expect(css.trim()).toMatch(/^@media print \{[\s\S]*\}$/)
	})

	it('uses the light color scheme, repeats table headers and keeps rows whole', () => {
		expect(rule(/:root/)).toContain('color-scheme: light')
		expect(rule(/thead/)).toContain('display: table-header-group')
		expect(rule(/\[role='row'\]/)).toContain('break-inside: avoid')
	})

	it('prints the address after a link to another page, not after one around a picture', () => {
		expect(css).toMatch(/a\[href\^='http'\]:not\(:has\(img[^)]*\)\)[^{]*::after \{[^}]*attr\(href\)/)
	})
})

describe('print.css for printPage', () => {
	it('hides all but the document, and lets the boxes around it grow', () => {
		expect(css).toMatch(/html\.parasol-print-page body \*:not\(\[data-print-host\], \[data-print-host\] \*, :has\(\[data-print-host\]\)\) \{\s*display: none !important/)
		expect(rule(/html\.parasol-print-page :has\(\[data-print-host\]\) \{/)).toContain('overflow: visible !important')
		expect(rule(/\.parasol-print-footer/)).toContain('display: block !important')
		expect(rule(/\[data-print='hide'\]/)).toContain('display: none')
	})
})

function page() {
	document.body.innerHTML = `
		<aside id="sidebar">Sidebar</aside>
		<main id="pane" style="overflow-y: auto">
			<div id="page" data-print-page style="overflow-y: auto">
				<p>Text</p>
				<details id="closed"><summary>More</summary><p>Inside</p></details>
				<details id="open" open><summary>Open</summary><p>Shown</p></details>
			</div>
		</main>`
	const host = document.getElementById('page')!
	const pane = document.getElementById('pane')!
	host.scrollTop = 120
	pane.scrollTop = 40
	return { host, pane }
}

const afterprint = (): void => void window.dispatchEvent(new Event('afterprint'))

describe('printPage', () => {
	afterEach(() => {
		afterprint()
		document.body.innerHTML = ''
		document.documentElement.classList.remove(PRINTING_CLASS)
	})

	it('marks the document, sets the page, scrolls to the top and unfolds while printing', async () => {
		const { host, pane } = page()
		let during: Record<string, unknown> = {}
		await printPage({
			footer: { words: 1234, wpm: 150 },
			print: () => {
				const footer = host.querySelector<HTMLElement>('.parasol-print-footer')
				during = {
					printing: document.documentElement.classList.contains(PRINTING_CLASS),
					host: host.hasAttribute('data-print-host'),
					rule: document.head.querySelector('style[data-parasol-print]')?.textContent,
					hostTop: host.scrollTop,
					paneTop: pane.scrollTop,
					closed: (document.getElementById('closed') as HTMLDetailsElement).open,
					footer: footer?.textContent,
					footerHidden: footer?.style.display === 'none',
					footerLast: host.lastElementChild === footer,
				}
			},
		})
		expect(during).toEqual({
			printing: true,
			host: true,
			rule: `@page { size: portrait; margin: ${PRINT_MARGIN}; }`,
			hostTop: 0,
			paneTop: 0,
			closed: true,
			footer: '1,234 words · ~8:14 at 150 wpm',
			footerHidden: true,
			footerLast: true,
		})
	})

	it('puts everything back after printing', async () => {
		const { host, pane } = page()
		await printPage({ footer: 'Draft', print: afterprint })
		expect(document.documentElement.classList.contains(PRINTING_CLASS)).toBe(false)
		expect(host.hasAttribute('data-print-host')).toBe(false)
		expect(document.head.querySelector('style[data-parasol-print]')).toBeNull()
		expect(host.querySelector('.parasol-print-footer')).toBeNull()
		expect(host.scrollTop).toBe(120)
		expect(pane.scrollTop).toBe(40)
		expect((document.getElementById('closed') as HTMLDetailsElement).open).toBe(false)
		expect((document.getElementById('open') as HTMLDetailsElement).open).toBe(true)
	})

	it('waits for afterprint before putting things back', async () => {
		const { host } = page()
		await printPage({ print: () => {} })
		expect(host.hasAttribute('data-print-host')).toBe(true)
		afterprint()
		expect(host.hasAttribute('data-print-host')).toBe(false)
	})

	it('runs the app’s own unfolding, and its undo once', async () => {
		page()
		const fold = vi.fn()
		const expand = vi.fn(() => fold)
		await printPage({ expand, print: afterprint })
		afterprint()
		expect(expand).toHaveBeenCalledTimes(1)
		expect(fold).toHaveBeenCalledTimes(1)
	})

	it('puts everything back when printing throws', async () => {
		const { host } = page()
		const print = () => {
			throw new Error('no printer')
		}
		await expect(printPage({ print })).rejects.toThrow('no printer')
		expect(host.hasAttribute('data-print-host')).toBe(false)
		expect(document.documentElement.classList.contains(PRINTING_CLASS)).toBe(false)
		expect(host.scrollTop).toBe(120)
	})

	it('takes a host, an orientation and a margin', async () => {
		document.body.innerHTML = '<div id="mine"></div>'
		const host = document.getElementById('mine')!
		let rule = ''
		await printPage({ host, orientation: 'landscape', margin: '1cm', print: () => void (rule = document.head.querySelector('style[data-parasol-print]')?.textContent ?? '') })
		expect(rule).toBe('@page { size: landscape; margin: 1cm; }')
	})

	it('puts a print still waiting for afterprint back before the next', async () => {
		const { host } = page()
		await printPage({ footer: 'A', print: () => {} })
		await printPage({ footer: 'B', print: () => {} })
		expect([...host.querySelectorAll('.parasol-print-footer')].map((f) => f.textContent)).toEqual(['B'])
		expect(document.head.querySelectorAll('style[data-parasol-print]')).toHaveLength(1)
		afterprint()
		expect(host.scrollTop).toBe(120)
	})

	it('does nothing without a page', async () => {
		const print = vi.fn()
		await printPage({ print })
		expect(print).not.toHaveBeenCalled()
	})
})

describe('printHost', () => {
	it('is the page holding the focus, else the first', () => {
		document.body.innerHTML = '<div id="a" data-print-page></div><div id="b" data-print-page><input id="i"></div>'
		expect(printHost()?.id).toBe('a')
		document.getElementById('i')!.focus()
		expect(printHost()?.id).toBe('b')
		document.body.innerHTML = ''
	})
})

describe('printFooterText', () => {
	it('is the word count and reading time, or the text given', () => {
		expect(printFooterText({ words: 1 })).toBe('1 word · ~0:00 at 150 wpm')
		expect(printFooterText({ words: 300, wpm: 200 })).toBe('300 words · ~1:30 at 200 wpm')
		expect(printFooterText({ words: 0 })).toBe('0 words · 0:00 at 150 wpm')
		expect(printFooterText('Chapter 1')).toBe('Chapter 1')
	})
})
