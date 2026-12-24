/**
 * A table as a GitHub-flavoured Markdown table, for ContentTable's Copy as Markdown. The first row is the header: the thead's row, else the
 * first row. Rows are padded to the widest, a colspan repeats as empty cells, pipes are escaped
 * and line breaks inside a cell become <br>. Anything marked `data-table-chrome` is left out.
 */

function cellText(cell: Element): string {
	const clone = cell.cloneNode(true) as Element
	clone.querySelectorAll('[data-table-chrome]').forEach((el) => el.remove())
	clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
	clone.querySelectorAll('p, li, div').forEach((el) => el.append('\n'))
	// Inline code keeps its backticks, so the copy reads as the source did.
	clone.querySelectorAll('code').forEach((el) => el.replaceWith(`\`${el.textContent ?? ''}\``))
	return (clone.textContent ?? '')
		.split('\n')
		.map((line) => line.replace(/\s+/g, ' ').trim())
		.filter(Boolean)
		.join('<br>')
		.replace(/\|/g, '\\|')
}

function rowCells(row: HTMLTableRowElement): string[] {
	const cells: string[] = []
	for (const cell of Array.from(row.cells)) {
		cells.push(cellText(cell))
		const span = Math.min(Math.max(Number(cell.getAttribute('colspan')) || 1, 1), 50)
		for (let i = 1; i < span; i++) cells.push('')
	}
	return cells
}

const ALIGN: Record<string, string> = { left: ':---', center: ':---:', right: '---:' }

export function tableToMarkdown(table: HTMLTableElement): string {
	const rows = Array.from(table.rows).filter((row) => row.cells.length > 0)
	if (rows.length === 0) return ''
	const headRow = table.tHead?.rows[0] ?? rows[0]
	const header = rowCells(headRow)
	const data = rows.filter((row) => row !== headRow).map(rowCells)
	const width = Math.max(header.length, ...data.map((cells) => cells.length))
	const pad = (cells: string[]) => [...cells, ...Array(width - cells.length).fill('')]
	const line = (cells: string[]) => `| ${pad(cells).join(' | ')} |`
	// A column's alignment comes from its header cell (style or align attribute), as Markdown set it.
	const rule = Array.from({ length: width }, (_, c) => {
		const cell = headRow.cells[c] as HTMLElement | undefined
		const align = cell?.style.textAlign || cell?.getAttribute('align') || ''
		return ALIGN[align] ?? '---'
	})
	return [line(header), line(rule), ...data.map(line)].join('\n')
}
