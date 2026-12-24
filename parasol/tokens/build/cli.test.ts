// @vitest-environment node
/** `npm run tokens:build` (cli.mjs): reads the fixture tree, writes the five files, --check. */
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { OUTPUT_FILES } from './index'

const CLI = resolve(__dirname, 'cli.mjs')
const IN = resolve(__dirname, '__fixtures__/basic')
const EXPECTED = resolve(__dirname, '__fixtures__/basic.expected')
const out = mkdtempSync(join(tmpdir(), 'parasol-tokens-'))
afterAll(() => rmSync(out, { recursive: true, force: true }))

const run = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

describe('tokens:build', () => {
	it('writes the outputs for a token tree', () => {
		const log = execFileSync(process.execPath, [CLI, '--in', IN, '--out', out], { encoding: 'utf8' })
		expect(log).toContain('31 tokens, 2 themes (light, dark)')
		for (const name of OUTPUT_FILES) expect(readFileSync(join(out, name), 'utf8'), name).toBe(readFileSync(join(EXPECTED, name), 'utf8'))
		expect(run('--in', IN, '--out', out).stdout).toContain('(unchanged)')
	}, 20_000)

	it('--check passes when up to date and fails when stale', () => {
		expect(run('--in', IN, '--out', out, '--check').status).toBe(0)
		writeFileSync(join(out, 'tokens.css'), '/* edited */\n')
		const stale = run('--in', IN, '--out', out, '--check')
		expect(stale.status).toBe(1)
		expect(stale.stderr).toContain('stale output')
		expect(readFileSync(join(out, 'tokens.css'), 'utf8')).toBe('/* edited */\n')
	}, 20_000)

	it('reports token errors and a missing resolver', () => {
		const none = run('--in', out, '--out', out)
		expect(none.status).toBe(1)
		expect(none.stderr).toContain("resolver.json doesn't exist")
	}, 20_000)
})

describe('check:design stale-output gate', () => {
	const PKG = resolve(__dirname, '..')
	const copy = mkdtempSync(join(tmpdir(), 'parasol-tokens-generated-'))
	afterAll(() => rmSync(copy, { recursive: true, force: true }))

	it('runs the check first', () => {
		const pkg = JSON.parse(readFileSync(resolve(PKG, '../../package.json'), 'utf8'))
		expect(pkg.scripts['check:design']).toMatch(/^node packages\/tokens\/build\/cli\.mjs --check && /)
		expect(pkg.scripts.tokens).toBe(pkg.scripts['tokens:build'])
	})

	it('catches a hand-edited file in the committed output', () => {
		cpSync(join(PKG, 'generated'), copy, { recursive: true })
		expect(run('--out', copy, '--check').status, 'packages/tokens/generated is stale: run npm run tokens:build').toBe(0)
		const css = join(copy, 'tokens.css')
		writeFileSync(css, readFileSync(css, 'utf8').replace(/#[0-9a-f]{6}/i, '#123456'))
		const stale = run('--out', copy, '--check')
		expect(stale.status).toBe(1)
		expect(stale.stderr).toContain('Run npm run tokens:build')
		expect(stale.stderr).toContain('tokens.css')
	}, 20_000)
})
