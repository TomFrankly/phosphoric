// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { runsGitStash } from './hooks/no-git-stash.mjs'

it.each(['git stash', 'git stash pop', 'git -C ../other stash list', 'npm test && git stash', 'bash -c "git stash pop"'])('blocks %j', (command) => {
	expect(runsGitStash(command)).toBe(true)
})

it.each(['git status', 'git commit -m "never stash; use a worktree"', 'git checkout stash-notes'])('allows %j', (command) => {
	expect(runsGitStash(command)).toBe(false)
})

it('exits 2 with the alternatives when it blocks', () => {
	const hook = fileURLToPath(new URL('./hooks/no-git-stash.mjs', import.meta.url))
	const run = spawnSync(process.execPath, [hook], { input: JSON.stringify({ tool_input: { command: 'git -C . stash' } }), encoding: 'utf8' })
	expect(run.status).toBe(2)
	expect(run.stderr).toContain('git worktree add ../scratch')
})
