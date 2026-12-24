/**
 * A callout's head in the page editor: its icon (the kit's icon picker) and kind menu
 * (CalloutKind.svelte), mounted into the head the callout extension's view draws
 * (extensions/callout/view.ts).
 */
import { mount, unmount } from 'svelte';
import type { CalloutHead, CalloutLook } from '../extensions/callout';
import CalloutKindMenu from './CalloutKind.svelte';

export const calloutMenuHead: CalloutHead = (el, control) => {
	const props = $state<CalloutLook & { control: typeof control }>({ kind: control.kind, icon: control.icon, title: control.title, control });
	const drawn = mount(CalloutKindMenu, { target: el, props });
	return {
		update: (look) => {
			props.kind = look.kind;
			props.icon = look.icon;
			props.title = look.title;
		},
		destroy: () => void unmount(drawn),
	};
};
