<!--
  @component
  A code block's head in the page editor (code-view.svelte.ts mounts it above the code): the
  language button on the left, which opens the language list with a filter field, and the kit's
  ActionBar in the corner, shown on hover or focus: Copy, Collapse / Expand (a block taller than
  COLLAPSED_HEIGHT), Wrap / Unwrap lines, and Show / Hide line numbers in its ⋯ menu. Each button's
  icon and tooltip say what it will do now. On a read-only page the language is a plain label.

  On the kit's Combobox and ActionBar, as the kit's CodeBlock draws its bar.
-->
<script lang="ts" module>
	export type CodeHeadState = {
		language: string
		readOnly: boolean
		wrap: boolean
		lineNumbers: boolean
		/** Taller than the collapsed height, so Collapse / Expand is offered. */
		tall: boolean
		collapsed: boolean
		copied: boolean
	}
</script>

<script lang="ts">
	import { ActionBar, type BarAction } from '@parasolui/ui/action-bar'
	import { Combobox } from '@parasolui/ui/combobox'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { CODE_LANGUAGES, PLAIN_TEXT, codeLanguageLabel, findCodeLanguage } from '../extensions/code'

	let {
		look,
		onlanguage,
		oncopy,
		onwrap,
		onlinenumbers,
		oncollapse,
		onmenu,
	}: {
		look: CodeHeadState
		onlanguage: (language: string) => void
		oncopy: () => void
		onwrap: () => void
		onlinenumbers: () => void
		oncollapse: () => void
		/** The language list opened or closed: the block keeps its bar shown while it's open. */
		onmenu: (open: boolean) => void
	} = $props()

	type Row = { value: string; label: string }
	const ROWS: Row[] = [{ value: '', label: PLAIN_TEXT }, ...CODE_LANGUAGES.map((l) => ({ value: l.value, label: l.label }))]

	let open = $state(false)
	let query = $state('')
	/** The block's entry: its value, by alias too ("ts" is TypeScript). A language not on the list matches no row. */
	const current = $derived(findCodeLanguage(look.language)?.value ?? (codeLanguageLabel(look.language) === PLAIN_TEXT ? '' : null))
	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase()
		if (!q) return ROWS
		return ROWS.filter((r) => r.label.toLowerCase().includes(q) || r.value.includes(q) || CODE_LANGUAGES.find((l) => l.value === r.value)?.aliases?.some((a) => a.startsWith(q)))
	})
	const name = $derived(codeLanguageLabel(look.language))

	const actions = $derived.by((): BarAction[] => {
		const list: BarAction[] = [{ id: 'copy', label: 'Copy code', labelNow: () => (look.copied ? 'Copied' : 'Copy code'), icon: look.copied ? 'lucide:check' : 'lucide:copy', run: oncopy }]
		if (look.tall) list.push({ id: 'collapse', label: 'Collapse', labelNow: () => (look.collapsed ? 'Expand' : 'Collapse'), icon: look.collapsed ? 'lucide:chevron-down' : 'lucide:chevron-up', run: oncollapse })
		list.push({ id: 'wrap', label: 'Wrap lines', labelNow: () => (look.wrap ? 'Unwrap lines' : 'Wrap lines'), icon: 'lucide:text-wrap', run: onwrap })
		return list
	})
	const more = $derived<BarAction[]>(look.readOnly ? [] : [{ id: 'line-numbers', label: 'Show line numbers', labelNow: () => (look.lineNumbers ? 'Hide line numbers' : 'Show line numbers'), icon: 'lucide:list-ordered', run: onlinenumbers }])
</script>

{#if look.readOnly}
	<span class="pm-code-language" data-testid="code-language">{name}</span>
{:else}
	<Combobox
		bind:open
		bind:query
		search
		searchPlaceholder="Filter language…"
		emptyText="No language by that name"
		listLabel="Languages"
		items={shown}
		key={(r) => r.value || 'plain'}
		label={(r) => r.label}
		selected={(r) => r.value === current}
		onSelect={(r) => onlanguage(r.value)}
		onOpenChange={onmenu}
		class="min-w-52"
	>
		{#snippet trigger({ props })}
			<button {...props} type="button" class="pm-code-language" aria-label="Language: {name}" data-testid="code-language" {@attach shellTooltip({ text: 'Change language' })}>
				<span>{name}</span><ParasolIcon name="lucide:chevron-down" class="size-3" />
			</button>
		{/snippet}
	</Combobox>
{/if}
<ActionBar label="Code" {actions} {more} data-testid="code-actions" />
