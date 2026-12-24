<script lang="ts">
	import * as DropdownMenu from './index.js'
	let { onclose }: { onclose?: () => void } = $props()
	let open = $state(true)
	let subOpen = $state(true)
	let sort = $state('date')
	let place = $state('left')
	let width = $state('wide')
	let bold = $state(false)
	let wrap = $state(false)
	$effect(() => {
		if (!open) onclose?.()
	})
</script>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger data-testid="trigger">Menu</DropdownMenu.Trigger>
	<DropdownMenu.Content data-testid="menu">
		<DropdownMenu.RadioGroup bind:value={sort}>
			<DropdownMenu.RadioItem value="date" data-testid="sort-date">Date</DropdownMenu.RadioItem>
			<DropdownMenu.RadioItem value="title" data-testid="sort-title">Title</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
		<DropdownMenu.CheckboxItem bind:checked={bold} data-testid="bold">Bold</DropdownMenu.CheckboxItem>
		<DropdownMenu.CheckboxItem bind:checked={wrap} indicator="switch" data-testid="wrap">Wrap</DropdownMenu.CheckboxItem>
		<DropdownMenu.RadioGroup bind:value={width}>
			<DropdownMenu.RadioItem value="narrow" livePreview="the page's width changes as you pick, to compare" data-testid="width-narrow">Narrow</DropdownMenu.RadioItem>
			<DropdownMenu.RadioItem value="wide" livePreview="the page's width changes as you pick, to compare" data-testid="width-wide">Wide</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
		<DropdownMenu.Sub bind:open={subOpen}>
			<DropdownMenu.SubTrigger data-testid="toc">Table of contents</DropdownMenu.SubTrigger>
			<DropdownMenu.SubContent data-testid="toc-menu">
				<DropdownMenu.RadioGroup bind:value={place}>
					<DropdownMenu.RadioItem value="left" data-testid="toc-left">Left</DropdownMenu.RadioItem>
					<DropdownMenu.RadioItem value="right" data-testid="toc-right">Right</DropdownMenu.RadioItem>
				</DropdownMenu.RadioGroup>
			</DropdownMenu.SubContent>
		</DropdownMenu.Sub>
	</DropdownMenu.Content>
</DropdownMenu.Root>
