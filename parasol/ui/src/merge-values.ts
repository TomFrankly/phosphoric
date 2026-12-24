/**
 * Putting two people's (or two tabs') changes to one thing together (`@parasolui/ui/merge-values`).
 *
 * `base` is what both started from, `mine` what's here, `theirs` what came from elsewhere. Where only one of
 * them changed something, that change is taken; where both did, `mine` stays.
 */

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown) => JSON.stringify(v) ?? ''
/** Whether two values say the same, whatever order their keys were made in. */
export function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true
	if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameValue(v, b[i]))
	if (!plain(a) || !plain(b)) return a !== a && b !== b
	const keys = Object.keys(a)
	return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && sameValue(a[k], b[k]))
}
/** A value as text that's the same whatever order its keys were made in (a database may hand them back in another). */
export const sameText = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (plain(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? ''
/** Sets a key as the object's own, whatever its name (`__proto__`). */
export const setOwn = (o: object, key: string, value: unknown) => Object.defineProperty(o, key, { value, writable: true, enumerable: true, configurable: true })

/** An item's own name: its `id`, or for one without, its whole text. */
const nameOf = (v: unknown) => (plain(v) && (typeof v.id === 'string' || typeof v.id === 'number') ? `#${v.id}` : text(v))

/**
 * A list both changed: `mine`'s order, with what they added put after the item it follows there, and without
 * what either took away. An item both hold is merged. One they changed and `mine` took away comes back.
 */
export function mergeList<T>(base: readonly T[], mine: readonly T[], theirs: readonly T[], merge: (base: T | undefined, mine: T, theirs: T) => T = (b, m, t) => mergeValue(b, m, t) as T): T[] {
	const byName = (list: readonly T[]) => new Map(list.map((v) => [nameOf(v), v]))
	const [b, m, t] = [byName(base), byName(mine), byName(theirs)]
	// A list that names one thing twice can't be matched up.
	if (m.size !== mine.length || t.size !== theirs.length) return [...mine]
	const kept = (name: string) => (m.has(name) ? t.has(name) || !b.has(name) || !sameValue(b.get(name), m.get(name)) : !b.has(name) || !sameValue(b.get(name), t.get(name)))
	const moved = (list: Map<string, T>) => {
		const both = (l: Iterable<string>, other: Map<string, T>) => [...l].filter((n) => other.has(n))
		return !sameValue(both(list.keys(), b), both(b.keys(), list))
	}
	// The one that moved things sets the order; the other's additions go in where they stood.
	const [lead, other] = moved(t) && !moved(m) ? [t, m] : [m, t]
	const order = [...lead.keys()].filter(kept)
	let after = -1
	for (const name of other.keys()) {
		const at = order.indexOf(name)
		if (at >= 0) after = at
		else if (kept(name)) order.splice(++after, 0, name)
	}
	return order.map((n) => (m.has(n) && t.has(n) ? merge(b.get(n), m.get(n)!, t.get(n)!) : ((m.has(n) ? m.get(n) : t.get(n)) as T)))
}

/** Two changes of one value put together: an object key by key, a list item by item (by `id`, or by what it says). */
export function mergeValue(base: unknown, mine: unknown, theirs: unknown): unknown {
	if (sameValue(mine, theirs) || sameValue(base, theirs)) return mine
	if (sameValue(base, mine)) return theirs
	if (Array.isArray(mine) && Array.isArray(theirs)) return mergeList(Array.isArray(base) ? base : [], mine, theirs)
	if (!plain(mine) || !plain(theirs)) return mine
	const was = plain(base) ? base : {}
	const out: Record<string, unknown> = {}
	for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
		const [b, m, t] = [was, mine, theirs].map((o) => (Object.hasOwn(o, key) ? o[key] : undefined))
		const [hadB, hasM, hasT] = [was, mine, theirs].map((o) => Object.hasOwn(o, key))
		if (hasM && hasT) setOwn(out, key, mergeValue(b, m, t))
		// Taken away by one: gone, unless the other changed it.
		else if (hasM ? !hadB || !sameValue(b, m) : !hadB || !sameValue(b, t)) setOwn(out, key, hasM ? m : t)
	}
	return out
}

/** A page put together from two. `conflict`: both changed the same block, and `doc` has mine there. */
export type MergedDoc = { doc: unknown; conflict: boolean }

type Block = { attrs?: { id?: unknown }; id?: unknown }
const blockId = (b: Block) => (b?.attrs?.id ?? b?.id) as string | null | undefined

/**
 * Two changes of one page put together block by block. Blocks are matched by their id where every one has
 * one, else by their place among the ones neither changed. A page kept as text is taken line by line.
 */
export function mergeDoc(base: unknown, mine: unknown, theirs: unknown): MergedDoc {
	if (sameValue(mine, theirs) || sameValue(base, theirs)) return { doc: mine, conflict: false }
	if (sameValue(base, mine)) return { doc: theirs, conflict: false }
	const blocks = (d: unknown): Block[] | null => {
		if (typeof d === 'string') return d.split('\n') as unknown as Block[]
		const list = Array.isArray(d) ? d : (d as { content?: unknown } | null)?.content
		return Array.isArray(list) ? list : null
	}
	const [b, m, t] = [blocks(base) ?? [], blocks(mine), blocks(theirs)]
	if (!m || !t || typeof mine !== typeof theirs) return { doc: mine, conflict: true }
	const { list, conflict } = mergeBlocks(b, m, t)
	const doc = typeof mine === 'string' ? list.join('\n') : Array.isArray(mine) ? list : { ...(mine as object), content: list }
	return { doc, conflict }
}

function mergeBlocks(base: Block[], mine: Block[], theirs: Block[]): { list: Block[]; conflict: boolean } {
	const named = (l: Block[]) => l.every((v) => v && typeof v === 'object' && blockId(v)) && new Set(l.map(blockId)).size === l.length
	if (named(base) && named(mine) && named(theirs)) {
		let conflict = false
		const wrap = (l: Block[]) => l.map((block) => ({ id: String(blockId(block)), block }))
		const list = mergeList(wrap(base), wrap(mine), wrap(theirs), (b, m, t) => {
			const [same, untouched] = [sameValue(m.block, t.block) || sameValue(b?.block, t.block), sameValue(b?.block, m.block)]
			if (!same && !untouched) conflict = true
			return same || !untouched ? m : t
		})
		return { list: list.map((w) => w.block), conflict }
	}
	// Stretches between the blocks all three share are settled one by one.
	const [bt, mt, tt] = [base, mine, theirs].map((l) => l.map(text))
	const [inMine, inTheirs] = [matches(bt, mt), matches(bt, tt)]
	const out: Block[] = []
	let conflict = false
	let [bi, mi, ti] = [0, 0, 0]
	for (let i = 0; i <= base.length; i++) {
		const [me, te] = i === base.length ? [mine.length, theirs.length] : [inMine[i], inTheirs[i]]
		if (me < 0 || te < 0) continue
		const [b, m, t] = [base.slice(bi, i), mine.slice(mi, me), theirs.slice(ti, te)]
		if (sameValue(m, t) || sameValue(b, t)) out.push(...m)
		else if (sameValue(b, m)) out.push(...t)
		else if (b.length === m.length && m.length === t.length) {
			for (let k = 0; k < b.length; k++) {
				if (sameValue(b[k], m[k])) out.push(t[k])
				else {
					if (!sameValue(b[k], t[k]) && !sameValue(m[k], t[k])) conflict = true
					out.push(m[k])
				}
			}
		} else if (!b.length) {
			// Both wrote in the same spot: theirs, but for what mine has too (an earlier save of mine), then mine.
			const here = new Set(m.map(text))
			out.push(...t.filter((v) => !here.has(text(v))), ...m)
		} else {
			conflict = true
			out.push(...m)
		}
		if (i < base.length) out.push(mine[me])
		;[bi, mi, ti] = [i + 1, me + 1, te + 1]
	}
	return { list: out, conflict }
}

/** For each of `a`, its place in `b` along their longest common run, or -1. */
function matches(a: string[], b: string[]): number[] {
	const out = new Array<number>(a.length).fill(-1)
	let [start, endA, endB] = [0, a.length, b.length]
	while (start < endA && start < endB && a[start] === b[start]) out[start] = start++
	while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) out[--endA] = --endB
	const [n, m] = [endA - start, endB - start]
	// Two long pages with nothing in common: a table this size would hang the tab.
	if (n * m > 4_000_000) return out
	const best = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
	for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = a[start + i] === b[start + j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
	for (let i = 0, j = 0; i < n && j < m; ) {
		if (a[start + i] === b[start + j]) out[start + i++] = start + j++
		else if (best[i + 1][j] >= best[i][j + 1]) i++
		else j++
	}
	return out
}
