<script lang="ts">
	import { Tooltip as TooltipPrimitive } from "bits-ui";
	import { TOOLTIP_DELAY_MS, TOOLTIP_SKIP_DELAY_MS } from "./tooltip.variants.js";

	// Parasol UI: the app's delays (tooltip.variants.ts), not upstream's 0.
	let {
		delayDuration = TOOLTIP_DELAY_MS,
		skipDelayDuration = TOOLTIP_SKIP_DELAY_MS,
		...restProps
	}: TooltipPrimitive.ProviderProps = $props();
</script>

<TooltipPrimitive.Provider {delayDuration} {skipDelayDuration} {...restProps} />
