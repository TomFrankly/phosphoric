<!-- A RecordCard whose cover draws a player for a video and the card's own picture otherwise. -->
<script lang="ts">
	import RecordCard from './record-card.svelte'
	let { video = false, placeholder }: { video?: boolean; placeholder?: string } = $props()
</script>

<RecordCard title="A" image="x.png" imageWidth={4} imageHeight={3} {placeholder}>
	{#snippet cover(picture)}{#if video}<video data-player></video>{:else}{@render picture()}{/if}{/snippet}
</RecordCard>
