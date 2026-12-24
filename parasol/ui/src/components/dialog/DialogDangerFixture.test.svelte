<script lang="ts">
	import * as Dialog from './index'

	let {
		level = 'type',
		onconfirm,
		onOpenChange,
	}: { level?: 'confirm' | 'type'; onconfirm?: () => void; onOpenChange?: (open: boolean) => void } = $props()
	let open = $state(true)
</script>

<Dialog.Danger
	bind:open
	{level}
	title="Delete Tom’s Library?"
	description="This deletes the workspace for everyone in it."
	consequences={[
		{ icon: 'lucide:workflow', count: 38, label: 'flows' },
		{ icon: 'lucide:history', count: '12,480', label: 'captures in history' },
	]}
	keeps="Your Notion pages stay in Notion."
	name="Tom’s Library"
	actionLabel="Delete workspace"
	{onconfirm}
	{onOpenChange}
	data-testid="danger" />
