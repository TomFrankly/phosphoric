/**
 * Where a block of the editor's document is in Notion. The text Notion gives has no ids, so a block is found
 * by counting: the third equation of the page is the third there too. Only what's needed is asked for: the
 * page's own blocks, and those under the one that holds it.
 */
import type { Node } from 'prosemirror-model'

export type Block = { id: string; type: string; has_children?: boolean }
type Kept = { type?: string; notion?: string; attrs?: { depth?: number } }

const keptIn = (node: Node) => (node.type.name === 'unsupported_block' ? ((node.attrs.json ?? {}) as Kept) : null)
/** What the API calls a block. */
function typeOf(node: Node): string {
	const kept = keptIn(node)
	if (!kept) return node.type.name
	const { notion = '', type = '' } = kept
	if (notion.startsWith('$$')) return 'equation'
	const tag = /^<([\w-]+)/.exec(notion)?.[1].replaceAll('-', '_') ?? type
	return { columns: 'column_list', synced_block_reference: 'synced_block' }[tag] ?? tag
}
const depthOf = (node: Node) => Number(node.attrs.depth ?? keptIn(node)?.attrs?.depth ?? 0)

/** The id of the block at `pos`, or null when the two don't have the same blocks there. */
export async function placeOf(doc: Node, pos: number, page: string, children: (id: string) => Promise<Block[]>): Promise<string | null> {
	const target = doc.nodeAt(pos)
	if (!target) return null
	const type = typeOf(target)
	/** The blocks like it: which of the page's own blocks each is under, and whether it's that one itself. */
	const like: { pos: number; root: number; own: boolean }[] = []
	let root = -1
	doc.forEach((top, at) => {
		const own = depthOf(top) === 0
		if (own) root++
		if (typeOf(top) === type) like.push({ pos: at, root, own })
		top.descendants((node, inner) => {
			if (typeOf(node) === type) like.push({ pos: at + 1 + inner, root, own: false })
		})
	})
	const it = like.find((l) => l.pos === pos)
	if (!it) return null
	const tops = await children(page)
	const match = (found: Block[], here: typeof like) => (found.length === here.length ? found[here.indexOf(it)].id : null)
	if (it.own) return match(tops.filter((b) => b.type === type), like.filter((l) => l.own))
	const under = async (block: Block): Promise<Block[]> => {
		// What a synced block or a subpage holds isn't in the text as blocks.
		if (!block.has_children || /^(child_|synced_)/.test(block.type)) return []
		const kids = await children(block.id)
		return (await Promise.all(kids.map(async (kid) => [kid, ...(await under(kid))]))).flat()
	}
	const holder = tops[it.root]
	return holder ? match((await under(holder)).filter((b) => b.type === type), like.filter((l) => l.root === it.root && !l.own)) : null
}
