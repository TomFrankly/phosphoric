/**
 * The palette search audit (2026-10-29): one set of commands an app's palette would hold (a
 * writing app's, with a launcher's names among them) and the queries people type, run through the real `search`. The test beside it
 * (palette-search.audit.test.ts) holds the rules the audit settled; `node
 * packages/ui/scripts/search-audit.mjs` writes what each query shows, before and after a change, for
 * design/search-audit/index.html to set side by side.
 */
import type { Found, SearchOptions, Searchable } from './palette-search'

export type AuditRow = Searchable & { id: string; searchLast?: boolean }

const row = (id: string, label: string, group: string, more: Partial<AuditRow> = {}): AuditRow => ({ id, label, group, ...more })
const setting = (id: string, label: string, aliases: string[] = []): AuditRow => row(`settings.${id}`, `${label} settings`, 'Settings', { aliases, searchLast: true })

export const AUDIT_ROWS: AuditRow[] = [
	row('doc.new', 'New document', 'Document', { aliases: ['create', 'add'] }),
	row('doc.newProject', 'New project', 'Document'),
	row('doc.duplicate', 'Duplicate', 'Document', { aliases: ['copy'] }),
	row('doc.delete', 'Delete document', 'Document', { aliases: ['remove', 'trash'] }),
	row('doc.publish', 'Publish', 'Document', { aliases: ['go live'] }),
	row('doc.unpublish', 'Unpublish', 'Document'),
	row('doc.properties', 'Properties', 'Document', { aliases: ['fields', 'metadata'] }),
	row('doc.revisions', 'Revision history', 'Document', { aliases: ['versions'] }),
	row('doc.restore', 'Restore a revision', 'Document'),
	row('doc.export', 'Export as Markdown', 'Document', { aliases: ['download'] }),
	row('doc.pdf', 'Save page as PDF', 'Document', { aliases: ['print'] }),
	row('doc.copyLink', 'Copy link', 'Document', { aliases: ['url', 'share'] }),
	row('go.documents', 'Documents', 'Go to', { aliases: ['posts', 'pages'] }),
	row('go.media', 'Media', 'Go to', { aliases: ['images', 'pictures', 'files'] }),
	row('go.links', 'Links', 'Go to'),
	row('go.linkChecker', 'Link checker', 'Go to', { aliases: ['broken links'] }),
	row('go.home', 'Home', 'Go to'),
	row('go.history', 'History', 'Go to', { aliases: ['captures', 'recent'] }),
	row('go.tools', 'Tools', 'Go to'),
	row('go.workflows', 'All workflows', 'Go to', { aliases: ['flows'] }),
	row('go.folder', 'Folder', 'Go to'),
	row('flow.new', 'New workflow', 'Workflows', { aliases: ['flow'] }),
	row('flow.notion', 'Send to Notion', 'Workflows'),
	row('search.documents', 'Search documents', 'Search', { aliases: ['find'] }),
	row('search.replace', 'Find and replace', 'Search'),
	row('view.sidebar', 'Hide sidebar', 'View', { also: 'Show sidebar' }),
	row('view.focus', 'Focus Mode', 'Writing'),
	row('view.hemingway', 'Hemingway Mode', 'Writing'),
	row('view.paper', 'Paper Mode', 'Writing', { aliases: ['desk', 'background'] }),
	row('view.teleprompter', 'Teleprompter', 'Writing'),
	row('view.reader', 'Reader mode', 'View', { aliases: ['article'] }),
	row('view.zoomIn', 'Zoom in', 'View'),
	row('view.zoomOut', 'Zoom out', 'View'),
	row('view.toc', 'Table of contents', 'View', { aliases: ['outline'] }),
	row('view.wordCount', 'Word count', 'View'),
	row('look.theme', 'Set theme…', 'Appearance', { aliases: ['dark', 'light', 'colors'] }),
	row('look.dark', 'Dark mode', 'Appearance'),
	row('look.customize', 'Customize look', 'Appearance', { aliases: ['style'] }),
	row('look.textSize', 'Text size', 'Appearance', { aliases: ['font size', 'larger'] }),
	row('look.motion', 'Reduce motion', 'Appearance', { aliases: ['animations'] }),
	row('edit.undo', 'Undo', 'Edit'),
	row('edit.redo', 'Redo', 'Edit'),
	row('edit.selectAll', 'Select all', 'Edit'),
	row('edit.bold', 'Bold', 'Format'),
	row('edit.heading', 'Heading 1', 'Format', { aliases: ['title'] }),
	row('edit.code', 'Code block', 'Format'),
	row('edit.quote', 'Quote', 'Format'),
	row('edit.table', 'Insert table', 'Insert'),
	row('edit.image', 'Insert image', 'Insert', { aliases: ['picture', 'photo'] }),
	row('edit.divider', 'Divider', 'Insert', { aliases: ['separator', 'line'] }),
	row('app.shortcuts', 'Keyboard shortcuts', 'Help', { aliases: ['keys', 'hotkeys'] }),
	row('app.help', 'Help and support', 'Help'),
	row('app.signOut', 'Sign out', 'Account', { aliases: ['log out'] }),
	row('app.scratchpad', 'Scratchpad', 'Tools', { aliases: ['notes'] }),
	row('app.csv', 'Copy table as CSV', 'Tools'),
	row('app.screenshot', 'Take a screenshot', 'Tools', { aliases: ['capture'] }),
	setting('appearance', 'Appearance', ['theme', 'dark']),
	setting('writing', 'Writing', ['focus', 'paper']),
	setting('shortcuts', 'Keyboard shortcuts', ['keys']),
	setting('account', 'Account', ['profile', 'email']),
	setting('palette', 'Command palette', ['recent', 'launcher']),
	setting('privacy', 'Privacy', ['security']),
]

