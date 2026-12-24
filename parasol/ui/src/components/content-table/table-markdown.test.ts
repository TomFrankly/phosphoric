// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { tableToMarkdown } from './table-markdown'

const table = (html: string) => {
	const host = document.createElement('div')
	host.innerHTML = html
	return host.querySelector('table')!
}

describe('tableToMarkdown', () => {
	it('writes the thead as the header, keeps alignment, escapes pipes and keeps code', () => {
		const md = tableToMarkdown(
			table(
				'<table><thead><tr><th>Rune</th><th style="text-align:right">Count</th></tr></thead>' +
					'<tbody><tr><td><code>$state</code></td><td>1</td></tr><tr><td>a | b</td><td>2</td></tr></tbody></table>',
			),
		)
		expect(md).toBe('| Rune | Count |\n| --- | ---: |\n| `$state` | 1 |\n| a \\| b | 2 |')
	})

	it('uses the first row as the header without a thead, and pads short rows', () => {
		const md = tableToMarkdown(table('<table><tr><th>A</th><th>B</th></tr><tr><td colspan="2">wide</td></tr><tr><td>x</td></tr></table>'))
		expect(md).toBe('| A | B |\n| --- | --- |\n| wide |  |\n| x |  |')
	})

	it('turns line breaks in a cell into <br>', () => {
		expect(tableToMarkdown(table('<table><tr><th>H</th></tr><tr><td>one<br>two</td></tr></table>'))).toBe('| H |\n| --- |\n| one<br>two |')
	})
})
