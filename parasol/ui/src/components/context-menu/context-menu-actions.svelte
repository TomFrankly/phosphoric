<!--
  Rows from the app's action registry (ActionRegistry, @parasolui/ui/actions): each action's icon,
  name for what it will do now (`labelNow`, else its label) and first shortcut (one chip per key, rule 16), greyed out when it can't run now, and run
  through the registry when picked. So the menu, the command palette and the keys run one thing.

    <ContextMenu.Actions {actions} ids={['block.duplicate', 'block.copyLink', '-', 'block.delete']} danger={['block.delete']} />

  `ids` picks and orders them ('-' is a separator); without it every action that isn't hidden is
  listed, a separator between groups. Mix them with hand-written rows and submenus as you like.

  `within` says what the menu is for: each row's check, name and run happen inside it, so a menu
  opened on one sidebar row acts on that row (the app sets its target, runs, and puts it back).

    <ContextMenu.Actions {actions} ids={['db.rename', '-', 'db.delete']} within={(fn) => withTarget({ db: key }, fn)} />
-->
<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { bindingKeys, type Action, type ActionRegistry } from "../../actions";
	import { actionRows, runRow, type Within } from "./action-rows";
	import { isMacOs } from "../../shortcut-keys";
	import { kitHost } from "../../host";
	import Item from "../dropdown-menu/dropdown-menu-item.svelte";
	import Separator from "../dropdown-menu/dropdown-menu-separator.svelte";
	import Shortcut from "../dropdown-menu/dropdown-menu-shortcut.svelte";

	let {
		actions,
		ids,
		danger = [],
		onRun,
		within,
	}: {
		/** The app's action registry the rows come from and run through. */
		actions: ActionRegistry;
		/** Which actions, in order; '-' draws a separator. Unset: every action that isn't hidden. */
		ids?: readonly string[];
		/** Actions drawn as destructive (quiet, red when highlighted). */
		danger?: readonly string[];
		/** Called after an action ran (to log it, or to announce it). */
		onRun?: (action: Action) => void;
		/** Runs each row's check and the action picked with what the menu is for in place. */
		within?: Within;
	} = $props();

	const mac = $derived(isMacOs(kitHost().os?.()));
	/** Arrow keys as arrows on their caps (a binding names them as KeyboardEvent.key does). */
	const ARROWS: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
	const caps = (binding: string) => bindingKeys(binding, mac).map((key) => ARROWS[key] ?? key);

	const rows = $derived(actionRows(actions, ids, within));
</script>

{#each rows as row, i ("action" in row ? row.action.id : `-${i}`)}
	{#if "action" in row}
		{@const action = row.action}
		<Item
			data-action={action.id}
			variant={danger.includes(action.id) ? "destructive" : "default"}
			disabled={!row.enabled}
			onSelect={() => {
				if (runRow(actions, action.id, within)) onRun?.(action);
			}}
		>
			{#if action.icon}<ParasolIcon name={action.icon} />{/if}
			{row.label}
			{#if action.keys?.[0]}<Shortcut keys={caps(action.keys[0])} />{/if}
		</Item>
	{:else}
		<Separator />
	{/if}
{/each}
