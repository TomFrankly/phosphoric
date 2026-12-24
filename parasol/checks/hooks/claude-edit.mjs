#!/usr/bin/env node
/**
 * A Claude Code hook: after an Edit or Write, check the edited file and tell the agent what the
 * edit added (findings the file didn't have at HEAD): errors block, warnings advise. Silent when
 * there is nothing new, when the file isn't one the lints read, or when anything goes wrong: a
 * hook must never get in the way.
 *
 * In the repo being worked on, .claude/settings.json:
 *
 *   { "hooks": { "PostToolUse": [{ "matcher": "Edit|Write|MultiEdit",
 *       "hooks": [{ "type": "command", "command": "node /path/to/Parasol UI/packages/checks/hooks/claude-edit.mjs" }] }] } }
 *
 * Exit 2 with the findings on stderr is how a hook hands text back to the agent.
 */
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { CONFIG_FILE, check, lintById } from '../src/run.mjs'

let input = ''
process.stdin.on('data', (chunk) => (input += chunk))
process.stdin.on('end', () => {
	try {
		const file = JSON.parse(input)?.tool_input?.file_path
		if (!file) return
		// The repo: the nearest folder up with settings for the check, else with .git.
		let root = null
		for (const marker of [CONFIG_FILE, '.git']) {
			for (let dir = dirname(resolve(file)); !root && dir !== dirname(dir); dir = dirname(dir)) if (existsSync(join(dir, marker))) root = dir
			if (root) break
		}
		if (!root) return
		const r = check(root, { files: [resolve(file)], changed: 'HEAD', contrast: false })
		const found = [...r.errors, ...r.warnings]
		if (!found.length) return
		const lints = [...new Set(found.map((f) => f.lint))]
		const text = [
			`parasol-check: this edit added ${r.errors.length} design-rule error${r.errors.length === 1 ? '' : 's'} and ${r.warnings.length} warning${r.warnings.length === 1 ? '' : 's'}.`,
			...found.map((f) => `  ${f.file}:${f.line}  ${f.level === 'warn' ? 'warn  ' : ''}${f.lint} (rule ${f.rule})  ${f.what}`),
			...lints.map((id) => `  ${id}: ${(r.kit && lintById.get(id).kitFix) || lintById.get(id).fix}`),
			'  The rule in full: parasol-check explain <lint>',
		].join('\n')
		// An error blocks (exit 2, on stderr); a warning only advises, as context for the agent.
		if (r.errors.length) {
			console.error(text)
			process.exitCode = 2
		} else console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: text } }))
	} catch {
		// Not a git repo, a file outside it, bad input: say nothing.
	}
})
