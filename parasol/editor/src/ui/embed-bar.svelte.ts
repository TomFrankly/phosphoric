/**
 * A video page's bar in the page editor: EmbedBar.svelte (the kit's ActionBar with Caption, Open
 * in YouTube and a ⋯ menu), mounted into the block the media extension's EmbedView draws, when
 * PageEditor's `pictureBar` is on (ui/views.ts).
 */
import { mount, unmount } from 'svelte';
import type { EmbedControl, EmbedDress, EmbedLook } from '../extensions/media';
import EmbedBar from './EmbedBar.svelte';
import { setBlockActions } from './block-actions';

export const embedBar: NonNullable<EmbedDress['bar']> = (el: HTMLElement, control: EmbedControl) => {
	const props = $state<{ look: EmbedLook; control: EmbedControl }>({ look: control.look(), control });
	const drawn = mount(EmbedBar, { target: el, props });
	setBlockActions(el, drawn);
	// Its events are its own, not the editor's (EmbedView.stopEvent).
	el.querySelector(':scope > .parasol-action-bar')?.setAttribute('data-embed-bar', '');
	return {
		update: (look) => {
			const now = props.look;
			if ((Object.keys(look) as (keyof EmbedLook)[]).some((k) => now[k] !== look[k])) props.look = look;
		},
		destroy: () => void unmount(drawn),
	};
};
