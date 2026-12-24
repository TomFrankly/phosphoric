/**
 * Puts Phosphoric in your Notion, or updates it there. docs/notion.md is the guide.
 *
 *   npm run notion:deploy -- --page <link>       the first time: makes a Pages database under that page
 *   npm run notion:deploy -- --database <link>   the first time, on a database you already have
 *   npm run notion:deploy                        after that: builds and publishes the newest version
 *
 *   --dry-run                                    say what would be made or used, and stop
 *
 * What it made is remembered in notion/.notion.json (git-ignored), so it can be run again after a
 * step that failed. It never sees the connection token: that's typed into the block, in Notion.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const here = dirname(fileURLToPath(import.meta.url))
const ntn = resolve(here, 'node_modules/.bin/ntn')
const file = resolve(here, '.notion.json')
const VERSION = '2026-12-01'
const KEY = 'phosphoric'

const stop = (message) => {
	console.error(`\n${message}\n`)
	process.exit(1)
}
const { values: given } = parseArgs({ options: { page: { type: 'string' }, database: { type: 'string' }, 'dry-run': { type: 'boolean' } } })

function run(args, { cwd = here, show = false, may = false } = {}) {
	const r = spawnSync(ntn, args, { cwd, encoding: 'utf8', stdio: ['ignore', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'], shell: process.platform === 'win32' })
	if (r.status === 0) return r.stdout ?? ''
	if (may) return null
	stop(`\`ntn ${args.slice(0, 3).join(' ')}\` failed.\n${r.stderr ?? r.error?.message ?? ''}`.trimEnd())
}
const json = (args, options) => {
	const out = run(args, options)
	return out === null ? null : JSON.parse(out)
}
const api = (path, method = 'GET', body) => json(['api', path, '-X', method, '--notion-version', VERSION, ...(body ? ['-d', JSON.stringify(body)] : [])])
/** The id in a Notion link, or the id itself. */
const idOf = (link, what) => {
	const m = /([0-9a-f]{32})$/i.exec(link.split(/[?#]/)[0].replace(/\/$/, '').replaceAll('-', ''))
	return m ? m[1].toLowerCase() : stop(`${what} has to be a Notion link or id. This isn’t one: ${link}`)
}

// ── Ready? ──

if (!existsSync(ntn)) stop('Notion’s tools aren’t installed yet. Run: npm run notion:install')
if (run(['whoami', '--json'], { may: true }) === null) stop('You’re not signed in to Notion’s command line. Run this yourself, as it opens a browser:\n\n  notion/node_modules/.bin/ntn login')
const can = json(['workers', 'availability', '--json'])
if (can.workersAvailability !== 'enabled') stop(`Workers are off in this workspace (${can.workersAvailability}). A workspace owner can turn them on in Notion’s settings.`)
if (can.customBlocksAvailability !== 'enabled') stop(`Custom blocks are off in this workspace (${can.customBlocksAvailability}). A workspace owner can turn them on in Notion’s settings.`)
if (!can.canCreateWorker) stop('Your Notion account can’t make Workers in this workspace. Ask a workspace owner to allow it.')

const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const keep = (more) => writeFileSync(file, JSON.stringify(Object.assign(kept, more), null, '\t') + '\n')

// ── The database ──

function sourceOf(link) {
	const id = idOf(link, '--database')
	const all = json(['api', `/v1/databases/${id}`, '--notion-version', VERSION], { may: true })?.data_sources ?? []
	if (all.length > 1) stop(`That database has more than one data source. Give the id of the one to use (in Notion: Manage data sources, then Copy data source ID): ${all.map((s) => s.name).join(', ')}`)
	return all[0]?.id ?? id
}
let source = given.database ? sourceOf(given.database) : kept.source
if (!source && !given.page) stop('Which page should the database go in? Give its link, or a database you already have:\n\n  npm run notion:deploy -- --page <link to a Notion page>\n  npm run notion:deploy -- --database <link to a database>')
const found = source && api(`/v1/data_sources/${source}`)
console.log(
	[
		found ? `Use the database ${found.title?.map((t) => t.plain_text).join('') || 'Untitled'}, as it is` : 'Make a database named Pages under the page you gave',
		'Build Phosphoric and publish it as a custom block',
		kept.block ? 'Update the page it’s on' : 'Make a page with Phosphoric on it',
	]
		.map((line) => `- ${line}`)
		.join('\n'),
)
if (given['dry-run']) process.exit(0)

if (!source) {
	const made = api('/v1/databases', 'POST', { parent: { type: 'page_id', page_id: idOf(given.page, '--page') }, title: [{ type: 'text', text: { content: 'Pages' } }], initial_data_source: { properties: { Name: { type: 'title', title: {} } } } })
	source = made.data_sources[0].id
	console.log(`Made Pages: ${made.url}`)
}
// Kept at once, so a second try goes on from here.
keep({ source })
const title = Object.values(api(`/v1/data_sources/${source}`).properties).find((p) => p.type === 'title')
const bindings = [{ key: 'pages', data_source_id: source, property_ids_by_key: { title: title.id } }]

// ── The block ──

const built = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', resolve(here, 'pack.mjs')], { stdio: 'inherit' })
if (built.status) stop('The build failed.')
const deploy = resolve(here, 'deploy')
mkdirSync(deploy, { recursive: true })
const worker = resolve(deploy, 'workers.json')
if (kept.worker) writeFileSync(worker, JSON.stringify(kept.worker, null, 2) + '\n')
// (A first deploy that failed halfway may have made the Worker already: this then goes on with it.)
run(['workers', 'deploy', '--no-git', ...(existsSync(worker) ? [] : ['--name', 'Phosphoric'])], { cwd: deploy, show: true })
keep({ worker: JSON.parse(readFileSync(worker, 'utf8')) })

const first = !kept.block
const page = json(['workers', 'customblocks', 'make', '--key', KEY, '--json', ...(kept.block ? ['--target', kept.block] : []), '--bindings', JSON.stringify(bindings)], { cwd: deploy })
keep({ block: page.block_id })

console.log(`\nPhosphoric is at ${page.block_url}`)
if (first)
	console.log(`
Left to do, by you, in Notion:
1. Make a connection at https://app.notion.com/developers/connections that can read, update and insert content.
2. In its Content access tab, give it the database, and any other page you want to open in the terminal.
3. Open the page above, allow api.notion.com, and paste the connection’s token where the terminal asks for it. It stays in that browser. Don’t paste it into a chat or a file.`)
