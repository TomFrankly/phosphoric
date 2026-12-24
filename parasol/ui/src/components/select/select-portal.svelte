<script lang="ts">
	import { Select as SelectPrimitive } from "bits-ui";
	import { parasolPortalTo } from "../../portal.js";

	// Parasol UI: portal into the popup's floating layer (or the nearest
	// setShadcnPortalTarget) instead of <body>. See packages/ui/src/portal.ts.
	let { to: toProp, ...restProps }: SelectPrimitive.PortalProps = $props();
	const resolveTo = parasolPortalTo(() => toProp);
	const to = $derived(resolveTo());
</script>

<SelectPrimitive.Portal {to} {...restProps} />
