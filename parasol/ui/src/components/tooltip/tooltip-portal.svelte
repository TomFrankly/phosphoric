<script lang="ts">
	import { Tooltip as TooltipPrimitive } from "bits-ui";
	import { parasolPortalTo } from "../../portal.js";

	// Parasol UI: portal into the popup's floating layer (or the nearest
	// setShadcnPortalTarget) instead of <body>. See packages/ui/src/portal.ts.
	let { to: toProp, ...restProps }: TooltipPrimitive.PortalProps = $props();
	const resolveTo = parasolPortalTo(() => toProp);
	const to = $derived(resolveTo());
</script>

<TooltipPrimitive.Portal {to} {...restProps} />
