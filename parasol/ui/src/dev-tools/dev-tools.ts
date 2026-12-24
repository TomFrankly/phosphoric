/**
 * The Dev tools shell's list (DevToolsShell.svelte), as data: the tools in their groups, the
 * search over their names and keywords, and remembering the last tool and the list's width.
 */
import type { IconName } from '../icons'

/** One tool in the shell's list. The app owns what a tool is; the shell needs only this. */
export type DevToolsEntry = {
	id: string
	title: string
	icon?: IconName
	/** The group it's listed under ("Inspect", "Data"); tools without one come first. */
	group?: string
	/** Its place in its group (lower first); then by title. */
	order?: number
	/** More words the search finds it by. */
	keywords?: readonly string[]
}

export type DevToolsGroup = { name?: string; tools: DevToolsEntry[] }

/** Whether `tool` matches the search `q` (already trimmed and lowercased; '' matches all). */
export function toolMatches(tool: DevToolsEntry, q: string): boolean {
	if (!q) return true
	return [tool.title, tool.group ?? '', tool.id, ...(tool.keywords ?? [])].some((w) => w.toLowerCase().includes(q))
}

/**
 * The tools the search keeps, in their groups: the groups in `order` first (as given), any other
 * group after them in the order first met, each group's tools by `order` then title.
 */
export function groupTools(tools: readonly DevToolsEntry[], query = '', order: readonly string[] = []): DevToolsGroup[] {
	const q = query.trim().toLowerCase()
	const byGroup = new Map<string | undefined, DevToolsEntry[]>()
	for (const t of tools) {
		if (!toolMatches(t, q)) continue
		const list = byGroup.get(t.group)
		if (list) list.push(t)
		else byGroup.set(t.group, [t])
	}
	const rank = (g: string | undefined) => (g === undefined ? -1 : order.includes(g) ? order.indexOf(g) : order.length)
	return [...byGroup.entries()]
		.map(([name, list]) => ({ name, tools: list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title)) }))
		.sort((a, b) => rank(a.name) - rank(b.name))
}

/** The list's width: its default, and the limits a drag keeps it in. */
export const DEV_TOOLS_LIST = { default: 232, min: 180, max: 360 } as const
/** The shell's width from which the list sits beside the page (as SettingsDialog's). */
export const DEV_TOOLS_SPLIT_AT = 600

/** Remembers the last tool and the list's width under `key` (localStorage; nothing without a key). */
export function devToolsMemory(key: string | undefined) {
	const at = (what: string) => (key ? `parasol-dev-tools:${key}:${what}` : null)
	const read = (what: string): string | null => {
		const k = at(what)
		if (!k) return null
		try {
			return localStorage.getItem(k)
		} catch {
			return null
		}
	}
	const write = (what: string, value: string | null) => {
		const k = at(what)
		if (!k) return
		try {
			if (value === null) localStorage.removeItem(k)
			else localStorage.setItem(k, value)
		} catch {
			// Remembering is a convenience.
		}
	}
	return {
		tool: () => read('tool'),
		setTool: (id: string | null) => write('tool', id),
		width: () => {
			const n = Number(read('width'))
			return Number.isFinite(n) && n >= DEV_TOOLS_LIST.min && n <= DEV_TOOLS_LIST.max ? n : null
		},
		setWidth: (w: number) => write('width', String(Math.round(w))),
	}
}
