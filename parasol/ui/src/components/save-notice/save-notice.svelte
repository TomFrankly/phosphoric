<!--
  Says what a person needs to know about saving, across the top of the app or a pane, and nothing while
  all is well: saved data that can't be opened, changes that aren't saved yet, and work that couldn't be
  used and was kept (a page changed in two places, a row deleted meanwhile). `of` is what saves: a
  `persistSource`, a `QuerySource`, a `saveQueue`, `persistedViews`, or several of them.

    <SaveNotice of={[notes, views]} />

  One thing shows at a time, the worst first. Copies stay in this browser until the person discards them; one the
  browser has no room for says so, and is stored once there is.
-->
<script lang="ts" module>
	import type { KeptCopies } from '../../copies.svelte'

	/** What SaveNotice reads of anything that saves. */
	export type Saves = {
		/** What went wrong with saving, while it is. */
		readonly error?: unknown
		/** Something isn't saved yet. Left out, an `error` alone says so. */
		readonly unsaved?: boolean
		/** Why saved data can't be opened (persistSource's `unreadable`). */
		readonly unreadable?: string | null
		/** That data as it is, for Download. */
		readonly raw?: unknown
		/** Work that couldn't be used. */
		readonly copies?: KeptCopies
		/** Tries again now. */
		flush?(): Promise<unknown>
		/** Starts again in place of data that can't be opened, with that data kept as a copy. False when it can't be kept. */
		startAgain?(): boolean
	}
</script>

