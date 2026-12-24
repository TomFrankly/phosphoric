// Times the command palette's search typing "alaska" a key at a time over 1,000 and 100,000 rows,
// in Node with no browser: `search` (packages/ui/src/palette-search.ts) beside the plain reference
// it must match (palette-search.reference.ts), which reads every row again on every key. Each run
// starts from new rows, so the first key includes reading them. Prints the median of the runs and
// the 1-minute load average, which should be under 10 for numbers worth comparing.
//
//   node packages/ui/scripts/palette-search-bench.mjs [--runs 7] [--sizes 1000,100000]
import { loadavg } from 'node:os'
import { performance } from 'node:perf_hooks'
import { search } from '../src/palette-search.ts'
import { paletteRows, referenceSearch } from '../src/palette-search.reference.ts'

const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at === -1 ? fallback : process.argv[at + 1]
}
const runs = Number(arg('runs', 7))
const sizes = arg('sizes', '1000,100000').split(',').map(Number)
const KEYS = ['a', 'al', 'ala', 'alas', 'alask', 'alaska']
const median = (values) => {
	const sorted = [...values].sort((a, b) => a - b)
	const mid = sorted.length >> 1
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
const ms = (value) => value.toFixed(value < 10 ? 2 : 1).padStart(8)

/** One run: new rows, then each key timed. */
function typeOnce(find, size) {
	const rows = paletteRows(size)
	return KEYS.map((query) => {
		const start = performance.now()
		find(rows, query)
		return performance.now() - start
	})
}

console.log(`load ${loadavg()[0].toFixed(2)} (1 min) · Node ${process.version} · median of ${runs} runs · keys ${KEYS.join(' ')}`)
console.log(`${'rows'.padStart(7)}  ${'search'.padEnd(10)}${'total'.padStart(8)}${'per key'.padStart(9)}${'slowest'.padStart(9)}   ${KEYS.map((k) => k.padStart(8)).join('')}`)
for (const size of sizes) {
	for (const [label, find] of [
		['reference', referenceSearch],
		['search', search],
	]) {
		typeOnce(find, size)
		const times = Array.from({ length: runs }, () => typeOnce(find, size))
		const totals = times.map((t) => t.reduce((a, b) => a + b, 0))
		const perKey = KEYS.map((_, k) => median(times.map((t) => t[k])))
		const total = median(totals)
		console.log(`${String(size).padStart(7)}  ${label.padEnd(10)}${ms(total)}${ms(total / KEYS.length).padStart(9)}${ms(Math.max(...perKey)).padStart(9)}   ${perKey.map(ms).join('')}`)
	}
}
