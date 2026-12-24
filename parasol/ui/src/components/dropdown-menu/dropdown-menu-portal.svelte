<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { parasolPortalTo } from "../../portal.js";

	// Parasol UI: portal into the popup's floating layer (or the nearest
	// setShadcnPortalTarget) instead of <body>. See packages/ui/src/portal.ts.
	let { to: toProp, ...restProps }: DropdownMenuPrimitive.PortalProps = $props();
	const resolveTo = parasolPortalTo(() => toProp);
	const to = $derived(resolveTo());
</script>

<DropdownMenuPrimitive.Portal {to} {...restProps} />
