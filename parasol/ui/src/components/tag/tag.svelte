<!--
  A categorical tag: a label, a kind of thing, a folder. Text in a hue on that hue's tint
  (@parasolui/tokens/hues), so a list of them reads by colour as well as by word. Which one to use:
  a category → Tag; a status (ok, failed, syncing) → StatusBadge (@parasolui/ui/desktop); a neutral
  count or a plain label → Badge (@parasolui/ui/badge).

    <Tag hue="orange" label="Urgent" />
    <Tag hue="blue" label="Work" size="sm" />
-->
<script lang="ts">
	import type { Hue } from '@parasolui/tokens/hues'
	import { hueVar } from '../../css-value'
	import { humanize } from '../../humanize'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'

	let {
		label,
		hue = 'gray',
		size = 'md',
		slug = false,
	}: {
		/** The tag's text. */
		label: string
		/** The hue its text and tint are drawn in (@parasolui/tokens/hues). Default: 'gray'. */
		hue?: Hue
		/** `sm` sits in a list row; `md` in a detail pane or a header. */
		size?: 'sm' | 'md'
		/** `label` is a slug from data (`mr-mime`, `special_attack`): shown as words, "Mr Mime". */
		slug?: boolean
	} = $props()
</script>

<span class="parasol-tag" data-size={size} style:--tag-text={hueVar(hue, 'text')} style:--tag-tint={hueVar(hue, 'tint')} {@attach shellTooltip({ text: slug ? humanize(label) : label, truncated: true })}>
	{slug ? humanize(label) : label}
</span>

<style>
	/* A tag never outgrows what holds it: a long label ends in an ellipsis rather than spilling
	   out of a card or a narrow column, and shows whole in a tooltip. Sized along its text (logical sides), so it keeps its shape
	   when it runs down the page (writing-mode: vertical-rl, a board's collapsed column). */
	.parasol-tag {
		--tag-h: var(--parasol-control-h-xs);
		display: inline-block;
		flex: none;
		max-inline-size: 100%;
		block-size: var(--tag-h);
		padding-block: 0;
		/* Plus the width a round end takes from the label, (1 − π/4) × r (kit.css). */
		padding-inline: calc(0.5rem + (1 - pi / 4) * var(--tag-h) / 2);
		border-radius: var(--parasol-radius-full);
		background: var(--tag-tint);
		color: var(--tag-text);
		font-size: var(--parasol-type-label);
		font-weight: 500;
		line-height: var(--tag-h);
		vertical-align: middle;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-tag[data-size='sm'] {
		--tag-h: 1.125rem;
		padding-inline: calc(0.375rem + (1 - pi / 4) * var(--tag-h) / 2);
		font-size: var(--parasol-type-label);
	}
</style>
