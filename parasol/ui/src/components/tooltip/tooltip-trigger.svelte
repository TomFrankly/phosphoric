<script lang="ts" generics="T = never">
	import { Tooltip as TooltipPrimitive } from "bits-ui";
	import { focusFromKeyboard, watchFocusKeys } from "../../restore-focus";

	let { ref = $bindable(null), child, children, ...restProps }: TooltipPrimitive.TriggerProps<T> = $props();

	$effect(() => watchFocusKeys());

	// Parasol UI: open on focus the user moved with the keyboard, not on focus that code put back
	// (Esc closing a dialog or menu returns focus here, and the browser marks that focus-visible too).
	function keyboardFocusOnly(props: Record<string, unknown>): Record<string, unknown> {
		const onfocus = props.onfocus as ((event: FocusEvent) => void) | undefined;
		return {
			...props,
			onfocus: (event: FocusEvent) => {
				if (focusFromKeyboard(event.currentTarget as Element)) onfocus?.(event);
			},
		};
	}
</script>

<TooltipPrimitive.Trigger bind:ref data-slot="tooltip-trigger" {...restProps}>
	{#snippet child({ props })}
		{#if child}
			{@render child({ props: keyboardFocusOnly(props) })}
		{:else}
			<button {...keyboardFocusOnly(props)}>
				{@render children?.()}
			</button>
		{/if}
	{/snippet}
</TooltipPrimitive.Trigger>
