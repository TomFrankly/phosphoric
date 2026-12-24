/** Space on a selected clip or video page plays it (play-key.ts). */
import { EditorState, NodeSelection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it, vi } from 'vitest';
import { schema } from '../../presets/page';
import { togglePlaySelected } from './play-key';

function selected(type: 'video' | 'embed', dom: HTMLElement) {
	const attrs = type === 'video' ? { src: 'a.mp4' } : { href: 'https://youtu.be/aqz-KE-bpKQ' };
	const doc = schema.nodes.doc.create(null, [schema.nodes[type].create(attrs), schema.nodes.paragraph.create()]);
	const state = EditorState.create({ doc, selection: NodeSelection.create(doc, 0) });
	const view = { nodeDOM: () => dom } as unknown as EditorView;
	return { state, view };
}

describe('Space on a selected clip or video page', () => {
	it('presses the poster’s or the card’s play button', () => {
		const dom = document.createElement('div');
		const button = Object.assign(document.createElement('button'), { className: 'ref-embed-card' });
		const click = vi.fn();
		button.addEventListener('click', click);
		dom.append(button);
		const { state, view } = selected('embed', dom);
		expect(togglePlaySelected(state, () => {}, view)).toBe(true);
		expect(click).toHaveBeenCalledOnce();
	});

	it('plays a clip, and pauses one that is playing', () => {
		const dom = document.createElement('div');
		const video = document.createElement('video');
		dom.append(video);
		const play = vi.spyOn(video, 'play').mockResolvedValue(undefined);
		const pause = vi.spyOn(video, 'pause').mockImplementation(() => {});
		const { state, view } = selected('video', dom);
		togglePlaySelected(state, () => {}, view);
		expect(play).toHaveBeenCalled();
		Object.defineProperty(video, 'paused', { value: false });
		togglePlaySelected(state, () => {}, view);
		expect(pause).toHaveBeenCalled();
	});

	it('leaves Space to the text anywhere else', () => {
		const doc = schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, schema.text('hi'))]);
		const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1) });
		expect(togglePlaySelected(state, () => {}, {} as EditorView)).toBe(false);
	});
});
