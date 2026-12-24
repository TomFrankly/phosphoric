<!--
  A shortcut as key caps, one small rounded chip per key (design rule 16): ⌃ ⇧ P is three chips.
  The one way the app shows a shortcut: flow rows, menus (ContextMenu's keyCap and
  keyboardShortcut, the kit's DropdownMenu.Shortcut), the launcher's hints and footers.

  `keys` is a combo ('⌥R', 'Alt+R', '⌃⌥D', '⌘↵', 'esc') or the keys already split. `chord` is
  a chord shortcut's key ('m'): it shows as the chord, ⌃ ⇧ M on a Mac, Alt Shift M
  elsewhere.

  Enter (↵) is drawn as the return-arrow icon, not the font's ↵: at the chip's 10.5px that glyph
  is a hook with a speck of an arrowhead and reads as a J, so ⌘↵ looked like ⌘J (Capture now next
  to Jump to property). The chip keeps ↵ as its text for screen readers and tests.

  The chip's fill is `--parasol-kbd-bg` (the hover tint by default); a surface that is itself
  tinted, like the launcher's footer, sets it to the active tint.
-->
<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements'
	import { kitHost } from './host'
	import ParasolIcon from './icon.svelte'
	import { chordKeys, isMacOs, shortcutKeys } from './shortcut-keys'

	let {
		keys,
		chord,
		class: className = '',
		...rest
	}: {
		/** The shortcut: a combo ('⌥R', 'Alt+R', '⌘↵', 'esc') or its keys already split. Drawn as one key cap per key. */
		keys?: string | readonly string[] | null
		/** A chord shortcut's key ('m'), shown as the full chord: ⌃ ⇧ M on a Mac, Alt Shift M elsewhere. Wins over `keys`. */
		chord?: string | null
	} & HTMLAttributes<HTMLSpanElement> = $props()

	const caps = $derived(
		chord ? chordKeys(chord, isMacOs(kitHost().os?.())) : shortcutKeys(keys ?? null),
	)
</script>

{#if caps.length}
	<span
		class="parasol-shortcut-keys {className}"
		data-shortcut-keys=""
		aria-label={rest['aria-label'] ?? caps.join(' ')}
		{...rest}>
		{#each caps as cap, i (i)}{#if cap === '↵'}<kbd
					data-slot="kbd"
					data-key="enter"><ParasolIcon
						name="lucide:corner-down-left"
						class="parasol-key-icon" /><span class="parasol-key-text">{cap}</span></kbd
				>{:else}<kbd data-slot="kbd">{cap}</kbd>{/if}{/each}
	</span>
{/if}

<style>
	.parasol-shortcut-keys {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		flex: none;
	}
	kbd {
		box-sizing: border-box;
		display: inline-grid;
		place-items: center;
		min-width: 18px;
		height: 18px;
		padding: 0 4px;
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-kbd-bg, var(--parasol-tint-hover));
		color: var(--parasol-kbd-fg, var(--color-parasol-kbd-foreground, var(--muted-foreground)));
		font-family: inherit;
		font-size: var(--parasol-type-caption);
		font-weight: 550;
		line-height: 1;
		letter-spacing: 0;
		white-space: nowrap;
	}
	kbd[data-key='enter'] {
		position: relative;
	}
	kbd :global(.parasol-key-icon) {
		width: 11px;
		height: 11px;
	}
	/* A heavier stroke than the icon's 2, to sit with the 550-weight letters at 11px. */
	kbd :global(.parasol-key-icon g) {
		stroke-width: 2.5;
	}
	/* ↵ as text for screen readers and tests; the icon is what shows. */
	.parasol-key-text {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
