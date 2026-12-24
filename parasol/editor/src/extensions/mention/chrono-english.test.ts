// @vitest-environment node
// The kit's two readers of typed dates (the date picker's dates.ts and the editor's date mention)
// load chrono-node's root entry but take only `en` from it, so a bundler leaves the other languages
// out. These tests build the two modules as an app would, check the build has only English in it,
// and show that the built readers read every phrase as the whole package does.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build, type Rollup } from 'vite'
import type { Chrono, ParsedComponents } from 'chrono-node'
import { loadDateParser, parseTypedDate } from '@parasolui/ui/date-picker'
import { loadNaturalDates, typedDate } from './core'

const here = dirname(fileURLToPath(import.meta.url))
const DATES = resolve(here, '../../../../ui/src/components/date-picker/dates.ts')
const MENTION = join(here, 'core.ts')
const ENTRY = '\0chrono-readers'

/** Builds `entry` (a module's source) with Vite into `outDir`, bundling only it, the two readers and chrono-node; the module ids of every chunk come back. */
async function buildEntry(entry: string, outDir: string): Promise<string[]> {
	const result = (await build({
		configFile: false,
		logLevel: 'silent',
		plugins: [{ name: 'chrono-readers-entry', resolveId: (id) => (id === ENTRY ? id : null), load: (id) => (id === ENTRY ? entry : null) }],
		build: {
			outDir,
			emptyOutDir: true,
			write: true,
			minify: false,
			target: 'esnext',
			modulePreload: false,
			copyPublicDir: false,
			reportCompressedSize: false,
			rollupOptions: { input: ENTRY, preserveEntrySignatures: 'strict', output: { entryFileNames: 'entry.js' } },
		},
	})) as Rollup.RollupOutput
	return result.output.flatMap((o) => (o.type === 'chunk' ? o.moduleIds : []))
}

const LOCALE = /chrono-node\/dist\/esm\/locales\/([^/]+)\//
const languagesIn = (ids: string[]) => [...new Set(ids.flatMap((id): string[] => LOCALE.exec(id)?.slice(1) ?? []))].sort()

// Phrases for both readers: relative days, weekdays, next and last, month names, numbers in both
// orders, times, ranges, time zones, nonsense and empty.
const PHRASES = [
	'today', 'tomorrow', 'yesterday', 'now', 'tonight', 'this morning', 'tomorrow evening', 'the day after tomorrow',
	'in 3 days', 'in 2 weeks', 'in 1 month', 'in a year', '3 days ago', 'a week ago', '2 months from now', 'in 90 minutes',
	'tod', 'tom', 'tmrw', 'yest', 'yday',
	'fri', 'friday', 'Friday 3pm', 'mon', 'sunday', 'this friday', 'next friday', 'last monday', 'next week', 'last week',
	'next month', 'last year', 'this weekend', 'next tuesday at 9:30',
	'Dec 3', 'dec 1 at 9:30', 'Nov 12, 2026', 'Nov 12 2026 9:30 am', '12 November', '3rd of April', 'April 3rd 2027',
	'january', 'Sept 5', 'february 29 2028', 'february 30',
	'3/4', '3/4/2026', '03/11/2026', '11/03/2026', '13/4/2026', '4/13/2026', '31/12/2026', '12/31/2026', '2026-11-12',
	'2026/11/12', '12.11.2026', '3-4-2026', '1/2/26',
	'3pm', '9am', '9:30', '21:30', 'noon', 'midnight', 'at 5', "5 o'clock", 'today 3pm', 'tmrw 9am', '7:45 pm tomorrow',
	'dec 1 to dec 3', 'Nov 12 - Nov 14', '9am-5pm', 'from monday to friday', '3/4 - 3/8',
	'3pm EST', '9:00 UTC', '10am PST tomorrow', '2026-11-12T09:30:00Z', '2026-11-12T09:30:00+05:30', 'noon GMT', '5pm CET',
	'', ' ', 'not a date', 'call mom tomorrow', 'asdf', '42', '0', '???', 'friday the 13th of never',
]
// A Wednesday morning and a Sunday evening at a year's end, so "next", "last" and the year roll over.
const REFS = [new Date(2026, 11, 9, 10, 30), new Date(2026, 11, 27, 21, 15)]

type Readers = { casual: Chrono; enCasual: Chrono; GB: Chrono }

const point = (c: ParsedComponents | undefined) => c && { date: c.date().toISOString(), hour: c.isCertain('hour'), day: c.isCertain('day'), month: c.isCertain('month'), year: c.isCertain('year'), zone: c.get('timezoneOffset') ?? null }