<script lang="ts">
	import { onDestroy, onMount } from 'svelte'
	import { reloadPage } from '../../reload'
	import { errorText } from '../../sync.svelte'
	import type { KeptCopy } from '../../copies.svelte'
	import { Button } from '../button'
	import { Notice } from '../notice'
	import { copyText, copyWords } from './words'

	let {
		of,
		variant = 'bar',
		inset,
		filename = 'saved-data.json',
		onreload = () => void reloadAnyway(),
	}: {
		/** What saves: a `persistSource`, `QuerySource`, `saveQueue` or `persistedViews`, or a list of them. */
		of: Saves | Saves[]
		/** `bar`: across the full width. `box`: a rounded box set in from the sides. As Notice's. */
		variant?: 'box' | 'bar'
		/** A bar's room before its icon (a CSS length), as Notice's. */
		inset?: string
		/** The name of the file Download saves. */
		filename?: string
		/** What Reload does. Unless given, it saves what can be saved (`beforeReload`) and reloads the page. */
		onreload?: () => void
	} = $props()

	const all = $derived(Array.isArray(of) ? of : [of])
	const shut = $derived(all.find((s) => s.unreadable))
	const failing = $derived(all.find((s) => s.error && s.unsaved !== false && !s.unreadable))
	/** Discarded a moment ago: still there until the time for Undo is over. */
	let going = $state.raw<{ from: KeptCopies; copy: KeptCopy } | null>(null)
	const kept = $derived(all.flatMap((s) => (s.copies ? s.copies.list.map((copy) => ({ from: s.copies!, copy })) : [])))
	/** One the browser has no room for comes first: it's gone once the tab closes. */
	const next = $derived(going ?? kept.find((k) => k.copy.unkept) ?? kept[0])
	let said = $state('')
	let timer: ReturnType<typeof setTimeout> | undefined

	/** Data that can't be opened can't take what's typed either: the page reloads all the same, and the browser asks where that would lose something. */
	const reloadAnyway = async () => (await reloadPage()) || location.reload()
	const detail = (e: unknown) => errorText(e).replace(/^Couldn['’]t save:\s*/i, '').replace(/[.\s]+$/, '')
	const say = (words: string) => {
		said = words
		setTimeout(() => (said = ''), 1500)
	}
	function download(value: unknown) {
		const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
		const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
		Object.assign(document.createElement('a'), { href: url, download: filename }).click()
		setTimeout(() => URL.revokeObjectURL(url), 60_000)
	}
	async function copy(one: KeptCopy) {
		try {
			await navigator.clipboard.writeText(copyText(one))
			say('Copied')
		} catch {
			say('Couldn’t copy')
		}
	}
	function forget() {
		clearTimeout(timer)
		if (going) going.from.discard(going.copy.name)
		going = null
	}
	function discard(one: { from: KeptCopies; copy: KeptCopy }) {
		going = one
		timer = setTimeout(forget, 8000)
	}
	function undo() {
		clearTimeout(timer)
		going = null
	}
	function startAgain(s: Saves) {
		if (!s.startAgain!()) say('There’s no room in this browser to keep the old data. Download it first.')
	}
	// Another tab may have kept or discarded some.
	onMount(() => {
		const heard = (e: StorageEvent) => {
			if (e.key === null || e.key.includes(':copy:')) for (const s of all) s.copies?.read()
		}
		window.addEventListener('storage', heard)
		return () => window.removeEventListener('storage', heard)
	})
	onDestroy(() => clearTimeout(timer))
</script>

{#if shut}
	<Notice tone={shut.unreadable === 'newer' ? 'warn' : 'error'} {variant} {inset} icon="lucide:triangle-alert">
		{#if said}
			{said}
		{:else if shut.unreadable === 'newer'}
			Your data was saved by a newer version of this app. Reload to get that version. Changes you make here aren’t saved.
		{:else if shut.unreadable === 'store'}
			Couldn’t read your saved data{detail(shut.error) && `: ${detail(shut.error)}`}. Changes you make here aren’t saved.
		{:else}
			Couldn’t open your saved data. It’s still there, but changes you make here aren’t saved.
		{/if}
		{#snippet action()}
			<span class="parasol-save-notice-actions">
				<Button size="xs" variant="outline" onclick={onreload}>Reload</Button>
				{#if shut.raw !== null && shut.raw !== undefined}<Button size="xs" variant="outline" onclick={() => download(shut.raw)}>Download</Button>{/if}
				{#if shut.startAgain && shut.unreadable !== 'newer' && shut.unreadable !== 'store'}<Button size="xs" variant="ghost" onclick={() => startAgain(shut)}>Start again</Button>{/if}
			</span>
		{/snippet}
	</Notice>
{:else if failing && !next?.copy.unkept}
	<Notice tone="warn" {variant} {inset} icon="lucide:triangle-alert">
		Your changes aren’t saved yet{detail(failing.error) && `: ${detail(failing.error)}`}. The app keeps trying.
		{#snippet action()}
			{#if failing.flush}<Button size="xs" variant="outline" onclick={() => void failing.flush!().catch(() => {})}>Try again</Button>{/if}
		{/snippet}
	</Notice>
{:else if next}
	<Notice tone={next.copy.unkept && !going ? 'warn' : 'info'} {variant} {inset} icon={next.copy.unkept && !going ? 'lucide:triangle-alert' : 'lucide:copy'}>
		{#if going}Discarded.{:else}{said || copyWords(next.copy)}{#if !said && kept.length > 1}{' '}({kept.length} in all){/if}{/if}
		{#snippet action()}
			<span class="parasol-save-notice-actions">
				{#if going}
					<Button size="xs" variant="outline" onclick={undo}>Undo</Button>
				{:else}
					{#if next.copy.why === 'unreadable'}
						<Button size="xs" variant="outline" onclick={() => download(next.copy.value)}>Download</Button>
					{:else}
						<Button size="xs" variant="outline" onclick={() => void copy(next.copy)}>Copy</Button>
					{/if}
					<Button size="xs" variant="ghost" onclick={() => discard(next)}>Discard</Button>
				{/if}
			</span>
		{/snippet}
	</Notice>
{/if}

<style>
	.parasol-save-notice-actions {
		display: flex;
		gap: 0.25rem;
	}
</style>
