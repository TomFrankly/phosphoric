// @vitest-environment node
// The plugin's build defaults: a small app with no build target of its own keeps class fields, private members and
// `?.` native, and keeps Vite's module preload polyfill and the CSS Vite alone would give it.
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { build } from 'vite'
import { afterAll, describe, expect, it } from 'vitest'
import { iconsWarning, parasol } from './vite.mjs'

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'parasol-build-')))
writeFileSync(join(dir, 'index.html'), '<!doctype html><script type="module" src="./main.js"></script>')
writeFileSync(join(dir, 'main.js'), "import './app.css'\nimport { Counter } from './counter.svelte.js'\nconst counter = new Counter()\ncounter.add()\ndocument.body.textContent = String(counter.count ?? document.title?.length)\n")
writeFileSync(join(dir, 'counter.svelte.js'), 'export class Counter {\n\tcount = $state(0)\n\t#step = $state(1)\n\tadd() { this.count += this.#step }\n}\n')
writeFileSync(join(dir, 'app.css'), '.row { color: red; & .name { color: blue } }\n.fade { transition: opacity 0.12s cubic-bezier(0.2, 0, 0, 1) 40ms; inset: 0 }\n')
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** The built entry's JS and CSS for the app, with the plugins and build options given. */
async function built(plugins, options = {}) {
	const result = await build({
		configFile: false,
		root: dir,
		logLevel: 'silent',
		plugins: [svelte({ configFile: false }), ...plugins],
		build: { write: false, rollupOptions: { external: [/^svelte/] }, ...options },
	})
	const output = (Array.isArray(result) ? result[0] : result).output
	const code = (fileName) => output.find((file) => file.fileName.endsWith(fileName))
	return { js: output.find((file) => file.type === 'chunk' && file.isEntry).code, css: String(code('.css').source) }
}

const lowered = /Cannot add the same private member|new WeakMap/

describe('parasol() build defaults', () => {
	it('keeps class fields, private members and ?. native when the app sets no target', async () => {
		const { js } = await built([parasol()])
		expect(js).not.toMatch(lowered)
		expect(js).toMatch(/#\w+/)
		expect(js).toContain('?.')
	})

	it('keeps Vite’s module preload polyfill', async () => {
		const { js } = await built([parasol()])
		expect(js).toContain('link[rel="modulepreload"]')
	})

	it('leaves the CSS as Vite alone builds it', async () => {
		const [ours, vites] = await Promise.all([built([parasol()]), built([])])
		expect(ours.css).toBe(vites.css)
		expect(vites.js).toMatch(lowered)
	})

	it('leaves an app’s own target alone', async () => {
		const { js } = await built([parasol()], { target: 'es2020' })
		expect(js).toMatch(lowered)
	})
})

describe('parasol() config for a build', () => {
	const added = (config) => parasol().config(config, { command: 'build', mode: 'production' })

	it('adds only esbuild’s supported syntax, and only with no target of the app’s own', () => {
		const ours = added({})
		expect(ours.build).toBeUndefined()
		expect(ours.esbuild.supported).toMatchObject({ 'class-private-field': true, 'optional-chain': true })
		expect(added({ build: { target: 'es2020' } }).esbuild).toBeUndefined()
		expect(added({ esbuild: false }).esbuild).toBeUndefined()
	})

	it('keeps the app’s own answers for esbuild', () => {
		const { esbuild } = added({ esbuild: { supported: { 'optional-chain': false, bigint: true } } })
		expect(esbuild.supported).toMatchObject({ 'class-private-field': true, 'optional-chain': false, bigint: true })
	})
})

describe('parasol() icons', () => {
	it('warns an app that bundles no icons, unless it fetches them on purpose', () => {
		expect(iconsWarning(undefined)).toMatch(/no `icons` bundle/)
		expect(iconsWarning('src/app-icons.ts')).toBeNull()
		expect(iconsWarning(false)).toBeNull()
	})
})
