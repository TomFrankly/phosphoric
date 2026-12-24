<!--
  Recipe: a list beside its detail (MasterDetail, ListPane, ListRow, DetailPanel), a reply box under
  the detail and a DockPane beside them, in the shell's main area. RECIPES.md quotes it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { DetailPanel, DockPane, ListPane, ListRow, MasterDetail, Prose } from '@parasolui/ui/desktop'
	import type { ToasterStore } from '@parasolui/ui/toast'
	import { Textarea } from '@parasolui/ui/textarea'

	let { toaster }: { toaster: ToasterStore } = $props()

	type Message = { id: string; from: string; subject: string; preview: string; date: string }
	let messages = $state<Message[]>([
		{ id: 'a', from: 'Ana Ruiz', subject: 'Refund for order 1042', preview: 'The parcel came back yesterday.', date: 'Mar 4' },
		{ id: 'b', from: 'Sam Lee', subject: 'Login link expired', preview: 'The link in the email says it has expired.', date: 'Mar 3' },
	])
	let selected = $state<string | null>('a')
	let open = $state(false)
	let stacked = $state(false)
	let details = $state(true)
	let reply = $state('')
	const index = $derived(messages.findIndex((m) => m.id === selected))
	const message = $derived(messages[index])

	function archive(m: Message) {
		const at = messages.indexOf(m)
		messages.splice(at, 1)
		toaster.show({ status: 'success', title: 'Archived', action: { label: 'Undo', onClick: () => messages.splice(at, 0, m) } })
	}
</script>

<!-- The row DockPane needs: a flex row, positioned, that fills the main area's height. -->
<div class="relative flex min-h-0 flex-1">
	<MasterDetail bind:open bind:stacked label="List width">
		{#snippet list()}
			<ListPane items={messages} key={(m) => m.id} bind:selected label="Messages" rowHeight="5rem" autoSelect={!stacked} onopen={() => (open = true)}>
				{#snippet row(m)}
					<ListRow title={m.from} meta={m.date}>
						{#snippet sub()}
							<span class="flex min-w-0 flex-col">
								<span class="truncate">{m.subject}</span>
								<span class="truncate text-muted-foreground">{m.preview}</span>
							</span>
						{/snippet}
					</ListRow>
				{/snippet}
			</ListPane>
		{/snippet}
		{#snippet detail()}
			{#if message}
				<div class="flex min-h-0 min-w-0 flex-1 flex-col">
					<DetailPanel title={message.subject} subtitle={message.from} onback={stacked ? () => (open = false) : undefined}>
						{#snippet actions()}
							<Button size="sm" variant="ghost" onclick={() => archive(message)}>Archive</Button>
							<Button size="sm" variant="ghost" onclick={() => (details = !details)}>Details</Button>
						{/snippet}
						<Prose>{message.preview}</Prose>
					</DetailPanel>
					<form class="flex flex-col gap-2 border-t border-border p-3" onsubmit={(e) => (e.preventDefault(), (reply = ''))}>
						<Textarea bind:value={reply} placeholder="Write a reply" aria-label="Reply" rows={3} />
						<div class="flex justify-end"><Button type="submit" size="sm">Send</Button></div>
					</form>
				</div>
			{/if}
		{/snippet}
	</MasterDetail>
	<DockPane id="inbox-details" side="end" bind:open={details} collapse label="Details width">
		<div class="p-3"><Prose tone="muted">The customer, their orders and notes.</Prose></div>
	</DockPane>
</div>
