<script lang="ts">
	import { Popover as PopoverPrimitive } from "bits-ui";
	import { setPopoverClose } from "./popover-close-context.js";

	let { open = $bindable(false), onOpenChange, ...restProps }: PopoverPrimitive.RootProps = $props();

	// The content's click-away (design rule 89) closes it the way Bits would: open off, and onOpenChange.
	setPopoverClose(() => {
		if (!open) return;
		open = false;
		onOpenChange?.(false);
	});
</script>

<PopoverPrimitive.Root bind:open {onOpenChange} {...restProps} />