/** What people type: single letters, pairs, initials, words, words with typos, and two-word searches. */
export const AUDIT_QUERIES = [
	'a', 'd', 'f', 'h', 'n', 'p', 'r', 's', 't', 'w',
	'de', 'do', 'ex', 'fo', 'li', 'ne', 'no', 'pd', 're', 'se', 'sh', 'to', 'un',
	'rm', 'nw', 'fm', 'cl', 'ts',
	'new', 'set', 'doc', 'pdf', 'csv', 'key', 'tab', 'zoom', 'undo', 'link', 'mode', 'dark', 'look',
	'theme', 'focus', 'paper', 'flows', 'notion', 'folder', 'history', 'publish', 'restore', 'export',
	'settings', 'workflow', 'capture', 'search', 'help',
	'pblsh', 'mrkdwn', 'scrn',
	'new doc', 'zoom out', 'copy link', 'dark mode', 'keyboard settings', 'insert im',
]

export type AuditCase = { query: string; rows: { label: string; group?: string; via?: string }[] }

type SearchFn = (items: readonly AuditRow[], query: string, options?: SearchOptions<AuditRow>) => Found<AuditRow>[]

/** Use counts for the tie-breaking check: Export as Markdown is run often, Duplicate once. */
export const AUDIT_USES: Record<string, number> = { 'doc.export': 9, 'doc.duplicate': 1 }

/** Every query's rows, best first, as `search` (today's, or any other version of it) gives them. */
export function auditCases(searchWith: SearchFn, uses: Record<string, number> = AUDIT_USES): AuditCase[] {
	return AUDIT_QUERIES.map((query) => ({
		query,
		rows: searchWith(AUDIT_ROWS, query, { uses: (r) => uses[r.id] ?? 0, after: (r) => !!r.searchLast }).map((f) => ({
			label: f.item.label,
			group: f.item.group,
			...(f.via ? { via: f.via } : {}),
		})),
	}))
}
