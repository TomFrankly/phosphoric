import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { diff, sync } from './kit-sync.mjs'

const dirs: string[] = []
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))

const put = (file: string, text: string) => {
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, text)
}
const read = (file: string) => readFileSync(file, 'utf8')
const lines = (...l: string[]) => `${l.join('\n')}\n`

/** A kit repo with two commits, and an app whose parasol/ copied the first. */
function setup() {
	const root = mkdtempSync(join(tmpdir(), 'kit-sync-test-'))
	dirs.push(root)
	const kit = join(root, 'kit')
	const app = join(root, 'app')
	const git = (...args: string[]) => execFileSync('git', ['-C', kit, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args]).toString().trim()
	mkdirSync(kit)
	git('init', '-q')
	put(join(kit, 'packages/ui/a.ts'), lines('one', 'two', 'three', 'four', 'five'))
	put(join(kit, 'packages/ui/b.ts'), lines('b'))
	put(join(kit, 'packages/ui/gone.ts'), lines('gone'))
	put(join(kit, 'packages/views/v.ts'), lines('views'))
	git('add', '.')
	git('commit', '-qm', 'first')
	const first = git('rev-parse', 'HEAD')
	for (const f of ['a.ts', 'b.ts', 'gone.ts']) put(join(app, 'parasol/ui', f), read(join(kit, 'packages/ui', f)))
	put(join(app, 'parasol/kit-commit.txt'), `${first}\n`)
	// The kit's next commit: a.ts changes at its end, b.ts changes, gone.ts goes, new.ts comes, and
	// views (which the app didn't copy) changes.
	put(join(kit, 'packages/ui/a.ts'), lines('one', 'two', 'three', 'four', 'FIVE'))
	put(join(kit, 'packages/ui/b.ts'), lines('b, the kit’s'))
	rmSync(join(kit, 'packages/ui/gone.ts'))
	put(join(kit, 'packages/ui/new.ts'), lines('new'))
	put(join(kit, 'packages/views/v.ts'), lines('views 2'))
	git('add', '-A')
	git('commit', '-qm', 'second')
	return { kit, app, first, second: git('rev-parse', 'HEAD') }
}

describe('kit-sync', () => {
	it('takes the kit’s changes, merges them with the app’s, and records the new commit', () => {
		const { kit, app, second } = setup()
		// The app's own patch, at the other end of a.ts from the kit's change.
		put(join(app, 'parasol/ui/a.ts'), lines('ONE', 'two', 'three', 'four', 'five'))
		const r = sync(app, kit)
		expect(r).toMatchObject({ taken: ['parasol/ui/b.ts', 'parasol/ui/gone.ts', 'parasol/ui/new.ts'], merged: ['parasol/ui/a.ts'], conflict: [], kept: [] })
		expect(read(join(app, 'parasol/ui/a.ts'))).toBe(lines('ONE', 'two', 'three', 'four', 'FIVE'))
		expect(read(join(app, 'parasol/ui/new.ts'))).toBe(lines('new'))
		expect(existsSync(join(app, 'parasol/ui/gone.ts'))).toBe(false)
		expect(existsSync(join(app, 'parasol/views'))).toBe(false)
		expect(read(join(app, 'parasol/kit-commit.txt')).trim()).toBe(second)
	})

	it('leaves a conflict in the file with markers', () => {
		const { kit, app } = setup()
		put(join(app, 'parasol/ui/b.ts'), lines('b, the app’s'))
		const r = sync(app, kit)
		expect(r.conflict).toEqual(['parasol/ui/b.ts'])
		expect(read(join(app, 'parasol/ui/b.ts'))).toContain('<<<<<<< app')
	})

	it('prints the app’s own changes with the kit’s paths', () => {
		const { kit, app } = setup()
		expect(diff(app, kit)).toBe('')
		put(join(app, 'parasol/ui/a.ts'), lines('ONE', 'two', 'three', 'four', 'five'))
		const patch = diff(app, kit)
		expect(patch).toContain('diff --git a/packages/ui/a.ts b/packages/ui/a.ts')
		expect(patch).toContain('--- a/packages/ui/a.ts')
		expect(patch).toContain('-one\n+ONE')
	})
})
