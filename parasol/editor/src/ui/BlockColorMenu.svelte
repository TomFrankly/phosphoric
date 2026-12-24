<!--
  @component
  The block menu's Color submenu, as Notion's: Text color or Background color for the
  menu's blocks, Default and the nine colours. A block has one or the other; picking replaces what
  it had in one step (setBlockColor). The current one has a check.
-->
<script lang="ts">
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { COLORS, colorLabel, textColorVar, tintVar, type BlockColor, type ColorName } from '../extensions/color'

	let {
		current,
		onpick,
	}: {
		/** The colour all the menu's blocks have, or null. */
		current: BlockColor | null
		onpick: (color: BlockColor | null) => void
	} = $props()

	const swatches: (ColorName | null)[] = [null, ...COLORS]
	const groups = [
		{ id: 'text', label: 'Text color', value: (c: ColorName) => c as BlockColor },
		{ id: 'background', label: 'Background color', value: (c: ColorName) => `${c}_background` as BlockColor },
	] as const
</script>

<ContextMenu.Sub>
	<ContextMenu.SubTrigger data-testid="block-color"><ParasolIcon name="lucide:palette" />Color</ContextMenu.SubTrigger>
	<ContextMenu.SubContent class="min-w-52" data-testid="block-color-menu">
		<!-- One color from the list: the kit's radio rows, so a pick closes the whole menu. Both
		     Default rows mean no color; only the Text one shows as current. -->
		<ContextMenu.RadioGroup value={current ?? 'text-default'}>
			{#each groups as group (group.id)}
				<ContextMenu.Group>
					<ContextMenu.GroupHeading>{group.label}</ContextMenu.GroupHeading>
					{#each swatches as color (color ?? 'default')}
						{@const value = color ? group.value(color) : null}
						<ContextMenu.RadioItem value={value ?? `${group.id}-default`} indicator="none" onSelect={() => onpick(value)} data-testid="block-color-{group.id}-{color ?? 'default'}">
							{#snippet children({ checked })}
								<span
									class={['grid size-4 place-items-center rounded-sm text-caption font-semibold', !color && 'border border-parasol-menu-border']}
									style:color={group.id === 'text' && color ? textColorVar(color) : undefined}
									style:background-color={group.id === 'background' && color ? tintVar(color) : undefined}
									aria-hidden="true">A</span
								>{color ? colorLabel(color) : 'Default'}
								{#if checked}<ParasolIcon name="lucide:check" class="ml-auto" />{/if}
							{/snippet}
						</ContextMenu.RadioItem>
					{/each}
				</ContextMenu.Group>
			{/each}
		</ContextMenu.RadioGroup>
	</ContextMenu.SubContent>
</ContextMenu.Sub>