/** Every result of every reader, both ways of `forwardDate`, each phrase and reference date. */
function readAll(readers: Readers) {
	const out: Record<string, unknown> = {}
	for (const [name, reader] of Object.entries(readers))
		for (const forwardDate of [false, true])
			for (const ref of REFS)
				for (const phrase of PHRASES) out[`${name} ${forwardDate} ${ref.toISOString()} ${JSON.stringify(phrase)}`] = reader.parse(phrase, ref, { forwardDate }).map((r) => ({ index: r.index, text: r.text, start: point(r.start), end: point(r.end) }))
	return out
}

type Built = { dates: { loadDateParser(): Promise<void>; parseTypedDate: typeof parseTypedDate }; mention: { loadNaturalDates(): Promise<void>; typedDate: typeof typedDate }; english(): Promise<{ casual: Chrono; GB: Chrono }> }

/** What the two call sites give back, for every phrase and reference date: the day picker's three formats and the mention. */
function callSites(read: Pick<Built['dates'], 'parseTypedDate'> & Pick<Built['mention'], 'typedDate'>) {
	const out: Record<string, unknown> = {}
	for (const ref of REFS)
		for (const phrase of PHRASES) {
			const key = `${ref.toISOString()} ${JSON.stringify(phrase)}`
			out[`picker ${key}`] = read.parseTypedDate(phrase, ref)
			out[`picker mdy ${key}`] = read.parseTypedDate(phrase, ref, 'mdy')
			out[`picker dmy ${key}`] = read.parseTypedDate(phrase, ref, 'dmy')
			out[`mention ${key}`] = read.typedDate(phrase, ref)
		}
	return out
}

const outDirs: string[] = []
const tempDir = () => {
	const dir = mkdtempSync(join(tmpdir(), 'chrono-readers-'))
	outDirs.push(dir)
	return dir
}
afterAll(() => {
	for (const dir of outDirs) rmSync(dir, { recursive: true, force: true })
})

describe("the date readers' build has only English in it", () => {
	let outDir: string
	let moduleIds: string[]
	beforeAll(async () => {
		outDir = tempDir()
		// `english` takes `en` the way the call sites do, so the built readers can be compared directly.
		moduleIds = await buildEntry(`export * as dates from ${JSON.stringify(DATES)}\nexport * as mention from ${JSON.stringify(MENTION)}\nexport const english = () => import('chrono-node').then(({ en }) => en)\n`, outDir)
	}, 60_000)

	it('bundles the two readers and chrono-node English, and no other language', () => {
		expect(moduleIds).toEqual(expect.arrayContaining([DATES, MENTION]))
		expect(languagesIn(moduleIds)).toEqual(['en'])
	})

	it('would see the other languages if the whole package were kept (the check itself works)', async () => {
		const ids = await buildEntry(`export const whole = () => import('chrono-node')\n`, tempDir())
		expect(languagesIn(ids)).toEqual(expect.arrayContaining(['de', 'fr', 'ja']))
	}, 60_000)

	describe('and reads as the whole package does', () => {
		let built: Built
		beforeAll(async () => {
			built = await import(/* @vite-ignore */ pathToFileURL(join(outDir, 'entry.js')).href)
			await Promise.all([built.dates.loadDateParser(), built.mention.loadNaturalDates(), loadDateParser(), loadNaturalDates()])
		})

		it("gives the same results from chrono-node's readers, for every phrase, reader and forwardDate", async () => {
			const whole = await import('chrono-node')
			const english = await built.english()
			// The built readers are their own copy, not the package's.
			expect(english.casual).not.toBe(whole.casual)
			const before = readAll({ casual: whole.casual, enCasual: whole.en.casual, GB: whole.en.GB })
			const after = readAll({ casual: english.casual, enCasual: english.casual, GB: english.GB })
			expect(Object.keys(after)).toEqual(Object.keys(before))
			for (const key of Object.keys(before)) expect(after[key], key).toEqual(before[key])
		})

		it('gives the same dates from the date picker and the mention', () => {
			const before = callSites({ parseTypedDate, typedDate })
			const after = callSites({ parseTypedDate: built.dates.parseTypedDate, typedDate: built.mention.typedDate })
			for (const key of Object.keys(before)) expect(after[key], key).toEqual(before[key])
		})

		it('reads most phrases, and 3/4 month-first or day-first by format (the comparison has teeth)', () => {
			const read = Object.values(callSites({ parseTypedDate, typedDate })).filter(Boolean)
			expect(read.length).toBeGreaterThan(PHRASES.length * REFS.length * 2)
			expect(parseTypedDate('3/4/2026', REFS[0], 'mdy')?.day).toBe('2026-03-04')
			expect(parseTypedDate('3/4/2026', REFS[0], 'dmy')?.day).toBe('2026-04-03')
		})
	})
})
