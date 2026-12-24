// @vitest-environment node
// What `parasol({ offline })` puts in sw.js: which files, and a version that follows their content. The worker's own
// behavior is tested in a browser (apps/catalog/tests/offline.spec.ts).
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build } from 'vite'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { offlineFile, offlinePattern } from './offline.mjs'
import { parasol } from './vite.mjs'

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'parasol-offline-')))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function put(files, at = dir) {
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(at, path)), { recursive: true })
		writeFileSync(join(at, path), text)
	}
	return Object.keys(files)
}
/** The options an sw.js runs with. */
const optionsOf = (source) => JSON.parse(/\)\((\{.*\})\)\n$/.exec(source)[1])

describe('offlineFile', () => {
	const base = { 'index.html': '<p>', 'assets/a-1.js': 'one', 'assets/a-1.js.map': '{}', 'about.html': 'about', 'docs/index.html': 'docs', _headers: '/*', _redirects: '', '.DS_Store': '', '.well-known/x': '', '404.html': '', 'sw.js': 'old', 'words/en.txt': 'words' }
	const make = (options = {}, files = base) => optionsOf(offlineFile({ outDir: dir, paths: [...put(files), 'not-written.js'], assetsDir: 'assets', options }).source)

	it('lists what the app loads, and leaves out host files, maps and skipped files', () => {
		expect(Object.keys(make().files)).toEqual(['about.html', 'assets/a-1.js', 'docs/', '', 'words/en.txt'])
		const some = make({ skip: ['about.html', /^docs/], saveOnUse: ['/words/**'] })
		expect(Object.keys(some.files)).toEqual(['assets/a-1.js', ''])
		expect(Object.keys(some.onUse)).toEqual(['words/en.txt'])
	})

	it('has the same version for the same files, and another when any content changes at the same length', () => {
		const version = make().version
		expect(make().version).toBe(version)
		for (const path of ['index.html', 'assets/a-1.js', 'words/en.txt']) {
			const changed = make({}, { ...base, [path]: base[path].toUpperCase() })
			expect(changed.version, path).not.toBe(version)
		}
		expect(make({ skip: ['about.html'] }).version).not.toBe(version)
	})
})

describe('offlinePattern', () => {
	it.each([
		['brand/**', ['brand/a.png', 'brand/x/a.png', 'brand'], ['brands/a.png', 'x/brand/a.png']],
		['**/*.wav', ['a.wav', 'x/y/a.wav'], ['a.wav.txt']],
		['*.txt', ['a.txt'], ['x/a.txt', 'atxt']],
		[/\.png$/g, ['a.png', 'x/a.png'], ['a.jpg']],
	])('%s', (pattern, matches, others) => {
		const re = offlinePattern(pattern)
		for (const path of matches) expect(re.test(path), path).toBe(true)
		for (const path of others) expect(re.test(path), path).toBe(false)
	})
})

describe('parasol({ offline }) in a build', () => {
	const root = join(dir, 'app')
	put({ 'index.html': '<!doctype html><script type="module" src="./main.js"></script>', 'main.js': 'console.log(1)' }, root)
	const run = async (option, config = {}) => {
		const said = []
		const customLogger = { info: (m) => said.push(m), warn: (m) => said.push(m), warnOnce() {}, error: vi.fn(), clearScreen() {}, hasErrorLogged: () => false, hasWarned: false }
		await build({ configFile: false, root, customLogger, plugins: [parasol({ icons: false, offline: option })], ...config })
		return said.join('\n')
	}

	it('says how much it saves, and that nothing starts it', async () => {
		const said = await run(true)
		expect(said).toMatch(/sw\.js saves 2 files for offline use/)
		expect(said).toContain('offline.start({ toaster })')
	})

	it('refuses a base on another origin, and a public/sw.js of the app’s own', async () => {
		await expect(run(true, { base: 'https://cdn.example.com/' })).rejects.toThrow(/another origin/)
		put({ 'public/sw.js': '' }, root)
		await expect(run(true)).rejects.toThrow(/public\/ has one already/)
	})
})
