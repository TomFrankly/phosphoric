#!/usr/bin/env node
// Claude Code PreToolUse hook: blocks `git stash`, whose list every worktree shares, so parallel agents pop each other's stashes.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const GIT_STASH = /\bgit(\s+(-C|-c)\s+\S+|\s+-\S+)*\s+stash($|[\s'"])/

export const runsGitStash = (command) => command.split(/;|&&|\|\||\||\n/).some((part) => GIT_STASH.test(part))

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
	let input = ''
	process.stdin.on('data', (chunk) => (input += chunk))
	process.stdin.on('end', () => {
		let command
		try {
			command = JSON.parse(input).tool_input.command
		} catch {
			return
		}
		if (typeof command !== 'string' || !runsGitStash(command)) return
		console.error('Blocked: no `git stash` here (the stash list is shared by every worktree). Instead use a throwaway worktree, `git worktree add ../scratch <base>`, or `git diff > /tmp/change.patch` and `git apply -R /tmp/change.patch`.')
		process.exitCode = 2
	})
}
