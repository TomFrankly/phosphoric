<script lang="ts" generics="T = never">
	import { Tooltip as TooltipPrimitive } from "bits-ui";
	import { tooltips } from "./tooltip-rules.svelte.js";

	let { open = $bindable(false), disabled, ...restProps }: TooltipPrimitive.RootProps<T> = $props();
</script>

<!-- Parasol UI: the app's Show tooltips (tooltips.enabled) turns every tooltip off. -->
<TooltipPrimitive.Root bind:open disabled={disabled || !tooltips.enabled} {...restProps} />
