<!-- A long tree in a scrolling sidebar body, for TreeList.test.ts: `count` top-level folders of `each` files, inside a sidebarTree (`walk`) or not. -->
<script lang="ts">
	import SidebarItem from './SidebarItem.svelte'
	import SidebarSection from './SidebarSection.svelte'
	import TreeList from './TreeList.svelte'
	import { sidebarTree, type TreeDropZone } from './sidebar-tree'
	import { SvelteSet } from 'svelte/reactivity'
	import { untrack } from 'svelte'

	type Node = { id: string; title: string; kids?: Node[] }
	let {
		count = 400,
		each = 3,
		open: opened = [],
		threshold,
		rail = false,
		walk = true,
		drops = [],
	}: { count?: number; each?: number; open?: string[]; threshold?: number; rail?: boolean; walk?: boolean; drops?: [string, string, TreeDropZone][] } = $props()

	const roots: Node[] = $derived(Array.from({ length: count }, (_, i) => ({
		id: `f${i}`,
		title: `Folder ${i}`,
		kids: Array.from({ length: each }, (_, j) => ({ id: `f${i}-${j}`, title: `File ${i}.${j}` })),
	})))
	const open = new SvelteSet<string>(untrack(() => opened))
	let list = $state<TreeList<Node>>()
	export const reveal = (key: string, focus = false) => list!.reveal(key, { focus })
	export const rows = () => list!.rows()
</script>

{#snippet tree()}
	<SidebarSection>
		<SidebarItem icon="lucide:search" label="Search" data-tree-node="search" />
		<TreeList
			bind:this={list}
			{roots}
			nodeKey={(n) => n.id}
			childrenOf={(n) => n.kids}
			expanded={(_, key) => open.has(key)}
			onexpand={(r, on) => (on ? open.add(r.key) : open.delete(r.key))}
			label={(n) => n.title}
			{threshold}
			{rail}
		>
			{#snippet row(r, props)}
				<SidebarItem {...props} icon={r.node.kids ? 'lucide:folder' : 'lucide:file-text'} label={r.node.title} />
			{/snippet}
		</TreeList>
		<SidebarItem icon="lucide:trash-2" label="Trash" data-tree-node="trash" />
	</SidebarSection>
{/snippet}

<div data-testid="scroller" style="overflow-y: auto; height: 400px">
	{#if walk}
		<div {@attach sidebarTree({ drop: (id, to, zone) => drops.push([id, to, zone]) })}>{@render tree()}</div>
	{:else}
		{@render tree()}
	{/if}
</div>
