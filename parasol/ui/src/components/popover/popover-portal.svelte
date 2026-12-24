<script lang="ts">
	import { Popover as PopoverPrimitive } from "bits-ui";
	import { parasolPortalTo } from "../../portal.js";

	// Parasol UI: portal into the popup's floating layer (or the nearest
	// setShadcnPortalTarget) instead of <body>. See packages/ui/src/portal.ts.
	let { to: toProp, ...restProps }: PopoverPrimitive.PortalProps = $props();
	const resolveTo = parasolPortalTo(() => toProp);
	const to = $derived(resolveTo());
</script>

<PopoverPrimitive.Portal {to} {...restProps} />
