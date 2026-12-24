// @vitest-environment node
// @parasolui/ui/theme in a bundler other than Vite: esbuild leaves Vite's import.meta.glob as it is, so the theme
// files' module (@parasolui/tokens/theme-sheets) can't run. Importing the theme state must still work, and a theme then
// says why it has no file. The bundle runs in plain Node, outside Vitest (which provides import.meta.glob itself).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { describe, expect, it } from 'vitest'

// A page in a browser: no stylesheet says on or off, and a theme file is asked for by hand.
const RUN = `
globalThis.document = { head: { querySelector: () => null, querySelectorAll: () => [] }, getElementById: () => null }
const warnings = []
console.warn = (m) => warnings.push(m)
const mod = await import('./out.mjs')
mod.useThemeSheets({})
const ok = await mod.loadThemeSheet('nordDark')
console.log(JSON.stringify({ ok, warnings }))
`

describe('@parasolui/ui/theme without Vite', () => {
	it('imports when bundled by esbuild, and says why a theme has no file', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'theme-sheets-'))
		try {
			await build({ entryPoints: [resolve(__dirname, 'theme-sheets.ts')], bundle: true, format: 'esm', platform: 'neutral', outfile: join(dir, 'out.mjs'), logLevel: 'silent', mainFields: ['module', 'main'], conditions: ['svelte', 'import'] })
			writeFileSync(join(dir, 'run.mjs'), RUN)
			const { ok, warnings } = JSON.parse(execFileSync(process.execPath, ['run.mjs'], { cwd: dir, encoding: 'utf8' }))
			expect(ok).toBe(false)
			expect(warnings).toEqual([expect.stringContaining('parasol-all-themes.css')])
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})
})
