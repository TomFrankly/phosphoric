<script lang="ts">
	import { Select as SelectPrimitive } from "bits-ui";
	import { SelectIds, setSelectIds } from "./ids.svelte.js";

	let {
		open = $bindable(false),
		value = $bindable(),
		...restProps
	}: SelectPrimitive.RootProps = $props();

	const uid = $props.id();
	setSelectIds(new SelectIds(uid, () => open));
</script>

<SelectPrimitive.Root bind:open bind:value={value as never} {...restProps} />
