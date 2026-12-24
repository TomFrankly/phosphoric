// A picture from another site: every way the editor draws one asks for it without a referrer, and
// through the app's own `mediaPaths.url`, so an app can load them all through its server.
import { DOMSerializer } from 'prosemirror-model';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MediaPaths } from '../../core/services';
import { schema } from '../../presets/page';
import { doc, editorWith, p } from '../../testing';
import { PageView } from '../../ui/page-view';
import { previewFragment } from '../../ui/preview';
import { blocksToClipboard } from '../clipboard/clipboard';
import { copyPictures } from '../clipboard/pictures';
import { EmbedView } from './embed-view';
import { setMediaPaths } from './paths';
import { VideoView } from './view';

const SRC = 'https://pictures.test/a.png';
const VIA = `/via?${SRC}`;
const paths: MediaPaths = { url: (src) => (src.startsWith('https://pictures.test') ? `/via?${src}` : src), path: (u) => u.replace('/via?', '') };
const { image, inline_image, video, embed, paragraph } = schema.nodes;
/** What it says of the page: set as an attribute, or as the property (jsdom doesn't join the two). */
const sent = (img: HTMLImageElement) => img.getAttribute('referrerpolicy') ?? img.referrerPolicy;
const all = (root: ParentNode) => [...root.querySelectorAll('img')];

afterEach(() => {
	setMediaPaths({ url: (s) => s, path: (u) => u });
	vi.unstubAllGlobals();
});

describe('a picture from another site', () => {
	const page = () => doc(p('a'), image.create({ src: SRC }), image.create({ src: SRC, width: 50, caption: 'c' }), paragraph.create(null, inline_image.create({ src: SRC })));

	it('in the page, block and inline', () => {
		const view = editorWith(page(), { editor: { services: { mediaPaths: paths } } });
		const imgs = all(view.dom).filter((i) => i.getAttribute('src'));
		expect(imgs).toHaveLength(3);
		for (const img of imgs) expect([img.getAttribute('src'), sent(img)]).toEqual([VIA, 'no-referrer']);
	});
	it('in a preview, in static HTML and in a copy', () => {
		setMediaPaths(paths);
		const box = document.createElement('div');
		box.append(previewFragment(page().node.toJSON()), DOMSerializer.fromSchema(schema).serializeFragment(page().node.content));
		expect(all(box)).toHaveLength(6);
		for (const img of all(box)) expect([img.getAttribute('src'), sent(img)]).toEqual([VIA, 'no-referrer']);
		box.innerHTML = blocksToClipboard([...page().node.children], false).html;
		expect(all(box)).toHaveLength(3);
		for (const img of all(box)) expect([img.dataset.src, sent(img)]).toEqual([SRC, 'no-referrer']);
	});
	it('on a clip, a video page’s card and a page link', () => {
		const clip = new VideoView(video.create({ src: 'https://pictures.test/a.mp4', poster: SRC }), paths);
		const card = new EmbedView(embed.create({ href: 'https://youtu.be/abcdefghijk' }), { player: () => 'about:blank', card: () => ({ poster: SRC }) }, {}, paths);
		const pages = { get: () => ({ title: 'A', icon: SRC }), watch: () => () => {} };
		const link = new PageView(schema.nodes.page.create({ page: 'x' }), pages as never, paths);
		for (const dom of [clip.dom, card.dom, link.dom]) expect(all(dom).map((i) => [i.getAttribute('src'), sent(i)])).toEqual([[VIA, 'no-referrer']]);
		clip.load(false);
		expect(clip.video!.getAttribute('src')).toBe('/via?https://pictures.test/a.mp4');
		expect(clip.video!.getAttribute('poster')).toBe(VIA);
	});
	it('fetched for a copy', async () => {
		const get = vi.fn(async () => new Response(null, { status: 404 }));
		vi.stubGlobal('fetch', get);
		vi.stubGlobal('ClipboardItem', class {});
		await copyPictures([image.create({ src: SRC })], { html: '', text: '', blocks: '' }, paths);
		expect(get).toHaveBeenCalledWith(VIA, { referrerPolicy: 'no-referrer' });
	});
});
